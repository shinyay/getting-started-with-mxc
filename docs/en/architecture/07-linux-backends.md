# Linux backends

English | [日本語](../../ja/architecture/07-linux-backends.md)

> **Level:** L300–L400 · **Reading time:** about 25 minutes · **Based on:** MXC v1.3.0

This page explains how MXC contains a workload on Linux: how `lxc-exec` picks Bubblewrap or LXC, how a Bubblewrap run is assembled from mounts, namespaces, a seccomp filter and network helpers, and how LXC turns the same policy into a container. It is for readers who already ran a Linux request. Read [05 Setting up MXC](../05-setup.md#linux) for installation and the three Bubblewrap network modes, [03 Choosing a containment type](../03-choosing-containment.md#backends-at-a-glance) for how the backends compare, and [architecture 03 (The policy model)](03-policy-model.md) for the policy fields used here.

## How `lxc-exec` chooses a backend

`lxc-exec` is the Linux executor for both backends. It hands the request to the engine, which turns the `containment` value into a concrete backend ([models.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L99-L137)) and then picks a runner for the host ([run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L290-L320)):

| `containment` | Backend on Linux | Runner |
|---|---|---|
| `process` | Bubblewrap, the default for the abstract intent | `BubblewrapScriptRunner` |
| `bubblewrap` | Bubblewrap | `BubblewrapScriptRunner` |
| `lxc` | LXC | `LxcScriptRunner`, built from the `lxc` section, `containerId` and `lifecycle` |
| `hyperlight`, `w365_agents` | Hyperlight, Windows 365 for Agents (both experimental) | `HyperlightScriptRunner`, which first checks that `/dev/kvm` is readable and writable; `W365AgentsRunner` |
| `microvm` | — | Refused: "the NVX MicroVM backend is available only on Windows x64" |
| `vm`, `wslc`, `processcontainer`, `isolation_session`, `windows_sandbox`, `seatbelt` | — | Refused: "the '…' backend is not available on Linux" |

A refusal fails closed: MXC never falls back to another backend. [09 Experimental backends](09-experimental-backends.md) covers the two experimental backends that have Linux runners ([run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L415-L451)). The LXC guide repeats the rule for SDK users: select LXC explicitly, because `process` resolves to Bubblewrap ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L356-L357)).

## Bubblewrap

### Requirements

