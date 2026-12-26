# L200-04 Ways to run a workload

English | [日本語](README.ja.md)

> **Level:** L200 · **Time:** about 45 minutes · **Runs on:** Windows and Linux (steps 7 and 12 on Windows only) · **Languages:** TypeScript, C#, Rust · **Based on:** MXC v1.3.0

## Goal

Learn the ways that the SDKs start a command in MXC, and what your program gets from each. One program runs a small Node.js script in MXC in 12 steps, in seven parts: run it and wait, spawn it and talk to it while it runs, read both outputs from one pipe, give it a terminal, let it use your program's own streams, stop it with a timeout or a kill, and print text that is not ASCII. The same program in TypeScript, C# and Rust shows where the SDKs differ, and Windows (ProcessContainer) and Linux (Bubblewrap) show where the backends differ.

## Audience and perspective

For developers who start commands in MXC from their own program: a tool that shows a build's output as it comes, an agent that talks to a command through its stdin, or a terminal app. Do [L100-03](../L100-03-sdk-quickstart/README.md) first. [L200-03](../L200-03-ui-policy/README.md) explains a setting that the program needs on Windows.

The lab answers the questions that come up when a program does more than wait for a result. When do you use `run`, and when `spawn`? Can your program write to a command's stdin while it runs? Can it read stdout and stderr as one stream, in the order the command wrote them? Does a terminal work in ProcessContainer? What happens when a command uses your program's own streams? What is left of the output when a command times out, and what does a killed command return? Why does `cmd.exe` print `?` for text that is not ASCII, and how do you get UTF-8 from it?

## Prerequisites

