# L300-04 Linux backends: Bubblewrap and LXC

English | [日本語](README.ja.md)

> **Level:** L300 · **Time:** about 45 minutes · **Runs on:** Linux, tested on x86-64: Bubblewrap as yourself, LXC as root on a host that you can throw away (on another OS, the programs stop with a message) · **Languages:** TypeScript, C#, Rust · **Based on:** MXC v1.3.0

## Goal

Run one probe in the two Linux backends of MXC, and compare what it sees from the inside. Bubblewrap runs the probe as you, in a view of this host's own system folders; LXC runs it as root in an Alpine container, where root is an unused range of host IDs. The probe reports who runs it, with which privileges, files and system calls, and which network it gets under a policy that lets out only HTTPS to `1.1.1.1`. Then you take away, one at a time, what each backend needs from the host, and read what MXC and the lab's checks say.

```mermaid
flowchart LR
    subgraph host["Linux host"]
        prog["Your program<br/>with the MXC SDK"]
        subgraph bw["Bubblewrap: you, no capabilities"]
            p1["probe.sh<br/>in the host's system folders"]
        end
        slirp["slirp4netns<br/>tap0 10.0.2.100"]
        subgraph lxc["LXC: root is host ID 100000"]
            p2["probe.sh<br/>in Alpine 3.23"]
        end
        bridge["lxcbr0 10.0.3.1<br/>with dnsmasq"]
    end
    prog -- "run, as you" --> bw
    prog -- "run, as root" --> lxc
    p1 -- "part 3" --> slirp
    p2 -- "part 3, eth0" --> bridge
    slirp -- "HTTPS to 1.1.1.1 only" --> internet["Internet"]
    bridge -- "HTTPS to 1.1.1.1 only" --> internet
```

[Architecture 07: Linux backends](../../docs/en/architecture/07-linux-backends.md) explains how the two backends work. This lab runs them from the SDKs, looks at the result from the inside, and shows what each needs from the host.

## Audience and perspective

For platform engineers who run MXC on Linux hosts, and for developers who choose between the two backends. Do [L100-03](../L100-03-sdk-quickstart/README.md) first, for the SDK basics, and [L200-02](../L200-02-network-policy/README.md) for network policies.

The lab answers the questions that come up before MXC runs on a Linux host. Who runs the workload in each backend, and with which privileges? What does it see of the host's files, and what does each backend's seccomp filter refuse? Which network and which resolver does a sandbox get? What must the host provide for each backend, what does MXC say when something is missing, and what does LXC leave on the host?

## Prerequisites

- Linux on x86-64 or AArch64. MXC's Bubblewrap backend needs a seccomp program for the architecture ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L28-L31)). This guide ran the lab on x86-64 only. On another OS, each program prints `This lab needs Linux: Bubblewrap and LXC are Linux backends, and this host is not Linux.` on stderr and exits with code 1.
- The tools for each language that you want to run, as in [L100-03](../L100-03-sdk-quickstart/README.md#prerequisites). On Linux, the Rust SDK also needs `pkg-config` and the OpenSSL headers ([05 Setup](../../docs/en/05-setup.md#rust-on-linux-install-openssl-first)). It has both Linux backends without any feature, so the lab's [`Cargo.toml`](rust/Cargo.toml) turns on none.

For Bubblewrap (steps 2 to 4, as yourself):

- Bubblewrap 0.5.0 or later ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L32-L45)). For a sandbox with a network, as in part 3, also `slirp4netns`, `unshare` and `nsenter` from util-linux, `ip` from iproute2, the `iptables` tools, and the `nf_conntrack` kernel module loaded ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L65-L77)). A sandbox without a network, as in part 2, needs only Bubblewrap. On Ubuntu, the guide's two commands in one ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L34-L36), [Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L88-L90)):

  ```bash
  sudo apt install bubblewrap slirp4netns util-linux iptables iproute2
  ```

- Unprivileged user namespaces. On Ubuntu 24.04 and later, AppArmor restricts them, as MXC's own message says ([proxy_network.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L1357-L1366)). If this prints `kernel.apparmor_restrict_unprivileged_userns = 1`, the host refuses them:

  ```bash
  sysctl kernel.apparmor_restrict_unprivileged_userns
  ```

  The message suggests two ways out: an AppArmor profile that permits user namespaces for the program, or clearing the setting on a host that you can throw away. This guide tried only the second, on GitHub's Ubuntu 24.04 runner, which is thrown away after each job. The setting lasts until the next boot:

  ```bash
  sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0
  ```

  Ubuntu 24.04 on WSL2 has no such setting (`sysctl` cannot find it), and needs nothing.
- `python3` in `/usr/bin`, for step 10. Ubuntu has it.
- Run the Bubblewrap part as yourself, not as root. A root caller needs subordinate IDs that an administrator reserved in `/etc/subuid` and `/etc/subgid` ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L123-L130)), and the lab's checks expect your own user.

For LXC (steps 5 and 6), on a host that you can throw away, such as a VM. The lab's [workflow](../../.github/workflows/l300-04-linux-backends.yml) does this part on GitHub's Ubuntu 24.04 runner. If you run it on a host that you keep, as this guide did once in WSL2, undo the changes afterwards as [Clean up](#clean-up) shows. You need root, and you change the host:

- LXC 5.0 or later, from the `lxc` package ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L37-L45)). On Ubuntu, the package also sets up `lxc-net`, which runs the bridge `lxcbr0` with dnsmasq:

  ```bash
  sudo apt install lxc
  ```

- BusyBox with the `udhcpc` applet. MXC reserves each container's address with it on the host ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L109-L111), [reserve-address.sh](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/reserve-address.sh#L156-L157)). If `busybox --list | grep -x udhcpc` prints nothing, run `sudo apt install busybox-static`. GitHub's runner already had `busybox-static`.
- An unused range of host IDs for root, and an ID map that gives it to the containers. MXC refuses to run a command in a container whose root is root on the host ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L76-L96)). The commands below reserve `100000` to `165535`, so first check that no other entry in `/etc/subuid` and `/etc/subgid` uses any of it. On Ubuntu, the first user often has `100000:65536` already, and so did the WSL2 distribution where this guide ran LXC. In that case, choose a free range, such as `165536:65536`, and use its start instead of `100000` in these commands and in [Clean up](#clean-up). Your output then shows that start in `uid_map` where [Read the LXC output](#6-read-the-lxc-output) shows `100000`. To reserve the range:

  ```bash
  for file in /etc/subuid /etc/subgid; do
    sudo grep -Fxq 'root:100000:65536' "$file" || echo 'root:100000:65536' | sudo tee -a "$file" > /dev/null
  done
  printf '%s\n' 'lxc.idmap = u 0 100000 65536' 'lxc.idmap = g 0 100000 65536' | sudo tee -a /etc/lxc/default.conf > /dev/null
  ```

  Ubuntu's `/etc/lxc/default.conf` has no `lxc.idmap` lines. If yours has some, replace them, as the LXC guide shows.
- Other users must be able to enter every folder on the way to the lab's `workload` folder, and read `workload/probe.sh`. LXC mounts the granted folder as the container's root user (host ID 100000 with the commands above), which is neither you nor in your group, so only the permissions for other users apply. Ubuntu creates home folders with mode 750, which other users cannot enter. See which folder stops them:

  ```bash
  namei -l "$PWD/workload"
  ```

  Either copy the lab to a folder outside your home, such as `/tmp`, or let other users enter your home folder with `chmod o+x ~`. After `chmod o+x ~`, other users can open the files in your home folder whose names they know, when the files themselves allow it. The LXC guide gives `chmod o+x ~` only for running LXC without root ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L66-L74)); with an ID map for root, the same applies.
