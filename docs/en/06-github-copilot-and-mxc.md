# GitHub Copilot and MXC

English | [日本語](../ja/06-github-copilot-and-mxc.md)

> **Level:** L100–L300 · **Reading time:** about 15 minutes · **Based on:** MXC v1.3.0 (released 2026-12-19) and GitHub Copilot CLI 1.0.129. This page brings together what GitHub Docs, the VS Code documentation, the GitHub Changelog and Copilot CLI's help say about local sandboxing, as checked on 2026-12-26. It made no runs of its own: where it describes a run, it links to the lab that made it.

When GitHub Copilot works as an agent, it runs commands on your computer: builds, tests, package installs and scripts. Copilot's local sandboxing limits what those commands can reach, and it "is powered by Microsoft eXecution Container (MXC)" ([About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#how-local-sandboxing-works)). This page explains where Copilot uses MXC, what its sandbox allows and what it does not cover, and how to contain the tools of your own agent. If the words host app, workload, policy and backend are new to you, read [02 Core concepts](02-core-concepts.md) first.

## Where Copilot uses MXC

On 2026-10-07, GitHub announced that local sandboxing "is now generally available in GitHub Copilot CLI, the GitHub Copilot app, and VS Code sessions using Agent Host" ([GitHub Changelog](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/)). "Local sandboxing is turned off by default." ([About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#local-sandboxing))

| Where Copilot runs | How to turn the sandbox on | Notes |
|---|---|---|
| Copilot CLI | `/sandbox enable` turns it on and saves the setting for new sessions. `/sandbox enable session` or `--sandbox` turns it on for one session only (`copilot help sandbox`) | Tried in [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.md) |
| GitHub Copilot app | `/sandbox on` or `/sandbox off` for the current session, and **Sandbox new sessions** in the settings of a repository or folder ([About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#enabling-local-sandboxing)) | Its settings are separate from the CLI's. They do not apply to cloud sessions, or to sessions on a remote host such as an SSH host or a WSL distribution ([About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#introduction)) |
| VS Code | **Sandbox** in the permissions picker of a Copilot session ([Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_control-sandboxing-for-the-current-session)). `chat.agent.sandbox.enabled` sets the default for new sessions, and it is `off` by default ([Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_set-the-default-for-new-sessions)) | Covers Copilot sessions, not Claude or Codex sessions ([Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_sandboxing-by-harness)). Windows support is marked Experimental ([Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_check-platform-availability)) |
| Copilot cloud agent and cloud sessions | Not applicable | Not MXC: a cloud sandbox runs the whole session in a Linux environment that GitHub hosts ([04 Comparison](04-comparison.md#copilots-cloud-sandbox-and-local-sandboxing)) |
| Your own agent, built with the Copilot SDK | The SDK's experimental `permissions.sandbox`, or a tool of your own that runs commands through MXC | See [Your own agent](#your-own-agent) |

## How Copilot uses MXC

Copilot is a host app in MXC's terms. "Copilot declares the sandbox policy it wants to enforce—which paths are readable or writable, whether network access is allowed, and so on—and MXC applies that policy using the appropriate isolation backend for your operating system." ([About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#how-local-sandboxing-works))

| MXC term | In Copilot |
|---|---|
| Host app | Copilot CLI, the Copilot app or VS Code. Before each sandboxed process starts, it resolves the policy from the working directory, your settings, your organization's managed settings and grants of its own ([Understanding filesystem policies](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing#how-the-policy-is-built)) |
| Workload | A shell command and the programs that it starts, and file searches. By default, also local MCP and language (LSP) servers ([About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#enabling-local-sandboxing)) |
| Policy | Paths with read/write, read-only or denied access, network settings and credentials. `/sandbox policy` shows the effective policy ([Understanding filesystem policies](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing#checking-what-the-current-policy-allows)) |
| Backend | Seatbelt on macOS, Bubblewrap on Linux, and ProcessContainer with BaseContainer on Windows (`copilot help sandbox`) |
| Deny by default | "The sandbox is deny-by-default: unless a path is explicitly granted, a command cannot use it." ([Understanding filesystem policies](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing#permission-levels)) |

GitHub Docs place this sandbox at "the lighter-weight end" of isolation: it "does not run your commands inside a separate virtual machine or container" ([About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#how-local-sandboxing-works)). Copilot CLI includes MXC, but neither `copilot --version` nor its help says which version of MXC ([L100-02](../../workshops/L100-02-copilot-local-sandbox/README.md#1-check-copilot-cli-and-the-host)).

<!-- figure:F06 -->
![Figure F06: Copilot decides the policy, and MXC enforces it with each OS's backend](../../assets/figures/en/copilot-and-mxc.svg)

<details>
<summary>Description of Figure F06</summary>

How Copilot and MXC share the work in GitHub Copilot's local sandboxing, as MXC in the middle and five frames on the left and right. The highlighted box in the middle is MXC, which powers Copilot's local sandboxing. It denies by default, so a command cannot use a path that is not granted, and it uses no separate VM or container: it is at the lighter-weight end of isolation. The first frame on the left is Copilot as the host app: Copilot CLI, the Copilot app or VS Code. Before each sandboxed process, it resolves the policy from the working directory, your settings, your organization's managed settings and its own grants, and /sandbox policy shows the effective policy. The second frame on the left is the workload that runs in the sandbox: a shell command and the programs it starts, file searches and, by default, also local MCP and LSP servers. The three frames on the right are, from top to bottom, the backends on Windows, macOS and Linux, and what Copilot CLI needs there. Windows uses ProcessContainer with BaseContainer, on Windows 11 25H2 with KB5124010 or later, or 26H1 with KB5124006 or later; GitHub Docs do not list 26H2. macOS uses Seatbelt on macOS 15 (Sequoia) or later; an older macOS is not blocked, but not tested. Linux uses Bubblewrap and needs bwrap 0.5.0 or later on PATH, plus slirp4netns and more for the default network; musl-based systems are not supported. A band at the bottom lists some of what the sandbox does not cover: Copilot's built-in file tools, remote MCP servers, environment variables you have not masked, and direct connections on Windows. Copilot cloud agent and cloud sessions do not use MXC.

</details>
<!-- /figure:F06 -->

### What each OS needs

| OS | Backend | What Copilot CLI needs |
|---|---|---|
| macOS | Seatbelt | macOS 15 (Sequoia) or later. Copilot does not block an older macOS, "but the backend is not tested there" ([About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#cross-platform-support)) |
| Linux | Bubblewrap | `bwrap` 0.5.0 or later on `PATH`. Because the default policy allows the network, also, among others, `slirp4netns`, util-linux 2.35 or later, `iptables` and `ip6tables` with their restore tools, access to `/dev/net/tun`, and unprivileged user and network namespaces. Alpine and other musl-based distributions are not supported (`copilot help sandbox`) |
| Windows | ProcessContainer with BaseContainer | Windows 11 version 25H2 with KB5124010 or later, or version 26H1 with KB5124006 or later ([Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing#prerequisites)). The page does not list 26H2. MXC itself needs build 26300.9550 or later on 26H2 ([05 Setup](05-setup.md#windows)), and [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.md#prerequisites) passed on build 26300.10191 |

On Windows, "A Windows build number alone does not establish sandbox capability: the BaseContainer OS contract must be enabled, and the host must report the capabilities your policy needs" (`copilot help sandbox`).

### When the host cannot sandbox

Like MXC, Copilot does not quietly weaken a policy: "If your host cannot support a requested feature, Copilot reports the requirement instead of running the command with weaker restrictions." ([About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#cross-platform-support)) On a host that cannot sandbox at all, what happens depends on who asked for the sandbox:

| Who asked for the sandbox | What Copilot CLI does on a host that cannot sandbox |
|---|---|
| Your saved setting, `sandbox.enabled: true` | Turns the sandbox off for the session, with a notice. Commands run without it, and the saved setting stays |
| `--sandbox`, or managed settings delivered to the device | Every sandboxed command, MCP or LSP server and extension fails |
| Managed settings that require the sandbox and set `failIfUnavailable: true` | Blocks model requests and tool execution for the session |
| A requirement delivered through GitHub (server-managed settings), without `failIfUnavailable` | Skips the requirement, so the session runs without the sandbox. If the policy also sets `forceRemoteSettingsRefresh` and the fresh fetch fails, the requirement cached from an earlier fetch stays in force, and sandboxed commands fail |

The table follows `copilot help sandbox` and [About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#if-your-host-does-not-support-local-sandboxing). In the Copilot app, a session that should be sandboxed can start on such a host, but its sandboxed commands fail. [L400-05](../../workshops/L400-05-copilot-managed-settings/README.md) shows these cases.

## What the sandbox allows by default

When you turn it on, Copilot CLI "seeds a sensible starting policy" (`copilot help sandbox`):

| Area | Default |
|---|---|
| Files | Read/write: the working directory and the temp directory. Read-only: the directories on `PATH` and those named by tool variables such as `JAVA_HOME`, the platform's system locations, Copilot's session and process logs, and your skill directories. "Your home directory is not granted as a whole" (`copilot help sandbox`). Package-manager caches and configuration files are granted too: "Most locations are read-only", and some, such as npm's cache, are writable ([Understanding filesystem policies](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing#package-manager-caches)) |
| Git | From a subdirectory of a repository, read access to the whole repository ([Understanding filesystem policies](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing#git-repositories)). `.git/config` and `.git/hooks` stay read-only, "because git outside the sandbox runs programs those files name" (`copilot help sandbox`) |
| Network | Outbound and local network connections are allowed (`copilot help sandbox`). VS Code: "Turning on sandboxing doesn't block outbound network access by default." ([Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_understand-the-sandbox-boundary)) |
| Credentials | `git` and `gh` authenticate through a local proxy that masks their tokens (`copilot help sandbox`) |
| Bypass | A command that the sandbox blocks can run outside it, with your approval (`copilot help sandbox`) |

These defaults keep everyday builds working. They are wider than a policy that you write for MXC yourself, where nothing is granted until you list it ([09 Policy cookbook](09-policy-cookbook.md)). GitHub Docs name two consequences: "Some granted configuration files contain registry credentials, and writable caches can be shared with commands you run outside the sandbox" ([Understanding filesystem policies](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing#package-manager-caches)), and "a sandboxed command can read files outside your current subdirectory, including anything sensitive stored elsewhere in the project" ([Understanding filesystem policies](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing#git-repositories)).

To see what a session grants, run `/sandbox policy`. `/sandbox policy npm install` shows what that one command would get, without running it ([Understanding filesystem policies](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing#checking-what-the-current-policy-allows)). To keep files such as `.env` out of reach, add denied paths, which accept globs such as `**/.env` and `*.pem` (`copilot help sandbox`).

GitHub Docs disagree about one default. Using local sandboxing says that "Outbound internet access and local network access are on by default" ([Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing#using-local-sandboxing-in-copilot-cli)), while the CLI configuration reference gives `false` as the default of `sandbox.userPolicy.network.allowLocalNetwork` ([CLI configuration reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference#user-settings-copilotsettingsjson)). A session in L100-02 reported local network access as on ([L100-02](../../workshops/L100-02-copilot-local-sandbox/README.md#5-read-what-copilot-recorded)).

## What the sandbox does not cover

- **Copilot's built-in file tools.** "the built-in file tools run inside Copilot itself, which is not sandboxed. This means the operating system sandbox cannot restrict what these tools do." They check the policy themselves, "on a best-effort basis" ([About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#enabling-local-sandboxing)).
- **Remote MCP servers.** "Remote MCP servers are never sandboxed." ([About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#configuring-local-sandboxing))
- **Your environment variables.** "the sandbox still inherits your shell environment apart from a fixed blocklist, so other credentials already present in your environment (for example `AWS_ACCESS_KEY_ID`) remain visible unless you configure them for masking" (`copilot help sandbox`). An MXC workload gets the environment that its host app passes ([08 Security model](08-security-model.md#the-environment)), and Copilot passes yours.
- **Direct connections on Windows.** Host rules and an upstream proxy work through a local proxy. "On Windows, the sandbox relies on programs honoring the proxy settings. As a result, these controls do not provide the same protection against direct connections as on macOS and Linux." ([About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#proxy-support)) [08 Security model](08-security-model.md#network-access-that-is-wider-than-it-looks) explains why a proxy needs direct traffic denied.
- **Local network access on Linux.** "On Linux, bubblewrap cannot control local network access independently for spawned processes, including shell commands and local MCP or LSP servers." ([About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#proxy-support))
- **Your account.** "Sandboxed processes still run under your account on the execution machine. Sandboxing isn't a virtual machine, a user-account boundary, or a replacement for endpoint security." ([Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_understand-the-sandbox-boundary))
- **Commands that you let out.** "An approved command bypass skips credential masking and the sandbox proxy. The command runs with its ordinary environment, which can contain real secret values." ([Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing#running-a-single-command-outside-the-sandbox))

[08 Security model](08-security-model.md#what-mxc-does-not-protect) explains these limits for every host app of MXC.

## Credentials

Copilot keeps tokens out of the sandbox with the same pattern as [L400-03](../../workshops/L400-03-credential-proxy/README.md): "Sandboxed tools receive placeholders, and a local proxy supplies the real credentials only to approved HTTPS destinations." ([About local sandboxing for GitHub Copilot](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#configuring-local-sandboxing))

- `auth.git` and `auth.gh` authenticate `git` and `gh` this way. `credentials.envVars` masks other variables, each with the hosts that may receive its value (`copilot help sandbox`).
- "Only HTTPS request headers are substituted." Plain HTTP, URLs and request bodies are not, and copies of a secret in files or in variables that you did not configure stay unprotected (`copilot help sandbox`).
- On Windows, sandboxed commands reach the local proxy through host loopback, so **Allow local network** must stay on. That setting "also permits private-network access, not just access to the credential proxy" ([Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing#using-local-sandboxing-in-copilot-cli)).
- Some tools trust only the system's certificates and need Copilot's proxy certificate authority installed. On Windows it goes into the machine's Local Machine Root store, so Windows asks for administrator approval, "and a machine root is trusted by every user on the device" (`copilot help sandbox`). [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.md#6-optional-explore-in-an-interactive-session) continues without installing it.

## Retries, bypasses and Learning Mode

When the sandbox blocks a command, Copilot can ask you to approve another attempt with broader access. You can approve it, keep the blocked result, or turn the sandbox off for the rest of the session if the policy permits bypass. Bypass requests "are enabled by default and can be turned off in your sandbox settings" ([Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing#running-a-single-command-outside-the-sandbox)), with the key `allowBypass` (`copilot help sandbox`).

On supported Windows hosts, "an approved retry can first relax file and process restrictions while keeping network restrictions in place". Its result is labeled `sandbox relaxed`. If the command is still blocked, Copilot CLI can then use the full bypass, and that result is labeled `sandbox bypassed` ([Configuring local sandbox settings](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/configuring-local-sandbox-settings#allowing-sandbox-bypass)).

An organization can choose what its Windows devices do with the managed key `sandbox.learningMode`, which "Controls access recording for sandboxed commands on Windows" ([Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxlearningmode)):

- `deny`, the default: "Enforces filesystem and process restrictions and records blocked access." ([Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxlearningmode))
- `allow`: "Records and allows filesystem and process access that would otherwise be blocked. Network restrictions remain in place. This mode does not provide normal filesystem and process protection." ([Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxlearningmode))

The `allow` value "is accepted only through native Windows device management, such as Intune or the Windows registry", and "It is ignored in `managed-settings.json`" ([Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxlearningmode)). "User settings and SDK hosts cannot set this key", and while `allow` applies, the status line shows `sandbox relaxed` ([CLI configuration reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference#supported-keys)). The same reference explains the purpose of `allow`: "This lets an administrator observe what a cohort's commands need before locking them down; it is not a containment mode." ([CLI configuration reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference#supported-keys))

The two values correspond to the two capture modes of MXC's Learning Mode, deny-and-record and allow-and-record ([L300-01](../../workshops/L300-01-learning-mode/README.md), [Architecture 11](architecture/11-learning-mode-internals.md#two-capabilities-two-modes)). MXC offers both on Windows and, with the development contract, on macOS through Seatbelt ([Architecture 08](architecture/08-macos-backend.md#learning-mode-on-seatbelt)), while Copilot's key applies to Windows only. GitHub Docs do not say how Copilot records the access or where the records go, and this guide did not test the key.

## Managed settings

An organization can require the sandbox and narrow it with the `sandbox` key of its managed settings. The key "Enforces minimum local sandbox restrictions" and imposes "restrictions rather than defaults" ([Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox)). Unlike most settings, the sources combine "in the most restrictive direction rather than one source overriding another: a required toggle stays on, denied paths from all sources add up, and the paths you are allowed to grant can only be narrowed" ([Understanding filesystem policies](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing#enterprise-managed-policies)).

The key needs Copilot CLI 1.0.93, VS Code 1.141.0 or the Copilot app 1.1.26 or later, and "Connections from older clients are blocked" ([Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#client-support-by-key)). In VS Code, the Claude and Codex harnesses "can't enforce Copilot's enterprise-managed sandbox settings" and are turned off when those settings apply, unless an administrator permits them ([Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_sandboxing-by-harness)).

[07 Enterprise governance](07-enterprise-governance.md) explains how to deliver managed settings and roll them out, and [L400-05](../../workshops/L400-05-copilot-managed-settings/README.md) applies them to a test device.

## Your own agent

An agent that you build with the Copilot SDK can put its commands in MXC in two ways:

| | The SDK's `permissions.sandbox` | A tool of your own that calls MXC |
|---|---|---|
| What runs in the sandbox | What the SDK's runtime starts: its shell, MCP servers, language servers and extensions ([types.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/types.ts#L4794-L4800)) | The commands that your tool runs |
| Who builds the policy | The runtime merges your policy "into the auto-discovered base policy" ([rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L50961-L51028)), which by default also grants the working directory, developer tools and their caches, and the temp folder | Your host, from nothing: every grant is in your code |
| Running a command outside the sandbox | Offered only if the host sets `allowBypass`, and the host then approves or denies each request. Unlike in Copilot CLI, it is off by default ([rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L50991-L50994)) | Up to your host |
| Status | Experimental: `SandboxConfig` is marked `@experimental` in Copilot SDK 2.0.16 ([rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L50961-L50962)) | MXC's stable contract `1.0.0` |
| In this guide | Not run | [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.md), in TypeScript, C# and Rust |

Either way, the host chooses the policy, not the model ([08 Security model](08-security-model.md#who-is-trusted)). L400-01 also shows what else a host needs: a person who approves requests for more access, and checks on what the agent actually did.

## What was verified

| Item | Value |
|---|---|
| Date | 2026-12-26 |
| Web pages | The quotes from GitHub Docs, the VS Code documentation and the GitHub Changelog were checked against the live pages on 2026-12-26 |
| Copilot CLI help | The quotes marked `copilot help sandbox` come from the help of Copilot CLI 1.0.129 |
| Copilot SDK | The `permissions.sandbox` lines were checked against the v2.0.16 tag of microsoft/copilot-sdk |
| Runs | None for this page. [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.md) ran Copilot CLI's sandbox on Windows and in WSL2, [L400-05](../../workshops/L400-05-copilot-managed-settings/README.md) ran it under managed settings, and [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.md) ran an agent built with Copilot SDK 2.0.16. Each lab gives its dates and versions |
| Not verified | The Copilot app and VS Code; macOS; credential masking and the proxy certificate authority; the relaxed retry and `sandbox.learningMode`; the SDK's `permissions.sandbox` |

## Summary

- Copilot's local sandboxing is MXC. Copilot builds the policy for each command, and MXC enforces it with Seatbelt, Bubblewrap or ProcessContainer.
- It is off by default. Turn it on for a session or save it, and check the result with `/sandbox policy`.
- Its default policy is wider than a policy that you write for MXC yourself: the working folder, developer tools and their caches, and the network.
- It does not cover Copilot's built-in file tools, remote MCP servers, environment variables that you do not mask, or direct connections on Windows.
- Organizations can require it and narrow it with managed settings, which combine in the most restrictive direction.
- In your own agent, run each tool call in MXC with a policy that your host chooses.

## Next steps

- Lab [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.md): Copilot CLI's sandbox allows a write in the working folder and denies the rest.
- [07 Enterprise governance](07-enterprise-governance.md): managed settings, Intune and the other enterprise controls.
- [08 Security model](08-security-model.md): what MXC protects and what it does not.
- Lab [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.md): contain the tools of your own agent with MXC.
