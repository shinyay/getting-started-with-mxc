// L200-05: before you run a workload, check what this host can run and whether MXC will take the
// request; then trigger the errors that are left and see who must act on each one.
use std::path::Path;

use mxc_sdk::v1::container::{validate_provision, validate_start};
use mxc_sdk::v1::policy::{FilesystemPolicy, NetworkAction, NetworkEgressPolicy, NetworkIngressPolicy, NetworkPolicy};
use mxc_sdk::v1::{
    self, BackendCapability, ContainerId, ContainerRequest, Containment, Error, ErrorCode, ExecutionResult,
    ProvisionRequest, ValidationResult, WaitResult,
};

struct Lab {
    here: String,
    step: usize,
    errors: Vec<Error>,
}

impl Lab {
    // Print paths relative to this folder, so the output is the same on every PC.
    fn shown(&self, text: &str) -> String {
        text.replace(&self.here, ".")
    }

    fn say(&mut self, text: &str) {
        self.step += 1;
        println!("{}. {}", self.step, self.shown(text));
    }

    fn detail(&self, text: &str) {
        println!("   {}", self.shown(text));
    }

    // Runs one step. A success prints what the step returns; an MXC error prints its code, who
    // must act, and its message.
    fn attempt(&mut self, label: &str, action: impl FnOnce() -> Result<String, Error>) {
        match action() {
            Ok(text) => self.say(&format!("{label}: {text}")),
            Err(error) => {
                self.say(&format!("{label}: {}, {}", error.code.as_str(), who_acts(error.code)));
                self.detail(&error.message);
                self.errors.push(error);
            }
        }
    }
}

// Who must act on each error code. The exit code of an executor follows the same split.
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

// Print capabilities as the other SDKs and the JSON do, for example captureDenials.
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

fn validated(result: ValidationResult) -> String {
    format!("passes, {} warning(s)", result.warnings.len())
}

fn ran(result: ExecutionResult) -> String {
    let code = match result.outcome {
        WaitResult::Exited(code) => format!("exit {code}"),
        WaitResult::TimedOut => "timed out".into(),
    };
    let stderr = String::from_utf8_lossy(&result.stderr);
    let first = stderr.trim().lines().next().unwrap_or("").trim_end().to_string();
    if first.is_empty() { format!("ran, {code}") } else { format!("ran, {code}; stderr: {first}") }
}

fn request(command: &str, filesystem: Option<FilesystemPolicy>) -> ContainerRequest {
    ContainerRequest { filesystem, timeout_ms: Some(30_000), ..ContainerRequest::new(command) }
}

fn grants(readwrite: Vec<String>, readonly: Vec<String>, denied: Vec<String>) -> FilesystemPolicy {
    FilesystemPolicy { readwrite_paths: readwrite, readonly_paths: readonly, denied_paths: denied, ..Default::default() }
}

fn run(request: ContainerRequest) -> Result<String, Error> {
    v1::run(request, Default::default()).map(ran)
}

// Part 2. The Rust SDK has v1::probe only on Windows; the other SDKs throw at run time instead.
#[cfg(windows)]
fn probe_part(lab: &mut Lab, echo: &str, workspace: &str, secret: &str, without_system_root: ContainerRequest) {
    let yes = |value: bool| if value { "yes" } else { "no" };
    match v1::probe(None) {
        Ok(host) => lab.say(&format!(
            "Probe the host: tier {}; deny paths {}; enumerate paths {}; IsolationSession {}",
            host.tier.unwrap_or("none"),
            yes(host.probes.base_container_supports_deny_paths),
            yes(host.probes.base_container_supports_enumerate_paths),
            yes(host.probes.isolation_session_available)
        )),
        Err(error) => lab.say(&format!("Probe the host: {}", error.message)),
    }
    let checks = [
        ("Probe a request that denies a folder", request(echo, Some(grants(vec![workspace.into()], vec![], vec![secret.into()])))),
        ("Probe a request with a relative path", request(echo, Some(grants(vec![], vec!["workspace".into()], vec![])))),
        ("Probe a request whose environment has no SystemRoot", without_system_root.clone()),
    ];
    for (label, probe_request) in checks {
        match v1::probe(Some(&probe_request)) {
            Ok(output) => match &output.error {
                Some(error) => lab.say(&format!("{label}: refused: {error}")),
                None => lab.say(&format!(
                    "{label}: tier {}, {} warning(s)",
                    output.tier.unwrap_or("none"),
                    output.warnings.len()
                )),
            },
            Err(error) => lab.say(&format!("{label}: {}: {}", error.code.as_str(), error.message)),
        }
    }
    lab.attempt("Run that request", || run(without_system_root));
}

