use std::error::Error;
use std::io::{self, Read, Write};
use std::net::{Ipv4Addr, Shutdown, SocketAddr, TcpListener, TcpStream};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use mxc_sdk::v1::policy::{
    FilesystemPolicy, NetworkAction, NetworkEgressPolicy, NetworkIngressPolicy, NetworkPeerPolicy,
    NetworkPolicy, NetworkPortPolicy, NetworkProtocol, NetworkRulePolicy, NetworkRuntimeConfig, UiPolicy,
};
use mxc_sdk::v1::{self, ContainerRequest, Containment, WaitResult};

const WINDOWS: bool = cfg!(windows);
const CURL: &str = if WINDOWS { "curl.exe" } else { "curl" };

// curl prints "HTTP <status>" when it gets a response, and an error message when it does not.
fn fetch(url: &str, options: &str) -> String {
    let discard = if WINDOWS { "NUL" } else { "/dev/null" };
    format!("{CURL} -sS --connect-timeout 3 --max-time 15 -o {discard} -w \"HTTP %{{http_code}}\\n\" {options}{url}")
}

fn request(command: &str, network: Option<NetworkPolicy>) -> ContainerRequest {
    ContainerRequest { containment: Containment::Process, network, timeout_ms: Some(30_000), ..ContainerRequest::new(command) }
}

fn rule(addresses: &[&str], ports: Option<Vec<NetworkPortPolicy>>) -> NetworkRulePolicy {
    let to = addresses.iter().map(|address| NetworkPeerPolicy::new(format!("{address}/32"))).collect();
    NetworkRulePolicy { to: Some(to), ports }
}

fn https() -> Option<Vec<NetworkPortPolicy>> {
    Some(vec![NetworkPortPolicy { protocol: Some(NetworkProtocol::Tcp), port: Some(443), end_port: None }])
}

fn egress(allow: Vec<NetworkRulePolicy>, deny: Option<Vec<NetworkRulePolicy>>) -> NetworkPolicy {
    let egress = NetworkEgressPolicy { default: Some(NetworkAction::Deny), allow: Some(allow), deny };
    NetworkPolicy { egress: Some(egress), ..Default::default() }
}

fn one_address() -> NetworkPolicy {
    egress(vec![rule(&["1.1.1.1"], https())], None)
}

fn two_addresses() -> NetworkPolicy {
    egress(vec![rule(&["1.1.1.1", "1.0.0.1"], https())], None)
}

fn deny_one() -> NetworkPolicy {
    egress(vec![rule(&["1.1.1.1", "1.0.0.1"], https())], Some(vec![rule(&["1.0.0.1"], None)]))
}

// An egress default, and optionally the inbound default and host loopback.
fn only(egress: NetworkAction, ingress: Option<(NetworkAction, NetworkAction)>) -> NetworkPolicy {
    NetworkPolicy {
        egress: Some(NetworkEgressPolicy { default: Some(egress), ..Default::default() }),
        ingress: ingress.map(|(default, host_loopback)| NetworkIngressPolicy {
            default: Some(default),
            host_loopback: Some(host_loopback),
        }),
        ..Default::default()
    }
}

// The address that DNS queries from a Bubblewrap sandbox go to. MXC sends them to slirp's
// forwarder, 10.0.2.3, when every nameserver of the host is a loopback address.
fn resolver_address() -> Option<String> {
    let text = std::fs::read_to_string("/etc/resolv.conf").unwrap_or_default();
    let servers: Vec<String> = text
        .lines()
        .filter_map(|line| {
            let mut fields = line.split_whitespace();
            (fields.next() == Some("nameserver")).then(|| fields.next().map(String::from)).flatten()
        })
        .collect();
    let loopback = |address: &str| address.starts_with("127.") || address == "::1";
    let ipv4 = |address: &str| address.parse::<Ipv4Addr>().is_ok();
    if !servers.is_empty() && servers.iter().all(|address| loopback(address)) && servers.iter().any(|address| ipv4(address)) {
        return Some("10.0.2.3".into());
    }
    servers.into_iter().find(|address| ipv4(address) && !loopback(address))
}

struct Outcome {
    status: String,
    lines: Vec<String>,
}

// "HTTP 000" only means that curl got no response; its error message says why.
fn split(bytes: &[u8]) -> Vec<String> {
    String::from_utf8_lossy(bytes)
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && *line != "HTTP 000")
        .map(String::from)
        .collect()
}

