// L300-03: run Linux tools from a Windows program with WSLc. The program runs one-shot commands in
// an isolated Linux container, reaches a server in a container through a port mapping, and keeps a
// container for several commands behind MXC's built-in proxy, which lets out only what the policy
// allows.
use std::collections::hash_map::RandomState;
use std::error::Error as StdError;
use std::fs;
use std::hash::{BuildHasher, Hasher};
use std::io::{Read, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpListener, TcpStream};
use std::path::PathBuf;
use std::process::ExitCode;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use mxc_sdk::v1::configs::WslcConfig;
use mxc_sdk::v1::container::{
    deprovision_container, provision_container, run_in_container, start_container, stop_container, validate_provision,
};
use mxc_sdk::v1::policy::{
    FilesystemPolicy, NetworkAction, NetworkEgressPolicy, NetworkIngressPolicy, NetworkPeerPolicy, NetworkPolicy,
    NetworkPortPolicy, NetworkProtocol, NetworkRulePolicy,
};
use mxc_sdk::v1::{
    self, ContainerId, ContainerRequest, Containment, Error, ExecutionRequest, ExecutionResult, ProvisionRequest,
    WaitResult,
};

const IMAGE: &str = "curlimages/curl:latest";

struct Lab {
    here: String,
    workspace: PathBuf,
    // The program keeps the container ID here while the container exists.
    id_file: PathBuf,
    number: u32,
}

impl Lab {
    // Print paths without the parts that differ between PCs.
    fn shown(&self, text: &str) -> String {
        text.replace(&self.here, ".")
    }

    fn say(&mut self, text: &str) {
        self.number += 1;
        println!("{}. {}", self.number, self.shown(text));
    }

    fn detail(&self, text: &str) {
        println!("   {}", self.shown(text));
    }
}

fn seconds(start: Instant) -> String {
    format!("{:.1} s", start.elapsed().as_secs_f64())
}

fn lines(bytes: &[u8]) -> Vec<String> {
    String::from_utf8_lossy(bytes)
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .map(String::from)
        .collect()
}

// The first sentence of a message, or the part before the first colon or semicolon when it has one
// sentence.
fn first_part(message: &str) -> &str {
    if let Some(end) = message.find(". ") {
        return &message[..=end];
    }
    match [message.find(": "), message.find("; ")].into_iter().flatten().min() {
        Some(at) => &message[..at],
        None => message,
    }
}

// What an MXC error says: its code, the Windows error code when there is one, and the start of
// its message.
fn failure(error: &Error) -> String {
    let native = error.native_code.as_ref().map(|code| format!(" ({code})")).unwrap_or_default();
    format!("{}{native}: {}", error.code.as_str(), first_part(&error.message))
}

fn exit_of(outcome: &WaitResult) -> String {
    match outcome {
        WaitResult::Exited(code) => format!("exit {code}"),
        WaitResult::TimedOut => "timed out".into(),
    }
}

fn output(result: &ExecutionResult) -> Vec<String> {
    lines(&result.stdout).into_iter().chain(lines(&result.stderr)).collect()
}

fn joined(result: &ExecutionResult) -> String {
    let text = output(result).join("; ");
    if text.is_empty() {
        "(no output)".into()
    } else {
        text
    }
}

// WSLc mounts C:\a\b at /mnt/c/a/b. Show such a path with only its first and last folders.
fn in_container(windows_path: &str) -> String {
    let drive = windows_path.chars().next().map(|letter| letter.to_ascii_lowercase()).unwrap_or('c');
    format!("/mnt/{drive}{}", windows_path[2..].replace('\\', "/"))
}

fn shortened(linux_path: &str) -> String {
    let parts: Vec<&str> = linux_path.split('/').collect();
    if parts.len() > 6 {
        [&parts[..3], &["..."], &parts[parts.len() - 2..]].concat().join("/")
    } else {
        linux_path.to_string()
    }
}

// A token for this run. RandomState is seeded at random in each process.
fn token() -> String {
    let mut hasher = RandomState::new().build_hasher();
    hasher.write_u128(SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_nanos());
    format!("{:012x}", hasher.finish() >> 16)
}

