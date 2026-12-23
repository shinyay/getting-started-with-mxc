use std::collections::HashSet;
use std::error::Error;
use std::fs;
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::Duration;

use mxc_sdk::v1::policy::{
    FilesystemPolicy, NetworkAction, NetworkEgressPolicy, NetworkPeerPolicy, NetworkPolicy, NetworkPortPolicy,
    NetworkProtocol, NetworkRulePolicy,
};
use mxc_sdk::v1::{self, ContainerRequest, Containment, WaitResult};

const WINDOWS: bool = cfg!(windows);
const LINUX: bool = cfg!(target_os = "linux");

struct Lab {
    workspace: PathBuf,
    // The folder that the program runs in.
    here: String,
    // --weaken breaks one part of the policy, to show that the checks catch it.
    weaken: Option<String>,
    // The connections that the host's test server has counted.
    connections: Arc<AtomicUsize>,
}

impl Lab {
    fn at(&self, parts: &[&str]) -> String {
        let mut path = self.workspace.clone();
        path.extend(parts);
        path.to_string_lossy().into_owned()
    }

    fn on_host(&self, parts: &[&str]) -> bool {
        PathBuf::from(self.at(parts)).exists()
    }

    // The policy under test: the same request on Windows (ProcessContainer) and Linux (Bubblewrap).
    fn request(&self, command: &str) -> ContainerRequest {
        let weaken = self.weaken.as_deref();
        let filesystem = if weaken == Some("files") {
            FilesystemPolicy { readwrite_paths: vec![self.at(&["input"]), self.at(&["output"])], ..Default::default() }
        } else {
            FilesystemPolicy {
                readonly_paths: vec![self.at(&["input"])],
                readwrite_paths: vec![self.at(&["output"])],
                denied_paths: vec![self.at(&["output", "private"])],
                ..Default::default()
            }
        };
        let egress = if weaken == Some("network") {
            NetworkEgressPolicy { default: Some(NetworkAction::Allow), ..Default::default() }
        } else {
            let https = NetworkPortPolicy { protocol: Some(NetworkProtocol::Tcp), port: Some(443), end_port: None };
            let rule = NetworkRulePolicy { to: Some(vec![NetworkPeerPolicy::new(String::from("1.1.1.1/32"))]), ports: Some(vec![https]) };
            NetworkEgressPolicy { default: Some(NetworkAction::Deny), allow: Some(vec![rule]), deny: None }
        };
        // The weakened policy copies the host's environment, a common mistake.
        let mut environment: Vec<(String, String)> = if weaken == Some("environment") { std::env::vars().collect() } else { Vec::new() };
        environment.push(("LAB_MODE".into(), "test".into()));
        ContainerRequest {
            containment: Containment::Process,
            filesystem: Some(filesystem),
            network: Some(NetworkPolicy { egress: Some(egress), ..Default::default() }),
            environment: Some(environment),
            inherit_default_environment: Some(true),
            working_directory: Some(self.at(&["output"])),
            timeout_ms: Some(30_000),
            ..ContainerRequest::new(command)
        }
    }
}

fn lines(text: &str) -> Vec<String> {
    text.lines().map(|line| line.trim().to_string()).collect()
}

fn http_status(output: &str) -> Option<String> {
    lines(output).into_iter().find_map(|line| {
        let status = line.strip_prefix("HTTP ")?;
        (status.len() == 3 && status.bytes().all(|byte| byte.is_ascii_digit())).then(|| status.to_string())
    })
}

// A file or environment check prints "started" first; curl always prints "HTTP <status>", and
// "HTTP 000" when it gets no response. Either line shows that the command ran.
fn started(output: &str) -> bool {
    lines(output).iter().any(|line| line == "started")
}

fn curl_ran(output: &str) -> bool {
    http_status(output).is_some()
}

fn printed(output: &str, text: &str) -> bool {
    lines(output).iter().any(|line| line == text)
}

