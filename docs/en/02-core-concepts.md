# Core concepts

English | [日本語](../ja/02-core-concepts.md)

> **Level:** L100–L200 · **Reading time:** about 25 minutes · **Based on:** MXC v1.3.0

This page explains the building blocks that you meet in every MXC integration: the host and the workload, the request and its contract version, containment and backends, lifecycles, input and output, and the checks to run before you launch anything. If you are new to MXC, read [What is MXC?](01-what-is-mxc.md) first.

## Four layers

Microsoft Learn describes an MXC integration as four layers ([MXC architecture](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)):

| Layer | Responsibility |
|---|---|
| Host app or agent runtime | Classifies the task, selects trusted policy defaults, supplies inputs, and handles output and approval |
| MXC SDK and policy contract | Discovers support, converts the workload into a versioned request, starts sandboxes, and exposes lifecycle operations and diagnostics |
| MXC execution layer | Validates the request, resolves a backend, and translates the contract into platform operations |
| Containment backend | Creates the environment and enforces the policy features that the platform and backend support |

<!-- figure:F02 -->
![Figure F02: Four layers: the host decides, the backend enforces](../../assets/figures/en/four-layers.svg)

<details>
<summary>Description of Figure F02</summary>

The four layers of an app that uses MXC, stacked from top to bottom. Down arrows between the name boxes show that a request goes down from the host to the backend. The columns are the responsibility and examples. The top layer, the host app (or agent runtime, the trusted side), decides the policy: it classifies tasks, picks defaults, supplies input, and handles output and approval. Examples are GitHub Copilot and your app, and the workload never picks its own access. The second layer, the SDK and policy contract (a versioned contract), turns the workload into a request: it discovers support, builds a versioned request and starts the sandbox. Examples are @microsoft/mxc-sdk, Microsoft.Mxc.Sdk and mxc-sdk, and typed V1 requests in SDK 1.3.0 use contract 1.0.0. The third layer, the MXC execution layer (the engine), validates the request, resolves a backend and translates the contract into platform operations. It mostly runs in your app's process: Rust directly, Node and .NET through mxc\_ffi, and Node runs an executor in a few cases. The bottom layer, the containment backend (an OS mechanism), creates the environment and enforces the policy: it enforces what it supports, and can refuse even a well-formed request. Examples are ProcessContainer, Bubblewrap and Seatbelt, and what each can enforce differs.

</details>
<!-- /figure:F02 -->

The Rust SDK runs the engine in your process. The Node and .NET SDKs load a C library, `mxc_ffi`, into your process and call the same engine through it ([repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L103-L130)). The executors, such as `wxc-exec.exe`, are separate programs built on the same engine. The npm package also contains the executors, and the Node SDK runs them in a few cases. For example, `getPlatformSupport()` runs `wxc-exec --probe` on Windows ([platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L152-L161)).

## Host and workload

The **host** is your trusted app or agent runtime. It invokes the SDK, selects permissions, supplies inputs and handles results ([MXC overview](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/)). The **workload** is the command, script or process that runs under containment.

Policy decisions belong to the host. A tool, plugin, script or AI-generated command can report what it needs, but it should not select its own containment model or expand its own access ([Author and validate an MXC policy](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy)). In an AI agent, this means that the agent may suggest a broader policy, and trusted code or a person decides whether to accept it.

## The request: policy, execution settings and runtime settings

A request combines three kinds of settings ([MXC architecture](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)):

- **Policy**: what the workload may access, such as files, network and UI.
- **Execution settings**: what to run, where to run it and which containment to use, such as the command, working directory, environment, timeout and backend.
- **Runtime settings**: values needed while the workload runs, such as the address of a proxy that the host already started.

The V1 SDKs carry all three in one `ContainerRequest`, and they convert it to the stable `1.0.0` contract for you. Here is a request in TypeScript:

```typescript
import { run, type ContainerRequest } from '@microsoft/mxc-sdk/v1';

const request: ContainerRequest = {
  command: 'cmd.exe /c type C:\\mxc-lab\\input\\hello.txt',
  workingDirectory: 'C:\\mxc-lab\\output',
  timeoutMs: 30_000,
  filesystem: {
    readonlyPaths: ['C:\\mxc-lab\\input'],
    readwritePaths: ['C:\\mxc-lab\\output'],
  },
  network: { egress: { default: 'deny' } },
};

const result = await run(request);
console.log(result.stdout);
```

The executors and the V1.Dev JSON APIs take **MXC request JSON** instead: a versioned JSON document that follows a published schema ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L36-L46)). Here is the same request as JSON:

