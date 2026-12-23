using System.Diagnostics;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Mxc.Sdk.V1;

var windows = OperatingSystem.IsWindows();
var workloadFolder = Path.GetFullPath(Path.Combine("..", "workload"));
var clock = Stopwatch.StartNew();

// Node.js runs the workload inside the container. Look for it the way a shell would.
string? FindNode()
{
    var file = windows ? "node.exe" : "node";
    return (System.Environment.GetEnvironmentVariable("PATH") ?? "")
        .Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries)
        .Select(folder => Path.Combine(folder, file))
        .FirstOrDefault(File.Exists);
}
var node = FindNode();

// Without --preserve-symlinks-main, Node.js on Windows looks up the script's real path, folder by
// folder from C:\, and fails with EPERM on the folders that the container cannot read.
string Workload(string mode) => $"\"{node}\" --preserve-symlinks-main workload.cjs {mode}";

ContainerRequest Request(string command, Action<ContainerRequest>? change = null)
{
    var request = new ContainerRequest(command)
    {
        Containment = new Containment.Process(),
        Filesystem = new FilesystemPolicy { ReadonlyPaths = [workloadFolder, Path.GetDirectoryName(node)!] },
        WorkingDirectory = workloadFolder,
        // Node.js needs UI access on Windows (lab L200-03).
        Ui = windows ? new UiPolicy { Disable = false } : null,
        TimeoutMs = 30_000,
    };
    change?.Invoke(request);
    return request;
}

string Status(int exitCode, bool timedOut) => timedOut ? "timed out" : $"exit {exitCode}";

void Print(int step, string title, string status, IEnumerable<string> lines)
{
    Console.WriteLine($"{step}. {title}: {status}");
    List<string> list = [.. lines];
    foreach (var line in list.Count > 0 ? list : ["(no output)"]) Console.WriteLine($"   {line}");
}

void Skip(int step, string title, string reason) => Console.WriteLine($"{step}. {title}: skipped ({reason})");

// The .NET SDK names error codes in PascalCase; print them as the other SDKs do, for example unsupported_containment.
string SnakeCase(ErrorCode code) => string.Concat(code.ToString().Select((letter, index) =>
    index > 0 && char.IsUpper(letter) ? $"_{char.ToLowerInvariant(letter)}" : $"{char.ToLowerInvariant(letter)}"));

// The first sentence of an MXC error says what is wrong; the rest says how to fix it.
void Refused(int step, string title, MxcException error)
{
    var end = error.Message.IndexOf(". ", StringComparison.Ordinal);
    Print(step, title, $"MXC error {SnakeCase(error.Code)}", [end < 0 ? error.Message : error.Message[..(end + 1)]]);
}

List<string> LinesOf(string text) => [.. text.Split('\n').Select(line => line.TrimEnd('\r')).Where(line => line.Length > 0)];
IEnumerable<string> Labelled(string label, string text) => LinesOf(text).Select(line => $"{label}: {line}");

// How many ticks arrive depends on timing, so the programs print <n> for the last one.
string Ticks(List<string> lines)
{
    var counted = lines.Count >= 2 && lines.Select((line, index) => line == $"tick {index + 1}").All(same => same);
    return counted ? "stdout: tick 1 ... tick <n>" : $"stdout: {(lines.Count > 0 ? string.Join(", ", lines) : "(none)")}";
}

// Reads a stream line by line, and notes when each line arrived.
async Task Collect(Stream? stream, string label, List<Line> lines)
{
    if (stream is null) return;
    using var reader = new StreamReader(stream);
    while (await reader.ReadLineAsync() is { } text)
    {
        lock (lines) lines.Add(new Line(label, text, clock.ElapsedMilliseconds));
    }
}

List<string> Shown(List<Line> lines)
{
    lock (lines) return [.. lines.Select(line => $"{line.Label}: {line.Text}")];
}

// Turns what a terminal received into lines of text: drops the escape sequences, and the lines
// that the terminal drew a second time.
List<string> Screen(string text)
{
    var plain = Regex.Replace(text, @"\x1b\[\d*(;\d*)?[Hf]", "\n");
    plain = Regex.Replace(plain, @"\x1b\][^\x07\x1b]*(\x07|\x1b\\)", "");
    plain = Regex.Replace(plain, @"\x1b\[[0-?]*[ -/]*[@-~]", "");
    plain = Regex.Replace(plain, @"\x1b.", "");
    var seen = new HashSet<string>();
    return [.. Regex.Split(plain, @"[\r\n]+").Select(line => line.Trim()).Where(line => line.Length > 0 && seen.Add(line)).Select(line => $"terminal: {line}")];
}

