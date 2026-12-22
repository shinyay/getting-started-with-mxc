# Choosing a containment type

English | [日本語](../ja/03-choosing-containment.md)

> **Level:** L200 · **Reading time:** about 20 minutes · **Based on:** MXC v1.3.0

Every MXC backend takes the same kind of request, but each one is built on a different operating-system mechanism. As a result, backends differ in how they isolate a workload and in which parts of a policy they can enforce ([platform support](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)). This page helps you choose. Start from what the workload needs, pick a type of containment, check that a backend can enforce your policy on the hosts you target, and then prove it with tests.

If the terms on this page are new to you, read [Core concepts](02-core-concepts.md) first.

## Start from the workload

Before you pick a backend, answer these questions. They follow the guidance on Microsoft Learn ([MXC architecture](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture#design-guidance-for-coding-agents), [platform support](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support#choose-a-backend-from-your-requirements)).

1. Which operating systems and processor architectures must the app support?
2. Which files, network destinations, UI features, devices and host tools does the workload need?
3. Is each command independent, or must identity and state persist between commands?
4. What limits apply to startup time, resource use, deployment and user interaction?
5. Does the workload need Windows, Linux, a full desktop or another operating environment?
6. How strong an isolation boundary do the workload and its data call for?
7. Can each backend that is available enforce every policy control you need?

The host app answers these questions, not the workload. A coding agent can help you compare options, but it must not choose or expand its own authority without trusted logic or human approval ([MXC architecture](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)).

## Types of containment

Microsoft Learn describes three starting types ([MXC architecture](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture#choose-a-containment-type)):

| Workload need | Starting type | Why |
|---|---|---|
| Commands that need selected host tools and paths, with low startup cost | Process isolation | Runs near the host environment, with permissions scoped to the task |
| A separate Windows profile or interactive session | Session isolation | Separates the workload's user and session state from the interactive user's environment, without MXC file, network or UI filtering |
| A separate kernel or guest operating environment | Virtualized environment | Uses a VM or micro-VM boundary, subject to what the selected backend supports |

On Windows, process isolation is a common choice, because many workloads need selected host resources and a low startup cost.

The backends of MXC v1.3.0 fit these types as shown below. This guide adds a row for containers that bring their own Linux root filesystem. WSLc runs a container image ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L1-L6)) inside a WSL virtual machine ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L858)), and LXC creates a root filesystem from a Linux distribution ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1208-L1217)).

| Type | Windows | Linux | macOS |
|---|---|---|---|
| Process isolation | ProcessContainer | Bubblewrap | Seatbelt |
| Session isolation | IsolationSession | — | — |
| Container with its own root filesystem | WSLc | LXC | — |
| Virtualized environment (experimental) | Windows Sandbox, MicroVM (NVX), Hyperlight | Hyperlight | — |

The `process` intent selects the first row on each host, so the same request can get different capabilities on Windows, Linux and macOS ([platform support](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)). A stronger boundary does not mean more restriction, either. IsolationSession separates the user and the session, but it rejects filesystem and UI policy and requires unrestricted networking ([MXC architecture](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture), [schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L201-L224)).

## A first decision

This flowchart gives a first answer. Confirm it with the tables below and with tests.

```mermaid
flowchart TD
    start(["What does the workload need?"]) --> vm{"A separate kernel<br/>or guest OS?"}
    vm -- "Linux tools on Windows" --> wslc["WSLc"]
    vm -- "A VM, for experiments" --> exp["Windows Sandbox, MicroVM,<br/>Hyperlight (experimental)"]
    vm -- No --> session{"A separate Windows<br/>user and session?"}
    session -- Yes --> iso["IsolationSession<br/>(no file, network or UI filtering)"]
    session -- No --> rootfs{"Its own Linux root<br/>filesystem on Linux?"}
    rootfs -- Yes --> lxc["LXC"]
    rootfs -- No --> proc["process intent:<br/>ProcessContainer, Bubblewrap, Seatbelt"]
    wslc --> check["Check that the backend enforces<br/>every control you need"]
    exp --> check
    iso --> check
    lxc --> check
    proc --> check
```

## Backends at a glance

### Where each backend runs

