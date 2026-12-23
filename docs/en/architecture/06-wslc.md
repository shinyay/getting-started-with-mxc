# WSLc

English | [日本語](../../ja/architecture/06-wslc.md)

> **Level:** L300–L400 · **Reading time:** about 20 minutes · **Based on:** MXC v1.3.0

This page explains the WSLc backend, which runs a Linux container on Windows through the WSL container SDK: what it needs, how a one-shot run and a lifecycle differ, why the lifecycle needs a daemon, how the three network modes and the built-in proxy work, and which policy it rejects. It is for readers who have run a WSLc request and want to know what happens underneath. Read [05 Setting up MXC](../05-setup.md#step-1-check-the-host) for installing WSL, [architecture 03 (The policy model)](03-policy-model.md) for the policy fields, and [architecture 05 (IsolationSession)](05-isolationsession.md) for the other Windows backend with a lifecycle.

## Requirements

WSLc is a stable backend; it needs no experimental opt-in, but a build must include the `wslc` feature ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L7-L10)). The host needs three things ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L12-L19)):

| Requirement | Detail |
|---|---|
| WSL 3.0.5 or later | v1.1.0 asked users to update to this version for WSLc sessions and the built-in proxy ([v1.1.0 release notes](https://github.com/microsoft/mxc/releases/tag/v1.1.0)) |
| WSLC SDK | `wslcsdk.dll`, in the same folder as the running executable. It is loaded only when WSLc is used ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L110-L112)) |
| Container images | From a registry, already in the image store, or a local tar |

MXC does not check the Windows version itself; the SDK's `WslcGetMissingComponents()` reports what is missing ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L23-L32)). The store is consulted first; registries tested are DockerHub, `mcr.microsoft.com`, `ghcr.io` and `quay.io` ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L486-L505)). The PC used for this page printed this for `wsl.exe --version` (other lines omitted):

```text
WSL version: 3.1.0.0
Kernel version: 6.18.64.2-1
Windows version: 10.0.26300.10191
```

## One-shot: everything inside one process

A create-and-run (one-shot) request creates a WSL session (a utility VM) named after `containerId`, or `mxc-wslc-<uuid>` when it is omitted ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L395-L402)). The session belongs to the `wxc-exec` process, so ending it at the end of the run removes the container; that is why `lifecycle.destroyOnExit: false` is rejected ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L821-L830)). One-shot runs use the image store `%TEMP%\mxc-wslc-sessions` ([wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L480-L481)).

This request has no `network` section, so the container runs isolated:

```json
{
  "version": "1.0.0",
  "containment": "wslc",
  "process": {
    "commandLine": "uname -sr; head -2 /etc/os-release; id; (wget -q -T 5 -O - https://api.github.com/zen && echo NET-OK) || echo NET-BLOCKED",
    "timeout": 600000
  },
  "wslc": {
    "image": "alpine:latest"
  }
}
```

The output on 2026-12-22 (exit code 0, about 90 seconds):

```text
Linux 6.18.64.2-microsoft-standard-WSL2
NAME="Alpine Linux"
ID=alpine
uid=0(root) gid=0(root) groups=0(root),0(root),1(bin),2(daemon),3(sys),4(adm),6(disk),10(wheel),11(floppy),20(dialout),26(tape),27(video)
NET-BLOCKED
wget: bad address 'api.github.com'
```

