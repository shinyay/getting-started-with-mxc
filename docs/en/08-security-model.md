# Security model

English | [日本語](../ja/08-security-model.md)

> **Level:** L200–L400 · **Reading time:** about 20 minutes · **Based on:** MXC v1.3.0 (released 2026-12-19). This page brings together what the upstream documents, Microsoft Learn and this guide's labs say about security. It made no runs of its own: where it describes what a run showed, it links to the page that made the run, which gives the date and the PC.

MXC limits what a workload can do. This page explains whom MXC trusts, what separates a workload from your computer, what MXC does not protect, and which other defenses an app needs. If the words host app, workload, policy and backend are new to you, read [02 Core concepts](02-core-concepts.md) first.

If you think that you have found a vulnerability in MXC itself, do not open an issue. The upstream repository says "Please do not report security vulnerabilities through public GitHub issues", and points to [https://aka.ms/SECURITY.md](https://aka.ms/SECURITY.md) for how to report one ([SECURITY.md](https://github.com/microsoft/mxc/blob/v1.3.0/SECURITY.md?plain=1#L10-L14)).

## The threat model

This guide treats every workload as untrusted. The command may come from a model that followed a prompt injection, from a package or tool that was compromised, or from a plain mistake. Learn states what containment does and what it does not do: "Containment limits what a workload can do; it doesn't make generated instructions, outputs, or permitted actions trustworthy. Keep policy decisions in trusted host code and validate results before your app acts on them." ([Learn: Why use MXC](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/#why-use-mxc))

### Who is trusted

| Party | Trusted | Its part |
|---|---|---|
| Your host app | Yes | Chooses the policy, starts the workload through MXC, and decides what to do with the result |
| A person | Yes | Decides when the workload needs more than the policy gives |
| The OS and the backend | Yes | Enforce the policy |
| The model | No | Suggests commands and grants; does not decide them |
| The workload | No | Runs with what the policy grants, and nothing else |
| What the workload returns | No | Output, files and messages are data to check, not instructions to follow |

Learn puts the rule for agents in one sentence: "A coding agent can suggest a model or resource grant, but it must not choose or expand its own authority without trusted logic or human approval." ([Learn: Architecture layers](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture#architecture-layers)) Three rules follow, and the host in [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.md#goal) keeps all three:

- **The host chooses the policy.** The model asks for a command, and the host runs it under a policy of its own.
- **Deny by default.** "Start with deny-by-default permissions, add only the resources required for a specific task" ([Learn: MXC policy](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy)). An omitted section does not always mean that everything is denied. [02 Core concepts](02-core-concepts.md#deny-by-default-and-what-the-backend-provides) explains what a backend still provides, and [Where a request does less than it seems](#where-a-request-does-less-than-it-seems) lists the other surprises.
- **Act on what happened, not on what the workload says.** MXC's status lines share stderr with the workload's own output, so a workload can print a line that looks like one: "Treat stderr envelopes as diagnostics, not as an authenticated result; the exit code and a held `ScriptResponse` are authoritative" ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L896-L899)).

### What a workload might try

| The workload tries to | What limits it | Learn more |
|---|---|---|
| Read secrets in files | The file policy: grant only the folders that the task needs, and deny the secrets inside them | [L200-01](../../workshops/L200-01-filesystem-policy/README.md), [09 Policy cookbook](09-policy-cookbook.md#keep-secrets-out-of-a-writable-project) |
| Read secrets in its environment | `process.env`. On Windows, the default environment holds the variables saved for your user | [L400-03](../../workshops/L400-03-credential-proxy/README.md#4-read-the-output) |
| Send data out | The network policy, and a proxy that your host controls, with direct traffic denied | [L200-02](../../workshops/L200-02-network-policy/README.md), [09 Policy cookbook](09-policy-cookbook.md#send-all-traffic-through-your-proxy) |
| Change files outside its task | Read-only and denied paths, and write access to an output folder only | [L100-03](../../workshops/L100-03-sdk-quickstart/README.md) |
| Reach services on your PC or your network | The inbound, host-loopback and private-network settings | [L200-02](../../workshops/L200-02-network-policy/README.md) |
| Use your desktop: windows, the clipboard, synthetic input | The UI policy, on the backends that enforce it | [L200-03](../../workshops/L200-03-ui-policy/README.md) |
| Run forever or use up the machine | `process.timeout` | [Time and resources](#time-and-resources) |
| Break out of the container | The backend's boundary, and updates | [What separates the workload from your computer](#what-separates-the-workload-from-your-computer) |

## What separates the workload from your computer

A policy says what the workload may use. The backend enforces it, and the backend's boundary is what a workload would have to break to get more. The backends draw that boundary in different places ([03 Choosing a containment type](03-choosing-containment.md#where-each-backend-runs)):

| Backend | What isolates the workload | Kernel that the workload calls |
|---|---|---|
| ProcessContainer | A BaseContainer process environment | Your Windows kernel |
| IsolationSession | A separate Windows user in its own session | Your Windows kernel |
| Bubblewrap | Linux user namespaces | Your Linux kernel |
| LXC | An LXC container | Your Linux kernel |
| Seatbelt | The macOS kernel sandbox | Your macOS kernel |
| WSLc | A Linux container in a WSL virtual machine | The Linux kernel of that VM |
| Windows Sandbox\* | A disposable Windows VM, where "workload code runs in a separate Windows instance" ([Windows Sandbox guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L175)) | The kernel of that Windows instance |
| MicroVM (NVX)\* | A Linux guest on a Windows x64 host ([NVX guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L5-L6)) | The guest's Linux kernel |
| Hyperlight\* | A micro-VM that boots a unikernel ([Hyperlight guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L5-L8)) | The unikernel |

\* Experimental: these backends need the development contract `1.1.0-alpha` and explicit authorization ([Architecture 09](architecture/09-experimental-backends.md)).

On the first five backends, the workload's system calls reach the same kernel as your own programs, so a bug in that kernel can be a way out. The IsolationSession design says so about Win32k, the part of the Windows kernel that handles windows and graphics: "a Win32k kernel exploit escapes a session exactly as it escapes a job, and session isolation does nothing for it" ([state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L266-L269)). Two settings make that surface smaller. On ProcessContainer, `ui.disable`, which is on by default, "maps to the Win32k system-call disable mitigation" ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L679)). On Bubblewrap, a seccomp filter blocks some system calls, and the workload has no Linux capabilities ([Architecture 07](architecture/07-linux-backends.md#seccomp-and-capabilities)). The VM-based backends put a second kernel between the workload and yours. Of them, only WSLc is in the stable contract `1.0.0`.

### When a backend cannot do what you ask

A policy covers files, the network, the UI and the process: the command, its working folder, its environment and its timeout. What each backend can enforce differs ([03 Choosing a containment type](03-choosing-containment.md#what-each-backend-can-enforce), [Architecture 03](architecture/03-policy-model.md)). When a request asks for something that the backend cannot enforce, MXC usually refuses it before the workload starts. ProcessContainer, for example, does not fall back to a weaker method: since v1.1.0, it has no fallback to AppContainer, file brokering or changes to host permissions ([Architecture 04](architecture/04-processcontainer.md#no-fallback)). Some requests are accepted all the same and do less than they seem; [Where a request does less than it seems](#where-a-request-does-less-than-it-seems) lists them.

## What MXC does not protect

### What you grant

A grant is the workload's to use. The workload can read any file that it may read, print it, and send it to any destination that the network policy allows. In [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.md#6-weaken-one-layer-at-a-time), with the file policy weakened, the agent read a secret. The network policy stopped the send, but the secret reached the model all the same, because every tool result goes to the model. Only the file policy keeps a secret from the model.

Writes outlast the run. "Sandbox teardown doesn't generally undo writes to granted host directories or actions performed through permitted network services." ([Learn: Host responsibilities](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture#host-responsibilities)) Give write access only to a folder whose contents you check, or can throw away.

### The environment

The environment is also something that you give the workload:

- On Windows, a request without `env` gets "a clean default user profile block (never the `wxc-exec` process's own variables)" ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L98-L111)). Variables saved for your user, for example with `setx`, reach the workload; a variable that only the host program set does not ([L400-03](../../workshops/L400-03-credential-proxy/README.md#4-read-the-output)).
- On Linux, Bubblewrap starts the workload with `--clearenv`: "The host environment is never inherited" ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L427-L430)).

Learn's advice covers both: "keep secrets out of both the process environment and readable file paths", and "Don't assume that omitting the environment creates an empty one: backend defaults and SDK inheritance options differ." ([Learn: Bound execution](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy#bound-execution))

### Credentials that the workload holds

Once the workload holds a token, a list of allowed sites does not protect the token: the workload can send it to any site on the list, and a proxy that sees only a header cannot tell a leak from a request. [L400-03](../../workshops/L400-03-credential-proxy/README.md) keeps the token in the host and gives the workload a placeholder, which the proxy swaps for the token. The placeholder is as powerful as the token, at the API and for as long as the proxy runs, so give the token only the rights that the task needs ([L400-03](../../workshops/L400-03-credential-proxy/README.md#4-read-the-output)).

### Network access that is wider than it looks

- **Rules are numbers, not names.** No backend filters by host name. To allow host names, run a proxy that your host controls ([03 Choosing a containment type](03-choosing-containment.md#details-that-are-easy-to-miss)).
- **A proxy is only a suggestion until direct traffic is denied.** MXC gives the workload the proxy's address, and a client can ignore it. Learn: "a cooperative proxy configuration alone doesn't establish that restriction" ([Learn: Use a custom network proxy](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy#use-a-custom-network-proxy)). On ProcessContainer, "The containment boundary is the absence of direct internet capability" ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L29-L33)). On WSLc with bridged networking, "Nothing is enforced", and "To enforce the proxy, deny egress so the built-in proxy relays to it" ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L697-L700)).
- **Private-network access goes both ways on Windows.** ProcessContainer needs `ingress.default: "allow"` to reach private addresses, and the same setting lets clients on the private network connect to the workload ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L37-L48)).
- **A proxy without an identity weakens the checks on Windows.** A proxy that has no package or AppContainer identity needs `hostLoopback: "allow"`. Upstream calls this "the lowest-enforcement deployment option", "intended primarily for development and debugging", because "Windows cannot verify which host process owns that endpoint" ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L177-L182)). The proxies in this guide's labs are of this kind. A proxy in production should have an identity, named in `allowedProxyPeer` ([L200-02](../../workshops/L200-02-network-policy/README.md#part-6-your-own-allowlisting-proxy)).
- **Host loopback on macOS opens every port.** On Seatbelt, `hostLoopback: "allow"` "widens outbound to every port on this host", and an inbound grant "cannot be scoped by peer or address" ([Seatbelt guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L321-L331)).
- **A mapped WSLc port is shared.** A container port mapped to a `windowsPort` can be reached on Windows `127.0.0.1` from any session, by bridged sandboxes and by proxied ones with `hostLoopback: "allow"` ([WSLc state-aware guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L165-L173)).

### Your own account

MXC confines the workload that it starts, not the other programs that run as you. Your host app, your proxy, your request files and your lists of allowed sites run or sit under your account. The Windows Sandbox guide says this for that backend: "Same-user processes remain within the backend's trust boundary." ([Windows Sandbox guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L188)) Do not let the workload write anything that decides its next policy, such as a request file, a proxy's list of allowed sites or the host app's settings. Otherwise it can widen its own authority, which the rule for agents above forbids.

### Results and records

- **Output can carry instructions.** In [L400-02](../../workshops/L400-02-mcp-server-sandbox/README.md#5-without-mxc), a note hides an instruction for the model, and without MXC the MCP server did all three things that it asked for. Treat everything that a workload or a server sends as untrusted, its name included ([L400-02](../../workshops/L400-02-mcp-server-sandbox/README.md#what-you-learned)).
- **Logs and traces are sensitive.** MXC redacts environment values in its diagnostic output, but says "Treat the stream as sensitive regardless: it still reveals paths, capabilities, and policy shape" ([diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L325-L329), [Architecture 12](architecture/12-diagnostics-and-telemetry.md#--log-file)). A retained Learning Mode trace "can contain sensitive resource paths and identifiers" ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L605-L606), [Architecture 11](architecture/11-learning-mode-internals.md#the-etl-and-its-cleanup)).

### Time and resources

A policy limits time, not resources:

- `process.timeout` ends the run after the given number of milliseconds, and `0` means no timeout ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L54)).
- A WSLc request can set `cpuCount` and `memoryMb` ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L139)). *(From the source)* They size the WSL utility VM that runs the container ([container_steps.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/container_steps.rs#L72-L83)), and `memoryMb` is "a ceiling the host backs on demand" ([container_steps.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/container_steps.rs#L121-L124)). In a lifecycle session, every sandbox shares that VM, so the values cover the whole session, not each sandbox ([wsl-container-getting-started.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L474-L475)).

*(From the source)* This guide searched the v1.3.0 source for other limits on CPU, memory or the number of processes, and found none. ProcessContainer's job object sets only kill-on-close ([job_object.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/job_object.rs#L240-L241)), and the only `setrlimit` call raises the open-file limit of the WSLc gateway itself ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wslc_gateway/src/main.rs#L166-L177)). Until its timeout, a workload can use as much CPU and memory as the host gives it, and fill the folders that it may write. Learn: "Set a timeout for every agent action, tool call, or script that should finish within a known period." ([Learn: Bound execution](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy#bound-execution))

## Where a request does less than it seems

These requests run without an error, yet do less than a reader might expect:

| Request | What it does | Source |
|---|---|---|
| A `ui` section on Bubblewrap, LXC or Hyperlight | Nothing: these backends do not restrict the UI. On 2026-12-21, Bubblewrap and Hyperlight ran a request with the section just as they ran it without | [03 Choosing a containment type](03-choosing-containment.md#what-each-backend-can-enforce) |
| No `ui` section on IsolationSession | "An omitted `ui` is accepted, and applies no restriction." | [state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L271) |
| A proxy without denied direct traffic | Clients that ignore the proxy variables connect directly | [03 Choosing a containment type](03-choosing-containment.md#details-that-are-easy-to-miss) |
| `hostLoopback: "allow"` on Seatbelt | Opens every port on the host, not only the proxy's | [Seatbelt guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L321-L325) |
| A relative policy path on Bubblewrap | Taken from the folder where the executor runs, not refused | [10 Troubleshooting](10-troubleshooting.md#when-mxc-refuses-the-request) |
| A `cwd` on ProcessContainer that does not exist, is relative or holds a variable | The command starts in `C:\WINDOWS\System32` instead of failing (2026-12-22) | [Architecture 03](architecture/03-policy-model.md#process-settings-that-affect-containment) |
| A `cwd` that the policy does not grant | Grants nothing: "Setting a working directory doesn't grant access to that directory." | [Learn: Scope file access](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy#scope-file-access) |
| `deniedPaths` on Windows Sandbox | Honored "only as a best-effort provision-time rejection (a `.wsb` mapped share cannot express a Deny ACE), not as a hardened security boundary" | [container-lifecycle.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L1756-L1758) |
| Learning Mode in `allow` mode, including `wxc-exec --audit` | Turns off deny-by-default for the whole run, with a security warning. "Don't expose allow-and-record Learning Mode as an agent-callable production tool." | [Learn: Learning Mode](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/learning-mode#allow-and-record-evaluate-existing-workloads-before-you-create-a-policy), [Architecture 11](architecture/11-learning-mode-internals.md#two-capabilities-two-modes) |

## Defense in depth

No single layer is enough. Microsoft's blog of 2026-11-17 says that MXC "should be treated as a key layer in a defense-in-depth architecture" ([Enterprise Deployment of Governed Agents on Windows](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)). The labs show why: they weaken one layer at a time and show which other layer still holds.

<!-- figure:F08 -->
![Figure F08: No single layer is enough; when one is weakened, another still holds](../../assets/figures/en/defense-in-depth.svg)

<details>
<summary>Description of Figure F08</summary>

Five layers stacked from top to bottom show that no single layer is enough, and that when one is weakened, another still holds. The ten rows of the table in "Defense in depth" in this guide's doc 08 are grouped here into five layers, running from the organization's limits down to the checks around each request. Each layer has its name on the left, what it adds in the middle, and the labs and pages that show it on the right. The first layer is the organization (administrators), which adds limits that users cannot widen: Copilot's managed settings, and Intune's MXC policy, in private preview, as the ceiling for access. Shown in L400-05 and 07 Enterprise governance. The second is the host app (the trusted side), which adds a policy that denies by default, based on a recorded run and proven by tests of what must fail. Shown in L400-01, 09, L300-01, 03 and L300-05. The third is the sandbox (MXC and the backend), in which tool servers run too: an MCP server that follows a hidden instruction can do only what is granted. Shown in L400-02. The fourth is the exits (network and credentials): the host's proxy is the only way out, which adds host names, a log and a decision per request, and the workload gets a placeholder. Shown in L200-02, 09 and L400-03. The fifth is people and checks around each request: a person approves more access, and the host checks the results. Requests go to a person, not the model, and output is untrusted. Shown in L400-01 and L400-02. A band at the bottom, the table's last row, says that updates are a layer too: fixes arrive in new MXC releases.

</details>
<!-- /figure:F08 -->

| Layer | What it adds | Shown in |
|---|---|---|
| A policy that the host chooses, denying by default | The workload gets only what the task needs | [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.md#goal), [09 Policy cookbook](09-policy-cookbook.md) |
| A recorded run | Learning Mode shows what the workload tried, so that the policy can grant less | [L300-01](../../workshops/L300-01-learning-mode/README.md) |
| Negative tests | They show that the restrictions hold on each host, not only that MXC accepted the request | [03 Choosing a containment type](03-choosing-containment.md#check-at-run-time-then-test-both-sides), [L300-05](../../workshops/L300-05-policy-tests/README.md) |
| A person's approval | Requests for more access go to a person, not to the model | [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.md#5-let-the-person-approve) |
| A proxy that the host controls, as the only way out | Host names, a log, and a decision for each request | [L200-02](../../workshops/L200-02-network-policy/README.md#part-6-your-own-allowlisting-proxy), [09 Policy cookbook](09-policy-cookbook.md#send-all-traffic-through-your-proxy) |
| Credentials kept in the host | The workload holds a placeholder that works only through the proxy | [L400-03](../../workshops/L400-03-credential-proxy/README.md) |
| Tool servers in the sandbox | An MCP server that follows a hidden instruction can do only what the policy grants | [L400-02](../../workshops/L400-02-mcp-server-sandbox/README.md) |
| Checks on what happened | The host checks the files and the results, and treats output as untrusted | [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.md#7-how-the-host-checks), [L400-02](../../workshops/L400-02-mcp-server-sandbox/README.md#6-how-the-host-checks) |
| Managed settings | An administrator sets limits that users cannot widen | [L400-05](../../workshops/L400-05-copilot-managed-settings/README.md), [07 Enterprise governance](07-enterprise-governance.md) |
| Updates | Fixes arrive in new releases | [MXC releases](https://github.com/microsoft/mxc/releases) |

The same blog adds two rules. About recorded runs: "Treat the collected data as policy evidence, not as auto-approval." About Intune: "Treat Intune MXC policy as the enterprise ceiling for access" ([Enterprise Deployment of Governed Agents on Windows](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)). Learn says that "Intune configuration of MXC policies is in private preview, and support varies by agent and scenario" ([Learn: Get started with MXC](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/#get-started-with-mxc)). For GitHub Copilot, the `sandbox` managed setting is "composed in the most restrictive direction across different delivery methods" ([GitHub Docs: Precedence of deployment methods](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#precedence-of-deployment-methods)). [13 Releases and migration](13-releases-and-migration.md#what-changed-in-each-release) lists the changes in each release.

## What was verified

| Item | Value |
|---|---|
| Date | 2026-12-26 |
| Upstream | Every quote from the upstream repository was checked against the v1.3.0 tag |
| Web pages | The quotes from Microsoft Learn (the overview, Architecture, Policy and Learning Mode pages), GitHub Docs and the Windows Developer Blog were checked against the live pages on 2026-12-26 |
| From the source | The search for resource limits: every file under `src` in v1.3.0, for Windows job-object limits, `setrlimit`, `ulimit` and cgroup settings |
| Runs | None for this page. Each run that it describes links to the page that made it, which gives the date and the PC |
| Not verified | Attacks on a boundary: this guide did not try to break out of any container. macOS. The experimental backends beyond their labs |

## Summary

- MXC trusts your host app, a person and the OS. It does not trust the model, the workload or what the workload returns.
- On ProcessContainer, IsolationSession, Bubblewrap, LXC and Seatbelt, the workload calls your own kernel. The VM-based backends add a kernel, and of them only WSLc is in the stable contract.
- A policy limits what the workload may use, not what it does with it: granted files, writes, credentials and allowed destinations are the workload's to use.
- A proxy is the only way out only when direct traffic is denied.
- Only time is limited, and on WSLc also CPU and memory: set a timeout for every run.
- Build layers: deny by default, record, test, ask a person, use a proxy, keep credentials in the host, and check the results.

## Next steps

- [09 Policy cookbook](09-policy-cookbook.md): policies for common tasks, each run on Windows and Linux.
- Lab [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.md): an agent's tools in MXC, with one layer weakened at a time.
- Lab [L400-03](../../workshops/L400-03-credential-proxy/README.md): keep credentials out of the sandbox.
- [07 Enterprise governance](07-enterprise-governance.md): managed settings, Intune and the other enterprise controls.
