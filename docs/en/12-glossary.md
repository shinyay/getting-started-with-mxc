# Glossary

English | [日本語](../ja/12-glossary.md)

> **Level:** all levels · **Reading time:** about 25 minutes in full; look up the terms you need · **Based on:** MXC v1.3.0 (released 2026-12-19). The definitions were checked on 2026-12-26 against the MXC repository at tag `v1.3.0`, the other sources they link to, and the pages of this guide.

This page explains the terms of MXC and of this guide, grouped by topic. Each entry says what the term means in MXC v1.3.0, links to its sources and ends with the pages that explain more. When a term appears in requests, commands or APIs, **Written as** shows how it is spelled there. [Terminology](reference/terminology.md) lists only the English and Japanese words that this guide uses for each term.

- [MXC and its parts](#mxc-and-its-parts): [MXC](#mxc), [Host app](#host-app), [Workload](#workload), [Container](#container), [Backend](#backend), [Backend registry](#backend-registry), [Containment](#containment), [Executor](#executor), [SDK](#sdk), [Engine and FFI layer](#engine-and-ffi-layer), [V1 API](#v1-api), [V1.Dev API](#v1dev-api)
- [Requests and contracts](#requests-and-contracts): [Request (MXC request JSON)](#request-mxc-request-json), [Contract and `version`](#contract-and-version), [Stable contract (`1.0.0`)](#stable-contract-100), [Development contract (`1.1.0-alpha`)](#development-contract-110-alpha), [`0.9.0-alpha`](#090-alpha), [Containment intent and backend name](#containment-intent-and-backend-name), [Backend section](#backend-section), [Schema](#schema), [Experimental authorization](#experimental-authorization), [Intermediate representation](#intermediate-representation)
- [Policy and its parts](#policy-and-its-parts): [Policy](#policy), [Deny by default](#deny-by-default), [Filesystem policy](#filesystem-policy), [`enumeratePaths`](#enumeratepaths), [Working directory](#working-directory), [Environment variables](#environment-variables), [Network policy](#network-policy), [Host loopback](#host-loopback), [Runtime network proxy](#runtime-network-proxy), [UI policy](#ui-policy), [Windows capabilities](#windows-capabilities), [Least privilege](#least-privilege)
- [Running workloads](#running-workloads): [Create-and-run (one-shot)](#create-and-run-one-shot), [Lifecycle](#lifecycle), [Lifecycle phases](#lifecycle-phases), [Container ID](#container-id), [Session (WSLc)](#session-wslc), [Persistent and transient container](#persistent-and-transient-container), [Captured output](#captured-output), [Streaming output](#streaming-output), [PTY](#pty), [Inherited stdio](#inherited-stdio), [Merged stdout and stderr](#merged-stdout-and-stderr), [Timeout](#timeout), [Probe](#probe), [Dry run](#dry-run), [Tier](#tier)
- [Backends and the OS features behind them](#backends-and-the-os-features-behind-them): [ProcessContainer](#processcontainer), [BaseContainer](#basecontainer), [PSEC](#psec), [AppContainer](#appcontainer), [IsolationSession](#isolationsession), [Agent account (IsolationSession)](#agent-account-isolationsession), [WSLc](#wslc), [WSLC SDK (`wslcsdk.dll`)](#wslc-sdk-wslcsdkdll), [WSLc built-in proxy and gateway](#wslc-built-in-proxy-and-gateway), [`host.wslc.internal`](#hostwslcinternal), [Bubblewrap](#bubblewrap), [User namespace](#user-namespace), [seccomp](#seccomp), [slirp4netns](#slirp4netns), [LXC](#lxc), [Seatbelt](#seatbelt), [Windows Sandbox](#windows-sandbox), [MicroVM (NVX)](#microvm-nvx), [Hyperlight](#hyperlight), [Windows 365 for Agents](#windows-365-for-agents), [Nanvix](#nanvix)
- [Learning Mode and diagnostics](#learning-mode-and-diagnostics): [Learning Mode](#learning-mode), [`captureDenials`](#capturedenials), [Deny and record, allow and record](#deny-and-record-allow-and-record), [`--audit`](#--audit), [Denial records](#denial-records), [Adjusted request (`Adjusted_*.json`)](#adjusted-request-adjusted_json), [Trace (ETL)](#trace-etl), [Error envelope](#error-envelope), [Error code](#error-code), [Exit code](#exit-code), [`--debug`](#--debug), [`--log-file`](#--log-file), [Diagnostic console](#diagnostic-console), [Required diagnostic events](#required-diagnostic-events), [Telemetry consent](#telemetry-consent)
- [GitHub Copilot and administration](#github-copilot-and-administration): [Local sandboxing](#local-sandboxing), [Cloud sandbox](#cloud-sandbox), [The `/sandbox` command](#the-sandbox-command), [Managed settings and the `sandbox` key](#managed-settings-and-the-sandbox-key), [`learningMode` (managed settings)](#learningmode-managed-settings), [Agent Host (VS Code)](#agent-host-vs-code), [Microsoft Copilot SDK](#microsoft-copilot-sdk), [MCP server](#mcp-server), [Intune MXC policy](#intune-mxc-policy), [AgentGovernance CSP](#agentgovernance-csp), [MXC machine policy (`HKLM\SOFTWARE\Policies\Mxc`)](#mxc-machine-policy-hklmsoftwarepoliciesmxc)

## MXC and its parts

### MXC

MXC (Microsoft eXecution Container) is a system for running untrusted code, such as model output, plugins and tools, in a sandbox on Windows, Linux and macOS. It offers several containment backends, from OS process sandboxes to full VMs, behind one policy model and typed SDKs ([README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L3-L6)).

See: 01 What is MXC? ([MXC in one sentence](01-what-is-mxc.md#mxc-in-one-sentence), [Status](01-what-is-mxc.md#status))

### Host app

The host app is your program that calls MXC: it builds the request, starts the workload and reads its output. The host is trusted and the workload is not, so the policy is written from the host's side.

See: [02 Core concepts](02-core-concepts.md#host-and-workload), [08 Security model](08-security-model.md#who-is-trusted)

### Workload

The workload is the command or program that runs inside the container ([upstream glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L11)). MXC treats it as untrusted and lets it use only what the policy grants.

See: [02 Core concepts](02-core-concepts.md#host-and-workload)

### Container

In MXC, a container is the isolated environment that a backend creates for one workload ([upstream glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L9)). Depending on the backend it is a process sandbox, an OS session or a VM, so the word does not always mean a Docker-style image container.

See: [01 What is MXC?](01-what-is-mxc.md#what-container-means-in-mxc)

### Backend

A backend is the implementation that actually contains the workload with an OS feature, such as ProcessContainer, Bubblewrap or Seatbelt ([upstream glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L10)). What a policy can enforce depends on the backend.

See: [03 Choosing a containment type](03-choosing-containment.md#backends-at-a-glance), [Backend matrix](reference/backend-matrix.md)

### Backend registry

The backend registry is the table in the engine that lists every backend, whether it is experimental, and on which OS the host probe can report it. Tests use it to check that every backend has a probe decision, while the probe itself finds which backends a host has ([backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L4-L31)). At run time, the engine uses the registry only to refuse an experimental backend without an opt-in ([experimental.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/experimental.rs#L19-L33)).

See: [Architecture 01](architecture/01-overview-and-layers.md#backend-registry-and-backend-choice)

### Containment

**Written as:** `containment`

Containment is what MXC does to a workload: it limits what the workload can reach. The request's `containment` field names either a containment intent or a specific backend ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L701-L712)).

See: [03 Choosing a containment type](03-choosing-containment.md#types-of-containment), [02 Core concepts](02-core-concepts.md#containment-intents-and-backends)

### Executor

**Written as:** `wxc-exec`, `lxc-exec`, `mxc-exec-mac`

An executor is a command-line program that takes an MXC request JSON file and runs it: `wxc-exec` on Windows, `lxc-exec` on Linux and `mxc-exec-mac` on macOS. Upstream calls them platform-specific executor binaries; use one for testing, or when you cannot embed an SDK in your app ([README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L76-L79)).

See: [05 Setting up MXC](05-setup.md#step-3-get-the-executors), [Architecture 01](architecture/01-overview-and-layers.md#what-the-executors-show), [L100-01](../../workshops/L100-01-run-with-wxc-exec/README.md#goal)

### SDK

**Written as:** `mxc-sdk`, `Microsoft.Mxc.Sdk`, `@microsoft/mxc-sdk`

MXC has three SDKs: the Rust crate `mxc-sdk`, the .NET package `Microsoft.Mxc.Sdk` and the Node package `@microsoft/mxc-sdk`. The Node and .NET packages include the native runtime, while the Rust crate builds the engine and the selected backends into your app ([README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L61-L79)).

See: 05 Setting up MXC ([Step 2: Install an SDK](05-setup.md#step-2-install-an-sdk), [Rust: backends are build features](05-setup.md#rust-backends-are-build-features)), [L100-03](../../workshops/L100-03-sdk-quickstart/README.md#goal)

### Engine and FFI layer

**Written as:** `mxc_engine`, `mxc_ffi`

The engine (`mxc_engine`, inside the `mxc-sdk` crate) checks a request and hands it to a backend ([repository architecture](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L26-L30)). `mxc_ffi` is the C ABI in front of it that the Node and .NET SDKs use; it accepts only exact versioned JSON, and takes the experimental opt-in and dry run as separate arguments ([lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/src/lib.rs#L26-L35)).

See: Architecture 01 ([Layers and the request flow](architecture/01-overview-and-layers.md#layers-and-the-request-flow), [How each client reaches the engine](architecture/01-overview-and-layers.md#how-each-client-reaches-the-engine))

### V1 API

**Written as:** `V1`

The V1 API is the typed API of each SDK. It writes requests in the stable contract `1.0.0`, so you never handle the JSON yourself ([versioning](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L99-L116)).

See: [02 Core concepts](02-core-concepts.md#contract-versions), [L400-04](../../workshops/L400-04-dev-json-api/README.md#goal)

### V1.Dev API

**Written as:** `V1.Dev`

The V1.Dev API (the Dev JSON API) takes a complete request JSON with the contract version that the caller declares, so it reaches fields outside `1.0.0`. Experimental backends need a separate option, and the API is not meant for production ([API reference](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/README.md?plain=1#L18-L25)). "Dev" in the name does not select the development contract ([versioning](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L99-L116)).

See: [L400-04](../../workshops/L400-04-dev-json-api/README.md#goal), [Architecture 02](architecture/02-contracts-and-schemas.md#three-version-axes)

## Requests and contracts

### Request (MXC request JSON)

A request is the JSON document that tells MXC what to run and under which policy ([upstream glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L18)). Executors read it from a file, the FFI layer takes the same contracts, and the typed SDKs build it for you ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L36-L46)).

See: [02 Core concepts](02-core-concepts.md#the-request-policy-execution-settings-and-runtime-settings), [Architecture 02](architecture/02-contracts-and-schemas.md#from-json-to-executionrequest)

### Contract and `version`

**Written as:** `version`

A contract is a fixed set of request fields and their meaning ([contributor glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/glossary.md?plain=1#L14)). Every request names one in `version`; the spelling must match exactly, and there is no fallback to another version ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L880-L900)).

See: [02 Core concepts](02-core-concepts.md#contract-versions), [Architecture 02](architecture/02-contracts-and-schemas.md#three-exact-versions)

### Stable contract (`1.0.0`)

**Written as:** `1.0.0`

`1.0.0` is the first stable contract and the current one ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L886-L896)). The typed V1 API of every SDK writes this version.

See: [02 Core concepts](02-core-concepts.md#contract-versions), [Architecture 02](architecture/02-contracts-and-schemas.md#three-exact-versions)

### Development contract (`1.1.0-alpha`)

**Written as:** `1.1.0-alpha`

`1.1.0-alpha` is the development contract and may change ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L897)). Some features exist only here, for example Learning Mode on Seatbelt; you reach them with an executor or the V1.Dev API ([Seatbelt guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L412-L420)).

See: [02 Core concepts](02-core-concepts.md#contract-versions), [L400-04](../../workshops/L400-04-dev-json-api/README.md#goal)

### `0.9.0-alpha`

**Written as:** `0.9.0-alpha`

`0.9.0-alpha` is a published older contract and the oldest version v1.3.0 still accepts ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L891-L900)). Any other spelling, such as `1.0.1`, is rejected.

See: [Architecture 02](architecture/02-contracts-and-schemas.md#three-exact-versions)

### Containment intent and backend name

**Written as:** `process`, `vm`

In `containment`, an intent such as `process` asks for a kind of isolation and lets MXC pick a backend for the host, while a backend name such as `processcontainer` or `bubblewrap` asks for one backend ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L701-L728)). The `vm` intent exists only in the development contract `1.1.0-alpha`, and on Windows it resolves to the experimental Windows Sandbox backend ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L713)). An intent keeps a request portable; a backend name makes the result predictable.

See: [02 Core concepts](02-core-concepts.md#containment-intents-and-backends), [Architecture 01](architecture/01-overview-and-layers.md#backend-registry-and-backend-choice)

### Backend section

**Written as:** `processContainer`, `wslc`, `seatbelt`, `lxc`, `isolationSession`

A backend section is the part of a request that holds settings for one backend, such as `processContainer` or `wslc`. Only the section that matches the selected `containment` is accepted; a request with another backend's section is rejected ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L730-L732)). Bubblewrap has no section of its own, so a Bubblewrap request with any backend section is rejected ([models.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L71-L85)).

See: [02 Core concepts](02-core-concepts.md#containment-intents-and-backends), [Architecture 03](architecture/03-policy-model.md#what-makes-up-a-policy)

### Schema

A schema is the JSON description of a contract; upstream reserves the word for that and uses "contract" for the rules themselves ([contributor glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/glossary.md?plain=1#L46)). Editors and tests can check a request against it before you run anything.

See: [Architecture 02](architecture/02-contracts-and-schemas.md#schema-files-and-code-generation)

### Experimental authorization

**Written as:** `--experimental`

Experimental backends (MicroVM, Hyperlight, Windows Sandbox and others) run only when the caller opts in, for example with `wxc-exec --experimental`; otherwise the request fails with `backend_unavailable`. The typed V1 SDKs never opt in, and the contract version does not grant it ([versioning](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L561-L588)).

See: [02 Core concepts](02-core-concepts.md#experimental-backends-and-authorization), [Architecture 09](architecture/09-experimental-backends.md#what-experimental-means-in-v130), [L400-04](../../workshops/L400-04-dev-json-api/README.md#goal)

### Intermediate representation

**Written as:** `CommonRequestIR`

The intermediate representation (`CommonRequestIR`) is the version-neutral form that each contract adapter builds from the request JSON before the backend sees it ([common_request_ir.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/common_request_ir.rs#L4-L8)). It is internal and has no JSON of its own, so you never write it.

See: [Architecture 02](architecture/02-contracts-and-schemas.md#from-json-to-executionrequest)

## Policy and its parts

### Policy

A policy is the part of a request that says what the workload may reach: files, network, UI and so on ([upstream glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L12)). Anything the policy does not grant is denied.

See: [01 What is MXC?](01-what-is-mxc.md#what-a-policy-controls), [Architecture 03](architecture/03-policy-model.md#what-makes-up-a-policy)

### Deny by default

Deny by default means a workload gets no access unless the policy grants it ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L5-L7)). This is why a new policy often fails at first, and why Learning Mode exists.

See: [01 What is MXC?](01-what-is-mxc.md#deny-by-default), [02 Core concepts](02-core-concepts.md#deny-by-default-and-what-the-backend-provides)

### Filesystem policy

**Written as:** `readonlyPaths`, `readwritePaths`, `deniedPaths`

The filesystem policy lists paths the workload may read (`readonlyPaths`), read and write (`readwritePaths`), or not touch at all (`deniedPaths`) ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L543-L551)). ProcessContainer needs fully qualified Windows paths in these lists and rejects relative ones, even in a dry run ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L579-L585)).

See: [Architecture 03](architecture/03-policy-model.md#filesystem), [L200-01](../../workshops/L200-01-filesystem-policy/README.md#goal)

### `enumeratePaths`

**Written as:** `enumeratePaths`

`processContainer.filesystem.enumeratePaths` lets the workload list a folder without reading its files ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L569-L573)). It is ProcessContainer-only, needs PSEC 1.1, and cannot be combined with `leastPrivilege`.

See: [Architecture 03](architecture/03-policy-model.md#enumeration-only-access), [09 Policy cookbook](09-policy-cookbook.md#list-a-folder-without-reading-its-files)

### Working directory

**Written as:** `cwd`

The working directory (`process.cwd`) is the folder the workload starts in ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L468-L474)). It does not grant access by itself: on Bubblewrap, for example, a `cwd` outside the baseline and the policy paths makes the run fail ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L362-L363)). Policy paths are not resolved against it ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L579-L585)).

See: [Architecture 03](architecture/03-policy-model.md#process-settings-that-affect-containment), [Architecture 04](architecture/04-processcontainer.md#environment-working-directory-and-output)

### Environment variables

**Written as:** `env`, `inheritDefaultEnv`

`process.env` sets the workload's environment variables, and `inheritDefaultEnv` decides whether it also gets the default set ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L506-L512)). Variables can carry secrets, so pass only what the command needs.

See: [09 Policy cookbook](09-policy-cookbook.md#pass-only-the-variables-a-command-needs), [08 Security model](08-security-model.md#the-environment)

### Network policy

**Written as:** `egress`, `ingress`

The network policy controls outbound (`egress`) and inbound (`ingress`) traffic; both, and host loopback, are denied by default ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L156-L160)). Each backend enforces it differently, so check what yours can do.

See: [Architecture 03](architecture/03-policy-model.md#network), [08 Security model](08-security-model.md#network-access-that-is-wider-than-it-looks), [L200-02](../../workshops/L200-02-network-policy/README.md#goal)

### Host loopback

**Written as:** `hostLoopback`

Host loopback is access from the workload to services on the host's own loopback address, such as a local server ([upstream glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L22)). It is a separate setting, `network.ingress.hostLoopback`, and is denied by default ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L156-L160)).

See: [09 Policy cookbook](09-policy-cookbook.md#reach-a-server-on-the-host), [Architecture 06](architecture/06-wslc.md#host-loopback-port-mappings-and-a-custom-proxy)

### Runtime network proxy

**Written as:** `runtimeConfig.networkProxy`

`runtimeConfig.networkProxy` points the workload at an HTTP or HTTPS proxy that the caller runs, so the caller can see or filter its traffic. Outside WSLc, the proxy URL must use a loopback address, egress must resolve to deny, and the request can have no egress rules; the proxy filters the destinations ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L100-L110)). A proxy setting alone does not guarantee that programs that open sockets directly are blocked; that depends on the backend.

See: [Architecture 03](architecture/03-policy-model.md#a-caller-managed-proxy), [09 Policy cookbook](09-policy-cookbook.md#send-all-traffic-through-your-proxy), [L400-03](../../workshops/L400-03-credential-proxy/README.md#goal)

### UI policy

**Written as:** `ui.disable`, `clipboard`, `injection`

The UI policy (`ui`) controls whether the workload may use the desktop: `disable`, clipboard access (`none`, `read`, `write`, `all`) and input injection. ProcessContainer and Seatbelt enforce it; IsolationSession and WSLc refuse a `ui` section ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L670-L695)).

See: [Architecture 03](architecture/03-policy-model.md#ui), [L200-03](../../workshops/L200-03-ui-policy/README.md#goal)

### Windows capabilities

**Written as:** `capabilities`, `internetClient`, `privateNetworkClientServer`

Capabilities are Windows permissions that open specific resources to a contained process, such as `internetClient` and `privateNetworkClientServer`. ProcessContainer derives these two from the `egress` and `ingress` defaults ([networking](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L37-L48)); `processContainer.capabilities` adds others.

See: [04 Comparison](04-comparison.md#mxc-and-appcontainer), [Architecture 04](architecture/04-processcontainer.md#network)

### Least privilege

**Written as:** `leastPrivilege`

Least privilege means granting a workload only what it needs, which is how MXC policies are meant to be written. The key `processContainer.leastPrivilege` is a separate thing: with native PSEC, `true` is rejected because PSEC has no LPAC token option.

See: [Architecture 11](architecture/11-learning-mode-internals.md#what-native-capture-needs), [L300-01](../../workshops/L300-01-learning-mode/README.md#goal)

## Running workloads

### Create-and-run (one-shot)

Create-and-run is one call that creates a container, runs the workload, and removes the container when it exits ([upstream glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L13)). It is the simplest way to use MXC and is supported by every backend that has a one-shot path.

See: [02 Core concepts](02-core-concepts.md#lifecycles-one-shot-and-stateful), [Architecture 10](architecture/10-lifecycle-and-io.md#one-shot-and-lifecycle), [L200-04](../../workshops/L200-04-ways-to-run/README.md#goal)

### Lifecycle

A lifecycle is the stateful way to use a container: you create it once and run several commands in it with separate calls ([upstream glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L14)). MXC keeps no state between calls; the caller keeps the container ID ([lifecycle design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L59-L63)).

See: [Architecture 10](architecture/10-lifecycle-and-io.md#which-backends-support-a-lifecycle), [Backend matrix](reference/backend-matrix.md)

### Lifecycle phases

**Written as:** `provision`, `start`, `exec`, `stop`, `deprovision`

A lifecycle has five phases: `provision` creates the container, `start` starts it, `exec` runs a command, `stop` stops it, and `deprovision` removes it ([container lifecycle](https://github.com/microsoft/mxc/blob/v1.3.0/docs/container-lifecycle.md?plain=1#L57-L65)). Executors take the phase from `--operation` ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L48-L57)).

See: [Architecture 10](architecture/10-lifecycle-and-io.md#how-the-executor-carries-a-phase), [L200-04](../../workshops/L200-04-ways-to-run/README.md#goal)

### Container ID

**Written as:** `ContainerId`, `sandboxId`, `--container-id`

The container ID is the opaque value that `provision` returns ([upstream glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L17)). Keep it and pass it unchanged to later phases; do not parse it or build it yourself ([container lifecycle](https://github.com/microsoft/mxc/blob/v1.3.0/docs/container-lifecycle.md?plain=1#L67-L69)).

See: [Architecture 10](architecture/10-lifecycle-and-io.md#the-caller-owns-the-id)

### Session (WSLc)

**Written as:** `sessionId`, `--session-id`, `provision-session`, `deprovision-session`

For WSLc, a session is the WSL utility VM that holds containers. Separate session phases, `provision-session` and `deprovision-session`, exist only for `wslc` ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L776-L790)); the executor takes the session from `--session-id`.

See: [Architecture 06](architecture/06-wslc.md#lifecycle-a-daemon-keeps-the-container-warm), [Architecture 02](architecture/02-contracts-and-schemas.md#routing-fields-belong-to-the-executor)

### Persistent and transient container

A persistent container stays between calls until you deprovision it; a transient one exists for a single run ([upstream glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L15)). Neither is promised to survive a host reboot.

See: [09 Policy cookbook](09-policy-cookbook.md#keep-a-container-between-commands), [Architecture 10](architecture/10-lifecycle-and-io.md#one-shot-and-lifecycle)

### Captured output

Captured output means MXC collects the workload's stdout and stderr and returns them when it exits ([upstream glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L19)). It is the easiest mode, but you see nothing until the end.

See: [02 Core concepts](02-core-concepts.md#input-and-output), [Architecture 10](architecture/10-lifecycle-and-io.md#input-and-output)

### Streaming output

Streaming output gives the caller the workload's output while it runs ([upstream glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L20)). Use it for long commands or when the host must react to output.

See: [02 Core concepts](02-core-concepts.md#input-and-output), [Architecture 10](architecture/10-lifecycle-and-io.md#input-and-output)

### PTY

A PTY (pseudo-terminal) lets a workload behave as if it ran in an interactive terminal ([upstream glossary](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L21)). Which backends offer it differs by SDK and by one-shot or lifecycle use ([Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L21-L26)).

See: [Architecture 10](architecture/10-lifecycle-and-io.md#input-and-output)

### Inherited stdio

**Written as:** `stdio: 'inherit'`

With inherited stdio, the workload uses the host process's own stdin, stdout and stderr, such as its console, instead of new pipes. It is supported on ProcessContainer, Bubblewrap and Seatbelt ([Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L27-L31)).

See: [Architecture 10](architecture/10-lifecycle-and-io.md#input-and-output)

### Merged stdout and stderr

**Written as:** `MergedPipes`

Merged pipes send stdout and stderr through one pipe, read as stdout. Writes keep their order in the pipe, but MXC cannot undo buffering inside the workload ([.NET API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L36-L38)). Only ProcessContainer supports it, through the Rust and .NET SDKs; other backends reject it ([OS version support](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L18-L33)).

See: [02 Core concepts](02-core-concepts.md#input-and-output), [Architecture 10](architecture/10-lifecycle-and-io.md#input-and-output)

### Timeout

**Written as:** `timeout`

`process.timeout` is the time limit for a run, in milliseconds; what `0` means depends on the backend ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L498-L504)). Set it so a stuck command cannot run forever.

See: [09 Policy cookbook](09-policy-cookbook.md#stop-a-command-that-runs-too-long), [Architecture 10](architecture/10-lifecycle-and-io.md#timeouts-and-termination)

### Probe

**Written as:** `--probe`

A probe asks what the host can do before you run anything. `wxc-exec --probe` reports ProcessContainer support as JSON without starting a process, and with a request it exits 1 when the host cannot enforce it ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L170-L171)).

See: [02 Core concepts](02-core-concepts.md#check-before-you-run), [05 Setting up MXC](05-setup.md#ask-the-executor), [L200-05](../../workshops/L200-05-pre-run-checks/README.md#goal)

### Dry run

**Written as:** `--dry-run`

A dry run parses and validates a request, then stops without running it ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L68-L70)). It catches contract and path errors early, but not problems that appear only at run time.

See: [02 Core concepts](02-core-concepts.md#check-before-you-run), [L200-05](../../workshops/L200-05-pre-run-checks/README.md#goal)

### Tier

**Written as:** `tier`, `base-container`

The tier is the kind of Windows ProcessContainer that the runtime reports, for example in `wxc-exec --probe` output. Current native execution reports only `base-container`; older AppContainer values remain readable for compatibility ([Node types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L381-L392)).

See: [05 Setting up MXC](05-setup.md#ask-the-executor)

## Backends and the OS features behind them

### ProcessContainer

**Written as:** `processcontainer`, `processContainer`

ProcessContainer is the Windows process backend. It uses the native PSEC API to run the workload in a BaseContainer, and rejects a request before creating a container if PSEC is unavailable or cannot enforce it ([networking](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L281-L286)). The `containment` value is `processcontainer`, and the backend section is `processContainer` ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L720), [models.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L75)).

See: Architecture 04 ([The PSEC contract](architecture/04-processcontainer.md#the-psec-contract), [No fallback](architecture/04-processcontainer.md#no-fallback)), [L100-01](../../workshops/L100-01-run-with-wxc-exec/README.md#goal)

### BaseContainer

BaseContainer is the Windows container that PSEC creates for a ProcessContainer workload ([filesystem](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L5)). It is related to AppContainer but not the same: network policy still maps to AppContainer capabilities ([networking](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L37-L48)), but v1.3.0 has no AppContainer fallback ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L720)).

See: [Architecture 04](architecture/04-processcontainer.md#the-psec-contract), [04 Comparison](04-comparison.md#mxc-and-appcontainer)

### PSEC

**Written as:** `CreateProcessSecurityEnvironment`

PSEC is the Windows API that creates a process security environment, `CreateProcessSecurityEnvironment`, which ProcessContainer attaches to the child process ([versioning](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L820-L830)). Which policy features work depends on the PSEC version of the Windows build.

See: Architecture 04 ([The PSEC contract](architecture/04-processcontainer.md#the-psec-contract), [OS versions and runtime probing](architecture/04-processcontainer.md#os-versions-and-runtime-probing))

### AppContainer

**Written as:** `appcontainer`

AppContainer is a Windows isolation feature for apps ([Microsoft Learn](https://learn.microsoft.com/en-us/windows/win32/secauthz/appcontainer-isolation)). ProcessContainer is related to it but not the same: its network policy still maps to AppContainer capabilities ([networking](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L37-L48)), but v1.3.0 has no AppContainer fallback ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L720)). `appcontainer` was an alias of `processcontainer` in the 0.9 contract, and the 1.0.0 contract does not accept it ([policy 0.9.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/0.9.0/policy.md?plain=1#L125-L129), [policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L123-L131)).

See: [04 Comparison](04-comparison.md#mxc-and-appcontainer)

### IsolationSession

**Written as:** `isolation_session`, `isolationSession`

IsolationSession is a Windows backend that runs the workload as a fresh Windows agent account in its own OS session, so its actions do not touch the caller's user state ([design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L7-L12)). Probe output tells whether the host has it ([availability](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L41-L44)). The `containment` value is `isolation_session`, and the backend section is `isolationSession` ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L726), [models.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L80)).

See: Architecture 05 ([What an isolation session is](architecture/05-isolationsession.md#what-an-isolation-session-is), [When it is available](architecture/05-isolationsession.md#when-it-is-available)), [L300-02](../../workshops/L300-02-isolation-session/README.md#goal)

### Agent account (IsolationSession)

The agent account is the Windows user account that the OS creates for an isolation session, with an opaque OS-assigned name ([design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L59-L62)). Create-and-run gets a fresh account for each run; with the lifecycle, the session and its account stay for several runs until you remove them ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L726)). The workload acts as this account, not as you.

See: [Architecture 05](architecture/05-isolationsession.md#what-an-isolation-session-is)

### WSLc

**Written as:** `wslc`

WSLc is the backend that runs a Linux container on Windows through the WSL container SDK. It is a stable backend with no experimental opt-in, but it needs WSL 3.0.5 or later and the WSLC SDK, and Rust builds need the `wslc` feature ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L7-L19)).

See: [Architecture 06](architecture/06-wslc.md#requirements), [L300-03](../../workshops/L300-03-wslc/README.md#goal)

### WSLC SDK (`wslcsdk.dll`)

**Written as:** `wslcsdk.dll`

The WSLC SDK is the client library, `wslcsdk.dll`, that MXC uses to talk to WSL. It is separate from MXC and must sit in the same folder as the running executable ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L18)).

See: [Architecture 06](architecture/06-wslc.md#requirements), [05 Setting up MXC](05-setup.md#step-3-get-the-executors)

### WSLc built-in proxy and gateway

**Written as:** `mxc-wslc-gateway`

When a WSLc policy filters outbound traffic, MXC adds a gateway container that runs a proxy and DNS server. The workload joins only an internal network with no route out, and its proxy variables point at the gateway ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L547-L562)).

See: Architecture 06 ([The built-in proxy](architecture/06-wslc.md#the-built-in-proxy), [Networking](architecture/06-wslc.md#networking))

### `host.wslc.internal`

**Written as:** `host.wslc.internal`

`host.wslc.internal` is the name a WSLc workload uses to reach TCP services on Windows `127.0.0.1` when host loopback is allowed. Egress rules do not apply to it ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L606-L611)).

See: [Architecture 06](architecture/06-wslc.md#host-loopback-port-mappings-and-a-custom-proxy)

### Bubblewrap

**Written as:** `bubblewrap`, `bwrap`

Bubblewrap is the default Linux backend. It uses `bwrap` and Linux user namespaces, so it needs neither root nor a container runtime ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L5-L10)).

See: [Architecture 07](architecture/07-linux-backends.md#bubblewrap), [L300-04](../../workshops/L300-04-linux-backends/README.md#goal)

### User namespace

A user namespace is a Linux kernel feature that gives a process its own user and group IDs, so an unprivileged user can build a sandbox. Bubblewrap depends on it ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L728)), and some distributions restrict it, which is a common cause of Bubblewrap failures.

See: [Architecture 07](architecture/07-linux-backends.md#bubblewrap), [10 Troubleshooting](10-troubleshooting.md#getting-more-information)

### seccomp

seccomp is the Linux kernel feature that filters system calls. Bubblewrap always applies a seccomp filter: it blocks unlisted socket families and io_uring, and the launch is aborted if the filter cannot be installed ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L287-L293)).

See: [Architecture 07](architecture/07-linux-backends.md#seccomp-and-capabilities)

### slirp4netns

**Written as:** `slirp4netns`

slirp4netns is a Linux tool that Bubblewrap uses to connect the sandbox's private network namespace to the network. Bubblewrap needs it, with iptables rules inside the namespace, for its network-enabled private-namespace modes ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L65-L71)). The isolated mode does not use it: that mode is only `--unshare-net` ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L837-L843)).

See: [Architecture 07](architecture/07-linux-backends.md#network-modes-inside), [05 Setting up MXC](05-setup.md#step-3-get-the-executors)

### LXC

**Written as:** `lxc`

LXC is a Linux backend that runs the workload in an LXC system container. It needs LXC 5.0 or later and root, except for a request with no `network` section on a host set up for unprivileged LXC ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L37-L45)).

See: Architecture 07 ([LXC](architecture/07-linux-backends.md#lxc), [Unprivileged containers](architecture/07-linux-backends.md#unprivileged-containers))

### Seatbelt

**Written as:** `seatbelt`, `profileOverride`

Seatbelt is the macOS backend, run by `mxc-exec-mac`. It needs macOS 15 or later and applies a generated sandbox profile with `sandbox_init()` ([Seatbelt guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L12-L23)). `profileOverride` replaces the generated profile with raw TinyScheme, so the `filesystem`, `network` and `ui` policy no longer shapes the profile; MXC still appends its two process-cleanup rules ([Seatbelt guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L367)).

See: Architecture 08 ([At a glance](architecture/08-macos-backend.md#at-a-glance), [The generated profile](architecture/08-macos-backend.md#the-generated-profile), [`profileOverride`](architecture/08-macos-backend.md#profileoverride))

### Windows Sandbox

**Written as:** `windows_sandbox`, `windowsSandbox`

Windows Sandbox is an experimental backend that needs `--experimental`. Each create-and-run uses a fresh, disposable VM, and lifecycle use goes through a detached host daemon ([Windows Sandbox guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L7-L18)). The `containment` value is `windows_sandbox`, and the backend section is `windowsSandbox` ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L721), [models.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L77)).

See: [Architecture 09](architecture/09-experimental-backends.md#windows-sandbox), [L400-07](../../workshops/L400-07-windows-sandbox/README.md#goal)

### MicroVM (NVX)

**Written as:** `microvm`

MicroVM is an experimental backend that uses the signed NVX agent bundle to run commands in a Linux guest. In v1.3.0 it is available only on Windows x64 ([NVX guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L5-L12)).

See: [Architecture 09](architecture/09-experimental-backends.md#microvm-nvx), [L400-08](../../workshops/L400-08-microvm-hyperlight/README.md#goal)

### Hyperlight

**Written as:** `hyperlight`

Hyperlight is an experimental backend that boots a Unikraft guest in a Hyperlight micro-VM, on Linux KVM or Windows WHP ([Hyperlight guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L5-L8)). It is experimental on every OS ([backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L63-L67)).

See: [Architecture 09](architecture/09-experimental-backends.md#hyperlight), [L400-08](../../workshops/L400-08-microvm-hyperlight/README.md#goal)

### Windows 365 for Agents

**Written as:** `w365_agents`, `w365Agents`

Windows 365 for Agents is an experimental backend ([backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L88-L94)) that runs the workload on a Cloud PC. It works only for an approved tenant and supports only the lifecycle, not create-and-run ([W365 guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L5-L16)). The `containment` value is `w365_agents`, and the backend section is `w365Agents` ([W365 guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L327), [models.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L82)).

See: [Architecture 09](architecture/09-experimental-backends.md#windows-365-for-agents)

### Nanvix

Nanvix was the earlier runtime behind the `microvm` backend. In v1.3.0 it is not available; `microvm` uses the signed NVX runtime instead ([Nanvix page](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nanvix/nanvix.md?plain=1#L3-L8)).

See: [Architecture 09](architecture/09-experimental-backends.md#nanvix)

## Learning Mode and diagnostics

### Learning Mode

Learning Mode records the accesses that a workload attempts, so you can decide what to grant. Deny and record keeps the policy and records only the accesses it blocks; allow and record allows every access and records it ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L22-L42)). It works on Windows ProcessContainer and on macOS Seatbelt ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L16-L18)); the Linux backends have none in v1.3.0.

See: [02 Core concepts](02-core-concepts.md#learning-mode), [Architecture 11](architecture/11-learning-mode-internals.md#where-learning-mode-exists), [L300-01](../../workshops/L300-01-learning-mode/README.md#goal)

### `captureDenials`

**Written as:** `captureDenials`, `captureDenials.mode`

`captureDenials` is the request setting that turns Learning Mode on. Its `mode` is `block` (the default, deny and record) or `allow` (allow and record) ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L172-L176)). On Seatbelt it needs `1.1.0-alpha`, so the typed V1 settings cannot turn it on there ([Seatbelt guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L412-L420)).

See: [Architecture 11](architecture/11-learning-mode-internals.md#two-capabilities-two-modes), [L300-01](../../workshops/L300-01-learning-mode/README.md#goal)

### Deny and record, allow and record

**Written as:** `learningModeLogging`, `permissiveLearningMode`

Deny and record (`learningModeLogging`) keeps every access denied and records each failed check. Allow and record (`permissiveLearningMode`) allows every access and records it, which turns off deny by default for the whole run ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L44-L56)). Never use allow and record with untrusted code.

See: [Architecture 11](architecture/11-learning-mode-internals.md#two-capabilities-two-modes)

### `--audit`

**Written as:** `--audit`, `--audit-verbose`

`wxc-exec --audit` is a developer option for ProcessContainer that runs the workload in allow and record and then suggests a policy. It turns off the sandbox's protection and cannot be combined with `captureDenials` ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L100-L104)), so use it only on your own code.

See: [Architecture 11](architecture/11-learning-mode-internals.md#wxc-exec---audit), [L300-01](../../workshops/L300-01-learning-mode/README.md#5-let-wxc-exec-suggest-a-policy)

### Denial records

**Written as:** `denials.json`

Denial records are the files Learning Mode writes: `denials.<run-id>.json` lists the denied resources and their access ([output format](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L178-L184)), and a `.verbose.json` sibling keeps the redacted raw details ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L402-L407)). `--audit` names them `denials.json` and `denials.verbose.json`.

See: Architecture 11 ([The output files](architecture/11-learning-mode-internals.md#the-output-files), [`wxc-exec --audit`](architecture/11-learning-mode-internals.md#wxc-exec---audit))

### Adjusted request (`Adjusted_*.json`)

**Written as:** `Adjusted_*.json`

After an `--audit` run, `wxc-exec` writes `Adjusted_<file name>`: a copy of the request with the recorded reads and writes added as grants. It skips some paths, including anything in the folder you ran it from, so review it before you use it.

See: [Architecture 11](architecture/11-learning-mode-internals.md#how-adjusted_json-is-derived), [L300-01](../../workshops/L300-01-learning-mode/README.md#5-let-wxc-exec-suggest-a-policy)

### Trace (ETL)

**Written as:** `retainEtl`, `etlPath`

On Windows, Learning Mode first records an ETW trace (`.etl`) and then decodes it into the denial records. MXC deletes the trace after analysis unless `captureDenials.retainEtl` is `true` ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L586-L592)).

See: [Architecture 11](architecture/11-learning-mode-internals.md#the-etl-and-its-cleanup)

### Error envelope

**Written as:** `error`

The error envelope is the JSON shape in which MXC reports a failure: an `error` object with a closed `code` and a message, plus optional fields ([mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L326-L334)). Programs should branch on `code`, not on the message text.

See: [Architecture 12](architecture/12-diagnostics-and-telemetry.md#the-error-envelope)

### Error code

**Written as:** `malformed_request`, `policy_validation`, `backend_unavailable`, `backend_error`

An error code is the value of `code` in the error envelope, one of 12 fixed names such as `malformed_request`, `policy_validation`, `backend_unavailable` and `backend_error` ([mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L17-L49)). The code tells you the kind of fault: a caller fault, which exits 1, or a host fault (`backend_unavailable`) or a runtime fault (`backend_error`), which exit -1 ([mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L53-L61)).

See: [10 Troubleshooting](10-troubleshooting.md#the-error-codes), [L200-05](../../workshops/L200-05-pre-run-checks/README.md#goal)

### Exit code

An executor's exit code is the workload's own code when it runs, but MXC errors also map to exit codes: caller faults to `1`, and `backend_unavailable` and `backend_error` to `-1` ([mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L52-L60)). Because a workload can exit with the same numbers, read the error output too.

See: [L200-05](../../workshops/L200-05-pre-run-checks/README.md#goal), [10 Troubleshooting](10-troubleshooting.md#the-error-codes)

### `--debug`

**Written as:** `--debug`

`--debug` makes an executor print MXC's diagnostic output ([README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L109-L119)). In this guide's runs, it showed each stage of a run, such as parsing, the backend runner it chose and the sandbox spec ([Architecture 01](architecture/01-overview-and-layers.md#what-the-executors-show)). Use it to see where a request stops.

See: [Architecture 12](architecture/12-diagnostics-and-telemetry.md#debug-output), [Architecture 01](architecture/01-overview-and-layers.md#what-the-executors-show)

### `--log-file`

**Written as:** `--log-file`

`--log-file <path>` writes diagnostics and structured audit records to a file, without the diagnostic console ([diagnostics](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L35-L41)). The output is redacted, but it still shows paths and policy shape, so treat it as sensitive ([diagnostics](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L325-L329)).

See: [Architecture 12](architecture/12-diagnostics-and-telemetry.md#--log-file), [10 Troubleshooting](10-troubleshooting.md#getting-more-information)

### Diagnostic console

**Written as:** `MXC_DIAG_CONSOLE`, `mxc-diagnostic-console.exe`

The diagnostic console (`mxc-diagnostic-console.exe`) shows MXC's diagnostic output live. Setting `MXC_DIAG_CONSOLE=1` turns on that output and adds deny-and-record Learning Mode; the pipe also needs `MXC_DIAG_PIPE_TOKEN` ([diagnostics](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L35-L41)).

See: [Architecture 12](architecture/12-diagnostics-and-telemetry.md#mxc_diag_console-and-the-diagnostic-console)

### Required diagnostic events

Required diagnostic events are the four telemetry events that MXC sends to keep it secure and up to date. No consent and no MXC setting turns them off ([telemetry](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L13-L22)). Only supported Windows builds send them; debug builds do not ([telemetry](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L34)). Requests using `0.9.0-alpha`, `1.0.0` or `1.1.0-alpha` send only these four ([telemetry](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L36)).

See: [Architecture 12](architecture/12-diagnostics-and-telemetry.md#required-events-on-windows), [02 Core concepts](02-core-concepts.md#diagnostics-and-telemetry)

### Telemetry consent

**Written as:** `--telemetry-consent`, `AllowTelemetry`

Telemetry consent governs only optional telemetry, which applies to internal requests without source-contract attribution, not to requests that use `0.9.0-alpha`, `1.0.0` or `1.1.0-alpha` ([consent design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry-consent-design.md?plain=1#L12-L15)). `wxc-exec --telemetry-consent` and the machine policy `AllowTelemetry` act on it ([telemetry](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L40-L44)).

See: Architecture 12 ([Optional telemetry and consent](architecture/12-diagnostics-and-telemetry.md#optional-telemetry-and-consent), [An inconsistency in the upstream documents](architecture/12-diagnostics-and-telemetry.md#an-inconsistency-in-the-upstream-documents))

## GitHub Copilot and administration

### Local sandboxing

Local sandboxing is the GitHub Copilot feature that runs the agent's commands on your machine inside a sandbox ([GitHub Docs](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#local-sandboxing)). It is powered by MXC and is generally available in Copilot CLI, the Copilot app and VS Code sessions using Agent Host ([GitHub Changelog](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/)).

See: 06 GitHub Copilot and MXC ([Where Copilot uses MXC](06-github-copilot-and-mxc.md#where-copilot-uses-mxc), [How Copilot uses MXC](06-github-copilot-and-mxc.md#how-copilot-uses-mxc)), [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.md#goal)

### Cloud sandbox

A cloud sandbox runs Copilot's agent in a remote environment instead of on your machine ([GitHub Docs](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-sandboxes#cloud-sandboxes-and-local-sandboxing)). It is not MXC; MXC is behind local sandboxing only.

See: [04 Comparison](04-comparison.md#copilots-cloud-sandbox-and-local-sandboxing)

### The `/sandbox` command

**Written as:** `/sandbox`, `--sandbox`

`/sandbox` controls local sandboxing from inside Copilot. In Copilot CLI, `/sandbox enable` turns it on and keeps it on in future sessions ([GitHub Docs](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#enabling-local-sandboxing)), and `/sandbox enable session` or the start-up option `--sandbox` turns it on for one session only (`copilot help sandbox`, Copilot CLI 1.0.129). The CLI's `/sandbox policy` shows the effective paths, network settings and capabilities ([Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing#sandbox-commands)). In the Copilot app, `/sandbox on` or `/sandbox off` changes only the current session ([GitHub Docs](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#enabling-local-sandboxing)). VS Code has its own control for the current session ([VS Code docs](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_control-sandboxing-for-the-current-session)).

See: [06 GitHub Copilot and MXC](06-github-copilot-and-mxc.md#how-copilot-uses-mxc), [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.md#goal)

### Managed settings and the `sandbox` key

**Written as:** `sandbox`

Managed settings let an enterprise set Copilot options centrally. The `sandbox` key enforces minimum local sandbox restrictions for Copilot CLI, VS Code Agent Host sessions and the Copilot app ([GitHub Docs](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox)); it needs Copilot CLI 1.0.93, VS Code 1.141.0 or the Copilot app 1.1.26 or later.

See: [06 GitHub Copilot and MXC](06-github-copilot-and-mxc.md#managed-settings), [07 Enterprise governance](07-enterprise-governance.md#github-copilots-managed-settings), [L400-05](../../workshops/L400-05-copilot-managed-settings/README.md#goal)

### `learningMode` (managed settings)

**Written as:** `sandbox.learningMode`

`learningMode` in the `sandbox` key is `deny` (the default) or `allow` ([GitHub Docs](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxlearningmode)). They correspond to MXC's deny and record and allow and record; `allow` can be set only through native Windows device management, and the setting is Windows-only. This guide has not tested it.

See: [06 GitHub Copilot and MXC](06-github-copilot-and-mxc.md#retries-bypasses-and-learning-mode)

### Agent Host (VS Code)

VS Code describes the Agent Host as "a dedicated process that runs agent harnesses and manages their sessions"; it can also run next to the workspace on another machine ([VS Code docs](https://code.visualstudio.com/docs/agents/concepts/agent-host)). Local sandboxing is generally available in VS Code sessions using Agent Host ([GitHub Changelog](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/)).

See: [06 GitHub Copilot and MXC](06-github-copilot-and-mxc.md#where-copilot-uses-mxc)

### Microsoft Copilot SDK

**Written as:** `permissions.sandbox`, `SandboxConfig`

The Microsoft Copilot SDK (formerly GitHub Copilot SDK) lets you build your own agent on Copilot. Its `permissions.sandbox` option is experimental: `SandboxConfig` is marked `@experimental` in Copilot SDK 2.0.16 ([rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L50961-L50962)).

See: [06 GitHub Copilot and MXC](06-github-copilot-and-mxc.md#your-own-agent)

### MCP server

An MCP server gives an AI app tools over the Model Context Protocol. Copilot's local sandboxing includes local MCP servers by default, but never sandboxes remote ones; with MXC you can also run a local MCP server under your own policy.

See: [06 GitHub Copilot and MXC](06-github-copilot-and-mxc.md#how-copilot-uses-mxc), [L400-02](../../workshops/L400-02-mcp-server-sandbox/README.md#goal)

### Intune MXC policy

Microsoft Learn describes managing MXC through Intune; it is in private preview, and support varies by agent and scenario ([Microsoft Learn](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/#get-started-with-mxc)).

See: [07 Enterprise governance](07-enterprise-governance.md#intunes-mxc-policy)

### AgentGovernance CSP

The AgentGovernance CSP is a Windows device-management interface. Microsoft Learn says that it "contains some settings that are under development and only applicable for Windows Insider Preview builds" ([Microsoft Learn](https://learn.microsoft.com/en-us/windows/client-management/mdm/agentgovernance-csp)). Its page does not mention MXC, and this guide does not connect it to MXC.

See: [07 Enterprise governance](07-enterprise-governance.md#the-agentgovernance-csp)

### MXC machine policy (`HKLM\SOFTWARE\Policies\Mxc`)

**Written as:** `WslcAllowedImageRegistries`, `AllowTelemetry`

MXC reads machine-wide settings from `HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Mxc`, which only an administrator can write ([registry_policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/registry_policy.rs#L8-L11)). The documented values are `WslcAllowedImageRegistries`, the allowlist of registries WSLc may pull images from ([allowlist policy](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-registry-allowlist-policy.md?plain=1#L9-L15)), and `AllowTelemetry`, which limits optional telemetry only ([telemetry](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L44)).

See: [07 Enterprise governance](07-enterprise-governance.md#mxcs-machine-policy)

## Next steps

- [Terminology](reference/terminology.md): the English and Japanese words for each term.
- [02 Core concepts](02-core-concepts.md): how the main terms fit together.
- [11 FAQ](11-faq.md): short answers to questions about MXC and this guide.
- [Cheat sheet](reference/cheat-sheet.md): the flags, request fields and SDK calls that the entries mention.
