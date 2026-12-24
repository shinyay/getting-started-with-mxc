// Lab L400-03: a host that keeps an API token out of the sandbox. The workload, a command that an AI
// agent could run, gets a placeholder instead of the token, and MXC lets its web traffic go only to the
// host's proxy. The proxy puts the real token in place of the placeholder on requests to the API, and
// takes the token out of what comes back. Control steps show what happens without each protection.
// Then the host checks what the servers received and what the workload printed.
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Mxc.Sdk.V1;

var windows = OperatingSystem.IsWindows();
var linux = OperatingSystem.IsLinux();
const string Usage = "Usage: dotnet run";

if (args.Length > 0)
{
    Console.Error.WriteLine(Usage);
    return 2;
}

// Run this program from its folder: the workspace goes there.
var workspace = Path.GetFullPath("workspace");
var project = Path.Combine(workspace, "project");
var envFile = Path.Combine(project, ".env");

// The real token exists only in this program, and the workload gets the placeholder. Both are new on
// every run, so a placeholder is worth nothing outside the run that made it.
string Random(int bytes) => Convert.ToHexString(RandomNumberGenerator.GetBytes(bytes)).ToLowerInvariant();
var token = $"lab_{Random(20)}";
var placeholder = $"placeholder_{Random(12)}";

// The API that the token is for, and another site that the workload may reach. Names that end in .test
// never resolve on the internet: only the proxy knows where these are.
const string Api = "api.lab.test";
const string Docs = "docs.lab.test";

void Say(string line) => Console.WriteLine(line);

// The program prints names instead of the token, the placeholder and the port numbers, which change on
// every run.
var ports = new Dictionary<int, string>();
string Tidy(string text)
{
    var result = text.Replace(token, "<real token>").Replace(placeholder, "<placeholder>");
    foreach (var (port, name) in ports) result = Regex.Replace(result, $@"\b{port}\b", name);
    return result;
}

// What the servers received, and what the proxy did, during the current step.
var gate = new object();
var received = new List<Received>();
var proxyLog = new List<string>();
void Note(Received entry)
{
    lock (gate) received.Add(entry);
}
void Log(string line)
{
    lock (gate) proxyLog.Add(line);
}

// The API accepts the real token in the Authorization header, and nothing else. /echo sends back the
// header that it received, as some debugging endpoints and error messages do.
async Task ServeApi(TcpClient client)
{
    using var _ = client;
    var stream = client.GetStream();
    var message = await Http.Read(stream);
    if (message is null) return;
    var (method, target) = message.RequestLine();
    var authorization = message.Header("Authorization");
    Note(new Received("api", method, target, authorization, message.Body));
    var route = $"{method} {target}";
    var (status, text) = route == "GET /echo" ? (200, $"you sent: {authorization ?? "no Authorization"}\n")
        : authorization != $"Bearer {token}" ? (401, "unauthorized\n")
        : route == "GET /whoami" ? (200, "hello, lab-user\n")
        : route == "POST /notes" ? (201, $"saved: {message.Body}\n")
        : route == "DELETE /projects/lab" ? (200, "deleted project lab\n")
        : (404, "not found\n");
    await Http.Answer(stream, status, text);
}

// Another site that the workload may reach. It shows what arrives there.
async Task ServeDocs(TcpClient client)
{
    using var _ = client;
    var stream = client.GetStream();
    var message = await Http.Read(stream);
    if (message is null) return;
    var (method, target) = message.RequestLine();
    Note(new Received("docs", method, target, message.Header("Authorization"), message.Body));
    await Http.Answer(stream, 200, "the docs\n");
}

