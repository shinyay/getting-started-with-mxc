// Lab L400-08: a host that runs Linux commands in MicroVMs through the V1.Dev JSON API of MXC. MicroVM is an
// experimental backend: the host passes the opt-in as an argument, and it sends complete request JSON,
// because the typed V1 API has no MicroVM. The host captures one command, reads another while it runs,
// keeps one MicroVM for two commands, and asks for Hyperlight, which the SDKs of MXC 1.3.0 cannot run.
use std::collections::BTreeMap;
use std::fs;
use std::io::{BufRead, BufReader, Read};
use std::path::Path;
use std::process::ExitCode;
use std::thread;
use std::time::Instant;

use mxc_sdk::v1::dev::{self, JsonOptions};
use mxc_sdk::v1::{Error, WaitResult};
use serde_json::{json, Value};

const USAGE: &str = "Usage: cargo run";
const VERSION: &str = "1.1.0-alpha";
const IMAGE: &str = "mcr.microsoft.com/azurelinux/base/core:3.0";
const NOTE: &str = "written by the first exec";
const FROM_GUEST: &str = "from the guest";
const TIMEOUT_MS: u64 = 60_000;
const TITLES: [&str; 5] = [
    "MicroVM needs an opt-in that the JSON cannot give",
    "a captured run returns the output and the exit code at the end",
    "a spawned run hands over each line while the command runs",
    "a provisioned MicroVM keeps its state from one exec to the next, and its mapped folder reaches the host",
    "the SDK cannot run Hyperlight in MXC 1.3.0",
];

// One step's result: what MXC reported, and the lines that the workload printed.
#[derive(Clone, Default)]
struct Outcome {
    status: String,
    lines: Vec<String>,
    code: Option<String>,
}

fn split(bytes: &[u8]) -> Vec<String> {
    String::from_utf8_lossy(bytes).lines().map(str::trim).filter(|line| !line.is_empty()).map(String::from).collect()
}

/// The path where the MicroVM sees a host folder: C:\a\b becomes /mnt/c/a/b.
fn guest_path(host_path: &str) -> String {
    format!("/mnt/{}/{}", host_path[..1].to_ascii_lowercase(), host_path[3..].replace('\\', "/"))
}

fn failure(error: &Error) -> Outcome {
    let code = error.code.as_str().to_string();
    Outcome { status: format!("MXC error {code}"), lines: vec![error.message.clone()], code: Some(code) }
}

fn exited(outcome: &WaitResult) -> String {
    match outcome {
        WaitResult::Exited(code) => format!("exit {code}"),
        WaitResult::TimedOut => "exit timed out".into(),
    }
}

fn request(command_line: &str) -> String {
    json!({
        "version": VERSION,
        "containment": "microvm",
        "microvm": { "image": IMAGE },
        "process": { "commandLine": command_line, "timeout": TIMEOUT_MS },
    })
    .to_string()
}

fn capture(json: &str, experimental: bool) -> Outcome {
    match dev::run_json(json, JsonOptions { experimental }) {
        Ok(result) => {
            let mut lines = split(&result.stdout);
            lines.extend(split(&result.stderr));
            Outcome { status: exited(&result.outcome), lines, code: None }
        }
        Err(error) => failure(&error),
    }
}

/// Reads a stream line by line on its own thread, and notes when each line arrived.
fn timed_lines(stream: Option<Box<dyn Read + Send>>) -> thread::JoinHandle<Vec<(String, Instant)>> {
    thread::spawn(move || match stream {
        Some(stream) => BufReader::new(stream)
            .lines()
            .map_while(Result::ok)
            .map(|line| line.trim().to_string())
            .filter(|line| !line.is_empty())
            .map(|line| (line, Instant::now()))
            .collect(),
        None => Vec::new(),
    })
}

fn spawned(json: &str) -> Outcome {
    let mut child = match dev::spawn_json(json, JsonOptions { experimental: true }) {
        Ok(child) => child,
        Err(error) => return failure(&error),
    };
    let stdout = timed_lines(child.take_stdout());
    let stderr = timed_lines(child.take_stderr());
    let stdout = stdout.join().unwrap_or_default();
    let stderr = stderr.join().unwrap_or_default();
    let status = match child.wait() {
        Ok(outcome) => exited(&outcome),
        Err(error) => format!("wait failed: {error}"),
    };
    let first = stdout.iter().find(|(text, _)| text == "first").map(|(_, at)| *at);
    let mut lines: Vec<String> = stdout
        .iter()
        .map(|(text, at)| match (text.as_str(), first) {
            ("second", Some(first)) => {
                let gap = at.duration_since(first).as_millis();
                format!("second ({} after first)", if gap >= 1_000 { "1 s or more" } else { "less than 1 s" })
            }
            _ => text.clone(),
        })
        .collect();
    lines.extend(stderr.into_iter().map(|(text, _)| text));
    Outcome { status, lines, code: None }
}

fn phase(operation: fn(&str, JsonOptions) -> Result<String, Error>, json: &str) -> Outcome {
    match operation(json, JsonOptions { experimental: true }) {
        Ok(response) => Outcome { status: response, lines: Vec::new(), code: None },
        Err(error) => failure(&error),
    }
}

