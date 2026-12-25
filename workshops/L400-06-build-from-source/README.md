# L400-06 Build MXC from source and trace its internals

English | [日本語](README.ja.md)

> **Level:** L400 · **Time:** about 90 minutes, of which the builds and tests take about 10 minutes on Linux and 6 minutes on Windows · **Runs on:** Linux (Ubuntu 24.04, natively or in WSL 2; tested on x86-64 and Arm) for parts 1 to 3, and Windows 11 x64 with ProcessContainer for part 4 · **Languages:** TypeScript, C#, Rust · **Based on:** MXC v1.3.0 (`6ed7dd9`)

## Goal

The earlier labs used MXC as it is released: the npm, NuGet and crates.io packages, and the executors inside them. This lab builds MXC v1.3.0 from its source with the project's own scripts, and uses that build to answer three questions:

1. Which line of code printed each line of `lxc-exec --debug`, and each argument that MXC passes to `bwrap`?
2. What does it take to change the engine: a test that fails first, a change that makes it pass, and a sandbox that shows the change?
3. How do the three SDKs use your build instead of the released one?

The change is small, and you can see it from inside a sandbox. When a request sets no environment, the Bubblewrap backend gives the sandbox a default block, which `default_env` builds from `PATH`, `TERM` and, when one resolves, `HOME` ([bwrap_command.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L742-L759)). The lab's patch adds `MXC_BUILT_FROM_SOURCE=1` to that block. A workload that prints `marker=${MXC_BUILT_FROM_SOURCE:-unset}` then prints `marker=1` with your build, and `marker=unset` with the released one.

The lab has four parts. Parts 1 to 3 run on Linux, one after the other. Part 4 does the same on Windows, and stands on its own.

```mermaid
flowchart TB
    subgraph P1["Part 1: Build (Linux)"]
        direction LR
        S1["1. Clone v1.3.0"] --> S2["2. The pinned Rust"] --> S3["3. bash build.sh --debug"]
    end
    subgraph P2["Part 2: Read (Linux)"]
        direction LR
        S4["4. Yours and the released one"] --> S5["5. Trace --debug"] --> S6["6. The bwrap arguments"] --> S7["7. The engine of each SDK"]
    end
    subgraph P3["Part 3: Change (Linux)"]
        direction LR
        S8["8. A red test"] --> S9["9. Green"] --> S10["10. Rebuild: marker=1"] --> S11["11-13. Your build in TypeScript, C# and Rust"] --> S14["14-15. Strict tests, fmt and clippy"] --> S16["16. Undo"]
    end
    subgraph P4["Part 4: Windows"]
        direction LR
        S17["17. build.bat --debug --x64"] --> S18["18. Trace wxc-exec --debug"] --> S19["19. Compare --probe"]
    end
    P1 --> P2 --> P3
```

## Audience and perspective

For contributors and experts who need to know what MXC does beyond its documents: developers who debug a sandbox that behaves unexpectedly, who want to propose a change to MXC, or who must check that a build of MXC behaves like the released one. Do [L100-03](../L100-03-sdk-quickstart/README.md) first for the three SDKs, and [L300-04](../L300-04-linux-backends/README.md) for the Bubblewrap backend. [13 Walking through the source](../../docs/en/architecture/13-walking-through-the-source.md) is the map of the code that this lab visits.

The lab answers these questions. What do you need to build MXC, and what do its scripts do? Which code wrote each debug line and each `bwrap` argument? How do you test a change to the engine, and how do you know that a sandbox runs your build? Which tests pass without running anything? What does a build from `build.bat` leave out, compared with the released executor?

## Prerequisites

### Linux, for parts 1 to 3

