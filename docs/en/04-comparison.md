# Comparing MXC with other isolation technologies

English | [日本語](../ja/04-comparison.md)

> **Level:** L100–L200 · **Reading time:** about 15 minutes · **Based on:** MXC v1.3.0 (released 2026-12-19). The other technologies were checked against their documentation on 2026-12-21.

People who meet MXC for the first time often ask how it differs from Docker, a virtual machine or Windows Sandbox. This page compares MXC with technologies that solve related problems and shows where they meet: some of them are MXC backends, and some can be combined with MXC.

The MXC documentation does not compare MXC with these technologies. The comparison on this page is ours, built from each project's own documentation. It is not a ranking. Each technology answers a different question, so "which one is more secure?" has no single answer.

## The short answer

MXC is not a new kind of container or virtual machine. GitHub Docs describes it as "a cross-platform technology that provides a common interface to the isolation mechanisms available on each operating system" ([About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes)). The host app specifies the containment rules and the command, and MXC validates the request, selects a backend and launches the workload ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L39-L46)).

Three differences matter most when you compare MXC with the technologies below:

1. **What it contains.** MXC contains a workload, such as a command, a tool or a script, that a host app starts. Docker and Dev Containers package and run environments, and virtual machines run whole operating systems.
2. **What is allowed by default.** An MXC policy starts from deny by default, and the host grants what the task needs ([Author and validate an MXC policy](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy)). Docker containers, by contrast, "have networking enabled by default, and they can make outgoing connections" ([Docker: Networking overview](https://docs.docker.com/engine/network/)), and Windows Sandbox "enables network connection by default" ([Windows Sandbox](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/)).
3. **How it is used.** An app calls MXC through the Rust, .NET or Node SDK. Executor programs such as `wxc-exec.exe` accept JSON requests for testing, or when the SDK cannot be embedded ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L61-L79)). The app can therefore choose a policy for every workload.

MXC is also not a single kind of boundary. Depending on the backend, the workload runs as a restricted process on the host (ProcessContainer, Bubblewrap, Seatbelt), as a freshly provisioned user account in its own session (IsolationSession), in a Linux container (WSLc, LXC) or, with experimental backends, in a virtual machine ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L716-L726)). Whether MXC or a VM fits better depends on which MXC backend you mean. [Choosing a containment type](03-choosing-containment.md) explains how to choose.

<!-- figure:F04 -->
![Figure F04: MXC does not replace containers or VMs; it applies a policy to each workload](../../assets/figures/en/isolation-comparison.svg)

<details>
<summary>Description of Figure F04</summary>

A table with this guide's own comparison (interpretation), not a ranking, showing that MXC does not replace containers or VMs but applies a policy to each workload. The three columns are a Docker container (runs from an image), standalone Windows Sandbox (a disposable Windows VM) and MXC with the process intent (the process backend on each OS: ProcessContainer on Windows, Bubblewrap on Linux, Seatbelt on macOS), compared on five rows. What runs: an app packaged as an image, a whole Windows desktop, and one command or tool that a host app starts. Files it sees: the image's filesystem plus the mounts you add, a clean Windows plus folders that you share, and the granted host paths, plus the files that the backend allows by default. Network by default: enabled including outgoing connections, enabled but a .wsb file can turn it off, and denied unless the policy grants it. Who sets the rules: whoever runs it, with the image, options and mounts; the user, with a .wsb configuration file; and the host app, for each workload. Relation to MXC: Docker is not used, and WSLc and LXC run Linux containers without Docker; the experimental windows\_sandbox backend runs workloads in Windows Sandbox; the MXC column points to Fig. F03 for how backends differ.

</details>
<!-- /figure:F04 -->

## At a glance

