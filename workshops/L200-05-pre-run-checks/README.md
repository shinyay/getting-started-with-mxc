# L200-05 Checks before you run

English | [日本語](README.ja.md)

> **Level:** L200 · **Time:** about 40 minutes · **Runs on:** Windows and Linux (part 2 on Windows only) · **Languages:** TypeScript, C#, Rust · **Based on:** MXC v1.3.0

## Goal

Learn what you can check before you run a command in MXC, what each check catches and what it misses, and what to do when a run fails anyway. One program does it in 19 steps, in four parts: it asks the SDK which backends this host has, asks ProcessContainer whether it will take a request, checks lifecycle requests without running them, and then triggers the errors that are left. For each error, it prints the error code and who must act on it. The same program in TypeScript, C# and Rust shows that the answers depend on the SDK, not only on the host. In the last step, you make the same checks with the executors `wxc-exec` and `lxc-exec`, and see where their exit codes are ambiguous.

## Audience and perspective

For developers who ship a program that runs commands in MXC, and for platform engineers who must know whether a host can run it. Do [L100-03](../L100-03-sdk-quickstart/README.md) first. [L100-01](../L100-01-run-with-wxc-exec/README.md) introduces `wxc-exec --probe`, and [L200-01](../L200-01-filesystem-policy/README.md) explains the filesystem policy that several steps use.

The lab answers the questions that come up before a program goes to other PCs. Which backends does this host have, and does the answer change with the SDK? Does `probe` catch every request that ProcessContainer will refuse? Can you check a request without creating a container? Which errors are left for the launch, and who must act on each: the code that builds the request, the policy, or the host? Can a script tell an MXC error from the exit code of the workload?

## Prerequisites

- The same as [L100-03](../L100-03-sdk-quickstart/README.md#prerequisites): a host that MXC supports, and the tools for each language that you want to run. No administrator rights.
- On Linux, `npm ci` builds `node-pty` for the TypeScript program. [05 Setup](../../docs/en/05-setup.md#typescript-on-linux-install-the-c-build-tools-first) explains what it needs, and how to skip it.
- The Rust program uses `mxc-sdk` with its default features, which are empty ([Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L43-L57)). It therefore has ProcessContainer on Windows and Bubblewrap on Linux, and no other backend. The lab keeps it that way to show what a build without a backend reports. [05 Setup](../../docs/en/05-setup.md#rust-backends-are-build-features) shows how to add WSLc and IsolationSession.
- For [the checks from the command line](#4-check-from-the-command-line), the executor of your OS from the release zip: `wxc-exec.exe` on Windows or `lxc-exec` on Linux ([05 Setup](../../docs/en/05-setup.md#step-3-get-the-executors)). Without it, skip those checks; the verify script skips them too.

The commands below use paths relative to the lab's folder, `workshops/L200-05-pre-run-checks`.

## Steps

### 1. Read the program

The three programs are [`node/pre-run-checks.ts`](node/pre-run-checks.ts), [`dotnet/Program.cs`](dotnet/Program.cs) and [`rust/src/main.rs`](rust/src/main.rs). Each prints 19 numbered steps in four parts. A step prints what the check returned. When MXC refuses, the step prints the error code and who must act on it, and the message on the next line, indented. Any other error stops the program, because it is a bug in the program. Each program creates a folder `workspace`, with a subfolder `secret`, in its own folder for the steps that grant or deny a folder. It prints paths relative to its own folder, as `.`, so that the output is the same on every PC.

The functions that the steps use:

| What | TypeScript (`@microsoft/mxc-sdk/v1`) | C# (`Microsoft.Mxc.Sdk.V1`) | Rust (`mxc_sdk::v1`) |
|---|---|---|---|
| Can the SDK launch containers on this host, and with which backends? (step 1) | `getPlatformSupport()` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L87-L102)) | `MxcPlatform.GetPlatformSupport()` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L362-L376)) | `v1::platform_support()` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L207-L221)) |
| Which backends does the host have, with which capabilities? (step 2) | `getAvailableBackends()` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L104-L113)) | `MxcPlatform.GetAvailableBackends()` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L353-L359)) | `v1::available_backends()` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L63-L72)) |
| Will ProcessContainer take this request? (steps 3 to 6, Windows) | `probe(request)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L145-L155)) | `MxcContainer.Probe(request)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L108-L114)) | `v1::probe(request)`, which exists only on Windows ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L224-L230)) |
| Check a lifecycle request without running it (steps 8 to 13) | `validateProvision`, `validateStart` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L300-L318)) | `MxcLifecycle.ValidateProvision`, `MxcLifecycle.ValidateStart` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L205-L231)) | `v1::container::validate_provision`, `validate_start` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L171-L192)) |
| Run a request (steps 7 and 14 to 18) | `run(request)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L189-L196)) | `MxcContainer.Run(request)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L117-L123)) | `v1::run(request, options)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L233-L239)) |

Each SDK's reference sums up these functions in one table: [Node](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L48-L58), [.NET](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L48-L58) and [Rust](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L50-L61). [02 Core concepts](../../docs/en/02-core-concepts.md#check-before-you-run) introduces them.

MXC's error contract sorts every failure by the side that can act on it, and the exit code of an executor follows the same split ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L868-L891), [design: container lifecycle](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L674-L677)). The programs print who acts with each code:

| Code | Who acts, as the programs print it | Exit code of an executor |
|---|---|---|
| `malformed_request` | fix the code that builds the request | 1 |
| `policy_validation` | change the policy | 1 |
| `unsupported_containment` | choose a backend that this host has | 1 |
| `backend_unavailable` | the host or this MXC build lacks something; no request change helps | -1 |
| `backend_error` | it failed while running; read the message | -1 |
| `malformed_id` and the other lifecycle codes | check the container ID and its state | 1 |

The contract says "the host" for `backend_unavailable`. The programs add "this MXC build", for the reason that part 3 shows.

### 2. Run the program

Open a terminal in the lab's folder and run the program in your language. The commands work in both PowerShell and bash.

TypeScript:

```bash
cd node
npm ci
node pre-run-checks.ts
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
Part 1. What this host can run
1. Platform support: supported; backends hyperlight, isolation_session, processcontainer, wslc
2. Available backends: 4
   hyperlight: tier none; capabilities none; 0 warning(s)
   isolation_session: tier none; capabilities none; 0 warning(s)
   processcontainer: tier base-container; capabilities captureDenials, filesystemDeniedPaths, filesystemEnumeratePaths, identitylessLoopbackProxy, ingressHostLoopbackAllow; 0 warning(s)
   wslc: tier none; capabilities none; 0 warning(s)