```json
{
  "version": "1.0.0",
  "containment": "process",
  "process": {
    "commandLine": "cmd.exe /c type C:\\mxc-lab\\input\\hello.txt",
    "cwd": "C:\\mxc-lab\\output",
    "timeout": 30000
  },
  "filesystem": {
    "readonlyPaths": ["C:\\mxc-lab\\input"],
    "readwritePaths": ["C:\\mxc-lab\\output"]
  },
  "network": {
    "egress": { "default": "deny" }
  }
}
```

The two shapes are not interchangeable. For example, `timeoutMs` in the SDK is `process.timeout` in JSON, and `ui.allowInputInjection` in the SDK is `ui.injection` in JSON ([MXC architecture](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)). Use the SDK types in code and the schema when you write JSON.

## Contract versions

Every MXC request JSON document declares an exact contract `version`. There is no version range, no "latest" and no default when the version is missing ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L880-L900)).

| `version` | Status in v1.3.0 |
|---|---|
| `0.9.0-alpha` | Published; the oldest supported contract |
| `1.0.0` | Published; the current stable contract. Published contracts do not change. |
| `1.1.0-alpha` | Development contract; includes experimental features and may change without notice |

Sources: [containment-policy/README.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/README.md?plain=1#L7-L16), [schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L6-L10), [1.0.0 policy](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L3-L9).

A few rules follow from this design:

- **The request is a closed object.** Unknown fields are rejected. Only `$schema`, for editor validation, and `_comment` are allowed in addition to the contract's fields ([1.0.0 policy](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L11-L16)).
- **A valid request can still be refused.** Schema validation checks the shape. The selected backend then checks whether it can enforce the policy on this host ([containment-policy/README.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/README.md?plain=1#L13-L16)).
- **Three versions are independent.** The contract version, the SDK and product release, and the capabilities of the host are separate questions ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L107-L153)). For example, the typed V1 API in SDK release 1.3.0 still uses contract `1.0.0`.
- **The typed SDKs choose the contract.** The V1 SDKs target `1.0.0` internally, so you do not set a version in a `ContainerRequest` ([Author and validate an MXC policy](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy)).

## Containment: intents and backends

The `containment` field selects how the workload is isolated. It accepts **abstract intents**, which MXC resolves for the host, and **concrete backends**, which force a specific mechanism. Prefer an intent unless you need a particular backend ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L701-L728)).

| Value | Kind | What it selects | Contract |
|---|---|---|---|
| `process` | Intent | ProcessContainer on Windows, Bubblewrap on Linux, Seatbelt on macOS | `1.0.0` |
| `processcontainer` | Backend | Windows process isolation through native PSEC (BaseContainer) | `1.0.0` |
| `isolation_session` | Backend | A freshly provisioned Windows user account in its own session | `1.0.0` |
| `wslc` | Backend | Linux containers on Windows through the WSL container SDK | `1.0.0` |
| `bubblewrap` | Backend | Unprivileged Linux sandbox using user namespaces | `1.0.0` |
| `lxc` | Backend | LXC containers on Linux; no intent resolves to it | `1.0.0` |
| `seatbelt` | Backend | The macOS sandbox, macOS 15 or later | `1.0.0` |
| `vm` | Intent | Full VM isolation; resolves to Windows Sandbox on Windows | `1.1.0-alpha` |
| `windows_sandbox` | Backend | A disposable Windows Sandbox VM (experimental) | `1.1.0-alpha` |
| `microvm` | Intent and backend | A micro-VM through NVX on Windows x64 (experimental) | `1.1.0-alpha` |
| `hyperlight` | Backend | A Hyperlight micro-VM with Unikraft (experimental) | `1.1.0-alpha` |

The `1.0.0` contract accepts only the first seven values ([1.0.0 policy](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L125-L131)). When `containment` is omitted, the request uses the host's native process sandbox ([1.0.0 policy](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L39)), and the typed SDKs default to the `Process` intent ([container-lifecycle.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/container-lifecycle.md?plain=1#L39-L43)).

Backend-specific settings go in a section named after the backend, such as `processContainer` or `wslc`. A request that contains the section of a different backend is rejected with "Multiple containment backends configured" ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L730-L732)).

Choosing a stronger isolation mechanism does not guarantee every control. For example, IsolationSession isolates a separate user and session, but it rejects filesystem and UI policy and requires unrestricted networking ([MXC architecture](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)). See [Choosing a containment type](03-choosing-containment.md).

## Experimental backends and authorization

MicroVM, Hyperlight, Windows Sandbox and W365 for Agents are registered as experimental ([backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L58-L92)). To use one, you need two separate things:

