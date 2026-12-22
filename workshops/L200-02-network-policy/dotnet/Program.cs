using System.Collections.Concurrent;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Mxc.Sdk.V1;

var windows = OperatingSystem.IsWindows();

// curl prints "HTTP <status>" when it gets a response, and an error message when it does not.
string Fetch(string url, string options = "")
{
    var curl = windows ? "curl.exe" : "curl";
    var discard = windows ? "NUL" : "/dev/null";
    return $"{curl} -sS --connect-timeout 3 --max-time 15 -o {discard} -w \"HTTP %{{http_code}}\\n\" {options}{url}";
}

ContainerRequest Request(string command, NetworkPolicy? network = null, Action<ContainerRequest>? change = null)
{
    var request = new ContainerRequest(command)
    {
        Containment = new Containment.Process(),
        Network = network,
        TimeoutMs = 30_000,
    };
    change?.Invoke(request);
    return request;
}

List<NetworkPeerPolicy> Cloudflare(params string[] addresses) => [.. addresses.Select(address => new NetworkPeerPolicy($"{address}/32"))];
List<NetworkPortPolicy> Https() => [new NetworkPortPolicy { Protocol = NetworkProtocol.Tcp, Port = 443 }];
NetworkPolicy Egress(List<NetworkRulePolicy> allow, List<NetworkRulePolicy>? deny = null) =>
    new() { Egress = new NetworkEgressPolicy { Default = NetworkAction.Deny, Allow = allow, Deny = deny } };
var oneAddress = Egress([new NetworkRulePolicy { To = Cloudflare("1.1.1.1"), Ports = Https() }]);
var twoAddresses = Egress([new NetworkRulePolicy { To = Cloudflare("1.1.1.1", "1.0.0.1"), Ports = Https() }]);
var denyOne = Egress(twoAddresses.Egress!.Allow!, [new NetworkRulePolicy { To = Cloudflare("1.0.0.1") }]);
NetworkPolicy Only(NetworkAction egress, NetworkAction? inbound = null, NetworkAction? hostLoopback = null) => new()
{
    Egress = new NetworkEgressPolicy { Default = egress },
    Ingress = inbound is null && hostLoopback is null ? null : new NetworkIngressPolicy { Default = inbound, HostLoopback = hostLoopback },
};

// The address that DNS queries from a Bubblewrap sandbox go to. MXC sends them to slirp's
// forwarder, 10.0.2.3, when every nameserver of the host is a loopback address.
string? ResolverAddress()
{
    var text = File.Exists("/etc/resolv.conf") ? File.ReadAllText("/etc/resolv.conf") : "";
    var servers = text.Split('\n')
        .Select(line => line.Trim().Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries))
        .Where(fields => fields.Length > 1 && fields[0] == "nameserver")
        .Select(fields => fields[1]).ToList();
    bool Loopback(string address) => address.StartsWith("127.", StringComparison.Ordinal) || address == "::1";
    bool IPv4(string address) => IPAddress.TryParse(address, out var parsed) && parsed.AddressFamily == AddressFamily.InterNetwork;
    if (servers.Count > 0 && servers.All(Loopback) && servers.Any(IPv4)) return "10.0.2.3";
    return servers.FirstOrDefault(address => IPv4(address) && !Loopback(address));
}

// Port numbers and times change from run to run, so the program prints placeholders for them.
var placeholders = new Dictionary<int, string>();
string Tidy(string line)
{
    var result = Regex.Replace(line, @"after \d+ ms", "after <n> ms");
    foreach (var (port, name) in placeholders) result = Regex.Replace(result, $@"\b{port}\b", name);
    return result;
}

// "HTTP 000" only means that curl got no response; its error message says why.
List<string> Split(string text) =>
    text.Split('\n').Select(line => line.Trim()).Where(line => line.Length > 0 && line != "HTTP 000").ToList();

// The .NET SDK names error codes in PascalCase; print them as the other SDKs do, for example backend_error.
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
    List<string> lines = [.. outcome.Lines.Concat(extra).Select(Tidy)];
    foreach (var line in lines.Count > 0 ? lines : ["(no output)"]) Console.WriteLine($"   {line}");
}

