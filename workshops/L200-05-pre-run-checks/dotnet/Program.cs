using Microsoft.Mxc.Sdk.V1;

// L200-05: before you run a workload, check what this host can run and whether MXC will take the
// request; then trigger the errors that are left and see who must act on each one.
var windows = OperatingSystem.IsWindows();
var here = Directory.GetCurrentDirectory();
var workspace = Path.Combine(here, "workspace");
var secret = Path.Combine(workspace, "secret");
Directory.CreateDirectory(secret);

// Print paths relative to this folder, so the output is the same on every PC.
string Shown(string text) => text.Replace(here, ".");
var step = 0;
void Say(string text) => Console.WriteLine($"{++step}. {Shown(text)}");
void Detail(string text) => Console.WriteLine($"   {Shown(text)}");

// The .NET SDK names codes, backends, capabilities and tiers with enums. Print them as the other
// SDKs and the JSON do, for example policy_validation, isolation_session, captureDenials.
string Code(ErrorCode code) => string.Concat(code.ToString().Select((letter, index) =>
    index > 0 && char.IsUpper(letter) ? $"_{char.ToLowerInvariant(letter)}" : $"{char.ToLowerInvariant(letter)}"));
string Backend(ContainmentBackend backend) => backend switch
{
    ContainmentBackend.ProcessContainer => "processcontainer",
    ContainmentBackend.IsolationSession => "isolation_session",
    ContainmentBackend.WindowsSandbox => "windows_sandbox",
    ContainmentBackend.MicroVm => "microvm",
    _ => backend.ToString().ToLowerInvariant(),
};
string Capability(BackendCapability capability) =>
    char.ToLowerInvariant(capability.ToString()[0]) + capability.ToString()[1..];
string Tier(IsolationTier? tier) => tier switch
{
    IsolationTier.BaseContainer => "base-container",
    IsolationTier.AppContainerBfs => "appcontainer-bfs",
    IsolationTier.AppContainerDacl => "appcontainer-dacl",
    null => "none",
    _ => tier.ToString()!.ToLowerInvariant(),
};
string Sorted(IEnumerable<string> names)
{
    var list = names.Order(StringComparer.Ordinal).ToList();
    return list.Count > 0 ? string.Join(", ", list) : "none";
}

// Who must act on each error code. The exit code of an executor follows the same split.
string WhoActs(ErrorCode code) => code switch
{
    ErrorCode.MalformedRequest => "fix the code that builds the request",
    ErrorCode.PolicyValidation => "change the policy",
    ErrorCode.UnsupportedContainment => "choose a backend that this host has",
    ErrorCode.BackendUnavailable => "the host or this MXC build lacks something; no request change helps",
    ErrorCode.BackendError => "it failed while running; read the message",
    _ => "check the container ID and its state",
};

// Runs one step. A success prints what the step returns; an MXC error prints its code, who must
// act, and its message. Any other exception is a bug in this program, so it stops the program.
List<MxcException> errors = [];
void Attempt(string label, Func<string> action)
{
    try
    {
        Say($"{label}: {action()}");
    }
    catch (MxcException error)
    {
        errors.Add(error);
        Say($"{label}: {Code(error.Code)}, {WhoActs(error.Code)}");
        Detail(error.Message);
    }
}

string Yes(bool value) => value ? "yes" : "no";
string Probed(ProbeOutput output) =>
    output.Error is { } error ? $"refused: {error}" : $"tier {Tier(output.Tier)}, {output.Warnings.Count} warning(s)";
string Validated(ValidationResult result) => $"passes, {result.Warnings.Length} warning(s)";
string Ran(ExecutionResult result)
{
    var stderr = result.Stderr.Trim().Split('\n')[0].TrimEnd('\r');
    return $"ran, exit {result.ExitCode}{(stderr.Length > 0 ? $"; stderr: {stderr}" : "")}";
}

var echo = windows ? "cmd.exe /d /c echo hi" : "echo hi";
ContainerRequest Request(string command, FilesystemPolicy? filesystem = null) =>
    new(command) { Filesystem = filesystem, TimeoutMs = 30_000 };
var allowAll = new NetworkPolicy
{
    Egress = new NetworkEgressPolicy { Default = NetworkAction.Allow },
    Ingress = new NetworkIngressPolicy { Default = NetworkAction.Allow, HostLoopback = NetworkAction.Allow },
};

