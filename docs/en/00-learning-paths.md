# Learning paths

English | [日本語](../ja/00-learning-paths.md)

> **Level:** all levels · **Reading time:** about 10 minutes · **Based on:** MXC v1.3.0 (released 2026-12-19)

This guide has documents and hands-on labs at four levels, from L100 for readers who have never heard of MXC to L400 for experts and contributors. This page shows where to start and what to read or do next, first by level and then by role.

The guide is published in stages. Items without a link are planned and will be added in later updates.

## Levels

| Level | After this level, you can | Documents | Labs |
|---|---|---|---|
| L100 Basics | Explain what MXC is and when to use it, set it up, and run a contained command with an executor, with GitHub Copilot or with an SDK | [01 What is MXC](01-what-is-mxc.md), [02 Core concepts](02-core-concepts.md), [03 Choosing a containment type](03-choosing-containment.md), [04 Comparison](04-comparison.md), [05 Setup](05-setup.md) | [L100-01](../../workshops/L100-01-run-with-wxc-exec/README.md), [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.md), [L100-03](../../workshops/L100-03-sdk-quickstart/README.md) |
| L200 Practitioner | Write filesystem, network and UI policies, choose how to run a workload, and check a host before you run anything | [09 Policy cookbook](09-policy-cookbook.md), [10 Troubleshooting](10-troubleshooting.md) | L200-01 to L200-05 |
| L300 Advanced | Find the least privilege a workload needs with Learning Mode, keep a container's state between calls, use WSLc and the Linux backends, and test one policy on every OS | [08 Security model](08-security-model.md), [Architecture 01 to 13](architecture/01-overview-and-layers.md) | L300-01 to L300-05 |
| L400 Expert | Contain the tools of AI agents and MCP servers, keep credentials out of the sandbox, use the development contract and experimental backends, manage MXC in an organization, and work with the source code | [06 GitHub Copilot and MXC](06-github-copilot-and-mxc.md), [07 Enterprise governance](07-enterprise-governance.md), [13 Releases and migration](13-releases-and-migration.md), [14 Roadmap and future](14-roadmap-and-future.md) | L400-01 to L400-08 |

The [lab catalog](../../workshops/README.md) lists every lab with its environment and status.

What you need before each level:

- **L100:** nothing. The setup page explains what to install.
- **L200:** you can read and run small programs in TypeScript, C# or Rust. Every SDK lab does the same thing in all three languages, so pick the one you know.
- **L300:** you are comfortable with the command line on Windows and on Linux. Some labs need a specific host, such as a Windows build with IsolationSession or WSL 3.0.5 or later.
- **L400:** you have built apps, agents or CI pipelines, or you manage devices in an organization.

<!-- figure:F00 -->
![Figure F00: Four levels lead from a first contained command to agents and source code](../../assets/figures/en/learning-paths.svg)

<details>
<summary>Description of Figure F00</summary>

The four levels of this guide as stairs that rise from left to right. Each level has its labs, and every SDK lab does the same thing in TypeScript, C# and Rust. L100, Basics, is about running contained commands, with the labs L100-01 Run with wxc-exec, L100-02 GitHub Copilot local sandboxing and L100-03 SDK quickstart. L200, Practitioner, is about writing policies: L200-01 to 03 on files, network and UI, L200-04 on ways to run and L200-05 on checks before you run. L300, Advanced, is about least privilege and backend differences: L300-01 Learning Mode, L300-02 and 03 on keeping state and WSLc, L300-04 on the Linux backends and L300-05 on one policy for every OS. The last step, L400, Expert, is the goal and has a highlighted header: agents, organizations and internals, with L400-01 to 03 on agents, MCP and secrets, L400-04 and 06 on the development API and the source, L400-05 for IT administrators and L400-07 and 08 on the experimental backends. An arrow above the stairs says that each level builds on the one before and that you can skip what you already know. A band under the stairs that widens to the right lists the documents to read alongside each level: 01 to 05 for L100, 09 and 10 for L200, 08 and the architecture series for L300, and 06, 07, 13 and 14 for L400. A band at the bottom says to test both sides at every level: what is granted works, and what is denied fails for the right reason.

</details>
<!-- /figure:F00 -->

## The whole map

Each arrow points to a good next step. You do not have to follow every arrow, and you can skip what you already know.