- If Docker is installed, the host's firewall may drop the containers' traffic. When Docker turns on IP forwarding at its start, it also sets forwarded packets to be dropped unless a rule accepts them ([Docker documentation](https://docs.docker.com/engine/network/packet-filtering-firewalls/#docker-on-a-router)), and the traffic of `lxcbr0` is forwarded. If the first line of `sudo iptables -S FORWARD` is `-P FORWARD DROP`, accept the traffic of `lxcbr0`. On a host that you keep, add two rules to Docker's `DOCKER-USER` chain, which Docker processes before its own rules ([Docker documentation](https://docs.docker.com/engine/network/firewall-iptables/#allow-forwarding-between-host-interfaces)). The first accepts what the containers send, and the second only the replies to them:

  ```bash
  sudo iptables -I DOCKER-USER 1 -i lxcbr0 -j ACCEPT
  sudo iptables -I DOCKER-USER 2 -o lxcbr0 -m conntrack --ctstate RELATED,ESTABLISHED -j ACCEPT
  ```

  In WSL2, these two rules were enough, and the policy stayed `DROP` ([verification record](#verification-record)). The first rule names only the interface that the traffic comes from, so it accepts forwarding from `lxcbr0` to any interface. Docker's example also names the outgoing interface, with `-o`; this guide did not try that form. The commands change only the running rules and do not save them; [Clean up](#clean-up) removes them. On a host that you throw away, such as GitHub's runner in the lab's workflow, you can accept all forwarded traffic instead:

  ```bash
  sudo iptables -P FORWARD ACCEPT
  ```

  This guide did not try Docker's `ip-forward-no-drop` option.
- Internet access from the host at the first run. MXC creates each container with `lxc-create -t download`, which downloads the Alpine 3.23 image over the host's network, outside the policy ([lxc_container.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_container.rs#L172-L181)). `lxc-create` keeps the image in `/var/cache/lxc/download` for later runs.
- The first run with a network turns on address reservations in `lxc-net` and restarts it, which briefly cuts the network of any other container on `lxcbr0` ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L121-L123), [LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L142-L143)).

The commands below use paths relative to the lab's folder, `workshops/L300-04-linux-backends`.

## Steps

### 1. Read the program

The three programs are [`node/linux-backends.ts`](node/linux-backends.ts), [`dotnet/Program.cs`](dotnet/Program.cs) and [`rust/src/main.rs`](rust/src/main.rs). They run [`workload/probe.sh`](workload/probe.sh) in the backend that you name, `bubblewrap` (the default) or `lxc`, and turn its `name: value` lines into 15 steps in three parts:

| Part | Steps | What the program does |
|---|---|---|
| 1. What this host offers | 1–2 | Asks the SDK whether the platform is supported, and which backends this host can run, with their capabilities and warnings |
| 2. Inside the backend, with no network | 3–11 | Runs `probe.sh inside`, and prints who runs it, its capabilities and other limits, the root file system, what it sees of the lab folder, whether it may create a user namespace, what the seccomp filter does to eight system calls, and its network interfaces |
| 3. Inside the backend, with HTTPS to `1.1.1.1` allowed | 12–15 | Runs `probe.sh network`, and prints the network interfaces, the resolver, and which of two HTTPS servers the probe reaches |

In TypeScript, the backend and the network policy of part 3 are:

```typescript
const containment: mxc.Containment = backend === 'lxc'
  ? { type: 'lxc', config: { distribution: 'alpine', release: '3.23' } }
  : { type: 'bubblewrap' };
// Only HTTPS to 1.1.1.1 goes out. Everything else, DNS included, stays denied.
const httpsTo1111: mxc.NetworkPolicy = {
  egress: { default: 'deny', allow: [{ to: [{ cidr: '1.1.1.1/32' }], ports: [{ protocol: 'tcp', port: 443 }] }] },
};
```

Each part is one run. The policy grants only the `workload` folder, read-only, and the probe gets the lab folder as an argument, to show what else of the lab it can see. Part 2 passes no network policy, which denies all traffic in both backends; part 3 passes `httpsTo1111`:

```typescript
const result = await mxc.run({
  command: `sh ${quoted(probe)} ${part} ${quoted(lab)}`,
  containment,
  filesystem: { readonlyPaths: [workload] },
  network,
  timeoutMs: 120_000,
});
```

The probe is a POSIX shell script that runs under dash on Ubuntu and BusyBox ash on Alpine. For step 10 it starts `python3`, which makes eight system calls, five of them `socket`, and prints the error number of each. The Alpine image has no `python3`, so LXC skips that step.

The SDK names that the programs use:

| What | TypeScript (`@microsoft/mxc-sdk/v1`) | C# (`Microsoft.Mxc.Sdk.V1`) | Rust (`mxc_sdk::v1`) |
|---|---|---|---|
| Is the platform supported, and with which backends? | `getPlatformSupport()` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L87-L102)) | `MxcPlatform.GetPlatformSupport()` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L362-L376)) | `platform_support()` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L207-L221)) |
| Which backends can this host run, with which capabilities? | `getAvailableBackends()` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L104-L113)) | `MxcPlatform.GetAvailableBackends()` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L353-L359)) | `available_backends()` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L63-L72)) |
| Run a command and wait for it | `run` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L189-L195)) | `MxcContainer.RunAsync` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L126-L138)) | `run` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L233-L239)) |
| Bubblewrap | `{ type: 'bubblewrap' }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L184-L186)) | `new Containment.Bubblewrap()` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L194-L202)) | `Containment::Bubblewrap` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L153-L162)) |
| LXC, with the distribution and release of the image | `{ type: 'lxc', config: { distribution, release } }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L173-L176), [types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L404-L414)) | `new Containment.Lxc { Distribution, Release }`, `alpine` and `3.23` by default ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L218-L229)) | `Containment::Lxc` with an `LxcConfig` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L153-L162), [types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L966-L979)) |

Each step prints its number, its title and its result; detail lines are indented. An MXC error prints as its code and who must act on it, as in [L200-05](../L200-05-pre-run-checks/README.md), followed by its message, one indented line for each line of the message.

### 2. Run the program with Bubblewrap

As yourself, in the lab's folder, run the program in your language.

