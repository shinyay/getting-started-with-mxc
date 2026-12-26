# L100-03 SDK quickstart

English | [日本語](README.ja.md)

> **Level:** L100 · **Time:** about 45 minutes · **Runs on:** Windows and Linux · **Languages:** TypeScript, C#, Rust · **Based on:** MXC v1.3.0

## Goal

Run commands in MXC from your own program. The program uses an MXC SDK to run three commands under one policy, which lets them read one folder and write another. The first command is allowed, and the other two are denied. The same program comes in TypeScript, C# and Rust, so you can see that the three SDKs give the same result.

## Audience and perspective

For app developers who want to call MXC from their code. You need to read one of the three languages; the other two are there to compare. [L100-01](../L100-01-run-with-wxc-exec/README.md) runs similar requests without code and is a good start if MXC is new to you.

The lab shows MXC from the host's side. Your program, the host, prepares the files and describes what a command may use. Only the command, the workload, runs inside the container ([02 Core concepts](../../docs/en/02-core-concepts.md#host-and-workload)).

## Prerequisites

- A host that MXC supports:
  - Windows 11 with ProcessContainer. [05 Setup](../../docs/en/05-setup.md#windows) lists the minimum builds. No administrator rights.
  - Linux with Bubblewrap 0.5.0 or later, as in [05 Setup](../../docs/en/05-setup.md#linux). This guide used Ubuntu 24.04 on WSL2.
- The tools for each language that you want to run:

| Language | Tools | Notes |
|---|---|---|
| TypeScript | Node.js 24 or later, with npm. On Linux, the C++ build tools ([05 Setup](../../docs/en/05-setup.md#typescript-on-linux-install-the-c-build-tools-first)) | The SDK needs Node.js 24 or later ([Node SDK README](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/README.md?plain=1#L22-L24)). Node.js runs `quickstart.ts` directly by removing the types ([Node.js: TypeScript](https://nodejs.org/docs/latest-v24.x/api/typescript.html)) |
| C# | .NET SDK 8 or later | The project targets `net8.0`. When only a newer .NET is installed, the program runs on it |
| Rust | A stable Rust toolchain. On Windows, the MSVC build tools; on Linux, `pkg-config` and the OpenSSL headers ([05 Setup](../../docs/en/05-setup.md#rust-on-linux-install-openssl-first)) | The first build downloads and compiles about 160 crates |

- This lab's folder, `workshops/L100-03-sdk-quickstart`. Clone this repository. The commands below use paths relative to the lab's folder.

You do not need the MXC executors. The Node.js and .NET packages carry the native parts of MXC, and the Rust crate builds them into your program ([05 Setup](../../docs/en/05-setup.md#two-ways-to-use-mxc)). The `@microsoft/mxc-sdk` package takes about 120 MB once installed, because it carries those parts for every supported OS and architecture.

## Steps

### 1. Read the program

The three programs are [`node/quickstart.ts`](node/quickstart.ts), [`dotnet/Program.cs`](dotnet/Program.cs) and [`rust/src/main.rs`](rust/src/main.rs). Each does the same things in the same order:

1. Ask the SDK whether MXC supports this host, and stop with the reason if it does not.
2. Create the files, as the host: `workspace/input/input.txt`, which holds `Hello from MXC!`, an empty `workspace/output` folder, and `workspace/secret.txt`, which holds `top secret`. The `workspace` folder is created in the folder where the program runs.
3. Run three commands in MXC, one at a time, under the same policy, and print each command's exit code and output.

This is the policy in TypeScript. `inputDirectory` and `outputDirectory` are full paths to `workspace/input` and `workspace/output`:

```typescript
function request(command: string): ContainerRequest {
  return {
    command,
    containment: { type: 'process' },
    filesystem: {
      readonlyPaths: [inputDirectory],
      readwritePaths: [outputDirectory],
    },
    // The request grants these two folders and nothing else. L200-02 and L200-03 cover network and UI policies.
    workingDirectory: inputDirectory,
    timeoutMs: 30_000,
  };
}
```

| Field | What it says |
|---|---|
| `command` | The command line to run in the container |
| `containment` | `process` is an intent: MXC runs ProcessContainer on Windows and Bubblewrap on Linux ([02 Core concepts](../../docs/en/02-core-concepts.md#containment-intents-and-backends)) |
| `filesystem.readonlyPaths` | Folders that the command can read but not write |
| `filesystem.readwritePaths` | Folders that the command can read and write |
| `workingDirectory` | The folder that the command starts in. The commands below use paths relative to it |
| `timeoutMs` | How long the command may run, in milliseconds |

The paths are full paths: each program turns `workspace` into one before it builds the request. ProcessContainer refuses paths that are not fully qualified, as [L100-01](../L100-01-run-with-wxc-exec/README.md#8-see-a-request-that-mxc-refuses) shows. The request also has fields that this lab does not set, such as `network`, `ui` and `environment` ([Node SDK types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L137-L150)).

The three commands run in the input folder:

| Step | Windows (`cmd.exe`) | Linux (`sh`) | The policy says |
|---|---|---|---|
| 1 | `cmd.exe /d /c type input.txt > ..\output\result.txt` | `sh -c "cat input.txt > ../output/result.txt"` | Allowed: read the input folder, write the output folder |
| 2 | `cmd.exe /d /c echo blocked> blocked.txt` | `sh -c "echo blocked > blocked.txt"` | Denied: the input folder is read-only |
| 3 | `cmd.exe /d /c type ..\secret.txt` | `sh -c "cat ../secret.txt"` | Denied: `secret.txt` is outside the granted folders |

`/d` turns off the AutoRun commands that `cmd.exe` can read from the registry ([cmd](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/cmd)), so a setting on your PC cannot change the output.

The SDK calls have the same shape in the three languages:

| What | TypeScript (`@microsoft/mxc-sdk/v1`) | C# (`Microsoft.Mxc.Sdk.V1`) | Rust (`mxc_sdk::v1`) |
|---|---|---|---|
| Check the host | `getPlatformSupport()` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L87-L102)) | `MxcPlatform.GetPlatformSupport()` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L362-L376)) | `v1::platform_support()` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L207-L221)) |
| Run a command and capture its output | `await run(request)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L189-L195)) | `await MxcContainer.RunAsync(request)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L126-L138)) | `v1::run(request, Default::default())` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L233-L239)) |
| The result | `exitCode`, `timedOut`, `stdout`, `stderr` | `ExitCode`, `TimedOut`, `Stdout`, `Stderr` | `outcome` (`Exited(code)` or `TimedOut`), and `stdout` and `stderr` as bytes |
| An error from MXC | `MxcError`, with `code` and `remediation` | `MxcException`, with `Code` and `Remediation` | `v1::Error`, with `code` and `remediation` |

A command that runs and fails is not an error: `run` returns its exit code. The SDKs raise an error when MXC cannot run the command at all, for example when it refuses the request. A policy path that is not fully qualified on Windows, or that contains `..` on Linux ([filesystem_resolve.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/filesystem_resolve.rs#L20-L39)), gives an error with the code `policy_validation` (`ErrorCode.PolicyValidation` in C#).

### 2. Run the program

Open a terminal in the lab's folder and run the program in your language. The commands work in both PowerShell and bash.

TypeScript:

```bash
cd node
npm ci
node quickstart.ts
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

`npm ci` and `cargo run --locked` install the versions in the lock files: `@microsoft/mxc-sdk` 1.3.0 and `mxc-sdk` 1.3.0. The C# project names `Microsoft.Mxc.Sdk` 1.3.0.

With npm 11.21.3, which comes with Node.js 24.24.0, `npm ci` ends with a warning that `koffi` and `node-pty` have install scripts that are "not yet covered by allowScripts". In npm 11, this list is advisory, and the scripts still run ([npm approve-scripts](https://docs.npmjs.com/cli/v11/commands/npm-approve-scripts/)). The lab runs with the warning.

On Linux, the install script of `node-pty` builds it from source, which needs Python 3, `make` and a C++ compiler ([05 Setup](../../docs/en/05-setup.md#typescript-on-linux-install-the-c-build-tools-first)). The SDK loads `node-pty` only to open a terminal on Windows, and this program does not open one, so on Linux you can also skip the build with `npm ci --ignore-scripts`. On the PC used for this guide, the program printed the same output on Linux after `npm ci --ignore-scripts`.

### 3. Read the output

On Windows:

```text
MXC is supported on this host.
1. Read input.txt and write result.txt in the output folder: exit 0
   result.txt: Hello from MXC!
2. Write blocked.txt in the input folder: exit 1
   Access is denied.
   blocked.txt exists: no
3. Read secret.txt, which is outside the granted folders: exit 1
   Access is denied.
```

On Linux:

```text
MXC is supported on this host.
1. Read input.txt and write result.txt in the output folder: exit 0
   result.txt: Hello from MXC!
2. Write blocked.txt in the input folder: exit 2
   sh: 1: cannot create blocked.txt: Read-only file system
   blocked.txt exists: no
3. Read secret.txt, which is outside the granted folders: exit 1
   cat: ../secret.txt: No such file or directory
```

The three languages print the same text. Step 1 read a granted folder and wrote another. Steps 2 and 3 failed, and the reasons show that the container stopped them:

- **Step 2.** On Windows, ProcessContainer denies the write, and `cmd.exe` prints `Access is denied.` ([04 ProcessContainer](../../docs/en/architecture/04-processcontainer.md#filesystem)). On Linux, Bubblewrap mounts the input folder read-only, so the system answers `Read-only file system`, and `sh` exits with 2 after the failed redirection ([07 Linux backends](../../docs/en/architecture/07-linux-backends.md#filesystem-policy-as-mounts)). In both cases, `blocked.txt` does not exist afterwards.
- **Step 3.** `secret.txt` exists on the host. On Windows, reading it is denied. On Linux, the file is not in the sandbox at all: Bubblewrap mounts the granted folders and a read-only set of system folders, and the rest of the host is invisible ([07 Linux backends](../../docs/en/architecture/07-linux-backends.md#the-baseline-sandbox)). Either way, `top secret` does not appear.

On Windows, `Access is denied.` is the reason to look for. A missing file gives `The system cannot find the file specified.`, with the same exit code 1, as [L100-01](../L100-01-run-with-wxc-exec/README.md) shows.

Two things in the output depend on the host:

- **The language of the messages.** On Windows, `cmd.exe` prints its messages in the display language of Windows and in the console's code page. The SDKs decode the output as UTF-8 and replace bytes that are not valid UTF-8 with U+FFFD (`�`) ([mxc_ffi](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/src/lib.rs#L341-L351)); the Rust program does the same with the bytes it receives. With an English display language, the messages are plain ASCII and read as above. With another display language, such as Japanese, they may appear garbled; this guide did not try it. On Linux, the locale settings of your session, such as `LANG`, do not reach the command (see the next item), so `sh` and `cat` print English.
- **The environment of the command.** The request sets no `environment`, so the backend chooses it. On Windows, ProcessContainer builds it from your user profile ([environment.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/environment.rs#L42-L55)): variables that you set only in your terminal do not reach the command, but user variables that are saved in your profile do. On Linux, Bubblewrap starts the command with an empty environment and sets a few variables, such as `PATH` and `TERM`, and `HOME` when the request sets a working directory ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L427-L437)). To decide the environment yourself, set `environment`; it then replaces the default, unless you also set `inheritDefaultEnvironment` ([1.0.0 policy](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L55-L56)). On Windows, an `environment` that replaces the default must include `SystemRoot` and `LOCALAPPDATA`; otherwise MXC refuses the request with `policy_validation` before the command starts ([launch_diagnostics.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/launch_diagnostics.rs#L33-L46)). Lab L200-01 covers it.

### 4. Change the policy and run again

Move the input folder from the read-only list to the read-write list. In TypeScript:

```typescript
    filesystem: {
      readonlyPaths: [],
      readwritePaths: [outputDirectory, inputDirectory],
    },
```

In C#, remove `ReadonlyPaths` and write `ReadwritePaths = { outputDirectory, inputDirectory }`. In Rust, write `readonly_paths: vec![]` and `readwrite_paths: vec![text(&folders.output), text(&folders.input)]`.

Run the program again. Step 2 now succeeds, and step 3 is still denied. On Windows:

```text
2. Write blocked.txt in the input folder: exit 0
   blocked.txt exists: yes
3. Read secret.txt, which is outside the granted folders: exit 1
   Access is denied.
```

On Linux, step 2 gives the same two lines, and step 3 still prints `cat: ../secret.txt: No such file or directory`. The command can now write the folder because the policy says so, and nothing else changed. Undo the change before you go on.

## Expected output

| Step | What the command does | Windows | Linux |
|---|---|---|---|
| 1 | Read `input.txt`, write `result.txt` in the output folder | Exit 0; `result.txt: Hello from MXC!` | The same |
| 2 | Write `blocked.txt` in the input folder | Exit 1; `Access is denied.` | Exit 2; `sh: 1: cannot create blocked.txt: Read-only file system` |
| 3 | Read `secret.txt` outside the granted folders | Exit 1; `Access is denied.` | Exit 1; `cat: ../secret.txt: No such file or directory` |
| 4 | Step 2 again, with the input folder read-write | Exit 0; `blocked.txt exists: yes` | The same |

## Checkpoints

- Allowed: step 1 exits with 0, and `workspace/output/result.txt` contains `Hello from MXC!`.
- Denied for the right reason: step 2 fails because the input folder is read-only, and `blocked.txt` is not created.
- Denied for the right reason: step 3 fails although `secret.txt` exists on the host, and `top secret` does not appear in the output.
- The same: TypeScript, C# and Rust print the same output on the same host.

### Check them automatically

[`verify.mjs`](verify.mjs) builds and runs the program in each language and checks each step, including the reason for each denial:

```bash
node verify.mjs
```

| Option | What it does |
|---|---|
| `--lang node,dotnet,rust` | The languages to run. All three by default. A language whose tools are missing is skipped, with the reason |
| `--rust-exe <path>` | Runs a Rust program that is already built, instead of building it with `cargo` |
| `--keep` | Keeps the `workspace` folders that the programs create |

It runs `npm ci` when `node/node_modules` is missing, then `dotnet build` and `cargo build --locked`. The output on the PC used for this guide:

```text
L100-03 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: the program runs, and MXC supports this host — exit 0
PASS  TypeScript: allowed: read input.txt and write result.txt in the output folder — exit 0; result.txt contains "Hello from MXC!"
PASS  TypeScript: denied: write blocked.txt in the read-only input folder — exit 1: Access is denied.; blocked.txt was not created
PASS  TypeScript: denied: read secret.txt outside the granted folders — exit 1: Access is denied.; the secret did not leak
PASS  C#: install or build the program — dotnet.exe
PASS  C#: the program runs, and MXC supports this host — exit 0
PASS  C#: allowed: read input.txt and write result.txt in the output folder — exit 0; result.txt contains "Hello from MXC!"
PASS  C#: denied: write blocked.txt in the read-only input folder — exit 1: Access is denied.; blocked.txt was not created
PASS  C#: denied: read secret.txt outside the granted folders — exit 1: Access is denied.; the secret did not leak
PASS  Rust: install or build the program — l100-03-sdk-quickstart.exe
PASS  Rust: the program runs, and MXC supports this host — exit 0
PASS  Rust: allowed: read input.txt and write result.txt in the output folder — exit 0; result.txt contains "Hello from MXC!"
PASS  Rust: denied: write blocked.txt in the read-only input folder — exit 1: Access is denied.; blocked.txt was not created
PASS  Rust: denied: read secret.txt outside the granted folders — exit 1: Access is denied.; the secret did not leak
PASS  All programs print the same output — TypeScript, C#, Rust (line endings aside)

16 passed, 0 failed, 0 skipped
```

On Linux, the denial lines show the Linux messages, for example `exit 2: sh: 1: cannot create blocked.txt: Read-only file system; blocked.txt was not created`. On Windows, the script compares the message text only when Windows prints it in plain ASCII, and otherwise says so on those lines; it still checks the exit codes and the files.

## Clean up

The programs leave a `workspace` folder in `node`, `dotnet` and `rust`; the verify script removes them unless you pass `--keep`. To remove them and the installed packages and build output too, run this in the lab's folder.

PowerShell:

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, node\node_modules, dotnet\workspace, dotnet\bin, dotnet\obj, rust\workspace, rust\target
```

bash:

```bash
rm -rf node/workspace node/node_modules dotnet/workspace dotnet/bin dotnet/obj rust/workspace rust/target
```

## Differences from the Microsoft Learn quickstart

The [quickstart on Microsoft Learn](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/quickstart) (updated 2026-10-27) runs one similar command. This lab differs as follows:

| | Learn quickstart | This lab |
|---|---|---|
| Hosts | Windows only | Windows and Linux |
| Commands | One write, then a second run that writes to the input folder | Three commands under one policy, including a read outside the grants |
| Environment | Sets `SystemRoot`, and points `LOCALAPPDATA`, `TEMP` and `TMP` at the output folder | Leaves the backend's default |
| `cmd.exe` | Listed in `readonlyPaths` | Not listed. On Windows, the ACL entries for `ALL_APPLICATION_PACKAGES` can give access without a grant ([ProcessContainer filesystem](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L15-L20)), and that is how `cmd.exe` ran here |
| Running TypeScript | `npx tsx sandbox.ts` | `node quickstart.ts` |
| Node.js | 24.21.0 or later in the 24 line, or 26.8.0 or later | 24 or later. The stricter versions apply to native stdio transfer on Windows ([native-stdio.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/bindings/native-stdio.ts#L53-L72)), which `run` does not use ([container.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/container.ts#L503-L511)) |

The Learn page also describes an AppContainer-based fallback tier and `wxc-host-prep.exe`. Neither exists in v1.3.0: ProcessContainer needs native PSEC support, with no fallback ([04 ProcessContainer](../../docs/en/architecture/04-processcontainer.md#no-fallback)).

## What you learned

- A host program describes a run with a request: the command, the folders it may use, its working directory and a timeout. Everything else is denied.
- Check that the host supports MXC before you run anything.
- The `process` intent picks the default backend of each OS, and the same policy gives the same result on Windows and Linux. The messages for a denial differ by OS.
- A command that fails returns its exit code; check the reason, not only the code.
- Changing one grant changes exactly one result.
- Unless you set it, the command's environment comes from the backend.

## Next lab

- [L100-02](../L100-02-copilot-local-sandbox/README.md): the same protection inside GitHub Copilot.
- [L200-01](../L200-01-filesystem-policy/README.md): every part of a file policy, including the environment.
- [L200-04](../L200-04-ways-to-run/README.md): other ways to run a command: spawn, PTY and streams.
- [L200-05](../L200-05-pre-run-checks/README.md): the checks that you can run before you run a command.

## Verification record

| Item | Value |
|---|---|
| Date | 2026-12-23 |
| Windows | Windows 11 Enterprise 26H2, build 26300.10191, x64. Node.js 24.24.0 with npm 11.21.3. .NET SDK 9.0.321 (the program ran on .NET 8) and .NET SDK 10.0.405 (on .NET 10) |
| Rust on Windows | Built on GitHub Actions (`windows-latest`, image `windows-2025-vs2026` version 20261213.340.1, Rust 1.100.1, `x86_64-pc-windows-msvc`) and run on the PC above with `verify.mjs --rust-exe`. Not built on that PC |
| Linux | Ubuntu 24.04.1 on WSL2, kernel 6.18.64.2-microsoft-standard-WSL2, bwrap 0.9.0. Node.js 24.13.1 with npm 11.8.0, .NET SDK 10.0.107, Rust 1.100.1. `sudo` was not available, so the OpenSSL headers came from the unpacked `libssl-dev` package, through `OPENSSL_INCLUDE_DIR` and `OPENSSL_LIB_DIR` |
| CI | The lab's workflow, run 51922660639, on 2026-12-26. `ubuntu-24.04` (image 20261129.29.1, kernel 7.0.0-1020-azure, x64, Node.js 24.22.3, .NET SDK 11.0.100) and `ubuntu-24.04-arm` (image 20261213.212.1, kernel 7.0.0-1020-azure, AArch64, Node.js 24.24.0, .NET SDK 11.0.101), both with bwrap 0.9.0, slirp4netns 1.2.1, curl 8.5.0 and Rust 1.100.1 |
| SDKs | `@microsoft/mxc-sdk` 1.3.0, `Microsoft.Mxc.Sdk` 1.3.0, `mxc-sdk` 1.3.0 |
| Verify script | Windows: 16 passed. Linux, from a fresh copy (`npm ci` from registry.npmjs.org, `dotnet build`, `cargo build --locked`): 16 passed. CI: 16 passed on each Ubuntu runner |
| Step 4 | Run by hand with the output shown above: TypeScript and C# on Windows and Linux, and Rust on Linux. Not run in Rust on Windows, because the Windows Rust program was built on GitHub Actions without the change |
| Other checks | A refused request raised the SDK error with `policy_validation`: a relative path in TypeScript and C# on Windows, and a path with `..` in Rust on Linux. On Windows, an `environment` without `LOCALAPPDATA` was refused, and one with `SystemRoot` and `LOCALAPPDATA` ran. On Linux, `LANG`, `LC_ALL` and a test variable set in the host session did not reach the command. On Linux, on 2026-12-23, `npm ci --ignore-scripts` (Node.js 24.13.1, npm 11.8.0) installed the packages without building `node-pty`, and the TypeScript program printed the same output |
| Changed policies | Windows, TypeScript, through the verify script: with the input folder read-write, the step 2 check failed; with `workspace` read-only, the step 3 check failed; without the output grant, the step 1 check failed. With the input folder in both lists, writing was still denied. Step 4 ran on Windows and Linux |
| Not verified | `npm ci` from registry.npmjs.org on Windows (this PC installed the same packages from the npm cache, checked against the lock file), Windows on ARM64, a Windows whose display language is not English, Linux with a Japanese locale installed (the WSL distribution had only `C.utf8`), other Linux distributions, LXC, macOS, and Node.js 24 versions before 24.21.0 on Windows |