void Skip(int step, string title, string reason) => Console.WriteLine($"{step}. {title}: skipped ({reason})");

TcpListener Listen()
{
    var listener = new TcpListener(IPAddress.Loopback, 0);
    listener.Start();
    return listener;
}
int PortOf(TcpListener listener) => ((IPEndPoint)listener.LocalEndpoint).Port;

// A port that is free on the host now, for the server that runs inside the container.
int FreePort()
{
    var probe = Listen();
    var port = PortOf(probe);
    probe.Stop();
    return port;
}

// Reads an HTTP request head. Returns its first line and any bytes that came after the head.
async Task<(string FirstLine, byte[] After)> ReadHead(NetworkStream stream)
{
    var buffer = new List<byte>();
    var chunk = new byte[4096];
    while (true)
    {
        var count = await stream.ReadAsync(chunk);
        if (count == 0) return ("", []);
        buffer.AddRange(chunk.AsSpan(0, count).ToArray());
        var text = Encoding.ASCII.GetString([.. buffer]);
        var end = text.IndexOf("\r\n\r\n", StringComparison.Ordinal);
        if (end >= 0) return (text[..text.IndexOf("\r\n", StringComparison.Ordinal)], [.. buffer.Skip(end + 4)]);
    }
}

// The host app's proxy. It tunnels HTTPS (CONNECT) to the destinations on its list and refuses the rest.
var allowList = new HashSet<string> { "example.com:443" };
var proxyLog = new ConcurrentQueue<string>();
async Task Relay(TcpClient client)
{
    using var _ = client;
    var stream = client.GetStream();
    var (firstLine, rest) = await ReadHead(stream);
    if (firstLine.Length == 0) return;
    var parts = firstLine.Split(' ');
    var forbidden = "HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n"u8.ToArray();
    if (parts.Length < 2 || parts[0] != "CONNECT" || !allowList.Contains(parts[1]))
    {
        proxyLog.Enqueue($"proxy: {string.Join(' ', parts.Take(2))} denied");
        await stream.WriteAsync(forbidden);
        return;
    }
    proxyLog.Enqueue($"proxy: CONNECT {parts[1]} allowed");
    var target = parts[1].Split(':');
    using var upstream = new TcpClient();
    await upstream.ConnectAsync(target[0], int.Parse(target[1]));
    var upstreamStream = upstream.GetStream();
    await stream.WriteAsync("HTTP/1.1 200 Connection Established\r\n\r\n"u8.ToArray());
    await upstreamStream.WriteAsync(rest);
    await Task.WhenAny(stream.CopyToAsync(upstreamStream), upstreamStream.CopyToAsync(stream));
}
List<string> ProxyRequests()
{
    List<string> lines = [];
    while (proxyLog.TryDequeue(out var line)) lines.Add(line);
    return lines.Count > 0 ? lines : ["proxy: no requests"];
}

// Accepts connections until the program ends and hands each one to a handler.
void Serve(TcpListener listener, Func<TcpClient, Task> handle) => _ = Task.Run(async () =>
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

// A server on the host's loopback.
async Task Greet(TcpClient client)
{
    using var _ = client;
    var stream = client.GetStream();
    await ReadHead(stream);
    await stream.WriteAsync("HTTP/1.1 200 OK\r\nContent-Length: 20\r\nConnection: close\r\n\r\nhello from the host\n"u8.ToArray());
}

// Node.js runs the server inside the container. Look for it the way a shell would.
string? FindNode()
{
    var file = windows ? "node.exe" : "node";
    return (System.Environment.GetEnvironmentVariable("PATH") ?? "")
        .Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries)
        .Select(folder => Path.Combine(folder, file))
        .FirstOrDefault(File.Exists);
}