| Technology | What it is | Where the boundary is | Network by default | Relation to MXC |
|---|---|---|---|---|
| MXC | A policy layer that a host app calls to contain a workload | Depends on the backend: a restricted process, a separate user session, a Linux container or, experimentally, a VM | Denied unless the policy grants it | — |
| Docker container | An app packaged as an image and run in isolation | An isolated process; containers share the kernel of the machine they run on | Enabled, including outgoing connections | Not used. MXC's WSLc and LXC backends run Linux containers without Docker |
| Dev Containers | A specification and tools for a development environment inside a container | The container runtime's boundary, usually Docker's | As the container runtime sets it | Not used. VS Code can run Copilot's agent sandbox inside a Docker dev container, with Docker options that relax the container's isolation |
| Windows Sandbox | A disposable Windows desktop in a lightweight VM | The hypervisor; the sandbox runs its own kernel | Enabled; a `.wsb` configuration file can turn it off | The experimental `windows_sandbox` backend runs workloads in it |
| Hyper-V virtual machine | A full virtual machine with its own operating system | The hypervisor | As the VM is configured | Not used directly. The experimental `microvm` backend uses the Windows Hypervisor Platform |
| AppContainer | The Windows isolation model for apps, based on capabilities and access control | The process; access to files, network, devices and windows is restricted | Only what the app's capabilities grant | ProcessContainer uses native PSEC (BaseContainer), which still works with AppContainer capabilities. The AppContainer fallback was removed in v1.1.0 |
| gVisor | An application kernel with an OCI runtime (`runsc`) | A per-sandbox kernel in user space, between the workload and the host kernel | As the container runtime sets it | Not used |
| Firecracker | A virtual machine monitor that creates microVMs with KVM | Hardware virtualization, plus the `jailer` | Set up by the host through its API | Not used. MXC's experimental micro-VM backends are `microvm` (NVX) and `hyperlight` |
| Copilot cloud sandbox | A GitHub-hosted Linux environment that runs a whole Copilot session | A separate machine: the session does not run on your computer | Follows the firewall settings of Copilot cloud agent | Not MXC. Copilot's local sandboxing is the part that uses MXC |

The sections below give the sources for each row.

## MXC and Docker