| Backend | `containment` | Hosts | What isolates the workload | Before you use it |
|---|---|---|---|---|
| ProcessContainer | `processcontainer` | Windows 11 | A BaseContainer process environment created through native PSEC ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L283-L286), [filesystem.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L5-L6)) | A Windows build with Process Isolation support, for example 26100.9278 on 24H2 ([os-version-support.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L5-L12)) |
| IsolationSession | `isolation_session` | Windows 11 | A separate Windows user account in its own session | The Session Isolation build, isolation sessions enabled by Windows on the device, and an interactive sign-in ([availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L5-L27)) |
| WSLc | `wslc` | Windows 10 1903 or later (x64), 2004 or later (ARM64) | A Linux container in a WSL virtual machine | WSL 3.0.5 or later, `wslcsdk.dll` next to the executable, and a container image ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L12-L19)) |
| Bubblewrap | `bubblewrap` | Linux (x86-64, AArch64) | Linux user namespaces, without root; host paths are bind-mounted | Kernel 3.8 or later and `bwrap`; networking in proxy or firewall mode also needs `slirp4netns` and other tools ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L24-L31), [comparison](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1210-L1217)) |
| LXC | `lxc` | Linux | An LXC container with Linux namespaces and its own distribution root filesystem | LXC 5.0 or later; root to filter the network ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L15-L45)) |
| Seatbelt | `seatbelt` | macOS 15 or later | The macOS kernel sandbox, applied to a process tree | No root, daemon or installation ([Seatbelt guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L8-L17)) |
| Windows Sandbox | `windows_sandbox` | Windows editions that include Windows Sandbox | A disposable Windows VM | The Windows Sandbox feature and a restart; one VM per sign-in session ([Windows Sandbox guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L190-L209)) |
| MicroVM (NVX) | `microvm` | Windows x64 | A Linux micro-VM | Windows Hypervisor Platform, the signed NVX runtime and a registry image ([NVX guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L1-L24), [image](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L149)) |
| Hyperlight | `hyperlight` | Windows (WHP) and Linux (KVM), x86-64 | A unikernel guest with hardware virtualization | A build with Hyperlight and a guest runtime installed with `--setup-hyperlight` ([Hyperlight guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L10-L28)) |

The first six backends are in the stable contract `1.0.0`. The last three need the development contract `1.1.0-alpha` and explicit authorization to run ([1.0.0 policy](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L123-L131), [backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L58-L72)). Windows 365 for Agents, also experimental, runs commands on a remote Windows Cloud PC. It supports only lifecycle operations and is available only in approved tenants ([W365 for Agents guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L5-L25)).

### What each backend can enforce

| Backend | Files | Network | UI | Lifecycle operations |
|---|---|---|---|---|
| ProcessContainer | Read-only, read-write and denied paths. Denied paths need host support. | Deny or allow by default, with rules for addresses, ranges, protocols and ports; a WinHTTP proxy; inbound limited to default and host-loopback switches | Enforced | No |
| IsolationSession | Rejected | Must allow everything | Rejected | Yes |
| WSLc | Read-only and read-write paths are mounted. A denied path is rejected if it overlaps a mount. | Everything allowed, nothing allowed, or filtering through a built-in proxy | Rejected | Yes |
| Bubblewrap | Read-only, read-write and denied paths; the rest of the host is hidden. Denying a path that does not exist beneath a read-only bind needs bwrap 0.11.0 or later and unprivileged OverlayFS | Deny by default, with rules for numeric addresses and CIDRs, or a loopback proxy; allowed IPv6 destinations stay unreachable | Not enforced | No |
| LXC | Read-only, read-write and denied paths | Rules enforced with iptables, which needs root; a loopback proxy; no IPv6 egress | Not enforced | No |
| Seatbelt | Read-only, read-write and denied paths | Allow or block all outbound traffic, plus loopback exceptions; no host or address rules | Enforced | No |
| Windows Sandbox | Existing directories are mapped read-only or read-write | The guest firewall blocks external networking; network sections are rejected | Rejected in lifecycle operations; not documented for create-and-run | Yes (experimental) |
| MicroVM (NVX) | Read-only, read-write and denied paths, if the runtime supports them | Defaults, CIDR, protocol and port rules, host loopback and a proxy, if the runtime supports them | Rejected | Yes (experimental) |
| Hyperlight | Directories appear at `/host/<name>` in the guest | Rejected; the guest has no network | Not enforced | No |

