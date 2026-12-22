# What is MXC?

English | [日本語](../ja/01-what-is-mxc.md)

> **Level:** L100, no prior knowledge needed · **Reading time:** about 15 minutes · **Based on:** MXC v1.3.0 (released 2026-12-19)

This page explains what Microsoft eXecution Container (MXC) is, which problem it solves and what it does not do. You do not need to know about containers or Windows security to read it.

## The problem: code you did not write runs with your permissions

Apps, AI agents and developer tools often run code that they did not write and cannot fully control: commands that a model generates, third-party tools and plugins, and scripts that users supply. Without containment, that code can inherit broad access to files, credentials, network services and other resources ([Microsoft Learn: MXC overview](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/)).

Think of a coding agent that runs `npm test` in your repository. As an ordinary process, the test command runs with your user account. It can read every file you can read, including SSH keys and cloud credentials, it can change files outside the repository, and it can connect to any host on the internet. Usually nothing bad happens. But a model can misread a request, and a tool or a dependency can do something you did not expect. With MXC, the agent can narrow what the command can access, without changing the command.

<!-- figure:F01 -->
![Figure F01: MXC narrows what a command can reach, without changing the command](../../assets/figures/en/what-mxc-changes.svg)

<details>
<summary>Description of Figure F01</summary>

An example showing that MXC narrows what a command can reach, without changing the command: a coding agent runs npm test, compared as an ordinary process and in one of MXC's process backends. Four cards at the top show what changes, namely what the workload can reach: each gives the ordinary process first and, after a down arrow, the result with MXC. Reading files goes from every file you can read, including SSH keys and cloud credentials, to the granted host paths, plus the files that the backend allows by default. Writing files goes from anywhere you can write, even outside the repository, to the read-write paths. Scratch space varies by backend: in a check on 2026-12-21, ProcessContainer with the default environment, and Bubblewrap, let the workload write to a temporary folder for each run. The network goes from any host on the internet to denied unless the policy grants it. The user interface goes from your desktop's windows, clipboard and synthetic input to all locked down when the policy has no ui section, on ProcessContainer and Seatbelt. A divider says that a denied file operation fails with an OS error, such as Access is denied on Windows. A highlighted band at the bottom lists what stays: the same npm test command, the repository used in place rather than copied, the output and exit code returned to the host, and the host app as the one that sets the policy.

</details>
<!-- /figure:F01 -->

## MXC in one sentence

The MXC repository describes MXC as "a **sandboxed code execution system** for running untrusted code (model output, plugins, and tools) on Windows, Linux, and macOS" ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L3-L6)). Microsoft Learn calls it "an open-source, policy-driven execution technology for running workloads with defined resource permissions" ([MXC overview](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/)).

In practice, it works like this:

1. Your app, the **host**, decides what a piece of work, the **workload**, may access. For example: read this folder, write that folder, no network. This description is the **policy**.
2. The host passes the workload and the policy to MXC, through an SDK for TypeScript, C# (.NET) or Rust, or through an executor program such as `wxc-exec.exe`.
3. MXC validates the request, selects a **backend**, which is the operating system mechanism that enforces the policy, and starts the workload in the resulting container ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L39-L46)).
4. The host receives the output and the exit status, and decides what to do with them.

```mermaid
flowchart LR
    Host["Host app<br/>(trusted)"] -- "workload + policy" --> MXC["MXC<br/>validate, select backend"]
    MXC --> Backend["Backend<br/>(OS mechanism)"]
    Backend --> Workload["Workload<br/>(contained)"]
    Workload -. "output, exit code" .-> Host
```

The host stays in charge. Microsoft Learn says that the host app "remains responsible for policy decisions" and that a coding agent "must not choose or expand its own authority without trusted logic or human approval" ([MXC architecture](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)).

## Deny by default

MXC sandboxes are deny-by-default. When a workload touches a file, registry key or other resource that the policy does not grant, the access is blocked and the operating system returns its usual "Access is denied" error ([learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L5-L7)). The backend still provides the operating system resources that a process needs to start, so deny-by-default does not mean that the process runs without a system environment ([Author and validate an MXC policy](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy)).