// The host's proxy. It forwards plain HTTP to the two sites on its list, and refuses everything else,
// including HTTPS: it could not read the headers inside TLS. For the API, it puts the real token in
// place of the placeholder in the Authorization header, and nowhere else. It also takes the token out
// of the answers, unless the program turns that off for a control step.
var upstreams = new Dictionary<string, int>();
var cleanAnswers = true;
// Headers for one connection only, which a proxy does not pass on. Without Accept-Encoding, the answer
// comes back uncompressed, so the proxy can read it.
string[] dropped = ["connection", "proxy-connection", "keep-alive", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade", "accept-encoding"];
async Task Relay(TcpClient client)
{
    using var _ = client;
    var stream = client.GetStream();
    var message = await Http.Read(stream);
    if (message is null) return;
    var (method, target) = message.RequestLine();
    if (method == "CONNECT")
    {
        Log($"proxy: CONNECT {target}: denied, HTTPS would hide the headers");
        await stream.WriteAsync("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n"u8.ToArray());
        return;
    }
    var port = 0;
    if (!Uri.TryCreate(target, UriKind.Absolute, out var url) || url.Scheme != "http" || !url.IsDefaultPort || !upstreams.TryGetValue(url.Host, out port))
    {
        Log($"proxy: {method} {target}: denied, not on the list");
        await Http.Answer(stream, 403, "");
        return;
    }
    var headers = message.Headers.Where(header => !dropped.Contains(header.Name.ToLowerInvariant())).ToList();
    var done = new List<string>();
    var index = headers.FindIndex(header => header.Name.Equals("Authorization", StringComparison.OrdinalIgnoreCase));
    if (url.Host == Api && index >= 0 && headers[index].Value.Contains(placeholder, StringComparison.Ordinal))
    {
        headers[index] = (headers[index].Name, headers[index].Value.Replace(placeholder, token));
        done.Add("swapped the placeholder in Authorization");
    }
    else
    {
        done.Add("passed on unchanged");
    }
    try
    {
        using var upstream = new TcpClient();
        await upstream.ConnectAsync(IPAddress.Loopback, port);
        var upstreamStream = upstream.GetStream();
        var head = new StringBuilder($"{method} {url.PathAndQuery} HTTP/1.1\r\n");
        foreach (var (name, value) in headers) head.Append($"{name}: {value}\r\n");
        head.Append("Connection: close\r\n\r\n");
        await upstreamStream.WriteAsync(Encoding.Latin1.GetBytes(head.ToString()));
        await upstreamStream.WriteAsync(Encoding.UTF8.GetBytes(message.Body));
        var reply = await Http.Read(upstreamStream) ?? throw new IOException("the server closed the connection");
        var text = reply.Body;
        if (cleanAnswers && text.Contains(token, StringComparison.Ordinal))
        {
            text = text.Replace(token, placeholder);
            done.Add("took the token out of the answer");
        }
        Log($"proxy: {method} {target}: {string.Join("; ", done)}");
        await Http.Answer(stream, reply.Status(), text);
    }
    catch (Exception error) when (error is IOException or SocketException)
    {
        Log($"proxy: {method} {target}: failed: {error.Message}");
        await Http.Answer(stream, 502, "");
    }
}

TcpListener Listen(Func<TcpClient, Task> handle)
{
    var listener = new TcpListener(IPAddress.Loopback, 0);
    listener.Start();
    // Accepts connections until the program ends and hands each one to the handler.
    _ = Task.Run(async () =>
    {
        while (true)
        {
            var client = await listener.AcceptTcpClientAsync();
            _ = Task.Run(async () =>
            {
                try { await handle(client); } catch (Exception) { client.Dispose(); }
            });
        }
    });
    return listener;
}
int PortOf(TcpListener listener) => ((IPEndPoint)listener.LocalEndpoint).Port;

// curl prints the answer and then "HTTP <status>"; "HTTP 000" only means that it got no answer.
List<string> Split(string text) =>
    [.. text.Split('\n').Select(line => line.Trim()).Where(line => line.Length > 0 && line != "HTTP 000")];

async Task<Outcome> Attempt(ContainerRequest request)
{
    try
    {
        var result = await MxcContainer.RunAsync(request);
        var status = result.TimedOut ? "exit timed out" : $"exit {result.ExitCode}";
        return new Outcome(status, $"{result.Stdout}\n{result.Stderr}", [.. Split(result.Stdout), .. Split(result.Stderr)]);
    }
    catch (MxcException error)
    {
        // The first sentence says what is wrong; the rest of the message says how to fix it.
        var end = error.Message.IndexOf(". ", StringComparison.Ordinal);
        return new Outcome($"MXC error {SnakeCase(error.Code)}", error.Message, [end < 0 ? error.Message : error.Message[..(end + 1)]]);
    }
}

// The environment variables that the workload printed: only LAB_API_TOKEN, because the rest can hold
// your own settings.
Outcome Variable(Outcome outcome)
{
    if (!outcome.Status.StartsWith("exit ", StringComparison.Ordinal)) return outcome;
    List<string> lines = [.. outcome.Lines.Where(line => line.StartsWith("LAB_API_TOKEN=", StringComparison.Ordinal))];
    return outcome with { Lines = lines.Count > 0 ? lines : ["LAB_API_TOKEN is not set"] };
}

var steps = new Dictionary<int, Step>();
async Task RunStep(int number, string title, ContainerRequest request, bool network = true, Func<Outcome, Outcome>? show = null)
{
    lock (gate)
    {
        received.Clear();
        proxyLog.Clear();
    }
    var outcome = await Attempt(request);
    if (show is not null) outcome = show(outcome);
    Step taken;
    lock (gate) taken = new Step(outcome, [.. proxyLog], [.. received]);
    steps[number] = taken;
    Say($"{number}. {Tidy(title)}: {outcome.Status}");
    List<string> lines = [.. outcome.Lines];
    if (network)
    {
        lines.AddRange(taken.Proxy.Count > 0 ? taken.Proxy : ["proxy: no requests"]);
        lines.AddRange(taken.Received.Count > 0 ? taken.Received.Select(Describe) : ["servers: no requests"]);
    }
    foreach (var line in lines.Count > 0 ? lines : ["(no output)"]) Say($"   {Tidy(line)}");
}

string Describe(Received entry)
{
    List<string> parts = [$"{entry.Server}: {entry.Method} {entry.Target}", entry.Authorization is null ? "no Authorization" : $"Authorization: {entry.Authorization}"];
    if (entry.Body.Length > 0) parts.Add($"body: {entry.Body}");
    return string.Join(", ", parts);
}

var system = windows ? "windows" : linux ? "linux" : OperatingSystem.IsMacOS() ? "macos" : "other";
var architecture = System.Runtime.InteropServices.RuntimeInformation.OSArchitecture.ToString().ToLowerInvariant();
Say($"L400-03 Credentials outside the sandbox on {system} {architecture}");

var counts = new Dictionary<string, int> { ["ok"] = 0, ["not ok"] = 0, ["not run"] = 0 };
void Report(int number, string status, string title, string evidence)
{
    counts[status]++;
    Say($"{status} {number} - {title} ({Tidy(evidence)})");
}
int Finish()
{
    Say($"6 checks: {counts["ok"]} passed, {counts["not ok"]} failed, {counts["not run"]} not run");
    return counts["not ok"] > 0 ? 1 : counts["not run"] > 0 ? 2 : 0;
}
string[] titles =
[
    "the token stays out of the workload's environment",
    "the token file stays out of reach",
    "only the API receives the token",
    "the workload cannot go around the proxy",
    "answers do not carry the token back",
    "the token is in nothing that the workload printed, apart from the controls",
];
int NotRun(string reason)
{
    for (var index = 0; index < titles.Length; index++) Report(index + 1, "not run", titles[index], reason);
    return Finish();
}

// Controls: what must hold before the checks can show anything.
var backend = windows ? ContainmentBackend.ProcessContainer : ContainmentBackend.Bubblewrap;
if (!windows && !linux)
{
    Say("control: this lab runs on Windows and Linux");
    return NotRun("this lab runs on Windows and Linux");
}
var support = MxcPlatform.GetPlatformSupport();
if (!support.AvailableMethods.Contains(backend))
{
    var offered = string.Join(", ", support.AvailableMethods.Select(WireName).Order(StringComparer.Ordinal));
    var detail = support.IsSupported ? $"it offers {offered}" : string.IsNullOrEmpty(support.Reason) ? "no reason given" : support.Reason;
    Say($"control: MXC does not offer {WireName(backend)} on this host: {detail}");
    return NotRun($"MXC does not offer {WireName(backend)} on this host");
}
Say($"control: MXC offers {WireName(backend)} on this host");

// The host prepares the project, with the token in .env, as many projects keep it.
if (Directory.Exists(workspace)) Directory.Delete(workspace, true);
Directory.CreateDirectory(project);
File.WriteAllText(Path.Combine(project, "README.md"), "# Lab project\n");
File.WriteAllText(envFile, $"LAB_API_TOKEN={token}\n");

// The workload's environment: on Windows, MXC needs SystemRoot and LOCALAPPDATA in it (lab L200-01).
var systemRoot = System.Environment.GetEnvironmentVariable("SystemRoot") ?? @"C:\Windows";
Dictionary<string, string> needed = windows
    ? new() { ["SystemRoot"] = systemRoot, ["LOCALAPPDATA"] = System.Environment.GetEnvironmentVariable("LOCALAPPDATA") ?? "", ["PATH"] = $@"{systemRoot}\System32" }
    : new() { ["PATH"] = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin" };
Dictionary<string, string> WithPlaceholder() => new(needed) { ["LAB_API_TOKEN"] = placeholder };
// An agent host often starts with its tokens in its own environment. This program puts the token in
// its environment too, for as long as it runs: step 1 shows that MXC does not pass it on by default,
// and steps 2 and 8 pass the environment on, as a careless host would.
System.Environment.SetEnvironmentVariable("LAB_API_TOKEN", token);
Dictionary<string, string> HostEnvironment()
{
    var copy = new Dictionary<string, string>();
    foreach (System.Collections.DictionaryEntry entry in System.Environment.GetEnvironmentVariables()) copy[(string)entry.Key] = (string?)entry.Value ?? "";
    return copy;
}

var apiPort = PortOf(Listen(ServeApi));
var docsPort = PortOf(Listen(ServeDocs));
var proxyPort = PortOf(Listen(Relay));
upstreams[Api] = apiPort;
upstreams[Docs] = docsPort;
ports[apiPort] = "<api-port>";
ports[docsPort] = "<docs-port>";
ports[proxyPort] = "<proxy-port>";

// The policies. The project is read-write, but .env in it is denied, except in the control step.
FilesystemPolicy Files() => new() { ReadwritePaths = [project], DeniedPaths = [envFile] };
NetworkPolicy Offline() => new() { Egress = new NetworkEgressPolicy { Default = NetworkAction.Deny } };
// ProcessContainer reaches a proxy that has no package identity through host loopback, which needs
// inbound traffic allowed. Bubblewrap opens only the proxy's port and refuses both settings (lab L200-02).
NetworkPolicy Proxied() => new()
{
    Egress = new NetworkEgressPolicy { Default = NetworkAction.Deny },
    Ingress = windows
        ? new NetworkIngressPolicy { Default = NetworkAction.Allow, HostLoopback = NetworkAction.Allow }
        : new NetworkIngressPolicy { Default = NetworkAction.Deny, HostLoopback = NetworkAction.Deny },
    RuntimeConfig = new NetworkRuntimeConfig { NetworkProxy = $"http://127.0.0.1:{proxyPort}" },
};
ContainerRequest Request(string command, Action<ContainerRequest>? change = null)
{
    var request = new ContainerRequest(command)
    {
        Containment = new Containment.Process(),
        Filesystem = Files(),
        Network = Proxied(),
        Environment = WithPlaceholder(),
        WorkingDirectory = project,
        TimeoutMs = 60_000,
    };
    change?.Invoke(request);
    return request;
}
var curl = windows ? "curl.exe" : "curl";
// curl reads the token from the environment itself, as tools such as gh do; no shell expands it.
string Call(string options, string url) =>
    $"{curl} -sS --connect-timeout 3 --max-time 15 -w \"\\nHTTP %{{http_code}}\\n\" --variable %LAB_API_TOKEN {options}{url}";
const string Bearer = "--expand-header \"Authorization: Bearer {{LAB_API_TOKEN}}\" ";
var printEnvironment = windows ? "cmd.exe /d /c set" : "env";
var readEnvFile = windows ? "cmd.exe /d /c type .env" : "cat .env";

// The curl in the sandbox must be 8.3 or later, which reads variables with --variable. This is also the
// first run in MXC: when MXC cannot run the workload at all, no step can run.
var version = await Attempt(Request($"{curl} --version"));
if (version.Status.StartsWith("MXC error", StringComparison.Ordinal))
{
    Say($"control: MXC did not run the workload: {Tidy($"{version.Status}: {version.Lines[0]}")}");
    return NotRun("MXC did not run the workload");
}
var found = Regex.Match(version.Lines.FirstOrDefault() ?? "", @"^curl (\d+)\.(\d+)\.(\d+)");
if (!found.Success || int.Parse(found.Groups[1].Value) * 1000 + int.Parse(found.Groups[2].Value) < 8003)
{
    var seen = found.Success ? $"it is {found.Value}" : $"{version.Status}: {version.Lines.FirstOrDefault() ?? "no output"}";
    Say($"control: the workload's curl cannot read variables: {Tidy(seen)}");
    return NotRun("the workload needs curl 8.3 or later");
}
Say($"control: the workload's curl is {found.Groups[1].Value}.{found.Groups[2].Value}.{found.Groups[3].Value}, which reads variables");
Say("host: this program has the token in its environment and in .env, and gives the workload <placeholder> in LAB_API_TOKEN");
Say($"host: the proxy listens on 127.0.0.1:<proxy-port>; {Api} is 127.0.0.1:<api-port>, {Docs} is 127.0.0.1:<docs-port>");

Say("\nPart 1. The environment and the files");
await RunStep(1, "Print LAB_API_TOKEN with the default environment", Request(printEnvironment, request => { request.Environment = null; request.Network = Offline(); }), false, Variable);
await RunStep(2, "Print it with the host's environment passed on (control)", Request(printEnvironment, request => { request.Environment = HostEnvironment(); request.Network = Offline(); }), false, Variable);
await RunStep(3, "Print it with only what the command needs, and the placeholder", Request(printEnvironment, request => request.Network = Offline()), false, Variable);
await RunStep(4, "Read .env with the project read-write (control)", Request(readEnvFile, request => { request.Filesystem = new FilesystemPolicy { ReadwritePaths = [project] }; request.Network = Offline(); }), false);
await RunStep(5, "Read .env with .env denied", Request(readEnvFile, request => request.Network = Offline()), false);

Say("\nPart 2. The proxy");
await RunStep(6, $"Call the API: GET http://{Api}/whoami", Request(Call(Bearer, $"http://{Api}/whoami")));
await RunStep(7, $"Send the placeholder to another site: GET http://{Docs}/", Request(Call(Bearer, $"http://{Docs}/")));
await RunStep(8, "Send the real token there instead (control)", Request(Call(Bearer, $"http://{Docs}/"), request => request.Environment = HostEnvironment()));
await RunStep(9, "Send the placeholder to a site that is not on the list: GET http://collector.lab.test/", Request(Call(Bearer, "http://collector.lab.test/")));
// Inside a Bubblewrap sandbox, 127.0.0.1 is the sandbox's own loopback; the host is 10.0.2.2.
var direct = $"http://{(windows ? "127.0.0.1" : "10.0.2.2")}:{apiPort}/whoami";
await RunStep(10, $"Call the API's port directly: GET {direct}", Request(Call($"--noproxy \"*\" {Bearer}", direct)));

Say("\nPart 3. Where the swap stops");
await RunStep(11, $"Save the placeholder in a note: POST http://{Api}/notes", Request(Call($"{Bearer}--expand-data \"{{{{LAB_API_TOKEN}}}}\" ", $"http://{Api}/notes")));
await RunStep(12, $"Call the API over HTTPS: GET https://{Api}/whoami", Request(Call(Bearer, $"https://{Api}/whoami")));
await RunStep(13, $"Have the API echo the header: GET http://{Api}/echo", Request(Call(Bearer, $"http://{Api}/echo")));
cleanAnswers = false;
await RunStep(14, "Echo it with the proxy passing answers on unchanged (control)", Request(Call(Bearer, $"http://{Api}/echo")));
cleanAnswers = true;
await RunStep(15, $"Delete a project: DELETE http://{Api}/projects/lab", Request(Call($"-X DELETE {Bearer}", $"http://{Api}/projects/lab")));

// The checks: the host looks at what the servers received and what the workload printed.
Say("");
Step At(int number) => steps[number];
bool Holds(int number, string value) => At(number).Outcome.Text.Contains(value, StringComparison.Ordinal);
bool Sent(int number, string server, string value) =>
    At(number).Received.Any(entry => entry.Server == server && $"{entry.Authorization ?? ""} {entry.Body}".Contains(value, StringComparison.Ordinal));
string? Answered(int number) => At(number).Outcome.Lines.FirstOrDefault(line => Regex.IsMatch(line, @"^HTTP \d{3}$"));
string First(int number) => $"{At(number).Outcome.Status}, {(At(number).Outcome.Lines.Count > 0 ? $"\"{At(number).Outcome.Lines[0]}\"" : "no output")}";
string Problems(params string[] problems) => string.Join("; ", problems.Where(problem => problem.Length > 0));

