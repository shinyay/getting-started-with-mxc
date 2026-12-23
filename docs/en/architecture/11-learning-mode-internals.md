# Learning Mode internals

English | [日本語](../../ja/architecture/11-learning-mode-internals.md)

> **Level:** L300–L400 · **Reading time:** about 25 minutes · **Based on:** MXC v1.3.0

This page explains how MXC records the access a sandboxed workload was denied, how that record is written, and how `wxc-exec --audit` turns it into an adjusted policy. It is for readers who already know what Learning Mode is for from [02 Core concepts](../02-core-concepts.md#learning-mode) and who have run a ProcessContainer request. Read [04 ProcessContainer](04-processcontainer.md) first for the container itself and [03 The policy model](03-policy-model.md) for the filesystem fields that an adjusted policy changes.

## Where Learning Mode exists

Learning Mode is available on Windows ProcessContainer, through native process security environment (PSEC) capture, and on macOS Seatbelt ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L16-L20)). Seatbelt Learning Mode shipped in v1.1.0 ([v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0)) and is covered in [08 macOS backend](08-macos-backend.md). Its design document still says "Status: Proposed", and it lists the Linux backends as not covered ([design 1591](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1591-seatbelt-learning-mode/README.md?plain=1#L38-L46)): Bubblewrap and LXC have no Learning Mode in v1.3.0. The rest of this page is about Windows.

## Two capabilities, two modes

Two reserved capabilities control what the operating system records ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L22-L42)):

| Capability | Records | Enforcement | `captureDenials.mode` |
|---|---|---|---|
| `learningModeLogging` (deny and record) | Every failed access check | Unchanged: the access stays denied | `block` (the default) |
| `permissiveLearningMode` (allow and record) | Every access check | Weakened: the access is allowed | `allow` |

The mapping from mode to capability is in the same document ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L173-L176)). Some rules follow from it:

- A policy cannot name either capability in `processContainer.capabilities`; the parser rejects both, regardless of case. Only the capture and audit entry points add them ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L57-L62)).
- Allow and record turns off deny-by-default for the whole run. Every surface reports a security warning: Rust and C# return it with the result, and `wxc-exec` prints it to stderr ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L44-L56)).
- Learning Mode is used in three flows: the developer's `--audit` loop, an application that asks for `captureDenials`, and fleet auditing in `allow` mode ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L88-L131)).

## What native capture needs

MXC uses native capture only when Windows exposes the PSEC lifecycle and a compatible Learning Mode trace API ([host selection](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L139-L171)):

- It prefers `StartLearningModeTraceWithOptions` with `ACCESS | NETWORK` when the host supports the network source, and otherwise uses the access-only `StartLearningModeTrace`.
- If native capture is unavailable, or cannot honor the whole policy, the request fails with `backend_unavailable` before a container is created. The runner maps its internal `NativeCaptureUnavailable` error to that code ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L295-L310)).
- There is no fallback to AppContainer brokering, host DACL changes or WPR. v0.8.0 added a guarded WPR fallback ([v0.8.0](https://github.com/microsoft/mxc/releases/tag/v0.8.0)); v1.1.0 removed the legacy fallbacks and requires native PSEC ([v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0)).
- `processContainer.leastPrivilege: true` is rejected, because the PSEC API has no LPAC token option. `filesystem.deniedPaths` needs `PSE_SUPPORT_FS_DENY`.

The availability check itself is `is_native_capture_available` ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L404-L421)).

## The capture pipeline

The order matters: the trace starts before the workload can make its first access.

```mermaid
flowchart TD
    A[Request with captureDenials] --> B{Native PSEC capture available?}
    B -- no --> X[backend_unavailable, no container created]
    B -- yes --> C[Create the security environment and start the trace]
    C --> D[Launch the workload]
    D --> E[Workload exits and is reaped]
    E --> F[Seal and decode the ETL]
    F --> G["denials.&lt;run-id&gt;.json and .verbose.json"]
    G --> H[One pointer line on stderr]
    F --> I{retainEtl?}
    I -- no --> J[Delete the ETL]
    I -- yes --> K[Move the ETL to retained storage]
```

In the runner:

1. The capture session begins together with the security environment ("security environment and trace started") ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L952-L966)), and only then is the process launched ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L1058-L1072)).
2. After the child is reaped, the ETL is sealed, decoded and written ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L1520-L1537)), in `decode_and_write_denials` ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L1762-L1775)).
3. MXC inserts a run ID into `outputPath` and writes one structured pointer line to stderr ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L567-L578)).