Docker Engine is "a client-server application" with a long-running daemon (`dockerd`), APIs and the `docker` CLI ([Docker Engine](https://docs.docker.com/engine/)). A Docker container is "an ordinary process on your computer ... that runs in isolation". It gets its own filesystem from an image, its own view of processes, network interfaces and hostname, and limits on memory and CPU that you can set. Every container on a machine "shares that machine's kernel" ([What is a container?](https://docs.docker.com/learn/content/what-is-a-container/)).

The table compares a Docker container with the MXC backends that contain a process on the host:

| | Docker container | MXC with ProcessContainer, Bubblewrap or Seatbelt |
|---|---|---|
| Files the workload sees | Its own filesystem from an image, plus the volumes and mounts you add | The host paths that the policy grants, plus files that the backend allows by default so that a process can start |
| Network | Enabled by default | Denied unless the policy grants it |
| Resource settings | Memory and CPU limits | `process.timeout` for every backend; CPU and memory settings only for WSLc |
| What runs it | The Docker daemon, controlled through the CLI or the API | The host app, through the SDK, or an executor program |

Sources for the MXC column: [Author and validate an MXC policy](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy), the [policy fields](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L48-L59) and [backend settings](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L133-L139) of the stable 1.0.0 contract, and [README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L61-L79). For the files that each backend allows by default: the [ProcessContainer](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L5-L9), [Bubblewrap](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L248-L254) and [Seatbelt](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L165-L182) guides.

The first row matters most for agents. An agent that runs `npm test` needs your repository, not a copy of it. With ProcessContainer, Bubblewrap or Seatbelt, the workload runs against the host's files, and the policy can grant, for example, read access to the repository and write access to one output folder. With Docker, you mount the repository into the container, and the mount decides what the container can change.

MXC's WSLc and LXC backends are closer to Docker: they run Linux containers with their own root filesystem, and neither needs Docker. WSLc uses the WSLC SDK and takes images "reachable from a registry, already cached, or supplied as a local tar" ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L12-L19)). LXC uses the LXC tools and builds the root filesystem from a distribution and release that the request names ([LXC prerequisites](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L37-L45), [LXC options](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L196-L201)).

## MXC and Dev Containers

The Development Container Specification is "an open specification for enriching containers with development specific content and settings" ([containers.dev](https://containers.dev/)). The VS Code Dev Containers extension "lets you use a container as a full-featured development environment". Workspace files are mounted, copied or cloned into the container, and extensions run inside it, "where they have full access to the tools, platform, and file system" ([Developing inside a Container](https://code.visualstudio.com/docs/devcontainers/containers)).

A dev container separates the development environment from the host, as far as its container runtime does. Inside the container, a command that an agent runs has the same access as the other processes there, unless something inside the container restricts it. MXC works at a finer grain: the host app chooses a policy for each command.

The two can be combined. VS Code documents that its agent sandboxing for Copilot sessions can run inside a Dev Container that uses Docker. When sandboxing is on, VS Code adds Docker options such as `--security-opt seccomp=unconfined` and `--security-opt apparmor=unconfined`, and it warns that "these Docker options relax the container's isolation from the host": the agent's commands still run inside the sandbox, but "other processes in the container don't gain that protection automatically". Terminal sandboxing is not supported inside WSL containers or Apple containers ([Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing)).

## MXC and Windows Sandbox

Windows Sandbox "offers a lightweight, isolated desktop environment for safely running applications". It is a disposable VM: closing it deletes all software, files and state, and each launch starts from a clean state. It relies on the Microsoft hypervisor "to run a separate kernel that isolates Windows Sandbox from the host", and it enables networking by default ([Windows Sandbox](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/)). To start it with networking turned off, you use a `.wsb` configuration file that sets `<Networking>Disable</Networking>` ([Use and configure Windows Sandbox](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-configure-using-wsb-file)). People typically use it by hand, for example to test software or to open an untrusted file.

MXC's `windows_sandbox` backend uses Windows Sandbox to give a workload VM-level isolation. It is experimental and requires `--experimental` ([Windows Sandbox backend](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L5-L18)). It behaves differently from the interactive product ([policy support](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L149-L164), [prerequisites and limitations](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L190-L209)):

- Create-and-run execution starts a fresh disposable VM for every run, and every run pays the full boot cost.
- Only existing directories can be shared, read-only or read-write, at the same path.
- The guest firewall blocks external networking. Requests that include network sections are rejected.
- Only one Windows Sandbox VM can be active per logon session.
- The Windows Sandbox optional feature must be enabled, which requires a reboot.

We have not run this backend for this guide: the Windows Sandbox feature was not enabled on the Windows 11 PC used for verification (checked 2026-12-21).

## MXC and virtual machines

A virtual machine runs a complete operating system with its own kernel. Hyper-V is "a type-1 hypervisor" that "runs directly on computing hardware", and its guests include many versions of Windows, Linux and FreeBSD ([Hyper-V overview](https://learn.microsoft.com/en-us/windows-server/virtualization/hyper-v/overview)). Firecracker "runs in user space and uses the Linux Kernel-based Virtual Machine (KVM) to create microVMs". A companion program, the jailer, adds Linux user-space security barriers as "a second line of defense in case the virtualization barrier is ever compromised" ([Firecracker](https://firecracker-microvm.github.io/)).

MXC uses virtualization in these places:

- **WSLc** runs Linux containers in a VM that the WSLC session provides. The session's CPU count is shared by every sandbox in the session ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L864-L876)), and "the micro-VM does not expose host hardware beyond filesystem and network" ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L858)).
- **`microvm`** (experimental) runs a command in a Linux guest on a Windows x64 host through NVX and the Windows Hypervisor Platform ([NVX guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L5-L24)).
- **`hyperlight`** (experimental) runs source code for a guest runtime in a Hyperlight micro-VM that boots a Unikraft unikernel, with KVM on Linux or WHP on Windows ([Hyperlight guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L5-L19)).
- **`windows_sandbox`** (experimental), described in the previous section.

The default backends do not use a VM. GitHub Docs places Copilot's local sandboxing, which uses MXC, at "the lighter-weight end" of the isolation spectrum: "it restricts what a process can read, write, and reach on the network, but it does not run your commands inside a separate virtual machine or container" ([About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes)).

VM-based isolation has requirements of its own. For example, the Windows 365 documentation notes that MXC process isolation needs no nested virtualization on a Cloud PC, while a backend "above process isolation — such as a session or virtualized environment — does require it" ([Windows 365 support for MXC](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs)).

## MXC and AppContainer

AppContainer is the Windows isolation model for apps. Microsoft describes it in terms of credential, device, file, network, process and window isolation. An app in an AppContainer "cannot access resources beyond what is granted to the AppContainer" ([AppContainer isolation](https://learn.microsoft.com/en-us/windows/win32/secauthz/appcontainer-isolation)).

MXC's default Windows backend, ProcessContainer, is related to AppContainer but not the same:

- ProcessContainer uses native PSEC. It creates a process security environment (`CreateProcessSecurityEnvironment`) for the workload with BaseContainer. If PSEC is unavailable or cannot enforce the request, MXC rejects the request before it creates a container ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L281-L286), [versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L820-L830)).
- It still uses AppContainer concepts. Network policy maps to the AppContainer capabilities `internetClient` and `privateNetworkClientServer` ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L37-L48)). Access control entries for `ALL_APPLICATION_PACKAGES` give the workload a baseline of directory access in addition to the policy ([filesystem.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L5-L10)).
- Up to v1.0.1, ProcessContainer could fall back to AppContainer-based methods on hosts without native support. v1.1.0 removed these fallbacks "because they were unreliable and could require administrator privileges and permission changes on the host's system drive" ([v1.1.0 release notes](https://github.com/microsoft/mxc/releases/tag/v1.1.0)). The V1 SDK types keep the old tier names for compatibility, but current execution reports only `base-container` ([Node SDK types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L381-L392)).
- The containment value `appcontainer` was an alias in the 0.9 contract. The 1.0.0 contract does not accept it ([1.0.0 policy](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L123-L131)).

An app that uses the AppContainer APIs directly works with Windows-specific profiles, capabilities and access control lists. With MXC, the app writes a policy, and MXC applies it with the backend of each operating system, within the limits that [each backend can enforce](03-choosing-containment.md#what-each-backend-can-enforce).

## MXC and gVisor

gVisor is "an application kernel that implements a Linux-like interface", written in Go and running in user space. Its OCI runtime, `runsc`, works with Docker and Kubernetes. gVisor moves the system interfaces that the host kernel normally implements "into a distinct, per-sandbox application kernel in order to minimize the risk of a container escape exploit". Its documentation also says that gVisor is not a system call filter such as `seccomp-bpf`, nor a wrapper over Linux isolation primitives ([What is gVisor?](https://gvisor.dev/docs/)).

MXC has no gVisor backend. Its default Linux backend, Bubblewrap, takes the other approach: it "uses Linux user namespaces to create isolated sandbox environments without requiring root privileges or a container runtime", and it applies a seccomp filter ([Bubblewrap backend](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L5-L10), [prerequisites](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L44-L47)).

## Copilot's cloud sandbox and local sandboxing

GitHub Copilot offers two separate technologies with similar names ([About cloud sandboxes for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-sandboxes)):

- A **cloud sandbox** is "an isolated Linux environment that GitHub creates for a Copilot session". Copilot clones your repositories into it and runs commands there, so those commands "can't read or change the files on your computer". Its network access follows the firewall settings of Copilot cloud agent.
- **Local sandboxing** keeps the session on your machine and limits which resources Copilot's commands can reach. It is available in Copilot CLI and the GitHub Copilot app, and it "is powered by Microsoft eXecution Container (MXC)" ([About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes)).

GitHub Docs notes that "settings, policies, and commands for one don't apply to the other". A cloud sandbox moves the work off your machine, while local sandboxing keeps it on your machine with restricted access.

## Choosing

| If you need to | Consider |
|---|---|
| Run commands that an app or agent generates against files on the user's machine, with access granted per path | MXC with ProcessContainer, Bubblewrap or Seatbelt |
| Run a Linux toolchain from a Windows app and keep its state between runs | MXC with WSLc |
| Give a team the same tools and runtimes | Dev Containers or Docker |
| Package and run a service | Docker |
| Open an unknown file or app by hand in a disposable Windows | Windows Sandbox |
| Run a different operating system, or keep a hardware boundary around long-lived work | A virtual machine |
| Host many untrusted container workloads on Linux servers | gVisor or Firecracker |
| Move Copilot's whole session off your machine | Copilot cloud sandbox |

These choices can be combined. You can run MXC inside a virtual machine or a Windows 365 Cloud PC, where MXC process isolation "works on a Cloud PC the same way it works on a physical device" ([Windows 365 support for MXC](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs)). You can also run an agent sandbox inside a dev container, with the trade-off described in [MXC and Dev Containers](#mxc-and-dev-containers).

## Summary

- MXC is a policy layer over the isolation mechanisms of each operating system. It does not replace Docker, Dev Containers or virtual machines.
- An MXC policy starts from deny by default. Docker containers and Windows Sandbox enable networking by default.
- The MXC boundary depends on the backend: a restricted process, a separate user session, a Linux container or, with experimental backends, a virtual machine.
- Several technologies on this page sit under MXC backends (Windows Sandbox, WSL containers, LXC, micro-VMs), and others can be combined with MXC.

## Next steps

- [Set up MXC](05-setup.md) on Windows or Linux.
- Go back to [Choosing a containment type](03-choosing-containment.md) to pick a backend.
