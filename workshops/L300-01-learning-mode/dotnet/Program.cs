using System.Text.Encodings.Web;
using System.Text.Json;
using Microsoft.Mxc.Sdk.V1;

// L300-01: find the least privilege that a tool needs, with Learning Mode. The program runs a small
// tool in ProcessContainer, records what the tool is denied (block) and everything it touches
// (allow), builds a policy from the record, and checks that policy without recording.
var here = Directory.GetCurrentDirectory();
var workspace = Path.Combine(here, "workspace");
string At(params string[] parts) => Path.Combine([workspace, .. parts]);
var report = At("project", "out", "report.txt");

// Every step runs the same tool in the project folder; only the policy and the capture mode change.
const string command = @"cmd.exe /d /c ..\tool\report.cmd";

// The record of a step goes to workspace\denials\<name>.json; MXC adds a run ID to the name.
ContainerRequest Request(Settings settings, string name) => new(command)
{
    Containment = new Containment.ProcessContainer
    {
        CaptureDenials = settings.Capture is { } mode
            ? new CaptureDenialsPolicy { Mode = mode, OutputPath = At("denials", $"{name}.json") }
            : null,
        Filesystem = settings.EnumeratePaths is { } paths ? new ProcessContainerFilesystemPolicy { EnumeratePaths = paths } : null,
    },
    Filesystem = settings.Filesystem,
    WorkingDirectory = At("project"),
    TimeoutMs = 60_000,
};

List<string> Split(string text) =>
    text.Split('\n').Select(line => line.Trim()).Where(line => line.Length > 0).ToList();

