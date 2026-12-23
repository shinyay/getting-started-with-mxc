// L300-04: one probe in the two Linux backends of MXC, Bubblewrap and LXC. The program asks the SDK
// what this host offers, then runs workload/probe.sh in the backend that you choose: once with no
// network, and once with HTTPS to 1.1.1.1 allowed. It prints what the probe saw from the inside, next
// to the same facts about this host.
// Usage: cargo run -- [bubblewrap|lxc]   (LXC needs root; see the README)
use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::process::ExitCode;

use mxc_sdk::v1::configs::LxcConfig;
use mxc_sdk::v1::policy::{
    FilesystemPolicy, NetworkAction, NetworkEgressPolicy, NetworkPeerPolicy, NetworkPolicy, NetworkPortPolicy,
    NetworkProtocol, NetworkRulePolicy,
};
use mxc_sdk::v1::{self, BackendCapability, ContainerRequest, Containment, ErrorCode, WaitResult};

// The probe's facts by name. Some names, such as "seccomp", have several lines.
type Facts = HashMap<String, Vec<String>>;

struct Lab {
    lab: String,
    step: usize,
}

impl Lab {
    // Print the lab folder as <lab>, so the output is the same on every PC.
    fn shown(&self, text: &str) -> String {
        text.replace(&self.lab, "<lab>")
    }

    fn say(&mut self, text: &str) {
        self.step += 1;
        println!("{}. {}", self.step, self.shown(text));
    }

    fn detail(&self, text: &str) {
        println!("   {}", self.shown(text));
    }

    // Prints a step from the probe's facts, or "not run" when the probe did not run.
    fn show(&mut self, facts: &Option<Facts>, label: &str, text: impl FnOnce(&dyn Fn(&str) -> String) -> String) {
        let result = match facts {
            Some(facts) => {
                let fact =
                    |key: &str| facts.get(key).map(|values| values.join("; ")).unwrap_or_else(|| "missing".into());
                text(&fact)
            }
            None => "not run".into(),
        };
        self.say(&format!("{label}: {result}"));
    }
}

// Who must act on each error code, as in lab L200-05.
fn who_acts(code: ErrorCode) -> &'static str {
    match code {
        ErrorCode::MalformedRequest => "fix the code that builds the request",
        ErrorCode::PolicyValidation => "change the policy",
        ErrorCode::UnsupportedContainment => "choose a backend that this host has",
        ErrorCode::BackendUnavailable => "the host or this MXC build lacks something; no request change helps",
        ErrorCode::BackendError => "it failed while running; read the message",
        _ => "check the container ID and its state",
    }
}

// Print capabilities as the other SDKs and the JSON do, for example proxyEnforcement.
fn capability(capability: &BackendCapability) -> &'static str {
    match capability {
        BackendCapability::CaptureDenials => "captureDenials",
        BackendCapability::FilesystemDeniedPaths => "filesystemDeniedPaths",
        BackendCapability::FilesystemEnumeratePaths => "filesystemEnumeratePaths",
        BackendCapability::IngressHostLoopbackAllow => "ingressHostLoopbackAllow",
        BackendCapability::ProxyEnforcement => "proxyEnforcement",
        BackendCapability::IdentitylessLoopbackProxy => "identitylessLoopbackProxy",
        _ => "unknown",
    }
}

fn sorted(mut names: Vec<String>) -> String {
    names.sort();
    if names.is_empty() { "none".into() } else { names.join(", ") }
}

fn lines(text: &str) -> Vec<&str> {
    text.lines().map(str::trim).filter(|line| !line.is_empty()).collect()
}

fn quoted(text: &str) -> String {
    format!("'{}'", text.replace('\'', "'\\''"))
}

// The same facts about this host, to print next to what the probe sees.
fn host_value(file: &str, prefix: &str) -> Option<String> {
    let text = fs::read_to_string(file).ok()?;
    text.lines().find_map(|line| line.strip_prefix(prefix).map(str::to_string))
}

