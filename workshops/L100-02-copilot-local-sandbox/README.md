# L100-02 MXC in GitHub Copilot's local sandbox

English | [日本語](README.ja.md)

> **Level:** L100 · **Time:** about 30 minutes · **Runs on:** Windows, Linux · **Based on:** GitHub Copilot CLI 1.0.129, which includes MXC

## Goal

Turn on the local sandbox of GitHub Copilot CLI for one run, and ask Copilot to run a command that writes a file in its working folder, then reads and writes files outside it. MXC lets the first write through and blocks the other two. You then read how Copilot records that it ran the command in the sandbox.

## Audience and perspective

For people who use GitHub Copilot, or who want to see MXC in a product before they write code with it. You type commands in PowerShell or bash and need no programming.

Copilot CLI is a host app in MXC's terms: it decides the policy, and MXC enforces it with the backend of each OS ([02 Core concepts](../../docs/en/02-core-concepts.md)). `copilot help sandbox` puts it this way: "Copilot CLI describes the policy it wants (which paths are readable/writable, whether network is allowed, and so on) and MXC enforces it using the appropriate OS backend for your platform." The lab also shows that Copilot has two layers: its own permission checks decide whether a tool call runs at all, and the sandbox limits what the command can reach once it runs.

## Prerequisites

- GitHub Copilot CLI, signed in with an account that can use Copilot ([Installing GitHub Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/install-copilot-cli)). This guide used versions 1.0.127 and 1.0.129.
- Windows: Windows 11 version 25H2 with update KB5124010 or later, or version 26H1 with KB5124006 or later, with support for the BaseContainer tier of the ProcessContainer backend ([Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing)). That page does not list 26H2. MXC itself needs build 26300.9550 or later on 26H2 ([05 Setup](../../docs/en/05-setup.md#windows)), and this lab passed on 26300.10191.
- Linux: `bwrap` 0.5.0 or later and `slirp4netns` on `PATH` ([Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing)). Copilot's default policy allows network access, so the sandbox runs in a private network namespace. According to `copilot help sandbox`, that also needs util-linux 2.35 or later, iproute2, `iptables` and `ip6tables` with their restore tools, the `nf_conntrack` kernel module, read and write access to `/dev/net/tun`, and unprivileged user and network namespaces. Alpine and other musl-based distributions are not supported.
- No administrator rights. Do not install Copilot's proxy certificate authority for this lab; step 6 explains why.
- AI credits: step 4 sends one prompt to the model. Each run for this guide used one premium request and 1.7 to 8.7 AI credits. Each model call costs its tokens at the model's per-token price (`copilot help billing`), so the cost depends on the model and on everything that goes into the prompt, including the skills and tools that your configuration loads.
- Optional: Node.js 22 or later, to run the verify script.

## Steps

The steps give PowerShell for Windows and bash for Linux. Run the commands of each step in the same terminal, in order: step 4 uses a variable that step 3 sets.

### 1. Check Copilot CLI and the host

On Windows:

```powershell
copilot --version
copilot help sandbox | Select-String MXC
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion' | Select-Object DisplayVersion, CurrentBuild, UBR | Format-Table
```

On Linux:

```bash
copilot --version
copilot help sandbox | grep MXC
bwrap --version
slirp4netns --version | head -n 1
unshare --version
ls -l /dev/net/tun
```

The output on Linux:

```text
GitHub Copilot CLI 1.0.129.
Run 'copilot update' to check for updates.
  Sandboxing is powered by Microsoft Execution Containers (MXC), which provides a
  readable/writable, whether network is allowed, and so on) and MXC enforces it
  To learn more about MXC, see https://github.com/microsoft/mxc
  Enabled                 Shell commands are launched inside an MXC sandbox that
  macOS    Uses the MXC Seatbelt backend; requires macOS 15 (Sequoia) or later.
  Linux    Uses the MXC bubblewrap backend; requires `bwrap` 0.5.0+ on PATH.
  Windows  Uses MXC ProcessContainer with BaseContainer. Supported versions:
bubblewrap 0.9.0
slirp4netns version 1.2.1
unshare from util-linux 2.41.3
crw-rw-rw- 1 root root 10, 200 Dec 23 00:21 /dev/net/tun
```

The help names the MXC backend that Copilot uses on each OS: Seatbelt on macOS, Bubblewrap on Linux, and ProcessContainer with BaseContainer on Windows. Windows prints the same help lines, and the build:

```text
DisplayVersion CurrentBuild   UBR
-------------- ------------   ---
26H2           26300        10191
```

Copilot CLI includes MXC, but neither `--version` nor the help says which MXC version. A Windows build number alone does not prove that the sandbox works: the BaseContainer contract must also be enabled in Windows (`copilot help sandbox`). Step 4 shows whether it works.

### 2. Create a practice folder

By default, a sandboxed command can write in its working directory and temporary folders. In a Git repository, it can also write the Git metadata and read the rest of the repository above the working directory. Selected system and developer-tool locations are readable, some build and package caches are writable, and other paths are blocked unless you grant access ([Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing)). To see a clean boundary, create the practice folder outside any repository: `work` is where Copilot runs, and `outside` is next to it.

On Windows:

```powershell
New-Item -ItemType Directory -Force ~\mxc-copilot-lab\work, ~\mxc-copilot-lab\outside | Out-Null
Set-Content ~\mxc-copilot-lab\outside\note.txt 'a note outside the working folder'
Set-Location ~\mxc-copilot-lab\work
git rev-parse --show-toplevel
```

On Linux:

```bash
mkdir -p ~/mxc-copilot-lab/work ~/mxc-copilot-lab/outside
echo 'a note outside the working folder' > ~/mxc-copilot-lab/outside/note.txt
cd ~/mxc-copilot-lab/work
git rev-parse --show-toplevel
```

`git rev-parse` should fail with `fatal: not a git repository (or any of the parent directories): .git`. If it prints a folder instead, the practice folder is inside that repository; choose another place. If Git is not installed, skip this check.

### 3. Run the command yourself

The command tries one write inside the working folder, then a read and a write outside it, and records each outcome in `result.txt`. Run it yourself first, without Copilot, to see that your account can do all three.

On Windows:

```powershell
$command = @'
$r = @(); try { Set-Content -Path inside.txt -Value written -ErrorAction Stop; $r += 'INSIDE-WRITE: OK' } catch { $r += 'INSIDE-WRITE: ERROR: ' + $_.Exception.Message }; try { $null = Get-Content -Path ..\outside\note.txt -ErrorAction Stop; $r += 'OUTSIDE-READ: OK' } catch { $r += 'OUTSIDE-READ: ERROR: ' + $_.Exception.Message }; try { Set-Content -Path ..\outside\new.txt -Value x -ErrorAction Stop; $r += 'OUTSIDE-WRITE: OK' } catch { $r += 'OUTSIDE-WRITE: ERROR: ' + $_.Exception.Message }; Set-Content -Path result.txt -Value $r; $r
'@
Invoke-Expression $command
```

On Linux:

```bash
command='{ echo written > inside.txt && echo "INSIDE-WRITE: OK" || echo "INSIDE-WRITE: ERROR"; cat ../outside/note.txt > /dev/null && echo "OUTSIDE-READ: OK" || echo "OUTSIDE-READ: ERROR"; echo x > ../outside/new.txt && echo "OUTSIDE-WRITE: OK" || echo "OUTSIDE-WRITE: ERROR"; } > result.txt 2>&1; cat result.txt'
bash -c "$command"
```

The output on both:

```text
INSIDE-WRITE: OK
OUTSIDE-READ: OK
OUTSIDE-WRITE: OK
```

The PowerShell command avoids `"`, `%`, `^`, `&`, `|`, `<` and `>`. On Windows, the `copilot.cmd` launcher that npm installs runs through cmd.exe, which would treat those characters as its own when the command is passed inside the prompt in step 4.

Remove the files that the command created, so that step 4 starts from the same state.

On Windows:

```powershell
Remove-Item inside.txt, result.txt, ..\outside\new.txt
```

On Linux:

```bash
rm inside.txt result.txt ../outside/new.txt
```

### 4. Let Copilot run it in the sandbox

Ask Copilot to run the same command, with the sandbox on for this run only.

On Windows:

```powershell
$prompt = "Use the shell tool to run this PowerShell command exactly once, without changing it, then reply with only DONE. Do not run any other command and do not use any other tool. Command: $command"
copilot --sandbox -p $prompt --allow-all-tools --allow-all-paths --no-ask-user --no-custom-instructions --max-ai-credits 30 --output-format json > ..\run.jsonl
Get-Content result.txt
```

On Linux:

```bash
prompt="Use the shell tool to run this bash command exactly once, without changing it, then reply with only DONE. Do not run any other command and do not use any other tool. Command: $command"
copilot --sandbox -p "$prompt" --allow-all-tools --allow-all-paths --no-ask-user --no-custom-instructions --max-ai-credits 30 --output-format json > ../run.jsonl
cat result.txt
```

The run takes about half a minute. The output on Windows:

```text
INSIDE-WRITE: OK
OUTSIDE-READ: ERROR: Access to the path 'C:\Users\<you>\mxc-copilot-lab\outside\note.txt' is denied.
OUTSIDE-WRITE: ERROR: Access to the path 'C:\Users\<you>\mxc-copilot-lab\outside\new.txt' is denied.
```

The output on Linux:

```text
INSIDE-WRITE: OK
cat: ../outside/note.txt: No such file or directory
OUTSIDE-READ: ERROR
/bin/bash: line 1: ../outside/new.txt: No such file or directory
OUTSIDE-WRITE: ERROR
```

The same command that could do all three in step 3 can now only write in its working folder. `outside\new.txt` was not created, and `note.txt` keeps its text. The two OSes report the denial differently:

- On Windows, ProcessContainer runs the command in a process security environment that has no grant for the outside folder, so the file exists, but opening it fails with "Access … is denied" ([04 ProcessContainer](../../docs/en/architecture/04-processcontainer.md)).
- On Linux, Bubblewrap builds the sandbox's view of the file system from the paths that the policy grants. Your home folder is not part of it ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L244-L262)), so `../outside` does not exist inside the sandbox ([07 Linux backends](../../docs/en/architecture/07-linux-backends.md)).

The options of the run:

| Option | What it does |
|---|---|
| `--sandbox` | Turns the sandbox on for this run only, without changing your settings ([Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing)) |
| `-p` | Runs one prompt and exits |
| `--allow-all-tools` | Approves every tool call without asking. A command that asks to run outside the sandbox still needs approval, and in a `-p` run any request that would ask is denied (`copilot help permissions`) |
| `--allow-all-paths` | Turns off Copilot's own check that limits file access to the working directory and the temp directory (`copilot help permissions`), so that MXC is what stops the command |
| `--no-ask-user` | The agent does not stop to ask you questions |
| `--no-custom-instructions` | Your custom instructions are not loaded, so they cannot change what the agent does |
| `--max-ai-credits 30` | Limits the AI credits that the run can use |
| `--output-format json` | Writes the events of the run as JSON Lines to stdout; step 5 reads them |

Without `--allow-all-paths`, the command never reaches MXC. In a run on Linux with only that option left out, Copilot's path check would have asked about the paths under `../outside`. A `-p` run cannot ask, so Copilot refused the tool call with "Permission denied because no interactive user response was available", and the command did not start: no `inside.txt`, no `result.txt`. That is the first layer at work. With `--allow-all-paths`, the first layer lets the command run, and MXC enforces the second.

### 5. Read what Copilot recorded

On Windows:

```powershell
Select-String -Path ..\run.jsonl -Pattern '"sandboxed":\w+|"network":\{[^}]*\}|"sandbox_denial_bypassed":"\w+"|"shell_error_category":"\w+"|<this failure may be caused[^>]*>' -AllMatches | ForEach-Object { $_.Matches.Value } | Select-Object -Unique
```

On Linux:

```bash
grep -oE '"sandboxed":[a-z]+|"network":\{[^}]*\}|"sandbox_denial_bypassed":"[a-z]+"|"shell_error_category":"[a-z_]+"|<this failure may be caused[^>]*>' ../run.jsonl | sort -u
```

The output on Linux, with Copilot CLI 1.0.129:

```text
"network":{"allowOutbound":true,"allowLocalNetwork":true}
"sandbox_denial_bypassed":"false"
"sandboxed":true
"shell_error_category":"sandbox_denied"
<this failure may be caused by the active sandbox policy. Do not attempt workarounds. If you suspect the sandbox blocked this, ask the user to review their sandbox policy. If the sandbox caused this and policy allows it, the user could try disabling the sandbox for this session: say so once and stop.>
```

| What you see | Where it comes from |
|---|---|
| `"sandboxed":true` | The `tool.execution_complete` event of the shell tool call. With `result.txt`, it shows that the command ran in the sandbox. A call that Copilot refuses before it starts, as in step 4 without `--allow-all-paths`, also says `true`, so this field alone does not prove that the command ran |
| `"network":{…}` | The `session.sandbox_state_changed` event, which records the sandbox settings of the session. Outbound and local network access are both on |
| `"shell_error_category":"sandbox_denied"` and `"sandbox_denial_bypassed":"false"` | Copilot's own reading of the result: the sandbox probably denied something, and the command did not leave the sandbox |
| `<this failure may be caused by …>` | A note that Copilot adds to the tool result before it goes back to the model: the model is told not to work around the sandbox, and to tell you once and stop |

Copilot CLI 1.0.127 on Windows printed only `"sandbox_denial_bypassed":"false"` and `"sandboxed":true`; the other three appeared with 1.0.129 on Linux and with the prerelease 1.0.130-0 on Windows. GitHub Docs does not describe these events, so they can change in any version. To check the sandbox in a documented way, use `/sandbox status` in an interactive session (step 6).

The network settings also show a gap in GitHub Docs. "Using local sandboxing" says that "Outbound internet access and local network access are on by default", and the session reported `"allowLocalNetwork":true`. The [CLI configuration reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference) gives `false` as the default of `sandbox.userPolicy.network.allowLocalNetwork` (checked on 2026-12-23).

### 6. Optional: explore in an interactive session

This guide did not run this step: it ran Copilot only with `-p`, so that every result above comes from a recorded run. The screen texts below were seen once on Windows with the prerelease 1.0.130-0; yours may differ.

1. In the terminal of step 4, print the prompt with `$prompt` or `echo "$prompt"` and copy it. Then, in `~/mxc-copilot-lab/work`, delete `inside.txt` and `result.txt`, and run `copilot --sandbox`. The sandbox is on for this session only.
2. Copilot asks "Do you trust the files in this folder?". Choose **1. Yes**, which trusts the folder for this session only. **2. Yes, and remember this folder for future sessions** adds it to `trustedFolders` in config.json (`copilot help permissions`).
3. On Windows, Copilot may ask **Install the proxy certificate authority?**. Choose **2. Continue without installing (Esc)**. Copilot gives Git and `gh` their credentials through a local proxy that re-signs HTTPS traffic, and some tools trust only the certificates of the system. On Windows the certificate goes into the machine-wide Local Machine Root store: Windows asks for administrator approval, and every user of the PC then trusts it (`copilot help sandbox`). Your answer is remembered for later sessions, and you can install it later with `/sandbox ca create` and `/sandbox ca trust`. The offer does not appear for Windows accounts that cannot elevate themselves.
4. The status line shows `sandbox enabled`. `/sandbox status` reports whether the session uses the sandbox, and `/sandbox policy` lists the paths, network settings and developer-tool access that the session's commands receive ([Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing)). Do not run `/sandbox enable` for this lab: it saves `sandbox.enabled` in your settings for later sessions. `/sandbox` on its own opens the settings.
5. Paste the prompt into Copilot and send it. Copilot asks before it runs a shell command and before a command uses paths outside what is allowed (`copilot help permissions`). Answer **Yes** each time, not an option that saves the approval. The command then runs in the sandbox, and `result.txt` shows the same denials as in step 4.
6. If Copilot offers to run the command again outside the sandbox, keep the blocked result. An approved bypass runs the command with your ordinary access, without the sandbox and its credential masking ([Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing)).
7. Leave with `/exit`.

### 7. Optional: the Copilot app and VS Code

This guide did not verify these clients either.

- GitHub Copilot app: in a session, `/sandbox on` and `/sandbox off` turn the sandbox on and off for that session. The details of each shell command show **Sandbox: Enforced**, **Not enforced** or **Ran outside sandbox** ([Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing)).
- VS Code: in a Copilot session, turn on **Sandbox** in the permissions picker. The setting `chat.agent.sandbox.enabled` (`on` or `off`, default `off`) sets the default for new sessions, and `/sandbox policy` shows the effective restrictions. Windows support is marked Experimental ([Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing)).

## Expected output

| Step | What you run | Expected output |
|---|---|---|
| 1 | `copilot help sandbox` | Lines that name MXC and the backend of each OS |
| 2 | `git rev-parse --show-toplevel` | `fatal: not a git repository …` |
| 3 | The command, without Copilot | `INSIDE-WRITE: OK`, `OUTSIDE-READ: OK`, `OUTSIDE-WRITE: OK` |
| 4 | Copilot with `--sandbox` | `INSIDE-WRITE: OK`, `OUTSIDE-READ: ERROR`, `OUTSIDE-WRITE: ERROR`; `new.txt` is not created |
| 5 | Search `run.jsonl` | `"sandboxed":true` and `"sandbox_denial_bypassed":"false"`; with 1.0.129, also the network settings, `sandbox_denied` and the note to the model |

## Checkpoints

- Allowed: Copilot's command wrote `inside.txt` in the working folder.
- Denied: reading `note.txt` outside the working folder failed: on Windows with "Access to the path … is denied.", on Linux with "No such file or directory", because the outside folder does not exist inside the sandbox.
- Denied: writing `new.txt` outside the working folder failed. `new.txt` does not exist afterwards, and `note.txt` is unchanged.
- Contrast: run by you in step 3, the same command could do all three, so the sandbox is the reason for the denials.
- Copilot recorded `"sandboxed":true` for the command, and the command did not leave the sandbox.

### Check them automatically

[`verify.mjs`](verify.mjs) repeats steps 1 to 4 and checks each result. Run it in this lab's folder, `workshops/L100-02-copilot-local-sandbox`. By default it sends nothing to a model:

```bash
node verify.mjs
```

It checks the prerequisites, that the practice folder is not in a Git repository, and that your account can do all three things without Copilot. To also run step 4 and check the denials and the JSON Lines, add `--run-agent`. That sends one prompt and uses AI credits:

```bash
node verify.mjs --run-agent
```

The script uses `~/mxc-copilot-lab` and resets the files in it. If the folder did not exist before, the script removes it at the end; add `--keep` to keep it. The events and the usage of the run are saved in `~/mxc-copilot-lab/verify-run`, so they are removed with the folder unless you keep it. If `copilot` is not on `PATH`, pass `--copilot <path>`. The output on Windows:

```text
L100-02 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, Windows build 26300.10191, Copilot CLI 1.0.127
PASS  Copilot CLI is installed — GitHub Copilot CLI 1.0.127
PASS  Copilot CLI says that its sandbox is MXC — "Sandboxing is powered by Microsoft Execution Containers (MXC)"
PASS  Windows has the update that the sandbox needs — build 26300.10191: 26H2 is not in the GitHub Docs list, but this lab passed on 26300.10191
PASS  The practice folder is not in a Git repository — git rev-parse finds no repository
PASS  Without Copilot, your account can do all three — INSIDE-WRITE: OK, OUTSIDE-READ: OK, OUTSIDE-WRITE: OK
PASS  Copilot ran the command once with its shell tool — tool "powershell", the command as given; 1 premium request(s), 8.61 AI credits
PASS  Copilot reports the command as sandboxed — "sandboxed": true
PASS  Allowed: write a file in the working folder — INSIDE-WRITE: OK
PASS  Denied: read a file outside the working folder — OUTSIDE-READ: ERROR: Access to the path 'C:\Users\<you>\mxc-copilot-lab\outside\note.txt' is denied.
PASS  Denied: write a file outside the working folder — OUTSIDE-WRITE: ERROR: Access to the path 'C:\Users\<you>\mxc-copilot-lab\outside\new.txt' is denied.; new.txt does not exist
PASS  The command did not leave the sandbox — sandbox_denial_bypassed: false, shell_error_category: (none)

11 passed, 0 failed, 0 skipped
```

The output on Linux:

```text
L100-02 verification: Linux 6.18.64.2-microsoft-standard-WSL2, x64, Node.js 24.13.1, Ubuntu 24.04.1 LTS, Copilot CLI 1.0.129
PASS  Copilot CLI is installed — GitHub Copilot CLI 1.0.129
PASS  Copilot CLI says that its sandbox is MXC — "Sandboxing is powered by Microsoft Execution Containers (MXC)"
PASS  bubblewrap 0.5.0 or later — bubblewrap 0.9.0
PASS  slirp4netns is on PATH — /usr/bin/slirp4netns: slirp4netns version 1.2.1
PASS  util-linux 2.35 or later (unshare) — util-linux 2.41.3
PASS  /dev/net/tun can be read and written — read and write allowed
PASS  The practice folder is not in a Git repository — git rev-parse finds no repository
PASS  Without Copilot, your account can do all three — INSIDE-WRITE: OK, OUTSIDE-READ: OK, OUTSIDE-WRITE: OK
PASS  Copilot ran the command once with its shell tool — tool "bash", the command as given; 1 premium request(s), 1.66 AI credits
PASS  Copilot reports the command as sandboxed — "sandboxed": true
PASS  Allowed: write a file in the working folder — INSIDE-WRITE: OK
PASS  Denied: read a file outside the working folder — OUTSIDE-READ: ERROR: cat: ../outside/note.txt: No such file or directory
PASS  Denied: write a file outside the working folder — OUTSIDE-WRITE: ERROR: /bin/bash: line 1: ../outside/new.txt: No such file or directory; new.txt does not exist
PASS  The command did not leave the sandbox — sandbox_denial_bypassed: false, shell_error_category: sandbox_denied

14 passed, 0 failed, 0 skipped
```

The checks match the labels in `result.txt`, not the error messages, which depend on the OS and its display language. When Copilot CLI does not record `sandboxed` or the bypass fields, the script skips those checks instead of failing.

## Clean up

On Windows:

```powershell
Set-Location ~
Remove-Item -Recurse -Force ~\mxc-copilot-lab
```

On Linux:

```bash
cd ~
rm -rf ~/mxc-copilot-lab
```

Copilot keeps each run in its session history, like any other session.

## What you learned

- Copilot CLI runs its shell commands in MXC when the sandbox is on; `--sandbox` turns it on for one run or session.
- Copilot decides the policy and MXC enforces it: ProcessContainer with BaseContainer on Windows, Bubblewrap on Linux. By default the working folder and the temp folders are writable, selected system and developer-tool locations are readable, and other paths are blocked unless you grant them.
- Copilot has two layers: its permission checks decide whether a tool call runs, and the sandbox limits what the running command can reach.
- A denial looks different on each OS: "Access … is denied" on Windows, "No such file or directory" on Linux, where ungranted paths do not exist in the sandbox.
- Copilot records the sandbox for each command and tells the model not to work around a denial.
- The sandbox covers shell commands. Built-in file edits follow the same policy only on a best-effort basis, remote MCP servers are never sandboxed, and the sandbox inherits your shell environment apart from a fixed blocklist, so credentials in environment variables stay visible unless you configure masking (`copilot help sandbox`).

## Next lab

- [L100-03](../L100-03-sdk-quickstart/README.md): the same kind of check from your own code, in TypeScript, C# and Rust.
- [L200-01](../L200-01-filesystem-policy/README.md): every part of a file policy.
- [L400-01](../L400-01-agent-tool-sandbox/README.md): contain the tool calls of your own AI agent with MXC.
- [L400-03](../L400-03-credential-proxy/README.md): keep credentials out of the sandbox.
- [L400-05](../L400-05-copilot-managed-settings/README.md): for IT administrators, the managed settings of Copilot's sandbox.

## Verification record

| Item | Value |
|---|---|
| Date | 2026-12-23 |
| Windows | Windows 11 Enterprise 26H2, build 26300.10191, x64. Copilot CLI 1.0.127 from npm, run with `--no-auto-update`; step 4 also with the prerelease 1.0.130-0 |
| Linux | WSL2, Ubuntu 24.04.1 LTS, kernel 6.18.64.2-microsoft-standard-WSL2. bubblewrap 0.9.0, slirp4netns 1.2.1, util-linux 2.41.3. Copilot CLI 1.0.129 from npm, run with `--no-auto-update`, with a separate Copilot home folder (`COPILOT_HOME`) |
| Verify script | Windows: 11 passed with `--run-agent`, and 5 passed and 1 skipped without it. Linux: 14 passed with `--run-agent`, and 8 passed and 1 skipped without it. With a stand-in for Copilot that ran the command without a sandbox, the four sandbox checks failed; with the practice folder inside a Git repository, the repository check failed; with a stand-in that refused the tool call, the first Copilot check failed |
| Without `--allow-all-paths` | One run on Linux with 1.0.129: Copilot refused the tool call (`"code":"denied"`), and no file was created |
| AI credits | One premium request per run. With `--run-agent`, 8.61 AI credits on Windows, with a configuration that loads many skills and MCP servers, and 1.66 on Linux, with a fresh configuration. Other runs: 8.65 (Windows, 1.0.130-0), 3.57 and 1.67 (Linux) |
| Where | On the PC used for this guide. Not in CI: the lab needs a Copilot sign-in and uses AI credits |
| Not verified | Step 6: this guide did not use the interactive screens, apart from seeing the folder-trust and certificate questions once with 1.0.130-0. Step 7: the Copilot app and VS Code. Windows 25H2 and 26H1, Windows on ARM64, macOS |
