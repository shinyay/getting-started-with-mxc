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

## Running the labs as a workshop

The [facilitator guide](facilitator-guide.en.md) is for people who run the labs for a group: it helps you choose the labs, prepare the PCs, run the session and close it. The [knowledge checks](quizzes/en/README.md) have a set of questions on the concepts and one for each level, and each answer links to the step, lab or page that explains it.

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
- **Where:** so far, the labs have run on the PC used for this guide, with Windows 11 26H2, and in Ubuntu 24.04 on WSL2 on that PC. Each verification record gives the details. Most labs also run in CI on GitHub's runners; see [CI](#ci).

## CI

GitHub Actions runs the labs on GitHub's runners. Each lab's workflow runs when a pull request or a push to `main` changes the lab, and every Monday on a schedule, so that a change in the runner images or in the packages shows up even when the lab does not change. Each job uploads the verify script's output as an artifact, kept for 14 days, except L400-07's Ubuntu job, which uploads nothing. The labs that run commands in Bubblewrap first lift AppArmor's restriction on unprivileged user namespaces, which is safe there because each runner is thrown away after its job.

| Lab | Runners | What CI checks |
|---|---|---|
| [L100-01](L100-01-run-with-wxc-exec/README.md) | Not in CI | The lab needs ProcessContainer, which GitHub's Windows runner does not have |
| [L100-02](L100-02-copilot-local-sandbox/README.md) | Not in CI | The lab needs a Copilot sign-in and uses AI credits |
| [L100-03](L100-03-sdk-quickstart/README.md), [L200-02](L200-02-network-policy/README.md), [L200-04](L200-04-ways-to-run/README.md) | Ubuntu 24.04, x64 and Arm | Bubblewrap runs the programs in TypeScript, C# and Rust, and every check passes, with none skipped |
| [L200-01](L200-01-filesystem-policy/README.md) | Ubuntu 24.04, x64 and Arm | The same, except part 3 (`enumeratePaths`, a ProcessContainer setting), which each language skips on Linux |
| [L200-03](L200-03-ui-policy/README.md) | Not in CI | The lab needs ProcessContainer. The Windows build compiles its UI probe |
| [L200-05](L200-05-pre-run-checks/README.md) | Ubuntu 24.04, x64 and Arm | As for L100-03. The verify script also checks `lxc-exec`, taken from the lab's npm package |
| [L300-01](L300-01-learning-mode/README.md) | Ubuntu 24.04, x64 and Arm | Learning Mode needs Windows, so each program must stop with its message on Linux. Part 5 (`wxc-exec --audit`) is skipped |
| [L300-02](L300-02-isolation-session/README.md), [L300-03](L300-03-wslc/README.md) | Ubuntu 24.04, x64 and Arm | The backend needs Windows, so each program must stop with its message on Linux |
| [L300-04](L300-04-linux-backends/README.md) | Bubblewrap on Ubuntu 24.04 and 22.04, LXC on Ubuntu 24.04 | Before each change to the host, a run shows the failure that the change fixes. Outside CI, the LXC part also ran once in WSL2 ([verification record](L300-04-linux-backends/README.md#verification-record)) |
| [L300-05](L300-05-policy-tests/README.md) | Ubuntu 24.04, 22.04 and 24.04 for Arm, and `windows-latest` | The twelve policy tests run on Ubuntu. On `windows-latest`, where ProcessContainer is not available, every check must be reported as not run |
| [L400-01](L400-01-agent-tool-sandbox/README.md) to [L400-03](L400-03-credential-proxy/README.md) | Ubuntu 24.04, x64 and Arm, and `windows-latest` | Every check runs on Ubuntu. On `windows-latest`, every check must be reported as not run |
| [L400-04](L400-04-dev-json-api/README.md) | Ubuntu 24.04 and `windows-latest` | The lab runs only on Windows, and MXC cannot run its workload on the runner, so on both runners every check must be reported as not run |
| [L400-05](L400-05-copilot-managed-settings/README.md) | Ubuntu 24.04 and `windows-latest` | Copilot CLI runs with the lab's scripted model, so it needs no sign-in. The managed settings are applied to the runners themselves |
| [L400-06](L400-06-build-from-source/README.md) | Ubuntu 24.04, x64 and Arm, and `windows-latest` | MXC is built from source. On Ubuntu, every Linux check runs. On `windows-latest`, the workflow makes two builds and uploads them; their checks run on a PC with ProcessContainer |
| [L400-07](L400-07-windows-sandbox/README.md) | Ubuntu 24.04 and `windows-latest` | The runners have no Windows Sandbox. On `windows-latest`, the checks that start no VM run. On both runners, the records of the guide's runs are replayed |
| [L400-08](L400-08-microvm-hyperlight/README.md) | Ubuntu 24.04 and `windows-latest` | Every part runs on `windows-latest`, where MicroVMs and Hyperlight guests started on 2026-12-26. On Ubuntu, the programs must say that the lab runs on Windows x64. On both runners, the records are replayed |

Three more workflows look after the labs as a whole:

- **[Labs Windows build](../.github/workflows/labs-windows-build.yml)**, on `windows-latest`: type-checks the TypeScript of every lab (`npm run typecheck:labs`), builds every C# project and every Rust crate, and uploads the Rust programs as the artifact `rust-labs-windows`, with their sizes and SHA-256 in the run's summary. The Rust programs that this guide ran on Windows were built in the same way on GitHub's `windows-latest` runner; each verification record names the image and the Rust version.
- **[Release watch](../.github/workflows/release-watch.yml)**, every day: compares the versions that the guide uses with the latest ones, and keeps an issue open while a newer one is out. See [13 Releases and migration](../docs/en/13-releases-and-migration.md#how-this-guide-watches-for-new-versions).
- **[Copilot SDK drift](../.github/workflows/copilot-sdk-drift.yml)**, every Monday: runs L400-01 on Ubuntu, x64 and Arm, with the latest stable Microsoft Copilot SDK in each language. The versions are changed on the runner only.

The schedules are in UTC and avoid the start of the hour, because GitHub can delay scheduled runs at busy times, including the start of every hour. Scheduled workflows run only on the default branch. In a public repository, GitHub disables them when the repository has had no activity for 60 days, and in a fork they are disabled until you enable them ([GitHub Docs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)). To turn one on again, see [Enabling a workflow](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows#enabling-a-workflow).