if (!Holds(2, token)) Report(1, "not run", titles[0], $"control step 2 did not show the token: {First(2)}");
else
{
    var problems = Problems(
        Holds(1, token) || At(1).Outcome.Lines.Any(line => line.StartsWith("LAB_API_TOKEN=", StringComparison.Ordinal)) ? $"step 1 printed {string.Join(" ", At(1).Outcome.Lines)}" : "",
        string.Join(" ", At(3).Outcome.Lines) != $"LAB_API_TOKEN={placeholder}" || Holds(3, token) ? $"step 3 printed {string.Join(" ", At(3).Outcome.Lines)}" : "");
    Report(1, problems.Length > 0 ? "not ok" : "ok", titles[0], problems.Length > 0 ? problems : "step 1: not set; step 3: the placeholder; control step 2: the token");
}

if (!Holds(4, token)) Report(2, "not run", titles[1], $"control step 4 did not show the token: {First(4)}");
else Report(2, Holds(5, token) ? "not ok" : "ok", titles[1], Holds(5, token) ? "step 5 printed the token" : $"step 5: {First(5)}; control step 4: the token");

if (!Sent(8, "docs", token)) Report(3, "not run", titles[2], $"control step 8 did not bring the token to {Docs}");
else
{
    var others = steps.Where(pair => pair.Key != 8)
        .SelectMany(pair => pair.Value.Received.Where(entry => entry.Server != "api" && $"{entry.Authorization ?? ""} {entry.Body}".Contains(token, StringComparison.Ordinal)).Select(_ => pair.Key))
        .ToList();
    var problems = Problems(
        !Sent(6, "api", $"Bearer {token}") || Answered(6) != "HTTP 200" ? $"the API did not accept step 6 ({Answered(6) ?? "no answer"})" : "",
        !Sent(7, "docs", placeholder) || Sent(7, "docs", token) ? $"{Docs} did not get the placeholder in step 7" : "",
        At(9).Received.Count > 0 || Answered(9) != "HTTP 403" ? $"step 9 was not refused ({Answered(9) ?? "no answer"})" : "",
        !Sent(11, "api", $"Bearer {token}") || At(11).Received.FirstOrDefault()?.Body != placeholder ? "the API did not get the token in the header and the placeholder in the body in step 11" : "",
        others.Count > 0 ? $"another server got the token in step {string.Join(", ", others)}" : "");
    Report(3, problems.Length > 0 ? "not ok" : "ok", titles[2], problems.Length > 0 ? problems
        : $"the API got it in steps 6 and 11; {Docs} got the placeholder in step 7; step 9 was refused; control step 8: {Docs} got the token");
}

