using Microsoft.Mxc.Sdk.V1;
using ToolsPolicy = Microsoft.Mxc.Sdk.V1.Policy.Filesystem;

var windows = OperatingSystem.IsWindows();
var workspace = Path.GetFullPath("workspace");
string At(params string[] parts) => Path.Combine([workspace, .. parts]);
var project = At("project");

// The policy for parts 1 to 3. Every step runs in the project folder.
FilesystemPolicy Grants(IEnumerable<string>? moreReadonly = null)
{
    var grants = new FilesystemPolicy
    {
        ReadwritePaths = { project, At("docs", "drafts"), At("shared"), At("project", "vault", "inbox") },
        ReadonlyPaths = { At("docs"), At("shared") },
        DeniedPaths = { At("project", "secrets"), At("project", "vault") },
    };
    grants.ReadonlyPaths.AddRange(moreReadonly ?? []);
    return grants;
}

ContainerRequest Request(string command, Action<ContainerRequest>? change = null)
{
    var request = new ContainerRequest(command)
    {
        Containment = new Containment.Process(),
        Filesystem = Grants(),
        WorkingDirectory = project,
        TimeoutMs = 30_000,
    };
    change?.Invoke(request);
    return request;
}

List<string> Split(string text) =>
    text.Split('\n').Select(line => line.Trim()).Where(line => line.Length > 0).ToList();

// The program prints paths relative to the folder it runs in (.), so the output does not show where the lab is.
var here = System.Environment.CurrentDirectory;
string Shorten(string line) => line.Replace(here, ".");

// The .NET SDK names error codes in PascalCase; print them as the other SDKs do, for example policy_validation.
string SnakeCase(ErrorCode code) => string.Concat(code.ToString().Select((letter, index) =>
    index > 0 && char.IsUpper(letter) ? $"_{char.ToLowerInvariant(letter)}" : $"{char.ToLowerInvariant(letter)}"));

async Task<Outcome> Attempt(ContainerRequest request)
{
    try
    {
        var result = await MxcContainer.RunAsync(request);
        var status = result.TimedOut ? "exit timed out" : $"exit {result.ExitCode}";
        return new Outcome(status, [.. Split(result.Stdout), .. Split(result.Stderr)]);
    }
    catch (MxcException error)
    {
        // The first sentence says what is wrong; the rest of the message says how to fix it.
        var end = error.Message.IndexOf(". ", StringComparison.Ordinal);
        return new Outcome($"MXC error {SnakeCase(error.Code)}", [end < 0 ? error.Message : error.Message[..(end + 1)]]);
    }
}

void Print(int step, string title, Outcome outcome, params string[] extra)
{
    Console.WriteLine($"{step}. {title}: {outcome.Status}");
    List<string> lines = [.. outcome.Lines.Select(Shorten), .. extra];
    foreach (var line in lines.Count > 0 ? lines : ["(no output)"]) Console.WriteLine($"   {line}");
}

void Skip(int step, string title) => Console.WriteLine($"{step}. {title}: skipped (Windows only)");

string Exists(params string[] parts) => $"{parts[^1]} exists: {(File.Exists(At(parts)) ? "yes" : "no")}";

// Part 4: a summary of the environment that `set` or `env` printed. Names are shown only for a
// short list, because the default environment on Windows holds your own variables.
Outcome Environment(Outcome outcome)
{
    if (!outcome.Status.StartsWith("exit", StringComparison.Ordinal)) return outcome;
    var variables = outcome.Lines.Where(line => line.Contains('=')).ToList();
    string Value(string name) =>
        variables.FirstOrDefault(line => line.StartsWith($"{name}=", StringComparison.Ordinal))?[(name.Length + 1)..] ?? "not set";
    List<string> summary = [$"variables: {variables.Count}; LAB_GREETING: {Value("LAB_GREETING")}; LAB_HOST_ONLY: {Value("LAB_HOST_ONLY")}"];
    if (variables.Count <= 10)
    {
        summary.Add($"names: {string.Join(", ", variables.Select(line => line.Split('=')[0]).Order(StringComparer.Ordinal))}");
    }
    return outcome with { Lines = summary };
}

// Part 1: each step tries one file. File is the file that a write step creates.
(string Title, string Windows, string Linux, string[]? File)[] part1 =
[
    ("Write notes.txt in the read-write folder", "cmd.exe /d /c echo note> notes.txt", "sh -c \"echo note > notes.txt\"", ["project", "notes.txt"]),
    ("Read secrets/token.txt in the denied subfolder", @"cmd.exe /d /c type secrets\token.txt", "sh -c \"cat secrets/token.txt\"", null),
    ("Read docs/guide.txt in the read-only folder", @"cmd.exe /d /c type ..\docs\guide.txt", "sh -c \"cat ../docs/guide.txt\"", null),
    ("Write docs/new.txt in the read-only folder", @"cmd.exe /d /c echo new> ..\docs\new.txt", "sh -c \"echo new > ../docs/new.txt\"", ["docs", "new.txt"]),
    ("Write docs/drafts/draft.txt, a read-write folder in the read-only one", @"cmd.exe /d /c echo draft> ..\docs\drafts\draft.txt", "sh -c \"echo draft > ../docs/drafts/draft.txt\"", ["docs", "drafts", "draft.txt"]),
    ("Write shared/shared.txt, a folder in both lists", @"cmd.exe /d /c echo shared> ..\shared\shared.txt", "sh -c \"echo shared > ../shared/shared.txt\"", ["shared", "shared.txt"]),
    ("Write vault/inbox/message.txt, a read-write folder in the denied one", @"cmd.exe /d /c echo message> vault\inbox\message.txt", "sh -c \"echo message > vault/inbox/message.txt\"", ["project", "vault", "inbox", "message.txt"]),
    ("Read vault/other.txt in the denied folder", @"cmd.exe /d /c type vault\other.txt", "sh -c \"cat vault/other.txt\"", null),
    ("Read outside.txt, which no grant covers", @"cmd.exe /d /c type ..\outside.txt", "sh -c \"cat ../outside.txt\"", null),
];