// A server that runs inside the container for five seconds or until it answers one request.
ContainerRequest ContainerServer(string node, int port, NetworkPolicy network)
{
    var code = ("const s=require('http').createServer((q,r)=>{r.end('hello from the container\\n');console.log('served a request');s.close()});"
        + "s.listen(PORT,'127.0.0.1',()=>console.log('listening on 127.0.0.1:PORT'));"
        + "setTimeout(()=>{console.log('no client came');process.exit(3)},5000).unref()").Replace("PORT", port.ToString());
    // Node.js needs UI access on Windows (lab L200-03), and the sandbox must be able to read it.
    return Request($"\"{node}\" -e \"{code}\"", network, request =>
    {
        request.Filesystem = new FilesystemPolicy { ReadonlyPaths = { Path.GetDirectoryName(node)! } };
        request.Ui = windows ? new UiPolicy { Disable = false } : null;
    });
}

// The host tries to reach the container's server until the container exits.
async Task<string> Knock(int port, Task running)
{
    using var http = new HttpClient(new HttpClientHandler { UseProxy = false }) { Timeout = TimeSpan.FromMilliseconds(500) };
    while (!running.IsCompleted)
    {
        try
        {
            var reply = await http.GetStringAsync($"http://127.0.0.1:{port}/");
            return $"host: got \"{reply.Trim()}\"";
        }
        catch (Exception error) when (error is HttpRequestException or TaskCanceledException)
        {
            await Task.Delay(250);
        }
    }
    return "host: could not connect";
}

async Task Inbound(string? node, int step, string title, NetworkPolicy network)
{
    if (node is null)
    {
        Skip(step, title, "Node.js is not on PATH");
        return;
    }
    var port = FreePort();
    placeholders[port] = "<server-port>";
    var pending = Attempt(ContainerServer(node, port, network));
    var host = await Knock(port, pending);
    Print(step, title, await pending, host);
}

