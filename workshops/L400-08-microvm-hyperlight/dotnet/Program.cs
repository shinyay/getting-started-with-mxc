// Lab L400-08: a host that runs Linux commands in MicroVMs through the V1.Dev JSON API of MXC. MicroVM is an
// experimental backend: the host passes the opt-in as an argument, and it sends complete request JSON,
// because the typed V1 API has no MicroVM. The host captures one command, reads another while it runs,
// keeps one MicroVM for two commands, and asks for Hyperlight, which the SDKs of MXC 1.3.0 cannot run.
using System.Runtime.InteropServices;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Mxc.Sdk.V1;
using Dev = Microsoft.Mxc.Sdk.V1.Dev;

const string Usage = "Usage: dotnet run";
const string Version = "1.1.0-alpha";
const string Image = "mcr.microsoft.com/azurelinux/base/core:3.0";
const string Note = "written by the first exec";
const string FromGuest = "from the guest";
const int TimeoutMs = 60_000;

if (args.Length > 0)
{
    Console.Error.WriteLine(Usage);
    return 2;
}

// Run this program from its folder: the folder that the MicroVM writes to goes there.
var workspace = Path.GetFullPath("workspace");
var outFolder = Path.Combine(workspace, "out");

void Say(string line) => Console.WriteLine(line);
List<string> Split(string text) => [.. text.Split('\n').Select(line => line.Trim()).Where(line => line.Length > 0)];

// The path where the MicroVM sees a host folder: C:\a\b becomes /mnt/c/a/b.
string GuestPath(string hostPath) => $"/mnt/{char.ToLowerInvariant(hostPath[0])}/{hostPath[3..].Replace('\\', '/')}";

var jsonOptions = new JsonSerializerOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
string Json(object value) => JsonSerializer.Serialize(value, jsonOptions);
string Request(string commandLine) => Json(new
{
    version = Version,
    containment = "microvm",
    microvm = new { image = Image },
    process = new { commandLine, timeout = TimeoutMs },
});

var experimental = new Dev.JsonOptions { Experimental = true };
string Exited(int exitCode, bool timedOut) => timedOut ? "exit timed out" : $"exit {exitCode}";
Outcome Failure(MxcException error) => new($"MXC error {SnakeCase(error.Code)}", [error.Message], SnakeCase(error.Code));

async Task<Outcome> Capture(string json, bool optIn)
{
    try
    {
        var result = await Dev.MxcContainer.RunJsonAsync(json, new Dev.JsonOptions { Experimental = optIn });
        return new Outcome(Exited(result.ExitCode, result.TimedOut), [.. Split(result.Stdout), .. Split(result.Stderr)]);
    }
    catch (MxcException error)
    {
        return Failure(error);
    }
}

// Reads a stream line by line, and notes when each line arrived.
async Task<List<(string Text, long At)>> TimedLines(Stream? stream)
{
    List<(string Text, long At)> lines = [];
    if (stream is null) return lines;
    using var reader = new StreamReader(stream);
    while (await reader.ReadLineAsync() is { } line)
    {
        if (line.Trim().Length > 0) lines.Add((line.Trim(), Environment.TickCount64));
    }
    return lines;
}

async Task<Outcome> Spawned(string json)
{
    try
    {
        using var child = await Dev.MxcContainer.SpawnJsonAsync(json, experimental);
        var stdoutTask = TimedLines(child.StandardOutput);
        var stderrTask = TimedLines(child.StandardError);
        var stdout = await stdoutTask;
        var stderr = await stderrTask;
        var result = await child.WaitAsync();
        var first = stdout.FirstOrDefault(line => line.Text == "first");
        var lines = stdout.Select(line => line.Text == "second" && first.Text is not null
            ? $"second ({(line.At - first.At >= 1_000 ? "1 s or more" : "less than 1 s")} after first)" : line.Text);
        return new Outcome(Exited(result.ExitCode, result.TimedOut), [.. lines, .. stderr.Select(line => line.Text)]);
    }
    catch (MxcException error)
    {
        return Failure(error);
    }
}

async Task<Outcome> Phase(Func<string, Dev.JsonOptions?, Task<string>> operation, string json)
{
    try
    {
        return new Outcome(await operation(json, experimental), []);
    }
    catch (MxcException error)
    {
        return Failure(error);
    }
}

