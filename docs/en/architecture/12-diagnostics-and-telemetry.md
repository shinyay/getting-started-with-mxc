# Diagnostics and telemetry

English | [日本語](../../ja/architecture/12-diagnostics-and-telemetry.md)

> **Level:** L300–L400 · **Reading time:** about 20 minutes · **Based on:** MXC v1.3.0

This page explains what MXC tells you about a run and where it says it: the JSON error and warning lines that executors write, the prose you get with `--debug`, the local audit records in a log file or the diagnostic console, and the Windows telemetry that MXC sends to Microsoft. It is for readers who build tools on top of `wxc-exec` or the SDKs and need to parse failures, collect logs or explain data collection to their users. Read [Diagnostics and telemetry in 02 Core concepts](../02-core-concepts.md#diagnostics-and-telemetry) first; for denial capture, see [11 Learning Mode internals](11-learning-mode-internals.md).

## Three things that are easy to confuse

MXC has three separate output mechanisms. They use different channels, are turned on in different ways and have different privacy rules.

| | Structured diagnostics | Local audit records | Telemetry |
|---|---|---|---|
| What | One JSON object per line: `{"error":…}` or `{"warning":…}` | One JSON object per line that starts with `{"event":"mxc.` | ETW events of the `Microsoft.MXC` TraceLogging provider |
| Where | stderr of the executor (errors of state-aware operations other than `exec` go to stdout, see below) | Only the `--log-file` file and the `MXC_DIAG_CONSOLE` pipe; never stdout | Windows ETW; routed to Microsoft only on eligible builds |
| Turned on by | Always on | Attaching a sink | The build; nothing in the request |
| Consent | Not applicable | No consent gate; nothing leaves the host | Required events need no consent |
| Source | [v1.1.0 release](https://github.com/microsoft/mxc/releases/tag/v1.1.0), [script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L198-L224) | [audit.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/audit.rs#L4-L10), [diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L227-L236) | [telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L13-L22) |

Two names overlap. The local audit record `mxc.ProcessExited` ([audit.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/audit.rs#L71-L84)) and the telemetry event `MXC.ProcessExited` ([mxc_telemetry](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_telemetry/mod.rs#L462)) are different things. The architecture document states that the ETW requirements are met by ETW events, not by the local audit log ([telemetry architecture](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md?plain=1#L9-L14)), and that enabling a local sink does not enable ETW ([telemetry architecture](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md?plain=1#L198-L200)).

```mermaid
flowchart LR
    W[Workload] -->|stdout, stderr| C[Caller]
    X[wxc-exec] -->|error and warning JSON on stderr| C
    X -->|"prose with --debug, one-shot"| C
    X -->|prose and audit records| F["--log-file file"]
    X -->|prose and audit records, token required| P[Diagnostic console pipe]
    X -->|Required events| E[Microsoft.MXC ETW provider]
```

<!-- figure:A12 -->
![Figure A12: Errors, audit records and telemetry take separate paths, each turned on differently](../../../assets/figures/en/output-channels.svg)

<details>
<summary>Description of Figure A12</summary>

Where wxc-exec's output goes, as wxc-exec in the middle and four frames on the left and right. The highlighted box in the middle is wxc-exec, the MXC executor; the workload's own stdout and stderr flow to the caller unchanged. On the left is what reaches the caller's streams. The first frame is structured diagnostics, which are always on: one {"error":…} or {"warning":…} per line, on stderr; errors of state-aware operations, except exec, go to stdout; the exit status is 1 for caller faults and -1 for host and runtime faults. The second is the diagnostic prose: with --debug, a one-shot prints it on stdout; without it, the prose is held and printed on stderr only when the request is refused before launch. On the right is what goes to a file, a pipe or ETW. The first frame is local audit records: {"event":"mxc.…"} lines, written only to the --log-file file and the diagnostic console pipe, which needs MXC\_DIAG\_CONSOLE=1 and MXC\_DIAG\_PIPE\_TOKEN; they never go to stdout, and nothing leaves the host. The second is telemetry: ETW events of the Microsoft.MXC provider; Required events need no consent, they are routed to Microsoft only on eligible builds, and no request setting changes that. A band at the bottom says that similar names are different things: mxc.ProcessExited is a local audit record and MXC.ProcessExited a telemetry event, and attaching a local sink does not turn on ETW.

</details>
<!-- /figure:A12 -->

## Errors that callers see

### The error envelope

Since v1.1.0, executors report errors and warnings as structured JSON on stderr, "so callers can inspect codes instead of matching prose" ([v1.1.0 release](https://github.com/microsoft/mxc/releases/tag/v1.1.0)). The wire shape is `{"error":{…}}` with a closed `code`, a `message`, and the optional fields `details`, `operation`, `nativeCode` and `remediation`, each left out when it has no value ([mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L326-L348)). The 12 codes are listed in [mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L17-L32), and their meanings in [the container lifecycle design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L920-L935); [02 Core concepts](../02-core-concepts.md#check-before-you-run) lists the common ones.

The exit status follows the code: every caller fault exits with 1, and `backend_unavailable` and `backend_error` exit with -1 ([mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L52-L73)). Branch on the code, not on the status or the message.

This request names a contract version that does not exist:

<!-- mxc-config: invalid -->
```json
{"version":"9.9.9","containment":"processcontainer","process":{"commandLine":"cmd.exe /c echo hello"}}
```

`wxc-exec.exe bad-version.json` exited with 1, wrote nothing to stdout and wrote this to stderr:

```text
Configuration parse error: Unsupported contract version. Registered versions are: 0.9.0-alpha, 1.0.0, 1.1.0-alpha
{"error":{"code":"malformed_request","message":"Configuration parse error: Unsupported contract version. Registered versions are: 0.9.0-alpha, 1.0.0, 1.1.0-alpha"}}
```

The first line is not part of the envelope. When `wxc-exec` refuses a one-shot request before the workload starts, it first prints its buffered diagnostic log to stderr and then the envelope. That happens when the request does not parse ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1267-L1285)) and when the engine refuses it while choosing a runner ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1497-L1510)), which is where ProcessContainer checks whether it can enforce the policy ([run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L196-L203)). On 2026-12-22, a request whose `readonlyPaths` held a path that is not fully qualified printed a host-path warning and the "SECTION: Request simplified" lines on stderr before its `policy_validation` envelope. A parser on stderr should therefore look for the line that starts with `{"error":` instead of reading the whole stream as JSON. A policy with the wrong type failed while the JSON was decoded, with `malformed_request` and a field path ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L373-L380), [config_deserialize.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_deserialize.rs#L147-L152)): ``Invalid configuration at `filesystem.readwritePaths`: invalid type: string "notalist", expected a sequence``.

### Where the envelope goes

| Situation | Envelope goes to | Source |
|---|---|---|
| One-shot request that fails to parse | stderr, then exit | [main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L784-L801) |
| One-shot run that fails in the backend | stderr, on a new line, after the workload's own stderr | [script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L154-L167) |
| State-aware operation (`--operation`) | stdout, because stdout carries the response envelope | [main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L526-L532) |
| State-aware `exec` | stderr, because stdout belongs to the workload | [main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L526-L532) |

A backend failure takes its code from the failure phase, so a refused policy is `policy_validation` and a missing host dependency is `backend_unavailable`; everything else is `backend_error`, which may add `extended_error` ([script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L157-L189)). On the console, `details` is removed ([script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L191-L196)). Warnings are written on success too, one `{"warning":{"message":…}}` per line ([script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L198-L224)). The SDKs turn these codes into their own error types; see [10 Lifecycle and I/O](10-lifecycle-and-io.md).

## Debug output

Executors keep stdin, stdout and stderr for the workload, and `--debug` adds MXC's own output ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L109-L116)). Internally, `wxc-exec` chooses a logger mode ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L383-L401)):

| Request | Logger | Effect |
|---|---|---|
| One-shot, no `--debug` | Buffer | The prose is kept in memory. It is printed on stderr only when the request is refused before launch, not on success and not when the run itself fails ([script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L154-L155)) |
| One-shot, `--debug` | Console | The prose is printed while the request runs |
| State-aware, with or without `--debug` | Buffer | `--debug` cannot write prose to stdout; a unit test checks this ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L2168-L2191)) |