Part 2. Will ProcessContainer take this request? (probe, Windows only)
3. Probe the host: tier base-container; deny paths yes; enumerate paths yes; IsolationSession yes
4. Probe a request that denies a folder: tier base-container, 0 warning(s)
5. Probe a request with a relative path: refused: filesystem.readonlyPaths contains an invalid path "workspace": expected a fully qualified Windows filesystem path; ProcessContainer does not resolve policy paths against process.cwd
6. Probe a request whose environment has no SystemRoot: tier base-container, 0 warning(s)
7. Run that request: policy_validation, change the policy
   The supplied `process.env` cannot launch a Windows process container because it is missing the required variable(s): SYSTEMROOT, LOCALAPPDATA. MXC uses your `process.env` (an environment of 1 variable(s)) verbatim when `process.inheritDefaultEnv` is false. Set `process.inheritDefaultEnv` to true to layer these entries on the default user environment. Alternatively, add the missing variable(s) to `process.env` — any value will do because the Windows requirement is presence-only — or omit `process.env` entirely to use the default user environment.

Part 3. Dry-run lifecycle requests (validate)
8. Validate a WSLc provision: passes, 0 warning(s)
9. Validate a WSLc provision that denies a folder inside a mounted one: policy_validation, change the policy
   WSLC: deniedPaths entry '.\workspace\secret' is nested under readwritePaths entry '.\workspace'. WSLC mounts host paths as flat volumes and has no overlay primitive to mask a subtree of a mounted path, so this deny cannot be enforced — the path would remain accessible through the parent mount. Remove the denied path, or stop mounting its parent.
10. Validate an IsolationSession provision: passes, 0 warning(s)
11. Validate starting a WSLc container that was never provisioned: passes, 0 warning(s)
12. Validate starting an ID with no backend prefix: malformed_id, check the container ID and its state
   sandboxId must carry a backend prefix: not-an-id
13. Validate starting an ID with an unknown prefix: malformed_id, check the container ID and its state
   sandboxId prefix 'abc' does not match a known state-aware backend

Part 4. When it fails anyway: who acts
14. An empty command: malformed_request, fix the code that builds the request
   container request command must be a non-empty string
15. A relative path in the policy: policy_validation, change the policy
   filesystem.readonlyPaths contains an invalid path "workspace": expected a fully qualified Windows filesystem path; ProcessContainer does not resolve policy paths against process.cwd
16. A backend from another OS: unsupported_containment, choose a backend that this host has
   Bubblewrap is only available on Linux
17. A granted folder that does not exist: ran, exit 0
18. A program that does not exist: backend_error, it failed while running; read the message
   CreateProcessW failed with error code 2 (0x00000002). (CreateProcessW(PROC_THREAD_ATTRIBUTE_SECURITY_ENVIRONMENT) failed: WIN32_ERROR(2) (working directory: C:\ (from drive-root fallback (no usable process.cwd or policy directory))))
