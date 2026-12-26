# Troubleshooting

English | [日本語](../ja/10-troubleshooting.md)

> **Level:** L100–L400 · **Reading time:** about 25 minutes · **Based on:** MXC v1.3.0 (released 2026-12-19). The rows come from the setup page, the labs and the architecture pages, which say where each message was seen; rows marked *(from the source)* were not seen in a run. The outputs that this page quotes were run again on 2026-12-26, on Windows with `wxc-exec` (ProcessContainer) and in WSL2 with `lxc-exec` (Bubblewrap).

This page starts from what you see and leads to the cause and the fix. It gathers the failures that this guide met and links each one to the page that tells the whole story. If nothing here matches, [Getting more information](#getting-more-information) shows how to make MXC say more.

## First, find out who failed

When a run goes wrong, one of three things failed:

1. **MXC refused the request.** Nothing started. Stderr ends with one JSON line, the error envelope, and the executor exits with 1.
2. **The backend could not provide or run the sandbox.** The envelope says `backend_unavailable` or `backend_error`, and the executor exits with -1.
3. **The command ran in the sandbox and failed.** There is no envelope. The exit code and the messages are the command's own.

The envelope is one line, `{"error":{"code":…,"message":…}}` ([Architecture 12](architecture/12-diagnostics-and-telemetry.md#the-error-envelope)). MXC writes it only for an error of its own; a command that "merely exits non-zero on its own" gets none ([script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L144-L173)). The lines before it can be the command's stderr or MXC's notes, so look for the line that starts with `{"error":` instead of reading all of stderr. For a lifecycle operation (`--operation`), the envelope goes to stdout, except for `exec` ([Architecture 12](architecture/12-diagnostics-and-telemetry.md#where-the-envelope-goes)).

<!-- figure:F10 -->
![Figure F10: First find out who failed: MXC, the backend or the command](../../assets/figures/en/who-failed.svg)

<details>
<summary>Description of Figure F10</summary>

A table for telling what failed when a run goes wrong. The rows are the three things that can fail, and the columns are what failed, what you see, the exit code and the section to read next. In the first row, MXC refused the request and nothing started: stderr ends with one line, {"error":{"code":…}}, with a code such as malformed\_request or policy\_validation. The exit code is 1, and the section to read next is When MXC refuses the request. In the second row, the backend could not provide or run the sandbox: backend\_unavailable means that the host lacks what the backend needs, and backend\_error that the sandbox did not start, or the run failed or timed out. The exit code is -1, shown as 255 in Linux shells, and the sections to read next are Before the run: what the host needs, and Slow runs, timeouts and hangs. In the third row, the command ran in the sandbox and failed: there is no envelope, and the exit code and the messages are the command's own, which can also be 1 or 255. The section to read next is When the command fails inside the sandbox. A band at the bottom covers the cases where these signs are not enough: on Windows, a program that the UI policy stops (0xC0000142) gives backend\_error, but with its own exit code, and a command can print a line that looks like an envelope, so use an SDK's typed errors to tell them apart reliably.

</details>
<!-- /figure:F10 -->

The requests are shown here by name. `bad-version.json` names the contract version 9.9.9, `exit-3.json` runs `cmd.exe /d /c exit 3` in a granted folder, and `loop.json` runs an endless loop with a `process.timeout` of 3000 ms, as in the [timeout recipe](09-policy-cookbook.md#stop-a-command-that-runs-too-long). Each output is stderr without its empty lines, and the last line (`exit code N`) is the executor's exit code, added for reading:

```text
> wxc-exec.exe bad-version.json
Configuration parse error: Unsupported contract version. Registered versions are: 0.9.0-alpha, 1.0.0, 1.1.0-alpha
{"error":{"code":"malformed_request","message":"Configuration parse error: Unsupported contract version. Registered versions are: 0.9.0-alpha, 1.0.0, 1.1.0-alpha"}}
exit code 1

> wxc-exec.exe exit-3.json
exit code 3

> wxc-exec.exe loop.json
{"error":{"code":"backend_error","message":"script timed out after 3000ms: script timed out after 3000ms"}}
exit code -1

$ lxc-exec loop.json
{"error":{"code":"backend_error","message":"script timed out after 3000ms: Bubblewrap: script timed out"}}
exit code 255
```

An exit code of -1 looks different in each place: PowerShell shows `-1`, Linux shells show `255`, and Node.js on Windows reports `4294967295` ([L200-05, step 4](../../workshops/L200-05-pre-run-checks/README.md#4-check-from-the-command-line)). The command can also exit with 1, or with 255 on Linux, and it shares stderr, so it can print a line that looks like an envelope. MXC's documentation calls the envelope a diagnostic, not an authenticated result. A program that must tell the two apart reliably can use an SDK, which returns MXC's errors as typed values, apart from the command's output (the same step).

| What you see | What failed | Read next |
|---|---|---|
| An envelope, and exit code 1 | MXC refused the request. Nothing started | [When MXC refuses the request](#when-mxc-refuses-the-request) |
| `backend_unavailable`, and exit code -1 | The host lacks something that the backend needs | [Before the run: what the host needs](#before-the-run-what-the-host-needs) |
| `backend_error`, and exit code -1 | The sandbox did not start, or the run failed or timed out | The message, then [Before the run](#before-the-run-what-the-host-needs) or [Slow runs, timeouts and hangs](#slow-runs-timeouts-and-hangs) |
| `backend_error` with `STATUS_DLL_INIT_FAILED (0xC0000142)`, and exit code -1073741502 on Windows | The program could not start under the UI policy. This envelope is the exception: the exit code is the program's own | [When the command fails inside the sandbox](#when-the-command-fails-inside-the-sandbox) |
| No envelope, and an exit code other than 0 | The command ran and failed | [When the command fails inside the sandbox](#when-the-command-fails-inside-the-sandbox) |
| Nothing until the timeout | The command waited: for input, for an error dialog, or on a busy PC | [Slow runs, timeouts and hangs](#slow-runs-timeouts-and-hangs) |

The SDKs turn the envelope into their own errors: `MxcError` with a `code` in TypeScript ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L418-L440)), `MxcException` in .NET ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L585-L609)) and `Error` in Rust ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L177-L211)). Some SDK checks run before MXC sees the request, so the same mistake can give different errors: for an IsolationSession provision that blocks outgoing traffic, the TypeScript SDK returns `malformed_request`, the .NET SDK throws `ArgumentException`, and the Rust SDK returns `policy_validation` ([Architecture 05](architecture/05-isolationsession.md#policy-limits)).

### The error codes

| Code | Exit code | What it means | What to do |
|---|---|---|---|
| `malformed_request` | 1 | The JSON does not parse, or a field is missing, unknown, of the wrong type or not part of this phase | Fix the field that the message names |
| `unsupported_containment` | 1 | This build has no backend for `containment`, or for the prefix of the container ID | Check the list of backends ([05 Setup, step 4](05-setup.md#step-4-check-that-mxc-runs)). In Rust, turn on the backend's feature |
| `unsupported_phase` | 1 | A lifecycle call to a backend that has only one-shot runs, or the reverse. `wxc-exec` refuses a `provision` for such a backend earlier, as `malformed_request` | Use the kind of call that the backend supports ([Architecture 10](architecture/10-lifecycle-and-io.md#which-backends-support-a-lifecycle)) |
| `backend_unavailable` | -1 | The backend's runtime is missing or stopped, or an experimental backend was not authorized | See [Before the run](#before-the-run-what-the-host-needs) |
| `malformed_id` | 1 | The container ID does not parse | Pass the ID that `provision` returned, unchanged |
| `stale_id` | 1 | The ID names a container that no longer exists | Provision a new container |
| `not_provisioned`, `not_started`, `already_started`, `already_stopped` | 1 | The call does not fit the container's state | Call provision, start, exec, stop and deprovision in this order |
| `policy_validation` | 1 | The request is well formed, but breaks a rule of the backend | Read the message: it says what to change |
| `backend_error` | -1 | Everything else: the sandbox did not start, or the run failed or timed out | Read the message, and the lines before the envelope |

The codes and their exit codes are in [mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L17-L32) and [mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L53-L73), and their meanings in [the container lifecycle design](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L922-L935). Backends do not always use the most specific code:

- IsolationSession refuses a one-shot request that it cannot enforce with `backend_error`, and so exit code -1, with the reason in the message ([Architecture 05](architecture/05-isolationsession.md#policy-limits)).
- On IsolationSession, a command before the first `start` or after a `stop` failed with `backend_error (0x80070520)`, not `not_started`. With the TypeScript SDK, a second `start` succeeded, where the design expects an error ([L300-02](../../workshops/L300-02-isolation-session/README.md#verification-record)).
- In a build without the `wslc` or `isolation_session` feature, lifecycle calls on that backend get `backend_unavailable`, and one-shot requests get `unsupported_containment` ([Architecture 10](architecture/10-lifecycle-and-io.md#errors)).

So branch on the code, and show the message to a person.

## When MXC refuses the request

These runs end before anything starts, with exit code 1. On Windows, `wxc-exec --dry-run` checks a request without running it. In [L200-05](../../workshops/L200-05-pre-run-checks/README.md#4-check-from-the-command-line), it caught a relative path, as `--probe` did, and an `env` without `SYSTEMROOT`, which `--probe` passed. Neither caught a program that does not exist.

| What you see | Why | What to do |
|---|---|---|
| `malformed_request`: `Unsupported contract version. Registered versions are: 0.9.0-alpha, 1.0.0, 1.1.0-alpha` | `version` names a contract that this build does not have | Use `1.0.0`, the current stable contract. `1.1.0-alpha` is the development contract, with the experimental features ([02 Core concepts](02-core-concepts.md#contract-versions)) |
| `malformed_request`: ``Invalid configuration at `test`: unknown field `test`, expected one of `$schema`, `_comment`, `version`, …`` | A field is misspelled, misplaced or not in this contract. The message lists the fields that are allowed at that place | Fix the field at that path. The UI fields that only ProcessContainer has go in `processContainer.ui` ([L200-03, step 9](../../workshops/L200-03-ui-policy/README.md#9-see-requests-that-mxc-refuses)) |
| `malformed_request`: ``Invalid configuration at `filesystem.readwritePaths`: invalid type: string "notalist", expected a sequence`` | A value has the wrong type | Write a list, such as `["C:\\work"]` |
| `malformed_request`: `Unsupported containment for provision phase` | A lifecycle call (`--operation provision`) for a backend without a lifecycle, such as ProcessContainer | Send a one-shot request, or use a backend with a lifecycle ([Architecture 10](architecture/10-lifecycle-and-io.md#a-lifecycle-phase-on-processcontainer)) |
| `policy_validation`: `… expected a fully qualified Windows filesystem path; ProcessContainer does not resolve policy paths against process.cwd` | A policy path on Windows is relative, or holds a variable such as `%USERPROFILE%`, which MXC does not expand | Write the full path ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L579-L585), [Architecture 10](architecture/10-lifecycle-and-io.md#a-lifecycle-phase-on-processcontainer)) |
| `policy_validation`: `Filesystem path '/tmp/../etc' (filesystem.readwritePaths) contains a '..' segment; specify a fully resolved path without '..'.` | Bubblewrap and LXC refuse `..` in policy paths | Write the resolved path |
| `policy_validation`: ``The supplied `process.env` cannot launch a Windows process container because it is missing the required variable(s): SYSTEMROOT, LOCALAPPDATA.`` | Your own `env` replaces the default environment, and Windows needs both variables | Pass both, or set `inheritDefaultEnv` ([Architecture 03](architecture/03-policy-model.md#process-settings-that-affect-containment)) |
| `policy_validation`: `WSLc: the ui section is not supported. …` | IsolationSession and WSLc enforce no UI policy, and refuse a `ui` section | Leave out `ui`, knowing that no UI restriction applies then ([L200-03, step 9](../../workshops/L200-03-ui-policy/README.md#9-see-requests-that-mxc-refuses)) |
| `policy_validation`: `WSLC image '<name>' is not cached, and this sandbox's egress default is deny.` | The image is not in the store, and the policy blocks the download | Fill the store first ([L300-03](../../workshops/L300-03-wslc/README.md#when-a-step-fails)) |
| `malformed_request` on Windows, or `backend_error` on Linux, for a proxy setting | The request has the proxy policy of the other system | Keep one policy per system ([09 Policy cookbook](09-policy-cookbook.md#pitfalls)) |
| `malformed_request`: `Configuration parse error: Filesystem path '\\server\share\x' could not be checked: filesystem probe timed out after 5000ms. Refusing sandbox startup; check for an unreachable mount or blocked filesystem.` | Before it starts anything, MXC checks each path in `readonlyPaths`, `readwritePaths` and `deniedPaths` on the host ([config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1211-L1226)), and gives up after 5 seconds ([filesystem_probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/filesystem_probe.rs#L11)). A share on a server that the host cannot reach takes longer | Make sure that the host can reach the share, or copy what the command needs to a local folder |

The first six rows were run again for this page on 2026-12-26: the `..` row in WSL2, the version row on both systems, and the other four on Windows. The last row comes from a dry run on Windows on the same day, with a share on a server that the PC could not reach. The other rows come from runs on the pages that they link to.

**A relative path on Linux is not refused.** Bubblewrap refuses a `..` segment but not a relative path ([filesystem_resolve.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/filesystem_resolve.rs#L20-L38)), and "Relative entries are resolved from MXC's working directory" ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L514-L519)): the folder where the executor runs, not `process.cwd`. On 2026-12-26 in WSL2, a policy with `"readonlyPaths": ["mxc-ts-rel/work"]` let the command read `~/mxc-ts-rel/work/note.txt` when `lxc-exec` ran in the home folder. Run from `/tmp`, the same request failed, with exit code 255:

```text
bwrap: Can't find source path /tmp/mxc-ts-rel/work: No such file or directory
{"error":{"code":"backend_error","message":"Bubblewrap: could not read the sandbox's capabilities from /proc/<pid>/status: No such file or directory (os error 2)"}}
```

The envelope does not name the path; only Bubblewrap's line before it does. With `process.cwd` set to another granted folder, the path was still taken from the executor's folder: `"readonlyPaths": ["work"]` failed with `Can't find source path /tmp/work`. A full path that does not exist fails in the same way: on the same day, `/tmp/gs-no-such-folder-xyz` in `readonlyPaths` or in `readwritePaths` gave the same two lines and exit code 255. The same path in `deniedPaths`, with no read-only grant above it, did not stop the run. `--dry-run` passes such a request, with only a warning when the folder does not exist ([L200-05, step 4](../../workshops/L200-05-pre-run-checks/README.md#4-check-from-the-command-line)). Write full paths on Linux too.

## Before the run: what the host needs

On Windows, `wxc-exec --probe <request>` says whether this host can enforce the request on ProcessContainer. On Linux, `lxc-exec --available-backends` lists the backends that the host offers. The SDKs have functions for the same checks ([L200-05](../../workshops/L200-05-pre-run-checks/README.md)). When the Node.js or .NET SDK reports the host as supported, it means only that some backend is available, and MXC does not fall back to it: check that your backend is in the list ([05 Setup](05-setup.md#when-something-fails)).

### Windows hosts

| What you see | Why | What to do |
|---|---|---|
| `supported: false` with `ProcessContainer requires PSEC`, or `backend_unavailable` with `Windows ProcessContainer is unavailable: PSEC is not enabled` | This Windows has no PSEC, or has it off, as on Windows Server and on GitHub's `windows-latest` runner | Use Windows 11 at the builds in [05 Setup](05-setup.md#windows), and check the list as [L300-05](../../workshops/L300-05-policy-tests/README.md#7-when-the-checks-cannot-run) does |
| `isolation_session` is missing from the list | The build is too old, Windows has not enabled isolation sessions, the process runs without an interactive sign-in, or, in Rust, the feature is off | Check each condition in [05 Setup](05-setup.md#when-something-fails) |
| `WSLC runtime unavailable` | WSL is missing or older than 3.0.5, or the Virtual Machine Platform optional component is off | Run `wsl --update`, and check `wsl --version` ([05 Setup](05-setup.md#when-something-fails)) |
| `wslc` is missing from the list of a Rust program, or `backend_unavailable: failed to reach the WSLc daemon: spawn wslc daemon <folder>\wxc-wslc-daemon.exe: The system cannot find the file specified.` | The `wslc` feature is off, or `wslcsdk.dll` or the daemon is not next to the program | Turn on the feature, and copy the three WSLc files ([05 Setup](05-setup.md#rust-backends-are-build-features), [L300-03](../../workshops/L300-03-wslc/README.md#when-a-step-fails)) |
| `WSLc store unavailable: the image store at <folder> is already held by another live session` *(from the source)* | Another run or a daemon holds the store. A daemon keeps its slot until it has been idle for 300 seconds | Wait for the other run to end, or for the daemon to exit ([L300-03](../../workshops/L300-03-wslc/README.md#when-a-step-fails)) |
| `backend_unavailable`: `the 'microvm' backend is experimental; enable experimental features to use it` | Experimental backends need `--experimental`, or the experimental option of the V1.Dev JSON APIs. The typed V1 APIs never authorize them | See [Architecture 09](architecture/09-experimental-backends.md#what-experimental-means-in-v130) |
| `Windows Sandbox is not available on this host. Enable the 'Containers-DisposableClientVM' optional feature and reboot.` | Windows Sandbox is not enabled | Ask an administrator to enable it. [L400-07](../../workshops/L400-07-windows-sandbox/README.md#when-a-step-fails) lists the other Windows Sandbox failures |
| `NVX signed bundled agent: backend_unavailable: no agent bundle is beside …` | The MicroVM bundle `aci-edge-sandboxes` is not next to `wxc-exec.exe` | Use the `x64` folder of the release zip ([L400-08](../../workshops/L400-08-microvm-hyperlight/README.md#when-a-step-fails)) |
| `hyperlight is not available on this host: no hyperlight image found for the python runtime` | The Hyperlight runtime is not installed | Run `wxc-exec.exe --setup-hyperlight=python` ([L400-08](../../workshops/L400-08-microvm-hyperlight/README.md#when-a-step-fails)) |

### Linux hosts

| What you see | Why | What to do |
|---|---|---|
| `bubblewrap` is missing from the list | `bwrap` is missing or older than 0.5.0 | Install Bubblewrap 0.5.0 or later. The Node.js SDK caches the result for the life of the process, so restart Node.js afterwards ([05 Setup](05-setup.md#when-something-fails)) |
| On Ubuntu 24.04 or later: `Bubblewrap: could not read the sandbox's capabilities from /proc/<pid>/status: No such file or directory (os error 2): bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted` | AppArmor restricts unprivileged user namespaces. With all outbound traffic blocked, Bubblewrap uses its isolated network mode, and cannot set up the loopback interface of the sandbox's network ([L400-01](../../workshops/L400-01-agent-tool-sandbox/README.md#when-a-step-fails)) | Permit user namespaces with an AppArmor profile, or, on a host that you throw away, clear `kernel.apparmor_restrict_unprivileged_userns` ([L300-04](../../workshops/L300-04-linux-backends/README.md#prerequisites)) |
| On Ubuntu 24.04 or later: `Bubblewrap: user namespace startup exited during startup (exit status: 1): stderr: unshare: write failed /proc/self/uid_map: Operation not permitted.` | The same restriction, met earlier. With network rules or a proxy, MXC creates a user namespace with `unshare` before Bubblewrap starts ([L400-03](../../workshops/L400-03-credential-proxy/README.md#when-a-step-fails)) | The same |
| A warning or a `backend_error` that says `runtimeConfig.networkProxy requires 'slirp4netns'`, or `requires a working slirp4netns installation` *(from the source)* | `slirp4netns` is missing, or the copy that MXC found first does not work | Install `slirp4netns` ([L300-04](../../workshops/L300-04-linux-backends/README.md#when-a-step-fails)) |
| `Bubblewrap: root requires a reserved allocation of at least 65536 IDs in /etc/subuid` | Bubblewrap ran as root, which runs the workload as reserved subordinate IDs | Run it as yourself ([L300-04](../../workshops/L300-04-linux-backends/README.md#when-a-step-fails)) |
| `bwrap: Can't find source path <path>: No such file or directory`, then a `backend_error` about the sandbox's capabilities | A path in `readonlyPaths` or `readwritePaths` does not exist. A relative path is resolved from the folder where the executor runs, not from `process.cwd` | Grant full paths that exist ([When MXC refuses the request](#when-mxc-refuses-the-request)) |
| `Bubblewrap: missing deniedPaths entry '<path>' beneath read-only '<path>' requires bwrap 0.11.0 or newer for private read-only overlays; found <version>.` | A denied path that does not exist is beneath a read-only grant, and `bwrap` is older than 0.11.0 | Create the path first, or use `bwrap` 0.11.0 or later with unprivileged OverlayFS ([Architecture 07](architecture/07-linux-backends.md#filesystem-policy-as-mounts)) |
| ``LXC: the LXC runtime is not available on this host — `lxc-ls --version` did not run.`` | LXC is not installed | `sudo apt install lxc` ([L300-04](../../workshops/L300-04-linux-backends/README.md#when-a-step-fails)) |
| `Invalid /proc/<pid>/uid_map: row 1: maps to outside ID 0.` | Root has no ID map, so root in the container would be root on the host. MXC stops before the command runs | Add the ID ranges and the map ([L300-04](../../workshops/L300-04-linux-backends/README.md#prerequisites)) |
| `Received container state "ABORTING" instead of "RUNNING"` | LXC cannot mount a granted folder, for example under a home folder of mode 750 | Move the folder, or `chmod o+x` the folder that `namei -l` shows. `lxc-exec` shows `lxc-start`'s own error ([L300-04](../../workshops/L300-04-linux-backends/README.md#when-a-step-fails)) |
| An allowed address is blocked in an LXC container | The host's `FORWARD` chain drops the traffic, for example because Docker set it to `DROP` | See [L300-04](../../workshops/L300-04-linux-backends/README.md#prerequisites) |

MXC looks for `bwrap`, `slirp4netns` and the other tools that Bubblewrap needs on `PATH` first, and then in `/usr/local/sbin`, `/usr/local/bin`, `/usr/sbin`, `/usr/bin`, `/sbin` and `/bin` ([host_tools.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/host_tools.rs#L10-L17), [host_tools.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/host_tools.rs#L40-L74)). So taking a tool off `PATH` does not hide it. On 2026-12-26, a run with `PATH=/nonexistent`, and a run with network rules and a `PATH` that held every program of `/usr/bin` except `slirp4netns`, both ran normally. The Bubblewrap guide's own table says "not on PATH" ([bubblewrap-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1257-L1269)).

## When the command fails inside the sandbox

Here there is no envelope: the exit code and the messages are the command's own. A denial looks different on each system. On Windows, ProcessContainer denies the access; on Linux, what is not granted is not in the sandbox at all.

| What you see | Why | What to do |
|---|---|---|
| `Access is denied.`, exit code 1 (Windows) | The path is not granted, or is in `deniedPaths` | Grant the path, or keep it denied on purpose ([L200-01](../../workshops/L200-01-filesystem-policy/README.md#3-read-the-output)) |
| `No such file or directory` for a file that exists on the host (Linux) | Bubblewrap mounts only the granted paths | Grant the path ([L200-01](../../workshops/L200-01-filesystem-policy/README.md#3-read-the-output)) |
| `Read-only file system` (Linux) | The path is granted read-only | Grant it in `readwritePaths` |
| `Permission denied` for a file in `deniedPaths` (Linux) | Bubblewrap masks a denied file, and the file cannot be opened | Nothing: the denial works ([L400-03](../../workshops/L400-03-credential-proxy/README.md#4-read-the-output)) |
| `The current directory is invalid.` (Windows) | No `cwd` and no granted folder: the command started in `C:\`, which the container cannot read. `cmd.exe` runs its built-in commands there, but cannot start other programs | Set `cwd` to a granted folder ([09 Policy cookbook](09-policy-cookbook.md#rules-for-every-recipe)) |
| The command runs in `C:\WINDOWS\System32` (Windows) | `cwd` does not exist, is relative, or holds a variable. MXC passes it on unchanged and does not refuse it | Use a full path that exists and is granted ([Architecture 03](architecture/03-policy-model.md#process-settings-that-affect-containment), [Architecture 10](architecture/10-lifecycle-and-io.md#a-lifecycle-phase-on-processcontainer)) |
| `dir` prints `Access is denied.` in a granted folder (Windows) | On the PC used for this guide, `dir` needed to read `C:\` as well: with `C:\` in `readonlyPaths`, it listed the folder. A grant on a drive root covers only the root itself, not the folders under it | List with `for`, or grant `C:\` read-only ([L200-01](../../workshops/L200-01-filesystem-policy/README.md#part-3-a-folder-that-can-be-listed-but-not-read)) |
| `'curl.exe' is not recognized as an internal or external command` (Windows) | Your own `env` has no `PATH` | Add `PATH`, or use `inheritDefaultEnv` ([09 Policy cookbook](09-policy-cookbook.md#pitfalls)) |
| A fallback such as `\|\| echo blocked` prints "blocked", but nothing was blocked | The program did not start, for one of the reasons above | Keep the program's own error in the output ([09 Policy cookbook](09-policy-cookbook.md#pitfalls)) |
| `STATUS_DLL_INIT_FAILED (0xC0000142)` and a `backend_error` envelope, exit code -1073741502 (Windows) | Under the default UI policy, programs that import `user32.dll` cannot start: Node.js, Git, PowerShell, `where.exe` | Set `"ui": { "disable": false }` for that program ([L200-03, step 3](../../workshops/L200-03-ui-policy/README.md#3-run-uiprobe-with-no-ui-section)). The hint also names `ui.allowWindows`, which the v1.3.0 SDKs do not have |
| `EPERM` from Node.js at the first folder that it cannot read (Windows) | Node.js looks up the real path of the script, folder by folder from `C:\` | Start the script with `--preserve-symlinks-main` ([L200-04](../../workshops/L200-04-ways-to-run/README.md#1-read-the-program)) |
| `curl: (6) Could not resolve host` | Outgoing traffic is denied, and the name lookup failed | Allow the destination, or send the traffic through a proxy ([09 Policy cookbook](09-policy-cookbook.md#allow-one-destination)) |
| `curl: (7) Failed to connect`, at once | Windows refuses a denied connection at once, and so does Linux when the policy has no network rules | The same |
| `curl: (28)` after the client's own timeout (Linux) | With network rules, Bubblewrap drops the packets of a denied connection | Give every client a timeout ([L200-02](../../workshops/L200-02-network-policy/README.md#part-2-allow-an-address-and-a-port)) |
| `CONNECT tunnel failed, response 403` | Your proxy refused the destination. The exit code depends on the curl version: 7 with curl 8.21.0, 56 with curl 8.5.0 | Nothing, if the destination is not on your list ([L200-02](../../workshops/L200-02-network-policy/README.md#part-6-your-own-allowlisting-proxy)) |
| `timeout.exe` or `waitfor.exe` ends at once without output (Windows) | This guide did not find out why | To test a timeout, use a loop, as the [timeout recipe](09-policy-cookbook.md#stop-a-command-that-runs-too-long) does |
| Messages that are not in English, or unreadable characters (Windows) | Windows writes its messages in its display language and in the console's code page | Compare exit codes and error codes, not the text ([L400-04](../../workshops/L400-04-dev-json-api/README.md#when-a-step-fails)) |

On 2026-12-26 these were run again for this page: `Access is denied.`, `No such file or directory`, `Read-only file system`, `The current directory is invalid.`, the start in `System32` with a `cwd` that does not exist, both `dir` runs, the 0xC0000142 failure, and `curl` with exit codes 6, 7 and 28. Windows' curl 8.21.0 printed `Failed to connect to 1.1.1.1:443 after 14 ms: Could not connect to server`, and Linux's curl 8.5.0 `Failed to connect to 1.1.1.1 port 443 after 0 ms: Couldn't connect to server`, so match the exit code rather than the words.

## Slow runs, timeouts and hangs

| What you see | Why | What to do |
|---|---|---|
| `backend_error`: `script timed out after 3000ms: script timed out after 3000ms` (Windows) or `script timed out after 3000ms: Bubblewrap: script timed out` (Linux), exit code -1 | The command ran past `process.timeout`. On 2026-12-26, a limit of 3000 ms ended the runs after 3.3 seconds on Windows and 3.0 seconds on Linux | Raise the limit, or find out why the command does not end. Output written before the limit is kept ([09 Policy cookbook](09-policy-cookbook.md#stop-a-command-that-runs-too-long)) |
| A Windows run waits until its timeout, and the dialog "The application was unable to start correctly (0xc0000142)" appears. The System log has an Application Popup event (ID 26) | The program could not start, as in the 0xC0000142 row above, and the calling process has error dialogs on, as a PowerShell 7 window does. The workload inherits the setting, and waits for the dialog | Turn the dialogs off with `SetErrorMode(0x8003)` before the run, or send requests from Node.js, which turns them off. Windows PowerShell 5.1 turns them off itself ([L200-03](../../workshops/L200-03-ui-policy/README.md#without-the-call-to-seterrormode), [Architecture 04](architecture/04-processcontainer.md#powershell-as-a-workload)) |
| A command that reads standard input waits | `wxc-exec` passes its own standard input to the command. In a terminal, that is your keyboard | Redirect it from `nul`, or pipe the input in ([Architecture 10](architecture/10-lifecycle-and-io.md#stdin-through-wxc-exec)) |
| Windows Sandbox: a run started by your program waits after `received Ready from guest agent` | `wxc-exec` reads its standard input to the end before it runs the command | Give it no standard input, or close it ([L400-07](../../workshops/L400-07-windows-sandbox/README.md#when-a-step-fails)) |
| Windows Sandbox: `rendezvous failed: timed out waiting for rendezvous file … after 360s`, after 6 to 10 minutes | The guest agent did not start in the VM | Run it again ([L400-07](../../workshops/L400-07-windows-sandbox/README.md#when-a-step-fails)) |
| Checks fail that pass at other times: a name lookup that took up to 24 seconds, an agent turn that did not end within 5 minutes, a server whose exit MXC reported up to 81 seconds late | On the PC used for this guide, these happened while other programs kept the CPU at 100%. The cause of the late exits was not found | Measure the load, for example with `Get-Counter '\Processor(_Total)\% Processor Time'`, and run again when the PC is less busy ([L400-01](../../workshops/L400-01-agent-tool-sandbox/README.md#when-a-step-fails), [L400-02](../../workshops/L400-02-mcp-server-sandbox/README.md#when-a-step-fails)) |
| A run of an SDK program takes minutes | Each step starts a new sandbox. In L400-03, with the CPU at 80 to 100%, a run took 27 to 98 seconds on Windows, and the first run of one program 546 seconds; in WSL2, 8 to 26 seconds | Wait, and give each step a limit ([L400-03](../../workshops/L400-03-credential-proxy/README.md#when-a-step-fails)) |

## Building and installing

| What you see | Why | What to do |
|---|---|---|
| `cargo build` fails in `openssl-sys` (Linux) | `pkg-config` or the OpenSSL headers are missing | `sudo apt install pkg-config libssl-dev` ([05 Setup](05-setup.md#rust-on-linux-install-openssl-first)) |
| ``gyp ERR! stack Error: `make` failed`` during `npm ci` (Linux) | npm builds `node-pty` from source, which needs a C++ compiler, `make` and Python 3 | `sudo apt install build-essential python3`, or `npm ci --ignore-scripts` ([05 Setup](05-setup.md#typescript-on-linux-install-the-c-build-tools-first)) |
| `lxc-exec: Permission denied`, exit code 126 | The zip does not record the executable bit | Run `chmod +x` on `lxc-exec` ([05 Setup](05-setup.md#when-something-fails)) |
| `MissingMethodException` for `ParameterBindingOptions.set_ExcludeFromSchema` (C# with the Copilot SDK) | `Microsoft.Copilot.SDK` 2.0.16 has builds for `net10.0` and `netstandard2.0` only, and .NET 8 uses the second | Target `net10.0` ([L400-01](../../workshops/L400-01-agent-tool-sandbox/README.md#prerequisites)) |
| `error MSB3021: Unable to copy file … exceeds the OS max path limit` (C# with the MicroVM runtime package) | The package copies files whose paths are long, and a project in a deep folder goes past 260 characters. The v1.3.0 release notes mention MSB3030 for this package | Build in a short folder, or move the build output, as the lab does ([L400-08](../../workshops/L400-08-microvm-hyperlight/README.md#when-a-step-fails)) |
| `failed to run custom build command for mxc-sdk v1.3.0`, with the `microvm` feature and Cargo 1.100 | Cargo 1.100.1 put the build scripts' output folders where `mxc-sdk` did not look for them | Build with Rust 1.93 ([L400-08](../../workshops/L400-08-microvm-hyperlight/README.md#when-a-step-fails)) |
| `MXC_FFI_DIR must be an absolute path` (TypeScript) | The SDK refuses a relative path | Use an absolute path ([L400-06](../../workshops/L400-06-build-from-source/README.md#when-a-step-fails)) |
| `bash: ./build.sh: Permission denied`, or `Unknown option: --all` | Git stores `build.sh` without the executable bit, and the script has no `--all` | `bash build.sh --debug` ([L400-06](../../workshops/L400-06-build-from-source/README.md#when-a-step-fails)) |
| `build.bat` prints its usage for a wrong option and exits with 0; and, according to its code, it ends with `Build complete.` after npm errors | `build.bat` returns 0 after its usage, and does not stop for npm errors | Read the output, and check that the files exist ([L400-06](../../workshops/L400-06-build-from-source/README.md#when-a-step-fails)) |
| `whoami: extra operand ‘/user’` on the stderr of a TypeScript program (Git Bash) | The TypeScript SDK runs `whoami /user` when it loads on Windows, and Git Bash finds GNU `whoami` first | Run from PowerShell or Command Prompt ([L300-05](../../workshops/L300-05-policy-tests/README.md#when-a-step-fails)) |

## Copilot's local sandbox

Copilot chooses the policy, and MXC enforces it ([06 GitHub Copilot and MXC](06-github-copilot-and-mxc.md#how-copilot-uses-mxc)). These messages come from Copilot. [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.md) shows the sandbox at work, and [L400-05](../../workshops/L400-05-copilot-managed-settings/README.md) its managed settings.

| What you see | Why | What to do |
|---|---|---|
| `Windows sandboxing requires BaseContainer` | This Windows cannot run Copilot's sandbox | Update Windows ([supported versions](https://aka.ms/ghcp-sandbox-os-support), [L400-05](../../workshops/L400-05-copilot-managed-settings/README.md#when-a-step-fails)) |
| ``Bubblewrap (bwrap) is unavailable. (`bwrap` was not found on PATH.)`` | Bubblewrap is missing | Install the `bubblewrap` package ([L400-05](../../workshops/L400-05-copilot-managed-settings/README.md#when-a-step-fails), [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.md#prerequisites)) |
| `Cannot start sandboxed command: Bubblewrap cannot start sandboxed commands or services with this policy because its private network is unavailable.` | AppArmor restricts unprivileged user namespaces, as on Ubuntu 24.04 | See [L400-05](../../workshops/L400-05-copilot-managed-settings/README.md#when-a-step-fails) and [L300-04](../../workshops/L300-04-linux-backends/README.md#prerequisites) |
| `Copilot will not start until the managed policy can be resolved.` (Linux) | The managed settings file is writable by its group or by everyone, is a symbolic link, or is not owned by `root` | Deliver it with `sudo install -m 0644 -o root -g root` ([L400-05](../../workshops/L400-05-copilot-managed-settings/README.md#8-deliver-a-file-that-copilot-rejects-linux)) |
| `Permission denied because no interactive user response was available`, in a `-p` run | Copilot's own path check needed to ask about a path, and a `-p` run cannot ask. The command never reached MXC | Pass `--allow-all-paths` for that run, as step 4 does ([L100-02, step 4](../../workshops/L100-02-copilot-local-sandbox/README.md#4-let-copilot-run-it-in-the-sandbox)) |
| `"shell_error_category":"sandbox_denied"` in the session's log | Copilot's own reading of the result: the sandbox probably denied something | Check what the command needed ([L100-02, step 5](../../workshops/L100-02-copilot-local-sandbox/README.md#5-read-what-copilot-recorded)) |

## Leftovers and cleanup

| What you see | Why | What to do |
|---|---|---|
| A hidden folder `C:\Users\<computername>_<agent>_$` for each IsolationSession container that started | Deprovision removes the container's account and profile, but not this folder. Only an administrator can open or remove it | List the folders with the command in [L300-02](../../workshops/L300-02-isolation-session/README.md#clean-up), and ask an administrator to remove them |
| A lifecycle container that your program lost track of | MXC keeps no state between calls: the container ID is the only way to reach it | Store the ID, and deprovision also after a failure ([Architecture 10](architecture/10-lifecycle-and-io.md#the-caller-owns-the-id)) |
| A folder that a Windows Sandbox container mapped stays in use after deprovision | The VM's processes still run for a while | Remove it after they end ([L400-07](../../workshops/L400-07-windows-sandbox/README.md#clean-up)) |
| Learning Mode files in `%LOCALAPPDATA%\Microsoft\MXC\capture-denials` | A run with `retainEtl`, or a failed run, keeps its ETL file | MXC deletes retained files that are 7 or more days old when the next capture starts ([Architecture 11](architecture/11-learning-mode-internals.md#the-etl-and-its-cleanup)) |

## Getting more information

- **`--debug`** prints MXC's steps while the request runs. For a one-shot run, they go to stdout, mixed with the command's output, so use it by hand and not in a tool that reads the output ([Architecture 12](architecture/12-diagnostics-and-telemetry.md#debug-output)).
- **`--log-file <path>`** appends MXC's notes and its audit records to a file. Treat the file as sensitive: it shows paths, capabilities and the shape of the policy ([Architecture 12](architecture/12-diagnostics-and-telemetry.md#--log-file)).
- **`MXC_DIAG_CONSOLE=1`**, with `MXC_DIAG_PIPE_TOKEN`, sends MXC's notes to the diagnostic console. On Windows, it also records denied access checks, which the console reads with elevation ([Architecture 12](architecture/12-diagnostics-and-telemetry.md#mxc_diag_console-and-the-diagnostic-console)).
- **`lxc-exec`** starts `lxc-start` in the foreground and keeps its error, which the SDKs do not show ([L300-04](../../workshops/L300-04-linux-backends/README.md#when-a-step-fails)).
- **Learning Mode** records what a command tried to reach, which helps when you do not know what to grant ([L300-01](../../workshops/L300-01-learning-mode/README.md), [09 Policy cookbook](09-policy-cookbook.md#build-a-policy-from-a-run)).
- **Upstream troubleshooting tables** list more messages: [Bubblewrap](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1257-L1269), [LXC](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L431-L441), [WSLc](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L870-L888), [Hyperlight](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L156-L173) and [Seatbelt](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L836-L892). IsolationSession has known issues for [one-shot runs](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L349-L361) and [lifecycles](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L594-L601).
- Where this guide found the upstream documents and the observed behavior to differ, the page concerned says so. [13 Releases and migration](13-releases-and-migration.md#differences-between-the-documentation-and-behavior) lists these differences together.

## What was verified

| Item | Value |
|---|---|
| Date | 2026-12-26 |
| Windows | Windows 11 Enterprise 26H2, build 26300.10191, x64. `wxc-exec` v1.3.0 x64 from the release. curl 8.21.0 from Windows. CPU load 12–53% |
| Linux | WSL2 on the same PC: Ubuntu 24.04.1 LTS, kernel 6.18.64.2-microsoft-standard-WSL2. Bubblewrap 0.9.0. `lxc-exec` v1.3.0 x64 from the release. curl 8.5.0. Load average 0.34–0.43 |
| How | A Node.js script ran 16 requests with `wxc-exec` and 11 with `lxc-exec`, and compared what each printed and its exit code with the text on this page: the refused requests, a command that fails, denied files, the working-folder cases, `dir`, the timeout, the 0xC0000142 failure, blocked network connections, and Bubblewrap with tools missing from `PATH`. Node.js turns the Windows error dialogs off, so the 0xC0000142 run ended at once. Two more runs in WSL2 checked where a relative path is taken from. A dry run on Windows later the same day, with the CPU at 38–61%, gave the last row of the refusal table |
| Taken from other pages, not run again | Every other row. The page that a row links to says where and when its message was seen |
| Not verified | The LXC, WSLc, IsolationSession, Windows Sandbox, MicroVM and Hyperlight failures for this page; macOS; Windows on ARM64; Windows builds other than 26300; display languages other than English |

## Summary

- Look for the `{"error":…}` line first. With it, MXC failed; without it, the command did.
- Exit code 1 means a request that MXC refused, and -1 (255 on Linux) a host or run that failed. Other exit codes are the command's own, except for 0xC0000142, and the command can also exit with 1 or 255.
- On Windows, many failures come from the working folder or the UI policy: set `cwd` to a granted folder, and allow the UI for programs that import `user32.dll`.
- Write full paths: Windows refuses relative paths, and Linux takes them from the folder where you run the executor.
- On Linux, most host failures come from user namespaces: check AppArmor first.
- A run that waits until its timeout may be waiting for input, for an error dialog, or on a busy PC.

## Next steps

- [Architecture 12: diagnostics and telemetry](architecture/12-diagnostics-and-telemetry.md): the envelope, the logs and the diagnostic console in detail.
- [09 Policy cookbook](09-policy-cookbook.md): policies that avoid the common mistakes.
- [08 Security model](08-security-model.md): what MXC protects and what it does not.
- Lab [L200-05](../../workshops/L200-05-pre-run-checks/README.md): check a request and the host before you run it.