fn attempt(request: ContainerRequest) -> Outcome {
    match v1::run(request, Default::default()) {
        Ok(result) => {
            let status = match result.outcome {
                WaitResult::Exited(code) => format!("exit {code}"),
                WaitResult::TimedOut => "exit timed out".into(),
            };
            let mut lines = split(&result.stdout);
            lines.extend(split(&result.stderr));
            Outcome { status, lines }
        }
        Err(error) => {
            // The first sentence says what is wrong; the rest of the message says how to fix it.
            let message = match error.message.find(". ") {
                Some(end) => error.message[..=end].to_string(),
                None => error.message.clone(),
            };
            Outcome { status: format!("MXC error {}", error.code.as_str()), lines: vec![message] }
        }
    }
}

fn skip(step: u32, title: &str, reason: &str) {
    println!("{step}. {title}: skipped ({reason})");
}

// Replaces `number` where it is not part of a longer number.
fn replace_number(line: &str, number: &str, name: &str) -> String {
    let mut result = String::new();
    let mut rest = line;
    while let Some(index) = rest.find(number) {
        let digit = |c: Option<char>| c.is_some_and(|c| c.is_ascii_digit());
        let before = if index > 0 { rest[..index].chars().last() } else { result.chars().last() };
        let after = rest[index + number.len()..].chars().next();
        result.push_str(&rest[..index]);
        result.push_str(if digit(before) || digit(after) { number } else { name });
        rest = &rest[index + number.len()..];
    }
    result.push_str(rest);
    result
}

// "after 5003 ms" becomes "after <n> ms".
fn hide_time(line: &str) -> String {
    if let Some(start) = line.find("after ") {
        let digits = line[start + 6..].chars().take_while(char::is_ascii_digit).count();
        let end = start + 6 + digits;
        if digits > 0 && line[end..].starts_with(" ms") {
            return format!("{}after <n> ms{}", &line[..start], &line[end + 3..]);
        }
    }
    line.to_string()
}

// Port numbers and times change from run to run, so the program prints placeholders for them.
struct Lab {
    placeholders: Vec<(String, String)>,
}

impl Lab {
    fn tidy(&self, line: &str) -> String {
        let mut result = hide_time(line);
        for (port, name) in &self.placeholders {
            result = replace_number(&result, port, name);
        }
        result
    }

    fn print(&self, step: u32, title: &str, outcome: &Outcome, extra: &[String]) {
        println!("{step}. {title}: {}", outcome.status);
        let mut lines: Vec<String> = outcome.lines.iter().chain(extra).map(|line| self.tidy(line)).collect();
        if lines.is_empty() {
            lines.push("(no output)".into());
        }
        for line in lines {
            println!("   {line}");
        }
    }
}

fn listen() -> io::Result<TcpListener> {
    TcpListener::bind((Ipv4Addr::LOCALHOST, 0))
}

// A port that is free on the host now, for the server that runs inside the container.
fn free_port() -> io::Result<u16> {
    Ok(listen()?.local_addr()?.port())
}

// Reads an HTTP request head. Returns its first line and any bytes that came after the head.
fn read_head(stream: &mut TcpStream) -> io::Result<(String, Vec<u8>)> {
    let mut buffer = Vec::new();
    let mut chunk = [0u8; 4096];
    loop {
        let count = stream.read(&mut chunk)?;
        if count == 0 {
            return Ok((String::new(), Vec::new()));
        }
        buffer.extend_from_slice(&chunk[..count]);
        if let Some(end) = buffer.windows(4).position(|window| window == b"\r\n\r\n") {
            let head = String::from_utf8_lossy(&buffer[..end]).into_owned();
            let first_line = head.lines().next().unwrap_or("").to_string();
            return Ok((first_line, buffer[end + 4..].to_vec()));
        }
    }
}

// The host app's proxy. It tunnels HTTPS (CONNECT) to the destinations on its list and refuses the rest.
const ALLOW_LIST: [&str; 1] = ["example.com:443"];
type ProxyLog = Arc<Mutex<Vec<String>>>;

