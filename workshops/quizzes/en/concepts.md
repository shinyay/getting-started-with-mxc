# Knowledge check: concepts

English | [日本語](../ja/concepts.md)

> **For:** everyone who has read [01](../../../docs/en/01-what-is-mxc.md), [02](../../../docs/en/02-core-concepts.md), [03](../../../docs/en/03-choosing-containment.md) and [08](../../../docs/en/08-security-model.md) · **Questions:** 10 · **Based on:** MXC v1.3.0 (released 2026-12-19)

Choose one answer for each question, then open **Answer** to check it. Each answer links to the page that explains it. [All knowledge checks](README.md)

## Q1. Who decides what a workload may access?

- **A.** The workload, which declares what it needs
- **B.** MXC, which picks a safe policy for each command
- **C.** The host: the trusted app that starts the workload through MXC
- **D.** The AI model, when the command comes from an agent

<details>
<summary>Answer</summary>

**C.** Policy decisions belong to the host. A tool, a script or an AI-generated command can report what it needs, but it should not choose its own containment or widen its own access. The backend then enforces the host's policy ([02 Core concepts](../../../docs/en/02-core-concepts.md#host-and-workload), [08 Security model](../../../docs/en/08-security-model.md#who-is-trusted)).

</details>

## Q2. A request has no `network` section. What can the workload reach?

- **A.** Everything, because the request restricts nothing
- **B.** DNS only, so that it can resolve names
- **C.** The host's loopback only
- **D.** Nothing: outbound traffic, inbound traffic and host loopback are all denied

<details>
<summary>Answer</summary>

**D.** MXC denies by default. If you omit the network policy, outbound traffic, inbound traffic and host loopback are all denied ([01 What is MXC?](../../../docs/en/01-what-is-mxc.md#deny-by-default)). [L200-02](../../L200-02-network-policy/README.md#what-you-learned) shows it: no names, no addresses, no host loopback.

</details>

## Q3. Which backends does the `process` intent select?

- **A.** ProcessContainer on Windows, Bubblewrap on Linux and Seatbelt on macOS
- **B.** IsolationSession on Windows, LXC on Linux and Seatbelt on macOS
- **C.** WSLc on Windows and Bubblewrap on Linux; nothing on macOS
- **D.** Windows Sandbox on Windows and LXC on Linux; nothing on macOS

<details>
<summary>Answer</summary>

**A.** `process` is an abstract intent, which MXC resolves for the host. No intent resolves to LXC, and the `vm` intent, in the development contract, resolves to Windows Sandbox ([02 Core concepts](../../../docs/en/02-core-concepts.md#containment-intents-and-backends)).

</details>

## Q4. What does a run on an experimental backend, such as MicroVM, need in MXC v1.3.0?

- **A.** Only the backend's name in `containment`
- **B.** The contract `1.1.0-alpha`, plus `--experimental` or the experimental option of the V1.Dev JSON APIs
- **C.** A typed V1 SDK call that names the backend
- **D.** `"experimental": true` in the request JSON

<details>
<summary>Answer</summary>

**B.** It needs two separate things: a request in the development contract, because the stable contract cannot select these backends, and explicit authorization when you call MXC. The typed V1 operations never authorize experimental backends, and without authorization MXC refuses the request with `backend_unavailable` ([02 Core concepts](../../../docs/en/02-core-concepts.md#experimental-backends-and-authorization)). Written into the JSON, the opt-in is an unknown field ([L400-04](../../L400-04-dev-json-api/README.md#what-you-learned)).

</details>

## Q5. You add a field `"comment"` to a request. What does MXC do?

- **A.** It refuses the request, because unknown fields are rejected
- **B.** It ignores the field and runs the request
- **C.** It runs the request and prints a warning
- **D.** It passes the field to the backend, which decides

<details>
<summary>Answer</summary>

**A.** The request is a closed object. Besides the contract's fields, only `$schema`, for editor validation, and `_comment` are allowed ([02 Core concepts](../../../docs/en/02-core-concepts.md#contract-versions)).

</details>

## Q6. A request sets the working directory (`cwd`) to a folder that no list grants. What can the command do in that folder?

- **A.** Read and write, because the working directory is granted read-write
- **B.** Read, because the working directory is granted read-only
- **C.** Only what a list grants, because setting the working directory grants nothing
- **D.** List its files, but not read them

<details>
<summary>Answer</summary>

**C.** The working directory is not a grant. Add the folder to a filesystem list as well ([02 Core concepts](../../../docs/en/02-core-concepts.md#deny-by-default-and-what-the-backend-provides), [08 Security model](../../../docs/en/08-security-model.md#where-a-request-does-less-than-it-seems)).

</details>

## Q7. IsolationSession gives each container its own Windows account and session. What follows for its policy?

- **A.** It enforces file, network and UI policy more strictly than ProcessContainer
- **B.** It enforces the same policy as ProcessContainer, and adds the account boundary
- **C.** It needs no policy, because the new account can access nothing
- **D.** It rejects file and UI policy, and requires the network to be allowed

<details>
<summary>Answer</summary>

**D.** A stronger boundary does not mean more control. IsolationSession isolates a separate user and session, but it rejects filesystem and UI policy and requires unrestricted networking ([02 Core concepts](../../../docs/en/02-core-concepts.md#containment-intents-and-backends), [03 Choosing a containment type](../../../docs/en/03-choosing-containment.md#what-each-backend-can-enforce)). Its commands read what a standard local user can read ([L300-02](../../L300-02-isolation-session/README.md#what-you-learned)).

</details>

## Q8. Which parties does this guide's threat model treat as untrusted?

- **A.** The host app, which chooses the policy
- **B.** The OS and the backend, which enforce the policy
- **C.** The person who decides when the workload needs more
- **D.** The model, the workload and what the workload returns

<details>
<summary>Answer</summary>

**D.** The model suggests commands and grants but does not decide them, the workload runs with what the policy grants, and its output, files and messages are data to check, not instructions to follow ([08 Security model](../../../docs/en/08-security-model.md#who-is-trusted)).

</details>

## Q9. Apart from access, what can a ProcessContainer or Bubblewrap policy limit?

- **A.** How long the workload runs, with `process.timeout`
- **B.** The memory that the workload uses
- **C.** The workload's share of the CPU
- **D.** The disk space that the workload can fill

<details>
<summary>Answer</summary>

**A.** A policy limits time, not resources. Until its timeout, a workload can use as much CPU and memory as the host gives it, and fill the folders that it may write. A WSLc request can also set `cpuCount` and `memoryMb`, which size the WSL utility VM, not each sandbox ([08 Security model](../../../docs/en/08-security-model.md#time-and-resources)).

</details>

## Q10. A request allows outbound traffic and names a proxy in `runtimeConfig.networkProxy`. What does the proxy enforce?

- **A.** Everything, because MXC sends all traffic through it
- **B.** Nothing by itself, because a client that ignores the proxy variables connects directly
- **C.** Only HTTPS traffic
- **D.** Only traffic to host names

<details>
<summary>Answer</summary>

**B.** A proxy is cooperative unless direct outbound traffic is denied. Deny direct traffic to make the proxy the only way out ([03 Choosing a containment type](../../../docs/en/03-choosing-containment.md#details-that-are-easy-to-miss), [08 Security model](../../../docs/en/08-security-model.md#network-access-that-is-wider-than-it-looks)).

</details>