#[cfg(not(windows))]
fn probe_part(lab: &mut Lab, _echo: &str, _workspace: &str, _secret: &str, _without_system_root: ContainerRequest) {
    lab.say("Probe the host: not on this OS (the Rust SDK compiles v1::probe only on Windows)");
    for label in [
        "Probe a request that denies a folder",
        "Probe a request with a relative path",
        "Probe a request whose environment has no SystemRoot",
        "Run that request",
    ] {
        lab.say(&format!("{label}: skipped, Windows only"));
    }
}

fn main() {
    let windows = cfg!(windows);
    let here = std::env::current_dir().expect("current folder").display().to_string();
    let workspace = Path::new(&here).join("workspace");
    let secret = workspace.join("secret");
    std::fs::create_dir_all(&secret).expect("create workspace/secret");
    let workspace = workspace.display().to_string();
    let secret = secret.display().to_string();
    let mut lab = Lab { here: here.clone(), step: 0, errors: Vec::new() };

    let echo = if windows { "cmd.exe /d /c echo hi" } else { "echo hi" };
    let allow_all = NetworkPolicy {
        egress: Some(NetworkEgressPolicy { default: Some(NetworkAction::Allow), ..Default::default() }),
        ingress: Some(NetworkIngressPolicy { default: Some(NetworkAction::Allow), host_loopback: Some(NetworkAction::Allow) }),
        ..Default::default()
    };

    println!("Part 1. What this host can run");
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
    for backend in &backends {
        let capabilities = sorted(backend.capabilities.iter().map(|c| capability(c).to_string()).collect());
        lab.detail(&format!(
            "{}: tier {}; capabilities {capabilities}; {} warning(s)",
            backend.backend,
            backend.tier.as_deref().unwrap_or("none"),
            backend.warnings.len()
        ));
        for warning in &backend.warnings {
            lab.detail(&format!("  warning: {warning}"));
        }
    }

    println!("\nPart 2. Will ProcessContainer take this request? (probe, Windows only)");
    let without_system_root = ContainerRequest {
        environment: Some(vec![("GREETING".into(), "hi".into())]),
        ..request(echo, None)
    };
    probe_part(&mut lab, echo, &workspace, &secret, without_system_root);

    println!("\nPart 3. Dry-run lifecycle requests (validate)");
    lab.attempt("Validate a WSLc provision", || {
        validate_provision(ProvisionRequest::wslc(None, None), Default::default()).map(validated)
    });
    lab.attempt("Validate a WSLc provision that denies a folder inside a mounted one", || {
        let mut provision = ProvisionRequest::wslc(None, None);
        provision.set_filesystem(grants(vec![workspace.clone()], vec![], vec![secret.clone()]));
        validate_provision(provision, Default::default()).map(validated)
    });
    lab.attempt("Validate an IsolationSession provision", || {
        let mut provision = ProvisionRequest::isolation_session(None);
        provision.set_network(allow_all.clone());
        validate_provision(provision, Default::default()).map(validated)
    });
    for (label, id) in [
        ("Validate starting a WSLc container that was never provisioned", "wslc:0123456789abcdef0123456789abcdef"),
        ("Validate starting an ID with no backend prefix", "not-an-id"),
        ("Validate starting an ID with an unknown prefix", "abc:123"),
    ] {
        lab.attempt(label, || {
            let id = ContainerId::parse(id)?;
            validate_start(&id, Default::default()).map(validated)
        });
    }

    println!("\nPart 4. When it fails anyway: who acts");
    lab.attempt("An empty command", || run(request("", None)));
    if windows {
        lab.attempt("A relative path in the policy", || {
            run(request(echo, Some(grants(vec![], vec!["workspace".into()], vec![]))))
        });
    } else {
        lab.attempt("A path with \"..\" in the policy", || {
            run(request(echo, Some(grants(vec![], vec![format!("{workspace}/../workspace")], vec![]))))
        });
    }
    lab.attempt("A backend from another OS", || {
        let containment = if windows { Containment::Bubblewrap } else { Containment::ProcessContainer(Default::default()) };
        run(ContainerRequest { containment, ..request(echo, None) })
    });
    let missing_folder = Path::new(&here).join("missing-folder").display().to_string();
    lab.attempt("A granted folder that does not exist", || {
        run(request(echo, Some(grants(vec![], vec![missing_folder], vec![]))))
    });
    let missing_program = Path::new(&here).join(if windows { "missing.exe" } else { "missing-program" }).display().to_string();
    lab.attempt("A program that does not exist", || run(request(&missing_program, None)));
    let extra = lab
        .errors
        .iter()
        .filter(|error| error.operation.is_some() || error.native_code.is_some() || error.remediation.is_some())
        .count();
    let total = lab.errors.len();
    lab.say(&format!("Errors with operation, nativeCode or remediation: {extra} of {total}"));
}
