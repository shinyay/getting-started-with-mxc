# L400-07 Windows Sandbox, an experimental backend

English | [日本語](README.ja.md)

> **Level:** L400 · **Time:** about 60 minutes, including two steps that start a VM, of a few minutes each · **Runs on:** Windows 11 Pro, Enterprise or Education with the optional feature Windows Sandbox; tested on x64 · **Based on:** MXC v1.3.0 (`6ed7dd9`)

## Goal

Windows Sandbox is part of Windows. It "offers a lightweight, isolated desktop environment for safely running applications", and "The sandbox is temporary; closing it deletes all software, files, and state. Each launch provides a fresh instance." ([Windows Sandbox](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/)). It needs no second copy of Windows: "Rather than requiring a separate copy of Windows to boot the sandbox, Dynamic Base Image technology uses the copy of Windows already installed on the host." ([Windows Sandbox architecture](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-architecture)).

MXC v1.3.0 can run a workload in it: "The Windows Sandbox backend provides VM-level isolation using Windows Sandbox. It is experimental and requires `--experimental`." ([windows-sandbox.md L7-L9](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L7-L9)). The backend has two modes ([windows-sandbox.md L11-L18](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L11-L18)):

- **Create-and-run**, which this lab calls a one-shot run: each call of `wxc-exec` launches a new VM, runs one command in it, and tears the VM down.
- **Lifecycle**: `provision`, `start`, as many `exec` requests as you need, `stop` and `deprovision` share one VM, which a daemon on the host keeps running between the calls.

Five rules set this backend apart from ProcessContainer, and the lab shows each of them:

1. **It is experimental.** Every call needs `--experimental`, and the requests use the contract `1.1.0-alpha`, which "includes experimental features and may change without notice" ([schema.md L8-L10](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L8-L10)).
2. **Folders, at the same path.** The guest sees only the host folders that the request maps, read-only or read-write, at the same path as on the host ([windows-sandbox.md L155-L156](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L155-L156)). Files, nested folders and denied paths inside a mapped folder are refused.
3. **No network section.** A request with a `network` section is refused, even an empty or deny-only one ([windows-sandbox.md L159](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L159)).
4. **One VM at a time.** MXC takes a named mutex before it starts a VM, and it leaves alone a sandbox that it cannot prove it started ([windows-sandbox.md L91-L94](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L91-L94)).
5. **Disposable or kept.** A one-shot run gets a new VM each time. A lifecycle sandbox keeps its VM, with its disk, from `start` to `stop`.

```mermaid
flowchart TB
    subgraph P1["Part 1: No VM, the slot is held"]
        direction LR
        S1["1. Check the PC and set up"] --> S2["2. The request and the probe"] --> S3["3. What MXC refuses"] --> S4["4. Accepted, then busy"]
    end
    subgraph P2["Part 2: A disposable VM"]
        direction LR
        S5["5. A one-shot run of the probe"]
    end
    subgraph P3["Part 3: A kept VM"]
        direction LR
        S6["6. The lifecycle, phase by phase"]
    end
    subgraph P4["Part 4: Read, not run"]
        direction LR
        S7["7. Teardown and recovery"]
    end
    P1 --> P2 --> P3 --> P4
```

Steps 1 to 4 start no VM. A helper holds the mutex, so a request that MXC accepts fails as busy after 5 or 20 seconds instead of starting a VM. You see every check that MXC makes before it starts a VM, in about a minute. Steps 5 and 6 start one VM each. Step 7 reads the code for the cases that this guide did not run.

## Audience and perspective

