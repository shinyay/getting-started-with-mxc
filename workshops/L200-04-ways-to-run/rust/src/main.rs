use std::collections::HashSet;
use std::error::Error;
use std::io::{self, BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use mxc_sdk::v1::configs::ProcessContainerConfig;
use mxc_sdk::v1::policy::{FilesystemPolicy, UiPolicy};
use mxc_sdk::v1::{
    self, ContainerRequest, Containment, MxcPtySize, SpawnExtendedOptions, SpawnStdio, SpawnWithPtyOptions, WaitResult,
};

const WINDOWS: bool = cfg!(windows);

struct Lab {
    node: String,
    workload_folder: String,
}

impl Lab {
    // Without --preserve-symlinks-main, Node.js on Windows looks up the script's real path, folder by
    // folder from C:\, and fails with EPERM on the folders that the container cannot read.
    fn workload(&self, mode: &str) -> String {
        format!("\"{}\" --preserve-symlinks-main workload.cjs {mode}", self.node)
    }

    fn request(&self, command: &str) -> ContainerRequest {
        let node_folder = Path::new(&self.node).parent().map(|folder| folder.to_string_lossy().into_owned()).unwrap_or_default();
        ContainerRequest {
            containment: Containment::Process,
            filesystem: Some(FilesystemPolicy {
                readonly_paths: vec![self.workload_folder.clone(), node_folder],
                ..Default::default()
            }),
            working_directory: Some(self.workload_folder.clone()),
            // Node.js needs UI access on Windows (lab L200-03).
            ui: WINDOWS.then(|| UiPolicy { disable: false, ..Default::default() }),
            timeout_ms: Some(30_000),
            ..ContainerRequest::new(command)
        }
    }
}

fn status(outcome: &WaitResult) -> String {
    match outcome {
        WaitResult::Exited(code) => format!("exit {code}"),
        WaitResult::TimedOut => "timed out".into(),
    }
}

fn print(step: u32, title: &str, status: &str, lines: &[String]) {
    println!("{step}. {title}: {status}");
    if lines.is_empty() {
        println!("   (no output)");
    }
    for line in lines {
        println!("   {line}");
    }
}

fn skip(step: u32, title: &str, reason: &str) {
    println!("{step}. {title}: skipped ({reason})");
}

// The first sentence of an MXC error says what is wrong; the rest says how to fix it.
fn refused(step: u32, title: &str, error: &v1::Error) {
    let message = match error.message.find(". ") {
        Some(end) => error.message[..=end].to_string(),
        None => error.message.clone(),
    };
    print(step, title, &format!("MXC error {}", error.code.as_str()), &[message]);
}

fn lines_of(bytes: &[u8]) -> Vec<String> {
    String::from_utf8_lossy(bytes).lines().filter(|line| !line.is_empty()).map(String::from).collect()
}

fn labelled(label: &str, bytes: &[u8]) -> Vec<String> {
    lines_of(bytes).into_iter().map(|line| format!("{label}: {line}")).collect()
}

// How many ticks arrive depends on timing, so the programs print <n> for the last one.
fn ticks(lines: &[String]) -> String {
    let counted = lines.len() >= 2 && lines.iter().enumerate().all(|(index, line)| *line == format!("tick {}", index + 1));
    if counted {
        "stdout: tick 1 ... tick <n>".into()
    } else if lines.is_empty() {
        "stdout: (none)".into()
    } else {
        format!("stdout: {}", lines.join(", "))
    }
}

struct Line {
    label: &'static str,
    text: String,
    at: Instant,
}
type Lines = Arc<Mutex<Vec<Line>>>;

// Reads a stream line by line on a thread of its own, and notes when each line arrived.
fn collect(stream: Option<Box<dyn Read + Send>>, label: &'static str, lines: &Lines) -> thread::JoinHandle<()> {
    let lines = Arc::clone(lines);
    thread::spawn(move || {
        let Some(stream) = stream else { return };
        for text in BufReader::new(stream).lines().map_while(Result::ok) {
            lines.lock().unwrap().push(Line { label, text, at: Instant::now() });
        }
    })
}

fn shown(lines: &Lines) -> Vec<String> {
    lines.lock().unwrap().iter().map(|line| format!("{}: {}", line.label, line.text)).collect()
}

// Waits for a reading thread to finish, but not longer than two seconds.
fn finish(reading: thread::JoinHandle<()>) {
    let deadline = Instant::now() + Duration::from_secs(2);
    while !reading.is_finished() && Instant::now() < deadline {
        thread::sleep(Duration::from_millis(50));
    }
}

// Turns what a terminal received into lines of text: drops the escape sequences, and the lines
// that the terminal drew a second time.
fn screen(bytes: &[u8]) -> Vec<String> {
    let text = String::from_utf8_lossy(bytes);
    let mut plain = String::new();
    let mut letters = text.chars();
    while let Some(letter) = letters.next() {
        if letter != '\u{1b}' {
            plain.push(letter);
            continue;
        }
        match letters.next() {
            // A control sequence ends with a letter from @ to ~. One that moves the cursor starts a new line.
            Some('[') => {
                for next in letters.by_ref() {
                    if ('@'..='~').contains(&next) {
                        if next == 'H' || next == 'f' {
                            plain.push('\n');
                        }
                        break;
                    }
                }
            }
            // An operating system command, such as the window title, ends with BEL or ESC \.
            Some(']') => {
                while let Some(next) = letters.next() {
                    if next == '\u{7}' {
                        break;
                    }
                    if next == '\u{1b}' {
                        letters.next();
                        break;
                    }
                }
            }
            _ => {}
        }
    }
    let mut seen = HashSet::new();
    plain
        .split(['\r', '\n'])
        .map(str::trim)
        .filter(|line| !line.is_empty() && seen.insert(line.to_string()))
        .map(|line| format!("terminal: {line}"))
        .collect()
}

fn terminal(lab: &Lab, step: u32, title: &str, containment: Containment) -> Result<(), Box<dyn Error>> {
    let request = ContainerRequest { containment, ..lab.request(&lab.workload("terminal")) };
    let size = MxcPtySize { rows: 30, cols: 100, pixel_width: 0, pixel_height: 0 };
    let process = match v1::spawn_with_pty(request, SpawnWithPtyOptions { size, ..Default::default() }) {
        Ok(process) => Arc::new(process),
        Err(error) => {
            refused(step, title, &error);
            return Ok(());
        }
    };
    let mut output = process.try_clone_reader()?;
    let received = Arc::new(Mutex::new(Vec::new()));
    let reading = {
        let (process, received) = (Arc::clone(&process), Arc::clone(&received));
        thread::spawn(move || {
            let mut buffer = [0u8; 4096];
            let mut resized = false;
            // On Linux, reading a terminal whose process has ended fails instead of returning 0.
            while let Ok(count) = output.read(&mut buffer) {
                if count == 0 {
                    break;
                }
                let mut all = received.lock().unwrap();
                all.extend_from_slice(&buffer[..count]);
                // Once the workload has printed its size, make the terminal bigger.
                let waiting = b"waiting for a resize";
                if !resized && all.windows(waiting.len()).any(|window| window == waiting) {
                    resized = true;
                    let _ = process.resize(MxcPtySize { rows: 40, cols: 120, pixel_width: 0, pixel_height: 0 });
                }
            }
        })
    };
    let outcome = process.wait()?;
    finish(reading);
    let text = received.lock().unwrap().clone();
    print(step, title, &status(&outcome), &screen(&text));
    Ok(())
}

// Shows a string's characters other than ASCII as \uXXXX, so the output looks the same in any console.
fn visible(text: &str) -> String {
    text.encode_utf16()
        .map(|unit| if (0x20..=0x7e).contains(&unit) { char::from(unit as u8).to_string() } else { format!("\\u{unit:04X}") })
        .collect()
}

// Node.js runs the workload inside the container. Look for it the way a shell would.
fn find_node() -> Option<String> {
    let file = if WINDOWS { "node.exe" } else { "node" };
    std::env::split_paths(&std::env::var_os("PATH")?)
        .map(|folder| folder.join(file))
        .find(|candidate| candidate.is_file())
        .map(|candidate| candidate.to_string_lossy().into_owned())
}

// The workload folder as a full path, without the \\?\ prefix that canonicalize adds on Windows.
fn workload_folder() -> io::Result<String> {
    let folder: PathBuf = std::env::current_dir()?.join("..").join("workload").canonicalize()?;
    Ok(folder.to_string_lossy().trim_start_matches(r"\\?\").to_string())
}

fn steps() -> Result<(), Box<dyn Error>> {
    let support = v1::platform_support();
    if !support.is_supported {
        let reason = support.reason.unwrap_or_else(|| "MXC does not support this host.".into());
        return Err(reason.into());
    }
    println!("MXC is supported on this host.");
    let node = find_node().ok_or("Node.js is not on PATH, and the workload runs with it.")?;
    let lab = Lab { node, workload_folder: workload_folder()? };

    println!("\nPart 1. Run: wait for the end, then read everything");
    let captured = v1::run(lab.request(&lab.workload("streams")), Default::default())?;
    let mut lines = labelled("stdout", &captured.stdout);
    lines.extend(labelled("stderr", &captured.stderr));
    print(1, "Run and capture the output", &status(&captured.outcome), &lines);
    let no_input = v1::run(lab.request(&lab.workload("stdin")), Default::default())?;
    print(2, "Run a command that reads stdin", &status(&no_input.outcome), &labelled("stdout", &no_input.stdout));

    println!("\nPart 2. Spawn: read and write while it runs");
    {
        let mut slow = v1::spawn(lab.request(&lab.workload("slow")), Default::default())?;
        let lines: Lines = Arc::default();
        // Take the streams before waiting. Waiting drains the streams that nobody took.
        let readers = [collect(slow.take_stdout(), "stdout", &lines), collect(slow.take_stderr(), "stderr", &lines)];
        let outcome = slow.wait()?;
        for reader in readers {
            let _ = reader.join();
        }
        let arrived = |text: &str| lines.lock().unwrap().iter().find(|line| line.text == text).map(|line| line.at);
        let mut shown_lines = shown(&lines);
        if let (Some(first), Some(second)) = (arrived("first"), arrived("second")) {
            shown_lines.push(if second.saturating_duration_since(first) >= Duration::from_millis(1000) {
                "\"second\" came 1 s or more after \"first\"".into()
            } else {
                "\"second\" came less than 1 s after \"first\"".into()
            });
        }
        print(3, "Spawn and read the output as it comes", &status(&outcome), &shown_lines);
    }
    {
        let mut reader = v1::spawn(lab.request(&lab.workload("stdin")), Default::default())?;
        let replies: Lines = Arc::default();
        let replying = collect(reader.take_stdout(), "stdout", &replies);
        let mut lines = Vec::new();
        match reader.take_stdin() {
            Some(mut input) => {
                input.write_all(b"hello from the host\n")?;
                input.flush()?;
                // Dropping the stream gives the command end-of-file.
                drop(input);
                lines.push("wrote: hello from the host".to_string());
            }
            None => lines.push("stdin: none".into()),
        }
        let outcome = reader.wait()?;
        let _ = replying.join();
        lines.extend(shown(&replies));
        print(4, "Spawn and write to stdin", &status(&outcome), &lines);
    }

    println!("\nPart 3. One pipe for stdout and stderr");
    let merged_title = "Spawn with one pipe for stdout and stderr";
    // SpawnExtendedOptions can gain fields in later versions, so start from its default.
    let mut options = SpawnExtendedOptions::default();
    options.stdio = SpawnStdio::MergedPipes;
    match v1::spawn_with_extended_options(lab.request(&lab.workload("streams")), options) {
        Ok(mut merged) => {
            let lines: Lines = Arc::default();
            let stderr = if merged.take_stderr().is_none() { "stderr stream: none" } else { "stderr stream: separate" };
            let reading = collect(merged.take_stdout(), "stdout", &lines);
            let outcome = merged.wait()?;
            let _ = reading.join();
            let mut shown_lines = shown(&lines);
            shown_lines.push(stderr.into());
            print(5, merged_title, &status(&outcome), &shown_lines);
        }
        Err(error) => refused(5, merged_title, &error),
    }

    println!("\nPart 4. A terminal");
    terminal(&lab, 6, "Run in a terminal (PTY)", Containment::Process)?;
    if WINDOWS {
        terminal(&lab, 7, "Run in a terminal with ProcessContainer named", Containment::ProcessContainer(ProcessContainerConfig::default()))?;
    } else {
        skip(7, "Run in a terminal with ProcessContainer named", "Windows only");
    }

    println!("\nPart 5. Share this program's streams");
    {
        // Write everything above before the workload writes to the same stdout.
        io::stdout().flush()?;
        let mut options = SpawnExtendedOptions::default();
        options.stdio = SpawnStdio::Inherit;
        let mut sharing = v1::spawn_with_extended_options(lab.request(&lab.workload("inherit")), options)?;
        let taken = [sharing.take_stdin().is_some(), sharing.take_stdout().is_some(), sharing.take_stderr().is_some()];
        let streams = if taken.contains(&true) { "some" } else { "none" };
        let outcome = sharing.wait()?;
        print(8, "Share this program's streams (inherit)", &status(&outcome), &[format!("streams to read: {streams}")]);
    }

    println!("\nPart 6. Timeouts and stopping");
    let timed_run = v1::run(ContainerRequest { timeout_ms: Some(10_000), ..lab.request(&lab.workload("ticks")) }, Default::default())?;
    print(9, "Run with a 10-second timeout", &status(&timed_run.outcome), &[ticks(&lines_of(&timed_run.stdout))]);
    {
        let mut timed = v1::spawn(ContainerRequest { timeout_ms: Some(10_000), ..lab.request(&lab.workload("ticks")) }, Default::default())?;
        let lines: Lines = Arc::default();
        let reading = collect(timed.take_stdout(), "stdout", &lines);
        let outcome = timed.wait()?;
        finish(reading);
        let texts: Vec<String> = lines.lock().unwrap().iter().map(|line| line.text.clone()).collect();
        print(10, "Spawn with a 10-second timeout", &status(&outcome), &[ticks(&texts)]);
    }
    {
        let mut ticking = v1::spawn(lab.request(&lab.workload("ticks")), Default::default())?;
        let output = ticking.take_stdout().ok_or("the process has no stdout")?;
        let mut killed_after = "(never)".to_string();
        for line in BufReader::new(output).lines().map_while(Result::ok) {
            if line == "tick 2" {
                ticking.kill()?;
                killed_after = line;
                break;
            }
        }
        let outcome = ticking.wait()?;
        let timed_out = if matches!(outcome, WaitResult::TimedOut) { "yes" } else { "no" };
        print(
            11,
            "Spawn and kill it after tick 2",
            &status(&outcome),
            &[format!("killed after: {killed_after}"), format!("timed out: {timed_out}")],
        );
    }

    println!("\nPart 7. Text that is not ASCII");
    let encoding_title = "Print text that is not ASCII from cmd.exe";
    if WINDOWS {
        let sent = "café 日本語";
        let as_is = v1::run(lab.request(&format!("cmd.exe /d /c echo {sent}")), Default::default())?;
        let utf8 = v1::run(lab.request(&format!("cmd.exe /d /c \"chcp 65001 >nul & cmd.exe /d /c echo {sent}\"")), Default::default())?;
        let text = |bytes: &[u8]| visible(String::from_utf8_lossy(bytes).trim());
        print(
            12,
            encoding_title,
            &status(&utf8.outcome),
            &[
                format!("sent: {}", visible(sent)),
                format!("as is: {}", text(&as_is.stdout)),
                format!("after chcp 65001 in an outer cmd.exe: {}", text(&utf8.stdout)),
            ],
        );
    } else {
        skip(12, encoding_title, "Windows only");
    }
    Ok(())
}

fn main() {
    if let Err(error) = steps() {
        eprintln!("{error}");
        std::process::exit(1);
    }
}