Console.WriteLine("Part 1. What this host can run");
var support = MxcPlatform.GetPlatformSupport();
var methods = Sorted(support.AvailableMethods.Select(Backend));
Say($"Platform support: {(support.IsSupported ? "supported" : $"not supported ({support.Reason})")}; backends {methods}");
var backends = MxcPlatform.GetAvailableBackends().OrderBy(backend => Backend(backend.Backend), StringComparer.Ordinal).ToList();
Say($"Available backends: {backends.Count}");
foreach (var backend in backends)
{
    Detail($"{Backend(backend.Backend)}: tier {Tier(backend.Tier)}; capabilities {Sorted(backend.Capabilities.Select(Capability))}; {backend.Warnings.Count} warning(s)");
    foreach (var warning in backend.Warnings) Detail($"  warning: {warning}");
}

Console.WriteLine("\nPart 2. Will ProcessContainer take this request? (probe, Windows only)");
var withoutSystemRoot = Request(echo);
withoutSystemRoot.Environment = new() { ["GREETING"] = "hi" };
if (windows)
{
    var host = MxcContainer.Probe();
    Say($"Probe the host: tier {Tier(host.Tier)}; deny paths {Yes(host.Probes.BaseContainerSupportsDenyPaths)}; "
        + $"enumerate paths {Yes(host.Probes.BaseContainerSupportsEnumeratePaths)}; "
        + $"IsolationSession {Yes(host.Probes.IsolationSessionAvailable)}");
    Say($"Probe a request that denies a folder: {Probed(MxcContainer.Probe(Request(echo,
        new FilesystemPolicy { ReadwritePaths = [workspace], DeniedPaths = [secret] })))}");
    Say($"Probe a request with a relative path: {Probed(MxcContainer.Probe(Request(echo, new FilesystemPolicy { ReadonlyPaths = ["workspace"] })))}");
    Say($"Probe a request whose environment has no SystemRoot: {Probed(MxcContainer.Probe(withoutSystemRoot))}");
    Attempt("Run that request", () => Ran(MxcContainer.Run(withoutSystemRoot)));
}
else
{
    try
    {
        MxcContainer.Probe();
        Say("Probe the host: answered");
    }
    catch (Exception error)
    {
        Say($"Probe the host: not on this OS ({error.Message})");
    }
    foreach (var label in new[] { "Probe a request that denies a folder", "Probe a request with a relative path",
        "Probe a request whose environment has no SystemRoot", "Run that request" })
    {
        Say($"{label}: skipped, Windows only");
    }
}

Console.WriteLine("\nPart 3. Dry-run lifecycle requests (validate)");
Attempt("Validate a WSLc provision", () => Validated(MxcLifecycle.ValidateProvision(new WslcProvisionRequest())));
Attempt("Validate a WSLc provision that denies a folder inside a mounted one", () => Validated(MxcLifecycle.ValidateProvision(
    new WslcProvisionRequest { Filesystem = new FilesystemPolicy { ReadwritePaths = [workspace], DeniedPaths = [secret] } })));
Attempt("Validate an IsolationSession provision", () =>
    Validated(MxcLifecycle.ValidateProvision(new IsolationSessionProvisionRequest(allowAll))));
Attempt("Validate starting a WSLc container that was never provisioned", () =>
    Validated(MxcLifecycle.ValidateStart(new ContainerId("wslc:0123456789abcdef0123456789abcdef"))));
Attempt("Validate starting an ID with no backend prefix", () => Validated(MxcLifecycle.ValidateStart(new ContainerId("not-an-id"))));
Attempt("Validate starting an ID with an unknown prefix", () => Validated(MxcLifecycle.ValidateStart(new ContainerId("abc:123"))));

Console.WriteLine("\nPart 4. When it fails anyway: who acts");
Attempt("An empty command", () => Ran(MxcContainer.Run(Request(""))));
if (windows)
{
    Attempt("A relative path in the policy", () =>
        Ran(MxcContainer.Run(Request(echo, new FilesystemPolicy { ReadonlyPaths = ["workspace"] }))));
}
else
{
    Attempt("A path with \"..\" in the policy", () =>
        Ran(MxcContainer.Run(Request(echo, new FilesystemPolicy { ReadonlyPaths = [$"{workspace}/../workspace"] }))));
}
Attempt("A backend from another OS", () =>
{
    var request = Request(echo);
    request.Containment = windows ? new Containment.Bubblewrap() : new Containment.ProcessContainer();
    return Ran(MxcContainer.Run(request));
});
Attempt("A granted folder that does not exist", () =>
    Ran(MxcContainer.Run(Request(echo, new FilesystemPolicy { ReadonlyPaths = [Path.Combine(here, "missing-folder")] }))));
Attempt("A program that does not exist", () => Ran(MxcContainer.Run(Request(Path.Combine(here, windows ? "missing.exe" : "missing-program")))));
var extra = errors.Count(error => error.Operation is not null || error.NativeCode is not null || error.Remediation is not null);
Say($"Errors with operation, nativeCode or remediation: {extra} of {errors.Count}");