<!-- figure:A11 -->
![Figure A11: Capture starts the trace before the workload and writes the denials after it exits](../../../assets/figures/en/capture-pipeline.svg)

<details>
<summary>Description of Figure A11</summary>

The native capture of a request with captureDenials, as four stages and an outcome from left to right. Stage 1 checks native capture, which needs the PSEC lifecycle and the Learning Mode trace API. If it is unavailable, or cannot honor the whole policy, the request gets backend\_unavailable: no container is created, and there is no fallback. Stage 2 starts the trace: it begins with the security environment, before the workload's first access, and records ACCESS and NETWORK when the host supports it, otherwise ACCESS only. Stage 3 runs the workload: block denies and records (learningModeLogging), allow allows and records (permissiveLearningMode). Recording lasts until the workload exits. Stage 4 seals and decodes the ETL: after the child is reaped, the denials are written, up to 10,000 unique ones. The ETL is deleted by default; retainEtl moves it to retained, and ones 7 or more days old are deleted at a later capture. The highlighted box on the right is the outcome: denials.\<run-id\>.json plus .verbose.json, and one pointer line on stderr. A red band at the bottom says that allow turns off deny-by-default for the whole run: wxc-exec prints a security warning on stderr, and Rust and C# return it with the result. On this PC, block exited 1 and allow exited 0, with 18 denials each (2026-12-22).

</details>
<!-- /figure:A11 -->

### The output files

- **The actionable file**, `denials.<run-id>.json`, lists the denied resources with their type and access, plus a summary. It is capped at 10,000 unique denials and 1,000,000 processed events ([output format](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L178-L233)).
- **The verbose sibling**, `denials.<run-id>.verbose.json`, keeps the raw event signatures and the reasons ([verbose file](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L402-L407)). Its format has versions 3 to 6, and every Windows result writes version 6 ([versions](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L455-L467)).
- Both files are written or both fail, and the pointer line never contains the verbose path ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L551-L555)).

### The ETL and its cleanup

