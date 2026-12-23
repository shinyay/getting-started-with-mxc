# IsolationSession

English | [日本語](../../ja/architecture/05-isolationsession.md)

> **Level:** L300–L400 · **Reading time:** about 20 minutes · **Based on:** MXC v1.3.0

This page explains the IsolationSession backend: what Windows creates for each sandbox, when the backend is available and why it can fail even on a supported build, how a one-shot run and a lifecycle sequence map to Windows calls, and which policy it accepts. It is for readers who have run a Windows request and want to know what happens underneath. Read [05 Setting up MXC](../05-setup.md#step-1-check-the-host) for the build table and the probe, [architecture 03 (The policy model)](03-policy-model.md) for the policy fields, and [architecture 04 (ProcessContainer)](04-processcontainer.md) for the default Windows backend this one is compared with.

## What an isolation session is

ProcessContainer runs the workload as a restricted process of the calling user. IsolationSession instead runs it as a **freshly provisioned Windows user account inside a dedicated, OS-managed session**, so the workload's actions cannot touch the caller's NTFS, registry or token state ([oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L7-L17)).

- The account is created by an OS service, not by MXC. Its name is opaque and OS-assigned ([oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L59-L62)).
- MXC reaches that service through the WinRT namespace `Windows.AI.IsolationSession.Preview` and its `IsoSessionOps` class. The service runs as SYSTEM in `svchost.exe`, and the API is gated on an internal Windows feature flag ([oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L151-L164)).
- The workload is an ordinary Windows process. There is no image: any executable the agent account can reach, such as `cmd.exe` or `powershell.exe`, can be the entry point. The agent can read system-wide resources but not the caller's per-user data ([oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L422-L437)).
- GUI applications and long-running daemons are not supported workloads: only stdout and stderr are captured, and the process is expected to exit within `process.timeout` ([oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L441-L444)).

In the V1 SDKs, IsolationSession and WSLc are the only backends whose lifecycle APIs work, and IsolationSession is the only one that supports a PTY inside an existing container ([Learn: platform support](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support#check-release-status-and-sdk-coverage)).

## When it is available

The Windows build alone does not make isolation sessions available. MXC can create them only when all of these hold ([availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L10-L27)):

| Requirement | What it means |
|---|---|
| Windows build | At or above the Session Isolation build for the release, for example 26300.9550 on 26H2. The full table is in [05 Setting up MXC](../05-setup.md#step-1-check-the-host) and [os-version-support.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L7-L12) |
| Windows has enabled isolation sessions | Two devices on the same build can differ. MXC cannot enable them |
| Interactive sign-in | The creating process runs under an interactive Windows sign-in, in that user's Windows session |
| An MXC build with the backend | Without it, every host reports isolation sessions unavailable. For Rust, enable the `isolation_session` feature ([05 Setting up MXC](../05-setup.md#rust-backends-are-build-features)) |

The sign-in requirement rules out two common automation contexts, and each fails in its own way ([availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L19-L25), [availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L84-L87)):

| Context | What discovery reports | What fails | Windows error code |
|---|---|---|---|
| A scheduled task that runs whether or not the user is signed in | Unavailable | `IsoSessionOps.ActivateInstance` (Windows denies access) | `0x80070005` |
| Session 0, where services run, as SYSTEM | **Available** | `IsoSessionOps.StartSessionAsync` | `0x80040233` |

The Session 0 case is the trap: discovery says yes, and creation fails. The Rust lifecycle document adds that `provision` succeeds there first and mints an OS account that must be deprovisioned ([state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L50-L55)). Remote shells fail too: the service rejects network-logon tokens, so a PSSession gets `Access Denied` ([oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L335-L337)). When a Windows call fails, the error names the call and its code; `wxc-exec` prints both ([availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L71-L80)).

### How the probe decides

Discovery, platform support and `wxc-exec --probe` all report the same answer, `isolationSessionAvailable` in the probe output ([availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L41-L44)). The answer comes from [availability.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/availability.rs#L4-L8):

- It activates `IsoSessionOps` and asks for the feature level of `LocalAgentUser`, which the lifecycle requires. A level above zero means available; a failed call or zero means unavailable. **No build number is consulted** ([availability.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/availability.rs#L49-L53), [availability.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/availability.rs#L63-L77)).
- The legacy and new implementations have separate caches, so each answer is computed once per process ([availability.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/availability.rs#L17-L18)).
- If the probe could not run at all, the result is `false` and nothing is cached ([availability.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/availability.rs#L41-L46)).

Because the probe runs in the caller's context, run it under the same sign-in as the process that will create sessions. On the PC used for this page, `wxc-exec.exe --probe` printed this field (excerpt; the full output is in [05 Setting up MXC](../05-setup.md#step-4-check-that-mxc-runs)):

```text
    "isolationSessionAvailable": true,
```

## One-shot: one call, five steps

A create-and-run (one-shot) request with `"containment": "isolation_session"` goes to `IsolationSessionRunner`, which calls the manager once for each step ([oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L40-L57)):

```mermaid
sequenceDiagram
    participant W as wxc-exec
    participant S as Isolation Session service (SYSTEM)
    W->>S: add_user: create agent account
    W->>S: start_session: boot the session
    W->>S: create_process: cmd.exe /c commandLine
    S-->>W: stdout, stderr, exit code
    W->>S: stop_session
    W->>S: deprovision_agent_user
```

Every one-shot run pays the full cost of creating and removing the account ([oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L32-L36)). The request must state the backend's real network posture: egress, ingress and host loopback all `allow` ([oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L137-L139)). This request runs `whoami` inside the session:

```json
{"version":"1.0.0","containment":"isolation_session","network":{"egress":{"default":"allow"},"ingress":{"default":"allow","hostLoopback":"allow"}},"process":{"commandLine":"whoami & echo hello from IsolationSession & ver"}}
```

```powershell
wxc-exec.exe iso-oneshot.json
```

The output on 2026-12-22 (exit code 0, about 65 seconds; the computer name is replaced):

```text
<COMPUTERNAME>\x9-u8
hello from IsolationSession

Microsoft Windows [Version 10.0.26300.10191]
```

`x9-u8` is the agent account that Windows created for this run, not the signed-in user, as the design expects ([oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L417-L418)). `quser` printed the same single console session before the runs on this page, while a lifecycle session was running, and after the last deprovision; only the idle time changed. The isolation session did not appear in its list (user name replaced):

```text
 USERNAME              SESSIONNAME        ID  STATE   IDLE TIME  LOGON TIME
><user>                console             5  Active       5:14  12/22/2026 10:14 AM
```

## Lifecycle: provision, start, exec, stop, deprovision

The lifecycle splits the same steps into separate calls, so one account and one session can serve several `exec` calls. Each phase is a `wxc-exec --operation` call or a Rust SDK function ([state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L35-L41)). How lifecycles, streaming and PTYs work across backends is covered in [10 Lifecycle and I/O](10-lifecycle-and-io.md); this section covers what each phase does here.

| Phase | What IsolationSession does | Returns |
|---|---|---|
| provision | Creates the agent account | `sandboxId` and metadata: `agentUserName`, `agentUserSid`, `ephemeralWorkspacePath` |
| start | Starts the session for that account | `{}` |
| exec | Runs one process in the session; stdout is streamed and the exit code becomes `wxc-exec`'s | The workload's output |
| stop | Stops the session; the account remains | `{}` |
| deprovision | Removes the account, which also ends any running session; the ID becomes `stale_id` | `{}` |

Sources: [state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L115-L121), [state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L173-L221).

Three consequences matter in practice:

- **The caller owns the ID.** Each provision creates a new account, and MXC keeps no list of them; callers manage `sandboxId` themselves ([state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L396-L402)). The ID is `iso:` followed by a base64url payload; treat it as opaque ([state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L126-L135)).
- **Provision can succeed when start fails.** In Session 0, `start` fails with `0x80040233` after `provision` has created the account, so deprovision it ([state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L52-L55)).
- **Sessions and accounts outlive the process.** They also survive a binary upgrade, and an ID the new build cannot decode cannot be addressed again, so stop and deprovision before replacing the executable ([state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L173-L182)).

### A lifecycle run

The executor adds the phase and the container ID itself, so the files hold no `phase` field. Provision takes the network posture:

<!-- mxc-config: phase=provision -->
```json
{
  "version": "1.0.0",
  "containment": "isolation_session",
  "network": {
    "egress": {
      "default": "allow"
    },
    "ingress": {
      "default": "allow",
      "hostLoopback": "allow"
    }
  }
}
```

Exec takes only a `process` block:

<!-- mxc-config: phase=exec -->
```json
{
  "version": "1.0.0",
  "process": {
    "commandLine": "whoami & echo hello from IsolationSession & ver"
  }
}
```

Start, stop and deprovision take an empty request:

<!-- mxc-config: phase=start -->
```json
{ "version": "1.0.0" }
```

The commands, with `$id` set to the `sandboxId` that provision returned:

```powershell
wxc-exec.exe iso-provision.json --operation provision
wxc-exec.exe iso-empty.json --operation start --container-id $id
wxc-exec.exe iso-exec.json --operation exec --container-id $id
wxc-exec.exe iso-empty.json --operation stop --container-id $id
wxc-exec.exe iso-empty.json --operation deprovision --container-id $id
```

The output on 2026-12-22. Provision took about 11 seconds, start 42, exec 15, stop 22 and deprovision 12. The machine part of the SID, the computer name and the agent's profile path are replaced:

```text
{"result":{"metadata":{"agentUserName":"M2-H2","agentUserSid":"S-1-5-21-<machine>-1007","ephemeralWorkspacePath":"C:\\Users\\<agent-user>\\Shared"},"sandboxId":"iso:eyJ2ZXJzaW9uIjoxLCJhZ2VudFVzZXJOYW1lIjoiTTItSDIifQ"}}
{"result":{}}
<COMPUTERNAME>\m2-h2
hello from IsolationSession

Microsoft Windows [Version 10.0.26300.10191]
{"result":{}}
{"result":{}}
```

The `sandboxId` payload decodes to `{"version":1,"agentUserName":"M2-H2"}`, which matches the documented use of the account name as the addressing key ([state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L119)). After deprovision, the agent's profile folder no longer existed and `Get-LocalUser` listed no `M2-H2` account, as documented for `ephemeralWorkspacePath` ([state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L121)). One thing stayed: a hidden folder `C:\Users\<computername>_M2-H2_$`, with the computer name in lowercase, which only an administrator can open or remove. In [L300-02](../../../workshops/L300-02-isolation-session/README.md#prerequisites), every container that started left such a folder, and the containers that were only provisioned left none.

<!-- figure:A05 -->
![Figure A05: IsolationSession gives each sandbox its own Windows account and session](../../../assets/figures/en/isolationsession-lifecycle.svg)

<details>
<summary>Description of Figure A05</summary>

A table with the five phases of the IsolationSession lifecycle as rows, and the Windows account, the OS session and the result on this PC as columns. Provision: the account is created, with an OS-assigned name, and there is no session yet; on this PC it took about 11 s, and the account was M2-H2. Start: the account is unchanged, and the session starts for that account; about 42 s. Exec: the account is unchanged, and one process runs as it; the session is running and stdout is streamed; about 15 s, and whoami printed m2-h2. Stop: the account remains and the session stops; about 22 s. Deprovision: the account is removed with its profile, the ID becomes stale\_id, and a session still running ends; about 12 s, and M2-H2 was gone. A red band at the bottom says where creation fails; both cases are documented and were not run for this guide. In Session 0, provision succeeds and start fails with 0x80040233, so deprovision the account; a scheduled task that runs without a sign-in fails at ActivateInstance with 0x80070005.

</details>
<!-- /figure:A05 -->

## Legacy and new implementations

v1.3.0 ships two implementations behind the same backend. The legacy one is the default; the new one is experimental ([v1.3.0 release notes](https://github.com/microsoft/mxc/releases/tag/v1.3.0), [availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L46-L62)):

| | Legacy | New |
|---|---|---|
| How to select | Default | Build with the `isosession-new` Cargo feature, then pass `--experimental --use-new-isosession` on every command, including cleanup |
| Windows API | IsoSession Preview APIs | IsoSession Preview APIs |
| `wxc-exec --probe` | Plain `--probe` checks it | `--probe --experimental --use-new-isosession` checks it |
| Without the build feature | — | Refused with `backend_error` and rebuild guidance, even for `--probe` and `--dry-run`; no fallback to legacy |

In the code, `open_manager` and `add_user` pick `IsolationSessionManagerNew` or `IsolationSessionManagerLegacy` from one switch, `use_new_implementation` ([manager.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/manager.rs#L208-L232)). That switch defaults to legacy and refuses the new implementation when the feature is missing ([mod.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/mod.rs#L59-L80)). The `--use-new-isosession` flag arrived in v1.2.0 ([v1.2.0 release notes](https://github.com/microsoft/mxc/releases/tag/v1.2.0)). The new implementation was not run for this page, because the release build does not include the feature.

## Policy limits

IsolationSession has no host-folder sharing, no network filter and no UI restriction. It rejects what it cannot enforce rather than ignore it ([oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L244-L257), [state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L292-L309)):

| Field | One-shot | Lifecycle |
|---|---|---|
| `filesystem` (all path lists) | Rejected | Rejected at every phase |
| `network` | Required: egress, ingress and host loopback all `allow`, with no rules | Required at provision; rejected if supplied later, inherited if absent |
| `ui` | Rejected if supplied; omitting it applies no restriction | Rejected at every phase |
| `process.env` | Only with `process.inheritDefaultEnv: true` | The same, at exec |
| `process.commandLine`, `cwd`, `timeout` | Honored | Honored at exec |
| `lifecycle.destroyOnExit` | `true` accepted, `false` rejected | Rejected |
| `isolationSession.provision.appId` | Rejected | Honored at provision |

Why each limit exists:

- **Network.** The session's network is unrestricted, and MXC has no primitive to filter it, so the request must say so explicitly ([state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L229-L237)). The TypeScript specification states the same required posture for provision and rejects `network` on later phases ([state-aware-typescript.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-typescript.md?plain=1#L56)).
- **Environment.** Every process starts from the agent account's default environment, which the backend cannot replace, so `env` is layered on top of it only when `inheritDefaultEnv` is `true` ([oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L237-L239), [oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L255-L257)).
- **UI.** The session is a separate OS session, so the workload keeps its own UI capabilities but cannot reach the host's. No `ui` posture describes that truthfully ([oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L286-L298)).
- **`appId`.** A packaged application supplies `PFN:<packageFamilyName>`; it is carried inside the `sandboxId` and checked only for structure ([state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L93)). v1.3.0 also rejects control characters in the account names inside sandbox IDs ([v1.3.0 release notes](https://github.com/microsoft/mxc/releases/tag/v1.3.0)).

Two behaviors of the `cmd.exe` wrapper are worth knowing:

- `process.commandLine` runs as `cmd.exe /c <commandLine>` without added quotes. If the command starts with `"`, `cmd` normally strips the first and last quotes; an extra pair of outer quotes works around this, and a later major release plans to add them automatically ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L415-L426)).
- In an existing IsolationSession, killing or timing out MXC's `cmd.exe` wrapper may leave the requested command and its children running ([v1.3.0 release notes](https://github.com/microsoft/mxc/releases/tag/v1.3.0)).

Refusals in one-shot surface as `backend_error` with the reason in the message; on the lifecycle surface they are `policy_validation` or, for fields outside the phase's schema, `malformed_request` ([oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L280-L284)). Activation failures such as `0x80070005` map to `backend_unavailable`, and an unknown account maps to `stale_id` ([state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L452-L457)).

Which error a caller sees also depends on the SDK. For a provision request that blocks outgoing traffic, the TypeScript SDK returns `malformed_request` and the .NET SDK throws `ArgumentException`, both before the request reaches MXC, while the Rust SDK returns the backend's `policy_validation` ([L300-02, step 3](../../../workshops/L300-02-isolation-session/README.md#3-read-the-output)).

## What was verified

| What | Environment | Result |
|---|---|---|
| `wxc-exec.exe --probe`, field `isolationSessionAvailable` | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | Verified on 2026-12-22: `true` |
| The one-shot request and `quser` before, during and after the runs | The same | Verified on 2026-12-22, as shown on this page |
| The lifecycle provision, start, exec, stop and deprovision, and the removal of the account | The same | Verified on 2026-12-22, as shown on this page |
| The lifecycle from the TypeScript, C# and Rust SDKs: seven commands in one container, a stop and a second start, and a stale ID after deprovision | The same, with Node.js 24.24.0, .NET SDK 10.0.405, and a Rust program built on GitHub Actions | Verified on 2026-12-24 in [L300-02](../../../workshops/L300-02-isolation-session/README.md#verification-record) |
| A repeated start, stop and deprovision | The same, with the TypeScript SDK | Verified on 2026-12-24: all three succeeded, where the documentation says `backend_error` for a repeated start or stop and `stale_id` for a repeated deprovision ([state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L398-L402)) |
| What stays in `C:\Users` after deprovision | The same | Checked from 2026-12-21 to 2026-12-24: every container that started left a hidden `<computername>_<agent>_$` folder; the containers that were only provisioned left none |
| The new implementation (`--use-new-isosession`) | — | Not run; it needs a build with the `isosession-new` feature |
| The failures in a scheduled task, Session 0 and a PSSession | — | Not run; taken from the documentation |

## Summary

| Topic | Remember |
|---|---|
| What it is | A new OS-assigned Windows account in its own OS-managed session for each sandbox |
| Availability | Build, Windows enabling the feature, an interactive sign-in, and a build with the backend; the probe checks the `LocalAgentUser` feature level, not the build |
| Failure codes | `0x80070005` at `ActivateInstance` (no interactive access), `0x80040233` at `StartSessionAsync` (Session 0) |
| Lifecycle | Provision creates the account, start and stop the session, deprovision removes the account; the caller keeps the ID. Each container that started leaves a hidden folder in `C:\Users` |
| Implementations | Legacy by default; the new one needs `isosession-new` and `--experimental --use-new-isosession` |
| Policy | Network all-allow required, filesystem and UI rejected, `env` only with `inheritDefaultEnv: true` |

## Next steps

- [Architecture 04: ProcessContainer](04-processcontainer.md): the default Windows backend, which shares the caller's account
- [Architecture 06: WSLc](06-wslc.md): Linux containers on Windows, the other backend with a lifecycle
- [03 Choosing a containment type](../03-choosing-containment.md#backends-at-a-glance): compare the backends