fn exec(json: &str) -> Outcome {
    match dev::run_in_container_json(json, JsonOptions { experimental: true }) {
        Ok(result) => {
            let mut lines = split(&result.stdout);
            lines.extend(split(&result.stderr));
            Outcome { status: exited(&result.outcome), lines, code: None }
        }
        Err(error) => failure(&error),
    }
}

/// Replaces each sandbox ID in a response, which differs on every run, with a description of it.
fn hide_ids(text: &str) -> String {
    let mut result = String::new();
    let mut rest = text;
    while let Some(found) = rest.find("microvm:") {
        let start = found + "microvm:".len();
        let digits = rest[start..].chars().take_while(|letter| letter.is_ascii_hexdigit() && !letter.is_ascii_uppercase()).count();
        result.push_str(&rest[..start]);
        if digits == 32 {
            result.push_str("<32 hexadecimal digits>");
            rest = &rest[start + 32..];
        } else {
            rest = &rest[start..];
        }
    }
    result.push_str(rest);
    result
}

struct Run {
    steps: BTreeMap<u32, Outcome>,
    counts: BTreeMap<&'static str, u32>,
}

impl Run {
    fn step(&mut self, number: u32, title: &str, outcome: Outcome) {
        println!("{number}. {title}: {}", outcome.status);
        for line in &outcome.lines {
            println!("   {line}");
        }
        self.steps.insert(number, outcome);
    }

    fn at(&self, number: u32) -> Outcome {
        self.steps.get(&number).cloned().unwrap_or(Outcome { status: "not run".into(), ..Default::default() })
    }

    fn first(&self, number: u32) -> String {
        let outcome = self.at(number);
        match outcome.lines.first() {
            Some(line) => format!("{}: {line}", outcome.status),
            None => outcome.status,
        }
    }

    fn report(&mut self, number: usize, status: &'static str, evidence: &str) {
        *self.counts.entry(status).or_default() += 1;
        println!("{status} {number} - {} ({evidence})", TITLES[number - 1]);
    }

    fn finish(&self) -> ExitCode {
        let count = |status: &str| self.counts.get(status).copied().unwrap_or_default();
        println!("5 checks: {} passed, {} failed, {} not run", count("ok"), count("not ok"), count("not run"));
        ExitCode::from(if count("not ok") > 0 { 1 } else if count("not run") > 0 { 2 } else { 0 })
    }
}

