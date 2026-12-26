# L300-02 A container that keeps its state (IsolationSession)

English | [日本語](README.ja.md)

> **Level:** L300 · **Time:** about 45 minutes · **Runs on:** Windows, signed in at the desktop (on Linux, the programs only check the host and stop) · **Languages:** TypeScript, C#, Rust · **Based on:** MXC v1.3.0

## Goal

Keep one container for a whole task. An agent often installs a tool in one command and uses it in the next, so each command must find what the commands before it left. One program creates an IsolationSession container, runs several commands in it, stops it and starts it again, and removes it. You see who runs the commands, how the host and the container exchange files, what survives a stop, and what to do with a container that a crashed program left behind.

```mermaid
flowchart LR
    P["provision:<br/>a new Windows account<br/>and its shared folder"] --> S["start:<br/>a session for<br/>that account"]
    S --> R["run commands<br/>as that account"]
    R --> T["stop:<br/>the account and<br/>its files stay"]
    T -- "start again" --> S
    T --> D["deprovision:<br/>the account, its profile<br/>and the shared folder go"]
```

[Architecture 05: IsolationSession](../../docs/en/architecture/05-isolationsession.md) explains how the backend works. This lab uses it from the SDKs.

## Audience and perspective

For developers of AI agents and of tools that run several commands in one place. Do [L100-03](../L100-03-sdk-quickstart/README.md) first, for the SDK basics. [L200-04](../L200-04-ways-to-run/README.md) shows the ways to run one command in a container that exists only for that command.

The lab answers the questions that come up when a container lives longer than one command. Who runs the commands, and what can that account read and write? How do you give the container files, and get the results back? What survives a stop and a start? What happens to a container when the program that created it crashes? And what stays on the PC after you remove the container?

## Prerequisites

> [!WARNING]
> Each container that starts leaves a hidden folder in `C:\Users`, named `<computername>_<agent>_$`: your computer name in lowercase, then the name of the container's account. Deprovision removes the account and its profile, but not this folder, and only an administrator can open or remove it. On the PC used for this guide, every container that started left one, and containers that were only provisioned left none. Running the program in three languages adds three folders, and the verify script adds three more. [Clean up](#clean-up) shows how to list them, and how an administrator can remove them.

