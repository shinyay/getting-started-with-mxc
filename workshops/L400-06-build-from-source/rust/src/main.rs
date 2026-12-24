// Runs one command in a Bubblewrap sandbox. The Rust SDK compiles the MXC engine into this program,
// so the build of mxc-sdk that Cargo chose is the one that runs.
use mxc_sdk::v1::{self, ContainerRequest, Containment, WaitResult};

fn main() {
    if !cfg!(target_os = "linux") {
        eprintln!("This program runs on Linux: the lab patch changes the Bubblewrap backend.");
        std::process::exit(2);
    }
    let request = ContainerRequest {
        containment: Containment::Process,
        timeout_ms: Some(30_000),
        ..ContainerRequest::new("sh -c 'echo marker=${MXC_BUILT_FROM_SOURCE:-unset}'")
    };
    match v1::run(request, Default::default()) {
        Ok(result) => {
            println!("native library: none, the engine is compiled into this program");
            println!("sandbox output: {}", String::from_utf8_lossy(&result.stdout).trim());
            let code = match result.outcome {
                WaitResult::Exited(code) => {
                    println!("exit: {code}");
                    code
                }
                WaitResult::TimedOut => {
                    println!("exit: timed out");
                    1
                }
            };
            std::process::exit(if code == 0 { 0 } else { 1 });
        }
        Err(error) => {
            eprintln!("MXC error [{}]: {}", error.code.as_str(), error.message);
            std::process::exit(1);
        }
    }
}
