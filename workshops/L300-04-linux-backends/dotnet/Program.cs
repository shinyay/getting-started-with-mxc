using System.Text.RegularExpressions;
using Microsoft.Mxc.Sdk.V1;

// L300-04: one probe in the two Linux backends of MXC, Bubblewrap and LXC. The program asks the SDK
// what this host offers, then runs workload/probe.sh in the backend that you choose: once with no
// network, and once with HTTPS to 1.1.1.1 allowed. It prints what the probe saw from the inside, next
// to the same facts about this host.
// Usage: dotnet run -- [bubblewrap|lxc]   (LXC needs root; see the README)
var backend = args.Length > 0 ? args[0] : "bubblewrap";
if (backend is not ("bubblewrap" or "lxc"))
{
    Console.Error.WriteLine($"Unknown backend \"{backend}\". Use bubblewrap or lxc.");
    return 2;
}
if (!OperatingSystem.IsLinux())
{
    Console.Error.WriteLine("This lab needs Linux: Bubblewrap and LXC are Linux backends, and this host is not Linux.");
    return 1;
}
var lab = Path.GetDirectoryName(Directory.GetCurrentDirectory())!;
var workload = Path.Combine(lab, "workload");
var probe = Path.Combine(workload, "probe.sh");
if (!File.Exists(probe))
{
    Console.Error.WriteLine("Run this program from its folder in the lab: node, dotnet or rust.");
    return 2;
}

// Print the lab folder as <lab>, so the output is the same on every PC.
string Shown(string text) => text.Replace(lab, "<lab>");
var step = 0;
void Say(string text) => Console.WriteLine($"{++step}. {Shown(text)}");
void Detail(string text) => Console.WriteLine($"   {Shown(text)}");
IEnumerable<string> Lines(string text) => text.Split('\n').Select(line => line.Trim()).Where(line => line.Length > 0);

// The .NET SDK names codes, backends and capabilities with enums. Print them as the other SDKs and
// the JSON do, for example backend_error, bubblewrap, proxyEnforcement.
string Code(ErrorCode code) => string.Concat(code.ToString().Select((letter, index) =>
    index > 0 && char.IsUpper(letter) ? $"_{char.ToLowerInvariant(letter)}" : $"{char.ToLowerInvariant(letter)}"));
string Backend(ContainmentBackend value) => value switch
{
    ContainmentBackend.ProcessContainer => "processcontainer",
    ContainmentBackend.IsolationSession => "isolation_session",
    ContainmentBackend.WindowsSandbox => "windows_sandbox",
    ContainmentBackend.MicroVm => "microvm",
    _ => value.ToString().ToLowerInvariant(),
};
string Capability(BackendCapability capability) =>
    char.ToLowerInvariant(capability.ToString()[0]) + capability.ToString()[1..];
string Sorted(IEnumerable<string> names)
{
    var list = names.Order(StringComparer.Ordinal).ToList();
    return list.Count > 0 ? string.Join(", ", list) : "none";
}

// Who must act on each error code, as in lab L200-05.
string WhoActs(ErrorCode code) => code switch
{
    ErrorCode.MalformedRequest => "fix the code that builds the request",
    ErrorCode.PolicyValidation => "change the policy",
    ErrorCode.UnsupportedContainment => "choose a backend that this host has",
    ErrorCode.BackendUnavailable => "the host or this MXC build lacks something; no request change helps",
    ErrorCode.BackendError => "it failed while running; read the message",
    _ => "check the container ID and its state",
};

// The same facts about this host, to print next to what the probe sees.
var uid = Regex.Match(File.ReadAllText("/proc/self/status"), @"^Uid:\s+(\d+)", RegexOptions.Multiline);
var hostUid = uid.Success ? uid.Groups[1].Value : "unknown";
var pretty = Regex.Match(File.ReadAllText("/etc/os-release"), "^PRETTY_NAME=\"?([^\"\\n]*)\"?$", RegexOptions.Multiline);
var hostOs = pretty.Success ? pretty.Groups[1].Value : "unknown";
var hostNameservers = "none";
try
{
    var nameservers = File.ReadAllLines("/etc/resolv.conf")
        .Select(line => line.Trim().Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries))
        .Where(words => words.Length > 1 && words[0] == "nameserver")
        .Select(words => words[1])
        .ToList();
    if (nameservers.Count > 0) hostNameservers = string.Join(", ", nameservers);
}
catch (IOException)
{
    // No /etc/resolv.conf: this host has no resolver to show.
}

// The backend, the probe as a shell command, and the folder that the policy lets it read.
Containment containment = backend == "lxc"
    ? new Containment.Lxc { Distribution = "alpine", Release = "3.23" }
    : new Containment.Bubblewrap();
var name = backend == "lxc" ? "LXC (alpine 3.23)" : "Bubblewrap";
string Quoted(string text) => $"'{text.Replace("'", "'\\''")}'";
// Only HTTPS to 1.1.1.1 goes out. Everything else, DNS included, stays denied.
var httpsTo1111 = new NetworkPolicy
{
    Egress = new NetworkEgressPolicy
    {
        Default = NetworkAction.Deny,
        Allow =
        [
            new NetworkRulePolicy
            {
                To = [new NetworkPeerPolicy("1.1.1.1/32")],
                Ports = [new NetworkPortPolicy { Protocol = NetworkProtocol.Tcp, Port = 443 }],
            },
        ],
    },
};

