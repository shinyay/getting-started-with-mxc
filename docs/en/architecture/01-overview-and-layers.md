# Overview and layers

English | [日本語](../../ja/architecture/01-overview-and-layers.md)

> **Level:** L300–L400 · **Reading time:** about 20 minutes · **Based on:** MXC v1.3.0

This page is the entry point to the architecture section. It shows how the MXC source is organized into crates, executors and SDKs, and how one request travels from JSON to a contained process. It assumes you know the four layers from [02 Core concepts](../02-core-concepts.md#four-layers) and have run a request as in [05 Setting up MXC](../05-setup.md). Each section names the function that does the work, with a link to the line in the v1.3.0 source.

The architecture documents:

- [01 Overview and layers](01-overview-and-layers.md): this page.
- [02 Contracts and schemas](02-contracts-and-schemas.md): the request JSON and how contracts are versioned.
- [03 Policy model](03-policy-model.md): filesystem, network and UI policy, and how each backend enforces it.
- [04 ProcessContainer](04-processcontainer.md): Windows process isolation with BaseContainer.
- [05 IsolationSession](05-isolationsession.md): running workloads in Windows isolation sessions.
- [06 WSLc](06-wslc.md): Linux containers on Windows through WSL.
- [07 Linux backends](07-linux-backends.md): Bubblewrap and LXC.
- [08 macOS backend](08-macos-backend.md): Seatbelt sandbox profiles on macOS, and Learning Mode on Seatbelt.
- [09 Experimental backends](09-experimental-backends.md): MicroVM (NVX), Windows Sandbox, Hyperlight, Windows 365 for Agents and Nanvix, and what "experimental" means in the code.
- [10 Lifecycle and I/O](10-lifecycle-and-io.md): container lifecycles across calls, and how a workload's input and output are wired.
- [11 Learning Mode internals](11-learning-mode-internals.md): how denied access is recorded and turned into an adjusted policy.
- [12 Diagnostics and telemetry](12-diagnostics-and-telemetry.md): JSON errors and warnings, `--debug` output, audit records and Windows telemetry.
- [13 Walking through the source](13-walking-through-the-source.md): a map of the source tree, and how MXC is built and tested.

## Repository layout

MXC is one Rust workspace, plus TypeScript and C# SDKs that wrap the Rust code ([repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L5-L24)). The workspace members are listed in [src/Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/Cargo.toml#L1-L16):

| Path | What it is |
|---|---|
| `src/mxc-sdk` | The `mxc-sdk` crate: the public Rust SDK, and also the shared core, the engine and every backend |
| `src/ffi/mxc_ffi` | `mxc_ffi`, the C ABI that the Node and .NET SDKs load |
| `src/tools/wxc`, `src/tools/lxc`, `src/tools/mxc_darwin` | The executors `wxc-exec` (Windows), `lxc-exec` (Linux) and `mxc-exec-mac` (macOS) |
| `src/tools/*` (others) | Helpers such as `mxc_schema_gen`, `wslc_gateway` and `mxc_diagnostic_console` |
| `src/testing/*` | Test drivers and proxies used by the end-to-end tests |
| `sdk/node`, `sdk/dotnet` | The TypeScript and C# SDKs |

The core, engine and backend modules are modules inside `mxc-sdk`, not separate crates. `mxc_common` is the foundation for request models, parsing, normalization and validation, `mxc_engine` owns dispatch, and the backends live under `src/mxc-sdk/src/backends/` ([repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L26-L56)). The executor binaries are declared in each tool's manifest, for example [`wxc-exec`](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/Cargo.toml#L8-L10), [`lxc-exec`](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/Cargo.toml#L8-L10) and [`mxc-exec-mac`](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/mxc_darwin/Cargo.toml#L8-L10).

## Layers and the request flow

Every client takes the same path through the code. The repository documents it as a diagram ([repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L66-L84)); this is the same flow with the function names:

```mermaid
flowchart TD
    A["Request JSON<br/>(exact contract version)"] --> B["probe_version<br/>parse_exact_mxc_request_json"]
    B --> C["Version adapter<br/>(v0_9, v1_0 or dev)"]
    C --> D["CommonRequestIR<br/>(private)"]
    D --> E["normalize_common_request_ir<br/>validator"]
    E --> F["ExecutionRequest"]
    F --> G["mxc_engine: resolve_runner / spawn_runner<br/>experimental gate"]
    G --> H["Backend runner<br/>(ProcessContainer, Bubblewrap, ...)"]
    H --> I["OS primitives<br/>(PSEC, namespaces, Seatbelt, ...)"]
```

| Step | Where it lives |
|---|---|
| Read the `version` field and nothing else | [`probe_version`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/version.rs#L67-L86) |
| Parse with the exact parser for that version | [`parse_exact_mxc_request_json`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L619-L625) |
| Turn a one-shot document into an `ExecutionRequest` | [`load_one_shot_request`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L649-L672) |
| Normalize the version-neutral `CommonRequestIR` | [`normalize_common_request_ir`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1441-L1463), which builds the `ExecutionRequest` at [L1794-L1797](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1794-L1797) |
| Check rules that apply to every backend | [`validate_common`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/validator.rs#L147-L175) |
| Map `containment` to a concrete backend | [models.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L90-L138) |
| Choose a run-to-completion runner | [`resolve_runner`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L48-L74) |
| Choose a streaming runner | [`spawn_runner`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/dispatch.rs#L50-L99) |
| Refuse experimental backends without opt-in | [`require_experimental_optin`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/experimental.rs#L19-L33) |

`ExecutionRequest` is the normalized, version-neutral request that every backend receives ([models.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L1068-L1116)). Parsing is shared, but enforcement belongs to each backend ([repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L55-L56)). The parsing half of this flow is covered in depth in [02 Contracts and schemas](02-contracts-and-schemas.md). Requests with a lifecycle `phase` take a separate state-aware path, described in [10 Lifecycle and I/O](10-lifecycle-and-io.md).

## How each client reaches the engine

There are four kinds of clients, and they all end up in the same engine ([repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L90-L133)):

<!-- figure:A01 -->
![Figure A01: Four kinds of clients take different doors to the same engine](../../../assets/figures/en/clients-and-engine.svg)

<details>
<summary>Description of Figure A01</summary>

Four kinds of clients converge from the left on one box in the center. Four inputs are stacked on the left. At the top, the Rust SDK (the mxc-sdk crate) runs in process, and run, spawn and spawn\_with\_pty call the engine directly. The Node SDK (@microsoft/mxc-sdk) loads mxc\_ffi, and also starts its bundled executors for platform discovery and ProcessContainer PTYs. The .NET SDK (Microsoft.Mxc.Sdk) loads mxc\_ffi too; typed V1 passes 0 for experimental, and V1.Dev passes the caller's option. At the bottom, the executors (wxc-exec, lxc-exec and mxc-exec-mac) are separate programs that read a request file and take --experimental; only wxc-exec also takes --operation. Four arrows lead to the highlighted box in the center, one parser and one engine: mxc\_common and mxc\_engine inside mxc-sdk. Its flow is probe\_version, the exact parser, the version adapter, CommonRequestIR and ExecutionRequest. resolve\_runner checks the experimental opt-in, then picks the host's backend. One arrow leaves the center to the right, to a backend runner: ProcessContainer, IsolationSession and WSLc on Windows, Bubblewrap and LXC on Linux, and Seatbelt on macOS. Experimental backends are used only with the opt-in. A note below it says that a request cannot opt itself in: mxc\_ffi takes experimental and dry-run as arguments outside the request JSON.

</details>
<!-- /figure:A01 -->

| Client | How it reaches the engine | Source |
|---|---|---|
| Rust SDK | In process: `run`, `spawn` and `spawn_with_pty` call the engine directly | [lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/lib.rs#L4-L19) |
| Node SDK | Loads `mxc_ffi` and calls `mxc_run_json` and the other exports | [run.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/bindings/run.ts#L64-L87) |
| .NET SDK | Loads `mxc_ffi` through `NativeMethods.mxc_run_json` | [MxcContainer.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/MxcContainer.cs#L202-L216) |
| Executors | Separate programs that parse a file or argument and call the engine | [main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1255-L1286) |

`mxc_ffi` accepts only exact versioned request JSON. Whether experimental backends are allowed, and whether the run is a dry run, are separate integer arguments, so a request document cannot grant itself experimental access ([mxc_ffi lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/src/lib.rs#L26-L35)). [`mxc_run_json`](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/src/lib.rs#L380-L413) shows this: its second argument is `experimental`. The typed V1 .NET API always passes `0`, while the V1.Dev `RunJson` passes `1` only when the caller sets the experimental option ([V1.Dev MxcContainer.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/Dev/MxcContainer.cs#L18-L27)).

The Node SDK also runs the executors itself in a few cases, as [02 Core concepts](../02-core-concepts.md#four-layers) explains for `getPlatformSupport()`. A ProcessContainer PTY session is another case: it launches the request through `wxc-exec --config-env` under node-pty ([process-container-pty.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/bindings/process-container-pty.ts#L154-L171)). For this reason the npm package `@microsoft/mxc-sdk` ships the executors under `bin/<arch>/`, and the SDK looks there first ([platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L1094-L1100)). The repository's binding diagram shows both edges from the TypeScript SDK, to the executor and to `mxc_ffi` ([repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L103-L124)).

## Backend registry and backend choice

The engine keeps one table of backends, [`BACKENDS`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L34-L95), with an `experimental` flag for each. The classification is independent of three other things: whether a contract publishes the backend, which Cargo features were built, and whether the host can run it ([backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L4-L8)).

| Classification in v1.3.0 | Backends |
|---|---|
| Stable | ProcessContainer, WSLc, LXC, `vm` (abstract), IsolationSession, Seatbelt, Bubblewrap |
| Experimental | MicroVM, Hyperlight, Windows Sandbox, Windows 365 for Agents |

So a backend can be stable in the registry and still fail on a host. Each check gives a different error:

- **Experimental without opt-in:** `resolve_runner` calls `require_experimental_optin` before anything host-specific, and the result is `backend_unavailable` ([run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L48-L74)). [09 Experimental backends](09-experimental-backends.md#what-experimental-means-in-v130) explains how to opt in.
- **Not compiled in:** WSLc and IsolationSession need the `wslc` and `isolation_session` features. A one-shot request without them returns `unsupported_containment` with a "Rebuild with --features …" message ([run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L204-L223), [L267-L281](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L267-L281)). A lifecycle request, validation included, returns `backend_unavailable` instead, with "the WSLc backend is not available in this build (compiled without the `wslc` feature)" ([state_aware.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/state_aware.rs#L37-L51), [L155-L160](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/state_aware.rs#L155-L160)), although the error table lists `unsupported_containment` for a backend that is not compiled in ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L885)). [L200-05](../../../workshops/L200-05-pre-run-checks/README.md) shows the lifecycle case with the Rust SDK's default features.
- **MicroVM is the exception:** on Windows, a build without the `microvm` feature, or for a CPU other than x64, returns `backend_unavailable` instead, with "MicroVM requires Windows x64 and a build with --features microvm" ([run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L236-L248)).
- **Wrong host:** LXC, Bubblewrap and Seatbelt on Windows return `unsupported_containment`; MXC never falls back to another backend ([run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L224-L235)).

The abstract intents resolve per host ([models.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L99-L137)): `process` becomes ProcessContainer on Windows, Bubblewrap on Linux and Seatbelt on macOS, and `vm` becomes Windows Sandbox on Windows. On Windows, [`resolve_runner_inner_windows`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L185-L283) then builds the runner: `BaseContainerRunner` for ProcessContainer, the WSLc runner, the NVX runner for MicroVM (x64 builds with `microvm` only), the Windows Sandbox runner, or the IsolationSession runner. The Linux and macOS selections are at [L290-L320](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L290-L320) and [L327-L346](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L327-L346). [07 Linux backends](07-linux-backends.md) and [08 macOS backend](08-macos-backend.md#how-a-run-works) follow a run on each of those systems. The default backend per OS is also listed in the [MXC README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L53-L59).

## Build features

The backends that need extra dependencies sit behind Cargo features of `mxc-sdk` ([Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L43-L58)): the default set is empty, and the optional features are `wslc`, `isolation_session`, `microvm`, `hyperlight` and `schema-gen`. The Windows executor forwards the four backend features to `mxc-sdk` ([wxc Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/Cargo.toml#L31-L39)), and the Rust SDK documents which backends need which feature ([lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/lib.rs#L34-L55)). A feature makes a backend possible; it does not make it stable, and it does not authorize an experimental backend. The build commands and every feature are covered in [13 Walking through the source](13-walking-through-the-source.md).

## What the executors show

The executors are the easiest way to watch these layers from outside. The help text of `wxc-exec` names the options that match them:

```powershell
wxc-exec.exe --help
```

```text
Windows Container Executor

Usage: wxc-exec.exe [OPTIONS] [CONFIG_PATH] [-- <COMMAND>...]
```

Among the options, `--experimental` ("Enable experimental features") is the opt-in that the engine checks, `--dry-run` ("Parse and validate config then exit without executing") stops after parsing, `--operation` selects a lifecycle operation, and `--probe` reports what the host's ProcessContainer can enforce. According to its help text, the probe emits JSON without spawning a process:

```powershell
wxc-exec.exe --probe
```

```text
{
  "tier": "base-container",
  "needsDaclAugmentation": false,
  "warnings": [],
  "probes": {
    "baseContainerApiPresent": true,
    "nativeCaptureAvailable": true,
    "guardedCaptureAvailable": false,
    "bfscfgPresent": false,
    "bfsCompiledIn": false,
    "baseContainerSupportsDenyPaths": true,
    "baseContainerSupportsEnumeratePaths": true,
    "baseContainerSupportsIngressHostLoopbackAllow": true,
    "baseContainerSupportsIdentitylessLoopbackProxy": true,
    "isolationSessionAvailable": true,
    "hyperlightAvailable": true,
    "uiCapabilities": {
```

The output above stops at `uiCapabilities`; on this host all ten UI capabilities that follow were `true`. To see the stages of a run, use `--debug` with a minimal request saved as `hello.json`:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "cmd.exe /c echo hello"
  }
}
```

```powershell
wxc-exec.exe --debug hello.json
```

```text
SECTION: Request simplified
Script code length: 21
Working directory:
Script timeout: 0
Container name: (assigned by the backend)
▶ SECTION: Backend runner 'BaseContainer'
▶ SECTION: Build sandbox spec
process security environment spec built (PSEC 1.0, 80 bytes)
▶ SECTION: Load API
▶ SECTION: Launch process
working directory: C:\ (from drive-root fallback (no usable process.cwd or policy directory))
STDIO mode: passthrough (forwarding parent handles to child)
launching: cmd.exe /c echo hello
identity: <process-security-environment>
process security environment created (processmodel.dll)
process created (PID: 50232)
hello
Runner completed in 6498ms
Exit code: 0 (0x00000000)
```

The sections follow the layers. "Request simplified" is printed by `wxc-exec` after parsing and normalization, just before it calls `resolve_runner` ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1470-L1497)). "Backend runner 'BaseContainer'" is the runner that `resolve_runner` chose, and "Build sandbox spec" is where `BaseContainerRunner` turns the request into a PSEC specification ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L702)). The PID and the time differ on every run. With `--log-file`, `wxc-exec` also writes the redacted input JSON and the full redacted `ExecutionRequest` ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1457-L1490)). Adding `--dry-run` stops after "Request simplified" and prints `Dry run completed. Result: validation passed`. [12 Diagnostics and telemetry](12-diagnostics-and-telemetry.md) covers this output in detail.

On Linux, `lxc-exec --help` lists no `--probe` and no `--operation`. It has `--available-backends` instead, which reports the host's backends as JSON:

```bash
lxc-exec --available-backends
```

```text
[
  {
    "backend": "bubblewrap",
    "capabilities": [
      "proxyEnforcement"
    ]
  }
]
```

LXC is not listed because the LXC tools are not installed in this WSL distribution: discovery lists LXC only when `lxc-ls --version` exits cleanly ([availability.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/availability.rs#L34-L38)). Even where it is listed, LXC runs only when a request names it ([lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/lib.rs#L49-L51)). That rustdoc comment also says LXC needs root, but since v1.2.0 the rule is narrower; [07 Linux backends](07-linux-backends.md#requirements-and-privileges) explains it.

## Where the tests live

Rust unit and contract tests live under `src/mxc-sdk/src/` and `src/mxc-sdk/tests/`, the executor end-to-end tests are `src/mxc-sdk/tests/wxc_e2e_tests_*`, host-dependent backend suites are under `tests/scripts/`, and scheduled backend validation runs in CI ([repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L135-L142)). [13 Walking through the source](13-walking-through-the-source.md) shows how to run them.

## What was verified

| What | Environment | Result |
|---|---|---|
| `wxc-exec.exe --help` and `--probe` | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | Exit 0; the help text and probe JSON shown above (2026-12-22) |
| `wxc-exec.exe --debug hello.json` with ProcessContainer | Same Windows host | Exit 0; prints `hello` and the sections shown above (2026-12-22) |
| `wxc-exec.exe --debug --dry-run hello.json` | Same Windows host | Exit 0; stops after "Request simplified" with `validation passed` (2026-12-22) |
| `lxc-exec --help` and `--available-backends` | Ubuntu 24.04.1 on WSL2 (WSL 3.1.0.0, kernel 6.18.64.2-microsoft-standard-WSL2), bwrap 0.9.0, lxc-exec v1.3.0 | Exit 0; no `--probe` or `--operation`; only `bubblewrap` reported (2026-12-22) |

## Summary

| Topic | Remember |
|---|---|
| Crates | One workspace; `mxc-sdk` holds the SDK, core, engine and backends; `mxc_ffi` is the C ABI |
| Flow | Exact parser → `CommonRequestIR` → `normalize_common_request_ir` → `ExecutionRequest` → engine → backend |
| Clients | Rust in process; Node and .NET through `mxc_ffi`; executors as separate programs; Node also runs the executors |
| Registry | Stable or experimental, independent of contracts, build features and host |
| Failures | Experimental without opt-in: `backend_unavailable`; wrong host or missing feature: `unsupported_containment`, except MicroVM, which gives `backend_unavailable` without its feature or off x64 |
| Executors | `--debug` shows the stages; `--dry-run` stops after parsing; `--probe` and `--available-backends` report the host |

## Next steps

- [02 Contracts and schemas](02-contracts-and-schemas.md): how the parsing half of the flow works.
- [03 Policy model](03-policy-model.md): what the policy in an `ExecutionRequest` means for each backend.
- [04 ProcessContainer](04-processcontainer.md): what happens after "Build sandbox spec".
- [02 Core concepts](../02-core-concepts.md#check-before-you-run): the checks to run before a request.
