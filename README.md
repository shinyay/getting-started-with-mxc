# Getting Started with MXC (Microsoft eXecution Container)

[![Docs check](https://github.com/shinyay/getting-started-with-mxc/actions/workflows/docs-check.yml/badge.svg)](https://github.com/shinyay/getting-started-with-mxc/actions/workflows/docs-check.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![MXC v1.3.0](https://img.shields.io/badge/MXC-v1.3.0-0078d4)](https://github.com/microsoft/mxc/releases/tag/v1.3.0)

English | [日本語](README.ja.md)

> **Run untrusted code, such as the commands an AI agent wants to run, with only the access you choose to give it.**

A guide to MXC in English and Japanese, from your first `wxc-exec` command to the source code of the engine. It explains what MXC is and how it works, and gives you hands-on labs at four levels for Windows and Linux, written for developers, security engineers, platform engineers, IT administrators and contributors.

> [!NOTE]
> This is a community guide, not an official Microsoft or GitHub publication. It covers **MXC v1.3.0**, released on 2026-12-19. Facts were checked against the v1.3.0 sources and on real machines on 2026-12-21.
>
> 🚧 This guide is published in stages. Items without a link are planned and will be added in later updates.

---

## 📖 What is MXC?

MXC is an open-source "sandboxed code execution system for running untrusted code (model output, plugins, and tools) on Windows, Linux, and macOS" ([README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L3-L6)). An app, called the host app, uses an MXC SDK to describe a workload and what that workload may access. MXC validates the request, selects a backend, and runs the workload in a container that enforces the policy ([README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L39-L46)). Access that the policy does not grant is denied ([learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L5-L7)).

The project's [README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L1) calls it Microsoft eXecution Container, and [Microsoft Learn](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/) calls it Microsoft Execution Containers (Microsoft実行コンテナー in Japanese). Both names refer to the same project; see the [terminology table](docs/en/reference/terminology.md).

```mermaid
flowchart LR
    host["Host app<br/>an app, an agent or a tool"] -->|"workload + policy"| sdk["MXC SDK<br/>.NET, Node or Rust"]
    sdk --> mxc["MXC<br/>validates the request<br/>and selects a backend"]
    mxc --> backend["Backend<br/>ProcessContainer, WSLc,<br/>Bubblewrap, Seatbelt, ..."]
    backend --> workload["Workload<br/>can reach only what<br/>the policy allows"]
```

MXC became generally available with [v1.0.0](https://github.com/microsoft/mxc/releases/tag/v1.0.0) on 2026-10-07. On the same day, GitHub announced that the local sandboxing of GitHub Copilot "is powered by Microsoft eXecution Container (MXC)" ([GitHub Changelog](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/)).

Each platform has a default backend and others you can choose ([README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L53-L59)):

| Platform | Default backend | Other backends | Development contract only |
|---|---|---|---|
| Windows 11 (x64, ARM64) | ProcessContainer | IsolationSession, WSLc | Windows Sandbox, MicroVM (x64 only), Hyperlight |
| Linux (x64, ARM64) | Bubblewrap | LXC | Hyperlight |
| macOS (ARM64, x64) | Seatbelt | — | — |

The backends in the last column are not part of the stable contract `1.0.0` ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/stable/mxc-config.schema.1.0.0.json)). They need the development contract `1.1.0-alpha`, and MXC registers all of them as experimental backends ([backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L58-L72)). The project's README marks only the Windows entries as experimental.

---

## 🗺️ Learning paths

Choose the path that matches your role. [Learning paths](docs/en/00-learning-paths.md) explains each path, by level and by role.

| If you are… | Start with | Then |
|---|---|---|
| 🟢 New to MXC | [What is MXC](docs/en/01-what-is-mxc.md) → [Core concepts](docs/en/02-core-concepts.md) → [L100-01](workshops/L100-01-run-with-wxc-exec/README.md) | [L100-02](workshops/L100-02-copilot-local-sandbox/README.md), [L100-03](workshops/L100-03-sdk-quickstart/README.md) |
| 🤖 A GitHub Copilot user | [GitHub Copilot and MXC](docs/en/06-github-copilot-and-mxc.md) → [L100-02](workshops/L100-02-copilot-local-sandbox/README.md) | [Security model](docs/en/08-security-model.md) |
| 🧑‍💻 An app developer | [Core concepts](docs/en/02-core-concepts.md) → [Setup](docs/en/05-setup.md) → [L100-03](workshops/L100-03-sdk-quickstart/README.md) | [L200-01](workshops/L200-01-filesystem-policy/README.md), [L200-02](workshops/L200-02-network-policy/README.md), [L200-04](workshops/L200-04-ways-to-run/README.md), [L200-05](workshops/L200-05-pre-run-checks/README.md) |
| 🦾 An AI agent developer | [L100-03](workshops/L100-03-sdk-quickstart/README.md) → [L200-04](workshops/L200-04-ways-to-run/README.md) | [L300-02](workshops/L300-02-isolation-session/README.md), [L300-03](workshops/L300-03-wslc/README.md), [L400-01](workshops/L400-01-agent-tool-sandbox/README.md), [L400-02](workshops/L400-02-mcp-server-sandbox/README.md), [L400-03](workshops/L400-03-credential-proxy/README.md) |
| 🔒 A security engineer | [Security model](docs/en/08-security-model.md) → [L200-02](workshops/L200-02-network-policy/README.md), [L200-03](workshops/L200-03-ui-policy/README.md) | [L300-01](workshops/L300-01-learning-mode/README.md), [L400-03](workshops/L400-03-credential-proxy/README.md) |
| 🏗️ A platform or CI engineer | [Choosing a containment type](docs/en/03-choosing-containment.md) → [L300-04](workshops/L300-04-linux-backends/README.md) | [L300-05](workshops/L300-05-policy-tests/README.md), [L400-06](workshops/L400-06-build-from-source/README.md) |
| 🏢 An IT administrator | [Enterprise governance](docs/en/07-enterprise-governance.md) → [L400-05](workshops/L400-05-copilot-managed-settings/README.md) | [Security model](docs/en/08-security-model.md) |
| 🔬 An expert or contributor | Architecture 01 to 13 | [L400-04](workshops/L400-04-dev-json-api/README.md), [L400-06](workshops/L400-06-build-from-source/README.md), [L400-07](workshops/L400-07-windows-sandbox/README.md), [L400-08](workshops/L400-08-microvm-hyperlight/README.md) |

---

## 📚 Contents

### Guides

| Document | What it covers |
|---|---|
| [00 Learning paths](docs/en/00-learning-paths.md) | The recommended order, by level and by role |
| [01 What is MXC](docs/en/01-what-is-mxc.md) | MXC for readers who have never heard of it |
| [02 Core concepts](docs/en/02-core-concepts.md) | Host app, workload, policy, backend, lifecycle, I/O and deny by default |
| [03 Choosing a containment type](docs/en/03-choosing-containment.md) | The backends and how to choose one |
| [04 Comparison](docs/en/04-comparison.md) | Docker, Dev Containers, Windows Sandbox, VMs, AppContainer, gVisor and Firecracker, and Copilot's cloud sandboxes |
| [05 Setup](docs/en/05-setup.md) | Requirements for each OS, installing the SDKs and `wxc-exec`, and checking that everything works |
| [06 GitHub Copilot and MXC](docs/en/06-github-copilot-and-mxc.md) | Local sandboxing in Copilot CLI, the GitHub Copilot app and VS Code |
| [07 Enterprise governance](docs/en/07-enterprise-governance.md) | Intune, Copilot managed settings, staged rollout, Microsoft Entra Agent ID, Defender, Purview, Agent 365 and Windows 365 |
| [08 Security model](docs/en/08-security-model.md) | The threat model, what MXC protects and what it does not, remaining risks and defense in depth |
| [09 Policy cookbook](docs/en/09-policy-cookbook.md) | Policies for common tasks |
| [10 Troubleshooting](docs/en/10-troubleshooting.md) | Common failures and how to fix them |
| [11 FAQ](docs/en/11-faq.md) | Frequently asked questions |
| [12 Glossary](docs/en/12-glossary.md) | The terms of MXC explained |
| [13 Releases and migration](docs/en/13-releases-and-migration.md) | Changes from v0.6 to v1.3, and the known gaps between the documentation and actual behavior |
| [14 Roadmap and future](docs/en/14-roadmap-and-future.md) | Plans and directions stated in public sources, each with its date. None of them is a commitment. |

### Architecture

| Document | What it covers |
|---|---|
| [01 Overview and layers](docs/en/architecture/01-overview-and-layers.md) | The crates, executors and SDKs, and how a request flows through them |
| [02 Contracts and schemas](docs/en/architecture/02-contracts-and-schemas.md) | The request JSON and how contracts are versioned |
| [03 Policy model](docs/en/architecture/03-policy-model.md) | Filesystem, network and UI policy, and how each backend enforces it |
| [04 ProcessContainer](docs/en/architecture/04-processcontainer.md) | Windows process isolation with BaseContainer |
| [05 IsolationSession](docs/en/architecture/05-isolationsession.md) | Running workloads in Windows isolation sessions |
| [06 WSLc](docs/en/architecture/06-wslc.md) | Linux containers on Windows through WSL |
| [07 Linux backends](docs/en/architecture/07-linux-backends.md) | Bubblewrap and LXC |
| [08 macOS backend](docs/en/architecture/08-macos-backend.md) | Seatbelt |
| [09 Experimental backends](docs/en/architecture/09-experimental-backends.md) | MicroVM (NVX), Windows Sandbox, Hyperlight, Windows 365 for Agents and Nanvix |
| [10 Lifecycle and I/O](docs/en/architecture/10-lifecycle-and-io.md) | Provisioning, running and stopping containers, and capturing, streaming and PTY output |
| [11 Learning Mode internals](docs/en/architecture/11-learning-mode-internals.md) | How denied access is captured and turned into an adjusted policy |
| [12 Diagnostics and telemetry](docs/en/architecture/12-diagnostics-and-telemetry.md) | Structured diagnostics, debugging output and the required diagnostic events |
| [13 Walking through the source](docs/en/architecture/13-walking-through-the-source.md) | Where to find things in the MXC source code |

### Hands-on labs

Labs that use an SDK do the same thing in TypeScript, C# and Rust. Each lab has a verify script that checks that allowed operations succeed and denied operations fail for the expected reason. The [lab catalog](workshops/README.md) arranges the labs by level and perspective, and explains how each lab is organized and verified.

| ID | Lab | For | Environment |
|---|---|---|---|
| [L100-01](workshops/L100-01-run-with-wxc-exec/README.md) | MXC without code: run a JSON request with `wxc-exec`, `--probe`, and see what is allowed and denied | Everyone | Windows |
| [L100-02](workshops/L100-02-copilot-local-sandbox/README.md) | Try MXC through the local sandboxing of GitHub Copilot | Copilot users | Windows, Linux |
| [L100-03](workshops/L100-03-sdk-quickstart/README.md) | SDK quickstart: read the input, write only to the output folder, and see a denial | App developers | Windows, Linux |
| [L200-01](workshops/L200-01-filesystem-policy/README.md) | Filesystem policy | App developers | Windows, Linux |
| [L200-02](workshops/L200-02-network-policy/README.md) | Network policy, with an allowlisting HTTP proxy you write yourself | Developers, security engineers | Windows, Linux |
| [L200-03](workshops/L200-03-ui-policy/README.md) | UI policy: windows, the clipboard and input injection | Security engineers | Windows |
| [L200-04](workshops/L200-04-ways-to-run/README.md) | Ways to run a workload: run, spawn, PTY, combined output, inherited stdio, timeouts | Developers | Windows, Linux |
| [L200-05](workshops/L200-05-pre-run-checks/README.md) | Before you run: support checks, available backends, probe, dry run and errors | Developers, platform engineers | Windows, Linux |
| [L300-01](workshops/L300-01-learning-mode/README.md) | Least privilege with Learning Mode | Security engineers, developers | Windows |
| [L300-02](workshops/L300-02-isolation-session/README.md) | Containers that keep their state: the IsolationSession lifecycle | AI agent developers | Windows, where IsolationSession is available |
| [L300-03](workshops/L300-03-wslc/README.md) | Linux toolchains with WSLc | AI agent developers | Windows with WSL 3.0.5 or later |
| [L300-04](workshops/L300-04-linux-backends/README.md) | Linux backends: Bubblewrap and LXC | Platform engineers | Linux |
| [L300-05](workshops/L300-05-policy-tests/README.md) | One policy on every OS: negative tests and a CI matrix | Platform and CI engineers | Windows, Linux |
| [L400-01](workshops/L400-01-agent-tool-sandbox/README.md) | Contain the tool calls of an AI agent built with the Microsoft Copilot SDK | AI agent developers | Windows, Linux |
| [L400-02](workshops/L400-02-mcp-server-sandbox/README.md) | Run a local MCP server in a sandbox | AI agent developers | Windows, Linux |
| [L400-03](workshops/L400-03-credential-proxy/README.md) | Protect credentials with a proxy that swaps placeholders for real secrets | Security engineers | Windows, Linux |
| [L400-04](workshops/L400-04-dev-json-api/README.md) | The Dev JSON API and experimental features | Experts | Windows |
| [L400-05](workshops/L400-05-copilot-managed-settings/README.md) | For IT administrators: Copilot managed settings and a staged rollout | IT administrators | Windows, Linux |
| [L400-06](workshops/L400-06-build-from-source/README.md) | Build MXC from source and trace its internals | Contributors | Windows, Linux |
| [L400-07](workshops/L400-07-windows-sandbox/README.md) | Windows Sandbox (experimental) | Experts | Windows with the Windows Sandbox feature |
| [L400-08](workshops/L400-08-microvm-hyperlight/README.md) | MicroVM (NVX) and Hyperlight (experimental) | Experts | Windows x64 with a running hypervisor |

### Reference

| Document | What it covers |
|---|---|
| [Sources](docs/en/reference/sources.md) | The sources this guide is based on, pinned to MXC v1.3.0 |
| [Terminology](docs/en/reference/terminology.md) | The terms this guide uses in English and Japanese |
| [Backend matrix](docs/en/reference/backend-matrix.md) | What each backend supports |
| [Cheat sheet](docs/en/reference/cheat-sheet.md) | Commands, request fields and APIs on one page |

### Other materials

- [Facilitator guide](workshops/facilitator-guide.en.md) for running the labs as a workshop, and [knowledge checks](workshops/quizzes/en/README.md): 51 questions on the concepts and on each level of labs
- [Slides](slides/README.md): an introduction to MXC for people new to it (18 slides), and a deck for running the workshop (25 slides), each as one HTML file in English and Japanese
- Figures in SVG and PNG for documents 00 to 10, 13 and 14, architecture 01 to 13, the backend matrix, the cheat sheet and the facilitator guide, and their [sources](assets/figures/source/README.md)
- [Agent Skills](.github/skills/README.md) that help an AI agent, such as GitHub Copilot, tell which labs a PC can run, explain why an MXC run failed, and check request files and the policies that Learning Mode suggests

---

## ⚡ Prerequisites

Each lab lists exactly what it needs. In general:

- [ ] **Windows labs:** Windows 11 at or above the minimum build for ProcessContainer: 24H2 26100.9278, 25H2 26200.9278, 26H2 26300.9550 or 26H1 28000.2804 ([OS version support](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L7-L12)). IsolationSession needs a later build and has further conditions.
- [ ] **WSLc labs:** WSL 3.0.5 or later ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L17))
- [ ] **Linux labs:** a Linux distribution, such as Ubuntu on WSL2, with Bubblewrap 0.5.0 or later ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L45)). Labs that run Bubblewrap in proxy-only or firewall-enforced network mode also need `slirp4netns` and other tools ([Setup](docs/en/05-setup.md#linux)). The LXC lab needs LXC 5.0 or later ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L40)).
- [ ] **TypeScript labs:** Node.js 24 or later. On Windows, 24.21.0 or later in the Node.js 24 line, or 26.8.0 or later ([Node SDK](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/README.md?plain=1#L22-L24)).
- [ ] **C# labs:** the .NET 8 SDK or later. The MXC SDK targets `net8.0` and `net10.0` ([.NET SDK](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/README.md?plain=1#L19-L22)).
- [ ] **Rust labs:** stable Rust, and on Windows the MSVC build tools ([Quickstart](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/quickstart)).
- [ ] **Git**, to clone this repository.

---

## 🏗️ Repository structure

<!-- localized -->
```text
.
├── docs/
│   ├── en/                  # Guides, architecture and reference in English
│   └── ja/                  # The same documents in Japanese
├── workshops/               # Hands-on labs L100 to L400, the facilitator guide and the knowledge checks
├── slides/                  # Slide decks in HTML, and their sources
├── assets/figures/          # Figures in SVG and PNG, and their sources
├── schemas/mxc/1.3.0/       # MXC request schemas copied from MXC v1.3.0
├── scripts/                 # Checks for this repository
└── .github/
    ├── skills/              # Agent Skills for MXC
    └── workflows/           # CI
```

---

## ✅ How this guide is checked

- **Sources:** statements of fact link to their sources. Links into microsoft/mxc are pinned to the tag `v1.3.0`, and CI checks that each linked file and line exists at that tag. The main sources are listed in [Sources](docs/en/reference/sources.md).
- **Real runs:** each lab has a verify script and a verification record with the date, the OS build and the versions used. What could not be verified is labeled as such.
- **Labs in CI:** GitHub Actions runs most labs on GitHub's Ubuntu and Windows runners when they change and every week, builds every lab on Windows, and checks every day for newer versions of MXC and the packages that the labs use ([CI](workshops/README.md#ci)).
- **Two languages:** CI checks that each English document and its Japanese version have the same headings, code blocks, tables and links.
- **Request files:** CI validates the MXC request JSON in this repository against the v1.3.0 schemas.
- **Documentation and behavior:** where the MXC documentation and the behavior we observed differ, the guide shows both.

---

## 🤝 Contributing

Corrections and improvements are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the rules and the checks to run.

---

## 📚 References

| Resource | Link |
|---|---|
| MXC repository | [github.com/microsoft/mxc](https://github.com/microsoft/mxc) |
| MXC v1.3.0 release | [github.com/microsoft/mxc/releases/tag/v1.3.0](https://github.com/microsoft/mxc/releases/tag/v1.3.0) |
| Microsoft Learn: MXC overview | [learn.microsoft.com/windows/apps/develop/mxc](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/) |
| Microsoft Learn: MXC for IT administrators | [learn.microsoft.com/windows/security/…/microsoft-execution-containers](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/microsoft-execution-containers) |
| GitHub Docs: Using local sandboxing | [docs.github.com/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing) |
| All sources | [docs/en/reference/sources.md](docs/en/reference/sources.md) |

---

## ✍️ Author

- github: <https://github.com/shinyay>
- bluesky: <https://bsky.app/profile/yanashin.bsky.social>
- twitter: <https://twitter.com/yanashin18618>
- mastodon: <https://mastodon.social/@yanashin>
- linkedin: <https://www.linkedin.com/in/yanashin/>

## 📄 License

Released under the [MIT License](LICENSE). The MXC schemas in [`schemas/mxc/`](schemas/mxc/README.md) are copied from microsoft/mxc under its MIT License.
