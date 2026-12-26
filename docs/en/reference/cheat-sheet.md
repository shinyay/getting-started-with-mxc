# Cheat sheet

English | [日本語](../../ja/reference/cheat-sheet.md)

This page puts the executor flags, request fields, SDK calls and error codes of MXC v1.3.0 in one place, for looking things up while you work. Each row links to its source at tag `v1.3.0`. The column "Used in" names a lab or guide page that ran the flag or call and recorded the result; "No" means that this guide did not run it, and the meaning comes from the help text or the source. For what each backend supports, see the [Backend matrix](backend-matrix.md). Everything here is as of 2026-12-26.

## Executors

An executor is the command-line program that runs a request file: `wxc-exec` on Windows, `lxc-exec` on Linux and `mxc-exec-mac` on macOS. [05 Setting up MXC](../05-setup.md#step-3-get-the-executors) shows where to get them.

### wxc-exec (Windows)

The flags are declared in [main.rs L34-L236](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L34-L236). The help of the v1.3.0 release prints the usage `wxc-exec.exe [OPTIONS] [CONFIG_PATH] [-- <COMMAND>...]` ([01 Overview and layers](../architecture/01-overview-and-layers.md#what-the-executors-show)).

| Flag | What it does | Source | Used in |
|---|---|---|---|
| `CONFIG_PATH` | The request file, as the first argument | [L37-L39](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L37-L39) | [L100-01 step 5](../../../workshops/L100-01-run-with-wxc-exec/README.md#5-run-the-request) |
| `--config <path>` | The request file, as a named argument | [L41-L43](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L41-L43) | [L300-01 step 5](../../../workshops/L300-01-learning-mode/README.md#5-let-wxc-exec-suggest-a-policy) |
| `--config-base64 <text>` | The request as base64-encoded JSON | [L45-L47](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L45-L47) | No |
| `--config-env` | Reads the base64 request from the environment variable `MXC_CONFIG_BASE64`, which keeps it off the command line. Cannot be combined with `--config` or `--config-base64` | [L49-L52](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L49-L52) | No |
| `--debug` | Prints diagnostic notes. In a one-shot run, the SECTION lines go to stdout | [L54-L56](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L54-L56), [L383-L393](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L383-L393) | [L100-01 step 7](../../../workshops/L100-01-run-with-wxc-exec/README.md#7-look-inside-a-run) |
| `--experimental` | Authorizes experimental backends | [L58-L60](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L58-L60) | [L400-08 step 4](../../../workshops/L400-08-microvm-hyperlight/README.md#step-4-run-the-probe-in-a-microvm) |
| `--use-new-isosession` | Uses the new IsolationSession implementation. Needs `--experimental` and a build with the Cargo feature `isosession-new` | [L62-L66](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L62-L66) | No |
| `--dry-run` | Parses and validates the request, then exits without running it | [L68-L70](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L68-L70) | [L200-05 step 4](../../../workshops/L200-05-pre-run-checks/README.md#4-check-from-the-command-line) |
| `--operation <phase>` | Runs one lifecycle phase: `provision-session`, `provision`, `start`, `exec`, `stop`, `deprovision` or `deprovision-session`. Only this flag selects the phase, never the request file | [L72-L92](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L72-L92), [L250-L259](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L250-L259) | [L300-02 step 4](../../../workshops/L300-02-isolation-session/README.md#4-leave-a-container-behind-and-run-again), [L300-03 step 4](../../../workshops/L300-03-wslc/README.md#4-leave-a-container-behind-and-run-again) |
| `--container-id <id>` | The container for `start`, `exec`, `stop` and `deprovision` (`sandboxId` in JSON). Needs `--operation` | [L94-L96](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L94-L96) | [L300-02 clean up](../../../workshops/L300-02-isolation-session/README.md#clean-up) |
| `--session-id <id>` | The session that `provision-session` returned, for `deprovision-session`. Cannot be combined with `--container-id` | [L98-L104](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L98-L104) | No |
| `--log-file <path>` | Appends diagnostic logs to a file, and creates it if needed | [L106-L108](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L106-L108) | [L400-08 step 4](../../../workshops/L400-08-microvm-hyperlight/README.md#step-4-run-the-probe-in-a-microvm) |
| `--setup-hyperlight[=<runtimes>]` | Installs the warmed Hyperlight snapshot and exits, by default for the runtime `agent`. Runtimes: `agent`, `python`, `python-shell`, `node`, `bash`, `dotnet-jit` | [L110-L127](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L110-L127) | [L400-08 step 9](../../../workshops/L400-08-microvm-hyperlight/README.md#step-9-hyperlight) |
| `--force` | Rebuilds the Hyperlight snapshot. Needs `--setup-hyperlight` | [L129-L133](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L129-L133) | No |
| `--setup-wslc` | Pulls WSLc images into the local cache and exits. Needs `--image` | [L135-L141](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L135-L141) | [L300-03 prerequisites](../../../workshops/L300-03-wslc/README.md#prerequisites) |
| `--image <ref>` | An image to pull. Can be repeated. Needs `--setup-wslc` | [L143-L148](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L143-L148) | [L300-03 prerequisites](../../../workshops/L300-03-wslc/README.md#prerequisites) |
| `--storage-path <path>` | The WSLc store, by default `%TEMP%\mxc-wslc-sessions`. Must match `wslc.storagePath`. Needs `--setup-wslc` | [L150-L155](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L150-L155) | No |
| `--wslc-daemon-slots <n>` | Also prepares the first n store slots for lifecycle containers, from 0 to 64 (default 0). Needs `--setup-wslc` | [L157-L168](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L157-L168) | [L300-03 prerequisites](../../../workshops/L300-03-wslc/README.md#prerequisites) |
| `--probe` | Prints what ProcessContainer can do on this host, as JSON, without starting anything. With a request, exits with 1 when ProcessContainer cannot enforce it | [L170-L173](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L170-L173), [L1003-L1046](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1003-L1046) | [L100-01 step 1](../../../workshops/L100-01-run-with-wxc-exec/README.md#1-check-the-host), [step 4](../../../workshops/L100-01-run-with-wxc-exec/README.md#4-ask-whether-this-host-can-enforce-the-request) |
| `--telemetry-consent <action>` | Shows, requests or withdraws consent to optional telemetry (`status`, `request`, `withdraw`) without starting a sandbox | [L175-L204](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L175-L204), [consent_cli.rs L22-L29](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/telemetry/consent_cli.rs#L22-L29) | No |
| `--telemetry-consent-locale <tag>` | The language of a consent request, as a BCP 47 tag. Needs `--telemetry-consent` | [L206-L208](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L206-L208) | No |
| `--force-reclaim` | Windows Sandbox: tears down a running sandbox that MXC cannot prove it started. It can also stop a sandbox that someone else started | [L210-L215](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L210-L215) | Read, not run: [L400-07 step 7](../../../workshops/L400-07-windows-sandbox/README.md#step-7-read-how-mxc-tears-down-and-recovers) |
| `--audit` | Learning Mode from the command line: runs the command with denials allowed and recorded, keeps the ETL trace, and writes policy files. ProcessContainer only. The command runs without enforcement | [L217-L222](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L217-L222) | [L300-01 step 5](../../../workshops/L300-01-learning-mode/README.md#5-let-wxc-exec-suggest-a-policy) |
| `--audit-verbose` | Prints the details of how `--audit` turns the records into a policy | [L224-L227](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L224-L227) | No |
| `-- <command>...` | Replaces `process.commandLine` with the command after `--` | [L229-L236](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L229-L236) | [L100-01 step 6](../../../workshops/L100-01-run-with-wxc-exec/README.md#6-try-what-is-allowed-and-what-is-denied) |

`--help` prints the help. The command has no `version` attribute ([main.rs L35](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L35)), so `wxc-exec` has no `--version`, and it has no `--available-backends` either. Read the version from the file instead: `(Get-Item wxc-exec.exe).VersionInfo.ProductVersion` gave `1.3.0+6ed7dd96` for the v1.3.0 release ([13 Releases and migration](../13-releases-and-migration.md#checking-which-version-you-have)).

- When the command ran, `wxc-exec` exits with the command's own exit code ([main.rs L1642-L1648](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1642-L1648)).
- A one-shot run writes the error envelope to stderr. A lifecycle operation writes it to stdout, where its response goes ([main.rs L784-L802](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L784-L802), [12 Diagnostics and telemetry](../architecture/12-diagnostics-and-telemetry.md#where-the-envelope-goes)).
- When a command line that uses the consent options cannot be parsed, `wxc-exec` exits with 64 ([main.rs L285-L290](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L285-L290)).
- The command lines of all seven lifecycle phases are in [10 Lifecycle and I/O](../architecture/10-lifecycle-and-io.md#how-the-executor-carries-a-phase).

### lxc-exec (Linux)

The flags are declared in [linux_executor_arguments.rs L11-L76](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L11-L76).

| Flag | What it does | Source | Used in |
|---|---|---|---|
| `CONFIG_PATH` | The request file, as the first argument | [L14-L16](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L14-L16) | [L200-05 step 4](../../../workshops/L200-05-pre-run-checks/README.md#4-check-from-the-command-line) |
| `--config <path>` | The request file, as a named argument | [L18-L20](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L18-L20) | No |
| `--config-base64 <text>` | The request as base64-encoded JSON | [L22-L24](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L22-L24) | No |
| `--debug` | Prints diagnostic notes | [L26-L28](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L26-L28) | [L400-06 step 5](../../../workshops/L400-06-build-from-source/README.md#5-map-each-line-of---debug-to-the-code) |
| `--delete` | Deletes a container. Needs `--containername` | [L30-L32](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L30-L32), [main.rs L57-L61](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/main.rs#L57-L61) | No |
| `--containername <name>` | The container for `--delete` | [L34-L36](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L34-L36) | No |
| `--experimental` | Authorizes experimental backends | [L38-L40](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L38-L40) | No |
| `--available-backends` | Prints the backends that this host can run, as JSON, and exits | [L42-L44](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L42-L44), [main.rs L37-L48](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/main.rs#L37-L48) | [05 Setting up MXC](../05-setup.md#ask-the-executor), [L200-05 step 4](../../../workshops/L200-05-pre-run-checks/README.md#4-check-from-the-command-line) |
| `--dry-run` | Parses and validates the request, then exits without running it | [L46-L48](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L46-L48), [main.rs L126-L129](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/main.rs#L126-L129) | [L200-05 step 4](../../../workshops/L200-05-pre-run-checks/README.md#4-check-from-the-command-line) |
| `--log-file <path>` | Appends diagnostic logs to a file, and creates it if needed | [L50-L52](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L50-L52) | No |
| `--setup-hyperlight[=<runtimes>]` | Installs the warmed Hyperlight snapshot and exits, by default for the runtime `agent`. The same runtimes as `wxc-exec` | [L54-L71](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L54-L71) | No |
| `--force` | Rebuilds the Hyperlight snapshot. Needs `--setup-hyperlight` | [L73-L75](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L73-L75) | No |

`lxc-exec` has no `--probe`, `--operation`, `--container-id`, `--config-env`, `--audit` or `--version`, and takes no command after `--`. When MXC refuses or fails, it exits with the exit code of MXC's error ([main.rs L113-L115](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/main.rs#L113-L115)); otherwise it exits with the command's own exit code ([main.rs L142-L147](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/main.rs#L142-L147)).

### mxc-exec-mac (macOS)

This guide did not run `mxc-exec-mac`; this list comes from the source ([main.rs L29-L65](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/mxc_darwin/src/main.rs#L29-L65)). It takes the request file as the first argument, and the flags `--config`, `--config-base64`, `--debug`, `--experimental`, `--dry-run`, `--log-file` and `--audit`. Its `--audit` runs Seatbelt's `captureDenials` in `allow` mode and cannot be combined with a `seatbelt.captureDenials` in the request ([main.rs L67-L68](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/mxc_darwin/src/main.rs#L67-L68)). It has no `--probe`, `--available-backends`, `--operation` or `--version`.

## Requests

### Contract versions

| `version` | What it is | Source |
|---|---|---|
| `0.9.0-alpha` | Published; the oldest version that MXC still accepts | [schema.md L891-L900](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L891-L900) |
| `1.0.0` | Published; the current stable contract | [schema.md L891-L900](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L891-L900) |
| `1.1.0-alpha` | The development contract. It includes experimental features and may change without notice | [schema.md L6-L10](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L6-L10), [L891-L900](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L891-L900) |

The version must be spelled exactly. There is no range, no "latest", and no default when it is missing ([schema.md L882-L884](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L882-L884), [02 Contracts and schemas](../architecture/02-contracts-and-schemas.md#three-exact-versions)).

### A minimal request

This is the request of [L100-01](../../../workshops/L100-01-run-with-wxc-exec/README.md#3-read-the-request). Only `version` and `process.commandLine` are required ([policy.md L37-L38](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L37-L38), [L52](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L52)); the rest is the policy. With a command after `--`, `process.commandLine` can be left out ([main.rs L229-L236](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L229-L236)).

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "cmd.exe /c type C:\\mxc-lab\\input\\hello.txt",
    "cwd": "C:\\mxc-lab\\output",
    "timeout": 30000
  },
  "filesystem": {
    "readonlyPaths": ["C:\\mxc-lab\\input"],
    "readwritePaths": ["C:\\mxc-lab\\output"]
  },
  "network": { "egress": { "default": "deny" } }
}
```

A request for an experimental backend declares `1.1.0-alpha`, and the caller authorizes experimental backends outside the JSON: with `--experimental` for an executor, or with the experimental option of the V1.Dev JSON APIs ([02 Core concepts](../02-core-concepts.md#experimental-backends-and-authorization)). This is the request that [09 Experimental backends](../architecture/09-experimental-backends.md#hyperlight) ran on Hyperlight:

```json
{
  "version": "1.1.0-alpha",
  "containment": "hyperlight",
  "process": {
    "commandLine": "import sys, platform; print('hello from hyperlight', sys.version.split()[0], platform.system())",
    "timeout": 60000
  },
  "hyperlight": { "runtime": "python" }
}
```

Without `--experimental`, `wxc-exec` refused it with `backend_unavailable` and the message "the 'hyperlight' backend is experimental; enable experimental features to use it", and exited with -1. With `--experimental`, it printed `hello from hyperlight 3.12.15 Unikraft` and exited with 0 ([09 Experimental backends](../architecture/09-experimental-backends.md#observed-on-this-pc)). [L400-08 step 9](../../../workshops/L400-08-microvm-hyperlight/README.md#step-9-hyperlight) runs a longer request on Hyperlight, with folders from the host. The SDKs take the same JSON through their V1.Dev APIs: `runJson(json, { experimental: true })` in TypeScript ([dev.md L10-L28](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L10-L28)), `RunJson(json, new JsonOptions { Experimental = true })` in C# ([dev.md L11-L32](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/dev.md?plain=1#L11-L32)), and `v1::dev::run_json` with `JsonOptions { experimental: true }` in Rust ([dev.md L10](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/dev.md?plain=1#L10), [L265](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/dev.md?plain=1#L265)).

### Policy fields

The fields of a create-and-run request, with comments, are in [schema.md L234-L398](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L234-L398). The defaults below are the ones that schema.md or the policy reference states; "Not stated" means that neither gives one.

| Field | Type | Default | What it does | Source |
|---|---|---|---|---|
| `version` | string | Required | The exact contract version | [schema.md L238](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L238) |
| `containerId` | string | Named by the backend | An ID for the container, chosen by the caller. No NUL characters | [schema.md L239-L242](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L239-L242) |
| `containment` | string | The host's native process sandbox | An intent (`process`, `vm`, `microvm`) or a backend. `process` resolves to `processcontainer` on Windows, `bubblewrap` on Linux and `seatbelt` on macOS. Only the section of the chosen backend is accepted | [policy.md L39](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L39), [schema.md L708-L732](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L708-L732) |
| `lifecycle.destroyOnExit` | boolean | `true` | Removes the container when the command ends | [policy.md L43](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L43), [schema.md L245-L248](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L245-L248) |
| `lifecycle.preservePolicy` | boolean | `false` | Keeps the container's policy after the command ends, where the backend can | [policy.md L43](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L43), [schema.md L245-L248](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L245-L248) |
| `process.commandLine` | string | Required, unless a command follows `--` | The command to run | [schema.md L251](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L251) |
| `process.cwd` | string | A granted folder, chosen by the backend | The working directory | [schema.md L252-L255](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L252-L255), [L468-L496](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L468-L496) |
| `process.env` | string list, `NAME=value` | The backend's default environment | Replaces the backend's default environment, unless `inheritDefaultEnv` is `true`. ProcessContainer needs `SYSTEMROOT` and `LOCALAPPDATA` in it. IsolationSession, MicroVM and Windows 365 for Agents accept it only with `inheritDefaultEnv: true`. Windows Sandbox and Hyperlight did not pass it to the guest ([Backend matrix](backend-matrix.md#what-each-backend-enforces)) | [schema.md L256](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L256), [L506-L529](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L506-L529) |
| `process.inheritDefaultEnv` | boolean | `false` | Adds `env` on top of the backend's default environment | [schema.md L257](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L257), [L511-L517](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L511-L517) |
| `process.timeout` | integer, in ms | Not stated | How long to wait for the command. `0` means no timeout on ProcessContainer, WSLc and LXC; W365 for Agents sends `0` to the service, which picks its own limit | [schema.md L258](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L258), [L498-L504](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L498-L504), [policy.md L54](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L54) |
| `filesystem.readwritePaths` | string list | Empty | Paths to read and write | [schema.md L547-L551](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L547-L551) |
| `filesystem.readonlyPaths` | string list | Empty | Paths to read, but not write | [schema.md L547-L551](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L547-L551) |
| `filesystem.deniedPaths` | string list | Empty | Paths with no access at all | [schema.md L547-L551](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L547-L551) |
| `processContainer.filesystem.enumeratePaths` | string list | Empty | Folders whose entries can be listed, without reading the files. ProcessContainer only | [schema.md L573](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L573) |
| `network.egress.default` | `allow` or `deny` | `deny` | Outbound connections | [schema.md L156-L157](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L156-L157) |
| `network.egress.allow`, `network.egress.deny` | rules | None | Address, protocol and port rules, on the backends that enforce them | [schema.md L270-L277](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L270-L277) |
| `network.ingress.default` | `allow` or `deny` | `deny` | Inbound connections | [schema.md L158-L160](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L158-L160) |
| `network.ingress.hostLoopback` | `allow` or `deny` | `deny` | Connections from the host's loopback, decided apart from `ingress.default` | [schema.md L158-L160](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L158-L160) |
| `runtimeConfig.networkProxy` | object | None | An HTTP and HTTPS proxy that the caller runs. Cannot be combined with direct egress rules | [schema.md L151-L157](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L151-L157) |
| `ui.disable` | boolean | `true` | Turns off all UI access | [schema.md L677-L681](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L677-L681) |
| `ui.clipboard` | `none`, `read`, `write` or `all` | `none` | Clipboard access | [schema.md L677-L681](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L677-L681) |
| `ui.injection` | boolean | `false` | Synthetic keyboard and mouse input | [schema.md L677-L681](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L677-L681) |
| `processContainer.leastPrivilege` | boolean | Not stated | `true` is refused | [schema.md L292](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L292) |
| `processContainer.capabilities` | string list | None | Capability names, such as `internetClient` | [schema.md L293](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L293) |
| `processContainer.captureDenials` | object: `mode`, `outputPath`, `retainEtl` | `mode` `block`, `retainEtl` `false` | Learning Mode on Windows: deny and record (`block`), or allow and record (`allow`) | [schema.md L297-L317](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L297-L317) |
| `telemetry.enabled` | boolean | None | Accepted for compatibility. It does not turn the required events on or off | [schema.md L376-L379](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L376-L379) |

IsolationSession and WSLc refuse a request that has a `ui` section ([schema.md L683-L699](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L683-L699)). The sections of each backend (`lxc`, `seatbelt`, `wslc`, `hyperlight`, `microvm` and so on) are in [schema.md L320-L397](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L320-L397). `fallback.allowDaclMutation` is accepted and ignored ([schema.md L399-L403](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L399-L403)). [09 Policy cookbook](../09-policy-cookbook.md) has whole requests for common tasks.

### Lifecycle request files

- A file for `wxc-exec --operation` has no `phase`, `sandboxId` or `sessionId`. The executor adds them from `--operation`, `--container-id` and `--session-id` ([schema.md L48-L55](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L48-L55)). A file that already has one of them is refused with `malformed_request`, exit code 1 ([Runs for this page](#runs-for-this-page)); a unit test covers `phase` and `sandboxId` ([config_parser.rs L5188-L5204](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L5188-L5204)). See also [10 Lifecycle and I/O](../architecture/10-lifecycle-and-io.md#how-the-executor-carries-a-phase).
- `provision` and `provision-session` name `containment`, and so does `deprovision-session`. `start`, `exec`, `stop` and `deprovision` find the container from its ID and do not take `containment`, so their file can be just `{"version":"1.0.0"}` ([schema.md L768-L784](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L768-L784)).
- In this repository, name such a file `<name>.<phase>.json`, or put `<!-- mxc-config: phase=<phase> -->` before a block in a page, so that the checks validate it as that phase ([CONTRIBUTING.md](../../../CONTRIBUTING.md)).
- L300-02 provisions an IsolationSession container with `configs/leftover.provision.json`, `{"version":"1.0.0","containment":"isolation_session","network":{"egress":{"default":"allow"},"ingress":{"default":"allow","hostLoopback":"allow"}}}`, and removes it with `configs/leftover.deprovision.json`, `{"version":"1.0.0"}` ([L300-02 step 4](../../../workshops/L300-02-isolation-session/README.md#4-leave-a-container-behind-and-run-again)).
- The lifecycle JSON is described in [schema.md L734-L823](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L734-L823).

## SDK calls side by side

The packages are `@microsoft/mxc-sdk` on npm (import from `@microsoft/mxc-sdk/v1`), `Microsoft.Mxc.Sdk` on NuGet (`using Microsoft.Mxc.Sdk.V1;`) and `mxc-sdk` on crates.io (`use mxc_sdk::v1;`), all at 1.3.0. The API references are [TypeScript](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1), [C#](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1) and [Rust](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1). The table shows the call and the members you read most; the labs have the whole programs.

| Task | TypeScript | C# | Rust | Lab |
|---|---|---|---|---|
| Is MXC supported here | `getPlatformSupport()` → `.isSupported`, `.reason` | `MxcPlatform.GetPlatformSupport()` → `.IsSupported`, `.Reason` | `v1::platform_support()` → `.is_supported`, `.reason` | [L100-03](../../../workshops/L100-03-sdk-quickstart/README.md) |
| Which backends can run | `getAvailableBackends()` → `.backend`, `.capabilities` | `MxcPlatform.GetAvailableBackends()` → `.Backend`, `.Capabilities` | `v1::available_backends()` → `.backend`, `.capabilities` | [L300-01](../../../workshops/L300-01-learning-mode/README.md), [L200-05](../../../workshops/L200-05-pre-run-checks/README.md) |
| Probe ProcessContainer (Windows) | `probe()`, `probe(request)` → `.tier`, `.warnings`, `.error` | `MxcContainer.Probe()` → `.Tier`, `.Probes` | `v1::probe(None)`, `v1::probe(Some(&request))` (Windows builds only) | [L200-05](../../../workshops/L200-05-pre-run-checks/README.md), [L300-02](../../../workshops/L300-02-isolation-session/README.md) |
| Run once and collect the output | `await run(request)` → `.stdout`, `.stderr`, `.exitCode`, `.timedOut` | `await MxcContainer.RunAsync(request)` → `.Stdout`, `.Stderr`, `.ExitCode`, `.TimedOut` | `v1::run(request, Default::default())` → `.stdout`, `.stderr`, `.outcome` | [L100-03](../../../workshops/L100-03-sdk-quickstart/README.md) |
| Start and stream | `await spawn(request)` → `.standardOutput`, `.standardError`, `.wait()` | `await MxcContainer.SpawnAsync(request)` → `.StandardOutput`, `.StandardError`, `.WaitAsync()` | `v1::spawn(request, Default::default())` → `.take_stdout()`, `.take_stderr()`, `.wait()` | [L200-04](../../../workshops/L200-04-ways-to-run/README.md) |
| Write to stdin | `.standardInput?.end(text)` | `.StandardInput.WriteAsync(...)`, then `Dispose()` | `.take_stdin()`, `write_all`, then `drop` | [L200-04](../../../workshops/L200-04-ways-to-run/README.md) |
| Stop a running command | `.kill()` | `.Kill()` | `.kill()` | [L200-04](../../../workshops/L200-04-ways-to-run/README.md) |
| Run in a terminal (PTY) | `await spawnWithPty(request, { size })` → `.output`, `.resize()` | `MxcContainer.SpawnWithPty(request, options)` → `.Output`, `.Resize()` | `v1::spawn_with_pty(request, options)` → `.try_clone_reader()`, `.resize()` | [L200-04](../../../workshops/L200-04-ways-to-run/README.md) |
| Share the caller's stdio | `await spawnWithExtendedOptions(request, { stdio: 'inherit' })` | `MxcContainer.SpawnWithExtendedOptions(request, ...)` with `SpawnStdio.Inherit` | `v1::spawn_with_extended_options(request, options)` with `SpawnStdio::Inherit` | [L200-04](../../../workshops/L200-04-ways-to-run/README.md) |
| stdout and stderr in one pipe | None | `SpawnStdio.MergedPipes` | `SpawnStdio::MergedPipes` | [L200-04](../../../workshops/L200-04-ways-to-run/README.md) |
| Provision a container | `await provisionContainer({ containment: 'isolation_session', ... })` → `.containerId`, `.metadata` | `MxcLifecycle.ProvisionContainer(new IsolationSessionProvisionRequest(...))` → `.ContainerId`, `.Metadata` | `v1::container::provision_container(ProvisionRequest::isolation_session(...), ...)` → `.container_id`, `.metadata` | [L300-02](../../../workshops/L300-02-isolation-session/README.md) |
| Start, run, stop, remove | `await startContainer(id)`, `await runInContainer(id, request)`, `await stopContainer(id)`, `await deprovisionContainer(id)` | `MxcLifecycle.StartContainer(id)`, `RunInContainer(id, request)`, `StopContainer(id)`, `DeprovisionContainer(id)` | `v1::container::start_container(&id, ...)`, `v1::container::run_in_container(&id, request, ...)`, `v1::container::stop_container(&id, ...)`, `v1::container::deprovision_container(&id, ...)` | [L300-02](../../../workshops/L300-02-isolation-session/README.md) |
| Check a lifecycle request without running it | `await validateProvision(request)` | `MxcLifecycle.ValidateProvision(request)` | `v1::container::validate_provision(request, ...)` | [L200-05](../../../workshops/L200-05-pre-run-checks/README.md), [L300-02](../../../workshops/L300-02-isolation-session/README.md) |
| Record denials (Learning Mode) | `containment: { type: 'processcontainer', config: { captureDenials: { mode: 'block', outputPath } } }` → `.outputMetadata?.captureDenials` | `Containment = new Containment.ProcessContainer { CaptureDenials = new CaptureDenialsPolicy { ... } }` → `.OutputMetadata?.CaptureDenials` | `ProcessContainerConfig` with `capture_denials: Some(...)` → `.output_metadata` | [L300-01](../../../workshops/L300-01-learning-mode/README.md) |
| Read MXC's error | `MxcError` → `.code`, `.message`, `.remediation` | `MxcException` → `.Code`, `.Message`, `.Remediation` | `v1::Error` → `.code.as_str()`, `.message`, `.remediation` | [L100-03](../../../workshops/L100-03-sdk-quickstart/README.md) |

In TypeScript, `run`, the spawn functions and the lifecycle functions return promises, so the table shows `await`; `getPlatformSupport`, `getAvailableBackends` and `probe` return their result directly. In C#, only `RunAsync` and `SpawnAsync` return tasks. The Rust functions in the table are synchronous ([TypeScript](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L101-L305), [C#](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L113-L375)).

The SDKs have no dry run for a one-shot request: the validate functions exist only for lifecycle requests ([L200-05 step 3](../../../workshops/L200-05-pre-run-checks/README.md#3-read-the-output)).

## Errors and exit codes

MXC's errors have twelve codes ([mxc_error.rs L16-L73](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L16-L73)). The meanings come from [container-lifecycle.md L922-L935](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L922-L935); [10 Troubleshooting](../10-troubleshooting.md#the-error-codes) says what to do about each.

| Code | .NET `ErrorCode` | Executor exit code | Meaning |
|---|---|---|---|
| `malformed_request` | `MalformedRequest` | 1 | The request is not well formed: bad JSON, a missing or unknown field, or a field that the phase does not take |
| `unsupported_containment` | `UnsupportedContainment` | 1 | This build does not know the backend: a Linux request on Windows in a one-shot run, or a container ID whose prefix no lifecycle backend owns |
| `unsupported_phase` | `UnsupportedPhase` | 1 | The backend does not support this way of calling it (lifecycle or one-shot) |
| `backend_unavailable` | `BackendUnavailable` | -1 | Something that the backend needs is missing or out of reach, or an experimental backend is not authorized |
| `malformed_id` | `MalformedId` | 1 | The container ID is not well formed |
| `stale_id` | `StaleId` | 1 | The backend no longer knows the container that the ID names |
| `not_provisioned` | `NotProvisioned` | 1 | The phase needs a provisioned container |
| `not_started` | `NotStarted` | 1 | The container is provisioned but not started |
| `already_started` | `AlreadyStarted` | 1 | `start` on a running container |
| `already_stopped` | `AlreadyStopped` | 1 | `stop` on a stopped container |
| `policy_validation` | `PolicyValidation` | 1 | A well-formed request breaks a rule of the backend |
| `backend_error` | `BackendError` | -1 | Any other failure in the backend; `details` says more |

- The .NET SDK's `ErrorCode` has four more values, which are not among the twelve codes above: `NullArgument` (100), `InvalidUtf8` (101), `Panic` (102) and `ConsentWriteFailed` (103). The reference describes `ErrorCode` as the codes returned across the native FFI boundary ([types.md L347-L372](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L347-L372)).
- An exit code of -1 shows as `-1` in PowerShell, as 4294967295 in Node.js, and as 255 on Linux ([L200-05 step 4](../../../workshops/L200-05-pre-run-checks/README.md#4-check-from-the-command-line), [versioning.md L868-L891](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L868-L891)).
- When the command ran, the executor exits with the command's exit code, so a command can also exit with 1 or 255. From the executor's output, only the error envelope, `{"error":{"code":...,"message":...}}`, tells the two apart, and MXC treats it as a diagnostic, not as an authenticated result ([versioning.md L896-L899](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L896-L899)). A program that must tell them apart reliably can use an SDK, which returns MXC's errors as typed values.
- The `backend_error` envelope that L200-05 recorded for `missing-program.json` also had an `extended_error` field, which named the failing Windows call and its error code ([L200-05 step 4](../../../workshops/L200-05-pre-run-checks/README.md#4-check-from-the-command-line)).
- The envelope is built in [mxc_error.rs L254-L283](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L254-L283), and its shape is defined in [L326-L394](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L326-L394) ([12 Diagnostics and telemetry](../architecture/12-diagnostics-and-telemetry.md#the-error-envelope)).

## Checks before and after a run

| Check | Command | What this guide recorded | Source |
|---|---|---|---|
| The executor's version (Windows) | `(Get-Item wxc-exec.exe).VersionInfo.ProductVersion` | `1.3.0+6ed7dd96` | [L100-01](../../../workshops/L100-01-run-with-wxc-exec/README.md#check-them-automatically) |
| The host (Windows) | `wxc-exec.exe --probe` | Exit code 0, with `"tier": "base-container"`, `"warnings": []` and `"isolationSessionAvailable": true` | [05 Setting up MXC](../05-setup.md#ask-the-executor), [L100-01 step 1](../../../workshops/L100-01-run-with-wxc-exec/README.md#1-check-the-host) |
| The host (Linux) | `lxc-exec --available-backends` | `[{"backend":"bubblewrap","capabilities":["proxyEnforcement"]}]`, on a host without LXC | [05 Setting up MXC](../05-setup.md#ask-the-executor) |
| The host, from a program | The SDK's platform support and available backends | Supported, and the backends with their capabilities | [05 Setting up MXC](../05-setup.md#ask-the-sdk) |
| Can this host enforce the request (Windows) | `wxc-exec.exe --probe request.json` | Exit code 0 and the same JSON; exit code 1 and an `error` field when it cannot | [L100-01 step 4](../../../workshops/L100-01-run-with-wxc-exec/README.md#4-ask-whether-this-host-can-enforce-the-request) |
| Is the request valid | `wxc-exec.exe --dry-run request.json`, `lxc-exec --dry-run request.json` | Exit code 0 and `Dry run completed. Result: validation passed` ([script_runner.rs L119](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L119)) | [L200-05 step 4](../../../workshops/L200-05-pre-run-checks/README.md#4-check-from-the-command-line) |
| Is a lifecycle request valid | `wxc-exec.exe --operation provision --dry-run x.provision.json` | Exit code 0 and `{"result":{}}` on stdout, for the provision file of L300-02. A refusal exits with 1 and writes the envelope to stdout | [Runs for this page](#runs-for-this-page), [L200-05 step 4](../../../workshops/L200-05-pre-run-checks/README.md#4-check-from-the-command-line) |
| Can this host record denials | Look for `captureDenials` in the capabilities of `processcontainer` | `This host can record denials: ProcessContainer has the captureDenials capability.` | [L300-01](../../../workshops/L300-01-learning-mode/README.md#expected-output) |
| How the run ended | The exit code and stderr | The command's exit code and no `{"error":...}` line. A refusal gives one envelope line and exit code 1, or -1 for `backend_unavailable` and `backend_error` | [L100-01 step 8](../../../workshops/L100-01-run-with-wxc-exec/README.md#8-see-a-request-that-mxc-refuses) |
| What happened in the run | `wxc-exec.exe --debug request.json` | SECTION lines, the output, then `Exit code: 0 (0x00000000)` | [L100-01 step 7](../../../workshops/L100-01-run-with-wxc-exec/README.md#7-look-inside-a-run) |
| After lifecycle work | `wxc-exec.exe x.deprovision.json --operation deprovision --container-id <id>` | The container and its account are gone | [L300-02 clean up](../../../workshops/L300-02-isolation-session/README.md#clean-up) |

The checks do not find everything. [L200-05 step 4](../../../workshops/L200-05-pre-run-checks/README.md#4-check-from-the-command-line) gave six requests to `wxc-exec` on Windows. Two of them are controls: the dry run and the probe both passed the valid `echo.json`, and the dry run refused the Linux request `configs\linux\echo.json` with `unsupported_containment`, exit code 1. The figure shows the other four, which are faulty or unusual:

<!-- figure:R02 -->
![Figure R02: A request that passes both checks can still fail when it runs](../../../assets/figures/en/pre-run-checks.svg)

<details>
<summary>Description of Figure R02</summary>

A table of four request files given to wxc-exec on Windows with --probe, with --dry-run, and as a real run. The columns are, from left to right, the request, --probe, --dry-run and the run; each of the three result columns is a separate call to wxc-exec. In the two check columns, a check mark means that the check stopped the request (exit code 1), and a cross that it let the request through (exit code 0). Row 1, relative-path.json (a relative path in the policy): both --probe and --dry-run stopped it, and in the run MXC refused it (exit code 1, policy\_validation). Row 2, env-without-systemroot.json (process.env without SYSTEMROOT): --probe let it through, --dry-run stopped it, and in the run MXC refused it (exit code 1, policy\_validation). Row 3, missing-program.json (a program that does not exist): both --probe and --dry-run let it through, and in the run it failed to start (exit code -1, backend\_error). Row 4, workload-exit-1.json (the command exits with 1): the checks were not tried, and in the run the command exited with 1 (exit code 1, no envelope). The highlighted band at the bottom says that checks and exit codes have limits: neither check starts the program. Exit code 1 can be MXC's refusal or the command's own exit; to tell them apart reliably, use an SDK's typed errors.

</details>
<!-- /figure:R02 -->

On Linux, `lxc-exec` showed the same pattern, with these differences:

- A path with `..` (`dot-dot.json`): the dry run and the run both refused it with `policy_validation`, exit code 1.
- A program that does not exist: the dry run exited with 0, and the run with 127 and the shell's `not found`, without an envelope.
- A command that exits with 255 gives 255, which is how -1 appears on Linux.
- A relative path is resolved from the folder where you run `lxc-exec`, and the dry run only warns about it. Use absolute paths.

## Runs for this page

These results were recorded for this page on 2026-12-26, on Windows 11 Enterprise 26H2 (build 26300.10191, x64) with `wxc-exec` 1.3.0+6ed7dd96. None of the runs creates a container.

- `wxc-exec.exe --operation start --container-id zz:test <file>`, where no backend owns the prefix `zz`. All four exited with 1:
  - `{"version":"1.0.0"}` gave `unsupported_containment`, because the file itself is valid.
  - With `"phase":"start"` or `"sandboxId":"zz:json"` in the file, it gave `malformed_request` for a duplicate field.
  - With `"sessionId":"zz:json"`, it gave `malformed_request` for an unknown field, because `start` does not take `sessionId`.
- `wxc-exec.exe --operation provision --dry-run workshops\L300-02-isolation-session\configs\leftover.provision.json` exited with 0 and wrote `{"result":{}}` to stdout. A dry run calls only the backend's validation and returns before `provision` ([state_aware_dispatch.rs L185-L192](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/state_aware_dispatch.rs#L185-L192)), so no account or container is made.

The error lines of the first run:

```text
{"error":{"code":"unsupported_containment","message":"no state-aware backend registered for prefix \"zz\""}}
{"error":{"code":"malformed_request","message":"Invalid phase declaration: duplicate field `phase` at line 1 column 42"}}
{"error":{"code":"malformed_request","message":"Invalid start request: Invalid configuration: duplicate field `sandboxId` at line 1 column 68"}}
{"error":{"code":"malformed_request","message":"Invalid start request: Invalid configuration at `sessionId`: unknown field `sessionId`, expected one of `$schema`, `_comment`, `version`, `phase`, `sandboxId`, `telemetry` at line 1 column 30"}}
```

## What this page does not confirm

- `mxc-exec-mac` comes from the source only; this guide did not run it on a Mac.
- The flags marked "No" were not run by this guide. Their meanings come from the help text and the source.
- policy.md says only that `containment` defaults to the host's native process sandbox. That this is the backend that the `process` intent names for each OS is this guide's reading of the two pages.
- The SDK table covers the calls that the labs ran. The API references list more, such as the IDs of containers parsed from text and the other validate functions.

## Next steps

- [Backend matrix](backend-matrix.md): which backend supports what.
- [10 Troubleshooting](../10-troubleshooting.md): what to do when a check or a run fails.
- [12 Glossary](../12-glossary.md): the terms on this page.
- [L200-05 Checks before a run](../../../workshops/L200-05-pre-run-checks/README.md): run the checks yourself.
