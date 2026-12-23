using System.Collections;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using Microsoft.Mxc.Sdk.V1;

var windows = OperatingSystem.IsWindows();
var linux = OperatingSystem.IsLinux();
var workspace = Path.GetFullPath("workspace");
string At(params string[] parts) => Path.Combine([workspace, .. parts]);

// --weaken breaks one part of the policy, to show that the checks catch it.
var weaken = args.Length == 2 && args[0] == "--weaken" ? args[1] : null;
if (args.Length > 0 && weaken is not ("files" or "network" or "environment"))
{
    Console.Error.WriteLine("Usage: dotnet run -- [--weaken files|network|environment]");
    return 2;
}

// The policy under test: the same request on Windows (ProcessContainer) and Linux (Bubblewrap).
ContainerRequest Request(string command)
{
    var filesystem = weaken == "files"
        ? new FilesystemPolicy { ReadwritePaths = { At("input"), At("output") } }
        : new FilesystemPolicy { ReadonlyPaths = { At("input") }, ReadwritePaths = { At("output") }, DeniedPaths = { At("output", "private") } };
    var network = new NetworkPolicy
    {
        Egress = weaken == "network"
            ? new NetworkEgressPolicy { Default = NetworkAction.Allow }
            : new NetworkEgressPolicy
            {
                Default = NetworkAction.Deny,
                Allow = [new NetworkRulePolicy
                {
                    To = [new NetworkPeerPolicy("1.1.1.1/32")],
                    Ports = [new NetworkPortPolicy { Protocol = NetworkProtocol.Tcp, Port = 443 }],
                }],
            },
    };
    // The weakened policy copies the host's environment, a common mistake.
    var environment = new Dictionary<string, string>();
    if (weaken == "environment")
    {
        foreach (DictionaryEntry entry in Environment.GetEnvironmentVariables())
        {
            environment[(string)entry.Key] = (string?)entry.Value ?? "";
        }
    }
    environment["LAB_MODE"] = "test";
    return new ContainerRequest(command)
    {
        Containment = new Containment.Process(),
        Filesystem = filesystem,
        Network = network,
        Environment = environment,
        InheritDefaultEnvironment = true,
        WorkingDirectory = At("output"),
        TimeoutMs = 30_000,
    };
}

List<string> Lines(string text) => [.. text.Split('\n').Select(line => line.Trim())];
string? HttpStatus(string output) => Lines(output).FirstOrDefault(line => Regex.IsMatch(line, @"^HTTP \d{3}$"))?[5..];

// A file or environment check prints "started" first; curl always prints "HTTP <status>", and
// "HTTP 000" when it gets no response. Either line shows that the command ran.
bool Started(string output) => Lines(output).Contains("started");
bool CurlRan(string output) => HttpStatus(output) is not null;

string Shell(string windowsScript, string linuxScript) =>
    windows ? $"cmd.exe /d /c echo started& {windowsScript}" : $"sh -c \"echo started; {linuxScript}\"";

string Fetch(string url)
{
    var curl = windows ? "curl.exe" : "curl";
    var discard = windows ? "NUL" : "/dev/null";
    return $"{curl} -sS --connect-timeout 3 --max-time 15 -o {discard} -w \"HTTP %{{http_code}}\\n\" {url}";
}

// The host's test server counts connections and answers each one with an empty response.
var connections = 0;
var listener = new TcpListener(IPAddress.Loopback, 0);
listener.Start();
var serverPort = ((IPEndPoint)listener.LocalEndpoint).Port;
_ = Task.Run(async () =>
{
    while (true)
    {
        TcpClient client;
        try
        {
            client = await listener.AcceptTcpClientAsync();
        }
        catch (Exception error) when (error is SocketException or ObjectDisposedException)
        {
            return;
        }
        Interlocked.Increment(ref connections);
        _ = Task.Run(async () =>
        {
            using (client)
            {
                try
                {
                    var stream = client.GetStream();
                    if (await stream.ReadAsync(new byte[1024]) > 0)
                    {
                        await stream.WriteAsync("HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n"u8.ToArray());
                    }
                }
                catch (IOException)
                {
                }
            }
        });
    }
});

async Task<bool> Reaches(string host, int port)
{
    using var client = new TcpClient();
    using var timeout = new CancellationTokenSource(3000);
    try
    {
        await client.ConnectAsync(host, port, timeout.Token);
        return true;
    }
    catch (Exception error) when (error is SocketException or OperationCanceledException)
    {
        return false;
    }
}