19. Errors with operation, nativeCode or remediation: 0 of 8
```

The C# and Rust programs print the same in steps 4 to 7 and 15 to 18; the verify script compares them. The other steps differ by SDK, as the parts below show.

**Part 1. What this host can run.** Platform support says whether the SDK can launch containers on this host, and with which backends. The available backends say which backends the host has, with the tier, the capabilities and the warnings of each ([Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L48-L58)). Both answers are advisory: the host can change between the check and the launch. On Windows, the answer is read again on each call ([Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L94-L95)).

The answers depend on the SDK as well as on the host. On the same PC:

| SDK | Step 1: platform support | Step 2: available backends |
|---|---|---|
| TypeScript | `hyperlight`, `isolation_session`, `processcontainer`, `wslc` | The same four |
| C# | `isolation_session`, `processcontainer`, `wslc` | The same four as TypeScript |
| Rust | `processcontainer` | `processcontainer` |

- The C# SDK takes platform support from MXC's native engine, which on Windows lists only ProcessContainer, WSLc, IsolationSession and MicroVM ([.NET types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L966-L979), [platform.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/platform.rs#L82-L99)). The TypeScript SDK also lists Hyperlight, and Windows Sandbox when the host has it ([platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L285-L288), [platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L503-L505)). Both are experimental, and the available backends report them when the host has them. Not every backend in that list can be launched with a V1 request ([Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L53)).
- The Rust program lists only ProcessContainer, because the crate is built without the features that compile WSLc, IsolationSession and Hyperlight in ([Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L43-L57)). In Rust, the available backends are those of your build on this host.
- The capabilities say what a backend can enforce on this host. ProcessContainer reports, for example, `filesystemDeniedPaths` when it can enforce `deniedPaths`. On Linux, Bubblewrap reports `proxyEnforcement` when the host can enforce proxy-only egress ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1112-L1114)).

Check in the program that will launch the containers, with the SDK and the build that it uses. On Linux, all three programs print:

```text
1. Platform support: supported; backends bubblewrap
2. Available backends: 1
   bubblewrap: tier none; capabilities proxyEnforcement; 0 warning(s)
```

**Part 2. Will ProcessContainer take this request?** This part runs on Windows only. Without a request, `probe` describes the host (step 3): ProcessContainer runs at the tier `base-container`, it can deny paths and list folders, and the host has IsolationSession. The Rust program prints `IsolationSession no`, because a build without the IsolationSession backend reports it unavailable on every host ([availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L26-L27)).

With a request, `probe` evaluates it without creating a container. It reports a request that ProcessContainer cannot take in the `error` field of its result, without throwing (step 5). It took the deny of step 4, because this host supports deny paths; on a host without that support, a request with `deniedPaths` is refused before it runs ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L575-L577)). It refused the relative path of step 5 with the same message as the launch in step 15: ProcessContainer needs fully qualified paths and does not resolve them against the working directory ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L579-L585)).

`probe` does not check everything that the launch checks. It took a request whose environment has no `SYSTEMROOT` and no `LOCALAPPDATA` (step 6), and the launch refused the same request with `policy_validation` (step 7). The Node reference says so: "Launch still validates the environment, network policy, and required PSEC version" ([Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L145-L150)). Use `probe` to learn what ProcessContainer can enforce on this host, and still handle the errors of the launch.

Off Windows, the TypeScript SDK throws an `Error`, and the .NET SDK an `MxcException` with `unsupported_containment`. Both say "the request-aware probe is available only for Windows ProcessContainer" ([probe.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/probe.ts#L91-L95), [MxcContainer.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/MxcContainer.cs#L36-L46)). The Rust SDK has no `v1::probe` off Windows, so code that calls it does not compile there ([lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/lib.rs#L320-L327)); the Rust program has a second version of this part for other OSes.

**Part 3. Check lifecycle requests without running them.** The validate functions run the native dry run of a lifecycle operation. They check the request, the policy and the backend, and create nothing ([design: container lifecycle](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L322-L324)).

- A provision that WSLc can serve passes (step 8). A provision that denies a folder inside a folder that it mounts is refused with `policy_validation` (step 9): WSLc mounts host folders as flat volumes and cannot hide a part of one ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L752)). Validation catches a rule of the backend before anything exists.
- IsolationSession passes (step 10) with a network policy that allows all traffic, the only network policy that IsolationSession accepts ([IsolationSession design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-typescript.md?plain=1#L56)).
- Validation does not look the container up: validating the start of a WSLc container that was never provisioned passes (step 11). A validation result is not a promise: the reference says that it does not guarantee that a later operation will succeed on a changed host ([Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L57-L58)).
- An ID without a backend prefix gives `malformed_id` in every SDK (step 12), with a different message in each.
- For an unknown prefix (step 13), the TypeScript SDK gives `malformed_id`, and the C# and Rust SDKs give `unsupported_containment`, as MXC's design describes: the TypeScript SDK checks the prefix against its own list, and the others leave the ID to MXC's engine ([design: container lifecycle](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L925-L928)). A program that handles this error must accept either code.

The SDKs have no dry run for a one-shot request: the validate functions exist only for lifecycle operations, and a request has no `dryRun` option ([design: container lifecycle](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L322-L324)). For a one-shot request, `probe` is the closest check, on Windows only. The executors have `--dry-run`, which [the checks from the command line](#4-check-from-the-command-line) use.

In the Rust program, and on Linux in all three SDKs, steps 8 to 11 give `backend_unavailable`:

```text
8. Validate a WSLc provision: backend_unavailable, the host or this MXC build lacks something; no request change helps
   the WSLc backend is not available in this build (compiled without the `wslc` feature)