For experts and agent developers who need a stronger boundary than a process container: a workload that runs in its own copy of Windows and leaves nothing behind. Do [L100-01](../L100-01-run-with-wxc-exec/README.md) first for `wxc-exec` and request files, [L200-05](../L200-05-pre-run-checks/README.md) for the checks before a run, and [L300-02](../L300-02-isolation-session/README.md) or [L300-03](../L300-03-wslc/README.md) for the lifecycle phases. [L400-04](../L400-04-dev-json-api/README.md) explains the development contract and the opt-in to experimental backends, and [09 Experimental backends](../../docs/en/architecture/09-experimental-backends.md#windows-sandbox) describes this backend.

The lab answers these questions. What does MXC check before it starts a VM, and which requests does it refuse? What does a workload in the sandbox see of the host: which folders, which variables, which network? How does MXC keep to one VM, and what happens when another sandbox runs? What does a lifecycle sandbox keep between two `exec` requests? What must a program that starts `wxc-exec` do, so that no VM is left behind?

## Prerequisites

- A PC that can run Windows Sandbox. Microsoft Learn lists the editions Windows Pro, Enterprise, Pro Education/SE and Education, not Home ([Windows Sandbox](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/)), and "Arm64 (for Windows 11, version 22H2 and later) or AMD64 architecture", virtualization enabled in the BIOS, at least 4 GB of RAM (8 GB recommended), 1 GB of free disk and two CPU cores (four with hyper-threading recommended) ([Install Windows Sandbox](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-install)). This guide tested Windows 11 Enterprise on x64.
- Windows Sandbox enabled. This changes the PC, needs an administrator and a restart, and the lab does not do it for you. In **Turn Windows Features on or off**, select **Windows Sandbox**, or run this in PowerShell as Administrator ([Install Windows Sandbox](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-install)):

  ```powershell
  Enable-WindowsOptionalFeature -FeatureName "Containers-DisposableClientVM" -All -Online
  ```

  To check it without administrator rights ([windows-sandbox.md L195](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L195)):

  ```powershell
  Test-Path "$env:WINDIR\System32\WindowsSandbox.exe"
  ```

  MXC looks for the same file ([availability.rs L14-L18](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/availability.rs#L14-L18)).

- `wxc-exec.exe` and its two programs for this backend, `wxc-windows-sandbox-daemon.exe` and `wxc-windows-sandbox-guest.exe`, in one folder. The release zip, unpacked as in [05 Setting up MXC](../../docs/en/05-setup.md#step-3-get-the-executors), has the three files in `x64` and in `arm64`. The TypeScript SDK's `bin\x64` folder has them too, and in v1.3.0 they had the same SHA-256 digests as in the zip (checked on 2026-12-25). The lab's scripts use `MXC_EXECUTOR` if you set it to the full path of `wxc-exec.exe`, and otherwise the first `wxc-exec.exe` on `PATH`.
- **The guest can read the folder of `wxc-exec.exe`.** MXC maps that folder into the guest, read-only, as `C:\Sandbox-Guest`, because the guest agent runs from it ([windows-sandbox-reference.md L129-L134](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L129-L134), [vm.rs L84-L90](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/vm.rs#L84-L90), [one_shot.rs L54](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L54)). A workload can read every file there. Keep only MXC's files in that folder, not notes, keys or other files of yours. `node lab.mjs check` in step 1 shows what the guest sees.
- **No other Windows Sandbox running.** Windows runs one sandbox at a time. Before a one-shot run starts a VM, MXC looks for processes whose names start with `WindowsSandbox`, whoever started them, and refuses to start while one runs that it cannot prove it started ([teardown.rs L22](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/teardown.rs#L22), [L118-L158](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/teardown.rs#L118-L158), [L526-L532](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/teardown.rs#L526-L532)). Other tools on your PC may use Windows Sandbox. Check before each step that starts a VM ([windows-sandbox-reference.md L304](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L304)):

  ```powershell
  Get-Process | Where-Object { $_.ProcessName -like "WindowsSandbox*" }
  ```

  It prints nothing when no sandbox runs. Close only a sandbox that you started. Never close another tool's sandbox to make room for MXC.

- Node.js 22 or later for the lab's scripts, and PowerShell 7 or Windows PowerShell 5.1. The steps were tested in both shells.

You need no administrator rights for the lab itself. Run the commands in PowerShell, in this lab's folder in the repository, `workshops/L400-07-windows-sandbox`. Step 1 creates another folder, `C:\mxc-lab-wsb`, which this guide calls the lab folder.

## Steps

### Step 1: Check the PC and set up the lab folder

```powershell
node lab.mjs check
```

On the PC used for this guide, with `wxc-exec.exe` from the release zip:

```text
Windows Sandbox installed: yes
Windows Sandbox running: no
wxc-exec: C:\Users\<user>\mxc\v1.3.0\x64\wxc-exec.exe (1.3.0+6ed7dd96)
  wxc-windows-sandbox-daemon.exe: present
  wxc-windows-sandbox-guest.exe: present
  the guest sees this folder, read-only, as C:\Sandbox-Guest: 15 entries (aci-edge-sandboxes, dotnet, libmxc_ffi.so, lxc-exec, mxc-diagnostic-console.exe, mxc-wslc-gateway.tar, mxc_ffi.dll, unix-test-proxy, …)
Lab folder: C:\mxc-lab-wsb does not exist; run node lab.mjs setup
```

- `installed` checks the file that MXC checks.
- `running` lists the processes whose names start with `WindowsSandbox`, and `wsb.exe`, the command-line tool of Windows Sandbox. If one runs, wait until it ends, as in the prerequisites.
- `wxc-exec` is the executor that the lab uses, with the version of the file. The two lines below it check its two programs.
- The last of these lines lists the folder that the guest sees as `C:\Sandbox-Guest`. Here it holds the 15 entries of the release zip's `x64` folder.

Then create the lab folder:

```powershell
node lab.mjs setup
```

```text
Created C:\mxc-lab-wsb: inputs\hello.txt, inputs\probe.cmd, secret\token.txt and an empty out folder.
```

| Host folder | Contents | In the requests |
|---|---|---|
| `C:\mxc-lab-wsb\inputs` | `hello.txt` with the line `hello from the host`, and the probe `probe.cmd` | Read-only |
| `C:\mxc-lab-wsb\out` | Empty. The probe writes `result.txt` here | Read-write |
| `C:\mxc-lab-wsb\secret` | `token.txt` with the line `lab-token-that-stays-on-the-host` | Not mapped |

The backend maps a folder at the same path in the guest, so a path in a request means the same folder on both sides. A fixed folder at the root of `C:` keeps the requests the same on every PC.

### Step 2: Read the request and the probe

[`configs/run.json`](configs/run.json) runs the probe:

```json
{
  "version": "1.1.0-alpha",
  "containment": "windows_sandbox",
  "filesystem": {
    "readonlyPaths": [
      "C:\\mxc-lab-wsb\\inputs"
    ],
    "readwritePaths": [
      "C:\\mxc-lab-wsb\\out"
    ]
  },
  "process": {
    "commandLine": "C:\\mxc-lab-wsb\\inputs\\probe.cmd",
    "cwd": "C:\\mxc-lab-wsb\\out",
    "timeout": 180000,
    "env": [
      "MXC_LAB=set-by-the-request"
    ]
  }
}
```

- `containment` selects the backend. `version` is `1.1.0-alpha`, the contract that has the experimental backends ([L400-04](../L400-04-dev-json-api/README.md)).
- `readonlyPaths` and `readwritePaths` map existing folders at the same path ([windows-sandbox.md L155-L156](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L155-L156)).
- There is no `network` section. Step 3 shows why.
- The guest runs `process.commandLine` with `cmd.exe /C` ([windows-sandbox.md L114](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L114)), in `process.cwd`.
- `process.env` sets `MXC_LAB`. Step 5 shows whether it arrives.

[`files/inputs/probe.cmd`](files/inputs/probe.cmd) prints one line for each question, starting with a label that the verify script reads:

| Label | What the probe does |
|---|---|
| `user` | Prints `%USERNAME%` |
| `computer` | Prints the output of `hostname` |
| `windows` | Prints the output of `ver` |
| `cwd` | Prints the working folder |
| `env MXC_LAB` | Prints the variable from the request, in brackets |
| `lab folder` | Lists `C:\mxc-lab-wsb`, one line for each entry |
| `read inputs\hello.txt` | Prints the file |
| `write out\result.txt` | Writes `written in the sandbox` to the read-write folder, and prints `ok` or `failed` |
| `write inputs\hello.txt` | Tries to change the read-only file, and prints `ok` or `denied` |
| `secret folder` | Prints whether `C:\mxc-lab-wsb\secret` exists: `present` or `absent` |
| `guest agent in C:\Sandbox-Guest` | Prints whether the guest agent is there: `present` or `absent` |
| `download https://example.com` and `download http://1.1.1.1` | Runs `curl.exe` with a 10-second limit, and prints its exit code |

### Step 3: See what MXC refuses before it starts a VM

Hold the host's Windows Sandbox slot, so that no command in steps 3 and 4 can start a VM. In a second PowerShell window, in the lab's folder:

```powershell
node lab.mjs hold-slot
```

```text
Holding Local\wxc-wsb-vm: MXC runs that would start a Windows Sandbox VM now fail Busy. Press Enter to release it.
```

Keep it open until the end of step 4. `Local\wxc-wsb-vm` is the mutex that one-shot runs and lifecycle daemons take before they start a VM ([windows-sandbox-reference.md L242-L243](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L242-L243), [os.rs L21](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/control_plane/os.rs#L21)). The helper holds it in a PowerShell process. If that process ends without releasing it, Windows marks the mutex as abandoned, and the next MXC run takes it over ([os.rs L322-L326](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/control_plane/os.rs#L322-L326)), so the slot cannot stay blocked by mistake. Only MXC uses the mutex: the helper stops MXC runs, not a Windows Sandbox started in another way.

In the first window, run the request without `--experimental`:

```powershell
wxc-exec.exe configs\run.json
```

```text
SECTION: Request simplified
Script code length: 31
Working directory: C:\mxc-lab-wsb\out
Script timeout: 180000
Container name: (assigned by the backend)
{"error":{"code":"backend_unavailable","message":"the 'windows_sandbox' backend is experimental; enable experimental features to use it"}}
```

The exit code is -1. The engine refuses an experimental backend without the opt-in ([experimental.rs L19-L33](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/experimental.rs#L19-L33)). From here on, every command passes `--experimental`.

A probe with the request does not help either:

```powershell
wxc-exec.exe --experimental --probe configs\run.json
```

```text
{"error":{"code":"unsupported_containment","message":"request-aware probe supports only ProcessContainer containment; got windows_sandbox"}}
```

The exit code is 1 ([request_probe.rs L34-L42](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/request_probe.rs#L34-L42)), and `wxc-exec --probe` without a request reports ProcessContainer only. The SDKs do report this backend. On the PC used for this guide, `getAvailableBackends()` of the TypeScript SDK listed `windows_sandbox`, because the engine adds it when `WindowsSandbox.exe` exists ([probe.rs L342-L346](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/probe.rs#L342-L346)).

A network section, even one that only denies:

```powershell
wxc-exec.exe --experimental configs\refuse-network.json
```

```text

{"error":{"code":"policy_validation","message":"network.egress.default is not supported by the selected backend"}}
```

The exit code is 1. MXC checks the network section before anything starts ([one_shot.rs L131-L134](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L131-L134)), and this backend rejects "`network.egress` or `network.ingress` supplied (even empty or deny-only)" ([windows-sandbox.md L159](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L159)). Step 5 shows what the workload's network is like without one.

Now a file instead of a folder:

```powershell
wxc-exec.exe --experimental configs\refuse-file.json
```

```text
The request's policy cannot be enforced by the Windows Sandbox backend.
{"error":{"code":"policy_validation","extended_error":"mapped path \"C:\\\\mxc-lab-wsb\\\\inputs\\\\hello.txt\" is a file; Windows Sandbox can only map directories. Map its parent directory instead.","message":"The request's policy cannot be enforced by the Windows Sandbox backend."}}
```

The exit code is 1. `message` is the same for every request that the backend cannot enforce ([error.rs L53-L56](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/error.rs#L53-L56)), and `extended_error` says what is wrong. Run the other four:

```powershell
foreach ($name in 'refuse-nested', 'refuse-missing', 'refuse-denied-inside', 'refuse-both') { wxc-exec.exe --experimental "configs\$name.json" }
```

Each prints the same first line and exits with 1. The table shows `extended_error` as it reads after JSON decoding. MXC writes the paths as Rust strings, with doubled backslashes:

| Request | Asks for | `extended_error` | Code |
|---|---|---|---|
| `refuse-file.json` | The file `inputs\hello.txt`, read-only | `mapped path "C:\\mxc-lab-wsb\\inputs\\hello.txt" is a file; Windows Sandbox can only map directories. Map its parent directory instead.` | [policy.rs L119-L123](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/policy.rs#L119-L123) |
| `refuse-nested.json` | `C:\mxc-lab-wsb` read-only, and its `out` folder read-write | `mapped path "C:\\mxc-lab-wsb" overlaps another mapped path "C:\\mxc-lab-wsb\\out"; Windows Sandbox rejects nested mapped folders` | [policy.rs L138-L146](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/policy.rs#L138-L146) |
| `refuse-missing.json` | A folder that does not exist | `mapped path "C:\\mxc-lab-wsb\\missing" does not exist or is inaccessible (Windows Sandbox cannot map a missing host folder): The system cannot find the file specified. (os error 2)` | [policy.rs L110-L115](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/policy.rs#L110-L115) |
| `refuse-denied-inside.json` | `out` read-write, and `out\private` denied | `denied path "C:\\mxc-lab-wsb\\out\\private" lies inside mapped share "C:\\mxc-lab-wsb\\out"; the Windows Sandbox backend cannot carve a denied subtree out of a mapped folder` | [policy.rs L185-L191](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/policy.rs#L185-L191) |
| `refuse-both.json` | `C:\mxc-lab-wsb\out` read-write, and `C:\MXC-LAB-WSB\OUT` read-only | `path "C:\\mxc-lab-wsb\\out" is listed as both read-write and read-only` | [policy.rs L128-L134](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/policy.rs#L128-L134) |

The end of the third message comes from Windows, in the display language of the PC. `refuse-both.json` writes the second path in capitals: the backend compares the folders, not the strings, and refuses. Step 4 shows what happens when both lists hold the same string.

A dry run does not check the folders:

```powershell
wxc-exec.exe --experimental --dry-run configs\refuse-file.json
```

```text
SECTION: Request simplified
Script code length: 31
Working directory: C:\mxc-lab-wsb\out
Script timeout: 180000
Container name: (assigned by the backend)
Runner completed in 0ms
Dry run completed. Result: validation passed
```

The exit code is 0. A dry run stops after the checks that every request gets ([script_runner.rs L86-L102](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L86-L102)), and the backend checks the folders later, when a one-shot run plans its VM ([one_shot.rs L51-L62](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L51-L62)). The network check is among the first checks: `--dry-run configs\refuse-network.json` prints `Dry run completed. Result: validation failed: network.egress.default is not supported by the selected backend` and exits with 1. So a dry run that passes does not mean that the backend accepts your folders.

### Step 4: See what MXC accepts, and then finds busy

With the slot still held, a request that MXC accepts waits 5 seconds for the slot, then fails without a VM ([one_shot.rs L28](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L28), [L58-L62](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L58-L62)):

```powershell
wxc-exec.exe --experimental configs\accept-denied-outside.json
```

```text
Windows Sandbox is already running and was not started by a disposable MXC run. Refusing to start a one-shot sandbox (the host allows only one running instance). Close the existing sandbox and retry.
{"error":{"code":"backend_error","extended_error":"another Windows Sandbox VM owner holds the host slot: timed out acquiring named mutex \"Local\\\\wxc-wsb-vm\" after 5s","message":"Windows Sandbox is already running and was not started by a disposable MXC run. Refusing to start a one-shot sandbox (the host allows only one running instance). Close the existing sandbox and retry."}}
```

The exit code is -1. This busy answer means that the request passed every check: without the helper, MXC would have started a VM. The message is the same whoever holds the slot ([error.rs L38-L44](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/error.rs#L38-L44)). Here no sandbox runs at all, and `extended_error` names the mutex.

`accept-denied-outside.json` denies `C:\mxc-lab-wsb\secret`, which is outside every mapped folder. The backend accepts it, and it changes nothing: "A denied path outside all shares is already inaccessible because Windows Sandbox shares nothing by default." ([windows-sandbox-reference.md L226-L227](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L226-L227), [policy.rs L157-L161](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/policy.rs#L157-L161)).

The same string in both lists, with `--debug`:

```powershell
wxc-exec.exe --experimental --debug configs\accept-duplicate.json
```

The first line of the output, before the busy answer:

```text
Filesystem path 'C:\mxc-lab-wsb\out' appears in 'readwritePaths' and 'readonlyPaths'; applying most-restrictive intent (readonly)
```

The request parser makes the folder read-only before the backend sees the request ([config_parser.rs L1166-L1172](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1166-L1172)), and only `--debug` says so. The backend's docs say that "conflicting read-only/read-write entries are rejected" ([windows-sandbox.md L163-L164](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L163-L164)). That holds only when the two strings differ, as in `refuse-both.json`. A request that asks for read-write access can thus get read-only access without an error.

A relative path, run from two folders:

```powershell
$lab = (Get-Location).Path
Push-Location C:\mxc-lab-wsb
wxc-exec.exe --experimental "$lab\configs\accept-relative.json"
Pop-Location
wxc-exec.exe --experimental configs\accept-relative.json
```

From `C:\mxc-lab-wsb`, where `inputs` exists, the request is accepted and finds the slot busy. From the lab's folder, it is refused:

```text
The request's policy cannot be enforced by the Windows Sandbox backend.
{"error":{"code":"policy_validation","extended_error":"mapped path \"inputs\" does not exist or is inaccessible (Windows Sandbox cannot map a missing host folder): The system cannot find the file specified. (os error 2)","message":"The request's policy cannot be enforced by the Windows Sandbox backend."}}
```

The docs say "Mapped paths must be absolute existing directories" ([windows-sandbox.md L163](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L163)), but v1.3.0 resolves a relative path from the current folder and maps the full path ([policy.rs L110-L115](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/policy.rs#L110-L115)). Write absolute paths.

Then the lifecycle phases, with the slot still held. [`configs/session.provision.json`](configs/session.provision.json) maps the same two folders as `run.json`:

```powershell
$id = (wxc-exec.exe --experimental --operation provision configs\session.provision.json | ConvertFrom-Json).result.sandboxId
$id
wxc-exec.exe --experimental --operation exec --container-id $id configs\probe.exec.json
wxc-exec.exe --experimental --operation exec --container-id $id configs\network.exec.json
wxc-exec.exe --experimental --operation start --container-id $id configs\session.start.json
wxc-exec.exe --experimental --operation stop --container-id $id configs\session.stop.json
wxc-exec.exe --experimental --operation deprovision --container-id $id configs\session.deprovision.json
```

| Command | Output | Exit code |
|---|---|---|
| `provision` | `wsb:d663280d`, the sandbox ID. Yours differs | 0 |
| `exec` before `start` | An empty line, then `{"error":{"code":"not_started","message":"sandbox wsb:d663280d is not started"}}` | 1 |
| `exec` with a network section | An empty line, then `{"error":{"code":"policy_validation","message":"Windows Sandbox filesystem/network policy is fixed at provision; it cannot be supplied or changed on a later phase"}}` | 1 |
| `start` | `{"error":{"code":"backend_unavailable","message":"another Windows Sandbox VM is active on this host; only one is supported. The daemon could not acquire the VM slot; retry once the other run finishes."}}`, after about 21 seconds | -1 |
| `stop` | `{"error":{"code":"already_stopped","message":"sandbox wsb:d663280d is not started"}}` | 1 |
| `deprovision` | `{"result":{}}` | 0 |

- `provision` writes a record with the folders, and "does not launch a VM" ([windows-sandbox-reference.md L159-L161](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L159-L161)).
- `exec` needs a started sandbox ([state_aware.rs L791-L793](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L791-L793)).
- "Filesystem policy is accepted only during `provision` and is immutable afterward. Later phases reject filesystem policy." ([windows-sandbox.md L168-L169](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L168-L169)). A network section in a later phase gets the same answer ([state_aware.rs L230-L239](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L230-L239)).
- `start` launches the daemon, which waits 20 seconds for the slot and then exits with a busy code ([main.rs L34](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/windows_sandbox_daemon/main.rs#L34), [L108-L124](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/windows_sandbox_daemon/main.rs#L108-L124)). `start` reports that as `backend_unavailable` ([windows-sandbox-reference.md L178-L182](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L178-L182), [state_aware.rs L720-L725](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L720-L725)).
- `stop` of a sandbox that never started answers `already_stopped`, with the message "is not started" ([state_aware.rs L904-L919](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L904-L919)).

Now release the slot: press Enter in the second window. It prints `Released.` and exits.

### Step 5: Run the probe in a disposable VM

Check that no sandbox runs, as in the prerequisites, and that you released the slot. Then run the one-shot part of the verify script:

```powershell
node verify.mjs --part run
```

It runs `wxc-exec.exe --experimental configs\run.json` and checks what the probe printed. It starts `wxc-exec` as a detached process without standard input, and waits until it exits; the note at the end of this step explains why. On the PC used for this guide, the run took 77.7 seconds.

```mermaid
sequenceDiagram
    participant W as wxc-exec on the host
    participant S as WindowsSandbox.exe
    participant G as Guest agent in the VM
    W->>W: Check the request and the folders, then take the slot
    W->>S: Launch with a .wsb file that maps the folders and C:\Sandbox-Guest
    S->>G: Boot, log on, and run the logon command that starts the agent
    G-->>W: A rendezvous file with the guest's address
    W->>G: Four connections with a per-launch nonce, then the command
    G-->>W: Output and exit code
    W->>S: Tear the VM down, then release the slot
```

The diagram follows the create-and-run steps of [windows-sandbox.md L56-L68](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L56-L68), with the logon command of [vm.rs L97-L99](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/vm.rs#L97-L99). The probe printed, on standard output:

```text
user: WDAGUtilityAccount
computer: <guid-1>
windows: Microsoft Windows [Version 10.0.26100.10191]
cwd: C:\mxc-lab-wsb\out
env MXC_LAB: []
lab folder: inputs
lab folder: out
read inputs\hello.txt: hello from the host
write out\result.txt: ok
write inputs\hello.txt: denied
secret folder: absent
guest agent in C:\Sandbox-Guest: present
download https://example.com: exit 28
download http://1.1.1.1: exit 7
```

And on standard error:

```text
[daemon] launching "C:\\WINDOWS\\system32\\WindowsSandbox.exe" with "C:\\Users\\<user>\\AppData\\Local\\Temp\\wxc-wsb\\oneshot\\<guid-2>\\config\\wxc-windows-sandbox.wsb"
[daemon] rendezvous: guest at 172.27.231.51:49702
[daemon] 4 TCP connections established to 172.27.231.51:49702
[daemon] guest protocol handshake ok (version 1)
[daemon] received Ready from guest agent
curl: (28) Resolving timed out after 10014 milliseconds
curl: (7) Failed to connect to 1.1.1.1:80 after 2 ms: Could not connect to server
```

On the host, `C:\mxc-lab-wsb\out\result.txt` now holds `written in the sandbox`. What the output shows:

- **Another Windows.** The workload runs as `WDAGUtilityAccount`, on a computer whose name is a GUID, which this guide's records replace with `<guid-1>`; it was the same in both VMs on the PC used for this guide. `ver` reports build 26100 with the host's update revision, 10191, while the host runs build 26300.10191. The sandbox boots from the host's installed Windows (see the goal); this guide did not find out why the build number differs.
- **Folders as mapped.** The workload reads the read-only file, cannot change it, and writes to the read-write folder, where the host sees the file. In the guest, `C:\mxc-lab-wsb` holds only `inputs` and `out`: `secret`, which the request does not map, is absent.
- **`C:\Sandbox-Guest`.** The folder of `wxc-exec.exe` is there, with the guest agent, as the prerequisites warn.
- **No `process.env`.** `MXC_LAB` is empty. The backend passes the command, the working folder and the timeout to the guest, and not the environment ([ipc_exec.rs L41-L49](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/ipc_exec.rs#L41-L49), [bridge.rs L203-L208](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/bridge.rs#L203-L208)). The docs do not mention `process.env`. Pass values in the command line, or in a file in a mapped folder.
- **Both downloads fail.** The name lookup timed out, with curl's exit code 28, and the connection to an IP address failed at once, with exit code 7. The backend documents its network isolation as "**Network isolation:** only the established host connection is permitted." and adds "Same-user processes remain within the backend's trust boundary." ([windows-sandbox.md L173-L188](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L173-L188)). The two exit codes are what this guide observed. The backend is experimental, and its behavior may change.
- **`[daemon]` lines without a daemon.** A one-shot run starts no daemon: `wxc-exec` launches the VM and talks to the guest in its own process ([one_shot.rs L167-L177](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L167-L177), [L190-L197](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L190-L197)). The code that it shares with the lifecycle daemon prints the prefix ([vm.rs L140](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/vm.rs#L140), [rendezvous.rs L42](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/rendezvous.rs#L42), [bridge.rs L99](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/bridge.rs#L99)). There is no daemon process or `daemon.log` to look for.

After the run, verify checks that no `WindowsSandbox*` process is left; there was none 8.0 seconds after `wxc-exec` exited. It also notes that `vmmemWindowsSandbox`, the memory of the VM, is still listed. On the PC used for this guide, it disappeared about 6 minutes after the runs of steps 5 and 6. "Lingering SYSTEM-owned `vmmem*` processes are not ownership targets and do not block a new launch after the `WindowsSandbox*` host processes exit." ([windows-sandbox-reference.md L256-L257](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L256-L257)).

**If you start `wxc-exec` from your own program.** A one-shot run reads all of its standard input before it runs the command, up to 64 MiB, unless the input is a console ([one_shot.rs L230-L264](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L230-L264), [windows-sandbox.md L205](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L205)). A program that gives `wxc-exec` a pipe as its standard input and never closes it waits for ever. On the PC used for this guide, a Node.js script did that: the guest agent was ready, and the run waited until the script gave up after 660 seconds. When the script exited, Node.js ended `wxc-exec`, which it had not started as a detached process, and the VM stayed behind, with its window open. So give `wxc-exec` no standard input, or close it; start it so that it does not end with your program (in Node.js, `detached: true`); and do not exit before `wxc-exec` does. The lab's verify script does all three. Step 7 shows how MXC recovers a VM that was left behind.

**If the first launch fails.** On the PC used for this guide, the first launch after Windows Sandbox was enabled failed: the sandbox window disconnected before the logon that starts the guest agent, and `wxc-exec` ended after 592.7 seconds with exit code -1 and `backend_error` `rendezvous failed: timed out waiting for rendezvous file … after 360s` ([rendezvous.rs L13](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/rendezvous.rs#L13), [L31-L35](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/rendezvous.rs#L31-L35)). The next launch reached the guest agent, whose rendezvous file appeared after 43.8 seconds. The third failed in the same way, and this guide did not find the cause. The later launches worked. The docs mention neither the 360-second limit nor what to do when it passes.

### Step 6: Keep one VM through the lifecycle phases

The lifecycle part of the verify script provisions a sandbox with [`configs/session.provision.json`](configs/session.provision.json), starts it, sends it its `exec` requests, stops it and deprovisions it:

<!-- mxc-config: phase=provision -->
```json
{
  "version": "1.1.0-alpha",
  "containment": "windows_sandbox",
  "filesystem": {
    "readonlyPaths": [
      "C:\\mxc-lab-wsb\\inputs"
    ],
    "readwritePaths": [
      "C:\\mxc-lab-wsb\\out"
    ]
  }
}
```

Check that no sandbox runs, then:

```powershell
node verify.mjs --part lifecycle
```

```mermaid
flowchart LR
    P["provision: a record, no VM"] --> S["start: the daemon launches the VM"] --> E["exec, exec, ...: one at a time, in the same VM"] --> T["stop: the VM shuts down"] --> D["deprovision: the record is removed"]
```

What the steps returned in this guide's run:

| Request | Result |
|---|---|
| `start` again | `already_started`, exit code 1 |
| `exec` of the probe (`probe.exec.json`) | Exit code 0 after 11.3 seconds, with the same lines as in step 5 |
| `exec` that writes a note to `C:\Users\Public` on the guest's disk (`note.exec.json`) | Exit code 0 |
| A one-shot run of `run.json` meanwhile | Busy after 5.1 seconds: the daemon holds the slot |
| `provision` and `start` of a second sandbox | `start` fails at once: `another Windows Sandbox (wsb:7d41ba26) is already active; only one is supported`, exit code -1. Then `deprovision` |
| `exec` that reads the note (`note-read.exec.json`) | The guest's computer name and `written by the first exec` |
| `exec` of `exit 7` (`exit7.exec.json`) | Exit code 7 |
| `exec` past its `process.timeout` of 5 seconds (`timeout.exec.json`) | `backend_error` `execution failed: process timed out after 5000ms`, exit code -1 after 5.2 seconds |
| `exec` that reads the note again | Exit code 0: the sandbox still works |
| `exec` with a network section | `policy_validation`, fixed at provision |
| `stop` | `{"result":{}}`, exit code 0 after 7.4 seconds |
| `exec` after `stop` | `not_started` |
| `stop` again | `already_stopped`: `sandbox wsb:7d41ba26 is already stopped` |
| `deprovision` | `{"result":{}}`, exit code 0. No `WindowsSandbox*` process 4.4 seconds later |

- **One VM at a time.** `start` of a second sandbox fails at once, because a live daemon already holds a sandbox ([state_aware.rs L688-L698](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L688-L698)), and a one-shot run waits 5 seconds for the slot and gives up. Its message says that the running sandbox "was not started by a disposable MXC run", which is true here. To free the slot, `stop` the lifecycle sandbox; there is no window of yours to close.
- **The same VM, with its disk.** The note that one `exec` writes to the guest's own disk is there for the next one. A one-shot run never reuses a VM ([windows-sandbox.md L67-L68](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L67-L68)).
- **The timeout.** The guest ends the command at `process.timeout` and reports it ([executor.rs L277-L290](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/windows_sandbox_guest/executor.rs#L277-L290)). The daemon treats that as a normal end and keeps the sandbox usable ([control_server.rs L411-L418](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/windows_sandbox_daemon/control_server.rs#L411-L418)), and `wxc-exec` reports it as `execution failed: …` ([state_aware.rs L437-L443](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L437-L443)). The reference says that after a failed `exec`, "Every subsequent exec fails fast" ([windows-sandbox-reference.md L195-L201](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L195-L201)). In the code, that happens when the connection to the guest breaks, or when the host's watchdog fires 30 seconds after the timeout ([bridge.rs L38](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/bridge.rs#L38), [control_server.rs L389-L401](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/windows_sandbox_daemon/control_server.rs#L389-L401)), not when the guest times a command out.
- **`stop` leaves the sandbox `Stopped`.** The code writes `Stopped` ([state_aware.rs L923](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L923)), and a second `stop` answers "is already stopped" ([L896-L902](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L896-L902)). The reference says that stop "returns the record to `Provisioned`" ([windows-sandbox-reference.md L211-L212](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L211-L212)).
- **Time.** The `exec` of the probe took 11.3 seconds, most of them the 10-second limit of the first download. The one-shot run of step 5 took 77.7 seconds, because it boots a VM.

This guide's run of the lifecycle part came in two pieces. The first verify provisioned and started the sandbox; the record turned `started` after about 100 seconds. Then verify kept waiting, because the output of `start` stays open after `wxc-exec` exits (see below). We stopped that verify, which left the sandbox running, changed verify to end each step when `wxc-exec` exits, and ran the rest of the part with `--sandbox`, which takes a sandbox that you started. The table comes from that second run. On 2026-12-26, the changed verify ran the whole part with a VM, from `provision` to `deprovision`: 29 passed and 5 noted, in 101.9 seconds, of which `start` took 29.3 seconds. The two notes that the table does not show are the open output of `start`, and the lab folder that stayed in use after `deprovision` (see [Clean up](#clean-up)).

To send the sandbox requests of your own before it stops, add `--pause-before-stop`. Before `stop`, verify prints the sandbox ID and an example command, and waits for Enter. In another window:

```powershell
wxc-exec.exe --experimental --operation exec --container-id <id> configs\note-read.exec.json
```

An `exec` typed in a console first prints a warning that begins `WARNING: stdin is a TTY but the state-aware Windows Sandbox exec path does not currently forward interactive PTY input to the guest.` ([state_aware.rs L335-L346](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L335-L346)); the guest's command sees the end of its input at once. This guide did not run an `exec` from a console.

#### Run the phases yourself

If your program runs `start`, do not read its output to the end. The output stays open until the sandbox stops, because the daemon that `start` leaves running inherits it: `wxc-exec` starts the daemon with Rust's `Command` ([state_aware.rs L515-L521](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L515-L521)), which lets a new process inherit every inheritable handle ([Rust 1.93.0, windows.rs L191](https://github.com/rust-lang/rust/blob/1.93.0/library/std/src/sys/process/windows.rs#L191), [L410-L415](https://github.com/rust-lang/rust/blob/1.93.0/library/std/src/sys/process/windows.rs#L410-L415)). Wait for `wxc-exec` to exit instead. MXC's own test script redirects the output to files and waits for the process ([run_windows_sandbox_state_aware_tests.ps1 L170-L179](https://github.com/microsoft/mxc/blob/v1.3.0/tests/scripts/run_windows_sandbox_state_aware_tests.ps1#L170-L179)). In PowerShell:

```powershell
$id = (wxc-exec.exe --experimental --operation provision configs\session.provision.json | ConvertFrom-Json).result.sandboxId
$wxc = if ($env:MXC_EXECUTOR) { $env:MXC_EXECUTOR } else { (Get-Command wxc-exec.exe).Source }
$out = Join-Path $env:TEMP 'l400-07-start.out'
$err = Join-Path $env:TEMP 'l400-07-start.err'
$start = Start-Process -FilePath $wxc -ArgumentList '--experimental', '--operation', 'start', '--container-id', $id, 'configs\session.start.json' -RedirectStandardOutput $out -RedirectStandardError $err -NoNewWindow -PassThru
$null = $start.Handle
$start.WaitForExit()
$start.ExitCode
Get-Content $out
```

`$null = $start.Handle` lets Windows PowerShell 5.1 read the exit code: in a test with `cmd /c exit 3`, `ExitCode` was empty there without it, and 3 with it. PowerShell 7 printed 3 in both cases. Then send `exec` requests, and end with `stop` and `deprovision`:

```powershell
wxc-exec.exe --experimental --operation exec --container-id $id configs\note.exec.json
wxc-exec.exe --experimental --operation exec --container-id $id configs\note-read.exec.json
wxc-exec.exe --experimental --operation stop --container-id $id configs\session.stop.json
wxc-exec.exe --experimental --operation deprovision --container-id $id configs\session.deprovision.json
Remove-Item $out, $err
```

Instead of the `exec` requests, you can give the sandbox to the verify script: `node verify.mjs --part lifecycle --sandbox $id` checks that `start` answers `already_started`, runs the rest of the part, and ends with `stop` and `deprovision`. `start` answers `already_started` only while a daemon runs that sandbox, and otherwise starts it ([state_aware.rs L688-L707](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L688-L707)). So verify sends `start` only while a Windows Sandbox runs on the PC; when none runs, it fails the part and leaves the sandbox alone. If `start` starts the sandbox all the same, verify stops and deprovisions it at once, and fails that check. This guide tried the first case with a provisioned sandbox and the slot held, so that nothing could start: verify sent no `start`. This guide also ran the `Start-Process` lines with the slot held, in PowerShell 7 and 5.1: `start` exited with -1 after about 21 seconds, the output file held the `backend_unavailable` answer of step 4, and the error file was empty. It did not run them with a VM.

### Step 7: Read how MXC tears down and recovers

This step reads the code and the docs; except for the reclaim in the first point, this guide did not run these cases, so that it would not touch other sandboxes on the PC.

- **Proof of ownership.** MXC records the processes of each VM that it starts, as the PID together with the process's creation time, "This prevents a recycled PID from authorising teardown of another process." ([windows-sandbox-reference.md L124-L125](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L124-L125)). It reclaims a VM left behind only when this proof matches running processes ([windows-sandbox-reference.md L245-L254](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L245-L254)). In this guide's tests, the run after the VM that a script had left behind (step 5) printed `[one-shot] warning: reclaiming an orphaned disposable Windows Sandbox VM (found 1 stale marker dir(s), 1 recorded host process identity/identities from intersecting markers)`, and the old sandbox's processes ended.
- **A sandbox without proof is left alone.** With a running sandbox that it cannot prove it started, a one-shot run refuses with the reason "a Windows Sandbox VM is running that this run cannot prove it owns" ([teardown.rs L85-L87](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/teardown.rs#L85-L87), [L118-L158](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/teardown.rs#L118-L158)). Read, not run.
- **`--force-reclaim` is a last resort.** A launcher that is killed hard can leave a VM without proof, and then every later launch refuses. "Recover by closing the leftover sandbox window, or re-running with `--force-reclaim`", but "Being proofless, it may also kill a foreign or manual sandbox" ([windows-sandbox-reference.md L259-L272](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L259-L272)). Use it only when you know that the sandbox is yours. Read, not run.
- **No ending processes by name.** "Do not terminate processes by name during normal cleanup; use the recorded PID-plus-creation-time ownership proof." ([windows-sandbox-reference.md L307-L308](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L307-L308)). MXC's own test script ends with a "Final reap" that ends every `wxc-windows-sandbox-daemon` and `WindowsSandbox*` process by name, whoever started it ([run_windows_sandbox_state_aware_tests.ps1 L415-L420](https://github.com/microsoft/mxc/blob/v1.3.0/tests/scripts/run_windows_sandbox_state_aware_tests.ps1#L415-L420)). Do not run that script on a PC where something else uses Windows Sandbox. Read, not run.
- **Best effort.** "Teardown is best-effort, not kernel-guaranteed" ([windows-sandbox.md L13-L16](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L13-L16)).
- **No idle timeout.** A lifecycle sandbox runs until `stop` or `deprovision` ([windows-sandbox.md L96-L97](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L96-L97)). If your program ends without them, the VM keeps running.

## Expected output

| Step | What you see |
|---|---|
| 1. Check and set up | Windows Sandbox installed and not running, `wxc-exec` with its two programs, and the folder that the guest sees. Then `C:\mxc-lab-wsb` with `inputs`, `out` and `secret` |
| 2. Read | A request that maps two folders and has no network section, and a probe that prints labeled lines |
| 3. Refused | `backend_unavailable` without `--experimental`, `unsupported_containment` from the probe, `policy_validation` for the network section and for the five folder requests, with the reason in `extended_error`. The dry run of the file request passes |
| 4. Busy | The accepted requests fail busy after about 5 seconds. `--debug` shows the duplicate made read-only, and the relative folder is refused from the lab's folder. The lifecycle phases: an ID, `not_started`, fixed at provision, `start` gives up after about 21 seconds, `already_stopped`, and the sandbox is deprovisioned |
| 5. One-shot | Exit code 0 after one to a few minutes. The probe runs as `WDAGUtilityAccount` on another computer, sees the folders as mapped, gets no `MXC_LAB`, and both downloads fail |
| 6. Lifecycle | One VM for every `exec`: the note stays, a second sandbox cannot start, the sandbox works after a timeout, and `stop` leaves it `Stopped` |
| 7. Read | The rules for teardown and recovery |

## Checkpoints

- Allowed: existing folders, read-only or read-write, at the same path; a denied path outside them; one VM at a time, one-shot or lifecycle; one `exec` after another in a started sandbox.
- Denied: an experimental backend without `--experimental`; a network section, even deny-only; a file, a missing folder, nested folders, a denied path inside a mapped folder, or one folder spelled differently in both lists; a second VM while one runs; folder or network policy after `provision`; `exec` before `start` or after `stop`.
- In the guest: the read-only folder cannot be changed, a folder that the request does not map is absent, and both downloads fail.
- Five answers differ from what the docs say or leave out: the same string in both lists becomes read-only, a relative folder is resolved from the current folder, `process.env` does not arrive, a timeout leaves the sandbox usable, and `stop` leaves it `Stopped`.

### Check them automatically

[`verify.mjs`](verify.mjs) runs the lab's checks. Close the window of `hold-slot` first, because verify holds the slot itself.

```powershell
node verify.mjs
```

By default it runs the part `refuse`, steps 3 and 4, without a VM. It holds the slot with a helper process, checks before each command that MXC would accept that the helper still holds it, and releases the slot at the end, also when a check fails. It creates `C:\mxc-lab-wsb` if needed, and removes it at the end if it created it.

| Option | What it does |
|---|---|
| `--part <parts>` | The parts to run, separated by commas: `refuse` (the default), `run`, `lifecycle`, or `all` for the three. `run` and `lifecycle` start one VM each, and do not start while any Windows Sandbox runs |
| `--pause-before-stop` | In the part `lifecycle`, waits for Enter before `stop` (step 6) |
| `--sandbox <id>` | In the part `lifecycle`, uses a sandbox that you provisioned with `configs\session.provision.json` and started, instead of provisioning and starting one. Verify still stops and deprovisions it. While no Windows Sandbox runs, verify does not send it `start` (step 6) |
| `--keep` | Keeps `C:\mxc-lab-wsb` if verify created it. Verify also keeps it, and says so, while a folder in it is still in use (see [Clean up](#clean-up)) |
| `--save <folder>` | Also writes what each step printed to `<folder>\record.json`. Your user name and the computer's name, as whole words, and profile paths become `<user>`, `<host>` and `C:\Users\<user>`; a generic account name such as `User` or `Admin` stays as it is. GUIDs become `<guid-1>`, `<guid-2>` and so on |
| `--replay <folder>` | Checks a record that `--save` wrote, instead of running the steps |

Verify starts `wxc-exec` for a VM step as a detached process without standard input, and ends the step when `wxc-exec` exits. If you press Ctrl+C, verify ends at once, and the `wxc-exec` of a running VM step goes on with that step; in the part `run`, it finishes the run and tears the VM down. A lifecycle sandbox runs until `stop` or `deprovision` ([windows-sandbox.md L96-L97](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L96-L97)), so verify prints a `deprovision` command for each sandbox that it provisioned and has not deprovisioned. That command waits for a `start` that is still running, because both take the same lock ([state_aware.rs L47](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L47), [L676-L677](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L676-L677), [L937-L938](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L937-L938)); then it stops the sandbox if it runs, and removes it ([L959-L1003](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L959-L1003)). In the part `refuse`, the helper that holds the slot keeps it 25 seconds longer after Ctrl+C, so that a `start` that waits for the slot, for 20 seconds ([main.rs L34](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/windows_sandbox_daemon/main.rs#L34), [L108](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/windows_sandbox_daemon/main.rs#L108)), gives up instead of starting a VM. This guide pressed Ctrl+C in the part `refuse` on 2026-12-26, while the daemon of a `start` waited for the slot: verify ended at once, the daemon gave up 19 seconds later, the slot was free after 26.7 seconds, no VM started, and the printed `deprovision` command exited with 0. It did not press Ctrl+C during a VM step.

The output on the PC used for this guide, after the lines that show each step's progress. The times vary with the machine and its load:

```text
L400-07 verification: Windows_NT 10.0.26300, x64, Node.js 22.24.0, wxc-exec 1.3.0+6ed7dd96, Windows Sandbox installed
PASS  Holds the host's Windows Sandbox slot (Local\wxc-wsb-vm), so that no step can start a VM — held by a helper process until the last step
PASS  Refused without --experimental: the backend is experimental — exit -1, backend_unavailable: the 'windows_sandbox' backend is experimental; enable experimental features to use it
PASS  --probe with a request: only ProcessContainer requests can be probed — exit 1, unsupported_containment: request-aware probe supports only ProcessContainer containment; got windows_sandbox
PASS  --dry-run: run.json passes — exit 0, "validation passed"
PASS  --dry-run does not check the folders: refuse-file.json passes too — exit 0, "validation passed"
PASS  A network section is refused before anything starts — exit 1, policy_validation: network.egress.default is not supported by the selected backend
PASS  --dry-run refuses the network section too — exit 1, "validation failed: network.egress.default is not supported by the selected backend"
PASS  Refused: a file instead of a folder (refuse-file.json) — exit 1, policy_validation: mapped path "C:\\mxc-lab-wsb\\inputs\\hello.txt" is a file; Windows Sandbox can only map directories. Map its…
PASS  Refused: a mapped folder inside another one (refuse-nested.json) — exit 1, policy_validation: mapped path "C:\\mxc-lab-wsb" overlaps another mapped path "C:\\mxc-lab-wsb\\out"; Windows Sandbox rejects ne…
PASS  Refused: a folder that does not exist (refuse-missing.json) — exit 1, policy_validation: mapped path "C:\\mxc-lab-wsb\\missing" does not exist or is inaccessible (Windows Sandbox cannot map a missin…
PASS  Refused: a denied path inside a mapped folder (refuse-denied-inside.json) — exit 1, policy_validation: denied path "C:\\mxc-lab-wsb\\out\\private" lies inside mapped share "C:\\mxc-lab-wsb\\out"; the Windows Sand…
PASS  Refused: one folder both read-write and read-only, spelled differently (refuse-both.json) — exit 1, policy_validation: path "C:\\mxc-lab-wsb\\out" is listed as both read-write and read-only
PASS  Accepted, then busy: a denied path outside every mapped folder (accept-denied-outside.json) — exit -1, backend_error: another Windows Sandbox VM owner holds the host slot: timed out acquiring named mutex "Local\\wxc-wsb-vm" aft… (after 5.3 s)
PASS  Accepted, then busy: the same folder read-write and read-only; --debug shows that it becomes read-only — exit -1, backend_error: another Windows Sandbox VM owner holds the host slot: timed out acquiring named mutex "Local\\wxc-wsb-vm" aft… (after 5.2 s); --debug: "Filesystem path 'C:\mxc-lab-wsb\out' appears in 'readwritePaths' and 'readonlyPaths'; applying most-restrictive intent …"
PASS  Accepted, then busy: a relative folder, run from C:\mxc-lab-wsb (accept-relative.json) — exit -1, backend_error: another Windows Sandbox VM owner holds the host slot: timed out acquiring named mutex "Local\\wxc-wsb-vm" aft… (after 5.1 s)
PASS  Refused: the same relative folder, run from another folder — exit 1, policy_validation: mapped path "inputs" does not exist or is inaccessible (Windows Sandbox cannot map a missing host folder): Th…
PASS  Busy: run.json waits 5 s for the slot, then fails without a VM — exit -1, backend_error: another Windows Sandbox VM owner holds the host slot: timed out acquiring named mutex "Local\\wxc-wsb-vm" aft… (after 5.2 s)
NOTE  The busy message names a sandbox that MXC did not start — here, the slot is held by a helper process and no sandbox runs; the message is the same whoever holds the slot (error.rs L38-L44)
PASS  provision checks the folders: a file is refused — exit 1, policy_validation: mapped path "C:\\mxc-lab-wsb\\inputs\\hello.txt" is a file; Windows Sandbox can only map directories. Map its…
PASS  provision returns a sandbox ID and starts nothing — exit 0, {"result":{"sandboxId":"wsb:e636b79c"}}
PASS  exec before start: not_started — exit 1, not_started: sandbox wsb:e636b79c is not started
PASS  exec with a network section: refused, the policy is fixed at provision — exit 1, policy_validation: Windows Sandbox filesystem/network policy is fixed at provision; it cannot be supplied or changed on a later …
PASS  start while the slot is held: the daemon waits 20 s, then gives up — exit -1, backend_unavailable: another Windows Sandbox VM is active on this host; only one is supported. The daemon could not acquire the VM… (after 20.9 s)
PASS  stop before start: already_stopped — exit 1, already_stopped: sandbox wsb:e636b79c is not started
PASS  deprovision: exit 0 — exit 0, {"result":{}}
PASS  deprovision again: not_provisioned — exit 1, not_provisioned: sandbox wsb:e636b79c is not provisioned
PASS  start after deprovision: not_provisioned — exit 1, not_provisioned: sandbox wsb:e636b79c is not provisioned

26 passed, 0 failed, 0 skipped, 1 noted
```

The records of this guide's runs are in [`records`](records): the part `refuse`, the one-shot run of step 5, and the lifecycle part of step 6. Replaying them checks the verify script without Windows Sandbox, on any system with Node.js:

```powershell
node verify.mjs --replay records/refuse
node verify.mjs --replay records/run
node verify.mjs --replay records/lifecycle
```

They end with `26 passed, 0 failed, 0 skipped, 1 noted`, `14 passed, 0 failed, 0 skipped, 1 noted` and `27 passed, 0 failed, 0 skipped, 4 noted`.

The lab's workflow runs on GitHub's runners, which have no Windows Sandbox. On `windows-latest`, it takes `wxc-exec` and its two programs from the `bin\x64` folder of the TypeScript SDK's npm package, and runs `node lab.mjs check`, whose first line is `Windows Sandbox installed: no (enable the optional feature Containers-DisposableClientVM and restart; an administrator has to do it)`, and `node verify.mjs`. There, every one-shot request fails with the first error of [When a step fails](#when-a-step-fails), because a one-shot run checks for Windows Sandbox before it plans the folders ([one_shot.rs L51-L56](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L51-L56)). Verify checks that for `refuse-file.json` and `run.json`, and skips the ten checks that need Windows Sandbox: `18 passed, 0 failed, 10 skipped`. The lifecycle phases answered as in step 4: `provision` refused the file and returned an ID, and `start` with the slot held waited 20.0 seconds and answered busy. On `ubuntu-24.04`, `node verify.mjs` prints `L400-07 runs on Windows only; there is nothing to verify on this host.` Both runners replay the three records.

## When a step fails

| What you see | Why | What to do |
|---|---|---|
| `Windows Sandbox is not available on this host. Enable the 'Containers-DisposableClientVM' optional feature and reboot.`, with `extended_error` `WindowsSandbox.exe not found; enable the Windows Sandbox optional feature`, exit code -1. From `node lab.mjs check`: `Windows Sandbox installed: no (…)` | Windows Sandbox is not enabled ([error.rs L33-L37](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/error.rs#L33-L37), [one_shot.rs L301-L311](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L301-L311)) | Ask an administrator to enable it, as in the prerequisites |
| `wxc-windows-sandbox-daemon.exe: missing (copy it from the same release as wxc-exec)` from `node lab.mjs check`, or `wxc-exec needs wxc-windows-sandbox-daemon.exe and wxc-windows-sandbox-guest.exe in its folder (…)` from verify | The two programs are not next to `wxc-exec.exe` | Copy them from the same release |
| `Windows Sandbox running: yes: …` from `node lab.mjs check` | A sandbox runs, started by you or by another tool | Wait until it ends. Close only a sandbox that you started |
| `Windows Sandbox running: yes: WindowsSandboxServer.exe (…)`, without a sandbox window | The server of Windows Sandbox runs without a VM. On the PC used for this guide, it stayed for minutes after another tool ran `wsb list` | Wait until it ends, or stop it with the tool that started it. Do not end it by name |
| The busy answer of step 4, without the helper of step 3 | Another MXC run, or a started lifecycle sandbox, holds the slot | Wait for the run to end, or `stop` your lifecycle sandbox |
| `another Windows Sandbox (wsb:…) is already active; only one is supported` from `start` | Another lifecycle sandbox of yours is started | `stop` it first |
| `rendezvous failed: timed out waiting for rendezvous file … after 360s`, exit code -1 after 6 to 10 minutes | The guest agent did not start in the VM, as in step 5 | Run again |
| `execution failed: process timed out after 5000ms` | The command ran longer than `process.timeout` | Raise `process.timeout` in the request |
| A program waits after `start`, although `wxc-exec` has exited | It reads the output of `start` to the end | Wait for the process to exit instead (step 6) |
| A one-shot run started by your program waits after `received Ready from guest agent` | `wxc-exec` reads its standard input to the end before it runs the command | Give it no standard input, or close it (step 5) |
| `kept C:\mxc-lab-wsb: C:\mxc-lab-wsb\inputs is in use (EBUSY). …` from `node lab.mjs clean` or verify | The folders that a lifecycle sandbox mapped stay in use after `deprovision`, while the VM's processes still run | Run `node lab.mjs clean` when `node lab.mjs check` no longer lists `vmmemWindowsSandbox` ([Clean up](#clean-up)) |

This guide saw these messages: the error without Windows Sandbox on its PC, before the feature was enabled on 2026-12-22, and on GitHub's Windows runner; and on its PC, the missing programs, a running sandbox, the busy answers, the second sandbox, the rendezvous failure, the timeout, both waits, and the folder in use. The row for `WindowsSandboxServer.exe` comes from another tool on the same PC, not from MXC.

## Clean up

```powershell
node lab.mjs clean
```

```text
removed C:\mxc-lab-wsb
```

After a lifecycle sandbox, the folders that it mapped can stay in use after `deprovision`, until the VM's processes end. Verify then keeps the lab folder and says so, and `clean` prints `kept C:\mxc-lab-wsb: C:\mxc-lab-wsb\inputs is in use (EBUSY). …` and exits with 1. Run it again when `node lab.mjs check` no longer lists `vmmemWindowsSandbox`. On the PC used for this guide, after both lifecycle runs of 2026-12-26, `inputs` and `out` were in use, and `secret`, which the sandbox did not map, was not. The VM's `vmwp.exe` and `vmmemWindowsSandbox` ended about 11 minutes after `deprovision` in the first run and about 5.5 minutes in the second, and the folders were free from about that moment (checked every 5 seconds). MXC's docs say only that such lingering `vmmem*` processes do not block a new launch ([windows-sandbox-reference.md L256-L257](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L256-L257)).

MXC keeps its records under `%TEMP%\wxc-wsb`: `oneshot` for one-shot runs, and `state-aware` for lifecycle sandboxes ([windows-sandbox-reference.md L284-L299](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L284-L299)). `deprovision` removes a sandbox's folder ([windows-sandbox-reference.md L211-L213](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L211-L213)). A one-shot run's folder can stay after the run; on the PC used for this guide, it held the guest's rendezvous files. The next one-shot run removes such folders when they are older than 120 seconds ([teardown.rs L38](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/teardown.rs#L38), [L341-L355](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/teardown.rs#L341-L355)). To remove them yourself, check that no sandbox runs, then:

```powershell
Get-Process | Where-Object { $_.ProcessName -like "WindowsSandbox*" }
Remove-Item -Recurse -Force "$env:TEMP\wxc-wsb\oneshot\*"
```

The `vmmemWindowsSandbox` process of the last VM goes away by itself.

## What you learned

- Windows Sandbox gives a workload its own Windows, booted from the host's installed Windows, and a one-shot run discards it afterwards. MXC v1.3.0 uses it as an experimental backend, with `--experimental` and the contract `1.1.0-alpha`.
- The backend maps existing folders at the same path, and nothing else of the host. The folder of `wxc-exec.exe` is also in the guest, read-only, as `C:\Sandbox-Guest`.
- It refuses a network section, files, missing and nested folders, and denied paths inside a mapped folder. A dry run does not check the folders.
- Some answers differ from the docs: the same string in both lists becomes read-only without an error, a relative folder is resolved from the current folder, `process.env` does not arrive, a timeout leaves a lifecycle sandbox usable, and `stop` leaves it `Stopped`.
- Only one VM runs at a time. MXC waits for the slot, 5 seconds in a one-shot run and 20 seconds in the daemon of `start`, leaves alone a sandbox that it cannot prove it started, and never ends one by name.
- A program that starts `wxc-exec` must not keep its standard input open, must not read the output of `start` to the end, and must not exit before `wxc-exec` does.

## Next lab

- [L400-08](../L400-08-microvm-hyperlight/README.md): MicroVM, with a short Hyperlight section.

## Verification record

| Item | Value |
|---|---|
| Date | 2026-12-24 to 2026-12-26 |
| Windows | Windows 11 Enterprise 26H2, build 26300.10191, x64, with Windows Sandbox enabled (package 0.8.114.0). PowerShell 7.6.11, Windows PowerShell 5.1.26100.10229 and Node.js 22.24.0 |
| MXC | `wxc-exec.exe` 1.3.0+6ed7dd96 from the release zip, with its two programs. The TypeScript SDK 1.3.0 for `getAvailableBackends()` in step 3 |
| CI | The lab's workflow, run 51755854012, on 2026-12-25: `windows-latest` (image `windows-2025-vs2026` 20261213.340.1, Windows Server 2025 Datacenter, build 26100.34034, without Windows Sandbox, Node.js 24.24.0) ran `node lab.mjs check` and the part `refuse` with `wxc-exec` 1.3.0+6ed7dd96 from the npm package `@microsoft/mxc-sdk` 1.3.0: 18 passed, 0 failed, 10 skipped, with `start` giving up after 20.0 seconds. On `ubuntu-24.04`, verify printed that the lab runs on Windows only. On both, the three records replayed with 26, 14 and 27 passed |
| Steps 1 to 4 | Ran as written, in one session of each shell, with the slot held by `node lab.mjs hold-slot`: 67.4 seconds in PowerShell 7 and 71.4 seconds in Windows PowerShell 5.1, with the CPU 42 to 55% busy before. The busy answers took 5.0 seconds, `start` with the slot held 20.9 and 21.1 seconds, and the `Start-Process` lines of step 6, run with the slot held, 20.7 and 21.1 seconds. The checks of `lab.mjs` ran with the release zip unpacked as in 05 Setting up MXC, and with a folder that had `wxc-exec.exe` only |
| Step 5 | `node verify.mjs --part run` on 2026-12-25: exit code 0 after 77.7 seconds, 14 passed and 1 noted. The CPU was 44 to 63% busy before the run, and its median during the run was 83.2% |
| Step 6 | In two pieces on 2026-12-25, as described in step 6. After the change to verify, `node verify.mjs --part lifecycle --sandbox <id>`: 27 passed and 4 noted, with the CPU 46 to 66% busy before. On 2026-12-26, after the review fixes, `node verify.mjs --part lifecycle --save <folder>`: 29 passed and 5 noted in 101.9 seconds, with the CPU 0 to 38% busy before and a median of 42% during the run. A first try that day ran every step with the same exit codes, then stopped with an error when it could not remove the lab folder, before it saved the record or ran the checks; verify now keeps such a folder and says so. After `deprovision`, the VM's `vmwp.exe` and `vmmemWindowsSandbox` ran on for about 11 minutes after the first try and about 5.5 minutes after this run, and `inputs` and `out` stayed in use until about when they ended |
| Earlier runs | Four one-shot runs on 2026-12-24, with earlier scripts. The first and the third failed at the 360-second rendezvous, and the second waited for its standard input, as described in step 5. In the fourth, the guest agent was ready after 134.3 seconds, and the run ended after 163.5 seconds. During that run, the private working set of `vmmemWindowsSandbox` had a median of 1,356 MiB and a maximum of 2,354 MiB, and the CPU median was 99.4%, with RabbitMQ and Microsoft Defender also busy on the PC. In step 5's run, they were 1,240 MiB and 2,179 MiB. The VM shares the host's memory pages for operating system binaries through "direct map" ([Windows Sandbox architecture](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-architecture)), so these numbers do not compare Windows Sandbox with other VMs |
| Verify script | The part `refuse`: 26 passed and 1 noted, in 60.9 seconds, with the CPU 75 to 83% busy before. The three records replay with 26, 14 and 27 passed. On 2026-12-26, after the review fixes: the part `refuse` again, 26 passed and 1 noted in 47.2 seconds; the same part with `C:\mxc-lab-wsb\inputs` held open by another process from the moment verify created it, 26 passed and 2 noted, the second for the folder that verify kept, and its record replayed the same; Ctrl+C in the part `refuse`, as described in [Check them automatically](#check-them-automatically); and `--sandbox` with a provisioned sandbox while the slot was held, which failed the check `the sandbox given with --sandbox runs` without sending `start` |
| Changed records | The script was also checked against 36 changed copies of the three records, without running anything, each checked to have the intended shape: 33 changes and three controls. The changes in the part `refuse`: no opt-in needed, a dry run that checks the folders, nested folders refused for another reason, busy without the 5-second wait, no `--debug` line for the duplicate, a relative folder accepted from anywhere, a daemon that gives up at once, a stop before start that says "already stopped", and a slot that was not held. In the one-shot run: `process.env` that arrives, a read-only folder written or a host file changed, the secret folder visible, a download that works, a written file that the host does not see, a sandbox process left, another update revision, an extra folder, the guest with the host's name, and a failed run. In the lifecycle part: a second start that starts another VM, a lost note, a lost exit code, a timeout not enforced, a sandbox that dies at the timeout, `stop` that returns to `Provisioned`, a refusal that names another sandbox, a one-shot run that starts meanwhile, a failed `stop`, a sandbox that is not started, the full flow with a failed `start`, a sandbox given with `--sandbox` while no Windows Sandbox runs, and one that `start` starts. Each change failed exactly the intended checks. The three controls, the same build number in the guest, a full flow in which the output of `start` stays open, and a lab folder that stays in use at the end, passed as intended, the last with its note |
| Not verified | Windows on Arm; a PC whose display language is not English; why the guest has another build number, and why two of the first three launches failed; the `Start-Process` lines and an `exec` from a console with a VM; restarting a stopped sandbox; `start` on a PC without Windows Sandbox when the slot is free; a sandbox started by another tool while MXC refuses; `--force-reclaim`; Ctrl+C during a VM step; `getAvailableBackends()` in C# and Rust |