```mermaid
flowchart LR
    subgraph L100["L100 Basics"]
        D01["01 What is MXC"] --> D02["02 Core concepts"]
        D02 --> D03["03 Choosing a containment type"]
        D02 --> D05["05 Setup"]
        D03 --> D04["04 Comparison"]
        D05 --> L10001["L100-01<br/>wxc-exec"]
        D05 --> L10002["L100-02<br/>GitHub Copilot"]
        D05 --> L10003["L100-03<br/>SDK quickstart"]
    end
    subgraph L200["L200 Practitioner"]
        L20001["L200-01 Filesystem"]
        L20002["L200-02 Network"]
        L20003["L200-03 UI"]
        L20004["L200-04 Ways to run"]
        L20005["L200-05 Before you run"]
    end
    subgraph L300["L300 Advanced"]
        L30001["L300-01 Learning Mode"]
        L30002["L300-02 IsolationSession"]
        L30003["L300-03 WSLc"]
        L30004["L300-04 Linux backends"]
        L30005["L300-05 One policy, every OS"]
    end
    subgraph L400["L400 Expert"]
        L40001["L400-01 AI agent tools"]
        L40002["L400-02 MCP server"]
        L40003["L400-03 Credentials"]
        L40004["L400-04 Dev JSON API"]
        L40005["L400-05 IT administrators"]
        L40006["L400-06 Source code"]
        L40007["L400-07 Windows Sandbox"]
        L40008["L400-08 MicroVM and Hyperlight"]
    end
    L10001 --> L20001
    L10003 --> L20001
    L10003 --> L20004
    L20001 --> L20002 --> L20003
    L20004 --> L20005
    L20002 --> L30001
    L20004 --> L30002
    L20004 --> L30003
    L20005 --> L30004 --> L30005
    L30002 --> L40001
    L30003 --> L40001
    L30005 --> L40001
    L40001 --> L40002 --> L40003
    L30001 --> L40005
    L30005 --> L40006
    L40006 --> L40004
    L40004 --> L40007
    L40004 --> L40008
```

## Paths by role