- Windows with IsolationSession, where `wxc-exec --probe` reports `isolationSessionAvailable: true`. [Architecture 05](../../docs/en/architecture/05-isolationsession.md#when-it-is-available) lists the conditions. Run the lab while you are signed in at the desktop: the documentation says that creating the session fails in a scheduled task that runs without a sign-in, in Session 0, where services run, and in a remote PowerShell session. The program checks `isolationSessionAvailable` first. When it is `false`, the program prints `This host cannot create isolation sessions. See the prerequisites of this lab.` and exits with code 1. On Linux, it prints `This lab needs IsolationSession, a Windows backend; this host is not Windows.` and exits with code 1.
- The tools for each language that you want to run, as in [L100-03](../L100-03-sdk-quickstart/README.md#prerequisites). For Rust, the SDK compiles IsolationSession only with its `isolation_session` feature, which the lab's [`Cargo.toml`](rust/Cargo.toml) turns on. Without it, the probe reports `false` ([probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/probe.rs#L278-L289)), and the program stops at step 1.
- No administrator rights, except to remove the hidden folders.
- For step 4: `wxc-exec.exe` from the MXC v1.3.0 release, with its folder on `PATH`, as in [05 Setup, step 3](../../docs/en/05-setup.md#step-3-get-the-executors).

The commands below use paths relative to the lab's folder, `workshops/L300-02-isolation-session`.

## Steps

### 1. Read the tool and the program

The tool stands in for one that an agent installs once and uses in later commands. It is [`tool/count-lines.cmd`](tool/count-lines.cmd):

```bat
@echo off
rem L300-02: a stand-in for a tool that an agent installs once and uses in later commands.
rem Prints how many lines the file passed as the first argument has.
for /f %%n in ('type "%~1" ^| find /c /v ""') do echo %%n lines in %~nx1
```

The three programs are [`node/agent-session.ts`](node/agent-session.ts), [`dotnet/Program.cs`](dotnet/Program.cs) and [`rust/src/main.rs`](rust/src/main.rs). Each runs 20 steps in five parts:

| Part | Steps | What the program does |
|---|---|---|
| 1. Before you create anything | 1–3 | Asks whether this host can create isolation sessions, and validates two provision requests: one that allows all traffic, and one that blocks outgoing traffic |
| 2. Create the container | 4–6 | Provisions a container, saves its ID, copies the tool and its input to the shared folder, and starts the container |
| 3. Several commands in one container | 7–12 | Shows who runs the commands, installs the tool in the agent's profile and uses it, reads a file of yours, writes in `C:\Users\Public`, and sets an environment variable |
| 4. Stop and start again | 13–16 | Stops the container, runs a command while it is stopped, starts it again, and uses the installed tool again |
| 5. Deprovision | 17–20 | Copies the result out of the shared folder, deprovisions the container, runs a command with the old ID, and checks the shared folder |

The file of yours is `%TEMP%\mxc-l300-02\secret.txt`. The program creates it before part 1 and removes it at the end. Your temp folder is inside your profile.

In TypeScript, part 2 looks like this:

```typescript
const allowAll: IsolationSessionNetworkConfig = {
  egress: { default: 'allow' },
  ingress: { default: 'allow', hostLoopback: 'allow' },
};

const provisioned = await provisionContainer({ containment: 'isolation_session', network: allowAll });
id = provisioned.containerId;
writeFileSync(idFile, `${id}\n`);
const agent = provisioned.metadata!.agentUserName;
const shared = provisioned.metadata!.ephemeralWorkspacePath;
```

IsolationSession cannot filter the network, so a provision request must say that all traffic is allowed ([Architecture 05](../../docs/en/architecture/05-isolationsession.md#policy-limits)). MXC keeps no list of containers, so the container ID is the only way to reach a container again ([state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L398)). The program writes it to `workspace\container-id.txt` right after provision, and removes the file after deprovision. When the program starts and finds the file, it deprovisions that container first. After an error, a `finally` block deprovisions the container. If the process is killed before that, the file is what the next run uses to clean up (step 4).

The SDK names that the programs use:

| What | TypeScript (`@microsoft/mxc-sdk/v1`) | C# (`Microsoft.Mxc.Sdk.V1`) | Rust (`mxc_sdk::v1`) |
|---|---|---|---|
| Can this host create isolation sessions? | `probe().probes.isolationSessionAvailable` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L145-L155), [types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L600-L628)) | `MxcContainer.Probe().Probes.IsolationSessionAvailable` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L108-L114), [types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L983-L1010)) | `probe(None)?.probes.isolation_session_available`, on Windows only ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L224-L230), [types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L558-L580), [lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/lib.rs#L324-L325)) |
| Check a request without creating anything | `validateProvision`, `validateProcess` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L291-L308)) | `MxcLifecycle.ValidateProvision`, `ValidateProcess` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L205-L213), [API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L276-L285)) | `container::validate_provision`, `validate_process` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L158-L180)) |
| The provision request | `{ containment: 'isolation_session', network }`, with an `IsolationSessionNetworkConfig` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L349-L365)) | `new IsolationSessionProvisionRequest(network)` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L508-L520)) | `ProvisionRequest::isolation_session(None)`, then `set_network` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L680-L696)) |
| Create and remove | `provisionContainer`, `deprovisionContainer` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L158-L166), [API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L60-L66)) | `MxcLifecycle.ProvisionContainer`, `DeprovisionContainer` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L194-L202), [API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L331-L339)) | `container::provision_container`, `deprovision_container` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L91-L112)) |
| The agent account and the shared folder | `metadata.agentUserName`, `metadata.ephemeralWorkspacePath` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L368-L378)) | `IsolationSessionProvisionMetadata`: `AgentUserName`, `EphemeralWorkspacePath` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L492-L505)) | `ProvisionMetadata::IsolationSessionProvision`: `agent_user_name`, `ephemeral_workspace_path` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L289-L299), [types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L658-L666)) |
| Start and stop | `startContainer`, `stopContainer` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L264-L279)) | `MxcLifecycle.StartContainer`, `StopContainer` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L216-L222), [API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L313-L319)) | `container::start_container`, `stop_container` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L128-L143)) |
| Run a command and wait for it | `runInContainer(id, request)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L198-L206)) | `MxcLifecycle.RunInContainer(id, request)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L301-L310)) | `container::run_in_container(&id, request, options)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L242-L252)) |
| Errors | `MxcError`, with `code` and `nativeCode` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L418-L440)) | `MxcException` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L585-L609)), and `ArgumentException` in step 3 | `Error` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L177-L211)) |

Each step prints its number, its title and its result, and the lifecycle steps print how long they took. Detail lines are indented. An MXC error prints as its code, the Windows error code when there is one, and the first part of its message.

### 2. Run the program

Open PowerShell in the lab's folder and run the program in your language.

TypeScript:

```powershell
cd node
npm ci
node agent-session.ts
```

C#:

```powershell
cd dotnet
dotnet run
```

Rust:

```powershell
cd rust
cargo run --locked
```

On the PC used for this guide, the five lifecycle steps of each program (steps 4, 6, 13, 15 and 18) took 50 to 68 seconds in all. Provision took about 2 seconds, and start, stop and deprovision took the rest. The timings are in the [verification record](#verification-record).

### 3. Read the output

The TypeScript program printed this in the run of the verification record. The line before part 1, which step 4 explains, is left out, and the computer name is replaced:

```text
Part 1. Before you create anything
1. Can this host create isolation sessions: yes
2. Validate a provision request that allows all traffic: passes
3. Validate a provision request that blocks outgoing traffic: malformed_request: IsolationSession requires network egress, ingress, and hostLoopback defaults set to allow, with no rules.

