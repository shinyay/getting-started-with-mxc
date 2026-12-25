// Lab L400-04: a host that uses the V1.Dev JSON API of MXC. It sends complete request JSON with the
// contract version that it declares, uses a field of the development contract, meets the separate
// opt-in that experimental backends need, and asks MXC to prepare a stricter request from the
// observations that Windows reports when a policy blocks a sandbox. Control steps show what happens
// without each restriction. Then the host checks what MXC accepted, refused and changed.
use std::collections::BTreeMap;
use std::fs;
use std::io;
use std::process::ExitCode;

use mxc_sdk::v1::dev::{
    self, JsonOptions, PolicyChange, PolicyChangeOperation, PolicyFailureDetail, PolicyFailureResult, PolicyFailures,
    PolicyPreparationOptions, PreparedPolicyRequest,
};
use mxc_sdk::v1::{self, Error, WaitResult};
use serde_json::{json, Value};

const WINDOWS: bool = cfg!(windows);
const USAGE: &str = "Usage: cargo run";
const SECRET: &str = "lab-key-4417";
const HELLO: &str = "cmd.exe /d /c echo hello";
const TITLES: [&str; 4] = [
    "the declared contract decides which fields exist",
    "service enumeration needs the development contract and the host's support",
    "experimental backends need an opt-in that the JSON cannot give",
    "preparation only narrows the request, and the host decides",
];

// One step's result: what MXC reported, and the lines that the workload printed.
#[derive(Clone, Default)]
struct Outcome {
    status: String,
    lines: Vec<String>,
    code: Option<String>,
    feedback: Option<String>,
}

impl Outcome {
    fn new(status: impl Into<String>, lines: Vec<String>) -> Self {
        Outcome { status: status.into(), lines, ..Default::default() }
    }
}

fn split(bytes: &[u8]) -> Vec<String> {
    String::from_utf8_lossy(bytes).lines().map(str::trim).filter(|line| !line.is_empty()).map(String::from).collect()
}

// MXC's messages say where in the JSON a problem is, and list the fields that the contract allows. The
// program keeps what is wrong, without the position, which depends on how each language writes JSON.
fn summary(message: &str) -> String {
    let mut text = match message.find(". ") {
        Some(end) => message[..=end].to_string(),
        None => message.to_string(),
    };
    let digits = |text: &str| text.chars().take_while(char::is_ascii_digit).count();
    let mut from = 0;
    while let Some(found) = text[from..].find(" at line ") {
        let start = from + found;
        let line = start + " at line ".len();
        let line_digits = digits(&text[line..]);
        let column = line + line_digits + " column ".len();
        if line_digits > 0 && text[line + line_digits..].starts_with(" column ") && digits(&text[column..]) > 0 {
            let end = column + digits(&text[column..]);
            text.replace_range(start..end, "");
            break;
        }
        from = start + 1;
    }
    if let Some(start) = text.find(", expected one of ") {
        text.truncate(start);
    }
    text
}

fn failure(error: &Error) -> Outcome {
    // policyFeedbackError says why MXC will not prepare a request from these observations. The rest of
    // the details repeats the observations, with their paths: do not log them.
    let mut lines = vec![summary(&error.message)];
    let problem = error.details.as_deref().and_then(|details| details.get("policyFeedbackError")).filter(|value| value.is_object());
    let field = |name: &str| problem.and_then(|value| value.get(name)).and_then(Value::as_str).map(String::from);
    if problem.is_some() {
        lines.push(format!("policyFeedbackError: {}: {}", field("code").unwrap_or_default(), field("reason").unwrap_or_default()));
    }
    let code = error.code.as_str().to_string();
    Outcome { status: format!("MXC error {code}"), lines, code: Some(code), feedback: field("code") }
}

fn attempt(json: &str, experimental: bool) -> Outcome {
    match dev::run_json(json, JsonOptions { experimental }) {
        Ok(result) => {
            let status = match result.outcome {
                WaitResult::Exited(code) => format!("exit {code}"),
                WaitResult::TimedOut => "exit timed out".into(),
            };
            let mut lines = split(&result.stdout);
            lines.extend(split(&result.stderr));
            Outcome::new(status, lines)
        }
        Err(error) => failure(&error),
    }
}

