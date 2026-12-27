# Setting up MXC

English | [日本語](../ja/05-setup.md)

> **Level:** L100 · **Reading time:** about 25 minutes · **Based on:** MXC v1.3.0 (released 2026-12-19)

This page prepares a Windows or Linux computer for the labs in this guide. You check that the host can run MXC, install an SDK or the executor programs, and confirm that MXC runs a contained command. macOS appears only in short notes, because this guide has no macOS labs.

<!-- figure:F05 -->
![Figure F05: Four steps prepare a host for the labs](../../assets/figures/en/setup-steps.svg)

<details>
<summary>Description of Figure F05</summary>

Four steps from left to right that end ready for your first lab. Windows and Linux items are in small boxes headed Windows or Linux, in their category colours. Step 1, check the main prerequisites: on Windows, ProcessContainer on 24H2 needs build 26100.9278 or later, and WSLc needs WSL 3.0.5 or later; on Linux, with Bubblewrap, bwrap 0.5.0 or later and, in the proxy-only and firewall-enforced network modes, slirp4netns and other tools; a policy that only denies outbound traffic, with no rules and no runtime proxy, needs none of them. Step 2, install an SDK if needed: Node.js 24 or later for TypeScript, .NET 8 or later for C#, and for Rust some backends need crate features; a Linux box says that Rust also needs pkg-config and the OpenSSL headers. Step 3, get executors if needed: download the release zip, check it against the published SHA-256 and, with an SDK, use the same release; a Linux box says that lxc-exec from the zip needs chmod +x. Step 4, check that MXC runs: a Windows box shows the ProcessContainer probe, wxc-exec.exe --probe, and a Linux box lxc-exec --available-backends, which lists the available backends; neither starts a workload. Or ask the SDK, and try one allowed and one denied action. A red band at the bottom shows where ProcessContainer runs: Windows 11 at or above the minimum build, with the native process security environment (PSEC) enabled (this guide's PC: 26H2, build 26300.10191). On the GitHub-hosted windows-latest runner that we tested (image windows-2025-vs2026), on 2026-12-21, the build passed, but the SDK reported that ProcessContainer was unavailable.

</details>
<!-- /figure:F05 -->

## Two ways to use MXC

You can use MXC through an SDK or through an executor ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L61-L79)):

| | SDK | Executor |
|---|---|---|
| What it is | A library that your app calls | A command-line program that runs a request JSON file |
| Where to get it | npm, NuGet or crates.io | The `mxc-release-binaries.zip` asset of each GitHub release |
| Names | `@microsoft/mxc-sdk`, `Microsoft.Mxc.Sdk`, `mxc-sdk` | `wxc-exec.exe` (Windows), `lxc-exec` (Linux), `mxc-exec-mac` (macOS) |
| Use it for | Apps and agents that run workloads | Testing requests, and cases where the SDK cannot be embedded in your app |
| Labs in this guide | [L100-03](../../workshops/L100-03-sdk-quickstart/README.md) and most L200 to L400 labs | [L100-01](../../workshops/L100-01-run-with-wxc-exec/README.md), and quick experiments in other labs |

Neither needs a clone of the MXC repository. The Node.js and .NET packages include the native runtime assets, and the Rust crate builds the SDK, the engine and the selected backends into your app ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L63-L74)). If you use both, take the executors from the same release as your SDK package ([MXC releases](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/releases)).

To use MXC through GitHub Copilot, you need neither: local sandboxing in GitHub Copilot is powered by MXC ([GitHub Changelog, 2026-10-07](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/)). [06 GitHub Copilot and MXC](06-github-copilot-and-mxc.md) and lab [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.md) cover it.

## Step 1: Check the host

### Windows

ProcessContainer, the default Windows backend, and IsolationSession need a minimum Windows 11 build ([os-version-support.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L7-L12)):

| Windows 11 release | ProcessContainer (process isolation) | IsolationSession (session isolation) |
|---|---|---|
| 24H2 | 26100.9278 | 26100.9550 |
| 25H2 | 26200.9278 | 26200.9550 |
| 26H2 | 26300.9550 | 26300.9550 |
| 26H1 | 28000.2804 | 28000.3086 |

Check your build with either of these commands:

```powershell
cmd /c ver
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion' | Select-Object DisplayVersion, CurrentBuild, UBR
```

The output on the PC used for this guide:

```text
Microsoft Windows [Version 10.0.26300.10191]

DisplayVersion CurrentBuild   UBR
-------------- ------------   ---
26H2           26300        10191
```

The build is `CurrentBuild` and `UBR` joined with a dot: 26300.10191. It is at or above 26300.9550, so this PC meets both columns.

The build alone does not make IsolationSession available. Windows must also have enabled isolation sessions on the device, which MXC cannot do, and the process that creates them must run under an interactive Windows sign-in. A scheduled task that runs whether or not the user is signed in does not qualify, and neither does Session 0, where Windows runs services ([availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L10-L27)). [Step 4](#step-4-check-that-mxc-runs) shows how to check this at run time.

WSLc, which runs Linux containers through WSL, needs WSL 3.0.5 or later ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L57-L72)):