Sources: [networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L20-L48), [schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L569-L577) (ProcessContainer); [schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L201-L224) (IsolationSession); [WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L522-L528), [WSLc lifecycle guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L752-L757) (WSLc); [Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1271-L1291) (denying paths that do not exist: [L44-L52](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L44-L52)); [LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L443-L459); [Seatbelt guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L64-L87); [Windows Sandbox guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L149-L172) (UI: [L166-L171](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L166-L171)); [NVX guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L140-L160); [Hyperlight guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L122-L133); UI: [schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L668-L691).

"Not enforced" means that the backend applies no UI restriction. On 2026-12-21, a request with a `ui` section ran without an error on Bubblewrap in WSL2 (Ubuntu 24.04, `lxc-exec` v1.3.0) and on Hyperlight on Windows 11 (`wxc-exec --experimental` v1.3.0), just as the same request without the section did. LXC was not checked. Lifecycle operations means provision, start, exec, stop and deprovision as separate calls; in the V1 SDKs they work with IsolationSession and WSLc only ([platform support](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)).

<!-- figure:F03 -->
![Figure F03: A stronger boundary does not mean more control](../../assets/figures/en/backend-controls.svg)

<details>
<summary>Description of Figure F03</summary>

A table showing that a backend with a stronger boundary does not necessarily give more control through policy. The rows are nine of the backends in MXC v1.3.0. The columns are the boundary, which is what isolates the workload, and the parts of a policy the backend can enforce: files, network and UI. A check means enforced, a question mark means partly or conditional, and a red cross means that a request that specifies it is rejected. Cells that no mark describes are written as text. ProcessContainer (a process on Windows) enforces files partly or with conditions, and enforces the network and the UI. IsolationSession (a separate Windows user and session) rejects a filesystem or UI section and must allow all network traffic; a red outline and note 1 say that IsolationSession only adds a boundary, and that MXC cannot restrict its files, network or UI. WSLc (a container in a WSL VM) enforces files and network partly or with conditions, and rejects UI if specified. Bubblewrap (a process on Linux) enforces files partly or with conditions: denying a path that does not exist beneath a read-only bind needs bwrap 0.11.0 or later and unprivileged OverlayFS. It also enforces the network partly or with conditions, and does not enforce the UI. LXC (a container on Linux) enforces files, enforces the network partly or with conditions, and does not enforce the UI. An outline around the UI cells of Bubblewrap and LXC and note 2 say that these two do not restrict the UI, and that on 2026-12-21 Bubblewrap ran without an error with or without a ui section. Seatbelt (a process on macOS) enforces files and UI, and the network partly or with conditions. The three experimental backends in this table are outlined together with note 3. Windows Sandbox (a Windows VM) enforces files partly or with conditions; external traffic is blocked and a network section is rejected; lifecycle calls reject a ui section, and the guide does not say what create-and-run does with one. MicroVM (NVX) (a Linux micro-VM on a Windows x64 host) enforces files and network partly or with conditions, and rejects UI if specified. Hyperlight (a micro-VM on Windows and Linux) enforces files partly or with conditions, has no network and rejects a network section, and does not enforce the UI. Note 3 says they need the 1.1.0-alpha contract and explicit authorization, and are not for production use. The column headers are highlighted.

</details>
<!-- /figure:F03 -->

## Details that are easy to miss

- **An omitted `ui` is not always a lockdown.** On a backend that enforces UI policy, an omitted `ui` section means full lockdown. On a backend that does not, nothing is restricted whether you supply the section or not. IsolationSession and WSLc reject a supplied `ui` section ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L670-L691)).
- **A proxy is cooperative unless direct egress is blocked.** A client can ignore proxy variables. ProcessContainer's boundary is the absence of direct internet capability ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L29-L32)). On Seatbelt, egress confinement is enforced, but using the proxy is cooperative ([Seatbelt guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L74)). For a WSLc request with bridged networking, an external proxy enforces nothing ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L697-L700)).
- **No backend filters by host name.** ProcessContainer selects numeric destinations and has no durable DNS-name rules ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L266-L279)). Seatbelt has no host-name primitive ([Seatbelt guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L75)). On Bubblewrap, host-name policy belongs to an external proxy ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1285-L1286)). To allow specific host names, run a proxy that your host controls and send the workload through it.
- **Path rules differ by OS.** ProcessContainer requires fully qualified Windows paths ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L579-L585)). Bubblewrap and LXC reject policy paths that contain `..` ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L553-L557)). WSLc mounts `C:\workspace` at `/mnt/c/workspace` ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L736-L740)).
- **A Windows build can support MXC and still lack a feature.** For example, denied paths need the host to support them ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L569-L577)). Check both the build table and the probe ([platform support](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)).
- **WSLc is not interactive.** Terminal input is not forwarded, and GUI apps and long-running servers are not supported workloads ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L842-L858)).
- **The Rust SDK needs crate features.** IsolationSession, WSLc, MicroVM and Hyperlight are behind the `isolation_session`, `wslc`, `microvm` and `hyperlight` features, and no feature is on by default ([Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L43-L57)).