fn host_nameservers() -> String {
    let text = fs::read_to_string("/etc/resolv.conf").unwrap_or_default();
    let nameservers: Vec<&str> = text
        .lines()
        .filter_map(|line| {
            let mut words = line.split_whitespace();
            if words.next() == Some("nameserver") { words.next() } else { None }
        })
        .collect();
    if nameservers.is_empty() { "none".into() } else { nameservers.join(", ") }
}

struct Probe {
    containment: Containment,
    command: String,
    workload: String,
}

impl Probe {
    // Runs one part of the probe and prints the step for the run. Returns the probe's facts by
    // name, or None when MXC did not run it.
    fn run(&self, lab: &mut Lab, part: &str, network: Option<NetworkPolicy>) -> Option<Facts> {
        let request = ContainerRequest {
            containment: self.containment.clone(),
            filesystem: Some(FilesystemPolicy { readonly_paths: vec![self.workload.clone()], ..Default::default() }),
            network,
            timeout_ms: Some(120_000),
            ..ContainerRequest::new(format!("{} {part} {}", self.command, quoted(&lab.lab)))
        };
        match v1::run(request, Default::default()) {
            Ok(result) => {
                let outcome = match result.outcome {
                    WaitResult::Exited(code) => format!("exit {code}"),
                    WaitResult::TimedOut => "timed out".into(),
                };
                lab.say(&format!("Run the probe: {outcome}; {} warning(s)", result.warnings.len()));
                for warning in &result.warnings {
                    lab.detail(&format!("warning: {warning}"));
                }
                for line in lines(&String::from_utf8_lossy(&result.stderr)) {
                    lab.detail(&format!("stderr: {line}"));
                }
                let mut facts = Facts::new();
                for line in lines(&String::from_utf8_lossy(&result.stdout)) {
                    if let Some(at) = line.find(": ").filter(|at| *at > 0) {
                        facts.entry(line[..at].to_string()).or_default().push(line[at + 2..].to_string());
                    }
                }
                Some(facts)
            }
            Err(error) => {
                lab.say(&format!("Run the probe: {}, {}", error.code.as_str(), who_acts(error.code)));
                // A message can span several lines, such as lxc-start's. Indent each one under the step.
                for line in lines(&error.message) {
                    lab.detail(line);
                }
                None
            }
        }
    }
}