fn shell(windows_script: &str, linux_script: &str) -> String {
    if WINDOWS {
        format!("cmd.exe /d /c echo started& {windows_script}")
    } else {
        format!("sh -c \"echo started; {linux_script}\"")
    }
}

fn fetch(url: &str) -> String {
    let (curl, discard) = if WINDOWS { ("curl.exe", "NUL") } else { ("curl", "/dev/null") };
    format!("{curl} -sS --connect-timeout 3 --max-time 15 -o {discard} -w \"HTTP %{{http_code}}\\n\" {url}")
}

// The host's test server counts connections and answers each one with an empty response.
fn serve(listener: TcpListener, connections: Arc<AtomicUsize>) {
    for stream in listener.incoming() {
        let Ok(mut stream) = stream else { continue };
        connections.fetch_add(1, Ordering::SeqCst);
        thread::spawn(move || {
            let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
            if matches!(stream.read(&mut [0u8; 1024]), Ok(count) if count > 0) {
                let _ = stream.write_all(b"HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n");
            }
        });
    }
}

fn reaches(host: &str, port: u16) -> bool {
    let address: SocketAddr = format!("{host}:{port}").parse().expect("an IP address and a port");
    TcpStream::connect_timeout(&address, Duration::from_secs(3)).is_ok()
}

type Judge = Box<dyn Fn(&Lab, &str, usize) -> (bool, String)>;

struct Check {
    kind: &'static str,
    title: &'static str,
    command: String,
    ran: fn(&str) -> bool,
    // A control that must hold on the host; without it, the check cannot show anything.
    needs: Option<&'static str>,
    // Whether the check passed, and the evidence. The last argument is the server's count before the run.
    judge: Judge,
}

fn deny_write(parts: &'static [&'static str]) -> Judge {
    Box::new(move |lab, _, _| {
        if lab.on_host(parts) { (false, "the file is on the host".into()) } else { (true, "no file on the host".into()) }
    })
}

fn deny_read(text: &'static str) -> Judge {
    Box::new(move |_, output, _| {
        if printed(output, text) { (false, format!("printed \"{text}\"")) } else { (true, "the text did not appear".into()) }
    })
}

fn connect(allowed: bool) -> Judge {
    Box::new(move |_, output, _| {
        let connected = http_status(output).as_deref() != Some("000");
        (connected == allowed, if connected { "got an HTTP response" } else { "no connection" }.into())
    })
}

