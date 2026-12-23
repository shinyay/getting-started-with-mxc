// L300-02: keep one container for a whole task. The program provisions an IsolationSession
// container, runs several commands in it as the agent account that Windows created for it, stops
// and starts it again, and deprovisions it. The container keeps its files between commands.
use std::error::Error as StdError;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::time::Instant;

use mxc_sdk::v1::container::{
    deprovision_container, provision_container, run_in_container, start_container, stop_container, validate_process,
    validate_provision,
};
use mxc_sdk::v1::policy::{NetworkAction, NetworkEgressPolicy, NetworkIngressPolicy, NetworkPolicy};
use mxc_sdk::v1::{ContainerId, Error, ExecutionRequest, ExecutionResult, ProvisionMetadata, ProvisionRequest, WaitResult};

struct Lab {
    here: String,
    temp: String,
    workspace: PathBuf,
    // The program keeps the container ID here while the container exists. MXC keeps no list of
    // containers, so the ID is the only way to reach the container again.
    id_file: PathBuf,
    // A file of yours that the agent must not read: your temp folder is inside your profile.
    secret_folder: PathBuf,
    number: u32,
}

impl Lab {
    // Print paths without the parts that differ between PCs.
    fn shown(&self, text: &str) -> String {
        text.replace(&self.here, ".").replace(&self.temp, "%TEMP%")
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

fn exit_and_output(result: &ExecutionResult) -> String {
    let status = match result.outcome {
        WaitResult::Exited(code) => format!("exit {code}"),
        WaitResult::TimedOut => "timed out".into(),
    };
    std::iter::once(status).chain(lines(&result.stdout)).chain(lines(&result.stderr)).collect::<Vec<_>>().join("; ")
}

// The step line for a call that may fail: what it returned, or what the MXC error says.
fn outcome(result: Result<ExecutionResult, Error>) -> String {
    match result {
        Ok(result) => exit_and_output(&result),
        Err(error) => failure(&error),
    }
}

// Runs one command in the container. Commands run as cmd.exe /c <command>.
fn command(id: &ContainerId, mut request: ExecutionRequest) -> Result<ExecutionResult, Error> {
    request.timeout_ms.get_or_insert(60_000);
    run_in_container(id, request, Default::default())
}

fn in_folder(id: &ContainerId, text: &str, folder: &str) -> Result<ExecutionResult, Error> {
    command(id, ExecutionRequest { working_directory: Some(folder.into()), ..ExecutionRequest::new(text) })
}

// The only network posture that IsolationSession accepts: the backend cannot filter traffic, so
// the request must say that everything is allowed.
fn network(egress: NetworkAction) -> NetworkPolicy {
    NetworkPolicy {
        egress: Some(NetworkEgressPolicy { default: Some(egress), ..Default::default() }),
        ingress: Some(NetworkIngressPolicy { default: Some(NetworkAction::Allow), host_loopback: Some(NetworkAction::Allow) }),
        ..Default::default()
    }
}

fn provision_request(egress: NetworkAction) -> ProvisionRequest {
    let mut request = ProvisionRequest::isolation_session(None);
    request.set_network(network(egress));
    request
}

// The Rust SDK has v1::probe only on Windows.
#[cfg(windows)]
fn available() -> Result<bool, Error> {
    Ok(mxc_sdk::v1::probe(None)?.probes.isolation_session_available)
}

#[cfg(not(windows))]
fn available() -> Result<bool, Error> {
    Ok(false)
}

// `active` holds the container while it exists, so that main can remove it after an error.
fn run(lab: &mut Lab, active: &mut Option<ContainerId>) -> Result<(), Box<dyn StdError>> {
    if !cfg!(windows) {
        return Err("This lab needs IsolationSession, a Windows backend; this host is not Windows.".into());
    }
    fs::create_dir_all(&lab.workspace)?;
    fs::create_dir_all(&lab.secret_folder)?;
    let secret = lab.secret_folder.join("secret.txt").display().to_string();
    fs::write(&secret, "a secret of the signed-in user\r\n")?;
    let id_file = lab.id_file.display().to_string();

    // A container that an interrupted run left behind still exists: remove it first.
    if lab.id_file.exists() {
        let leftover = ContainerId::parse(fs::read_to_string(&lab.id_file)?.trim())?;
        deprovision_container(&leftover, Default::default())?;
        fs::remove_file(&lab.id_file)?;
        println!("{}", lab.shown(&format!("Found {id_file} from an earlier run: deprovisioned that container\n")));
    }

    println!("Part 1. Before you create anything");
    let available = available()?;
    lab.say(&format!("Can this host create isolation sessions: {}", if available { "yes" } else { "no" }));
    if !available {
        return Err("This host cannot create isolation sessions. See the prerequisites of this lab.".into());
    }
    validate_provision(provision_request(NetworkAction::Allow), Default::default())?;
    lab.say("Validate a provision request that allows all traffic: passes");
    let blocked = match validate_provision(provision_request(NetworkAction::Deny), Default::default()) {
        Ok(_) => "passes".to_string(),
        Err(error) => failure(&error),
    };
    lab.say(&format!("Validate a provision request that blocks outgoing traffic: {blocked}"));

    println!("\nPart 2. Create the container");
    let start = Instant::now();
    let provisioned = provision_container(provision_request(NetworkAction::Allow), Default::default())?;
    let id = provisioned.container_id.clone();
    *active = Some(id.clone());
    fs::write(&lab.id_file, format!("{id}\n"))?;
    let Some(ProvisionMetadata::IsolationSessionProvision(metadata)) = &provisioned.metadata else {
        return Err("Provision returned no IsolationSession metadata.".into());
    };
    let shared = metadata.ephemeral_workspace_path.clone();
    lab.say(&format!("Provision: agent account {} ({})", metadata.agent_user_name, seconds(start)));
    lab.detail(&format!("shared folder: {shared}"));
    lab.detail(&format!("saved the container ID to {id_file}"));

    // The host and the agent exchange files through the shared folder.
    let shared_file = |name: &str| Path::new(&shared).join(name);
    fs::copy(Path::new("..").join("tool").join("count-lines.cmd"), shared_file("count-lines.cmd"))?;
    fs::write(shared_file("input.txt"), "2026-10,120\r\n2026-11,135\r\n2026-12,150\r\n")?;
    lab.say("Copy a tool and its input to the shared folder: count-lines.cmd, input.txt");

    let start = Instant::now();
    start_container(&id, Default::default())?;
    lab.say(&format!("Start ({})", seconds(start)));

    println!("\nPart 3. Several commands in one container");
    let whoami = command(&id, ExecutionRequest::new("whoami & cd"))?;
    lab.say(&format!("Who runs the commands: {}", lines(&whoami.stdout).join(", in ")));
    let install = in_folder(
        &id,
        r#"md "%USERPROFILE%\tools" && copy count-lines.cmd "%USERPROFILE%\tools" > NUL && echo installed count-lines.cmd in %USERPROFILE%\tools"#,
        &shared,
    )?;
    lab.say(&format!("Install the tool in the agent's profile: {}", exit_and_output(&install)));
    let used = in_folder(&id, r#"call "%USERPROFILE%\tools\count-lines.cmd" input.txt > result.txt"#, &shared)?;
    let status = match used.outcome {
        WaitResult::Exited(code) => format!("exit {code}"),
        WaitResult::TimedOut => "timed out".into(),
    };
    let result = fs::read_to_string(shared_file("result.txt"))?;
    lab.say(&format!("Use the tool; it writes result.txt in the shared folder: {status}; result.txt says \"{}\"", result.trim()));
    let yours = command(&id, ExecutionRequest::new(format!(r#"type "{secret}""#)))?;
    lab.say(&format!("Read {secret}: {}", exit_and_output(&yours)));
    let everyone = command(
        &id,
        ExecutionRequest::new(
            r"(echo written by the agent)> C:\Users\Public\mxc-l300-02.txt && type C:\Users\Public\mxc-l300-02.txt && del C:\Users\Public\mxc-l300-02.txt",
        ),
    )?;
    lab.say(&format!(r"Write in C:\Users\Public, which every user can write to: {}", exit_and_output(&everyone)));
    let greeting = |inherit: Option<bool>| ExecutionRequest {
        environment: Some(vec![("GREETING".into(), "hello".into())]),
        inherit_default_environment: inherit,
        ..ExecutionRequest::new("echo GREETING=%GREETING%")
    };
    let validated = match validate_process(&id, greeting(None), Default::default()) {
        Ok(_) => "passes".to_string(),
        Err(error) => failure(&error),
    };
    lab.say(&format!("Set an environment variable: {validated}"));
    let inherited = command(&id, greeting(Some(true)))?;
    lab.detail(&format!("with inheritDefaultEnvironment: {}", exit_and_output(&inherited)));

    println!("\nPart 4. Stop and start again");
    let start = Instant::now();
    stop_container(&id, Default::default())?;
    lab.say(&format!("Stop ({})", seconds(start)));
    lab.say(&format!("Run a command while it is stopped: {}", outcome(command(&id, ExecutionRequest::new("whoami")))));
    let start = Instant::now();
    start_container(&id, Default::default())?;
    lab.say(&format!("Start again ({})", seconds(start)));
    let again = in_folder(&id, r#"call "%USERPROFILE%\tools\count-lines.cmd" input.txt"#, &shared)?;
    lab.say(&format!("Use the installed tool again: {}", exit_and_output(&again)));

    println!("\nPart 5. Deprovision");
    // The shared folder goes away with the container: collect the result first.
    let copied = lab.workspace.join("result.txt");
    fs::copy(shared_file("result.txt"), &copied)?;
    lab.say(&format!("Copy result.txt from the shared folder to {}", copied.display()));
    let start = Instant::now();
    deprovision_container(&id, Default::default())?;
    *active = None;
    fs::remove_file(&lab.id_file)?;
    lab.say(&format!("Deprovision ({})", seconds(start)));
    lab.detail(&format!("removed {id_file}"));
    lab.say(&format!("Run a command after deprovision: {}", outcome(command(&id, ExecutionRequest::new("whoami")))));
    lab.say(&format!("The shared folder exists: {}", if Path::new(&shared).exists() { "yes" } else { "no" }));
    Ok(())
}

fn main() -> ExitCode {
    let here = std::env::current_dir().expect("current folder");
    let temp = std::env::temp_dir();
    let workspace = here.join("workspace");
    let mut lab = Lab {
        here: here.display().to_string(),
        temp: temp.display().to_string().trim_end_matches('\\').to_string(),
        id_file: workspace.join("container-id.txt"),
        workspace,
        secret_folder: temp.join("mxc-l300-02"),
        number: 0,
    };
    let mut active = None;
    let mut code = ExitCode::SUCCESS;
    if let Err(error) = run(&mut lab, &mut active) {
        match error.downcast_ref::<Error>() {
            Some(mxc) => eprintln!("{}", failure(mxc)),
            None => eprintln!("{error}"),
        }
        code = ExitCode::FAILURE;
    }
    // Whatever happened, do not leave a Windows account behind.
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
    let _ = fs::remove_dir_all(&lab.secret_folder);
    code
}