// Paths are printed relative to the folder the program runs in (.), so the output does not show
// where the lab is. The run ID in the name of a record differs on every run.
bool Inside(string resource) => resource.StartsWith(here + @"\", StringComparison.OrdinalIgnoreCase);
string Shorten(string resource) => Inside(resource) ? "." + resource[here.Length..] : resource;
string WithoutRunId(string file) =>
    System.Text.RegularExpressions.Regex.Replace(file, @"\.\d+_[0-9a-fA-F]+\.json$", ".<run-id>.json");

// The .NET SDK names error codes in PascalCase; print them as the other SDKs do, for example backend_unavailable.
string SnakeCase(ErrorCode code) => string.Concat(code.ToString().Select((letter, index) =>
    index > 0 && char.IsUpper(letter) ? $"_{char.ToLowerInvariant(letter)}" : $"{char.ToLowerInvariant(letter)}"));

// What the record says: where it is, how many denials it has, and the ones inside this folder.
List<string> Record(ExecutionResult result)
{
    var capture = result.OutputMetadata?.CaptureDenials;
    if (capture is null) return ["record: none"];
    List<string> lines = [$"record: {WithoutRunId(Shorten(capture.OutputPath))}, {capture.TotalDenials} denials"];
    using var document = JsonDocument.Parse(File.ReadAllText(capture.OutputPath));
    var denials = document.RootElement.GetProperty("denials").EnumerateArray().ToList();
    var listed = denials
        .Where(denial => denial.GetProperty("resourceType").GetString() == "file" && Inside(denial.GetProperty("resource").GetString()!))
        .Select(denial => (Path: Shorten(denial.GetProperty("resource").GetString()!), Access: denial.GetProperty("accessType").GetString()!))
        .OrderBy(denial => denial.Path, StringComparer.Ordinal)
        .ThenBy(denial => denial.Access, StringComparer.Ordinal)
        .ToList();
    lines.AddRange(listed.Select(denial => $"{denial.Access,-8} {denial.Path}"));
    lines.Add($"and {denials.Count - listed.Count} more outside this folder");
    return lines;
}

async Task Step(int number, string title, Settings settings)
{
    // Every step starts without the report, so that each one shows whether the tool can create it.
    File.Delete(report);
    try
    {
        var result = await MxcContainer.RunAsync(Request(settings, $"step{number}"));
        var status = result.TimedOut ? "exit timed out" : $"exit {result.ExitCode}";
        Console.WriteLine($"{number}. {title}: {status}");
        List<string> lines =
        [
            .. Split(result.Stdout),
            .. Split(result.Stderr),
            .. result.Warnings.Select(warning => $"warning: {warning}"),
            $"report.txt exists: {(File.Exists(report) ? "yes" : "no")}",
            .. Record(result),
        ];
        foreach (var line in lines) Console.WriteLine($"   {line}");
    }
    catch (MxcException error)
    {
        // The first sentence says what is wrong; the rest of the message says how to fix it.
        var end = error.Message.IndexOf(". ", StringComparison.Ordinal);
        Console.WriteLine($"{number}. {title}: MXC error {SnakeCase(error.Code)}");
        Console.WriteLine($"   {(end < 0 ? error.Message : error.Message[..(end + 1)])}");
    }
}

try
{
    // Learning Mode needs Windows ProcessContainer with native capture.
    var processContainer = MxcPlatform.GetAvailableBackends().FirstOrDefault(backend => backend.Backend == ContainmentBackend.ProcessContainer);
    if (processContainer is null || !processContainer.Capabilities.Contains(BackendCapability.CaptureDenials))
    {
        throw new InvalidOperationException("This lab needs Windows ProcessContainer with the captureDenials capability, which this host does not have.");
    }
    Console.WriteLine("This host can record denials: ProcessContainer has the captureDenials capability.");

    // The host app prepares the files. Only the tool runs inside MXC.
    if (Directory.Exists(workspace)) Directory.Delete(workspace, recursive: true);
    foreach (var folder in new[] { At("tool"), At("project", "data"), At("project", "out"), At("secrets"), At("denials") })
    {
        Directory.CreateDirectory(folder);
    }
    File.Copy(Path.Combine("..", "tool", "report.cmd"), At("tool", "report.cmd"));
    File.WriteAllText(At("project", "config.ini"), "title=Monthly sales\r\n");
    File.WriteAllText(At("project", "data", "sales.csv"), "month,amount\r\n2026-11,120\r\n");
    File.WriteAllText(At("secrets", "token.txt"), "token-123\r\n");

    FilesystemPolicy ToolOnly() => new() { ReadonlyPaths = { At("tool") } };

    Console.WriteLine("\nPart 1. Deny and record");
    await Step(1, "Run the tool with a grant for its own folder", new(ToolOnly(), Capture: CaptureDenialsMode.Block));

    Console.WriteLine("\nPart 2. Allow and record");
    await Step(2, "Run it again with mode allow", new(ToolOnly(), Capture: CaptureDenialsMode.Allow));

    Console.WriteLine("\nPart 3. Build the policy from the record");
    await Step(3, "Grant exactly the files in the record", new(
        new FilesystemPolicy
        {
            ReadonlyPaths = { At("tool"), At("project", "config.ini"), At("project", "data", "sales.csv") },
            ReadwritePaths = { report },
        },
        Capture: CaptureDenialsMode.Block));
    Settings Final(CaptureDenialsMode? capture) => new(
        new FilesystemPolicy
        {
            ReadonlyPaths = { At("tool"), At("project", "config.ini"), At("project", "data", "sales.csv") },
            ReadwritePaths = { At("project", "out") },
        },
        EnumeratePaths: [At("project"), At("project", "data")],
        Capture: capture);
    await Step(4, "Let it list the folders, and write in the out folder", Final(CaptureDenialsMode.Block));

    Console.WriteLine("\nPart 4. Check the policy without recording");
    await Step(5, "Run the final policy without captureDenials", Final(null));

    // The request of step 1, without captureDenials, for wxc-exec --audit.
    var config = new
    {
        version = "1.0.0",
        containment = "processcontainer",
        process = new { commandLine = command, cwd = At("project"), timeout = 60_000 },
        filesystem = new { readonlyPaths = new[] { At("tool") } },
    };
    var options = new JsonSerializerOptions { WriteIndented = true, Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
    File.WriteAllText(At("report-tool.json"), JsonSerializer.Serialize(config, options).ReplaceLineEndings("\n") + "\n");
    Console.WriteLine($"\nSaved the request of step 1 for wxc-exec: {Shorten(At("report-tool.json"))}");
}
catch (InvalidOperationException error)
{
    Console.Error.WriteLine(error.Message);
    return 1;
}
return 0;

// The policy of a step: the filesystem grants, the folders that the tool may list but not read
// (ProcessContainer only), and how to record denials (Block, Allow, or no recording).
record Settings(FilesystemPolicy Filesystem, List<string>? EnumeratePaths = null, CaptureDenialsMode? Capture = null);