- `bwrap` 0.5.0 or later. The floor comes from `--clearenv`, which the sandbox uses ([bwrap_version.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_version.rs#L40-L45)).
- `bwrap` 0.11.0 or later, unprivileged OverlayFS and a non-setuid `bwrap` only when a denied path that does not exist sits beneath a read-only grant ([missing_denials.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/missing_denials.rs#L147-L162), [Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L44-L53)).
- x86-64 or AArch64, because MXC can generate its seccomp program only for these ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L28-L31)).
- For the proxy-only and firewall-enforced modes, the network tools listed in [05 Setting up MXC](../05-setup.md#linux).

### How a run is assembled

`BubblewrapScriptRunner` checks the request first: `..` segments, proxy rules, the `bwrap` version and, for the two slirp-backed modes, the network tools ([bwrap_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_runner.rs#L256-L408)). `spawn_bwrap` then prepares the missing-path denials, starts the network supervisor when the mode needs one, writes the seccomp program, builds the `bwrap` arguments and launches `bwrap` with an empty environment ([bwrap_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_runner.rs#L584-L754)).

```mermaid
flowchart TD
    A[Request] --> B[Validate: no '..', proxy rules, bwrap version, network tools]
    B --> C{Network mode}
    C -->|Isolated| D[bwrap creates its own user namespace]
    C -->|Proxy-only or firewall-enforced| E[Supervisor in a same-UID user namespace]
    E --> F[bwrap joins it with --userns FD]
    D --> G[Arguments: --cap-drop ALL, private PID, IPC, UTS and network namespaces, baseline, /dev, /proc, /tmp, policy mounts, --clearenv, --seccomp FD]
    F --> G
    G --> H[Startup barrier: capabilities empty, no-new-privileges set]
    E -.->|slirp4netns and iptables rules ready| H
    H --> I[sh -c commandLine]
```

The argument list is built in one function, `build_args_classified_with_mode`, in this order ([bwrap_command.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L823-L1008)):

1. Namespaces: `--unshare-user` unless the supervisor supplies the user namespace, `--cap-drop ALL`, `--unshare-pid`, `--unshare-ipc`, `--unshare-uts`, `--die-with-parent` and always `--unshare-net` (L836-L858).
2. The baseline, the `/var/run` → `/run` symlink, `--dev /dev`, `--proc /proc`, a private `--tmpfs /tmp` and the resolver file (L860-L899).
3. Policy mounts in most-specific-path-last order, then `--remount-ro` for denied directories (L901-L963).
4. `--chdir`, `--clearenv` with only the requested variables, and the proxy variables without `NO_PROXY` (L965-L997).
5. `--seccomp FD`, then `-- sh -c` and the command line (L999-L1007).

`bwrap` always starts behind an `--info-fd`/`--block-fd` barrier ([proxy_network.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L607-L640)). MXC releases the workload only after the sandbox process has empty capability sets and no-new-privileges set, and stops the launch if that does not happen within five seconds ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L272-L279)).

### The baseline sandbox

The sandbox starts from a deny-by-default baseline: `/bin`, `/sbin`, `/lib*`, `/usr/bin`, `/usr/sbin`, `/usr/lib*`, `/usr/libexec`, `/usr/share` and `/etc`, bound read-only with `--ro-bind-try`, so a folder the host lacks is skipped ([bwrap_command.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L44-L60)). `$HOME`, `/root`, `/opt`, `/var`, `/sys` and `/run/user/<uid>` are invisible ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L244-L262)). A request with no `filesystem` section and the command line `ls /; grep -E 'Cap|NoNewPrivs|Seccomp' /proc/self/status; id; ls /tmp /home 2>&1` printed:

```text
bin
dev
etc
lib
lib64
mnt
proc
sbin
tmp
usr
var
CapInh: 0000000000000000
CapPrm: 0000000000000000
CapEff: 0000000000000000
CapBnd: 0000000000000000
CapAmb: 0000000000000000
NoNewPrivs:     1
Seccomp:        2
Seccomp_filters:        1
uid=1000(<user>) gid=1000(<user>) groups=1000(<user>),65534(nogroup)
ls: cannot access '/home': No such file or directory
/tmp:
```

- All five capability sets are empty, no-new-privileges is set and one seccomp filter is active (`Seccomp: 2` is filter mode).
- The caller keeps its UID and GID; root callers run as reserved subordinate IDs instead ([v1.2.0](https://github.com/microsoft/mxc/releases/tag/v1.2.0)).
- `/tmp` is empty and private. `/home` does not exist.
- `/mnt` appears only because `/etc/resolv.conf` on WSL points to `/mnt/wsl/resolv.conf`, which MXC mounts read-only ([bwrap_command.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L480)). `/var` holds only the `run` → `/run` symlink.
- `lxc-exec` returned 2, the exit code of the last `ls`.

### Filesystem policy as mounts

Each policy path becomes a `bwrap` mount at its real path ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L469-L474), [bwrap_command.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L911-L951)):

| Policy | `bwrap` arguments | Result |
|---|---|---|
| `readwritePaths` | `--bind` | Read-write, over the read-only baseline |
| `readonlyPaths` | `--ro-bind`, or `--overlay-src` and `--ro-overlay` when a missing denied path is beneath it | Read-only |
| `deniedPaths`, a directory or a missing path | `--tmpfs`, then `--remount-ro` | An empty read-only directory |
| `deniedPaths`, a file | `--ro-bind /dev/null` | `/dev/null` on a mount without device access: a character device that cannot be opened (`Permission denied`) |

Mounts are ordered from parents to children, so a deeper path wins regardless of the list it came from. This request grants `/tmp/gs-arch07/work` read-write and denies its `secret` folder, which holds `token.txt` on the host:

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "process": {
    "commandLine": "cat /tmp/gs-arch07/work/notes.txt; ls -la /tmp/gs-arch07/work; cat /tmp/gs-arch07/work/secret/token.txt; echo x > /tmp/gs-arch07/work/secret/new.txt",
    "timeout": 30000
  },
  "filesystem": {
    "readwritePaths": ["/tmp/gs-arch07/work"],
    "deniedPaths": ["/tmp/gs-arch07/work/secret"]
  }
}
```

```text
notes in the grant
total 8
drwxr-xr-x 3 <user> <user> 4096 Dec 22 14:23 .
drwx------ 3 <user> <user>   60 Dec 22 14:23 ..
-rw-r--r-- 1 <user> <user>   19 Dec 22 14:23 notes.txt
drwxr-xr-x 2 <user> <user>   40 Dec 22 14:23 secret
cat: /tmp/gs-arch07/work/secret/token.txt: No such file or directory
sh: 1: cannot create /tmp/gs-arch07/work/secret/new.txt: Read-only file system
```

The denied folder is an empty, read-only tmpfs: the file inside it does not exist and nothing can be written there. On the host, `token.txt` was still there and `new.txt` was not created.

A denied file does not read as empty. On 2026-12-26, with bwrap 0.9.0 in WSL2, a request granted a folder read-write and denied its `.env` file, and the command looked at that file from inside the sandbox. `stat` printed `character special file 1:3`, the device `/dev/null`. In `/proc/self/mountinfo`, the mount over the file had the options `ro,nosuid,nodev`, and `nodev` does "not allow access to devices (special files)" ([mount(2)](https://man7.org/linux/man-pages/man2/mount.2.html)). So `cat .env` failed with `Permission denied` and exit 1. [L400-03](../../../workshops/L400-03-credential-proxy/README.md) saw the same failure in WSL2 and on GitHub's Ubuntu runners.

Two checks run before any mount. A path with a `..` segment is rejected by `validate_mount_paths`, shared with LXC, because collapsing `..` without resolving symbolic links could put a parent grant after a child's restriction ([filesystem_resolve.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/filesystem_resolve.rs#L20-L36), [Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L476-L481)). The rule arrived in [v1.2.0](https://github.com/microsoft/mxc/releases/tag/v1.2.0). With `"readonlyPaths": ["/tmp/gs-arch07/work/../secret"]`, `lxc-exec` exited with 1 and printed:

```text
{"error":{"code":"policy_validation","message":"Filesystem path '/tmp/gs-arch07/work/../secret' (filesystem.readonlyPaths) contains a '..' segment; specify a fully resolved path without '..'."}}
```

The second check is the version needed for a missing denied path. With `bwrap` 0.9.0, a read-only grant of `/tmp/gs-arch07/work` and a denied `/tmp/gs-arch07/work/not-there`, `lxc-exec` exited with 255 and printed:

```text
Bubblewrap: missing deniedPaths entry '/tmp/gs-arch07/work/not-there' beneath read-only '/tmp/gs-arch07/work' requires bwrap 0.11.0 or newer for private read-only overlays; found 0.9.0.
{"error":{"code":"backend_error","message":"Bubblewrap: missing deniedPaths entry '/tmp/gs-arch07/work/not-there' beneath read-only '/tmp/gs-arch07/work' requires bwrap 0.11.0 or newer for private read-only overlays; found 0.9.0."}}
```

### Seccomp and capabilities

The seccomp filter is always on since [v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0), and a failure to build or pass it aborts the launch ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L287-L306)). MXC generates one classic BPF program and passes it as `--seccomp FD` ([seccomp_filter.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/seccomp_filter.rs#L142-L157)):

- `socket` and `socketpair` are allowed only for `AF_UNIX`, `AF_INET`, `AF_INET6` and `AF_NETLINK`; other families fail with `EPERM` ([L389-L415](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/seccomp_filter.rs#L389-L415)).
- The three io_uring calls fail with `ENOSYS`, because io_uring can create sockets that seccomp cannot inspect ([L324-L343](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/seccomp_filter.rs#L324-L343)).
- `unshare` and `clone` with `CLONE_NEWUSER` fail with `EPERM`; every `clone3` fails with `ENOSYS`, so glibc falls back to `clone` ([L345-L387](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/seccomp_filter.rs#L345-L387)).

Together with `--cap-drop ALL`, this is the [v1.2.0](https://github.com/microsoft/mxc/releases/tag/v1.2.0) change: workloads have all capabilities removed and cannot create user namespaces. A new user namespace would give its creator full capabilities inside it, so nested `bwrap`, rootless Podman and Chromium's own sandbox do not work. The command line `unshare -U true; echo exit=$?` printed:

```text
unshare: unshare failed: Operation not permitted
exit=1
```

### Network modes inside

Every mode gives the sandbox a private network namespace. `ResolvedNetworkMode::from_request` picks the mode ([bwrap_command.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L555-L591)):

| Request | Mode | What is built |
|---|---|---|
| `runtimeConfig.networkProxy` with a ruleless `egress.default: "deny"` | Proxy-only | Supervisor, `slirp4netns`, a default-DROP `MXC_EGRESS` chain that opens only the proxy endpoint |
| No `egress`, or `"deny"` with no `allow` and no `deny` rules, without a proxy | Isolated | `--unshare-net` only: loopback and nothing else |
| Anything else: rules, or `"allow"` | Firewall-enforced | Supervisor, `slirp4netns`, `MXC_EGRESS` and `MXC_INGRESS` chains from the policy |

Even a `deny` rule moves a request from isolated to firewall-enforced. An open `"allow"` also becomes an accept-all chain inside a private namespace, never the host namespace ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L837-L853)). Inbound traffic is never allowed: Bubblewrap refuses `ingress.default: "allow"` and `ingress.hostLoopback: "allow"`, because slirp4netns forwards no ports into the namespace. It also refuses a proxy combined with an open egress default or egress rules ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L859-L870)). That is why only `egress` and the proxy setting pick the mode.

In the isolated mode, `ip -brief addr; curl -sS -m 5 -o /dev/null http://1.1.1.1; echo exit=$?` with `"egress": { "default": "deny" }` printed:

```text
lo               UNKNOWN        127.0.0.1/8 ::1/128 
curl: (7) Failed to connect to 1.1.1.1 port 80 after 35 ms: Couldn't connect to server
exit=7
```

The two other modes need a helper that can configure the sandbox's network namespace without root. `ProxyNetworkNamespace::start` runs a supervisor shell under `unshare --user --map-current-user --keep-caps`, and `configure_bwrap` makes `bwrap` join that user namespace with `--userns FD`, so the supervisor holds capabilities over the namespace that `bwrap` creates ([proxy_network.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L786-L944), [L952-L996](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L952-L996)). The supervisor script then ([proxy_network.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L149-L236)):

1. Waits with `nsenter` and `ip` until `bwrap` has set up `127.0.0.1/8` on `lo`.
2. Starts `slirp4netns --configure --mtu=65520` on a `tap0` device. When the caller is root, slirp runs with its own sandbox and seccomp in a private mount namespace.
3. Applies the IPv4 and then the IPv6 rules with `iptables-restore -w -n` inside the namespace through `nsenter`. The hooks come in the last transaction, so a chain is never live half-built.
4. Writes `slirp.ready`. Only then is the workload released from the barrier.

Under slirp, `10.0.2.2` is the host gateway and `10.0.2.3` the DNS forwarder. `ingress.hostLoopback: "deny"` drops `10.0.2.2` ahead of every caller rule. In proxy-only mode, the loopback proxy is presented at `10.0.2.2:<port>`, and that single endpoint is the only host-loopback path opened ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L872-L889)). Use `127.0.0.1` or `localhost` for the proxy, not `[::1]`, because the gateway reaches only IPv4.