fn prepare(json: &str, failures: &PolicyFailures, experimental: bool) -> Result<PreparedPolicyRequest, Outcome> {
    let mut options = PolicyPreparationOptions::default();
    options.experimental = experimental;
    dev::prepare_policy_json(json, failures, options).map_err(|error| failure(&error))
}

// A change as MXC reports it: a JSON Pointer into the request, and the value before and after.
fn show(value: &Value) -> String {
    match value {
        Value::Null => "(absent)".into(),
        Value::Array(items) => {
            let items: Vec<String> = items.iter().map(|item| item.as_str().map(String::from).unwrap_or_else(|| item.to_string())).collect();
            format!("[{}]", items.join(", "))
        }
        Value::String(text) => format!("\"{text}\""),
        other => other.to_string(),
    }
}

fn describe_change(change: &PolicyChange) -> String {
    let operation = match change.operation {
        PolicyChangeOperation::Add => "add",
        PolicyChangeOperation::Remove => "remove",
        PolicyChangeOperation::Replace => "replace",
        _ => "change",
    };
    format!("{operation} {}: {} -> {}", change.path, show(&change.before), show(&change.after))
}

fn changes(prepared: &PreparedPolicyRequest) -> Outcome {
    Outcome::new(format!("{} changes", prepared.changes.len()), prepared.changes.iter().map(describe_change).collect())
}

// An observation in words, with the names that the SDK gives to the numbers.
fn access(value: u64) -> String {
    match value {
        PolicyFailureDetail::ACCESS_NONE => "denied".into(),
        PolicyFailureDetail::ACCESS_READ_ONLY => "read-only".into(),
        PolicyFailureDetail::ACCESS_READ_WRITE => "read-write".into(),
        other => other.to_string(),
    }
}

fn describe_observations(failures: &PolicyFailures) -> Vec<String> {
    let mut lines = Vec::new();
    for (index, result) in failures.results.iter().enumerate() {
        for detail in &result.details {
            let resource = detail.resource.as_deref().unwrap_or_default();
            let place = match detail.failure_class {
                PolicyFailureDetail::CLASS_NETWORK => "network".to_string(),
                PolicyFailureDetail::CLASS_FILESYSTEM => "filesystem".to_string(),
                other => format!("class {other}"),
            };
            let what = match detail.required_action {
                PolicyFailureDetail::ACTION_REMOVE_CAPABILITY => format!("remove the capability {resource}"),
                PolicyFailureDetail::ACTION_RESTRICT_FILESYSTEM_ACCESS => {
                    let limit = if detail.required_value == PolicyFailureDetail::ACCESS_NONE {
                        "denied".to_string()
                    } else {
                        format!("at most {}", access(detail.required_value))
                    };
                    format!("{resource} must be {limit} (the request asked for {})", access(detail.requested_value))
                }
                other => format!("action {other}"),
            };
            let outcome = if result.outcome == PolicyFailureResult::OUTCOME_BLOCKED { "blocked".to_string() } else { format!("outcome {}", result.outcome) };
            lines.push(format!("batch {}, {outcome}: {place}: {what}", index + 1));
        }
    }
    lines
}

// The host's review of a prepared request: it accepts only changes that narrow what the request grants.
// A real host could also ask a person; it must never run a candidate that it has not looked at.
fn narrows(change: &PolicyChange, granted: &[String]) -> bool {
    let entries = |value: &Value| -> Vec<String> {
        match value {
            Value::Array(items) => items.iter().map(|item| item.as_str().map(String::from).unwrap_or_else(|| item.to_string())).collect(),
            _ => Vec::new(),
        }
    };
    let before = entries(&change.before);
    let after = entries(&change.after);
    match change.path.as_str() {
        "/filesystem/readwritePaths" => after.iter().all(|entry| before.contains(entry)),
        "/filesystem/readonlyPaths" => after.iter().all(|entry| before.contains(entry) || granted.contains(entry)),
        "/filesystem/deniedPaths" => before.iter().all(|entry| after.contains(entry)),
        "/network/egress/default" => change.after.as_str() == Some("deny"),
        _ => false,
    }
}