Part 2. Create the container
4. Provision: agent account M5-N6 (2.1 s)
   shared folder: C:\Users\M5-N6\Shared
   saved the container ID to .\workspace\container-id.txt
5. Copy a tool and its input to the shared folder: count-lines.cmd, input.txt
6. Start (19.6 s)

Part 3. Several commands in one container
7. Who runs the commands: <computername>\m5-n6, in C:\Windows\System32
8. Install the tool in the agent's profile: exit 0; installed count-lines.cmd in C:\Users\M5-N6\tools
9. Use the tool; it writes result.txt in the shared folder: exit 0; result.txt says "3 lines in input.txt"
10. Read %TEMP%\mxc-l300-02\secret.txt: exit 1; Access is denied.
11. Write in C:\Users\Public, which every user can write to: exit 0; written by the agent
12. Set an environment variable: policy_validation: process.env without process.inheritDefaultEnv=true is not supported by the isolation session backend
   with inheritDefaultEnvironment: exit 0; GREETING=hello

Part 4. Stop and start again
13. Stop (10.6 s)
14. Run a command while it is stopped: backend_error (0x80070520): No active session exists.
15. Start again (3.8 s)
16. Use the installed tool again: exit 0; 3 lines in input.txt

Part 5. Deprovision
17. Copy result.txt from the shared folder to .\workspace\result.txt
18. Deprovision (14.0 s)
   removed .\workspace\container-id.txt
