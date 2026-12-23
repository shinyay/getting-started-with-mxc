# Lifecycle and I/O

English | [日本語](../../ja/architecture/10-lifecycle-and-io.md)

> **Level:** L300–L400 · **Reading time:** about 25 minutes · **Based on:** MXC v1.3.0

This page explains how MXC provisions, starts, runs, stops and removes a container across several calls, how `wxc-exec` carries a lifecycle phase, and how a workload's input and output are wired: captured, streamed, through a PTY (pseudo-terminal), inherited or merged. It is for readers who already know the two lifecycles and the I/O modes from [02 Core concepts](../02-core-concepts.md#lifecycles-one-shot-and-stateful). The real lifecycle runs are in [05 IsolationSession](05-isolationsession.md) and [06 WSLc](06-wslc.md); this page refers to them instead of repeating them.

## One-shot and lifecycle

A one-shot request creates a container, runs one command and removes the container in a single call. A lifecycle splits that into five calls, each a separate phase ([lifecycle design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L129-L144)):

| Phase | From | To | What it guarantees |
|---|---|---|---|
| `provision` | not provisioned | provisioned | Allocates the container and returns its ID |
| `start` | provisioned | running | The container can host workloads |
| `exec` | running | running | Runs one workload; can be called any number of times |
| `stop` | running | provisioned | The container stops running, but the provisioned resource remains |
| `deprovision` | provisioned | not provisioned | Releases the resource; the ID no longer routes anywhere |

