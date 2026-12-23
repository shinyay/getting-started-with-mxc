using System.Diagnostics;
using System.Globalization;
using Microsoft.Mxc.Sdk.V1;

// L300-02: keep one container for a whole task. The program provisions an IsolationSession
// container, runs several commands in it as the agent account that Windows created for it, stops
// and starts it again, and deprovisions it. The container keeps its files between commands.
var here = Directory.GetCurrentDirectory();
var workspace = Path.Combine(here, "workspace");
// The program keeps the container ID here while the container exists. MXC keeps no list of
// containers, so the ID is the only way to reach the container again.
var idFile = Path.Combine(workspace, "container-id.txt");
// A file of yours that the agent must not read: your temp folder is inside your profile.
var temp = Path.GetTempPath().TrimEnd(Path.DirectorySeparatorChar);
var secretFolder = Path.Combine(temp, "mxc-l300-02");
var secret = Path.Combine(secretFolder, "secret.txt");

// Print paths without the parts that differ between PCs.
string Shown(string text) => text.Replace(here, ".").Replace(temp, "%TEMP%");
var number = 0;
void Say(string text) => Console.WriteLine($"{++number}. {Shown(text)}");
void Detail(string text) => Console.WriteLine($"   {Shown(text)}");
string Seconds(Stopwatch watch) => $"{watch.Elapsed.TotalSeconds.ToString("F1", CultureInfo.InvariantCulture)} s";
List<string> Lines(string text) => text.Split('\n').Select(line => line.Trim()).Where(line => line.Length > 0).ToList();

// The .NET SDK names error codes in PascalCase; print them as the other SDKs do, for example stale_id.
string SnakeCase(ErrorCode code) => string.Concat(code.ToString().Select((letter, index) =>
    index > 0 && char.IsUpper(letter) ? $"_{char.ToLowerInvariant(letter)}" : $"{char.ToLowerInvariant(letter)}"));

// The first sentence of a message, or the part before the first colon or semicolon when it has one
// sentence.
string FirstPart(string message)
{
    var sentence = message.IndexOf(". ", StringComparison.Ordinal);
    if (sentence >= 0) return message[..(sentence + 1)];
    var breaks = new[] { message.IndexOf(": ", StringComparison.Ordinal), message.IndexOf("; ", StringComparison.Ordinal) }
        .Where(at => at >= 0)
        .ToList();
    return breaks.Count > 0 ? message[..breaks.Min()] : message;
}

// What an MXC error says: its code, the Windows error code when there is one, and the start of
// its message.
string Failure(MxcException error) =>
    $"{SnakeCase(error.Code)}{(error.NativeCode is { } native ? $" ({native})" : "")}: {FirstPart(error.Message)}";

// The only network posture that IsolationSession accepts: the backend cannot filter traffic, so
// the request must say that everything is allowed.
var allowAll = new NetworkPolicy
{
    Egress = new NetworkEgressPolicy { Default = NetworkAction.Allow },
    Ingress = new NetworkIngressPolicy { Default = NetworkAction.Allow, HostLoopback = NetworkAction.Allow },
};

ContainerId? id = null;
var deprovisioned = false;
var exitCode = 0;

