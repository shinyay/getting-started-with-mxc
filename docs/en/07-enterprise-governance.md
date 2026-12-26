# Enterprise governance

English | [日本語](../ja/07-enterprise-governance.md)

> **Level:** L300–L400 · **Reading time:** about 20 minutes · **Based on:** MXC v1.3.0 (released 2026-12-19) and GitHub Copilot CLI 1.0.129. This page brings together what Microsoft Learn, the Windows Developer Blog, GitHub Docs, the VS Code documentation and the GitHub Changelog say about governing agents in an organization, as checked on 2026-12-26, and what MXC v1.3.0 itself reads from a managed device. It made no runs of its own: where it describes a run, it links to the lab that made it.

An organization that lets AI agents run on its devices has to decide which agents may run, what they may reach, how to show that the limits hold, and how to undo a change that breaks work. MXC is one part of the answer: it enforces a boundary around what an agent runs. This page is for IT administrators, platform teams and security reviewers. It describes the controls that exist on 2026-12-26, which differ a lot in maturity, and a staged rollout that ties them together. If MXC is new to you, read [01 What is MXC](01-what-is-mxc.md) and [02 Core concepts](02-core-concepts.md) first. [06 GitHub Copilot and MXC](06-github-copilot-and-mxc.md) explains the sandbox that Copilot's managed settings control.

## The layers of agent governance