async Task<Outcome> Exec(string json)
{
    try
    {
        var result = await Dev.MxcLifecycle.RunInContainerJsonAsync(json, experimental);
        return new Outcome(Exited(result.ExitCode, result.TimedOut), [.. Split(result.Stdout), .. Split(result.Stderr)]);
    }
    catch (MxcException error)
    {
        return Failure(error);
    }
}

var system = OperatingSystem.IsWindows() ? "windows" : OperatingSystem.IsLinux() ? "linux" : OperatingSystem.IsMacOS() ? "macos" : "other";
var arch = RuntimeInformation.ProcessArchitecture.ToString().ToLowerInvariant();
Say($"L400-08 MicroVM and Hyperlight through the SDK on {system} {arch}");

Dictionary<string, int> counts = new() { ["ok"] = 0, ["not ok"] = 0, ["not run"] = 0 };
void Report(int number, string status, string title, string evidence)
{
    counts[status] += 1;
    Say($"{status} {number} - {title} ({evidence})");
}
int Finish()
{
    Say($"5 checks: {counts["ok"]} passed, {counts["not ok"]} failed, {counts["not run"]} not run");
    return counts["not ok"] > 0 ? 1 : counts["not run"] > 0 ? 2 : 0;
}
string[] titles =
[
    "MicroVM needs an opt-in that the JSON cannot give",
    "a captured run returns the output and the exit code at the end",
    "a spawned run hands over each line while the command runs",
    "a provisioned MicroVM keeps its state from one exec to the next, and its mapped folder reaches the host",
    "the SDK cannot run Hyperlight in MXC 1.3.0",
];

if (!OperatingSystem.IsWindows() || RuntimeInformation.ProcessArchitecture != Architecture.X64)
{
    Say("control: this lab runs on Windows x64");
    for (var index = 0; index < titles.Length; index++) Report(index + 1, "not run", titles[index], "this lab runs on Windows x64");
    return Finish();
}

Dictionary<int, Outcome> steps = [];
void Step(int number, string title, Outcome outcome)
{
    steps[number] = outcome;
    Say($"{number}. {title}: {outcome.Status}");
    foreach (var line in outcome.Lines) Say($"   {line}");
}
Outcome At(int number) => steps.TryGetValue(number, out var outcome) ? outcome : new Outcome("not run", []);
string First(int number) => At(number).Lines.Count > 0 ? $"{At(number).Status}: {At(number).Lines[0]}" : At(number).Status;

Say("\nPart 1. The opt-in");
Step(1, "Run a MicroVM request without the opt-in", await Capture(Request($"echo '{FromGuest}'"), optIn: false));

Say("\nPart 2. Create and run");
Step(2, "Capture a command that writes to stdout and stderr, then exits 3",
    await Capture(Request($"echo '{FromGuest}'; uname -s; echo 'to stderr' >&2; exit 3"), optIn: true));
// Without a hypervisor that the NVX agent can use, or without the NVX runtime, no MicroVM starts.
var unavailable = At(2).Code == "backend_unavailable";
string? written = null;
if (!unavailable)
{
    Step(3, "Spawn a command that prints a line, sleeps 2 s and prints another",
        await Spawned(Request("echo first; sleep 2; echo second; echo 'to stderr' >&2")));

    Say("\nPart 3. One MicroVM for several commands");
    if (Directory.Exists(workspace)) Directory.Delete(workspace, recursive: true);
    Directory.CreateDirectory(outFolder);
    var provisioned = await Phase(Dev.MxcLifecycle.ProvisionContainerJsonAsync, Json(new
    {
        version = Version,
        phase = "provision",
        containment = "microvm",
        microvm = new { image = Image },
        filesystem = new { readwritePaths = new[] { outFolder } },
    }));
    string? sandboxId = null;
    if (provisioned.Code is null)
    {
        using var response = JsonDocument.Parse(provisioned.Status);
        if (response.RootElement.TryGetProperty("result", out var result) && result.TryGetProperty("sandboxId", out var id))
        {
            sandboxId = id.GetString();
        }
        provisioned = provisioned with { Status = Regex.Replace(provisioned.Status, "microvm:[0-9a-f]{32}", "microvm:<32 hexadecimal digits>") };
    }
    Step(4, "Provision, with workspace/out read-write", provisioned);
    if (sandboxId is not null)
    {
        string Lifecycle(string name) => Json(new { version = Version, phase = name, sandboxId });
        string Command(string commandLine) => Json(new { version = Version, phase = "exec", sandboxId, process = new { commandLine, timeout = TimeoutMs } });
        try
        {
            Step(5, "Start", await Phase(Dev.MxcLifecycle.StartContainerJsonAsync, Lifecycle("start")));
            Step(6, "Exec: note the boot ID and a line in /root, write guest.txt to workspace/out, and exit 4", await Exec(Command(
                $"cat /proc/sys/kernel/random/boot_id > /root/boot.txt; echo '{Note}' > /root/note.txt; echo '{FromGuest}' > '{GuestPath(outFolder)}/guest.txt'; exit 4")));
            Step(7, "Exec: compare the boot ID, and read the note", await Exec(Command(
                "[ \"$(cat /proc/sys/kernel/random/boot_id)\" = \"$(cat /root/boot.txt)\" ] && echo \"the same boot as exec 1\" || echo \"another boot\"; cat /root/note.txt")));
            Step(8, "Stop", await Phase(Dev.MxcLifecycle.StopContainerJsonAsync, Lifecycle("stop")));
        }
        finally
        {
            Step(9, "Deprovision", await Phase(Dev.MxcLifecycle.DeprovisionContainerJsonAsync, Lifecycle("deprovision")));
        }
        var file = Path.Combine(outFolder, "guest.txt");
        written = File.Exists(file) ? File.ReadAllText(file).Trim() : null;
        Say($"   the host reads workspace/out/guest.txt: {written ?? "(no file)"}");
    }
}