// A port on 127.0.0.1 that nothing listens on now.
fn free_port() -> std::io::Result<u16> {
    Ok(TcpListener::bind((Ipv4Addr::LOCALHOST, 0))?.local_addr()?.port())
}

// Asks http://127.0.0.1:<port>/ once and closes the connection, so that nc ends when the answer is
// read. None when nothing answers.
fn ask(port: u16) -> Option<String> {
    let address = SocketAddr::from((Ipv4Addr::LOCALHOST, port));
    let mut stream = TcpStream::connect_timeout(&address, Duration::from_secs(3)).ok()?;
    stream.set_read_timeout(Some(Duration::from_secs(3))).ok()?;
    write!(stream, "GET / HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n").ok()?;
    let mut response = Vec::new();
    let mut buffer = [0u8; 1024];
    loop {
        let read = stream.read(&mut buffer).ok()?;
        if read == 0 {
            break;
        }
        response.extend_from_slice(&buffer[..read]);
        // Stop when the headers and as many bytes as Content-Length says have arrived.
        let text = String::from_utf8_lossy(&response).into_owned();
        if let Some((head, body)) = text.split_once("\r\n\r\n") {
            let length = head
                .lines()
                .find_map(|line| line.to_ascii_lowercase().strip_prefix("content-length:").map(|value| value.trim().to_string()))
                .and_then(|value| value.parse::<usize>().ok());
            if length.is_some_and(|length| body.len() >= length) {
                break;
            }
        }
    }
    let text = String::from_utf8_lossy(&response).into_owned();
    let (head, body) = text.split_once("\r\n\r\n")?;
    let status = head.split_whitespace().nth(1)?;
    Some(format!("{status} \"{}\"", body.trim()))
}

// A server on the host's 127.0.0.1 that answers every request with the body.
fn answer(mut stream: TcpStream, body: &str) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    // Read the request up to the blank line that ends its headers.
    let mut request = Vec::new();
    let mut buffer = [0u8; 1024];
    while !String::from_utf8_lossy(&request).contains("\r\n\r\n") && request.len() < 8192 {
        match stream.read(&mut buffer) {
            Ok(0) | Err(_) => break,
            Ok(read) => request.extend_from_slice(&buffer[..read]),
        }
    }
    let head = format!("HTTP/1.0 200 OK\r\nContent-Type: text/plain\r\nContent-Length: {}\r\n\r\n", body.len());
    let _ = stream.write_all(head.as_bytes()).and_then(|()| stream.write_all(body.as_bytes()));
}

// No network at all: every default is deny, and there are no rules.
fn isolated() -> NetworkPolicy {
    NetworkPolicy {
        egress: Some(NetworkEgressPolicy { default: Some(NetworkAction::Deny), ..Default::default() }),
        ingress: Some(NetworkIngressPolicy { default: Some(NetworkAction::Deny), host_loopback: Some(NetworkAction::Deny) }),
        ..Default::default()
    }
}

// Only HTTPS to 1.1.1.1 goes out, and the container may reach servers on the host's 127.0.0.1.
// Anything other than all-deny or all-allow puts the container behind the built-in proxy.
fn proxied() -> NetworkPolicy {
    let https = NetworkPortPolicy { protocol: Some(NetworkProtocol::Tcp), port: Some(443), end_port: None };
    let rule = NetworkRulePolicy { to: Some(vec![NetworkPeerPolicy::new("1.1.1.1/32".to_string())]), ports: Some(vec![https]) };
    NetworkPolicy {
        egress: Some(NetworkEgressPolicy { default: Some(NetworkAction::Deny), allow: Some(vec![rule]), deny: None }),
        ingress: Some(NetworkIngressPolicy { default: Some(NetworkAction::Deny), host_loopback: Some(NetworkAction::Allow) }),
        ..Default::default()
    }
}

fn one_shot(command: &str, config: WslcConfig) -> ContainerRequest {
    ContainerRequest {
        containment: Containment::Wslc(config),
        network: Some(isolated()),
        timeout_ms: Some(120_000),
        ..ContainerRequest::new(command)
    }
}

