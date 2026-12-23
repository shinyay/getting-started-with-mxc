// L300-01: find the least privilege that a tool needs, with Learning Mode. The program runs a small
// tool in ProcessContainer, records what the tool is denied (block) and everything it touches
// (allow), builds a policy from the record, and checks that policy without recording.
use std::error::Error;
use std::fs;
use std::path::{Path, PathBuf};

use mxc_sdk::v1::configs::{CaptureDenials, CaptureDenialsMode, ProcessContainerConfig, ProcessContainerFilesystem};
use mxc_sdk::v1::policy::FilesystemPolicy;
use mxc_sdk::v1::{self, BackendCapability, ContainerRequest, Containment, ExecutionResult, WaitResult};
use serde::Serialize;
use serde_json::Value;

// Every step runs the same tool in the project folder; only the policy and the capture mode change.
const COMMAND: &str = r"cmd.exe /d /c ..\tool\report.cmd";

// The policy of a step: the filesystem grants, the folders that the tool may list but not read
// (ProcessContainer only), and how to record denials (Block, Allow, or no recording).
#[derive(Clone)]
struct Settings {
    filesystem: FilesystemPolicy,
    enumerate_paths: Option<Vec<String>>,
    capture: Option<CaptureDenialsMode>,
}

// The request of step 1 in the JSON that wxc-exec reads, without captureDenials.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ExecutorConfig {
    version: &'static str,
    containment: &'static str,
    process: ExecutorProcess,
    filesystem: ExecutorFilesystem,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ExecutorProcess {
    command_line: &'static str,
    cwd: String,
    timeout: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ExecutorFilesystem {
    readonly_paths: Vec<String>,
}

struct Lab {
    // The folder that the program runs in, and the workspace in it.
    here: String,
    workspace: PathBuf,
}

impl Lab {
    fn at(&self, parts: &[&str]) -> String {
        let mut path = self.workspace.clone();
        path.extend(parts);
        path.to_string_lossy().into_owned()
    }

    fn report(&self) -> String {
        self.at(&["project", "out", "report.txt"])
    }

    // The record of a step goes to workspace\denials\<name>.json; MXC adds a run ID to the name.
    fn request(&self, settings: &Settings, name: &str) -> ContainerRequest {
        let mut config = ProcessContainerConfig::default();
        if let Some(mode) = settings.capture {
            let mut capture = CaptureDenials::default();
            capture.mode = mode;
            capture.output_path = Some(self.at(&["denials", &format!("{name}.json")]));
            config.capture_denials = Some(capture);
        }
        if let Some(paths) = &settings.enumerate_paths {
            let mut filesystem = ProcessContainerFilesystem::default();
            filesystem.enumerate_paths = paths.clone();
            config.filesystem = Some(filesystem);
        }
        ContainerRequest {
            containment: Containment::ProcessContainer(config),
            filesystem: Some(settings.filesystem.clone()),
            working_directory: Some(self.at(&["project"])),
            timeout_ms: Some(60_000),
            ..ContainerRequest::new(COMMAND)
        }
    }

    // Paths are printed relative to the folder the program runs in (.), so the output does not show
    // where the lab is. The run ID in the name of a record differs on every run.
    fn inside(&self, resource: &str) -> bool {
        let (here, resource) = (self.here.as_bytes(), resource.as_bytes());
        resource.len() > here.len() && resource[..here.len()].eq_ignore_ascii_case(here) && resource[here.len()] == b'\\'
    }

    fn shorten(&self, resource: &str) -> String {
        if self.inside(resource) {
            format!(".{}", &resource[self.here.len()..])
        } else {
            resource.to_string()
        }
    }

    // What the record says: where it is, how many denials it has, and the ones inside this folder.
    fn record(&self, result: &ExecutionResult) -> Result<Vec<String>, Box<dyn Error>> {
        let Some(capture) = result.output_metadata.as_ref().and_then(|metadata| metadata.capture_denials.as_ref()) else {
            return Ok(vec!["record: none".into()]);
        };
        let mut lines = vec![format!(
            "record: {}, {} denials",
            without_run_id(&self.shorten(&capture.output_path)),
            capture.total_denials
        )];
        let document: Value = serde_json::from_str(&fs::read_to_string(&capture.output_path)?)?;
        let denials = document["denials"].as_array().cloned().unwrap_or_default();
        let text = |denial: &Value, key: &str| denial[key].as_str().unwrap_or_default().to_string();
        let mut listed: Vec<(String, String)> = denials
            .iter()
            .filter(|denial| text(denial, "resourceType") == "file" && self.inside(&text(denial, "resource")))
            .map(|denial| (self.shorten(&text(denial, "resource")), text(denial, "accessType")))
            .collect();
        listed.sort();
        lines.extend(listed.iter().map(|(path, access)| format!("{access:<8} {path}")));
        lines.push(format!("and {} more outside this folder", denials.len() - listed.len()));
        Ok(lines)
    }

    fn step(&self, number: u32, title: &str, settings: &Settings) -> Result<(), Box<dyn Error>> {
        // Every step starts without the report, so that each one shows whether the tool can create it.
        let report = self.report();
        if Path::new(&report).exists() {
            fs::remove_file(&report)?;
        }
        match v1::run(self.request(settings, &format!("step{number}")), Default::default()) {
            Ok(result) => {
                let status = match result.outcome {
                    WaitResult::Exited(code) => format!("exit {code}"),
                    WaitResult::TimedOut => "exit timed out".into(),
                };
                println!("{number}. {title}: {status}");
                let mut lines = split(&result.stdout);
                lines.extend(split(&result.stderr));
                lines.extend(result.warnings.iter().map(|warning| format!("warning: {warning}")));
                let exists = if Path::new(&report).exists() { "yes" } else { "no" };
                lines.push(format!("report.txt exists: {exists}"));
                lines.extend(self.record(&result)?);
                for line in lines {
                    println!("   {line}");
                }
            }
            Err(error) => {
                // The first sentence says what is wrong; the rest of the message says how to fix it.
                let message = match error.message.find(". ") {
                    Some(end) => &error.message[..=end],
                    None => &error.message,
                };
                println!("{number}. {title}: MXC error {}", error.code.as_str());
                println!("   {message}");
            }
        }
        Ok(())
    }
}

fn split(bytes: &[u8]) -> Vec<String> {
    String::from_utf8_lossy(bytes)
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
        .map(String::from)
        .collect()
}

// denials.1234_abc.json -> denials.<run-id>.json
fn without_run_id(file: &str) -> String {
    let id_like = |id: &str| match id.split_once('_') {
        Some((pid, hex)) => {
            !pid.is_empty()
                && pid.bytes().all(|byte| byte.is_ascii_digit())
                && !hex.is_empty()
                && hex.bytes().all(|byte| byte.is_ascii_hexdigit())
        }
        None => false,
    };
    if let Some(stem) = file.strip_suffix(".json") {
        if let Some(dot) = stem.rfind('.') {
            if id_like(&stem[dot + 1..]) {
                return format!("{}.<run-id>.json", &stem[..dot]);
            }
        }
    }
    file.to_string()
}

fn run() -> Result<(), Box<dyn Error>> {
    // Learning Mode needs Windows ProcessContainer with native capture.
    let capable = v1::available_backends().iter().any(|backend| {
        backend.backend == "processcontainer" && backend.capabilities.contains(&BackendCapability::CaptureDenials)
    });
    if !capable {
        return Err("This lab needs Windows ProcessContainer with the captureDenials capability, which this host does not have.".into());
    }
    println!("This host can record denials: ProcessContainer has the captureDenials capability.");

    // The host app prepares the files. Only the tool runs inside MXC.
    let here = std::env::current_dir()?;
    let lab = Lab { workspace: here.join("workspace"), here: here.to_string_lossy().into_owned() };
    if lab.workspace.exists() {
        fs::remove_dir_all(&lab.workspace)?;
    }
    for folder in [&["tool"][..], &["project", "data"], &["project", "out"], &["secrets"], &["denials"]] {
        fs::create_dir_all(lab.at(folder))?;
    }
    fs::copy(Path::new("..").join("tool").join("report.cmd"), lab.at(&["tool", "report.cmd"]))?;
    fs::write(lab.at(&["project", "config.ini"]), "title=Monthly sales\r\n")?;
    fs::write(lab.at(&["project", "data", "sales.csv"]), "month,amount\r\n2026-11,120\r\n")?;
    fs::write(lab.at(&["secrets", "token.txt"]), "token-123\r\n")?;

    let tool_only = FilesystemPolicy { readonly_paths: vec![lab.at(&["tool"])], ..Default::default() };
    let settings = |filesystem: &FilesystemPolicy, capture| Settings { filesystem: filesystem.clone(), enumerate_paths: None, capture };

    println!("\nPart 1. Deny and record");
    lab.step(1, "Run the tool with a grant for its own folder", &settings(&tool_only, Some(CaptureDenialsMode::Block)))?;

    println!("\nPart 2. Allow and record");
    lab.step(2, "Run it again with mode allow", &settings(&tool_only, Some(CaptureDenialsMode::Allow)))?;

    println!("\nPart 3. Build the policy from the record");
    let readonly_paths = vec![lab.at(&["tool"]), lab.at(&["project", "config.ini"]), lab.at(&["project", "data", "sales.csv"])];
    let exact = FilesystemPolicy {
        readonly_paths: readonly_paths.clone(),
        readwrite_paths: vec![lab.report()],
        ..Default::default()
    };
    lab.step(3, "Grant exactly the files in the record", &settings(&exact, Some(CaptureDenialsMode::Block)))?;
    let final_policy = |capture| Settings {
        filesystem: FilesystemPolicy {
            readonly_paths: readonly_paths.clone(),
            readwrite_paths: vec![lab.at(&["project", "out"])],
            ..Default::default()
        },
        enumerate_paths: Some(vec![lab.at(&["project"]), lab.at(&["project", "data"])]),
        capture,
    };
    lab.step(4, "Let it list the folders, and write in the out folder", &final_policy(Some(CaptureDenialsMode::Block)))?;

    println!("\nPart 4. Check the policy without recording");
    lab.step(5, "Run the final policy without captureDenials", &final_policy(None))?;

    // The request of step 1, without captureDenials, for wxc-exec --audit.
    let config = ExecutorConfig {
        version: "1.0.0",
        containment: "processcontainer",
        process: ExecutorProcess { command_line: COMMAND, cwd: lab.at(&["project"]), timeout: 60_000 },
        filesystem: ExecutorFilesystem { readonly_paths: vec![lab.at(&["tool"])] },
    };
    fs::write(lab.at(&["report-tool.json"]), format!("{}\n", serde_json::to_string_pretty(&config)?))?;
    println!("\nSaved the request of step 1 for wxc-exec: {}", lab.shorten(&lab.at(&["report-tool.json"])));
    Ok(())
}

fn main() {
    if let Err(error) = run() {
        eprintln!("{error}");
        std::process::exit(1);
    }
}