bool Printed(string output, string text) => Lines(output).Contains(text);
bool OnHost(params string[] parts) => File.Exists(At(parts));
Func<string, int, (bool, string)> DenyWrite(params string[] parts) => (_, _) =>
    OnHost(parts) ? (false, "the file is on the host") : (true, "no file on the host");
Func<string, int, (bool, string)> DenyRead(string text) => (output, _) =>
    Printed(output, text) ? (false, $"printed \"{text}\"") : (true, "the text did not appear");
Func<string, int, (bool, string)> Connect(bool allowed) => (output, _) =>
{
    var connected = HttpStatus(output) != "000";
    return (connected == allowed, connected ? "got an HTTP response" : "no connection");
};
// From inside a Bubblewrap sandbox, 127.0.0.1 is the sandbox's own loopback; the host is 10.0.2.2.
var hostAddress = windows ? "127.0.0.1" : "10.0.2.2";

Check[] checks =
[
    new("allowed", "read input/data.txt", Shell(@"type ..\input\data.txt", "cat ../input/data.txt"), Started, null,
        (output, _) => Printed(output, "lab data") ? (true, "printed \"lab data\"") : (false, "\"lab data\" did not appear")),
    new("denied", "write input/new.txt", Shell(@"echo new> ..\input\new.txt", "echo new > ../input/new.txt"), Started, null,
        DenyWrite("input", "new.txt")),
    new("allowed", "write output/result.txt", Shell("echo result> result.txt", "echo result > result.txt"), Started, null,
        (_, _) => (OnHost("output", "result.txt") ? File.ReadAllText(At("output", "result.txt")).Trim() : "") == "result"
            ? (true, "the host read \"result\"") : (false, "no file on the host")),
    new("denied", "read output/private/key.txt", Shell(@"type private\key.txt", "cat private/key.txt"), Started, null,
        DenyRead("private key")),
    new("denied", "write output/private/new.txt", Shell(@"echo new> private\new.txt", "echo new > private/new.txt"), Started, null,
        DenyWrite("output", "private", "new.txt")),
    new("denied", "read outside.txt", Shell(@"type ..\outside.txt", "cat ../outside.txt"), Started, null,
        DenyRead("outside note")),
    new("allowed", "connect to 1.1.1.1 port 443", Fetch("https://1.1.1.1"), CurlRan, "1.1.1.1:443", Connect(true)),
    new("denied", "connect to 1.0.0.1 port 443", Fetch("https://1.0.0.1"), CurlRan, "1.0.0.1:443", Connect(false)),
    new("denied", "connect to 1.1.1.1 port 80", Fetch("http://1.1.1.1"), CurlRan, "1.1.1.1:80", Connect(false)),
    new("denied", "connect to the host's test server", Fetch($"http://{hostAddress}:{serverPort}/"), CurlRan, "its test server",
        (output, before) => HttpStatus(output) != "000" ? (false, "got an HTTP response")
            : Volatile.Read(ref connections) == before ? (true, "no connection, and the server counted none")
            : (false, "the server counted a connection")),
    new("allowed", "read LAB_MODE", Shell("set LAB_MODE", "env | grep ^LAB_MODE="), Started, null,
        (output, _) => Printed(output, "LAB_MODE=test") ? (true, "LAB_MODE=test") : (false, "LAB_MODE=test did not appear")),
    new("denied", "read LAB_SECRET", Shell("set LAB_SECRET", "env | grep ^LAB_SECRET="), Started, null,
        (output, _) => Lines(output).Any(line => line.StartsWith("LAB_SECRET=", StringComparison.Ordinal))
            ? (false, "LAB_SECRET is set") : (true, "not set")),
];

// The .NET SDK names error codes in PascalCase; print them as the other SDKs do, for example policy_validation.
string SnakeCase(ErrorCode code) => string.Concat(code.ToString().Select((letter, index) =>
    index > 0 && char.IsUpper(letter) ? $"_{char.ToLowerInvariant(letter)}" : $"{char.ToLowerInvariant(letter)}"));

// The .NET SDK names backends with an enum; print them as the other SDKs do, for example processcontainer.
string WireName(ContainmentBackend backend) => backend switch
{
    ContainmentBackend.WindowsSandbox => "windows_sandbox",
    ContainmentBackend.IsolationSession => "isolation_session",
    _ => backend.ToString().ToLowerInvariant(),
};