```

On Linux, WSLc and IsolationSession are backends of another OS, and the error contract gives `backend_unavailable` for a lifecycle operation on a backend of another OS ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L887)). For a backend that is not compiled into the build, the same table gives `unsupported_containment` ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L885)). A one-shot request does get that code, with "WSLC backend not compiled. Rebuild with --features wslc." ([run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L219-L220)), but the lifecycle functions returned `backend_unavailable` on Windows too ([state_aware.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/state_aware.rs#L37-L51)). That is why the programs say "the host or this MXC build". [10 Lifecycle and I/O](../../docs/en/architecture/10-lifecycle-and-io.md#errors) notes the difference.

**Part 4. When it fails anyway: who acts.** These steps run requests that no earlier check caught, or that a program might send without checking.

- Step 14, an empty command, is a mistake in the code that builds the request: `malformed_request`. Each SDK finds it in a different place. The TypeScript SDK checks the request itself ("container request command must be a non-empty string"), the C# SDK gets the error from MXC's parser, with the position in the JSON, and the Rust SDK says "script parameter is required".
- Step 15 has a policy that the backend cannot take: `policy_validation`. On Windows, the policy has a relative path. On Linux, it has a path with `..`, which Bubblewrap refuses: MXC mounts parent folders before their children, and a path with `..` could put a parent's grant after a child's restriction and hide it. MXC does not remove `..` itself, because symbolic links can change what it means ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L476-L481)).
- Step 16 names a backend of another OS: `unsupported_containment` ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L887)).
- Step 17 grants a folder that does not exist. ProcessContainer ran the command, with exit code 0. On Linux, Bubblewrap's checks skipped the missing folder ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L609-L617)), but `bwrap` could not mount it, and the run failed with `backend_error`. The message starts with what MXC tried after the sandbox had ended; the cause is at the end, after `bwrap:`.
- Step 18 runs a program that does not exist. On Windows, `CreateProcessW` fails with error 2, file not found, and MXC reports `backend_error`. The message names the working directory, `C:\`, from the fallback that [L200-01](../L200-01-filesystem-policy/README.md#part-2-the-working-directory) explains. On Linux, Bubblewrap runs the command through `sh -c` ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L262)), so the shell reports `not found`, and MXC reports a normal exit with code 127, not an error. A program must check the exit code as well as the error.
- Step 19: none of the errors had `operation`, `nativeCode` or `remediation`. MXC fills `operation` and `nativeCode` only when a platform call fails while it is in flight, today in IsolationSession and WSLc lifecycle operations. Treat all three as optional, and branch on `code` ([design: container lifecycle](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L679-L699)).

On Linux, steps 15 to 18 print:

```text
15. A path with ".." in the policy: policy_validation, change the policy
   Filesystem path './workspace/../workspace' (filesystem.readonlyPaths) contains a '..' segment; specify a fully resolved path without '..'.
16. A backend from another OS: unsupported_containment, choose a backend that this host has
   ProcessContainer (PSEC) is only available on Windows
17. A granted folder that does not exist: backend_error, it failed while running; read the message
   Bubblewrap: could not read the sandbox's capabilities from /proc/<pid>/status: No such file or directory (os error 2): bwrap: Can't find source path ./missing-folder: No such file or directory