string Snapshot(StringBuilder text)
{
    lock (text) return text.ToString();
}

async Task Terminal(int step, string title, Containment containment)
{
    try
    {
        using var terminal = MxcContainer.SpawnWithPty(Request(Workload("terminal"), request => request.Containment = containment),
            new SpawnWithPtyOptions { Size = new MxcPtySize(30, 100) });
        // Take the output before waiting, as with the other streams.
        var output = terminal.Output;
        var text = new StringBuilder();
        var reading = Task.Run(async () =>
        {
            var decoder = Encoding.UTF8.GetDecoder();
            var bytes = new byte[4096];
            var chars = new char[Encoding.UTF8.GetMaxCharCount(bytes.Length)];
            var resized = false;
            int count;
            while ((count = await output.ReadAsync(bytes)) > 0)
            {
                var length = decoder.GetChars(bytes, 0, count, chars, 0);
                lock (text) text.Append(chars, 0, length);
                // Once the workload has printed its size, make the terminal bigger.
                if (!resized && Snapshot(text).Contains("waiting for a resize"))
                {
                    resized = true;
                    terminal.Resize(new MxcPtySize(40, 120));
                }
            }
        });
        var result = await terminal.WaitAsync();
        await Task.WhenAny(reading, Task.Delay(2000));
        Print(step, title, Status(result.ExitCode, result.TimedOut), Screen(Snapshot(text)));
    }
    catch (MxcException error)
    {
        Refused(step, title, error);
    }
}

// Shows a string's characters other than ASCII as \uXXXX, so the output looks the same in any console.
string Visible(string text) => string.Concat(text.Select(letter => letter is >= ' ' and <= '~' ? $"{letter}" : $"\\u{(int)letter:X4}"));