// Runs one part of the probe and prints the step for the run. Returns the probe's facts by name, or
// null when MXC did not run it.
async Task<Dictionary<string, List<string>>?> RunProbe(string part, NetworkPolicy? network = null)
{
    try
    {
        var result = await MxcContainer.RunAsync(new ContainerRequest($"sh {Quoted(probe)} {part} {Quoted(lab)}")
        {
            Containment = containment,
            Filesystem = new FilesystemPolicy { ReadonlyPaths = [workload] },
            Network = network,
            TimeoutMs = 120_000,
        });
        Say($"Run the probe: {(result.TimedOut ? "timed out" : $"exit {result.ExitCode}")}; {result.Warnings.Count} warning(s)");
        foreach (var warning in result.Warnings) Detail($"warning: {warning}");
        foreach (var line in Lines(result.Stderr)) Detail($"stderr: {line}");
        var facts = new Dictionary<string, List<string>>();
        foreach (var line in Lines(result.Stdout))
        {
            var at = line.IndexOf(": ", StringComparison.Ordinal);
            if (at <= 0) continue;
            if (!facts.TryGetValue(line[..at], out var values)) facts[line[..at]] = values = [];
            values.Add(line[(at + 2)..]);
        }
        return facts;
    }
    catch (MxcException error)
    {
        Say($"Run the probe: {Code(error.Code)}, {WhoActs(error.Code)}");
        // A message can span several lines, such as lxc-start's. Indent each one under the step.
        foreach (var line in Lines(error.Message)) Detail(line);
        return null;
    }
}

// Prints a step from the probe's facts, or "not run" when the probe did not run.
void Show(Dictionary<string, List<string>>? facts, string label, Func<Func<string, string>, string> text)
{
    string Fact(string key) => facts is not null && facts.TryGetValue(key, out var values) ? string.Join("; ", values) : "missing";
    Say($"{label}: {(facts is null ? "not run" : text(Fact))}");
}

Console.WriteLine("Part 1. What this host offers");
var support = MxcPlatform.GetPlatformSupport();
var methods = Sorted(support.AvailableMethods.Select(Backend));
Say($"Platform support: {(support.IsSupported ? "supported" : $"not supported ({support.Reason})")}; backends {methods}");
var backends = MxcPlatform.GetAvailableBackends().OrderBy(entry => Backend(entry.Backend), StringComparer.Ordinal).ToList();
Say($"Available backends: {backends.Count}");
foreach (var entry in backends)
{
    Detail($"{Backend(entry.Backend)}: capabilities {Sorted(entry.Capabilities.Select(Capability))}; {entry.Warnings.Count} warning(s)");
    foreach (var warning in entry.Warnings) Detail($"  warning: {warning}");
}

Console.WriteLine($"\nPart 2. Inside {name}, with no network");
var inside = await RunProbe("inside");
Show(inside, "Identity", fact => $"uid {fact("uid")}, gid {fact("gid")} (this program: uid {hostUid}); uid_map {fact("uid_map")}");
Show(inside, "Capabilities", fact => $"effective {fact("CapEff")}; bounding {fact("CapBnd")}");
Show(inside, "Other limits", fact => $"NoNewPrivs {fact("NoNewPrivs")}; Seccomp {fact("Seccomp")}; filters {fact("Seccomp_filters")}");
Show(inside, "Root file system", fact => $"{fact("os")} (this host: {hostOs})");
Show(inside, "Host folders", fact => $"<lab> contains {fact("lab folder")}; writing to workload: {fact("write to workload")}");
Show(inside, "A new user namespace (unshare -U true)", fact => fact("unshare -U"));
List<string> seccomp = inside is not null && inside.TryGetValue("seccomp", out var probed) ? probed : [];
if (inside is null)
{
    Say("System calls (python3): not run");
}
else if (seccomp.Count == 1 && seccomp[0].StartsWith("skipped", StringComparison.Ordinal))
{
    Say($"System calls (python3): {seccomp[0]}");
}
else
{
    Say($"System calls (python3): {seccomp.Count} result(s)");
    foreach (var line in seccomp) Detail(line);
}
Show(inside, "Network interfaces", fact => fact("interfaces"));

Console.WriteLine($"\nPart 3. Inside {name}, with HTTPS to 1.1.1.1 allowed");
var outside = await RunProbe("network", httpsTo1111);
List<string> found = outside is not null && outside.TryGetValue("address", out var all) ? all : [];
var addresses = found.Where(address => !address.StartsWith("lo ", StringComparison.Ordinal)).ToList();
Show(outside, "Network interfaces", fact =>
    $"{fact("interfaces")}; {(addresses.Count > 0 ? string.Join(", ", addresses) : "no IPv4 address")}; gateway {fact("gateway")}");
Show(outside, "Resolver", fact => $"{fact("nameservers")} (this host: {hostNameservers})");
Show(outside, "HTTPS from the sandbox", fact => $"1.1.1.1 {fact("https://1.1.1.1")}; 1.0.0.1 {fact("https://1.0.0.1")}");
return 0;
