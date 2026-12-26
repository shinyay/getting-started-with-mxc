# Frequently asked questions

English | [日本語](../ja/11-faq.md)

> **Level:** all levels · **Reading time:** about 15 minutes · **Based on:** MXC v1.3.0 (released 2026-12-19). The answers were checked on 2026-12-26 against the MXC repository at tag `v1.3.0`, the other sources they link to, and the pages of this guide.

This page gives short answers to questions about MXC and this guide. Each answer links to its sources and ends with the pages that explain more. [12 Glossary](12-glossary.md) explains the terms that the answers use.

- [Basics](#basics)
  - [What is MXC?](#what-is-mxc)
  - [Is MXC a container runtime like Docker? Does it replace Docker, Dev Containers or virtual machines?](#is-mxc-a-container-runtime-like-docker-does-it-replace-docker-dev-containers-or-virtual-machines)
  - [Which operating systems does MXC run on?](#which-operating-systems-does-mxc-run-on)
  - [Is MXC open source, and under which license?](#is-mxc-open-source-and-under-which-license)
  - [Who is MXC for?](#who-is-mxc-for)
  - [What does deny by default mean in practice?](#what-does-deny-by-default-mean-in-practice)
- [Getting started](#getting-started)
  - [Do I need administrator rights?](#do-i-need-administrator-rights)
  - [Which SDK should I use: TypeScript, C# or Rust?](#which-sdk-should-i-use-typescript-c-or-rust)
  - [Can I try MXC without writing code?](#can-i-try-mxc-without-writing-code)
  - [How do I check that my machine can run MXC?](#how-do-i-check-that-my-machine-can-run-mxc)
  - [Which version of the request contract should I use?](#which-version-of-the-request-contract-should-i-use)
- [Policies](#policies)
  - [How do I let a workload use the network?](#how-do-i-let-a-workload-use-the-network)
  - [Why does my request fail when I set `env` on Windows?](#why-does-my-request-fail-when-i-set-env-on-windows)
  - [Can I block a folder inside an allowed folder?](#can-i-block-a-folder-inside-an-allowed-folder)
  - [Can MXC restrict windows, the clipboard or input?](#can-mxc-restrict-windows-the-clipboard-or-input)
  - [How do I find the smallest policy a tool needs?](#how-do-i-find-the-smallest-policy-a-tool-needs)
- [Running workloads](#running-workloads)
  - [What is the difference between create-and-run and a lifecycle?](#what-is-the-difference-between-create-and-run-and-a-lifecycle)
  - [Which backends keep state between commands?](#which-backends-keep-state-between-commands)
  - [Can I run an interactive program?](#can-i-run-an-interactive-program)
  - [How do I stop a command that runs too long?](#how-do-i-stop-a-command-that-runs-too-long)
- [GitHub Copilot](#github-copilot)
  - [Does GitHub Copilot use MXC?](#does-github-copilot-use-mxc)
  - [How do I turn on the local sandbox in Copilot CLI?](#how-do-i-turn-on-the-local-sandbox-in-copilot-cli)
  - [Can administrators require the sandbox?](#can-administrators-require-the-sandbox)
- [Security](#security)
  - [Is MXC a security boundary, and what does it not protect against?](#is-mxc-a-security-boundary-and-what-does-it-not-protect-against)
  - [Can I use the experimental backends in production?](#can-i-use-the-experimental-backends-in-production)
  - [Does MXC protect secrets such as API keys?](#does-mxc-protect-secrets-such-as-api-keys)
  - [Can I run an AI agent's tool calls or an MCP server in MXC?](#can-i-run-an-ai-agents-tool-calls-or-an-mcp-server-in-mxc)
- [Troubleshooting](#troubleshooting)
  - [My request fails with `backend_unavailable`. What now?](#my-request-fails-with-backend_unavailable-what-now)
  - [How do I tell whether MXC or my command failed?](#how-do-i-tell-whether-mxc-or-my-command-failed)
  - [Where do I find logs and diagnostics?](#where-do-i-find-logs-and-diagnostics)
- [Releases and the future](#releases-and-the-future)
  - [What changed in v1.3.0, and how do I upgrade?](#what-changed-in-v130-and-how-do-i-upgrade)
  - [What is planned next?](#what-is-planned-next)
- [This guide](#this-guide)
  - [What did this guide actually run, and where?](#what-did-this-guide-actually-run-and-where)
  - [I found a mistake. How do I report it?](#i-found-a-mistake-how-do-i-report-it)

## Basics

### What is MXC?

MXC (Microsoft eXecution Container) is described upstream as "a **sandboxed code execution system** for running untrusted code (model output, plugins, and tools) on Windows, Linux, and macOS" ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L3-L6)). Your app, the host, writes a policy that says what a workload may access. MXC validates the request, selects a backend, which is the operating system mechanism that enforces the policy, and starts the workload ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L39-L46)). You call it through an SDK for TypeScript, C# or Rust, or through an executor program such as `wxc-exec.exe`.

More: [01 What is MXC](01-what-is-mxc.md), [02 Core concepts](02-core-concepts.md#four-layers), [Glossary](12-glossary.md)

### Is MXC a container runtime like Docker? Does it replace Docker, Dev Containers or virtual machines?

No. MXC is not a new kind of container or virtual machine. GitHub Docs describes it as "a cross-platform technology that provides a common interface to the isolation mechanisms available on each operating system" ([About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes)). Depending on the backend, the isolation is a process sandbox, a Linux container, a separate user session or a virtual machine ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L716-L726)). Docker, Dev Containers and VMs package or host whole environments; MXC limits what one command or program may reach, so the tools can be used together.

More: [04 Comparison](04-comparison.md#the-short-answer), [MXC and Docker](04-comparison.md#mxc-and-docker), [Choosing](04-comparison.md#choosing)

### Which operating systems does MXC run on?

Windows 11 (x64, ARM64), Linux (x64, ARM64) and macOS (ARM64, x64) ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L53-L59)). The default backend is ProcessContainer on Windows, Bubblewrap on Linux and Seatbelt on macOS; Seatbelt needs macOS 15 or later. On Windows, ProcessContainer needs a minimum build, for example 26100.9278 on 24H2 ([os-version-support.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L7-L12)). This guide has labs for Windows and Linux only, not for macOS.

More: [01 What is MXC](01-what-is-mxc.md#what-container-means-in-mxc), [05 Setup](05-setup.md#step-1-check-the-host), [Backend matrix](reference/backend-matrix.md)

### Is MXC open source, and under which license?

Yes. MXC is open source under the MIT License ([LICENSE.md](https://github.com/microsoft/mxc/blob/v1.3.0/LICENSE.md)). Version 1.0.0, released on 2026-10-07, was the first stable release of the SDKs. This guide is a separate community project and is also published under the MIT License.

More: [01 What is MXC](01-what-is-mxc.md#status), [Contributing](../../CONTRIBUTING.md)

### Who is MXC for?

Anyone whose app runs code that it did not write. GitHub Copilot uses MXC for its local sandboxing, app and agent developers add the SDK to their own apps, and IT administrators deploy and govern it in organizations ([01 What is MXC](01-what-is-mxc.md#who-uses-mxc)). This guide also has reading paths for security reviewers, platform and CI engineers, and contributors to MXC.

More: [00 Learning paths](00-learning-paths.md#paths-by-role)

### What does deny by default mean in practice?

A workload gets only what the policy grants. When it touches a file or other resource that is not granted, the access is blocked and the operating system returns its usual "Access is denied" error ([learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L5-L7)). Without a network section, outbound traffic, inbound traffic and host loopback are all denied ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L156-L160)). Without a UI section, a backend that enforces UI policy applies full lockdown, but a backend that does not enforce it applies no restriction ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L670-L675)). The backend still provides what a process needs to start, so the workload does not run without a system environment.

More: [01 What is MXC](01-what-is-mxc.md#deny-by-default), [02 Core concepts](02-core-concepts.md#deny-by-default-and-what-the-backend-provides)

## Getting started

### Do I need administrator rights?

Not for most of the labs. ProcessContainer runs without elevation ([L100-01](../../workshops/L100-01-run-with-wxc-exec/README.md#prerequisites)), Seatbelt needs no root ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L15)), and Bubblewrap needs neither root nor a container runtime ([bubblewrap-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L5-L10)). LXC is different: "A config with no `network` section can run without sudo once the host is set up for unprivileged LXC. Everything else needs root." ([lxc-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L66-L69)) Some host setup also needs an administrator, for example enabling the Windows Sandbox feature or removing the folders that IsolationSession containers leave behind. IsolationSession itself needs Windows to have enabled isolation sessions, which MXC cannot do ([availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L10-L27)).

More: [05 Setup](05-setup.md#step-1-check-the-host), [10 Troubleshooting](10-troubleshooting.md#before-the-run-what-the-host-needs), [Leftovers and cleanup](10-troubleshooting.md#leftovers-and-cleanup)

### Which SDK should I use: TypeScript, C# or Rust?

Use the one that matches your app; the three SDKs have the same V1 API, and each lab that uses an SDK does the same steps in all three. The packages are `@microsoft/mxc-sdk` (Node.js 24 or later), `Microsoft.Mxc.Sdk` (.NET 8 or later) and the `mxc-sdk` crate ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L61-L79)). The Node and .NET packages include the native runtime assets, while the Rust crate builds MXC and the backends you select as features into your app. This guide uses version 1.3.0 of all three.

More: [05 Setup](05-setup.md#step-2-install-an-sdk), [L100-03](../../workshops/L100-03-sdk-quickstart/README.md), [Cheat sheet](reference/cheat-sheet.md)

### Can I try MXC without writing code?

Yes, in two ways. The executor `wxc-exec.exe` runs a request JSON file, and lab L100-01 uses it to try allowed and denied actions on Windows. If you use GitHub Copilot CLI, lab L100-02 turns on its local sandbox, which MXC powers, and lets you watch what it blocks.

More: [L100-01](../../workshops/L100-01-run-with-wxc-exec/README.md), [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.md), [05 Setup](05-setup.md#two-ways-to-use-mxc)

### How do I check that my machine can run MXC?

Ask the executor or the SDK before you run a workload. On Windows, `wxc-exec.exe --probe` says whether the host can enforce a request on ProcessContainer ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L170-L173)), and `--dry-run` validates the request without running it ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L68-L70)). On Linux, `lxc-exec --available-backends` lists the backends the host offers ([bubblewrap-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1106-L1112)). The SDKs have functions for the same checks. When an SDK reports the host as supported, check that your backend is in the list: MXC does not fall back to another backend.

More: [05 Setup](05-setup.md#step-4-check-that-mxc-runs), [L200-05](../../workshops/L200-05-pre-run-checks/README.md), [10 Troubleshooting](10-troubleshooting.md#before-the-run-what-the-host-needs)

### Which version of the request contract should I use?

Use `"version": "1.0.0"`, the current stable contract. `0.9.0-alpha` is still accepted as the minimum supported contract, and `1.1.0-alpha` is the development contract, which may change ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L880-L900)). The spelling must match exactly: there is no default, range or latest-version fallback, and a request without a version is rejected. Use `1.1.0-alpha` only for development features and experimental backends, not for production.

More: [02 Core concepts](02-core-concepts.md#contract-versions), [13 Releases and migration](13-releases-and-migration.md#from-0x-to-10)

## Policies

### How do I let a workload use the network?

Add a `network` section, because without one all traffic is denied ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L156-L160)). Outbound rules allow or deny numeric address ranges (CIDR) and ports; they "are direct network policy, not hostname filtering" ([policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L91-L98)). To allow host names, run a proxy that your host controls and set it in `runtimeConfig.networkProxy`. Outside WSLc, the request must then deny egress and have no egress rules, and the proxy filters the destinations; a proxy setting alone does not guarantee that direct connections are blocked ([policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L100-L110)). On Linux, an outbound rule or a proxy takes Bubblewrap out of its isolated mode, and the other modes need extra tools such as `slirp4netns` ([Architecture 07](architecture/07-linux-backends.md#network-modes-inside)). On Windows, IsolationSession cannot restrict the network at all: its request must allow all traffic ([Architecture 03](architecture/03-policy-model.md#network)).

More: [Allow one destination](09-policy-cookbook.md#allow-one-destination), [Send all traffic through your proxy](09-policy-cookbook.md#send-all-traffic-through-your-proxy), [L200-02](../../workshops/L200-02-network-policy/README.md), [Architecture 03](architecture/03-policy-model.md#network)

### Why does my request fail when I set `env` on Windows?

A supplied `process.env` replaces the default environment unless you also set `process.inheritDefaultEnv: true` ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L506-L521)). The Windows process container requires `SYSTEMROOT` and `LOCALAPPDATA`, so an environment that omits them, including `[]`, "is rejected before launch rather than used" with `policy_validation` ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L523-L529)). Add those two variables with their real values, and `PATH` if the command needs it, or set `inheritDefaultEnv`.

More: [Pass only the variables a command needs](09-policy-cookbook.md#pass-only-the-variables-a-command-needs), [Architecture 03](architecture/03-policy-model.md#process-settings-that-affect-containment)

### Can I block a folder inside an allowed folder?

Yes. List it in `deniedPaths`. In this guide's recipe, a denied folder inside a read-write grant stayed denied on Windows and on Linux. On Windows, `deniedPaths` needs PSEC deny support, and on a host without it the request is rejected before it runs ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L575-L577)). Overlaps follow per-backend rules: on Windows BaseContainer, an explicitly granted child of a denied folder stays writable ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L595-L605)).

More: [Keep secrets out of a writable project](09-policy-cookbook.md#keep-secrets-out-of-a-writable-project), [Architecture 03](architecture/03-policy-model.md#overlapping-paths), [L200-01](../../workshops/L200-01-filesystem-policy/README.md)

### Can MXC restrict windows, the clipboard or input?

Yes, on Windows ProcessContainer and macOS Seatbelt, which are the only backends that enforce the `ui` section ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L683-L691)). By default, `disable` is `true`, `clipboard` is `"none"` and `injection` is `false`, so the workload gets no windows, no clipboard and no synthetic keyboard or mouse input ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L677-L681)). IsolationSession and WSLc reject a `ui` section, and so do the experimental MicroVM and Windows 365 for Agents backends ([nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L158), [w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L45-L46)). No other backend enforces it; each backend's guide says whether it rejects or ignores the section ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L683-L691)). On Windows, a program that needs a user interface fails with `0xC0000142` until you allow it.

More: [Allow a program with a user interface](09-policy-cookbook.md#allow-a-program-with-a-user-interface), [L200-03](../../workshops/L200-03-ui-policy/README.md), [Architecture 03](architecture/03-policy-model.md#ui)

### How do I find the smallest policy a tool needs?

Use Learning Mode on Windows ProcessContainer or macOS Seatbelt ([learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L16-L20)). With `captureDenials` in `"block"` mode, which is the default, accesses stay denied and are recorded, so containment is unchanged; you add what the record shows and run again ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L297-L306)). The `"allow"` mode allows and logs every access, which relaxes deny-by-default. Do not use `wxc-exec --audit` with untrusted code: it "turns off all sandbox security for the workload being analyzed" ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L121-L124)).

More: [Build a policy from a run](09-policy-cookbook.md#build-a-policy-from-a-run), [L300-01](../../workshops/L300-01-learning-mode/README.md), [02 Core concepts](02-core-concepts.md#learning-mode)

## Running workloads

### What is the difference between create-and-run and a lifecycle?

Create-and-run (one-shot) creates a container, runs one command and removes the container in a single call. A lifecycle splits this into five calls: provision, start, exec (any number of times), stop and deprovision ([container-lifecycle.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L129-L144)). Provision returns a container ID, and your program must keep it: MXC "retains no state between calls" ([container-lifecycle.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L59-L63)). Use one-shot unless you need to keep state between commands, and always deprovision a lifecycle container, also after a failure.

More: [Architecture 10](architecture/10-lifecycle-and-io.md#one-shot-and-lifecycle), [02 Core concepts](02-core-concepts.md#lifecycles-one-shot-and-stateful)

### Which backends keep state between commands?

In the V1 SDKs, IsolationSession and WSLc support a lifecycle, so a container can keep files and processes between commands ([container-lifecycle.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L296-L299)). The schema also lists Windows Sandbox, which is experimental and needs experimental authorization ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L791-L793)). The experimental MicroVM and Windows 365 for Agents backends also have lifecycle operations on the development contract `1.1.0-alpha`, and they need the same authorization ([policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/dev/policy.md?plain=1#L182-L190)). ProcessContainer, Bubblewrap, LXC and Seatbelt run one-shot only.

More: [Architecture 10](architecture/10-lifecycle-and-io.md#which-backends-support-a-lifecycle), [Keep a container between commands](09-policy-cookbook.md#keep-a-container-between-commands), [L300-02](../../workshops/L300-02-isolation-session/README.md), [L300-03](../../workshops/L300-03-wslc/README.md)

### Can I run an interactive program?

Yes, with a pseudo-terminal (PTY) on some backends. Create-and-run PTY support covers IsolationSession, Bubblewrap, LXC and Seatbelt, and a PTY in an existing container is IsolationSession-only ([api.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L24-L30)). The Node.js SDK can also open a PTY on Windows ProcessContainer through `wxc-exec`. For programs that only read input, a streaming spawn gives you a writable stdin.

More: [Architecture 10](architecture/10-lifecycle-and-io.md#input-and-output), [02 Core concepts](02-core-concepts.md#input-and-output), [L200-04](../../workshops/L200-04-ways-to-run/README.md)

### How do I stop a command that runs too long?

Set `process.timeout` in milliseconds. What `0` means depends on the backend; ProcessContainer, WSLc and LXC treat it as no timeout ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L498-L504)). In this guide's recipe, a 3000 ms limit ended an endless loop with `backend_error` and exit code -1 (255 in Linux shells), and the output written before the limit was kept.

More: [Stop a command that runs too long](09-policy-cookbook.md#stop-a-command-that-runs-too-long), [Architecture 10](architecture/10-lifecycle-and-io.md#timeouts-and-termination)

## GitHub Copilot

### Does GitHub Copilot use MXC?

Yes. Local sandboxing in GitHub Copilot CLI, the GitHub Copilot app and VS Code sessions using Agent Host became generally available on 2026-10-07 ([GitHub Changelog](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/)), and it "is powered by Microsoft eXecution Container (MXC)" ([About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes)). It is turned off by default. Copilot cloud agent and cloud sessions do not use MXC: they run in a Linux environment that GitHub hosts.

More: [06 GitHub Copilot and MXC](06-github-copilot-and-mxc.md#where-copilot-uses-mxc), [How Copilot uses MXC](06-github-copilot-and-mxc.md#how-copilot-uses-mxc)

### How do I turn on the local sandbox in Copilot CLI?

Run `/sandbox enable`, which turns it on and saves the setting for new sessions. `/sandbox enable session` or the `--sandbox` option turns it on for one session only, and `/sandbox policy` shows the policy in effect. On Windows, Copilot's sandbox needs Windows 11 version 25H2 with KB5124010 or later, or version 26H1 with KB5124006 or later. This guide used Copilot CLI 1.0.129.

More: [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.md), [What each OS needs](06-github-copilot-and-mxc.md#what-each-os-needs)

### Can administrators require the sandbox?

Yes, with the `sandbox` key of Copilot's enterprise managed settings, which "Enforces minimum local sandbox restrictions" for Copilot CLI, VS Code Agent Host sessions and the Copilot app. For example, `enabled: true` requires the sandbox, `allowBypass: false` removes the way to run outside it, and `failIfUnavailable: true` blocks the session on a host that cannot sandbox. The key needs Copilot CLI 1.0.93, VS Code 1.141.0 or the Copilot app 1.1.26 or later, and "Connections from older clients are blocked" ([Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#client-support-by-key)).

More: [07 Enterprise governance](07-enterprise-governance.md#github-copilots-managed-settings), [06 Managed settings](06-github-copilot-and-mxc.md#managed-settings), [L400-05](../../workshops/L400-05-copilot-managed-settings/README.md)

## Security

### Is MXC a security boundary, and what does it not protect against?

MXC enforces the policy with the backend's mechanism, so the strength of the boundary depends on the backend: process sandboxes and containers share the host's kernel, and the VM-based backends add their own. Containment does not make generated instructions, outputs or permitted actions trustworthy ([MXC overview](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/)). Tearing down a sandbox does not undo writes to granted folders or actions through permitted network services ([MXC architecture](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)). MXC also does not protect what you grant, the environment you pass, or the host code that runs outside MXC.

More: [08 Security model](08-security-model.md#what-separates-the-workload-from-your-computer), [What MXC does not protect](08-security-model.md#what-mxc-does-not-protect), [01 What MXC does not do](01-what-is-mxc.md#what-mxc-does-not-do)

### Can I use the experimental backends in production?

No. MicroVM, Hyperlight, Windows Sandbox and Windows 365 for Agents are experimental. They need the development contract `1.1.0-alpha` and an explicit opt-in, the executor's `--experimental` flag or the experimental option of the V1.Dev JSON APIs; upstream says that development-contract fields and experimental backends "are for development and testing, not production dependencies" ([api-reference README](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/README.md?plain=1#L18-L25)). The typed V1 SDK APIs never authorize them, so such a request fails with `backend_unavailable` ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L584-L588)).

More: [Architecture 09](architecture/09-experimental-backends.md#what-experimental-means-in-v130), [02 Core concepts](02-core-concepts.md#experimental-backends-and-authorization)

### Does MXC protect secrets such as API keys?

Only if you keep them out of the workload's reach. Deny the files that hold secrets, and pass only the environment variables the command needs: on Windows, a request without `env` gets a default user profile block, so variables saved for your user reach the workload ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L98-L111)), while Bubblewrap on Linux never inherits the host environment ([bubblewrap-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L427-L430)). Once the workload holds a token, a list of allowed sites does not protect it. Lab L400-03 keeps the token in the host and gives the workload a placeholder that a proxy swaps for the token.

More: [08 The environment](08-security-model.md#the-environment), [Credentials that the workload holds](08-security-model.md#credentials-that-the-workload-holds), [L400-03](../../workshops/L400-03-credential-proxy/README.md), [Keep credentials out of the workload](09-policy-cookbook.md#keep-credentials-out-of-the-workload)

### Can I run an AI agent's tool calls or an MCP server in MXC?

Yes. Lab L400-01 runs the shell commands of an agent built with the Microsoft Copilot SDK 2.0.16 in MXC, in TypeScript, C# and Rust, and lab L400-02 runs a local MCP server over stdio in a sandbox. Your host app chooses the policy, not the model: a coding agent "must not choose or expand its own authority without trusted logic or human approval" ([MXC architecture](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)). In Copilot, remote MCP servers are never sandboxed.

More: [Contain an agent's tool command](09-policy-cookbook.md#contain-an-agents-tool-command), [Run a local MCP server](09-policy-cookbook.md#run-a-local-mcp-server), [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.md), [L400-02](../../workshops/L400-02-mcp-server-sandbox/README.md), [08 Who is trusted](08-security-model.md#who-is-trusted)

## Troubleshooting

### My request fails with `backend_unavailable`. What now?

`backend_unavailable` means that the host lacks something the backend needs, and the executor exits with -1 ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L871-L884)). Common causes are a Windows without PSEC, such as Windows Server or GitHub's `windows-latest` runner, WSL or the WSLc files missing, and an optional Windows feature that is off. An experimental backend used without the opt-in gets the same code ([experimental.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/experimental.rs#L19-L33)). Check the host with the probe or the list of available backends, then look up the message in the troubleshooting tables.

More: [10 Before the run: what the host needs](10-troubleshooting.md#before-the-run-what-the-host-needs), [10 First, find out who failed](10-troubleshooting.md#first-find-out-who-failed)

### How do I tell whether MXC or my command failed?

Look at the end of stderr and at the exit code. If MXC refused the request, stderr ends with one JSON line, the error envelope, and the executor exits with 1. If the backend could not provide or run the sandbox, the envelope says `backend_unavailable` or `backend_error`, and the exit code is -1 (255 in Linux shells) ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L871-L875)). If there is no envelope, the command ran and the exit code is its own ([script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L144-L173)). A command can print a line that looks like an envelope, so treat envelopes as diagnostics: "the exit code and a held `ScriptResponse` are authoritative" ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L896-L899)).

More: [10 First, find out who failed](10-troubleshooting.md#first-find-out-who-failed), [Architecture 12](architecture/12-diagnostics-and-telemetry.md#the-error-envelope)

### Where do I find logs and diagnostics?

The executors have three switches. `--debug` prints MXC's steps while the request runs ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L109-L116)); for a one-shot run they mix with the command's output, so use it by hand. `--log-file <path>` appends MXC's notes and audit records to a file. MXC redacts environment variable values in its diagnostic output, but treat the file as sensitive: it "still reveals paths, capabilities, and policy shape" ([diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L325-L329)). `MXC_DIAG_CONSOLE=1` sends the notes to the diagnostic console. Learning Mode records what a command tried to reach.

More: [10 Getting more information](10-troubleshooting.md#getting-more-information), [Architecture 12](architecture/12-diagnostics-and-telemetry.md#debug-output)

## Releases and the future

### What changed in v1.3.0, and how do I upgrade?

v1.3.0, released on 2026-12-19, adds development features on the `1.1.0-alpha` contract, a `--config-env` option for `wxc-exec` ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L49-L52)), and stricter loading of native libraries ([release notes](https://github.com/microsoft/mxc/releases/tag/v1.3.0)). Requests on the stable contract need no change from 1.2. .NET Release builds ignore `MXC_FFI_DIR`, Node.js requires a fully qualified `MXC_FFI_DIR` and ignores a `MXC_BIN_DIR` that is not fully qualified, and Windows no longer searches `PATH` or the working directory for MXC's native libraries. Take the executors from the same release as the SDK: "Use the binaries from the same release as your SDK package." ([Learn: MXC releases](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/releases#command-line-tools))

More: [13 v1.3.0](13-releases-and-migration.md#v130-2026-12-19), [From 1.2 to 1.3](13-releases-and-migration.md#from-12-to-13), [Checklist](13-releases-and-migration.md#checklist-from-0x-straight-to-130)

### What is planned next?

The MXC maintainers "plan milestones only one month ahead, not as a longer-term roadmap", and "milestone dates are planning targets, not guaranteed release dates" ([repository-management.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/repository-management.md?plain=1#L113-L116)). As of 2026-12-26, some announced items were not generally available yet, for example Intune's MXC policy (private preview) and MicroVM on Windows ARM64 and Linux, which the v1.3.0 documents describe as future work ([nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L10-L12)). None of this is a commitment; read the source again before you plan around it.

More: [14 Roadmap and future](14-roadmap-and-future.md#how-to-read-this-page), [What you cannot use yet](14-roadmap-and-future.md#what-you-cannot-use-yet)

## This guide

### What did this guide actually run, and where?

The labs ran on Windows 11 and on Linux; there are no macOS labs. Each lab has a verify script that checks that allowed operations succeed and denied ones fail for the expected reason, and a verification record with the date, the OS build and the versions used. The labs were verified between 2026-12-23 and 2026-12-26, and each page states what it ran and when. CI checks that links into MXC are pinned to v1.3.0 and that the English and Japanese pages match in structure.

More: [Hands-on labs](../../README.md#hands-on-labs), [How this guide is checked](../../README.md#-how-this-guide-is-checked), [00 Learning paths](00-learning-paths.md#which-labs-run-where)

### I found a mistake. How do I report it?

Corrections are welcome. [CONTRIBUTING.md](../../CONTRIBUTING.md) describes the rules and the checks to run before a pull request, including updating both the English and the Japanese page and saying what you verified. This is a community guide, not an official Microsoft or GitHub publication. If you found a security vulnerability in MXC itself, do not open a public issue: "Please do not report security vulnerabilities through public GitHub issues." ([SECURITY.md](https://github.com/microsoft/mxc/blob/v1.3.0/SECURITY.md?plain=1#L10-L14))

More: [Contributing](../../README.md#-contributing), [08 Security model](08-security-model.md)

## Next steps

- [12 Glossary](12-glossary.md): the terms that the answers use.
- [10 Troubleshooting](10-troubleshooting.md): what to do when a run fails.
- [00 Learning paths](00-learning-paths.md): where to start, by role and level.
- [Cheat sheet](reference/cheat-sheet.md): executor flags, request fields, SDK calls and error codes on one page.
