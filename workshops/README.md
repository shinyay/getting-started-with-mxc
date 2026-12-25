# Hands-on labs

English | [日本語](README.ja.md)

Labs at four levels, from a first contained command to the source code of MXC. Every lab has a verify script that checks both sides: what the policy allows works, and what it denies fails for the expected reason. Labs that use an SDK do the same thing in TypeScript, C# and Rust.

## Labs by level and perspective

The levels follow the [learning paths](../docs/en/00-learning-paths.md): L100 runs contained commands, L200 writes policies, L300 covers least privilege and the differences between backends, and L400 applies MXC to agents, organizations and the source code. Each lab appears in the row of the people it is written for; the learning paths suggest an order for each role.

| Perspective | L100 Basics | L200 Practitioner | L300 Advanced | L400 Expert |
|---|---|---|---|---|
| Everyone | [L100-01](L100-01-run-with-wxc-exec/README.md) | — | — | — |
| GitHub Copilot users | [L100-02](L100-02-copilot-local-sandbox/README.md) | — | — | — |
| App developers | [L100-03](L100-03-sdk-quickstart/README.md) | [L200-01](L200-01-filesystem-policy/README.md), [L200-02](L200-02-network-policy/README.md), [L200-04](L200-04-ways-to-run/README.md), [L200-05](L200-05-pre-run-checks/README.md) | [L300-01](L300-01-learning-mode/README.md) | — |
| AI agent developers | — | — | [L300-02](L300-02-isolation-session/README.md), [L300-03](L300-03-wslc/README.md) | [L400-01](L400-01-agent-tool-sandbox/README.md), [L400-02](L400-02-mcp-server-sandbox/README.md) |
| Security engineers | — | [L200-02](L200-02-network-policy/README.md), [L200-03](L200-03-ui-policy/README.md) | [L300-01](L300-01-learning-mode/README.md) | [L400-03](L400-03-credential-proxy/README.md) |
| Platform and CI engineers | — | [L200-05](L200-05-pre-run-checks/README.md) | [L300-04](L300-04-linux-backends/README.md), [L300-05](L300-05-policy-tests/README.md) | — |
| IT administrators | — | — | — | [L400-05](L400-05-copilot-managed-settings/README.md) |
| Experts and contributors | — | — | — | [L400-04](L400-04-dev-json-api/README.md), [L400-06](L400-06-build-from-source/README.md), [L400-07](L400-07-windows-sandbox/README.md), [L400-08](L400-08-microvm-hyperlight/README.md) |

## All labs

| ID | Lab | For | Environment | Status |
|---|---|---|---|---|
| [L100-01](L100-01-run-with-wxc-exec/README.md) | MXC without code: run a JSON request with `wxc-exec`, `--probe`, and see what is allowed and denied | Everyone | Windows | Verified on 2026-12-23 |
| [L100-02](L100-02-copilot-local-sandbox/README.md) | Try MXC through the local sandboxing of GitHub Copilot | Copilot users | Windows, Linux | Verified on 2026-12-23 |
| [L100-03](L100-03-sdk-quickstart/README.md) | SDK quickstart: read the input, write only to the output folder, and see a denial | App developers | Windows, Linux | Verified on 2026-12-23 |
| [L200-01](L200-01-filesystem-policy/README.md) | Filesystem policy | App developers | Windows, Linux | Verified on 2026-12-23 |
| [L200-02](L200-02-network-policy/README.md) | Network policy, with an allowlisting HTTP proxy you write yourself | Developers, security engineers | Windows, Linux | Verified on 2026-12-23 |
| [L200-03](L200-03-ui-policy/README.md) | UI policy: windows, the clipboard and input injection | Security engineers | Windows | Verified on 2026-12-23 |
| [L200-04](L200-04-ways-to-run/README.md) | Ways to run a workload: run, spawn, PTY, combined output, inherited stdio, timeouts | Developers | Windows, Linux | Verified on 2026-12-23 |
| [L200-05](L200-05-pre-run-checks/README.md) | Before you run: support checks, available backends, probe, dry run and errors | Developers, platform engineers | Windows, Linux | Verified on 2026-12-23 |
| [L300-01](L300-01-learning-mode/README.md) | Least privilege with Learning Mode | Security engineers, developers | Windows | Verified on 2026-12-23 |
| [L300-02](L300-02-isolation-session/README.md) | Containers that keep their state: the IsolationSession lifecycle | AI agent developers | Windows, where IsolationSession is available | Verified on 2026-12-24 |
| [L300-03](L300-03-wslc/README.md) | Linux toolchains with WSLc | AI agent developers | Windows with WSL 3.0.5 or later | Verified on 2026-12-24 |
| [L300-04](L300-04-linux-backends/README.md) | Linux backends: Bubblewrap and LXC | Platform engineers | Linux | Verified on 2026-12-24 |
| [L300-05](L300-05-policy-tests/README.md) | One policy on every OS: negative tests and a CI matrix | Platform and CI engineers | Windows, Linux | Verified on 2026-12-24 |
| [L400-01](L400-01-agent-tool-sandbox/README.md) | Contain the tool calls of an AI agent built with the Microsoft Copilot SDK | AI agent developers | Windows, Linux | Verified on 2026-12-24 |
| [L400-02](L400-02-mcp-server-sandbox/README.md) | Run a local MCP server in a sandbox | AI agent developers | Windows, Linux | Verified on 2026-12-25 |
| [L400-03](L400-03-credential-proxy/README.md) | Protect credentials with a proxy that swaps placeholders for real secrets | Security engineers | Windows, Linux | Verified on 2026-12-25 |
| [L400-04](L400-04-dev-json-api/README.md) | The Dev JSON API and experimental features | Experts | Windows | Verified on 2026-12-25 |
| [L400-05](L400-05-copilot-managed-settings/README.md) | For IT administrators: Copilot managed settings and a staged rollout | IT administrators | Windows, Linux | Verified on 2026-12-25 |
| [L400-06](L400-06-build-from-source/README.md) | Build MXC from source and trace its internals | Contributors | Windows, Linux | Verified on 2026-12-25 |
| [L400-07](L400-07-windows-sandbox/README.md) | Windows Sandbox (experimental) | Experts | Windows with the Windows Sandbox feature | Verified on 2026-12-25 |
| [L400-08](L400-08-microvm-hyperlight/README.md) | MicroVM (NVX) and Hyperlight (experimental) | Experts | Windows x64 with a running hypervisor | Verified on 2026-12-26 |