19. Run a command after deprovision: stale_id (0x80070490): The provision was not found.
20. The shared folder exists: no
```

The C# and Rust programs print the same, apart from the timings, the agent's name, and step 3.

**Part 1. Before you create anything.** Step 1 asks the probe, which creates nothing. Step 2 checks the only network posture that IsolationSession accepts. In step 3, all three SDKs refuse a request that blocks outgoing traffic, but each refuses it in a different place, with a different error:

| SDK | Step 3 prints | Where the request stops |
|---|---|---|
| TypeScript | `malformed_request: IsolationSession requires network egress, ingress, and hostLoopback defaults set to allow, with no rules.` | In the SDK, before MXC ([state-aware-helper.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/state-aware-helper.ts#L141-L155)). The TypeScript types already refuse such a request, so the program casts it to send it anyway |
| C# | `ArgumentException: IsolationSession requires directional egress, ingress, and host-loopback defaults set to Allow, with no rules.` | In the SDK, which throws `ArgumentException`, not `MxcException`, even from `ValidateProvision` ([MxcLifecycle.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/MxcLifecycle.cs#L609-L622)). The program catches it; before it did, the C# program crashed at this step |
| Rust | `policy_validation: the network is unrestricted and cannot be filtered or denied` | In MXC's IsolationSession backend ([policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/policy.rs#L137-L155), message in [L42-L45](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/policy.rs#L42-L45)) |

A program that builds provision requests from settings must expect all of these.

**Part 2. Create the container.** Provision creates a new local Windows account, with a name that Windows chooses, such as `M5-N6`. Its profile folder holds `Shared`, the folder that the host and the container share. You can copy files into it before the container starts (step 5): on the PC used for this guide, `icacls` showed full control of `Shared` for the agent account, and modify rights for the user who provisioned it. Start (step 6) starts a Windows session for the account. It took 19 to 23 seconds, against about 2 for provision.

**Part 3. Several commands in one container.** The commands run as the agent account, and by default in `C:\Windows\System32` (step 7), so the program sets `workingDirectory` to the shared folder for the commands that use it. The agent is a standard local user: on the PC used for this guide, `net user` listed it only in `Users`, and `whoami /groups` showed a medium integrity level. What it can reach is what such a user can reach. Your profile is closed to it (step 10: `Access is denied.`), and the rest of its profile is closed to you: from the host, reading a file that a command wrote there failed with `EPERM`. But it writes where every user can write, such as `C:\Users\Public` (step 11), it reads system files, and it reaches the network: `curl.exe https://github.com` in the container returned 200. IsolationSession has no filesystem or network policy to narrow this ([Architecture 05](../../docs/en/architecture/05-isolationsession.md#policy-limits)). In step 12, an environment variable alone is refused, because every process starts from the agent's own environment, which the backend cannot replace. With `inheritDefaultEnvironment: true`, the variable is added to it.

**Part 4. Stop and start again.** Stop ends the session but keeps the account and its files. A command in a stopped container fails with `backend_error` and Windows' code `0x80070520` (step 14). After the next start, the tool that step 8 installed in the agent's profile is still there (step 16).

**Part 5. Deprovision.** Deprovision removes the account, its profile and the shared folder, so the program copies `result.txt` out first (step 17). After that, the old ID gives `stale_id` and Windows' code `0x80070490` (step 19). The messages of steps 14 and 19 come from the Windows API, and MXC passes them on as they are ([error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/error.rs#L107-L121)), so they can be in your display language. Check the code and the Windows error code, not the message.