1. A request in the development contract `1.1.0-alpha`, because the stable contract cannot select these backends.
2. Explicit authorization when you call MXC: `wxc-exec --experimental`, or the experimental option of the V1.Dev JSON APIs. The typed V1 operations never authorize experimental backends, and without authorization MXC refuses the request with `backend_unavailable` ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L561-L588), [SDK API reference](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/README.md?plain=1#L18-L25)).

Selecting the development contract does not authorize anything by itself ([Author and validate an MXC policy](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy)). Development-contract fields and experimental backends are meant for development and testing, not for production dependencies ([SDK API reference](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/README.md?plain=1#L23-L25)).

## Lifecycles: one-shot and stateful

MXC has two ways to use a container ([glossary.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L13-L17)):

- **Create-and-run** (transient, one-shot): set up the container, run the workload and clean up, all in one call.
- **Lifecycle** (persistable): provision, start, execute, stop and deprovision as separate calls, so that several commands can share one environment.

| Phase | Valid from | Result | Output |
|---|---|---|---|
| `provision` | Not provisioned | Provisioned | An opaque container ID and optional metadata |
| `start` | Provisioned | Running | Optional metadata |
| `exec` | Running | Running | Live streams or captured output |
| `stop` | Running | Provisioned | Optional metadata |
| `deprovision` | Provisioned | Not provisioned | Optional metadata |

Source: [container-lifecycle.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/container-lifecycle.md?plain=1#L57-L69).

```mermaid
stateDiagram-v2
    [*] --> Provisioned: provision
    Provisioned --> Running: start
    Running --> Running: exec
    Running --> Provisioned: stop
    Provisioned --> [*]: deprovision
```

Things to know about lifecycles:

- Prefer one-shot execution. A new, narrow sandbox for each action keeps less state and avoids one broad policy. Use a lifecycle only when the workload depends on state, such as installed tools or a profile ([MXC architecture](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)).
- In the V1 SDKs, lifecycle operations work only with IsolationSession and WSLc ([platform support](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)).
- Keep the container ID that `provision` returns and pass it unchanged. Do not parse it or build it yourself ([container-lifecycle.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/container-lifecycle.md?plain=1#L67-L69)). Keep IDs out of logs, too. For example, any process of the same user that holds a WSLc session ID can release that session ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L870-L873)), and the MicroVM guide asks you to keep container IDs out of logs and telemetry ([nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L240)).
- The backend owns the container. MXC keeps no state between calls, so your app stores the ID and cleans up, even when a later phase fails ([design: container lifecycle](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L59-L63), [MXC architecture](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)).

## Input and output

How your host talks to a running workload is a separate choice from how long the container lives ([MXC architecture](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)).

| Model | What the host gets | Node V1 operation |
|---|---|---|
| Captured | The complete stdout and stderr after the workload exits | `run` |
| Streaming | Live stdin, stdout and stderr pipes while the workload runs | `spawn` |
| PTY | An interactive terminal with input, combined output and resizing | `spawnWithPty` |
| Inherited | The workload uses the host process's own standard streams | `spawnWithExtendedOptions` with `stdio: 'inherit'` |

Sources: [glossary.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L19-L21), [Node API reference](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L10-L31).

Not every backend supports every model. For example, create-and-run PTY covers IsolationSession, Bubblewrap, LXC and Seatbelt, PTY in an existing container is IsolationSession only, and inherited streams support ProcessContainer, Bubblewrap and Seatbelt ([Node API reference](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L21-L31)). Rust and .NET can also merge stdout and stderr into one pipe, on ProcessContainer only ([os-version-support.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L18-L33)).

## Deny by default, and what the backend provides

Anything the policy does not grant is denied, but the backend still provides the operating system resources that a process needs to start ([Author and validate an MXC policy](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy)).

What a workload can write without a grant depends on the backend:

- **ProcessContainer**: native PSEC can replace `LOCALAPPDATA` with a path in a container profile ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L531-L533)). When we checked on 2026-12-21 with the default environment, `LOCALAPPDATA` and `TEMP` pointed to a new folder for each run. The workload could write files there and read them back, but could not list or delete them, and the folder was gone after the run.
- **Bubblewrap**: the sandbox gets a minimal `/tmp` ([bubblewrap-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L242-L262)). In our check on the same day, `/tmp` started empty and `/dev/shm` was also writable. Files written to either did not appear on the host.
- **Seatbelt**: the profile that MXC generates always includes baseline rules that allow reading and writing four devices: `/dev/null`, `/dev/zero`, `/dev/random` and `/dev/urandom` ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L165-L182)). `deniedPaths` rules come last in the profile and override every allow before them, including these ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L89-L95)). A `profileOverride` replaces the generated profile ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L367)). Some settings add writable paths. For example, `guiAccess`, which needs UI to be enabled and is deprecated in contract `1.1.0-alpha`, also grants write access to `/private/tmp` and `/private/var/folders`. Read-only entries at or below those folders, and denied paths, still apply ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L374-L389)). We did not check this on a Mac.

