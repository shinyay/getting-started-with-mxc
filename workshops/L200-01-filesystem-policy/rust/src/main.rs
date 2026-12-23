use std::error::Error;
use std::fs;
use std::path::PathBuf;

use mxc_sdk::v1::configs::{ProcessContainerConfig, ProcessContainerFilesystem};
use mxc_sdk::v1::policy::filesystem::{available_tools_policy, ToolsPolicyOptions};
use mxc_sdk::v1::policy::FilesystemPolicy;
use mxc_sdk::v1::{self, ContainerRequest, Containment, WaitResult};

const WINDOWS: bool = cfg!(windows);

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

    // The policy for parts 1 to 3. Every step runs in the project folder.
    fn grants(&self, more_readonly: &[String]) -> FilesystemPolicy {
        let mut readonly_paths = vec![self.at(&["docs"]), self.at(&["shared"])];
        readonly_paths.extend_from_slice(more_readonly);
        FilesystemPolicy {
            readwrite_paths: vec![
                self.at(&["project"]),
                self.at(&["docs", "drafts"]),
                self.at(&["shared"]),
                self.at(&["project", "vault", "inbox"]),
            ],
            readonly_paths,
            denied_paths: vec![self.at(&["project", "secrets"]), self.at(&["project", "vault"])],
            ..Default::default()
        }
    }

    fn request(&self, command: &str) -> ContainerRequest {
        ContainerRequest {
            containment: Containment::Process,
            filesystem: Some(self.grants(&[])),
            working_directory: Some(self.at(&["project"])),
            timeout_ms: Some(30_000),
            ..ContainerRequest::new(command)
        }
    }

    // The program prints paths relative to the folder it runs in (.), so the output does not show where the lab is.
    fn shorten(&self, line: &str) -> String {
        line.replace(&self.here, ".")
    }

    fn print(&self, step: u32, title: &str, outcome: &Outcome, extra: &[String]) {
        println!("{step}. {title}: {}", outcome.status);
        let mut lines: Vec<String> = outcome.lines.iter().map(|line| self.shorten(line)).collect();
        lines.extend_from_slice(extra);
        if lines.is_empty() {
            lines.push("(no output)".into());
        }
        for line in lines {
            println!("   {line}");
        }
    }

    fn exists(&self, parts: &[&str]) -> String {
        let found = PathBuf::from(self.at(parts)).exists();
        format!("{} exists: {}", parts[parts.len() - 1], if found { "yes" } else { "no" })
    }
}

struct Outcome {
    status: String,
    lines: Vec<String>,
}

fn split(bytes: &[u8]) -> Vec<String> {
    String::from_utf8_lossy(bytes)
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty())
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

fn skip(step: u32, title: &str) {
    println!("{step}. {title}: skipped (Windows only)");
}

// Part 4: a summary of the environment that `set` or `env` printed. Names are shown only for a
// short list, because the default environment on Windows holds your own variables.
fn environment(outcome: Outcome) -> Outcome {
    if !outcome.status.starts_with("exit") {
        return outcome;
    }
    let variables: Vec<&String> = outcome.lines.iter().filter(|line| line.contains('=')).collect();
    let value = |name: &str| {
        let prefix = format!("{name}=");
        variables.iter().find_map(|line| line.strip_prefix(&prefix)).unwrap_or("not set").to_string()
    };
    let mut lines = vec![format!(
        "variables: {}; LAB_GREETING: {}; LAB_HOST_ONLY: {}",
        variables.len(),
        value("LAB_GREETING"),
        value("LAB_HOST_ONLY")
    )];
    if variables.len() <= 10 {
        let mut names: Vec<&str> = variables.iter().map(|line| line.split('=').next().unwrap_or("")).collect();
        names.sort();
        lines.push(format!("names: {}", names.join(", ")));
    }
    Outcome { status: outcome.status, lines }
}

struct Item {
    title: &'static str,
    windows: &'static str,
    linux: &'static str,
    // The file that a write step creates.
    file: &'static [&'static str],
}