try
{
    if (!OperatingSystem.IsWindows())
    {
        throw new InvalidOperationException("This lab needs IsolationSession, a Windows backend; this host is not Windows.");
    }
    Directory.CreateDirectory(workspace);
    Directory.CreateDirectory(secretFolder);
    File.WriteAllText(secret, "a secret of the signed-in user\r\n");

    // A container that an interrupted run left behind still exists: remove it first.
    if (File.Exists(idFile))
    {
        var leftover = new ContainerId(File.ReadAllText(idFile).Trim());
        MxcLifecycle.DeprovisionContainer(leftover);
        File.Delete(idFile);
        Console.WriteLine(Shown($"Found {idFile} from an earlier run: deprovisioned that container\n"));
    }

    Console.WriteLine("Part 1. Before you create anything");
    var available = MxcContainer.Probe().Probes.IsolationSessionAvailable;
    Say($"Can this host create isolation sessions: {(available ? "yes" : "no")}");
    if (!available)
    {
        throw new InvalidOperationException("This host cannot create isolation sessions. See the prerequisites of this lab.");
    }
    MxcLifecycle.ValidateProvision(new IsolationSessionProvisionRequest(allowAll));
    Say("Validate a provision request that allows all traffic: passes");
    var blockOutgoing = new NetworkPolicy
    {
        Egress = new NetworkEgressPolicy { Default = NetworkAction.Deny },
        Ingress = new NetworkIngressPolicy { Default = NetworkAction.Allow, HostLoopback = NetworkAction.Allow },
    };
    try
    {
        MxcLifecycle.ValidateProvision(new IsolationSessionProvisionRequest(blockOutgoing));
        Say("Validate a provision request that blocks outgoing traffic: passes");
    }
    catch (MxcException error)
    {
        Say($"Validate a provision request that blocks outgoing traffic: {Failure(error)}");
    }
    catch (ArgumentException error)
    {
        // The .NET SDK checks this rule itself and throws before the request reaches MXC.
        Say($"Validate a provision request that blocks outgoing traffic: ArgumentException: {FirstPart(error.Message)}");
    }

    Console.WriteLine("\nPart 2. Create the container");
    var watch = Stopwatch.StartNew();
    var provisioned = MxcLifecycle.ProvisionContainer(new IsolationSessionProvisionRequest(allowAll));
    var container = provisioned.ContainerId;
    id = container;
    File.WriteAllText(idFile, $"{container.Value}\n");
    var metadata = (IsolationSessionProvisionMetadata)provisioned.Metadata!;
    var shared = metadata.EphemeralWorkspacePath;
    Say($"Provision: agent account {metadata.AgentUserName} ({Seconds(watch)})");
    Detail($"shared folder: {shared}");
    Detail($"saved the container ID to {idFile}");

    // The host and the agent exchange files through the shared folder.
    File.Copy(Path.Combine("..", "tool", "count-lines.cmd"), Path.Combine(shared, "count-lines.cmd"));
    File.WriteAllText(Path.Combine(shared, "input.txt"), "2026-10,120\r\n2026-11,135\r\n2026-12,150\r\n");
    Say("Copy a tool and its input to the shared folder: count-lines.cmd, input.txt");

    watch.Restart();
    MxcLifecycle.StartContainer(container);
    Say($"Start ({Seconds(watch)})");

    // Runs one command in the container. Commands run as cmd.exe /c <command>.
    ExecutionResult Command(ExecutionRequest request)
    {
        request.TimeoutMs ??= 60_000;
        return MxcLifecycle.RunInContainer(container, request);
    }
    ExecutionResult InShared(string text) => Command(new ExecutionRequest(text) { WorkingDirectory = shared });
    string ExitAndOutput(ExecutionResult result) =>
        string.Join("; ", new[] { $"exit {result.ExitCode}" }.Concat(Lines(result.Stdout)).Concat(Lines(result.Stderr)));

    Console.WriteLine("\nPart 3. Several commands in one container");
    var whoami = Command(new ExecutionRequest("whoami & cd"));
    Say($"Who runs the commands: {string.Join(", in ", Lines(whoami.Stdout))}");
    var install = InShared(@"md ""%USERPROFILE%\tools"" && copy count-lines.cmd ""%USERPROFILE%\tools"" > NUL && echo installed count-lines.cmd in %USERPROFILE%\tools");
    Say($"Install the tool in the agent's profile: {ExitAndOutput(install)}");
    var use = InShared(@"call ""%USERPROFILE%\tools\count-lines.cmd"" input.txt > result.txt");
    var result = File.ReadAllText(Path.Combine(shared, "result.txt")).Trim();
    Say($"Use the tool; it writes result.txt in the shared folder: exit {use.ExitCode}; result.txt says \"{result}\"");
    var yours = Command(new ExecutionRequest($@"type ""{secret}"""));
    Say($"Read {secret}: {ExitAndOutput(yours)}");
    var everyone = Command(new ExecutionRequest(
        @"(echo written by the agent)> C:\Users\Public\mxc-l300-02.txt && type C:\Users\Public\mxc-l300-02.txt && del C:\Users\Public\mxc-l300-02.txt"));
    Say($@"Write in C:\Users\Public, which every user can write to: {ExitAndOutput(everyone)}");
    try
    {
        MxcLifecycle.ValidateProcess(container, new ExecutionRequest("echo %GREETING%") { Environment = new() { ["GREETING"] = "hello" } });
        Say("Set an environment variable: passes");
    }
    catch (MxcException error)
    {
        Say($"Set an environment variable: {Failure(error)}");
    }
    var greeting = Command(new ExecutionRequest("echo GREETING=%GREETING%")
    {
        Environment = new() { ["GREETING"] = "hello" },
        InheritDefaultEnvironment = true,
    });
    Detail($"with inheritDefaultEnvironment: {ExitAndOutput(greeting)}");

    Console.WriteLine("\nPart 4. Stop and start again");
    watch.Restart();
    MxcLifecycle.StopContainer(container);
    Say($"Stop ({Seconds(watch)})");
    try
    {
        Say($"Run a command while it is stopped: {ExitAndOutput(Command(new ExecutionRequest("whoami")))}");
    }
    catch (MxcException error)
    {
        Say($"Run a command while it is stopped: {Failure(error)}");
    }
    watch.Restart();
    MxcLifecycle.StartContainer(container);
    Say($"Start again ({Seconds(watch)})");
    var again = InShared(@"call ""%USERPROFILE%\tools\count-lines.cmd"" input.txt");
    Say($"Use the installed tool again: {ExitAndOutput(again)}");

    Console.WriteLine("\nPart 5. Deprovision");
    // The shared folder goes away with the container: collect the result first.
    File.Copy(Path.Combine(shared, "result.txt"), Path.Combine(workspace, "result.txt"), overwrite: true);
    Say($"Copy result.txt from the shared folder to {Path.Combine(workspace, "result.txt")}");
    watch.Restart();
    MxcLifecycle.DeprovisionContainer(container);
    deprovisioned = true;
    File.Delete(idFile);
    Say($"Deprovision ({Seconds(watch)})");
    Detail($"removed {idFile}");
    try
    {
        Say($"Run a command after deprovision: {ExitAndOutput(Command(new ExecutionRequest("whoami")))}");
    }
    catch (MxcException error)
    {
        Say($"Run a command after deprovision: {Failure(error)}");
    }
    Say($"The shared folder exists: {(Directory.Exists(shared) ? "yes" : "no")}");
}
catch (Exception error)
{
    Console.Error.WriteLine(error is MxcException mxc ? Failure(mxc) : error.Message);
    exitCode = 1;
}
finally
{
    // Whatever happened, do not leave a Windows account behind.
    if (id is { } leftover && !deprovisioned)
    {
        try
        {
            MxcLifecycle.DeprovisionContainer(leftover);
            File.Delete(idFile);
            Console.Error.WriteLine("Deprovisioned the container after the error.");
        }
        catch (MxcException error)
        {
            Console.Error.WriteLine($"Could not deprovision the container; its ID is in {Shown(idFile)}: {Failure(error)}");
        }
    }
    if (Directory.Exists(secretFolder)) Directory.Delete(secretFolder, recursive: true);
}
return exitCode;