18. A program that does not exist: ran, exit 127; stderr: sh: 1: ./missing-program: not found
```

`<pid>` is a process ID, which changes on every run.

### 4. Check from the command line

The executors check request files from the command line. `wxc-exec.exe` has `--dry-run`, which validates the request and exits without running it, and `--probe`, which prints the same JSON as `probe` and exits with 1 when ProcessContainer cannot enforce the request ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L68-L70), [main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L170-L173)). `lxc-exec` has `--dry-run` and `--available-backends` ([linux_executor_arguments.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L42-L48)). The request files are in [`configs/windows`](configs/windows) and [`configs/linux`](configs/linux).

On Windows, in PowerShell:

```powershell
wxc-exec.exe --dry-run configs\windows\env-without-systemroot.json; $LASTEXITCODE
wxc-exec.exe --probe configs\windows\env-without-systemroot.json | Out-Null; $LASTEXITCODE
wxc-exec.exe configs\windows\missing-program.json; $LASTEXITCODE
wxc-exec.exe configs\windows\workload-exit-1.json; $LASTEXITCODE
```

The exit codes, and the error codes of the envelopes, on the PC used for this guide:

| Request | `--dry-run` | `--probe` | Run |
|---|---|---|---|
| `echo.json` | 0: `Dry run completed. Result: validation passed` | 0 | — |
| `relative-path.json` | 1: `policy_validation` | 1: the reason in the `error` field | 1: `policy_validation` |
| `env-without-systemroot.json` | 1: `Result: validation failed: …`, and `policy_validation` | 0 | 1: `policy_validation` |
| `missing-program.json` | 0 | 0 | -1: `backend_error` |
| `workload-exit-1.json` | — | — | 1, without an envelope |
| `configs\linux\echo.json` | 1: `unsupported_containment` | — | — |

PowerShell shows the exit code -1 as `-1`; Node.js reads it as 4294967295. The run of `missing-program.json` wrote this envelope to stderr:

```text
{"error":{"code":"backend_error","extended_error":"CreateProcessW(PROC_THREAD_ATTRIBUTE_SECURITY_ENVIRONMENT) failed: WIN32_ERROR(2) (working directory: C:\\ (from drive-root fallback (no usable process.cwd or policy directory)))","message":"CreateProcessW failed with error code 2 (0x00000002)."}}
```

On Linux, in bash:

```bash
lxc-exec --available-backends
lxc-exec --dry-run configs/linux/dot-dot.json; echo $?
lxc-exec configs/linux/missing-program.json; echo $?
lxc-exec configs/linux/workload-exit-255.json; echo $?
(cd configs && lxc-exec linux/relative-path.json; echo $?)
```

| Request | `--dry-run` | Run |
|---|---|---|
| `echo.json` | 0: `validation passed` | — |
| `dot-dot.json` | 1: `Result: validation failed: …`, and `policy_validation` | 1: `policy_validation` |
| `relative-path.json`, from the lab's folder | 0 | 0, and `hi` |
| `relative-path.json`, from `configs` | 0, with a `WARNING` that `configs` does not exist | 255 (-1): `backend_error` |
| `missing-program.json` | 0 | 127, with `sh: 1: /tmp/mxc-lab-missing-program: not found` and without an envelope |
| `workload-exit-255.json` | — | 255, without an envelope |
| `configs/windows/echo.json` | 1: `unsupported_containment` | — |

What the tables show:

- **`--dry-run` checks more than `--probe`.** It caught the missing `SYSTEMROOT`, which `--probe` passed, as `probe` did in part 2. Neither caught a program that does not exist.
- **The exit codes collide.** An executor exits with 1 for a refused request and -1 for `backend_unavailable` and `backend_error`, but the exit code of the workload comes out the same way. `workload-exit-1.json` exits with 1, like `policy_validation`. On Linux, `workload-exit-255.json` exits with 255, as -1 does. Only the error envelope on stderr tells them apart, but the workload shares stderr and can print a line that looks like an envelope. MXC says to treat the envelope as a diagnostic, not as an authenticated result, and names the exit code and the response that a caller holds as authoritative ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L896-L899)). A program that must tell the two apart reliably can use an SDK, which returns MXC's errors as typed values, apart from the workload's output.
- **On Linux, a relative path is resolved from the folder where you run `lxc-exec`** ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L514-L519)). The same file worked from the lab's folder, and failed from `configs`, where it pointed to `configs/configs`. The dry run only warned ([config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1211-L1226)). Use absolute paths. On Windows, ProcessContainer refuses relative paths, as part 2 shows.
- **Read the result from the exit code and the envelope, not from where the log lines go.** On the PC used for this guide, the executors wrote their log lines to stdout when the dry run ran, and to stderr, before the envelope, when they refused the request before that ([12 Diagnostics and telemetry](../../docs/en/architecture/12-diagnostics-and-telemetry.md#the-error-envelope)).

A lifecycle request can be checked the same way, with `--operation`:

```powershell
wxc-exec.exe --operation provision --dry-run configs\windows\wslc-nested-deny.provision.json
```

It exited with 1 and wrote the envelope to stdout, where a lifecycle operation writes its response ([12 Diagnostics and telemetry](../../docs/en/architecture/12-diagnostics-and-telemetry.md#where-the-envelope-goes)):

```text
{"error":{"code":"policy_validation","message":"WSLC: deniedPaths entry 'C:\\mxc-lab\\workspace\\secret' is nested under readwritePaths entry 'C:\\mxc-lab\\workspace'. WSLC mounts host paths as flat volumes and has no overlay primitive to mask a subtree of a mounted path, so this deny cannot be enforced — the path would remain accessible through the parent mount. Remove the denied path, or stop mounting its parent."}}
```

Its stderr had two `WARNING` lines, because the folders do not exist on this PC.

`wxc-exec` has no `--available-backends`. Its `--probe` reports the same facts about the host under other names, from the same checks ([probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/probe.rs#L95-L104), [probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/probe.rs#L122-L133), [request_probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/request_probe.rs#L46-L61)):

| Field of `--probe` | In the available backends |
|---|---|
| `nativeCaptureAvailable` | The capability `captureDenials` |
| `baseContainerSupportsDenyPaths` | The capability `filesystemDeniedPaths` |
| `baseContainerSupportsEnumeratePaths` | The capability `filesystemEnumeratePaths` |
| `baseContainerSupportsIngressHostLoopbackAllow` | The capability `ingressHostLoopbackAllow` |
| `baseContainerSupportsIdentitylessLoopbackProxy` | The capability `identitylessLoopbackProxy` |
| `isolationSessionAvailable` | The backend `isolation_session` |
| `hyperlightAvailable` | The backend `hyperlight` |

## Expected output

| Step | Windows | Linux |
|---|---|---|
| 1 | Supported. TypeScript: `hyperlight`, `isolation_session`, `processcontainer`, `wslc`. C#: the same without `hyperlight`. Rust: `processcontainer` | Supported: `bubblewrap` |
| 2 | TypeScript and C#: four backends. Rust: `processcontainer`. ProcessContainer has the tier `base-container` | `bubblewrap`, with `proxyEnforcement` |
| 3 | `tier base-container`. Rust: `IsolationSession no` | Not on this OS |
| 4 | `tier base-container` | Skipped |
| 5 | Refused: the path is not fully qualified | Skipped |
| 6 | `tier base-container` | Skipped |
| 7 | `policy_validation`: `SYSTEMROOT` and `LOCALAPPDATA` are missing | Skipped |
| 8 | Passes. Rust: `backend_unavailable` | `backend_unavailable` |
| 9 | `policy_validation`: a deny nested under a mounted folder. Rust: `backend_unavailable` | `backend_unavailable` |
| 10 | Passes. Rust: `backend_unavailable` | `backend_unavailable` |
| 11 | Passes. Rust: `backend_unavailable` | `backend_unavailable` |
| 12 | `malformed_id` | `malformed_id` |
| 13 | TypeScript: `malformed_id`. C# and Rust: `unsupported_containment` | The same |
| 14 | `malformed_request` | `malformed_request` |
| 15 | `policy_validation`: a relative path | `policy_validation`: a path with `..` |
| 16 | `unsupported_containment`: Bubblewrap is only on Linux | `unsupported_containment`: ProcessContainer is only on Windows |
| 17 | Ran, exit 0 | `backend_error`: `bwrap` cannot find the folder |
| 18 | `backend_error`: `CreateProcessW` error 2 | Ran, exit 127 |
| 19 | `0 of 8`. Rust: `0 of 11` | `0 of 10` |

On a host without WSLc or IsolationSession, steps 8 to 11 give other results, and on a host without deny paths, so does step 4.

## Checkpoints

- Works: the discovery functions answer on both OSes and in all three SDKs, and the lists of steps 1 and 2 agree on the backends that V1 requests can launch. Requests that ProcessContainer, WSLc or IsolationSession can serve pass `probe` or validation (steps 4, 6, 8, 10 and 11).
- Refused for the right reason, before anything runs: `probe` refuses a relative path on Windows (step 5), validation refuses a deny that WSLc cannot enforce (step 9) and IDs that it cannot use (steps 12 and 13), and the launch refuses the rest with the code of the side that must act (steps 7 and 14 to 16).
- Not caught before the run: an environment without `SYSTEMROOT` passes `probe` (step 6), and a missing folder or program shows only when the command runs (steps 17 and 18).
- From the command line: `--dry-run` catches the missing `SYSTEMROOT` and `--probe` does not, and the exit code alone cannot tell a refused request from a workload that exits with the same code.

### Check them automatically

[`verify.mjs`](verify.mjs) builds and runs the program in each language and checks every step, including the code and the message of each error. It compares the languages in the steps where the SDKs behave the same, and, when it finds the executor, makes the checks from the command line:

```bash
node verify.mjs
```

| Option | What it does |
|---|---|
| `--lang node,dotnet,rust` | The languages to run. All three by default. A language whose tools are missing is skipped, with the reason |
| `--rust-exe <path>` | Runs a Rust program that is already built, instead of building it with `cargo` |

For the checks from the command line, set `MXC_EXECUTOR` to the full path of `wxc-exec.exe` or `lxc-exec`, or add its folder to `PATH`. Without it, those checks are skipped. The checks allow for the host in three places. On a host without WSLc or IsolationSession, the script notes steps 8 to 11 instead of checking them, and on a host without deny paths, it notes step 4. The experimental backends may appear in only one of the lists of steps 1 and 2.

The output on the PC used for this guide:

```text
L200-05 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: the program runs to the end — exit 0, 19 steps
PASS  TypeScript: part 1: platform support and the available backends agree — backends hyperlight, isolation_session, processcontainer, wslc
PASS  TypeScript: part 2: probe refuses a relative path, but not an environment without SystemRoot — host: tier base-container; deny paths yes; enumerate paths yes; IsolationSession yes; the request without SystemRoot passed probe (tier base-container, 0 warning(s)) and was refused at launch: policy_validation
PASS  TypeScript: part 3: validate checks lifecycle requests without creating anything — WSLc: a nested deny is refused (policy_validation), an ID that was never provisioned passes; IsolationSession passes; an ID with no prefix: malformed_id; an unknown prefix: malformed_id
PASS  TypeScript: part 4: each error names who acts — a missing folder: ran; a missing program: backend_error; none of the 8 errors had operation, nativeCode or remediation
PASS  C#: install or build the program — dotnet.exe
PASS  C#: the program runs to the end — exit 0, 19 steps
PASS  C#: part 1: platform support and the available backends agree — backends isolation_session, processcontainer, wslc; also in the available backends: hyperlight
PASS  C#: part 2: probe refuses a relative path, but not an environment without SystemRoot — host: tier base-container; deny paths yes; enumerate paths yes; IsolationSession yes; the request without SystemRoot passed probe (tier base-container, 0 warning(s)) and was refused at launch: policy_validation
PASS  C#: part 3: validate checks lifecycle requests without creating anything — WSLc: a nested deny is refused (policy_validation), an ID that was never provisioned passes; IsolationSession passes; an ID with no prefix: malformed_id; an unknown prefix: unsupported_containment
PASS  C#: part 4: each error names who acts — a missing folder: ran; a missing program: backend_error; none of the 8 errors had operation, nativeCode or remediation
PASS  Rust: install or build the program — l200-05-pre-run-checks.exe
PASS  Rust: the program runs to the end — exit 0, 19 steps
PASS  Rust: part 1: platform support and the available backends agree — backends processcontainer
PASS  Rust: part 2: probe refuses a relative path, but not an environment without SystemRoot — host: tier base-container; deny paths yes; enumerate paths yes; IsolationSession no; the request without SystemRoot passed probe (tier base-container, 0 warning(s)) and was refused at launch: policy_validation
PASS  Rust: part 3: validate checks lifecycle requests without creating anything — WSLc: backend_unavailable (not in this build); IsolationSession: backend_unavailable (not in this build); an ID with no prefix: malformed_id; an unknown prefix: unsupported_containment
PASS  Rust: part 4: each error names who acts — a missing folder: ran; a missing program: backend_error; none of the 11 errors had operation, nativeCode or remediation
PASS  All programs print the same output in steps 4, 5, 6, 7, 15, 16, 17, 18 — TypeScript, C#, Rust
PASS  wxc-exec: --dry-run and --probe pass a request that can run — --dry-run: exit 0; --probe: exit 0, tier base-container
PASS  wxc-exec: a relative path is refused by --dry-run, --probe and the launch — exit 1 each time: policy_validation, and an "error" field from --probe
PASS  wxc-exec: an environment without SystemRoot passes --probe, but not --dry-run or the launch — --probe: exit 0; --dry-run and the launch: exit 1, policy_validation
PASS  wxc-exec: a missing program passes every check and fails at launch with exit -1 — --dry-run and --probe: exit 0; the launch: exit 4294967295 (-1), backend_error
PASS  wxc-exec: a workload that exits 1 gives the same exit code as policy_validation — exit 1 and no error envelope: only the envelope tells the two apart
PASS  wxc-exec: --dry-run refuses a backend from another OS — exit 1, unsupported_containment
PASS  wxc-exec: --operation provision --dry-run checks a lifecycle request — exit 1, {"error":{"code":"policy_validation",…}} on stdout