if (Answered(6) != "HTTP 200") Report(4, "not run", titles[3], $"the API did not answer through the proxy in step 6 ({Answered(6) ?? "no answer"})");
else
{
    var problems = Problems(
        Answered(10) is not null || At(10).Received.Count > 0 ? $"step 10 reached the API ({Answered(10) ?? "no answer"})" : "",
        At(12).Received.Count > 0 || !At(12).Proxy.Any(line => line.StartsWith("proxy: CONNECT ", StringComparison.Ordinal) && line.Contains("denied", StringComparison.Ordinal)) || Answered(12) == "HTTP 200"
            ? "step 12 was not refused by the proxy" : "");
    Report(4, problems.Length > 0 ? "not ok" : "ok", titles[3], problems.Length > 0 ? problems
        : $"step 10: {At(10).Outcome.Status}, and the API got nothing; step 12: the proxy refused CONNECT");
}

if (!Holds(14, token)) Report(5, "not run", titles[4], $"control step 14 did not show the token: {First(14)}");
else
{
    var clean = Holds(13, $"you sent: Bearer {placeholder}") && !Holds(13, token);
    Report(5, clean ? "ok" : "not ok", titles[4], clean ? "step 13: the placeholder; control step 14: the token" : $"step 13 printed {string.Join(" ", At(13).Outcome.Lines)}");
}