```powershell
wsl --update
wsl --version
```

On the PC used for this guide, the first line of the output was `WSL version: 3.1.0.0`.

> [!NOTE]
> ProcessContainer requires native Windows support for the process security environment (PSEC) ([Rust API reference](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L207-L214)). If PSEC is unavailable, MXC rejects a ProcessContainer request before it creates a container ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L283-L286)). On a GitHub Actions `windows-latest` runner (Windows Server 2025, image `windows-2025-vs2026`), the Rust SDK's `platform_support()` returned `supported: false` with the reason `No supported Windows containment backend is available; ProcessContainer requires PSEC` (2026-12-21). The Rust API reference says that this availability is advisory. On the same image, the Node.js SDK listed `hyperlight` and `wslc`, and the .NET SDK listed `wslc`, so both reported the host as supported; a ProcessContainer workload then failed with `backend_unavailable` and the message `Windows ProcessContainer is unavailable: PSEC is not enabled` (2026-12-24, lab [L300-05](../../workshops/L300-05-policy-tests/README.md#7-when-the-checks-cannot-run)). Before you run a ProcessContainer workload, check that `processcontainer` is in the list, not only that the host is supported. Use such a runner to build Windows code, and run ProcessContainer workloads on a Windows 11 PC that meets the requirements above.

### Linux

Bubblewrap, the default Linux backend, uses Linux user namespaces and needs neither root privileges nor a container runtime ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L5-L10)). It needs ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L24-L47)):

- Linux kernel 3.8 or later, or 5.3 or later when the caller is root, on x86-64 or AArch64
- Bubblewrap (`bwrap`) 0.5.0 or later. Denied paths that do not exist beneath a read-only grant need 0.11.0 or later and unprivileged OverlayFS support.

Bubblewrap runs a policy in one of three network modes ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L837-L843)):

- **Isolated:** `egress.default` is `"deny"`, there are no rules and no runtime network proxy is set. A request with neither a `network` section nor a runtime network proxy also runs in this mode ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L855-L857)). Bubblewrap only adds `--unshare-net`, so nothing more is needed.
- **Proxy-only:** the same ruleless `"deny"`, with a runtime network proxy (`runtimeConfig.networkProxy`). A runtime proxy is accepted only in this combination ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L910-L913)). Use `127.0.0.1` or `localhost` as the proxy host; Bubblewrap does not accept `[::1]` ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L980-L983)).
- **Firewall-enforced:** outbound rules, or `egress.default` set to `"allow"`, without a runtime proxy.

The proxy-only and firewall-enforced modes also need `slirp4netns`, iproute2, util-linux and iptables, and `nf_conntrack` either built into the running kernel or loaded as a module ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L65-L97)). On Debian and Ubuntu, the first command installs Bubblewrap and the second installs these tools:

```bash
sudo apt install bubblewrap
sudo apt install slirp4netns util-linux iptables iproute2
```

For these two modes, both `iptables` and `ip6tables` should use the `nf_tables` backend, the default on Debian 10 and later and Ubuntu 20.10 and later. On a host that uses `iptables-legacy`, MXC refuses to run these modes unless the lock file `/run/xtables.lock` is writable, for example when running as root ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L98-L110)). If your kernel provides `nf_conntrack` as a module, load it before you run a workload, because unprivileged Bubblewrap cannot load it on demand ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L65-L71)).

Check the versions:

```bash
uname -r
bwrap --version
slirp4netns --version | head -n 1
iptables --version
```

The output on Ubuntu 24.04.1 in WSL2 on the PC used for this guide:

```text
6.18.64.2-microsoft-standard-WSL2
bubblewrap 0.9.0
slirp4netns version 1.2.1
iptables v1.8.10 (nf_tables)
```

In this WSL2 kernel, `nf_conntrack` is built in rather than a module: it is listed in `/lib/modules/$(uname -r)/modules.builtin`.

LXC, the other Linux backend, needs LXC 5.0 or later, and root privileges unless the policy asks for no network ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L37-L45)). Lab [L300-04](../../workshops/L300-04-linux-backends/README.md) covers it.

### macOS

Seatbelt, the macOS backend, needs macOS 15 (Sequoia) or later, and "No root, no daemon, no install" ([Seatbelt guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L15)). In the v1.3.0 release zip, the macOS executor `mxc-exec-mac` is only in the `arm64` folder. This guide does not verify anything on macOS.

## Step 2: Install an SDK

Install the SDK for the language you use. Each lab that uses an SDK does the same thing in all three languages.