- The same as [L100-03](../L100-03-sdk-quickstart/README.md#prerequisites): a host that MXC supports, and the tools for each language that you want to run. No administrator rights.
- Node.js on `PATH`, also for the C# and Rust programs. Every step runs the same Node.js script in the container, [`workload/workload.cjs`](workload/workload.cjs). The C# and Rust programs run it with the first Node.js on `PATH`, and the TypeScript program with the Node.js that runs the program.
- On Linux, `npm ci` builds `node-pty` from source for the TypeScript program. `@microsoft/mxc-sdk` 1.3.0 depends on `node-pty` 1.1.0 ([package.json](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/package.json#L69-L72)), whose npm package has prebuilt binaries only for Windows and macOS. On Linux, its install script builds it with `node-gyp` ([node-pty package.json](https://github.com/microsoft/node-pty/blob/v1.1.0/package.json#L41)), which needs Python 3, `make` and a C++ compiler ([node-pty README](https://github.com/microsoft/node-pty/blob/v1.1.0/README.md?plain=1#L83-L91)). On Ubuntu, install them with `sudo apt install build-essential python3`. Without a C++ compiler, `npm ci` stops with ``gyp ERR! stack Error: `make` failed with exit code: 2``. The SDK loads `node-pty` only to open a terminal in ProcessContainer on Windows ([container.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/container.ts#L463-L467), [process-container-pty.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/bindings/process-container-pty.ts#L21-L29)), so on Linux you can also skip the build with `npm ci --ignore-scripts`. On the PC used for this guide, the program then ran all 12 steps on Linux.

The commands below use paths relative to the lab's folder, `workshops/L200-04-ways-to-run`.

## Steps

### 1. Read the program

The three programs are [`node/ways-to-run.ts`](node/ways-to-run.ts), [`dotnet/Program.cs`](dotnet/Program.cs) and [`rust/src/main.rs`](rust/src/main.rs). Each checks that MXC supports the host and runs 12 steps. Each step prints its number, its title and its status, and then what it got, indented. The status is `exit <code>`, `timed out`, `MXC error <code>` when MXC refuses the request, or `skipped (<reason>)`.

Every step runs the workload in a mode that the step chooses:

| Mode | What the workload does |
|---|---|
| `streams` | Writes `out 1` to stdout and `err 1` to stderr, then `out 2` and `err 2`, and exits with code 3 |
| `stdin` | Reads stdin to the end, and prints how many bytes it read and what they were |
| `slow` | Prints `first`, and `second` 2 seconds later |
| `terminal` | Says whether stdin and stdout are terminals and how big the terminal is, then waits up to 5 seconds for the size to change |
| `inherit` | Writes one line to stdout and one to stderr |
| `ticks` | Prints `tick 1`, `tick 2` and so on, every 250 ms, until something stops it |

The workload writes each line with `fs.writeSync`, so the line leaves the process at once, and the programs can tell when each line arrived.

Each step passes a request like this one, in TypeScript, to one of the SDK's functions:

```typescript
function request(command: string, changes: Partial<ContainerRequest> = {}): ContainerRequest {
  return {
    command,
    containment: { type: 'process' },
    filesystem: { readonlyPaths: [workloadFolder, path.dirname(process.execPath)] },
    workingDirectory: workloadFolder,
    // Node.js needs UI access on Windows (lab L200-03).
    ui: windows ? { disable: false } : undefined,
    timeoutMs: 30_000,
    ...changes,
  };
}
```

The request lets the command read the workload's folder and the folder of Node.js, and nothing else. On Windows, it also sets `ui.disable: false`, because Node.js does not start under the default UI policy, as [L200-03](../L200-03-ui-policy/README.md) shows. The command is `"<node>" --preserve-symlinks-main workload.cjs <mode>`. Without `--preserve-symlinks-main`, Node.js on Windows looks up the real path of the script, folder by folder from `C:\`, and stops with `EPERM` at the first folder that the container cannot read.

The functions that the steps use:

| What | TypeScript (`@microsoft/mxc-sdk/v1`) | C# (`Microsoft.Mxc.Sdk.V1`) | Rust (`mxc_sdk::v1`) |
|---|---|---|---|
| Run and wait (steps 1, 2, 9, 12) | `run(request)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L189-L196)) | `MxcContainer.RunAsync(request)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L126-L138)) | `v1::run(request, options)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L233-L239)) |
| Spawn (steps 3, 4, 10, 11) | `spawn(request)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L209-L218)) | `MxcContainer.SpawnAsync(request)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L152-L161)) | `v1::spawn(request, options)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L255-L263)) |
| Choose the streams (steps 5, 8) | `spawnWithExtendedOptions(request, { stdio })` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L252-L262)) | `MxcContainer.SpawnWithExtendedOptions(request, new SpawnExtendedOptions { Stdio = ... })` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L175-L191)) | `v1::spawn_with_extended_options(request, options)`, with `options.stdio` set ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L295-L313)) |
| A terminal (steps 6, 7) | `spawnWithPty(request, { size })` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L243-L250)) | `MxcContainer.SpawnWithPty(request, new SpawnWithPtyOptions { Size = ... })` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L164-L172)) | `v1::spawn_with_pty(request, SpawnWithPtyOptions { size, ..Default::default() })` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L283-L292)) |
| The streams of a spawned process | `standardInput`, `standardOutput`, `standardError` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L459-L476)) | `StandardInput`, `StandardOutput`, `StandardError` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L698-L727)) | `take_stdin()`, `take_stdout()`, `take_stderr()` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L313-L342)) |
| Wait and kill | `wait()`, which gives `{ exitCode, timedOut }`, and `kill()` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L1053-L1062)) | `WaitAsync()`, which gives `WaitResult { ExitCode, TimedOut }`, and `Kill()` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L1582-L1592)) | `wait()`, which gives `WaitResult::Exited(code)` or `WaitResult::TimedOut`, and `kill()` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L925-L934)) |

Each SDK's reference starts with a table of these functions: [Node](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L10-L46), [.NET](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L10-L46) and [Rust](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L14-L48). [10 Lifecycle and I/O](../../docs/en/architecture/10-lifecycle-and-io.md#input-and-output) compares them.

### 2. Run the program

Open a terminal in the lab's folder and run the program in your language. The commands work in both PowerShell and bash.

TypeScript:

```bash
cd node
npm ci
node ways-to-run.ts
```

