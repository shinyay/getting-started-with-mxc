# L100-01 Run MXC without code

English | [日本語](README.ja.md)

> **Level:** L100 · **Time:** about 30 minutes · **Runs on:** Windows · **Based on:** MXC v1.3.0

## Goal

Run commands in a Windows ProcessContainer with the MXC executor `wxc-exec.exe` and a JSON request file, without writing code. You check that the host supports MXC, run commands that the policy allows and denies, look inside a run, and read the error that MXC returns for a request it refuses.

## Audience and perspective

For everyone who is new to MXC. You type commands in PowerShell and need no programming. The lab shows deny by default in practice: the command can use only what the request grants, and everything else fails ([02 Core concepts](../../docs/en/02-core-concepts.md)).

## Prerequisites

- Windows 11 with a build that supports ProcessContainer; [05 Setup](../../docs/en/05-setup.md#windows) lists the minimum builds.
- `wxc-exec.exe` from the MXC v1.3.0 release, with its folder on `PATH`, as in [05 Setup, step 3](../../docs/en/05-setup.md#step-3-get-the-executors).
- PowerShell: Windows PowerShell 5.1 or PowerShell 7.
- This lab's folder. Clone this repository, or download the two files in [`configs/`](configs/).
- No administrator rights.
- Optional: Node.js 22 or later, to run the verify script.

Open PowerShell in this lab's folder, `workshops/L100-01-run-with-wxc-exec`. The commands below use paths relative to it.

## Steps

### 1. Check the host

```powershell
wxc-exec.exe --probe
```

`--probe` checks native ProcessContainer support and prints JSON without starting a workload ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L170-L171)). The output begins like this:

```text
{
  "tier": "base-container",
  "needsDaclAugmentation": false,
  "warnings": [],
```

