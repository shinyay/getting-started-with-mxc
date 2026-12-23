using System.Diagnostics;
using System.Globalization;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Mxc.Sdk.V1;

// L300-03: run Linux tools from a Windows program with WSLc. The program runs one-shot commands in
// an isolated Linux container, reaches a server in a container through a port mapping, and keeps a
// container for several commands behind MXC's built-in proxy, which lets out only what the policy
// allows.
var here = Directory.GetCurrentDirectory();
var workspace = Path.Combine(here, "workspace");
// The program keeps the container ID here while the container exists.
var idFile = Path.Combine(workspace, "container-id.txt");

// Print paths without the parts that differ between PCs.
string Shown(string text) => text.Replace(here, ".");
var number = 0;
void Say(string text) => Console.WriteLine($"{++number}. {Shown(text)}");
void Detail(string text) => Console.WriteLine($"   {Shown(text)}");
string Seconds(Stopwatch watch) => $"{watch.Elapsed.TotalSeconds.ToString("F1", CultureInfo.InvariantCulture)} s";
List<string> Lines(string text) => text.Split('\n').Select(line => line.Trim()).Where(line => line.Length > 0).ToList();

// The .NET SDK names error codes in PascalCase; print them as the other SDKs do, for example not_started.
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

string ExitOf(int exitCode, bool timedOut) => timedOut ? "timed out" : $"exit {exitCode}";

// WSLc mounts C:\a\b at /mnt/c/a/b. Show such a path with only its first and last folders.
string InContainer(string windowsPath) => $"/mnt/{char.ToLowerInvariant(windowsPath[0])}{windowsPath[2..].Replace('\\', '/')}";
string Shortened(string linuxPath)
{
    var parts = linuxPath.Split('/');
    return parts.Length > 6 ? string.Join("/", parts[..3].Append("...").Concat(parts[^2..])) : linuxPath;
}

// A port on 127.0.0.1 that nothing listens on now.
int FreePort()
{
    var listener = new TcpListener(IPAddress.Loopback, 0);
    listener.Start();
    var port = ((IPEndPoint)listener.LocalEndpoint).Port;
    listener.Stop();
    return port;
}

// No network at all: every default is deny, and there are no rules.
var isolated = new NetworkPolicy
{
    Egress = new NetworkEgressPolicy { Default = NetworkAction.Deny },
    Ingress = new NetworkIngressPolicy { Default = NetworkAction.Deny, HostLoopback = NetworkAction.Deny },
};

// Only HTTPS to 1.1.1.1 goes out, and the container may reach servers on the host's 127.0.0.1.
// Anything other than all-deny or all-allow puts the container behind the built-in proxy.
var proxied = new NetworkPolicy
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
    Ingress = new NetworkIngressPolicy { Default = NetworkAction.Deny, HostLoopback = NetworkAction.Allow },
};

ContainerRequest OneShot(string command, string image, Action<ContainerRequest>? change = null)
{
    var request = new ContainerRequest(command)
    {
        Containment = new Containment.Wslc { Image = image },
        Network = isolated,
        TimeoutMs = 120_000,
    };
    change?.Invoke(request);
    return request;
}

ContainerId? id = null;
var deprovisioned = false;
var exitCode = 0;
var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(6)).ToLowerInvariant();
// A server on the host's 127.0.0.1 that answers with this run's token. It answers on a plain TCP
// socket, because HttpListener checks the Host header, which names host.wslc.internal.
var hostServer = new TcpListener(IPAddress.Loopback, 0);
using var stopServing = new CancellationTokenSource();

async Task Answer(TcpClient client)
{
    using (client)
    {
        var stream = client.GetStream();
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
        // Read the request up to the blank line that ends its headers.
        var request = new StringBuilder();
        var buffer = new byte[1024];
        while (!request.ToString().Contains("\r\n\r\n") && request.Length < 8192)
        {
            var read = await stream.ReadAsync(buffer, timeout.Token);
            if (read == 0) break;
            request.Append(Encoding.ASCII.GetString(buffer, 0, read));
        }
        var body = Encoding.ASCII.GetBytes($"host says {token}\n");
        var head = Encoding.ASCII.GetBytes($"HTTP/1.0 200 OK\r\nContent-Type: text/plain\r\nContent-Length: {body.Length}\r\n\r\n");
        await stream.WriteAsync(head, timeout.Token);
        await stream.WriteAsync(body, timeout.Token);
    }
}