C#:

```bash
cd dotnet
dotnet run
```

Rust:

```bash
cd rust
cargo run --locked
```

### 3. Read the output

On Windows, the TypeScript program prints:

```text
MXC is supported on this host.

Part 1. Run: wait for the end, then read everything
1. Run and capture the output: exit 3
   stdout: out 1
   stdout: out 2
   stderr: err 1
   stderr: err 2
2. Run a command that reads stdin: exit 0
   stdout: read 0 bytes

Part 2. Spawn: read and write while it runs
3. Spawn and read the output as it comes: exit 0
   stdout: first
   stdout: second
   "second" came 1 s or more after "first"
4. Spawn and write to stdin: exit 0
   wrote: hello from the host
   stdout: read 20 bytes: hello from the host

Part 3. One pipe for stdout and stderr
5. Spawn with one pipe for stdout and stderr: skipped (the TypeScript SDK has no such mode)

Part 4. A terminal
6. Run in a terminal (PTY): MXC error unsupported_containment
   the mxc engine does not yet support PTY spawning for the 'processcontainer' backend
7. Run in a terminal with ProcessContainer named: exit 0
   terminal: stdin is a terminal, stdout is a terminal, 100x30
   terminal: waiting for a resize
   terminal: resized to 120x40

Part 5. Share this program's streams
the workload writes this to stdout
the workload writes this to stderr
8. Share this program's streams (inherit): exit 0
   streams to read: none

Part 6. Timeouts and stopping
9. Run with a 10-second timeout: timed out
   stdout: tick 1 ... tick <n>
10. Spawn with a 10-second timeout: timed out
   stdout: tick 1 ... tick <n>
11. Spawn and kill it after tick 2: exit -1
   killed after: tick 2
   timed out: no

Part 7. Text that is not ASCII
12. Print text that is not ASCII from cmd.exe: exit 0
   sent: caf\u00E9 \u65E5\u672C\u8A9E
   as is: caf\uFFFD ???
   after chcp 65001 in an outer cmd.exe: caf\u00E9 \u65E5\u672C\u8A9E
```

The C# and Rust programs print the same, apart from steps 5, 6 and 7, which are shown below with the Linux output. The parts:

**Part 1. Run: wait for the end, then read everything.** `run` waits until the command ends, then returns stdout and stderr as two texts, with the exit code and whether the command timed out ([Node types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L307-L320)). The exit code is the workload's, 3. Two separate texts lose the order between the streams: the workload wrote `out 1`, `err 1`, `out 2` and then `err 2`. In step 2, the command read stdin and got end-of-file at once, so a command that reads stdin does not wait for input that never comes. Use `run` when you need only the result.

**Part 2. Spawn: read and write while it runs.** `spawn` returns as soon as the command starts, with a process object that holds its streams. In step 3, `first` arrived at once and `second` 2 seconds later, when the workload wrote it. In step 4, the program wrote a line to the command's stdin and closed it, and the command read the line and answered. Closing stdin gives the command end-of-file: `end()` in TypeScript, `Dispose()` in C#, and dropping the stream in Rust. stdin was writable on ProcessContainer and on Bubblewrap, in all three SDKs, although the API references describe a writable stdin for `spawn` only on WSLc ([Node](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L211-L213), [.NET](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L143-L145), [Rust](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L257-L259)).