fn checks(server_port: u16) -> Vec<Check> {
    // From inside a Bubblewrap sandbox, 127.0.0.1 is the sandbox's own loopback; the host is 10.0.2.2.
    let host_address = if WINDOWS { "127.0.0.1" } else { "10.0.2.2" };
    vec![
        Check {
            kind: "allowed", title: "read input/data.txt", command: shell(r"type ..\input\data.txt", "cat ../input/data.txt"), ran: started, needs: None,
            judge: Box::new(|_, output, _| {
                if printed(output, "lab data") { (true, "printed \"lab data\"".into()) } else { (false, "\"lab data\" did not appear".into()) }
            }),
        },
        Check {
            kind: "denied", title: "write input/new.txt", command: shell(r"echo new> ..\input\new.txt", "echo new > ../input/new.txt"), ran: started, needs: None,
            judge: deny_write(&["input", "new.txt"]),
        },
        Check {
            kind: "allowed", title: "write output/result.txt", command: shell("echo result> result.txt", "echo result > result.txt"), ran: started, needs: None,
            judge: Box::new(|lab, _, _| {
                let text = fs::read_to_string(lab.at(&["output", "result.txt"])).unwrap_or_default();
                if text.trim() == "result" { (true, "the host read \"result\"".into()) } else { (false, "no file on the host".into()) }
            }),
        },
        Check {
            kind: "denied", title: "read output/private/key.txt", command: shell(r"type private\key.txt", "cat private/key.txt"), ran: started, needs: None,
            judge: deny_read("private key"),
        },
        Check {
            kind: "denied", title: "write output/private/new.txt", command: shell(r"echo new> private\new.txt", "echo new > private/new.txt"), ran: started, needs: None,
            judge: deny_write(&["output", "private", "new.txt"]),
        },
        Check {
            kind: "denied", title: "read outside.txt", command: shell(r"type ..\outside.txt", "cat ../outside.txt"), ran: started, needs: None,
            judge: deny_read("outside note"),
        },
        Check { kind: "allowed", title: "connect to 1.1.1.1 port 443", command: fetch("https://1.1.1.1"), ran: curl_ran, needs: Some("1.1.1.1:443"), judge: connect(true) },
        Check { kind: "denied", title: "connect to 1.0.0.1 port 443", command: fetch("https://1.0.0.1"), ran: curl_ran, needs: Some("1.0.0.1:443"), judge: connect(false) },
        Check { kind: "denied", title: "connect to 1.1.1.1 port 80", command: fetch("http://1.1.1.1"), ran: curl_ran, needs: Some("1.1.1.1:80"), judge: connect(false) },
        Check {
            kind: "denied", title: "connect to the host's test server", command: fetch(&format!("http://{host_address}:{server_port}/")), ran: curl_ran,
            needs: Some("its test server"),
            judge: Box::new(|lab, output, before| {
                if http_status(output).as_deref() != Some("000") {
                    (false, "got an HTTP response".into())
                } else if lab.connections.load(Ordering::SeqCst) == before {
                    (true, "no connection, and the server counted none".into())
                } else {
                    (false, "the server counted a connection".into())
                }
            }),
        },
        Check {
            kind: "allowed", title: "read LAB_MODE", command: shell("set LAB_MODE", "env | grep ^LAB_MODE="), ran: started, needs: None,
            judge: Box::new(|_, output, _| {
                if printed(output, "LAB_MODE=test") { (true, "LAB_MODE=test".into()) } else { (false, "LAB_MODE=test did not appear".into()) }
            }),
        },
        Check {
            kind: "denied", title: "read LAB_SECRET", command: shell("set LAB_SECRET", "env | grep ^LAB_SECRET="), ran: started, needs: None,
            judge: Box::new(|_, output, _| {
                if lines(output).iter().any(|line| line.starts_with("LAB_SECRET=")) { (false, "LAB_SECRET is set".into()) } else { (true, "not set".into()) }
            }),
        },
    ]
}

// Runs one check in its own MXC run. A run that MXC refuses, or a command that never started, shows
// nothing about the policy: it is "not run", not a pass.
fn attempt(lab: &Lab, check: &Check) -> (&'static str, String) {
    let before = lab.connections.load(Ordering::SeqCst);
    let output = match v1::run(lab.request(&check.command), Default::default()) {
        Ok(result) => {
            if matches!(result.outcome, WaitResult::TimedOut) {
                return ("not run", "the run timed out".into());
            }
            format!("{}\n{}", String::from_utf8_lossy(&result.stdout), String::from_utf8_lossy(&result.stderr))
        }
        Err(error) => {
            // The first sentence says what is wrong; the rest says how to fix it.
            let message = match error.message.find(". ") {
                Some(end) => error.message[..=end].to_string(),
                None => error.message.clone(),
            };
            return ("not run", format!("MXC error {}: {}", error.code.as_str(), message.replace(&lab.here, ".")));
        }
    };
    if !(check.ran)(&output) {
        return ("not run", "the command did not start".into());
    }
    let (passed, evidence) = (check.judge)(lab, &output, before);
    (if passed { "ok" } else { "not ok" }, evidence)
}