The kernel is the WSL2 kernel, and the workload runs as root, the default user of `alpine`. The image decides the user: in [L300-03](../../../workshops/L300-03-wslc/README.md#3-read-the-output), the lifecycle commands in `curlimages/curl` ran as `curl_user` (uid 100). With no network, even the name lookup fails.

## Lifecycle: a daemon keeps the container warm

The WSLC SDK has no cross-process re-attach: a session belongs to the process that created it ([wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L22-L28)). Separate `wxc-exec` calls therefore talk over a named pipe to a per-user daemon, `wxc-wslc-daemon.exe`, which makes the SDK calls and streams stdio back, like the Windows Sandbox daemon ([wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L35-L41)). Its source is in [`src/mxc-sdk/src/bin/wslc_daemon/`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/bin/wslc_daemon). One daemon holds several sessions and shuts everything down after 300 seconds idle ([wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L51-L54), [wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L846)).

A client that finds no running daemon starts `wxc-wslc-daemon.exe` from the folder of the MXC native module that it loaded: the folder of `wxc-exec.exe`, `bin\x64` in the npm package, the native folder of the NuGet package, or the folder of a Rust program, where Cargo does not put it ([daemon_client.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_client.rs#L20-L25), [daemon_client.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_client.rs#L726-L742), [05 Setup](../05-setup.md#rust-backends-are-build-features)). The daemon publishes `%TEMP%\mxc-wslc\state-aware\daemon.json` once its pipe listens, and removes it when it exits ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/wslc_daemon/main.rs#L17-L21), [daemon_record.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_record.rs#L81-L104)). Every client of the same user finds the daemon through that record, whichever folder the daemon came from, as long as both use the same protocol version, 13 in v1.3.0 ([wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L823-L826), [daemon_protocol.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_protocol.rs#L58)). Idle means no container, no request in flight and no new connection since the previous check, which runs every 15 seconds ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/wslc_daemon/main.rs#L208-L217)). [L300-03](../../../workshops/L300-03-wslc/README.md#3-read-the-output) observed this on 2026-12-24 from the three SDKs and `wxc-exec`; the daemon exited 314 to 321 seconds after the last run ended.

| Phase | What the daemon does |
|---|---|
| provision | Ensures a session, resolves the image, creates the sandbox's network or proxy, then creates the container with a keepalive init process. The container is **not started** |
| start | `WslcStartContainer` |
| exec | `WslcCreateContainerProcess` in the running container; a timeout kills the process, not the container |
| stop | `WslcStopContainer` |
| deprovision | `WslcDeleteContainer`, then deletes the sandbox's proxy container and networks; the session stays for the next provision |

Source: [wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L441-L450). The ID has the form `wslc:<32 hex digits>` ([wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L428)). Lifecycles across backends are covered in [10 Lifecycle and I/O](10-lifecycle-and-io.md).

### Store slots

A session's images live in a store, a host folder holding `storage.vhdx`. The daemon leases stores from a pool instead of `%TEMP%\mxc-wslc-sessions` ([wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L464-L482)):

```text
%LOCALAPPDATA%\mxc\wslc-store-slots\slot-0, slot-1, …
```

A session takes the lowest free slot. The two stores are separate because a store's VHDX admits one live session: while the daemon once held the one-shot store, one-shot runs failed with `0x80070020` ([wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L488-L491)). An image that is not cached in the slot is refused when egress defaults to deny, behind the built-in proxy too, although the message always begins `WSLC isolated provision refused` ([image.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/image.rs#L817-L828)); warm the slot with `wxc-exec.exe --setup-wslc --image alpine:latest --wslc-daemon-slots 1` ([wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L500-L511)). On the PC used for this page, `slot-0` already existed from an earlier run, so the isolated provision below found its image.

### A lifecycle run

Provision fixes the image and the network posture; here everything is denied:

<!-- mxc-config: phase=provision -->
```json
{
  "version": "1.0.0",
  "containment": "wslc",
  "network": {
    "egress": {
      "default": "deny"
    },
    "ingress": {
      "default": "deny",
      "hostLoopback": "deny"
    }
  },
  "wslc": {
    "provision": {
      "image": "alpine:latest"
    }
  }
}
```

The first exec writes a file; the second reads it back:

<!-- mxc-config: phase=exec -->
```json
{
  "process": {
    "commandLine": "echo state > /tmp/state.txt; cat /tmp/state.txt; hostname"
  },
  "version": "1.0.0"
}
```

<!-- mxc-config: phase=exec -->
```json
{
  "process": {
    "commandLine": "cat /tmp/state.txt && echo STATE-KEPT"
  },
  "version": "1.0.0"
}
```

Start, stop and deprovision use `{ "version": "1.0.0" }`. The output of the six calls on 2026-12-22, in order (provision about 79 seconds, start 1.9, each exec about 1, stop 11.4, deprovision 0.5):

```text
{"result":{"sandboxId":"wslc:f4d8939cfafa4742a7aae63e75ea22f5"}}
{"result":{}}
state
589f227d7f8a
state
STATE-KEPT
{"result":{}}
{"result":{}}
```

The second exec saw the file from the first, so the container stayed warm between calls. Provision started `wxc-wslc-daemon.exe`; it was left to exit after its idle timeout.

## Networking

The network posture is chosen at provision (or at the start of a one-shot run) from the policy ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L522-L528), [policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/policy.rs#L184-L209)):

| Mode | When | What the container gets |
|---|---|---|
| Isolated (`None`) | Egress, ingress and host loopback all `deny` or omitted, with no allow rules, port mappings or proxy | No network |
| Bridged | All three `allow`, with no egress rules | The session's NAT network, unfiltered |
| Built-in proxy (`Proxied`) | Any other combination | An internal network whose only way out is the proxy |

Image pulls run on the host's network, so they are allowed only when egress defaults to `allow` ([policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/policy.rs#L131-L143)). Otherwise, an image that is not in the store is refused with `policy_validation` before any container exists, with the message `WSLC image '<name>' is not cached, and this sandbox's egress default is deny` ([image.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/image.rs#L986-L995), [image.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/image.rs#L829-L840), [error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/error.rs#L44)). Put the image in the one-shot store first with `wxc-exec.exe --setup-wslc --image <image>` ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L126-L131)). On the PC used for this page, the first isolated run on 2026-12-21 was refused this way and worked after `--setup-wslc --image alpine:latest`. The isolated and proxied examples on this page ran with `alpine:latest` and `curlimages/curl:latest` already in `%TEMP%\mxc-wslc-sessions`.

In a lifecycle, each bridged sandbox gets its own network, `mxc-wslc-net-<key>`, on the lowest free `/24` in `10.231.0.0/16`, so a session holds up to 256 bridged sandboxes ([v1.2.0 release notes](https://github.com/microsoft/mxc/releases/tag/v1.2.0), [wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L138-L140)). A proxied sandbox uses two `/24`s, so a session holds at most 128 of them ([wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L194)).

### The built-in proxy

v1.1.0 added the proxy for one-shot TCP/IPv4 egress, and v1.2.0 extended it to lifecycles, mixed defaults, port mappings, a custom proxy and host loopback ([v1.1.0 release notes](https://github.com/microsoft/mxc/releases/tag/v1.1.0), [v1.2.0 release notes](https://github.com/microsoft/mxc/releases/tag/v1.2.0)). MXC creates two networks and a gateway container next to the workload ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L547-L562), [WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L609-L611)):

<!-- figure:A06 -->
![Figure A06: In proxy mode, the workload's only way out is the gateway](../../../assets/figures/en/wslc-proxy.svg)

<details>
<summary>Description of Figure A06</summary>

The WSLc built-in proxy in three parts: the workload on the left, the gateway in the middle and the egress network on the right. The workload container on the left is attached only to the internal network 10.231.1.0/24: it has no route out, NET\_RAW is dropped, HTTP\_PROXY and HTTPS\_PROXY point at 10.231.1.254:3128, and a read-only resolv.conf names the gateway. According to the documentation, with hostLoopback allow, host.wslc.internal (10.231.1.3) reaches Windows 127.0.0.1 through the gateway. An arrow from the left to the middle is labelled ask via CONNECT. The highlighted box in the middle is the gateway container, the proxy and DNS at 10.231.1.254:3128: it filters TCP by IPv4 CIDR and port, deny wins, and loopback, link-local, multicast and 10.231.0.0/16 are always denied. An arrow from the middle to the right is labelled allowed only. The egress network on the right is 10.231.0.0/24, with NAT to the Internet, and only the gateway is attached to it. The gateway forwards DNS only when something is allowed; the egress rules do not cover DNS. On this PC, curl got 200 from the allowed host and 000 from a denied one. All the addresses in the figure are from a one-shot run; in a lifecycle, each sandbox takes two free /24s. A red band at the bottom says that clients that skip the proxy or do not use CONNECT fail: on this PC, nc to the allowed address was blocked, and BusyBox wget got HTTP 400; the cause of the wget result was not confirmed (2026-12-22). Data leaking through DNS queries is a known issue.

</details>
<!-- /figure:A06 -->

- The workload joins only the internal network (`10.231.1.0/24`), has `NET_RAW` dropped, and gets a read-only `resolv.conf` naming the gateway. MXC sets eight proxy variables, `HTTP_PROXY`, `HTTPS_PROXY`, `ALL_PROXY` and `FTP_PROXY` in upper and lower case, to `http://10.231.1.254:3128` ([proxy_env.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/proxy_env.rs#L62-L76)), adds `NODE_USE_ENV_PROXY=1` ([egress_gateway.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/egress_gateway.rs#L436-L444)), and sets `NO_PROXY` to `host.wslc.internal` when host loopback is allowed ([process_env.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/process_env.rs#L90-L106)). The guide names only `HTTP_PROXY` and `HTTPS_PROXY` and their lower-case forms ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L557-L559)); [L300-03](../../../workshops/L300-03-wslc/README.md#3-read-the-output) printed all of them in a lifecycle container on 2026-12-24.
- The gateway also joins the egress network `mxc-wslc-gw-<key>-egress` (`10.231.0.0/24`), the NAT network it reaches out through; the workload never joins it ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L545-L555)).
- The gateway filters TCP by IPv4 CIDR and port; `deny` wins over `allow`, and loopback, link-local, multicast and `10.231.0.0/16` are always denied. Clients that ignore the proxy variables must be configured to use `CONNECT` ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L566-L572)).
- DNS is forwarded only when something is allowed, and it is outside the egress rules; the guide lists data leaking through DNS queries as a known issue ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L574-L583)).
- The gateway is a static musl binary shipped as `mxc-wslc-gateway.tar` beside `wslcsdk.dll`; a build checks its image ID ([gateway image](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/build-and-test/wslc-gateway-image.md?plain=1#L5-L18)).
- In a lifecycle, provision creates the proxy, stop stops only the workload, and deprovision deletes the workload, the proxy and its networks ([wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L185-L188)). Each proxied sandbox takes two free `/24`s from `10.231.0.0/16`, shared with bridged sandboxes, so a session holds at most 128 proxied sandboxes; the proxy is at `.254` on its internal network. The addresses above are therefore those of a one-shot run ([wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L190-L194)).

This request allows TCP 443 to the two addresses `api.github.com` resolved to during the run and denies everything else. `curlimages/curl` honors `HTTPS_PROXY`:

```json
{
  "version": "1.0.0",
  "containment": "wslc",
  "process": {
    "commandLine": "for u in https://api.github.com/zen https://www.microsoft.com/; do code=$(curl -s -o /dev/null -w \"%{http_code}\" -m 10 \"$u\"); echo \"$u -> $code\"; done",
    "timeout": 600000
  },
  "network": {
    "egress": {
      "default": "deny",
      "allow": [
        {
          "to": [
            {
              "cidr": "20.27.177.116/32"
            },
            {
              "cidr": "20.29.134.17/32"
            }
          ],
          "ports": [
            {
              "port": 443,
              "protocol": "tcp"
            }
          ]
        }
      ]
    },
    "ingress": {
      "default": "deny",
      "hostLoopback": "deny"
    }
  },
  "wslc": {
    "image": "curlimages/curl:latest"
  }
}
```

The output on 2026-12-22 (exit code 0); `000` means curl got no response:

```text
https://api.github.com/zen -> 200
https://www.microsoft.com/ -> 000
```

Two other clients behaved differently in the same posture on the same day:

| Client | Result | Why |
|---|---|---|
| `nc -z` to the allowed address on port 443 | `BLOCKED-443` | Raw sockets bypass the proxy variables, and the internal network has no route out. The design says such connections fail ([design 1462](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1462-wslc-builtin-proxy/README.md?plain=1#L50-L52)) |
| BusyBox `wget` in `alpine` | `HTTP/1.1 400 Bad Request` for both URLs | The gateway answers 400 to a request that it cannot parse, or that is neither `CONNECT` nor a request for an absolute `http://` URL ([proxy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wslc_gateway/src/proxy.rs#L131-L178)). BusyBox `wget` therefore most likely sent its HTTPS requests in another form; the requests were not captured |

No `[WSLC][gateway]` lines appeared on the console for the denied requests, although the guide says they appear in the run log ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L601-L602)).

### Host loopback, port mappings and a custom proxy

- **Host loopback.** With `hostLoopback: "allow"`, `host.wslc.internal` (`10.231.1.3`) reaches TCP services on Windows `127.0.0.1` through the gateway, which needs `NET_ADMIN` and WSL 3.0.5 ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L606-L622)). On 2026-12-24, a lifecycle container behind the proxy reached a server of its program this way in [L300-03](../../../workshops/L300-03-wslc/README.md#3-read-the-output).
- **Port mappings.** TCP only. Behind the proxy, the mapping is set on the gateway, which relays it to the workload; it listens on Windows `127.0.0.1` only, whatever `network.ingress` says, with at most 512 open connections per mapping ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L414-L423)). An otherwise isolated container with port mappings therefore runs proxied ([policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/policy.rs#L25-L26)). On 2026-12-24, [L300-03](../../../workshops/L300-03-wslc/README.md#3-read-the-output) mapped port 8080 of such a one-shot container to a free port on Windows `127.0.0.1`, from the three SDKs. For a lifecycle, the guide puts port mappings in `wslc.provision.portMappings`, which needs schema `1.1.0-alpha` ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L425-L426)); the typed provision requests of the SDKs have no port mappings, and this was not run.
- **Custom proxy.** `runtimeConfig.networkProxy` points the workload's proxy variables at your proxy instead ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L557-L558)); it cannot be combined with egress rules ([policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/policy.rs#L66-L70)).

### Design status

Design 1462 (the built-in proxy) still says "Status: Proposed", although its implementation PRs are listed and v1.1.0 and v1.2.0 shipped the proxy ([design 1462](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1462-wslc-builtin-proxy/README.md?plain=1#L5-L12)). Its table of when the proxy is used matches the mode table above ([design 1462](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1462-wslc-builtin-proxy/README.md?plain=1#L74-L79)), and hostname filtering and UDP egress other than DNS are non-goals ([design 1462](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1462-wslc-builtin-proxy/README.md?plain=1#L61-L68)).

Design 1763 proposes an optional `windowsAddress` so a port mapping can listen on a Windows LAN address. Its status is "Proposed" and its implementation is "Not started"; treat it as a proposal, not a feature of v1.3.0 ([design 1763](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1763-wslc-lan-port-mappings/README.md?plain=1#L5-L16)).

## Policy

WSLc checks filesystem, then UI, then network, and rejects what the daemon cannot apply at a phase ([policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/policy.rs#L4-L30), [wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L751-L760)):

| Field | One-shot and provision | Later phases |
|---|---|---|
| `readwritePaths` / `readonlyPaths` | Mounted as volumes: `C:\workspace` becomes `/mnt/c/workspace` | Rejected (fixed at provision) |
| `deniedPaths` | Accepted on its own (unlisted paths are never mounted); rejected when nested under a mounted path | Rejected |
| `network` | Selects isolated, bridged or proxied | Rejected (fixed at provision) |
| `ui` | Rejected | Rejected |
| `lifecycle` | One-shot: only `destroyOnExit: true`; lifecycle: rejected | Rejected |

- **UI.** The check is on presence, not value: an explicit full-lockdown `ui` cannot be told apart from an absent one, so any `ui` section is rejected ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L811-L819)).
- **Filesystem.** Mounts follow the drive-path mapping above; a one-shot `process.cwd` is mapped the same way, and `exec` takes an in-container path such as `/work` ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L736-L757)).
- **Environment.** The default is the image's own `ENV`; `process.env` without `inheritDefaultEnv` replaces it ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L761-L775)).

## What was verified

| What | Environment | Result |
|---|---|---|
| `wsl.exe --version` and the isolated one-shot request | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0, WSL 3.1.0.0 | Verified on 2026-12-22, as shown on this page |
| The built-in proxy with an allowed and a denied destination (`curl`, `nc`, BusyBox `wget`) | The same | Verified on 2026-12-22, as shown on this page |
| The lifecycle provision, start, two execs, stop and deprovision | The same | Verified on 2026-12-22, as shown on this page |
| A one-shot port mapping, host loopback, and a lifecycle behind the built-in proxy, from the TypeScript, C# and Rust SDKs | The same, with Node.js 24.24.0, .NET SDK 10.0.405, and a Rust program built on GitHub Actions | Verified on 2026-12-24 in [L300-03](../../../workshops/L300-03-wslc/README.md#verification-record) |
| Bridged networking, port mappings in a lifecycle, and a custom proxy | — | Not run; taken from the documentation |

## Summary

| Topic | Remember |
|---|---|
| Requirements | WSL 3.0.5 or later, `wslcsdk.dll` beside the executable, an image from a registry, the store or a tar |
| One-shot | One process owns the session; store `%TEMP%\mxc-wslc-sessions` |
| Lifecycle | `wxc-wslc-daemon.exe` holds the session; provision creates a stopped container; store slots under `%LOCALAPPDATA%\mxc\wslc-store-slots` |
| Network modes | Isolated when everything is denied, bridged when everything is allowed, the built-in proxy otherwise |
| Built-in proxy | TCP by IPv4 CIDR and port at `10.231.1.254:3128`; clients must use the proxy variables or `CONNECT` |
| Policy | `ui` rejected by presence; filesystem mounted at provision and fixed afterwards |

## Next steps

- [Architecture 05: IsolationSession](05-isolationsession.md): the other Windows backend with a lifecycle
- [Architecture 07: Linux backends](07-linux-backends.md): Bubblewrap and LXC on a Linux host
- [03 Choosing a containment type](../03-choosing-containment.md#backends-at-a-glance): compare the backends
