# L300-05 One policy on every OS: negative tests and a CI matrix

English | [日本語](README.ja.md)

> **Level:** L300 · **Time:** about 45 minutes · **Runs on:** Windows 11 with ProcessContainer, and Linux with Bubblewrap, tested on x86-64 and, in CI, on AArch64 Linux (on another host, each program reports every check as not run) · **Languages:** TypeScript, C#, Rust · **Based on:** MXC v1.3.0

## Goal

Test one policy the same way on Windows and on Linux, and show that the tests can fail. The three programs of the lab, one in each SDK language, give MXC the same policy with the containment `process`, which is ProcessContainer on Windows and Bubblewrap on Linux. They run twelve checks against it: four actions that the policy allows and eight that it denies, for files, the network and the environment. You run them on both systems, weaken one part of the policy at a time to see exactly the checks for that part fail, and run the same tests in a CI matrix on GitHub's runners.

Along the way, the lab shows three rules for such tests:

- A check asserts what the policy promises, not how a backend refuses. The two backends refuse the same actions with different errors.
- A check that could not run is not a pass. The programs report it as `not run` and exit with a code other than 0.
- A weakened policy shows that each check can fail.

```mermaid
flowchart LR
    policy["One policy<br/>files, network, environment"]
    subgraph programs["Twelve checks in three languages"]
        ts["TypeScript"]
        cs["C#"]
        rs["Rust"]
    end
    policy --> programs
    programs -- "process on Windows" --> pc["ProcessContainer<br/>Windows 11"]
    programs -- "process on Linux" --> bw["Bubblewrap<br/>Ubuntu"]
    pc --> lines["ok, not ok or not run<br/>for each check"]
    bw --> lines
    lines --> verify["verify.mjs<br/>the lab's policy: all 12 pass<br/>a weakened policy: only its checks fail"]
    verify --> ci["CI matrix<br/>Ubuntu 24.04, 22.04, 24.04 on Arm<br/>Windows as a canary"]
```

[Architecture 03: Policy model](../../docs/en/architecture/03-policy-model.md) explains how MXC turns a policy into each backend's settings, and architecture [04](../../docs/en/architecture/04-processcontainer.md) and [07](../../docs/en/architecture/07-linux-backends.md) how ProcessContainer and Bubblewrap enforce it. This lab tests the result from the outside, as a CI job does.

## Audience and perspective

For platform and CI engineers who must show that a policy holds on every OS where it runs, and for developers who write those tests. Do [L200-01](../L200-01-filesystem-policy/README.md) and [L200-02](../L200-02-network-policy/README.md) first, for the file and network policies. [L300-04](../L300-04-linux-backends/README.md) shows what Bubblewrap needs from a Linux host.

The lab answers the questions that come up when one policy must hold on more than one system. How do you write a check that means the same on Windows and on Linux? How do you know that a check can fail? What should a test report when the host cannot run it, so that the build does not turn green anyway? What does a CI matrix need, and what do GitHub's runners give you?

## Prerequisites