TypeScript:

```bash
cd node
npm ci
node linux-backends.ts
```

C#:

```bash
cd dotnet
dotnet run
```

Rust:

```bash
cd rust
cargo run --locked
```

Each program took a few seconds in WSL2, after the build.

### 3. Read the Bubblewrap output

The TypeScript program printed this in Ubuntu 24.04 on WSL2:

```text
Part 1. What this host offers
1. Platform support: supported; backends bubblewrap
2. Available backends: 1
   bubblewrap: capabilities proxyEnforcement; 0 warning(s)

Part 2. Inside Bubblewrap, with no network
3. Run the probe: exit 0; 0 warning(s)
4. Identity: uid 1000, gid 1000 (this program: uid 1000); uid_map 1000 0 1
5. Capabilities: effective 0000000000000000 (none); bounding 0000000000000000 (none)
6. Other limits: NoNewPrivs 1; Seccomp 2; filters 1
7. Root file system: Ubuntu 24.04.1 LTS (this host: Ubuntu 24.04.1 LTS)
8. Host folders: <lab> contains workload; writing to workload: Read-only file system
9. A new user namespace (unshare -U true): Operation not permitted
10. System calls (python3): 8 result(s)
   socket AF_INET: allowed
   socket AF_UNIX: allowed
   socket AF_NETLINK: allowed
   socket AF_ALG: 1 Operation not permitted
   socket AF_VSOCK: 1 Operation not permitted
   io_uring_setup: 38 Function not implemented
   clone3 with size 0: 38 Function not implemented
   unshare(CLONE_NEWUSER): 1 Operation not permitted
11. Network interfaces: lo

Part 3. Inside Bubblewrap, with HTTPS to 1.1.1.1 allowed
12. Run the probe: exit 0; 0 warning(s)
13. Network interfaces: lo, tap0; tap0 10.0.2.100/24; gateway 10.0.2.2
14. Resolver: 172.28.80.1 (this host: 172.28.80.1)
15. HTTPS from the sandbox: 1.1.1.1 reached; 1.0.0.1 blocked
```

The C# and Rust programs print the same. `<lab>` stands for the lab's folder, so that the output is the same on every PC.

**Part 1. What this host offers.** Bubblewrap is the only Linux backend here, because LXC is not installed. `proxyEnforcement` means that this host can enforce a proxy-only network. Egress rules, as in part 3, depend on the same check of the tools and namespaces ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L65-L77)). When the check fails, Bubblewrap is still listed, without the capability and with a warning that says why ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1112-L1114)). Step 4 shows one.

**Part 2. Who runs, with which limits.** The probe runs as you (step 4). In `uid_map`, the first number is the ID inside the sandbox and the second the ID in the parent user namespace. `1000 0 1` maps your ID to root of an outer user namespace that `bwrap` creates first, and that root is you again on the host. Bubblewrap needs root in the outer namespace to set up the sandbox, for example to mount `/dev/pts`, and then gives the workload your own ID in a namespace nested inside it ([bubblewrap.c](https://github.com/containers/bubblewrap/blob/v0.9.0/bubblewrap.c#L3052-L3069), [bubblewrap.c](https://github.com/containers/bubblewrap/blob/v0.9.0/bubblewrap.c#L3209-L3247)). The workload has no capabilities at all, has no-new-privileges set, and runs under one seccomp filter (step 6; `Seccomp 2` is filter mode). MXC drops every capability with `--cap-drop ALL` ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L261)), and holds each launch at Bubblewrap's startup barrier until the sandbox has empty capability sets and no-new-privileges set ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L272-L279)).

**What it sees of the host.** The root file system is the host's own (step 7): MXC has Bubblewrap mount a small set of the host's system folders read-only, such as `/usr/bin`, `/usr/lib` and `/etc`, and the rest of the host, your home folder included, stays hidden unless the policy grants it ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L248-L254)). Of the lab folder, the probe sees only the granted `workload` folder, and a write to it fails with `EROFS` (step 8).

**What the seccomp filter refuses.** `unshare -U` fails (step 9): MXC's filter refuses new user namespaces, which would give the workload full capabilities inside them. Step 10 shows the filter call by call. `socket` is allowed for the Unix, IPv4, IPv6 and netlink families, and fails with `EPERM` for the rest, such as `AF_ALG` and `AF_VSOCK`. `io_uring_setup` fails with `ENOSYS`, because io_uring can create sockets that seccomp cannot inspect. Every `clone3` fails with `ENOSYS`, because seccomp cannot inspect its flags, and glibc then falls back to `clone`; with `CLONE_NEWUSER`, `unshare` and `clone` fail with `EPERM` ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L257-L259), [Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L287-L306)). With no network policy, the sandbox has only its loopback interface (step 11).

**Part 3. The network.** With an allow rule, MXC gives the sandbox a network namespace of its own, connected through `slirp4netns`: `tap0` with `10.0.2.100`, and `10.0.2.2` as the gateway to the host (step 13). A default-deny chain in that namespace lets out only TCP 443 to `1.1.1.1`, so `1.0.0.1` is blocked (step 15) ([architecture 07](../../docs/en/architecture/07-linux-backends.md#network-modes-inside)).

The resolver (step 14) depends on the host. In WSL2, the sandbox uses the host's own nameserver, `172.28.80.1`, which is the Windows host. When every nameserver of the host is a loopback address, such as systemd-resolved's `127.0.0.53`, the sandbox could not reach it from its own network namespace. MXC then points the sandbox at slirp's DNS forwarder, `10.0.2.3`, which passes the queries to the host's nameserver ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L620-L643), [proxy_network.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L1636-L1655)). That was the case on GitHub's Ubuntu runners in this lab's runs, whose `/etc/resolv.conf` listed only `127.0.0.53`. There, step 12 warned that DNS cannot work, because the policy does not allow it ([bwrap_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_runner.rs#L481-L487)):

```text
12. Run the probe: exit 0; 1 warning(s)
   warning: WARNING: Bubblewrap pointed the sandbox at slirp's DNS forwarder 10.0.2.3 because the host resolves through a loopback nameserver, but network.egress does not admit UDP or TCP port 53 to it, so queries are dropped and names will not resolve. Add an allow rule for '10.0.2.3/32' on port 53 with protocol 'any' if the workload needs to resolve names; a resolver falls back to TCP for answers that do not fit a datagram.
13. Network interfaces: lo, tap0; tap0 10.0.2.100/24; gateway 10.0.2.2
14. Resolver: 10.0.2.3 (this host: 127.0.0.53)
15. HTTPS from the sandbox: 1.1.1.1 reached; 1.0.0.1 blocked
```

The probe uses addresses only, so it needs no names.

Some runners also list a nameserver that is not a loopback address, such as `168.63.129.16` ([L200-02's record](../L200-02-network-policy/README.md#verification-record)). MXC replaces the resolver only when every nameserver is a loopback address ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L637-L640)), so the warning and `10.0.2.3` appear only in that case. The verify script reads `/etc/resolv.conf` and expects whichever case applies.

### 4. Break slirp4netns

MXC looks for its host tools on `PATH` first, then in the usual system folders, and uses the first copy that it finds. If that copy fails, the request fails; MXC does not try another copy ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L197-L214)). The lab has a `slirp4netns` that fails every call, [`stubs/broken-slirp4netns/slirp4netns`](stubs/broken-slirp4netns/slirp4netns). Put its folder first on `PATH`, in the `node` folder:

```bash
PATH="$(dirname "$PWD")/stubs/broken-slirp4netns:$PATH" node linux-backends.ts
```

Steps 2 and 12 change, and the rest of part 2 runs as before:

```text
2. Available backends: 1
   bubblewrap: capabilities none; 1 warning(s)
     warning: Bubblewrap: runtimeConfig.networkProxy requires a working slirp4netns installation (<lab>/stubs/broken-slirp4netns/slirp4netns --version exited with exit status: 1)
...
12. Run the probe: backend_error, it failed while running; read the message
   Bubblewrap: network.egress requires a working slirp4netns installation (<lab>/stubs/broken-slirp4netns/slirp4netns --version exited with exit status: 1)
13. Network interfaces: not run
```

Part 1 already says that a sandbox with a network would fail here, and names the tool. A sandbox without a network needs no `slirp4netns`, so part 2 still runs. In part 3, MXC checks the tool before it starts the sandbox, and refuses the run with a message that names it ([proxy_network.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L2224-L2242)). It does not run the probe without the network that the policy asks for; the Bubblewrap guide says that there is deliberately no automatic fallback ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1096-L1101)).