What deprovision does not remove is the hidden folder in `C:\Users` that the [warning](#prerequisites) describes.

### 4. Leave a container behind, and run again

If the program is killed after provision, for example with <kbd>Ctrl</kbd>+<kbd>C</kbd> during the start, its container stays, with an account on your PC. Make such a container yourself with `wxc-exec`, and give its ID to the TypeScript program. In the `node` folder:

```powershell
New-Item -ItemType Directory -Force workspace | Out-Null
$leftover = (wxc-exec.exe ..\configs\leftover.provision.json --operation provision | ConvertFrom-Json).result
Set-Content workspace\container-id.txt $leftover.sandboxId
net user $leftover.metadata.agentUserName
node agent-session.ts
net user $leftover.metadata.agentUserName
```

[`configs/leftover.provision.json`](configs/leftover.provision.json) is the same provision request that the program sends. The first `net user` shows the new account. The program's first line is:

```text
Found .\workspace\container-id.txt from an earlier run: deprovisioned that container
```

Then the program runs as before, and the last `net user` reports that the account does not exist (`The user name could not be found.` on Windows in English). The leftover container was never started, so it leaves no hidden folder in `C:\Users`. The C# and Rust programs behave the same, with `workspace` in their own folders.

## Expected output

| Part | Windows | Linux |
|---|---|---|
| Check | Step 1: `yes` | Each program prints `This lab needs IsolationSession, a Windows backend; this host is not Windows.` on stderr and exits with code 1, without a workspace |
| 1 | Step 2 passes. Step 3 is refused, with a different error in each SDK | Not run |
| 2 | An account with a name that Windows chooses, and its shared folder | Not run |
| 3 | The commands run as that account. The tool installs and works. Your file: `Access is denied.`. `C:\Users\Public`: written. An environment variable only with `inheritDefaultEnvironment` | Not run |
| 4 | A command while stopped: `backend_error (0x80070520)`. After the start, the tool is still there | Not run |
| 5 | The old ID: `stale_id (0x80070490)`. The shared folder is gone | Not run |
| Step 4 of this lab | The first line reports the leftover container, and its account is gone afterwards | Not run |

## Checkpoints

- Allowed: commands run as the agent account in a session of its own, several times, in one container (part 3).
- Allowed: the host and the container exchange files through the shared folder, in both directions (parts 2, 3 and 5).
- Kept: a tool installed in the agent's profile survives a stop and a start (part 4).
- Denied: your files, by Windows' file permissions, not by an MXC policy (step 10).
- Not denied: what every local user can do, such as writing in `C:\Users\Public`, reading system files and using the network (step 11).
- Refused before anything is created: a provision request that restricts the network, by each SDK or by MXC (step 3).
- Refused: an environment variable without `inheritDefaultEnvironment` (step 12), a command in a stopped container (step 14), and the ID of a removed container (step 19).
- Recovered: a container that an interrupted run left is removed by the next run (step 4 of this lab).

### Check them automatically

[`verify.mjs`](verify.mjs) builds and runs the program in each language and checks every step from the output. Before each program runs, it provisions a container with `wxc-exec` and [`configs/leftover.provision.json`](configs/leftover.provision.json), and puts its ID in the program's `workspace\container-id.txt`, as in step 4. After the run, it checks that both accounts are gone, that the profile and the shared folder are gone, that `result.txt` was copied, and that nothing is left in `C:\Users\Public` or `%TEMP%`. It notes what Windows keeps in `C:\Users`. It also checks that the three programs print the same, apart from the timings, the agents' names and step 3. At the end, it deprovisions any container that a failed run left, also when the script stopped a program after its ten-minute limit. Before it creates anything, it looks for a `workspace\container-id.txt` that an earlier run left: if the account in that ID still exists, the script stops and asks you to remove that container first ([Clean up](#clean-up)), because the ID is the only way to reach it; if the account is gone, it removes the file.

```powershell
node verify.mjs
```

| Option | What it does |
|---|---|
| `--lang node,dotnet,rust` | The languages to run. All three by default. A language whose tools are missing is skipped, with the reason |
| `--rust-exe <path>` | Runs a Rust program that is already built, instead of building it with `cargo` |
| `--save <folder>` | Also writes what each program printed, and what was left afterwards, to `<folder>\<language>.json` |
| `--replay <folder>` | Checks the files that `--save` wrote, instead of running the programs. Creates nothing |

The script finds `wxc-exec` through the `MXC_EXECUTOR` environment variable (its full path) or `PATH`. Without it, the programs run without a leftover container. Each run of the script starts one container per language, so it adds three hidden folders to `C:\Users`. To check a run again without adding any, save it with `--save` and check it with `--replay`.

The output on the PC used for this guide:

```text
L300-02 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: leave a container behind for the program to find (wxc-exec provision) — account F4-P3, its ID in .\workspace\container-id.txt
PASS  TypeScript: the program runs, and this host can create isolation sessions — exit 0, 20 steps
PASS  TypeScript: step 4 names the agent account and its shared folder — M5-N6, C:\Users\M5-N6\Shared
PASS  TypeScript: the container that an earlier run left is deprovisioned first — F4-P3 is gone (net user exits with 2)
PASS  TypeScript: part 1: validation passes the all-allow request and refuses the one that blocks outgoing traffic — malformed_request: IsolationSession requires network egress, ingress, and hostLoopback defaults set to allow, with no rules.
PASS  TypeScript: part 2: provision creates an agent account with a shared folder in its profile, and start starts it — account M5-N6, shared folder C:\Users\M5-N6\Shared
PASS  TypeScript: part 3: commands run as the agent, share files with the host, and cannot read your files — the agent's own account; Access is denied.
PASS  TypeScript: part 4: a stopped container refuses commands, and the installed tool survives stop and start — backend_error (0x80070520): No active session exists.
PASS  TypeScript: part 5: deprovision removes the account, its profile and the shared folder; the ID becomes stale — M5-N6 is gone (net user exits with 2), and so is its profile; .\workspace\result.txt kept the result
PASS  TypeScript: the program leaves nothing in C:\Users\Public or %TEMP% — mxc-l300-02.txt and %TEMP%\mxc-l300-02 are gone
NOTE  TypeScript: what Windows keeps in C:\Users for the agent account — <computername>_M5-N6_$ (hidden; only an administrator can open or remove it)
NOTE  TypeScript: what Windows keeps for the leftover account, which never started — nothing
PASS  C#: install or build the program — dotnet.exe
PASS  C#: leave a container behind for the program to find (wxc-exec provision) — account V6-B4, its ID in .\workspace\container-id.txt
PASS  C#: the program runs, and this host can create isolation sessions — exit 0, 20 steps
PASS  C#: step 4 names the agent account and its shared folder — V8-X3, C:\Users\V8-X3\Shared
PASS  C#: the container that an earlier run left is deprovisioned first — V6-B4 is gone (net user exits with 2)
PASS  C#: part 1: validation passes the all-allow request and refuses the one that blocks outgoing traffic — ArgumentException: IsolationSession requires directional egress, ingress, and host-loopback defaults set to Allow, with no rules.
PASS  C#: part 2: provision creates an agent account with a shared folder in its profile, and start starts it — account V8-X3, shared folder C:\Users\V8-X3\Shared
PASS  C#: part 3: commands run as the agent, share files with the host, and cannot read your files — the agent's own account; Access is denied.
PASS  C#: part 4: a stopped container refuses commands, and the installed tool survives stop and start — backend_error (0x80070520): No active session exists.
PASS  C#: part 5: deprovision removes the account, its profile and the shared folder; the ID becomes stale — V8-X3 is gone (net user exits with 2), and so is its profile; .\workspace\result.txt kept the result
PASS  C#: the program leaves nothing in C:\Users\Public or %TEMP% — mxc-l300-02.txt and %TEMP%\mxc-l300-02 are gone
NOTE  C#: what Windows keeps in C:\Users for the agent account — <computername>_V8-X3_$ (hidden; only an administrator can open or remove it)
NOTE  C#: what Windows keeps for the leftover account, which never started — nothing
PASS  Rust: install or build the program — l300-02-isolation-session.exe
PASS  Rust: leave a container behind for the program to find (wxc-exec provision) — account K8-F9, its ID in .\workspace\container-id.txt
PASS  Rust: the program runs, and this host can create isolation sessions — exit 0, 20 steps
PASS  Rust: step 4 names the agent account and its shared folder — G8-P9, C:\Users\G8-P9\Shared
PASS  Rust: the container that an earlier run left is deprovisioned first — K8-F9 is gone (net user exits with 2)
PASS  Rust: part 1: validation passes the all-allow request and refuses the one that blocks outgoing traffic — policy_validation: the network is unrestricted and cannot be filtered or denied
PASS  Rust: part 2: provision creates an agent account with a shared folder in its profile, and start starts it — account G8-P9, shared folder C:\Users\G8-P9\Shared
PASS  Rust: part 3: commands run as the agent, share files with the host, and cannot read your files — the agent's own account; Access is denied.
PASS  Rust: part 4: a stopped container refuses commands, and the installed tool survives stop and start — backend_error (0x80070520): No active session exists.
PASS  Rust: part 5: deprovision removes the account, its profile and the shared folder; the ID becomes stale — G8-P9 is gone (net user exits with 2), and so is its profile; .\workspace\result.txt kept the result
PASS  Rust: the program leaves nothing in C:\Users\Public or %TEMP% — mxc-l300-02.txt and %TEMP%\mxc-l300-02 are gone
NOTE  Rust: what Windows keeps in C:\Users for the agent account — <computername>_G8-P9_$ (hidden; only an administrator can open or remove it)
NOTE  Rust: what Windows keeps for the leftover account, which never started — nothing
PASS  All programs print the same output from part 1 on, apart from timings, agent names and step 3 — TypeScript, C#, Rust (line endings aside)

34 passed, 0 failed, 0 skipped, 6 noted
```

On Linux, the script checks that each program stops with its message and exit code 1, and creates no workspace.

## Clean up

If a run stopped before it deprovisioned its container, the container's ID is still in `workspace\container-id.txt`, and its account is still on your PC. Remove that container before you remove the workspaces, because the ID is the only way to reach it. Run the program again, which deprovisions that container first, or deprovision it yourself, in the folder of that language:

```powershell
wxc-exec.exe ..\configs\leftover.deprovision.json --operation deprovision --container-id (Get-Content workspace\container-id.txt)
Remove-Item workspace\container-id.txt
```

Then remove the workspaces, the installed packages and the build output. In the lab's folder:

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, dotnet\workspace, rust\workspace, node\node_modules, dotnet\bin, dotnet\obj, rust\target
```

To list the hidden folders whose account no longer exists, run this in PowerShell. It needs no administrator rights:

```powershell
$prefix = $env:COMPUTERNAME + '_'
Get-ChildItem C:\Users -Directory -Force |
  Where-Object { $_.Name -like "$prefix*" -and $_.Name.EndsWith('_$') } |
  Where-Object { -not (Get-LocalUser -Name $_.Name.Substring($prefix.Length, $_.Name.Length - $prefix.Length - 2) -ErrorAction SilentlyContinue) } |
  Select-Object Name, CreationTime
```

The check of the account matters: Windows keeps a folder with the same pattern for an account of its own, `WsiAccount`, which still exists. Removing a listed folder needs administrator rights. In PowerShell run as administrator, for each folder in the list:

```powershell
$folder = 'C:\Users\<computername>_<agent>_$'
takeown.exe /f $folder /r /d y
icacls.exe $folder /grant Administrators:F /t
Remove-Item -LiteralPath $folder -Recurse -Force
```

> [!CAUTION]
> These three commands were not run for this guide, because it does not use administrator rights. Windows creates these folders, and their contents could not be read without administrator rights. Check the list before you remove anything, and do not remove a folder whose account still exists.

## What you learned

- An IsolationSession container is a new local Windows account with a session of its own. Commands run as that account, and files stay in its profile between commands and across a stop.
- The container is isolated by Windows' file permissions, not by an MXC policy. The agent reads only what a standard local user can read, and writes where such a user can write. The network is open.
- The host and the container exchange files through the shared folder. Copy the results out before deprovision, which removes the folder.
- MXC keeps no list of containers. Save the ID as soon as provision returns, deprovision in a `finally` block, and remove a container that a crashed run left before you create a new one.
- Each SDK refuses an invalid provision request in its own way. Handle the SDK's own exceptions as well as MXC's errors.
- Check errors by their code and Windows error code. The messages come from Windows and can be translated.
- Deprovision leaves a hidden folder in `C:\Users` for each container that started. Only an administrator can remove it.

## Next lab

- [L300-03](../L300-03-wslc/README.md): Linux tools in WSLc containers, including one that keeps its state.
- [L400-01](../L400-01-agent-tool-sandbox/README.md): run an AI agent's shell commands in MXC.
- [L400-02](../L400-02-mcp-server-sandbox/README.md): run a local MCP server in a container.

## Verification record

| Item | Value |
|---|---|
| Date | 2026-12-24 |
| Windows | Windows 11 Enterprise 26H2, build 26300.10191, x64, signed in at the desktop. Node.js 24.24.0. .NET SDK 10.0.405; the program ran on .NET 10.0.16, because its `RollForward` is `Major`. `wxc-exec` v1.3.0 x64 from the release |
| Rust on Windows | Built on GitHub Actions (`windows-latest`, image `windows-2025-vs2026` version 20261213.340.1, Rust 1.100.1, `x86_64-pc-windows-msvc`) and run on the PC above with `verify.mjs --rust-exe`. Not built on that PC |
| Linux | Ubuntu 24.04.1 on WSL2, kernel 6.18.64.2-microsoft-standard-WSL2. Node.js 24.13.1, .NET SDK 10.0.107, Rust 1.100.1 |
| CI | The lab's workflow, run 51922660656, on 2026-12-26. `ubuntu-24.04` (image 20261129.29.1, kernel 7.0.0-1020-azure, x64, Node.js 24.22.3, .NET SDK 11.0.100) and `ubuntu-24.04-arm` (image 20261213.212.1, kernel 7.0.0-1020-azure, AArch64, Node.js 24.24.0, .NET SDK 11.0.101), both with Rust 1.100.1 |
| SDKs | `@microsoft/mxc-sdk` 1.3.0, `Microsoft.Mxc.Sdk` 1.3.0, `mxc-sdk` 1.3.0 |
| Verify script | Windows: 34 passed and 6 noted, in 243 seconds for the three languages. Linux: 6 passed. CI: 6 passed on each Ubuntu runner |
| Changed programs and records | The script was checked against changed records of real runs, without creating containers: each of 15 changes on Windows and 5 on Linux was caught by the check meant for it, for the expected reason, and two changes that should pass (another agent and other timings; a message that ends with CRLF) passed. One change was run live with TypeScript: the program ignored the leftover and failed right after provision. Only the check that the program runs failed, the program's `finally` block deprovisioned its container, and the script deprovisioned the leftover |
| Timings | Provision, start, stop, start again and deprovision, in seconds. TypeScript: 2.1, 19.6, 10.6, 3.8, 14.0. C#: 2.2, 18.7, 7.9, 13.9, 14.4. Rust: 2.2, 22.9, 7.7, 25.1, 10.5. The PC was busy: the CPU load (`\Processor(_Total)\% Processor Time`, every 5 seconds) was about 30% just before the run and 52–99% during it |
| Repeated calls | With the TypeScript SDK, a second start and a second stop succeeded, and a second deprovision succeeded too. The documentation says that a repeated start or stop gives `backend_error`, and a repeated deprovision `stale_id` ([state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L398-L402)). A command before the first start failed with `backend_error (0x80070520)`, and start and run after deprovision with `stale_id (0x80070490)` |
| What stayed in `C:\Users` | Every container that started left a hidden `<computername>_<agent>_$` folder: eleven on this PC from 2026-12-21 to 2026-12-24, including a one-shot run and runs through `wxc-exec`. Containers that were only provisioned left none (seven checked). One run on 2026-12-21, through `wxc-exec`, also left the agent's profile folder; the cause was not found. Windows keeps a folder with the same pattern for its own `WsiAccount` |
| Rust without the feature | A build without `isolation_session` (GitHub Actions, as above) printed `1. Can this host create isolation sessions: no`, then the message of the prerequisites, and exited with code 1 |
| Not verified | The removal of the hidden folders (it needs administrator rights); a host where `isolationSessionAvailable` is `false`; Windows on ARM64, and Windows builds other than 26300; a display language other than English; the new implementation (`--use-new-isosession`); several commands at the same time in one container; a container left running across a sign-out or a restart |
