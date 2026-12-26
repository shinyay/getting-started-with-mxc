# Sources

English | [日本語](../../ja/reference/sources.md)

This guide covers **MXC v1.3.0**, released on 2026-12-19. Every statement of fact in the guide links to a source listed here or to a more specific location in one of them.

- Links into [microsoft/mxc](https://github.com/microsoft/mxc) are pinned to tag [`v1.3.0`](https://github.com/microsoft/mxc/tree/v1.3.0) (commit `6ed7dd96129b1acce9abcf612a353e5ef93cf20c`, 2026-12-18). The documentation check in CI fails when a link uses a branch such as `main` or points to a file or line that does not exist at that tag. A few pages, mainly [13 Releases and migration](../13-releases-and-migration.md), also link to files at earlier release tags, to show what those releases contained. For those links, CI checks only that they name a release tag.
- External pages were read between 2026-12-21 and 2026-12-26. The date next to each page is the publication date or the last-updated date shown on the page. Pages from GitHub Docs and some other sites do not show a date; they have a dash.
- When the documentation and the behavior we observed differ, the guide states both and says where each came from.
- Plans and future work described in these sources are statements made on the date shown. They are not commitments.

## microsoft/mxc at v1.3.0

### Releases

| Source | What it covers |
|---|---|
| [Release v1.3.0](https://github.com/microsoft/mxc/releases/tag/v1.3.0) (2026-12-19) | Changes in v1.3.0 and known limitations |
| [All releases](https://github.com/microsoft/mxc/releases) | v0.6.1 (2026-06-02) through v1.3.0, including the v1.0.0 general availability release (2026-10-07) |
| [`README.md`](https://github.com/microsoft/mxc/blob/v1.3.0/README.md) | What MXC is, backends by platform, SDK packages, diagnostics, telemetry, building from source |

### Concepts, requests and policy

| Source | What it covers |
|---|---|
| [`docs/glossary.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md) | Consumer terminology |
| [`docs/examples.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/examples.md) | Example requests |
| [`docs/troubleshooting.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/troubleshooting.md) | Common failures and fixes |
| [`docs/schema.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md) | Request JSON, contract versions, creation and lifecycle requests, executor routing |
| [`schemas/stable/mxc-config.schema.1.0.0.json`](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/stable/mxc-config.schema.1.0.0.json) | Stable contract `1.0.0` (JSON Schema) |
| [`schemas/dev/mxc-config.schema.1.1.0-alpha.json`](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/dev/mxc-config.schema.1.1.0-alpha.json) | Development contract `1.1.0-alpha` (JSON Schema) |
| [`schemas/schema-version.json`](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/schema-version.json) | Supported contract range and the stable contract targeted by each SDK major version |
| [`docs/containment-policy/README.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/README.md) | Index of policy documentation by contract |
| [`docs/containment-policy/1.0.0/policy.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md) | Policy semantics of the stable contract |
| [`docs/containment-policy/dev/policy.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/dev/policy.md) | Policy semantics of the development contract |
| [`docs/containment-policy/0.9.0/policy.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/0.9.0/policy.md) | Policy semantics of the oldest supported contract |

### Backends

| Source | What it covers |
|---|---|
| [`docs/backends/process-container/os-version-support.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md) | Minimum Windows builds for ProcessContainer and IsolationSession |
| [`docs/backends/process-container/filesystem.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md) | ProcessContainer filesystem enforcement |
| [`docs/backends/process-container/networking.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md) | ProcessContainer network enforcement |
| [`docs/backends/process-container/UIPolicy_Schema.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md) | ProcessContainer UI policy |
| [`docs/backends/process-container/process-termination.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/process-termination.md) | How ProcessContainer workloads end |
| [`docs/backends/isolation-session/availability.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md) | When IsolationSession is available |
| [`docs/backends/wslc/wsl-container-getting-started.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md) | WSLc setup, images, networking and the built-in proxy |
| [`docs/backends/wslc/wslc-state-aware.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md) | WSLc lifecycle operations |
| [`docs/backends/wslc/wslc-registry-allowlist-policy.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-registry-allowlist-policy.md) | Allowed image registries policy |
| [`docs/backends/bwrap/bubblewrap-backend.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md) | Bubblewrap backend (Linux) |
| [`docs/backends/lxc/lxc-backend.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md) | LXC backend (Linux) |
| [`docs/backends/seatbelt/seatbelt-backend.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md) | Seatbelt backend (macOS) |
| [`docs/backends/nvx/nvx.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md) | MicroVM (NVX) backend, experimental |
| [`docs/backends/windows-sandbox/windows-sandbox.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md) | Windows Sandbox backend, experimental |
| [`docs/backends/windows-sandbox/windows-sandbox-reference.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md) | Windows Sandbox reference |
| [`docs/backends/hyperlight/hyperlight-backend.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md) | Hyperlight backend, experimental |
| [`docs/backends/w365agents/w365agents-backend.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md) | Windows 365 for Agents backend, experimental |
| [`docs/backends/nanvix/nanvix.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nanvix/nanvix.md) | Nanvix (documentation stub) |

### Lifecycle, Learning Mode and telemetry

| Source | What it covers |
|---|---|
| [`docs/container-lifecycle.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/container-lifecycle.md) | Provision, start, exec, stop and deprovision |
| [`docs/learning-mode.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md) | Deny-and-record and allow-and-record capture, `--audit` |
| [`docs/telemetry.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md) | Required diagnostic events and administrative controls |

### SDKs and samples

| Source | What it covers |
|---|---|
| [`docs/api-reference/README.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/README.md) | Index of the V1 API reference |
| [`docs/api-reference/dotnet/v1/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs/api-reference/dotnet/v1) | .NET V1 and V1.Dev API (`api.md`, `types.md`, `dev.md`) |
| [`docs/api-reference/node/v1/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs/api-reference/node/v1) | Node V1 and V1.Dev API |
| [`docs/api-reference/rust/v1/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs/api-reference/rust/v1) | Rust V1 and V1.Dev API |
| [`sdk/dotnet/README.md`](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/README.md) | .NET SDK guide |
| [`sdk/node/README.md`](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/README.md) | Node SDK guide |
| [`src/mxc-sdk/README.md`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/README.md) | Rust SDK guide |
| [`samples/README.md`](https://github.com/microsoft/mxc/blob/v1.3.0/samples/README.md) | The ten official samples in .NET, Node and Rust |

### Architecture and development

| Source | What it covers |
|---|---|
| [`docs/development/README.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/README.md) | Index of contributor documentation |
| [`docs/development/glossary.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/glossary.md) | Contributor terminology |
| [`docs/development/architecture/repository-architecture.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md) | Crates, executors, SDKs and how a request flows through them |
| [`docs/development/architecture/container-lifecycle.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md) | Lifecycle internals, executor protocol and IDs |
| [`docs/development/architecture/versioning.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md) | Contract and SDK versioning |
| [`docs/development/architecture/telemetry.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md) | Telemetry design |
| [`docs/development/architecture/telemetry-consent-design.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry-consent-design.md) | Telemetry consent design |
| [`docs/development/architecture/backends/isolation-session/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs/development/architecture/backends/isolation-session) | IsolationSession one-shot and lifecycle internals |
| [`docs/development/architecture/designs/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs/development/architecture/designs) | Design proposals 1462, 1591, 1615, 1634, 1763, 1821, 1874 and 1900 |
| [`docs/development/plans/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs/development/plans) | Plans: NVX, Nanvix, backend support probe API, SDK V2 error codes, Bubblewrap |
| [`docs/development/guides/diagnostics.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md) | Diagnostic output and `--debug` |
| [`docs/development/guides/process-container-adding-os-features.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/process-container-adding-os-features.md) | Adding an OS feature to ProcessContainer, and the rule against fallbacks |
| [`docs/development/build-and-test/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs/development/build-and-test) | Building, testing, fuzzing and CI validation |
| [`docs/development/guides/authoring-a-new-feature.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/authoring-a-new-feature.md) | How a new feature goes from proposal to release: design review, the order of pull requests, and tests |
| [`docs/repository-management.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/repository-management.md) | How the maintainers plan releases and milestones, and what a backlog issue means |
| [`CONTRIBUTING.md`](https://github.com/microsoft/mxc/blob/v1.3.0/CONTRIBUTING.md) | Build and test commands for contributors |
| [`SECURITY.md`](https://github.com/microsoft/mxc/blob/v1.3.0/SECURITY.md) | How to report a security vulnerability: not in a public issue, but as [https://aka.ms/SECURITY.md](https://aka.ms/SECURITY.md) describes |

### Source code

The architecture documents link to the lines of code that implement what they describe. These folders contain them:

| Source | What it covers |
|---|---|
| [`src/Cargo.toml`](https://github.com/microsoft/mxc/blob/v1.3.0/src/Cargo.toml) | The Rust workspace and its members |
| [`src/mxc-sdk/`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk) | The Rust SDK crate: request parsing and contracts (`src/core/mxc_common`, `src/core/mxc_contract`), the engine (`src/core/mxc_engine`) and the backends (`src/backends/`) |
| [`src/ffi/mxc_ffi/`](https://github.com/microsoft/mxc/tree/v1.3.0/src/ffi/mxc_ffi) | The C ABI that the Node and .NET SDKs load |
| [`src/tools/`](https://github.com/microsoft/mxc/tree/v1.3.0/src/tools) | The executors `wxc-exec`, `lxc-exec` and `mxc-exec-mac`, and helper tools such as the WSLc gateway and the schema generator |
| [`sdk/node/src/`](https://github.com/microsoft/mxc/tree/v1.3.0/sdk/node/src) | The Node SDK |
| [`sdk/dotnet/Microsoft.Mxc.Sdk/`](https://github.com/microsoft/mxc/tree/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk) | The .NET SDK |
| [`tests/scripts/`](https://github.com/microsoft/mxc/tree/v1.3.0/tests/scripts) | Scripts that test the backends on real hosts after a local build |
| [`.github/workflows/`](https://github.com/microsoft/mxc/tree/v1.3.0/.github/workflows) | GitHub Actions workflows, including the scheduled validation |
| [`.azure-pipelines/`](https://github.com/microsoft/mxc/tree/v1.3.0/.azure-pipelines) | Azure Pipelines definitions, including the daily fuzzing build |

## Packages

| Package | Registry |
|---|---|
| Rust `mxc-sdk` | [crates.io](https://crates.io/crates/mxc-sdk) |
| .NET `Microsoft.Mxc.Sdk` | [NuGet](https://www.nuget.org/packages/Microsoft.Mxc.Sdk) |
| .NET `Microsoft.Mxc.Sdk.Nvx.Runtime` (MicroVM runtime, optional) | [NuGet](https://www.nuget.org/packages/Microsoft.Mxc.Sdk.Nvx.Runtime) |
| Node `@microsoft/mxc-sdk` | [npm](https://www.npmjs.com/package/@microsoft/mxc-sdk) |
| Node `@microsoft/mxc-sdk-nvx-runtime-win32-x64` (MicroVM runtime, optional) | [npm](https://www.npmjs.com/package/@microsoft/mxc-sdk-nvx-runtime-win32-x64) |

## Microsoft Learn

| Page | Date |
|---|---|
| [Microsoft Execution Containers overview](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/) | 2026-12-02 |
| [Architecture and containment models](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture) | 2026-10-27 |
| [Containment options and platform support](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support) | 2026-10-27 |
| [Author and validate an MXC policy](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy) | 2026-10-27 |
| [MXC policy examples](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/examples) | 2026-10-27 |
| [Create and refine MXC policies with Learning Mode](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/learning-mode) | 2026-10-27 |
| [Quickstart: Run a workload with the MXC SDK](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/quickstart) | 2026-10-27 |
| [MXC releases](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/releases) | 2026-10-27 |
| [Microsoft Execution Containers for IT administrators](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/microsoft-execution-containers) | 2026-11-17 |
| [Agent governance](https://learn.microsoft.com/en-us/windows/security/application-security/agent-governance) | 2026-11-17 |
| [AgentGovernance CSP](https://learn.microsoft.com/en-us/windows/client-management/mdm/agentgovernance-csp) (Windows Insider Preview) | 2026-12-07 |
| [Windows 365 support for MXC](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs) | 2026-10-28 |
| [How does Microsoft Intune support Agent 365?](https://learn.microsoft.com/en-us/microsoft-agent-365/guidance/intune-agent-365) | 2026-10-23 |
| [Windows Sandbox](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/) | 2026-03-29 |
| [Use and configure Windows Sandbox](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-configure-using-wsb-file) | 2026-03-29 |
| [Hyper-V virtualization in Windows Server and Windows](https://learn.microsoft.com/en-us/windows-server/virtualization/hyper-v/overview) | 2025-08-05 |
| [AppContainer isolation](https://learn.microsoft.com/en-us/windows/win32/secauthz/appcontainer-isolation) | 2025-07-08 |
| [SetErrorMode function](https://learn.microsoft.com/en-us/windows/win32/api/errhandlingapi/nf-errhandlingapi-seterrormode) | 2024-06-17 |
| [SendInput function](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendinput) | 2018-12-05 |
| [PostMessageW function](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-postmessagew) | 2023-03-21 |
| [RAWINPUTDEVICE structure](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-rawinputdevice) | 2018-12-05 |
| [JOBOBJECT_BASIC_UI_RESTRICTIONS structure](https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-jobobject_basic_ui_restrictions) | 2018-12-05 |

Microsoft Learn also publishes Japanese versions of these pages (replace `en-us` with `ja-jp` in the address). This guide cites the English pages because those are the versions we checked.

## Announcements

| Source | Date |
|---|---|
| Windows Developer Blog: [Windows platform security for AI agents](https://blogs.windows.com/windowsdeveloper/2026/06/02/windows-platform-security-for-ai-agents/) (MXC preview) | 2026-06-02 |
| Windows Developer Blog: [Microsoft Execution Containers: Policy-driven containment for AI agents](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/) (general availability) | 2026-10-07 |
| Windows Developer Blog: [Enterprise Deployment of Governed Agents on Windows](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/) | 2026-11-17 |
| Windows Command Line Blog: [Bringing local models and sandboxed tools to Windows and GitHub Copilot](https://commandline.microsoft.com/local-models-sandboxed-tools-github-windows/) | 2026-10-07 |
| Microsoft Mechanics: [Microsoft Execution Containers: Security and Controls](https://techcommunity.microsoft.com/blog/microsoftmechanicsblog/microsoft-execution-containers--security-and-controls/4582422) | 2026-12-15 |

## GitHub Copilot and VS Code

| Source | Date |
|---|---|
| GitHub Docs: [About cloud sandboxes](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-sandboxes) | — |
| GitHub Docs: [About cloud and local sandboxes](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes) | — |
| GitHub Docs: [Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing) | — |
| GitHub Docs: [Configuring local sandbox settings](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/configuring-local-sandbox-settings) | — |
| GitHub Docs: [Understanding local sandboxing](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing) | — |
| GitHub Docs: [Enterprise managed settings: `sandbox`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox) | — |
| GitHub Docs: [Deploying enterprise managed settings](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings) | — |
| GitHub Docs: [Scope and test settings for teams](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/scope-and-test-settings-for-teams) | — |
| GitHub Docs: [Copilot CLI configuration directory reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference) | — |
| GitHub Docs: [Copilot CLI command reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference) | — |
| Copilot CLI 1.0.129: its built-in help, `copilot help sandbox` and `copilot help environment` | — |
| GitHub Changelog: [Cloud and local sandboxes for GitHub Copilot now in public preview](https://blog.github.com/changelog/2026-06-02-cloud-and-local-sandboxes-for-github-copilot-now-in-public-preview/) | 2026-06-02 |
| GitHub Changelog: [Enterprise-managed sandbox in Copilot for JetBrains](https://blog.github.com/changelog/2026-09-08-enterprise-managed-sandbox-in-copilot-for-jetbrains/) | 2026-09-08 |
| GitHub Changelog: [Local sandboxing in the GitHub Copilot app](https://blog.github.com/changelog/2026-09-23-local-sandboxing-in-the-github-copilot-app/) | 2026-09-23 |
| GitHub Changelog: [Local sandboxing for GitHub Copilot now generally available](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/) | 2026-10-07 |
| GitHub Changelog: [Enterprise managed settings enforcement updates](https://blog.github.com/changelog/2026-10-13-enterprise-managed-settings-enforcement-updates/) | 2026-10-13 |
| VS Code: [Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing) | 2026-12-15 |
| VS Code: [Manage AI settings in enterprise environments](https://code.visualstudio.com/docs/enterprise/manage-ai-settings) | 2026-12-15 |
| Microsoft Copilot SDK (formerly GitHub Copilot SDK): [release v2.0.16](https://github.com/microsoft/copilot-sdk/releases/tag/v2.0.16), and its source at that tag, such as `SandboxConfig` in [`nodejs/src/generated/rpc.ts`](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts) | 2026-12-18 |
| Copilot CLI's link to the supported Windows versions, [https://aka.ms/ghcp-sandbox-os-support](https://aka.ms/ghcp-sandbox-os-support). On 2026-12-26 it led to the Microsoft Support page "September 22, 2026—KB5124010 (OS Builds 26300.9550, 26200.9550, and 26100.9550) Preview" | 2026-09-22 |

The quotations from GitHub Docs in [L400-05](../../../workshops/L400-05-copilot-managed-settings/README.md) were checked on 2026-12-25 against the source of these pages in the [github/docs](https://github.com/github/docs/tree/4810584fb4e8cbac9a162cda0bdcad0b35de0dea) repository, at commit `4810584`.

## Other isolation technologies and tools

The [comparison](../04-comparison.md), the [setup guide](../05-setup.md), [Architecture 04](../architecture/04-processcontainer.md) and the lab [L200-03](../../../workshops/L200-03-ui-policy/README.md) also cite these pages.

| Source | Date |
|---|---|
| Docker Docs: [Docker Engine](https://docs.docker.com/engine/) | — |
| Docker Docs: [Networking overview](https://docs.docker.com/engine/network/) | — |
| Docker Learn: [What is a container?](https://docs.docker.com/learn/content/what-is-a-container/) | — |
| [Development Containers](https://containers.dev/) | — |
| VS Code: [Developing inside a Container](https://code.visualstudio.com/docs/devcontainers/containers) | 2026-12-15 |
| gVisor: [What is gVisor?](https://gvisor.dev/docs/) | — |
| [Firecracker](https://firecracker-microvm.github.io/) | — |
| Node.js: [Modules: TypeScript](https://nodejs.org/docs/latest-v24.x/api/typescript.html) | — |
| Node.js: [libuv `core.c` in v24.24.0](https://github.com/nodejs/node/blob/v24.24.0/deps/uv/src/win/core.c#L179-L182) (the error mode set at startup) | — |