26 passed, 0 failed, 0 skipped
```

On Linux, part 2 checks that `probe` is for Windows only, part 3 expects `backend_unavailable` for WSLc and IsolationSession in all three SDKs, and the checks from the command line use `lxc-exec`. All 26 checks passed there too.

## Clean up

Each program creates a `workspace` folder in its own folder. To remove those folders, the installed packages and the build output, run this in the lab's folder.

PowerShell:

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, node\node_modules, dotnet\workspace, dotnet\bin, dotnet\obj, rust\workspace, rust\target
```

bash:

```bash
rm -rf node/workspace node/node_modules dotnet/workspace dotnet/bin dotnet/obj rust/workspace rust/target
```

## What you learned

- Platform support and the available backends describe the SDK and its build on this host, not the host alone: on the same PC, the platform support of the three SDKs listed four, three and one backends. Check them in the program that will launch the containers.
- `probe` tells you whether ProcessContainer can enforce a request on this host, on Windows only. It does not check the environment, so the launch can still refuse a request that `probe` passed.
- The validate functions check lifecycle requests without creating anything, and catch rules of the backend, such as WSLc's nested deny. The SDKs have no dry run for a one-shot request; the executors have `--dry-run`.
- Each error code says who acts: the code that builds the request (`malformed_request`), the policy (`policy_validation`), the choice of backend (`unsupported_containment`), or the host or the build (`backend_unavailable`). `backend_error` happened while it ran.
- A missing folder or program shows only when the command runs, and the backends report it differently: an error on one, a normal exit code on the other.
- The exit codes of the executors collide with the exit codes of the workload. Use the error envelope as a diagnostic, and an SDK when your program must tell them apart.
- On Linux, relative policy paths depend on the folder you run from. Use absolute paths.