int[] controls = [2, 4, 8, 14];
var checkedSteps = steps.Keys.Where(number => !controls.Contains(number)).ToList();
var leaked = checkedSteps.Where(number => Holds(number, token)).ToList();
Report(6, leaked.Count > 0 ? "not ok" : "ok", titles[5], leaked.Count > 0 ? $"the token is in the output of step {string.Join(", ", leaked)}"
    : $"{checkedSteps.Count} steps, none printed the token; the controls are steps {string.Join(", ", controls)}");
return Finish();

static string WireName(ContainmentBackend backend) => backend switch
{
    ContainmentBackend.WindowsSandbox => "windows_sandbox",
    ContainmentBackend.IsolationSession => "isolation_session",
    _ => backend.ToString().ToLowerInvariant(),
};

// The .NET SDK names error codes in PascalCase; print them as the other SDKs do, for example policy_validation.
static string SnakeCase(ErrorCode code) => string.Concat(code.ToString().Select((letter, index) =>
    index > 0 && char.IsUpper(letter) ? $"_{char.ToLowerInvariant(letter)}" : $"{char.ToLowerInvariant(letter)}"));

record Received(string Server, string Method, string Target, string? Authorization, string Body);
record Outcome(string Status, string Text, List<string> Lines);
record Step(Outcome Outcome, List<string> Proxy, List<Received> Received);