### 5. Run the program with LXC

On a host with the prerequisites for LXC, run the program as root, with `lxc` as its argument. `sudo` resets `PATH`, so give it the full path of the tool. Build as yourself and run as root, so that the build output stays yours.

TypeScript, in the `node` folder, after `npm ci`:

```bash
sudo "$(command -v node)" linux-backends.ts lxc
```

C#, in the `dotnet` folder:

```bash
dotnet build
sudo "$(command -v dotnet)" bin/Debug/net8.0/LinuxBackends.dll lxc
```

Rust, in the `rust` folder:

```bash
cargo build --locked
sudo target/debug/l300-04-linux-backends lxc
```

On GitHub's runner, the three programs took 44 seconds together. On a new Ubuntu host, you meet these failures in this order, until the host has everything; [When a step fails](#when-a-step-fails) shows each message:

1. Without LXC, steps 1 and 2 do not list `lxc`, and steps 3 and 12 say that the LXC runtime is not available.
2. Without the ID map, steps 3 and 12 say that row 1 of `uid_map` maps to outside ID 0.
3. With the lab in a home folder of mode 750, steps 3 and 12 say only that the container was aborting.
4. Without BusyBox, step 12 fails with a message that asks for it. Part 2 needs no network, so it runs.
5. Behind Docker's `FORWARD DROP`, step 15 shows both addresses blocked.

### 6. Read the LXC output

The TypeScript program printed this on GitHub's Ubuntu 24.04 runner:

```text
Part 1. What this host offers
1. Platform support: supported; backends lxc
2. Available backends: 1
   lxc: capabilities none; 0 warning(s)

Part 2. Inside LXC (alpine 3.23), with no network
3. Run the probe: exit 0; 0 warning(s)
4. Identity: uid 0, gid 0 (this program: uid 0); uid_map 0 100000 65536
5. Capabilities: effective 000001ffffffcfff (39 of 41; not net_admin, net_raw); bounding 000001ffffffcfff (39 of 41; not net_admin, net_raw)
6. Other limits: NoNewPrivs 0; Seccomp 2; filters 1
7. Root file system: Alpine Linux v3.23 (this host: Ubuntu 24.04.5 LTS)
8. Host folders: <lab> contains workload; writing to workload: Read-only file system
9. A new user namespace (unshare -U true): allowed
10. System calls (python3): skipped, python3 is not in this root file system
11. Network interfaces: lo

Part 3. Inside LXC (alpine 3.23), with HTTPS to 1.1.1.1 allowed
12. Run the probe: exit 0; 0 warning(s)
13. Network interfaces: lo, eth0; eth0 10.0.3.81/24; gateway 10.0.3.1
14. Resolver: 10.0.3.1 (this host: 127.0.0.53)
15. HTTPS from the sandbox: 1.1.1.1 reached; 1.0.0.1 blocked
```

The C# and Rust programs print the same, apart from the address of `eth0`, which `lxc-net` gives each new container.

**Part 1.** The runner had no Bubblewrap, so `lxc` is the only backend. LXC reports no capabilities.

**Part 2. Root, but not the host's root.** The probe runs as root in the container (step 4), and `uid_map 0 100000 65536` maps that root to host ID 100000, the start of the range from the prerequisites. MXC reads the map after LXC starts the container, and stops the container before the command runs if any row maps to host ID 0 ([lxc_container.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_container.rs#L491-L545)). Root in the container keeps 39 of the 41 capabilities of this kernel: before every start, MXC removes `net_admin` and `net_raw`, so the workload cannot change its own firewall ([network_startup.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/network_startup.rs#L19-L27), [lxc_container.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_container.rs#L313-L335)). These capabilities hold only in the container's user namespace, not on the host. MXC's LXC backend sets no seccomp filter and no no-new-privileges itself, so the one filter in step 6 comes from LXC's settings for the container.

**A root file system of its own.** The container runs Alpine Linux 3.23, not the host's Ubuntu (step 7): LXC builds it from the downloaded image. Of the lab folder, the probe again sees only the granted `workload` folder, read-only (step 8): MXC writes a mount entry that binds it at the same path in the container ([lxc_container.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_container.rs#L404-L429), [architecture 07](../../docs/en/architecture/07-linux-backends.md#filesystem-policy-as-mount-entries)). `unshare -U` works here (step 9): LXC's filter lets the workload create user namespaces, unlike MXC's Bubblewrap filter. Alpine has no `python3`, so step 10 is skipped.

