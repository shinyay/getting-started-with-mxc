---
name: mxc-lab-readiness
description: "Checks which hands-on labs of this MXC guide (L100-01 to L400-08, MXC v1.3.0) can run on this PC, and what the others still need: Windows build and edition, WSL, Windows Sandbox, hypervisor, Bubblewrap and network tools, user namespaces, Node.js, .NET, Rust and MXC's executor. It only reads the host: it starts no sandbox, changes nothing, and prints no user name, computer name or profile path. Use it before a workshop or a lab, when a lab fails at its first step, or when someone asks which labs a PC can run. Triggers: 'can I run the labs', 'lab prerequisites', 'is my PC ready for MXC', 'workshop setup check', 「ラボを実行できるか」「前提条件を確認して」「ハンズオンの準備はできているか」「この PC で MXC を試せるか」."
license: MIT
compatibility: "Runs in a clone of this repository, on Windows or Linux. Needs Node.js 22 or later, and no packages or administrator rights."
---

# MXC lab readiness

English | [日本語](SKILL.ja.md)

Tells, for each lab of this guide, whether this host is ready for it, needs a check or needs setup, and why, with a link to the lab's prerequisites. The script only reads the host.

## When to use it

- Before a workshop, or before someone starts a lab.
- When a lab fails at its first step, and the host may be the cause.
- When someone asks which labs their PC can run, or what to install first.

## Steps

1. From the root of the clone, run:

   ```sh
   node .github/skills/mxc-lab-readiness/scripts/readiness.mjs
   ```

   | Option | Use |
   |---|---|
   | `--lab <ID>` | Only these labs, each with all its details. Give an ID such as `L300-02` or a folder name; repeat the option, or separate IDs with commas |
   | `--sdk <list>` | The languages that will be used: `typescript`, `csharp` and `rust` (default: all three) |
   | `--probe` | Also ask MXC's executor: `wxc-exec.exe --probe` on Windows, `lxc-exec --available-backends` on Linux. Neither starts a workload. The executor comes from `MXC_EXECUTOR` or `PATH` |
   | `--lang ja` | The report in Japanese |
   | `--json` | JSON instead of text |

2. Read the exit code: 0 when no selected lab needs setup, 1 when one does, and 2 for a wrong argument, with the help on standard error.
3. When labs show Check only because the probe did not run, and MXC's executor is installed, run again with `--probe`.
4. Answer with the table of labs and, for the labs that matter to the user, the items marked Missing, Check or Warning, with the links that the report gives. Quote the report rather than stating minimum versions from memory: the report follows the lab READMEs.

## Rules

These rules protect the PC and the privacy of the person who runs the report. Follow them also when you check something by hand.

- Never run `wsb.exe`, not even `wsb list`. It starts the server of Windows Sandbox, which can stay for minutes without a sandbox, and MXC does not start a sandbox while it runs ([L400-07, When a step fails](../../../workshops/L400-07-windows-sandbox/README.md#when-a-step-fails)). The script tells whether Windows Sandbox is installed only from `WindowsSandbox.exe` in `System32` and the state of its optional feature, and lists `WindowsSandbox*` processes only to say that a sandbox is running. Never close a sandbox that you did not start.
- Never read or print values under `HKLM\SOFTWARE\Policies` or `HKCU`, and do not list other policy keys. For Copilot's managed settings, the script reports only whether the key `HKLM\SOFTWARE\Policies\GitHubCopilot` exists, whether it has values, and whether a value is named `sandbox` or starts with `sandbox.`; for `managed-settings.json`, only whether it sets `sandbox`.
- Show no user name, computer name or full profile path. The script replaces them with `<user>` and `<computer>`; keep the placeholders when you quote it, and use them in anything you add.
- Run nothing elevated, and change nothing: no installs, no Windows features, no `sysctl`, and no files outside a temporary folder. When a lab needs a change, point to the step in the lab's README, and let the user make it.

## What it reads

| Host | What the script reads |
|---|---|
| Windows | Four values of the `CurrentVersion` key (build, update, release and edition); the session, and whether it runs over SSH; whether a hypervisor runs, and three optional features through `Win32_OptionalFeature`; `WindowsSandbox.exe` and the names of `WindowsSandbox*` processes; `wsl.exe --version`; the C++ tools of Visual Studio through `vswhere.exe`; Copilot's policy key and `managed-settings.json`, as described above |
| Linux | `/etc/os-release`, the kernel and `/proc/version`; whether the script runs as root; the versions of Bubblewrap, slirp4netns and util-linux, and whether `nsenter` and iproute2 are installed; iptables, its backend and its lock file, ip6tables, `/dev/net/tun` and `nf_conntrack`; the settings of user namespaces under `/proc/sys`; Python 3, build tools and the OpenSSL headers; LXC and BusyBox's `udhcpc`; the C library; `/etc/github-copilot/managed-settings.json`, as described above |
| Both | Memory, CPU cores and the free space on the disk of the current folder; the versions of the Node.js that runs the script, the .NET SDKs, Rust, PowerShell 7 and curl; whether npm, rustup, Git and Copilot CLI are on `PATH` (Copilot CLI is not run, because it would write its logs); Rust and .NET in the default folders of their installers, such as `~/.cargo/bin` and `~/.dotnet`, when they are not on `PATH`, named in the report by such labels, never by their actual paths; MXC's executor, from `MXC_EXECUTOR` or `PATH`: on Windows, its version and whether the files that its backends need are beside it; on Linux, whether it can be run and whether its SHA-256 is that of `lxc-exec` in the v1.3.0 release |

The minimum versions and sizes come from [labs.json](scripts/labs.json), whose tests check each one against the Prerequisites section of its lab, and the Windows builds against [05 Setup](../../../docs/en/05-setup.md#windows).

## What was verified

- 24 tests with `node --test`, on Windows 11 Enterprise 26H2 (build 26300.10191, x64) with Node.js 22.24.0, and on Ubuntu 24.04 in WSL 2 with Node.js 22.22.0 and 24.13.1:
  - 15 host scenarios, among them Windows 11 Home, Windows Server, a running sandbox, Rust that is not on `PATH`, AppArmor's restriction on a GitHub runner, iptables-legacy and Alpine Linux, give the statuses that the lab READMEs lead to;
  - collecting the facts runs only version queries, the PowerShell script and the probe, never `wsb.exe`;
  - the PowerShell script reads value names under Copilot's policy key, never values or other keys;
  - the facts of the real host hold no path, user name or computer name, and the report's last pass removes any profile path that reaches it.
- 15 mutations of this skill's code and data, such as a hidden call to `wsb.exe`, a read of policy values, a report without its last pass, or a minimum that no longer matches its lab, each made a test fail; the files were restored and their SHA-256 compared.
- Real runs on 2026-12-26 on the PC used for this guide: on Windows, at CPU 28-57%, a report took 5.7-7.4 seconds, with `--probe` answered by `wxc-exec.exe` 1.3.0+6ed7dd96; in WSL, at a load average of 0.5-1.0, 2.0-4.0 seconds, with `--probe` answered by `lxc-exec` from the v1.3.0 release, matched by its SHA-256. None of the outputs held the user name, the computer name or a profile path. The PC had an unrelated corporate MDM policy for Copilot (not sandbox); the report said only that the device has managed settings for Copilot with no `sandbox` key, and that it is therefore not a test device for part 2 of L400-05.
- On a WSL host, the computer name can be a generic word such as `wsl`. The script does not replace such words, so that the report's own text, such as "WSL 2", stays intact.