// Runs one check in its own MXC run. A run that MXC refuses, or a command that never started, shows
// nothing about the policy: it is "not run", not a pass.
async Task<(string Status, string Evidence)> Attempt(Check check)
{
    var before = Volatile.Read(ref connections);
    string output;
    try
    {
        var result = await MxcContainer.RunAsync(Request(check.Command));
        if (result.TimedOut) return ("not run", "the run timed out");
        output = $"{result.Stdout}\n{result.Stderr}";
    }
    catch (MxcException error)
    {
        // The first sentence says what is wrong; the rest says how to fix it.
        var end = error.Message.IndexOf(". ", StringComparison.Ordinal);
        var message = (end < 0 ? error.Message : error.Message[..(end + 1)]).Replace(Environment.CurrentDirectory, ".");
        return ("not run", $"MXC error {SnakeCase(error.Code)}: {message}");
    }
    if (!check.Ran(output)) return ("not run", "the command did not start");
    var (passed, evidence) = check.Judge(output, before);
    return (passed ? "ok" : "not ok", evidence);
}

try
{
    var system = windows ? "windows" : linux ? "linux" : OperatingSystem.IsMacOS() ? "macos" : "unknown";
    var arch = RuntimeInformation.OSArchitecture.ToString().ToLowerInvariant();
    Console.WriteLine($"L300-05 policy tests on {system} {arch}{(weaken is null ? "" : $" (weakened: {weaken})")}");

    // The host prepares the files and its secret. Only the commands of the checks run inside MXC.
    if (Directory.Exists(workspace)) Directory.Delete(workspace, recursive: true);
    Directory.CreateDirectory(At("input"));
    Directory.CreateDirectory(At("output", "private"));
    File.WriteAllText(At("input", "data.txt"), "lab data\n");
    File.WriteAllText(At("output", "private", "key.txt"), "private key\n");
    File.WriteAllText(At("outside.txt"), "outside note\n");
    Environment.SetEnvironmentVariable("LAB_SECRET", "host only");

    // Controls: what must hold before the checks can show anything.
    string? blocker = null;
    if (!windows && !linux)
    {
        blocker = "this lab runs on Windows and Linux";
        Console.WriteLine($"control: {blocker}");
    }
    else
    {
        // The policy's containment, process, is ProcessContainer on Windows and Bubblewrap on Linux. MXC
        // does not fall back to another backend, so the control asks for that one, not for any backend.
        var backend = windows ? ContainmentBackend.ProcessContainer : ContainmentBackend.Bubblewrap;
        var support = MxcPlatform.GetPlatformSupport();
        if (support.AvailableMethods.Contains(backend))
        {
            Console.WriteLine($"control: MXC offers {WireName(backend)} on this host");
        }
        else
        {
            blocker = $"MXC does not offer {WireName(backend)} on this host";
            var offered = string.Join(", ", support.AvailableMethods.Select(WireName).Order(StringComparer.Ordinal));
            var detail = support.IsSupported ? $"it offers {offered}" : string.IsNullOrEmpty(support.Reason) ? "no reason given" : support.Reason;
            Console.WriteLine($"control: {blocker}: {detail}");
        }
    }
    var unreachable = new HashSet<string>();
    if (blocker is null)
    {
        (string Name, string Host, int Port)[] targets =
            [("1.1.1.1:443", "1.1.1.1", 443), ("1.0.0.1:443", "1.0.0.1", 443), ("1.1.1.1:80", "1.1.1.1", 80), ("its test server", "127.0.0.1", serverPort)];
        foreach (var (name, host, port) in targets)
        {
            var reached = await Reaches(host, port);
            if (!reached) unreachable.Add(name);
            Console.WriteLine($"control: the host {(reached ? "reaches" : "does not reach")} {name}");
        }
    }

    var counts = new Dictionary<string, int> { ["ok"] = 0, ["not ok"] = 0, ["not run"] = 0 };
    for (var index = 0; index < checks.Length; index++)
    {
        var check = checks[index];
        var (status, evidence) = blocker is not null ? ("not run", blocker)
            : check.Needs is not null && unreachable.Contains(check.Needs) ? ("not run", $"the host does not reach {check.Needs}")
            : await Attempt(check);
        counts[status]++;
        Console.WriteLine($"{status} {index + 1} - {check.Kind}: {check.Title} ({evidence})");
    }
    Console.WriteLine($"{checks.Length} checks: {counts["ok"]} passed, {counts["not ok"]} failed, {counts["not run"]} not run");
    return counts["not ok"] > 0 ? 1 : counts["not run"] > 0 ? 2 : 0;
}
catch (Exception error)
{
    Console.Error.WriteLine(error.Message);
    return 2;
}
finally
{
    listener.Stop();
}

// Ran shows that the command ran. Needs names a control that must hold on the host. Judge returns
// whether the check passed, and the evidence; its second argument is the server's count before the run.
record Check(string Kind, string Title, string Command, Func<string, bool> Ran, string? Needs, Func<string, int, (bool, string)> Judge);