The [README](../../README.md#%EF%B8%8F-learning-paths) has a short version of this table.

| You are | Start with | Then | Go deeper with |
|---|---|---|---|
| New to MXC | [01 What is MXC](01-what-is-mxc.md) → [02 Core concepts](02-core-concepts.md) → [05 Setup](05-setup.md) → [L100-01](../../workshops/L100-01-run-with-wxc-exec/README.md) | [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.md), [L100-03](../../workshops/L100-03-sdk-quickstart/README.md) | [03 Choosing a containment type](03-choosing-containment.md), [04 Comparison](04-comparison.md) |
| A GitHub Copilot user | [01 What is MXC](01-what-is-mxc.md) → [06 GitHub Copilot and MXC](06-github-copilot-and-mxc.md) → [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.md) | [08 Security model](08-security-model.md) | [09 Policy cookbook](09-policy-cookbook.md) |
| An app developer | [02 Core concepts](02-core-concepts.md) → [05 Setup](05-setup.md) → [L100-03](../../workshops/L100-03-sdk-quickstart/README.md) | [L200-01](../../workshops/L200-01-filesystem-policy/README.md), [L200-02](../../workshops/L200-02-network-policy/README.md), [L200-04](../../workshops/L200-04-ways-to-run/README.md), [L200-05](../../workshops/L200-05-pre-run-checks/README.md) | [03 Choosing a containment type](03-choosing-containment.md), [09 Policy cookbook](09-policy-cookbook.md) |
| An AI agent developer | [L100-03](../../workshops/L100-03-sdk-quickstart/README.md) → [L200-04](../../workshops/L200-04-ways-to-run/README.md) | [L300-02](../../workshops/L300-02-isolation-session/README.md), [L300-03](../../workshops/L300-03-wslc/README.md) | [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.md), [L400-02](../../workshops/L400-02-mcp-server-sandbox/README.md), [L400-03](../../workshops/L400-03-credential-proxy/README.md) |
| A security engineer | [08 Security model](08-security-model.md) → [L200-02](../../workshops/L200-02-network-policy/README.md), [L200-03](../../workshops/L200-03-ui-policy/README.md) | [L300-01](../../workshops/L300-01-learning-mode/README.md) | [L400-03](../../workshops/L400-03-credential-proxy/README.md), [Architecture 03 Policy model](architecture/03-policy-model.md) |
| A platform or CI engineer | [03 Choosing a containment type](03-choosing-containment.md) → [05 Setup](05-setup.md) → [L300-04](../../workshops/L300-04-linux-backends/README.md) | [L300-05](../../workshops/L300-05-policy-tests/README.md) | [L400-06](../../workshops/L400-06-build-from-source/README.md) |
| An IT administrator | [01 What is MXC](01-what-is-mxc.md) → [07 Enterprise governance](07-enterprise-governance.md) → [L400-05](../../workshops/L400-05-copilot-managed-settings/README.md) | [08 Security model](08-security-model.md) | [14 Roadmap and future](14-roadmap-and-future.md) |
| An expert or contributor | [Architecture 01 to 13](architecture/01-overview-and-layers.md) | [L400-04](../../workshops/L400-04-dev-json-api/README.md), [L400-06](../../workshops/L400-06-build-from-source/README.md) | [L400-07](../../workshops/L400-07-windows-sandbox/README.md), [L400-08](../../workshops/L400-08-microvm-hyperlight/README.md) |

### New to MXC

Read [01 What is MXC](01-what-is-mxc.md) and [02 Core concepts](02-core-concepts.md) to learn the words that the rest of the guide uses: host, workload, policy, backend and deny by default. Then prepare a computer with [05 Setup](05-setup.md) and run your first requests in [L100-01](../../workshops/L100-01-run-with-wxc-exec/README.md). You do not need to write code until [L100-03](../../workshops/L100-03-sdk-quickstart/README.md).

### A GitHub Copilot user

Local sandboxing in GitHub Copilot CLI, the GitHub Copilot app and VS Code sessions that use Agent Host is powered by MXC ([GitHub Changelog, 2026-10-07](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/)). [06 GitHub Copilot and MXC](06-github-copilot-and-mxc.md) explains how Copilot uses MXC, and [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.md) shows what the sandbox allows and denies, without any MXC code. [08 Security model](08-security-model.md) then explains what the sandbox protects and what it does not.

### An app developer

Learn how a request is built in [02 Core concepts](02-core-concepts.md), install the SDK for your language with [05 Setup](05-setup.md), and run the quickstart in [L100-03](../../workshops/L100-03-sdk-quickstart/README.md). The L200 labs then cover each part of a policy and each way to run a workload. Before you ship, use [L200-05](../../workshops/L200-05-pre-run-checks/README.md) to check the host at run time.

### An AI agent developer

An agent runs commands that a model chooses, so the host app must decide the policy, run each command in a container and check the result. [L200-04](../../workshops/L200-04-ways-to-run/README.md) covers the ways to run a workload, including streaming and terminals. [L300-02](../../workshops/L300-02-isolation-session/README.md) and [L300-03](../../workshops/L300-03-wslc/README.md) keep a container between calls. [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.md) to L400-03 apply all of this to the tools of an agent built with the Microsoft Copilot SDK (formerly GitHub Copilot SDK), to an MCP server ([L400-02](../../workshops/L400-02-mcp-server-sandbox/README.md)) and to credentials ([L400-03](../../workshops/L400-03-credential-proxy/README.md)).

### A security engineer

Start with what MXC protects and what it does not, in [08 Security model](08-security-model.md), then test the boundaries yourself: network policy in [L200-02](../../workshops/L200-02-network-policy/README.md) and UI policy in [L200-03](../../workshops/L200-03-ui-policy/README.md). [L300-01](../../workshops/L300-01-learning-mode/README.md) uses Learning Mode to find the least privilege a workload needs, and [L400-03](../../workshops/L400-03-credential-proxy/README.md) keeps secrets out of the sandbox.

### A platform or CI engineer

[03 Choosing a containment type](03-choosing-containment.md) explains which backend each OS uses and what each backend can enforce. [L300-04](../../workshops/L300-04-linux-backends/README.md) covers Bubblewrap and LXC on Linux, [L300-05](../../workshops/L300-05-policy-tests/README.md) runs the same negative tests on every OS in a CI matrix, and [L400-06](../../workshops/L400-06-build-from-source/README.md) builds MXC from source.

### An IT administrator

[07 Enterprise governance](07-enterprise-governance.md) covers Intune, Copilot managed settings and a staged rollout. [L400-05](../../workshops/L400-05-copilot-managed-settings/README.md) applies Copilot managed settings to a test device. [14 Roadmap and future](14-roadmap-and-future.md#organization-wide-management) lists what Microsoft and GitHub have said about future work, each with its date.

### An expert or contributor

The [architecture documents](architecture/01-overview-and-layers.md) follow a request from JSON to a backend and describe each backend in detail. [L400-04](../../workshops/L400-04-dev-json-api/README.md) uses the development contract and experimental features, [L400-06](../../workshops/L400-06-build-from-source/README.md) traces the internals in the source code, and [L400-07](../../workshops/L400-07-windows-sandbox/README.md) and [L400-08](../../workshops/L400-08-microvm-hyperlight/README.md) try the experimental backends where the host supports them.

## Which labs run where

The labs run on Windows 11 and on Linux. Each lab states the host it needs, and the [README](../../README.md#hands-on-labs) lists all labs with their environments. This guide describes macOS and the experimental backends but has no macOS labs.

## Next steps

- [01 What is MXC](01-what-is-mxc.md), if you are new to MXC
- [05 Setup](05-setup.md), if you already know what MXC is and want to try it