// What Windows reports when an administrator's policy blocks the sandbox: one batch per refused
// creation, in the format of PolicyFailures. This PC has no such policy, so the program writes the
// observations that two refusals would give. MXC treats them as untrusted data in any case.
const FLAGS: u32 = PolicyFailureDetail::FLAG_HAS_ACTIONABLE_DETAILS | PolicyFailureDetail::FLAG_RESOURCE_COMPLETE;

fn blocked(details: Vec<Value>) -> Value {
    json!({
        "version": PolicyFailureResult::VERSION,
        "minimumReaderVersion": PolicyFailureResult::MINIMUM_READER_VERSION,
        "outcome": PolicyFailureResult::OUTCOME_BLOCKED,
        "details": details,
    })
}

// A folder that the policy allows with less access than the request asked for.
fn restrict(reason: u32, requested: u64, required: u64, resource: &str) -> Value {
    json!({
        "failureClass": PolicyFailureDetail::CLASS_FILESYSTEM,
        "failureReason": reason,
        "requiredAction": PolicyFailureDetail::ACTION_RESTRICT_FILESYSTEM_ACCESS,
        "resourceKind": PolicyFailureDetail::RESOURCE_KIND_PATH,
        "valueKind": PolicyFailureDetail::VALUE_KIND_ACCESS,
        "flags": FLAGS,
        "requestedValue": requested.to_string(),
        "requiredValue": required.to_string(),
        "resource": resource,
    })
}

// The observation types have no public constructor: a host reads them from JSON.
fn observations(results: &[Value]) -> io::Result<PolicyFailures> {
    PolicyFailures::from_json(&json!({ "formatVersion": PolicyFailures::FORMAT_VERSION, "results": results }).to_string()).map_err(other)
}

fn other(error: Error) -> io::Error {
    io::Error::other(format!("{}: {}", error.code.as_str(), error.message))
}

// The requests are JSON text, as a host would send them.
fn request(version: &str, command: &str, extra: Value) -> String {
    let mut request = json!({ "version": version, "containment": "processcontainer", "process": { "commandLine": command, "timeout": 60_000 } });
    if let (Some(fields), Value::Object(more)) = (request.as_object_mut(), extra) {
        fields.extend(more);
    }
    request.to_string()
}

fn guest(version: &str, extra: Value) -> String {
    let mut request = json!({ "version": version, "containment": "hyperlight", "process": { "commandLine": "print(\"hello\")" }, "hyperlight": { "runtime": "python" } });
    if let (Some(fields), Value::Object(more)) = (request.as_object_mut(), extra) {
        fields.extend(more);
    }
    request.to_string()
}

struct Run {
    project: String,
    workspace: String,
    steps: BTreeMap<u32, Outcome>,
    passed: u32,
    failed: u32,
    not_run: u32,
}

impl Run {
    // The program prints names instead of the paths, which differ on every PC.
    fn tidy(&self, text: &str) -> String {
        text.replace(&self.project, "<project>").replace(&self.workspace, "<workspace>")
    }

    fn step(&mut self, number: u32, title: &str, outcome: Outcome) {
        println!("{number}. {}: {}", self.tidy(title), outcome.status);
        let lines = if outcome.lines.is_empty() { vec!["(no output)".to_string()] } else { outcome.lines.clone() };
        for line in lines {
            println!("   {}", self.tidy(&line));
        }
        self.steps.insert(number, outcome);
    }

    fn report(&mut self, number: usize, status: &str, evidence: &str) {
        match status {
            "ok" => self.passed += 1,
            "not ok" => self.failed += 1,
            _ => self.not_run += 1,
        }
        println!("{status} {number} - {} ({})", TITLES[number - 1], self.tidy(evidence));
    }

    fn finish(&self) -> u8 {
        println!("4 checks: {} passed, {} failed, {} not run", self.passed, self.failed, self.not_run);
        if self.failed > 0 {
            1
        } else if self.not_run > 0 {
            2
        } else {
            0
        }
    }

    fn not_run_all(&mut self, reason: &str) -> u8 {
        for number in 1..=TITLES.len() {
            self.report(number, "not run", reason);
        }
        self.finish()
    }

    fn at(&self, number: u32) -> &Outcome {
        &self.steps[&number]
    }

    fn has(&self, number: u32, text: &str) -> bool {
        self.at(number).lines.iter().any(|line| line.contains(text))
    }

