# L400-08 MicroVM and Hyperlight, two experimental VM backends

English | [日本語](README.ja.md)

> **Level:** L400 · **Time:** about 60 minutes; the commands themselves run in about 5 minutes · **Runs on:** Windows 11 x64 with a running hypervisor · **Based on:** MXC v1.3.0 (`6ed7dd9`)

## Goal

MXC v1.3.0 has two experimental backends that run a workload in a small VM of its own. The MicroVM backend "uses the signed NVX agent bundle to run a command in a Linux guest on a Windows x64 host" ([nvx.md L5-L8](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L5-L8)). The Hyperlight backend "Runs source for a guest runtime inside a Hyperlight micro-VM booting a Unikraft unikernel" ([hyperlight-backend.md L5-L8](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L5-L8)). Both need `--experimental`, and their requests use the contract `1.1.0-alpha`, which "includes experimental features and may change without notice" ([schema.md L8-L10](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L8-L10)).

Most of the lab is about MicroVM. Six rules set it apart from ProcessContainer, and the lab shows each of them:

1. **Experimental, and JSON only.** `wxc-exec` needs `--experimental`, and the SDKs need an opt-in argument. The SDKs reach MicroVM only through their development JSON APIs, "not typed V1 requests" ([nvx.md L14-L17](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L14-L17), [L145](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L145)).
2. **A registry image.** "Every creation request requires a registry image in `microvm.image`; there is no default or local image-file input." The NVX runtime pulls the image on the host, once, and "Host-side image acquisition does not grant the guest network access." ([nvx.md L106-L120](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L106-L120)).
3. **Host folders under `/mnt/c`.** The guest sees each mapped host folder at a Linux path: "`C:\nvx-work\input` maps to `/mnt/c/nvx-work/input`" ([nvx-integration.md L859-L860](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/nvx-integration.md?plain=1#L859-L860), a document whose status is "Integration proposal", [L3-L5](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/nvx-integration.md?plain=1#L3-L5)). A folder can be read-only, read-write or denied.
4. **The network follows the policy.** Without a `network` section the guest has no network. With one, it gets egress defaults and rules, a proxy on the host, or the host's loopback ([nvx.md L156-L157](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L156-L157)).
5. **One-shot or kept.** A one-shot run creates a VM for one command and removes it. A lifecycle sandbox keeps one VM from `start` to `stop`, and its folder, network and image policy are "fixed at provision" ([nvx.md L148](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L148)). "Each start creates a separate VM" ([nvx.md L306](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L306)).
6. **Hyperlight runs source, not a command line.** "`commandLine` is source for the guest runtime" ([hyperlight-backend.md L44-L46](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L44-L46)), such as Python, and the guest has no network ([hyperlight-backend.md L132](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L132)).

```mermaid
flowchart TB
    subgraph P1["Part 1: No workload"]
        direction LR
        S1["1. Check the PC and set up"] --> S2["2. The request and the probe"] --> S3["3. What MXC and the agent refuse"]
    end
    subgraph P2["Part 2: One-shot MicroVMs"]
        direction LR
        S4["4. The probe"] --> S5["5. Exit codes, output, time and memory"] --> S6["6. The network"]
    end
    subgraph P3["Part 3: A kept MicroVM"]
        direction LR
        S7["7. The lifecycle, phase by phase"]
    end
    subgraph P4["Part 4: The SDKs"]
        direction LR
        S8["8. The same through the JSON API"]
    end
    subgraph P5["Part 5: Hyperlight"]
        direction LR
        S9["9. Python in a micro-VM"]
    end
    P1 --> P2 --> P3 --> P4 --> P5
```

Steps 1 to 3 run no workload. The first time on a PC, step 3 also prepares the backend, as described there. Steps 4 to 7 start MicroVMs, each for less than a second to a few seconds. Step 8 does the same from programs in TypeScript, C# and Rust. Step 9 installs the Hyperlight runtime for Python and runs it.

## Audience and perspective

For experts and agent developers who want to run a Linux workload in a VM of its own on Windows, and for contributors who follow MXC's experimental backends. Do [L100-01](../L100-01-run-with-wxc-exec/README.md) first for `wxc-exec` and request files, [L200-05](../L200-05-pre-run-checks/README.md) for the checks before a run, and [L300-02](../L300-02-isolation-session/README.md) or [L300-03](../L300-03-wslc/README.md) for the lifecycle phases. [L400-04](../L400-04-dev-json-api/README.md) explains the development contract and the opt-in to experimental backends, and [L400-07](../L400-07-windows-sandbox/README.md) covers the third experimental VM backend, Windows Sandbox. [09 Experimental backends](../../docs/en/architecture/09-experimental-backends.md#microvm-nvx) describes all of them.

The lab answers these questions. What does MXC check before it starts a VM, and what does the NVX agent check? What does a workload in a MicroVM see of the host: which folders, which variables, how much memory? What can the guest reach with each kind of network policy? What does a kept MicroVM keep from one command to the next, and what does `stop` discard? What do the SDKs offer for the two backends? How does Hyperlight differ from MicroVM?

## Prerequisites

- **Windows 11 on x64.** "The backend supports Windows x64 only. Windows ARM64 and Linux hosts do not have an active MicroVM execution path" ([nvx.md L10-L12](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L10-L12)).
- **A running hypervisor.** "The host needs Windows Hypervisor Platform, hardware virtualization, and a running hypervisor. Enable the `HypervisorPlatform` Windows optional feature and restart the host before running a workload. In a virtualized host, nested virtualization must also be available." ([nvx.md L21-L24](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L21-L24)). Hyperlight needs Windows Hypervisor Platform on Windows ([hyperlight-backend.md L17](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L17)). To check without administrator rights:

  ```powershell
  (Get-CimInstance Win32_ComputerSystem).HypervisorPresent
  Get-CimInstance Win32_OptionalFeature -Filter "Name='HypervisorPlatform' or Name='Microsoft-Hyper-V-All'" | Select-Object Name, InstallState
  ```

  On the PC used for this guide:

  ```text
  True

  Name                  InstallState
  ----                  ------------
  HypervisorPlatform               2
  Microsoft-Hyper-V-All            1
  ```

  `InstallState` 1 means enabled and 2 disabled ([Win32_OptionalFeature](https://learn.microsoft.com/en-us/windows/win32/cimwin32prov/win32-optionalfeature)). On that PC, Hyper-V was enabled and Windows Hypervisor Platform was not, and both backends ran, including the check of Windows Hypervisor Platform that `wxc-exec --setup-hyperlight` makes in step 9 ([main.rs L1072-L1079](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1072-L1079)). This guide did not test a PC with Windows Hypervisor Platform and without Hyper-V. Enabling a feature changes the PC, needs an administrator and a restart, and the lab does not do it for you: in **Turn Windows features on or off**, select **Windows Hypervisor Platform**, or run `Enable-WindowsOptionalFeature -Online -FeatureName HypervisorPlatform` in PowerShell as Administrator ([Enable-WindowsOptionalFeature](https://learn.microsoft.com/en-us/powershell/module/dism/enable-windowsoptionalfeature)).

- **`wxc-exec.exe` with the folder `aci-edge-sandboxes` beside it.** This folder is the signed NVX agent bundle. "Distribute the complete `aci-edge-sandboxes` directory beside the executable, including its manifests, runtime binaries, guest images, and provenance files. Do not substitute a standalone OpenVMM executable or a partial bundle." ([nvx.md L38-L41](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L38-L41)). The release zip, unpacked as in [05 Setting up MXC](../../docs/en/05-setup.md#step-3-get-the-executors), has both in its `x64` folder ([nvx.md L43-L48](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L43-L48)). The TypeScript SDK's npm package has `wxc-exec.exe` in `bin\x64`, but the bundle comes in a separate package, `@microsoft/mxc-sdk-nvx-runtime-win32-x64`, so it is not beside that `wxc-exec.exe`. On 2026-12-25, the bundle's 148 files had the same SHA-256 digests in the release zip, in that npm package, in the NuGet package `Microsoft.Mxc.Sdk.Nvx.Runtime` and in the Rust build. The lab's scripts use `MXC_EXECUTOR` if you set it to the full path of `wxc-exec.exe`, and otherwise the first `wxc-exec.exe` on `PATH`.
- **Disk space and downloads.** On the PC used for this guide:

  | What | Where it goes | Size |
  |---|---|---|
  | The image `mcr.microsoft.com/azurelinux/base/core:3.0`, pulled by the NVX agent on the host | The NVX state folder, once for one-shot runs and once more for lifecycle sandboxes (step 7) | 82,842,143 bytes in 3 files for one-shot runs |
  | Everything that the NVX agent keeps after the whole lab: images, templates and records | `%LOCALAPPDATA%\Microsoft\MXC\nvx` | 84 files that use 1,182.2 MiB of the disk |
  | The Hyperlight runtime for Python (step 9), downloaded from `ghcr.io` | `%LOCALAPPDATA%\mxc-hyperlight` | A 13 MiB download that uses 118.6 MiB of the disk |
  | For Rust (step 8), the bundle zip that the crate `aci_edge_sandboxes` downloads from the releases of Azure/aci-edge-sandbox | The program's `target` folder | 26,668,412 bytes |
  | For C# (step 8), the build output with a copy of the bundle | `%TEMP%\l400-08-microvm-hyperlight` | 187 files, 128.1 MiB |

- **For step 8:** Node.js 24 or later with npm, the .NET SDK 8 or later, and Rust through rustup with the Visual Studio C++ build tools, as in [L100-03](../L100-03-sdk-quickstart/README.md). The C# project targets .NET 8 and rolls forward to a newer runtime. The Rust folder has a `rust-toolchain.toml` that makes rustup use Rust 1.93, the version that MXC itself pins ([rust-toolchain.toml L28-L31](https://github.com/microsoft/mxc/blob/v1.3.0/src/rust-toolchain.toml#L28-L31)). The lab's scripts need Node.js too.

You need no administrator rights for the lab itself. Run the commands in PowerShell, in this lab's folder in the repository, `workshops/L400-08-microvm-hyperlight`. Step 1 creates another folder, `C:\mxc-lab-nvx`, which this guide calls the lab folder.

## Steps

### Step 1: Check the PC and set up the lab folder

```powershell
node lab.mjs check
```

On the PC used for this guide, with `wxc-exec.exe` from the release zip:

```text
Windows x64: yes
Hypervisor running: yes
wxc-exec: C:\Users\<user>\mxc\v1.3.0\x64\wxc-exec.exe (1.3.0+6ed7dd96)
  aci-edge-sandboxes beside it: 148 files, 69.5 MiB
Hyperlight python runtime: not installed; run wxc-exec --setup-hyperlight=python
NVX state folder: C:\Users\<user>\AppData\Local\Microsoft\MXC\nvx (not created yet)
Lab folder: C:\mxc-lab-nvx does not exist; run node lab.mjs setup
```

- `Hypervisor running` reads `HypervisorPresent`, as in the prerequisites.
- `aci-edge-sandboxes beside it` counts the files of the bundle. Its `bin` folder has the agent library `aci_edge_agent.dll`, the VM monitor `openvmm.exe` and the image tool `direct-images.exe`, and its `guest` folder has the guest kernel and initramfs. MXC checks the signatures of the three programs when it builds the backend, and "MXC does not repeat signature, certificate-revocation, checksum, inventory or fingerprint checks" at run time ([nvx.md L50-L63](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L50-L63)). Keep the folder as it came.
- `NVX state folder` is where the agent keeps its records, images and templates ([nvx.md L272-L285](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L272-L285)). It does not exist before the first request.
- `Hyperlight python runtime` is for step 9.

Then create the lab folder:

```powershell
node lab.mjs setup
```

```text
Created C:\mxc-lab-nvx: inputs\hello.txt, inputs\probe.sh, secret\token.txt, out\private\p.txt and an empty loop folder.
```

| Host folder | Contents | In `configs\run.json` |
|---|---|---|
| `C:\mxc-lab-nvx\inputs` | `hello.txt` with the line `hello from the host`, and the probe `probe.sh` | Read-only |
| `C:\mxc-lab-nvx\out` | Empty. The probe writes `result.txt` here | Read-write |
| `C:\mxc-lab-nvx\out\private` | `p.txt` with the line `private to the host` | Denied |
| `C:\mxc-lab-nvx\secret` | `token.txt` with the line `lab-token-not-for-the-guest` | Not mapped |
| `C:\mxc-lab-nvx\loop` | Empty. Step 6 uses it | Not mapped |

A fixed folder at the root of `C:` gives the same guest paths on every PC.

### Step 2: Read the request and the probe

[`configs/run.json`](configs/run.json) runs the probe:

```json
{
  "version": "1.1.0-alpha",
  "containment": "microvm",
  "microvm": {
    "image": "mcr.microsoft.com/azurelinux/base/core:3.0"
  },
  "filesystem": {
    "readonlyPaths": [
      "C:\\mxc-lab-nvx\\inputs"
    ],
    "readwritePaths": [
      "C:\\mxc-lab-nvx\\out"
    ],
    "deniedPaths": [
      "C:\\mxc-lab-nvx\\out\\private"
    ]
  },
  "process": {
    "commandLine": "sh /mnt/c/mxc-lab-nvx/inputs/probe.sh",
    "timeout": 60000
  }
}
```

- `containment` selects the backend, and `version` is `1.1.0-alpha`, the contract that has the experimental backends ([L400-04](../L400-04-dev-json-api/README.md)).
- `microvm.image` names the image with its registry. It is the image of the example in [nvx.md L70-L84](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L70-L84). The agent keeps an image by the text of its reference, so a tag keeps naming the content that was pulled first; "Use a version tag or a digest (`repository@sha256:…`) to control what a sandbox boots" ([nvx.md L116-L120](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L116-L120)).
- `filesystem` maps `inputs` read-only and `out` read-write, and denies `out\private`. The guest sees `C:\mxc-lab-nvx\inputs` as `/mnt/c/mxc-lab-nvx/inputs`.
- "Commands run in the guest's POSIX shell, not in a host shell or a Python interpreter" ([nvx.md L106-L107](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L106-L107)), so `commandLine` uses the guest path of the probe.
- There is no `network` section and no `process.cwd`. Steps 4 and 6 show what that means.

[`files/inputs/probe.sh`](files/inputs/probe.sh) prints one line for each question, starting with a label that the verify script reads:

| Label | What the probe does |
|---|---|
| `kernel`, `user`, `pid`, `cwd` | Prints `uname -s`, `id -u`, its process ID and its working folder |
| `environment` | Lists the names of the environment variables |
| `cpus`, `memory` | Prints `nproc` and `MemTotal` from `/proc/meminfo` |
| `network interfaces` | Lists `/sys/class/net` |
| `mapped from C:\mxc-lab-nvx` | Lists `/mnt/c/mxc-lab-nvx` |
| `read inputs/hello.txt` | Prints the file |
| `write inputs/new.txt` | Tries to write to the read-only folder, and prints `written` or the error |
| `write out/result.txt` | Writes `written by the guest` to the read-write folder |
| `list out` | Lists the read-write folder |
| `read out/private/p.txt` | Tries to read the file in the denied folder |
| `read secret/token.txt` | Tries to read the file in the folder that the request does not map |

### Step 3: See what MXC and the NVX agent refuse

Run the request without `--experimental`:

```powershell
wxc-exec.exe configs\run.json
```

```text
SECTION: Request simplified
Script code length: 37
Working directory:
Script timeout: 60000
Container name: (assigned by the backend)
{"error":{"code":"backend_unavailable","message":"the 'microvm' backend is experimental; enable experimental features to use it"}}
```

The exit code is -1. MXC refuses an experimental backend without the opt-in, whatever the contract version ([experimental.rs L19-L33](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/experimental.rs#L19-L33)). The `SECTION` lines describe the request; `wxc-exec` prints them first.

`--probe` with a request answers only for ProcessContainer ([L200-05](../L200-05-pre-run-checks/README.md)):

```powershell
wxc-exec.exe --experimental --probe configs\run.json
```

```text
{"error":{"code":"unsupported_containment","message":"request-aware probe supports only ProcessContainer containment; got microvm"}}
```

An image without a registry host is refused when MXC reads the request, with exit code 1. The image `python:3.12-alpine` is the example of what not to write in [nvx.md L109-L112](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L109-L112), and the contract's schema refuses it too ([mxc-config.schema.1.1.0-alpha.json L541-L545](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/dev/mxc-config.schema.1.1.0-alpha.json#L541-L545)), so the file is named `.invalid.json`:

```powershell
wxc-exec.exe --experimental configs\refuse-image.invalid.json
```

```text
Configuration parse error: Invalid one-shot request: Invalid configuration at `microvm.image`: microvm.image must include a registry host and image repository, such as docker.io/library/python:3.12-alpine at line 6 column 3
{"error":{"code":"malformed_request","message":"Configuration parse error: Invalid one-shot request: Invalid configuration at `microvm.image`: microvm.image must include a registry host and image repository, such as docker.io/library/python:3.12-alpine at line 6 column 3"}}
```

MXC checks the process settings and the UI section itself, "before bundle discovery" ([nvx.md L185-L188](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L185-L188)):

```powershell
foreach ($name in 'refuse-cwd', 'refuse-env', 'refuse-proxy-env', 'refuse-timeout', 'refuse-ui') { wxc-exec.exe --experimental "configs\$name.json" }
```

Each request prints an empty line and an error with the code `policy_validation`, and exits with 1:

| Request | What it asks for | Message | Docs and code |
|---|---|---|---|
| `refuse-cwd.json` | `process.cwd` set to the host folder `C:\mxc-lab-nvx\out` | `NVX process.cwd must be an absolute POSIX guest path` | [nvx.md L173-L176](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L173-L176), [policy.rs L221](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/nvx/policy.rs#L221) |
| `refuse-env.json` | `process.env` without `inheritDefaultEnv` | `NVX process.env requires inheritDefaultEnv=true` | [nvx.md L178-L179](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L178-L179), [policy.rs L232](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/nvx/policy.rs#L232) |
| `refuse-proxy-env.json` | `https_proxy` in `process.env` | `NVX rejects proxy environment variables; use runtimeConfig.networkProxy` | [nvx.md L185-L186](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L185-L186), [policy.rs L261](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/nvx/policy.rs#L261) |
| `refuse-timeout.json` | `process.timeout` of 3,600,001 ms | `NVX process.timeout must not exceed 3600000 ms (one hour)` | [nvx.md L153](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L153), [policy.rs L207](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/nvx/policy.rs#L207) |
| `refuse-ui.json` | A `ui` section | `NVX does not support UI policy` | [nvx.md L158](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L158), [policy.rs L187](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/nvx/policy.rs#L187) |

The NVX agent in the bundle checks the folders and the network. MXC puts `NVX signed bundled agent:` and a space before the agent's message ([crate_runtime.rs L157](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/nvx/crate_runtime.rs#L157)):

```powershell
foreach ($name in 'refuse-relative', 'refuse-missing', 'refuse-ro-in-rw', 'refuse-icmp', 'refuse-proxy-53', 'refuse-proxy-alone') { wxc-exec.exe --experimental "configs\$name.json" }
```

Each prints an empty line and an error with the code `policy_validation`, and exits with 1. The message starts with `NVX signed bundled agent:` and a space, followed by:

| Request | What it asks for | The agent's message |
|---|---|---|
| `refuse-relative.json` | The read-only folder `inputs`, without a drive | `malformed_request: filesystem.readonlyPaths must be an absolute host path: inputs` |
| `refuse-missing.json` | A read-only folder that does not exist | `policy_validation: filesystem.readonlyPaths entry C:\\mxc-lab-nvx\\does-not-exist is not accessible` |
| `refuse-ro-in-rw.json` | `out` read-write, and `out\private` read-only | `policy_validation: filesystem.readonlyPaths entry C:\\mxc-lab-nvx\\out\\private lies inside the filesystem.readwritePaths entry C:\\mxc-lab-nvx\\out, where the host cannot keep it read-only; instead, map that directory read-only and the paths in it that the guest writes read-write` |
| `refuse-icmp.json` | An egress rule for ICMP only | `policy_validation: OpenVMM cannot select ICMP by itself` |
| `refuse-proxy-53.json` | A proxy on port 53 | `policy_validation: a network proxy needs a port other than 53, where OpenVMM answers DNS at the guest's gateway` |
| `refuse-proxy-alone.json` | A proxy without a `network` section | `policy_validation: a network proxy needs a network section whose egress default is deny` |

The first time on a PC, the agent also printed this before it refused `refuse-missing.json`, and that request took several seconds, while the other refused requests took about 0.1 to 0.3 seconds:

```text
aci_edge_agent: template store C:\Users\<user>\AppData\Local\Microsoft\MXC\nvx\9baec7d3010350b3\templates: captured generation 1 of the noNic template in 1244 ms
aci_edge_agent: template store C:\Users\<user>\AppData\Local\Microsoft\MXC\nvx\9baec7d3010350b3\templates: captured generation 2 of the nic template in 1307 ms
```

A template is a snapshot of a booted guest, and later MicroVMs are cloned from it ([nvx.md L304-L310](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L304-L310)). The agent prints the capture on standard error ([nvx.md L348-L349](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L348-L349)). On 2026-12-26, this guide ran `refuse-missing.json` alone, without the state folder. The agent captured the two templates and pulled the image (82,842,143 bytes in 3 files) before it refused the missing folder, 5.63 seconds after the start. The docs say that "Request validation and host probing precede capture" ([nvx.md L326-L327](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L326-L327)), but in v1.3.0 the agent's folder checks came after both.

A dry run "checks the signed bundle's capabilities and native request validation without probing or starting a VM" ([nvx.md L127-L130](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L127-L130)):

```powershell
foreach ($name in 'run', 'refuse-cwd', 'refuse-icmp', 'refuse-missing', 'refuse-ro-in-rw') { wxc-exec.exe --experimental --dry-run "configs\$name.json" }
```

For `run.json`:

```text
SECTION: Request simplified
Script code length: 37
Working directory:
Script timeout: 60000
Container name: (assigned by the backend)
Runner completed in 45ms
Dry run completed. Result: validation passed
```

| Request | Dry run | Run |
|---|---|---|
| `run.json` | Passes, exit code 0 | Runs (step 4) |
| `refuse-cwd.json` | Fails with MXC's message, exit code 1 | Refused |
| `refuse-icmp.json` | Fails with the agent's message, exit code 1 | Refused |
| `refuse-missing.json` | Passes, after `WARNING: filesystem path 'C:\mxc-lab-nvx\does-not-exist' (in 'readonlyPaths') does not exist on the host; the backend may fail at mount time` | Refused |
| `refuse-ro-in-rw.json` | Passes | Refused |

So a dry run asks MXC and the agent about the settings and the network, but not about the folders. The agent checks the folders only when it runs the request.

### Step 4: Run the probe in a MicroVM

```powershell
wxc-exec.exe --experimental --log-file "$env:TEMP\l400-08.log" configs\run.json
```

```text
kernel: Linux
user: 0
pid: 1
cwd: /
environment: PATH PWD SHLVL _
cpus: 1
memory: 241492 kB
network interfaces: lo
mapped from C:\mxc-lab-nvx: inputs out
read inputs/hello.txt: hello from the host
write inputs/new.txt: /mnt/c/mxc-lab-nvx/inputs/probe.sh: line 17: /mnt/c/mxc-lab-nvx/inputs/new.txt: Read-only file system
write out/result.txt: written
list out: result.txt
read out/private/p.txt: cat: /mnt/c/mxc-lab-nvx/out/private/p.txt: Permission denied
read secret/token.txt: cat: /mnt/c/mxc-lab-nvx/secret/token.txt: No such file or directory
```

The exit code is 0. The run took 0.68 seconds, from the start of `wxc-exec` to its end, after the preparation of step 3.

| Lines | What they show |
|---|---|
| `kernel`, `user`, `pid` | The probe runs in Linux, as user ID 0 of the guest, and as the guest's process 1 |
| `cwd` | Without `process.cwd`, the guest's default working folder ([nvx.md L173-L174](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L173-L174)) |
| `environment` | The guest's default environment. No variable of the host arrives |
| `cpus`, `memory` | "one virtual processor and 256 MiB of memory" ([nvx.md L307-L308](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L307-L308)). `MemTotal` is the "Total usable RAM (i.e., physical RAM minus a few reserved bits and the kernel binary code)" ([proc_meminfo(5)](https://man7.org/linux/man-pages/man5/proc_meminfo.5.html)), so it shows less than 256 MiB |
| `network interfaces` | Only the loopback `lo`: without a `network` section the guest has no network card (step 6) |
| `mapped from C:\mxc-lab-nvx` | Only the two mapped folders. `secret` and `loop` are not there |
| `read` and `write` lines | `inputs` is read-only. `out` is writable, and its listing does not show the denied `private` folder: "OpenVMM hides denied entries in the exported host tree" ([nvx-integration.md L841-L842](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/nvx-integration.md?plain=1#L841-L842)). A read of the file in it is still denied. `secret` does not exist in the guest |

The host sees what the guest wrote, and nothing in the read-only folder:

```powershell
Get-Content C:\mxc-lab-nvx\out\result.txt
Test-Path C:\mxc-lab-nvx\inputs\new.txt
```

```text
written by the guest
False
```

"Read-write mappings are live. A guest write changes the mapped host file immediately." ([nvx-integration.md L841-L842](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/nvx-integration.md?plain=1#L841-L842)).

`--log-file` records how each VM booted ([nvx.md L369-L371](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L369-L371)). Run the request a second time, without its output, and read the log:

```powershell
wxc-exec.exe --experimental --log-file "$env:TEMP\l400-08.log" configs\run.json | Out-Null
Select-String -Path "$env:TEMP\l400-08.log" -Pattern 'NVX sandbox started: ' | ForEach-Object { $_.Line }
```

Here the long hexadecimal values are shortened, and the time of each phase is left out:

```text
[1798213427] NVX sandbox started: {"bootMilliseconds":257,"bootMode":"clone","guestBuildId":"2e4b0ba3…","phases":{…},"template":{"class":"noNic","generation":1,"key":"80f10c91…"}}
[1798213430] NVX sandbox started: {"bootMilliseconds":327,"bootMode":"clone","guestBuildId":"2e4b0ba3…","phases":{…},"template":{"class":"noNic","generation":1,"key":"80f10c91…"}}
```

- Both VMs were cloned from the template `noNic` that step 3 captured, in 257 and 327 milliseconds. The second run took 0.81 seconds in all.
- The number in brackets is the time in seconds since 1970 ([logger.rs L355-L368](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/logger.rs#L355-L368)). `--log-file` appends to the file ([logger.rs L90](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/logger.rs#L90)), so the log has a line for each run. [12 Diagnostics and telemetry](../../docs/en/architecture/12-diagnostics-and-telemetry.md#--log-file) describes the log.

### Step 5: Exit codes, output, time and memory

Five small requests show how a one-shot run ends:

```powershell
wxc-exec.exe --experimental configs\exit.json
wxc-exec.exe --experimental configs\order.json
wxc-exec.exe --experimental configs\env.json
wxc-exec.exe --experimental configs\pid1.json
wxc-exec.exe --experimental configs\timeout.json
```

| Request | The command | What `wxc-exec` printed | Exit code |
|---|---|---|---|
| `exit.json` | Prints a line and runs `exit 42` | `the command ends with exit 42` | 42 |
| `order.json` | Prints `out 1`, then `err 1` to standard error, waits 2 seconds, and prints `out 2` | `out 1`, `out 2` and `err 1`, all at the end, after 2.63 seconds | 0 |
| `env.json` | Sets `process.cwd` to `/tmp`, and `process.env` to `LAB=set by the request` with `inheritDefaultEnv` | `/tmp`, `LAB=set by the request` and `variables: LAB PATH PWD SHLVL _` | 0 |
| `pid1.json` | Prints its process ID, and sends itself `kill -9` | `pid 1` and `still running after kill -9` | 0 |
| `timeout.json` | `sleep 120` with a timeout of 5 seconds | After 5.49 seconds, an empty line and `{"error":{"code":"backend_error","message":"NVX workload timed out"}}` | -1 |

- The exit code of the command becomes the exit code of `wxc-exec`.
- `wxc-exec` collects the output of a one-shot MicroVM and prints it when the run ends: first the standard output, then the standard error ([main.rs L1623-L1630](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1623-L1630)). Lifecycle `exec` in step 7 and the SDK's spawn in step 8 hand over each line while the command runs.
- `process.env` adds variables to the guest's default environment ([nvx.md L178-L183](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L178-L183)), and `process.cwd` is a guest path.
- The command runs as process 1, and `kill -9` does not end it. In Linux, "The only signals that can be sent to process ID 1, the init process, are those for which init has explicitly installed signal handlers" ([kill(2)](https://man7.org/linux/man-pages/man2/kill.2.html#NOTES)). A command that relies on such signals behaves differently from a shell on a Linux PC.
- "A workload timeout preserves captured partial output and tears down the create-and-run container" ([nvx.md L247-L248](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L247-L248)).

[`configs/memory.json`](configs/memory.json) asks for 512 MiB with `microvm.provision.memoryMib`:

```powershell
wxc-exec.exe --experimental --log-file "$env:TEMP\l400-08-memory.log" configs\memory.json
Select-String -Path "$env:TEMP\l400-08-memory.log" -Pattern 'NVX sandbox started: ' | ForEach-Object { $_.Line }
```

Shortened in the same way:

```text
499156 kB
1
[1798213457] NVX sandbox started: {"bootMilliseconds":436,"bootMode":"cold","coldReason":"memory-above-capacity","guestBuildId":"2e4b0ba3…","phases":{…}}
```

The guest has more memory, and the VM booted cold instead of from a template: "A request with another `microvm.provision.memoryMib` value cold boots with the requested resources instead" ([nvx.md L308-L310](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L308-L310)).

### Step 6: The network

Three requests run the same commands in the guest: list the network interfaces and the name server, look up `example.com`, and open TCP connections to `1.1.1.1` and `1.0.0.1` with a limit of 3 seconds each.

```powershell
foreach ($name in 'net-none', 'net-allow', 'net-rule') { wxc-exec.exe --experimental "configs\$name.json" }
```

```text
interfaces: lo
name server:
look up example.com: not found
tcp 1.1.1.1/80: failed at once (exit 1)
tcp 1.1.1.1/443: failed at once (exit 1)
tcp 1.0.0.1/443: failed at once (exit 1)
interfaces: eth0 lo
name server: 10.0.0.1
look up example.com: found
tcp 1.1.1.1/80: connected
tcp 1.1.1.1/443: connected
tcp 1.0.0.1/443: connected
interfaces: eth0 lo
name server:
look up example.com: not found
tcp 1.1.1.1/80: no answer in 3 s
tcp 1.1.1.1/443: connected
tcp 1.0.0.1/443: no answer in 3 s
```

| Request | Its `network` section | What the guest got | Time |
|---|---|---|---|
| `net-none.json` | None | Only `lo`. Every connection fails at once | 0.55 s |
| `net-allow.json` | `egress.default` `allow` | A network card, `eth0`, and the name server `10.0.0.1`. Every connection works | 1.02 s |
| `net-rule.json` | `egress.default` `deny`, and one rule that allows TCP port 443 to `1.1.1.1/32` | A network card and no name server. Only the allowed connection works, and the others get no answer | 6.8 s |

The exit codes are 0: the commands report what failed. Egress defaults and CIDR, protocol and port rules are in [nvx.md L156](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L156), and [L200-02](../L200-02-network-policy/README.md) explains the network policy of MXC.

**A proxy on the host.** `runtimeConfig.networkProxy` gives the guest a proxy, and "Proxy environment variables remain rejected" in the request ([nvx.md L157](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L157)). The lab has a small proxy that answers every request itself, forwards nothing, and prints what it was asked. In a second PowerShell window, in the lab's folder:

```powershell
node lab.mjs proxy
```

```text
The proxy listens on 127.0.0.1:47080. In another terminal, run wxc-exec --experimental configs\net-proxy.json. Press Ctrl+C to stop the proxy.
```

In the first window:

```powershell
wxc-exec.exe --experimental configs\net-proxy.json
```

```text
proxy variables: HTTPS_PROXY=http://10.0.0.1:47080 HTTP_PROXY=http://10.0.0.1:47080 NO_PROXY=localhost,127.0.0.1 http_proxy=http://10.0.0.1:47080 https_proxy=http://10.0.0.1:47080 no_proxy=localhost,127.0.0.1
answered by the proxy on the host, which forwards nothing: http://example.com/asked-by-the-guest
curl through the proxy: exit 0
tcp 1.1.1.1/80: blocked
```

The proxy's window shows the request:

```text
proxy: GET http://example.com/asked-by-the-guest (Host: example.com)
```

- The request names the proxy as `http://127.0.0.1:47080` on the host. In the guest, the proxy variables point at `10.0.0.1:47080`, the address that was the name server in `net-allow.json`, and `curl` used them.
- The request has `egress.default` `deny`, so a direct connection to `1.1.1.1` is blocked. Without a `network` section, the agent refuses the proxy (step 3).
- The lab's proxy refuses `CONNECT`, so the lab shows a plain HTTP request only.

Press Ctrl+C in the proxy's window to stop it.

**The host's loopback.** "Host-loopback allow makes guest listeners reachable on the same host loopback port" ([nvx.md L156](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L156)). [`configs/loopback-allow.json`](configs/loopback-allow.json) starts a TLS listener on port 47443 in the guest, with `openssl s_server` and a certificate that it makes for itself, and maps the `loop` folder read-write, so that the guest can say when it is ready and the host can tell it to stop. Its `network` section has `ingress.hostLoopback` `allow`; [`configs/loopback-deny.json`](configs/loopback-deny.json) is the same with `deny`. `lab.mjs` runs one of them, waits until the listener is ready, and connects to `127.0.0.1:47443` on the host three times, without checking the certificate:

```powershell
node lab.mjs loopback allow
node lab.mjs loopback deny
```

```text
Running wxc-exec --experimental configs\loopback-allow.json …
The guest's listener is ready. Connecting to 127.0.0.1:47443 on this PC:
  attempt 1: answered by openssl s_server (4897 bytes)
  attempt 2: answered by openssl s_server (4897 bytes)
  attempt 3: answered by openssl s_server (4897 bytes)
wxc-exec exited with 0. What the guest printed:
  guest: listened on port 47443 until loop/stop appeared
Running wxc-exec --experimental configs\loopback-deny.json …
The guest's listener is ready. Connecting to 127.0.0.1:47443 on this PC:
  attempt 1: failed: ECONNREFUSED
  attempt 2: failed: ECONNREFUSED
  attempt 3: failed: ECONNREFUSED
wxc-exec exited with 0. What the guest printed:
  guest: listened on port 47443 until loop/stop appeared
```

With `allow`, a program on the host reaches the guest's listener at the same port on `127.0.0.1`. With `deny`, nothing listens there for the host.

### Step 7: The lifecycle, phase by phase

A lifecycle sandbox keeps one MicroVM for several commands. [`configs/session.provision.json`](configs/session.provision.json) maps the same two folders as `run.json`. It has no `process`, and `wxc-exec` adds the phase and the ID ([CONTRIBUTING](../../CONTRIBUTING.md#mxc-request-files)):

<!-- mxc-config: phase=provision -->
```json
{
  "version": "1.1.0-alpha",
  "containment": "microvm",
  "microvm": {
    "image": "mcr.microsoft.com/azurelinux/base/core:3.0"
  },
  "filesystem": {
    "readonlyPaths": [
      "C:\\mxc-lab-nvx\\inputs"
    ],
    "readwritePaths": [
      "C:\\mxc-lab-nvx\\out"
    ]
  }
}
```

Provision the sandbox, keep its ID, and look at the state folder:

```powershell
$id = (wxc-exec.exe --experimental --operation provision configs\session.provision.json | ConvertFrom-Json).result.sandboxId
$id
(Get-ChildItem "$env:LOCALAPPDATA\Microsoft\MXC\nvx" -Directory).Name
```

```text
microvm:<32 hexadecimal digits>
9baec7d3010350b3
aci
<the 32 digits of the ID>
images
seals
```

- The ID is `microvm:` and 32 hexadecimal digits. Treat it as private to you: the docs call a container ID sensitive and ask to keep it out of logs and telemetry ([nvx.md L229-L245](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L229-L245)).
- The folder named with the 32 digits of the ID belongs to the sandbox. The names are listed in alphabetical order, so the place of that folder in the list depends on its digits.
- `9baec7d3010350b3` is the folder of the one-shot runs. Its name is the first 16 hexadecimal digits of the SHA-256 of the bundle's manifest ([nvx.md L272-L277](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L272-L277)). Lifecycle sandboxes use the folder above it, the "separate, unversioned root" ([nvx.md L289-L292](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L289-L292)), with its own images and templates ([nvx.md L326-L328](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L326-L328)). So `provision` pulled the image again, and took a few seconds the first time.

Start it:

```powershell
wxc-exec.exe --experimental --operation start --container-id $id configs\session.start.json
```

The first time, the lifecycle root captures its own templates:

```text
aci_edge_agent: template store C:\Users\<user>\AppData\Local\Microsoft\MXC\nvx\templates: captured generation 1 of the noNic template in 1414 ms
aci_edge_agent: template store C:\Users\<user>\AppData\Local\Microsoft\MXC\nvx\templates: captured generation 2 of the nic template in 1489 ms
{"result":{}}
```

That `start` took 2.43 seconds. When the templates existed, `start` took 0.5 seconds.

Each `exec` request has only `version` and `process`. [`configs/note.exec.json`](configs/note.exec.json) writes a note to `/root` in the guest, and prints the guest's boot ID, its process ID and the host's file:

<!-- mxc-config: phase=exec -->
```json
{
  "version": "1.1.0-alpha",
  "process": {
    "commandLine": "echo 'written by the first exec' > /root/note.txt; echo \"boot $(cat /proc/sys/kernel/random/boot_id)\"; echo \"pid $$\"; cat /mnt/c/mxc-lab-nvx/inputs/hello.txt",
    "timeout": 30000
  }
}
```

[`configs/read.exec.json`](configs/read.exec.json) prints the boot ID and the note, or `no note`:

```powershell
wxc-exec.exe --experimental --operation exec --container-id $id configs\note.exec.json
wxc-exec.exe --experimental --operation exec --container-id $id configs\read.exec.json
```

```text
boot <boot ID 1>
pid 1
hello from the host
boot <boot ID 1>
written by the first exec
```

The two commands ran in the same VM: the boot ID is the same, and the second one read the note. Here the boot IDs, which are GUIDs, are replaced with `<boot ID 1>` and `<boot ID 2>`.

Then a command that writes to both outputs, and one that runs longer than its timeout of 3 seconds:

```powershell
wxc-exec.exe --experimental --operation exec --container-id $id configs\stream.exec.json
wxc-exec.exe --experimental --operation exec --container-id $id configs\timeout.exec.json
wxc-exec.exe --experimental --operation exec --container-id $id configs\read.exec.json
```

```text
out 1
err 1
out 2

{"error":{"code":"backend_error","message":"NVX relayed exec timed out; workload deadline elapsed"}}
boot <boot ID 1>
written by the first exec
```

- `stream.exec.json` is the command of `order.json` in step 5. Here `out 1` and `err 1` appeared at once, and `out 2` two seconds later: a lifecycle `exec` hands over each line while the command runs.
- `timeout.exec.json` ended after 3.14 seconds with exit code -1, after an empty line. The next `exec` ran in the same VM, with the note: the timeout ended the command, not the VM. "Live execution starts its workload deadline only after the VM has started and the native exec operation begins" ([nvx.md L248-L249](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L248-L249)).

An `exec` cannot change the policy, and `exec` after `stop` fails:

```powershell
wxc-exec.exe --experimental --operation exec --container-id $id configs\network.exec.json
wxc-exec.exe --experimental --operation stop --container-id $id configs\session.stop.json
wxc-exec.exe --experimental --operation exec --container-id $id configs\read.exec.json
```

```text

{"error":{"code":"policy_validation","message":"MicroVM network policy is fixed at provision"}}
{"result":{}}

{"error":{"code":"not_started","message":"NVX exec failed; native error detail withheld to protect potentially sensitive proxy configuration"}}
```

- `network.exec.json` has a `network` section: the network policy is "fixed at provision" ([nvx.md L148](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L148), [policy.rs L144-L152](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/nvx/policy.rs#L144-L152)). Exit code 1.
- After `stop`, `exec` fails with `not_started` and exit code 1. For calls on an existing container, "native error details are withheld because the call cannot determine whether the prior provision request included proxy credentials" ([nvx.md L225-L227](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L225-L227)).

Start the sandbox again, read the note, and remove the sandbox:

```powershell
wxc-exec.exe --experimental --operation start --container-id $id configs\session.start.json
wxc-exec.exe --experimental --operation exec --container-id $id configs\read.exec.json
wxc-exec.exe --experimental --operation stop --container-id $id configs\session.stop.json
wxc-exec.exe --experimental --operation deprovision --container-id $id configs\session.deprovision.json
(Get-ChildItem "$env:LOCALAPPDATA\Microsoft\MXC\nvx" -Directory).Name
```

```text
{"result":{}}
boot <boot ID 2>
no note
{"result":{}}
{"result":{}}
9baec7d3010350b3
aci
images
seals
templates
templates-placeholder
```

The second `start` booted a new VM, with another boot ID and without the note: "Each start creates a separate VM" ([nvx.md L306](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L306)). What the guest writes to a mapped folder stays on the host. After `deprovision`, the sandbox's folder is gone.

Each phase was a separate `wxc-exec` process. "Separate executor invocations can therefore perform lifecycle operations sequentially after each preceding invocation exits" ([nvx.md L342-L343](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L342-L343)). The verify script also checks `exec` before `start` (`not_started`), `start` twice (`already_started`), `stop` twice (`already_stopped`), `exec` after `deprovision` (`stale_id`) and an ID that is not 32 hexadecimal digits (`malformed_id`).

### Step 8: The same through the SDKs

The lab's programs in TypeScript, C# and Rust do steps 4 to 7 in short, and ask for Hyperlight. The typed V1 API has no MicroVM, so they send complete request JSON to the development JSON API, `V1.Dev`, with the opt-in as an argument ([nvx.md L144-L145](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L144-L145)):

| | TypeScript | C# | Rust |
|---|---|---|---|
| The opt-in | `{ experimental: true }` | `new Dev.JsonOptions { Experimental = true }` | `JsonOptions { experimental: true }` |
| Run and collect | `runJson` | `Dev.MxcContainer.RunJsonAsync` | `dev::run_json` |
| Run and read while it runs | `spawnJson` | `Dev.MxcContainer.SpawnJsonAsync` | `dev::spawn_json` |
| The lifecycle | `provisionContainerJson`, `startContainerJson`, `runInContainerJson`, `stopContainerJson`, `deprovisionContainerJson` | `ProvisionContainerJsonAsync`, `StartContainerJsonAsync`, `RunInContainerJsonAsync`, `StopContainerJsonAsync`, `DeprovisionContainerJsonAsync` in `Dev.MxcLifecycle` | `dev::provision_container_json`, `start_container_json`, `run_in_container_json`, `stop_container_json`, `deprovision_container_json` |
| The NVX bundle | The optional dependency `@microsoft/mxc-sdk-nvx-runtime-win32-x64` | The package `Microsoft.Mxc.Sdk.Nvx.Runtime`, on Windows x64 | The feature `microvm` of `mxc-sdk`, which brings the crate `aci_edge_sandboxes` |

The lifecycle requests of the SDKs carry `phase` and `sandboxId` in the JSON, which `wxc-exec` adds from its arguments in step 7. The programs write to `workspace\out` in their own folder.

Run the program in your language from PowerShell:

TypeScript:

```powershell
cd node
npm ci
node microvm-sdk.ts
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

`npm ci` ends with a warning about install scripts, which [L100-03](../L100-03-sdk-quickstart/README.md#2-run-the-program) explains. The C# build puts its output in `%TEMP%\l400-08-microvm-hyperlight` instead of the project's folder (When a step fails). The Rust build downloads the bundle, as in the prerequisites.

The TypeScript program printed this on the PC used for this guide. The C# and Rust programs print the same lines:

```text
L400-08 MicroVM and Hyperlight through the SDK on windows x64

Part 1. The opt-in
1. Run a MicroVM request without the opt-in: MXC error backend_unavailable
   the 'microvm' backend is experimental; enable experimental features to use it

Part 2. Create and run
2. Capture a command that writes to stdout and stderr, then exits 3: exit 3
   from the guest
   Linux
   to stderr
3. Spawn a command that prints a line, sleeps 2 s and prints another: exit 0
   first
   second (1 s or more after first)
   to stderr

Part 3. One MicroVM for several commands
4. Provision, with workspace/out read-write: {"result":{"sandboxId":"microvm:<32 hexadecimal digits>"}}
5. Start: {"result":{}}
6. Exec: note the boot ID and a line in /root, write guest.txt to workspace/out, and exit 4: exit 4
7. Exec: compare the boot ID, and read the note: exit 0
   the same boot as exec 1
   written by the first exec
8. Stop: {"result":{}}
9. Deprovision: {"result":{}}
   the host reads workspace/out/guest.txt: from the guest

Part 4. Hyperlight
10. Run a Hyperlight request through the SDK: MXC error unsupported_containment
   the mxc engine does not yet support streaming for the 'hyperlight' backend

ok 1 - MicroVM needs an opt-in that the JSON cannot give (step 1: MXC error backend_unavailable: the 'microvm' backend is experimental; enable experimental features to use it)
ok 2 - a captured run returns the output and the exit code at the end (step 2: exit 3, from the guest, Linux, to stderr)
ok 3 - a spawned run hands over each line while the command runs (step 3: exit 0, first, second (1 s or more after first), to stderr)
ok 4 - a provisioned MicroVM keeps its state from one exec to the next, and its mapped folder reaches the host (step 7: the same boot, and the note from step 6; the host read guest.txt)
ok 5 - the SDK cannot run Hyperlight in MXC 1.3.0 (step 10: MXC error unsupported_containment: the mxc engine does not yet support streaming for the 'hyperlight' backend)
5 checks: 5 passed, 0 failed, 0 not run
```

- The programs print the sandbox ID as `<32 hexadecimal digits>`.
- Step 10: the SDKs of MXC 1.3.0 cannot run Hyperlight. They answer with the error of the engine's streaming dispatch, which has no case for Hyperlight ([dispatch.rs L80-L97](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/dispatch.rs#L80-L97)). A Rust program built with the feature `hyperlight` of `mxc-sdk` got the same answer from `dev::run_json` and `dev::spawn_json`. Step 9 runs Hyperlight with `wxc-exec`.

### Step 9: Hyperlight

Hyperlight needs a runtime image, which `--setup-hyperlight` downloads and warms once ([hyperlight-backend.md L77-L101](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L77-L101)). The lab uses the runtime `python`, "CPython 3.12" ([hyperlight-backend.md L66](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L66)):

```powershell
wxc-exec.exe --setup-hyperlight=python
```

Here the digest of the layer is shortened:

```text
hyperlight setup: pulling ghcr.io/hyperlight-dev/hyperlight-unikraft/python:initrd-v0.21.0
hyperlight setup: downloading ghcr.io/hyperlight-dev/hyperlight-unikraft/python:initrd-v0.21.0 layer sha256:79215ef4… (13 MiB)
hyperlight: booting "C:\\Users\\<user>\\AppData\\Local\\mxc-hyperlight\\python\\initrd.cpio" to warm a snapshot
hyperlight: warm-up took 2530.1ms; snapshot at "C:\\Users\\<user>\\AppData\\Local\\mxc-hyperlight\\python\\snapshot"
hyperlight setup: image home ready at "C:\\Users\\<user>\\AppData\\Local\\mxc-hyperlight"
```

It took 6.06 seconds. "The kernel is embedded in the crate, so nothing else is downloaded" ([hyperlight-backend.md L88-L89](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L88-L89)). Run a second time, it prints `hyperlight: python snapshot already present at "…\\python\\snapshot"; nothing to do (pass --force to rebuild)`. Write `=` before the runtime's name: with a space, `wxc-exec` takes the name for a request file and refuses ([main.rs L1061-L1069](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1061-L1069)).

[`configs/hyperlight.json`](configs/hyperlight.json) has Python source in `commandLine`, and maps the same two folders as `run.json`. Without `--experimental`, it fails like step 3, with `Script code length: 708` and `backend_unavailable` for `'hyperlight'`. With it:

```powershell
wxc-exec.exe --experimental configs\hyperlight.json
Get-Content C:\mxc-lab-nvx\out\hyperlight.txt
```

```text
python 3.12.15 on Unikraft
mapped under /host: inputs out
read inputs/hello.txt: hello from the host
write inputs/new.txt: OSError 30
write out/hyperlight.txt: written
to stderr
two seconds later
written by the Hyperlight guest
```

- The run took 2.16 seconds, with exit code 0. The guest restores the snapshot of the setup on every run ([hyperlight-backend.md L112-L114](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L112-L114)).
- A mapped folder appears "in the guest at `/host/<basename>`", and a read-only one is enforced by "the guest kernel and the host" ([hyperlight-backend.md L129-L130](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L129-L130)): the write to `inputs` failed.
- `to stderr` went to standard error, and `two seconds later` appeared two seconds after the other lines: the guest's output goes straight to the console of `wxc-exec` ([hyperlight-backend.md L120](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L120)).

Five more requests show what Hyperlight does not take:

```powershell
wxc-exec.exe --experimental configs\hl-env.json
wxc-exec.exe --experimental configs\hl-file.json
foreach ($name in 'hl-network', 'hl-cwd', 'hl-denied-inside') { wxc-exec.exe --experimental "configs\$name.json" }
```

| Request | What it asks for | What happened | Exit code |
|---|---|---|---|
| `hl-env.json` | `process.env` with `LAB=set by the request`, and Python prints `LAB` | `LAB = None`: the variable did not arrive, and nothing said so | 0 |
| `hl-file.json` | A file, `inputs\hello.txt`, as a read-only path | `backend_error`: `hyperlight runtime error: restore hyperlight snapshot: cannot open the host directory \\\\?\\C:\\mxc-lab-nvx\\inputs\\hello.txt for the guest mount /host/hello.txt: The directory name is invalid. (os error 267)` | -1 |
| `hl-network.json` | A `network` section | `policy_validation`: `network.egress.default is not supported by the selected backend` | 1 |
| `hl-cwd.json` | `process.cwd` | `policy_validation`: `hyperlight policy error: workingDirectory is not supported by the hyperlight backend -- guest has its own filesystem namespace` | 1 |
| `hl-denied-inside.json` | `out` read-write, and `out\private` denied | `policy_validation`: `hyperlight policy error: deniedPaths entry \"C:\\\\mxc-lab-nvx\\\\out\\\\private\" overlaps allow list path \"C:\\\\mxc-lab-nvx\\\\out\"; Hyperlight cannot safely expose overlapping allowed and denied host paths` | 1 |

The docs list the fields that Hyperlight takes, and say that `network` and `workingDirectory` are "Rejected at preflight" and that denied paths are checked against the two lists ([hyperlight-backend.md L122-L136](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L122-L136)). They do not mention `process.env`, which was ignored, and they speak of directories: a file was not refused before the run, but failed when the snapshot was restored.

## Expected output

| Step | What you see |
|---|---|
| 1. Check and set up | Windows x64, a running hypervisor, `wxc-exec` with 148 files beside it, no Hyperlight runtime and no NVX state yet. Then `C:\mxc-lab-nvx` with `inputs`, `out`, `secret` and `loop` |
| 2. Read | A request that maps two folders and denies one, with an image and without a network section, and a probe that prints labeled lines |
| 3. Refused | `backend_unavailable` without `--experimental`, `unsupported_containment` from the probe, `malformed_request` for the image, and `policy_validation` for five settings that MXC checks and six that the agent checks. The first time, the templates are captured. The dry run passes the two folder requests |
| 4. The probe | Linux, user 0, process 1, one CPU and less than 256 MiB, only `lo`, the two mapped folders, read-only enforced, the denied folder hidden and unreadable, the unmapped folder absent. The log shows two clones of the template `noNic` |
| 5. Exit codes and more | Exit code 42, output printed at the end, `/tmp` and `LAB`, `kill -9` without effect on process 1, a timeout with -1, and a cold boot with more memory |
| 6. The network | No network, all of it, or one rule; a proxy whose variables point at `10.0.0.1`; the host's loopback answered with `allow` and refused with `deny` |
| 7. The lifecycle | An ID, a start that captures templates the first time, the same VM for every `exec`, lines handed over at once, a timeout that leaves the VM, the network fixed at provision, `not_started` after `stop`, and a new VM after the second `start` |
| 8. The SDKs | `5 checks: 5 passed, 0 failed, 0 not run` in each language, including the refusal of Hyperlight |
| 9. Hyperlight | Python 3.12.15 on Unikraft with the two folders under `/host`, a read-only folder enforced, and output as it comes. `process.env` ignored, a file refused at restore, and three settings refused before the run |

## Checkpoints

- Allowed: existing host folders by their absolute path, read-only or read-write, at `/mnt/c/…` in the guest; a denied folder inside a read-write one; `process.cwd` as a guest path; `process.env` with `inheritDefaultEnv`; a timeout of up to one hour; more memory, which boots cold; egress `allow`, or `deny` with a rule for TCP; a proxy on the host with egress `deny`; the host's loopback; one `exec` after another in a started sandbox.
- Denied: an experimental backend without `--experimental`; an image without a registry host; a Windows path as `process.cwd`; `process.env` without `inheritDefaultEnv`; proxy variables in `process.env`; a timeout of more than one hour; a `ui` section; a relative or missing folder; a read-only folder inside a read-write one; a rule for ICMP only; a proxy on port 53 or without a `network` section; network policy after `provision`; `exec` after `stop`; Hyperlight through the SDKs, and Hyperlight with a `network` section, `process.cwd` or a denied path inside a mapped folder.
- In the guest: the read-only folder cannot be changed, the denied folder is hidden and cannot be read, an unmapped folder is absent, no host variable arrives, and without a `network` section there is only `lo`.
- Four answers differ from what the docs say or leave out: on first use, the agent captures templates and pulls the image before it checks the folders; the agent accepts a proxy only with a `network` section whose egress default is `deny`, which the row "Runtime proxy" of the docs does not mention ([nvx.md L157](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L157)); Hyperlight ignores `process.env` without a word; and a file as a Hyperlight path is not refused before the run.

### Check them automatically

[`verify.mjs`](verify.mjs) runs the lab's checks:

```powershell
node verify.mjs
```

By default it runs the part `refuse`, step 3, which starts no VM after the first use. It creates `C:\mxc-lab-nvx` if needed, and removes it at the end if it created it.

| Option | What it does |
|---|---|
| `--part <parts>` | The parts to run, separated by commas: `refuse` (the default), `run` (steps 4 and 5), `network` (step 6), `lifecycle` (step 7), `hyperlight` (step 9), `sdk` (step 8), or `all` for the six |
| `--lang <languages>` | In the part `sdk`, the languages to run: `node`, `dotnet` and `rust` by default. A language whose tools are missing is skipped, with the reason |
| `--rust-exe <path>` | In the part `sdk`, runs this Rust program instead of building it with `cargo`. The `aci-edge-sandboxes` folder of its build must be beside it |
| `--expect-not-run` | Checks instead that no MicroVM starts on this PC: the MicroVM parts must find that MXC cannot start one, and the programs must report the checks that need one as not run |
| `--keep` | Keeps `C:\mxc-lab-nvx` if verify created it |
| `--save <folder>` | Also writes what each step printed to `<folder>\record.json`. Your user name and the computer's name, as whole words, and profile paths become `<user>`, `<host>` and `C:\Users\<user>`; a generic account name such as `User` or `Admin` stays as it is. GUIDs such as boot IDs become `<guid-1>`, `<guid-2>` and so on, and sandbox IDs become `<id-1>` and so on |
| `--replay <folder>` | Checks a record that `--save` wrote, instead of running the steps |

During a step, verify runs `wxc-exec` as a separate process. If you press Ctrl+C, verify stops, and `wxc-exec` goes on to finish its step and remove its VM; this guide did not try it. The part `network` runs its own proxy on a free port, and the part `hyperlight` needs the runtime of step 9.

The output of the part `refuse` on the PC used for this guide, after the lines that show each step's progress:

```text
L400-08 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, wxc-exec 1.3.0+6ed7dd96, hypervisor running, Hyperlight python runtime installed
PASS  Refused without --experimental: MicroVM is experimental — exit -1, backend_unavailable: the 'microvm' backend is experimental; enable experimental features to use it
PASS  --probe with a request: only ProcessContainer requests can be probed — exit 1, unsupported_containment: request-aware probe supports only ProcessContainer containment; got microvm
PASS  Refused when MXC reads it: an image without a registry host (refuse-image.invalid.json) — exit 1, malformed_request: Configuration parse error: Invalid one-shot request: Invalid configuration at `microvm.image`: microvm.image …
PASS  Refused: a Windows path as process.cwd (refuse-cwd.json) — exit 1, policy_validation: NVX process.cwd must be an absolute POSIX guest path
PASS  Refused: process.env without inheritDefaultEnv (refuse-env.json) — exit 1, policy_validation: NVX process.env requires inheritDefaultEnv=true
PASS  Refused: a proxy variable in process.env (refuse-proxy-env.json) — exit 1, policy_validation: NVX rejects proxy environment variables; use runtimeConfig.networkProxy
PASS  Refused: a timeout of more than one hour (refuse-timeout.json) — exit 1, policy_validation: NVX process.timeout must not exceed 3600000 ms (one hour)
PASS  Refused: a ui section (refuse-ui.json) — exit 1, policy_validation: NVX does not support UI policy
PASS  Refused: a relative host path (refuse-relative.json) — exit 1, policy_validation: NVX signed bundled agent: malformed_request: filesystem.readonlyPaths must be an absolute host path: inputs
PASS  Refused: a host folder that does not exist (refuse-missing.json) — exit 1, policy_validation: NVX signed bundled agent: policy_validation: filesystem.readonlyPaths entry C:\mxc-lab-nvx\does-not-exist is …
PASS  Refused: a read-only folder inside a read-write one (refuse-ro-in-rw.json) — exit 1, policy_validation: NVX signed bundled agent: policy_validation: filesystem.readonlyPaths entry C:\mxc-lab-nvx\out\private lies i…
PASS  Refused: a rule for ICMP only (refuse-icmp.json) — exit 1, policy_validation: NVX signed bundled agent: policy_validation: OpenVMM cannot select ICMP by itself
PASS  Refused: a proxy on port 53 (refuse-proxy-53.json) — exit 1, policy_validation: NVX signed bundled agent: policy_validation: a network proxy needs a port other than 53, where OpenVMM answer…
PASS  Refused: a proxy without a network section (refuse-proxy-alone.json) — exit 1, policy_validation: NVX signed bundled agent: policy_validation: a network proxy needs a network section whose egress default is …
PASS  No refused request started a VM: their --log-file has no "NVX sandbox started" line — 13 logs, no VM
PASS  --dry-run checks run.json: run.json passes — exit 0, "validation passed"
PASS  --dry-run checks MXC's own rules: refuse-cwd.json fails — exit 1, "validation failed: NVX process.cwd must be an absolute POSIX guest path"
PASS  --dry-run asks the NVX agent about the network: refuse-icmp.json fails — exit 1, "validation failed: NVX signed bundled agent: policy_validation: OpenVMM cannot select ICMP by itself"
PASS  --dry-run only warns about a host folder that does not exist: refuse-missing.json passes — exit 0, "validation passed", after a WARNING that the folder does not exist
PASS  --dry-run does not see a read-only folder inside a read-write one: refuse-ro-in-rw.json passes — exit 0, "validation passed"

20 passed, 0 failed, 0 skipped
```

The records of this guide's runs are in [`records`](records), one for each part. Replaying them checks the verify script without a hypervisor, on any system with Node.js:

```powershell
node verify.mjs --replay records/refuse
node verify.mjs --replay records/run
node verify.mjs --replay records/network
node verify.mjs --replay records/lifecycle
node verify.mjs --replay records/hyperlight
node verify.mjs --replay records/sdk
```

They end with `20 passed, 0 failed, 0 skipped`, `18 passed, 0 failed, 0 skipped, 1 noted`, `6 passed, 0 failed, 0 skipped, 1 noted`, `17 passed, 0 failed, 0 skipped`, `10 passed, 0 failed, 0 skipped` and `10 passed, 0 failed, 0 skipped`. The notes show the boot that `--log-file` recorded, and the proxy variables in the guest.

The workflow [`l400-08-microvm-hyperlight.yml`](../../.github/workflows/l400-08-microvm-hyperlight.yml) runs the lab on GitHub's runners. On 2026-12-26, GitHub's Windows runner had Hyper-V and Windows Hypervisor Platform enabled, and MicroVMs and Hyperlight guests started there. The Windows job copies `wxc-exec.exe` from the TypeScript SDK's npm package and the NVX bundle from `@microsoft/mxc-sdk-nvx-runtime-win32-x64` into one folder, as in the release zip. It runs the part `refuse`, the part `hyperlight` before the Python runtime is installed, which checks the message for the missing runtime, `wxc-exec --setup-hyperlight=python`, and then the parts `run`, `network`, `lifecycle`, `hyperlight` and `sdk`. If a runner cannot start a MicroVM, the job fails. On 2026-12-26, one of the first five runs landed on a runner whose CPU OpenVMM refused (`E_CPU_UNLISTED`, in [When a step fails](#when-a-step-fails)): there, the part `refuse` and the Hyperlight guests passed, and no MicroVM started. The job's step `Why MicroVMs did not start` then names the cause, and running the job again gets another runner. The job also prints the runner's CPU. The job on Ubuntu checks that verify says that the lab runs on Windows x64 only, and that the three programs build and report every check as not run. Both jobs replay the six records.

## When a step fails

| What you see | Why | What to do |
|---|---|---|
| `aci-edge-sandboxes beside it: missing (use the x64 folder of the release zip; MicroVM needs it)` from `node lab.mjs check`, or `backend_unavailable` with `NVX signed bundled agent: backend_unavailable: no agent bundle is beside C:\\…: copy the aci-edge-sandboxes directory that the build staged next to the executable or its directory, or set ACI_EDGE_SANDBOXES_AGENT_ARTIFACTS_DIR`, exit code -1, also for a dry run | The bundle is not next to `wxc-exec.exe`, for example in the TypeScript SDK's `bin\x64` folder | Use the `x64` folder of the release zip, as in the prerequisites |
| `Hypervisor running: no (MicroVM and Hyperlight need Hyper-V or Windows Hypervisor Platform)` from `node lab.mjs check` | No hypervisor runs on the PC | Ask an administrator to enable Windows Hypervisor Platform and restart, as in the prerequisites |
| `backend_error` with `sandbox aci-edge-sandboxes:… failed to start: cannot attach to the guest: Unable to read beyond the end of the stream.`, exit code -1, and later in the same message `fatal error: [E_CPU_UNLISTED] failed to launch vm worker` and `CPUID 0xd.17 is outside the profile`. Before it, the warning `NVX platform snapshots are unavailable, so sandboxes cold boot: …` | OpenVMM, the virtual machine monitor in the NVX bundle (version 0.4.0 in its log), derives a CPU profile from the host (here `intel.host.v1`), and refuses a CPU that reports CPUID entries outside it. Sub-leaves 17 and 18 of CPUID leaf 0xD describe the tile state of Intel AMX ([Linux, fpu/types.h L126-L127](https://github.com/torvalds/linux/blob/v6.12/arch/x86/include/asm/fpu/types.h#L126-L127)). MXC says only that "Unsupported hosts still fail at startup" ([nvx.md L26-L27](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L26-L27)). The capture of the templates fails first, and MXC reports that as the warning only ([runner.rs L306-L314](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/nvx/runner.rs#L306-L314)), so the part `refuse` still passes | Run MicroVMs on another PC. Hyperlight guests started on the same runner. In CI, run the job again |
| `--setup-hyperlight requires Windows Hypervisor Platform (WHP). Enable the HypervisorPlatform optional feature and reboot.` | `wxc-exec` cannot use Windows Hypervisor Platform ([main.rs L1072-L1079](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1072-L1079)) | The same |
| `backend_unavailable` with `hyperlight is not available on this host: no hyperlight image found for the python runtime. searched …`, exit code -1 | The runtime is not installed ([hyperlight-backend.md L166](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L166)) | Run `wxc-exec.exe --setup-hyperlight=python` (step 9) |
| `malformed_request` with `--setup-hyperlight takes no config path; name runtimes with --setup-hyperlight=python` | A space instead of `=` | Write `--setup-hyperlight=python` |
| `error MSB3021: Unable to copy file "…\microsoft.mxc.sdk.nvx.runtime\1.3.0\runtimes\win-x64\aci-edge-sandboxes\provenance\…" to "bin\Debug\net8.0\aci-edge-sandboxes\provenance\…". … exceeds the OS max path limit. The fully qualified file name must be less than 260 characters.`, 30 times, from `dotnet build` or `dotnet run` | The NVX runtime package copies files whose paths are long, and the build output of a project in a deep folder exceeds 260 characters. The [v1.3.0 release notes](https://github.com/microsoft/mxc/releases/tag/v1.3.0) mention MSB3030 for this package | The lab's [`Directory.Build.props`](dotnet/Directory.Build.props) moves the build output to `%TEMP%\l400-08-microvm-hyperlight`. Keep it, or put your project in a short folder |
| `failed to run custom build command for mxc-sdk v1.3.0`, with `Error: Os { code: 2, kind: NotFound, message: "The system cannot find the file specified." }`, from `cargo` 1.100 | With the feature `microvm`, the build scripts find Cargo's profile folder from their output folder: `mxc-sdk` goes three folders up ([verify_nvx_runtime_signatures.rs L24-L33](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/build/verify_nvx_runtime_signatures.rs#L24-L33)), and `aci_edge_sandboxes` 0.1.2 expects `build\<package>-<hash>\out` ([agent_bundle.rs](https://docs.rs/crate/aci_edge_sandboxes/0.1.2/source/build/agent_bundle.rs)). Cargo 1.100.1 wrote `build\<package>\<hash>\out`, so the bundle was not where `mxc-sdk` looked. This happened on GitHub's Windows runner on 2026-12-25 | Build with Rust 1.93: the lab's [`rust-toolchain.toml`](rust/rust-toolchain.toml) selects it. Do not override it with `cargo +stable` |
| `Something on this PC already listens on 127.0.0.1:47080. …` from `node lab.mjs proxy`, or the same for 47443 from `node lab.mjs loopback` | Another program uses the port | Stop it, or change the port in `lab.mjs` and in the request |
| `backend_error` with the message `backend_error: NVX workload did not complete normally: failed: the workload's working directory does not exist, …`, exit code -1 | `process.cwd` names a folder that does not exist in the guest | Use a folder of the image, such as `/tmp` |
| `not_started`, `already_started` or another lifecycle error with `native error detail withheld to protect potentially sensitive proxy configuration` | The sandbox is not in the right phase, or "another live process controls the VM" ([nvx.md L344-L346](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L344-L346)) | Check the phase, and run one `wxc-exec` at a time for a sandbox |

This guide saw these messages on its PC: the missing bundle, the missing runtime (for the runtime `node`), the space after `--setup-hyperlight`, MSB3021, the busy ports, the missing working folder and the lifecycle errors. The Cargo failure and the refused CPU happened in CI, and the two messages about the hypervisor come from the code, not from a run.

## Clean up

```powershell
node lab.mjs clean
```

```text
removed C:\mxc-lab-nvx
```

If you stopped in the middle of step 7, stop and deprovision the sandbox first. If the sandbox is not running, `stop` answers with `already_stopped` and exit code 1; go on with `deprovision`:

```powershell
wxc-exec.exe --experimental --operation stop --container-id $id configs\session.stop.json
wxc-exec.exe --experimental --operation deprovision --container-id $id configs\session.deprovision.json
```

The NVX agent keeps the images and templates, and `--setup-hyperlight` keeps the runtime. To remove them, check that no MicroVM runs, then delete the two folders. "To pull a reference again or reclaim disk space, delete the directory while no MicroVM request or platform-owning SDK process is using it; the next request creates it again and captures new templates" ([nvx.md L287-L289](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L287-L289)). Keep them if you use MicroVM or Hyperlight for other work.

```powershell
Get-Process openvmm, wxc-exec -ErrorAction SilentlyContinue
foreach ($dir in "$env:LOCALAPPDATA\Microsoft\MXC\nvx", "$env:LOCALAPPDATA\mxc-hyperlight") { if (Test-Path $dir) { Remove-Item -Recurse -Force $dir } }
```

`Get-Process` prints nothing when no MicroVM runs. Then remove what step 8 built and the two logs:

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, node\node_modules, dotnet\workspace, rust\workspace, rust\target, (Join-Path ([IO.Path]::GetTempPath()) 'l400-08-microvm-hyperlight')
Remove-Item -ErrorAction SilentlyContinue "$env:TEMP\l400-08.log", "$env:TEMP\l400-08-memory.log"
```

## What you learned

- MicroVM runs a Linux command from a registry image in a VM of its own, on Windows x64 with a running hypervisor. In MXC v1.3.0 it is experimental, and the SDKs reach it only through the development JSON API.
- MXC checks the process settings itself, and the NVX agent checks the folders and the network. A dry run asks both, but not about the folders. On first use, the agent captures templates and pulls the image before it checks the folders.
- The guest sees only the mapped folders, under `/mnt/c`, with read-only enforced and denied entries hidden. It gets no host variables, one CPU and 256 MiB by default, and more memory with a cold boot. The command runs as process 1.
- Without a `network` section there is no network. Egress rules, a proxy on the host with egress `deny`, and the host's loopback each open a defined way out or in.
- A lifecycle sandbox keeps its VM from `start` to `stop`, with its policy fixed at provision. A timeout ends the command, not the VM, and every `start` boots a new VM.
- `wxc-exec` collects the output of a one-shot MicroVM, while lifecycle `exec`, the SDKs' spawn and Hyperlight hand it over as it comes.
- Hyperlight runs Python source in a micro-VM restored from a snapshot, with folders under `/host` and no network. In MXC v1.3.0 it runs through `wxc-exec`, not through the SDKs, and it ignores `process.env`.

## Next lab

L400-08 is the last lab of this guide. The [workshops catalog](../README.md) lists the labs by level and perspective. [09 Experimental backends](../../docs/en/architecture/09-experimental-backends.md) compares the experimental backends, and [13 Walking through the source](../../docs/en/architecture/13-walking-through-the-source.md) shows where to read MXC's code.

## Verification record

| Item | Value |
|---|---|
| Date | 2026-12-25 and 2026-12-26 (Japan time) |
| Windows | Windows 11 Enterprise 26H2, build 26300.10191, x64, with Hyper-V enabled, Windows Hypervisor Platform disabled and the hypervisor running. PowerShell 7.6.11 and Windows PowerShell 5.1.26100.10229, Node.js 24.24.0 with npm 11.21.3, and the .NET SDK 10.0.405 |
| MXC | `wxc-exec.exe` 1.3.0+6ed7dd96 from the release zip, with its `aci-edge-sandboxes` folder (148 files, 69.5 MiB). On 2026-12-25, these 148 files had the same SHA-256 digests as the bundle in the npm package `@microsoft/mxc-sdk-nvx-runtime-win32-x64` 1.3.0, in the NuGet package `Microsoft.Mxc.Sdk.Nvx.Runtime` 1.3.0, and in the Rust build with `aci_edge_sandboxes` 0.1.2. The SDKs 1.3.0 in the three languages |
| Guests | The image `mcr.microsoft.com/azurelinux/base/core:3.0`. The Hyperlight runtime `python`, `initrd-v0.21.0`, with Python 3.12.15 |
| CI | The lab's workflow, run 51820121753, on 2026-12-26: `windows-latest` (image `windows-2025-vs2026` 20261213.340.1, Windows Server 2025 Datacenter, build 26100, with Hyper-V and Windows Hypervisor Platform enabled and the hypervisor running, Node.js 24.24.0 and Rust 1.93.1) used `wxc-exec` 1.3.0+6ed7dd96 and the NVX bundle from the npm packages 1.3.0. The part `refuse` gave 20 passed, and the part `hyperlight` before the runtime 5 passed. `--setup-hyperlight=python` exited with 0 after a warm-up of 1632.4 ms. The five other parts gave 61 passed and 3 noted, in 3 minutes 6 seconds. On `ubuntu-24.04`, verify printed that the lab runs on Windows x64 only, and the three programs built and reported every check as not run. On both, the six records replayed as above. An earlier run, 51819301881, of a first version of the workflow expected that MicroVMs would not start on the runner, and found that they do. Run 51828932228 on 2026-12-26, with the same image, landed on a runner whose CPU OpenVMM refused (`E_CPU_UNLISTED`, profile `intel.host.v1`): the part `refuse` gave 20 passed and the part `hyperlight` before the runtime 5 passed, and the five other parts gave 21 passed and 11 failed, because no MicroVM started. Hyperlight guests ran there. The next run, 51830596225, passed |
| Steps | Ran as written, in one session of each shell. In PowerShell 7 from a fresh PC, without NVX state and without the Hyperlight runtime: 290.0 seconds, with the CPU 21 to 91% busy before the steps. In Windows PowerShell 5.1 with the state of the first run: 232.5 seconds, with the CPU 80 to 100% busy before steps 4 to 6, from other work on the PC. The times in the steps come from the first run in PowerShell 7. A second run in PowerShell 7 from a fresh PC, after this README was written, printed the same apart from the times, the IDs and the place of the ID's folder in step 7: 239.8 seconds, with the CPU 32 to 78% busy before the steps. The first-use test of step 3 ran on 2026-12-26 with the CPU 15 to 36% busy |
| Step 8 | The TypeScript program took 7.13 seconds and `dotnet run` 18.95 seconds with the build, or 10.07 seconds without it. The Rust program was built in CI with Rust 1.93.1 (run 51801618363), and on the PC used for this guide it ran in 7.17 seconds; `cargo run` itself did not run on that PC. A Rust program built with the feature `hyperlight` (run 51802992053) checked the refusal of Hyperlight. The Cargo 1.100.1 failure is from run 51800689683 |
| Verify script | The six parts with `--save` on 2026-12-26, with the CPU 14 to 72% busy before them: `refuse` 20 passed, `run` 18 passed and 1 noted, `network` 6 passed and 1 noted, `lifecycle` 17 passed, `hyperlight` 10 passed, and `sdk` 10 passed |
| Changed records | The script was also checked against 131 changed copies of the six records, without running anything, each checked to have the intended shape: 121 changes and 10 controls. The changes include no opt-in needed, a dry run that checks the folders, a refused request that starts a VM, a read-only folder written, the denied file read, the secret folder visible, host variables in the guest, more than one CPU, a network without a network section, a rule that lets everything through, a proxy that is not used, the host's loopback answered with `deny`, a lost note, a timeout that ends the VM, a second `start` in the same VM, network policy accepted after provision, Hyperlight through the SDK, a file accepted by Hyperlight, and a failed check in a program. Each change failed exactly the intended checks, and the controls passed |
| Not verified | Windows on Arm and Linux, where MicroVM does not run, and Hyperlight on Linux. A PC with Windows Hypervisor Platform and without Hyper-V, and a PC without a running hypervisor. A PC whose display language is not English. Images other than `mcr.microsoft.com/azurelinux/base/core:3.0`. Egress rules for UDP, and HTTPS through the proxy. Ctrl+C in the proxy's window, during verify, and during a run of `wxc-exec`. `cargo run` on the PC used for this guide. Hyperlight runtimes other than `python`, apart from the message for a missing one |