fn relay(mut client: TcpStream, log: &ProxyLog) -> io::Result<()> {
    let (first_line, rest) = read_head(&mut client)?;
    if first_line.is_empty() {
        return Ok(());
    }
    let parts: Vec<&str> = first_line.split(' ').collect();
    if parts.len() < 2 || parts[0] != "CONNECT" || !ALLOW_LIST.contains(&parts[1]) {
        log.lock().unwrap().push(format!("proxy: {} denied", parts[..parts.len().min(2)].join(" ")));
        return client.write_all(b"HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n");
    }
    log.lock().unwrap().push(format!("proxy: CONNECT {} allowed", parts[1]));
    let mut upstream = TcpStream::connect(parts[1])?;
    client.write_all(b"HTTP/1.1 200 Connection Established\r\n\r\n")?;
    upstream.write_all(&rest)?;
    let (mut from_client, mut to_upstream) = (client.try_clone()?, upstream.try_clone()?);
    let forward = thread::spawn(move || {
        let _ = io::copy(&mut from_client, &mut to_upstream);
        let _ = to_upstream.shutdown(Shutdown::Write);
    });
    let _ = io::copy(&mut upstream, &mut client);
    let _ = client.shutdown(Shutdown::Both);
    let _ = forward.join();
    Ok(())
}

fn proxy_requests(log: &ProxyLog) -> Vec<String> {
    let lines: Vec<String> = log.lock().unwrap().drain(..).collect();
    if lines.is_empty() {
        vec!["proxy: no requests".into()]
    } else {
        lines
    }
}

// A server on the host's loopback.
fn greet(mut stream: TcpStream) -> io::Result<()> {
    read_head(&mut stream)?;
    stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 20\r\nConnection: close\r\n\r\nhello from the host\n")
}

// Accepts connections until the program ends and hands each one to a handler.
fn serve<F>(listener: TcpListener, handle: F)
where
    F: Fn(TcpStream) -> io::Result<()> + Send + Sync + 'static,
{
    let handle = Arc::new(handle);
    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let handle = Arc::clone(&handle);
            thread::spawn(move || {
                let _ = handle(stream);
            });
        }
    });
}

// Node.js runs the server inside the container. Look for it the way a shell would.
fn find_node() -> Option<String> {
    let file = if WINDOWS { "node.exe" } else { "node" };
    std::env::split_paths(&std::env::var_os("PATH")?)
        .map(|folder| folder.join(file))
        .find(|candidate| candidate.is_file())
        .map(|candidate| candidate.to_string_lossy().into_owned())
}

// A server that runs inside the container for five seconds or until it answers one request.
fn container_server(node: &str, port: u16, network: NetworkPolicy) -> ContainerRequest {
    let code = concat!(
        "const s=require('http').createServer((q,r)=>{r.end('hello from the container\\n');console.log('served a request');s.close()});",
        "s.listen(PORT,'127.0.0.1',()=>console.log('listening on 127.0.0.1:PORT'));",
        "setTimeout(()=>{console.log('no client came');process.exit(3)},5000).unref()"
    )
    .replace("PORT", &port.to_string());
    let folder = Path::new(node).parent().map(|parent| parent.to_string_lossy().into_owned()).unwrap_or_default();
    // Node.js needs UI access on Windows (lab L200-03), and the sandbox must be able to read it.
    ContainerRequest {
        filesystem: Some(FilesystemPolicy { readonly_paths: vec![folder], ..Default::default() }),
        ui: WINDOWS.then(|| UiPolicy { disable: false, ..Default::default() }),
        ..request(&format!("\"{node}\" -e \"{code}\""), Some(network))
    }
}

// The host tries to reach the container's server until the container exits.
fn knock(port: u16, finished: &AtomicBool) -> String {
    let address = SocketAddr::from((Ipv4Addr::LOCALHOST, port));
    while !finished.load(Ordering::SeqCst) {
        if let Ok(mut stream) = TcpStream::connect_timeout(&address, Duration::from_millis(500)) {
            let _ = stream.set_read_timeout(Some(Duration::from_millis(500)));
            let mut reply = String::new();
            let sent = stream.write_all(b"GET / HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n");
            if sent.is_ok() && stream.read_to_string(&mut reply).is_ok() {
                if let Some((_, body)) = reply.split_once("\r\n\r\n") {
                    return format!("host: got \"{}\"", body.trim());
                }
            }
        }
        thread::sleep(Duration::from_millis(250));
    }
    "host: could not connect".into()
}

