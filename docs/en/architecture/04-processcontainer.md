# ProcessContainer

English | [日本語](../../ja/architecture/04-processcontainer.md)

> **Level:** L300–L400 · **Reading time:** about 25 minutes · **Based on:** MXC v1.3.0

This page explains how the `processcontainer` backend contains a Windows process: how a request becomes a Windows BaseContainer through the process security environment (PSEC), why there is no fallback, how to read `wxc-exec --probe`, and how filesystem, network, UI and environment settings reach the OS. It also records behavior observed on a real host that the reference does not describe. It is for readers who have run a Windows request. Read [05 Setting up MXC](../05-setup.md#windows) for the host requirements and [architecture 03 (The policy model)](03-policy-model.md) for what the policy fields mean.

## The PSEC contract

ProcessContainer is built on a two-phase Windows API exported by `processmodel.dll` ([secenv.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/secenv.rs#L4-L29)):

1. `CreateProcessSecurityEnvironment` takes a "PSEC" FlatBuffer that describes the sandbox and returns an environment handle.
2. A normal `CreateProcessW` call receives that handle through `PROC_THREAD_ATTRIBUTE_SECURITY_ENVIRONMENT`, and Windows starts the process inside the environment. `CloseProcessSecurityEnvironment` tears it down.

`IsProcessSecurityEnvironmentVersionSupported` reports which PSEC versions the host knows, and a support query reports optional features such as denied paths (`FileSystemDeny`), enumeration-only paths (`FileSystemEnumerate`) and the ingress table (`NetworkIngress`) ([secenv.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/secenv.rs#L58-L73)). The runner's own summary is "the PSEC / `CreateProcessSecurityEnvironment` two-phase contract" attached to `CreateProcessW` ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L4-L7)).

The FlatBuffer is "the contract between MXC and the OS process security environment"; new features flow from the versioned request contract into the runtime model and then into that buffer ([adding OS features](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/process-container-adding-os-features.md?plain=1#L24-L40)).

## From request to process

```mermaid
flowchart TD
  A["Request JSON"] --> B["wxc-exec<br/>version-specific parsing"]
  B --> C["Eligibility<br/>can_backend_service_request:<br/>paths, PSEC present, denied paths,<br/>enumeration, services, capture"]
  C -->|"cannot enforce"| X["Rejected before any container exists"]
  C --> D["Choose the minimum PSEC version<br/>and check the host supports it"]
  D --> E["build_psec_v1_security_environment_spec<br/>capabilities, Win32k, UI mask,<br/>fs lists, network, services"]
  E --> F["CreateProcessSecurityEnvironment<br/>(or a capture session)"]
  F --> G["CreateProcessW, suspended,<br/>with the environment attribute"]
  G --> H["Assign to a job object<br/>(tree-kill, fail closed)"]
  H --> I["ResumeThread, wait, close"]
```

| Step | Code |
|---|---|
| Eligibility: one decision per request, with a message for each refusal | [`can_backend_service_request`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L503-L515), [`BaseContainerRequestDecision`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L261-L312) |
| PSEC version selection | [`supported_security_environment_version`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L653-L666) |
| Building the FlatBuffer | [`build_psec_v1_security_environment_spec`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_helpers.rs#L31-L75) |
| Creating the environment | [`spawn_base`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L955-L1006) |
| Process creation | [`create_base_process`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L1295-L1316) |
| Job object and resume | [`spawn_base`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L1148-L1215) |

The child is created suspended and resumed only after it is in a job object, so no descendant can escape the tree-kill. If the job object cannot be set up, the runner terminates the child and rejects the launch: "a sandbox that cannot be tree-killed must not run" ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L1148-L1215)). The job is created with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`, so the sandbox cannot outlive its owner ([job_object.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/job_object.rs#L4-L11)).

<!-- figure:A04 -->
![Figure A04: ProcessContainer starts a Windows process with a PSEC environment attached](../../../assets/figures/en/processcontainer-launch.svg)

<details>
<summary>Description of Figure A04</summary>

The seven steps from a ProcessContainer request to a process, placed in lanes by actor. The lanes are, from the top, the MXC runner (in wxc-exec or the SDK), processmodel.dll (the PSEC exports) and Windows (creates and runs the process). Arrows join the numbered circles in order. Step 1: the runner checks that PSEC can enforce the request. Step 2: processmodel.dll reports which PSEC versions the host supports. Step 3: the runner builds the FlatBuffer. Step 4: processmodel.dll creates the security environment. Step 5: Windows creates the process suspended. Step 6: the runner assigns it to a job object. Step 7: Windows resumes and runs it. A red band says there is no run without a job object. The process starts suspended and resumes only inside a kill-on-close job; without one, the runner ends the process and refuses the launch. The highlighted band at the bottom says there is no fallback: since v1.1.0, a request PSEC cannot enforce is refused before any container exists, with no AppContainer or DACL fallback.

</details>
<!-- /figure:A04 -->

## No fallback

Since [v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0), ProcessContainer has no filesystem-broker or host-permission fallback: "Execution and denial capture now require native PSEC support; unsupported hosts or policies are rejected before workload launch". The developer guide states the rule: "Do not fall back to AppContainer, filesystem brokering, or host-DACL mutation, or silently omit a restriction" ([adding OS features](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/process-container-adding-os-features.md?plain=1#L81-L83)). The schema says neither the schema version nor `--experimental` enables an AppContainer fallback ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L720)), and `fallback.allowDaclMutation` is accepted for compatibility and ignored ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L44)).

## OS versions and runtime probing

The reference lists the first build with Process Isolation for each Windows 11 release ([OS-version support](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L5-L12)):

| Windows 11 release | First build with Process Isolation |
|---|---|
| 24H2 | 26100.9278 |
| 25H2 | 26200.9278 |
| 26H2 | 26300.9550 |
| 26H1 | 28000.2804 |

The table is a floor, not the final answer. Optional features such as denied paths and Learning Mode capture are found by runtime probing, and "runtime probing remains authoritative" ([OS-version support](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L35-L55)). `wxc-exec --probe` shows what the host reports, without starting a process. With a request file, it exits 1 when native ProcessContainer cannot enforce the request ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L170-L173)). Output on 2026-12-22:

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
      "canBlockClipboardRead": true,
      "canBlockClipboardWrite": true,
      "canBlockInputInjection": true,
      "canBlockInputMethodChanges": true,
      "canBlockExternalUiObjects": true,
      "canBlockGlobalUiNamespace": true,
      "canBlockDesktopSwitching": true,
      "canBlockLogoffOrShutdown": true,
      "canBlockSystemParameterChanges": true,
      "canBlockDisplaySettingsChanges": true
    }
  }
}
```

| Field | Meaning |
|---|---|
| `tier` | `base-container` when native ProcessContainer can serve the request; omitted otherwise |
| `needsDaclAugmentation` | Kept for compatibility; "native PSEC never augments DACLs" |
| `error` | Present only when the request cannot be served, with the refusal message |
| `baseContainerApiPresent` | The PSEC API set is present |
| `nativeCaptureAvailable` | PSEC plus Learning Mode capture is available |
| `guardedCaptureAvailable`, `bfscfgPresent`, `bfsCompiledIn` | Always `false`; kept for compatibility |
| `baseContainerSupportsDenyPaths`, `baseContainerSupportsEnumeratePaths` | PSEC advertises denied paths and enumeration-only access |
| `baseContainerSupportsIngressHostLoopbackAllow` | Host-loopback allow and container-hosted loopback servers |
| `baseContainerSupportsIdentitylessLoopbackProxy` | A loopback proxy without `allowedProxyPeer` |
| `isolationSessionAvailable`, `hyperlightAvailable` | Other Windows backends, filled in by the engine |
| `uiCapabilities` | Which UI restrictions this build can enforce |

The meanings come from [probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/probe.rs#L13-L64) and [request_probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/request_probe.rs#L44-L61). The probe "does not replace launch-time environment, network, or PSEC-version validation" ([probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/probe.rs#L99-L101)). With the relative-path request from architecture 03, `wxc-exec --probe` exited 1, omitted `tier` and printed the same rejection in `error`.

## Filesystem

MXC passes `readwritePaths`, `readonlyPaths`, `deniedPaths` and `enumeratePaths` into the PSEC fields `fs_read_write`, `fs_read_only`, `fs_deny` and `fs_enumerate` ([base_container_helpers.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_helpers.rs#L61-L64)). Paths must be fully qualified ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L579-L585)); [architecture 03](03-policy-model.md) shows the rejection and the overlap rules.

Explicit policy is not the only source of access. A BaseContainer also gets whatever Windows ACL entries grant to `ALL_APPLICATION_PACKAGES` ([filesystem.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L5-L9)):

- These grants apply per folder; a readable parent does not mean every descendant is readable.
- An explicit `deniedPaths` rule takes precedence over them. The absence of a group grant is not a denial and does not cancel an explicit grant ([filesystem.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L15-L27)).
- The checked-in baseline was sampled on 2026-10-27 and is "an observed sample, not a Windows default-policy guarantee" ([filesystem.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L34-L41)).

## Network

PSEC applies per-container WFP egress filters, with explicit blocks winning over allows, and can point WinHTTP clients at a caller's loopback proxy. For runtimes that read proxy environment variables instead, the guide says that MXC sets `HTTP_PROXY`, `HTTPS_PROXY` and their lowercase forms ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L29-L31)). In v1.3.0, MXC removes `HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY` and `ALL_PROXY` in any letter case, and then sets only `HTTP_PROXY` and `HTTPS_PROXY` ([environment.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/environment.rs#L15), [environment.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/environment.rs#L132-L141)). [L200-02](../../../workshops/L200-02-network-policy/README.md#part-6-your-own-allowlisting-proxy) shows the variables inside a container. The guide is clear about the limit: "The containment boundary is the absence of direct internet capability" ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L26-L33)). The runner logs a warning that proxying is best-effort for stacks other than WinHTTP ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L694-L700)).

- `ingress.default: "allow"` adds the `privateNetworkClientServer` capability, which allows private-network traffic in both directions; ProcessContainer cannot allow private outbound while denying private inbound ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L37-L48), [networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L292-L300)).
- There are no DNS-name rules, no transparent redirection, and ingress has only the `default` and `hostLoopback` toggles ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L266-L279)).
- Hosting loopback servers inside the container and reaching low-integrity listeners need builds 26100.9550 or 26200.9550 and later ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L13-L18)).

Architecture 03 shows a numeric egress rule working on this backend.

## UI

Two settings in the PSEC FlatBuffer carry UI policy ([base_container_helpers.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_helpers.rs#L46-L60)):

- `disallow_win32k_system_calls` is `ui.disable`. With it, the process cannot create windows or make `NtUser*` and `NtGdi*` calls ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L679)).
- `ui_restrictions` is a `JOB_OBJECT_UILIMIT_*` mask built from the resolved UI policy (clipboard, injection, desktop, atoms, system settings, IME).

Two flags depend on the build: the IME limit needs build 22621 and the injection limit 26100. `wxc-exec --probe` reports the UI restrictions a host supports as `uiCapabilities` ([job_object.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/job_object.rs#L98-L112), [probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/probe.rs#L135-L136)). The filter that drops unsupported flags is in `set_ui_limits` ([job_object.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/job_object.rs#L264-L270)), which only tests call in v1.3.0; the PSEC path builds the mask without it ([base_container_helpers.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_helpers.rs#L46-L51)). In practice nothing is lost, because every Windows 11 release in the support table starts at build 26100.9278 or later, above both thresholds ([OS-version support](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L7-L12)). The schema describes UI enforcement as "job-object UI restrictions plus the Win32k mitigation" ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L683-L685)); in v1.3.0 the mask travels inside the PSEC FlatBuffer, and the runner's own job object is used for tree-kill.

When a program fails to start with `STATUS_DLL_INIT_FAILED` (0xC0000142), MXC adds a hint that the Win32k block is a likely cause and suggests `ui.disable: false` ([launch_diagnostics.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/launch_diagnostics.rs#L234-L245)).

## Environment, working directory and output

- **Environment.** MXC always gives the child an explicit block, never the variables of `wxc-exec` itself. An omitted `env` produces a clean default user block; a supplied `env` is used verbatim unless `inheritDefaultEnv` is set; proxy variables are added either way ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L96-L110)). A block without `SYSTEMROOT` and `LOCALAPPDATA` is rejected before launch ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L523-L529)); architecture 03 shows the message.
- **Working directory.** MXC always passes a concrete directory, because otherwise "the kernel then silently restarts the child at the drive root" ([working_directory.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/working_directory.rs#L4-L13)). An explicit `cwd` is passed verbatim ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L741-L749)). On 2026-12-22, a nonexistent or relative explicit `cwd` did not fail; the child started in `C:\WINDOWS\System32` (details in architecture 03).
- **Merged output.** The Rust, C and .NET extended spawn APIs accept merged pipes: both output handles refer to one pipe, read as stdout, and stderr is absent. Other backends reject it, and Node V1 keeps separate streams ([OS-version support](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L18-L33)). The runner shares the pipe, not the handle, so the child can close either one ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L803-L812)). The [v1.2.0 release](https://github.com/microsoft/mxc/releases/tag/v1.2.0) added this mode.

### The private temporary folder

The schema says that PSEC "can replace `LOCALAPPDATA` with a container-profile path", so supplying the variable does not guarantee the process sees the host path ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L531-L533)). It does not describe `TEMP`. On 2026-12-22, a request with no filesystem policy ran this command:

```text
cmd.exe /c echo TEMP=%TEMP% & echo LOCALAPPDATA=%LOCALAPPDATA% & (echo probe> "%TEMP%\t.txt") && type "%TEMP%\t.txt" & mkdir "%TEMP%\sub" && echo MKDIR=ok & dir /b "%TEMP%" & del "%TEMP%\t.txt" && echo DEL=ok
```

Output (exit status 1):

```text
TEMP=%LOCALAPPDATA%\Packages\sandbox.{fc6be02c-8cfb-4ed6-84cf-e017e6e3ee8a}\AC\Temp 
LOCALAPPDATA=%LOCALAPPDATA%\Packages\sandbox.{fc6be02c-8cfb-4ed6-84cf-e017e6e3ee8a}\AC 
probe
MKDIR=ok 
Access is denied.
Access is denied.
```

Here `%LOCALAPPDATA%` stands for the host user's folder. In this run:

- `TEMP` and `LOCALAPPDATA` pointed into a per-run `sandbox.{GUID}` package folder.
- The workload could create and read a file and create a folder there, but listing the folder and deleting the file were denied.
- After the run the `sandbox.{GUID}` folder no longer existed.

Treat this as observed behavior on one build, not a documented contract.

## Learning Mode capture and services

**Native capture.** With `processContainer.captureDenials`, the runner starts a capture session instead of a plain environment: it creates the PSEC environment, starts the Learning Mode trace before launch, and then calls `CreateProcessW` ([native_capture.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/native_capture.rs#L4-L16), [base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L955-L1006)). The provider is chosen by runtime probing, and a host that cannot honor the request fails with `backend_unavailable` before a container exists ([OS-version support](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L35-L51)). [11 Learning Mode internals](11-learning-mode-internals.md) covers the trace and its analysis.

**Service enumeration (development contract).** `processContainer.services.enumerateVisible: true` lets the workload enumerate visible services, not create, configure or control them. It requires PSEC 1.3, and other backends and older hosts reject it before creation ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L103-L112)). The FlatBuffer builder refuses a services section below PSEC 1.3 ([base_container_helpers.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_helpers.rs#L40-L43)). The [v1.3.0 release](https://github.com/microsoft/mxc/releases/tag/v1.3.0) lists it as a development feature in contract `1.1.0-alpha`. The feature design says "Status: Proposed" and "Maintainer scope acceptance is pending" ([design 1900](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1900-services-enumeration/README.md?plain=1#L5-L15)), so do not treat it as a stable commitment. This page did not run it.

## PowerShell as a workload

PowerShell does not start under the default `ui.disable: true` (the Win32k block): `powershell.exe` and `pwsh.exe` fail with `STATUS_DLL_INIT_FAILED` (0xC0000142). How the failure shows depends on the program that sends the request. Windows may show the error dialog "The application was unable to start correctly (0xc0000142)", and the failing process waits for it. Whether it does depends on the error mode, which "a child process inherits … of its parent process" ([SetErrorMode](https://learn.microsoft.com/en-us/windows/win32/api/errhandlingapi/nf-errhandlingapi-seterrormode)). [L200-03](../../../workshops/L200-03-ui-policy/README.md) shows both paths.

On 2026-12-23 these one-shot requests, with no filesystem or network policy, were sent from Node.js. Node.js turns the dialogs off at startup: libuv calls `SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX | SEM_NOOPENFILEERRORBOX)` ([core.c in Node.js v24.24.0](https://github.com/nodejs/node/blob/v24.24.0/deps/uv/src/win/core.c#L179-L182)).

| Command | `ui` | Timeout | Result |
|---|---|---|---|
| `powershell.exe -NoProfile -NonInteractive -Command "exit 0"` | default | 30 s | Exit 0xC0000142 with the Win32k hint, after 0.3 s |
| The same with `pwsh.exe` (PowerShell 7) | default | 30 s | The same, after 0.2 s |
| `powershell.exe -Version` | default | 30 s | The same, after 0.3 s |
| `powershell.exe -NoProfile -NonInteractive -Command "exit 0"` | `"disable": false` | 30 s | Exit 0 after 1.7 s |
| `Write-Output ok` in `powershell.exe` and in `pwsh.exe`, and `cmd.exe /c echo ok`, three times each | `"disable": false` | 60 s | Printed `ok`, exit 0, in 2.4–5.7 s, 0.9–1.4 s and 0.3–0.4 s |

On 2026-12-21 and 2026-12-22 the requests were sent from a PowerShell window, where the dialogs are on. For each run under the default policy, the System log has an Application Popup event (event ID 26), logged within two seconds of the request, that says "`powershell.exe` - Application Error : The application was unable to start correctly (0xc0000142). Click OK to close the application." (`pwsh.exe` for the PowerShell 7 run). The 2026-12-22 runs:

| Command | `ui` | Timeout | Result | Error dialog logged |
|---|---|---|---|---|
| `cmd.exe /c exit 0` | default | 30 s | Exit 0 in about 2 s | No |
| `powershell.exe -NoProfile -NonInteractive -Command "exit 0"` | default | 30 s | `backend_error`: "script timed out after 30000ms" | Yes |
| The same with `pwsh.exe` | default | 30 s | The same timeout | Yes |
| `powershell.exe -NoProfile -NonInteractive -Command "exit 0"` | default | 90 s | Timed out at 90 s | Yes |
| `powershell.exe -Version` | default | 20 s | Exit 0xC0000142 with the Win32k hint, after about 22 s | Yes |
| `powershell.exe -NoProfile -NonInteractive -Command "exit 0"` | `"disable": false` | 30 s | Exit 0 in about 27 s | No |
| `pwsh.exe` and `powershell.exe` with `Write-Output ok` | `"disable": false` | 60 s | Printed `ok`, exit 0, in about 17 s and 22 s | No |

On 2026-12-21, `powershell.exe -NoProfile -Command ...` also ran until its 60-second timeout, and the same event was logged.

The request that worked:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "ui": { "disable": false },
  "process": {
    "commandLine": "powershell.exe -NoProfile -NonInteractive -Command \"exit 0\"",
    "timeout": 30000
  }
}
```

So the timeouts were the same startup failure: the process waited for the error dialog until MXC's timeout ended the run. The `-Version` run also logged the dialog but ended after about 22 s with 0xC0000142 rather than a timeout; this page did not establish why. The slow starts with `ui.disable: false` on 2026-12-22 did not recur on 2026-12-23: all seven PowerShell runs with `ui.disable: false` took less than 6 s, including runs started just after the CPU load read 95–99 %. The cause of the slow starts was not established.

If a workload needs PowerShell, set `ui.disable: false`, and weigh that this lifts the Win32k block. When you send requests from a program whose error dialogs are on, a program that fails to start can look like a timeout. PowerShell 7 keeps the error mode that it inherits, and its dialogs were on in the PowerShell 7 sessions used for this guide; Windows PowerShell 5.1 turns them off itself when it starts ([L200-03, step 3](../../../workshops/L200-03-ui-policy/README.md#3-run-uiprobe-with-no-ui-section)). Microsoft's guidance is for applications to call `SetErrorMode` with `SEM_FAILCRITICALERRORS` at startup "to prevent error mode dialogs from hanging the application" ([SetErrorMode](https://learn.microsoft.com/en-us/windows/win32/api/errhandlingapi/nf-errhandlingapi-seterrormode)).

## What was verified

| What | Environment | Result |
|---|---|---|
| `wxc-exec --probe`, with and without a request file | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | Verified on 2026-12-22, as shown |
| The private temporary folder | The same | Observed on 2026-12-22, as shown; not described in the reference |
| PowerShell with the default and with `ui.disable: false` | The same | Observed on 2026-12-21, 2026-12-22 and 2026-12-23, as shown; the System log events were read on 2026-12-23; the cause of the slow starts on 2026-12-22 is unknown |
| Filesystem, network, `cwd` and `env` behavior | The same | Verified on 2026-12-22; see [architecture 03](03-policy-model.md) |
| Merged pipes, native capture, service enumeration | — | Not run for this page |

## Summary

| Topic | Remember |
|---|---|
| Mechanism | A PSEC FlatBuffer, `CreateProcessSecurityEnvironment`, then `CreateProcessW` with the environment attribute |
| No fallback | Since v1.1.0, anything PSEC cannot enforce is rejected before a container exists |
| OS support | The release table is a floor; `wxc-exec --probe` and runtime checks decide |
| Filesystem | Explicit lists plus `ALL_APPLICATION_PACKAGES` ACLs; explicit denials win |
| Network | WFP egress filters and a WinHTTP proxy; private networking is all-or-nothing |
| UI | `ui.disable` is the Win32k block; the other limits are a job-object UI mask in the PSEC spec |
| Observations | A bad explicit `cwd` did not fail; `TEMP` is a per-run folder; PowerShell needs `ui.disable: false`, and a startup failure can wait for an error dialog until the timeout |

## Next steps

- [05 Setting up MXC](../05-setup.md#windows): check a Windows host and run a request
- [Architecture 03: The policy model](03-policy-model.md): what each policy field means and how it is validated
- [Architecture 05: IsolationSession](05-isolationsession.md): the other native Windows backend