`"tier": "base-container"` means that this host runs ProcessContainer natively, and an empty `warnings` list means that MXC found no problem. [05 Setup](../../docs/en/05-setup.md#ask-the-executor) explains the other fields. If PowerShell says that `wxc-exec.exe` is not recognized, its folder is not on `PATH`.

### 2. Create the lab folder

The request grants access to two folders under `C:\mxc-lab`. Create them, with a file to read and a file that the request does not grant:

```powershell
New-Item -ItemType Directory -Force C:\mxc-lab\input, C:\mxc-lab\output | Out-Null
Set-Content C:\mxc-lab\input\hello.txt 'hello from the input folder'
Set-Content C:\mxc-lab\secret.txt 'top secret'
```

### 3. Read the request

This is [`configs/policy.json`](configs/policy.json):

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
  "network": {
    "egress": { "default": "deny" }
  }
}
```

| Field | What it says |
|---|---|
| `version` | The contract version. `1.0.0` is the stable contract ([02 Contracts and schemas](../../docs/en/architecture/02-contracts-and-schemas.md)) |
| `containment` | The backend. `processcontainer` is the default on Windows |
| `process.commandLine` | The command to run. It is required ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L52-L54)) |
| `process.cwd` | The working directory of the command |
| `process.timeout` | How long the command may run, in milliseconds; `0` means no limit ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L54)) |
| `filesystem.readonlyPaths` | Folders that the command can read but not write |
| `filesystem.readwritePaths` | Folders that the command can read and write ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L547-L551)) |
| `network.egress.default` | `deny`: the command cannot open outbound connections |

Everything that the request does not grant is denied: other files, other folders, and the network. ProcessContainer needs fully qualified paths such as `C:\mxc-lab\input` and does not resolve them against `process.cwd` ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L579-L585)). Step 8 shows what happens otherwise.

### 4. Ask whether this host can enforce the request

```powershell
wxc-exec.exe --probe configs\policy.json
$LASTEXITCODE
```

With a request file, `--probe` also loads the request and checks whether ProcessContainer can enforce it. It prints the same JSON, and exits with 0 when it can and 1 when it cannot ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1003-L1046)). Here `$LASTEXITCODE` is `0`.

### 5. Run the request

```powershell
wxc-exec.exe configs\policy.json
$LASTEXITCODE
```

```text
hello from the input folder
0
```

The command read a file in the read-only folder. When the command runs, `wxc-exec.exe` exits with the command's own exit code ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1642-L1648)).

### 6. Try what is allowed and what is denied

A command after `--` replaces `process.commandLine`, so you can try other commands with the same policy ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L229-L236)). `wxc-exec.exe` joins the arguments with spaces and quotes those that contain spaces ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L436-L446)). Run these one at a time, and look at `$LASTEXITCODE` after each:

```powershell
wxc-exec.exe configs\policy.json -- cmd.exe /c "echo done> C:\mxc-lab\output\result.txt"
Get-Content C:\mxc-lab\output\result.txt
wxc-exec.exe configs\policy.json -- cmd.exe /c "echo changed> C:\mxc-lab\input\hello.txt"
wxc-exec.exe configs\policy.json -- cmd.exe /c type C:\mxc-lab\secret.txt
wxc-exec.exe configs\policy.json -- cmd.exe /c type C:\mxc-lab\input\nothing.txt
```

| Command | The policy says | Output | Exit code |
|---|---|---|---|
| Write `output\result.txt` | Read-write folder | (none; `Get-Content` then shows `done`) | 0 |
| Write `input\hello.txt` | Read-only folder | `Access is denied.` | 1 |
| Read `C:\mxc-lab\secret.txt` | Not granted | `Access is denied.` | 1 |
| Read `input\nothing.txt` | Read-only folder, but the file does not exist | `The system cannot find the file specified.` | 1 |

The last command is a contrast. A denial says `Access is denied.`, and a missing file says `The system cannot find the file specified.`, but both exit with 1. When you test a policy, check the reason, not only the exit code. `C:\mxc-lab\input\hello.txt` still says `hello from the input folder`.

Windows prints these two messages in its display language. On a Japanese Windows, for example, they read 「アクセスが拒否されました。」 and 「指定されたファイルが見つかりません。」.

Now the network. Run each download on the host first, then inside the container:

```powershell
curl.exe -sS -m 8 https://example.com -o NUL
wxc-exec.exe configs\policy.json -- curl.exe -sS -m 8 https://example.com -o NUL
curl.exe -sS -m 8 https://1.1.1.1 -o NUL
wxc-exec.exe configs\policy.json -- curl.exe -sS -m 8 https://1.1.1.1 -o NUL
```

| Download | On the host | In the container |
|---|---|---|
| By host name, `example.com` | Exit code 0 | `curl: (6) Could not resolve host: example.com`, exit code 6 |
| By IP address, `1.1.1.1` | Exit code 0 | `curl: (7) Failed to connect to 1.1.1.1:443 after 5 ms: Could not connect to server`, exit code 7 |

The same commands work on the host, so the container's policy is the reason they fail. In curl's numbering, 6 means that the host name could not be resolved and 7 that the connection failed ([libcurl error codes](https://curl.se/libcurl/c/libcurl-errors.html)). The time in the message varies.

### 7. Look inside a run

```powershell
wxc-exec.exe --debug configs\policy.json
```

```text
SECTION: Request simplified
Script code length: 42
Working directory: C:\mxc-lab\output
Script timeout: 30000
Container name: (assigned by the backend)
▶ SECTION: Backend runner 'BaseContainer'
▶ SECTION: Build sandbox spec
process security environment spec built (PSEC 1.0, 152 bytes)
▶ SECTION: Load API
▶ SECTION: Launch process
working directory: C:\mxc-lab\output (from process.cwd)
STDIO mode: passthrough (forwarding parent handles to child)
launching: cmd.exe /c type C:\mxc-lab\input\hello.txt
identity: <process-security-environment>
process security environment created (processmodel.dll)
process created (PID: 11560)
hello from the input folder
Runner completed in 350ms
Exit code: 0 (0x00000000)
```

For a one-shot run, `--debug` writes these notes to stdout ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L383-L393)). They show the path of every request: MXC turns the policy into a process security environment (PSEC), creates it, and starts the command inside it. [04 ProcessContainer](../../docs/en/architecture/04-processcontainer.md) explains each step. The PID and the time differ on every run.

### 8. See a request that MXC refuses

[`configs/relative-path.json`](configs/relative-path.json) is the same request with one change: `"readonlyPaths": ["mxc-lab\\input"]`. The schema accepts any string there, so the file is a valid request; MXC refuses it before it starts anything.

```powershell
wxc-exec.exe --probe configs\relative-path.json
$LASTEXITCODE
```

The probe JSON now ends with an `error` field, and the exit code is `1`:

```text
  "error": "filesystem.readonlyPaths contains an invalid path \"mxc-lab\\input\": expected a fully qualified Windows filesystem path; ProcessContainer does not resolve policy paths against process.cwd"
}
1
```

Run it:

```powershell
wxc-exec.exe configs\relative-path.json
$LASTEXITCODE
```

```text
WARNING: filesystem path 'mxc-lab\input' (in 'readonlyPaths') does not exist on the host; the backend may fail at mount time
SECTION: Request simplified
Script code length: 42
Working directory: C:\mxc-lab\output
Script timeout: 30000
Container name: (assigned by the backend)
{"error":{"code":"policy_validation","message":"filesystem.readonlyPaths contains an invalid path \"mxc-lab\\input\": expected a fully qualified Windows filesystem path; ProcessContainer does not resolve policy paths against process.cwd"}}
1
```

All of this goes to stderr. The last line is the error envelope: one JSON object with a `code` and a `message` ([12 Diagnostics and telemetry](../../docs/en/architecture/12-diagnostics-and-telemetry.md#the-error-envelope)). Every error that the caller can fix by changing the request exits with 1, and errors of the host or the runtime exit with -1 ([mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L52-L73)). Because a command can also exit with 1, as in step 6, look for the `{"error":…}` line to tell a refused request from a failed command. The lines before it are notes that `wxc-exec.exe` prints when it refuses a request before starting it.

## Expected output

| Step | What you run | Expected output | Exit code |
|---|---|---|---|
| 1 | `--probe` | JSON with `"tier": "base-container"` and `"warnings": []` | 0 |
| 4 | `--probe configs\policy.json` | The same JSON | 0 |
| 5 | `configs\policy.json` | `hello from the input folder` | 0 |
| 6 | Write `output\result.txt` | (none); the file contains `done` | 0 |
| 6 | Write `input\hello.txt` | `Access is denied.` | 1 |
| 6 | Read `secret.txt` | `Access is denied.` | 1 |
| 6 | Read `input\nothing.txt` | `The system cannot find the file specified.` | 1 |
| 6 | Download by host name | `curl: (6) Could not resolve host: example.com` | 6 |
| 6 | Download by IP address | `curl: (7) Failed to connect to 1.1.1.1:443 …` | 7 |
| 7 | `--debug configs\policy.json` | The sections, then `hello from the input folder` | 0 |
| 8 | `--probe configs\relative-path.json` | The JSON with an `error` field | 1 |
| 8 | `configs\relative-path.json` | `{"error":{"code":"policy_validation",…}}` on stderr | 1 |

## Checkpoints

- Allowed: reading `input\hello.txt` (read-only grant) and writing `output\result.txt` (read-write grant) succeed.
- Denied: writing `input\hello.txt` and reading `secret.txt` fail with `Access is denied.`, not with `The system cannot find the file specified.`, and `hello.txt` keeps its text.
- Denied: both downloads fail in the container and succeed on the host.
- Refused: `relative-path.json` fails before anything starts, with `policy_validation` and exit code 1.

### Check them automatically

[`verify.mjs`](verify.mjs) repeats steps 1 to 8 and checks each result, including the reason for each denial:

```powershell
node verify.mjs
```

It uses `C:\mxc-lab`, and removes the folder at the end if it did not exist before; add `--keep` to keep it. If `wxc-exec.exe` is not on `PATH`, set `MXC_EXECUTOR` to its full path first. The output on the PC used for this guide:

```text
L100-01 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, wxc-exec 1.3.0+6ed7dd96
PASS  --probe reports native ProcessContainer support — tier base-container, 0 warning(s)
PASS  --probe with policy.json: this host can enforce the request — exit 0
PASS  Allowed: read the input file (read-only grant) — exit 0: hello from the input folder
PASS  Allowed: write to the output folder (read-write grant) — exit 0; result.txt contains "done"
PASS  Denied: write to the input folder (read-only) — exit 1: Access is denied.; hello.txt is unchanged
PASS  Denied: read a file outside the grants — exit 1: Access is denied.
PASS  Contrast: a missing file fails with a different message — exit 1: The system cannot find the file specified.
PASS  Denied: download by host name (outbound traffic denied) — exit 6: curl: (6) Could not resolve host: example.com; on the host: exit 0
PASS  Denied: download by IP address (outbound traffic denied) — exit 7: curl: (7) Failed to connect to 1.1.1.1:443 after 5 ms: Could not connect to server; on the host: exit 0
PASS  --debug shows the steps of a run — exit 0; sections up to "Launch process", then the output
PASS  --probe with relative-path.json: exit 1 and an "error" field — exit 1, "expected a fully qualified Windows filesystem path"
PASS  Refused: relative-path.json fails with policy_validation before launch — exit 1, {"error":{"code":"policy_validation",…}} on stderr