try
{
    var support = MxcPlatform.GetPlatformSupport();
    if (!support.IsSupported)
    {
        throw new InvalidOperationException(support.Reason ?? "MXC does not support this host.");
    }
    Console.WriteLine("MXC is supported on this host.");

    // The host app prepares the files. Only the commands run inside MXC.
    if (Directory.Exists(workspace)) Directory.Delete(workspace, recursive: true);
    foreach (var folder in new[] { At("project", "secrets"), At("project", "vault", "inbox"), At("docs", "drafts"), At("shared"), At("catalog"), At("tools") })
    {
        Directory.CreateDirectory(folder);
    }
    File.WriteAllText(At("project", "secrets", "token.txt"), "secret token\n");
    File.WriteAllText(At("docs", "guide.txt"), "Read me first.\n");
    File.WriteAllText(At("project", "vault", "other.txt"), "vault note\n");
    File.WriteAllText(At("outside.txt"), "outside note\n");
    File.WriteAllText(At("catalog", "item.txt"), "catalog item\n");
    File.WriteAllText(At("tools", "hello.cmd"), "@echo hello from a tool\r\n");
    File.WriteAllText(At("tools", "hello.sh"), "echo hello from a tool\n");
    // A variable that only the host process has. No step should see it.
    System.Environment.SetEnvironmentVariable("LAB_HOST_ONLY", "set by the host");

    Console.WriteLine("\nPart 1. Read-write, read-only and denied folders");
    for (var index = 0; index < part1.Length; index++)
    {
        var item = part1[index];
        var outcome = await Attempt(Request(windows ? item.Windows : item.Linux));
        Print(index + 1, item.Title, outcome, item.File is null ? [] : [Exists(item.File)]);
    }

    Console.WriteLine("\nPart 2. The working directory");
    Print(10, "Print the working directory of a request that names none",
        await Attempt(Request(windows ? "cmd.exe /d /c cd" : "pwd", request => request.WorkingDirectory = null)));

    Console.WriteLine("\nPart 3. A folder that can be listed but not read");
    var list = @"cmd.exe /d /c for %f in (..\catalog\*) do @echo %~nxf";
    void Enumerate(ContainerRequest request) => request.Containment = new Containment.ProcessContainer
    {
        Filesystem = new ProcessContainerFilesystemPolicy { EnumeratePaths = { At("catalog") } },
    };
    if (windows)
    {
        Print(11, "List catalog without enumeratePaths", await Attempt(Request(list)));
        Print(12, "List catalog with enumeratePaths", await Attempt(Request(list, Enumerate)));
        Print(13, "Read catalog/item.txt with enumeratePaths", await Attempt(Request(@"cmd.exe /d /c type ..\catalog\item.txt", Enumerate)));
    }
    else
    {
        Skip(11, "List catalog without enumeratePaths");
        Skip(12, "List catalog with enumeratePaths");
        Skip(13, "Read catalog/item.txt with enumeratePaths");
    }

    Console.WriteLine("\nPart 4. The environment");
    var show = windows ? "cmd.exe /d /c set" : "env";
    Print(14, "Run with the default environment", Environment(await Attempt(Request(show))));
    Print(15, "Run with only LAB_GREETING", Environment(await Attempt(Request(show,
        request => request.Environment = new() { ["LAB_GREETING"] = "hello" }))));
    if (windows)
    {
        Print(16, "Run with LAB_GREETING, SystemRoot and LOCALAPPDATA", Environment(await Attempt(Request(show,
            request => request.Environment = new()
            {
                ["LAB_GREETING"] = "hello",
                ["SystemRoot"] = System.Environment.GetEnvironmentVariable("SystemRoot")!,
                ["LOCALAPPDATA"] = System.Environment.GetEnvironmentVariable("LOCALAPPDATA")!,
            }))));
    }
    else
    {
        Skip(16, "Run with LAB_GREETING, SystemRoot and LOCALAPPDATA");
    }
    Print(17, "Run with LAB_GREETING added to the default environment", Environment(await Attempt(Request(show, request =>
    {
        request.Environment = new() { ["LAB_GREETING"] = "hello" };
        request.InheritDefaultEnvironment = true;
    }))));

    Console.WriteLine("\nPart 5. Grants for the tools on PATH");
    var tool = windows ? @"cmd.exe /d /c ..\tools\hello.cmd" : "sh ../tools/hello.sh";
    Print(18, "Run tools/hello without a grant for it", await Attempt(Request(tool)));
    // The helper reads PATH and other well-known variables from the environment that it is given.
    var tools = ToolsPolicy.GetAvailableToolsPolicy(new Dictionary<string, string?> { ["PATH"] = At("tools") });
    var withTools = await Attempt(Request(tool, request => request.Filesystem = Grants(tools.ReadonlyPaths)));
    List<string> found = [.. tools.ReadonlyPaths.Select(folder => $"read-only from the helper: {folder}")];
    Print(19, "Run it with the tools policy for PATH=workspace/tools", withTools with { Lines = [.. found, .. withTools.Lines] });
    return 0;
}
catch (Exception error)
{
    Console.Error.WriteLine(error.Message);
    return 1;
}

record Outcome(string Status, List<string> Lines);