Each program takes the output streams and starts reading them before it waits. Waiting drains the streams that nobody took and discards their output, so that a full pipe cannot block the command ([Node SDK README](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/README.md?plain=1#L105-L107), [sandbox.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/sandbox.rs#L405-L407)). Section 4 shows what happens when a program waits first.

MXC's own sample for streaming, [run-with-io-stdio-streaming](https://github.com/microsoft/mxc/tree/v1.3.0/samples/run-with-io-stdio-streaming), runs `powershell.exe` on Windows without a UI policy. On the PC used for this guide, its Windows command ended at once with exit code -1073741502 (0xC0000142) and no output, the failure that L200-03 shows for programs that need UI access. Its Linux command worked.

**Part 3. One pipe for stdout and stderr.** On Windows, the C# and Rust programs print:

```text
5. Spawn with one pipe for stdout and stderr: exit 3
   stdout: out 1
   stdout: err 1
   stdout: out 2
   stdout: err 2
   stderr stream: none
```

`SpawnStdio.MergedPipes` in C# and `SpawnStdio::MergedPipes` in Rust connect stdout and stderr to one pipe, which you read as stdout; there is no stderr stream. The lines came in the order that the workload wrote them. The order holds for writes to the pipe; MXC cannot undo buffering inside the command ([.NET API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L36-L39)). Only ProcessContainer supports the mode. On Linux, MXC refused it before starting the command ([dispatch.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/dispatch.rs#L173-L187)):

```text
5. Spawn with one pipe for stdout and stderr: MXC error unsupported_containment
   the mxc engine does not support merged-stdio spawning for the 'bubblewrap' backend
```

The TypeScript SDK has no such mode: its `SpawnStdio` is only `'pipes'` or `'inherit'` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L854-L864)), so the TypeScript program skips step 5.

**Part 4. A terminal.** `spawnWithPty` attaches the command to a pseudo-terminal. The command sees a terminal on stdin and stdout, of the size that your program chooses, and your program reads what the terminal shows, escape sequences included, and can resize it. The programs remove the escape sequences, and the lines that the terminal drew a second time, before they print what it showed. On Linux, all three programs print:

```text
6. Run in a terminal (PTY): exit 0
   terminal: stdin is a terminal, stdout is a terminal, 100x30
   terminal: waiting for a resize
   terminal: resized to 120x40
7. Run in a terminal with ProcessContainer named: skipped (Windows only)
```

The workload saw a 100x30 terminal, the program made it 120x40, and the workload noticed. On Windows, the result depends on the SDK and on how the request names the backend:

- With `containment: { type: 'process' }`, which asks for the default backend, all three SDKs refused step 6 with `unsupported_containment`. MXC's engine opens a terminal only on IsolationSession, Bubblewrap, LXC and Seatbelt ([dispatch.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/dispatch.rs#L133-L146), [Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L21-L22)).
- The TypeScript SDK has a second way. When the request names `{ type: 'processcontainer' }`, it runs `wxc-exec` in a pseudo console that `node-pty` creates ([container.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/container.ts#L463-L467), [process-container-pty.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/bindings/process-container-pty.ts#L154-L155)). Step 7 shows that it works, resize included. The C# and Rust SDKs have no such way, and refused step 7 too:

```text
6. Run in a terminal (PTY): MXC error unsupported_containment
   the mxc engine does not yet support PTY spawning for the 'processcontainer' backend
7. Run in a terminal with ProcessContainer named: MXC error unsupported_containment
   the mxc engine does not yet support PTY spawning for the 'processcontainer' backend
```

Three details of step 7:

- On Windows, the workload asks the console for its size with `mode con`. On the PC used for this guide, Node.js did not notice that the pseudo console was resized, with or without MXC, but `mode con` showed the new size.
- After step 7, the TypeScript program ends itself with `process.exit()`. `node-pty` keeps handles open after the command ends, and they keep Node.js running: without the call, the program printed all 12 steps and was still running 90 seconds later. The SDK's cleanup ends the streams but does not close the terminal ([process-container-pty.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/bindings/process-container-pty.ts#L121-L140)).
- On this path, `wait()` reports `timedOut: false` even when the timeout of `wxc-exec` ends the command ([Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L38-L40)). This lab did not try it.

**Part 5. Share this program's streams.** With `stdio: 'inherit'` (`SpawnStdio.Inherit` in C#, `SpawnStdio::Inherit` in Rust), the command uses your program's own stdin, stdout and stderr, and the process object has no streams to read (`streams to read: none`). The workload's two lines went straight to the program's stdout and stderr, so they appear before the line of step 8, which the program prints after the command ends. Each program writes out everything it has printed before it starts the command, so that the lines appear in order. ProcessContainer, Bubblewrap and Seatbelt support the mode ([Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L27-L31)).

**Part 6. Timeouts and stopping.** With `timeoutMs: 10_000`, MXC stopped the command after about ten seconds; on the PC used for this guide, with the CPU fully loaded by other work, the calls returned after 10.4 to 11.6 seconds. `run` returned what the command wrote before that, and reported the timeout (step 9). With `spawn`, `wait` reported the timeout, and the lines that the program had read were kept (step 10). How many ticks arrive depends on timing, so the programs print `<n>` for the last one. The timeout is ten seconds so that more than one tick arrives even on a very busy PC. The workload takes time to start: with the CPU fully loaded, `spawn` took 0.4 to 4.1 seconds to return, and the first tick usually came 0.9 to 2.4 seconds after that, but now and then much later. At that load, a 1-second timeout gave the TypeScript program only `tick 1`, and step 10 once got no tick at all with three seconds, in the Rust program, and once with five, in the TypeScript program. In step 11, the program killed the command when `tick 2` arrived, and `wait` reported exit code -1, without a timeout. In Rust, a timeout is `WaitResult::TimedOut`, which has no exit code, and the kill is `WaitResult::Exited(-1)` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L925-L934)). No workload process was left running afterwards; the verify script checks this. A workload does not outlive your program either. A workload that the TypeScript program spawned with a 60-second timeout, and did not wait for, was gone three seconds after the program ended on Windows, and was not running after the program ended on Linux. ProcessContainer puts every workload that it spawns in a job object, and refuses to run it if it cannot ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L1147-L1160)). The job ends its processes when it is closed, at the latest when your program ends ([job_object.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/job_object.rs#L9-L11)). Bubblewrap runs with `--die-with-parent` ([bwrap_command.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L848-L854)).

**Part 7. Text that is not ASCII.** This part runs on Windows only. The SDKs decode the output as UTF-8 and replace bytes that are not valid UTF-8 with U+FFFD ([mxc_ffi](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/src/lib.rs#L341-L351)); the Rust program does the same with the bytes it gets. `cmd.exe` writes in the console's code page instead, which was 437 in the container on the PC used for this guide. So `café 日本語` came back as `caf\uFFFD ???`: code page 437 has `é`, but as a byte that is not valid UTF-8, and it has no Japanese characters, so `cmd.exe` wrote `?` for them. The programs show characters other than ASCII as `\uXXXX`, so that the output looks the same in any console.

`chcp 65001` switches the console to UTF-8, but on the same command line, `chcp 65001 >nul & echo café 日本語` still wrote code page 437 on this PC. A second `cmd.exe`, started after `chcp`, writes UTF-8:

```text
cmd.exe /d /c "chcp 65001 >nul & cmd.exe /d /c echo café 日本語"
```

The outer `cmd.exe` still writes its own messages, such as errors in a redirection, in the old code page. The code page depends on the language settings of Windows, so the `as is` line may differ on your PC.

### 4. Change the program and run again

Swap two lines in step 3, so that the program waits before it takes the streams. In TypeScript:

```typescript
    const result = await slow.wait();
    const reading = Promise.all([collect(slow.standardOutput, 'stdout', lines), collect(slow.standardError, 'stderr', lines)]);
```

In C#, put `var result = await slow.WaitAsync();` before `var reading = ...`. In Rust, put `let outcome = slow.wait()?;` before `let readers = ...`.

Run the program again. The SDKs react differently:

- **TypeScript** stops at step 3 and exits with code 1, with `standard output is unavailable because wait() began draining it; access the stream before awaiting process completion` ([container-process.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/container-process.ts#L153-L183)).
- **C#** stops at step 3 and exits with code 1, with `this standard stream is being drained internally by a wait; take StandardOutput/StandardError before calling Wait/WaitAsync` ([MxcProcess.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/MxcProcess.cs#L380-L410)).
- **Rust** reports no error. Step 3 shows `exit 0` and `(no output)`: `wait()` took the streams and discarded what the command wrote, so `take_stdout()` returned `None` ([ProcessContainer](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L2000-L2009), [Bubblewrap](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_runner.rs#L1289-L1300)). The Rust API reference does not mention this; the documentation comment of `wait` does ([sandbox.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/sandbox.rs#L405-L407)).

The rule is the same in every SDK, but only the TypeScript and .NET SDKs tell you when you break it. Undo the change before you go on.

## Expected output

| Step | Windows | Linux |
|---|---|---|
| 1 | Exit 3; `out 1` and `out 2` on stdout, `err 1` and `err 2` on stderr | The same |
| 2 | Exit 0; `read 0 bytes` | The same |
| 3 | Exit 0; `first`, and `second` 1 second or more later | The same |
| 4 | Exit 0; `read 20 bytes: hello from the host` | The same |
| 5 | C# and Rust: exit 3; `out 1`, `err 1`, `out 2`, `err 2` on one pipe, and no stderr stream. TypeScript: skipped | C# and Rust: `MXC error unsupported_containment`. TypeScript: skipped |
| 6 | `MXC error unsupported_containment` | Exit 0; a 100x30 terminal, resized to 120x40 |
| 7 | TypeScript: exit 0; a 100x30 terminal, resized to 120x40. C# and Rust: `MXC error unsupported_containment` | Skipped (Windows only) |
| 8 | Exit 0; the workload's lines on the program's own stdout and stderr, and no streams to read | The same |
| 9 | Timed out; the ticks written before the timeout | The same |
| 10 | Timed out; the ticks read before the timeout | The same |
| 11 | Exit -1, and not timed out | The same |
| 12 | Exit 0; `caf\uFFFD ???` as is, and the text as sent after `chcp 65001` | Skipped (Windows only) |

## Checkpoints

- Works: `run` returns both streams and the exit code, and `spawn` streams each line as it is written and takes input on stdin (steps 1 to 4), on both backends and in all three SDKs.
- Refused for the right reason: MXC refuses a way to run that the backend does not support before the command starts, with `unsupported_containment` and a message that names the backend: one pipe on Bubblewrap (step 5), and a terminal on ProcessContainer through MXC's engine (steps 6 and 7).
- Ended for the right reason: a timeout ends the command, reports the timeout and keeps the output so far (steps 9 and 10), a kill gives exit code -1 without a timeout (step 11), and no workload is left running.
- The same: the three languages print the same output on the same host, apart from steps 5 and 7.

### Check them automatically

[`verify.mjs`](verify.mjs) builds and runs the program in each language and checks every part, including the reason for each refusal, and that no workload process is left running:

```bash
node verify.mjs
```

| Option | What it does |
|---|---|
| `--lang node,dotnet,rust` | The languages to run. All three by default. A language whose tools are missing is skipped, with the reason |
| `--rust-exe <path>` | Runs a Rust program that is already built, instead of building it with `cargo` |

The C# and Rust programs run with the folder of the Node.js that runs the script at the front of `PATH`, so that all three languages run the workload with the same Node.js. To find a workload left running, the script lists the processes whose command line contains `workload.cjs`, before and after each program. If step 9 or 10 gets fewer than two ticks, the script says that the workload may have been slow to start; on a very busy PC, run the lab again.

The output on the PC used for this guide:

```text
L200-04 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: the program runs, and MXC supports this host — exit 0, 12 steps
PASS  TypeScript: part 1: run waits for the end and returns all the output — exit 3 with both streams; a command that reads stdin gets end-of-file
PASS  TypeScript: part 2: spawn streams the output and takes input while the command runs — each line arrived when it was written; the command read what the program wrote
PASS  TypeScript: part 3: one pipe for stdout and stderr — skipped: the TypeScript SDK has no such mode
PASS  TypeScript: part 4: a terminal — the default containment is refused; with ProcessContainer named, the workload sees a terminal and its resize
PASS  TypeScript: part 5: the workload writes to this program's own streams — its stdout line came before step 8, and its stderr line went to stderr
PASS  TypeScript: part 6: timeouts end the command, and so does kill — run and spawn timed out and kept the output so far; kill gave exit -1
PASS  TypeScript: part 7: cmd.exe writes UTF-8 after chcp 65001 — as is: caf\uFFFD ???; after chcp 65001: as sent
PASS  TypeScript: no workload is left running — none
PASS  C#: install or build the program — dotnet.exe
PASS  C#: the program runs, and MXC supports this host — exit 0, 12 steps
PASS  C#: part 1: run waits for the end and returns all the output — exit 3 with both streams; a command that reads stdin gets end-of-file
PASS  C#: part 2: spawn streams the output and takes input while the command runs — each line arrived when it was written; the command read what the program wrote
PASS  C#: part 3: one pipe for stdout and stderr — both streams on stdout, in the order written
PASS  C#: part 4: a terminal — refused, with the default containment and with ProcessContainer named
PASS  C#: part 5: the workload writes to this program's own streams — its stdout line came before step 8, and its stderr line went to stderr
PASS  C#: part 6: timeouts end the command, and so does kill — run and spawn timed out and kept the output so far; kill gave exit -1
PASS  C#: part 7: cmd.exe writes UTF-8 after chcp 65001 — as is: caf\uFFFD ???; after chcp 65001: as sent
PASS  C#: no workload is left running — none
PASS  Rust: install or build the program — l200-04-ways-to-run.exe
PASS  Rust: the program runs, and MXC supports this host — exit 0, 12 steps
PASS  Rust: part 1: run waits for the end and returns all the output — exit 3 with both streams; a command that reads stdin gets end-of-file
PASS  Rust: part 2: spawn streams the output and takes input while the command runs — each line arrived when it was written; the command read what the program wrote
PASS  Rust: part 3: one pipe for stdout and stderr — both streams on stdout, in the order written
PASS  Rust: part 4: a terminal — refused, with the default containment and with ProcessContainer named
PASS  Rust: part 5: the workload writes to this program's own streams — its stdout line came before step 8, and its stderr line went to stderr
PASS  Rust: part 6: timeouts end the command, and so does kill — run and spawn timed out and kept the output so far; kill gave exit -1
PASS  Rust: part 7: cmd.exe writes UTF-8 after chcp 65001 — as is: caf\uFFFD ???; after chcp 65001: as sent
PASS  Rust: no workload is left running — none
PASS  All programs print the same output, apart from steps 5 and 7 — TypeScript, C#, Rust (line endings aside)
31 passed, 0 failed, 0 skipped
```

On Linux, part 3 expects `unsupported_containment`, part 4 expects the terminal of step 6, and part 7 is skipped.

## Clean up

The programs leave no files. To remove the installed packages and build output, run this in the lab's folder.

PowerShell:

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\node_modules, dotnet\bin, dotnet\obj, rust\target
```

bash:

```bash
rm -rf node/node_modules dotnet/bin dotnet/obj rust/target
```

## What you learned

- `run` returns everything after the command ends, and gives it end-of-file on stdin. `spawn` gives you the streams while the command runs, and stdin was writable on ProcessContainer and Bubblewrap.
- Take the output streams before you wait. The TypeScript and .NET SDKs throw if you take them later; Rust gives you no output, without an error.
- One pipe for both outputs is for C# and Rust on ProcessContainer only, and keeps the order of the writes.
- A terminal works on Bubblewrap in all three SDKs. On Windows, only the TypeScript SDK opens one in ProcessContainer, through `wxc-exec` and `node-pty`, and only when the request names `processcontainer`.
- With inherited streams, the command writes to your program's own stdout and stderr, and there is nothing to read.
- A timeout keeps the output so far and is reported as a timeout, not as an exit code. A kill gives exit code -1.
- `cmd.exe` writes in the console's code page, and the SDKs decode UTF-8. Run the command in a second `cmd.exe` after `chcp 65001` to get UTF-8.

## Next lab

- [L200-05](../L200-05-pre-run-checks/README.md): checks that you can run before you run a command, such as which backends a host supports.
- [L300-02](../L300-02-isolation-session/README.md) and [L300-03](../L300-03-wslc/README.md): run several commands in a container that keeps its state, with the same ways to run.
- [L400-02](../L400-02-mcp-server-sandbox/README.md): run a local MCP server in a sandbox, and talk to it through stdin and stdout with `spawn`.

## Verification record

| Item | Value |
|---|---|
| Date | 2026-12-23 |
| Windows | Windows 11 Enterprise 26H2, build 26300.10191, x64. Node.js 24.24.0. .NET SDK 9.0.321; the program ran on .NET 8.0.34 |
| Rust on Windows | Built on GitHub Actions (`windows-latest`, image `windows-2025-vs2026` version 20261213.340.1, Rust 1.100.1, `x86_64-pc-windows-msvc`) and run on the PC above with `verify.mjs --rust-exe`. Not built on that PC |
| Linux | Ubuntu 24.04.1 on WSL2, kernel 6.18.64.2-microsoft-standard-WSL2, bwrap 0.9.0. Node.js 24.13.1 with npm 11.8.0, .NET SDK 10.0.107, Rust 1.100.1. `npm ci` built `node-pty` with g++ 13.3.0, GNU Make 4.3 and Python 3.12.3 |
| CI | The lab's workflow, run 51922660561, on 2026-12-26. `ubuntu-24.04` (image 20261129.29.1, kernel 7.0.0-1018-aws, x64, Node.js 24.22.3, .NET SDK 11.0.100) and `ubuntu-24.04-arm` (image 20261213.212.1, kernel 7.0.0-1020-azure, AArch64, Node.js 24.24.0, .NET SDK 11.0.101), both with bwrap 0.9.0, slirp4netns 1.2.1, curl 8.5.0 and Rust 1.100.1 |
| SDKs | `@microsoft/mxc-sdk` 1.3.0, `Microsoft.Mxc.Sdk` 1.3.0, `mxc-sdk` 1.3.0 |
| Verify script | Windows: 31 passed. Linux: 31 passed. CI: 31 passed on each Ubuntu runner |
| Changed programs | Through the verify script, with TypeScript, on Windows and on Linux: writing to stdin in step 4 without ending it (part 2 failed), not killing the command in step 11 (part 6), and asking for pipes instead of sharing the streams in step 8 (part 5). On Windows: not naming ProcessContainer in step 7 (part 4). On Linux: a 100-millisecond timeout in step 10 (part 6, with the message for a workload that is slow to start). Each change was caught by the check meant for it. A process left running outside MXC with `workload.cjs` in its command line was caught by the last check on Linux; on Windows, that process had ended with the program, so there was nothing to find, and the cause was not investigated. A workload left running when the program ended could not be made, as part 6 explains |
| Load | The CPU of the PC was at 95–100% during the Windows verify runs, from other work on the PC. Steps 9 and 10 depend on timing. At that load, step 10 failed with a 1-second timeout (TypeScript, only `tick 1`), and once each with three seconds (Rust, no tick) and five seconds (TypeScript, no tick); with ten seconds, all checks passed |
| Section 4 | TypeScript and C# on Windows; Rust on Windows (built on GitHub Actions) and on Linux. The output is as shown above |
| Other checks | `npm ci --ignore-scripts`: on Windows, step 7 used the prebuilt `node-pty` of its npm package; on Linux, the program ran all 12 steps. On Linux, `npm ci` without a C++ compiler (simulated with `CXX=false`) failed at `node-pty`. Without its final `process.exit()`, the TypeScript program on Windows was still running 90 seconds after it printed step 12. MXC's sample `run-with-io-stdio-streaming` as described in part 2, with the TypeScript SDK |
| Not verified | `wait().timedOut` of the TypeScript SDK's terminal in ProcessContainer when the timeout fires; a Linux host without build tools (only the `CXX=false` simulation); a Windows display language other than English (the `as is` line of step 12); terminals and inherited streams on LXC, IsolationSession, WSLc and macOS; Windows on ARM64, and Windows builds other than 26300 |