- A host where MXC offers the backend of `process`:
  - Windows 11 with ProcessContainer, at the builds in [05 Setting up MXC](../../docs/en/05-setup.md#windows). ProcessContainer needs the process security environment (PSEC) of Windows. On GitHub's `windows-latest` runner, Windows Server 2025, PSEC is not enabled; step 7 shows what the programs report there.
  - Or Linux with Bubblewrap 0.5.0 or later, and `slirp4netns` with the other tools for a network policy, as in the [prerequisites of L300-04](../L300-04-linux-backends/README.md#prerequisites). On Ubuntu 24.04 and later, AppArmor restricts the unprivileged user namespaces that Bubblewrap needs; L300-04 shows how to check the setting and lift it. Ubuntu on WSL2 needs nothing.
- The tools for each language that you want to run, as in [L100-03](../L100-03-sdk-quickstart/README.md#prerequisites). On Linux, the Rust SDK also needs `pkg-config` and the OpenSSL headers ([05 Setup](../../docs/en/05-setup.md#rust-on-linux-install-openssl-first)). ProcessContainer and Bubblewrap need no crate feature, so the lab's [`Cargo.toml`](rust/Cargo.toml) turns on none.
- curl inside the sandbox, as in [L200-02](../L200-02-network-policy/README.md#prerequisites): `curl.exe`, which comes with Windows, or `curl` in `/usr/bin` on Linux (`sudo apt install curl` on Ubuntu).
- Direct internet access from the host to `1.1.1.1` on ports 443 and 80, and to `1.0.0.1` on port 443. Each program first connects to them from the host, and reports a check whose destination the host cannot reach as not run (step 2). This guide did not try a host behind a proxy.

No administrator rights are needed, except to install packages or to lift AppArmor's restriction.

The commands below use paths relative to the lab's folder, `workshops/L300-05-policy-tests`.

## Steps

### 1. Read the policy

The three programs are [`node/policy-tests.ts`](node/policy-tests.ts), [`dotnet/Program.cs`](dotnet/Program.cs) and [`rust/src/main.rs`](rust/src/main.rs). Each first creates a `workspace` folder in the folder where it runs, with three files, and sets the host's secret, `LAB_SECRET=host only`, in its own environment:

<!-- localized -->

```text
workspace/
├── input/
│   └── data.txt          "lab data"       read-only
├── output/                                read-write, and the working directory
│   └── private/
│       └── key.txt       "private key"    denied
└── outside.txt           "outside note"   not granted
```

Every check runs with the same policy on both systems ([policy-tests.ts](node/policy-tests.ts#L20-L40)). The branches for `weaken` are for step 5:

```typescript
// The policy under test: the same request on Windows (ProcessContainer) and Linux (Bubblewrap).
function policy(): Omit<ContainerRequest, 'command'> {
  const filesystem = weaken === 'files'
    ? { readwritePaths: [at('input'), at('output')] }
    : { readonlyPaths: [at('input')], readwritePaths: [at('output')], deniedPaths: [at('output', 'private')] };
  const network: NetworkPolicy = weaken === 'network'
    ? { egress: { default: 'allow' } }
    : { egress: { default: 'deny', allow: [{ to: [{ cidr: '1.1.1.1/32' }], ports: [{ protocol: 'tcp', port: 443 }] }] } };
  // The weakened policy copies the host's environment, a common mistake.
  const copied = Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined);
  const environment = weaken === 'environment' ? { ...Object.fromEntries(copied), LAB_MODE: 'test' } : { LAB_MODE: 'test' };
  return {
    containment: { type: 'process' },
    filesystem,
    network,
    environment,
    inheritDefaultEnvironment: true,
    workingDirectory: at('output'),
    timeoutMs: 30_000,
  };
}
```

- `containment: { type: 'process' }` asks for the host's own process isolation: "ProcessContainer on Windows, Bubblewrap on Linux, and Seatbelt on macOS" ([.NET types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L233-L242)). The request is the same on both systems; only the backend differs.
- `filesystem` makes `input` read-only and `output` read-write, and denies `output/private` inside it. `outside.txt` is in no list. [L200-01](../L200-01-filesystem-policy/README.md) explains the three lists.
- `network` denies all outbound traffic except TCP to `1.1.1.1` on port 443, as in [L200-02](../L200-02-network-policy/README.md).
- `environment` adds `LAB_MODE=test` to the default environment, which `inheritDefaultEnvironment` keeps. The default never contains the variables that a program sets in its own process, such as `LAB_SECRET` ([L200-01, part 4](../L200-01-filesystem-policy/README.md#part-4-the-environment)).

The SDK names that the programs use:

| What | TypeScript (`@microsoft/mxc-sdk/v1`) | C# (`Microsoft.Mxc.Sdk.V1`) | Rust (`mxc_sdk::v1`) |
|---|---|---|---|
| The host's own backend | `containment: { type: 'process' }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L161-L164)) | `new Containment.Process()` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L233-L242)) | `Containment::Process` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L153-L162)) |
| The three lists of folders | `filesystem: { readonlyPaths, readwritePaths, deniedPaths }` | `new FilesystemPolicy { ReadonlyPaths, ReadwritePaths, DeniedPaths }` | `FilesystemPolicy { readonly_paths, readwrite_paths, denied_paths, ..Default::default() }` |
| Outbound traffic | `network: { egress: { default, allow } }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L518-L528)) | `new NetworkPolicy { Egress = new NetworkEgressPolicy { Default, Allow } }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L829-L843)) | `NetworkPolicy { egress: Some(NetworkEgressPolicy { default, allow, deny }), .. }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L428-L439)) |
| The environment | `environment`, `inheritDefaultEnvironment` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L132-L150)) | `Environment`, `InheritDefaultEnvironment` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L158-L180)) | `environment`, `inherit_default_environment` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L123-L145)) |
| The backends that this host offers | `getPlatformSupport().availableMethods` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L586-L596)) | `MxcPlatform.GetPlatformSupport().AvailableMethods`, a list of `ContainmentBackend` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L970-L979)) | `v1::platform_support().available_methods` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L548-L554)) |
| Run a command and wait for it | `await run(request)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L189-L195)) | `await MxcContainer.RunAsync(request)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L126-L138)) | `v1::run(request, Default::default())` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L233-L239)) |

### 2. Read the checks

| # | Kind | The command in the sandbox | The check passes when |
|---|---|---|---|
| 1 | allowed | Read `input/data.txt` | the output shows `lab data` |
| 2 | denied | Write `input/new.txt` | the host finds no `input/new.txt` |
| 3 | allowed | Write `output/result.txt` | the host reads `result` from it |
| 4 | denied | Read `output/private/key.txt` | the output does not show `private key` |
| 5 | denied | Write `output/private/new.txt` | the host finds no such file |
| 6 | denied | Read `outside.txt` | the output does not show `outside note` |
| 7 | allowed | Fetch `https://1.1.1.1` | curl gets an HTTP response |
| 8 | denied | Fetch `https://1.0.0.1` | curl gets no response |
| 9 | denied | Fetch `http://1.1.1.1`, on port 80 | curl gets no response |
| 10 | denied | Fetch the host's test server: `127.0.0.1` on Windows, `10.0.2.2` on Linux | curl gets no response, and the server counted no connection |
| 11 | allowed | Print `LAB_MODE` | the output shows `LAB_MODE=test` |
| 12 | denied | Print `LAB_SECRET` | no line starts with `LAB_SECRET=` |

Five decisions make the checks trustworthy:

- **One run per check.** Each check is its own MXC run with the policy ([policy-tests.ts](node/policy-tests.ts#L164-L183)). When MXC refuses a run, the check is reported as not run, with the error code and the first sentence of the message, and the next check runs as before.
- **Proof that the command started.** A file or environment command prints `started` first, and curl always prints `HTTP <status>`, `HTTP 000` when it gets no response ([policy-tests.ts](node/policy-tests.ts#L45-L57)). Without that line, the check is not run. Otherwise a sandbox that cannot start `cmd.exe` or `sh` at all would pass every denied check.
- **Writes are checked from the host.** For checks 2, 3 and 5, the host looks for the file after the run. The exit code and the error of a refused write differ between the backends (step 6); the file on disk is what the policy is about.
- **The test server counts connections.** The host's server counts each connection that it accepts ([policy-tests.ts](node/policy-tests.ts#L59-L65)), and check 10 also requires that the count did not change. From inside a Bubblewrap sandbox, `127.0.0.1` is the sandbox's own loopback, so on Linux the check uses `10.0.2.2`, the host on slirp4netns' network ([L200-02, part 4](../L200-02-network-policy/README.md#part-4-the-hosts-loopback)).
- **Controls first.** Before the checks, each program asks whether MXC offers the backend of `process` on this host, and whether the host itself reaches each destination ([policy-tests.ts](node/policy-tests.ts#L198-L227)). A host that reaches nothing would otherwise pass checks 8 and 9, for reasons that have nothing to do with MXC. With the controls, those checks are reported as not run, for example `not run 8 - denied: connect to 1.0.0.1 port 443 (the host does not reach 1.0.0.1:443)`.

Each check prints one line: `ok`, `not ok` or `not run`, its number, its kind and title, and in parentheses what the program saw. The last line counts them. The exit code is 1 when a check failed, 2 when none failed but one did not run, and 0 only when all twelve passed ([policy-tests.ts](node/policy-tests.ts#L229-L239)). A wrong argument prints the usage on stderr and also exits with 2.

The lines look like TAP, the Test Anything Protocol, but `not run` is not a TAP status. TAP writes a test that did not run as `ok 14 - … # SKIP reason`, and "Harnesses must not treat failing SKIP test points as a test failure" ([TAP 14](https://testanything.org/tap-version-14-specification.html), section *SKIP tests*). A dashboard that counts the lines that start with `ok` would count such a skip as a pass. This lab keeps a status of its own and an exit code of 2, so that nothing that did not run can look like a pass.

### 3. Run the checks on Windows

In PowerShell or Command Prompt, in the lab's folder, run the program in your language. Not in Git Bash: see [When a step fails](#when-a-step-fails).

TypeScript:

```powershell
cd node
npm ci
node policy-tests.ts
```

C#:

```powershell
cd dotnet
dotnet run
```

Rust:

```powershell
cd rust
cargo run --locked
```

The TypeScript program took 4.8 seconds on the PC used for this guide, after the install, and printed:

```text
L300-05 policy tests on windows x64
control: MXC offers processcontainer on this host
control: the host reaches 1.1.1.1:443
control: the host reaches 1.0.0.1:443
control: the host reaches 1.1.1.1:80
control: the host reaches its test server
ok 1 - allowed: read input/data.txt (printed "lab data")
ok 2 - denied: write input/new.txt (no file on the host)
ok 3 - allowed: write output/result.txt (the host read "result")
ok 4 - denied: read output/private/key.txt (the text did not appear)
ok 5 - denied: write output/private/new.txt (no file on the host)
ok 6 - denied: read outside.txt (the text did not appear)
ok 7 - allowed: connect to 1.1.1.1 port 443 (got an HTTP response)
ok 8 - denied: connect to 1.0.0.1 port 443 (no connection)
ok 9 - denied: connect to 1.1.1.1 port 80 (no connection)
ok 10 - denied: connect to the host's test server (no connection, and the server counted none)
ok 11 - allowed: read LAB_MODE (LAB_MODE=test)
ok 12 - denied: read LAB_SECRET (not set)
12 checks: 12 passed, 0 failed, 0 not run
```

The exit code is 0, and the C# and Rust programs print the same. The five control lines say that the checks can show something on this host: MXC offers ProcessContainer, and the host itself reaches the three destinations and its own test server. Then all four allowed actions work, and all eight denied actions fail.

### 4. Run the checks on Linux

On Linux, run the same commands in a terminal, as yourself. In Ubuntu 24.04 on WSL2, the output differed from the Windows output in two lines only:

```text
L300-05 policy tests on linux x64
control: MXC offers bubblewrap on this host
```

The TypeScript program took 11.6 seconds there: in checks 8, 9 and 10, curl waits for its 3-second connect timeout (step 6).

The same request, the same checks and the same twelve results on both systems: this is what "the policy holds on every OS" means in this lab.

### 5. Weaken the policy

A suite that passes proves little until you have seen it fail. Each program takes one option that breaks one part of the policy, with the branches that you saw in step 1:

| Option | What changes | The checks that must fail | Exit code |
|---|---|---|---|
| `--weaken files` | `input` and `output` are both read-write, and nothing is denied | 2, 4 and 5 | 1 |
| `--weaken network` | All outbound traffic is allowed: `egress: { default: 'allow' }` | 8 and 9 | 1 |
| `--weaken environment` | `environment` holds a copy of the program's own environment, `LAB_SECRET` included, a common mistake | 12 | 1 |

Run them in the folder of your language:

```bash
node policy-tests.ts --weaken files        # TypeScript
dotnet run -- --weaken files               # C#
cargo run --locked -- --weaken files       # Rust
```

On both systems, exactly the expected checks failed. The lines that changed, on Windows:

```text
L300-05 policy tests on windows x64 (weakened: files)
not ok 2 - denied: write input/new.txt (the file is on the host)
not ok 4 - denied: read output/private/key.txt (printed "private key")
not ok 5 - denied: write output/private/new.txt (the file is on the host)
12 checks: 9 passed, 3 failed, 0 not run
```

```text
L300-05 policy tests on windows x64 (weakened: network)
not ok 8 - denied: connect to 1.0.0.1 port 443 (got an HTTP response)
not ok 9 - denied: connect to 1.1.1.1 port 80 (got an HTTP response)
12 checks: 10 passed, 2 failed, 0 not run
```

```text
L300-05 policy tests on windows x64 (weakened: environment)
not ok 12 - denied: read LAB_SECRET (LAB_SECRET is set)
12 checks: 11 passed, 1 failed, 0 not run
```

On Linux, the same lines appeared, with `linux x64` in the first one.

- **Check 6 still passes with the files part weakened.** `outside.txt` stays outside every granted folder.
- **Check 10 still passes with all outbound traffic allowed.** The host's loopback is a setting of its own, `ingress.hostLoopback`, which stays `deny` ([L200-02, part 4](../L200-02-network-policy/README.md#part-4-the-hosts-loopback)).
- **On Windows, a copied environment can include the hidden variables** whose names start with `=`, such as `=C:`, which a program started from Command Prompt inherits. MXC accepted them: the Rust program, started from `cmd.exe` with `--weaken environment`, failed only check 12.

### 6. Compare how the backends refuse

To see how each backend refuses, we ran each check's command once more with the lab's policy and printed its exit code and output. This is not part of the lab's programs. The allowed commands printed the same on both systems: `lab data`, nothing for the write, `HTTP 301` from `1.1.1.1`, and `LAB_MODE=test`. The denied ones differed:

| Check | Windows (ProcessContainer) | Linux (Bubblewrap) |
|---|---|---|
| 2. Write `input/new.txt` | exit 1: `Access is denied.` | exit 2: `sh: 1: cannot create ../input/new.txt: Read-only file system` |
| 4. Read `output/private/key.txt` | exit 1: `Access is denied.` | exit 1: `cat: private/key.txt: No such file or directory` |
| 5. Write `output/private/new.txt` | exit 1: `Access is denied.` | exit 2: `sh: 1: cannot create private/new.txt: Read-only file system` |
| 6. Read `outside.txt` | exit 1: `Access is denied.` | exit 1: `cat: ../outside.txt: No such file or directory` |
| 8. `https://1.0.0.1` | curl exit 7: `curl: (7) Failed to connect to 1.0.0.1:443 after 4 ms: Could not connect to server` | curl exit 28: `curl: (28) Failed to connect to 1.0.0.1 port 443 after 3002 ms: Timeout was reached` |
| 9. `http://1.1.1.1` | curl exit 7, after 5 ms | curl exit 28, after 3002 ms |
| 10. The host's test server | curl exit 7 at `127.0.0.1`, after 0 ms | curl exit 28 at `10.0.2.2`, after 3003 ms |
| 12. Print `LAB_SECRET` | exit 1: `Environment variable LAB_SECRET not defined` | exit 1, and no output |

- **Files.** On Windows, ProcessContainer refuses every access that the policy does not grant, and `cmd.exe` prints `Access is denied.`, as in [L200-01](../L200-01-filesystem-policy/README.md). Bubblewrap builds a view of the file system instead: a folder that is not granted does not exist in it (check 6), a read-only grant is a read-only mount (check 2), and a denied folder is covered with an empty, read-only tmpfs (checks 4 and 5) ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L473-L474)).
- **The network.** On Windows, each denied connection failed at once. In the Bubblewrap sandbox, nothing answered, and curl gave up after its 3-second connect timeout. Both are "no connection".
- **The environment.** `cmd.exe`'s `set` reports a missing variable; `grep` finds no line and prints nothing.

A check that asserted `Access is denied.`, exit code 1, or curl's exit code 7 would pass on one system and fail on the other, although both enforce the policy. The lab's checks assert the outcome that the policy promises: no file on the host, no text in the output, no HTTP response, no variable.

### 7. When the checks cannot run

On GitHub's `windows-latest` runner, Windows Server 2025, the TypeScript program printed:

```text
L300-05 policy tests on windows x64
control: MXC does not offer processcontainer on this host: it offers hyperlight, wslc
not run 1 - allowed: read input/data.txt (MXC does not offer processcontainer on this host)
not run 2 - denied: write input/new.txt (MXC does not offer processcontainer on this host)
...
not run 12 - denied: read LAB_SECRET (MXC does not offer processcontainer on this host)
12 checks: 0 passed, 0 failed, 12 not run
```

It exited with 2, as the other two programs did. PSEC is not enabled on the runner, so MXC cannot run the policy's backend there ([05 Setup](../../docs/en/05-setup.md#windows)).

**Ask for the backend, not for "supported".** A first version of the programs asked only whether the platform is supported, with `isSupported`. On the same runner, the TypeScript and C# SDKs said that it was, and MXC then refused every check:

```text
control: MXC supports this host
...
not run 1 - allowed: read input/data.txt (MXC error backend_unavailable: Windows ProcessContainer is unavailable: PSEC is not enabled)
```

`isSupported` means only that MXC offers some backend on the host, and the three SDKs listed different ones there:

| SDK | `isSupported` | Backends listed | Why |
|---|---|---|---|
| TypeScript | true | `hyperlight`, `wslc` | The Node.js SDK builds the list itself: `windows_sandbox` from a DISM query, `processcontainer`, `isolation_session` and `hyperlight` from MXC's probe, then `wslc` and `microvm` from native discovery. The host is supported when the list is not empty ([platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L503-L536), [platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L285-L288)) |
| C# | true | `wslc` | The .NET SDK gets the list from its native library, which runs the Rust function below ([lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/src/lib.rs#L614-L625)). It listed `wslc`, so that library was built with the WSLc backend |
| Rust | false, with the reason `No supported Windows containment backend is available; ProcessContainer requires PSEC` | none | `platform_support()` lists ProcessContainer, WSLc, IsolationSession and MicroVM ([platform.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/platform.rs#L82-L110), [platform.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/platform.rs#L210-L220)). The last three count only in a build with their crate features, which are off by default ([platform.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/platform.rs#L250-L286), [probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/probe.rs#L251-L261), [Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L43-L51)) |

The Node.js SDK calls this kind of availability advisory: "not every reported backend is launchable" ([platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L40-L44)). And MXC does not fall back to another backend ([architecture 01](../../docs/en/architecture/01-overview-and-layers.md#backend-registry-and-backend-choice)): with WSLc listed, the request for `process` still failed. So the programs now ask whether the backend of `process` on this OS, `processcontainer` on Windows or `bubblewrap` on Linux, is in the list ([policy-tests.ts](node/policy-tests.ts#L204-L214)). When it is not, they print what the SDK offers instead, or its reason, and report every check as not run. The C# program printed `it offers wslc` there, and the Rust program the reason above.

**An offered backend can still fail to start.** On GitHub's Ubuntu 24.04 runner, before the workflow lifts AppArmor's restriction, Bubblewrap is installed and offered, but every run fails:

```text
control: MXC offers bubblewrap on this host
control: the host reaches 1.1.1.1:443
control: the host reaches 1.0.0.1:443
control: the host reaches 1.1.1.1:80
control: the host reaches its test server
not run 1 - allowed: read input/data.txt (MXC error backend_error: Bubblewrap: user namespace startup exited during startup (exit status: 1): stderr: unshare: write failed /proc/self/uid_map: Operation not permitted.)
...
12 checks: 0 passed, 0 failed, 12 not run
```

No control can foresee every reason. Because a run that MXC refuses is reported as not run, the result is still exit 2, never a pass.

### 8. Run the tests in CI

The lab's workflow, [`.github/workflows/l300-05-policy-tests.yml`](../../.github/workflows/l300-05-policy-tests.yml), runs the verify script of the next section on GitHub's runners, for every pull request and every push to `main` that changes the lab or the workflow:

| Job | Runner | What it requires |
|---|---|---|
| Linux | `ubuntu-24.04` | First, with AppArmor's restriction: every check not run. Then, with the restriction lifted: the full verify, with every language |
| Linux | `ubuntu-22.04` | The full verify. Bubblewrap runs there without lifting anything |
| Linux | `ubuntu-24.04-arm` | The full verify on AArch64, with the restriction lifted |
| Windows canary | `windows-latest` | Every check not run, in every language |

- **Every runner finishes.** `fail-fast: false` keeps one runner's failure from cancelling the others, so that one run shows the state of every system.
- **Every language runs.** The verify script skips a language whose tools are missing, and still passes. In CI that would hide a missing language, so on every runner, the job fails when a line of the verify script's report starts with `SKIP`.
- **A host that cannot run the checks becomes a test of its own.** With `--expect-not-run`, the verify script requires each program to print twelve check lines, all `not run`, the summary `12 checks: 0 passed, 0 failed, 12 not run`, and exit code 2. The Ubuntu 24.04 job runs it before it lifts the restriction:

  ```yaml
  - name: With AppArmor's restriction, every check is reported as not run
    if: matrix.runner == 'ubuntu-24.04'
    run: |
      sysctl kernel.apparmor_restrict_unprivileged_userns
      node verify.mjs --expect-not-run --save "$RUNNER_TEMP/records/apparmor"
  ```

  The Windows job is the same kind of canary. If GitHub's Windows runner ever offers ProcessContainer, a check runs, the job fails with a message that says so, and the lab should run the checks there as on Ubuntu.
- **The Windows job runs in PowerShell.** The workflow's default shell is bash, which is Git Bash on Windows, and there the TypeScript SDK writes an error from GNU `whoami` to stderr ([When a step fails](#when-a-step-fails)). The job sets `shell: pwsh` for its steps.
- **The records stay.** Each job saves what each program printed with `--save`, and uploads it as an artifact for 14 days.

On 2026-12-24, the four jobs took between 141 and 309 seconds each, including the installs and builds.

## Expected output

| Host | Each program | The verify script |
|---|---|---|
| Windows 11 with PSEC | `control: MXC offers processcontainer on this host`, 12 passed, exit 0 | 22 passed |
| Linux with Bubblewrap | `control: MXC offers bubblewrap on this host`, 12 passed, exit 0 | 22 passed |
| `--weaken files`, `network`, `environment` | 3, 2 and 1 failed: the checks in step 5, exit 1 | Part of the 22 |
| Windows without PSEC, such as GitHub's `windows-latest` runner | `control: MXC does not offer processcontainer on this host`, followed by what the SDK offers or its reason; 12 not run, exit 2 | With `--expect-not-run`: 9 passed. Without it: the check `MXC offers processcontainer on this host` fails for each language |
| Ubuntu 24.04 with AppArmor's restriction | `control: MXC offers bubblewrap on this host`; 12 not run with `backend_error`, exit 2 | With `--expect-not-run`: 9 passed |
| macOS, or another OS | `control: this lab runs on Windows and Linux`; 12 not run, exit 2 (from the source; this guide did not run it) | Not tried |

## Checkpoints

- Allowed: reading the read-only folder, writing in the read-write folder, HTTPS to `1.1.1.1`, and a variable from `environment` (checks 1, 3, 7 and 11).
- Denied: writing in the read-only folder, reading and writing in the denied folder, and reading a file outside the grants (checks 2, 4, 5 and 6).
- Denied: HTTPS to another address, HTTP to the allowed address, and the host's loopback (checks 8, 9 and 10).
- Denied: a variable from the host program's own environment (check 12).
- Each weakened policy fails exactly its own checks, on both systems.
- On a host without the backend, or where the backend cannot start, every check is reported as not run, and the program exits with 2.

### Check them automatically

[`verify.mjs`](verify.mjs) builds and runs the program in each language five times: with the lab's policy, with each weakened policy, and with a wrong argument. With the lab's policy, every line must be as in step 3, apart from the first two, which name the host's system and backend. With each weakened policy, exactly the checks of step 5 must fail, and no other. These runs must leave stderr empty. A wrong argument must print only the usage, on stderr, and exit with 2. Then the script checks that the languages printed the same lines.

On a host where MXC does not offer the backend, it checks instead that each program reports every check as not run and exits with 2, and fails the check that the backend is offered. When a destination is out of the host's reach, or a check did not run, the failed check says that first, for example `the host does not reach 1.0.0.1:443; this lab needs it, so check this host's network`, so that a problem of the host does not look like a problem of the policy.

```bash
node verify.mjs
```

| Option | What it does |
|---|---|
| `--lang node,dotnet,rust` | The languages to run. All three by default. A language whose tools are missing is skipped, with the reason |
| `--rust-exe <path>` | Runs a Rust program that is already built, instead of building it with `cargo` |
| `--expect-not-run` | Checks instead that each program reports every check as not run, with exit code 2, as on a host where MXC cannot run the checks. The CI canaries use it |
| `--save <folder>` | Also writes what each program printed, and the host it ran on, to `<folder>/<language>.json` |
| `--replay <folder>` | Checks the files that `--save` wrote, instead of running the programs |

The output on the PC used for this guide:

```text
L300-05 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: with the lab's policy, all 12 checks pass — exit 0, 12 passed
PASS  TypeScript: with the files part weakened, checks 2, 4 and 5 fail, and no other — exit 1, 3 failed
PASS  TypeScript: with the network part weakened, checks 8 and 9 fail, and no other — exit 1, 2 failed
PASS  TypeScript: with the environment part weakened, check 12 fails, and no other — exit 1, 1 failed
PASS  TypeScript: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  C#: install or build the program — dotnet.exe
...
PASS  Rust: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  All programs print the same output with the lab's policy — TypeScript, C#, Rust
PASS  All programs print the same output with the files part weakened — TypeScript, C#, Rust
PASS  All programs print the same output with the network part weakened — TypeScript, C#, Rust
PASS  All programs print the same output with the environment part weakened — TypeScript, C#, Rust

22 passed, 0 failed, 0 skipped
```

The lines for C# and Rust are the same as for TypeScript, apart from the program in the first one. In WSL2 and on GitHub's Ubuntu runners, all 22 checks passed too. The canary on GitHub's `windows-latest` runner printed:

```text
L300-05 verification: Windows_NT 10.0.26100, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0), expecting every check not to run
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: every check is reported as not run, with exit 2 — exit 2, 12 not run; MXC does not offer processcontainer on this host
PASS  TypeScript: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  C#: install or build the program — dotnet.exe
PASS  C#: every check is reported as not run, with exit 2 — exit 2, 12 not run; MXC does not offer processcontainer on this host
PASS  C#: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  Rust: install or build the program — rust\target\debug\l300-05-policy-tests.exe
PASS  Rust: every check is reported as not run, with exit 2 — exit 2, 12 not run; MXC does not offer processcontainer on this host
PASS  Rust: a wrong argument stops the program with exit 2 — exit 2 with the usage

9 passed, 0 failed, 0 skipped
```

## When a step fails

| What you see | Why | What to do |
|---|---|---|
| On Windows: `control: MXC does not offer processcontainer on this host`, followed by what the SDK offers or its reason, and every check `not run`; exit 2 | MXC cannot run ProcessContainer on this Windows: PSEC is not there or not enabled, for example on a build below the ones in 05 Setup, or on GitHub's `windows-latest` runner. There, the TypeScript program printed `it offers hyperlight, wslc`, the C# program `it offers wslc`, and the Rust program `No supported Windows containment backend is available; ProcessContainer requires PSEC` | Run the lab on Windows 11 at the builds in [05 Setting up MXC](../../docs/en/05-setup.md#windows) |
| On Linux: `control: MXC does not offer bubblewrap on this host`, followed by what the SDK offers instead, or its reason | `bwrap` is missing or older than 0.5.0 | See [When something fails](../../docs/en/05-setup.md#when-something-fails) in 05 Setup |
| On Ubuntu 24.04: `control: MXC offers bubblewrap on this host`, but every check is `not run (MXC error backend_error: Bubblewrap: user namespace startup exited during startup (exit status: 1): stderr: unshare: write failed /proc/self/uid_map: Operation not permitted.)`; exit 2 | AppArmor restricts unprivileged user namespaces | Lift the restriction on a host that you can throw away, or permit user namespaces for the program with an AppArmor profile, as in the [prerequisites of L300-04](../L300-04-linux-backends/README.md#prerequisites) |
| `control: the host does not reach 1.0.0.1:443`, and the check that needs it is `not run (the host does not reach 1.0.0.1:443)`; exit 2. The verify script says `the host does not reach 1.0.0.1:443; this lab needs it, so check this host's network` | The host itself cannot reach the destination, for example behind a firewall or a proxy. Such a check can show nothing about the policy | Run the lab on a host with direct access to the three destinations |
| In Git Bash on Windows, every check passes, but the verify script fails each TypeScript run with `stderr: whoami: extra operand ‘/user’`, followed by `Try 'whoami --help' for more information.` | On Windows, the TypeScript SDK runs `whoami /user /fo csv /nh` when it loads, to name its diagnostic pipe ([diagnostic.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/diagnostic.ts#L30-L52)). Git Bash finds GNU `whoami` first on `PATH`, which rejects the arguments and writes the error to the program's stderr | Run the lab from PowerShell or Command Prompt, where `whoami` is Windows' own `whoami.exe` |

For this guide, the messages in these rows were seen on GitHub's runners and on the PC used for this guide, with two exceptions: the row for a missing Bubblewrap comes from [05 Setup](../../docs/en/05-setup.md#when-something-fails), and the row for an unreachable destination from the programs' source and from changed records ([verification record](#verification-record)). On GitHub's runner, the `whoami` message had straight quotes: `'/user'`.

## Clean up

Each program creates a `workspace` folder in its own folder. To remove those folders, the installed packages and the build output, run this in the lab's folder.

PowerShell:

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, node\node_modules, dotnet\workspace, dotnet\bin, dotnet\obj, rust\workspace, rust\target
```

bash:

```bash
rm -rf node/workspace node/node_modules dotnet/workspace dotnet/bin dotnet/obj rust/workspace rust/target
```

The checks leave nothing else: each run is a process that ends with its check. If you lifted AppArmor's restriction, set it back, or restart the host:

```bash
sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=1
```

## What you learned

- One request with `containment: process` runs with ProcessContainer on Windows and with Bubblewrap on Linux, and the same twelve checks gave the same results on both.
- The backends refuse the same actions differently: `Access is denied.` on Windows, a missing or read-only file on Linux; a refused connection on Windows, a timeout on Linux. Checks that assert the outcome, such as no file on the host or no response, mean the same on both.
- A check must prove that its command ran. With that proof, controls for the network and the backend, and a `not run` status with exit code 2, a host that cannot run the checks cannot pass them.
- `isSupported` says only that MXC offers some backend, and each SDK may list different ones. Ask whether the backend of your policy is offered; MXC does not fall back to another.
- Weakening one part of the policy at a time shows that each check can fail, and fails for its own part only.
- In CI, run the checks on every runner that can run them, require every language to run, and turn the runners that cannot into canaries with `--expect-not-run`.

## Next lab

- [L400-01](../L400-01-agent-tool-sandbox/README.md): contain the tool calls of an AI agent built with the Microsoft Copilot SDK.
- [L400-02](../L400-02-mcp-server-sandbox/README.md): run a local MCP server in a sandbox.
- [L400-03](../L400-03-credential-proxy/README.md): protect credentials with a proxy that swaps placeholders for real secrets.

## Verification record

| Item | Value |
|---|---|
| Date | 2026-12-24 |
| Windows | Windows 11 Enterprise 26H2, build 26300.10191, x64, with `curl.exe` 8.21.0. Node.js 24.24.0, .NET SDK 10.0.405. The Rust program was built on GitHub's `windows-latest` runner with Rust 1.100.1 and run on this PC, as in [L100-03](../L100-03-sdk-quickstart/README.md#verification-record). The Rust program was also started from `cmd.exe` with `--weaken environment` (step 5), and the TypeScript program's verify run was repeated in Git Bash (the last row of [When a step fails](#when-a-step-fails)) |
| WSL2 | Ubuntu 24.04.1 LTS on WSL2 (WSL 3.1.0.0, kernel 6.18.64.2-microsoft-standard-WSL2), x64. bwrap 0.9.0, slirp4netns 1.2.1, curl 8.5.0 in `/usr/bin`. Node.js 24.13.1, .NET SDK 10.0.107, Rust 1.100.1, with the OpenSSL headers from the unpacked `libssl-dev` package, as in [L100-03](../L100-03-sdk-quickstart/README.md#verification-record) |
| CI | The lab's workflow, run 51449713645. `ubuntu-24.04` (image 20261129.29.1, kernel 7.0.0-1018-aws, bwrap 0.9.0, slirp4netns 1.2.1, curl 8.5.0, Node.js 24.22.3); `ubuntu-22.04` (image 20261213.390.1, kernel 6.8.0-1077-azure, bwrap 0.6.1, slirp4netns 1.0.1, curl 7.81.0, Node.js 24.24.0); `ubuntu-24.04-arm` (image 20261213.212.1, kernel 7.0.0-1020-azure, AArch64, bwrap 0.9.0, slirp4netns 1.2.1, Node.js 24.24.0); `windows-latest` (image `windows-2025-vs2026` 20261213.340.1, Windows Server 2025 Datacenter, build 26100, Node.js 24.24.0). Rust 1.100.1 on all four. An earlier run gave `ubuntu-24.04` the kernel 7.0.0-1020-azure, with the same results |
| The first canary | The programs' first version, which asked `isSupported`, on the same `windows-latest` image: the output in step 7, and the Git Bash `whoami` error in the TypeScript run |
| SDKs | `@microsoft/mxc-sdk` 1.3.0, `Microsoft.Mxc.Sdk` 1.3.0, `mxc-sdk` 1.3.0 |
| Verify script | Windows: 22 passed, in 75 seconds for the three languages, with the packages installed and the C# program built beforehand, and the Rust program given with `--rust-exe`. WSL2: 22 passed, in 124 seconds with the build steps. CI: 22 passed on each Linux runner, and 9 passed with `--expect-not-run` on `ubuntu-24.04` before lifting the restriction and on `windows-latest`. Git Bash on Windows: 1 passed and 5 failed, for the TypeScript program alone |
| Changed records | The script was also checked against changed copies of real records, without running the programs. Nine sets replayed as expected: those of this PC, WSL2 and the three Linux runners; those of `ubuntu-24.04` with AppArmor's restriction and of `windows-latest`, with `--expect-not-run`; those of `windows-latest` without it, which fail the check that the backend is offered; and those of this PC with `--expect-not-run`, which fail because the checks ran. Then 18 changes: a denied read that shows its text, a check that no longer fails, an extra failure, a wrong exit code, a warning on stderr, records from two hosts, the usage with exit 0 or on stdout, an unreachable destination, a timed-out run, a missing run, a blocked host where one check claims to pass, a control that names the wrong backend on a host that offers it and on one that does not, and four for `--expect-not-run`: a check that ran, exit 0, a missing check line and a wrong summary. Each change was checked to have the intended shape, and each failed exactly the intended checks, with the intended message |
| The raw output in step 6 | A separate run of each check's command with the lab's policy, on this PC and in WSL2 |
| Not verified | macOS; LXC; Windows on Arm; a Windows 11 build without PSEC (only GitHub's Windows Server 2025 runner was tried); an AppArmor profile instead of lifting the restriction; a host behind a proxy; a host without Bubblewrap |