- Ubuntu 24.04 on x86-64 or Arm, natively or in WSL 2, with about 6 GB of free disk. The clone takes 45 MB, and 5.3 GB at the end of the lab, mostly in `src/target`.
- These packages:

  ```bash
  sudo apt update
  sudo apt install git build-essential python3 pkg-config libssl-dev bubblewrap
  ```

  `build-essential` gives Cargo a C compiler and linker. With `python3`, it also builds `node-pty` when npm installs the TypeScript SDK in step 4 ([05 Setting up MXC](../../docs/en/05-setup.md#typescript-on-linux-install-the-c-build-tools-first)). `pkg-config` and `libssl-dev` let Cargo build the OpenSSL bindings of the engine ([05 Setting up MXC](../../docs/en/05-setup.md#rust-on-linux-install-openssl-first)). Neither `build.sh` nor the build section of [CONTRIBUTING.md](https://github.com/microsoft/mxc/blob/v1.3.0/CONTRIBUTING.md?plain=1#L206-L226) lists these packages. On GitHub's Ubuntu 24.04 runners, the lab's workflow installed `bubblewrap libssl-dev pkg-config`, and the others were already there.
- Rust through rustup (<https://rustup.rs/>). Step 2 shows why: the clone pins its own version of Rust, and rustup installs it.
- Node.js 24 or later with npm, which MXC's README asks for ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L166-L171)), and the .NET 8 SDK or later for the C# program.
- On native Ubuntu 24.04 and later, AppArmor blocks the user namespaces that Bubblewrap needs, as described in the [prerequisites of L300-04](../L300-04-linux-backends/README.md#prerequisites). WSL 2 does not have that setting.
- You do not need `liblxc-dev`. `build.sh` warns when it is missing ([build.sh](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L60-L63)), but the build succeeded without it in WSL 2 and on GitHub's runners.

### Windows, for part 4

- Windows 11 x64 where MXC offers ProcessContainer, as in the [prerequisites of L100-01](../L100-01-run-with-wxc-exec/README.md#prerequisites), with Git and Node.js 24 or later.
- To build with `build.bat`: Rust through rustup with the MSVC build tools, as in the [prerequisites of L100-03](../L100-03-sdk-quickstart/README.md#prerequisites); the .NET 10 SDK, because [global.json](https://github.com/microsoft/mxc/blob/v1.3.0/global.json#L2-L6) asks for 10.0.100 or a later feature band, without previews; and npm.
- Or let GitHub build it. Fork this guide's repository, enable Actions in the fork, and start the workflow **L400-06 Build from source** with **Run workflow**. Its Windows job runs `build.bat` twice and uploads the artifact `l400-06-windows-builds`, which GitHub keeps for 14 days. It holds `default\wxc-exec.exe`, from `build.bat --debug --x64`, and `features\wxc-exec.exe`, from the same with `--with-isolation-session --with-hyperlight`. You still clone MXC, because step 18 reads its source, and you give the downloaded build to the commands and to the verify script.

You need no administrator rights on Windows. On Linux, you need `sudo` only for `apt`.

The commands for Linux are for bash. In each new terminal, run this once in the lab's folder, `workshops/L400-06-build-from-source`:

```bash
export LAB="$PWD" MXC="$HOME/mxc"
```

In the outputs, `<you>` stands for your user name, and `<lab>` for the lab's folder.

## Steps

### Part 1: Build

#### 1. Clone v1.3.0

```bash
git clone --depth 1 --branch v1.3.0 https://github.com/microsoft/mxc "$MXC"
git -C "$MXC" rev-parse HEAD
```

```text
Cloning into '/home/<you>/mxc'...
Note: switching to '6ed7dd96129b1acce9abcf612a353e5ef93cf20c'.

You are in 'detached HEAD' state. You can look around, make experimental
changes and commit them, and you can discard any commits you make in this
state without impacting any branches by switching back to a branch.

If you want to create a new branch to retain commits you create, you may
do so (now or later) by using -c with the switch command. Example:

  git switch -c <new-branch-name>

Or undo this operation with:

  git switch -

Turn off this advice by setting config variable advice.detachedHead to false

6ed7dd96129b1acce9abcf612a353e5ef93cf20c
```

On GitHub's runners, Git 2.56.1 also printed `warning: refs/tags/v1.3.0 a11aa50acc78fb03c727be945058a42c6df2ec6f is not a commit!` after the first line. Git 2.43.0 in WSL 2 did not. `a11aa50` is the annotated tag object of v1.3.0, which points to the commit `6ed7dd9`, so the clone is right.

#### 2. Let rustup pick the pinned Rust

```bash
cd "$MXC/src"
rustc --version
```

```text
rustc 1.93.1 (01f6ddf75 2026-02-11)
```

[src/rust-toolchain.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/rust-toolchain.toml#L28-L31) pins the channel `1.93`, with `clippy` and `rustfmt`. Below `src`, rustup uses that version, whatever your default is. The file gives the reason: "clippy lints can appear, be downgraded, be reworded, or change defaults between Rust releases", and a newer toolchain could pass locally and still fail in MXC's CI ([L9-L15](https://github.com/microsoft/mxc/blob/v1.3.0/src/rust-toolchain.toml#L9-L15)). To use another version once, run `cargo +<channel>` ([L25](https://github.com/microsoft/mxc/blob/v1.3.0/src/rust-toolchain.toml#L25)).

The first time, rustup also downloads 1.93. On GitHub's runners, that happened when `build.sh` ran Cargo, and rustup printed these lines first:

```text
info: syncing channel updates for 1.93-x86_64-unknown-linux-gnu
info: latest update on 2026-02-12 for version 1.93.1 (01f6ddf75 2026-02-11)
info: downloading 5 components
warn: the missing active toolchain `1.93-x86_64-unknown-linux-gnu` has been auto-installed
warn: this might cause rustup commands to take longer time to finish than expected
info: you may opt out with `RUSTUP_AUTO_INSTALL=0` or `rustup set auto-install disable`
```

The lab's own `rust` folder is outside `src`, so its program builds with your default Rust.

#### 3. Build with build.sh

MXC's README and CONTRIBUTING.md run `./build.sh` ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L181-L185), [CONTRIBUTING.md](https://github.com/microsoft/mxc/blob/v1.3.0/CONTRIBUTING.md?plain=1#L219-L226)). In v1.3.0, that fails, with exit code 126:

```bash
cd "$MXC"
./build.sh --debug
```

```text
bash: ./build.sh: Permission denied
```

Git stores the script without the executable bit, unlike `build-mac.sh`. Git separates the file names below with a tab, shown here as two spaces:

```bash
git ls-files -s build.sh build-mac.sh
```

```text
100755 933fb5849757e5b6a2d7d3d6066171f7527e231e 0  build-mac.sh
100644 747cc6dba2a8714ef299cea5f43f44b2787b97d0 0  build.sh
```

Run it with bash. `--debug` builds the debug profile, whose symbols the later steps use:

```bash
bash build.sh --debug
```

The output, without the lines in which Cargo downloads, compiles or checks crates:

```text
=== Checking prerequisites ===
Warning: liblxc-dev (or lxc-devel) not found. LXC bindings may fail to compile.
Install with: sudo apt install liblxc-dev (Debian/Ubuntu) or sudo dnf install lxc-devel (Fedora)

=== Building Rust binaries (debug) ===
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 1m 10s
  Check formatting
  Check linting
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 1m 38s
Rust build complete.

=== Building TypeScript SDK ===

added 19 packages, and audited 20 packages in 4s

6 packages are looking for funding
  run `npm fund` for details

found 0 vulnerabilities

> @microsoft/mxc-sdk@1.3.0 build
> tsc


=== Build complete ===
Binary location: /home/<you>/mxc/src/target/debug/lxc-exec
```

The build took 183 seconds in WSL 2, and 83 to 84 seconds on GitHub's runners. What `build.sh` does:

| Lines | What they do |
|---|---|
| [L52-L63](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L52-L63) | Checks that Cargo is installed, and warns when `liblxc-dev` is missing |
| [L70-L88](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L70-L88) | `cargo build -p mxc-sdk -p lxc -p unix_test_proxy -p mxc_ffi`, in the debug profile with `--debug`. Features only with `--with-hyperlight` ([L77-L82](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L77-L82)) |
| [L90-L91](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L90-L91) | `cargo fmt --all -- --check` |
| [L93-L96](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L93-L96) | `cargo clippy` of the same packages, with `--all-targets`, the same features and `-D warnings` |
| [L100-L141](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L100-L141) | Copies `lxc-exec`, `unix-test-proxy` and `libmxc_ffi.so` into `sdk/node/bin/<arch>` |
| [L143-L150](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L143-L150) | `npm install --ignore-scripts`, whose failure is ignored, and `npm run build` in `sdk/node` |

A debug build is large: `src/target/debug/lxc-exec` has 95,719,680 bytes and `libmxc_ffi.so` 92,516,256 bytes, against 12,862,304 and 8,561,096 bytes in the npm package. `git status` stays clean, because `sdk/node/bin/` matches the pattern `[Bb]in/` in MXC's `.gitignore`.

### Part 2: Read

#### 4. Compare your lxc-exec with the released one

The TypeScript program of step 7 installs the released SDK, and with it the released `lxc-exec`:

```bash
cd "$LAB/node"
npm ci
export ARCH=$(uname -m | sed 's/x86_64/x64/; s/aarch64/arm64/')
export REL="$LAB/node/node_modules/@microsoft/mxc-sdk/bin/$ARCH/lxc-exec" SELF="$MXC/src/target/debug/lxc-exec"
"$REL" --available-backends
"$SELF" --available-backends
```

Both print:

```json
[
  {
    "backend": "bubblewrap",
    "capabilities": [
      "proxyEnforcement"
    ]
  }
]
```

The released `lxc-exec` is built with the Hyperlight feature ([1ES.Build.Stages.yml](https://github.com/microsoft/mxc/blob/v1.3.0/.azure-pipelines/templates/1ES.Build.Stages.yml#L34-L47)), which `build.sh` adds only with `--with-hyperlight`. MXC offers Hyperlight only on x86-64 with KVM ([probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/probe.rs#L291-L308)). None of the hosts of this guide offered it, so the two lists were the same.

Then let both validate the request [env-linux.json](requests/env-linux.json) without running it:

```bash
"$REL" --dry-run "$LAB/requests/env-linux.json"
"$SELF" --dry-run "$LAB/requests/env-linux.json"
```

```text
Script code length: 68
Working directory:
Script timeout: 30000
Container name:
Runner completed in 2ms
Dry run completed. Result: validation passed
```

`Working directory:` and `Container name:` end with a space, which this page leaves out. Your build printed `4ms`, and printed the same lines otherwise. Now run the request:

```bash
"$REL" "$LAB/requests/env-linux.json"
"$SELF" "$LAB/requests/env-linux.json"
```

Both print:

```text
marker=unset
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
PWD=/
TERM=xterm-256color
```

The request runs `echo marker=${MXC_BUILT_FROM_SOURCE:-unset}; env | sort` and has no `env` field, so the sandbox gets the default block. `HOME` is missing because the request sets no working directory: without a start directory, MXC leaves `HOME` unset ([bwrap_command.rs L744-L749](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L744-L749)).

#### 5. Map each line of --debug to the code

The request [argv-linux.json](requests/argv-linux.json) prints the command line of process 1 in the sandbox, between the lines `argv-begin` and `argv-end`. Without `--as-pid-1`, `bwrap` keeps a process of its own as process 1 in the sandbox (see `man bwrap`), so `/proc/1/cmdline` holds the arguments that MXC gave `bwrap`. [lab.mjs](lab.mjs) then finds, for each line, the source line in your clone that wrote it:

```bash
cd "$LAB"
"$SELF" --debug requests/argv-linux.json > debug.txt
node lab.mjs trace --mxc "$MXC" --tool lxc --file debug.txt
```

The helper searches the Rust code of the executor, `src/tools/lxc/src`, then the engine, `src/mxc-sdk/src`, and leaves out test code. For a line of text, it looks for the longest run of two or more words from the start of the line. For a `bwrap` option, it looks for the option in quotes, as the code writes it. A line that it does not find is printed with `-`. The rules are at the top of [lab.mjs](lab.mjs#L3-L19). The first lines of the result:

```text
Script code length: 77                        src/tools/lxc/src/main.rs:151
Working directory:                            src/tools/lxc/src/main.rs:152
Script timeout: 30000                         src/tools/lxc/src/main.rs:153
Container name:                               src/tools/lxc/src/main.rs:154 (+1 more)
Bubblewrap: spawning bwrap with 91 args       src/mxc-sdk/src/backends/bubblewrap/common/bwrap_runner.rs:745
argv-begin                                    -
/usr/bin/bwrap                                -
--info-fd                                     src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs:625
3                                             -
--block-fd                                    src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs:627
10                                            -
--new-session                                 src/mxc-sdk/src/backends/bubblewrap/common/bwrap_runner.rs:730
--unshare-user                                src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs:838 (+2 more)
```

And the last ones:

```text
--clearenv                                    src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs:973
--setenv                                      src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs:982 (+1 more)
PATH                                          -
/usr/local/sbin:/usr/local/bin:/usr/sbin:/u…  -
--setenv                                      src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs:982 (+1 more)
TERM                                          -
xterm-256color                                -
--seccomp                                     src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs:1000
4                                             -
--                                            -
sh                                            -
-c                                            -
/bin/sh -c 'echo argv-begin; tr "\\0" "\\n"…  src/mxc-sdk/src/backends/isolation_session/common/process_options.rs:51 (+7 more)
argv-end                                      -
Runner completed in 35ms                      src/tools/lxc/src/main.rs:120
Exit code: 0 (0x00000000)                     src/tools/lxc/src/main.rs:163
```

Read the result with three cautions:

- **A place is a candidate, not proof.** The workload's command line maps to [process_options.rs L49-L51](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/process_options.rs#L49-L51), a comment of the IsolationSession backend that happens to contain `/bin/sh -c`. Open the place and check that it writes the line.
- **The first place is not always the one that wrote the line.** The first place for `--symlink` is L281 of `bwrap_command.rs`, which creates links that a policy grants. The baseline's links come from [L866-L877](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L866-L877), and `/var/run` from [L886-L890](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L886-L890). In the same way, the second `--tmpfs`, both `--dir` and `--remount-ro` come from `resolver_file.rs` (L133, L358 and L171), not from their first places (L897, L321 and L962 of `bwrap_command.rs`). Add `--all` to see every place.
- **Values map to nothing.** Paths, numbers and names are data, not text in the code.

#### 6. Read the bwrap arguments

With the places, the 91 arguments fall into groups, in the order in which MXC adds them:

| Arguments in WSL 2 | Written at | What they do |
|---|---|---|
| `--info-fd 3 --block-fd 10` | [proxy_network.rs L618-L630](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L618-L630) | A barrier: MXC lets the workload start only after it has checked the sandbox, as described in [07 Linux backends](../../docs/en/architecture/07-linux-backends.md#how-a-run-is-assembled) |
| `--new-session` | [bwrap_runner.rs L729-L731](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_runner.rs#L729-L731) | Added only when the sandbox inherits the standard streams of `lxc-exec`. In a new session, the sandbox cannot inject input into your terminal (see `man bwrap`) |
| `--unshare-user --cap-drop ALL --unshare-pid --unshare-ipc --unshare-uts --die-with-parent --unshare-net` | [bwrap_command.rs L836-L858](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L836-L858) | New namespaces, no capabilities, and the sandbox ends with MXC |
| `--symlink usr/bin /bin` to `--ro-bind-try /etc /etc` | [L866-L877](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L866-L877) | The read-only baseline of [07 Linux backends](../../docs/en/architecture/07-linux-backends.md#the-baseline-sandbox) |
| `--symlink /run /var/run` | [L879-L890](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L879-L890) | The usual link from `/var/run` to `/run` |
| `--dev /dev --proc /proc --tmpfs /tmp` | [L892-L898](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L892-L898) | A new `/dev` and `/proc`, and a private `/tmp` |
| `--tmpfs /mnt/wsl --dir /mnt --dir /mnt/wsl --file 5 /mnt/wsl/resolv.conf --remount-ro /mnt/wsl` | [resolver_file.rs L118-L172](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/resolver_file.rs#L118-L172) | The host's resolver file. In WSL 2, `/etc/resolv.conf` is a link to `/mnt/wsl/resolv.conf`. MXC follows the links and creates their folders ([L344-L386](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/resolver_file.rs#L344-L386)), passes a copy of the file on descriptor 5 ([L136-L141](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/resolver_file.rs#L136-L141)), made in a memfd ([L11-L12](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/resolver_file.rs#L11-L12)), and makes its folder read-only ([L171](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/resolver_file.rs#L171)) |
| `--clearenv --setenv PATH … --setenv TERM xterm-256color` | [bwrap_command.rs L970-L984](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L970-L984) | Only the requested variables, here the default block |
| `--seccomp 4` | [L999-L1001](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L999-L1001) | The seccomp filter, on descriptor 4 |
| `-- sh -c <commandLine>` | [L1003-L1005](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L1003-L1005) | The command |

The arguments depend on the host. On GitHub's Ubuntu 24.04 runners, `bwrap` got 93 arguments, because `/etc/resolv.conf` points to `/run/systemd/resolve/stub-resolv.conf`, one folder deeper:

```text
--tmpfs /run/systemd/resolve --dir /run --dir /run/systemd --dir /run/systemd/resolve --file 5 /run/systemd/resolve/stub-resolv.conf --remount-ro /run/systemd/resolve
```

The barrier there used `--block-fd 9`. The baseline also follows the host: WSL 2 got `--ro-bind-try /lib32 /lib32` and `--symlink usr/lib64 /lib64`, the x86-64 runner `--symlink usr/lib32 /lib32` and `--symlink usr/lib64 /lib64`, and the Arm runner `--ro-bind-try` for both.

#### 7. See which engine each SDK loads

Each program of the lab runs `sh -c 'echo marker=${MXC_BUILT_FROM_SOURCE:-unset}'` in a Bubblewrap sandbox, and prints the MXC library that its own process loaded, from `/proc/self/maps` ([which-build.ts](node/which-build.ts), [Program.cs](dotnet/Program.cs), [main.rs](rust/src/main.rs)):

```bash
cd "$LAB/node" && node which-build.ts
cd "$LAB/dotnet" && dotnet run
cd "$LAB/rust" && cargo run -q
```

The first `cargo run` compiles the MXC engine and its dependencies, which takes minutes. The outputs:

```text
native library: <lab>/node/node_modules/@microsoft/mxc-sdk/bin/x64/libmxc_ffi.so (8,561,096 bytes)
sandbox output: marker=unset
exit: 0
```

```text
native library: <lab>/dotnet/bin/Debug/net8.0/runtimes/linux-x64/native/libmxc_ffi.so (8,561,096 bytes)
sandbox output: marker=unset
exit: 0
```

```text
native library: none, the engine is compiled into this program
sandbox output: marker=unset
exit: 0
```

The TypeScript and C# SDKs load `libmxc_ffi.so` from their packages. The Rust SDK is the engine itself, compiled into the program. So each language needs its own way to use your build, which steps 11 to 13 show.

### Part 3: Change

#### 8. Add a test that fails

[patches/01-test.patch](patches/01-test.patch) adds one test to the module of `bwrap_command.rs` that tests the environment, which starts at [L1361](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L1361):

```diff
+        /// Lab L400-06: a build from this checkout marks its sandboxes.
+        #[test]
+        fn the_default_block_marks_a_build_from_source() {
+            let mut r = request();
+            r.env = None;
+            assert_eq!(value(&resolved_env(&r), "MXC_BUILT_FROM_SOURCE"), Some("1"));
+        }
```

Apply it, and run the tests of that module:

```bash
cd "$MXC"
git apply "$LAB/patches/01-test.patch"
cd src
cargo test -q -p mxc-sdk --lib -- bwrap_command::tests::env
```

```text

running 14 tests
......... 9/14
backend_modules::bubblewrap::common::bwrap_command::tests::env::the_default_block_marks_a_build_from_source --- FAILED
....
failures:

---- backend_modules::bubblewrap::common::bwrap_command::tests::env::the_default_block_marks_a_build_from_source stdout ----

thread 'backend_modules::bubblewrap::common::bwrap_command::tests::env::the_default_block_marks_a_build_from_source' (87294) panicked at mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs:1387:13:
assertion `left == right` failed
  left: None
 right: Some("1")
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace


failures:
    backend_modules::bubblewrap::common::bwrap_command::tests::env::the_default_block_marks_a_build_from_source

test result: FAILED. 13 passed; 1 failed; 0 ignored; 0 measured; 2346 filtered out; finished in 0.00s

error: test failed, to rerun pass `-p mxc-sdk --lib`
```

The command took 67 seconds, mostly to compile the tests. The number after the thread's name differs in each run. The test fails for the right reason: the default block has no `MXC_BUILT_FROM_SOURCE` (`left: None`).

#### 9. Make it pass

[patches/02-marker.patch](patches/02-marker.patch) adds the variable after `TERM` in `default_env`:

```diff
     entries.push(("TERM".to_string(), DEFAULT_TERM.to_string()));
+    // Lab L400-06: mark sandboxes started by a build from this checkout.
+    entries.push(("MXC_BUILT_FROM_SOURCE".to_string(), "1".to_string()));
     entries
 }
```

```bash
cd "$MXC"
git apply "$LAB/patches/02-marker.patch"
cd src
cargo test -q -p mxc-sdk --lib -- bwrap_command::tests::env
```

```text

running 14 tests
..............
test result: ok. 14 passed; 0 failed; 0 ignored; 0 measured; 2346 filtered out; finished in 0.00s

```

The command took 13 seconds.

#### 10. Rebuild, and see the change in a sandbox

The test compiled the engine for testing only. Your `lxc-exec` is still the one from step 3:

```bash
"$SELF" "$LAB/requests/env-linux.json"
```

```text
marker=unset
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
PWD=/
TERM=xterm-256color
```

Rebuild the executor and the library, in `src`, and run it again:

```bash
cargo build -q -p lxc -p mxc_ffi
"$SELF" "$LAB/requests/env-linux.json"
```

```text
marker=1
MXC_BUILT_FROM_SOURCE=1
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
PWD=/
TERM=xterm-256color
```

The build took 40 seconds. The change also shows in the arguments of `bwrap`:

```bash
"$SELF" --debug "$LAB/requests/argv-linux.json" > "$LAB/debug2.txt"
grep 'spawning bwrap' "$LAB/debug2.txt"
grep -n -A2 -- '^--setenv$' "$LAB/debug2.txt"
```

```text
Bubblewrap: spawning bwrap with 94 args
87:--setenv
88-PATH
89-/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
90:--setenv
91-TERM
92-xterm-256color
93:--setenv
94-MXC_BUILT_FROM_SOURCE
95-1
```

Three more arguments than in step 5: `--setenv MXC_BUILT_FROM_SOURCE 1`.

#### 11. TypeScript: point MXC_FFI_DIR at your build

```bash
cd "$LAB/node"
MXC_FFI_DIR="$MXC/src/target/debug" node which-build.ts
MXC_FFI_DIR=target/debug node which-build.ts
```

```text
native library: /home/<you>/mxc/src/target/debug/libmxc_ffi.so (92,514,824 bytes)
sandbox output: marker=1
exit: 0
```

```text
MXC error [backend_error]: MXC_FFI_DIR must be an absolute path, but was 'target/debug'.
```

The second command exits with 1. The TypeScript SDK puts the folder of `MXC_FFI_DIR` before its own `bin/<arch>`, and refuses a path that is not absolute ([native-library.ts L83-L89](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/native-library.ts#L83-L89), [CHANGELOG.md](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/CHANGELOG.md?plain=1#L76-L78)). Its other candidates, `../../src/target/…` from the package ([L74-L81](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/native-library.ts#L74-L81)), point into a clone only for the SDK in `sdk/node` of that clone. The size differs from step 3, because step 10 rebuilt the library.

#### 12. C#: put your build next to the program

```bash
cd "$LAB/dotnet"
MXC_FFI_DIR="$MXC/src/target/debug" dotnet run
```

```text
native library: <lab>/dotnet/bin/Debug/net8.0/runtimes/linux-x64/native/libmxc_ffi.so (8,561,096 bytes)
sandbox output: marker=unset
exit: 0
```

The C# SDK reads `MXC_FFI_DIR` only when the SDK itself is a Debug build ([NativeLibraryResolver.cs L64-L68](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/Native/NativeLibraryResolver.cs#L64-L68), [L15-L21](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/Native/NativeLibraryResolver.cs#L15-L21), [CHANGELOG.md](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/CHANGELOG.md?plain=1#L74-L77)). The package from NuGet ignored it. The SDK looks in the program's folder before `runtimes/<rid>/native` ([CandidatePaths](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/Native/NativeLibraryResolver.cs#L81-L116)), so put a copy there, and take it away afterwards:

```bash
cp "$MXC/src/target/debug/libmxc_ffi.so" bin/Debug/net8.0/
dotnet run
rm bin/Debug/net8.0/libmxc_ffi.so
dotnet run
```

```text
native library: <lab>/dotnet/bin/Debug/net8.0/libmxc_ffi.so (92,514,824 bytes)
sandbox output: marker=1
exit: 0
```

```text
native library: <lab>/dotnet/bin/Debug/net8.0/runtimes/linux-x64/native/libmxc_ffi.so (8,561,096 bytes)
sandbox output: marker=unset
exit: 0
```

#### 13. Rust: build the engine from your clone

Cargo can replace a crate from crates.io with a local copy. A `[patch]` section does it, and `--config` gives that section on the command line, without changing `Cargo.toml` ([Cargo reference](https://doc.rust-lang.org/cargo/reference/config.html#patch)). Save `Cargo.lock` first, to compare it later:

```bash
cd "$LAB/rust"
cp Cargo.lock /tmp/l400-06-Cargo.lock
grep -A4 '^name = "mxc-sdk"' Cargo.lock
cargo build --config "patch.crates-io.mxc-sdk.path=\"$MXC/src/mxc-sdk\""
./target/debug/l400-06-which-build
```

```text
name = "mxc-sdk"
version = "1.3.0"
source = "registry+https://github.com/rust-lang/crates.io-index"
checksum = "1b9508c18a318faae087d16f71a58136308078dd9ea6a381236958b72fd5fba4"
dependencies = [
     Locking 1 package to highest compatible version
      Adding mxc-sdk v1.3.0 (/home/<you>/mxc/src/mxc-sdk)
   Compiling mxc-sdk v1.3.0 (/home/<you>/mxc/src/mxc-sdk)
warning: use of deprecated method `std::sync::atomic::Atomic::<u8>::fetch_update`: renamed to `try_update` for consistency
  --> /home/<you>/mxc/src/mxc-sdk/src/core/mxc_common/script_runner.rs:35:24
   |
35 |         let _ = self.0.fetch_update(
   |                        ^^^^^^^^^^^^
   |
   = note: `#[warn(deprecated)]` on by default
help: replace the use of the deprecated method
   |
35 -         let _ = self.0.fetch_update(
35 +         let _ = self.0.try_update(
   |

warning: `mxc-sdk` (lib) generated 1 warning (run `cargo fix --lib -p mxc-sdk` to apply 1 suggestion)
   Compiling l400-06-which-build v0.1.0 (<lab>/rust)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 34.74s
native library: none, the engine is compiled into this program
sandbox output: marker=1
exit: 0
```

The warning is harmless. The lab's folder is outside the clone, so Cargo compiled your clone's code with your default Rust, 1.100.1 here, not with the 1.93 that the clone pins. Cargo also wrote the patch into `Cargo.lock`:

```bash
grep -A4 '^name = "mxc-sdk"' Cargo.lock
```

```text
name = "mxc-sdk"
version = "1.3.0"
dependencies = [
 "anyhow",
 "base64 0.22.1",
```

The entry has lost its `source` and `checksum`. A build without the patch puts the package from crates.io back:

```bash
cargo build -q
./target/debug/l400-06-which-build
cmp Cargo.lock /tmp/l400-06-Cargo.lock && echo "Cargo.lock restored"
```

```text
native library: none, the engine is compiled into this program
sandbox output: marker=unset
exit: 0
Cargo.lock restored
```

That build took 1.2 seconds. Never commit a `Cargo.lock` that a local patch changed.

#### 14. Strict test mode: what it does not catch

MXC's characterization tests for Bubblewrap run `lxc-exec` on real requests. They skip when `bwrap` is missing, and fail instead when `MXC_BWRAP_TESTS_REQUIRE_EXECUTION` is set. Each test also skips when `lxc-exec` has not been built ([test header](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/tests/wxc_e2e_tests_e2e_bubblewrap_characterization.rs#L14-L17)). With your build:

```bash
cd "$MXC/src"
MXC_BWRAP_TESTS_REQUIRE_EXECUTION=1 cargo test -q -p mxc-sdk --test wxc_e2e_tests_e2e_bubblewrap_characterization -- --nocapture 2>&1 | grep -E 'Using lxc-exec|test result|SKIPPED|^running' | sort | uniq -c
```

```text
      2 .Using lxc-exec at /home/<you>/mxc/src/target/debug/lxc-exec
     12 Using lxc-exec at /home/<you>/mxc/src/target/debug/lxc-exec
      1 running 16 tests
      1 test result: ok. 16 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 1.65s
```

14 of the 16 tests used your `lxc-exec`. A progress dot of the test runner can stick to the start of a line, so the counts may split differently. The command took 57 seconds. Now hide the executor, and run the tests again:

```bash
mv target/debug/lxc-exec target/debug/lxc-exec.hidden
MXC_BWRAP_TESTS_REQUIRE_EXECUTION=1 cargo test -q -p mxc-sdk --test wxc_e2e_tests_e2e_bubblewrap_characterization
```

```text

running 16 tests
................
test result: ok. 16 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.01s

```

All 16 pass, in 0.01 seconds, although 14 of them ran nothing. Only `--nocapture` shows it:

```bash
MXC_BWRAP_TESTS_REQUIRE_EXECUTION=1 cargo test -q -p mxc-sdk --test wxc_e2e_tests_e2e_bubblewrap_characterization -- --nocapture 2>&1 | grep -E 'SKIPPED|test result' | sort | uniq -c
mv target/debug/lxc-exec.hidden target/debug/lxc-exec
```

```text
      1 ..SKIPPED: lxc-exec not found — build the native executor first
      2 .SKIPPED: lxc-exec not found — build the native executor first
     11 SKIPPED: lxc-exec not found — build the native executor first
      1 test result: ok. 16 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s
```

The code explains it. `has_platform_exec` prints the `Using` or `SKIPPED` line and returns ([wxc_e2e_tests.rs L708-L723](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/tests/support/wxc_e2e_tests.rs#L708-L723)), so a missing `lxc-exec` never reaches `skip_bwrap_test`, which panics in strict mode ([L749-L756](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/tests/support/wxc_e2e_tests.rs#L749-L756)). Two other cases do: a `bwrap` that is missing, cannot run or is too old ([has_bwrap, L725-L747](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/tests/support/wxc_e2e_tests.rs#L725-L747)), and, in the four seccomp tests, a missing `python3` ([wxc_e2e_tests_e2e_bubblewrap_characterization.rs L46-L52](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/tests/wxc_e2e_tests_e2e_bubblewrap_characterization.rs#L46-L52)). The tests look for `lxc-exec` next to the test program first. Otherwise, they take the newest of the builds in `src/target`, debug or release, with or without the target triple ([find_binary](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/tests/support/wxc_e2e_tests.rs#L86-L119)). So a newer release build in `src/target/release` would be tested instead of your debug build. Count the `Using` lines, and check their path.

#### 15. Run fmt and clippy as build.sh does

```bash
cargo fmt --all -- --check
cargo clippy -p mxc-sdk -p lxc -p unix_test_proxy -p mxc_ffi --all-targets -- -D warnings
```

`cargo fmt` prints nothing, and clippy ends with:

```text
    Checking mxc_ffi v1.3.0 (/home/<you>/mxc/src/ffi/mxc_ffi)
    Checking lxc v1.3.0 (/home/<you>/mxc/src/tools/lxc)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 23.26s
```

These are the checks of [build.sh L90-L96](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L90-L96), and both pass with the change. This guide did not look at which checks MXC's own pull requests must pass.

#### 16. Undo the change

```bash
cd "$MXC"
git apply -R "$LAB/patches/02-marker.patch"
git apply -R "$LAB/patches/01-test.patch"
git status --porcelain
cd src && cargo build -q -p lxc -p mxc_ffi
"$SELF" "$LAB/requests/env-linux.json"
rm -f "$LAB/debug.txt" "$LAB/debug2.txt"
```

`git status --porcelain` prints nothing. After the build, which took 16 seconds, your `lxc-exec` prints `marker=unset` and the same four lines as in step 4.

### Part 4: Windows

#### 17. Build with build.bat

In PowerShell:

```powershell
git clone --depth 1 --branch v1.3.0 https://github.com/microsoft/mxc "$env:USERPROFILE\mxc"
cd "$env:USERPROFILE\mxc"
cmd /c build.bat --debug --x64
```

The output on GitHub's `windows-latest` runner, where the build took 339 seconds, without the lines in which Cargo updates its index, downloads, compiles or checks crates:

```text
Building WXC (Rust) [debug]...
  Target: x86_64-pc-windows-msvc
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 2m 21s
  Check formatting
  Check linting
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 1m 40s

Copying binaries into SDK package...
  Copied x64\wxc-exec.exe
  Copied x64\wxc-windows-sandbox-guest.exe
  Copied x64\wxc-windows-sandbox-daemon.exe
  Copied x64\wxc-test-proxy.exe
  Copied x64\mxc_ffi.dll
The system cannot find the file specified.
  Copied win-x64\native\mxc_ffi.dll
The system cannot find the file specified.

Building .NET SDK...
```

Then `build.bat` builds the C# SDK (`Build succeeded.`), creates `output\packages\Microsoft.Mxc.Sdk.1.3.0-local-win-x64.nupkg`, builds the npm package and the SDK's integration tests, and ends with:

```text
Build complete.

=== Checking E2E test prerequisites ===
  All E2E test prerequisites met.
```

Some lines of the script need care:

- **The two lines `The system cannot find the file specified.`** are harmless. The script has a comment of two `::` lines inside its loop over the two targets ([build.bat L144-L145](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L144-L145)). Inside a block in parentheses, `cmd` runs the second line as a command, and `<rid>` in it is a redirection: `cmd` looks for a file named `rid`, once for each target. A copy of that part of the script, run with empty files on the PC used for this guide, printed the same two lines; without the comment, it printed neither.
- **A misspelled option exits with 0.** `cmd /c "build.bat --dbug"` printed `Unknown argument: --dbug` and the usage, built nothing and returned 0 ([L27-L28](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L27-L28), [L273-L290](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L273-L290)). Read the output, not only the exit code.
- **A failure of npm does not fail the build.** The script runs `npm install & npm run build` ([L204](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L204), [L215](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L215)) and ends with `exit /b 0` ([L264](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L264)). The lab's workflow checks the files that it needs instead.
- **clippy runs without the features.** `build.bat` passes `--features` to `cargo build`, but runs `cargo clippy --workspace --all-targets` without them ([L83](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L83)), whereas `build.sh` passes them to clippy too ([L96](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L96)). In the second build of the workflow, with `--with-isolation-session --with-hyperlight`, clippy took 2.34 seconds, against 1 minute 40 seconds in the first. MXC's own pull-request workflow lints the code behind the features in a separate job, with `--all-features` ([Lint.Job.yml L13-L18](https://github.com/microsoft/mxc/blob/v1.3.0/.github/workflows/Lint.Job.yml#L13-L18), called from [Build.yml L37-L39](https://github.com/microsoft/mxc/blob/v1.3.0/.github/workflows/Build.yml#L37-L39)).
- **`--all` means two things.** MXC's README says that `build.bat --all` is a "Release build for current architecture" ([README.md L176-L179](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L176-L179)). The script's usage says it builds "both Windows architectures" ([L282](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L282)), and so does [CONTRIBUTING.md](https://github.com/microsoft/mxc/blob/v1.3.0/CONTRIBUTING.md?plain=1#L213-L215). The README's `./build.sh --all` ([L184](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L184)) stops with `Unknown option: --all` and exit code 1.

When `python.exe` is missing or is the App Execution Alias of the Microsoft Store, or PowerShell 7 is not in `C:\Program Files\PowerShell\7`, the last check prints warnings and suggests running `scripts\setup-test-prereqs.ps1` from an elevated prompt ([L221-L260](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L221-L260)). That is for MXC's end-to-end tests, which this lab does not run.

#### 18. Map wxc-exec --debug to the code

In the lab's folder, with your build. If you downloaded the builds of the workflow, use the path of `default\wxc-exec.exe` instead:

```powershell
$MXC = "$env:USERPROFILE\mxc"
cmd /c "`"$MXC\src\target\x86_64-pc-windows-msvc\debug\wxc-exec.exe`" --debug requests\hello-windows.json > debug.txt"
node lab.mjs trace --mxc $MXC --tool wxc --file debug.txt
```

`cmd /c` writes the file with the bytes that `wxc-exec` printed, whatever the version of PowerShell. The request [hello-windows.json](requests/hello-windows.json) runs `cmd.exe /d /c echo hello`. The result:

```text
telemetry: Required diagnostics are not col…  src/mxc-sdk/src/core/mxc_common/telemetry/mod.rs:266
SECTION: Request simplified                   src/tools/wxc/src/main.rs:1470
Script code length: 24                        src/tools/wxc/src/main.rs:300
Working directory:                            src/tools/wxc/src/main.rs:301
Script timeout: 30000                         src/tools/wxc/src/main.rs:302
Container name: (assigned by the backend)     src/tools/wxc/src/main.rs:305 (+1 more)
▶ SECTION: Backend runner 'BaseContainer'     src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:681
▶ SECTION: Build sandbox spec                 src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:702
process security environment spec built (PS…  src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:712
▶ SECTION: Load API                           src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:734
▶ SECTION: Launch process                     src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:736
working directory: C:\ (from drive-root fal…  src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:746 (+4 more)
STDIO mode: passthrough (forwarding parent …  src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:773
launching: cmd.exe /d /c echo hello           src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:947
identity: <process-security-environment>      src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:948
process security environment created (proce…  src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:989
process created (PID: 24424)                  src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:1137
hello                                         -
Runner completed in 547ms                     src/tools/wxc/src/main.rs:1532
Exit code: 0 (0x00000000)                     src/tools/wxc/src/main.rs:316
```

The process number and the times differ in each run. The first line, `telemetry: Required diagnostics are not collected by this build`, comes only from a debug build. MXC prints it when a request of a supported contract would send Required events, but the build cannot ([telemetry/mod.rs L264-L268](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/telemetry/mod.rs#L264-L268)): "Debug builds stay unrouted so tests and local development never emit under the routing group" ([build_mxc_telemetry.rs L33-L37](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/build/build_mxc_telemetry.rs#L33-L37)). The released `wxc-exec` does not print it. [12 Diagnostics and telemetry](../../docs/en/architecture/12-diagnostics-and-telemetry.md#required-events-on-windows) describes the Required events.

#### 19. Compare the probes

```powershell
npm ci --prefix node
& .\node\node_modules\@microsoft\mxc-sdk\bin\x64\wxc-exec.exe --probe
& "$MXC\src\target\x86_64-pc-windows-msvc\debug\wxc-exec.exe" --probe
```

On the PC used for this guide, the released `wxc-exec` printed:

```json
{
  "tier": "base-container",
  "needsDaclAugmentation": false,
  "warnings": [],
  "probes": {
    "baseContainerApiPresent": true,
    "nativeCaptureAvailable": true,
    "guardedCaptureAvailable": false,
    "bfscfgPresent": false,
    "bfsCompiledIn": false,
    "baseContainerSupportsDenyPaths": true,
    "baseContainerSupportsEnumeratePaths": true,
    "baseContainerSupportsIngressHostLoopbackAllow": true,
    "baseContainerSupportsIdentitylessLoopbackProxy": true,
    "isolationSessionAvailable": true,
    "hyperlightAvailable": true,
    "uiCapabilities": {
      "canBlockClipboardRead": true,
      "canBlockClipboardWrite": true,
      "canBlockInputInjection": true,
      "canBlockInputMethodChanges": true,
      "canBlockExternalUiObjects": true,
      "canBlockGlobalUiNamespace": true,
      "canBlockDesktopSwitching": true,
      "canBlockLogoffOrShutdown": true,
      "canBlockSystemParameterChanges": true,
      "canBlockDisplaySettingsChanges": true
    }
  }
}
```

The build from `build.bat --debug --x64` printed the same, except for two values:

| Field | The released one | `build.bat --debug --x64` | With `--with-isolation-session --with-hyperlight` |
|---|---|---|---|
| `isolationSessionAvailable` | `true` | `false` | `true` |
| `hyperlightAvailable` | `true` | `false` | `true` |

The released executors for Windows x64 are built with the features `hyperlight isolation_session microvm wslc dotnetsdk` ([1ES.Build.Stages.yml L17-L33](https://github.com/microsoft/mxc/blob/v1.3.0/.azure-pipelines/templates/1ES.Build.Stages.yml#L17-L33)), and the probe sets these two fields only when the feature is compiled in ([request_probe.rs L46-L61](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/request_probe.rs#L46-L61)). `build.bat` compiles none of them by default. With `--with-isolation-session --with-hyperlight`, which took 301 seconds on the runner, the probe was the same as the released one's. The values also depend on the host: on GitHub's runner, that build printed `hyperlightAvailable` `true` and `isolationSessionAvailable` `false`.

On GitHub's `windows-latest` runner, both builds printed `"error": "Windows ProcessContainer is unavailable: PSEC is not enabled"` and returned 0, so steps 18 and 19 need a PC.

## Expected output

| Part | What you see |
|---|---|
| 1. Build | `./build.sh` is refused with exit code 126. `bash build.sh --debug` builds `lxc-exec` and `libmxc_ffi.so` in `src/target/debug`, and `git status` stays clean |
| 2. Read | Your `lxc-exec` reports, validates and runs like the released one. Each line that MXC prints, and each `bwrap` option, maps to a line of code. The three programs print `marker=unset` |
| 3. Change | The new test fails, then passes. After the rebuild, the sandbox prints `marker=1`, and `bwrap` gets 94 arguments instead of 91. Each program uses your build in its own way. Strict mode passes without `lxc-exec`. fmt and clippy pass. At the end, the clone has no changes |
| 4. Windows | `build.bat` builds `wxc-exec.exe`. Each line of `--debug` maps to code, with one line that only a debug build prints. The probe differs from the released one's in `isolationSessionAvailable` and `hyperlightAvailable` only |

## Checkpoints

- Until you change it, your build behaves like the released one: the same backends, the same validation and the same output (step 4).
- Each line that MXC prints by itself maps to a line of code, and the workload's lines map to nothing. Check each place: the first one is a candidate (steps 5 and 18).
- A change reaches a sandbox only after `cargo build -p lxc -p mxc_ffi`. A test run does not rebuild the executor (step 10).
- Each SDK uses your build in its own way: an absolute `MXC_FFI_DIR` for TypeScript, a copy next to the program for C#, and a Cargo patch for Rust, which changes `Cargo.lock` (steps 11 to 13).
- Strict mode turns a missing `bwrap` into a failure, but not a missing `lxc-exec`: count what ran (step 14).
- `build.bat` leaves out two features of the released `wxc-exec.exe` (step 19).

### Check them automatically

[`verify.mjs`](verify.mjs) runs the lab's checks.

On Linux, run it in the lab's folder after `bash build.sh --debug`, on a clone without changes: before step 8 or after step 16.

```bash
node verify.mjs --mxc "$MXC"
```

It first checks what does not change the clone: the clone and its Rust, your `lxc-exec` against the released one, the trace of `--debug` and the `bwrap` arguments, and the three programs with the released SDK. It builds and installs what the programs need. Then it applies the two patches and checks Part 3: the red and the green test, the rebuild and the three more arguments, your build in each program, strict mode, fmt and clippy. At the end, it takes the patches out, rebuilds, restores the Rust program's `Cargo.lock` and puts a hidden `lxc-exec` back, also when a check fails or you press Ctrl+C. With `--no-change`, it runs only the checks of the first group.

On Windows, in PowerShell, in the lab's folder:

```powershell
npm ci --prefix node
node verify.mjs --mxc $env:USERPROFILE\mxc
```

It runs your `wxc-exec.exe` with `--debug`, maps each line to the code, and compares its `--probe` with the released one's. On another system, it fails the check "This host runs Linux or Windows".

| Option | What it does |
|---|---|
| `--mxc <clone>` | Your clone of microsoft/mxc at v1.3.0. Needed, except with `--replay` |
| `--lang node,dotnet,rust` | On Linux, the programs to run. All three by default. A language whose tools are missing is skipped, with the reason |
| `--no-change` | On Linux, runs only the checks that leave the clone alone |
| `--exec <wxc-exec.exe>` | On Windows, your build. By default, `<clone>\src\target\x86_64-pc-windows-msvc\debug\wxc-exec.exe`, where `build.bat --debug` leaves it |
| `--release <wxc-exec.exe>` | On Windows, the released executor to compare with. By default, the one that `npm ci --prefix node` installed, then `MXC_EXECUTOR`, then `PATH` |
| `--save <folder>` | Also writes what each step printed, and the host it ran on, to `<folder>/record.json` |
| `--replay <folder>` | Checks the record that `--save` wrote, instead of running the steps |

The output in WSL 2 on the PC used for this guide, after the steps above. The times vary with the machine and its load:

```text
L400-06 verification: Linux 6.18.64.2-microsoft-standard-WSL2, x64, Node.js 24.13.1
PASS  The clone is microsoft/mxc v1.3.0, without local changes — HEAD 6ed7dd9, no local changes
PASS  git stores build.sh without the executable bit, so the lab runs bash build.sh — mode 100644
PASS  In src/, rustup selects the Rust version that rust-toolchain.toml pins — rustc 1.93.1, channel 1.93
PASS  The debug build left lxc-exec and libmxc_ffi.so in src/target/debug — lxc-exec 91 MiB, libmxc_ffi.so 88 MiB
PASS  Your lxc-exec reports the same backends as the released one — bubblewrap
PASS  Your lxc-exec validates the request like the released one (--dry-run) — Dry run completed. Result: validation passed
PASS  Your lxc-exec runs the request with the same output as the released one — 4 lines, the first "marker=unset"; released one from the npm package
PASS  Each line that lxc-exec --debug prints maps to the code that wrote it — 7 lines; the workload's lines map to nothing
PASS  The bwrap arguments add up to the count in the debug line, and map to the builder — 91 arguments, ending -- sh -c <commandLine>; 8 options map to build_args_classified_with_mode
PASS  TypeScript: with the released SDK, the sandbox has no marker — <lab>/node/node_modules/@microsoft/mxc-sdk/bin/x64/libmxc_ffi.so
PASS  C#: with the released SDK, the sandbox has no marker — <lab>/dotnet/bin/Debug/net8.0/runtimes/linux-x64/native/libmxc_ffi.so
PASS  Rust: with the released SDK, the sandbox has no marker — no native library
PASS  Patch 01 adds a test, and the test fails (red) — 13 passed, 1 failed: left None, right Some("1"), after 68.9 s
PASS  Patch 02 adds the variable, and the test passes (green) — 14 passed, after 98.5 s
PASS  lxc-exec has the marker only after cargo build -p lxc -p mxc_ffi — unset, then 1 after a 52.8 s build
PASS  bwrap gets three more arguments: --setenv MXC_BUILT_FROM_SOURCE 1 — 91 → 94
PASS  TypeScript: MXC_FFI_DIR loads your libmxc_ffi.so, and must be an absolute path — <clone>/src/target/debug/libmxc_ffi.so; a relative path is refused
PASS  C#: MXC_FFI_DIR is ignored, and a copy beside the program is loaded — the package's library, the copy, then the package's again
PASS  Rust: a Cargo patch builds the engine from your clone, and changes only mxc-sdk in Cargo.lock — marker=1 after 16.9 s; mxc-sdk lost source and checksum; a plain build restored Cargo.lock
NOTE  Rust: building your clone with this toolchain — warning: use of deprecated method `std::sync::atomic::Atomic::<u8>::fetch_update` (the clone pins its own Rust version; your program's build does not)
PASS  Strict mode still passes without lxc-exec, and only --nocapture shows that the tests skipped — 16 passed in 1.85s, 14 with your lxc-exec; without it also 16 passed, in 0.01s, and --nocapture shows 14 SKIPPED lines
PASS  cargo fmt and the clippy of build.sh pass with the change — clippy took 84.4 s
PASS  Afterwards, the clone has no local changes, and lxc-exec has no marker — patches taken out, rebuilt in 31.8 s

22 passed, 0 failed, 0 skipped, 1 noted
```

On Windows, with the build of the lab's workflow, given with `--exec`. With your own build in its default place, the second line ends with `from <clone>\src\target\x86_64-pc-windows-msvc\debug)`:

```text
L400-06 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0
PASS  The clone is microsoft/mxc v1.3.0, without local changes — HEAD 6ed7dd9, no local changes
PASS  wxc-exec.exe --debug runs the request — exit 0 after 412 ms (15 MiB, from --exec)
PASS  Each line that wxc-exec --debug prints maps to the code that wrote it — 18 lines, and the telemetry line of a debug build; the workload's "hello" maps to nothing
PASS  Your wxc-exec probes like the released one, except for the features that build.bat leaves out — probes.isolationSessionAvailable and probes.hyperlightAvailable: false in yours, true in the released one. build.bat adds them with --with-isolation-session --with-hyperlight

4 passed, 0 failed, 0 skipped
```

## When a step fails

| What you see | Why | What to do |
|---|---|---|
| `bash: ./build.sh: Permission denied`, exit code 126 | Git stores `build.sh` without the executable bit (step 3) | Run `bash build.sh --debug` |
| `Unknown option: --all`, exit code 1 | MXC's README suggests `./build.sh --all`, but `build.sh` has no such option ([build.sh L45-L48](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L45-L48)) | Run `bash build.sh` for a release build, or `bash build.sh --debug` |
| `failed to run custom build command for openssl-sys` | `pkg-config` or the OpenSSL headers are missing, as in [05 Setting up MXC](../../docs/en/05-setup.md#rust-on-linux-install-openssl-first) | Install `pkg-config` and `libssl-dev` |
| `Warning: liblxc-dev (or lxc-devel) not found. LXC bindings may fail to compile.` | `build.sh` checks for LXC, which this lab does not use | Nothing. The build succeeded without it |
| ``gyp ERR! stack Error: `make` failed with exit code: 2`` during `npm ci` | npm builds `node-pty` on Linux, as in [05 Setting up MXC](../../docs/en/05-setup.md#typescript-on-linux-install-the-c-build-tools-first) | Install `build-essential` and `python3`, or run `npm ci --ignore-scripts` |
| Your `lxc-exec` fails to start any sandbox on native Ubuntu 24.04 or later | AppArmor blocks the user namespaces of Bubblewrap | Follow the [prerequisites of L300-04](../L300-04-linux-backends/README.md#prerequisites) |
| `warning: refs/tags/v1.3.0 a11aa50acc78fb03c727be945058a42c6df2ec6f is not a commit!` during the clone | Newer versions of Git warn about the annotated tag | Nothing. Check that `git rev-parse HEAD` prints `6ed7dd96129b1acce9abcf612a353e5ef93cf20c` |
| `error: patch failed: src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs:1379` and `error: src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs: patch does not apply`, exit code 1 | The patch is already applied, or the file has other changes. Applying patch 01 twice printed these lines | Run `git status`. Take the patches out with `git apply -R`, in reverse order, or reset the file with `git checkout -- src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs` |
| `marker=unset` after step 9 | The test compiled the engine for tests only | Run `cargo build -q -p lxc -p mxc_ffi` in `src` (step 10) |
| `MXC error [backend_error]: MXC_FFI_DIR must be an absolute path, but was 'target/debug'.` | The TypeScript SDK refuses a relative path | Use an absolute path, such as `"$MXC/src/target/debug"` |
| The C# program still prints the package's library with `MXC_FFI_DIR` | The SDK from NuGet ignores the variable | Copy `libmxc_ffi.so` next to the program (step 12) |
| `warning: use of deprecated method` … `fetch_update` while Cargo builds your clone for the Rust program | Your default Rust is newer than the 1.93 that the clone pins | Nothing. Or build with `cargo +1.93 build …` |
| Strict mode passes in 0.01 seconds | `lxc-exec` is missing, and the tests return early | Build it, and count the `Using lxc-exec` lines with `--nocapture` (step 14) |
| `Unknown argument: --dbug` and the usage, but exit code 0 | `build.bat` returns 0 after its usage | Correct the option. Do not trust the exit code alone |
| `build.bat` ends with `Build complete.` after errors from npm | npm runs with `&`, and the script ends with `exit /b 0` | Look for `npm ERR!` in the output, and check that the files you need exist |
| `The system cannot find the file specified.` twice, after the copies of `mxc_ffi.dll` | `cmd` runs the second line of a comment inside a loop, and takes its `<rid>` as a redirection (step 17) | Nothing. The build continues |
| `WARNING: python.exe first resolves to an App Execution Alias.` or `WARNING: PowerShell 7 not found`, with the hint for `scripts\setup-test-prereqs.ps1` | A check for MXC's end-to-end tests | Nothing for this lab. The hint is for an elevated prompt, which you do not need here |
| The probe of your build differs in `isolationSessionAvailable` and `hyperlightAvailable` | `build.bat` compiles neither feature by default | Expected. Add `--with-isolation-session --with-hyperlight` to compare with the released one |
| `"error": "Windows ProcessContainer is unavailable: PSEC is not enabled"` from `--probe` | This Windows does not offer ProcessContainer, like GitHub's runner | Run part 4 on Windows 11 with ProcessContainer, as in the [prerequisites](#windows-for-part-4) |

This guide saw these messages in WSL 2 or on GitHub's runners: the refused `./build.sh`, `--all`, the warning about LXC, the clone's warning, the failed patch, `marker=unset`, the relative `MXC_FFI_DIR`, the C# program, the warning of Cargo and strict mode. On Windows, it ran `build.bat --dbug` on the PC, saw the two lines from `cmd` on the runner and reproduced them on the PC, and saw the probe's two values on the PC and the error about PSEC on the runner. The rows for `openssl-sys` and `node-pty` come from [05 Setting up MXC](../../docs/en/05-setup.md), the row for AppArmor from L300-04, and the rows for npm and the end-to-end check from the code of `build.bat`.

## Clean up

On Linux, remove the clone, which takes 5.3 GB, and what the lab installed and built:

```bash
rm -rf "$MXC"
cd "$LAB" && rm -rf node/node_modules dotnet/bin dotnet/obj rust/target debug.txt debug2.txt
```

The caches of Cargo, npm and NuGet stay. To remove the Rust that the clone pinned, run `rustup toolchain uninstall 1.93`.

On Windows, in the lab's folder:

```powershell
Remove-Item -Recurse -Force "$env:USERPROFILE\mxc"
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\node_modules, debug.txt
```

## What you learned

- MXC builds with `bash build.sh --debug` on Linux and `build.bat --debug --x64` on Windows. Both scripts also check formatting and lint the code. `build.sh` must be started with bash, and `build.bat` returns 0 after a misspelled option and after npm errors.
- The source pins Rust 1.93, and rustup installs it. Programs outside the clone build with your default Rust.
- `--debug` and the arguments of `bwrap` map to lines of code. A search finds candidates. Check each place, because the first place is not always the one that wrote the line.
- A change to the engine needs a test, a rebuild of the executor and the library, and a run that shows it. A test run alone does not change `lxc-exec`.
- Each SDK uses your build differently: TypeScript through an absolute `MXC_FFI_DIR`, C# through a copy next to the program, and Rust through a Cargo patch.
- A test that passes may have run nothing. Strict mode does not cover a missing `lxc-exec`.
- A build from `build.bat` leaves out IsolationSession and Hyperlight, which the released `wxc-exec.exe` has, and prints a telemetry line that the released one does not.

## Next lab

- [L400-07](../L400-07-windows-sandbox/README.md): Windows Sandbox, an experimental backend.

## Verification record

| Item | Value |
|---|---|
| Date | 2026-12-25 |
| Linux | Ubuntu 24.04.1 LTS on WSL 3.1.0.0, kernel 6.18.64.2-microsoft-standard-WSL2, x64. Git 2.43.0, bwrap 0.9.0, Node.js 24.13.1, .NET SDK 10.0.107, and Rust 1.100.1 as the default, with 1.93.1 from `rust-toolchain.toml`. `sudo` was not available, so the OpenSSL headers came from the unpacked `libssl-dev` package, through `OPENSSL_INCLUDE_DIR` and `OPENSSL_LIB_DIR`, as in [L100-03](../L100-03-sdk-quickstart/README.md#verification-record). `pkg-config` was not installed, and WSL 2 has no AppArmor setting. Steps 1 to 16 ran as written, on a new clone |
| Times in WSL 2 | Clone 2.6 s; `build.sh` 183 s, with the CPU 1 to 33% busy before it started (an earlier build took 255.5 s at 98 to 99%); `npm ci` 7.6 s; red 67 s; green 13 s; rebuild 40 s; the Rust program with the patch 34.7 s; strict mode 57 s; clippy 23 s; the rebuild after the undo 16 s |
| CI | The lab's workflow, run 51709985659. Linux on `ubuntu-24.04` (kernel 7.0.0-1020-azure, Node.js 24.22.3) and `ubuntu-24.04-arm` (Node.js 24.24.0), with Git 2.56.1: `build.sh` took 83 and 84 s, and the verify script ran every check in 174 and 194 s. Windows on `windows-latest` (image win25-vs2026 20261213.340.1, Windows Server 2025 Datacenter, build 26100, 4 processors), with Node.js 24.24.0, rustup 1.29.3 and cargo 1.100.1: `build.bat --debug --x64` took 339 s, and with the two features 301 s. `--probe` printed the error about PSEC there |
| Windows | Windows 11 Enterprise 26H2, build 26300.10191, x64, PowerShell 7.6.11 and Node.js 24.24.0. Steps 18 and 19 ran with the two builds of the workflow; the output of step 18 is from the build with the features, and the verify script mapped the same lines for both. `build.bat` ran only with `--dbug`. The two lines from `cmd` were reproduced by running a copy of [build.bat L86-L172](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L86-L172) with empty files: with `<rid>` replaced, the message became `The system cannot find the drive specified.`, and without the comment, both lines disappeared |
| Verify script | WSL 2: 22 passed and 1 noted, in 410 s, with the CPU 55 to 96% busy; an earlier run took 102 s at 16 to 55%. GitHub's Linux runners: 22 passed and 1 noted each. Windows, with the two builds of the workflow: 4 passed each. `wxc-exec --debug` took 412 and 426 ms with the CPU 13 to 30% busy before the run, and 5.9 and 7.5 s in a later run at 83% |
| Changed records | The script was also checked against changed copies of real records, without running anything. Ten records replayed as expected: the full run, the run with `--no-change` and the walk-through in WSL 2; the two Linux runners; and five on the PC, with the released `wxc-exec` compared with a copy of itself, and the two builds of the workflow compared with the released one, given with `--release` or installed by npm. Then 74 changes, each checked to have the intended shape. On Linux: a clone at another commit or with a change; `build.sh` stored as executable, as if MXC had fixed it; another Rust; a missing library; other backends, another validation or other output; a debug line or a `bwrap` option that maps elsewhere; a missing argument, another shell or a shared network; `MXC_FFI_DIR` left set; a red test that passes, or fails for another reason; a green test that fails; a stale or a wrong rebuild; a relative `MXC_FFI_DIR` that is accepted; a C# SDK that reads `MXC_FFI_DIR`; a Cargo patch that changes other packages or is not undone; strict mode that uses a newer `lxc-exec`, or fails without it; findings of fmt or clippy; a clean-up that leaves the change, the marker, a hidden `lxc-exec` or a changed `Cargo.lock`; Ctrl+C; and Hyperlight in one build only. On Windows: a failed run; a missing line of the workload; a line that maps elsewhere; a missing build; other values in the probe; a probe that fails or prints no JSON; a missing released executor; and the telemetry line of a debug build. Each failed exactly the intended checks, with the intended message, and the eight controls gave exactly the intended results |
| Not verified | macOS and `build-mac.sh`; release builds; `--with-microvm` and `--with-wslc`; `--arm64` and Windows on Arm; `build.bat` to the end on a PC; LXC and its tests (`liblxc-dev` was not installed); Hyperlight on a host that offers it; the full test suites and fuzzing; the TypeScript SDK in `sdk/node` of a clone |