try
{
    var support = MxcPlatform.GetPlatformSupport();
    if (!support.IsSupported)
    {
        throw new InvalidOperationException(support.Reason ?? "MXC does not support this host.");
    }
    Console.WriteLine("MXC is supported on this host.");

    var hostServer = Listen();
    var proxy = Listen();
    var hostPort = PortOf(hostServer);
    var proxyPort = PortOf(proxy);
    placeholders[hostPort] = "<host-port>";
    placeholders[proxyPort] = "<proxy-port>";
    Serve(hostServer, Greet);
    Serve(proxy, Relay);

    Console.WriteLine("\nPart 1. No network policy");
    Print(1, "Fetch https://example.com", await Attempt(Request(Fetch("https://example.com"))));
    Print(2, "Fetch https://1.1.1.1", await Attempt(Request(Fetch("https://1.1.1.1"))));

    Console.WriteLine("\nPart 2. Allow an address and a port");
    Print(3, "Fetch https://1.1.1.1 with 1.1.1.1 port 443 allowed", await Attempt(Request(Fetch("https://1.1.1.1"), oneAddress)));
    Print(4, "Fetch http://1.1.1.1, port 80", await Attempt(Request(Fetch("http://1.1.1.1"), oneAddress)));
    Print(5, "Fetch https://1.0.0.1, another address", await Attempt(Request(Fetch("https://1.0.0.1"), oneAddress)));
    Print(6, "Fetch https://1.0.0.1 with both addresses allowed", await Attempt(Request(Fetch("https://1.0.0.1"), twoAddresses)));
    Print(7, "Fetch https://1.0.0.1 when a deny rule also names it", await Attempt(Request(Fetch("https://1.0.0.1"), denyOne)));

    Console.WriteLine("\nPart 3. Host names and DNS");
    Print(8, "Fetch https://one.one.one.one with both addresses allowed", await Attempt(Request(Fetch("https://one.one.one.one"), twoAddresses)));
    var resolver = windows ? null : ResolverAddress();
    if (resolver is not null)
    {
        var dns = new NetworkRulePolicy
        {
            To = [new NetworkPeerPolicy($"{resolver}/32")],
            Ports = [new NetworkPortPolicy { Protocol = NetworkProtocol.Any, Port = 53 }],
        };
        var withDns = Egress([.. twoAddresses.Egress!.Allow!, dns]);
        Print(9, "Fetch it again with DNS to the resolver allowed", await Attempt(Request(Fetch("https://one.one.one.one"), withDns)), $"DNS rule: {resolver}/32, port 53");
    }
    else
    {
        Skip(9, "Fetch it again with DNS to the resolver allowed", windows ? "Linux only" : "no IPv4 nameserver in /etc/resolv.conf");
    }

    Console.WriteLine("\nPart 4. The host's loopback");
    // Inside a Bubblewrap sandbox, 127.0.0.1 is the sandbox's own loopback; the host is 10.0.2.2.
    var hostUrl = $"http://{(windows ? "127.0.0.1" : "10.0.2.2")}:{hostPort}/";
    Print(10, "Fetch http://127.0.0.1:<host-port>/ with no network policy", await Attempt(Request(Fetch($"http://127.0.0.1:{hostPort}/"))));
    Print(11, $"Fetch {Tidy(hostUrl)} with outbound traffic allowed", await Attempt(Request(Fetch(hostUrl), Only(NetworkAction.Allow))));
    var loopbackAllowed = Only(NetworkAction.Deny, NetworkAction.Deny, NetworkAction.Allow);
    Print(12, "Fetch http://127.0.0.1:<host-port>/ with host loopback allowed", await Attempt(Request(
        $"{(windows ? "curl.exe" : "curl")} -sS --connect-timeout 3 --max-time 15 http://127.0.0.1:{hostPort}/", loopbackAllowed)));

    Console.WriteLine("\nPart 5. A server inside the container");
    var node = FindNode();
    await Inbound(node, 13, "Run a server in the container with host loopback denied", Only(NetworkAction.Deny));
    await Inbound(node, 14, "Run it with host loopback allowed", loopbackAllowed);
    await Inbound(node, 15, "Run it with inbound traffic allowed", Only(NetworkAction.Deny, NetworkAction.Allow, NetworkAction.Deny));

    Console.WriteLine("\nPart 6. Your own allowlisting proxy");
    var proxyUrl = $"http://127.0.0.1:{proxyPort}";
    // ProcessContainer reaches a proxy that has no package identity through host loopback, which needs
    // inbound traffic allowed. Bubblewrap opens only the proxy's port and refuses both settings.
    NetworkPolicy ProxyPolicy(bool forWindows)
    {
        var policy = forWindows
            ? Only(NetworkAction.Deny, NetworkAction.Allow, NetworkAction.Allow)
            : Only(NetworkAction.Deny, NetworkAction.Deny, NetworkAction.Deny);
        policy.RuntimeConfig = new NetworkRuntimeConfig { NetworkProxy = proxyUrl };
        return policy;
    }
    var viaProxy = ProxyPolicy(windows);
    Print(16, "Fetch https://example.com through the proxy", await Attempt(Request(Fetch("https://example.com"), viaProxy)), [.. ProxyRequests()]);
    Print(17, "Fetch https://github.com through the proxy", await Attempt(Request(Fetch("https://github.com"), viaProxy)), [.. ProxyRequests()]);
    Print(18, "Fetch https://example.com without the proxy", await Attempt(Request(Fetch("https://example.com", "--noproxy example.com "), viaProxy)), [.. ProxyRequests()]);
    var variables = await Attempt(Request(windows ? "cmd.exe /d /c set" : "env", viaProxy));
    List<string> proxyVariables = [.. variables.Lines.Where(line => Regex.IsMatch(line, "^[a-z_]*proxy=", RegexOptions.IgnoreCase)).Order(StringComparer.Ordinal)];
    Print(19, "Print the proxy variables in the container", variables with { Lines = proxyVariables.Count > 0 ? proxyVariables : ["no proxy variables"] });
    Print(20, $"Use the {(windows ? "Linux" : "Windows")} proxy policy instead", await Attempt(Request(Fetch("https://example.com"), ProxyPolicy(!windows))));
    var withRule = ProxyPolicy(windows);
    withRule.Egress!.Allow = [new NetworkRulePolicy { To = Cloudflare("1.1.1.1"), Ports = Https() }];
    Print(21, "Add a direct allow rule to the proxy policy", await Attempt(Request(Fetch("https://example.com"), withRule)));
    hostServer.Stop();
    proxy.Stop();
    return 0;
}
catch (Exception error)
{
    Console.Error.WriteLine(error.Message);
    return 1;
}

record Outcome(string Status, List<string> Lines);