fn main() -> ExitCode {
    if std::env::args().len() > 1 {
        eprintln!("{USAGE}");
        return ExitCode::from(2);
    }
    let system = match std::env::consts::OS {
        "windows" => "windows",
        "linux" => "linux",
        "macos" => "macos",
        other => other,
    };
    let arch = match std::env::consts::ARCH {
        "x86_64" => "x64",
        "aarch64" => "arm64",
        other => other,
    };
    println!("L400-08 MicroVM and Hyperlight through the SDK on {system} {arch}");
    let mut run = Run { steps: BTreeMap::new(), counts: BTreeMap::new() };

    if !cfg!(all(windows, target_arch = "x86_64")) {
        println!("control: this lab runs on Windows x64");
        for number in 1..=TITLES.len() {
            run.report(number, "not run", "this lab runs on Windows x64");
        }
        return run.finish();
    }

    // Run this program from its folder: the folder that the MicroVM writes to goes there.
    let workspace = std::path::absolute("workspace").expect("the current folder");
    let out = workspace.join("out");
    let out_text = out.to_string_lossy().to_string();

    println!("\nPart 1. The opt-in");
    run.step(1, "Run a MicroVM request without the opt-in", capture(&request(&format!("echo '{FROM_GUEST}'")), false));

    println!("\nPart 2. Create and run");
    run.step(
        2,
        "Capture a command that writes to stdout and stderr, then exits 3",
        capture(&request(&format!("echo '{FROM_GUEST}'; uname -s; echo 'to stderr' >&2; exit 3")), true),
    );
    // Without a hypervisor that the NVX agent can use, or without the NVX runtime, no MicroVM starts.
    let unavailable = run.at(2).code.as_deref() == Some("backend_unavailable");
    let mut written: Option<String> = None;
    if !unavailable {
        run.step(
            3,
            "Spawn a command that prints a line, sleeps 2 s and prints another",
            spawned(&request("echo first; sleep 2; echo second; echo 'to stderr' >&2")),
        );

        println!("\nPart 3. One MicroVM for several commands");
        let _ = fs::remove_dir_all(&workspace);
        fs::create_dir_all(&out).expect("the workspace/out folder");
        let mut provisioned = phase(
            dev::provision_container_json,
            &json!({
                "version": VERSION,
                "phase": "provision",
                "containment": "microvm",
                "microvm": { "image": IMAGE },
                "filesystem": { "readwritePaths": [out_text] },
            })
            .to_string(),
        );
        let mut sandbox_id: Option<String> = None;
        if provisioned.code.is_none() {
            sandbox_id = serde_json::from_str::<Value>(&provisioned.status)
                .ok()
                .and_then(|response| response.pointer("/result/sandboxId").and_then(Value::as_str).map(String::from));
            provisioned.status = hide_ids(&provisioned.status);
        }
        run.step(4, "Provision, with workspace/out read-write", provisioned);
        if let Some(id) = sandbox_id {
            let lifecycle = |name: &str| json!({ "version": VERSION, "phase": name, "sandboxId": id }).to_string();
            let command = |command_line: String| {
                json!({
                    "version": VERSION,
                    "phase": "exec",
                    "sandboxId": id,
                    "process": { "commandLine": command_line, "timeout": TIMEOUT_MS },
                })
                .to_string()
            };
            run.step(5, "Start", phase(dev::start_container_json, &lifecycle("start")));
            run.step(
                6,
                "Exec: note the boot ID and a line in /root, write guest.txt to workspace/out, and exit 4",
                exec(&command(format!(
                    "cat /proc/sys/kernel/random/boot_id > /root/boot.txt; echo '{NOTE}' > /root/note.txt; echo '{FROM_GUEST}' > '{}/guest.txt'; exit 4",
                    guest_path(&out_text)
                ))),
            );
            run.step(
                7,
                "Exec: compare the boot ID, and read the note",
                exec(&command(
                    "[ \"$(cat /proc/sys/kernel/random/boot_id)\" = \"$(cat /root/boot.txt)\" ] && echo \"the same boot as exec 1\" || echo \"another boot\"; cat /root/note.txt".into(),
                )),
            );
            run.step(8, "Stop", phase(dev::stop_container_json, &lifecycle("stop")));
            run.step(9, "Deprovision", phase(dev::deprovision_container_json, &lifecycle("deprovision")));
            let file = Path::new(&out).join("guest.txt");
            written = fs::read_to_string(&file).ok().map(|text| text.trim().to_string());
            println!("   the host reads workspace/out/guest.txt: {}", written.as_deref().unwrap_or("(no file)"));
        }
    }

    println!("\nPart 4. Hyperlight");
    run.step(
        10,
        "Run a Hyperlight request through the SDK",
        capture(
            &json!({
                "version": VERSION,
                "containment": "hyperlight",
                "hyperlight": { "runtime": "python" },
                "process": { "commandLine": "print('hello from hyperlight')", "timeout": TIMEOUT_MS },
            })
            .to_string(),
            true,
        ),
    );

    println!();
    let step1 = run.at(1);
    let refused = step1.code.as_deref() == Some("backend_unavailable") && step1.lines.first().is_some_and(|line| line.contains("experimental"));
    let evidence = format!("step 1: {}", run.first(1));
    run.report(1, if refused { "ok" } else { "not ok" }, &evidence);
    if unavailable {
        let reason = format!("MXC cannot start a MicroVM on this host: {}", run.at(2).lines.first().cloned().unwrap_or_default());
        for number in [2, 3, 4] {
            run.report(number, "not run", &reason);
        }
    } else {
        let (two, three) = (run.at(2), run.at(3));
        let captured = two.status == "exit 3" && two.lines.join("|") == format!("{FROM_GUEST}|Linux|to stderr");
        run.report(2, if captured { "ok" } else { "not ok" }, &format!("step 2: {}, {}", two.status, two.lines.join(", ")));
        let streamed = three.status == "exit 0" && three.lines.join("|") == "first|second (1 s or more after first)|to stderr";
        run.report(3, if streamed { "ok" } else { "not ok" }, &format!("step 3: {}, {}", three.status, three.lines.join(", ")));
        let empty = "{\"result\":{}}";
        let seven = run.at(7);
        let problems: Vec<String> = [
            (!run.at(4).status.contains("\"sandboxId\":\"microvm:<32 hexadecimal digits>\"")).then(|| format!("step 4: {}", run.first(4))),
            (run.at(5).status != empty).then(|| format!("step 5: {}", run.first(5))),
            (run.at(6).status != "exit 4").then(|| format!("step 6: {}", run.first(6))),
            (seven.status != "exit 0" || seven.lines.join("|") != format!("the same boot as exec 1|{NOTE}"))
                .then(|| format!("step 7: {}, {}", seven.status, seven.lines.join(", "))),
            (run.at(8).status != empty).then(|| format!("step 8: {}", run.first(8))),
            (run.at(9).status != empty).then(|| format!("step 9: {}", run.first(9))),
            (written.as_deref() != Some(FROM_GUEST)).then(|| format!("guest.txt: {}", written.as_deref().unwrap_or("(no file)"))),
        ]
        .into_iter()
        .flatten()
        .collect();
        let evidence = if problems.is_empty() {
            "step 7: the same boot, and the note from step 6; the host read guest.txt".to_string()
        } else {
            problems.join("; ")
        };
        run.report(4, if problems.is_empty() { "ok" } else { "not ok" }, &evidence);
    }
    let ten = run.at(10);
    let unsupported = ten.code.as_deref() == Some("unsupported_containment") && ten.lines.first().is_some_and(|line| line.contains("hyperlight"));
    let evidence = format!("step 10: {}", run.first(10));
    run.report(5, if unsupported { "ok" } else { "not ok" }, &evidence);
    run.finish()
}