| SDK | Command | Requirements |
|---|---|---|
| TypeScript | `npm install @microsoft/mxc-sdk` | Node.js 24 or later. On Windows, native stdio transfer needs Node.js 24.21.0 or later in the 24 line, or 26.8.0 or later ([Node SDK README](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/README.md?plain=1#L18-L24)). On Linux, the C++ build tools too; see below. |
| C# | `dotnet add package Microsoft.Mxc.Sdk` | The package targets `net8.0` and `net10.0`. Apps that target .NET 8 or .NET 9 use the .NET 8 assembly ([.NET SDK README](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/README.md?plain=1#L17-L22)). The quickstart on Microsoft Learn asks for the .NET 8 SDK or later. |
| Rust | `cargo add mxc-sdk` | A stable Rust toolchain, with the MSVC build tools on Windows ([Quickstart](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/quickstart)). On Linux, `pkg-config` and the OpenSSL headers too; see below. |

This guide uses version 1.3.0 of all three packages, and the outputs on this page come from that version. To get the same version, add it to the command: `npm install @microsoft/mxc-sdk@1.3.0`, `dotnet add package Microsoft.Mxc.Sdk --version 1.3.0` or `cargo add mxc-sdk@1.3.0`.

### TypeScript on Linux: install the C++ build tools first

`@microsoft/mxc-sdk` 1.3.0 depends on `node-pty` 1.1.0 ([package.json](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/package.json#L69-L72)). The npm package of `node-pty` has prebuilt binaries for Windows and macOS only, so on Linux its install script builds it with `node-gyp` ([node-pty package.json](https://github.com/microsoft/node-pty/blob/v1.1.0/package.json#L41)). The build needs Python 3, `make` and a C++ compiler ([node-pty README](https://github.com/microsoft/node-pty/blob/v1.1.0/README.md?plain=1#L83-L91)). Without a C++ compiler, the install stops with ``gyp ERR! stack Error: `make` failed with exit code: 2``. On Debian and Ubuntu, install the tools before you install the SDK:

```bash
sudo apt install build-essential python3
```

The SDK loads `node-pty` only to open a terminal in ProcessContainer on Windows ([container.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/container.ts#L463-L467), [process-container-pty.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/bindings/process-container-pty.ts#L21-L29)). On Linux, you can therefore skip the build with `npm install --ignore-scripts` (or `npm ci --ignore-scripts`), which also skips the install scripts of every other package. The MXC documentation does not mention `node-pty`. We found this on Ubuntu 24.04 on 2026-12-23; lab [L200-04](../../workshops/L200-04-ways-to-run/README.md#prerequisites) has the details.

### Rust: backends are build features

The Rust crate compiles backends into your app. WSLc and IsolationSession need the `wslc` and `isolation_session` features ([crate README](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/README.md?plain=1#L204-L210)), and the default feature set is empty ([Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L43-L57)). A build without the IsolationSession backend reports isolation sessions as unavailable on every host ([availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L26-L27)). To include both backends:

```bash
cargo add mxc-sdk@1.3.0 --features wslc,isolation_session
```

The `wslc` feature gets the WSLC SDK package while your app builds and copies `wslcsdk.dll` into Cargo's output folder. It downloads the package, unless the `WSLC_SDK_PATH` environment variable points to a copy, and falls back to a copy in the crate if the download fails ([build_wslc_common.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/build/build_wslc_common.rs#L4-L16)). WSLc loads the DLL from the folder of the executable, so an executable that you copy elsewhere needs the DLL next to it ([lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/lib.rs#L57-L61), [wslc_bindings.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/wslc_bindings.rs#L124-L129)).

With Rust 1.100.1, the DLL does not land next to the executable. The build script finds the output folder by going three levels up from its `OUT_DIR` ([build_wslc_common.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/build/build_wslc_common.rs#L112-L118)). That works with Rust 1.93, which the MXC repository pins for its own development and CI ([rust-toolchain.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/rust-toolchain.toml#L28-L29)). Rust 1.100.1 nests `OUT_DIR` one level deeper, so the DLL lands in `target\debug\build` (or `target\release\build`), and the program does not list `wslc`. After you build, copy the DLL next to the executable:

```powershell
Copy-Item target\debug\build\wslcsdk.dll target\debug\
```

We checked this on GitHub Actions on 2026-12-21. With Rust 1.93.1, the DLL was in `target\release`. With Rust 1.100.1, it was in `target\release\build` and `target\debug\build`. In every case, it was the same file as `x64\wslcsdk.dll` in the release zip.

Two more files are needed next to the executable. Whenever MXC starts the built-in proxy, for a one-shot run or a lifecycle, it imports the proxy's image from `mxc-wslc-gateway.tar` in that folder if the store does not have it yet ([egress_gateway.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/egress_gateway.rs#L577-L614)). A container lifecycle also needs `wxc-wslc-daemon.exe`: when no daemon is running, the SDK starts it from the folder of the executable ([`DaemonClient::connect`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_client.rs#L290-L336) and [`daemon_exe_path`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_client.rs#L726-L742) in daemon_client.rs). The build script copies the tar the same way as the DLL ([build_wslc_gateway_image.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/build/build_wslc_gateway_image.rs#L42-L49)), and with Rust 1.100.1 we found it in `target\debug\build` as well. The daemon is a binary of the `mxc-sdk` package ([Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L38-L41)), and Cargo does not build it when your app depends on the crate. Copy both files from the folder of `wxc-exec.exe` ([step 3](#step-3-get-the-executors)). Take them from the same release as the crate: a client refuses to use a running daemon that speaks another version of the control protocol ([daemon_client.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_client.rs#L308-L315)).

```powershell
$release = Split-Path (Get-Command wxc-exec.exe).Source
Copy-Item "$release\wxc-wslc-daemon.exe", "$release\mxc-wslc-gateway.tar" target\debug\
```

If the daemon's file is missing and no daemon is running, one-shot runs work, but provision fails with `backend_unavailable`. We saw this on 2026-12-24 with a Rust program built on GitHub Actions; lab [L300-03](../../workshops/L300-03-wslc/README.md#when-a-step-fails) shows the message. The npm and NuGet packages have all three files next to their native library.

### Rust on Linux: install OpenSSL first

`mxc-sdk` 1.3.0 depends on `native-tls`, and on `ureq` with its `native-tls` feature, whatever features you choose ([Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L70), [Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L83)). On Linux, `native-tls` uses OpenSSL, so the build needs `pkg-config` and the OpenSSL headers. Without them, `cargo build` stops with this error (excerpt):

```text
error: failed to run custom build command for `openssl-sys v0.9.119`
...
  Could not find directory of OpenSSL installation, and this `-sys` crate cannot
  proceed without this knowledge. If OpenSSL is installed and this crate had
  trouble finding it,  you can set the `OPENSSL_DIR` environment variable for the
  compilation process.
...
  It looks like you're compiling on Linux and also targeting Linux. Currently this
  requires the `pkg-config` utility to find OpenSSL but unfortunately `pkg-config`
  could not be found. If you have OpenSSL installed you can likely fix this by
  installing `pkg-config`.
```

On Debian and Ubuntu, install them before you build:

```bash
sudo apt install pkg-config libssl-dev
```

The crate README does not mention this. In the MXC documentation, the same packages appear in the guides for the Windows 365 for Agents backend and for Hyperlight ([W365 guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L226-L229), [Hyperlight guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L17)). We found it on Ubuntu 24.04 on 2026-12-21.

## Step 3: Get the executors

Each release has one asset, `mxc-release-binaries.zip`. For v1.3.0, the file is 552,713,152 bytes and its SHA-256 digest is `229db137ec54987938974f287680d406e8e0e76633141b220847ee4e1961c596` ([v1.3.0 release](https://github.com/microsoft/mxc/releases/tag/v1.3.0)). It has an `x64` and an `arm64` folder. The files that this guide uses:

| File | Folders | What it is |
|---|---|---|
| `wxc-exec.exe` | `x64`, `arm64` | The Windows executor |
| `lxc-exec` | `x64`, `arm64` | The Linux executor |
| `mxc-exec-mac` | `arm64` | The macOS executor |
| `wslcsdk.dll`, `wxc-wslc-daemon.exe`, `mxc-wslc-gateway.tar` | `x64`, `arm64` | Files that `wxc-exec.exe` uses for WSLc |
| `mxc-diagnostic-console.exe` | `x64`, `arm64` | A console that shows MXC diagnostics in real time ([diagnostics guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L14)) |

The `symbols` folders hold debug symbols and make up most of the size: unpacked, `x64` is 1.5 GB, and without `symbols` it is 137 MB. Installing an SDK does not add the executors to `PATH`. Run them by their full path, or add their folder to `PATH` yourself ([MXC releases](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/releases)).

If you installed the TypeScript SDK, you already have the executors. The npm package contains them in `node_modules/@microsoft/mxc-sdk/bin/x64` and `bin/arm64`, and the Node SDK runs them itself, for example `wxc-exec --probe` for `getPlatformSupport()` on Windows ([platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L152-L161), [platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L1094-L1100)). In version 1.3.0, `wxc-exec.exe` and `lxc-exec` in the npm package had the same SHA-256 digests as those in the release zip, and `lxc-exec` was already executable (checked on 2026-12-21). The .NET package contains the native library and the files for WSLc but no executors, and the Rust crate contains none. The steps below use the release zip, so that they are the same for every language.

On Windows, in PowerShell. Use `arm64` instead of `x64` on an ARM64 PC:

```powershell
curl.exe -fLO https://github.com/microsoft/mxc/releases/download/v1.3.0/mxc-release-binaries.zip
(Get-FileHash mxc-release-binaries.zip -Algorithm SHA256).Hash
New-Item -ItemType Directory -Force "$HOME\mxc\v1.3.0" | Out-Null
tar -xf mxc-release-binaries.zip -C "$HOME\mxc\v1.3.0" --exclude 'x64/symbols' x64
$env:Path = "$HOME\mxc\v1.3.0\x64;$env:Path"
```

Compare the hash with the digest above. The last line adds the folder to `PATH` for the current PowerShell session only.

On Linux. Use `arm64` instead of `x64` on an ARM64 host, and install `unzip` first if it is missing:

```bash
curl -fLO https://github.com/microsoft/mxc/releases/download/v1.3.0/mxc-release-binaries.zip
sha256sum mxc-release-binaries.zip
mkdir -p ~/mxc/v1.3.0
unzip -q mxc-release-binaries.zip 'x64/lxc-exec' -d ~/mxc/v1.3.0
chmod +x ~/mxc/v1.3.0/x64/lxc-exec
export PATH="$HOME/mxc/v1.3.0/x64:$PATH"
```

Do not skip `chmod`. The zip does not record that `lxc-exec` is executable, so after `unzip` its mode is `-rw-rw-r--`, and running it fails with `Permission denied` and exit code 126 (checked on 2026-12-21).

## Step 4: Check that MXC runs

### Ask the executor

On Windows, `wxc-exec.exe --probe` checks native ProcessContainer support on this host and prints JSON without starting a workload. With a request file, it also exits with code 1 if ProcessContainer cannot enforce that request ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L170-L171)):

```powershell
wxc-exec.exe --probe
```

The output on the PC used for this guide:

```json
{
  "tier": "base-container",
  "needsDaclAugmentation": false,
  "warnings": [],
  "probes": {
    "baseContainerApiPresent": true,
    "nativeCaptureAvailable": true,
    "guardedCaptureAvailable": false,
    "bfscfgPresent": false,
    "bfsCompiledIn": false,
    "baseContainerSupportsDenyPaths": true,
    "baseContainerSupportsEnumeratePaths": true,
    "baseContainerSupportsIngressHostLoopbackAllow": true,
    "baseContainerSupportsIdentitylessLoopbackProxy": true,
    "isolationSessionAvailable": true,
    "hyperlightAvailable": true,
    "uiCapabilities": {
      "canBlockClipboardRead": true,
      "canBlockClipboardWrite": true,
      "canBlockInputInjection": true,
      "canBlockInputMethodChanges": true,
      "canBlockExternalUiObjects": true,
      "canBlockGlobalUiNamespace": true,
      "canBlockDesktopSwitching": true,
      "canBlockLogoffOrShutdown": true,
      "canBlockSystemParameterChanges": true,
      "canBlockDisplaySettingsChanges": true
    }
  }
}
```

Look at three fields first:

- `tier` is `base-container`. Since v1.1.0 this is the only tier that current execution reports ([v1.1.0 release notes](https://github.com/microsoft/mxc/releases/tag/v1.1.0), [Node SDK types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L381-L392)).
- `warnings` is empty, so MXC found no problem with this host.
- `isolationSessionAvailable` is `true`, so this host can run IsolationSession ([availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L41-L44)).

On Linux, `lxc-exec --available-backends` prints the available backends as JSON and exits without running a workload. Bubblewrap reports the `proxyEnforcement` capability when the host can enforce proxy-only egress ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1106-L1114)):

```bash
lxc-exec --available-backends
```

The output in WSL2 on the PC used for this guide, where LXC is not installed:

```json
[
  {
    "backend": "bubblewrap",
    "capabilities": [
      "proxyEnforcement"
    ]
  }
]
```

### Ask the SDK

The same check from code uses two calls in each SDK: platform support, which says whether MXC supports this host, and backend discovery, which lists the backends that are available here ([availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L35-L39)). Each backend comes with its tier and its capabilities, the optional features that it supports on this host ([Node SDK types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L9-L41)). The programs below print both. Create a folder named `mxc-check` and run the commands for your language inside it. The commands work in both PowerShell and bash.

#### TypeScript

```bash
mkdir node
cd node
npm init -y
npm pkg set type=module
npm install @microsoft/mxc-sdk@1.3.0
```

Save this as `check-host.ts`:

```typescript
import { getAvailableBackends, getPlatformSupport } from '@microsoft/mxc-sdk/v1';

const support = getPlatformSupport();
console.log(`supported: ${support.isSupported}`);
if (support.reason) console.log(`reason: ${support.reason}`);
for (const backend of getAvailableBackends()) {
  const capabilities = backend.capabilities.join(', ') || '-';
  console.log(`${backend.backend} (tier: ${backend.tier ?? '-'}) capabilities: ${capabilities}`);
}
```

Run it with `node check-host.ts`. Node.js 24 runs a TypeScript file that uses only erasable syntax by stripping the types, without type checking ([Node.js: TypeScript](https://nodejs.org/docs/latest-v24.x/api/typescript.html)). The quickstart on Microsoft Learn uses `npx tsx` instead, which works too.

On Windows:

```text
supported: true
processcontainer (tier: base-container) capabilities: captureDenials, filesystemDeniedPaths, filesystemEnumeratePaths, ingressHostLoopbackAllow, identitylessLoopbackProxy
wslc (tier: -) capabilities: -
isolation_session (tier: -) capabilities: -
hyperlight (tier: -) capabilities: -
```

On Linux:

```text
supported: true
bubblewrap (tier: -) capabilities: proxyEnforcement
```

#### C# (.NET)

```bash
dotnet new console -n CheckHost -o dotnet
cd dotnet
dotnet add package Microsoft.Mxc.Sdk --version 1.3.0
```

Replace `Program.cs` with:

```csharp
using Microsoft.Mxc.Sdk.V1;

var support = MxcPlatform.GetPlatformSupport();
Console.WriteLine($"supported: {support.IsSupported}");
if (support.Reason is not null) Console.WriteLine($"reason: {support.Reason}");
foreach (var backend in MxcPlatform.GetAvailableBackends())
{
    var capabilities = backend.Capabilities.Count > 0 ? string.Join(", ", backend.Capabilities) : "-";
    Console.WriteLine($"{backend.Backend} (tier: {backend.Tier?.ToString() ?? "-"}) capabilities: {capabilities}");
}
```

Run it with `dotnet run`. C# prints the names of enum values, so the text differs from TypeScript, but the content is the same.

On Windows:

```text
supported: True
ProcessContainer (tier: BaseContainer) capabilities: CaptureDenials, FilesystemDeniedPaths, FilesystemEnumeratePaths, IngressHostLoopbackAllow, IdentitylessLoopbackProxy
Wslc (tier: -) capabilities: -
IsolationSession (tier: -) capabilities: -
Hyperlight (tier: -) capabilities: -
```

On Linux:

```text
supported: True
Bubblewrap (tier: -) capabilities: ProxyEnforcement
```

#### Rust

```bash
cargo new rust --name check-host
cd rust
cargo add mxc-sdk@1.3.0
```

Replace `src/main.rs` with:

```rust
use mxc_sdk::v1;

fn main() {
    let support = v1::platform_support();
    println!("supported: {}", support.is_supported);
    if let Some(reason) = &support.reason {
        println!("reason: {reason}");
    }
    for backend in v1::available_backends() {
        let capabilities: Vec<String> = backend.capabilities.iter().map(|c| format!("{c:?}")).collect();
        let capabilities = if capabilities.is_empty() { "-".to_string() } else { capabilities.join(", ") };
        let tier = backend.tier.as_deref().unwrap_or("-");
        println!("{} (tier: {tier}) capabilities: {capabilities}", backend.backend);
    }
}
```

Run it with `cargo run`.

On Windows, with the default features:

```text
supported: true
processcontainer (tier: base-container) capabilities: CaptureDenials, FilesystemDeniedPaths, FilesystemEnumeratePaths, IngressHostLoopbackAllow, IdentitylessLoopbackProxy
```

On Windows, with the `wslc` and `isolation_session` features, after copying `wslcsdk.dll` next to the executable:

```text
supported: true
processcontainer (tier: base-container) capabilities: CaptureDenials, FilesystemDeniedPaths, FilesystemEnumeratePaths, IngressHostLoopbackAllow, IdentitylessLoopbackProxy
wslc (tier: -) capabilities: -
isolation_session (tier: -) capabilities: -
```

On Linux:

```text
supported: true
bubblewrap (tier: -) capabilities: ProxyEnforcement
```

#### Reading the results

- `supported: true` means that MXC supports this host. When it is `false`, the `reason` line says why.
- The Windows list from TypeScript and C# has four backends. `isolation_session` is there because this PC meets the conditions in [Step 1](#step-1-check-the-host), and `wslc` because WSL is new enough. `hyperlight` is listed too, but it is an experimental backend that needs the development contract and explicit authorization ([03 Choosing a containment type](03-choosing-containment.md#experimental-backends)).
- The Rust list is shorter because the Rust crate contains only the backends whose features you enable, and `wslc` also needs `wslcsdk.dll` next to the executable. See [Rust: backends are build features](#rust-backends-are-build-features).
- On Linux, only Bubblewrap is listed, because LXC is not installed in this WSL2 distribution.

[02 Core concepts](02-core-concepts.md#check-before-you-run) explains the other checks, and lab [L200-05](../../workshops/L200-05-pre-run-checks/README.md) uses them in detail.

### Run a contained command

On Windows, run the requests in [A first look](01-what-is-mxc.md#a-first-look) on the *What is MXC?* page. They read a granted folder, write another, and show that writing to the read-only folder, reading an ungranted file and connecting to the internet are denied.

On Linux, do the same with Bubblewrap. Prepare the folders:

```bash
mkdir -p /tmp/mxc-lab/input /tmp/mxc-lab/output
echo "hello from the input folder" > /tmp/mxc-lab/input/hello.txt
echo "top secret" > /tmp/mxc-lab/secret.txt
cd /tmp/mxc-lab
```

Save this request as `policy.json`:

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "process": {
    "commandLine": "cat /tmp/mxc-lab/input/hello.txt",
    "cwd": "/tmp/mxc-lab/output",
    "timeout": 30000
  },
  "filesystem": {
    "readonlyPaths": ["/tmp/mxc-lab/input"],
    "readwritePaths": ["/tmp/mxc-lab/output"]
  },
  "network": {
    "egress": { "default": "deny" }
  }
}
```

Run it:

```bash
lxc-exec policy.json
```

`lxc-exec` has no option to replace the command line, so to try the other rows of the table below, change `commandLine` in `policy.json` and run it again. The results in WSL2 (Ubuntu 24.04.1) with MXC v1.3.0, on 2026-12-21:

| `commandLine` | Policy says | Output | Exit code |
|---|---|---|---|
| `cat /tmp/mxc-lab/input/hello.txt` | Read-only grant | `hello from the input folder` | 0 |
| `touch /tmp/mxc-lab/output/result.txt` | Read-write grant | (none; the file is created) | 0 |
| `touch /tmp/mxc-lab/input/hello.txt` | Read-only, so writing is denied | `touch: cannot touch '/tmp/mxc-lab/input/hello.txt': Read-only file system` | 1 |
| `cat /tmp/mxc-lab/secret.txt` | Not granted, so denied | `cat: /tmp/mxc-lab/secret.txt: No such file or directory` | 1 |
| `curl -sS -m 8 -o /dev/null https://example.com` | Outbound traffic denied | `curl: (6) Could not resolve host: example.com` | 6 |

Denials look different on each OS. On Windows, reading an ungranted file fails with `Access is denied.` In Bubblewrap, the same file does not exist at all: the sandbox contains a minimal read-only set of system folders and the paths that the policy grants, everything else on the host is invisible, and `/tmp` is the sandbox's own ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L244-L256)).

## When something fails

| What you see | Likely cause | What to do |
|---|---|---|
| `lxc-exec: Permission denied`, exit code 126 | The zip does not record the executable bit | Run `chmod +x` on `lxc-exec` |
| `cargo build` on Linux fails in `openssl-sys` | `pkg-config` or the OpenSSL headers are missing | `sudo apt install pkg-config libssl-dev` |
| `npm install` or `npm ci` on Linux fails at `node-pty`, with ``gyp ERR! stack Error: `make` failed`` | A C++ compiler, `make` or Python 3 is missing; on Linux, `node-pty` is built from source | `sudo apt install build-essential python3`, or install with `--ignore-scripts`, as in [TypeScript on Linux](#typescript-on-linux-install-the-c-build-tools-first) |
| `supported: false` with `ProcessContainer requires PSEC` | The host is not a Windows 11 build with PSEC, for example Windows Server | Use Windows 11 at or above the builds in [Step 1](#windows) |
| `backend_unavailable` with `Windows ProcessContainer is unavailable: PSEC is not enabled`, although the Node.js or .NET SDK reported the host as supported | `supported` means only that some backend is available, such as `wslc` or `hyperlight`. MXC does not fall back to it | Check that `processcontainer` is in the list, as lab [L300-05](../../workshops/L300-05-policy-tests/README.md#7-when-the-checks-cannot-run) does, and use Windows 11 at or above the builds in [Step 1](#windows) |
| `isolation_session` is missing from the list | The build is below the Session Isolation column, Windows has not enabled isolation sessions, the process runs without an interactive sign-in, or, in Rust, the `isolation_session` feature is off | Check each condition in [Step 1](#windows) and [Step 2](#rust-backends-are-build-features) |
| `wslc` is missing from the list of a Rust program | The `wslc` feature is off, or `wslcsdk.dll` is not next to the executable. With Rust 1.100.1, the build leaves it in `target\debug\build` | Enable the feature and copy the DLL, as in [Rust: backends are build features](#rust-backends-are-build-features) |
| `bubblewrap` is missing from the list | `bwrap` is missing or older than 0.5.0. Detection runs `bwrap --version` and reports the backend unavailable below that version | Install or update Bubblewrap. The Node.js SDK caches the result for the life of the process, so restart Node.js afterwards ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L53-L64)) |
| `WSLC runtime unavailable` | WSL is missing or older than 3.0.5, or the Virtual Machine Platform optional component is disabled | Run `wsl --update` and check `wsl --version` ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L878)) |

## What was verified

| What | Environment | Result |
|---|---|---|
| Windows build check, `wxc-exec.exe --probe`, the TypeScript and C# programs, and the requests in *What is MXC?* | Windows 11 Enterprise 26H2, build 26300.10191, x64. Node.js 24.24.0, .NET SDK 10.0.405 | Verified on 2026-12-21 |
| The C# program with `net8.0` | The same PC, .NET SDK 9.0.321 | Verified on 2026-12-21 |
| The Rust program on Windows | Built on GitHub Actions (`windows-latest`, image `windows-2025-vs2026`) with Rust 1.100.1, with and without the `wslc` and `isolation_session` features, and run on the PC above. The location of `wslcsdk.dll` was compared with Rust 1.93.1 | Verified on 2026-12-21 |
| The SDKs' platform support, and a ProcessContainer workload, on a GitHub-hosted runner | GitHub Actions `windows-latest` (Windows Server 2025, image `windows-2025-vs2026` version 20261213.340.1), Rust 1.100.1, crate `mxc-sdk` 1.3.0; on 2026-12-24 also Node.js 24.24.0 with `@microsoft/mxc-sdk` 1.3.0, and `Microsoft.Mxc.Sdk` 1.3.0 | Observed on 2026-12-21: `supported: false` with the reason `No supported Windows containment backend is available; ProcessContainer requires PSEC`. Observed on 2026-12-24 in lab [L300-05](../../workshops/L300-05-policy-tests/README.md#verification-record): the Node.js SDK reported the host as supported with `hyperlight` and `wslc`, the .NET SDK with `wslc`, and their ProcessContainer workloads failed with `backend_unavailable` and `Windows ProcessContainer is unavailable: PSEC is not enabled` |
| The temporary folder that a ProcessContainer workload can write to, in *Core concepts* and Figure F01 | The Windows PC above, `wxc-exec.exe` v1.3.0, with the default environment (no `process.env`) | Verified on 2026-12-21 |
| A request with a `ui` section on Hyperlight, in *Choosing a containment type* | The Windows PC above, `wxc-exec.exe --experimental` v1.3.0 | Verified on 2026-12-21 and again on 2026-12-22: it ran without an error, like the same request without the section |
| Whether the Windows Sandbox backend can run, in *Comparing MXC with other isolation technologies* | The Windows PC above | Checked on 2026-12-21 and 2026-12-22: the optional feature `Containers-DisposableClientVM` was not enabled (`Win32_OptionalFeature` install state 2), so we did not run this backend |
| Version checks, `lxc-exec`, the three programs and the Bubblewrap requests | Ubuntu 24.04.1 on WSL2 (kernel 6.18.64.2-microsoft-standard-WSL2, WSL 3.1.0.0), bwrap 0.9.0, slirp4netns 1.2.1, iptables 1.8.10 (nf_tables). Node.js 24.13.1, .NET SDK 10.0.107, Rust 1.100.1 | Verified on 2026-12-21; `iptables --version` and the `nf_conntrack` check on 2026-12-22. `sudo` was not available, so instead of `sudo apt install pkg-config libssl-dev` we unpacked the `libssl-dev` package without installing it and passed its headers to the build through `OPENSSL_INCLUDE_DIR` and `OPENSSL_LIB_DIR` |
| `/tmp` and `/dev/shm` in a Bubblewrap sandbox, in *Core concepts* and Figure F01, and a request with a `ui` section on Bubblewrap, in *Choosing a containment type* | The WSL2 environment above, `lxc-exec` v1.3.0 | Verified on 2026-12-21 |
| The `node-pty` build on Linux, in *TypeScript on Linux* | The WSL2 environment above, with g++ 13.3.0, GNU Make 4.3 and Python 3.12.3 | Verified on 2026-12-23: `npm ci` built `node-pty`; with `CXX=false`, which simulates a missing compiler, it failed as shown; after `npm ci --ignore-scripts`, the program of lab L200-04 ran all its steps. A Linux without the build tools was not tried |
| The files that a Rust program needs for a WSLc lifecycle, in *Rust: backends are build features* | A Rust program built on GitHub Actions (`windows-latest`, image `windows-2025-vs2026` version 20261213.340.1, Rust 1.100.1) and run on the Windows PC above | Verified on 2026-12-24 in [L300-03](../../workshops/L300-03-wslc/README.md#verification-record): the build put `wslcsdk.dll` and `mxc-wslc-gateway.tar` in `target\debug\build`, the same files as in the release zip, and built no daemon. Without `wxc-wslc-daemon.exe`, provision failed with `backend_unavailable`; with the three files copied, the lab passed |
| LXC | — | Not verified on this page. Lab [L300-04](../../workshops/L300-04-linux-backends/README.md#verification-record) runs it in CI, and ran it once in WSL2 on 2026-12-27, with LXC installed for the run and removed afterwards |
| macOS | — | Not verified |

## Next steps

- [00 Learning paths](00-learning-paths.md): choose the labs for your role
- Lab [L100-01](../../workshops/L100-01-run-with-wxc-exec/README.md): run your first requests with `wxc-exec.exe`
- [03 Choosing a containment type](03-choosing-containment.md): which backend fits your workload