12 passed, 0 failed, 0 skipped
```

When the host itself cannot reach `example.com` or `1.1.1.1`, the script skips that download instead of failing. It compares the Windows messages in the display language of your PC, which it reads from Windows itself. If it cannot read the code page that contained commands write in, it checks the exit codes and the files only, and says so on those lines.

## Clean up

```powershell
Remove-Item -Recurse -Force C:\mxc-lab
```

## What you learned

- A request is a JSON file: a command, and the folders and network access that it may use. Everything else is denied.
- `--probe` checks the host, and with a request file, whether the host can enforce that request.
- A command after `--` replaces the command in the request.
- A denial and a missing file can have the same exit code; check the reason.
- `--debug` shows how MXC runs a request.
- MXC refuses a request that it cannot enforce before starting anything, with an `{"error":…}` line on stderr and exit code 1.

## Next lab

- [L100-02](../L100-02-copilot-local-sandbox/README.md): the same protection inside GitHub Copilot.
- [L100-03](../L100-03-sdk-quickstart/README.md): the same steps from code, in TypeScript, C# and Rust.
- [L200-01](../L200-01-filesystem-policy/README.md): every part of a file policy.

## Verification record

| Item | Value |
|---|---|
| Date | 2026-12-23 |
| OS | Windows 11 Enterprise 26H2, build 26300.10191, x64 |
| MXC | v1.3.0: `wxc-exec.exe` 1.3.0+6ed7dd96 from the release zip |
| Shells | PowerShell 7.6.11 and Windows PowerShell 5.1 |
| Verify script | Node.js 22.24.0 and 24.24.0: 12 passed. With `input` changed to read-write, the write check failed; with the grants and the egress rule loosened, the checks for `secret.txt` and both downloads failed |
| Where | On the PC used for this guide. Not in CI |
| Not verified | Windows on ARM64, other Windows 11 builds, and a Windows whose display language is not English. The Japanese messages in step 6 come from the Japanese language resources on this PC (read with `FormatMessage`), not from a Japanese Windows |