## Check at run time, then test both sides

Each SDK can report what the current host supports: platform support, the backends that are available, and on Windows a probe of a specific request. See [Check before you run](02-core-concepts.md#check-before-you-run). Discovery is a first check, not proof, and it does not give your app or a coding agent permission to change the host. If a backend needs setup, ask the person who manages the host to follow the backend's documented steps ([platform support](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)).

Then test every host configuration you support, with positive and negative tests. A successful launch only shows that MXC accepted the request. Negative tests show whether the restrictions hold ([platform support](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)).

| Area | Positive test | Negative test |
|---|---|---|
| Files | Read an input file; write to the output folder | Write to a read-only folder; read a file outside every grant |
| Network | Reach an allowed destination | Reach a destination that is not allowed |
| UI | Run the tool without a window | Open a window or read the clipboard |
| Lifecycle | State written by one `exec` is there in the next | State is gone after `deprovision` |

Check that each negative test fails for the right reason. A read must fail because access is denied, not because the file is missing. The labs in this guide follow this rule in their verify scripts.

## Starting points for common scenarios

These are this guide's suggestions. Confirm each one with the checks above.

| Scenario | Start with | Why |
|---|---|---|
| A coding agent runs build and test commands in a repository on Windows | `process` (ProcessContainer), one run for each command | Low startup cost; source read-only, output read-write, network denied or sent through a proxy |
| The same agent on Linux or macOS | `process` (Bubblewrap or Seatbelt) | Same request; test the differences in network rules and UI |
| The agent needs a Linux toolchain on Windows | WSLc | Runs a Linux image; filtering egress goes through the built-in proxy |
| Installed tools must persist between commands | WSLc or IsolationSession, with lifecycle operations | These are the backends with lifecycle operations in the V1 SDKs |
| A tool must run as a different Windows user | IsolationSession | Separates the user and session, but does not filter files or the network |
| You want to try a VM boundary | MicroVM, Windows Sandbox or Hyperlight | Development and testing only; not for production |

## Experimental backends

Windows Sandbox, MicroVM (NVX), Hyperlight and Windows 365 for Agents need the development contract and explicit authorization, and they are meant for development and testing, not production ([Core concepts](02-core-concepts.md#experimental-backends-and-authorization)). Their documented limits include these:

- **Windows Sandbox:** each create-and-run call boots a new VM, only one VM can run per sign-in session, and the network is always blocked ([Windows Sandbox guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L201-L209)).
- **MicroVM (NVX):** Windows x64 only. Support for Windows ARM64 and Linux hosts is described as future work ([NVX guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L9-L11)). Writable stdin and PTY are rejected ([NVX guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L147)).
- **Hyperlight:** runs source code in a guest runtime such as Python or Node.js, not a command line, and has no network ([Hyperlight guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L44-L46), [configuration](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L132)).
- **Nanvix:** the previous Nanvix runtime is not available in v1.3.0; `microvm` now uses NVX ([nanvix.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nanvix/nanvix.md?plain=1#L1-L8)).

## Summary

- Start from the workload's needs, then choose a type, then a backend.
- `process` is a good default for one command at a time. It selects a different backend on each OS.
- A stronger boundary is not the same as more restriction. IsolationSession separates the user and the session, but MXC cannot restrict its files, network or UI.
- Check that the backend enforces every control you need, and test what is allowed and what is denied.

## Next steps

- [Comparing MXC with other isolation technologies](04-comparison.md)
- [Setting up MXC](05-setup.md)