try
{
    var support = MxcPlatform.GetPlatformSupport();
    if (!support.IsSupported)
    {
        throw new InvalidOperationException(support.Reason ?? "MXC does not support this host.");
    }
    Console.WriteLine("MXC is supported on this host.");
    if (node is null)
    {
        throw new InvalidOperationException("Node.js is not on PATH, and the workload runs with it.");
    }

    Console.WriteLine("\nPart 1. Run: wait for the end, then read everything");
    var captured = await MxcContainer.RunAsync(Request(Workload("streams")));
    Print(1, "Run and capture the output", Status(captured.ExitCode, captured.TimedOut),
        [.. Labelled("stdout", captured.Stdout), .. Labelled("stderr", captured.Stderr)]);
    var noInput = await MxcContainer.RunAsync(Request(Workload("stdin")));
    Print(2, "Run a command that reads stdin", Status(noInput.ExitCode, noInput.TimedOut), Labelled("stdout", noInput.Stdout));

    Console.WriteLine("\nPart 2. Spawn: read and write while it runs");
    {
        using var slow = await MxcContainer.SpawnAsync(Request(Workload("slow")));
        List<Line> lines = [];
        // Take the streams before waiting. Waiting drains the streams that nobody took, and taking one after that throws.
        var reading = Task.WhenAll(Collect(slow.StandardOutput, "stdout", lines), Collect(slow.StandardError, "stderr", lines));
        var result = await slow.WaitAsync();
        await reading;
        var first = lines.Find(line => line.Text == "first");
        var second = lines.Find(line => line.Text == "second");
        List<string> timing = first is null || second is null ? []
            : [second.At - first.At >= 1000 ? "\"second\" came 1 s or more after \"first\"" : "\"second\" came less than 1 s after \"first\""];
        Print(3, "Spawn and read the output as it comes", Status(result.ExitCode, result.TimedOut), [.. Shown(lines), .. timing]);
    }
    {
        using var reader = await MxcContainer.SpawnAsync(Request(Workload("stdin")));
        List<Line> replies = [];
        var replying = Collect(reader.StandardOutput, "stdout", replies);
        List<string> written = [];
        if (reader.StandardInput is { } input)
        {
            await input.WriteAsync("hello from the host\n"u8.ToArray());
            await input.FlushAsync();
            // Closing the stream gives the command end-of-file.
            input.Dispose();
            written.Add("wrote: hello from the host");
        }
        else
        {
            written.Add("stdin: none");
        }
        var result = await reader.WaitAsync();
        await replying;
        Print(4, "Spawn and write to stdin", Status(result.ExitCode, result.TimedOut), [.. written, .. Shown(replies)]);
    }

    Console.WriteLine("\nPart 3. One pipe for stdout and stderr");
    const string mergedTitle = "Spawn with one pipe for stdout and stderr";
    try
    {
        using var merged = MxcContainer.SpawnWithExtendedOptions(Request(Workload("streams")), new SpawnExtendedOptions { Stdio = SpawnStdio.MergedPipes });
        List<Line> lines = [];
        var stderr = merged.StandardError is null ? "stderr stream: none" : "stderr stream: separate";
        var reading = Collect(merged.StandardOutput, "stdout", lines);
        var result = await merged.WaitAsync();
        await reading;
        Print(5, mergedTitle, Status(result.ExitCode, result.TimedOut), [.. Shown(lines), stderr]);
    }
    catch (MxcException error)
    {
        Refused(5, mergedTitle, error);
    }

    Console.WriteLine("\nPart 4. A terminal");
    await Terminal(6, "Run in a terminal (PTY)", new Containment.Process());
    if (windows)
    {
        await Terminal(7, "Run in a terminal with ProcessContainer named", new Containment.ProcessContainer());
    }
    else
    {
        Skip(7, "Run in a terminal with ProcessContainer named", "Windows only");
    }

    Console.WriteLine("\nPart 5. Share this program's streams");
    {
        // Write everything above before the workload writes to the same stdout.
        Console.Out.Flush();
        using var sharing = MxcContainer.SpawnWithExtendedOptions(Request(Workload("inherit")), new SpawnExtendedOptions { Stdio = SpawnStdio.Inherit });
        var streams = sharing.StandardInput is null && sharing.StandardOutput is null && sharing.StandardError is null ? "none" : "some";
        var result = await sharing.WaitAsync();
        Print(8, "Share this program's streams (inherit)", Status(result.ExitCode, result.TimedOut), [$"streams to read: {streams}"]);
    }

    Console.WriteLine("\nPart 6. Timeouts and stopping");
    var timedRun = await MxcContainer.RunAsync(Request(Workload("ticks"), request => request.TimeoutMs = 10_000));
    Print(9, "Run with a 10-second timeout", Status(timedRun.ExitCode, timedRun.TimedOut), [Ticks(LinesOf(timedRun.Stdout))]);
    {
        using var timed = await MxcContainer.SpawnAsync(Request(Workload("ticks"), request => request.TimeoutMs = 10_000));
        List<Line> lines = [];
        var reading = Collect(timed.StandardOutput, "stdout", lines);
        var result = await timed.WaitAsync();
        await Task.WhenAny(reading, Task.Delay(2000));
        List<string> texts;
        lock (lines) texts = [.. lines.Select(line => line.Text)];
        Print(10, "Spawn with a 10-second timeout", Status(result.ExitCode, result.TimedOut), [Ticks(texts)]);
    }
    {
        using var ticking = await MxcContainer.SpawnAsync(Request(Workload("ticks")));
        var killedAfter = "(never)";
        using (var reader = new StreamReader(ticking.StandardOutput!))
        {
            while (await reader.ReadLineAsync() is { } line)
            {
                if (line == "tick 2")
                {
                    ticking.Kill();
                    killedAfter = line;
                    break;
                }
            }
        }
        var result = await ticking.WaitAsync();
        Print(11, "Spawn and kill it after tick 2", Status(result.ExitCode, result.TimedOut),
            [$"killed after: {killedAfter}", $"timed out: {(result.TimedOut ? "yes" : "no")}"]);
    }

    Console.WriteLine("\nPart 7. Text that is not ASCII");
    const string encodingTitle = "Print text that is not ASCII from cmd.exe";
    if (windows)
    {
        const string sent = "café 日本語";
        var asIs = await MxcContainer.RunAsync(Request($"cmd.exe /d /c echo {sent}"));
        var utf8 = await MxcContainer.RunAsync(Request($"cmd.exe /d /c \"chcp 65001 >nul & cmd.exe /d /c echo {sent}\""));
        Print(12, encodingTitle, Status(utf8.ExitCode, utf8.TimedOut), [
            $"sent: {Visible(sent)}",
            $"as is: {Visible(asIs.Stdout.Trim())}",
            $"after chcp 65001 in an outer cmd.exe: {Visible(utf8.Stdout.Trim())}",
        ]);
    }
    else
    {
        Skip(12, encodingTitle, "Windows only");
    }
    return 0;
}
catch (Exception error)
{
    Console.Error.WriteLine(error.Message);
    return 1;
}

record Line(string Label, string Text, long At);