With `--debug`, the one-shot request below printed the following, and stderr stayed empty. The prose went to stdout, mixed with the workload's `hello`:

```json
{"version":"1.0.0","containment":"processcontainer","process":{"commandLine":"cmd.exe /c echo hello"}}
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
process created (PID: 37476)
hello
Runner completed in 842ms
Exit code: 0 (0x00000000)
```

So use `--debug` by hand, not in a tool that parses the workload's stdout. The sections follow the path that [04 ProcessContainer](04-processcontainer.md) describes: build the process security environment spec, load `processmodel.dll`, then launch.

## Log file and diagnostic console

### `--log-file`

`--log-file <path>` appends the diagnostic prose and the audit records to a file and creates it if needed; it needs no pipe or token ([diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L35-L41)). If the file cannot be opened, `wxc-exec` writes a warning envelope and continues ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L396-L400)). The log holds the redacted input, the parsed request, sandbox spec details, process lifecycle and section markers ([diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L206-L212)). Environment values become `<redacted>` and the command is cut to 200 characters ([diagnostic.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/diagnostic.rs#L158-L163)). Treat the file as sensitive anyway: it still shows paths, capabilities and the shape of the policy ([diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L325-L329)).

The success run and the bad-version run, both with `--log-file diag.log`, left 88 lines. Stdout and stderr were the same as without the flag. These are its audit records, with the `[<unix-seconds>]` stamp removed, and one prose line as written:

```text
{"event":"mxc.PolicyHash","backend":"processcontainer","policy_hash":"sha256:c0843634538d6b6bd76661215cfa6d75ec0da39f2d43c326262667b4d5ede919","config_schema_version":"1.0.0"}
{"event":"mxc.NetworkPolicyApplied","backend":"processcontainer","identity":"redacted","tier":"base-container","enforcement_mode":"capabilities","default_policy":"block","proxy_port":0,"firewall_rules_created":0,"firewall_applied":false,"status":"success"}
{"event":"mxc.ProcessExited","backend":"processcontainer","identity":"redacted","tier":"base-container","pid":30120,"exit_code":0}
{"event":"mxc.SandboxTornDown","backend":"processcontainer","identity":"redacted","tier":"base-container","pid":30120,"status":"success","firewall_rules_removed":0,"firewall_removal_ok":true,"bfs_removed":false,"proxy_stopped":false,"preserve_policy":false,"container_released":false}
{"event":"mxc.ConfigRejected","correlation_id":"70a406f6","backend":"unknown","reason":"schema_violation"}
[1797917052] Script code length: [1797917052] 21[1797917052]
```

- The first four records come from the success run and the last from the rejected one. A rejected request has no sandbox identity yet, so `mxc.ConfigRejected` carries a `correlation_id` instead ([diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L221-L225)).
- There are eight record types, from `mxc.ProcessExited` to `mxc.SandboxIdentity`. Every record starts with the `event` key, holds only strings, integers and booleans, and never holds config values, paths, command lines or raw UPNs ([audit.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/audit.rs#L12-L43)).
- The documentation says that the file sink prepends one `[<unix-seconds>]` stamp and a space to each line ([telemetry architecture](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md?plain=1#L581-L586)). On 2026-12-22 the audit lines had one stamp each, but prose lines that are written in pieces had a stamp before every piece, as in the last line above. Match `{"event":"mxc.` after the stamp, as the documentation suggests ([telemetry architecture](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md?plain=1#L588-L600)), and do not parse the prose.

### `MXC_DIAG_CONSOLE` and the diagnostic console

The second sink is a named pipe to `mxc-diagnostic-console.exe`, a process that you start yourself ([diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L245-L257)). In the v1.3.0 release files that we used, it sits next to `wxc-exec.exe`. Both processes need the same `MXC_DIAG_PIPE_TOKEN`: at least 32 hex characters, for example from `[guid]::NewGuid().ToString("N")` ([diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L16-L33)). Without a valid token, `wxc-exec` refuses the pipe and runs the workload without it ([diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L56-L63)). With `MXC_DIAG_CONSOLE=1` and no token, the run printed `hello` and this line on stderr:

```text
[MXC Diagnostics] Refusing an unauthenticated diagnostic pipe; set MXC_DIAG_PIPE_TOKEN to a high-entropy token.
```

`MXC_DIAG_CONSOLE=1` does more than open a pipe. For a Windows ProcessContainer run, `wxc-exec` adds the `learningModeLogging` capability so that denied access checks are recorded and still denied ([diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L71-L80), [diagnostic.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/diagnostic.rs#L148-L155)). The console reads those ETW events in real time, which needs elevation, and its `--collect` option saves rendered logs, not ETL files or denial JSON ([diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L82-L93)). For saved denial reports, use `captureDenials` or `--audit`, described in [11 Learning Mode internals](11-learning-mode-internals.md).

## Telemetry

### Required events on Windows

The provider is `Microsoft.MXC`, written with the Rust `tracelogging` crate; on other platforms every function is a no-op ([mxc_telemetry](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_telemetry/mod.rs#L4-L16)). For all supported contracts (`0.9.0-alpha`, `1.0.0` and `1.1.0-alpha`), MXC collects four Required events ([telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L13-L22)):

| Event | Purpose | Defined at |
|---|---|---|
| `MXC.ExecutionStart` | Start of an execution or lifecycle operation | [mod.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_telemetry/mod.rs#L222) |
| `MXC.ExecutionEnd` | End of an execution or lifecycle operation | [mod.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_telemetry/mod.rs#L288) |
| `MXC.Error` | A categorized failure | [mod.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_telemetry/mod.rs#L356) |
| `MXC.ProcessExited` | A process exit | [mod.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_telemetry/mod.rs#L462) |

- They need no consent and no opt-in in the request, and no MXC setting or registry key controls them ([telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L22)).
- Omitting `telemetry`, setting `telemetry.enabled` to `false`, withdrawing consent or configuring administrative policy does not turn them off. Other events are not collected for these contracts ([telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L36-L38)).
- Collection happens only on supported Windows builds that are routed for Microsoft telemetry. Release builds from source use the bundled signed telemetry component; debug builds are not routed, and an empty `MXC_TELEMETRY_COMPONENT_PATH` builds a release without routing. macOS and Linux have no telemetry ([telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L34)).
- `MXC.Error` carries a category such as `config_error` or `policy_error` and the exit code, never the message text, because messages can contain paths or user names ([telemetry architecture](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md?plain=1#L301-L317)).
- MXC itself only writes ETW events; it does not start a collection session or contact a network service ([telemetry architecture](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md?plain=1#L152-L157)).

The v1.1.0 release made these four events Required for all supported contracts ([v1.1.0 release](https://github.com/microsoft/mxc/releases/tag/v1.1.0)). Products that embed MXC should cover this collection in their own privacy disclosures ([telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L26-L30)).

### Optional telemetry and consent

Optional telemetry is left only for internal requests without source-contract attribution, not for requests that use a supported contract ([telemetry consent design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry-consent-design.md?plain=1#L12-L15)). For those, every event needs all four conditions at the moment it is written ([telemetry consent design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry-consent-design.md?plain=1#L21-L34)):

1. The run asks for telemetry.
2. The user granted consent for the current version.
3. Administrative policy does not block it. Policy can only block, never opt a user in.
4. The platform and the provider are available.

Anything else (no answer, "No", withdrawal, broken state or a read failure) means no optional telemetry. The optional events contain the MXC version and channel, whether the build has debug assertions, the requested sandbox kind and the selected backend, the outcome, exit code, duration, failure category and phase, random session identifiers, and sanitized Learning Mode signatures. They do not contain commands, credentials, complete file paths, user names, workload output, raw ETL or free-form error text ([telemetry architecture](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md?plain=1#L363-L383)).

The consent APIs and `wxc-exec --telemetry-consent` remain. They read and store consent and report the policy, but they do not control the Required events ([telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L40-L44)). The [run-with-telemetry sample](https://github.com/microsoft/mxc/tree/v1.3.0/samples/run-with-telemetry) shows the consent flow in each SDK.

### An inconsistency in the upstream documents

The published `1.0.0` policy guide still says that, on Windows, emission requires consent and a permitting administrative policy ([1.0.0 policy](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L45)). The README and `docs/telemetry.md` describe the v1.3.0 behavior: Required events need neither ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L140-L157)). [02 Core concepts](../02-core-concepts.md#diagnostics-and-telemetry) records the same difference. Follow the README for v1.3.0.

## What you see, where, and how to turn it on

| What you see | Where | How to turn it on | Source |
|---|---|---|---|
| Workload output | stdout and stderr | Always | [README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L109-L116) |
| `{"error":…}` and `{"warning":…}` | stderr; stdout for errors of state-aware operations other than `exec` | Always | [main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L526-L532) |
| Diagnostic prose | stdout (one-shot) | `--debug` | [main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L383-L393) |
| Prose and audit records | A file | `--log-file <path>` | [diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L35-L41) |
| Prose, audit records and live denials | `mxc-diagnostic-console.exe` | `MXC_DIAG_CONSOLE=1` and `MXC_DIAG_PIPE_TOKEN` | [diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L16-L33) |
| Required telemetry | Windows ETW, routed to Microsoft | Eligible Windows build; cannot be turned off per request | [telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L34-L36) |

## What was verified

| What | Environment | Result |
|---|---|---|
| `wxc-exec.exe --help` | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | Lists `--debug`, `--log-file`, `--audit` and `--telemetry-consent` (2026-12-22) |
| One-shot `cmd.exe /c echo hello`, without and with `--debug` | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | Exit 0 both times. Without: stdout `hello`, stderr empty. With: prose and `hello` on stdout, stderr empty (2026-12-22) |
| Unknown version `9.9.9` | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | Exit 1, stdout empty, one prose line then `malformed_request` on stderr (2026-12-22) |
| `filesystem.readwritePaths` as a string | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | Exit 1, `malformed_request` with the field path (2026-12-22) |
| `readonlyPaths` with a path that is not fully qualified | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | Exit 1, stdout empty; on stderr a host-path warning, the "SECTION: Request simplified" lines, then `policy_validation` (2026-12-22) |
| `--log-file` with both requests | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | 88 lines; five audit records; a stamp before every piece of prose (2026-12-22) |
| `MXC_DIAG_CONSOLE=1` without a token | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | Exit 0, `hello`, refusal line on stderr (2026-12-22) |
| A debug build from `build.bat --debug --x64`, with `--debug` | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 built on GitHub's `windows-latest` runner ([lab L400-06](../../../workshops/L400-06-build-from-source/README.md#18-map-wxc-exec---debug-to-the-code)) | The first line is `telemetry: Required diagnostics are not collected by this build`, which the released `wxc-exec` does not print. A debug build is not eligible for Required collection ([mod.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/telemetry/mod.rs#L264-L268)) (2026-12-25) |
| ETW events, consent, lifecycle `--debug` | Not run | Taken from the documents and code linked above |

## Summary

| Topic | Remember |
|---|---|
| Error envelope | `{"error":{"code":…}}` with 12 closed codes. Exit 1 for caller faults, -1 for host and runtime faults. |
| Parsing stderr | Look for the `{"error":` line; prose may come before it. |
| `--debug` | One-shot prose goes to stdout with the workload's output. Lifecycle stays buffered. |
| Audit records | `{"event":"mxc.…"}` in `--log-file` or the console pipe only. Not ETW, no consent, nothing uploaded. |
| `MXC_DIAG_CONSOLE` | Needs `MXC_DIAG_PIPE_TOKEN`, and also turns on deny-and-record logging. |
| Required telemetry | Four events on eligible Windows builds. No consent; `telemetry.enabled: false` and policy do not stop them. |
| Optional telemetry | Only for unattributed internal requests, behind four conditions. |

## Next steps

- [11 Learning Mode internals](11-learning-mode-internals.md)
- [10 Lifecycle and I/O](10-lifecycle-and-io.md)
- [13 Walking through the source](13-walking-through-the-source.md)
