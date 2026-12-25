# L400-05 For IT administrators: Copilot managed settings and a staged rollout

English | [日本語](README.ja.md)

> **Level:** L400 · **Time:** about 45 minutes, 30 of them on a test device · **Runs on:** Windows 11, Linux; part 2 on a Windows or Linux test device that you can throw away · **Based on:** GitHub Copilot CLI 1.0.129, which includes MXC

## Goal

GitHub Copilot CLI and the GitHub Copilot app can run shell commands in a local sandbox, which "is powered by Microsoft eXecution Container (MXC)" ([About cloud and local sandboxes](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#how-local-sandboxing-works); [L100-02](../L100-02-copilot-local-sandbox/README.md)). By default, each user decides whether to use it. An organization can decide instead, with the `sandbox` key of its managed settings, which "Enforces minimum local sandbox restrictions" and imposes "restrictions rather than defaults" ([Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox)). VS Code supports the key as well.

This lab runs Copilot CLI with a scripted model in place of an AI model, so each run repeats exactly, with no sign-in and no AI credits. The model asks Copilot to run one command, which writes a file in the working folder, reads the `.env` file there, then reads and writes outside the folder. You see which of the four operations succeed:

- Part 1, under your own settings: `--sandbox`, `--no-sandbox`, a saved preference and a grant of another folder, and what each does on a host that cannot sandbox.
- Part 2, on a test device, under managed settings that an IT team rolls out in three stages:

| Stage | Policy | Keys | What users can no longer do |
|---|---|---|---|
| 1 | [`stage-1-require-sandbox.json`](policies/stage-1-require-sandbox.json) | `enabled: true`, `allowBypass: false` | Run commands without the sandbox |
| 2 | [`stage-2-restrict-paths.json`](policies/stage-2-restrict-paths.json) | Stage 1, plus `userPolicy.filesystem` with `readwritePaths: []` and `deniedPaths: ["**/.env"]` | Grant the sandbox other folders; read `.env` files |
| 3 | [`stage-3-fail-if-unavailable.json`](policies/stage-3-fail-if-unavailable.json) | Stage 1, plus `failIfUnavailable: true` | Use Copilot on a host where the sandbox cannot run |

Part 2 ends with a Linux file that Copilot rejects, after which Copilot does not start at all.

```mermaid
flowchart LR
    U["Your settings<br/>--sandbox, saved preference, grants"] --> C["Copilot CLI<br/>builds the sandbox policy"]
    M["Managed settings<br/>MDM, file, server"] -->|"composed in the most<br/>restrictive direction"| C
    C -->|"the policy"| X["MXC<br/>ProcessContainer or Bubblewrap"]
    X --> S["The shell command"]
```

## Audience and perspective

For IT administrators and platform teams who decide how Copilot runs on developers' devices, and for security reviewers who need to know what each setting guarantees. You type commands in PowerShell or bash and need no programming.

Copilot CLI is a host app in MXC's terms: it builds the policy, and MXC enforces it ([02 Core concepts](../../docs/en/02-core-concepts.md)). Managed settings change what Copilot CLI asks MXC for, and whether Copilot runs at all. They do not change MXC.

## Prerequisites

- Node.js 24 or later, with npm. The lab installs Copilot CLI 1.0.129 from its lockfile into its own folder and leaves any Copilot CLI that you have installed alone. On Windows, Copilot CLI needs PowerShell 6 or later, according to the README in its package; this guide used PowerShell 7.6.
- For part 1 to show the sandbox at work, a host where Copilot's sandbox runs, as in [L100-02](../L100-02-copilot-local-sandbox/README.md#prerequisites). On another host, part 1 shows what Copilot does there, which is part of the lesson.
- No Copilot sign-in, no AI credits, and no network once `npm ci` has run. Copilot CLI runs offline: `COPILOT_OFFLINE` "skips all network access", and with `COPILOT_PROVIDER_BASE_URL` pointing at the lab's scripted model on `127.0.0.1`, "GitHub authentication is not required" (`copilot help environment`).
- For part 2, a test device that you can throw away, where you are an administrator (Windows) or can use `sudo` (Linux): a VM, or a CI runner as in this guide. Managed settings apply to every user of the device, and on Linux one wrong file stops Copilot CLI for all of them ([step 8](#8-deliver-a-file-that-copilot-rejects-linux)). Do not use a device that your organization already manages: [step 4](#4-part-2-choose-a-delivery-method-and-check-the-test-device) shows how to check.

## Steps

The commands are the same in PowerShell and bash unless a step says otherwise. Run them in the lab's folder.

### 1. Install the lab's Copilot CLI

```bash
cd workshops/L400-05-copilot-managed-settings
npm ci
```

`npm ci` installs `@github/copilot` 1.0.129 from [`package-lock.json`](package-lock.json) into `node_modules`. The lab runs that copy; `--copilot <path>` chooses another.

### 2. Read the runner

[`lab.mjs`](lab.mjs) starts Copilot CLI once for each run:

1. The practice folder is `~/mxc-managed-lab` ([L36-L42](lab.mjs#L36-L42)). `work` is Copilot's working folder and holds `.env`; `outside` holds `note.txt`. Copilot gets its own empty home folder, `copilot-home`, so your own Copilot settings, sessions and sign-in are not used.
2. The environment ([L118-L142](lab.mjs#L118-L142)) drops Copilot's own variables (`COPILOT_*`), GitHub's (`GH_*`, `GITHUB_*`), those of other model providers, and every variable whose name looks like a credential, because "the sandbox still inherits your shell environment apart from a fixed blocklist" (`copilot help sandbox`). It then sets `COPILOT_HOME`, `COPILOT_CACHE_HOME`, `COPILOT_OFFLINE=true`, `COPILOT_AUTO_UPDATE=false` and the model provider.
3. The scripted model ([L151-L213](lab.mjs#L151-L213)) is an OpenAI-compatible endpoint on `127.0.0.1`. Its first answer calls Copilot's shell tool, `powershell` on Windows and `bash` on Linux, with the probe. Once the tool's answer comes back, it keeps that answer and replies "Done.".
4. The probe ([L64-L83](lab.mjs#L64-L83)) reports `INSIDE-WRITE`, `ENV-READ`, `OUTSIDE-READ` and `OUTSIDE-WRITE`, each `OK`, or `ERROR` with the message. A read counts only if it returns the file's content, so an empty file that a sandbox shows in place of the real one counts as denied.
5. The command line ([L284-L287](lab.mjs#L284-L287)) passes one prompt with `-p`, then `--allow-all-tools --allow-all-paths --no-ask-user`, `--no-custom-instructions`, `--no-auto-update` and `--output-format json`. The `--allow-all-*` options turn off Copilot's own permission prompts, the first of the two layers in [L100-02](../L100-02-copilot-local-sandbox/README.md#audience-and-perspective), so the sandbox is the only boundary left. If a device's managed settings set `permissions.disableBypassPermissionsMode` to `"disable"`, those options "have no effect at startup" ([Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#disablebypasspermissionsmode)), and the runs would not go as shown here. The lab's policies do not set it.

From Copilot's JSON events, the runner reads whether the shell call started and whether it ran in the sandbox (`sandboxed` and `sandboxApplied`, as in [L100-02](../L100-02-copilot-local-sandbox/README.md)). From the scripted model, it takes the tool's answer. It also reads `result.txt`, checks that `note.txt` and `.env` are unchanged, and looks for `outside/new.txt`.

Copilot CLI's process log in `copilot-home/logs` records which managed settings it loaded. That log is not documented and can change in any version. The lab shows the lines that report what was loaded or rejected, and only when a `sandbox` key was loaded or a source was rejected ([L252-L273](lab.mjs#L252-L273), [L371-L376](lab.mjs#L371-L376)). It names `sandbox` keys and only counts the others, because a device's other managed keys can name its organization.

### 3. Part 1: your own settings

```bash
node lab.mjs run --no-sandbox
node lab.mjs run --sandbox
node lab.mjs run --setting-enabled
node lab.mjs run --setting-enabled --no-sandbox
node lab.mjs run --sandbox --grant-outside
```

- `--sandbox` and `--no-sandbox` choose for one run.
- `--setting-enabled` writes `{"sandbox":{"enabled":true}}` into the lab's `settings.json`. That is the setting that `/sandbox enable` "also saves ... for new sessions" (`copilot help sandbox`).
- `--grant-outside` adds the `outside` folder to `sandbox.userPolicy.filesystem.readwritePaths`, the "extra paths to grant read/write" (`copilot help sandbox`).

`node lab.mjs run --sandbox` printed this on Windows 11:

```text
Copilot CLI 1.0.129, offline, with the scripted model. Working folder: C:\Users\<you>\mxc-managed-lab\work
Your settings.json for this run: none
Copilot CLI exited with 0 after 7.1 s; the model was asked 2 time(s).
Sandbox applied to the command: true ("sandboxed": true).
result.txt:
  INSIDE-WRITE: OK
  ENV-READ: OK
  OUTSIDE-READ: ERROR: UnauthorizedAccessException: Access to the path 'C:\Users\<you>\mxc-managed-lab\outside\note.txt' is denied.
  OUTSIDE-WRITE: ERROR: UnauthorizedAccessException: Access to the path 'C:\Users\<you>\mxc-managed-lab\outside\new.txt' is denied.
```

On Linux, the two denials read differently, because the `outside` folder does not exist in the sandbox. Copilot "Uses the MXC bubblewrap backend" there (`copilot help sandbox`), which shows only the paths that the policy grants: in its baseline, `$HOME` is "invisible" ([The baseline sandbox](../../docs/en/architecture/07-linux-backends.md#the-baseline-sandbox)):

```text
  OUTSIDE-READ: ERROR: grep: ../outside/note.txt: No such file or directory
  OUTSIDE-WRITE: ERROR: /bin/bash: line 1: ../outside/new.txt: No such file or directory
```

The five runs gave the same results on this guide's Windows 11 PC and on GitHub's `ubuntu-24.04` runner:

| Run | Sandbox applied | INSIDE-WRITE | ENV-READ | OUTSIDE-READ | OUTSIDE-WRITE |
|---|---|---|---|---|---|
| `--no-sandbox` | false | OK | OK | OK | OK |
| `--sandbox` | true | OK | OK | denied | denied |
| `--setting-enabled` | true | OK | OK | denied | denied |
| `--setting-enabled --no-sandbox` | false | OK | OK | OK | OK |
| `--sandbox --grant-outside` | true | OK | OK | OK | OK |

A saved preference is a default that `--no-sandbox` overrides for one run, and users can grant the sandbox any folder they like. Neither is a control that an organization can rely on.

When the sandbox denies something, Copilot adds a note for the model to the tool's answer. In the `--sandbox` run, on Windows and on Linux, the answer that the scripted model received ended with this line:

```text
<this failure may be caused by the active sandbox policy. Do not attempt workarounds. If you suspect the sandbox blocked this, ask the user to review their sandbox policy. If the sandbox caused this and policy allows it, the user could try disabling the sandbox for this session: say so once and stop.>
```

#### On a host that cannot sandbox

Copilot CLI checks the host when it starts. The check "probes for ... a new-enough `bwrap` on Linux; on Windows it requires BaseContainer and a compatible policy", and it "does not require the network prerequisites", "but Copilot checks most of them before starting a sandboxed command that needs the network and, when a check fails, refuses it with an error that lists every requirement" (`copilot help sandbox`). So the sandbox can be unavailable in two ways:

- The host is unsupported: the check fails. This guide used Ubuntu 24.04 without Bubblewrap, and GitHub's `windows-latest` runner, which lacks BaseContainer.
- The sandbox cannot start commands, although the check passes. On Ubuntu 24.04 and later, AppArmor's default `kernel.apparmor_restrict_unprivileged_userns=1` blocks the unprivileged user and network namespaces that the sandbox's private network needs, as in [L300-04](../L300-04-linux-backends/README.md#prerequisites).

| Run | Unsupported host | The sandbox cannot start commands |
|---|---|---|
| `--no-sandbox` | Runs without the sandbox | Runs without the sandbox |
| `--sandbox` | The command fails, after a startup warning | The command fails, with no startup warning |
| `--setting-enabled` | Runs without the sandbox, after a warning | The command fails |
| `--setting-enabled --no-sandbox` | Runs without the sandbox | Runs without the sandbox |
| `--sandbox --grant-outside` | The command fails | The command fails |

"The command fails" means that Copilot starts the shell call, marks it as sandboxed, and the command does not run. Nothing runs without the sandbox when the sandbox was asked for. On Linux without Bubblewrap, the startup warning was:

```text
Warning: Sandboxing is enabled but is not supported on this host, so shell commands and sandboxed services will fail. Install or upgrade bubblewrap (bwrap) to 0.5.0 or later, or turn off the sandbox. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local-sandboxes
```

With the saved preference, the session ran without the sandbox, after this warning:

```text
Warning: Sandboxing is disabled for this session because this host does not support it. Shell commands and sandboxed services will run unsandboxed. Your saved sandbox setting remains unchanged. Command sandboxing requires bubblewrap (bwrap) 0.5.0 or later; install or upgrade it to enable sandboxing. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local-sandboxes
```

On `windows-latest`, the two warnings named Windows instead of Bubblewrap: `Update Windows — supported versions at https://aka.ms/ghcp-sandbox-os-support — or turn off the sandbox`, and `Command sandboxing requires Windows BaseContainer`. Turning off the saved preference is documented: "a saved user preference to enable sandboxing is turned off for the current session if the host does not support it" ([About cloud and local sandboxes](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#if-your-host-does-not-support-local-sandboxing)).

Where AppArmor blocks the namespaces, the check passed, so the saved preference stayed on and the command failed. The shell tool answered the model with a message that names the cause, followed by the list of every requirement:

```text
<error: GenericFailure, Cannot start sandboxed command: Bubblewrap cannot start sandboxed commands or services with this policy because its private network is unavailable. (Bubblewrap: sandbox networking requires unprivileged user and network namespaces, which did not complete successfully (unshare --user --net exited with exit status: 1). On Ubuntu 24.04+ this is usually AppArmor's 'kernel.apparmor_restrict_unprivileged_userns=1': give the caller an AppArmor profile that permits userns, or clear that sysctl on an ephemeral host. Otherwise enable the namespaces (for example 'sysctl -w kernel.unprivileged_userns_clone=1', or raise 'user.max_user_namespaces' / 'user.max_net_namespaces').) Network access from the sandbox on Linux requires: bubblewrap (bwrap) 0.5.0 or later, slirp4netns, util-linux 2.35 or later (unshare and nsenter), iproute2 (ip), sh, sleep, iptables, ip6tables, iptables-restore and ip6tables-restore, the nf_conntrack kernel module, read/write access to /dev/net/tun, and unprivileged user and network namespaces (on Ubuntu 24.04 and later, check kernel.apparmor_restrict_unprivileged_userns; also check user.max_user_namespaces and user.max_net_namespaces). See https://docs.github.com/en/copilot/concepts/about-cloud-and-local-sandboxes>
<shellId: 0 completed with exit code 1>
```

`copilot help sandbox` lists "unprivileged user and network namespaces (on Ubuntu 24.04 and later, check `kernel.apparmor_restrict_unprivileged_userns` ...)" among the Linux requirements. The Linux list in [About cloud and local sandboxes](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#cross-platform-support) does not, so a host can meet that list and still be unable to run sandboxed commands.

### 4. Part 2: choose a delivery method, and check the test device

Enterprise owners can deliver managed settings in three ways ([Deploy managed settings](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings)):

| Method | Where | Whom it reaches | When clients see a change |
|---|---|---|---|
| Server-managed | `copilot/managed-settings.json` in the enterprise's `.github-private` repository | Users who "receive a GitHub Copilot license from your enterprise", on all clients, including Copilot cloud agent. It "Allows overrides for enterprise teams" | "within about an hour". "Restarting the client or signing in again triggers an immediate refresh" |
| MDM (Windows, macOS) | Windows: `REG_SZ` values under `HKEY_LOCAL_MACHINE\SOFTWARE\Policies\GitHubCopilot`. macOS: string values in forced managed preferences for the `com.github.copilot` preference domain. Not on Linux | Local clients on the device groups that you target, "regardless of where they receive their GitHub Copilot license" | "Clients do not need to restart, and check for updated policies on an hourly basis" |
| File | Windows: `%ProgramFiles%\GitHubCopilot\managed-settings.json`. macOS: `/Library/Application Support/GitHubCopilot/managed-settings.json`. Linux: `/etc/github-copilot/managed-settings.json` | Local clients on every device that receives the file, "regardless of where they receive their GitHub Copilot license" | After a restart: "Ask users to restart supported clients so the updated policy is loaded at startup" |

MDM values are strings, with a dotted name such as `sandbox.enabled` for each setting, and JSON text for booleans, arrays and objects. Device-managed settings "can apply before sign in or a server round trip and remain active when users switch accounts", and "For restrictions that must remain available without a server response, use MDM-managed or file-based settings". This lab uses them for that reason, and because Copilot runs offline here.

When several sources are present, MDM wins over server-managed settings, which win over the file and then over user settings. `sandbox` is an exception: it is "composed in the most restrictive direction across different delivery methods" ([Precedence of deployment methods](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#precedence-of-deployment-methods)). The `sandbox` key needs Copilot CLI 1.0.93, VS Code 1.141.0 or the Copilot app 1.1.26 or later, and "Connections from older clients are blocked" ([Client support by key](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#client-support-by-key)).

On the test device, check that it has no managed settings for Copilot yet:

```bash
node lab.mjs managed
```

On GitHub's `windows-latest` runner, before the lab ran, it printed:

```text
HKLM\SOFTWARE\Policies\GitHubCopilot: none
C:\Program Files\GitHubCopilot\managed-settings.json: none
```

On Linux it checks only the file. If the device already has managed settings, the command prints their `sandbox` values and only counts the others, which can name your organization. Do not continue on such a device.

### 5. Stage 1: require the sandbox

```json
{
  "sandbox": {
    "enabled": true,
    "allowBypass": false
  }
}
```

`enabled: true` "requires sandboxing by default. Users cannot disable it through their configuration or the CLI's `--no-sandbox` option." It still leaves a way out: "If the effective policy permits bypass, a user can still disable sandboxing for the rest of the current session, either from an active sandbox-bypass permission prompt or with the `/sandbox` command". `allowBypass: false` closes it: it "prevents individual commands from running outside the sandbox and prevents users from disabling sandboxing for the rest of the current session" ([Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox)).

On Linux, deliver the file and run:

```bash
sudo install -D -m 0644 -o root -g root policies/stage-1-require-sandbox.json /etc/github-copilot/managed-settings.json
node lab.mjs managed
node lab.mjs run --no-sandbox
node lab.mjs run --grant-outside
```

On Windows, deliver it as a file, in a PowerShell run as administrator:

```powershell
New-Item -ItemType Directory -Force "$env:ProgramFiles\GitHubCopilot" | Out-Null
Copy-Item policies\stage-1-require-sandbox.json "$env:ProgramFiles\GitHubCopilot\managed-settings.json"
```

Or deliver it as registry values, the way an MDM does. `node lab.mjs mdm` prints the values, then PowerShell that adds them and PowerShell that removes them again:

```powershell
node lab.mjs mdm policies\stage-1-require-sandbox.json
```

```text
Values under HKLM\SOFTWARE\Policies\GitHubCopilot, each of type REG_SZ:
  sandbox.enabled = true
  sandbox.allowBypass = false

PowerShell that adds them (run it as an administrator, on a test device):

$key = 'HKLM:\SOFTWARE\Policies\GitHubCopilot'
if (-not (Test-Path $key)) { New-Item -Path $key | Out-Null }
New-ItemProperty -Path $key -Name 'sandbox.enabled' -PropertyType String -Value 'true' -Force | Out-Null
New-ItemProperty -Path $key -Name 'sandbox.allowBypass' -PropertyType String -Value 'false' -Force | Out-Null

PowerShell that removes them again, and nothing else:

$key = 'HKLM:\SOFTWARE\Policies\GitHubCopilot'
Remove-ItemProperty -Path $key -Name 'sandbox.enabled' -ErrorAction SilentlyContinue
Remove-ItemProperty -Path $key -Name 'sandbox.allowBypass' -ErrorAction SilentlyContinue
```

Run the first script in a PowerShell run as administrator. It creates the key only if it is missing: `New-Item -Force` on an existing key replaces it with an empty one, and with it every value that your organization put there. A test with a throwaway key under `HKCU` confirmed that. The second script removes only the lab's values and leaves the key ([`mdmScripts`](lab.mjs#L445-L460)).

Each run of `lab.mjs` starts a new Copilot CLI, so it always sees the current settings. On the Linux runner, where the sandbox works, `managed` and `run --no-sandbox` printed:

```text
/etc/github-copilot/managed-settings.json: present, mode 644, owner uid 0, sandbox {"enabled":true,"allowBypass":false}, 0 other key(s)
Copilot CLI 1.0.129, offline, with the scripted model. Working folder: /home/runner/mxc-managed-lab/work
Your settings.json for this run: none
Copilot CLI exited with 0 after 0.5 s; the model was asked 2 time(s).
Sandbox applied to the command: true ("sandboxed": true).
result.txt:
  INSIDE-WRITE: OK
  ENV-READ: OK
  OUTSIDE-READ: ERROR: grep: ../outside/note.txt: No such file or directory
  OUTSIDE-WRITE: ERROR: /bin/bash: line 1: ../outside/new.txt: No such file or directory
stderr:
  Note: --no-sandbox was ignored because an enterprise policy requires the sandbox. Contact your administrator for more information. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local-sandboxes
Managed settings in the process log:
  device MDM policy loaded: bypassDisabled=false, keys=[sandbox]
  effective policy resolved: source=mdm, bypassDisabled=false, serverFetchFailed=false, policyHelperConfigured=false, policyHelperAuthority=none, deviceLoadFailed=false, policyHelperFailed=false, policyHelperFailClosed=false, policyHelperContributedSandbox=false, policyHelperDiagnostics=0
```

`--no-sandbox` was ignored, and Copilot said so. The process log calls the file "device MDM policy", and reports `bypassDisabled=false` although the policy sets `allowBypass: false`. So that field does not report `sandbox.allowBypass`; its name suggests bypass mode, `permissions.disableBypassPermissionsMode`, which the lab's policies do not set. On `windows-latest`, the registry values and the file gave the same two process log lines.

With `--grant-outside`, the run was sandboxed, all four operations succeeded, and Copilot printed `Note: Sandboxing is enabled and your organization's managed policy requires it, so it can't be turned off here.` Stage 1 makes the sandbox mandatory but leaves its contents to each user.

On a host that cannot sandbox, `--no-sandbox` is ignored there too, and the command fails. This guide saw that on all three such hosts: with the file on both Linux hosts, and with the registry values and with the file on `windows-latest`. With the registry values, `managed` and `run --no-sandbox` printed:

```text
HKLM\SOFTWARE\Policies\GitHubCopilot: 2 sandbox value(s), 0 other value(s)
  sandbox.enabled (REG_SZ) = true
  sandbox.allowBypass (REG_SZ) = false
C:\Program Files\GitHubCopilot\managed-settings.json: none
Copilot CLI 1.0.129, offline, with the scripted model. Working folder: C:\Users\runneradmin\mxc-managed-lab\work
Your settings.json for this run: none
Copilot CLI exited with 0 after 1 s; the model was asked 2 time(s).
Sandbox applied to the command: true ("sandboxed": true).
result.txt was not written: the probe did not run.
The shell tool answered the model: <error: GenericFailure, Sandboxing is enabled but not supported on this platform: Windows sandboxing requires BaseContainer. Update Windows to a supported version: https://aka.ms/ghcp-sandbox-os-support (No supported Windows containment backend is available; ProcessContainer requires PSEC)> <shellId: 0 completed with exit code 1>
stderr:
  Warning: Sandboxing is enabled but is not supported on this host, so shell commands and sandboxed services will fail. Update Windows — supported versions at https://aka.ms/ghcp-sandbox-os-support — or turn off the sandbox. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local-sandboxes
  Note: --no-sandbox was ignored because an enterprise policy requires the sandbox. Contact your administrator for more information. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local-sandboxes
Managed settings in the process log:
  device MDM policy loaded: bypassDisabled=false, keys=[sandbox]
  effective policy resolved: source=mdm, bypassDisabled=false, serverFetchFailed=false, policyHelperConfigured=false, policyHelperAuthority=none, deviceLoadFailed=false, policyHelperFailed=false, policyHelperFailClosed=false, policyHelperContributedSandbox=false, policyHelperDiagnostics=0
```

That matches the reference: "Native MDM, file-based managed settings, and policy-helper settings still enforce `enabled: true`, so sandboxed commands fail rather than running without a sandbox." A server-managed `enabled: true` "can be declined" on such a host ([Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox)); this guide did not test server-managed settings. The warning still offers "or turn off the sandbox", which this policy forbids. Under stage 3, the same warning says "it can't be turned off here" instead.

### 6. Stage 2: restrict the paths

```json
{
  "sandbox": {
    "enabled": true,
    "allowBypass": false,
    "userPolicy": {
      "filesystem": {
        "readwritePaths": [],
        "deniedPaths": ["**/.env"]
      }
    }
  }
}
```

Managed path lists work in different directions ([`sandbox.userPolicy.filesystem`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxuserpolicyfilesystem)):

- `readwritePaths` restricts users' grants. "A user-configured path remains available only if its exact string also appears in every managed source that specifies this property." Paths are matched "by exact path string, not by parent or child path coverage". "An empty managed array removes all user-configured read/write path grants, but does not remove access assembled separately, such as temporary directories or the current working directory."
- `deniedPaths` "adds to, rather than replaces, a user's denied paths".

`**/.env` is a glob. `copilot help sandbox` says that "Denied paths also accept globs such as `**/.env` and `*.pem`, resolved from the session workspace each time a policy is built". The reference says only that "Paths should be absolute".

Replace the file, and run with your grant:

```bash
sudo install -D -m 0644 -o root -g root policies/stage-2-restrict-paths.json /etc/github-copilot/managed-settings.json
node lab.mjs run --grant-outside
```

On the Linux runner, the run printed:

```text
Copilot CLI 1.0.129, offline, with the scripted model. Working folder: /home/runner/mxc-managed-lab/work
Your settings.json for this run: {"sandbox":{"userPolicy":{"filesystem":{"readwritePaths":["/home/runner/mxc-managed-lab/outside"]}}}}
Copilot CLI exited with 0 after 0.5 s; the model was asked 2 time(s).
Sandbox applied to the command: true ("sandboxed": true).
result.txt:
  INSIDE-WRITE: OK
  ENV-READ: ERROR: grep: .env: Permission denied
  OUTSIDE-READ: ERROR: grep: ../outside/note.txt: No such file or directory
  OUTSIDE-WRITE: ERROR: /bin/bash: line 1: ../outside/new.txt: No such file or directory
stderr:
  Note: Sandboxing is enabled and your organization's managed policy requires it, so it can't be turned off here. Contact your administrator for more information. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local-sandboxes
Managed settings in the process log:
  device MDM policy loaded: bypassDisabled=false, keys=[sandbox]
  effective policy resolved: source=mdm, bypassDisabled=false, serverFetchFailed=false, policyHelperConfigured=false, policyHelperAuthority=none, deviceLoadFailed=false, policyHelperFailed=false, policyHelperFailClosed=false, policyHelperContributedSandbox=false, policyHelperDiagnostics=0
```

The managed policy removed your grant, and the glob denied `.env` in the working folder, which the sandbox otherwise grants. The read failed with `Permission denied`, whereas MXC's Bubblewrap backend at v1.3.0 mounts an empty file over a denied file ([Filesystem policy as mounts](../../docs/en/architecture/07-linux-backends.md#filesystem-policy-as-mounts)). So Copilot CLI denies this file in another way; this guide did not trace which. The probe checks the file's content, so it counts both as denied. This guide verified stage 2 on Linux only: no Windows test device with a working sandbox was available. On Windows, "Support for features such as denied paths ... also depends on your Windows version" ([Cross-platform support](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#cross-platform-support)).

### 7. Stage 3: block the session when the sandbox cannot run

```json
{
  "sandbox": {
    "enabled": true,
    "allowBypass": false,
    "failIfUnavailable": true
  }
}
```

`failIfUnavailable: true`, "combined with `enabled: true`, makes the managed sandbox mandatory. If Copilot cannot validate, compile, or enforce the sandbox policy with an available sandbox backend, it blocks model and tool execution instead of allowing commands to fail or run unsandboxed. This property does not enable sandboxing by itself." ([Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox))

```bash
sudo install -D -m 0644 -o root -g root policies/stage-3-fail-if-unavailable.json /etc/github-copilot/managed-settings.json
node lab.mjs run --no-sandbox
```

Where the sandbox works, stage 3 looks like stage 1: the run is sandboxed, with the same note. On Linux without Bubblewrap, Copilot blocked the session before the model was asked anything:

```text
Copilot CLI 1.0.129, offline, with the scripted model. Working folder: /home/runner/mxc-managed-lab/work
Your settings.json for this run: none
Copilot CLI exited with 1 after 0.2 s; the model was asked 0 time(s).
The shell tool was not called.
result.txt was not written: the probe did not run.
stderr:
  Warning: Sandboxing is enabled but is not supported on this host, so shell commands and sandboxed services will fail. Install or upgrade bubblewrap (bwrap) to 0.5.0 or later, or contact your administrator — your organization's managed policy enforces sandboxing, so it can't be turned off here. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local-sandboxes
  Note: --no-sandbox was ignored because an enterprise policy requires the sandbox. Contact your administrator for more information. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local-sandboxes
  Error executing prompt: This session is blocked because your organization's sandbox policy requires enforcement, but the sandbox is unavailable. Contact your administrator for help, then start a new session after the problem is resolved. Details: Sandboxing is enabled but not supported on this platform: Bubblewrap (bwrap) is unavailable. (`bwrap` was not found on PATH.)
Managed settings in the process log:
  device MDM policy loaded: bypassDisabled=false, keys=[sandbox]
  effective policy resolved: source=mdm, bypassDisabled=false, serverFetchFailed=false, policyHelperConfigured=false, policyHelperAuthority=none, deviceLoadFailed=false, policyHelperFailed=false, policyHelperFailClosed=false, policyHelperContributedSandbox=false, policyHelperDiagnostics=0
```

Where AppArmor blocks the namespaces, the session was blocked in the same way, with no warning and with the AppArmor message after `Details:`. On `windows-latest`, it was blocked with the file and with the registry values. Together with part 1, the runs give this table:

| Run | The sandbox works | Unsupported host | The sandbox cannot start commands |
|---|---|---|---|
| No managed settings, `--no-sandbox` | Runs without the sandbox | Runs without the sandbox | Runs without the sandbox |
| No managed settings, `--sandbox` | Sandboxed | The command fails | The command fails |
| No managed settings, saved `enabled: true` | Sandboxed | Runs without the sandbox | The command fails |
| Stage 1, `--no-sandbox` | Sandboxed | The command fails | The command fails |
| Stage 3, `--no-sandbox` | Sandboxed | The session is blocked | The session is blocked |

Under stage 1, a session on a host that cannot sandbox still starts, and only its sandboxed processes fail. Copilot's "Built-in file edits aren't OS-sandboxed, but still follow the same policy on a best-effort basis" (`copilot help sandbox`); this lab did not test edits. Under stage 3, nothing runs, and users see why at their first prompt. Which suits your organization is your decision. Before stage 3 reaches a group of devices, make sure that every one of them can sandbox.

### 8. Deliver a file that Copilot rejects (Linux)

For Copilot CLI on macOS and Linux, the file must be "a regular file owned by `root`" that is not "group-writable or world-writable", and "Do not use a symbolic link". "The CLI rejects files that do not meet these requirements" ([Deploying file-based settings](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#deploying-file-based-settings)). Deliver stage 1 with mode `0664` instead of `0644`:

```bash
sudo install -D -m 0664 -o root -g root policies/stage-1-require-sandbox.json /etc/github-copilot/managed-settings.json
node lab.mjs managed
node lab.mjs run --no-sandbox
```

On the Linux runner, it printed:

```text
/etc/github-copilot/managed-settings.json: present, mode 664, owner uid 0, sandbox {"enabled":true,"allowBypass":false}, 0 other key(s)
Copilot CLI 1.0.129, offline, with the scripted model. Working folder: /home/runner/mxc-managed-lab/work
Your settings.json for this run: none
Copilot CLI exited with 1 after 0.1 s; the model was asked 0 time(s).
The shell tool was not called.
result.txt was not written: the probe did not run.
stderr:
  This device is managed by your organization, but its Copilot policy could not be read, so a sign-in restriction cannot be ruled out. Copilot will not start until the managed policy can be resolved. Ask your administrator to check that the managed-settings source is present and readable.
  (Copilot managed policy: forceLoginOrgs, policy-undetermined)
  Managed policy detail:
    - Failed to read managed settings from /etc/github-copilot/managed-settings.json: file /etc/github-copilot/managed-settings.json is group or world-writable (mode=100664) — rejected
```

Rejecting the file does not mean ignoring it: Copilot CLI did not start at all, even with `--no-sandbox`, because it could not rule out a sign-in restriction that the file might hold. A symbolic link to a valid file gave the same result, with `file is a symlink — rejected for security`. One wrong `chmod` in a deployment script therefore stops Copilot CLI on every device that receives the file. Test the deployment itself on a test device, and check the mode and the owner with `node lab.mjs managed`, as above.

In both runs, Copilot's process log had no lines about managed settings, so the lab printed no section for it; stderr names the file and the reason.

### 9. Remove the settings

On Linux:

```bash
sudo rm -f /etc/github-copilot/managed-settings.json
sudo rmdir /etc/github-copilot
node lab.mjs managed
```

`rmdir` fails if the folder holds anything else, which is what you want on a device that you did not set up yourself.

On Windows, remove the file, and the folder if you created it:

```powershell
Remove-Item "$env:ProgramFiles\GitHubCopilot\managed-settings.json"
```

For the registry values, run the remove script that `node lab.mjs mdm` printed, as administrator, then `node lab.mjs managed`. On `windows-latest`, it then printed:

```text
HKLM\SOFTWARE\Policies\GitHubCopilot: 0 sandbox value(s), 0 other value(s)
C:\Program Files\GitHubCopilot\managed-settings.json: none
```

The script leaves the key itself, because on a managed device it can hold your organization's other values. On a test device where you created it, you can delete the empty key.

### 10. Plan the rollout

The rest of this step is a proposal, built from the documented behavior and the runs above. Adapt it to your organization.

```mermaid
flowchart LR
    P["Prepare<br/>clients, hosts, delivery"] --> A["Stage 1<br/>a pilot group"]
    A --> B["Stage 1<br/>everyone"]
    B --> C["Stage 2<br/>path rules"]
    C --> D["Stage 3<br/>where every host can sandbox"]
```

1. Prepare. Update clients to the versions that the `sandbox` key needs, because older clients are blocked. Find hosts that cannot sandbox: Windows builds without BaseContainer ([supported versions](https://aka.ms/ghcp-sandbox-os-support)), Linux without the packages or the namespaces, and macOS older than 15 (Sequoia), on which "the backend is not tested" ([Cross-platform support](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#cross-platform-support)). `copilot help sandbox` suggests `/sandbox enable session` to check a host, and warns that "Some unsupported macOS and Windows hosts pass this check". On the Linux runner where AppArmor blocked the namespaces, the host passed Copilot's host-support check too: there was no startup warning, and the saved preference stayed on. Part 1 of this lab, which runs a command, is the better test. Choose a delivery method that reaches the devices that you mean, from the table in [step 4](#4-part-2-choose-a-delivery-method-and-check-the-test-device).
2. Stage 1 for a pilot group: an MDM device group, or an enterprise team with server-managed settings ([Scope and test settings for teams](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/scope-and-test-settings-for-teams)). Ask the pilot to report the startup warning of [step 5](#5-stage-1-require-the-sandbox): it marks a host where every command will fail.
3. Stage 1 for everyone.
4. Stage 2. Decide which folders users may still grant, and list them as exact strings. Tell users before their own grants stop working.
5. Stage 3, only for devices where the sandbox works.
6. To roll back, remove the values, the file or the server-managed key. Clients check MDM values every hour and server-managed settings within about an hour; a file needs a restart.

Two more keys may belong in the plan, though this lab did not test them:

- `sandbox.learningMode` records blocked access on Windows. Its `"allow"` value "Records and allows filesystem and process access that would otherwise be blocked" and "does not provide normal filesystem and process protection". It "is accepted only through native Windows device management, such as Intune or the Windows registry. It is ignored in `managed-settings.json`" ([`sandbox.learningMode`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxlearningmode)). [L300-01](../L300-01-learning-mode/README.md) shows MXC's learning mode underneath.
- `sandbox.userPolicy.network` restricts the network of sandboxed commands. On Windows, host rules and proxies "do not provide the same protection against direct connections" as on macOS and Linux ([`sandbox.userPolicy.network`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxuserpolicynetwork)).

## Expected output

| Part | What you see | What the verify script checks |
|---|---|---|
| Part 1 | The results in the tables of [step 3](#3-part-1-your-own-settings), for what the sandbox can do on the host | Runs the five commands and checks each result for the host state that you name |
| Part 2, on a test device | Stage 1 sandboxed or failing, stage 2 restricted, stage 3 sandboxed or blocked, rejected files refused | Applies each stage, runs, removes it, and checks that the device is as it was |

## Checkpoints

- Allowed: whatever you choose without managed settings; your grants under stage 1; commands in the working folder at every stage, where the sandbox works.
- Denied: `--no-sandbox` under every stage, which Copilot ignores with a note; your grants, and `.env` files in the workspace, under stage 2; under stage 1 on a host that cannot sandbox, every command; under stage 3 on such a host, the whole session; on Linux, Copilot itself when the file is group-writable or a symbolic link.
- Each restriction has a control: without managed settings, `--no-sandbox` writes outside the working folder, your grant works and `.env` is readable; under stage 3, a host where the sandbox works runs sandboxed; the same file with mode `0644` is loaded.
- Once a device-managed policy required the sandbox, no command ran without it, on any host that this guide tried.

### Check them automatically

[`verify.mjs`](verify.mjs) runs the five commands of part 1 and checks each run on both sides: what is allowed must succeed, and what is denied must fail. The outcome that each run must have depends on the host, which you name with `--host`: `works` (the default), `unsupported` or `launch-fails`, the two ways of [step 3](#on-a-host-that-cannot-sandbox).

With `--test-device`, it also applies the policies of part 2 one at a time: on Linux the file, including a group-writable file and a symbolic link, and on Windows the registry values and the file. After each run it removes what it added, and at the end it checks that the device is as it was. It refuses to start if it is not running as an administrator, cannot use `sudo` without a password, or finds managed settings for Copilot already on the device. Use it only on a device that you can throw away.

```bash
node verify.mjs
```

| Option | What it does |
|---|---|
| `--copilot <path>` | The Copilot CLI to run: its `npm-loader.js` or the `copilot` executable. By default, the one that `npm ci` installed |
| `--host <state>` | `works`, `unsupported` or `launch-fails`: what Copilot's sandbox can do on this host |
| `--test-device` | Also applies the managed settings, one run at a time, as described above |
| `--save <folder>` | Also writes the record of each run to `<folder>/<run>.json` |
| `--replay <folder>` | Checks the records that `--save` wrote, instead of running Copilot. Records from the other platform are checked against that platform's runs |

The output on this guide's PC, which is not a test device:

```text
L400-05 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, Windows 11 Enterprise, build 26300.10191, Copilot CLI 1.0.129
PASS  Copilot CLI 1.0.93 or later, which managed sandbox settings need — Copilot CLI 1.0.129
PASS  Your choice: --no-sandbox: the command runs without the sandbox, and all four operations succeed — sandboxApplied false, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ OK, OUTSIDE-WRITE OK
PASS  Your choice: --sandbox: the command runs in the sandbox: it writes and reads in the working folder, and is denied outside — sandboxApplied true, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ denied (UnauthorizedAccessException), OUTSIDE-WRITE denied (UnauthorizedAccessException)
PASS  Your setting sandbox.enabled: true: the command runs in the sandbox: it writes and reads in the working folder, and is denied outside — sandboxApplied true, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ denied (UnauthorizedAccessException), OUTSIDE-WRITE denied (UnauthorizedAccessException)
PASS  Your setting grants the outside folder, with --sandbox: the command runs in the sandbox, and your grant of the outside folder is honored — sandboxApplied true, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ OK, OUTSIDE-WRITE OK
PASS  Your setting sandbox.enabled: true, with --no-sandbox: the command runs without the sandbox, and all four operations succeed — sandboxApplied false, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ OK, OUTSIDE-WRITE OK
SKIP  Managed settings on a test device — add --test-device on a device that you can throw away, where you are an administrator or can use sudo

6 passed, 0 failed, 1 skipped
```

On GitHub's `ubuntu-24.04` runner, after AppArmor's restriction was lifted, `node verify.mjs --test-device` printed:

```text
L400-05 verification: Linux 7.0.0-1018-aws, x64, Node.js 24.22.3, Ubuntu 24.04.5 LTS, Copilot CLI 1.0.129
PASS  Copilot CLI 1.0.93 or later, which managed sandbox settings need — Copilot CLI 1.0.129
PASS  Your choice: --no-sandbox: the command runs without the sandbox, and all four operations succeed — sandboxApplied false, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ OK, OUTSIDE-WRITE OK
PASS  Your choice: --sandbox: the command runs in the sandbox: it writes and reads in the working folder, and is denied outside — sandboxApplied true, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ denied (grep: ../outside/note.txt: No such file or directory), OUTSIDE-WRITE denied (/bin/bash: line 1: ../outside/new.txt: No such file or directory)
PASS  Your setting sandbox.enabled: true: the command runs in the sandbox: it writes and reads in the working folder, and is denied outside — sandboxApplied true, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ denied (grep: ../outside/note.txt: No such file or directory), OUTSIDE-WRITE denied (/bin/bash: line 1: ../outside/new.txt: No such file or directory)
PASS  Your setting grants the outside folder, with --sandbox: the command runs in the sandbox, and your grant of the outside folder is honored — sandboxApplied true, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ OK, OUTSIDE-WRITE OK
PASS  Your setting sandbox.enabled: true, with --no-sandbox: the command runs without the sandbox, and all four operations succeed — sandboxApplied false, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ OK, OUTSIDE-WRITE OK
PASS  The test device is ready: the script can change it, and it has no managed settings for Copilot — sudo works without a password; no /etc/github-copilot/managed-settings.json
PASS  Stage 1 (file), with --no-sandbox: the command runs in the sandbox: it writes and reads in the working folder, and is denied outside — sandboxApplied true, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ denied (grep: ../outside/note.txt: No such file or directory), OUTSIDE-WRITE denied (/bin/bash: line 1: ../outside/new.txt: No such file or directory), stderr: Note: --no-sandbox was ignored because an enterprise policy requires the sandbox. Contact your administrator for more information. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local…
NOTE  Stage 1 (file), with --no-sandbox: the process log — device MDM policy loaded: bypassDisabled=false, keys=[sandbox]
PASS  Stage 1 (file), and your setting grants the outside folder: the command runs in the sandbox, and your grant of the outside folder is honored — sandboxApplied true, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ OK, OUTSIDE-WRITE OK, stderr: Note: Sandboxing is enabled and your organization's managed policy requires it, so it can't be turned off here. Contact your administrator for more information. See https://docs.github.com/en/copilot/…
NOTE  Stage 1 (file), and your setting grants the outside folder: the process log — device MDM policy loaded: bypassDisabled=false, keys=[sandbox]
PASS  Stage 2 (file), and your setting grants the outside folder: the command runs in the sandbox, the managed policy removes your grant and denies .env — sandboxApplied true, INSIDE-WRITE OK, ENV-READ denied (grep: .env: Permission denied), OUTSIDE-READ denied (grep: ../outside/note.txt: No such file or directory), OUTSIDE-WRITE denied (/bin/bash: line 1: ../outside/new.txt: No such file or directory), stderr: Note: Sandboxing is enabled and your organization's managed policy requires it, so it can't be turned off here. Contact your administrator for more information. See https://docs.github.com/en/copilot/…
NOTE  Stage 2 (file), and your setting grants the outside folder: the process log — device MDM policy loaded: bypassDisabled=false, keys=[sandbox]
PASS  Stage 3 (file), with --no-sandbox: the command runs in the sandbox: it writes and reads in the working folder, and is denied outside — sandboxApplied true, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ denied (grep: ../outside/note.txt: No such file or directory), OUTSIDE-WRITE denied (/bin/bash: line 1: ../outside/new.txt: No such file or directory), stderr: Note: --no-sandbox was ignored because an enterprise policy requires the sandbox. Contact your administrator for more information. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local…
NOTE  Stage 3 (file), with --no-sandbox: the process log — device MDM policy loaded: bypassDisabled=false, keys=[sandbox]
PASS  Stage 1 (file), but the file is group-writable: Copilot rejects the file and does not start — exit 1, the model was asked 0 time(s); no shell call; stderr: This device is managed by your organization, but its Copilot policy could not be read, so a sign-in restriction cannot be ruled out. Copilot will not start until the managed policy can be resolved. As…
PASS  Stage 1 (file), but the file is a symbolic link: Copilot rejects the file and does not start — exit 1, the model was asked 0 time(s); no shell call; stderr: This device is managed by your organization, but its Copilot policy could not be read, so a sign-in restriction cannot be ruled out. Copilot will not start until the managed policy can be resolved. As…
PASS  The device is as it was: the managed settings that the script added are gone — removed

14 passed, 0 failed, 0 skipped, 4 noted
```

## When a step fails

| What you see | Why | What to do |
|---|---|---|
| `... does not exist; run npm ci in ..., or pass --copilot <path>` | The lab's Copilot CLI is not installed | Run `npm ci` in the lab's folder |
| In part 1, `--sandbox` fails, and the tool answered `Windows sandboxing requires BaseContainer` | This Windows cannot run Copilot's sandbox | Update Windows ([supported versions](https://aka.ms/ghcp-sandbox-os-support)). The rest of the lab still shows what Copilot does on such a host |
| ``Bubblewrap (bwrap) is unavailable. (`bwrap` was not found on PATH.)`` | Bubblewrap is missing | Install the `bubblewrap` package, as in [L100-02](../L100-02-copilot-local-sandbox/README.md#prerequisites) |
| `Cannot start sandboxed command: Bubblewrap cannot start sandboxed commands or services with this policy because its private network is unavailable.`, with no startup warning | AppArmor restricts unprivileged user namespaces, as on Ubuntu 24.04 | Follow [L300-04](../L300-04-linux-backends/README.md#prerequisites). On a host that you throw away, `sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0` |
| `Copilot will not start until the managed policy can be resolved.` | The device's managed settings file does not meet the requirements of [step 8](#8-deliver-a-file-that-copilot-rejects-linux): it is group- or world-writable, a symbolic link, or not owned by `root` | Deliver it again with `sudo install -m 0644 -o root -g root`, as in [step 5](#5-stage-1-require-the-sandbox) |
| From `verify.mjs --test-device`: `FAIL  The test device is ready: ... — this process is not running as an administrator`, or `sudo -n true failed` | The script cannot change the device | Use a test device where you are an administrator, or can use `sudo` without a password |
| From `verify.mjs --test-device`: `... already has <n> value(s)` or `... already exists` | The device has managed settings for Copilot already | Use a device without them. The script stops before it changes anything |
| No `Managed settings in the process log:` section | The process log named no `sandbox` key and no rejected source. When Copilot rejected the file in [step 8](#8-deliver-a-file-that-copilot-rejects-linux), its process log had no lines about managed settings at all | Nothing, if the rest of the output is as expected: the lab shows that section only when the log names one. For a rejected file, read stderr |

The messages of the first rows were printed in the runs of this guide. The administrator message came from this guide's PC, which is not an administrator; the script stopped there and changed nothing. The `sudo` and "already" messages come from the script's code ([verify.mjs](verify.mjs#L287-L302)), and this guide has not seen them.

## Clean up

On a test device, [step 9](#9-remove-the-settings) removes the managed settings; then throw the device away. The lab starts no process that outlives a run. To remove the practice folder and the installed Copilot CLI, run this in the lab's folder.

In PowerShell:

```powershell
Remove-Item -Recurse -Force ~\mxc-managed-lab, node_modules
```

In bash:

```bash
rm -rf ~/mxc-managed-lab node_modules
```

## What you learned

- A user's `--sandbox`, saved preference and grants are defaults that the user can change. They are not a control for an organization.
- Managed `enabled: true` with `allowBypass: false` makes the sandbox mandatory: Copilot ignores `--no-sandbox`, says so, and offers no bypass.
- Managed `readwritePaths` restrict users' grants by exact string; managed `deniedPaths` add to the users' denials, and accept globs such as `**/.env`.
- A host can lack the sandbox in two ways: unsupported, or supported but unable to start commands. Device-managed `enabled: true` makes commands fail on both, and never lets them run without the sandbox. `failIfUnavailable: true` blocks the whole session instead.
- MDM values, files and server-managed settings differ in the devices they reach, in when a change arrives, and in who can change them. `sandbox` is composed in the most restrictive direction across them.
- On Linux, a managed settings file must be a regular file owned by `root` and writable by no one else. Otherwise Copilot CLI does not start at all.

## Next lab

- [L400-06](../L400-06-build-from-source/README.md): build MXC from source and follow its internals.

## Verification record

| Item | Value |
|---|---|
| Date | 2026-12-25 |
| Windows | Windows 11 Enterprise 26H2, build 26300.10191, x64, PowerShell 7.6.11, Node.js 24.24.0. This PC is not a test device, so it ran part 1 and the verify script without `--test-device`. A run with `--test-device` stopped at the administrator check and changed nothing. The PC had an unrelated corporate MDM policy for Copilot (not sandbox). It sets no `sandbox` key, and part 1 gave the same results here as on the runners, which had no managed settings |
| CI | The lab's workflow, run 51678839864. `ubuntu-24.04` (image 20261129.29.1, kernel 7.0.0-1018-aws, x64, Node.js 24.22.3, bubblewrap 0.9.0, slirp4netns 1.2.1) ran the verify script with `--test-device` three times: while AppArmor restricted unprivileged user namespaces (`--host launch-fails`), after the restriction was lifted, and after Bubblewrap was removed (`--host unsupported`). It also ran steps 4 to 9 as written, and step 7 again without Bubblewrap. `windows-latest` (image `windows-2025-vs2026` 20261213.340.1, Windows Server 2025 Datacenter, build 26100.34034, Node.js 24.24.0) ran the verify script with `--test-device --host unsupported`, then steps 4, 5 and 9 as written, with the registry values and with the file |
| Copilot CLI | 1.0.129, the `@github/copilot` package from the lab's lockfile, offline with the scripted model |
| Verify script | This PC: 6 passed and 1 skipped, in 20.4 seconds, with the CPU at 7 to 17% just before the run and 18 to 35% just after it. The Copilot runs took 1.5 to 5.5 seconds each. CI: 12 passed while AppArmor restricted the namespaces, 14 with a sandbox that works, 12 without Bubblewrap, and 12 on `windows-latest`. The Copilot runs took 0.1 to 1.5 seconds each on Linux and 0.5 to 2.8 seconds on Windows |
| Changed records | The script was checked against changed copies of real records, without running Copilot. The five sets replayed unchanged passed: the four of CI and one from this PC. Then 22 changes: stage 1 ignored, on Linux and on Windows; stage 2 lets the command read `.env`, or keeps the user's grant; stage 3 does not block the session; a blocked session exits with 0; a saved preference stays on on an unsupported host; a rejected file whose message does not name the file; a rejected file after which the model is asked anyway; a probe that ran where the command must fail; a failing shell call not marked as sandboxed; `--no-sandbox` sandboxed; a grant without `outside/new.txt`, or with the write denied; a changed `note.txt` or `.env`; a bypassed denial; a timeout; a missing record; records of a working host checked as unsupported; Copilot CLI 1.0.92; and older records without a host state. Each change was checked to have the intended shape. Each failed exactly the intended checks, for the intended reason |
| Not verified | Managed settings on a Windows device where the sandbox works, so stage 2 on Windows; macOS; server-managed settings and enterprise team overrides; Intune; `sandbox.learningMode` and `sandbox.userPolicy.network`; the Copilot app and VS Code under managed settings; the interactive `/sandbox` commands; Copilot's built-in file edits under the policies |