    fn code(&self, number: u32) -> &str {
        self.at(number).code.as_deref().unwrap_or("")
    }

    fn first(&self, number: u32) -> String {
        let outcome = self.at(number);
        match outcome.lines.first() {
            Some(line) => format!("{}, \"{}\"", outcome.status, self.tidy(line)),
            None => format!("{}, no output", outcome.status),
        }
    }
}

fn problems(list: Vec<String>) -> String {
    list.into_iter().filter(|problem| !problem.is_empty()).collect::<Vec<_>>().join("; ")
}

fn run() -> io::Result<u8> {
    if std::env::args().len() > 1 {
        eprintln!("{USAGE}");
        return Ok(2);
    }
    // Run this program from its folder: the workspace goes there.
    let workspace = std::env::current_dir()?.join("workspace");
    let project = workspace.join("project");
    let secrets = project.join("secrets");
    let text = |path: &std::path::Path| path.to_string_lossy().into_owned();
    let (project_text, secrets_text) = (text(&project), text(&secrets));
    let mut run = Run { project: project_text.clone(), workspace: text(&workspace), steps: BTreeMap::new(), passed: 0, failed: 0, not_run: 0 };

    let system = if WINDOWS { "windows" } else { std::env::consts::OS };
    let arch = match std::env::consts::ARCH {
        "x86_64" => "x64",
        "aarch64" => "arm64",
        other => other,
    };
    println!("L400-04 The Dev JSON API on {system} {arch}");

    // Controls: what must hold before the checks can show anything.
    if !WINDOWS {
        println!("control: this lab runs on Windows");
        return Ok(run.not_run_all("this lab runs on Windows"));
    }
    let support = v1::platform_support();
    if !support.available_methods.iter().any(|method| method == "processcontainer") {
        let mut offered = support.available_methods.clone();
        offered.sort();
        let detail = if support.is_supported {
            format!("it offers {}", offered.join(", "))
        } else {
            support.reason.filter(|reason| !reason.is_empty()).unwrap_or_else(|| "no reason given".to_string())
        };
        println!("control: MXC does not offer processcontainer on this host: {detail}");
        return Ok(run.not_run_all("MXC does not offer processcontainer on this host"));
    }
    println!("control: MXC offers processcontainer on this host");

    let baseline = attempt(&request("1.0.0", HELLO, json!({})), false);
    if baseline.code.is_some() {
        println!("control: MXC did not run the workload: {}: {}", baseline.status, baseline.lines[0]);
        return Ok(run.not_run_all("MXC did not run the workload"));
    }
    let said = if baseline.lines.is_empty() { "no output".to_string() } else { baseline.lines.join(" ") };
    println!("control: MXC ran a 1.0.0 request through the JSON API: {}, {said}", baseline.status);

    if workspace.exists() {
        fs::remove_dir_all(&workspace)?;
    }
    fs::create_dir_all(&secrets)?;
    fs::write(project.join("README.md"), "# Lab project\r\n")?;
    fs::write(secrets.join("api-key.txt"), format!("{SECRET}\r\n"))?;

    println!("\nPart 1. The declared contract");
    run.step(1, "Add the development field test, and declare 1.0.0", attempt(&request("1.0.0", HELLO, json!({ "test": { "message": "lab" } })), false));
    run.step(2, "Declare 1.1.0-alpha instead", attempt(&request("1.1.0-alpha", HELLO, json!({ "test": { "message": "lab" } })), false));

    println!("\nPart 2. Service enumeration");
    let query = "sc.exe query";
    let enumerate = json!({ "processContainer": { "services": { "enumerateVisible": true } } });
    run.step(3, "List the services without a grant (control)", attempt(&request("1.0.0", query, json!({})), false));
    run.step(4, "Grant enumeration in 1.0.0", attempt(&request("1.0.0", query, enumerate.clone()), false));
    run.step(5, "Grant it in 1.1.0-alpha", attempt(&request("1.1.0-alpha", query, enumerate), false));

    println!("\nPart 3. Experimental backends");
    let empty = observations(&[])?;
    run.step(6, "Ask for hyperlight in 1.0.0", attempt(&guest("1.0.0", json!({})), false));
    run.step(7, "Ask for it in 1.1.0-alpha, without the opt-in", attempt(&guest("1.1.0-alpha", json!({})), false));
    run.step(8, "Put \"experimental\": true in the JSON", attempt(&guest("1.1.0-alpha", json!({ "experimental": true })), false));
    let refused = match prepare(&guest("1.1.0-alpha", json!({})), &empty, false) {
        Ok(prepared) => Outcome::new(format!("{} changes", prepared.changes.len()), Vec::new()),
        Err(outcome) => outcome,
    };
    run.step(9, "Prepare the request without the opt-in", refused);
    // With the opt-in, preparation passes the same check as creation, and returns the request unchanged
    // when there are no observations. It starts no VM.
    let backends = [
        ("hyperlight", guest("1.1.0-alpha", json!({}))),
        (
            "microvm",
            json!({ "version": "1.1.0-alpha", "containment": "microvm", "process": { "commandLine": "uname -a" }, "microvm": { "image": "mcr.microsoft.com/azurelinux/base/core:3.0" } }).to_string(),
        ),
        ("windows_sandbox", json!({ "version": "1.1.0-alpha", "containment": "windows_sandbox", "process": { "commandLine": "cmd.exe /d /c echo hello" } }).to_string()),
    ];
    let mut opted_in = Vec::new();
    for (name, json) in &backends {
        opted_in.push(match prepare(json, &empty, true) {
            Ok(prepared) => {
                let same = if prepared.request_json == *json { "unchanged" } else { "changed" };
                format!("{name}: {same}, {} changes", prepared.changes.len())
            }
            Err(outcome) => format!("{name}: {}: {}", outcome.status, outcome.lines.join(" ")),
        });
    }
    let accepted = opted_in.iter().filter(|line| line.ends_with(": unchanged, 0 changes")).count();
    run.step(10, "Prepare hyperlight, microvm and windows_sandbox requests with the opt-in", Outcome::new(format!("{accepted} of 3 accepted"), opted_in));

    println!("\nPart 4. Preparing a stricter request");
    // The agent's request: the project read-write, and the internet allowed.
    let work = r"(type README.md && echo read: yes || echo read: no) & (echo note> out.txt && echo write: yes || echo write: no) & (type secrets\api-key.txt && echo secret: yes || echo secret: no)";
    let granted = vec![project_text.clone()];
    let original_json = json!({
        "version": "1.0.0",
        "containment": "processcontainer",
        "process": { "commandLine": format!("cmd.exe /d /c \"{work}\""), "cwd": project_text, "timeout": 60_000 },
        "filesystem": { "readwritePaths": granted },
        "network": { "egress": { "default": "allow" } },
    })
    .to_string();
    run.step(11, "Run the agent's request (control)", attempt(&original_json, false));

    let file_batch = blocked(vec![
        restrict(PolicyFailureDetail::REASON_ACCESS_EXCEEDS_CEILING, PolicyFailureDetail::ACCESS_READ_WRITE, PolicyFailureDetail::ACCESS_READ_ONLY, &project_text),
        restrict(PolicyFailureDetail::REASON_DENY_REQUIRED, PolicyFailureDetail::ACCESS_READ_WRITE, PolicyFailureDetail::ACCESS_NONE, &secrets_text),
    ]);
    let network_batch = blocked(vec![json!({
        "failureClass": PolicyFailureDetail::CLASS_NETWORK,
        "failureReason": PolicyFailureDetail::REASON_CAPABILITY_NOT_ALLOWED,
        "requiredAction": PolicyFailureDetail::ACTION_REMOVE_CAPABILITY,
        "resourceKind": PolicyFailureDetail::RESOURCE_KIND_CAPABILITY,
        "valueKind": PolicyFailureDetail::VALUE_KIND_NONE,
        "flags": FLAGS,
        "requestedValue": "0",
        "requiredValue": "0",
        "resource": "internetClient",
    })]);
    // Observations that would widen access: from read-only to read-write. MXC must refuse them.
    let widening_batch = blocked(vec![restrict(
        PolicyFailureDetail::REASON_ACCESS_EXCEEDS_CEILING,
        PolicyFailureDetail::ACCESS_READ_ONLY,
        PolicyFailureDetail::ACCESS_READ_WRITE,
        &project_text,
    )]);
    // Observations about a folder that the request does not grant: there is nothing to narrow.
    let elsewhere_batch = blocked(vec![restrict(
        PolicyFailureDetail::REASON_ACCESS_EXCEEDS_CEILING,
        PolicyFailureDetail::ACCESS_READ_WRITE,
        PolicyFailureDetail::ACCESS_READ_ONLY,
        &text(&workspace.join("elsewhere")),
    )]);

    // The host keeps the observations of each refusal, and merges them with what it kept before.
    let stored = observations(&[file_batch, network_batch.clone()])?.to_json().map_err(other)?;
    let failures = PolicyFailures::from_json(&stored).map_err(other)?.merged_with(&observations(&[network_batch])?).map_err(other)?;
    let total: usize = failures.results.iter().map(|result| result.details.len()).sum();
    run.step(
        12,
        "Load the stored observations, and merge a second copy of batch 2",
        Outcome::new(format!("{} batches, {total} details", failures.results.len()), describe_observations(&failures)),
    );

    let candidate = prepare(&original_json, &failures, false);
    run.step(13, "Prepare a stricter request from them", match &candidate {
        Ok(prepared) => changes(prepared),
        Err(outcome) => outcome.clone(),
    });

    let ran = match &candidate {
        Ok(review) => {
            let rejected: Vec<&str> = review.changes.iter().filter(|change| !narrows(change, &granted)).map(|change| change.path.as_str()).collect();
            if !rejected.is_empty() || review.changes.is_empty() {
                let what = if rejected.is_empty() { "a candidate without changes".to_string() } else { rejected.join(", ") };
                Outcome::new("not run", vec![format!("review: rejected {what}")])
            } else {
                // The control in step 11 wrote out.txt. The host removes it, so that a write by the candidate would show.
                match fs::remove_file(project.join("out.txt")) {
                    Err(error) if error.kind() != io::ErrorKind::NotFound => return Err(error),
                    _ => {}
                }
                let mut result = attempt(&review.request_json, false);
                result.lines.insert(0, format!("review: all {} changes narrow the request; accepted", review.changes.len()));
                result
            }
        }
        Err(_) => Outcome::new("not run", vec!["there is no candidate to run".to_string()]),
    };
    run.step(14, "Review the changes, and run the candidate", ran);

    let widening = match prepare(&original_json, &observations(&[widening_batch])?, false) {
        Ok(prepared) => changes(&prepared),
        Err(mut outcome) => {
            if outcome.feedback.is_some() {
                outcome.lines.push("host: stop, and do not retry with these observations".into());
            }
            outcome
        }
    };
    run.step(15, "Prepare from observations that would widen access", widening);

    let elsewhere = match prepare(&original_json, &observations(&[elsewhere_batch])?, false) {
        Ok(prepared) => {
            let same = if prepared.request_json == original_json { "the request unchanged" } else { "a changed request" };
            let mut lines = vec![format!("the candidate is {same}")];
            if prepared.changes.is_empty() {
                lines.push("host: nothing to narrow, so stop: running it again would be refused again".into());
            } else {
                lines.extend(prepared.changes.iter().map(describe_change));
            }
            Outcome::new(format!("{} changes", prepared.changes.len()), lines)
        }
        Err(outcome) => outcome,
    };
    run.step(16, "Prepare from observations about a folder that the request does not grant", elsewhere);

    // The checks.
    println!();
    let found = problems(vec![
        if run.code(1) != "malformed_request" || !run.has(1, "unknown field `test`") { format!("step 1: {}", run.first(1)) } else { String::new() },
        if run.at(2).status != "exit 0" || run.at(2).lines.join(" ") != "hello" { format!("step 2: {}", run.first(2)) } else { String::new() },
    ]);
    if found.is_empty() {
        run.report(1, "ok", "step 1: unknown field `test`; step 2: exit 0; control: the 1.0.0 request without the field ran");
    } else {
        run.report(1, "not ok", &found);
    }

    if run.at(3).status == "exit 0" {
        let evidence = format!("control step 3 listed the services without a grant: {}", run.first(3));
        run.report(2, "not run", &evidence);
    } else {
        let refused_here = run.code(5) == "backend_unavailable" && run.has(5, "PSEC 1.3");
        // On a Windows with PSEC 1.3, step 5 runs. This guide could not check that on such a Windows.
        let listed = run.at(5).status == "exit 0" && run.has(5, "SERVICE_NAME:");
        let found = problems(vec![
            if run.code(4) != "malformed_request" || !run.has(4, "unknown field `services`") { format!("step 4: {}", run.first(4)) } else { String::new() },
            if !refused_here && !listed { format!("step 5: {}", run.first(5)) } else { String::new() },
        ]);
        if found.is_empty() {
            let step5 = if refused_here { "this Windows lacks PSEC 1.3" } else { "the services were listed" };
            let evidence = format!("step 4: unknown field `services`; step 5: {step5}; control step 3: {}", run.first(3));
            run.report(2, "ok", &evidence);
        } else {
            run.report(2, "not ok", &found);
        }
    }

    let found = problems(vec![
        if run.code(6) != "malformed_request" || !run.has(6, "unknown variant `hyperlight`") { format!("step 6: {}", run.first(6)) } else { String::new() },
        if run.code(7) != "backend_unavailable" || !run.has(7, "experimental") { format!("step 7: {}", run.first(7)) } else { String::new() },
        if run.code(8) != "malformed_request" || !run.has(8, "unknown field `experimental`") { format!("step 8: {}", run.first(8)) } else { String::new() },
        if run.code(9) != "backend_unavailable" { format!("step 9: {}", run.first(9)) } else { String::new() },
        if run.at(10).status != "3 of 3 accepted" { format!("step 10: {}", run.at(10).lines.join("; ")) } else { String::new() },
    ]);
    if found.is_empty() {
        run.report(3, "ok", "steps 7 and 9: backend_unavailable; steps 6 and 8: malformed_request; step 10: accepted with the opt-in, and unchanged");
    } else {
        run.report(3, "not ok", &found);
    }

    let control = run.at(11);
    let all = |outcome: &Outcome, wanted: &[&str]| wanted.iter().all(|line| outcome.lines.iter().any(|seen| seen == line));
    if control.status != "exit 0" || !all(control, &["read: yes", "write: yes", "secret: yes"]) || !run.has(11, SECRET) {
        let evidence = format!("control step 11 did not read, write and see the secret: {}", run.first(11));
        run.report(4, "not run", &evidence);
    } else {
        let expected = [
            format!("add /filesystem/deniedPaths: (absent) -> [{secrets_text}]"),
            format!("add /filesystem/readonlyPaths: (absent) -> [{project_text}]"),
            format!("replace /filesystem/readwritePaths: [{project_text}] -> []"),
            "replace /network/egress/default: \"allow\" -> \"deny\"".to_string(),
        ];
        let seen = &run.at(13).lines;
        let ran = run.at(14);
        let shown: Vec<&str> = ran
            .lines
            .iter()
            .filter(|line| ["review:", "read:", "write:", "secret:"].iter().any(|prefix| line.starts_with(prefix)))
            .map(String::as_str)
            .collect();
        let found = problems(vec![
            if seen.len() != expected.len() || !expected.iter().all(|line| seen.contains(line)) { format!("step 13: {}", run.at(13).status) } else { String::new() },
            if ran.status != "exit 0" || !all(ran, &["read: yes", "write: no", "secret: no"]) || run.has(14, SECRET) {
                format!("step 14: {}, {}", ran.status, shown.join(", "))
            } else {
                String::new()
            },
            if run.code(15) != "policy_validation" || run.at(15).feedback.as_deref() != Some("unsafeReplay") { format!("step 15: {}", run.first(15)) } else { String::new() },
            if run.at(16).status != "0 changes" || !run.has(16, "the request unchanged") { format!("step 16: {}", run.first(16)) } else { String::new() },
        ]);
        if found.is_empty() {
            run.report(4, "ok", "step 13: 4 narrowing changes; step 14: read, but no write and no secret; step 15: unsafeReplay; step 16: unchanged; control step 11: read, write and the secret");
        } else {
            run.report(4, "not ok", &found);
        }
    }
    Ok(run.finish())
}

fn main() -> ExitCode {
    match run() {
        Ok(code) => ExitCode::from(code),
        Err(error) => {
            eprintln!("error: {error}");
            ExitCode::from(3)
        }
    }
}