Write the results you need to keep to a granted read-write path.

These process settings often surprise new users:

- **The working directory is not a grant.** Setting `cwd` does not give access to it; add the folder to a filesystem list ([Author and validate an MXC policy](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy)). When you omit `cwd`, each backend picks a usable directory. ProcessContainer uses the first existing read-write path, then the first read-only path, and then the system drive root ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L468-L486)).
- **Environment variables follow a table.** An omitted environment gives the backend default. An empty list gives nothing, unless you also set `inheritDefaultEnv` ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L506-L521)). ProcessContainer requires `SYSTEMROOT` and `LOCALAPPDATA` when you supply your own list, and IsolationSession cannot replace the default environment ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L523-L529)).
- **The timeout is in milliseconds,** and what `0` means depends on the backend ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L498-L504)).
- **Windows policy paths must be fully qualified.** ProcessContainer rejects relative paths such as `secret.txt` or `C:secret.txt`, even in a dry run ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L579-L585)).

## Check before you run

Each SDK can tell you what the host supports before you launch anything ([platform support](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)):

| Question | TypeScript | .NET | Rust |
|---|---|---|---|
| Can I launch containers at all? | `getPlatformSupport()` | `MxcPlatform.GetPlatformSupport()` | `v1::platform_support()` |
| Which backends does this host have? | `getAvailableBackends()` | `MxcPlatform.GetAvailableBackends()` | `v1::available_backends()` |
| Can ProcessContainer enforce this request? (Windows) | `probe()` | `MxcContainer.Probe()` | `v1::probe()` |

The executors have similar options: `wxc-exec --probe` and `--dry-run` on Windows ([wxc main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L68-L70), [main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L170-L173)), and `lxc-exec --available-backends` on Linux ([bubblewrap-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1106-L1112)). Discovery is a first check, not proof. The host can change between the check and the launch, so handle launch errors too, and test both permitted and denied operations ([platform support](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)).

When MXC refuses a request, the error carries one of a closed set of codes, so your code can branch on it. Common ones are `malformed_request` (the shape is wrong), `policy_validation` (the backend cannot honor the policy), `backend_unavailable` (a dependency is missing, or an experimental backend was not authorized) and `unsupported_containment` (this build does not know the backend) ([design: container lifecycle](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L920-L935)).

## Learning Mode

Writing a deny-by-default policy for a real tool is hard, because you have to know every path the tool touches. Learning Mode makes denied accesses visible ([learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L5-L14)):

| Mode | What happens | Enforcement |
|---|---|---|
| Deny and record | Every access that is denied is recorded, and it stays denied. | Unchanged; safe for diagnosis |
| Allow and record | Every access is recorded and allowed. | Weakened; the sandbox no longer denies by default |

Source: [learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L22-L40).

`wxc-exec --audit` uses allow and record to propose a policy. It turns off all sandbox security for the workload, so never use it to run untrusted code ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L121-L124)). Review every proposed grant, then remove the learning settings and run a final enforcing test ([Author and validate an MXC policy](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy)).

## Diagnostics and telemetry

- Executors keep standard input, output and error for the workload. Add `--debug` to see MXC's own diagnostic output ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L109-L116)).
- On eligible Windows builds, MXC sends Required diagnostic data to Microsoft: four events about execution start and end, categorized failures and process exits. They need no consent, and administrative policy does not block them. Telemetry does nothing on other platforms ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L140-L157)). The published `1.0.0` policy guide still says that emission requires consent and a permitting policy ([1.0.0 policy](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L45)); the README describes the v1.3.0 behavior.

## Summary

| Concept | Remember |
|---|---|
| Host | Trusted. It decides the policy; the workload never does. |
| Request | Policy, execution settings and runtime settings. SDK types in code, MXC request JSON for executors. |
| Contract version | Exact string. `1.0.0` is stable; `1.1.0-alpha` is for development. |
| Containment | An intent such as `process`, or a concrete backend. Backends differ in what they enforce. |
| Experimental | Development contract plus explicit authorization. Not for production. |
| Lifecycle | One-shot by default. Lifecycle operations for IsolationSession and WSLc. |
| Input and output | Captured, streaming, PTY or inherited, depending on the backend. |
| Deny by default | Grant the minimum. The working directory is not a grant. |
| Checks | Discover, probe, dry-run, then test what is allowed and what is denied. |

## Next steps

- [Choosing a containment type](03-choosing-containment.md)
- [Comparing MXC with other isolation technologies](04-comparison.md)
- [Setting up MXC](05-setup.md)
