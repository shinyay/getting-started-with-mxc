# Facilitator guide

English | [日本語](facilitator-guide.ja.md)

> **For:** people who run the labs of this guide for a group · **Reading time:** about 25 minutes · **Based on:** MXC v1.3.0 (released 2026-12-19), and the labs' verification records of 2026-12-23 to 2026-12-27

This page helps you run the [hands-on labs](README.md) as a workshop: choose the labs for your group, prepare the PCs, run the session, and close it with the [knowledge checks](quizzes/en/README.md). Each lab's README has the steps, with the output of a real run. This page adds what a facilitator needs around them. The [workshop slides](../slides/README.md) follow this page, and their speaker notes point to its sections. The slides are based on the verification records of 2026-12-23 to 2026-12-26.

The formats and times on this page have not been tried with a group. They come from the [learning paths](../docs/en/00-learning-paths.md) and from the labs' READMEs, whose verification records say where each time was measured. Do a dry run before you rely on them.

## Choose a format

### Formats by role

Each format follows one of the [paths by role](../docs/en/00-learning-paths.md#paths-by-role). Ask the participants to read the documents in the second column before the workshop, so that the time together goes to the labs.

| Format | Read before | Labs, in this order | Lab time |
|---|---|---|---|
| First look, for everyone new to MXC | [01](../docs/en/01-what-is-mxc.md), [02](../docs/en/02-core-concepts.md), [05](../docs/en/05-setup.md) | [L100-01](L100-01-run-with-wxc-exec/README.md) on Windows, then [L100-02](L100-02-copilot-local-sandbox/README.md) or [L100-03](L100-03-sdk-quickstart/README.md) | 60 to 75 minutes |
| GitHub Copilot users | [01](../docs/en/01-what-is-mxc.md), [06](../docs/en/06-github-copilot-and-mxc.md) | [L100-02](L100-02-copilot-local-sandbox/README.md), then a discussion of [08](../docs/en/08-security-model.md) | 30 minutes |
| App developers | [02](../docs/en/02-core-concepts.md), [05](../docs/en/05-setup.md) | [L100-03](L100-03-sdk-quickstart/README.md), [L200-01](L200-01-filesystem-policy/README.md), [L200-02](L200-02-network-policy/README.md), [L200-04](L200-04-ways-to-run/README.md), [L200-05](L200-05-pre-run-checks/README.md) | 250 minutes |
| AI agent developers | [02](../docs/en/02-core-concepts.md), [05](../docs/en/05-setup.md) | [L100-03](L100-03-sdk-quickstart/README.md), [L200-04](L200-04-ways-to-run/README.md), [L300-02](L300-02-isolation-session/README.md), [L300-03](L300-03-wslc/README.md), [L400-01](L400-01-agent-tool-sandbox/README.md), [L400-02](L400-02-mcp-server-sandbox/README.md), [L400-03](L400-03-credential-proxy/README.md) | 325 minutes |
| Security engineers | [08](../docs/en/08-security-model.md) | [L200-02](L200-02-network-policy/README.md), [L200-03](L200-03-ui-policy/README.md), [L300-01](L300-01-learning-mode/README.md), [L400-03](L400-03-credential-proxy/README.md) | 205 minutes |
| Platform and CI engineers | [03](../docs/en/03-choosing-containment.md), [05](../docs/en/05-setup.md) | [L300-04](L300-04-linux-backends/README.md), [L300-05](L300-05-policy-tests/README.md), [L400-06](L400-06-build-from-source/README.md) | 180 minutes |
| IT administrators | [01](../docs/en/01-what-is-mxc.md), [07](../docs/en/07-enterprise-governance.md) | [L400-05](L400-05-copilot-managed-settings/README.md), then a discussion of [08](../docs/en/08-security-model.md) and [14](../docs/en/14-roadmap-and-future.md) | 45 minutes |
| Experts and contributors | [Architecture 01 to 13](../docs/en/architecture/01-overview-and-layers.md) | [L400-04](L400-04-dev-json-api/README.md), [L400-06](L400-06-build-from-source/README.md), [L400-07](L400-07-windows-sandbox/README.md), [L400-08](L400-08-microvm-hyperlight/README.md) | 240 minutes |

The lab time adds up the times in the labs' READMEs, which assume one person on a host that is ready. Add time for the introduction, breaks and questions. Four labs also need time for the first Rust build: about 25 minutes for L400-01, and about 5 minutes each for L400-02, L400-03 and L400-04. L100-01 runs only on Windows; on Linux, start the first look with L100-03.

Every SDK lab does the same thing in TypeScript, C# and Rust, so each participant can choose one language. TypeScript has no build step: Node.js runs the `.ts` files directly ([L100-03](L100-03-sdk-quickstart/README.md#prerequisites)). Rust takes the longest the first time.

In the labs that run on both Windows and Linux, pair a participant on Windows with one on Linux, and let them compare their outputs. The same policy gives the same results, but the messages differ: `Access is denied.` on Windows, a missing or read-only file on Linux ([L300-05](L300-05-policy-tests/README.md#what-you-learned)).

### What each lab needs

Every lab needs Node.js 22 or later for its verify script ([Before you start](README.md#before-you-start)), or the later version that the lab's Prerequisites section asks for. Every SDK lab also needs its packages from npm, NuGet and crates.io, and the tools of each language, as in the [prerequisites of L100-03](L100-03-sdk-quickstart/README.md#prerequisites). Each lab's Prerequisites section has the details.

| Lab | Time | Host | Also needs | Administrator or root |
|---|---|---|---|---|
| [L100-01](L100-01-run-with-wxc-exec/README.md) | About 30 minutes | Windows 11 with ProcessContainer | `wxc-exec.exe` from the release | No |
| [L100-02](L100-02-copilot-local-sandbox/README.md) | About 30 minutes | Windows or Linux where Copilot's sandbox runs | GitHub Copilot CLI, signed in with an account that can use Copilot. On Linux, `bwrap` 0.5.0 or later, `slirp4netns` and the network tools. Step 4 uses one premium request and AI credits: 1.7 to 8.7 per run for this guide | No |
| [L100-03](L100-03-sdk-quickstart/README.md) | About 45 minutes | Windows 11 with ProcessContainer, or Linux with Bubblewrap 0.5.0 or later | Nothing more | No |
| [L200-01](L200-01-filesystem-policy/README.md) | About 60 minutes | As L100-03; part 3 on Windows only | Nothing more | No |
| [L200-02](L200-02-network-policy/README.md) | About 60 minutes | As L100-03; step 9 on Linux only. On Linux, `slirp4netns` and the network tools | Direct access to `1.1.1.1` on ports 443 and 80, and to `1.0.0.1`, `one.one.one.one`, `example.com` and `github.com` on port 443 | No |
| [L200-03](L200-03-ui-policy/README.md) | About 45 minutes | Windows 11 with ProcessContainer, signed in at the desktop | `wxc-exec.exe`, and the .NET 8 SDK or later. The lab replaces the text on the clipboard | No |
| [L200-04](L200-04-ways-to-run/README.md) | About 45 minutes | As L100-03; steps 7 and 12 on Windows only | Node.js on `PATH`, also for C# and Rust | No |
| [L200-05](L200-05-pre-run-checks/README.md) | About 40 minutes | As L100-03; part 2 on Windows only | For step 4, `wxc-exec.exe` or `lxc-exec` | No |
| [L300-01](L300-01-learning-mode/README.md) | About 60 minutes | Windows with ProcessContainer and native denial capture | For step 5, `wxc-exec.exe` | No |
| [L300-02](L300-02-isolation-session/README.md) | About 45 minutes | Windows with IsolationSession, signed in at the desktop | For step 4, `wxc-exec.exe` | Only to remove the hidden folders that the lab leaves |
| [L300-03](L300-03-wslc/README.md) | About 45 minutes | Windows with WSL 3.0.5 or later | `wxc-exec.exe` with its WSLc files, the two images that its setup command pulls, and `1.1.1.1` on port 443 for step 9 | No |
| [L300-04](L300-04-linux-backends/README.md) | About 45 minutes | Linux with Bubblewrap 0.5.0 or later; for part 3, `slirp4netns` and the network tools | For LXC, on a host that you can throw away: LXC 5.0 or later with `lxc-net`, BusyBox with `udhcpc`, a range of host IDs mapped to the containers' root, a lab folder that other users can enter and read, and internet access at the first run | `sudo` for packages and for AppArmor's setting. LXC as root, only on a host that you can throw away |
| [L300-05](L300-05-policy-tests/README.md) | About 45 minutes | Windows 11 with ProcessContainer, or Linux with Bubblewrap | Direct access to `1.1.1.1` on ports 443 and 80, and to `1.0.0.1` on port 443 | Only for packages or AppArmor's setting |
| [L400-01](L400-01-agent-tool-sandbox/README.md) | About 60 minutes, plus about 25 minutes for the first Rust build | As L300-05 | `example.com` on port 443; GitHub, from which the C# and Rust builds download the Copilot runtime; the .NET 10 SDK for C#. The optional step 8 uses a real Copilot model | Only for packages or AppArmor's setting |
| [L400-02](L400-02-mcp-server-sandbox/README.md) | About 45 minutes, plus about 5 minutes for the first Rust build | As L300-05 | `example.com` on port 443 | Only for packages or AppArmor's setting |
| [L400-03](L400-03-credential-proxy/README.md) | About 40 minutes, plus about 5 minutes for the first Rust build | As L300-05, with curl 8.3.0 or later | Nothing beyond the host's own loopback | Only for packages or AppArmor's setting |
| [L400-04](L400-04-dev-json-api/README.md) | About 30 minutes, plus about 5 minutes for the first Rust build | Windows 11 with ProcessContainer | Nothing more | No |
| [L400-05](L400-05-copilot-managed-settings/README.md) | About 45 minutes, 30 of them on a test device | Windows 11 or Linux; part 2 on a test device that you can throw away | Node.js 24 or later with npm, which installs Copilot CLI 1.0.129 into the lab's folder. On Windows, PowerShell 6 or later, which Copilot CLI needs. No sign-in and no AI credits: Copilot CLI runs with the lab's scripted model | Part 2: administrator or `sudo` on the test device |
| [L400-06](L400-06-build-from-source/README.md) | About 90 minutes | Ubuntu 24.04 for parts 1 to 3, and Windows 11 x64 for part 4 | On Ubuntu, the lab's `apt` packages, Rust through rustup, and the .NET 8 SDK or later. On Windows, Git, and Rust with the MSVC build tools and the .NET 10 SDK; or, instead of building there, a fork of this repository with Actions enabled. GitHub, to clone MXC, and about 6 GB of free disk | `sudo` for `apt` |
| [L400-07](L400-07-windows-sandbox/README.md) | About 60 minutes | Windows 11 Pro, Enterprise or Education, with Windows Sandbox | `wxc-exec.exe` with `wxc-windows-sandbox-daemon.exe` and `wxc-windows-sandbox-guest.exe` beside it, as in the release. No other Windows Sandbox running | To enable Windows Sandbox, which also needs a restart |
| [L400-08](L400-08-microvm-hyperlight/README.md) | About 60 minutes | Windows 11 on x64 with a running hypervisor | `wxc-exec.exe` with `aci-edge-sandboxes` beside it, and downloads from `mcr.microsoft.com` and `ghcr.io` | To enable Windows Hypervisor Platform, when no hypervisor runs |

## Prepare

### Weeks before: check the PCs

Ask each participant to run the readiness check in a clone of this repository, with the labs of your workshop and the languages that they will use, and to send you the report:

```sh
node .github/skills/mxc-lab-readiness/scripts/readiness.mjs --lab L100-01,L100-03 --sdk typescript
```

The check only reads the host: it starts no sandbox and changes nothing. Its report shows `<user>` and `<computer>` instead of the user name and the computer name, and no profile path, so participants can share it. It exits with 0 when no selected lab needs setup, and with 1 when one does. Add `--probe` once MXC's executor is installed, `--lang ja` for a report in Japanese, and `--json` to collect the reports with a script ([mxc-lab-readiness](../.github/skills/mxc-lab-readiness/SKILL.md)). The check is also an Agent Skill, so an AI agent such as GitHub Copilot can run it when a participant asks whether the PC is ready.

Then settle what the report cannot settle for you:

- **PCs that are VMs.** Three labs start VMs: [L300-03](L300-03-wslc/README.md) runs its containers in a WSL utility VM ([Architecture 06](../docs/en/architecture/06-wslc.md#one-shot-everything-inside-one-process)), [L400-07](L400-07-windows-sandbox/README.md) starts Windows Sandbox, and [L400-08](L400-08-microvm-hyperlight/README.md) starts MicroVMs and Hyperlight micro-VMs. Ubuntu on WSL 2, where this guide ran the Linux labs, is a VM too. When the participants' PCs are themselves VMs, such as cloud PCs, they need nested virtualization: "If you're using a virtual machine, you need to enable nested virtualization" ([Install Windows Sandbox](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-install)); "You need to make sure that the virtual machine has nested virtualization enabled" ([WSL FAQ](https://learn.microsoft.com/en-us/windows/wsl/faq#can-i-run-wsl-2-in-a-virtual-machine-)); "In a virtualized host, nested virtualization must also be available" ([nvx.md L21-L24](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L21-L24)).
- **Changes that need an administrator.** Ask the people who manage the PCs to make them before the day, where they are allowed: installing the tools and packages, and enabling Windows Sandbox for L400-07 or Windows Hypervisor Platform for L400-08, each with a restart. On Ubuntu 24.04 and later, AppArmor restricts the unprivileged user namespaces that Bubblewrap needs. MXC's message suggests an AppArmor profile that permits them for the program, or clearing the setting on a host that you can throw away. This guide tried only the second, on GitHub's runners, and Ubuntu 24.04 on WSL 2 has no such setting ([L300-04](L300-04-linux-backends/README.md#prerequisites)). For a group, Ubuntu on WSL 2, or VMs that you throw away, avoid the question.
- **Hosts that you throw away.** The LXC part of L300-04 and part 2 of L400-05 change the host as root or as an administrator. Give them VMs that you throw away afterwards, or show them from the CI runs: this guide ran part 2 of L400-05 only on GitHub's runners ([CI](README.md#ci)), and LXC in CI and once in WSL2, where it installed LXC as root and removed it afterwards ([L300-04](L300-04-linux-backends/README.md#verification-record)). Never use a device that your organization already manages for L400-05 ([L400-05](L400-05-copilot-managed-settings/README.md#prerequisites)).
- **The network.** The table above lists the destinations that each lab needs. The SDK labs also download packages, and some labs download images or runtimes. This guide did not try a host behind a proxy. Behind a proxy or a firewall that blocks these destinations, the steps that should succeed fail for reasons that have nothing to do with MXC ([L200-02](L200-02-network-policy/README.md#prerequisites)). Ask the network team in time, or leave those steps out.
- **GitHub Copilot.** L100-02 needs a Copilot sign-in and AI credits for each participant who runs step 4. If that does not fit, run step 4 once on the projector, and let the participants do the other steps.

### A week before: install and build

Install the packages and build the programs on every PC before the day. The first builds take long, and the downloads are large:

| Lab | What takes time or space | On the PC used for this guide |
|---|---|---|
| [L100-03](L100-03-sdk-quickstart/README.md) and the other SDK labs | `npm ci`, the first .NET build and the first Rust build | `@microsoft/mxc-sdk` takes about 120 MB once installed. Rust's first build downloads and compiles about 160 crates |
| [L300-03](L300-03-wslc/README.md) | Filling the two image stores with `wxc-exec.exe --setup-wslc`, as in its prerequisites | 37.5 seconds |
| [L400-01](L400-01-agent-tool-sandbox/README.md) | Each SDK brings the Copilot runtime with it | 430 MB of `node_modules` on Windows and 720 MB on Linux, 797 MB of C# build output on Windows and 860 MB on Linux, and 3.5 GB in `rust/target` in WSL 2. The first Rust build took 24 minutes and 38 seconds in WSL 2 |
| [L400-06](L400-06-build-from-source/README.md) | The clone of MXC and its builds | About 6 GB of free disk: the clone takes 45 MB, and 5.3 GB at the end of the lab. `build.sh` took 183 seconds in WSL 2 |
| [L400-08](L400-08-microvm-hyperlight/README.md) | The image, the templates and the runtimes | After the whole lab: 1,182.2 MiB in the NVX agent's state folder, and 118.6 MiB for the Hyperlight runtime |

On Windows, you can skip the Rust builds. The workflow [Labs Windows build](../.github/workflows/labs-windows-build.yml) builds every lab's Rust program on GitHub's runner and uploads them as the artifact `rust-labs-windows`, which GitHub keeps for 14 days, with their sizes and SHA-256 in the run's summary. The verify scripts of the SDK labs run such a program with `--rust-exe <path>`, as this guide did on Windows.

### The day before: dry run

On one PC of each kind that the participants will use, run the verify script of each lab in the workshop, in the lab's folder:

```sh
node verify.mjs
```

It prints `PASS`, `FAIL` or `SKIP` for each check, then a summary, and exits with 1 if any check failed ([How the labs are verified](README.md#how-the-labs-are-verified)). The verify scripts need Node.js 22 or later, and no `npm install` ([Before you start](README.md#before-you-start)). The labs' verification records give these times, measured on the PC used for this guide, on Windows unless the row says WSL 2:

| Lab | What was timed | Time | CPU load |
|---|---|---|---|
| [L300-02](L300-02-isolation-session/README.md#verification-record) | The verify script, for the three languages | 243 seconds | Not recorded |
| [L300-03](L300-03-wslc/README.md#verification-record) | The verify script, for the three languages | 117 seconds | 14–53% during the run |
| [L300-04](L300-04-linux-backends/README.md#verification-record) | The verify script in WSL 2, for the three languages, with the programs built beforehand | 29 seconds | Not recorded |
| [L300-05](L300-05-policy-tests/README.md#verification-record) | The verify script, for the three languages, with the packages installed, the C# program built beforehand and the Rust program from CI | 75 seconds; in WSL 2 with the builds, 124 seconds | Not recorded |
| [L400-01](L400-01-agent-tool-sandbox/README.md#verification-record) | The verify script, with the packages installed and the programs built beforehand | 601 seconds; in WSL 2, 953 seconds | A median of 100% on Windows |
| [L400-02](L400-02-mcp-server-sandbox/README.md#verification-record) | The verify script, with the packages installed and the hosts built beforehand | 95 seconds; in WSL 2, 89 seconds | A median of 100% on Windows |
| [L400-03](L400-03-credential-proxy/README.md#verification-record) | The verify script | 125 seconds | 92.5–100% |
| [L400-04](L400-04-dev-json-api/README.md#verification-record) | The verify script | 19 seconds | 0–33% before the run |
| [L400-05](L400-05-copilot-managed-settings/README.md#verification-record) | The verify script | 20.4 seconds | 7–17% before the run |
| [L400-06](L400-06-build-from-source/README.md#verification-record) | The verify script in WSL 2 | 410 seconds, and 102 seconds in an earlier run | 55–96%, and 16–55% in the earlier run |
| [L400-07](L400-07-windows-sandbox/README.md#verification-record) | Steps 1 to 4 in PowerShell 7, with the slot held, so that no VM started | 67.4 seconds | 42–55% before the steps |
| [L400-07](L400-07-windows-sandbox/README.md#verification-record) | Step 5, one run in a VM, with the verify script | 77.7 seconds | 44–63% before the run |
| [L400-08](L400-08-microvm-hyperlight/README.md#verification-record) | All steps in PowerShell 7, on a PC without NVX state or the Hyperlight runtime | 290.0 seconds, and 239.8 seconds in a second such run | 21–91% before the steps, and 32–78% before the second run |

Measure the load before the steps that depend on timing: on Windows with `Get-Counter '\Processor(_Total)\% Processor Time'`, and on Linux with `vmstat 5`, whose `id` column is the idle share. On the PC used for this guide, checks that pass at other times failed while other programs kept the CPU at 95–100%:

- In a Linux run of L200-01, the TypeScript SDK's 5-second check of `bwrap --version` timed out ([L200-01](L200-01-filesystem-policy/README.md#verification-record)).
- Step 16 of L200-02 and step 10 of L200-04 ran out of time ([L200-02](L200-02-network-policy/README.md#verification-record), [L200-04](L200-04-ways-to-run/README.md#verification-record)).
- An agent turn of L400-01 did not end within 5 minutes, and MXC reported the exit of L400-02's server up to 81 seconds late ([10 Troubleshooting](../docs/en/10-troubleshooting.md#slow-runs-timeouts-and-hangs)).

Close heavy programs, and pause other jobs on the PCs during the workshop.

## Run the workshop

### Start with the words

Use the first minutes for the words that every lab uses ([02 Core concepts](../docs/en/02-core-concepts.md)):

- The **host** is the trusted app that asks MXC to run something. The **workload** is the command that runs in the container.
- The **policy** says what the workload may use. Everything else is denied: deny by default.
- The **backend** enforces the policy with what the OS provides: ProcessContainer on Windows, Bubblewrap on Linux and Seatbelt on macOS, for the `process` intent. A backend can refuse a request that it cannot enforce, before anything starts.

Then give the one rule that every lab follows: test both sides. What the policy allows must work, and what it denies must fail for the expected reason. A read must fail because access is denied, not because the file is missing ([03 Choosing a containment type](../docs/en/03-choosing-containment.md#check-at-run-time-then-test-both-sides)).

### The lab loop: predict, run, compare

For each step of a lab:

1. **Predict.** Before the participants run the command, ask what will happen: allowed or denied, and with which message or exit code.
2. **Run** the command.
3. **Compare** with the output in the README, which comes from a real run. Differences in times, IDs and paths are expected; differences in results are not.
4. **Explain** the result with the text after the step, and link it to the policy: which line of the request allowed or denied it.

At the end of the lab, run `node verify.mjs`, which checks the allowed and the denied results again.

<!-- figure:W01 -->
![Figure W01: Predict each result before the run, then explain it with the policy](../assets/figures/en/lab-loop.svg)

<details>
<summary>Description of Figure W01</summary>

How to take each step of a lab, as a highlighted box in the middle and four stages that go round it clockwise. The box in the middle is the rule that every lab follows, “Test both sides”: what the policy allows must work, and what it denies must fail for the expected reason. A read must fail because access is denied, not because the file is missing. The first stage, at the top left, is “Predict”: before the run, ask participants what will happen, allowed or denied, and with which message or exit code. The second stage, at the top right, is “Run”: run the command of the step as the README gives it; during the workshop, close heavy programs and pause other jobs on the PCs. The third stage, at the bottom right, is “Compare”: compare with the README's output, which comes from a real run. Different times, IDs and paths are expected; different results are not. If a result differs, first find out who failed; figure F10 shows how. The fourth stage, at the bottom left, is “Explain”: with the text after the step, link the result to the policy, by the line of the request that allowed or denied it. The point to make for each lab is in the guide's table “Notes for each lab”. An arrow leads from the fourth stage back to the first, for the next step of the lab. A band at the bottom says what to do at the end of the lab: run node verify.mjs, which checks the allowed and the denied results again.

</details>
<!-- /figure:W01 -->

### Notes for each lab

| Lab | The point to make | Where people get stuck |
|---|---|---|
| [L100-01](L100-01-run-with-wxc-exec/README.md) | A request is a JSON file, and everything that it does not grant is denied. MXC refuses a request that it cannot enforce before it starts anything | `wxc-exec.exe` is not on `PATH`. A denial and a missing file can give the same exit code: ask for the reason, not only the code |
| [L100-02](L100-02-copilot-local-sandbox/README.md) | Copilot decides the policy, and MXC enforces it. Copilot's permission checks decide whether a command runs; the sandbox limits what it can reach | On Windows, Copilot may ask **Install the proxy certificate authority?**: choose **2. Continue without installing (Esc)** ([step 6](L100-02-copilot-local-sandbox/README.md#6-optional-explore-in-an-interactive-session)). A `-p` run without `--allow-all-paths` stops at Copilot's path check, before MXC |
| [L100-03](L100-03-sdk-quickstart/README.md) | A host program describes the run with a request, and everything else is denied. The `process` intent gives the same results on Windows and Linux, and changing one grant changes exactly one result | On Linux, `npm ci` builds `node-pty`, which needs Python 3, `make` and a C++ compiler; `npm ci --ignore-scripts` skips it |
| [L200-01](L200-01-filesystem-policy/README.md) | The more specific path decides, and a folder in two lists gets the stricter rule. On Windows, `enumeratePaths` lists a folder without reading its files | On Windows, an `environment` that leaves out `SystemRoot` or `LOCALAPPDATA`. No `workingDirectory`: Windows then starts the command in the first granted folder, and Linux in a folder that depends on where the program runs |
| [L200-02](L200-02-network-policy/README.md) | Without a network policy, nothing gets out. Rules name addresses, not host names, and deny wins. A proxy that the host controls can allow host names | On Linux, a host name needs a DNS rule, and a blocked connection waits for its timeout instead of failing at once. Bubblewrap refuses host loopback |
| [L200-03](L200-03-ui-policy/README.md) | With no `ui` section, programs that import `user32.dll`, such as Node.js and PowerShell, fail with `0xC0000142`, while `cmd.exe` runs. `ui.disable: false` lifts only that block | In PowerShell 7, the failure shows as a dialog, and the run waits until its timeout: call `SetErrorMode(0x8003)` first, or run from Node.js. A blocked `SendInput` still reports success |
| [L200-04](L200-04-ways-to-run/README.md) | `run` returns everything at the end, and `spawn` gives the streams while the command runs. A timeout keeps the output so far; a kill gives exit code -1 | Taking the output streams after the wait: the TypeScript and .NET SDKs throw, and Rust gives no output |
| [L200-05](L200-05-pre-run-checks/README.md) | Check before you run, and read the error code: each one says who must act | `probe` passed, but the launch refused the request: `probe` does not check the environment. The executors' exit codes collide with the workload's |
| [L300-01](L300-01-learning-mode/README.md) | A `block` record lists the check that failed, often a folder that the tool listed rather than the file that it wanted. A record shows denials, never grants that are too broad | Using the policy that `wxc-exec --audit` suggests: it grants folders such as `C:\Users` and `C:\WINDOWS`. Use it to see where a tool goes, not as the policy |
| [L300-02](L300-02-isolation-session/README.md) | A container is a new local account with a session of its own, and its network is open. MXC keeps no list of containers: the caller keeps the ID | Running it in remote PowerShell or a scheduled task: run it signed in at the desktop. Each container that starts leaves a hidden folder that only an administrator can remove |
| [L300-03](L300-03-wslc/README.md) | With outgoing traffic denied, a container can use only images that are already in its store. The built-in proxy refuses with 403 what the policy does not allow | A store that is not filled, or that another live session holds. The daemon keeps its slot until it has been idle for 300 seconds, and exits 300 to 315 seconds after the last request |
| [L300-04](L300-04-linux-backends/README.md) | Each backend runs the workload differently: Bubblewrap as you, LXC as root in a container of its own | AppArmor's restriction on Ubuntu 24.04 and later, a home folder with mode 750, and Docker's `FORWARD DROP` policy |
| [L300-05](L300-05-policy-tests/README.md) | A check that did not run is not a pass: it ends with exit code 2. MXC does not fall back to another backend | A host that cannot reach `1.1.1.1` or `1.0.0.1` reports those checks as not run. In Git Bash, `whoami: extra operand ‘/user’`: use PowerShell |
| [L400-01](L400-01-agent-tool-sandbox/README.md) | The model chooses each command, and the host chooses the policy. Only the file policy keeps a secret from the model | A busy PC: the C# agent's turn timed out after 5 minutes. On Linux, the Rust build needs `pkg-config` and the OpenSSL headers |
| [L400-02](L400-02-mcp-server-sandbox/README.md) | The policy, not the server's code, decides what a tool can reach. A timeout does not prove that a request was blocked | Ending the server too early: close its stdin and wait, because MXC can report the exit late on a busy PC |
| [L400-03](L400-03-credential-proxy/README.md) | The workload gets a placeholder, and a proxy in the host puts the real token back, only for the right host. The placeholder still works at the API with all of the token's rights | On Windows, the default environment comes from the user profile, with any token saved there: give the workload an `environment` of its own. A curl older than 8.3.0 in the sandbox. A run can take minutes on a busy PC |
| [L400-04](L400-04-dev-json-api/README.md) | An experimental backend needs the contract `1.1.0-alpha` and an opt-in outside the JSON. Preparation only narrows a policy | Writing the opt-in into the JSON, where it is an unknown field. The lab starts no VM |
| [L400-05](L400-05-copilot-managed-settings/README.md) | A user's `--sandbox` is a default that the user can change. Managed `enabled: true` with `allowBypass: false` makes the sandbox mandatory | Part 2 on a device that the organization manages. On Linux, a managed settings file that is not a regular file owned by `root` and writable by no one else stops Copilot CLI for every user of the device |
| [L400-06](L400-06-build-from-source/README.md) | A debug line maps to a line of code, but check each candidate. A test that passes may have run nothing | `./build.sh` without the executable bit: use `bash build.sh`. `build.bat` returns 0 after a misspelled option |
| [L400-07](L400-07-windows-sandbox/README.md) | MXC refuses what the backend cannot enforce, such as a network section, and only one VM runs at a time. Some answers differ from the docs: for example, `process.env` does not arrive | Another tool's sandbox, or a Windows Sandbox server without a VM, holds the slot: check before each step that starts a VM, and never close another tool's sandbox. `node lab.mjs clean` reports `EBUSY` until the VM's processes end |
| [L400-08](L400-08-microvm-hyperlight/README.md) | The guest sees only the mapped folders and no host variables. Hyperlight runs through `wxc-exec`, not the SDKs, and ignores `process.env` | No `aci-edge-sandboxes` folder beside `wxc-exec.exe`. On a CPU that OpenVMM refuses, no MicroVM starts, as on one of GitHub's runners on 2026-12-26 |

### When something fails

1. **Find out who failed:** MXC, which refused the request and printed one JSON line, the error envelope; the backend, with `backend_unavailable` or `backend_error`; or the command itself, with no envelope ([10 Troubleshooting](../docs/en/10-troubleshooting.md#first-find-out-who-failed)).
2. **Read the lab's own table.** Labs L300-03 to L400-08 have a section **When a step fails** with the messages seen while this guide was written.
3. **Run the triage script** on the saved output, with the exit code. It names the part that failed and lists the rows of 10 Troubleshooting that match ([mxc-error-triage](../.github/skills/mxc-error-triage/SKILL.md)):

   ```sh
   node .github/skills/mxc-error-triage/scripts/triage.mjs --output stderr.txt --exit-code -1
   ```

4. **Check the load** when a check fails that passed in your dry run, and run it again when the PC is less busy.
5. **Keep the group moving.** A participant whose PC cannot run a lab can work with a partner, or read the outputs in the README. For the labs whose checks run on GitHub's runners, the output of a recent CI run is another source: each job uploads the verify script's output as an artifact, kept for 14 days, except L400-07's Ubuntu job. [CI](README.md#ci) lists what each workflow checks: for the labs that need Windows features that the runners lack, the checks are reported as not run, and L100-01, L100-02 and L200-03 do not run in CI.

### Safety on shared PCs

- Give no one administrator rights just in case. Most labs need none; the table above lists the exceptions.
- [L100-02](L100-02-copilot-local-sandbox/README.md#6-optional-explore-in-an-interactive-session): do not install Copilot's proxy certificate authority. On Windows, it goes into the machine-wide store, and every user of the PC then trusts it.
- [L200-03](L200-03-ui-policy/README.md#prerequisites) replaces the text on the clipboard.
- [L300-02](L300-02-isolation-session/README.md#clean-up) leaves a hidden folder in `C:\Users` for each container that started. Decide in advance who removes them.
- [L400-07](L400-07-windows-sandbox/README.md#prerequisites): the guest can read every file in the folder of `wxc-exec.exe`. Keep only MXC's files there. Run one sandbox per PC, and never close a sandbox that another tool started. Before a one-shot run starts a VM, MXC refuses to start while a process whose name starts with `WindowsSandbox` runs that it cannot prove it started. On the PC used for this guide, the Windows Sandbox server stayed for minutes without a VM after another tool ran `wsb list` ([When a step fails](L400-07-windows-sandbox/README.md#when-a-step-fails)), so do not run `wsb` commands during the lab.
- Keep tokens out of the environment of the shells in which participants run Copilot's sandbox. It inherits the shell's environment, apart from a fixed blocklist ([L100-02](L100-02-copilot-local-sandbox/README.md#what-you-learned)). MXC itself does not pass a program's environment to the workload, but on Windows the default environment comes from the user profile, with any token saved there ([L400-03](L400-03-credential-proxy/README.md#what-you-learned)).

## Close

### Knowledge checks

The [knowledge checks](quizzes/en/README.md) have one set for the concepts and one for each level. Each question has four choices, and each answer links to the page that explains it. Use a set at the end of its level, or the concepts set at the end of a short workshop. Let pairs discuss the questions that they answered differently before you show the answers.

### Clean up

Each lab's **Clean up** section has the commands. Every SDK lab leaves its installed packages and build output, and some labs leave more:

| Lab | What stays | What to do |
|---|---|---|
| [L100-01](L100-01-run-with-wxc-exec/README.md#clean-up), [L200-03](L200-03-ui-policy/README.md#clean-up) | `C:\mxc-lab` and `C:\mxc-ui` | Remove them |
| [L100-02](L100-02-copilot-local-sandbox/README.md#clean-up) | The practice folder, and the run in Copilot's session history | Remove the folder |
| [L300-01](L300-01-learning-mode/README.md#clean-up) | The folder that `--audit` printed, with its trace | Remove it |
| [L300-02](L300-02-isolation-session/README.md#clean-up), [L300-03](L300-03-wslc/README.md#clean-up) | A container that a stopped run did not remove, with its ID in `workspace\container-id.txt` | Deprovision it before you remove the workspace, because the ID is the only way to reach it |
| [L300-02](L300-02-isolation-session/README.md#clean-up) | The hidden folders in `C:\Users` | An administrator removes them, after checking the list |
| [L300-03](L300-03-wslc/README.md#clean-up) | The images in the two stores, whose disks grew to 231 MB and 168 MB after a few runs on the PC used for this guide | Keep them, so that later runs need no pull |
| [L300-04](L300-04-linux-backends/README.md#clean-up) and the other Linux labs | AppArmor's setting, if you cleared it; on an LXC host, the files in the lab's table | Set it back, or restart; throw the LXC host away |
| [L400-01](L400-01-agent-tool-sandbox/README.md#clean-up) | The C# build output, in the folder `l400-01-agent-tool-sandbox` in the temp folder; after a program that was stopped, a folder `l400-01-copilot-…` there too; and the Copilot runtime that the Rust program extracted, in a folder per version | Remove the build output with the lab's commands, and the `l400-01-copilot-…` folder by hand. Remove a version of the runtime only when nothing else uses it |
| [L400-05](L400-05-copilot-managed-settings/README.md#clean-up) | On a test device, the managed settings | Step 9 removes them; then throw the device away |
| [L400-06](L400-06-build-from-source/README.md#clean-up) | The clone of MXC, 5.3 GB | Remove it |
| [L400-07](L400-07-windows-sandbox/README.md#clean-up) | The lab folder, in use for minutes after `deprovision` | Run `node lab.mjs clean` again when the VM's processes have ended |
| [L400-08](L400-08-microvm-hyperlight/README.md#clean-up) | The NVX agent's images and templates, and the Hyperlight runtime | Remove them when no MicroVM runs, unless you use them for other work |

### Feedback

Collect what went wrong and what took longer than planned, with the lab, the step and the host. Corrections to the labs are welcome as issues or pull requests; [CONTRIBUTING.md](../CONTRIBUTING.md) has the rules and the checks.

## What this guide is based on

- The times per lab are the estimates in the labs' READMEs. The measured times come from the labs' verification records, which also give the OS, the versions and the load.
- The formats follow the learning paths. This guide has not run them with a group.
- The readiness and triage scripts are the Agent Skills in [.github/skills](../.github/skills/README.md), whose pages say how they were tested.
- The quotes about nested virtualization are from Microsoft Learn and from MXC v1.3.0, as linked where they appear.