L100-02 needs a GitHub Copilot sign-in, and one of its steps uses AI credits.

## Before you start

1. Clone this repository. The labs use files from their folders, and the verify scripts share the helpers in [`_shared/verify.mjs`](_shared/verify.mjs).

   ```bash
   git clone https://github.com/shinyay/getting-started-with-mxc.git
   cd getting-started-with-mxc
   ```

2. Prepare your computer with [05 Setup](../docs/en/05-setup.md). The [prerequisites in the README](../README.md#-prerequisites) give an overview, and each lab lists exactly what it needs.
3. Install Node.js 22 or later to run the verify scripts. They use only the modules built into Node.js, so they need no `npm install`.

## How a lab is organized

Each lab is a folder named `<ID>-<slug>`, such as `L100-01-run-with-wxc-exec`, that contains:

- `README.md` and `README.ja.md`: the same instructions in English and Japanese, with the same commands and outputs
- `configs/`: MXC request files, in labs that use them
- `node/`, `dotnet/` and `rust/`: the same program in TypeScript, C# and Rust, in labs that use an SDK
- `verify.mjs`: the verify script

Each README has the same sections:

| Section | What it contains |
|---|---|
| Goal | What you do, and what you see happen |
| Audience and perspective | Who the lab is for, and what it shows about MXC |
| Prerequisites | What you need, with versions |
| Steps | The commands, each with its output from a real run |
| Expected output | The results of all the steps in one table |
| Checkpoints | What is allowed, what is denied and why, and how to check them with the verify script |
| Clean up | How to remove what the lab created |
| What you learned | The main points |
| Next lab | Where to go next |
| Verification record | When and where the lab was verified, with which versions, and what was not verified |

The rules for writing a lab are in [CONTRIBUTING.md](../CONTRIBUTING.md#labs).

## How the labs are verified

- **Both sides:** a verify script checks that allowed operations succeed and that denied operations fail for the expected reason. For example, a read must fail because access is denied, not because the file is missing.
- **Output:** run a verify script with `node verify.mjs` in the lab's folder. It prints `PASS`, `FAIL` or `SKIP` for each check, followed by a summary, and exits with code 1 if any check failed. A skipped check gives its reason, for example a check that does not apply to the host.
- **Checking the checks:** each verify script was also run against a setup that should fail, such as a wider policy or a stand-in for Copilot that runs commands without a sandbox, to see its checks fail.
- **Verification record:** each lab ends with the date, the OS and its build, the versions used, where the lab ran, and what was not verified.
- **Where:** so far, the labs have run on the PC used for this guide, with Windows 11 26H2, and in Ubuntu 24.04 on WSL2 on that PC. Each verification record gives the details. L300-04, L300-05 and L400-01 to L400-03 also run in CI on GitHub's Ubuntu runners, and the last four also on `windows-latest`, where ProcessContainer is not available, to check that they report their checks as not run there. L400-04 runs only on Windows, so its CI checks on both runners that it reports its checks as not run. L400-05 runs in CI on both runners with a scripted model, so it needs no sign-in, and applies the managed settings to the runners themselves, which are thrown away after each job. L400-06 builds MXC from source in CI: on the Ubuntu runners for x64 and Arm, its verify script runs every Linux check, and on `windows-latest`, the workflow runs `build.bat` twice and uploads the builds, whose checks run on a PC with ProcessContainer. L400-07 needs Windows Sandbox, which GitHub's runners do not have: on `windows-latest`, its CI runs the checks that start no VM and checks what fails without Windows Sandbox, and on both runners it replays the records of the guide's runs. L400-08 runs in full on `windows-latest`, where MicroVMs and Hyperlight guests started on 2026-12-26; on Ubuntu, its CI checks that the lab reports that it runs on Windows x64 only, and on both runners it replays the records. CI for the other labs is planned. L100-02 will not run in CI, because it needs a Copilot sign-in and uses AI credits.