fn main() -> ExitCode {
    let backend = std::env::args().nth(1).unwrap_or_else(|| "bubblewrap".into());
    if backend != "bubblewrap" && backend != "lxc" {
        eprintln!("Unknown backend \"{backend}\". Use bubblewrap or lxc.");
        return ExitCode::from(2);
    }
    if !cfg!(target_os = "linux") {
        eprintln!("This lab needs Linux: Bubblewrap and LXC are Linux backends, and this host is not Linux.");
        return ExitCode::from(1);
    }
    let here = std::env::current_dir().expect("the current folder");
    let lab_folder = here.parent().unwrap_or(&here).to_path_buf();
    let workload = lab_folder.join("workload");
    let probe = workload.join("probe.sh");
    if !Path::new(&probe).exists() {
        eprintln!("Run this program from its folder in the lab: node, dotnet or rust.");
        return ExitCode::from(2);
    }
    let mut lab = Lab { lab: lab_folder.display().to_string(), step: 0 };

    let host_uid = host_value("/proc/self/status", "Uid:")
        .and_then(|value| value.split_whitespace().next().map(str::to_string))
        .unwrap_or_else(|| "unknown".into());
    let host_os = host_value("/etc/os-release", "PRETTY_NAME=")
        .map(|value| value.trim_matches('"').to_string())
        .unwrap_or_else(|| "unknown".into());
    let host_resolvers = host_nameservers();

    // The backend, the probe as a shell command, and the folder that the policy lets it read.
    let (containment, name) = if backend == "lxc" {
        let mut config = LxcConfig::default();
        config.distribution = "alpine".into();
        config.release = "3.23".into();
        (Containment::Lxc(config), "LXC (alpine 3.23)")
    } else {
        (Containment::Bubblewrap, "Bubblewrap")
    };
    let probe = Probe {
        containment,
        command: format!("sh {}", quoted(&probe.display().to_string())),
        workload: workload.display().to_string(),
    };
    // Only HTTPS to 1.1.1.1 goes out. Everything else, DNS included, stays denied.
    let https_to_1111 = NetworkPolicy {
        egress: Some(NetworkEgressPolicy {
            default: Some(NetworkAction::Deny),
            allow: Some(vec![NetworkRulePolicy {
                to: Some(vec![NetworkPeerPolicy::new("1.1.1.1/32")]),
                ports: Some(vec![NetworkPortPolicy { protocol: Some(NetworkProtocol::Tcp), port: Some(443), end_port: None }]),
            }]),
            deny: None,
        }),
        ..Default::default()
    };

    println!("Part 1. What this host offers");
    let support = v1::platform_support();
    let methods = sorted(support.available_methods.clone());
    let supported = if support.is_supported {
        "supported".to_string()
    } else {
        format!("not supported ({})", support.reason.clone().unwrap_or_default())
    };
    lab.say(&format!("Platform support: {supported}; backends {methods}"));
    let mut backends = v1::available_backends();
    backends.sort_by(|a, b| a.backend.cmp(&b.backend));
    lab.say(&format!("Available backends: {}", backends.len()));
    for entry in &backends {
        let capabilities = sorted(entry.capabilities.iter().map(|c| capability(c).to_string()).collect());
        lab.detail(&format!("{}: capabilities {capabilities}; {} warning(s)", entry.backend, entry.warnings.len()));
        for warning in &entry.warnings {
            lab.detail(&format!("  warning: {warning}"));
        }
    }

    println!("\nPart 2. Inside {name}, with no network");
    let inside = probe.run(&mut lab, "inside", None);
    lab.show(&inside, "Identity", |fact| {
        format!("uid {}, gid {} (this program: uid {host_uid}); uid_map {}", fact("uid"), fact("gid"), fact("uid_map"))
    });
    lab.show(&inside, "Capabilities", |fact| format!("effective {}; bounding {}", fact("CapEff"), fact("CapBnd")));
    lab.show(&inside, "Other limits", |fact| {
        format!("NoNewPrivs {}; Seccomp {}; filters {}", fact("NoNewPrivs"), fact("Seccomp"), fact("Seccomp_filters"))
    });
    lab.show(&inside, "Root file system", |fact| format!("{} (this host: {host_os})", fact("os")));
    lab.show(&inside, "Host folders", |fact| {
        format!("<lab> contains {}; writing to workload: {}", fact("lab folder"), fact("write to workload"))
    });
    lab.show(&inside, "A new user namespace (unshare -U true)", |fact| fact("unshare -U"));
    match &inside {
        None => lab.say("System calls (python3): not run"),
        Some(facts) => {
            let seccomp = facts.get("seccomp").cloned().unwrap_or_default();
            if seccomp.len() == 1 && seccomp[0].starts_with("skipped") {
                lab.say(&format!("System calls (python3): {}", seccomp[0]));
            } else {
                lab.say(&format!("System calls (python3): {} result(s)", seccomp.len()));
                for line in &seccomp {
                    lab.detail(line);
                }
            }
        }
    }
    lab.show(&inside, "Network interfaces", |fact| fact("interfaces"));

    println!("\nPart 3. Inside {name}, with HTTPS to 1.1.1.1 allowed");
    let outside = probe.run(&mut lab, "network", Some(https_to_1111));
    let addresses: Vec<String> = outside
        .as_ref()
        .and_then(|facts| facts.get("address"))
        .map(|all| all.iter().filter(|address| !address.starts_with("lo ")).cloned().collect())
        .unwrap_or_default();
    let addresses = if addresses.is_empty() { "no IPv4 address".to_string() } else { addresses.join(", ") };
    lab.show(&outside, "Network interfaces", |fact| {
        format!("{}; {addresses}; gateway {}", fact("interfaces"), fact("gateway"))
    });
    lab.show(&outside, "Resolver", |fact| format!("{} (this host: {host_resolvers})", fact("nameservers")));
    lab.show(&outside, "HTTPS from the sandbox", |fact| {
        format!("1.1.1.1 {}; 1.0.0.1 {}", fact("https://1.1.1.1"), fact("https://1.0.0.1"))
    });
    ExitCode::SUCCESS
}