Microsoft Learn places MXC in a larger model: "Microsoft Execution Containers (MXC) provide policy-driven runtime boundaries that help control file and network access while agents run. Combined with identity, endpoint management, and data protection controls, this creates a layered governance model for enterprise deployment." ([Learn: Agent governance](https://learn.microsoft.com/en-us/windows/security/application-security/agent-governance))

The Windows Developer Blog's deployment playbook of 2026-11-17 starts from the same idea: "Running agents safely at enterprise scale requires three foundational operating-system primitives: identity, containment, and manageability." ([Enterprise Deployment of Governed Agents on Windows](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)) It gives each product a role:

| Role | Product | In the playbook's words | Source |
|---|---|---|---|
| Identity | Microsoft Entra Agent ID | "provides the identity foundation for supported agent scenarios" | [Playbook](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/) |
| Containment | MXC | "MXC is the policy-driven containment layer." "Agents who adopt it run supported execution inside an OS-enforced boundary" | [Playbook](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/) |
| Endpoint management | Microsoft Intune | "Intune delivers MXC containment policy for managed Windows devices, so agent workloads run within enterprise-defined boundaries." | [Playbook](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/) |
| Discovery, runtime protection and investigation | Microsoft Defender | "Microsoft Defender discovers supported local agents and provides endpoint context, including associated users, devices, processes, and configured MCP connections." | [Playbook](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/) |
| Data loss prevention | Microsoft Purview | "Microsoft Purview extends data loss prevention policies to supported local-agent interactions, including prompts and tool calls" | [Playbook](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/) |
| Agent registry | Microsoft Agent 365 | "Microsoft Agent 365 brings supported local agents and their MCP connections into a unified Agent registry" | [Playbook](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/) |

Note the word "supported" in most rows: each product covers the agents and scenarios that it supports, so check its documentation for the agent that you deploy. On 2026-10-07, the post that announced MXC's general availability listed agents that use it: "Leading agents and agent frameworks already support MXC, including GitHub Copilot, OpenClaw, OpenAI Codex, Replit, LM Studio, and Unsloth AI." ([Windows Developer Blog, 2026-10-07](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)) This guide covers how GitHub Copilot exposes MXC to administrators. For the other agents, see their own documentation.

Agent identity on the device was announced as future work. The same post says: "Coming soon, Windows will allow Microsoft Entra to distinguish agent activity from user activity in Microsoft Agent 365." ([Windows Developer Blog, 2026-10-07](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)) This is a plan stated on that date, and this guide does not describe identity further. [14 Roadmap and future](14-roadmap-and-future.md#organization-wide-management) tracks its status.

## What an administrator can manage today

| Control | What it governs | Status on 2026-12-26 |
|---|---|---|
| [GitHub Copilot's managed settings](#github-copilots-managed-settings), key `sandbox` | The local sandbox of Copilot CLI, the GitHub Copilot app and VS Code sessions that use Agent Host, which MXC enforces | Available. The key needs Copilot CLI 1.0.93, VS Code 1.141.0 or the Copilot app 1.1.26 or later ([Client support by key](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#client-support-by-key)) |
| [Intune's MXC policy](#intunes-mxc-policy) | The MXC containers of agents that integrate MXC, on managed Windows devices | Private preview: "support varies by agent and scenario" ([Learn: Get started with MXC](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/#get-started-with-mxc)) |
| [The AgentGovernance CSP](#the-agentgovernance-csp) | Policy JSON for each agent, delivered by MDM | Some of its settings are "under development and only applicable for Windows Insider Preview builds" ([AgentGovernance CSP](https://learn.microsoft.com/en-us/windows/client-management/mdm/agentgovernance-csp)) |
| [MXC's machine policy](#mxcs-machine-policy) | Which registries WSLc may pull images from, and optional telemetry of some internal requests | In MXC v1.3.0, as registry values. No administrative template was found |

## GitHub Copilot's managed settings

An enterprise can require Copilot's local sandbox, which MXC enforces ([06 GitHub Copilot and MXC](06-github-copilot-and-mxc.md#how-copilot-uses-mxc)), and narrow what it allows, with the `sandbox` key of Copilot's managed settings. It is the only one of the four controls that this guide ran: [L400-05](../../workshops/L400-05-copilot-managed-settings/README.md) applies it in three stages.

### What the key does

The key "Enforces minimum local sandbox restrictions for Copilot CLI, Copilot Agent Host sessions in VS Code, and the GitHub Copilot app." Its values are "restrictions rather than defaults" ([Enterprise managed settings: `sandbox`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox)). The reference describes each sub-key by the value that restricts:

| A managed value of | What it does | Sub-keys |
|---|---|---|
| `true` | Turns a requirement on. `false` or no value leaves the user's choice | `enabled`, `failIfUnavailable`, `sandboxMcpServers`, `sandboxLspServers` |
| `false` | Takes a capability away. `true` or no value leaves the user's choice | `allowBypass`, `addCurrentWorkingDirectory`, `auth.git`, `auth.gh`, `allowDevToolAccess` |
| A path list | `readwritePaths` and `readonlyPaths` narrow the user's grants. `deniedPaths` adds to the user's denials | `userPolicy.filesystem` |

`learningMode` and the network sub-keys are covered under [limits to plan for](#limits-to-plan-for). In L400-05, [stage 1](../../workshops/L400-05-copilot-managed-settings/README.md#5-stage-1-require-the-sandbox) sets `enabled: true` and `allowBypass: false`, [stage 2](../../workshops/L400-05-copilot-managed-settings/README.md#6-stage-2-restrict-the-paths) adds path rules, and [stage 3](../../workshops/L400-05-copilot-managed-settings/README.md#7-stage-3-block-the-session-when-the-sandbox-cannot-run) adds `failIfUnavailable: true`.

### How to deliver it

There are three delivery methods ([Choosing a deployment method](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#choosing-a-deployment-method)):

| Method | Where the settings live | Whom they reach | When a change arrives |
|---|---|---|---|
| Server-managed | `copilot/managed-settings.json` in the enterprise's `.github-private` repository ([deploying](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#deploying-server-managed-settings)) | Users who get their Copilot license from the enterprise | "Updated settings are applied automatically within about an hour." A restart or a new sign-in refreshes them at once ([deploying](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#deploying-server-managed-settings)) |
| MDM | Windows: `REG_SZ` values under `HKEY_LOCAL_MACHINE\SOFTWARE\Policies\GitHubCopilot`. macOS: forced managed preferences for `com.github.copilot`. Not available on Linux ([deploying](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#deploying-mdm-managed-settings)) | Local clients on the devices that you target, wherever the user's license comes from | "Clients do not need to restart, and check for updated policies on an hourly basis." ([deploying](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#deploying-mdm-managed-settings)) |
| File | `%ProgramFiles%\GitHubCopilot\managed-settings.json`, `/Library/Application Support/GitHubCopilot/managed-settings.json` or `/etc/github-copilot/managed-settings.json` ([deploying](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#deploying-file-based-settings)) | Local clients on every device that has the file, wherever the user's license comes from | After users restart their clients |

Three points decide which method to use for the sandbox:

- Device-managed settings hold without a server. "MDM-managed and file-based settings are loaded from the device, so they can apply before sign in or a server round trip and remain active when users switch accounts." In Copilot CLI, if the server request fails and no cached response exists, "the server-managed policy is unavailable for that session" ([Choosing a deployment method](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#choosing-a-deployment-method)).
- On macOS and Linux, the file must be a regular file owned by `root` that is not group-writable or world-writable, and not a symbolic link: "The CLI rejects files that do not meet these requirements." ([Deploying file-based settings](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#deploying-file-based-settings)) [Step 8 of L400-05](../../workshops/L400-05-copilot-managed-settings/README.md#8-deliver-a-file-that-copilot-rejects-linux) shows the rejection.
- For an urgent change, "Use `forceRemoteSettingsRefresh` when a time-sensitive policy change must reach supported clients before Copilot starts." ([Requiring fresh server-managed settings on startup](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#requiring-fresh-server-managed-settings-on-startup)) The changelog that introduced it adds: "If the client cannot confirm current policy, it fails closed rather than running with a stale or unconfirmed policy." ([GitHub Changelog, 2026-10-13](https://blog.github.com/changelog/2026-10-13-enterprise-managed-settings-enforcement-updates/))

### How the sources combine

For most keys, MDM wins over server-managed settings, which win over the file and then over the user's settings. The `sandbox` key is an exception: it is "composed in the most restrictive direction across different delivery methods" ([Precedence of deployment methods](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#precedence-of-deployment-methods)).

Path lists are compared as text: "Managed grant lists are matched against user-configured lists by exact path string, not by parent or child path coverage." ([`sandbox.userPolicy.filesystem`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxuserpolicyfilesystem)) For example, a user's grant of `C:\src\app` survives only if every managed source that sets `readwritePaths` lists `C:\src\app` itself. Listing `C:\src` does not keep it.

Server-managed settings can give enterprise teams their own sandbox: the enterprise default wraps the whole `sandbox` object in `overridable`. "The wrapper must be the only property directly inside `sandbox`." and "An enterprise team file's regular sandbox object replaces the entire wrapped default, so include every restriction that should remain." ([Enterprise managed settings: `sandbox`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox))

VS Code adds its own device policies. Copilot's managed settings "Take precedence over VS Code device policies when both configure the same control, without merging values." ([Manage AI settings: Across management solutions](https://code.visualstudio.com/docs/enterprise/manage-ai-settings#_across-management-solutions)) VS Code's older sandbox policies, `ChatAgentSandboxEnabled`, `ChatAgentSandboxAllowNetwork` and `ChatAgentSandboxAllowUnsandboxedCommands`, are deprecated: "They do not enforce sandboxing for Copilot harness sessions." ([Manage AI settings: Configure agent sandboxing](https://code.visualstudio.com/docs/enterprise/manage-ai-settings#_configure-agent-sandboxing))

### Which clients it reaches

| Client | The `sandbox` key |
|---|---|
| Copilot CLI | Supported from 1.0.93 |
| VS Code (Agent Host sessions) | Supported from 1.141.0 |
| The GitHub Copilot app | Supported from 1.1.26 |
| Copilot in the cloud (sandbox), Copilot in the cloud (GitHub Actions) | Not supported |
| JetBrains IDEs | Not supported in the reference table. See the note below |

Source: [Client support by key](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#client-support-by-key), checked 2026-12-26. For each supported client, "Connections from older clients are blocked." ([Client support by key](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#client-support-by-key)) The changelog spells out the effect: users "who pin to older versions of Copilot clients will now be forced to update in order to resume using Copilot." ([GitHub Changelog, 2026-10-13](https://blog.github.com/changelog/2026-10-13-enterprise-managed-settings-enforcement-updates/)) Update clients before you add the key.

- **Cloud sessions.** "Cloud sandboxes and local sandboxing are separate technologies." and "Settings, policies, and commands for one don't apply to the other." ([About cloud sandboxes](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-sandboxes#cloud-sandboxes-and-local-sandboxing))
- **JetBrains IDEs.** A changelog of 2026-09-08, in a section called "Enterprise-managed sandbox policies in public preview", says: "Enterprise administrators can now centrally configure sandbox behavior for GitHub Copilot in JetBrains IDEs." ([GitHub Changelog, 2026-09-08](https://blog.github.com/changelog/2026-09-08-enterprise-managed-sandbox-in-copilot-for-jetbrains/)) The reference table still marks JetBrains IDEs as not supported ([Client support by key](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#client-support-by-key)). This guide follows the reference: if you rely on the key in JetBrains IDEs, test it on a device first.
- **Claude and Codex in VS Code.** "By default, the Claude and Codex harnesses are disabled in VS Code whenever Copilot enterprise-managed settings apply (through server-managed, MDM-managed, or file-based delivery)." From VS Code 1.147, an administrator can permit them with `vscode.allowedHarnesses` in a file or MDM, but "Permitting a harness does not make it enforce your enterprise-managed settings." ([Manage AI settings: Claude and Codex availability](https://code.visualstudio.com/docs/enterprise/manage-ai-settings#_claude-and-codex-availability))

### Limits to plan for

- **Network rules on Windows.** "On Windows, the sandbox relies on programs honoring the proxy settings. As a result, on Windows, these controls do not provide the same protection against direct connections." ([`sandbox.userPolicy.network`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxuserpolicynetwork))
- **Host rules are device-managed only.** `allowedHosts` and `blockedHosts` "are not supported in the server-managed `managed-settings.json` file" ([`sandbox.userPolicy.network`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxuserpolicynetwork)). Deliver them by MDM or a file.
- **Local network on Windows.** "Windows proxying and host rules require local network access, so a policy that combines them with `false` prevents those commands from starting." ([`sandbox.userPolicy.network`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxuserpolicynetwork)) Do not combine `allowLocalNetwork: false` with host rules or a proxy for Windows devices.
- **`learningMode` needs native Windows MDM.** The value `allow` "is accepted only through native Windows device management, such as Intune or the Windows registry. It is ignored in `managed-settings.json`." A managed `deny` "from any managed source takes precedence" ([`sandbox.learningMode`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxlearningmode)). The CLI's own reference says that the whole key, not only `allow`, "can only be set through native MDM (for example, through Intune or the registry)" ([Copilot CLI configuration directory reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference#supported-keys)). Until the two pages agree, deliver `learningMode` through native MDM only.
- **Hosts that cannot sandbox.** "On an unsupported CLI host, server-managed `enabled: true` can be declined unless `failIfUnavailable: true` also requires enforcement." MDM and files "still enforce `enabled: true`, so sandboxed commands fail rather than running without a sandbox" ([Enterprise managed settings: `sandbox`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox)). [06 GitHub Copilot and MXC](06-github-copilot-and-mxc.md#when-the-host-cannot-sandbox) describes what users see. Find these hosts before stage 1, as [step 10 of L400-05](../../workshops/L400-05-copilot-managed-settings/README.md#10-plan-the-rollout) explains.
- **A delivered value is not yet enforcement.** "A delivered value does not establish that every harness enforces it in the same way." "Test an approved workflow and a harmless operation that policy should block in the intended harness." ([Manage AI settings: Verify an AI rollout](https://code.visualstudio.com/docs/enterprise/manage-ai-settings#_verify-an-ai-rollout))

## Intune, the AgentGovernance CSP and MXC's machine policy

The next three controls are not tied to one agent. Each is at a different stage, and only the last one is part of MXC itself.

### Intune's MXC policy

"Intune configuration of MXC policies is in private preview, and support varies by agent and scenario." ([Learn: Get started with MXC](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/#get-started-with-mxc)) The post of 2026-10-07 described the goal: "Intune policy will soon be available to manage MXC process containers used by MXC-integrated agents on Windows 11. These policies will offer IT administrators control over how Windows evaluates container creation requests made by agents, and the resource boundaries that are enforced by those containers." ([Windows Developer Blog, 2026-10-07](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/))

The organization's limits are meant to sit on top of the agent's own policy: "This allows the same agent to operate within different enterprise boundaries without requiring the agent developer to encode the organization's security posture into the application." ([Windows Developer Blog, 2026-10-07](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)) The playbook of 2026-11-17 describes the steps in the private preview:

1. Decide which agents the policy covers: "all MXC-capable agents, or a specific agent such as GitHub Copilot CLI". "Treat Intune MXC policy as the enterprise ceiling for access." ([Playbook](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)) Users may narrow access further inside it.
2. Create the policy, and scope it to a named agent if needed.
3. Allow read-write and read-only access to the locations that the work needs, and deny sensitive locations.
4. "Define allowed and blocked network destinations." and "Configure whether permissive operation is allowed for approved diagnostic/pilot scenarios." ([Playbook](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/))
5. Assign the policy to a pilot group first, then to wider rings, and check that it applies and that normal work still runs.

Two warnings from the same playbook apply to any delivery: "Microsoft Intune policy is only one part of the MDM deployment." and "Validate the effective MXC behavior on representative endpoints, not merely that assignment succeeded." ([Playbook](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/))

Agent developers should expect limits stricter than their own defaults: "If organizational policy blocks a resource, the agent should explain that the task could not be completed within the available permissions, request an appropriate user or administrator action when supported, or choose a safe alternative. It should not silently fail." ([Windows Developer Blog, 2026-10-07](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)) The agent in [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.md#5-let-the-person-approve) asks a person when MXC denies a request.

None of the pages that this guide checked on 2026-12-26 says which settings the private preview offers, whether it uses the AgentGovernance CSP, or how an Intune MXC policy and Copilot's `sandbox` key combine when both apply to Copilot CLI on one device. This guide had no access to the private preview. Test both together on a pilot device before you rely on either.

### The AgentGovernance CSP

Microsoft Learn documents an AgentGovernance configuration service provider (CSP) for MDM: "This CSP contains some settings that are under development and only applicable for Windows Insider Preview builds." ([AgentGovernance CSP](https://learn.microsoft.com/en-us/windows/client-management/mdm/agentgovernance-csp)) Every node lists Windows Insider Preview as its applicable OS, and Pro, Enterprise, Education and IoT Enterprise / IoT Enterprise LTSC as its editions.

| Node | What Learn says it holds |
|---|---|
| `Policy/{AgentId}/SandboxPolicy`, under `./Device/Vendor/MSFT/AgentGovernance` and `./User/Vendor/MSFT/AgentGovernance` | "Complete Agent Governance executable policy JSON for the specified management object." ([Device/Policy/{AgentId}/SandboxPolicy](https://learn.microsoft.com/en-us/windows/client-management/mdm/agentgovernance-csp#devicepolicyagentidsandboxpolicy)) |
| `ProfileConfig/{ProfileID}/ResourcePolicy`, under both | "JSON payload for the specified agent policy profile." ([Device/ProfileConfig/{ProfileID}/ResourcePolicy](https://learn.microsoft.com/en-us/windows/client-management/mdm/agentgovernance-csp#deviceprofileconfigprofileidresourcepolicy)) |
| `AgentUsers/{AgentId}`, under `./User/Vendor/MSFT/AgentGovernance`, with `AgentProfileIds`, `ClientId` and `PFN` | "Dynamic node keyed by the ATID or PFN that identifies the agentic application." ([User/AgentUsers/{AgentId}](https://learn.microsoft.com/en-us/windows/client-management/mdm/agentgovernance-csp#useragentusersagentid)) |

The page does not publish the format of either JSON payload, and it mentions neither MXC nor Intune. MXC v1.3.0 does not mention the CSP either. This guide therefore does not connect the CSP to MXC's policy schema, and it did not use the CSP, which needs an Insider build.

### MXC's machine policy

MXC v1.3.0 reads two machine-wide values under `HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Mxc`, a key that only administrators can write ([registry_policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/registry_policy.rs#L8-L11), [policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/telemetry/policy.rs#L134-L135)). Learn's [MXC page for IT administrators](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/microsoft-execution-containers) does not mention either value.

**`WslcAllowedImageRegistries`** (`REG_MULTI_SZ`) limits the registries that [WSLc](architecture/06-wslc.md) may pull images from. Each string is a registry host, and a short name such as `alpine:latest` resolves against `docker.io` ([wslc-registry-allowlist-policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-registry-allowlist-policy.md?plain=1#L11-L20)). Because of where the key is, "a standard user cannot widen the list" ([wslc-registry-allowlist-policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-registry-allowlist-policy.md?plain=1#L22-L25)).

| State of the value | Which registries a runtime pull may contact |
|---|---|
| Absent | Any: the machine is unmanaged |
| One or more hosts | Only those hosts |
| Present but empty | None |
| Present but unreadable (wrong type, or hidden by an ACL) | None |

Source: [wslc-registry-allowlist-policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-registry-allowlist-policy.md?plain=1#L27-L39) and [registry_policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/registry_policy.rs#L38-L50).

The allowlist "governs runtime pulls only" ([wslc-registry-allowlist-policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-registry-allowlist-policy.md?plain=1#L41-L49)). It does not stop `wxc-exec.exe --setup-wslc`, an image supplied with `wslc.imageTarPath`, or a run whose image is already cached. MXC decides in this order: use the cached image, then the caller's tar file, then refuse if the run's policy declares no outbound network, then refuse if the allowlist does not permit the registry, and only then pull ([image.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/image.rs#L978-L995)). The third check exists because the pull would run on the host's network before the container exists ([image.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/image.rs#L732-L741)). A refused run "fails without contacting the registry, and the error names the offending host and the policy value" ([wslc-registry-allowlist-policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-registry-allowlist-policy.md?plain=1#L70-L81)). The WSLC SDK can also refuse a registry by its own policy, and that refusal "is made below MXC and is not configurable through this value" ([wslc-registry-allowlist-policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-registry-allowlist-policy.md?plain=1#L83-L89)).

The upstream guide sets the value with PowerShell in an elevated prompt ([wslc-registry-allowlist-policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-registry-allowlist-policy.md?plain=1#L51-L68)). This guide did not run it:

```powershell
# Permit only these two registries, machine-wide. Run elevated.
New-Item -Path 'HKLM:\SOFTWARE\Policies\Mxc' -Force | Out-Null
New-ItemProperty -Path 'HKLM:\SOFTWARE\Policies\Mxc' `
    -Name 'WslcAllowedImageRegistries' `
    -PropertyType MultiString `
    -Value @('mcr.microsoft.com', 'ghcr.io') `
    -Force | Out-Null
```

To return the machine to unmanaged, the guide removes the value with `Remove-ItemProperty`.

**`AllowTelemetry`** (`REG_DWORD`) applies only to optional telemetry, which v1.3.0 keeps for "Internal requests without source-contract attribution". For those, "only value `3` explicitly permits collection", and the user's consent is still needed ([telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L44)). The policy is a "ceiling, never a grant" ([policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/telemetry/policy.rs#L13-L16)). It does not affect the four Required events: "configuring administrative policy does not disable these events" ([telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L36)). [Architecture 12](architecture/12-diagnostics-and-telemetry.md#optional-telemetry-and-consent) describes both kinds of telemetry.

A code comment explains that the key was placed so that an `Mxc.admx` template could be ingested by Intune and other MDMs ([policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/telemetry/policy.rs#L134-L149)). This guide found no ADMX or ADML file in v1.3.0: not in the repository at the tag, the release asset `mxc-release-binaries.zip`, the npm package `@microsoft/mxc-sdk` 1.3.0 or the NuGet package `Microsoft.Mxc.Sdk` 1.3.0 (checked 2026-12-26). Set the values in the registry directly. This guide did not set either value, because writing under `HKEY_LOCAL_MACHINE` needs administrator rights, which it did not use on its test PC.

## Windows 365 Cloud PCs

Two things carry the Windows 365 name. Windows 365 for Agents is an experimental MXC backend ([Architecture 09](architecture/09-experimental-backends.md#windows-365-for-agents)). This section is about running MXC on a Cloud PC that people work on: "MXC process isolation works on a Cloud PC the same way it works on a physical device. Windows 365 adds no isolation mechanism of its own, and nothing about a Cloud PC interferes with process isolation." ([Windows 365 support for MXC](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs#windows-365-support)) The post of 2026-10-07 announced this support as generally available ([Windows Developer Blog, 2026-10-07](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)).

- **Windows.** "Windows 11, version 24H2 or later, with a supported `ProcessContainer` environment" ([What you need](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs#what-you-need)). The builds that support ProcessContainer are 26100.9278 for 24H2, 26200.9278 for 25H2, 26300.9550 for 26H2 and 28000.2804 for 26H1 ([os-version-support.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L7-L12)).
- **Size.** "Any supported size. Process isolation doesn't require nested virtualization." ([What you need](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs#what-you-need)) A caller that selects a stronger backend, "such as a session or virtualized environment", does need it ([Step 4](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs#step-4-author-your-policy)).
- **Node.js.** The page asks for "Node.js 18 or later" ([What you need](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs#what-you-need)). `@microsoft/mxc-sdk` 1.3.0 declares `"node": ">=24.0.0"` ([package.json](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/package.json#L74-L76)), so use Node.js 24 or later, as [05 Setup](05-setup.md#step-2-install-an-sdk) says.
- **.NET.** The page calls `MxcSandbox.GetPlatformSupport()` ([Step 2](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs#step-2-confirm-the-backend-is-available)). In v1.3.0, the method is `MxcPlatform.GetPlatformSupport()` ([MxcPlatform.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/MxcPlatform.cs#L68-L72)).
- **Learning Mode.** It works on a Cloud PC because it works with ProcessContainer, and "Learning Mode provides evidence, not an access decision." ([Step 4](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs#step-4-author-your-policy))

This guide did not run MXC on a Cloud PC.

## A staged rollout

The playbook of 2026-11-17 rolls out MXC in five steps ([Enterprise Deployment of Governed Agents on Windows](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)). The same steps fit Copilot's managed settings. Each step below names what the playbook asks, then what this guide offers for it.

1. **Observe before you enforce.** Record what the workload really does, including "first-run setup, authentication, updates, error recovery, and low-frequency workflows", and "Treat the collected data as policy evidence, not as auto-approval." ([Playbook](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)) For your own agent, MXC's Learning Mode records in two modes: it denies and records, or it allows and records ([L300-01](../../workshops/L300-01-learning-mode/README.md), [Architecture 11](architecture/11-learning-mode-internals.md#two-capabilities-two-modes)). Learn says that "Learning Mode is currently available for workloads that run in an MXC ProcessContainer on Windows." ([Learn: Learning Mode](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/learning-mode)) MXC also offers it on macOS through Seatbelt with the development contract ([Architecture 08](architecture/08-macos-backend.md#learning-mode-on-seatbelt)). For Copilot, `sandbox.learningMode` records on Windows, and its `allow` value needs native MDM.
2. **Write the minimum policy.** "Prefer explicit access to the folders, domains, and tools the workload requires." and "Record the rationale, owner, review date, and emergency rollback for every exception." ([Playbook](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)) [09 Policy cookbook](09-policy-cookbook.md) gives tested policies for common tasks. For Copilot, list the folders that users may still grant as exact strings ([stage 2 of L400-05](../../workshops/L400-05-copilot-managed-settings/README.md#6-stage-2-restrict-the-paths)).
3. **Validate in rings.** Ring 0 is technical validation, ring 1 informed early adopters, ring 2 limited production and ring 3 broad deployment. "Define promotion criteria before each ring begins." ([Playbook](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)) Test what each policy allows and denies on every kind of host ([L300-05](../../workshops/L300-05-policy-tests/README.md)). For Copilot, start with an MDM device group or an enterprise team ([step 10 of L400-05](../../workshops/L400-05-copilot-managed-settings/README.md#10-plan-the-rollout)).
4. **Match enforcement to confidence.** For mission-critical workloads, prepare a break-glass fallback, "for example, temporary permissive mode", with "limited duration, explicit approval, full logging, post-incident review, and a named owner" ([Playbook](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)). Plan what such a fallback gives up. Of Copilot's `learningMode` set to `allow`, the reference says: "This mode does not provide normal filesystem and process protection." ([`sandbox.learningMode`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxlearningmode))
5. **Keep an opt-out and a way back.** "Test exclusion as a first-class deployment feature." ([Playbook](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)) For Copilot, removing the MDM values, the file or the server-managed key undoes a stage. MDM values are checked every hour and server-managed settings arrive within about an hour, while a file needs a restart ([step 10 of L400-05](../../workshops/L400-05-copilot-managed-settings/README.md#10-plan-the-rollout)).

<!-- figure:F07 -->
![Figure F07: Roll out in five steps, starting by observing](../../assets/figures/en/staged-rollout.svg)

<details>
<summary>Description of Figure F07</summary>

The five steps of rolling out MXC in an organization, starting by observing, as stairs that rise from left to right. They are the steps of Microsoft's playbook of 2026-11-17, and each step gives what the playbook asks and what this guide offers for it. Step 1 is to observe before you enforce: record what the workload really does, and treat the records as evidence, not approval. This guide offers L300-01. Step 2 is to write the minimum policy: grant only the folders, domains and tools the workload needs, and record the rationale, owner, review date and rollback for each exception. This guide offers 09 and L400-05. Step 3 is to validate in rings, from ring 0, technical validation, to ring 3, broad deployment, with promotion criteria set before each ring. This guide offers L300-05 and L400-05. Step 4 is to match enforcement to confidence: for mission-critical workloads, a break-glass fallback comes with a time limit, approval, logging, review and an owner, and you should know what a fallback gives up. This guide offers learningMode in doc 06. The last step, step 5, has a highlighted header: keep an opt-out and a way back. Test exclusion as a deployment feature; for Copilot, removing a setting undoes a stage. This guide offers step 10 of L400-05. A band under the stairs that widens to the right is monitoring and response: Defender in Audit mode for early rings, and Block mode for mature rings.

</details>
<!-- /figure:F07 -->

### Monitor and respond

The playbook pairs the rollout with Microsoft Defender and Microsoft Purview. For Defender: "Begin in Audit mode for early rings so activity is inspected and reported without interrupting the agent. After validating alert quality and workflow compatibility, move mature rings to Block mode." ([Playbook](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)) It also defines a response loop of six steps: detect, establish context, classify, contain, correct and validate, and learn. To classify an event is to "determine whether the event is malicious, an expected workflow blocked by incomplete policy, a product or capability gap, or a by-design limitation." ([Playbook](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/))

The playbook refers to "MXC execution telemetry" without defining it ([Playbook](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)). On a device, MXC produces the error that the host app receives for each refused request, the logs and audit records that the host turns on, Learning Mode's records, and the Required events, which it writes to Windows ETW for routing to Microsoft ([Architecture 12](architecture/12-diagnostics-and-telemetry.md#what-you-see-where-and-how-to-turn-it-on)).

### The playbook's example: Copilot CLI

The playbook includes an end-to-end example: "Consider a managed rollout of GitHub Copilot CLI with MXC protections." The enterprise enables Copilot CLI and its managed settings, creates target and opt-out groups, and checks the identity and security settings. "Endpoint management then assigns the CLI configuration and MXC policy to a small test group." ([Playbook](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)) "The team exercises representative workflows in Learning Mode", and reviewers turn legitimate activity into a least-privilege policy ([Playbook](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)). The example does not say which managed settings it uses or how the CLI's settings and the MXC policy relate. In this guide, [L400-05](../../workshops/L400-05-copilot-managed-settings/README.md) covers Copilot's managed settings on a test device, and [L300-01](../../workshops/L300-01-learning-mode/README.md) covers MXC's Learning Mode.

## What was verified

| Item | Value |
|---|---|
| Date | 2026-12-26 |
| Web pages | The quotes from Microsoft Learn, the Windows Developer Blog, GitHub Docs, the VS Code documentation and the GitHub Changelog were checked against the live pages on 2026-12-26 |
| Upstream | Every quote and line from microsoft/mxc was checked against the v1.3.0 tag. The search for an ADMX or ADML file covered the repository at the tag, the release asset `mxc-release-binaries.zip`, and the npm and NuGet packages of version 1.3.0 |
| Runs | None for this page. [L400-05](../../workshops/L400-05-copilot-managed-settings/README.md) ran Copilot's managed settings on GitHub-hosted runners, and [L300-01](../../workshops/L300-01-learning-mode/README.md) ran MXC's Learning Mode on Windows. Each lab gives its dates and versions |
| Not verified | Intune's MXC policy (private preview), the AgentGovernance CSP (Windows Insider Preview builds), MXC's machine policy values (they need administrator rights), Windows 365 Cloud PCs, Microsoft Defender, Microsoft Purview, Microsoft Agent 365 and Microsoft Entra Agent ID |

## Summary

- MXC is the containment layer. Identity, endpoint management, runtime protection, data loss prevention and an agent registry come from other products, and each covers the agents that it supports.
- For GitHub Copilot, the control today is the `sandbox` key of Copilot's managed settings. It only adds restrictions, combines them in the most restrictive direction, and blocks older clients.
- Deliver restrictions that must hold without a server by MDM or a file. Plan for the documented limits: network rules on Windows, host rules, and `learningMode`.
- Intune's MXC policy is in private preview, and the AgentGovernance CSP applies to Insider builds. MXC itself reads two machine values, for WSLc registries and for optional telemetry.
- On a Windows 365 Cloud PC, process isolation works as on a physical device.
- Roll out in stages: observe, write the minimum policy, validate in rings, and keep a tested fallback and a way back.

## Next steps

- Lab [L400-05](../../workshops/L400-05-copilot-managed-settings/README.md): apply Copilot's managed settings to a test device in three stages.
- Lab [L300-01](../../workshops/L300-01-learning-mode/README.md): record what a workload needs with Learning Mode.
- [08 Security model](08-security-model.md): what MXC protects and what it does not.
- [06 GitHub Copilot and MXC](06-github-copilot-and-mxc.md): the sandbox that the managed settings control.
