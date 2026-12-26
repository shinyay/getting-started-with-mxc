# Roadmap and future

English | [日本語](../ja/14-roadmap-and-future.md)

> **Level:** all levels · **Reading time:** about 20 minutes · **Based on:** MXC v1.3.0 (released 2026-12-19). The statements on this page and their status were checked on 2026-12-26.

This page collects what Microsoft, GitHub and the MXC maintainers have said about where MXC is going, each with its source and date, and what had become of it by 2026-12-26. Use it to tell what you can use today from what is only planned. None of it is a promise: before you plan around a statement, read its source again.

## How to read this page

The MXC maintainers plan one month at a time: "We aim to release twice each month and plan milestones only one month ahead, not as a longer-term roadmap." They add that "milestone dates are planning targets, not guaranteed release dates." ([repository-management.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/repository-management.md?plain=1#L113-L116)) Open issues without a milestone form the backlog, and they "are potential future work, not scheduled for a release." ([repository-management.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/repository-management.md?plain=1#L118-L120))

Microsoft's announcement of general availability gave the direction in one sentence: "MXC continues to improve as we expand containment backends, policy authoring, manageability, observability, and more supported scenarios in the containers." ([Windows Developer Blog, 2026-10-07](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/))

Each table below quotes a statement and gives two more things:

- **Source and date.** For blog posts and the GitHub Changelog, the date of publication. For pages that are kept up to date, such as Microsoft Learn and VS Code, the date that [Sources](reference/sources.md) gives for the page; this guide read them on 2026-12-26. For files in the MXC repository, the date of the file's last change at v1.3.0.
- **Status on 2026-12-26.** What this guide found, with its source. *Not in v1.3.0* means that the v1.3.0 documents still describe it as future work and that no release note up to v1.3.0 announces it.

## Where things stand

Figure F14 sorts the main announcements into three groups: what is available, what is experimental or in preview, and what is announced or proposed.

<!-- figure:F14 -->
![Figure F14: Only the first column is stable or generally available today](../../assets/figures/en/roadmap-status.svg)

<details>
<summary>Description of Figure F14</summary>

A figure that sorts the main announcements by Microsoft, GitHub and the MXC maintainers into three columns by their status on 2026-12-26, showing that only the first column is stable or generally available today. The first column is stable or generally available: MXC and its V1 SDKs, generally available (2026-10-07, v1.0.0), with SDKs for Rust, .NET and Node.js; WSLc, stable since v0.9.0, which runs Linux containers through WSL; Copilot's local sandboxing, generally available (2026-10-07) in the CLI, the app, and VS Code sessions using Agent Host; and Windows 365 support for MXC, generally available (2026-10-07), which is MXC on Cloud PCs. The second column is experimental or in preview, and needs an opt-in, approval or Insider builds: the MicroVM backend (NVX), experimental since v1.1.0 and on Windows x64 only, with ARM64 and Linux hosts as future work; the Windows 365 for Agents backend, experimental since v1.1.0 and for approved tenants only; Intune's MXC policy, in private preview; the AgentGovernance CSP, on Windows Insider Preview builds only; and VS Code sandboxing on Windows, still experimental in the 2026-12-15 docs, which needs Windows 11 with BaseContainer and OS updates. The third column is announced or proposed, and not available yet: agent identity in Entra and Agent 365 controls, announced with no date; WSLc port mappings on LAN addresses, design 1763, with implementation not started; UI policy for hooks, foreground and raw input, listed as upcoming changes in the schema document; typed capture diagnostics in the SDKs, design 1874, with implementation not started; and SDK v2 error codes, planned for the next major SDK version. A band at the bottom says that none of it is a promise: MXC plans only one month ahead, so read the source again before you plan around a statement. The band points to Fig. F13 for the releases so far.

</details>
<!-- /figure:F14 -->

## The roadmap of June 2026

When Microsoft introduced MXC on 2026-06-02, it listed "Some other MXC containment capabilities currently on our roadmap" ([Windows Developer Blog, 2026-06-02](https://blogs.windows.com/windowsdeveloper/2026/06/02/windows-platform-security-for-ai-agents/)). By v1.3.0, all three were in a release, two of them as experimental backends.

| Roadmap item on 2026-06-02 | Status on 2026-12-26 |
|---|---|
| **Micro-VM.** "Micro-VMs that use hardware-backed isolation via the hypervisor with lightweight images can be well suited for higher-risk workloads." ([Windows Developer Blog](https://blogs.windows.com/windowsdeveloper/2026/06/02/windows-platform-security-for-ai-agents/)) | Experimental since v1.1.0, as the MicroVM backend (NVX): "Run Linux workloads in a MicroVM on Windows x64" ([release v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0)). See [Architecture 09](architecture/09-experimental-backends.md#microvm-nvx) and lab [L400-08](../../workshops/L400-08-microvm-hyperlight/README.md) |
| **Linux containers.** "Will bring the containment model to Linux-first agent toolchains via WSL." ([Windows Developer Blog](https://blogs.windows.com/windowsdeveloper/2026/06/02/windows-platform-security-for-ai-agents/)) | The post names no backend. WSLc, which runs Linux containers through WSL, became stable in v0.9.0: "Schema 0.9 is the first stable schema release to include IsolationSession and WSL Container (`wslc`)." ([release v0.9.0](https://github.com/microsoft/mxc/releases/tag/v0.9.0)) See [Architecture 06](architecture/06-wslc.md) |
| **MXC integration for Windows 365 for Agents.** "With the future addition of MXC integration, Windows 365 for Agents will scale from lightweight local isolation to stronger hardware-backed boundaries – through a single SDK and policy model." ([Windows Developer Blog](https://blogs.windows.com/windowsdeveloper/2026/06/02/windows-platform-security-for-ai-agents/)) | Experimental since v1.1.0, as the Windows 365 for Agents backend ([release v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0)). It is "only available in an approved tenant. Work is underway to make it widely available." ([w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L5-L6)) See [Architecture 09](architecture/09-experimental-backends.md#windows-365-for-agents) |

Three statements carry the Windows 365 name, and they are about different things:

- **The service.** "Windows 365 for Agents, now generally available, extends containment beyond the local device." ([Windows Developer Blog, 2026-06-02](https://blogs.windows.com/windowsdeveloper/2026/06/02/windows-platform-security-for-ai-agents/))
- **MXC's backend for that service.** Experimental and limited to an approved tenant, as the table says.
- **MXC on the Cloud PCs that people work on.** "With Windows 365 support for MXC now generally available, developers can run agents alongside their existing work on Cloud PCs, using the right isolation model to help keep agent execution separate and secure." ([Windows Developer Blog, 2026-10-07](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)) Microsoft Learn's page on this support says that MXC process isolation "works on a Cloud PC the same way it works on a physical device" ([Windows 365 support for MXC](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs#windows-365-support)). See [07 Enterprise governance](07-enterprise-governance.md#windows-365-cloud-pcs).

## MXC and its backends

| Statement | Source and date | Status on 2026-12-26 |
|---|---|---|
| "Our initial release will support non-interactive sessions with additional capabilities targeted for future releases." | [Windows Developer Blog](https://blogs.windows.com/windowsdeveloper/2026/06/02/windows-platform-security-for-ai-agents/), 2026-06-02, on session isolation | IsolationSession became stable in v0.9.0 ([release v0.9.0](https://github.com/microsoft/mxc/releases/tag/v0.9.0)). This guide found no later statement about interactive sessions |
| "The legacy implementation remains the default; both currently use Windows Preview APIs." | [Release v1.3.0](https://github.com/microsoft/mxc/releases/tag/v1.3.0), 2026-12-19, on a new IsolationSession implementation | Development feature. Selecting the new implementation "requires a build with the `isosession-new` Cargo feature and `--experimental --use-new-isosession`" ([release v1.3.0](https://github.com/microsoft/mxc/releases/tag/v1.3.0)). See [Architecture 05](architecture/05-isolationsession.md#legacy-and-new-implementations) |
| "The OS API is expected to land in the public Windows SDK eventually" … "That milestone is currently far off — the private bindings remain the working approach for the foreseeable future." | [oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L197-L203), 2026-12-08 | In v1.3.0, IsolationSession reaches that OS API through private bindings (same lines) |
| "A fix is planned for a future major release, when IsolationSession will add these quotes automatically." | [schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L422-L426), 2026-12-17 | Not in v1.3.0. Until then, the schema describes a workaround with an extra pair of outer quotes, and when to leave it out ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L415-L432)). See [Architecture 05](architecture/05-isolationsession.md#policy-limits) |
| "Extending them to `lxc-exec` and `mxc-exec-mac` is tracked follow-up work, not a design decision that Linux and macOS do not need an audit trail." | [telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md?plain=1#L747-L752), 2026-11-13 | Not in v1.3.0: on Linux and macOS, `mxc.PolicyHash` is the only audit record that MXC emits ([telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md?plain=1#L738-L745)) |
| "Windows ARM64 and Linux hosts do not have an active MicroVM execution path; support for those platforms is future work." | [nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L10-L12), 2026-11-20 | Not in v1.3.0: "The backend supports Windows x64 only." ([nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L10)) |
| The NVX plan lists PTY as unsupported, with "Future work needed" | [nvx-integration.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/nvx-integration.md?plain=1#L255), 2026-10-30 | Not in v1.3.0: "Writable stdin and PTY operations are rejected before workload launch." ([nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L147)) |
| "The initial release will not support private-registry credentials. Future credentials must use an approved host provider." | [nvx-integration.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/nvx-integration.md?plain=1#L463), 2026-10-30 | Not in v1.3.0: "MXC has no separate registry-credentials input." ([nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L115-L116)) |
| For Hyperlight's network sockets, "wiring the `1.1.0-alpha` egress model onto them is the next step" | [hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L132), 2026-10-28 | Not in v1.3.0: a `network` section is "Rejected at preflight in this release: the guest runs without networking." ([hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L132)) |
| "This design adds an optional `windowsAddress` to each mapping so a container can be reached on a Windows LAN address." | [Design 1763](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1763-wslc-lan-port-mappings/README.md?plain=1#L10-L12), 2026-12-17 | Proposed, and "Implementation PRs: Not started." ([Design 1763](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1763-wslc-lan-port-mappings/README.md?plain=1#L5-L8)) In v1.3.0, "WSLC port mappings listen only on Windows `127.0.0.1`." ([Design 1763](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1763-wslc-lan-port-mappings/README.md?plain=1#L10)) See [Architecture 06](architecture/06-wslc.md#design-status) |
| "A refused exec reaches an SDK caller as a generic `backend_error` with no indication that retrying would succeed." … "This is tracked as follow-up work." | [wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L943-L947), 2026-11-30 | Not in v1.3.0: the same lines mark it as deferred |

The post of 2026-10-07 listed MicroVM for "Windows 11 and Linux, experimental" ([Windows Developer Blog, 2026-10-07](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)). Since v1.1.0, the `microvm` backend uses NVX ([release v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0)), and "The previous Nanvix runtime, Linux execution path, and filesystem copy-back workflow are not available in this phase." ([nanvix.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nanvix/nanvix.md?plain=1#L7-L8))

## Policy and Learning Mode

| Statement | Source and date | Status on 2026-12-26 |
|---|---|---|
| UI policy: "The open architectural question is where targeted grants live." The schema document leaves the answer "TBD" | [UIPolicy_Schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L311-L322), 2026-10-09 | An open question in the document's section on future extensions |
| UI policy, "Upcoming Changes": hooks ("at minimum, prevent low-level (`WH_KEYBOARD_LL`, `WH_MOUSE_LL`), CBT (`WH_CBT`), and debug (`WH_DEBUG`) hooks that reach outside the job"), foreground ("New field controlling the process's ability to change foreground") and raw input ("New field controlling the process's ability to observe and influence raw input") | [UIPolicy_Schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L324-L330), 2026-10-09 | Not in v1.3.0: the `ui` section has no such field ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L677-L697)), and no release note from v1.0.0 to v1.3.0 mentions them |
| "Typed V1 SDK exposure and contract publication: not planned; separate spec." | [Design 1900](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1900-services-enumeration/README.md?plain=1#L315), 2026-12-07, on Windows service enumeration | Service enumeration shipped in v1.3.0 for the development contract only: "They are not additions to the released stable contracts." ([release v1.3.0](https://github.com/microsoft/mxc/releases/tag/v1.3.0)) Lab [L400-04](../../workshops/L400-04-dev-json-api/README.md) uses it |
| "Learning Mode is currently available for workloads that run in an MXC ProcessContainer on Windows." | [Microsoft Learn: Learning Mode](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/learning-mode), 2026-10-27 | Current. The Learn page does not mention that Seatbelt on macOS has had its own Learning Mode in the development contract since v1.1.0 ([release v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0), [Architecture 08](architecture/08-macos-backend.md#learning-mode-on-seatbelt)) |
| "Expose SDK-owned outcome values and a parser for existing verbose capture JSON through Rust, .NET, and Node V1 APIs." | [Design 1874](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1874-typed-capture-diagnostics/README.md?plain=1#L10-L11), 2026-12-04 | Proposed, and "Implementation PRs: Not started." ([Design 1874](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1874-typed-capture-diagnostics/README.md?plain=1#L5-L8)) |

## Organization-wide management

| Statement | Source and date | Status on 2026-12-26 |
|---|---|---|
| "Agent 365's policy-based controls with Microsoft Entra and Intune will be used to apply those MXC constraints to a specific agent." | [Windows Developer Blog](https://blogs.windows.com/windowsdeveloper/2026/06/02/windows-platform-security-for-ai-agents/), 2026-06-02 | Intune's MXC policy is in private preview: "Intune configuration of MXC policies is in private preview, and support varies by agent and scenario." ([Microsoft Learn: MXC overview](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/#get-started-with-mxc), 2026-12-02) See [07 Enterprise governance](07-enterprise-governance.md#intunes-mxc-policy) |
| "Intune policy will soon be available to manage MXC process containers used by MXC-integrated agents on Windows 11." | [Windows Developer Blog](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/), 2026-10-07 | The same private preview |
| "Coming soon, Windows will allow Microsoft Entra to distinguish agent activity from user activity in Microsoft Agent 365." | [Windows Developer Blog](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/), 2026-10-07 | Announced. The pages that this guide read on 2026-12-26 give no date |
| "This CSP contains some settings that are under development and only applicable for Windows Insider Preview builds." | [AgentGovernance CSP](https://learn.microsoft.com/en-us/windows/client-management/mdm/agentgovernance-csp), 2026-12-07 | In preview, on Windows Insider Preview builds. See [07 Enterprise governance](07-enterprise-governance.md#the-agentgovernance-csp) |

## GitHub Copilot

| Statement | Source and date | Status on 2026-12-26 |
|---|---|---|
| "This release focuses on isolating shell command execution initiated by Copilot, laying the foundation for broader CLI-level isolation as agentic workflows mature." | [GitHub Changelog](https://blog.github.com/changelog/2026-06-02-cloud-and-local-sandboxes-for-github-copilot-now-in-public-preview/), 2026-06-02 | Local sandboxing became generally available on 2026-10-07 "in GitHub Copilot CLI, the GitHub Copilot app, and VS Code sessions using Agent Host" ([GitHub Changelog](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/)). This guide found no later statement about broader CLI-level isolation. See [06 GitHub Copilot and MXC](06-github-copilot-and-mxc.md) |
| "We are also adding minimum client version requirements to governance-focused managed settings keys over time, starting with the `sandbox` key." | [GitHub Changelog](https://blog.github.com/changelog/2026-10-13-enterprise-managed-settings-enforcement-updates/), 2026-10-13 | In effect for `sandbox`: when the key applies, older clients are blocked. See [07 Enterprise governance](07-enterprise-governance.md#which-clients-it-reaches) |
| "Enterprise-managed sandbox policies in public preview", for JetBrains IDEs | [GitHub Changelog](https://blog.github.com/changelog/2026-09-08-enterprise-managed-sandbox-in-copilot-for-jetbrains/), 2026-09-08 | The reference table in GitHub Docs still marks JetBrains IDEs as not supported for the `sandbox` key. See [07 Enterprise governance](07-enterprise-governance.md#which-clients-it-reaches) |
| "The Local harness is deprecated and will be removed in February 2027." | [VS Code: Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_local-harness-deprecated), 2026-12-15 | Deprecated. "Move your workflows to the Copilot harness before then." ([VS Code](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_local-harness-deprecated)) |
| On Windows, VS Code needs "Windows 11 with BaseContainer and the required OS updates listed below." | [VS Code: Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_check-platform-availability), 2026-12-15 | VS Code marks Windows support as Experimental (same section) |
| For `vscode.allowedHarnesses`, "server-managed settings do not yet support this key" | [VS Code: Manage AI settings](https://code.visualstudio.com/docs/enterprise/manage-ai-settings#_claude-and-codex-availability), 2026-12-15 | Not yet. Deliver the key in a file or through MDM ([07 Enterprise governance](07-enterprise-governance.md#which-clients-it-reaches)) |

## SDKs and partners

| Statement | Source and date | Status on 2026-12-26 |
|---|---|---|
| "The sites below still report their SDK v1 code, because changing it would break published SDK callers." … "Move them together in the next major SDK version." | [sdk-v2-error-codes.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/sdk-v2-error-codes.md?plain=1#L17-L19), 2026-10-28 | Work in progress, tracked by issue [#1595](https://github.com/microsoft/mxc/issues/1595). Not in v1.3.0: every release so far has the major version 0 or 1 |
| "Many others will be releasing support for MXC: Anthropic Claude Code, Box, Egnyte, Heidi Health, Hermes Agent by Nous Research, Manus, Perplexity, Raycast, and Simular amongst others." | [Windows Developer Blog](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/), 2026-10-07 | This guide did not check each product |

## Upstream design documents

Feature designs live in [`docs/development/architecture/designs/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs/development/architecture/designs) and plans in [`docs/development/plans/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs/development/plans). The design template says: "Keep Status as Proposed until a maintainer approves the design. Then change it to Accepted before merge." ([feature-spec-template.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/feature-spec-template.md?plain=1#L15-L16)) No status says that a design has shipped, so the status line does not tell you whether a feature exists. Five of the seven designs marked Proposed are in a release.

| Design or plan | Status line at v1.3.0 | In a release by v1.3.0 |
|---|---|---|
| [1462: WSLC built-in egress proxy](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1462-wslc-builtin-proxy/README.md?plain=1#L5) | Proposed | Yes. Egress for create-and-run in v1.1.0, and lifecycle containers, ingress, port mappings and a custom proxy in v1.2.0 ([release v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0), [release v1.2.0](https://github.com/microsoft/mxc/releases/tag/v1.2.0)) |
| [1591: Seatbelt learning mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1591-seatbelt-learning-mode/README.md?plain=1#L5) | Proposed | Yes, in the development contract since v1.1.0 ([release v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0)) |
| [1615: Windows 365 for Agents backend](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1615-w365a-backend/README.md?plain=1#L5-L11) | Proposed; design approval pending | Yes, as an experimental backend since v1.1.0 ([release v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0)) |
| [1634: Caller-owned Windows policy preparation](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1634-creation-policy-correction/README.md?plain=1#L5) | Accepted | Yes, as experimental policy-preparation APIs in v1.2.0 ([release v1.2.0](https://github.com/microsoft/mxc/releases/tag/v1.2.0)) |
| [1763: WSLC port mappings on Windows LAN addresses](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1763-wslc-lan-port-mappings/README.md?plain=1#L5-L8) | Proposed; implementation not started | No |
| [1821: W365 pool discovery and saved routing](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1821-w365-discovery-routing/README.md?plain=1#L5-L8) | Proposed; implementation not started | Yes, as a development feature in v1.3.0 ([release v1.3.0](https://github.com/microsoft/mxc/releases/tag/v1.3.0)) |
| [1874: Typed capture diagnostics](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1874-typed-capture-diagnostics/README.md?plain=1#L5-L8) | Proposed; implementation not started | No |
| [1900: Windows services enumeration policy](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1900-services-enumeration/README.md?plain=1#L5-L8) | Proposed; maintainer scope acceptance pending | Yes, as a development feature in v1.3.0 ([release v1.3.0](https://github.com/microsoft/mxc/releases/tag/v1.3.0)) |
| [Plan: NVX integration](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/nvx-integration.md?plain=1#L3) | Integration proposal | Yes, as an experimental backend since v1.1.0, with lifecycle operations ([release v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0)). The plan's lifecycle section still says that the backend "currently rejects public lifecycle operations" ([nvx-integration.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/nvx-integration.md?plain=1#L207-L209)) |
| [Plan: backend support probe API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/backend-support-probe-api.md?plain=1#L10) | Design proposal | Partly. The plan marks a follow-up as landed on macOS, partly landed on Linux and not started on Windows ([backend-support-probe-api.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/backend-support-probe-api.md?plain=1#L187-L196)) |
| [Plan: Bubblewrap backend](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/bubblewrap-backend.md?plain=1#L1) | None; the title calls it a feasibility evaluation | Yes. Bubblewrap is a production backend on Linux ([Architecture 07](architecture/07-linux-backends.md)) |
| [Plan: NanVix integration](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/nanvix-integration.md?plain=1#L1) | None | Replaced: "The current `microvm` implementation uses the signed NVX runtime on Windows x64." ([nanvix.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nanvix/nanvix.md?plain=1#L3-L4)) |
| [Plan: SDK v2 error codes](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/sdk-v2-error-codes.md?plain=1#L10) | Work in progress, issue [#1595](https://github.com/microsoft/mxc/issues/1595) | No |

Among the differences between the documentation and behavior, [13 Releases and migration](13-releases-and-migration.md#design-documents-and-plans) also lists status lines that are out of date.

## What you cannot use yet

| Item | Why | See |
|---|---|---|
| Intune's MXC policy | Private preview | [Organization-wide management](#organization-wide-management) |
| Agent identity in Microsoft Entra, and Agent 365 controls for local agents | Announced, with no date | [Organization-wide management](#organization-wide-management) |
| The AgentGovernance CSP | Windows Insider Preview builds only | [Organization-wide management](#organization-wide-management) |
| The Windows 365 for Agents backend | Approved tenants only | [The roadmap of June 2026](#the-roadmap-of-june-2026) |
| WSLc port mappings on Windows LAN addresses | Proposed; implementation not started | [MXC and its backends](#mxc-and-its-backends) |
| MicroVM on Windows ARM64 and Linux hosts | Future work | [MXC and its backends](#mxc-and-its-backends) |
| UI policy for hooks, foreground and raw input | Listed as upcoming in the schema document | [Policy and Learning Mode](#policy-and-learning-mode) |
| Typed capture diagnostics in the SDKs | Proposed; implementation not started | [Policy and Learning Mode](#policy-and-learning-mode) |
| The error codes of SDK v2 | Planned for the next major SDK version | [SDKs and partners](#sdks-and-partners) |

## Following what comes next

- **MXC releases.** The [releases](https://github.com/microsoft/mxc/releases) and [milestones](https://github.com/microsoft/mxc/milestones) of microsoft/mxc. [13 Releases and migration](13-releases-and-migration.md#following-new-releases) shows how to check which version you have and how to follow new ones.
- **Design documents.** New designs appear in the designs folder. The link above shows the folder at v1.3.0; switch to the default branch on GitHub to see newer ones.
- **Microsoft Learn.** [MXC releases](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/releases), and the [MXC overview](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/#get-started-with-mxc) for the state of Intune's MXC policy.
- **GitHub and VS Code.** The [GitHub Changelog](https://github.blog/changelog/) and the [VS Code release notes](https://code.visualstudio.com/updates).
- **Windows.** The [Windows Developer Blog](https://blogs.windows.com/windowsdeveloper/).

## What was verified

| Item | Value |
|---|---|
| Date | 2026-12-26 |
| How | Every quotation was compared with its source: the files at the v1.3.0 tag, the release notes on GitHub, and the web pages, which this guide read on 2026-12-26. Each status was compared with the release notes from v0.6.1 to v1.3.0 and, for the UI policy, with the v1.3.0 schema and source |
| Not verified | Intune's MXC policy (private preview), the AgentGovernance CSP (Insider builds), the Windows 365 for Agents backend (approved tenants), the partners' products, and anything published after 2026-12-26 |

## Summary

- MXC plans one month ahead, so the statements on this page are directions, not dates.
- The three containment capabilities on the roadmap of June 2026 are in releases: WSLc is stable, and the MicroVM and Windows 365 for Agents backends are experimental.
- Managing MXC across an organization is still in preview: Intune's MXC policy is a private preview, the AgentGovernance CSP is for Insider builds, and agent identity in Entra and Agent 365 is announced without a date.
- In VS Code, the Local harness will be removed in February 2027.
- A design's status line does not show whether it shipped. Check the release notes.

## Next steps

- [13 Releases and migration](13-releases-and-migration.md): what each release changed, and the differences between the documentation and behavior.
- [07 Enterprise governance](07-enterprise-governance.md): what an administrator can manage today.
- [Architecture 09: experimental backends](architecture/09-experimental-backends.md): MicroVM, Hyperlight, Windows Sandbox and Windows 365 for Agents in v1.3.0.
- [Sources](reference/sources.md): every source that this guide uses, with its date.