**Part 3. The bridge.** The container gets `eth0` on LXC's bridge `lxcbr0`, with an address that MXC reserves in the DHCP pool of `lxc-net` (step 13) ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L105-L123)). Its resolver is the bridge's dnsmasq at `10.0.3.1` (step 14), whatever the host uses. MXC writes the egress rules into a chain in the container's own network namespace, and hooks that chain into the container's `OUTPUT` chain, so only HTTPS to `1.1.1.1` leaves the container (step 15) ([network_iptables.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/network_iptables.rs#L326-L351), [LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L261-L264)). After the runs, `sudo iptables -S` on the host listed no MXC rule. The policy denies DNS here too: egress rules govern port 53 like any other destination ([LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L256-L259)).

Each run is a new container with a random name, which the SDK destroys when the run ends ([container.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/container.ts#L224-L233)). After the runs, `sudo lxc-ls -f` printed nothing.

### 7. Compare with the host

Run the probe on the host, outside any sandbox, in the lab's folder:

```bash
sh workload/probe.sh inside .
```

In WSL2, as the same user as in step 3, it printed:

```text
uid: 1000
gid: 1000
uid_map: 0 0 4294967295
CapEff: 0000000000000000 (none)
CapBnd: 000001ffffffffff (all 41)
NoNewPrivs: 0
Seccomp: 0
Seccomp_filters: 0
os: Ubuntu 24.04.1 LTS
lab folder: README.ja.md README.md dotnet node rust stubs verify.mjs workload
write to workload: allowed
unshare -U: allowed
seccomp: socket AF_INET: allowed
seccomp: socket AF_UNIX: allowed
seccomp: socket AF_NETLINK: allowed
seccomp: socket AF_ALG: allowed
seccomp: socket AF_VSOCK: allowed
seccomp: io_uring_setup: allowed
seccomp: clone3 with size 0: 22 Invalid argument
seccomp: unshare(CLONE_NEWUSER): allowed
interfaces: lo, eth0, ...
```

The last line lists the host's interfaces, cut here. Outside the sandbox, the same user sees the whole lab, can write to it, may create user namespaces, and has no seccomp filter. `clone3` with size 0 reaches the kernel, which refuses it with `EINVAL`; in the sandbox, the filter answered `ENOSYS` before the kernel saw the call. A normal user has no effective capabilities on the host either, but its bounding set holds all 41; in the sandbox, MXC empties both.

## Expected output

| Part | Bubblewrap, as yourself | LXC, as root |
|---|---|---|
| 1 | `bubblewrap` with `proxyEnforcement` and no warning | `lxc`, with no capability and no warning |
| 2 | Your ID, `uid_map <your ID> 0 1`, no capabilities, `NoNewPrivs 1`, one seccomp filter. The host's own system. Of the lab, only `workload`, read-only. The filter refuses `unshare -U` and the calls on its list. Only `lo` | Root, mapped to host ID 100000. 39 of 41 capabilities, without `net_admin` and `net_raw`. `NoNewPrivs 0`, one seccomp filter. Alpine Linux v3.23. Of the lab, only `workload`, read-only. `unshare -U` allowed; step 10 skipped. Only `lo` |
| 3 | `tap0` `10.0.2.100/24` via `10.0.2.2`. The host's resolver, or `10.0.2.3` with a warning when all the host's nameservers are loopback. `1.1.1.1` reached, `1.0.0.1` blocked | `eth0` on the bridge via `10.0.3.1`, which is also the resolver. `1.1.1.1` reached, `1.0.0.1` blocked |
| Step 4 of this lab | Step 2 loses `proxyEnforcement` and warns about `slirp4netns`. Part 2 runs as before. Step 12: `backend_error` that names the broken `slirp4netns` | — |
| Another OS | Each program prints `This lab needs Linux: Bubblewrap and LXC are Linux backends, and this host is not Linux.` on stderr and exits with code 1 | The same |

## Checkpoints

- Allowed: reading the granted `workload` folder, in both backends (step 8).
- Denied: writing to it (`EROFS`), and seeing anything else of the lab folder, in both backends (step 8).
- Denied by MXC's Bubblewrap filter: a new user namespace (`EPERM`), the socket families that are not on its list (`EPERM`), `io_uring_setup` and `clone3` (`ENOSYS`) (steps 9 and 10).
- Allowed in LXC: a new user namespace, in a container whose root is an unprivileged host ID (steps 4 and 9).
- Denied: every connection when the policy has no network, in both backends: only `lo` (step 11).
- Allowed: HTTPS to `1.1.1.1`. Denied: HTTPS to `1.0.0.1`. In both backends (step 15).
- Refused: a Bubblewrap sandbox with a network when `slirp4netns` is broken, with a message that names it; sandboxes without a network still run (step 4 of this lab).
- Refused: a command in an LXC container whose root is root on the host (step 5 of this lab).

### Check them automatically

[`verify.mjs`](verify.mjs) builds and runs the program in each language with the backend that you choose, and checks every step from the output against facts about this host: your IDs, its system, its nameservers, and whether it has `python3`. For Bubblewrap, it runs each program a second time with the broken `slirp4netns` first on `PATH`, as in step 4. It also checks that the languages print the same output. On another OS, it checks only that each program stops with its message.

```bash
node verify.mjs
node verify.mjs --backend lxc
```

| Option | What it does |
|---|---|
| `--backend bubblewrap` or `lxc` | The backend. `bubblewrap` by default |
| `--lang node,dotnet,rust` | The languages to run. All three by default. A language whose tools are missing is skipped, with the reason |
| `--rust-exe <path>` | Runs a Rust program that is already built, instead of building it with `cargo` |
| `--save <folder>` | Also writes what each program printed, and the facts about this host that the checks use, to `<folder>/<language>.<backend>.json` |
| `--replay <folder>` | Checks the files that `--save` wrote, instead of running the programs |

Run the script as yourself. For Bubblewrap, it refuses to run as root. For LXC, it builds the programs as you and runs them with `sudo -n`, and skips them when `sudo` would ask for a password; you can also run it as root. It also explains three failures that a check alone would not: a host that refuses unprivileged user namespaces, a folder on the way to the lab that other users cannot enter, and an LXC host whose firewall drops the containers' traffic.

The output for Bubblewrap in Ubuntu 24.04 on WSL2:

```text
L300-04 verification (bubblewrap): Linux 6.18.64.2-microsoft-standard-WSL2, x64, Node.js 24.13.1, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node
PASS  TypeScript: the program runs to the end — exit 0, 15 steps
PASS  TypeScript: part 1: the SDK offers Bubblewrap, with proxy enforcement — backends bubblewrap; bubblewrap: proxyEnforcement, no warning
PASS  TypeScript: part 2: the probe runs as you, with no capabilities, no new privileges and a seccomp filter — uid 1000, uid_map 1000 0 1, no capabilities, NoNewPrivs 1, seccomp mode 2 with 1 filter(s)
PASS  TypeScript: part 2: the sandbox shows the host's system folders, and of the lab only the granted folder, read-only — Ubuntu 24.04.1 LTS; <lab> shows only workload, and a write fails with EROFS
PASS  TypeScript: part 2: the seccomp filter refuses a new user namespace and the calls on its list — unshare -U: EPERM; AF_ALG and AF_VSOCK: EPERM; io_uring_setup and clone3: ENOSYS
PASS  TypeScript: part 2: with no network, the sandbox has only the loopback interface — lo
PASS  TypeScript: part 3: slirp4netns gives the sandbox its own network, and only HTTPS to 1.1.1.1 gets out — tap0 10.0.2.100/24 via 10.0.2.2; resolver the host's (172.28.80.1); 1.1.1.1 reached, 1.0.0.1 blocked
PASS  TypeScript: with a broken slirp4netns first on PATH: the program runs to the end — exit 0, 15 steps
PASS  TypeScript: with a broken slirp4netns: the runs with no network still work, and the run with one fails with a message that names the tool — step 2: no proxyEnforcement and one warning; steps 3 to 11 unchanged; step 12: backend_error that names the stub
PASS  C#: install or build the program — dotnet
...
PASS  Rust: with a broken slirp4netns: the runs with no network still work, and the run with one fails with a message that names the tool — step 2: no proxyEnforcement and one warning; steps 3 to 11 unchanged; step 12: backend_error that names the stub
PASS  All programs print the same output — TypeScript, C#, Rust
PASS  All programs print the same output with the broken slirp4netns — TypeScript, C#, Rust

32 passed, 0 failed, 0 skipped
```

The lines for C# and Rust are the same as for TypeScript, apart from the program in the first one. On GitHub's runners whose nameservers are all loopback addresses, the part 3 line says `resolver 10.0.2.3, with the warning about DNS`. The output for LXC on GitHub's Ubuntu 24.04 runner:

```text
L300-04 verification (lxc): Linux 7.0.0-1020-azure, x64, Node.js 24.22.3, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node
PASS  TypeScript: the program runs to the end — exit 0, 15 steps
PASS  TypeScript: part 1: the SDK offers LXC — backends lxc; lxc: capabilities none, 0 warning(s)
NOTE  TypeScript: NoNewPrivs and the seccomp filters in the LXC container — NoNewPrivs 0, 1 filter(s)
PASS  TypeScript: part 2: root in the container is an unused range of host IDs, and lacks net_admin and net_raw — uid 0 in the container is 100000 on the host (65536 IDs); effective 000001ffffffcfff, without net_admin and net_raw
NOTE  TypeScript: unshare -U true in the LXC container — allowed
PASS  TypeScript: part 2: the container has its own root file system, and of the lab only the granted folder, read-only — Alpine Linux v3.23; <lab> shows only workload, and a write fails with EROFS; no python3 in Alpine
PASS  TypeScript: part 2: with no network, the container has only the loopback interface — lo
PASS  TypeScript: part 3: the container gets a veth on the LXC bridge with its dnsmasq as the resolver, and only HTTPS to 1.1.1.1 gets out — eth0 10.0.3.81/24 via 10.0.3.1, which is also the resolver; 1.1.1.1 reached, 1.0.0.1 blocked
PASS  C#: install or build the program — dotnet
...
PASS  Rust: part 3: the container gets a veth on the LXC bridge with its dnsmasq as the resolver, and only HTTPS to 1.1.1.1 gets out — eth0 10.0.3.76/24 via 10.0.3.1, which is also the resolver; 1.1.1.1 reached, 1.0.0.1 blocked
PASS  All programs print the same output, apart from the address of eth0 — TypeScript, C#, Rust

22 passed, 0 failed, 0 skipped, 6 noted
```

The `NOTE` lines record what the lab does not require of LXC: whether no-new-privileges is set, how many seccomp filters there are, and whether `unshare -U` works.

## When a step fails

| What you see | Why | What to do |
|---|---|---|
| Bubblewrap: step 2 shows `capabilities none; 1 warning(s)`, with a warning that starts `Bubblewrap: runtimeConfig.networkProxy requires unprivileged user and network namespaces, which this host refused`. Step 3 fails with `backend_error` and `Bubblewrap: could not read the sandbox's capabilities from /proc/<PID>/status: No such file or directory (os error 2): bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`, and step 12 with `Bubblewrap: user namespace startup exited during startup (exit status: 1): stderr: unshare: write failed /proc/self/uid_map: Operation not permitted. …`. The verify script fails part 1, because the host refuses the unprivileged user namespaces that Bubblewrap needs, and skips parts 2 and 3 | AppArmor restricts unprivileged user namespaces, on Ubuntu 24.04 and later. Step 3's message starts with what MXC could not read once the sandbox had exited; the part after `bwrap:` is Bubblewrap's own error | See the [prerequisites](#prerequisites): an AppArmor profile that permits user namespaces, or, on a host that you throw away, clear `kernel.apparmor_restrict_unprivileged_userns` |
| Bubblewrap: step 2 shows `capabilities none`, with a warning that `runtimeConfig.networkProxy requires 'slirp4netns'` or `requires a working slirp4netns installation`. Step 12 fails with `backend_error` and the same words for `network.egress` | `slirp4netns` is missing, or the copy that MXC found first does not work, as in step 4 ([proxy_network.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L2224-L2242)) | Install `slirp4netns`. `command -v slirp4netns` shows the copy that MXC finds first on `PATH` |
| `Bubblewrap: root requires a reserved allocation of at least 65536 IDs in /etc/subuid; ask the administrator to provision an unused subordinate range` | Bubblewrap ran as root. A root caller runs the workload as reserved subordinate IDs, not as root ([identity.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/identity.rs#L467-L476)) | Run the Bubblewrap part as yourself |
| Bubblewrap: step 12 shows `1 warning(s)`, the warning that Bubblewrap pointed the sandbox at slirp's DNS forwarder `10.0.2.3`, and step 14 shows `10.0.2.3` | Not a failure. Every nameserver of the host is a loopback address, and the policy does not allow DNS | Nothing, for this lab. A workload that resolves names needs a rule that allows port 53 to `10.0.2.3/32` with protocol `any`, as the warning says |
| LXC: steps 1 and 2 do not list `lxc`, and steps 3 and 12 fail with `backend_error` and ``LXC: the LXC runtime is not available on this host — `lxc-ls --version` did not run. Install the LXC tools (e.g. apt install lxc) and make sure they are on PATH, or select a backend this host can provide.`` | LXC is not installed ([lxc_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_runner.rs#L1029-L1032)) | `sudo apt install lxc` |
| LXC: steps 3 and 12 fail with `backend_error` and `Failed to start container: Container '<name>': Invalid /proc/<PID>/uid_map: row 1: maps to outside ID 0.  MXC will not run the requested command.  Assign unused nonzero host UID/GID ranges to the LXC launcher in /etc/subuid and /etc/subgid, configure matching lxc.idmap entries, and recreate containers with unsafe mappings.  See https://github.com/microsoft/mxc/blob/main/docs/backends/lxc/lxc-backend.md` | Root has no ID map, so root in the container is root on the host. MXC stops the container before the command runs ([lxc_container.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_container.rs#L519-L545)) | Add the range and the ID map, as in the [prerequisites](#prerequisites). The link in the message points to the `main` branch; for v1.3.0, read the [LXC guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L76-L96) |
| LXC: steps 3 and 12 fail with `backend_error` and `Failed to start container: lxc-start failed: lxc-start: <name>: ../src/lxc/lxccontainer.c: wait_on_daemonized_start: 878 Received container state "ABORTING" instead of "RUNNING"`, followed by `To get more details, run the container in foreground mode`. The verify script says `step 3: LXC could not run the probe. It mounts the granted folder as the container's root user, an unused host ID that gets only the permissions for other users, and other users cannot search /home/<user> (mode 750)` | Other users cannot enter a folder on the way to `workload`, so LXC cannot mount it. The SDKs run `lxc-start` in its default mode, which starts the container in the background and reports only its state ([lxc_container.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_container.rs#L574-L582)) | Copy the lab out of your home folder, or `chmod o+x` the folder that `namei -l` shows, as in the [prerequisites](#prerequisites). To see `lxc-start`'s own error, run the same grant with `lxc-exec`, below |
| LXC: step 15 shows `1.1.1.1 blocked; 1.0.0.1 blocked`. The verify script says `step 15: the allowed address is blocked too. Check the FORWARD policy of the host's firewall: Docker sets it to DROP` | The host's `FORWARD` chain drops the containers' traffic, for example because Docker is installed | See the [prerequisites](#prerequisites) |
| LXC with a network: `Networked LXC requires BusyBox with udhcpc; install busybox-static on Debian/Ubuntu` | MXC reserves the address with BusyBox's `udhcpc` on the host ([reserve-address.sh](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/reserve-address.sh#L156-L157)) | `sudo apt install busybox-static` |

For this guide, the messages in these rows were seen on GitHub's Ubuntu runners or in WSL2, with three exceptions: the root message was seen with `lxc-exec`, and the messages for a missing `slirp4netns` and a missing BusyBox come from the source.

`lxc-exec`, the executor in the npm package, starts `lxc-start` in the foreground and keeps its error ([signal_cleanup.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/signal_cleanup.rs#L316-L364), [main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/main.rs#L92-L97)). After `npm ci` in the `node` folder, run the program's grant with it, in the lab's folder (`bin/arm64` on AArch64):

```bash
printf '{"version":"1.0.0","containment":"lxc","lxc":{"distribution":"alpine","release":"3.23"},"process":{"commandLine":"true","timeout":60000},"filesystem":{"readonlyPaths":["%s"]}}\n' "$PWD/workload" > /tmp/l300-04-lxc.json
sudo node/node_modules/@microsoft/mxc-sdk/bin/x64/lxc-exec /tmp/l300-04-lxc.json
```

With the lab in a home folder of mode 750, it printed a JSON error whose message names the cause: `Failed to start container: lxc-start exited before startup finished; lxc-start: lxc-start: mxc-<ID>: ../src/lxc/utils.c: safe_mount: 1220 Permission denied - Failed to mount "<lab>/workload" onto …`, and a few lines later `lxc_setup: 4410 Failed to setup mount entries`. The failed run left no container.

## Clean up

Remove the installed packages and the build output. In the lab's folder:

```bash
rm -rf node/node_modules dotnet/bin dotnet/obj rust/target
```

Bubblewrap leaves nothing: each run is a process, and its network helpers end with it. If you cleared the AppArmor setting, set it back, or restart the host:

```bash
sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=1
```

LXC leaves more on the host. The SDK destroys each container after its run, but these stay:

| What | Where | Who |
|---|---|---|
| The Alpine 3.23 image, 3.4 MB on GitHub's runner and in WSL2 | `/var/cache/lxc/download/alpine/3.23` | `lxc-create`, at the first run |
| Where AppArmor is enabled, a compiled AppArmor profile for each container that ran, failed runs included: 484 KB after the 19 containers of the lab's workflow. WSL2's kernel includes AppArmor but does not enable it, and the run there left none | `/var/cache/lxc/apparmor` | LXC |
| The folder for MXC's address reservations, and its locks | `/var/lib/mxc-lxc-network` | MXC ([reserve-address.sh](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/reserve-address.sh#L14-L16)) |
| `dhcp-hostsfile=/var/lib/mxc-lxc-network/reservations` | The dnsmasq file of `lxc-net`: `/etc/lxc/dnsmasq.conf`, which MXC creates when `lxc-net` has none | MXC, which then restarts `lxc-net` ([reserve-address.sh](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/reserve-address.sh#L87-L99), [reserve-address.sh](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/reserve-address.sh#L236-L302)) |
| `LXC_DHCP_CONFILE=/etc/lxc/dnsmasq.conf`, when `lxc-net` had no dnsmasq file | The end of `/etc/default/lxc` | MXC |
| The ID map, the `DOCKER-USER` rules or the `FORWARD` policy, and the mode of your home folder | `/etc/subuid`, `/etc/subgid`, `/etc/lxc/default.conf`, the firewall, `~` | You, in the prerequisites |

Throw the host away, or undo each change. On GitHub's runner, where MXC had created `/etc/lxc/dnsmasq.conf`, these commands left none of the lab's changes, and `lxc-net` still ran:

```bash
sudo rm -rf /var/cache/lxc/download/alpine/3.23
sudo sed -i '\|^dhcp-hostsfile=/var/lib/mxc-lxc-network/reservations$|d' /etc/lxc/dnsmasq.conf
sudo grep -q '[^[:space:]]' /etc/lxc/dnsmasq.conf || sudo rm /etc/lxc/dnsmasq.conf
sudo sed -i '\|^LXC_DHCP_CONFILE=/etc/lxc/dnsmasq.conf$|d' /etc/default/lxc
sudo systemctl restart lxc-net
sudo rm -rf /var/lib/mxc-lxc-network
sudo sed -i '/^lxc\.idmap = [ug] 0 100000 65536$/d' /etc/lxc/default.conf
sudo sed -i '/^root:100000:65536$/d' /etc/subuid /etc/subgid
```

The third command removes `/etc/lxc/dnsmasq.conf` only when nothing else is left in it. If `lxc-net` already had a dnsmasq file, remove the `dhcp-hostsfile` line from that file instead. If you reserved another range than `100000:65536`, use its start in the last two commands.

Then set back what you changed in the prerequisites. Remove the two `DOCKER-USER` rules if you added them:

```bash
sudo iptables -D DOCKER-USER -i lxcbr0 -j ACCEPT
sudo iptables -D DOCKER-USER -o lxcbr0 -m conntrack --ctstate RELATED,ESTABLISHED -j ACCEPT
```

Run `sudo iptables -P FORWARD DROP` if you changed the policy that Docker had set, and `chmod o-x ~` if you ran `chmod o+x ~`. These commands leave the empty folder `/var/cache/lxc/download/alpine` in place, and `/var/cache/lxc/apparmor` where AppArmor made profiles.

To remove LXC itself, purge the packages that its installation added, together with their configuration files; `/var/log/apt/history.log` lists them. In WSL2, `lxc` and `busybox-static` added 40 packages, and the purge removed them all, along with the system user `dnsmasq`. It left what the packages' scripts and programs had created: the group `rdma`, the lease file `/var/lib/misc/dnsmasq.lxcbr0.leases`, `/var/cache/lxc` with its empty folders, and, in `/run`, which is emptied when the distribution restarts, `/run/lxc` and `/run/adduser`. These come from Ubuntu's packages, not from MXC. If they were not there before and nothing else uses them, you can remove them.

## What you learned

- Bubblewrap runs a workload as you, in the host's own system folders, with no capabilities, no new privileges, and a seccomp filter that refuses new user namespaces, unlisted socket families, io_uring and `clone3`. It needs no root.
- LXC runs a workload as root in a container with a root file system of its own. MXC refuses to run it when that root is root on the host, and removes `net_admin` and `net_raw`; LXC's own settings decide the rest.
- Both backends deny all traffic when the policy has no network, and both let out only what the rules allow. Bubblewrap does it in a namespace of its own behind `slirp4netns`, LXC in the container's namespace behind the host's bridge.
- The resolver differs: Bubblewrap uses the host's nameserver, or slirp's forwarder when all the host's nameservers are loopback; LXC uses the bridge's dnsmasq. Either way, a policy that does not allow port 53 denies DNS.
- `getAvailableBackends` tells what a host lacks before a run: Bubblewrap without `proxyEnforcement` cannot run a sandbox with a network, and says why.
- LXC needs more from the host than MXC's checks show: an ID map, folders that other users can enter, a `FORWARD` chain that lets the bridge out, and BusyBox. When `lxc-start` fails, the SDKs report only that the container was aborting; `lxc-exec` shows the cause.

## Next lab

- [L300-05](../L300-05-policy-tests/README.md): one policy on every OS, with negative tests and a CI matrix.
- [L400-01](../L400-01-agent-tool-sandbox/README.md): run an AI agent's shell commands in MXC.
- [L400-02](../L400-02-mcp-server-sandbox/README.md): run a local MCP server in a sandbox.

## Verification record

| Item | Value |
|---|---|
| Date | 2026-12-24; LXC in WSL2 on 2026-12-27 |
| Bubblewrap in WSL2 | Ubuntu 24.04.1 LTS on WSL2 (WSL 3.1.0.0, kernel 6.18.64.2-microsoft-standard-WSL2), x64. bwrap 0.9.0, slirp4netns 1.2.1. Node.js 24.13.1, .NET SDK 10.0.107, Rust 1.100.1; `sudo` was not available, so the OpenSSL headers came from the unpacked `libssl-dev` package, as in [L100-03](../L100-03-sdk-quickstart/README.md#verification-record). The nameserver is `172.28.80.1`, the Windows host, and the AppArmor setting does not exist |
| Bubblewrap in CI | GitHub's `ubuntu-24.04` runner (Ubuntu 24.04.5 LTS, kernel 7.0.0-1020-azure, bwrap 0.9.0, slirp4netns 1.2.1, Node.js 24.22.3) and `ubuntu-22.04` runner (Ubuntu 22.04.5 LTS, kernel 6.8.0-1077-azure, bwrap 0.6.1, slirp4netns 1.0.1, Node.js 24.24.0), with Rust 1.100.1. Both listed only `127.0.0.53`, so the sandbox got `10.0.2.3` and the warning about DNS. On 24.04, the run before clearing `kernel.apparmor_restrict_unprivileged_userns` gave the messages of the first row of [When a step fails](#when-a-step-fails) |
| LXC in WSL2 | The WSL2 distribution above, with `lxc` 1:5.0.3-2ubuntu7.3 (LXC 5.0.3) and `busybox-static` 1:1.36.1-6ubuntu3.1 installed for the run, and Docker 29.2.1, which had set `FORWARD DROP`. `sudo` was not available, so the run was as root, through `wsl.exe -d Ubuntu-24.04 -u root`. The user already had `100000:65536`, so root got `165536:65536`, and the lab was copied to `/var/tmp`, because the home folder has mode 750. In order: the TypeScript program before the `DOCKER-USER` rules, where step 15 showed `1.1.1.1 blocked; 1.0.0.1 blocked`; the two rules of the [prerequisites](#prerequisites); each program as step 5 shows; the verify script for all three languages; then the commands of [Clean up](#clean-up) with `165536`, the removal of the rules and of the lab's copies, a purge of the 40 packages, and the removal of what the purge left. Two records of the host's state, made the same way before the installation and after these steps (the same 48 sections, from the package list to the firewall's rules), differed, apart from the time of each record, only in Docker's packet counters, apt's log, and temporary folders: the folders made for the run were gone, and an unrelated service had made its own |
| LXC in CI | GitHub's `ubuntu-24.04` runner (kernel 7.0.0-1020-azure), LXC 5.0.3, Node.js 24.22.3, Rust 1.100.1, with `busybox-static` already installed and Docker's `FORWARD DROP`. The workflow ran, in order: the TypeScript program without an ID map; the verify script with the lab in the home folder of mode 750, and `lxc-exec` with the same grant; the verify script behind `FORWARD DROP`; the verify script for all three languages; each program as step 5 shows; and the commands of [Clean up](#clean-up), followed by checks that nothing of the lab was left |
| LXC missing | The TypeScript program with `lxc` in WSL2 on 2026-12-24, when LXC was not installed (the row in [When a step fails](#when-a-step-fails)) |
| SDKs | `@microsoft/mxc-sdk` 1.3.0, `Microsoft.Mxc.Sdk` 1.3.0, `mxc-sdk` 1.3.0 |
| Verify script | Bubblewrap in WSL2: 32 passed, in 29 seconds for the three languages, with the programs already built. Bubblewrap in CI: 32 passed on each runner. LXC in CI: 22 passed and 6 noted, in 93 seconds including the builds. LXC in WSL2: 22 passed and 6 noted, in 59 seconds, with the TypeScript and Rust programs already built; the script builds the C# program again. Windows 11 (Node.js 24.24.0, .NET SDK 10.0.405): 4 passed, with the TypeScript and C# programs stopping with the message; Rust skipped, because that PC had no Rust toolchain |
| Changed records | The script was checked against changed records of real runs, without running the programs. On the Bubblewrap records of WSL2, 32 changes: each of the 28 that the script must catch failed the check meant for it, for the expected reason, and the 4 that should pass (no `python3`; another user on another release; a host that resolves through `127.0.0.53`; CRLF line endings) passed. On the records of both runners, which already pin the resolver, 28 of the changes apply: the 25 that the script must catch failed in the same way, and the 3 that should pass passed. On the LXC records of the runner, 13 changes: 11 caught, and the 2 that should pass (another address on the bridge; a folder that other users cannot enter, while the probe still ran) passed. On the records of Windows, 5 changes: 4 caught, and a message that ends with CRLF passed. Two of the LXC failures also came from real faulty runs: the home folder of mode 750, and `FORWARD DROP` |
| Not verified | AArch64; an AppArmor profile that permits user namespaces; LXC left installed on a host that you keep; a `DOCKER-USER` rule that also names the outgoing interface; Docker's `ip-forward-no-drop`; a host without BusyBox; a missing `slirp4netns` (only a broken one); Bubblewrap as root with reserved IDs; the Rust program on Windows; removing the AppArmor cache |