That design document is marked "Detailed design proposal. Compiled 2026-04-28" ([status](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L8)). The user-facing guide describes the same model in the shipped SDKs: an opaque `ContainerId`, and separate calls to start, run, stop and remove ([container lifecycle](https://github.com/microsoft/mxc/blob/v1.3.0/docs/container-lifecycle.md?plain=1#L57-L69)).

```mermaid
stateDiagram-v2
    [*] --> Provisioned: provision (returns the container ID)
    Provisioned --> Running: start
    Running --> Running: exec (repeatable)
    Running --> Provisioned: stop
    Provisioned --> [*]: deprovision (the ID becomes invalid)
```

A backend whose platform has nothing to do for `provision`, `start`, `stop` or `deprovision` can leave those phases as no-ops; `exec` is always required ([lifecycle design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L146-L153)). A backend that supports only one-shot runs answers lifecycle calls with `unsupported_phase` ([lifecycle design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L155-L163)).

### The caller owns the ID

MXC keeps no state between calls. The caller stores the container ID and passes it back in every later phase ([lifecycle design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L59-L63)). An ID that still parses but names a resource the backend no longer knows is reported as `stale_id` ([lifecycle design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L232-L242)). If a call fails, the design states which state the container is left in for each phase, and how to recover when the process dies in the middle of a call ([after a failure](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L1942-L1950), [recovery](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L1957-L1973)). So a caller that loses the ID can leak a container: always deprovision, even after a failure.

MXC enforces no timeout for the container as a whole: tracking elapsed time across calls would need state, so each backend applies its own timeout semantics through its underlying APIs ([lifecycle design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L2063-L2065)). Each `exec` carries its own `process.timeout`, which bounds only that workload ([lifecycle design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L901-L902)).

<!-- figure:A10 -->
![Figure A10: A lifecycle splits a run into five phases; the caller holds the ID between them](../../../assets/figures/en/lifecycle-phases.svg)

<details>
<summary>Description of Figure A10</summary>

The five lifecycle phases, shown as lanes for the states and calls in order. The lanes are, from the top, Running (can host workloads), Provisioned (the resource exists) and Not provisioned (the ID routes nowhere). Each call's circle sits in the lane of the state after the call, and arrows join them in order. Call 1, provision, leaves the container provisioned and returns the ID. Call 2, start, makes it running. Calls 3 and 4, exec and exec once more, keep it running; exec can be called any number of times. Call 5, stop, returns it to provisioned, and the resource stays. Call 6, deprovision, leaves it not provisioned, and the ID becomes invalid. A red band says that only some backends have a lifecycle: in the V1 SDKs, IsolationSession and WSLc. On this PC, provision on ProcessContainer got malformed\_request with exit code 1 (2026-12-22). The highlighted band at the bottom says that the caller keeps the state: MXC keeps nothing between calls, so store the container ID, pass it every time, and always deprovision, even after a failure.

</details>
<!-- /figure:A10 -->

### Which backends support a lifecycle

The answer depends on where you look:

| Source | Backends with lifecycle phases |
|---|---|
| V1 SDKs (`provision`) | IsolationSession and WSLc ([lifecycle design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L296-L299)) |
| `schema.md` | `isolation_session`, `windows_sandbox` and `wslc`; Windows Sandbox needs experimental authorization, IsolationSession does not ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L791-L793)) |
| Development schema 1.1.0-alpha | `windows_sandbox`, `isolation_session`, `microvm`, `wslc` and `w365_agents` ([dev schema](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/dev/mxc-config.schema.1.1.0-alpha.json#L201-L286)) |
| Engine dispatch | The same five. The parser refuses any other containment in a `provision` request as `malformed_request` before dispatch ([config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L224-L234), [containment.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/dev/state_aware/provision/containment.rs#L6-L41)); a backend that reaches dispatch without a lifecycle implementation gets `unsupported_phase` ([state_aware.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/state_aware.rs#L101-L163)) |
| Typed SDK path in the engine | WindowsSandbox, IsolationSession and WSLc only ([state_aware.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/state_aware.rs#L345-L351)) |

`schema.md` does not list MicroVM or Windows 365 for Agents, although the development schema and the engine handle them, and the v1.1.0 release added lifecycle operations to MicroVM ([v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0)). Those backends need the development contract and explicit authorization ([02 Core concepts](../02-core-concepts.md#experimental-backends-and-authorization)); see [09 Experimental backends](09-experimental-backends.md). Only WSLc also has session phases, `provision-session` and `deprovision-session`, because no other backend owns a session that containers join ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L776-L789)).

## How the executor carries a phase

A creation request has no `phase`, `sandboxId` or `sessionId`. For an executor lifecycle call you give the phase with `--operation` and the target with `--container-id` or `--session-id`, and the executor inserts them before it uses the same contract parser ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L48-L55)). The design shows the command lines ([lifecycle design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L500-L508)):

```text
wxc-exec.exe policy.json --operation provision-session
wxc-exec.exe policy.json --operation provision
wxc-exec.exe policy.json --operation start --container-id iso:abc
wxc-exec.exe policy.json --operation exec --container-id iso:abc -- command arg
wxc-exec.exe policy.json --operation stop --container-id iso:abc
wxc-exec.exe policy.json --operation deprovision --container-id iso:abc
wxc-exec.exe policy.json --operation deprovision-session --session-id wslcsess:0123456789abcdef0123456789abcdef
```

The rules around this transport:

- `--container-id` is required for `start`, `exec`, `stop` and `deprovision`, and not accepted for `provision` ([lifecycle design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L252-L257)).
- Provision and session requests still name `containment`; the other phases route by the prefix of the container ID ([lifecycle design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L513-L516)).
- `phase`, `sandboxId` or `sessionId` inside the JSON is rejected instead of overriding the command line. A unit test checks this ([config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L5188-L5204)).
- `--operation` cannot be combined with setup modes, probing, force-reclaim or the audit modes ([lifecycle design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L518-L522)).
- A file you keep for `--operation start` is checked by this guide's CI with the marker `<!-- mxc-config: phase=start -->`, as described in CONTRIBUTING.

### Errors

Lifecycle failures use a closed set of 12 codes ([error codes](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L922-L935)):

| Code | Typical cause |
|---|---|
| `malformed_request` | Malformed JSON, a missing or unknown field, a field that does not belong to the phase |
| `unsupported_containment` | The backend named by `containment` or by the ID prefix is not in this build |
| `unsupported_phase` | A lifecycle call to a one-shot-only backend, or the reverse |
| `backend_unavailable` | The runtime is missing or stopped, or an experimental backend was not authorized |
| `malformed_id`, `stale_id` | The ID does not parse, or names a resource that no longer exists |
| `not_provisioned`, `not_started`, `already_started`, `already_stopped` | The phase does not fit the current state |
| `policy_validation` | A structurally valid request breaks a backend rule |
| `backend_error` | Anything else; `details` carries the specifics |

One case does not follow this table in v1.3.0. In a build without the `wslc` or `isolation_session` feature, every lifecycle operation on that backend, validation included, returns `backend_unavailable`, while a one-shot request gets `unsupported_containment` ([state_aware.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/state_aware.rs#L155-L160), [run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L219-L220)). On Linux, the same `backend_unavailable` is what the error contract gives for a lifecycle operation on a backend of another OS ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L887)). [L200-05](../../../workshops/L200-05-pre-run-checks/README.md) shows the lifecycle case on Windows and on Linux.

The executor's exit code follows the code: a refused request exits `1`, and an unavailable host or a runtime fault exits `-1` ([lifecycle design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L671-L677)).

### A lifecycle phase on ProcessContainer

ProcessContainer has no lifecycle. These runs show how `wxc-exec` refuses one; no container was created. In the outputs on this page, the last line (`exit code N`) is the executor's exit code, added for reading.

The requests on this page write the lab folder, which was under the user profile, as `%USERPROFILE%\mxc-lab\work`. Write the full path when you run them, because MXC does not expand environment variables in these paths. On 2026-12-22, `%USERPROFILE%\mxc-lab\work` in `readonlyPaths` got `policy_validation` ("expected a fully qualified Windows filesystem path"). As a `cwd` it did not fail: the child started in `C:\WINDOWS\System32`, as with a relative `cwd` ([03 Policy model](03-policy-model.md#process-settings-that-affect-containment)).

The one-shot request used for `provision`:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "cmd.exe /d /c echo hello",
    "timeout": 10000,
    "cwd": "%USERPROFILE%\\mxc-lab\\work"
  }
}
```

```text
> wxc-exec.exe start.json --operation provision
{"error":{"code":"malformed_request","message":"Unsupported containment for provision phase"}}
exit code 1

> wxc-exec.exe start.json --operation start --container-id abc
{"error":{"code":"malformed_request","message":"Invalid start request: Invalid configuration at `process`: unknown field `process`, expected one of `$schema`, `_comment`, `version`, `phase`, `sandboxId`, `telemetry` at line 2 column 11"}}
exit code 1
```

A `start` request may contain only `version` and a few metadata fields. With a minimal body, `{ "version": "1.0.0" }`, the ID is checked next:

```text
> wxc-exec.exe phase-min.json --operation start --container-id abc
{"error":{"code":"malformed_id","message":"sandbox_id \"abc\" is missing the `<prefix>:...` form"}}
exit code 1

> wxc-exec.exe phase-min.json --operation start --container-id processcontainer:abc
{"error":{"code":"unsupported_containment","message":"no state-aware backend registered for prefix \"processcontainer\""}}
exit code 1
```

So `provision` for ProcessContainer is refused as `malformed_request`, not as the `unsupported_phase` the design describes for one-shot-only backends: the provision contract accepts only the five lifecycle containments, so the parser refuses the request before it reaches a backend (see the table above). An ID prefix that no lifecycle backend owns is `unsupported_containment`. Both exit `1`, as the design says for refused requests.

## Input and output

The SDKs offer the same launch modes under different names ([Rust API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L14-L22), [Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L12-L17), [.NET API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L16-L18)):

| Mode | What the caller gets | Notes |
|---|---|---|
| Run (captured output) | stdout, stderr and the exit code after the workload ends | The workload gets end-of-file on stdin |
| Spawn (streaming output) | Live pipes and a process handle with wait, kill and dispose | Writable stdin. The references name WSLc; L200-04 found it writable on ProcessContainer and Bubblewrap too |
| PTY | A pseudo-terminal | Backend-specific; see below |
| Inherited stdio | The workload uses the caller's own console handles | Added in v1.1.0 |
| Merged pipes | stdout and stderr on one pipe, in write order | ProcessContainer only; added in v1.2.0 |

Details by mode:

- **Captured output.** Captured execution gives the workload end-of-file on stdin, while live processes own wait, kill and dispose ([lifecycle design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L325-L329)).
- **Streaming.** IsolationSession and WSLc provide stdin, stdout and stderr for live piped execution (same source). The API references describe a writable stdin for `spawn` on WSLc ([Rust API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L255-L259)); in .NET you dispose stdin to send end-of-file ([.NET API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L144-L145)). In [L200-04](../../../workshops/L200-04-ways-to-run/README.md), stdin was also writable on ProcessContainer and Bubblewrap, in all three SDKs. Take the output streams before you wait: waiting drains and discards the streams that nobody took ([Node SDK README](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/README.md?plain=1#L105-L107)). In L200-04, a stream taken after the wait made the Node and .NET SDKs throw, while Rust's `take_stdout()` returned `None` without an error. Killing a WSLc process deletes its container about a minute later ([Rust API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L266-L272)).
- **PTY.** A create-and-run PTY works on IsolationSession, Bubblewrap, LXC and Seatbelt; a PTY in an existing container works only on IsolationSession ([Rust API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L24-L30)). Inside the engine, lifecycle PTY exec is wired for Windows 365 for Agents and IsolationSession ([state_aware.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/state_aware.rs#L460-L499)), and a one-shot PTY on a backend other than the four above, ProcessContainer included, fails with `unsupported_containment` ([dispatch.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/dispatch.rs#L133-L146)). The Node SDK can still open a ProcessContainer PTY on Windows, by running `wxc-exec` under `node-pty`, but only when the request names `processcontainer` ([container.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/container.ts#L463-L467)); L200-04 shows both. Since v1.3.0 the request reaches `wxc-exec` through the `MXC_CONFIG_BASE64` environment variable (`--config-env`), not on its command line ([Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L38-L42), [main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L51-L52), [v1.3.0](https://github.com/microsoft/mxc/releases/tag/v1.3.0)).
- **Inherited stdio.** Supported on ProcessContainer, Bubblewrap and Seatbelt ([Rust API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L36-L42), [v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0)).
- **Merged pipes.** `MergedPipes` puts both streams on one pipe; in Rust `take_stderr()` returns `None`, and other backends get `UnsupportedContainment` ([Rust API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L44-L48)). .NET has it as `SpawnStdio.MergedPipes` ([.NET API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L36-L39)); the Node V1 SDK does not, because its `SpawnStdio` is only `'pipes' | 'inherit'` ([Node types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L856-L864), [Rust types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L807-L817), [v1.2.0](https://github.com/microsoft/mxc/releases/tag/v1.2.0)).

### stdin through `wxc-exec`

The end-of-file rule above is for SDK capture. `wxc-exec` itself forwards its own standard handles to the workload; its debug log says `STDIO mode: passthrough (forwarding parent handles to child)`. With this request, `sort` reads whatever the executor's stdin gives it:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "cmd.exe /d /c sort & echo sort reached end of input",
    "timeout": 10000,
    "cwd": "%USERPROFILE%\\mxc-lab\\work"
  },
  "filesystem": {
    "readonlyPaths": ["%USERPROFILE%\\mxc-lab\\work"]
  }
}
```

```text
> wxc-exec.exe stdin.json < nul
sort reached end of input
exit code 0

> "banana`napple" | wxc-exec.exe stdin.json
apple
banana
sort reached end of input
exit code 0
```

The `cwd` is also in `readonlyPaths`; without that grant, `cmd.exe` prints `The current directory is invalid.` because the container cannot open its own working folder.

## Timeouts and termination

`process.timeout` is in milliseconds; for ProcessContainer it bounds the wait for the command, not the teardown after it ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L498-L504)). The ProcessContainer termination page gives the details ([process termination](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/process-termination.md?plain=1#L9-L35)):

- In the native runner, `0` and `4294967295` both mean no deadline.
- A timeout produces `script timed out after <ms>ms`, which does not by itself mean that the process tree has exited.
- MXC then calls `TerminateJobObject` and polls the job for up to 5 seconds per call. If processes remain, it writes `sandbox job did not fully drain within the teardown window (continuing)` to its own stderr.

How each SDK reports a timeout:

| SDK and path | Report |
|---|---|
| Rust `wait` | `WaitResult::TimedOut` instead of `Exited(code)` ([Rust types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L925-L933)) |
| Node `runInContainer` | `timedOut: true` and the partial text ([Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L35-L36)) |
| Node ProcessContainer PTY | `timeoutMs` reaches `wxc-exec`, but `wait().timedOut` is `false` either way ([Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L38-L40)) |
| .NET captured execution | `TimedOut = true` and the text collected so far ([.NET API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L41-L42)) |
| .NET live process | The deadline is checked only while `Wait` or `WaitAsync` runs ([process termination](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/process-termination.md?plain=1#L19)) |

The design says a timeout is not a typed error and "surface[s] as sentinel exit codes" ([lifecycle design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L956-L958)). Through `wxc-exec` v1.3.0, a busy loop with `"timeout": 1000` ended like this, after about 2.5–3.8 seconds in two runs:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "cwd": "%USERPROFILE%\\mxc-lab\\work",
    "commandLine": "cmd.exe /d /c echo started & for /l %i in (1,1,100000000) do @rem",
    "timeout": 1000
  },
  "filesystem": {
    "readonlyPaths": ["%USERPROFILE%\\mxc-lab\\work"]
  }
}
```

```text
> wxc-exec.exe timeout.json
started

{"error":{"code":"backend_error","message":"script timed out after 1000ms: script timed out after 1000ms"}}
exit code -1
```

The executor reports the timeout as a `backend_error` envelope on stderr with exit code `-1`, the runtime-fault exit code. The message repeats itself. The output written before the deadline (`started`) still reaches stdout.

## What was verified

| What | Environment | Result |
|---|---|---|
| `--operation provision` and `--operation start` against ProcessContainer | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | Verified on 2026-12-22: `malformed_request`, `malformed_id` and `unsupported_containment`, all exit `1`, as shown |
| stdin through `wxc-exec` (`sort` with `< nul` and with piped text) | The same | Verified on 2026-12-22: the executor passes its stdin through |
| A busy loop that exceeds `"timeout": 1000` | The same | Verified on 2026-12-22 (two runs): `backend_error` envelope, exit `-1` |
| `%USERPROFILE%\mxc-lab\work` in `readonlyPaths` and as `cwd` | The same | Verified on 2026-12-22: not expanded; `policy_validation` (exit `1`) in `readonlyPaths`, and as `cwd` the child started in `C:\WINDOWS\System32` (exit `0`) |
| Lifecycle phases on IsolationSession and WSLc | — | Not run for this page; see [05 IsolationSession](05-isolationsession.md) and [06 WSLc](06-wslc.md) |
| SDK run, spawn, PTY, inherited stdio, merged pipes and timeouts | ProcessContainer on the PC above, and Bubblewrap on WSL2 (Ubuntu 24.04.1), with the TypeScript, C# and Rust SDKs 1.3.0 | Verified on 2026-12-23 in [L200-04](../../../workshops/L200-04-ways-to-run/README.md#verification-record). Not run on LXC, IsolationSession, WSLc or Seatbelt |

## Summary

| Topic | Remember |
|---|---|
| Phases | `provision`, `start`, `exec` (repeatable), `stop` (leaves it provisioned), `deprovision` |
| State | MXC keeps none between calls; the caller stores the ID and always deprovisions |
| Backends | V1 SDKs: IsolationSession and WSLc; development contract adds Windows Sandbox, MicroVM and Windows 365 for Agents |
| Executor | `--operation` with `--container-id` or `--session-id`; routing fields in the JSON are rejected |
| Errors | 12 codes; a refused request exits `1`, a runtime fault `-1` |
| I/O | Captured (stdin at end-of-file), streaming, PTY, inherited, merged (ProcessContainer, not Node) |
| Timeouts | Reported differently by each SDK; `wxc-exec` prints `backend_error` and exits `-1` |

## Next steps

- [05 IsolationSession](05-isolationsession.md): a full lifecycle on a real host
- [06 WSLc](06-wslc.md): sessions, streaming stdin and lifecycle on WSLc
- [11 Learning Mode internals](11-learning-mode-internals.md): what a one-shot ProcessContainer run can record about denied access