By default the ETL is deleted. With `retainEtl`, it is moved from `%LOCALAPPDATA%\Microsoft\MXC\capture-denials\working` to `retained`, and the pointer line gains an `etlPath` ([ETL retention](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L586-L601)). A failed run can keep its ETL as well. When a later capture starts, retained `capture.etl` files 7 or more days old are deleted ([cleanup](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L603-L615), [v1.2.0](https://github.com/microsoft/mxc/releases/tag/v1.2.0)). The age limit is the constant `RETAINED_CAPTURE_MAX_AGE` ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L157-L158)), and the removal is in the same file ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L2141-L2168)).

## A capture in both modes

The workload reads a file inside its read-only grant and a file outside it. The lab folder was under the user profile; it is written here as `%USERPROFILE%\mxc-lab`. Write the full path when you run the requests: MXC does not expand environment variables in request paths ([10 Lifecycle and I/O](10-lifecycle-and-io.md#a-lifecycle-phase-on-processcontainer)). The `block` request:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "cmd.exe /d /c type \"%USERPROFILE%\\mxc-lab\\lm\\work\\input.txt\" & type \"%USERPROFILE%\\mxc-lab\\lm\\secret\\note.txt\"",
    "cwd": "%USERPROFILE%\\mxc-lab\\lm\\work",
    "timeout": 30000
  },
  "filesystem": {
    "readonlyPaths": ["%USERPROFILE%\\mxc-lab\\lm\\work"]
  },
  "processContainer": {
    "captureDenials": {
      "mode": "block",
      "outputPath": "%USERPROFILE%\\mxc-lab\\lm\\denials\\block.json"
    }
  }
}
```

In `block` mode the second file is denied. stdout had the first file; on stderr, `cmd.exe` reported the denial and MXC wrote the pointer line with the run ID in the file name. The exit code was `1`:

```text
input file inside the granted folder
Access is denied.
{"type":"captureDenials","outputPath":"%USERPROFILE%\\mxc-lab\\lm\\denials\\block.20688_43d06b826393bf6989875bf654619e54.json","exitCode":1,"totalDenials":18,"deniedResourcesTruncated":false}
```

The same request with `"mode": "allow"` reads both files (stdout, first two lines), prints the security warning and the pointer line on stderr, and exits `0`:

```text
input file inside the granted folder
harmless note outside the granted folder

{"warning":{"message":"*** SECURITY WARNING *** permissiveLearningMode is ENABLED: every access check is logged AND ALLOWED (audit mode); the container is not enforcing deny-by-default."}}
{"type":"captureDenials","outputPath":"%USERPROFILE%\\mxc-lab\\lm\\denials\\allow.50328_fc1a2cdbc6967790a703259b1bc0701f.json","exitCode":0,"totalDenials":18,"deniedResourcesTruncated":false}
```

An excerpt of the `block` denial file (18 entries in total):

```json
{
  "denials": [
    {
      "resource": "C:\\WINDOWS",
      "resourceType": "file",
      "accessType": "write",
      "pid": 16456,
      "filetime": "134423910067196255"
    },
    {
      "resource": "C:\\Users\\",
      "resourceType": "file",
      "accessType": "read",
      "pid": 45648,
      "filetime": "134423910068937116"
    },
    {
      "resource": "%USERPROFILE%\\mxc-lab\\lm\\secret\\",
      "resourceType": "file",
      "accessType": "read",
      "pid": 45648,
      "filetime": "134423910069166581"
    }
  ],
  "summary": {
    "exitCode": 1,
    "totalDenials": 18,
    "deniedResourcesTruncated": false
  }
}
```

What the 18 entries show:

- `type` was denied read access on every folder from `C:\` down to `secret\`, not on `note.txt` itself. In `allow` mode the walk succeeds, so `note.txt` appears too.
- Some entries are not about the files at all: a write check on `C:\WINDOWS`, a read of the user's `Console` registry key, and a `ui` entry named `ConvertToGui`.
- The verbose file (version 6) counted 28 occurrences with no truncation.

## `wxc-exec --audit`

> [!CAUTION]
> `--audit` turns off the sandbox's security for the workload: every access is allowed and only recorded. Never run untrusted code with `--audit`. Use it only on your own workload, in a folder that holds nothing important.

`--audit` (and `--audit-verbose`, which adds detail) is a developer tool for Windows ProcessContainer only ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L217-L227)):

- It is refused for other backends and when the request already has `captureDenials` ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L335-L350)).
- It is a compatibility wrapper over `captureDenials` in `allow` mode with ETL retention forced on ([audit.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit.rs#L36-L40)). The executor injects `permissiveLearningMode` and logs `WARNING: --audit enabled - AppContainer restrictions will NOT be enforced` ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1339-L1391)).
- After the run, it moves the outputs to `denials.json`, `denials.verbose.json` and `trace.etl` ([audit.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit.rs#L47-L166)) in `%LOCALAPPDATA%\Microsoft\MXC\PLM\logs\<timestamp>_pid<pid>` ([compatibility.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit/compatibility.rs#L28-L44)).
- It then copies the request as a snapshot and writes `Adjusted_<file name>` next to it, without decoding the ETL again ([compatibility.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit/compatibility.rs#L115-L219), [Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L100-L113)).

### How `Adjusted_*.json` is derived

`update_from_access_events` walks the denials ([config.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit/config.rs#L448-L641)):

- First, `wxc-exec` drops some denials before the walk. It skips file denials whose access is `unknown`, and every file denial at or under the folder that `wxc-exec` itself runs in, its current directory ([config_inputs.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit/config_inputs.rs#L19-L33), [config_inputs.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit/config_inputs.rs#L54-L74), [compatibility.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit/compatibility.rs#L166-L170)). A unit test keeps the second rule ([config_inputs.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit/config_inputs.rs#L160-L179)), but [Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L100-L113) does not mention it. So the suggestion never grants anything inside the folder you run `--audit` from; [L300-01](../../../workshops/L300-01-learning-mode/README.md#5-let-wxc-exec-suggest-a-policy) shows the effect.
- A write adds the exact path to `filesystem.readwritePaths`; a read adds it to `filesystem.readonlyPaths`.
- It skips the audited binary, 8.3 short names (they might alias a denied folder), paths under `deniedPaths`, bare drive roots, and paths already covered by an existing grant.

The adjusted file is skipped when the analysis was truncated, and when nothing can be merged ([compatibility.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit/compatibility.rs#L158-L178)). Its name is `Adjusted_` plus the request's file name ([config.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit/config.rs#L665-L694)).

### An audit run

The same request without `captureDenials`, saved as `audit.json`, run with `wxc-exec.exe --audit --config audit.json`. Both files were printed, the exit code was `0`, and stderr was:

```text
[audit] artifacts written to %LOCALAPPDATA%\Microsoft\MXC\PLM\logs\2026-12-22_144254.473_pid21520

{"warning":{"message":"*** SECURITY WARNING *** permissiveLearningMode is ENABLED: every access check is logged AND ALLOWED (audit mode); the container is not enforcing deny-by-default."}}
{"type":"captureDenials","outputPath":"%LOCALAPPDATA%\\Microsoft\\MXC\\PLM\\logs\\2026-12-22_144254.473_pid21520\\denials.json","exitCode":0,"totalDenials":18,"deniedResourcesTruncated":false,"etlPath":"%LOCALAPPDATA%\\Microsoft\\MXC\\PLM\\logs\\2026-12-22_144254.473_pid21520\\trace.etl"}
```

The folder held `Adjusted_audit.json` (897 bytes), `audit.json` (842), `denials.json` (4,273), `denials.verbose.json` (34,802) and `trace.etl` (7,309). Apart from key order (`version` moved to the end), `Adjusted_audit.json` differs from the request only in `filesystem`:

```diff
   "filesystem": {
     "readonlyPaths": [
-      "%USERPROFILE%\\mxc-lab\\lm\\work"
+      "%USERPROFILE%\\mxc-lab\\lm\\work",
+      "C:\\Users"
-    ]
+    ],
+    "readwritePaths": [
+      "C:\\WINDOWS"
+    ]
   }
```

This result is far too broad. The read of `C:\Users\` was the first ancestor after the skipped drive root, so it was added, and it then covered every deeper folder, including `secret\`. The write check on `C:\WINDOWS` became a read-write grant on the Windows folder. Review every adjusted file before you use it: keep the grants the workload really needs, and replace broad ones with the exact files.

## Typed capture diagnostics (design 1874)

Design 1874 proposes SDK-owned outcome values and a parser for the existing verbose capture JSON in the Rust, .NET and Node V1 APIs. Its status is "Proposed", the issue has the `feature-accepted` label, and "Implementation PRs: Not started" ([design 1874](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1874-typed-capture-diagnostics/README.md?plain=1#L5-L12)). Capture, the artifact formats and the output paths stay as they are ([design 1874](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1874-typed-capture-diagnostics/README.md?plain=1#L90-L94)). Nothing in v1.3.0 depends on it.

## What was verified

| What | Environment | Result |
|---|---|---|
| `captureDenials` in `block` mode | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | Verified on 2026-12-22 (two runs): second file denied, 18 denials, exit `1` |
| `captureDenials` in `allow` mode | The same | Verified on 2026-12-22 (two runs): security warning, both files read, 18 denials, exit `0` |
| `wxc-exec --audit` and `Adjusted_audit.json` | The same | Verified on 2026-12-22 (two runs): five artifacts; `C:\Users` read and `C:\WINDOWS` write added both times |
| A host without native capture (`backend_unavailable`) | — | Not run; this host has native capture |
| Seatbelt Learning Mode | — | Not run for this page; see [08 macOS backend](08-macos-backend.md) |

## Summary

| Topic | Remember |
|---|---|
| Capabilities | Deny and record keeps enforcement; allow and record turns it off |
| Modes | `captureDenials.mode`: `block` (default) or `allow` |
| Requirements | Native PSEC Learning Mode exports, or `backend_unavailable` before a container exists; no WPR fallback |
| Outputs | `denials.<run-id>.json`, a `.verbose.json` sibling, one pointer line on stderr |
| ETL | Deleted unless retained; retained files 7 or more days old are removed at the next capture |
| `--audit` | ProcessContainer only, not with `captureDenials`; never with untrusted code; review `Adjusted_*.json` |
| Other platforms | Seatbelt has Learning Mode; Linux backends do not |

## Next steps

- [08 macOS backend](08-macos-backend.md): Learning Mode on Seatbelt
- [12 Diagnostics and telemetry](12-diagnostics-and-telemetry.md): the other structured lines on stderr
- [10 Lifecycle and I/O](10-lifecycle-and-io.md): how a run's output and exit code are reported