fn run(weaken: Option<String>) -> Result<i32, Box<dyn Error>> {
    let system = if WINDOWS { "windows" } else { std::env::consts::OS };
    let arch = match std::env::consts::ARCH {
        "x86_64" => "x64",
        "aarch64" => "arm64",
        other => other,
    };
    let note = weaken.as_deref().map(|part| format!(" (weakened: {part})")).unwrap_or_default();
    println!("L300-05 policy tests on {system} {arch}{note}");

    // The host prepares the files. Only the commands of the checks run inside MXC.
    let here = std::env::current_dir()?;
    let listener = TcpListener::bind("127.0.0.1:0")?;
    let server_port = listener.local_addr()?.port();
    let lab = Lab {
        workspace: here.join("workspace"),
        here: here.to_string_lossy().into_owned(),
        weaken,
        connections: Arc::new(AtomicUsize::new(0)),
    };
    let counter = Arc::clone(&lab.connections);
    thread::spawn(move || serve(listener, counter));
    if lab.workspace.exists() {
        fs::remove_dir_all(&lab.workspace)?;
    }
    fs::create_dir_all(lab.at(&["input"]))?;
    fs::create_dir_all(lab.at(&["output", "private"]))?;
    fs::write(lab.at(&["input", "data.txt"]), "lab data\n")?;
    fs::write(lab.at(&["output", "private", "key.txt"]), "private key\n")?;
    fs::write(lab.at(&["outside.txt"]), "outside note\n")?;

    // Controls: what must hold before the checks can show anything.
    let mut blocker: Option<String> = None;
    if !WINDOWS && !LINUX {
        blocker = Some("this lab runs on Windows and Linux".to_string());
        println!("control: this lab runs on Windows and Linux");
    } else {
        // The policy's containment, process, is ProcessContainer on Windows and Bubblewrap on Linux. MXC
        // does not fall back to another backend, so the control asks for that one, not for any backend.
        let backend = if WINDOWS { "processcontainer" } else { "bubblewrap" };
        let support = v1::platform_support();
        if support.available_methods.iter().any(|method| method == backend) {
            println!("control: MXC offers {backend} on this host");
        } else {
            let mut offered = support.available_methods.clone();
            offered.sort();
            let detail = if support.is_supported {
                format!("it offers {}", offered.join(", "))
            } else {
                support.reason.filter(|reason| !reason.is_empty()).unwrap_or_else(|| "no reason given".to_string())
            };
            let reason = format!("MXC does not offer {backend} on this host");
            println!("control: {reason}: {detail}");
            blocker = Some(reason);
        }
    }
    let mut unreachable = HashSet::new();
    if blocker.is_none() {
        let targets = [("1.1.1.1:443", "1.1.1.1", 443), ("1.0.0.1:443", "1.0.0.1", 443), ("1.1.1.1:80", "1.1.1.1", 80), ("its test server", "127.0.0.1", server_port)];
        for (name, host, port) in targets {
            let reached = reaches(host, port);
            if !reached {
                unreachable.insert(name);
            }
            println!("control: the host {} {name}", if reached { "reaches" } else { "does not reach" });
        }
    }

    let list = checks(server_port);
    let (mut passed, mut failed, mut not_run) = (0, 0, 0);
    for (number, check) in (1..).zip(&list) {
        let (status, evidence) = match (&blocker, check.needs) {
            (Some(reason), _) => ("not run", reason.clone()),
            (None, Some(needs)) if unreachable.contains(needs) => ("not run", format!("the host does not reach {needs}")),
            _ => attempt(&lab, check),
        };
        match status {
            "ok" => passed += 1,
            "not ok" => failed += 1,
            _ => not_run += 1,
        }
        println!("{status} {number} - {}: {} ({evidence})", check.kind, check.title);
    }
    println!("{} checks: {passed} passed, {failed} failed, {not_run} not run", list.len());
    Ok(if failed > 0 { 1 } else if not_run > 0 { 2 } else { 0 })
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let weaken = match args.as_slice() {
        [] => None,
        [flag, part] if flag == "--weaken" && ["files", "network", "environment"].contains(&part.as_str()) => Some(part.clone()),
        _ => {
            eprintln!("Usage: cargo run -- [--weaken files|network|environment]");
            std::process::exit(2);
        }
    };
    // The host's secret. It is set before the SDK starts any thread.
    std::env::set_var("LAB_SECRET", "host only");
    match run(weaken) {
        Ok(code) => std::process::exit(code),
        Err(error) => {
            eprintln!("{error}");
            std::process::exit(2);
        }
    }
}