fn image(name: &str) -> WslcConfig {
    WslcConfig { image: name.into(), ..Default::default() }
}

fn provision_request() -> ProvisionRequest {
    let mut request = ProvisionRequest::wslc(Some(IMAGE.into()), None);
    request.set_network(proxied());
    request
}

fn command(id: &ContainerId, text: &str) -> Result<ExecutionResult, Error> {
    run_in_container(id, ExecutionRequest { timeout_ms: Some(60_000), ..ExecutionRequest::new(text) }, Default::default())
}

// `active` holds the container while it exists, so that main can remove it after an error.
fn run(lab: &mut Lab, active: &mut Option<ContainerId>) -> Result<(), Box<dyn StdError>> {
    if !cfg!(windows) {
        return Err("This lab needs WSLc, a Windows backend; this host is not Windows.".into());
    }
    fs::create_dir_all(&lab.workspace)?;
    let id_file = lab.id_file.display().to_string();

    // A container that an interrupted run left behind may still exist: remove it first.
    if lab.id_file.exists() {
        let removed = match ContainerId::parse(fs::read_to_string(&lab.id_file)?.trim()) {
            Ok(leftover) => match deprovision_container(&leftover, Default::default()) {
                Ok(_) => "deprovisioned that container".to_string(),
                Err(error) => failure(&error),
            },
            Err(error) => failure(&error),
        };
        println!("{}", lab.shown(&format!("Found {id_file} from an earlier run: {removed}\n")));
        fs::remove_file(&lab.id_file)?;
    }

    println!("Part 1. One-shot runs in an isolated container");
    let available = v1::available_backends().iter().any(|entry| entry.backend == "wslc");
    lab.say(&format!("Can this host run WSLc containers: {}", if available { "yes" } else { "no" }));
    if !available {
        return Err("This host cannot run WSLc containers. See the prerequisites of this lab.".into());
    }

    fs::write(lab.workspace.join("input.txt"), "2026-10,120\n2026-11,135\n2026-12,150\n")?;
    let from_linux = lab.workspace.join("from-linux.txt");
    let _ = fs::remove_file(&from_linux);
    let workspace = lab.workspace.display().to_string();
    let tools = [
        r#"echo "kernel: $(uname -sr)""#,
        r#". /etc/os-release && echo "distribution: $PRETTY_NAME""#,
        r#"echo "user: $(id -un) (uid $(id -u))""#,
        r#"echo "directory: $(pwd)""#,
        r#"awk -F, '{ total += $2 } END { print "total: " total }' input.txt > from-linux.txt"#,
        r#"if nc -z -w 3 1.1.1.1 443; then echo "network: open"; else echo "network: blocked"; fi"#,
    ]
    .join("; ");
    let start = Instant::now();
    let linux = v1::run(
        ContainerRequest {
            filesystem: Some(FilesystemPolicy { readwrite_paths: vec![workspace.clone()], ..Default::default() }),
            working_directory: Some(workspace.clone()),
            ..one_shot(&tools, image("alpine:latest"))
        },
        Default::default(),
    )?;
    lab.say(&format!("Run Linux tools on a Windows folder (alpine:latest): {} ({})", exit_of(&linux.outcome), seconds(start)));
    for line in lines(&linux.stdout) {
        match line.strip_prefix("directory: ") {
            Some(directory) => {
                let mark = if directory == in_container(&workspace) { " (the workspace folder)" } else { "" };
                lab.detail(&format!("directory: {}{mark}", shortened(directory)));
            }
            None => lab.detail(&line),
        }
    }
    for line in lines(&linux.stderr) {
        lab.detail(&format!("stderr: {line}"));
    }
    let written = match fs::read_to_string(&from_linux) {
        Ok(text) => format!("\"{}\"", text.trim()),
        Err(_) => "missing".into(),
    };
    lab.detail(&format!(r"Windows reads workspace\from-linux.txt, which awk wrote from input.txt: {written}"));

    // With egress denied, MXC does not pull an image that the store does not have.
    let start = Instant::now();
    let title = "Run an image that you did not put in the store (python:3.12-alpine)";
    match v1::run(one_shot("python3 --version", image("python:3.12-alpine")), Default::default()) {
        Ok(result) => {
            lab.say(&format!("{title}: {} ({})", exit_of(&result.outcome), seconds(start)));
            for line in output(&result) {
                lab.detail(&line);
            }
        }
        Err(error) => lab.say(&format!("{title}: {} ({})", failure(&error), seconds(start))),
    }

    println!("\nPart 2. A port mapping");
    let port = free_port()?;
    // BusyBox nc answers one connection and exits when the client closes it.
    let serve = r"printf 'HTTP/1.0 200 OK\r\nContent-Length: 16\r\n\r\nhello from wslc\n' | nc -l -p 8080";
    let start = Instant::now();
    let mapped = WslcConfig { port_mappings: vec![(port, 8080)], ..image("alpine:latest") };
    let mut server = v1::spawn(one_shot(serve, mapped), Default::default())?;
    // Read the output until it ends, which is when the container exits.
    let stdout = server.take_stdout();
    let ended = Arc::new(AtomicBool::new(false));
    let reading = {
        let ended = Arc::clone(&ended);
        thread::spawn(move || {
            let mut text = String::new();
            if let Some(mut stream) = stdout {
                let _ = stream.read_to_string(&mut text);
            }
            ended.store(true, Ordering::SeqCst);
            text
        })
    };
    // The mapping exists only once the container runs, so ask again until the server answers.
    let mut answer_text = "no answer".to_string();
    let mut answered_after = String::new();
    while !ended.load(Ordering::SeqCst) && start.elapsed() < Duration::from_secs(60) {
        match ask(port) {
            Some(text) => {
                answer_text = text;
                answered_after = format!(" (after {})", seconds(start));
                break;
            }
            None => thread::sleep(Duration::from_millis(500)),
        }
    }
    let served = server.wait()?;
    let seen = reading.join().unwrap_or_default();
    lab.say(&format!(
        "Serve on port 8080 in the container, mapped to 127.0.0.1:<port> on Windows: {} ({})",
        exit_of(&served),
        seconds(start)
    ));
    lab.detail(&format!("Windows asked http://127.0.0.1:<port>/ and got: {answer_text}{answered_after}"));
    let first = lines(seen.as_bytes()).into_iter().next().unwrap_or_else(|| "(nothing)".into());
    lab.detail(&format!("the server in the container saw: {first}"));

    println!("\nPart 3. A container that keeps its state, behind the built-in proxy");
    let token = token();
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0))?;
    let host_port = listener.local_addr()?.port();
    let body = format!("host says {token}\n");
    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let body = body.clone();
            thread::spawn(move || answer(stream, &body));
        }
    });
    let validated = validate_provision(provision_request(), Default::default())?;
    lab.say(&format!("Validate the provision request: passes, {} warning(s)", validated.warnings.len()));
    let start = Instant::now();
    let provisioned = provision_container(provision_request(), Default::default())?;
    let id = provisioned.container_id.clone();
    *active = Some(id.clone());
    fs::write(&lab.id_file, format!("{id}\n"))?;
    lab.say(&format!("Provision ({IMAGE}): {id} ({})", seconds(start)));
    lab.detail(&format!("saved the container ID to {id_file}"));
    let start = Instant::now();
    start_container(&id, Default::default())?;
    lab.say(&format!("Start ({})", seconds(start)));

    let who = command(&id, r#"id; echo kept > /tmp/state.txt && echo "wrote /tmp/state.txt""#)?;
    lab.say(&format!("Who runs the commands, and leave a file in /tmp: {}", exit_of(&who.outcome)));
    for line in output(&who) {
        lab.detail(&line);
    }
    // curl prints the proxy's answer to CONNECT and the server's HTTP status; 000 means there was no
    // answer. The last request ignores the proxy variables and tries to connect directly.
    let requests = command(
        &id,
        &[
            r#"check() { out=$(curl -s -o /dev/null -m 20 -w "CONNECT %{http_connect}, HTTP %{http_code}" "$@"); echo "$out, curl exit $?"; }"#,
            r#"for url in https://1.1.1.1/ https://1.0.0.1/ http://1.1.1.1/ https://www.microsoft.com/; do echo "$url -> $(check "$url")"; done"#,
            r#"echo "https://1.1.1.1/ without the proxy -> $(check --noproxy '*' https://1.1.1.1/)""#,
        ]
        .join("\n"),
    )?;
    lab.say(&format!("Five requests: {}", exit_of(&requests.outcome)));
    for line in output(&requests) {
        lab.detail(&line);
    }
    let loopback = command(&id, &format!("curl -s -m 10 http://host.wslc.internal:{host_port}/"))?;
    let reply = lines(&loopback.stdout).into_iter().next().unwrap_or_else(|| "(no reply)".into());
    lab.say(&format!("Ask the host's server at host.wslc.internal: {}", exit_of(&loopback.outcome)));
    let mark = if reply == format!("host says {token}") { " (this run's token)" } else { "" };
    lab.detail(&format!("reply: {}{mark}", reply.replace(&token, "<token>")));
    let variables = command(&id, "env | grep -i '_proxy=' | sort")?;
    lab.say(&format!("The proxy variables of the commands: {}", exit_of(&variables.outcome)));
    // Group the variables that have the same value.
    let mut by_value: Vec<(String, Vec<String>)> = Vec::new();
    for line in lines(&variables.stdout) {
        let Some((name, value)) = line.split_once('=') else { continue };
        match by_value.iter_mut().find(|(known, _)| known == value) {
            Some((_, names)) => names.push(name.to_string()),
            None => by_value.push((value.to_string(), vec![name.to_string()])),
        }
    }
    for (value, names) in &by_value {
        lab.detail(&format!("{} = {value}", names.join(", ")));
    }
    let kept = command(&id, "cat /tmp/state.txt")?;
    lab.say(&format!("Read /tmp/state.txt in the next command: {}; {}", exit_of(&kept.outcome), joined(&kept)));

    let start = Instant::now();
    stop_container(&id, Default::default())?;
    lab.say(&format!("Stop ({})", seconds(start)));
    let stopped = match command(&id, "cat /tmp/state.txt") {
        Ok(result) => format!("{}; {}", exit_of(&result.outcome), joined(&result)),
        Err(error) => failure(&error),
    };
    lab.say(&format!("Run a command while it is stopped: {stopped}"));
    let start = Instant::now();
    start_container(&id, Default::default())?;
    lab.say(&format!("Start again ({})", seconds(start)));
    let after = command(&id, "cat /tmp/state.txt")?;
    lab.say(&format!("Read /tmp/state.txt after the stop: {}; {}", exit_of(&after.outcome), joined(&after)));

    let start = Instant::now();
    deprovision_container(&id, Default::default())?;
    *active = None;
    fs::remove_file(&lab.id_file)?;
    lab.say(&format!("Deprovision ({})", seconds(start)));
    let gone = match command(&id, "id") {
        Ok(result) => exit_of(&result.outcome),
        Err(error) => failure(&error),
    };
    lab.say(&format!("Run a command after deprovision: {gone}"));
    Ok(())
}

fn main() -> ExitCode {
    let here = std::env::current_dir().expect("current folder");
    let workspace = here.join("workspace");
    let mut lab = Lab { here: here.display().to_string(), id_file: workspace.join("container-id.txt"), workspace, number: 0 };
    let mut active = None;
    let mut code = ExitCode::SUCCESS;
    if let Err(error) = run(&mut lab, &mut active) {
        match error.downcast_ref::<Error>() {
            Some(mxc) => eprintln!("{}", failure(mxc)),
            None => eprintln!("{error}"),
        }
        code = ExitCode::FAILURE;
    }
    if let Some(id) = active {
        match deprovision_container(&id, Default::default()) {
            Ok(_) => {
                let _ = fs::remove_file(&lab.id_file);
                eprintln!("Deprovisioned the container after the error.");
            }
            Err(error) => eprintln!(
                "Could not deprovision the container; its ID is in {}: {}",
                lab.shown(&lab.id_file.display().to_string()),
                failure(&error)
            ),
        }
    }
    code
}