## Next lab

- [L300-01](../L300-01-learning-mode/README.md): Learning Mode, to find the least privilege that a workload needs.
- [L300-02](../L300-02-isolation-session/README.md) and [L300-03](../L300-03-wslc/README.md): provision, start and stop containers that keep their state, with the lifecycle requests that this lab validated.
- [L300-05](../L300-05-policy-tests/README.md): one policy on every OS, with checks like these in CI.

## Verification record

| Item | Value |
|---|---|
| Date | 2026-12-23 |
| Windows | Windows 11 Enterprise 26H2, build 26300.10191, x64. Node.js 24.24.0. .NET SDK 9.0.321; the program ran on .NET 8.0.34. `wxc-exec.exe` 1.3.0+6ed7dd96 from the release zip |
| Rust on Windows | Built on GitHub Actions (`windows-latest`, image `windows-2025-vs2026` version 20261213.340.1, Rust 1.100.1, `x86_64-pc-windows-msvc`) and run on the PC above with `verify.mjs --rust-exe`. Not built on that PC |
| Linux | Ubuntu 24.04.1 on WSL2, kernel 6.18.64.2-microsoft-standard-WSL2, bwrap 0.9.0. Node.js 24.13.1 with npm 11.8.0, .NET SDK 10.0.107, Rust 1.100.1. `lxc-exec` from the v1.3.0 release zip |
| CI | The lab's workflow, run 51922660727, on 2026-12-26. `ubuntu-24.04` (image 20261129.29.1, kernel 7.0.0-1018-aws, x64, Node.js 24.22.3, .NET SDK 11.0.100) and `ubuntu-24.04-arm` (image 20261213.212.1, kernel 7.0.0-1020-azure, AArch64, Node.js 24.24.0, .NET SDK 11.0.101), both with bwrap 0.9.0, slirp4netns 1.2.1, curl 8.5.0 and Rust 1.100.1. The verify script ran `lxc-exec` from the lab's npm package (`@microsoft/mxc-sdk`, `bin/x64` and `bin/arm64`) |
| SDKs | `@microsoft/mxc-sdk` 1.3.0, `Microsoft.Mxc.Sdk` 1.3.0, `mxc-sdk` 1.3.0 with its default features |
| Verify script | Windows: 26 passed. Linux: 26 passed. CI: 26 passed on each Ubuntu runner |
| Changed programs and requests | Through the verify script, with TypeScript: ten changes, each caught by the check meant for it. On Windows: the request of steps 6 and 7 with `SYSTEMROOT` and `LOCALAPPDATA` (part 2 failed), a fully qualified path in step 15 (part 4), the backend of this OS in step 16 (part 4), no deny in step 9 (part 3), a fully qualified path in `relative-path.json` and both variables in `env-without-systemroot.json` (one `wxc-exec` check each). On Linux: no `..` in step 15 (part 4), the backend of this OS in step 16 (part 4), no `..` in `dot-dot.json` and `exit 0` in `workload-exit-255.json` (one `lxc-exec` check each) |
| Load | The CPU of the PC was at 96–99% during the Windows verify run, from other work on the PC. No check depends on timing |
| Not verified | A Windows host without WSLc, IsolationSession or deny paths (the branches that the verify script notes); a host with Windows Sandbox or MicroVM (the experimental backends in steps 1 and 2); LXC; macOS; the Rust program with the `wslc` and `isolation_session` features; Windows on ARM64, and Windows builds other than 26300 |