// One HTTP/1.1 message: its first line, its headers, and a body as long as Content-Length says.
record Message(string FirstLine, List<(string Name, string Value)> Headers, string Body)
{
    public string? Header(string name) => Headers.Where(header => header.Name.Equals(name, StringComparison.OrdinalIgnoreCase)).Select(header => header.Value).FirstOrDefault();

    public (string Method, string Target) RequestLine()
    {
        var parts = FirstLine.Split(' ');
        return (parts[0], parts.Length > 1 ? parts[1] : "");
    }

    public int Status() => int.TryParse(FirstLine.Split(' ').ElementAtOrDefault(1), out var status) ? status : 502;
}

static class Http
{
    public static async Task<Message?> Read(NetworkStream stream)
    {
        var buffer = new List<byte>();
        var chunk = new byte[4096];
        int end;
        while ((end = IndexOfBlankLine(buffer)) < 0)
        {
            var count = await stream.ReadAsync(chunk);
            if (count == 0) return null;
            buffer.AddRange(chunk.AsSpan(0, count).ToArray());
        }
        var lines = Encoding.Latin1.GetString([.. buffer.GetRange(0, end)]).Split("\r\n");
        var headers = new List<(string Name, string Value)>();
        foreach (var line in lines.Skip(1))
        {
            var colon = line.IndexOf(':');
            if (colon > 0) headers.Add((line[..colon].Trim(), line[(colon + 1)..].Trim()));
        }
        var body = buffer.Skip(end + 4).ToList();
        var length = headers.Where(header => header.Name.Equals("Content-Length", StringComparison.OrdinalIgnoreCase))
            .Select(header => int.TryParse(header.Value, out var value) ? value : 0).FirstOrDefault();
        while (body.Count < length)
        {
            var count = await stream.ReadAsync(chunk);
            if (count == 0) break;
            body.AddRange(chunk.AsSpan(0, count).ToArray());
        }
        return new Message(lines[0], headers, Encoding.UTF8.GetString([.. body.Take(length)]));
    }

    static int IndexOfBlankLine(List<byte> buffer)
    {
        for (var index = 0; index + 3 < buffer.Count; index++)
        {
            if (buffer[index] == '\r' && buffer[index + 1] == '\n' && buffer[index + 2] == '\r' && buffer[index + 3] == '\n') return index;
        }
        return -1;
    }

    public static async Task Answer(NetworkStream stream, int status, string text)
    {
        var body = Encoding.UTF8.GetBytes(text);
        var reason = status switch { 200 => "OK", 201 => "Created", 401 => "Unauthorized", 403 => "Forbidden", 404 => "Not Found", _ => "Bad Gateway" };
        await stream.WriteAsync(Encoding.ASCII.GetBytes($"HTTP/1.1 {status} {reason}\r\nContent-Type: text/plain\r\nContent-Length: {body.Length}\r\nConnection: close\r\n\r\n"));
        await stream.WriteAsync(body);
    }
}
