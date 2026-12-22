use std::error::Error;
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use mxc_sdk::v1::policy::FilesystemPolicy;
use mxc_sdk::v1::{self, ContainerRequest, Containment, WaitResult};

// The same three commands for Windows (cmd.exe) and Linux (sh), run in the input folder.
#[cfg(windows)]
const COMMANDS: [&str; 3] = [
    r"cmd.exe /d /c type input.txt > ..\output\result.txt",
    "cmd.exe /d /c echo blocked> blocked.txt",
    r"cmd.exe /d /c type ..\secret.txt",
];
#[cfg(not(windows))]
const COMMANDS: [&str; 3] = [
    r#"sh -c "cat input.txt > ../output/result.txt""#,
    r#"sh -c "echo blocked > blocked.txt""#,
    r#"sh -c "cat ../secret.txt""#,
];

struct Folders {
    input: PathBuf,
    output: PathBuf,
}

fn text(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

// One policy for every command: read the input folder, write the output folder.
fn request(folders: &Folders, command: &str) -> ContainerRequest {
    ContainerRequest {
        containment: Containment::Process,
        filesystem: Some(FilesystemPolicy {
            readonly_paths: vec![text(&folders.input)],
            readwrite_paths: vec![text(&folders.output)],
            ..Default::default()
        }),
        // The request grants these two folders and nothing else. L200-02 and L200-03 cover network and UI policies.
        working_directory: Some(text(&folders.input)),
        timeout_ms: Some(30_000),
        ..ContainerRequest::new(command)
    }
}

fn step(folders: &Folders, title: &str, command: &str) -> Result<(), v1::Error> {
    let result = v1::run(request(folders, command), Default::default())?;
    let exit = match result.outcome {
        WaitResult::Exited(code) => code.to_string(),
        WaitResult::TimedOut => "timed out".to_string(),
    };
    println!("{title}: exit {exit}");
    let output = [result.stdout, result.stderr].concat();
    for line in String::from_utf8_lossy(&output).lines() {
        if !line.trim().is_empty() {
            println!("   {}", line.trim());
        }
    }
    Ok(())
}

fn remove_if_present(path: &Path) -> std::io::Result<()> {
    match fs::remove_file(path) {
        Err(error) if error.kind() != ErrorKind::NotFound => Err(error),
        _ => Ok(()),
    }
}

fn run() -> Result<(), Box<dyn Error>> {
    let support = v1::platform_support();
    if !support.is_supported {
        let reason = support.reason.unwrap_or_else(|| "MXC does not support this host.".into());
        return Err(reason.into());
    }
    println!("MXC is supported on this host.");

    // The host app prepares the files. Only the commands run inside MXC.
    let workspace = std::path::absolute("workspace")?;
    let folders = Folders {
        input: workspace.join("input"),
        output: workspace.join("output"),
    };
    fs::create_dir_all(&folders.input)?;
    fs::create_dir_all(&folders.output)?;
    fs::write(folders.input.join("input.txt"), "Hello from MXC!\n")?;
    fs::write(workspace.join("secret.txt"), "top secret\n")?;
    remove_if_present(&folders.output.join("result.txt"))?;
    remove_if_present(&folders.input.join("blocked.txt"))?;

    step(&folders, "1. Read input.txt and write result.txt in the output folder", COMMANDS[0])?;
    let result = fs::read_to_string(folders.output.join("result.txt"))
        .map(|content| content.trim().to_string())
        .unwrap_or_else(|_| "(missing)".into());
    println!("   result.txt: {result}");

    step(&folders, "2. Write blocked.txt in the input folder", COMMANDS[1])?;
    let blocked = folders.input.join("blocked.txt").exists();
    println!("   blocked.txt exists: {}", if blocked { "yes" } else { "no" });

    step(&folders, "3. Read secret.txt, which is outside the granted folders", COMMANDS[2])?;
    Ok(())
}

fn main() {
    if let Err(error) = run() {
        match error.downcast_ref::<v1::Error>() {
            Some(error) => {
                eprintln!("MXC error [{}]: {}", error.code.as_str(), error.message);
                if let Some(remediation) = &error.remediation {
                    eprintln!("{remediation}");
                }
            }
            None => eprintln!("{error}"),
        }
        std::process::exit(1);
    }
}