Say("\nPart 4. Hyperlight");
Step(10, "Run a Hyperlight request through the SDK", await Capture(Json(new
{
    version = Version,
    containment = "hyperlight",
    hyperlight = new { runtime = "python" },
    process = new { commandLine = "print('hello from hyperlight')", timeout = TimeoutMs },
}), optIn: true));

Say("");
Report(1, At(1).Code == "backend_unavailable" && At(1).Lines.FirstOrDefault()?.Contains("experimental") == true ? "ok" : "not ok", titles[0], $"step 1: {First(1)}");
if (unavailable)
{
    foreach (var number in new[] { 2, 3, 4 }) Report(number, "not run", titles[number - 1], $"MXC cannot start a MicroVM on this host: {At(2).Lines.FirstOrDefault()}");
}
else
{
    Report(2, At(2).Status == "exit 3" && string.Join("|", At(2).Lines) == $"{FromGuest}|Linux|to stderr" ? "ok" : "not ok", titles[1],
        $"step 2: {At(2).Status}, {string.Join(", ", At(2).Lines)}");
    Report(3, At(3).Status == "exit 0" && string.Join("|", At(3).Lines) == "first|second (1 s or more after first)|to stderr" ? "ok" : "not ok", titles[2],
        $"step 3: {At(3).Status}, {string.Join(", ", At(3).Lines)}");
    List<string> problems = [.. new[]
    {
        !At(4).Status.Contains("\"sandboxId\":\"microvm:<32 hexadecimal digits>\"") ? $"step 4: {First(4)}" : "",
        At(5).Status != "{\"result\":{}}" ? $"step 5: {First(5)}" : "",
        At(6).Status != "exit 4" ? $"step 6: {First(6)}" : "",
        At(7).Status != "exit 0" || string.Join("|", At(7).Lines) != $"the same boot as exec 1|{Note}" ? $"step 7: {At(7).Status}, {string.Join(", ", At(7).Lines)}" : "",
        At(8).Status != "{\"result\":{}}" ? $"step 8: {First(8)}" : "",
        At(9).Status != "{\"result\":{}}" ? $"step 9: {First(9)}" : "",
        written != FromGuest ? $"guest.txt: {written ?? "(no file)"}" : "",
    }.Where(problem => problem.Length > 0)];
    Report(4, problems.Count > 0 ? "not ok" : "ok", titles[3], problems.Count > 0 ? string.Join("; ", problems)
        : "step 7: the same boot, and the note from step 6; the host read guest.txt");
}
Report(5, At(10).Code == "unsupported_containment" && At(10).Lines.FirstOrDefault()?.Contains("hyperlight") == true ? "ok" : "not ok", titles[4], $"step 10: {First(10)}");
return Finish();

// The .NET SDK names error codes in PascalCase; print them as the other SDKs do, for example policy_validation.
static string SnakeCase(ErrorCode code) => string.Concat(code.ToString().Select((letter, index) =>
    index > 0 && char.IsUpper(letter) ? $"_{char.ToLowerInvariant(letter)}" : $"{char.ToLowerInvariant(letter)}"));

record Outcome(string Status, List<string> Lines, string? Code = null);