fn inbound(lab: &mut Lab, node: Option<&str>, step: u32, title: &str, network: NetworkPolicy) -> io::Result<()> {
    let Some(node) = node else {
        skip(step, title, "Node.js is not on PATH");
        return Ok(());
    };
    let port = free_port()?;
    lab.placeholders.push((port.to_string(), "<server-port>".into()));
    let finished = Arc::new(AtomicBool::new(false));
    let flag = Arc::clone(&finished);
    let knocker = thread::spawn(move || knock(port, &flag));
    let outcome = attempt(container_server(node, port, network));
    finished.store(true, Ordering::SeqCst);
    let host = knocker.join().unwrap_or_else(|_| "host: could not connect".into());
    lab.print(step, title, &outcome, &[host]);
    Ok(())
}

fn run() -> Result<(), Box<dyn Error>> {
    let support = v1::platform_support();
    if !support.is_supported {
        let reason = support.reason.unwrap_or_else(|| "MXC does not support this host.".into());
        return Err(reason.into());
    }
    println!("MXC is supported on this host.");

    let host_server = listen()?;
    let proxy = listen()?;
    let host_port = host_server.local_addr()?.port();
    let proxy_port = proxy.local_addr()?.port();
    let mut lab = Lab {
        placeholders: vec![(host_port.to_string(), "<host-port>".into()), (proxy_port.to_string(), "<proxy-port>".into())],
    };
    let log: ProxyLog = Arc::default();
    serve(host_server, greet);
    let proxy_log = Arc::clone(&log);
    serve(proxy, move |stream| relay(stream, &proxy_log));

    println!("\nPart 1. No network policy");
    lab.print(1, "Fetch https://example.com", &attempt(request(&fetch("https://example.com", ""), None)), &[]);
    lab.print(2, "Fetch https://1.1.1.1", &attempt(request(&fetch("https://1.1.1.1", ""), None)), &[]);

    println!("\nPart 2. Allow an address and a port");
    let title = "Fetch https://1.1.1.1 with 1.1.1.1 port 443 allowed";
    lab.print(3, title, &attempt(request(&fetch("https://1.1.1.1", ""), Some(one_address()))), &[]);
    lab.print(4, "Fetch http://1.1.1.1, port 80", &attempt(request(&fetch("http://1.1.1.1", ""), Some(one_address()))), &[]);
    lab.print(5, "Fetch https://1.0.0.1, another address", &attempt(request(&fetch("https://1.0.0.1", ""), Some(one_address()))), &[]);
    let title = "Fetch https://1.0.0.1 with both addresses allowed";
    lab.print(6, title, &attempt(request(&fetch("https://1.0.0.1", ""), Some(two_addresses()))), &[]);
    let title = "Fetch https://1.0.0.1 when a deny rule also names it";
    lab.print(7, title, &attempt(request(&fetch("https://1.0.0.1", ""), Some(deny_one()))), &[]);

    println!("\nPart 3. Host names and DNS");
    let title = "Fetch https://one.one.one.one with both addresses allowed";
    lab.print(8, title, &attempt(request(&fetch("https://one.one.one.one", ""), Some(two_addresses()))), &[]);
    let title = "Fetch it again with DNS to the resolver allowed";
    match if WINDOWS { None } else { resolver_address() } {
        Some(resolver) => {
            let dns = NetworkRulePolicy {
                to: Some(vec![NetworkPeerPolicy::new(format!("{resolver}/32"))]),
                ports: Some(vec![NetworkPortPolicy { protocol: Some(NetworkProtocol::Any), port: Some(53), end_port: None }]),
            };
            let with_dns = egress(vec![rule(&["1.1.1.1", "1.0.0.1"], https()), dns], None);
            let outcome = attempt(request(&fetch("https://one.one.one.one", ""), Some(with_dns)));
            lab.print(9, title, &outcome, &[format!("DNS rule: {resolver}/32, port 53")]);
        }
        None => skip(9, title, if WINDOWS { "Linux only" } else { "no IPv4 nameserver in /etc/resolv.conf" }),
    }

    println!("\nPart 4. The host's loopback");
    // Inside a Bubblewrap sandbox, 127.0.0.1 is the sandbox's own loopback; the host is 10.0.2.2.
    let host_url = format!("http://{}:{host_port}/", if WINDOWS { "127.0.0.1" } else { "10.0.2.2" });
    let title = "Fetch http://127.0.0.1:<host-port>/ with no network policy";
    lab.print(10, title, &attempt(request(&fetch(&format!("http://127.0.0.1:{host_port}/"), ""), None)), &[]);
    let title = format!("Fetch {} with outbound traffic allowed", lab.tidy(&host_url));
    lab.print(11, &title, &attempt(request(&fetch(&host_url, ""), Some(only(NetworkAction::Allow, None)))), &[]);
    let loopback_allowed = || only(NetworkAction::Deny, Some((NetworkAction::Deny, NetworkAction::Allow)));
    let command = format!("{CURL} -sS --connect-timeout 3 --max-time 15 http://127.0.0.1:{host_port}/");
    let title = "Fetch http://127.0.0.1:<host-port>/ with host loopback allowed";
    lab.print(12, title, &attempt(request(&command, Some(loopback_allowed()))), &[]);

    println!("\nPart 5. A server inside the container");
    let node = find_node();
    let title = "Run a server in the container with host loopback denied";
    inbound(&mut lab, node.as_deref(), 13, title, only(NetworkAction::Deny, None))?;
    inbound(&mut lab, node.as_deref(), 14, "Run it with host loopback allowed", loopback_allowed())?;
    let inbound_allowed = only(NetworkAction::Deny, Some((NetworkAction::Allow, NetworkAction::Deny)));
    inbound(&mut lab, node.as_deref(), 15, "Run it with inbound traffic allowed", inbound_allowed)?;

    println!("\nPart 6. Your own allowlisting proxy");
    let proxy_url = format!("http://127.0.0.1:{proxy_port}");
    // ProcessContainer reaches a proxy that has no package identity through host loopback, which needs
    // inbound traffic allowed. Bubblewrap opens only the proxy's port and refuses both settings.
    let proxy_policy = |for_windows: bool| {
        let ingress = if for_windows { (NetworkAction::Allow, NetworkAction::Allow) } else { (NetworkAction::Deny, NetworkAction::Deny) };
        NetworkPolicy {
            runtime_config: Some(NetworkRuntimeConfig { network_proxy: Some(proxy_url.clone()) }),
            ..only(NetworkAction::Deny, Some(ingress))
        }
    };
    let outcome = attempt(request(&fetch("https://example.com", ""), Some(proxy_policy(WINDOWS))));
    lab.print(16, "Fetch https://example.com through the proxy", &outcome, &proxy_requests(&log));
    let outcome = attempt(request(&fetch("https://github.com", ""), Some(proxy_policy(WINDOWS))));
    lab.print(17, "Fetch https://github.com through the proxy", &outcome, &proxy_requests(&log));
    let outcome = attempt(request(&fetch("https://example.com", "--noproxy example.com "), Some(proxy_policy(WINDOWS))));
    lab.print(18, "Fetch https://example.com without the proxy", &outcome, &proxy_requests(&log));
    let variables = attempt(request(if WINDOWS { "cmd.exe /d /c set" } else { "env" }, Some(proxy_policy(WINDOWS))));
    let mut lines: Vec<String> = variables
        .lines
        .iter()
        .filter(|line| {
            let name = line.split('=').next().unwrap_or("");
            line.contains('=') && name.to_ascii_lowercase().ends_with("proxy") && name.chars().all(|c| c.is_ascii_alphabetic() || c == '_')
        })
        .cloned()
        .collect();
    lines.sort();
    if lines.is_empty() {
        lines.push("no proxy variables".into());
    }
    lab.print(19, "Print the proxy variables in the container", &Outcome { status: variables.status, lines }, &[]);
    let title = format!("Use the {} proxy policy instead", if WINDOWS { "Linux" } else { "Windows" });
    lab.print(20, &title, &attempt(request(&fetch("https://example.com", ""), Some(proxy_policy(!WINDOWS)))), &[]);
    let mut with_rule = proxy_policy(WINDOWS);
    if let Some(egress) = with_rule.egress.as_mut() {
        egress.allow = Some(vec![rule(&["1.1.1.1"], https())]);
    }
    lab.print(21, "Add a direct allow rule to the proxy policy", &attempt(request(&fetch("https://example.com", ""), Some(with_rule))), &[]);
    Ok(())
}

fn main() {
    if let Err(error) = run() {
        eprintln!("{error}");
        std::process::exit(1);
    }
}