// Part 1: each step tries one file.
const PART1: [Item; 9] = [
    Item { title: "Write notes.txt in the read-write folder", windows: "cmd.exe /d /c echo note> notes.txt", linux: r#"sh -c "echo note > notes.txt""#, file: &["project", "notes.txt"] },
    Item { title: "Read secrets/token.txt in the denied subfolder", windows: r"cmd.exe /d /c type secrets\token.txt", linux: r#"sh -c "cat secrets/token.txt""#, file: &[] },
    Item { title: "Read docs/guide.txt in the read-only folder", windows: r"cmd.exe /d /c type ..\docs\guide.txt", linux: r#"sh -c "cat ../docs/guide.txt""#, file: &[] },
    Item { title: "Write docs/new.txt in the read-only folder", windows: r"cmd.exe /d /c echo new> ..\docs\new.txt", linux: r#"sh -c "echo new > ../docs/new.txt""#, file: &["docs", "new.txt"] },
    Item { title: "Write docs/drafts/draft.txt, a read-write folder in the read-only one", windows: r"cmd.exe /d /c echo draft> ..\docs\drafts\draft.txt", linux: r#"sh -c "echo draft > ../docs/drafts/draft.txt""#, file: &["docs", "drafts", "draft.txt"] },
    Item { title: "Write shared/shared.txt, a folder in both lists", windows: r"cmd.exe /d /c echo shared> ..\shared\shared.txt", linux: r#"sh -c "echo shared > ../shared/shared.txt""#, file: &["shared", "shared.txt"] },
    Item { title: "Write vault/inbox/message.txt, a read-write folder in the denied one", windows: r"cmd.exe /d /c echo message> vault\inbox\message.txt", linux: r#"sh -c "echo message > vault/inbox/message.txt""#, file: &["project", "vault", "inbox", "message.txt"] },
    Item { title: "Read vault/other.txt in the denied folder", windows: r"cmd.exe /d /c type vault\other.txt", linux: r#"sh -c "cat vault/other.txt""#, file: &[] },
    Item { title: "Read outside.txt, which no grant covers", windows: r"cmd.exe /d /c type ..\outside.txt", linux: r#"sh -c "cat ../outside.txt""#, file: &[] },
];

fn run() -> Result<(), Box<dyn Error>> {
    let support = v1::platform_support();
    if !support.is_supported {
        let reason = support.reason.unwrap_or_else(|| "MXC does not support this host.".into());
        return Err(reason.into());
    }
    println!("MXC is supported on this host.");

    // The host app prepares the files. Only the commands run inside MXC.
    let here = std::env::current_dir()?;
    let lab = Lab { workspace: here.join("workspace"), here: here.to_string_lossy().into_owned() };
    if lab.workspace.exists() {
        fs::remove_dir_all(&lab.workspace)?;
    }
    for folder in [&["project", "secrets"][..], &["project", "vault", "inbox"], &["docs", "drafts"], &["shared"], &["catalog"], &["tools"]] {
        fs::create_dir_all(lab.at(folder))?;
    }
    fs::write(lab.at(&["project", "secrets", "token.txt"]), "secret token\n")?;
    fs::write(lab.at(&["docs", "guide.txt"]), "Read me first.\n")?;
    fs::write(lab.at(&["project", "vault", "other.txt"]), "vault note\n")?;
    fs::write(lab.at(&["outside.txt"]), "outside note\n")?;
    fs::write(lab.at(&["catalog", "item.txt"]), "catalog item\n")?;
    fs::write(lab.at(&["tools", "hello.cmd"]), "@echo hello from a tool\r\n")?;
    fs::write(lab.at(&["tools", "hello.sh"]), "echo hello from a tool\n")?;

    println!("\nPart 1. Read-write, read-only and denied folders");
    for (index, item) in (1..).zip(PART1.iter()) {
        let outcome = attempt(lab.request(if WINDOWS { item.windows } else { item.linux }));
        let extra = if item.file.is_empty() { vec![] } else { vec![lab.exists(item.file)] };
        lab.print(index, item.title, &outcome, &extra);
    }

    println!("\nPart 2. The working directory");
    let mut request = lab.request(if WINDOWS { "cmd.exe /d /c cd" } else { "pwd" });
    request.working_directory = None;
    lab.print(10, "Print the working directory of a request that names none", &attempt(request), &[]);

    println!("\nPart 3. A folder that can be listed but not read");
    let list = r"cmd.exe /d /c for %f in (..\catalog\*) do @echo %~nxf";
    let enumerate = |command: &str| {
        let mut filesystem = ProcessContainerFilesystem::default();
        filesystem.enumerate_paths = vec![lab.at(&["catalog"])];
        let mut config = ProcessContainerConfig::default();
        config.filesystem = Some(filesystem);
        ContainerRequest { containment: Containment::ProcessContainer(config), ..lab.request(command) }
    };
    if WINDOWS {
        lab.print(11, "List catalog without enumeratePaths", &attempt(lab.request(list)), &[]);
        lab.print(12, "List catalog with enumeratePaths", &attempt(enumerate(list)), &[]);
        let read = r"cmd.exe /d /c type ..\catalog\item.txt";
        lab.print(13, "Read catalog/item.txt with enumeratePaths", &attempt(enumerate(read)), &[]);
    } else {
        skip(11, "List catalog without enumeratePaths");
        skip(12, "List catalog with enumeratePaths");
        skip(13, "Read catalog/item.txt with enumeratePaths");
    }

    println!("\nPart 4. The environment");
    let show = if WINDOWS { "cmd.exe /d /c set" } else { "env" };
    let greeting = || vec![("LAB_GREETING".to_string(), "hello".to_string())];
    lab.print(14, "Run with the default environment", &environment(attempt(lab.request(show))), &[]);
    let mut request = lab.request(show);
    request.environment = Some(greeting());
    lab.print(15, "Run with only LAB_GREETING", &environment(attempt(request)), &[]);
    if WINDOWS {
        let mut variables = greeting();
        variables.push(("SystemRoot".into(), std::env::var("SystemRoot")?));
        variables.push(("LOCALAPPDATA".into(), std::env::var("LOCALAPPDATA")?));
        let mut request = lab.request(show);
        request.environment = Some(variables);
        lab.print(16, "Run with LAB_GREETING, SystemRoot and LOCALAPPDATA", &environment(attempt(request)), &[]);
    } else {
        skip(16, "Run with LAB_GREETING, SystemRoot and LOCALAPPDATA");
    }
    let mut request = lab.request(show);
    request.environment = Some(greeting());
    request.inherit_default_environment = Some(true);
    lab.print(17, "Run with LAB_GREETING added to the default environment", &environment(attempt(request)), &[]);

    println!("\nPart 5. Grants for the tools on PATH");
    let tool = if WINDOWS { r"cmd.exe /d /c ..\tools\hello.cmd" } else { "sh ../tools/hello.sh" };
    lab.print(18, "Run tools/hello without a grant for it", &attempt(lab.request(tool)), &[]);
    // The helper reads PATH and other well-known variables from the environment that it is given.
    let path = [("PATH".to_string(), lab.at(&["tools"]))];
    let tools = available_tools_policy(Some(&path), ToolsPolicyOptions::default());
    let mut request = lab.request(tool);
    request.filesystem = Some(lab.grants(&tools.readonly_paths));
    let outcome = attempt(request);
    let mut lines: Vec<String> = tools.readonly_paths.iter().map(|folder| format!("read-only from the helper: {folder}")).collect();
    lines.extend(outcome.lines);
    let title = "Run it with the tools policy for PATH=workspace/tools";
    lab.print(19, title, &Outcome { status: outcome.status, lines }, &[]);
    Ok(())
}

fn main() {
    // A variable that only the host process has. No step should see it. It is set before the SDK
    // starts any thread.
    std::env::set_var("LAB_HOST_ONLY", "set by the host");
    if let Err(error) = run() {
        eprintln!("{error}");
        std::process::exit(1);
    }
}