The same idea applies to the network and the user interface:

- If you omit the network policy, outbound traffic, inbound traffic and host loopback are all denied ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L156-L160)).
- On a backend that enforces UI policy, omitting the UI policy means full lockdown: no windows, no clipboard and no synthetic input ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L670-L675)).

A policy is therefore a short list of exceptions. If you forget to grant something, the workload fails with an access error instead of silently getting access. To find out what a workload needs, MXC offers Learning Mode on Windows ProcessContainer and macOS Seatbelt ([learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L16-L20)).

## What a policy controls

| Area | What you can grant | Example |
|---|---|---|
| Files | Read-only, read-write and denied paths | Read `C:\mxc-lab\input`, write `C:\mxc-lab\output`, nothing else |
| Network | Outbound traffic with allow and deny rules by IP range (CIDR), protocol and port; inbound traffic; host loopback; or an HTTP(S) proxy that your app runs | Deny everything, or allow TCP port 443 to one address range |
| User interface | Windows and graphics, clipboard, synthetic keyboard and mouse input | No windows, no clipboard, no input injection |
| Process | Command line, working directory, environment variables, timeout | Run `node build.js` and stop it after 30 seconds |

Sources: the filesystem, network and UI sections of [schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L543-L551), and the [1.0.0 containment policy](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md).

Not every backend enforces every area. Windows ProcessContainer and macOS Seatbelt enforce the UI policy, and other backends do not implement UI restrictions ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L683-L691)). IsolationSession rejects filesystem and UI policies and requires unrestricted networking ([MXC architecture](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)). [Choosing a containment type](03-choosing-containment.md) explains how to pick a backend that can enforce what you need.

## What "container" means in MXC

In MXC, a container is the isolated environment in which a command or program runs: a process sandbox, a Linux container, a separate user session or a virtual machine ([glossary.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L9)). It does not have to be a virtual machine or a container image ([MXC overview](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/)).

Each operating system has a default backend and some alternatives ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L53-L59)):

| Host | Default backend | Other backends |
|---|---|---|
| Windows 11 (x64, ARM64) | ProcessContainer: process isolation | IsolationSession: a separate Windows user and session<br>WSLc: Linux containers through WSL<br>Windows Sandbox\*, MicroVM\* (x64 only), Hyperlight\* |
| Linux (x64, ARM64) | Bubblewrap: unprivileged process sandbox | LXC: Linux containers<br>Hyperlight\* |
| macOS (ARM64, x64) | Seatbelt: the macOS sandbox | None |

\* Experimental. Experimental backends need an explicit opt-in and the development contract. The README marks Hyperlight as experimental only on Windows, but MXC's backend registry classifies the Hyperlight backend as experimental on every platform ([backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L63-L67)).

On Windows, ProcessContainer uses the native PSEC API (`CreateProcessSecurityEnvironment`) to run the workload in a BaseContainer ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L283-L286), [filesystem.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L5)). On Linux, Bubblewrap is unprivileged sandboxing through user namespaces, and on macOS, Seatbelt requires macOS 15 or later ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L727-L728)).

## A first look

This request runs a command in a Windows ProcessContainer. It grants read-only access to one folder and write access to another, and it denies all outbound network traffic.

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

Save it as `policy.json` and run it with the `wxc-exec.exe` executor from the MXC release. A command after `--` replaces `process.commandLine`, so you can try several commands with the same policy:

```powershell
wxc-exec.exe policy.json
wxc-exec.exe policy.json -- cmd.exe /c "echo done> C:\mxc-lab\output\result.txt"
wxc-exec.exe policy.json -- cmd.exe /c "echo changed> C:\mxc-lab\input\hello.txt"
wxc-exec.exe policy.json -- cmd.exe /c type C:\mxc-lab\secret.txt
wxc-exec.exe policy.json -- curl.exe -sS -m 8 https://example.com -o NUL
```

The results on Windows 11 26H2 (build 26300.10191) with MXC v1.3.0, on 2026-12-21:

| Command | Policy says | Output | Exit code |
|---|---|---|---|
| Read `input\hello.txt` | Read-only grant | `hello from the input folder` | 0 |
| Write `output\result.txt` | Read-write grant | (none; the file is written) | 0 |
| Write `input\hello.txt` | Read-only, so writing is denied | `Access is denied.` | 1 |
| Read `C:\mxc-lab\secret.txt` | Not granted, so denied | `Access is denied.` | 1 |
| Download a web page | Outbound traffic denied | `curl: (6) Could not resolve host: example.com` | 6 |

The lab [L100-01](../../workshops/L100-01-run-with-wxc-exec/README.md) walks through these steps in detail.

## Who uses MXC

- **GitHub Copilot.** Local sandboxing in GitHub Copilot CLI, the GitHub Copilot app and VS Code sessions that use Agent Host is powered by MXC ([GitHub Changelog, 2026-10-07](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/)). It uses BaseContainer on Windows, Seatbelt on macOS and Bubblewrap on Linux ([Windows Command Line blog, 2026-10-07](https://commandline.microsoft.com/local-models-sandboxed-tools-github-windows/)).
- **App and agent developers.** They add the SDK from npm, NuGet or crates.io to their own apps ([MXC overview](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/)).
- **IT administrators.** Microsoft publishes guidance for deploying governed agents in organizations, and Windows 365 Cloud PCs support MXC process isolation ([Enterprise Deployment of Governed Agents on Windows](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/), [Windows 365 support for MXC](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs)). Configuring MXC policies through Intune is in private preview as of 2026-12-02 ([MXC overview](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/)).

## What MXC does not do

- **It does not make output trustworthy.** Containment limits what a workload can do. It does not make generated instructions, outputs or permitted actions trustworthy, so validate results before your app acts on them ([MXC overview](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/)).
- **It does not contain the host.** Code that the host runs outside MXC is not contained ([MXC architecture](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)).
- **It does not undo permitted actions.** Tearing down a sandbox does not undo writes to granted host folders or actions performed through permitted network services ([MXC architecture](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)).
- **It does not give every backend the same strength.** Backends have different security properties. A successful launch only shows that MXC accepted the configuration, so test both permitted and denied operations ([platform support](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)).
- **It does not replace other controls.** Agent identity, device management and data protection are separate layers; MXC containment is one of them ([Agent governance](https://learn.microsoft.com/en-us/windows/security/application-security/agent-governance)).
- **It does not manage container state for you.** In lifecycle operations, the backend owns the sandbox and the caller keeps its ID. MXC keeps no state between calls and is not a sandbox orchestrator ([container-lifecycle.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L1-L66)).

## Status

- MXC is open source under the MIT License ([LICENSE.md](https://github.com/microsoft/mxc/blob/v1.3.0/LICENSE.md)).
- Version 1.0.0, released on 2026-10-07, was the first stable release of the SDKs, with the V1 APIs as the stable compatibility boundary for the 1.x releases ([v1.0.0 release](https://github.com/microsoft/mxc/releases/tag/v1.0.0)). It was also the first release to include the stable `1.0.0` request schema ([schemas/stable at v1.0.0](https://github.com/microsoft/mxc/tree/v1.0.0/schemas/stable)).
- This guide is based on v1.3.0, released on 2026-12-19 ([v1.3.0 release](https://github.com/microsoft/mxc/releases/tag/v1.3.0)).

## Terms used on this page

| Term | Meaning |
|---|---|
| Host | Your trusted app or agent runtime. It chooses the policy, starts the workload and handles the results. |
| Workload | The command or program that runs inside the container. |
| Policy | The rules for what the workload may access. |
| Backend | The MXC implementation of a containment technology, such as Bubblewrap on Linux. |
| Executor | A command-line program, such as `wxc-exec.exe`, that runs an MXC request JSON file without an SDK. |

See the [terminology table](reference/terminology.md) for more terms and their Japanese translations.

## Next steps

- [Core concepts](02-core-concepts.md): the building blocks of MXC in more detail
- [Choosing a containment type](03-choosing-containment.md): which backend fits your workload
- [Setting up MXC](05-setup.md): install an SDK or the executors and check your host