async Task Serve()
{
    while (true)
    {
        TcpClient client;
        try
        {
            client = await hostServer.AcceptTcpClientAsync(stopServing.Token);
        }
        catch (Exception error) when (error is OperationCanceledException or SocketException or ObjectDisposedException)
        {
            return;
        }
        _ = Task.Run(async () =>
        {
            try
            {
                await Answer(client);
            }
            catch (Exception error) when (error is IOException or SocketException or OperationCanceledException)
            {
                // The client went away or sent nothing; nothing to answer.
            }
        });
    }
}

try
{
    if (!OperatingSystem.IsWindows())
    {
        throw new InvalidOperationException("This lab needs WSLc, a Windows backend; this host is not Windows.");
    }
    Directory.CreateDirectory(workspace);

    // A container that an interrupted run left behind may still exist: remove it first.
    if (File.Exists(idFile))
    {
        var leftover = new ContainerId(File.ReadAllText(idFile).Trim());
        try
        {
            MxcLifecycle.DeprovisionContainer(leftover);
            Console.WriteLine(Shown($"Found {idFile} from an earlier run: deprovisioned that container\n"));
        }
        catch (MxcException error)
        {
            Console.WriteLine(Shown($"Found {idFile} from an earlier run: {Failure(error)}\n"));
        }
        File.Delete(idFile);
    }

    Console.WriteLine("Part 1. One-shot runs in an isolated container");
    var available = MxcPlatform.GetAvailableBackends().Any(entry => entry.Backend == ContainmentBackend.Wslc);
    Say($"Can this host run WSLc containers: {(available ? "yes" : "no")}");
    if (!available)
    {
        throw new InvalidOperationException("This host cannot run WSLc containers. See the prerequisites of this lab.");
    }

    const string input = "2026-10,120\n2026-11,135\n2026-12,150\n";
    File.WriteAllText(Path.Combine(workspace, "input.txt"), input);
    File.Delete(Path.Combine(workspace, "from-linux.txt"));
    var tools = string.Join("; ",
        "echo \"kernel: $(uname -sr)\"",
        ". /etc/os-release && echo \"distribution: $PRETTY_NAME\"",
        "echo \"user: $(id -un) (uid $(id -u))\"",
        "echo \"directory: $(pwd)\"",
        "awk -F, '{ total += $2 } END { print \"total: \" total }' input.txt > from-linux.txt",
        "if nc -z -w 3 1.1.1.1 443; then echo \"network: open\"; else echo \"network: blocked\"; fi");
    var watch = Stopwatch.StartNew();
    var linux = await MxcContainer.RunAsync(OneShot(tools, "alpine:latest", request =>
    {
        request.Filesystem = new FilesystemPolicy { ReadwritePaths = [workspace] };
        request.WorkingDirectory = workspace;
    }));
    Say($"Run Linux tools on a Windows folder (alpine:latest): {ExitOf(linux.ExitCode, linux.TimedOut)} ({Seconds(watch)})");
    foreach (var line in Lines(linux.Stdout))
    {
        if (line.StartsWith("directory: ", StringComparison.Ordinal))
        {
            var directory = line["directory: ".Length..];
            Detail($"directory: {Shortened(directory)}{(directory == InContainer(workspace) ? " (the workspace folder)" : "")}");
        }
        else
        {
            Detail(line);
        }
    }
    foreach (var line in Lines(linux.Stderr)) Detail($"stderr: {line}");
    var fromLinux = Path.Combine(workspace, "from-linux.txt");
    Detail($@"Windows reads workspace\from-linux.txt, which awk wrote from input.txt: {(File.Exists(fromLinux) ? $"\"{File.ReadAllText(fromLinux).Trim()}\"" : "missing")}");

    // With egress denied, MXC does not pull an image that the store does not have.
    watch.Restart();
    try
    {
        var python = await MxcContainer.RunAsync(OneShot("python3 --version", "python:3.12-alpine"));
        Say($"Run an image that you did not put in the store (python:3.12-alpine): {ExitOf(python.ExitCode, python.TimedOut)} ({Seconds(watch)})");
        foreach (var line in Lines(python.Stdout + python.Stderr)) Detail(line);
    }
    catch (MxcException error)
    {
        Say($"Run an image that you did not put in the store (python:3.12-alpine): {Failure(error)} ({Seconds(watch)})");
    }

    Console.WriteLine("\nPart 2. A port mapping");
    var port = FreePort();
    // BusyBox nc answers one connection and exits when the client closes it.
    const string serve = @"printf 'HTTP/1.0 200 OK\r\nContent-Length: 16\r\n\r\nhello from wslc\n' | nc -l -p 8080";
    watch.Restart();
    using (var server = await MxcContainer.SpawnAsync(OneShot(serve, "alpine:latest", request =>
        request.Containment = new Containment.Wslc { Image = "alpine:latest", PortMappings = [new WslcPortMapping(port, 8080)] })))
    {
        // Take the output stream before waiting. Waiting drains the streams that nobody took.
        var reading = server.StandardOutput is { } stdout ? new StreamReader(stdout).ReadToEndAsync() : Task.FromResult("");
        var waiting = server.WaitAsync();
        // The mapping exists only once the container runs, so ask again until the server answers.
        // HttpClient keeps a connection open for reuse, so nc would run on until the pool closes it.
        // PooledConnectionLifetime = 0 closes the connection as soon as the answer is read.
        using var http = new HttpClient(new SocketsHttpHandler { UseProxy = false, PooledConnectionLifetime = TimeSpan.Zero }) { Timeout = TimeSpan.FromSeconds(3) };
        http.DefaultRequestHeaders.ConnectionClose = true;
        var answer = "no answer";
        var answeredAfter = "";
        while (!waiting.IsCompleted && watch.Elapsed < TimeSpan.FromSeconds(60))
        {
            try
            {
                using var response = await http.GetAsync($"http://127.0.0.1:{port}/");
                answer = $"{(int)response.StatusCode} \"{(await response.Content.ReadAsStringAsync()).Trim()}\"";
                answeredAfter = Seconds(watch);
                break;
            }
            catch (Exception error) when (error is HttpRequestException or TaskCanceledException)
            {
                await Task.Delay(500);
            }
        }
        var served = await waiting;
        var output = await reading;
        Say($"Serve on port 8080 in the container, mapped to 127.0.0.1:<port> on Windows: {ExitOf(served.ExitCode, served.TimedOut)} ({Seconds(watch)})");
        Detail($"Windows asked http://127.0.0.1:<port>/ and got: {answer}{(answeredAfter.Length > 0 ? $" (after {answeredAfter})" : "")}");
        Detail($"the server in the container saw: {Lines(output).FirstOrDefault() ?? "(nothing)"}");
    }

    Console.WriteLine("\nPart 3. A container that keeps its state, behind the built-in proxy");
    hostServer.Start();
    var hostPort = ((IPEndPoint)hostServer.LocalEndpoint).Port;
    var serving = Serve();
    const string image = "curlimages/curl:latest";
    var validated = MxcLifecycle.ValidateProvision(new WslcProvisionRequest { Image = image, Network = proxied });
    Say($"Validate the provision request: passes, {validated.Warnings.Length} warning(s)");
    watch.Restart();
    var provisioned = MxcLifecycle.ProvisionContainer(new WslcProvisionRequest { Image = image, Network = proxied });
    var container = provisioned.ContainerId;
    id = container;
    File.WriteAllText(idFile, $"{container.Value}\n");
    Say($"Provision ({image}): {container.Value} ({Seconds(watch)})");
    Detail($"saved the container ID to {idFile}");
    watch.Restart();
    MxcLifecycle.StartContainer(container);
    Say($"Start ({Seconds(watch)})");

    ExecutionResult Command(string text) => MxcLifecycle.RunInContainer(container, new ExecutionRequest(text) { TimeoutMs = 60_000 });
    string Joined(ExecutionResult result) => string.Join("; ", Lines(result.Stdout + result.Stderr)) is { Length: > 0 } text ? text : "(no output)";

    var who = Command("id; echo kept > /tmp/state.txt && echo \"wrote /tmp/state.txt\"");
    Say($"Who runs the commands, and leave a file in /tmp: {ExitOf(who.ExitCode, who.TimedOut)}");
    foreach (var line in Lines(who.Stdout + who.Stderr)) Detail(line);
    // curl prints the proxy's answer to CONNECT and the server's HTTP status; 000 means there was no
    // answer. The last request ignores the proxy variables and tries to connect directly.
    var requests = Command(string.Join("\n",
        "check() { out=$(curl -s -o /dev/null -m 20 -w \"CONNECT %{http_connect}, HTTP %{http_code}\" \"$@\"); echo \"$out, curl exit $?\"; }",
        "for url in https://1.1.1.1/ https://1.0.0.1/ http://1.1.1.1/ https://www.microsoft.com/; do echo \"$url -> $(check \"$url\")\"; done",
        "echo \"https://1.1.1.1/ without the proxy -> $(check --noproxy '*' https://1.1.1.1/)\""));
    Say($"Five requests: {ExitOf(requests.ExitCode, requests.TimedOut)}");
    foreach (var line in Lines(requests.Stdout + requests.Stderr)) Detail(line);
    var loopback = Command($"curl -s -m 10 http://host.wslc.internal:{hostPort}/");
    var reply = Lines(loopback.Stdout).FirstOrDefault() ?? "(no reply)";
    Say($"Ask the host's server at host.wslc.internal: {ExitOf(loopback.ExitCode, loopback.TimedOut)}");
    Detail($"reply: {reply.Replace(token, "<token>")}{(reply == $"host says {token}" ? " (this run's token)" : "")}");
    var variables = Command("env | grep -i '_proxy=' | sort");
    Say($"The proxy variables of the commands: {ExitOf(variables.ExitCode, variables.TimedOut)}");
    // Group the variables that have the same value.
    var byValue = new List<(string Value, List<string> Names)>();
    foreach (var line in Lines(variables.Stdout))
    {
        var at = line.IndexOf('=');
        var value = line[(at + 1)..];
        var group = byValue.FindIndex(entry => entry.Value == value);
        if (group < 0) byValue.Add((value, [line[..at]]));
        else byValue[group].Names.Add(line[..at]);
    }
    foreach (var (value, names) in byValue) Detail($"{string.Join(", ", names)} = {value}");
    var kept = Command("cat /tmp/state.txt");
    Say($"Read /tmp/state.txt in the next command: {ExitOf(kept.ExitCode, kept.TimedOut)}; {Joined(kept)}");

    watch.Restart();
    MxcLifecycle.StopContainer(container);
    Say($"Stop ({Seconds(watch)})");
    try
    {
        var stopped = Command("cat /tmp/state.txt");
        Say($"Run a command while it is stopped: {ExitOf(stopped.ExitCode, stopped.TimedOut)}; {Joined(stopped)}");
    }
    catch (MxcException error)
    {
        Say($"Run a command while it is stopped: {Failure(error)}");
    }
    watch.Restart();
    MxcLifecycle.StartContainer(container);
    Say($"Start again ({Seconds(watch)})");
    var after = Command("cat /tmp/state.txt");
    Say($"Read /tmp/state.txt after the stop: {ExitOf(after.ExitCode, after.TimedOut)}; {Joined(after)}");

    watch.Restart();
    MxcLifecycle.DeprovisionContainer(container);
    deprovisioned = true;
    File.Delete(idFile);
    Say($"Deprovision ({Seconds(watch)})");
    try
    {
        var gone = Command("id");
        Say($"Run a command after deprovision: {ExitOf(gone.ExitCode, gone.TimedOut)}");
    }
    catch (MxcException error)
    {
        Say($"Run a command after deprovision: {Failure(error)}");
    }
    stopServing.Cancel();
    await serving;
}
catch (Exception error)
{
    Console.Error.WriteLine(error is MxcException mxc ? Failure(mxc) : error.Message);
    exitCode = 1;
}
finally
{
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
    stopServing.Cancel();
    hostServer.Stop();
}
return exitCode;