This firewall-enforced request allows TCP 443 to `1.1.1.1` only:

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "process": {
    "commandLine": "curl -sS -m 5 -o /dev/null -w 'allowed: %{http_code}\\n' https://1.1.1.1; curl -sS -m 5 -o /dev/null https://8.8.8.8; echo denied exit=$?",
    "timeout": 60000
  },
  "network": {
    "egress": {
      "default": "deny",
      "allow": [
        {
          "to": [{ "cidr": "1.1.1.1/32" }],
          "ports": [{ "protocol": "tcp", "port": 443 }]
        }
      ]
    }
  }
}
```

```text
allowed: 301
curl: (28) Connection timed out after 5002 milliseconds
denied exit=28
```

The allowed address answered with an HTTP redirect, and the chain silently dropped the other address, so `curl` hit its timeout. The rules use numeric addresses, because a DNS name in a rule is rejected ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L614-L618)). A host name in the command would need DNS. The sandbox uses the host's own nameserver, which in this WSL2 distribution is the Windows host. When every nameserver of the host is a loopback address, such as systemd-resolved's `127.0.0.53`, the sandbox could not reach it, so MXC points the sandbox at slirp's forwarder `10.0.2.3` instead ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L620-L643)). Either way, the query is dropped unless a rule allows port 53 to that address, and for `10.0.2.3` MXC warns at launch ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L669-L676)). Lab [L300-04](../../../workshops/L300-04-linux-backends/README.md#3-read-the-bubblewrap-output) shows both cases.

<!-- figure:A07 -->
![Figure A07: Bubblewrap never shares the host network; the mode decides what MXC builds](../../../assets/figures/en/bubblewrap-network-modes.svg)

<details>
<summary>Description of Figure A07</summary>

A table that compares the three Bubblewrap network modes in columns, with rows that ask each mode the same questions. Every mode uses a private network namespace, and none shares the host network; egress and the proxy setting pick the mode. The columns are isolated, proxy-only and firewall-enforced. Chosen when: isolated, when there is no egress or a deny with no rules, and no proxy; proxy-only, with a runtime proxy and a ruleless egress deny; firewall-enforced, with any allow or deny rule, or egress allow. What MXC builds: isolated, loopback only with no other interface; proxy-only, slirp4netns on tap0 and a default-DROP chain that opens only the proxy; firewall-enforced, slirp4netns and outbound and inbound chains from the policy. Host tools: bwrap 0.5.0 or later for isolated, and bwrap 0.5.0 or later, slirp4netns, iptables, unshare and nsenter for the other two. On this PC: isolated showed only lo, and curl to 1.1.1.1 failed (exit 7); proxy-only was not run, because it needs a proxy on the host's loopback; firewall-enforced allowed 1.1.1.1:443, which answered 301, and 8.8.8.8 timed out (exit 28). A red band at the bottom lists what is refused in every mode: ingress.default or ingress.hostLoopback set to allow, and a proxy combined with egress allow or egress rules.

</details>
<!-- /figure:A07 -->

## LXC

### Requirements and privileges

LXC needs LXC 5.0 or later, and a kernel of 3.12 or later to run unprivileged ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L37-L45)). The request must name a `distribution` and `release` in its `lxc` section, because each container gets its own root file system from `lxc-create` ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L196-L201)). The container uses PID, mount, network and user namespaces ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L17-L21)).

Root is needed whenever the policy filters network traffic, because MXC installs iptables rules in the container's network namespace. Without root, only a request with no `network` section runs, after the host is set up for unprivileged LXC ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L66-L74)).

### Unprivileged containers

Since [v1.2.0](https://github.com/microsoft/mxc/releases/tag/v1.2.0), LXC containers no longer run privileged. After `lxc-start`, `prepare_and_start` calls `validate_unprivileged`, which reads the container's UID and GID maps. A map that is empty, unreadable or maps anything to host ID 0 stops the container before the command runs ([lxc_container.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_container.rs#L519-L591)). The same function refuses `lxc.net.0.type=none`, which would share the host network. Running `lxc-exec` through `sudo` does not skip the check: root needs nonzero ranges in `/etc/subuid` and `/etc/subgid` and matching `lxc.idmap` entries ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L76-L96)).

### Filesystem policy as mount entries

`configure_filesystem_mounts` writes LXC mount entries in the same parent-to-child order as Bubblewrap ([filesystem_mounts.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/filesystem_mounts.rs#L120-L199)). A read-write or read-only path is bound at the same path inside the container. A denied file is masked with `/dev/null`, and a denied directory with a tmpfs; when a granted path lies beneath the denied directory, the tmpfs gets `size=1m` to hold the mount points. A denied symbolic link is resolved, and its real target is masked. Paths that contain whitespace are rejected ([L16-L28](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/filesystem_mounts.rs#L16-L28)), and `..` is rejected by the same shared check as Bubblewrap ([lxc_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_runner.rs#L1090-L1105)).

The container's root user is an unused ID on the host, 100000 with the ID map of lab L300-04. It is neither the caller nor in the caller's group, so only the permissions for other users apply to the folders on the way to a granted path. On GitHub's Ubuntu runner, whose home folders have mode 750, a grant inside the home folder failed ([L300-04](../../../workshops/L300-04-linux-backends/README.md#when-a-step-fails)). The LXC guide gives `chmod o+x ~` only for running LXC without root ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L66-L74)).

The two ways of running MXC reported that failure differently. `lxc-exec` passed on `lxc-start`'s own error, `safe_mount: 1220 Permission denied - Failed to mount …`. The SDKs reported only that the container was `ABORTING` instead of `RUNNING`. Only the executor binary installs MXC's signal watchdog ([signal_cleanup.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/signal_cleanup.rs#L10-L12)), and with it, `lxc-start` runs in the foreground and its error output is kept ([signal_cleanup.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/signal_cleanup.rs#L330-L336)). Without it, `lxc-start` runs in its default mode, which starts the container in the background and reports only its state ([lxc_container.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_container.rs#L574-L582)).

### Network filtering

`plan_network` decides whether the container gets an interface. If egress is `deny` with no `allow` rules, and ingress and host loopback are both `deny`, the container starts with no interface; otherwise it is filtered ([network_iptables.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/network_iptables.rs#L32-L50)). An omitted `egress` or `ingress` section counts as `deny` ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L301-L303)). Unlike Bubblewrap, `deny` rules alone do not give the container an interface, and an inbound `allow` does.

Before every start, `network_startup::configure` removes `net_admin` and `net_raw` from the container's capabilities, so the workload cannot change its own firewall, and for a filtered run writes the rules that LXC applies at startup ([network_startup.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/network_startup.rs#L19-L27), [lxc_container.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_container.rs#L313-L335)). The runner then records the inbound and outbound chains for cleanup ([lxc_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_runner.rs#L705-L728)).

A container without configured addresses gets one through the host's `lxc-net` bridge, with dnsmasq serving DHCP. MXC reserves an IPv4 address in that pool, may restart `lxc-net` to enable reservations, and needs BusyBox `udhcpc` for this path ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L98-L143)). If no IPv4 address arrives in 30 seconds, startup fails with a hint to check `lxc-net` and dnsmasq ([lxc_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_runner.rs#L390-L420)). [v1.3.0](https://github.com/microsoft/mxc/releases/tag/v1.3.0) fixed a MAC address race that could make these reservations fail.

The host forwards the bridge's traffic, so its `FORWARD` chain must accept it. On GitHub's runner, Docker had set that chain's policy to `DROP`, and the allowed address was blocked too ([Docker documentation](https://docs.docker.com/engine/network/packet-filtering-firewalls/#docker-on-a-router)). In WSL2, where Docker had set the same policy, two rules in Docker's `DOCKER-USER` chain were enough to let the bridge's traffic through ([L300-04](../../../workshops/L300-04-linux-backends/README.md#prerequisites)). Turning on the reservations restarts `lxc-net`, which briefly cuts the network of any other container on the bridge ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L121-L123), [LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L142-L143)). After the runs, `iptables -S` on the host listed no MXC rule. MXC's reservation folder `/var/lib/mxc-lxc-network` and the lines it adds to the configuration of `lxc-net` stayed on the host, as did the image cache of `lxc-create` and LXC's AppArmor cache; lab [L300-04](../../../workshops/L300-04-linux-backends/README.md#clean-up) lists them and how to undo them. In WSL2, whose kernel does not enable AppArmor, the run made no AppArmor cache.

A loopback proxy works differently from Bubblewrap: MXC listens on the container's own loopback during the run and carries each connection to the host proxy. The proxy host may be `localhost`, `127.0.0.1` or `::1` ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L266-L290)).

## Bubblewrap and LXC compared

| Aspect | Bubblewrap | LXC |
|---|---|---|
| Privileges | None, in every network mode | Root for any network filtering; unprivileged LXC only without a `network` section |
| Root file system | The host's system folders, read-only | A distribution image from `lxc-create` |
| Lifetime | One `bwrap` process per run | A container that can outlive the run (`lifecycle`) |
| Workload hardening by MXC | `--cap-drop ALL`, always-on seccomp, no new user namespaces, startup barrier | Unprivileged ID maps checked, `net_admin` and `net_raw` removed |
| No-network condition | No `egress`, or egress `deny` with no rules at all | No `egress`, or egress `deny` with no `allow` rules; and no `ingress`, or ingress and host loopback both `deny` |
| Inbound `allow` | Refused | Gives the container a filtered interface |
| Network path | slirp4netns and iptables in a private namespace | Bridge, DHCP reservation and iptables in the container's namespace |
| Proxy host | `127.0.0.1` or `localhost`; `[::1]` is refused, because the gateway reaches only IPv4 ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L981-L983)) | `localhost`, `127.0.0.1` or `::1` ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L284)) |

The comparison table in the Bubblewrap guide still says LXC needs root ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1210-L1217)); the LXC guide describes the narrower rule above. Streaming, PTYs and container lifecycles are covered in [10 Lifecycle and I/O](10-lifecycle-and-io.md).

## The original plan

`docs/development/plans/bubblewrap-backend.md` is titled "Feasibility Evaluation" and has no status line; read it as history, not as a commitment ([plan](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/bubblewrap-backend.md?plain=1#L1-L3)). Two of its ideas shipped differently:

- It proposed adding a Bubblewrap arm to `lxc-exec` ([plan](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/bubblewrap-backend.md?plain=1#L209-L222)). `lxc-exec` does run Bubblewrap in v1.3.0, but the choice is made in the shared engine, as shown in the first section.
- It proposed sharing the host network namespace and filtering with LXC's root-only iptables manager ([plan](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/bubblewrap-backend.md?plain=1#L266-L295)). v1.3.0 instead always uses a private namespace, and filters inside it with slirp4netns and namespace-local iptables, without root.

## What was verified

| What | Environment | Result |
|---|---|---|
| The baseline sandbox, the denied folder inside a read-write grant, the `..` rejection, `unshare -U`, and the missing-denial version error | Ubuntu 24.04.1 on WSL2 (WSL 3.1.0.0, kernel 6.18.64.2-microsoft-standard-WSL2), bwrap 0.9.0, `lxc-exec` v1.3.0 | Verified on 2026-12-22, as shown on this page |
| The isolated and firewall-enforced network modes | The same, with slirp4netns 1.2.1 and iptables 1.8.10 (nf_tables), without root | Verified on 2026-12-22, as shown on this page |
| The sandbox's resolver in the firewall-enforced mode | The same, and GitHub's `ubuntu-24.04` and `ubuntu-22.04` runners | Verified on 2026-12-24 by lab L300-04: the host's nameserver in WSL2; `10.0.2.3` and the warning about DNS on the runners whose resolver was `127.0.0.53` |
| The proxy-only mode | — | Not run for this page; it needs a proxy on the host's loopback |
| LXC in CI: the refusal without an ID map, a filesystem grant, the bridge with one allowed address, a home folder of mode 750, Docker's `FORWARD DROP`, and what stays on the host | GitHub's `ubuntu-24.04` runner (kernel 7.0.0-1020-azure), LXC 5.0.3, as root through `sudo` | Verified in CI on 2026-12-24 by lab [L300-04](../../../workshops/L300-04-linux-backends/README.md#verification-record) |
| LXC in WSL2: a filesystem grant, the bridge with one allowed address, Docker's `FORWARD DROP` with and without two `DOCKER-USER` rules for `lxcbr0`, and what stays on the host | Ubuntu 24.04.1 on WSL2 (WSL 3.1.0.0, kernel 6.18.64.2-microsoft-standard-WSL2), LXC 5.0.3, as root through `wsl.exe -d Ubuntu-24.04 -u root` | Verified on 2026-12-27 by lab [L300-04](../../../workshops/L300-04-linux-backends/README.md#verification-record). LXC was installed for the run and removed afterwards |

## Summary

| Topic | Remember |
|---|---|
| Selection | `process` and `bubblewrap` run Bubblewrap; `lxc` runs LXC; backends that Linux lacks fail closed |
| Bubblewrap baseline | System folders read-only, private `/tmp`, `/dev` and `/proc`, nothing else |
| Filesystem policy | `--bind`, `--ro-bind`, read-only tmpfs or `/dev/null`; deepest path wins; `..` rejected |
| Hardening | `--cap-drop ALL`, always-on seccomp, no new user namespaces, startup barrier |
| Network | Always a private namespace; in the proxy-only and firewall-enforced modes, slirp4netns and namespace-local iptables, without root; inbound `allow` refused |
| LXC | Own root file system, unprivileged ID maps, root for network filtering, `lxc-net` for DHCP; other users must be able to enter the granted folders, and the host's `FORWARD` chain must let the bridge out |

## Next steps

- [05 Setting up MXC](../05-setup.md#run-a-contained-command): run Bubblewrap requests yourself
- [Architecture 03: The policy model](03-policy-model.md): how the policy fields are defined and checked
- [Architecture 06: WSLc](06-wslc.md): run Linux containers from Windows
