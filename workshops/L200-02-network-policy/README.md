# L200-02 Network policy

English | [日本語](README.ja.md)

> **Level:** L200 · **Time:** about 60 minutes · **Runs on:** Windows and Linux (step 9 on Linux only) · **Languages:** TypeScript, C#, Rust · **Based on:** MXC v1.3.0

## Goal

Learn the network policy by running it. One program runs 21 steps in MXC, in six parts: no policy at all, rules for addresses and ports, host names and DNS, the host's loopback, a server inside the container, and an allowlisting HTTP proxy that you write yourself. For each step, predict the result, then check the reason in the output. The same request often behaves differently on Windows (ProcessContainer) and on Linux (Bubblewrap), and the lab shows where and why.

## Audience and perspective

For developers whose contained commands need the network, and for security engineers who review those policies. Do [L100-03](../L100-03-sdk-quickstart/README.md) first. [L200-01](../L200-01-filesystem-policy/README.md) helps, but is not required.

The lab answers the questions that come up as soon as a command needs the network. What can it reach with no network policy? Can it use host names, when the rules take only addresses? Which rule wins when an allow rule and a deny rule name the same address? Can the command reach a server on your PC's loopback, and can your PC reach a server inside the container? How do you limit a command to a list of host names?

## Prerequisites

- The same as [L100-03](../L100-03-sdk-quickstart/README.md#prerequisites): a host that MXC supports, and the tools for each language that you want to run. No administrator rights.
- Direct internet access from the host to `1.1.1.1` on ports 443 and 80, and to `1.0.0.1`, `one.one.one.one`, `example.com` and `github.com` on port 443. The two addresses belong to Cloudflare's public DNS service, which also answers HTTPS, and `one.one.one.one` resolves to them. Behind a proxy or a firewall that blocks these destinations, the steps that should succeed fail for reasons that have nothing to do with MXC. The verify script checks this first.
- curl inside the container. On Windows, the programs run `curl.exe`, which comes with Windows. On Linux, they run `curl` from `/usr/bin` (on Ubuntu, `sudo apt install curl`). The Bubblewrap sandbox shows the host's system folders and hides the rest, including your home folder and `/opt` ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L248-L254)), so a curl installed elsewhere, for example by Homebrew, is not found.
- For the C# and Rust programs, Node.js on `PATH`: part 5 runs a small server with Node.js inside the container. The TypeScript program uses the Node.js that runs it.
- On Linux, the network modes of parts 2 to 6 need `slirp4netns`, iproute2, util-linux and iptables, as described in [05 Setting up MXC](../../docs/en/05-setup.md#linux).

The servers in the lab listen on `127.0.0.1` only. On the PC used for this guide, no firewall prompt appeared.

The commands below use paths relative to the lab's folder, `workshops/L200-02-network-policy`.

## Steps

### 1. Read the program

The three programs are [`node/network-policy.ts`](node/network-policy.ts), [`dotnet/Program.cs`](dotnet/Program.cs) and [`rust/src/main.rs`](rust/src/main.rs). Each checks that MXC supports the host, starts two servers on the host's loopback, `127.0.0.1`, and runs 21 steps. As in L200-01, each step prints its number, its title and its status, and then the output of the command, indented. The status is `exit <code>`, or `MXC error <code>` when MXC refuses the request, or `skipped (<reason>)`.

Most steps run curl in the container:

```text
curl -sS --connect-timeout 3 --max-time 15 -o <discard> -w "HTTP %{http_code}\n" <url>
```

When curl gets a response, it prints `HTTP` and the status code. When it does not, it prints an error and exits with a code that says why: 6 when the host name could not be resolved, 7 when the connection failed, 28 when it timed out, and 56 when receiving data failed ([libcurl errors](https://curl.se/libcurl/c/libcurl-errors.html)). The programs leave out the `HTTP 000` line that curl prints when there is no response, and print `<n>` for times and placeholders such as `<host-port>` for port numbers, so that the output is the same from run to run.

The two servers on the host are:

- A web server that answers `hello from the host`. Part 4 tries to reach it from the container.
- An HTTP proxy for part 6. It tunnels `CONNECT` requests, which is how HTTPS goes through a proxy, to the destinations on its allowlist, and answers 403 to everything else.

These are the rules of parts 2 and 3, in TypeScript:

```typescript
const cloudflare = (...addresses: string[]) => addresses.map((address) => ({ cidr: `${address}/32` }));
const https = [{ protocol: 'tcp' as const, port: 443 }];
const oneAddress: NetworkPolicy = { egress: { default: 'deny', allow: [{ to: cloudflare('1.1.1.1'), ports: https }] } };
const twoAddresses: NetworkPolicy = { egress: { default: 'deny', allow: [{ to: cloudflare('1.1.1.1', '1.0.0.1'), ports: https }] } };
const denyOne: NetworkPolicy = { egress: { ...twoAddresses.egress, deny: [{ to: cloudflare('1.0.0.1') }] } };
```

Each step passes one of these policies, another one, or none, to this request:

```typescript
function request(command: string, network?: NetworkPolicy, changes: Partial<ContainerRequest> = {}): ContainerRequest {
  return { command, containment: { type: 'process' }, network, timeoutMs: 30_000, ...changes };
}
```

The SDK names are:

| What | TypeScript (`@microsoft/mxc-sdk/v1`) | C# (`Microsoft.Mxc.Sdk.V1`) | Rust (`mxc_sdk::v1::policy`) |
|---|---|---|---|
| The policy | `network: { egress, ingress, runtimeConfig }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L121-L128)) | `new NetworkPolicy { Egress, Ingress, RuntimeConfig }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L875-L889)) | `NetworkPolicy { egress, ingress, runtime_config }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L469-L480)) |
| Outbound | `egress: { default, allow, deny }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L518-L528)) | `new NetworkEgressPolicy { Default, Allow, Deny }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L829-L843)) | `NetworkEgressPolicy { default, allow, deny }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L428-L439)) |
| A rule | `{ to: [{ cidr }], ports: [{ protocol, port }] }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L543-L577)) | `new NetworkRulePolicy { To, Ports }`, with `new NetworkPeerPolicy("1.1.1.1/32")` and `new NetworkPortPolicy { Protocol = NetworkProtocol.Tcp, Port = 443 }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L860-L935)) | `NetworkRulePolicy { to, ports }`, with `NetworkPeerPolicy::new("1.1.1.1/32")` and `NetworkPortPolicy { protocol, port, end_port }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L453-L519)) |
| Inbound and host loopback | `ingress: { default, hostLoopback }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L531-L540)) | `new NetworkIngressPolicy { Default, HostLoopback }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L845-L858)) | `NetworkIngressPolicy { default, host_loopback }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L441-L451)) |
| The proxy | `runtimeConfig: { networkProxy }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L773-L781)) | `new NetworkRuntimeConfig { NetworkProxy }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L937-L948)) | `NetworkRuntimeConfig { network_proxy }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L521-L529)) |
| The actions | `'allow'`, `'deny'` | `NetworkAction.Allow`, `NetworkAction.Deny` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L816-L827)) | `NetworkAction::Allow`, `NetworkAction::Deny` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L415-L426)) |

In Rust, the fields of these types are `Option`s, so the program wraps each value in `Some(...)`.

### 2. Run the program

Open a terminal in the lab's folder and run the program in your language, as in L200-01. The commands work in both PowerShell and bash.

TypeScript:

```bash
cd node
npm ci
node network-policy.ts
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

On Linux, a run takes longer than on Windows: a blocked connection makes curl wait for its 3-second connect timeout.

### 3. Read the output

On Windows:

```text
MXC is supported on this host.

Part 1. No network policy
1. Fetch https://example.com: exit 6
   curl: (6) Could not resolve host: example.com
2. Fetch https://1.1.1.1: exit 7
   curl: (7) Failed to connect to 1.1.1.1:443 after <n> ms: Could not connect to server

Part 2. Allow an address and a port
3. Fetch https://1.1.1.1 with 1.1.1.1 port 443 allowed: exit 0
   HTTP 301
4. Fetch http://1.1.1.1, port 80: exit 7
   curl: (7) Failed to connect to 1.1.1.1:80 after <n> ms: Could not connect to server
5. Fetch https://1.0.0.1, another address: exit 7
   curl: (7) Failed to connect to 1.0.0.1:443 after <n> ms: Could not connect to server
6. Fetch https://1.0.0.1 with both addresses allowed: exit 0
   HTTP 301
7. Fetch https://1.0.0.1 when a deny rule also names it: exit 7
   curl: (7) Failed to connect to 1.0.0.1:443 after <n> ms: Could not connect to server

Part 3. Host names and DNS
8. Fetch https://one.one.one.one with both addresses allowed: exit 0
   HTTP 200
9. Fetch it again with DNS to the resolver allowed: skipped (Linux only)

Part 4. The host's loopback
10. Fetch http://127.0.0.1:<host-port>/ with no network policy: exit 7
   curl: (7) Failed to connect to 127.0.0.1:<host-port> after <n> ms: Could not connect to server
11. Fetch http://127.0.0.1:<host-port>/ with outbound traffic allowed: exit 7
   curl: (7) Failed to connect to 127.0.0.1:<host-port> after <n> ms: Could not connect to server
12. Fetch http://127.0.0.1:<host-port>/ with host loopback allowed: exit 0
   hello from the host

Part 5. A server inside the container
13. Run a server in the container with host loopback denied: exit 3
   listening on 127.0.0.1:<server-port>
   no client came
   host: could not connect
14. Run it with host loopback allowed: exit 0
   listening on 127.0.0.1:<server-port>
   served a request
   host: got "hello from the container"
15. Run it with inbound traffic allowed: exit 3
   listening on 127.0.0.1:<server-port>
   no client came
   host: could not connect

Part 6. Your own allowlisting proxy
16. Fetch https://example.com through the proxy: exit 0
   HTTP 200
   proxy: CONNECT example.com:443 allowed
17. Fetch https://github.com through the proxy: exit 7
   curl: (7) CONNECT tunnel failed, response 403
   proxy: CONNECT github.com:443 denied
18. Fetch https://1.1.1.1 without the proxy: exit 7
   curl: (7) Failed to connect to 1.1.1.1:443 after <n> ms: Could not connect to server
   proxy: no requests
19. Print the proxy variables in the container: exit 0
   HTTPS_PROXY=http://127.0.0.1:<proxy-port>
   HTTP_PROXY=http://127.0.0.1:<proxy-port>
20. Use the Linux proxy policy instead: MXC error malformed_request
   Configuration parse error: ProcessContainer runtimeConfig.networkProxy requires network.ingress.default='allow'
21. Add a direct allow rule to the proxy policy: MXC error malformed_request
   Configuration parse error: runtimeConfig.networkProxy requires network.egress.default='deny' with no direct allow or deny rules
```

<details>
<summary>On Linux</summary>

```text
MXC is supported on this host.

Part 1. No network policy
1. Fetch https://example.com: exit 6
   curl: (6) Could not resolve host: example.com
2. Fetch https://1.1.1.1: exit 7
   curl: (7) Failed to connect to 1.1.1.1 port 443 after <n> ms: Couldn't connect to server

Part 2. Allow an address and a port
3. Fetch https://1.1.1.1 with 1.1.1.1 port 443 allowed: exit 0
   HTTP 301
4. Fetch http://1.1.1.1, port 80: exit 28
   curl: (28) Failed to connect to 1.1.1.1 port 80 after <n> ms: Timeout was reached
5. Fetch https://1.0.0.1, another address: exit 28
   curl: (28) Failed to connect to 1.0.0.1 port 443 after <n> ms: Timeout was reached
6. Fetch https://1.0.0.1 with both addresses allowed: exit 0
   HTTP 301
7. Fetch https://1.0.0.1 when a deny rule also names it: exit 28
   curl: (28) Failed to connect to 1.0.0.1 port 443 after <n> ms: Timeout was reached

Part 3. Host names and DNS
8. Fetch https://one.one.one.one with both addresses allowed: exit 6
   curl: (6) Could not resolve host: one.one.one.one
9. Fetch it again with DNS to the resolver allowed: exit 0
   HTTP 200
   DNS rule: 172.28.80.1/32, port 53

Part 4. The host's loopback
10. Fetch http://127.0.0.1:<host-port>/ with no network policy: exit 7
   curl: (7) Failed to connect to 127.0.0.1 port <host-port> after <n> ms: Couldn't connect to server
11. Fetch http://10.0.2.2:<host-port>/ with outbound traffic allowed: exit 28
   curl: (28) Failed to connect to 10.0.2.2 port <host-port> after <n> ms: Timeout was reached
12. Fetch http://127.0.0.1:<host-port>/ with host loopback allowed: MXC error backend_error
   Bubblewrap: network.ingress.hostLoopback='allow' is not supported.

Part 5. A server inside the container
13. Run a server in the container with host loopback denied: exit 3
   listening on 127.0.0.1:<server-port>
   no client came
   host: could not connect
14. Run it with host loopback allowed: MXC error backend_error
   Bubblewrap: network.ingress.hostLoopback='allow' is not supported.
   host: could not connect
15. Run it with inbound traffic allowed: MXC error backend_error
   Bubblewrap: network.ingress.default='allow' is not supported.
   host: could not connect

Part 6. Your own allowlisting proxy
16. Fetch https://example.com through the proxy: exit 0
   HTTP 200
   proxy: CONNECT example.com:443 allowed
17. Fetch https://github.com through the proxy: exit 56
   curl: (56) CONNECT tunnel failed, response 403
   proxy: CONNECT github.com:443 denied
18. Fetch https://1.1.1.1 without the proxy: exit 28
   curl: (28) Failed to connect to 1.1.1.1 port 443 after <n> ms: Timeout was reached
   proxy: no requests
19. Print the proxy variables in the container: exit 0
   ALL_PROXY=http://10.0.2.2:<proxy-port>/
   FTP_PROXY=http://10.0.2.2:<proxy-port>/
   HTTPS_PROXY=http://10.0.2.2:<proxy-port>/
   HTTP_PROXY=http://10.0.2.2:<proxy-port>/
   all_proxy=http://10.0.2.2:<proxy-port>/
   ftp_proxy=http://10.0.2.2:<proxy-port>/
   http_proxy=http://10.0.2.2:<proxy-port>/
   https_proxy=http://10.0.2.2:<proxy-port>/
20. Use the Windows proxy policy instead: MXC error backend_error
   Bubblewrap: network.ingress.default='allow' is not supported.
21. Add a direct allow rule to the proxy policy: MXC error malformed_request
   Configuration parse error: runtimeConfig.networkProxy requires network.egress.default='deny' with no direct allow or deny rules
```

</details>

Step 9 prints the address of the resolver in your `/etc/resolv.conf`, so yours may differ. The three languages print the same text on the same host, except that the Rust SDK puts `failed to build request:` in front of the `malformed_request` messages: in steps 20 and 21 on Windows, and in step 21 on Linux. The sections below explain each part.

#### Part 1. No network policy

Steps 1 and 2 send a request with no `network` section. On both OSes, the host name does not resolve (exit 6), and a connection to an address fails (exit 7).

An omitted policy is the strictest one: outbound traffic, inbound traffic and host loopback all default to `deny` ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L69-L72)).

- **Windows.** The container gets no network capability at all. The ProcessContainer guide calls this Model 3, and says that an omitted `network` block, an empty one and the explicit deny form are the same ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L237-L263)).
- **Linux.** Bubblewrap runs the command in a network namespace of its own, with only a loopback interface, using `--unshare-net`. This needs neither root nor slirp4netns ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L592-L596), [Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L855-L857)). [Architecture 07](../../docs/en/architecture/07-linux-backends.md#network-modes-inside) shows the interface list inside.

#### Part 2. Allow an address and a port

| Step | Policy | Destination | Result |
|---|---|---|---|
| 3 | Allow TCP 443 to `1.1.1.1` | `https://1.1.1.1` | Allowed: `HTTP 301` |
| 4 | The same | `http://1.1.1.1`, port 80 | Blocked |
| 5 | The same | `https://1.0.0.1` | Blocked |
| 6 | Allow TCP 443 to `1.1.1.1` and `1.0.0.1` | `https://1.0.0.1` | Allowed: `HTTP 301` |
| 7 | The same, and deny `1.0.0.1` | `https://1.0.0.1` | Blocked |

- **A rule names destinations, and deny wins.** A rule has `to`, a list of CIDR blocks, and optionally `ports`, each with a protocol and a port. Without `ports`, a rule covers every port and protocol. Deny wins over allow, and the rules are "direct network policy, not hostname filtering" ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L91-L98)). So the deny rule of step 7, which has no `ports`, blocks `1.0.0.1` on every port, and the allow rule for port 443 no longer helps.
- **A blocked connection fails differently on each OS.** On Windows, curl fails at once with exit 7; per-container WFP filters enforce the rules ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L26-L28)). On Linux, curl waits for its 3-second connect timeout and exits with 28, because the packets are dropped. Any rule, even a deny rule, puts a request in the firewall-enforced mode, with slirp4netns and an iptables chain inside the sandbox's own network namespace, and without root ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L607-L612), [Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L837-L843)). Steps 1 and 2 had no rules, so on Linux they failed at once.

#### Part 3. Host names and DNS

Step 8 allows TCP 443 to both addresses of `one.one.one.one` and fetches it by name. No rule names a DNS server.

- **Linux: the name does not resolve (exit 6).** The sandbox resolves names itself, so its DNS query is dropped like any other packet that no rule allows. Step 9 adds a rule for port 53 to the resolver in `/etc/resolv.conf`, and the name resolves. When all of the host's nameservers are loopback addresses, as with systemd-resolved's `127.0.0.53`, MXC points the sandbox at slirp's DNS forwarder, `10.0.2.3`, instead. The rule must then name `10.0.2.3/32`, port 53, protocol `any`, and MXC warns at launch when no rule allows it ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L628-L640), [Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L669-L676)). The program handles both cases. The guide also warns that the forwarder reaches the host's resolver by design: "Name resolution is the one host loopback service an address-filtered sandbox can reach" ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L678-L681)).
- **Windows: the name resolves without a DNS rule (exit 0).** The v1.3.0 documentation does not say how a ProcessContainer resolves names. The ProcessContainer guide says only that durable DNS-name rules are out of scope ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L266-L279)). On 2026-12-23, on the PC used for this guide:
  - With no network policy, names did not resolve (step 1).
  - With rules that allow only TCP 443 to two addresses, `one.one.one.one` resolved (step 8). So did `www.debian.org`, a name that `Get-DnsClientCache` did not list on the host before the run, nor after it.
  - `nslookup`, which sends its query to a DNS server itself, timed out under the same rules.
  - In the proxy mode of part 6, `example.com` and `www.debian.org` resolved as well: requests that bypassed the proxy with curl's `--noproxy` failed while connecting (exit 7), not while resolving the name.

  Interpretation: on Windows, a contained command that has any network access can have names of its choice looked up, and the egress rules do not filter those lookups. A lookup can carry data out, so treat DNS as open when you review a Windows policy.

#### Part 4. The host's loopback

| Step | Policy | Windows | Linux |
|---|---|---|---|
| 10 | None | Blocked: exit 7 | Blocked: exit 7, because `127.0.0.1` is the sandbox's own loopback |
| 11 | All outbound traffic allowed: `egress.default: "allow"` | Blocked: exit 7 | Blocked at `10.0.2.2`: exit 28 |
| 12 | `ingress.hostLoopback: "allow"` | Allowed: `hello from the host` | Refused by MXC: `backend_error` |

- **Host loopback is a setting of its own.** It defaults to `deny` independently of `ingress.default`, so "host-loopback access must be requested explicitly" ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L158-L160)). Even with all outbound traffic allowed, the host's loopback stays closed (step 11).
- **Windows.** `hostLoopback: "allow"` lets the container connect to the host's web server (step 12). The setting requests both directions, and which ones work depends on the Windows build ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L119)): builds 26100.9278 and 26200.9278 support connections to host listeners at medium integrity, the level of ordinary programs, and builds 26100.9550 and 26200.9550 add servers inside the container ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L13-L18)). The probe reports the support as `baseContainerSupportsIngressHostLoopbackAllow` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L622)), which was `true` on this PC. [L200-05](../L200-05-pre-run-checks/README.md) shows how to read it.
- **Linux.** Inside the sandbox, `127.0.0.1` is the sandbox's own loopback, and the host is at the slirp gateway, `10.0.2.2`, which step 11 uses. MXC drops traffic to `10.0.2.2` ahead of every rule, even with `egress.default: "allow"` ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L727-L730), [Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L875-L880)). It refuses `hostLoopback: "allow"`, because slirp4netns cannot forward the inbound half, and granting only the outbound half "would honor half a bidirectional field under its full name" ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L859-L869)).

#### Part 5. A server inside the container

Steps 13 to 15 run a small Node.js server in the container. It listens on `127.0.0.1` inside the container, answers one request, and exits with 3 if no request comes within five seconds. Meanwhile, the host program tries to connect to the same port on its own `127.0.0.1`, every quarter of a second, until the container exits.

| Step | Policy | Windows | Linux |
|---|---|---|---|
| 13 | Host loopback denied | The host could not connect | The same |
| 14 | `ingress.hostLoopback: "allow"` | The host connected: `hello from the container` | Refused by MXC: `backend_error` |
| 15 | `ingress.default: "allow"`, host loopback denied | The host could not connect | Refused by MXC: `backend_error` |

- **The server can always listen.** The sandbox's own loopback is usable for listening, and that "does not open an inbound path from the host" ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L741-L742)). On Windows, a loopback server inside the container needs build 26100.9550, 26200.9550 or later ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L13-L18)).
- **Windows: only `hostLoopback` lets the host in** (step 14). `ingress.default: "allow"` grants the AppContainer capability `privateNetworkClientServer`, for traffic with private networks in both directions, and host loopback is a separate control ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L37-L41)). Step 15 shows that the first does not open the second. This lab did not test connections from other machines, because a server that listens on a non-loopback address makes Windows Firewall ask for permission.
- **Linux: inbound traffic is never allowed.** Bubblewrap refuses both `allow` settings before the sandbox starts ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L737-L739)).

On Windows, Node.js runs in the container only with `ui.disable: false`, which [L200-03](../L200-03-ui-policy/README.md) explains. On both OSes, the request also grants read-only access to the folder of the Node.js executable.

#### Part 6. Your own allowlisting proxy

The rules take numeric addresses only. ProcessContainer has no DNS-name rules, and Bubblewrap rejects a DNS name in a rule ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L266-L279), [Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L614-L618)). To limit a command to host names, put an HTTP proxy in front of it. The request names a proxy on the host's loopback in `runtimeConfig.networkProxy`. MXC blocks direct connections and tells the command where the proxy is, and the proxy filters the destinations ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L151-L156), [policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L100-L114)).

The proxy is part of the host program. This is its core, in TypeScript:

```typescript
const allowList = new Set(['example.com:443']);
proxy.on('connect', (incoming: http.IncomingMessage, client: net.Socket, head: Buffer) => {
  const target = incoming.url ?? '';
  if (!allowList.has(target)) {
    proxyLog.push(`proxy: CONNECT ${target} denied`);
    client.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n');
    return;
  }
  proxyLog.push(`proxy: CONNECT ${target} allowed`);
  // Connect to the destination, then copy bytes in both directions.
});
```

The policy for the proxy differs by OS:

```typescript
const proxyPolicy = (forWindows: boolean): NetworkPolicy => ({
  egress: { default: 'deny' },
  ingress: forWindows ? { default: 'allow', hostLoopback: 'allow' } : { default: 'deny', hostLoopback: 'deny' },
  runtimeConfig: { networkProxy: proxyUrl },
});
```

| Step | What it shows | Windows | Linux |
|---|---|---|---|
| 16 | `https://example.com` through the proxy | `HTTP 200`; the proxy allowed it | The same |
| 17 | `https://github.com` through the proxy | The proxy answered 403; exit 7 | The same, with exit 56 |
| 18 | `https://1.1.1.1` past the proxy, with curl's `--noproxy` | Blocked: exit 7; the proxy saw nothing | Blocked: exit 28, after the 3-second connect timeout; the proxy saw nothing |
| 19 | The proxy variables in the container | `HTTP_PROXY` and `HTTPS_PROXY` | Eight variables, in upper and lower case |
| 20 | The other OS's proxy policy | `MXC error malformed_request` | `MXC error backend_error` |
| 21 | A proxy with a direct allow rule | `MXC error malformed_request` | The same |

- **Each OS needs its own proxy policy.**
  - On Windows, a proxy needs `ingress.default: "allow"`. A proxy without a package or AppContainer identity, like this one, also needs `hostLoopback: "allow"`, and WFP then lets the container connect only to the proxy's address and port ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L82-L94), [networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L190-L192)). On this PC, in proxy mode, a connection to the host's web server on another loopback port failed with exit 7. The guide calls this "the lowest-enforcement deployment option", "intended primarily for development and debugging": Windows cannot verify which process owns the endpoint, and host loopback opens in both directions ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L157-L182), [schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L163-L168)). For a proxy with an identity, it names the proxy's package family or AppContainer profile in `processContainer.network.allowedProxyPeer` and keeps `hostLoopback: "deny"`; a packaged AppContainer proxy gets the strongest enforcement ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L96-L113), [networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L214-L225)). This lab did not test that.
  - On Linux, Bubblewrap refuses both `allow` settings (step 20), and opens only the proxy's address and port at the gateway `10.0.2.2`, whatever `hostLoopback` says ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L882-L891)).
  - So no single proxy policy works on both OSes, and each program picks one by OS. Windows refuses the Linux policy when it parses the request (`malformed_request`); on Linux, the backend refuses the Windows policy (`backend_error`).
- **The proxy decides** (steps 16 and 17). The 403 comes from your proxy, and curl reports it as `CONNECT tunnel failed, response 403`. The exit code depends on the curl version: 7 with curl 8.21.0 on Windows, and 56 with curl 8.5.0 on Linux.
- **Direct connections are blocked** (step 18). `--noproxy 1.1.1.1` makes curl connect directly, and an address needs no name lookup. On Windows, the connection fails at once (exit 7). On Linux, MXC programs "a default-DROP `MXC_EGRESS` chain" into the sandbox's network namespace, "permitting only loopback and the proxy endpoint" ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L994-L996)), so the packets are dropped and curl gives up after its 3-second connect timeout (exit 28). A host name would fail earlier there, because "a proxy-only chain opens no port 53 and the proxy resolves on the workload's behalf" ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L664-L665)). Either way, nothing reached the proxy.
- **MXC tells programs where the proxy is** (step 19), with environment variables that cooperating tools such as curl read.
  - On Windows, MXC removes `HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY` and `ALL_PROXY`, in any letter case, and then sets `HTTP_PROXY` and `HTTPS_PROXY` ([environment.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/environment.rs#L15), [environment.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/environment.rs#L132-L141)). The ProcessContainer guide says that the lowercase forms are set too ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L29-L31)); in v1.3.0 they are not. On this PC, lookups by the lowercase names still found the values, because Windows environment variables are case-insensitive ([Node.js](https://nodejs.org/api/process.html#processenv)). In a container in proxy mode, the environment held only the uppercase names, yet `%http_proxy%` in `cmd.exe` and `process.env.http_proxy` in Node.js returned the proxy's URL. curl.exe takes the proxy for plain HTTP only from the lowercase `http_proxy` ([curl](https://curl.se/docs/manpage.html#ENVIRONMENT)); it printed `Uses proxy env variable http_proxy` and sent its request to the proxy. For programs that use WinHTTP, MXC also configures the container's WinHTTP proxy ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L186-L188)).
  - On Linux, MXC sets `HTTP_PROXY`, `HTTPS_PROXY`, `ALL_PROXY` and `FTP_PROXY` in upper and lower case, pointing at `10.0.2.2`. It strips the caller's values for these names and for `NO_PROXY`, and never sets `NO_PROXY`, "because exempt destinations would bypass the configured proxy policy" ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1026-L1031)).
- **MXC refuses a proxy with direct rules** (step 21). Rules and a proxy "select different connectivity models and cannot be combined" ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L151-L152)). The Rust SDK puts `failed to build request:` in front of the messages of such parse errors ([mod.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/policy/exact/mod.rs#L85-L87)).
- **The proxy setting is cooperative.** "A cooperative proxy setting alone is not a guarantee that arbitrary direct sockets are blocked" ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L108-L110)). In this lab, both backends blocked the direct connection to `1.1.1.1` in step 18. Your proxy decides the rest: this one tunnels only `CONNECT` requests to exact `host:port` pairs on its list, and answers 403 to everything else, including plain HTTP.

### 4. Change the policy and run again

Add `github.com:443` to the proxy's allowlist. In TypeScript:

```typescript
const allowList = new Set(['example.com:443', 'github.com:443']);
```

In C#, write `var allowList = new HashSet<string> { "example.com:443", "github.com:443" };`. In Rust, write `const ALLOW_LIST: [&str; 2] = ["example.com:443", "github.com:443"];`.

Run the program again. Step 17 now succeeds, on Windows and on Linux:

```text
17. Fetch https://github.com through the proxy: exit 0
   HTTP 200
   proxy: CONNECT github.com:443 allowed
```

The policy that MXC enforces did not change; your program's list did. With a proxy, the host app decides where a command may go. Undo the change before you go on.

## Expected output

| Step | Windows | Linux |
|---|---|---|
| 1 | Exit 6; `Could not resolve host: example.com` | The same |
| 2 | Exit 7; `Failed to connect to 1.1.1.1:443` | Exit 7; `Failed to connect to 1.1.1.1 port 443` |
| 3 | Exit 0; `HTTP 301` | The same |
| 4 | Exit 7 | Exit 28; `Timeout was reached` |
| 5 | Exit 7 | Exit 28; `Timeout was reached` |
| 6 | Exit 0; `HTTP 301` | The same |
| 7 | Exit 7 | Exit 28; `Timeout was reached` |
| 8 | Exit 0; `HTTP 200` | Exit 6; `Could not resolve host: one.one.one.one` |
| 9 | Skipped (Linux only) | Exit 0; `HTTP 200` and the DNS rule |
| 10 | Exit 7 | The same |
| 11 | Exit 7 | Exit 28, at `10.0.2.2` |
| 12 | Exit 0; `hello from the host` | `MXC error backend_error`; `hostLoopback='allow' is not supported` |
| 13 | Exit 3; `host: could not connect` | The same |
| 14 | Exit 0; `host: got "hello from the container"` | `MXC error backend_error`; `host: could not connect` |
| 15 | Exit 3; `host: could not connect` | `MXC error backend_error`; `host: could not connect` |
| 16 | Exit 0; `HTTP 200`; `proxy: CONNECT example.com:443 allowed` | The same |
| 17 | Exit 7; `CONNECT tunnel failed, response 403`; `proxy: CONNECT github.com:443 denied` | Exit 56; the same lines |
| 18 | Exit 7; `Failed to connect to 1.1.1.1:443`; `proxy: no requests` | Exit 28; `Failed to connect to 1.1.1.1 port 443`, `Timeout was reached`; `proxy: no requests` |
| 19 | Exit 0; `HTTPS_PROXY`, `HTTP_PROXY` | Exit 0; eight variables |
| 20 | `MXC error malformed_request` | `MXC error backend_error` |
| 21 | `MXC error malformed_request` | The same |

## Checkpoints

- Allowed: steps 3 and 6 get an HTTP response, and so does step 16, through the proxy. On Windows, steps 8, 12 and 14 succeed too; on Linux, step 9.
- Blocked for the right reason: steps 1, 2, 4, 5, 7 and 10 fail with curl's resolve or connect errors. On Linux, a request with rules is blocked by a drop, so curl times out with exit 28. Step 7 shows that deny wins over allow.
- Host loopback must be requested explicitly: step 11 fails even with all outbound traffic allowed. On Windows, only `hostLoopback: "allow"` opens it, in either direction (steps 12 and 14), and `ingress.default: "allow"` does not (step 15). On Linux, MXC refuses both before the command starts.
- The proxy decides: `example.com` goes through, `github.com` gets the proxy's 403, and a direct connection fails without reaching the proxy (steps 16 to 18).
- MXC sets the proxy variables, and no `NO_PROXY` (step 19).
- MXC refuses the other OS's proxy policy, and a proxy with direct rules (steps 20 and 21).
- The same: TypeScript, C# and Rust print the same output on the same host, apart from the Rust SDK's prefix.

### Check them automatically

[`verify.mjs`](verify.mjs) checks that the host reaches the lab's destinations directly, then builds and runs the program in each language and checks every part, including the reason for each failure:

```bash
node verify.mjs
```

| Option | What it does |
|---|---|
| `--lang node,dotnet,rust` | The languages to run. All three by default. A language whose tools are missing is skipped, with the reason |
| `--rust-exe <path>` | Runs a Rust program that is already built, instead of building it with `cargo` |

The first check matters: a blocked connection shows that the policy works only if the same connection succeeds from the host. The C# and Rust programs run with the folder of the Node.js that runs the script at the front of `PATH`, so that all three languages use the same Node.js in part 5.

The output on the PC used for this guide:

```text
L200-02 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  The host reaches the lab's destinations directly — 1.1.1.1:443, 1.1.1.1:80, 1.0.0.1:443, one.one.one.one:443, example.com:443, github.com:443
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: the program runs, and MXC supports this host — exit 0, 21 steps
PASS  TypeScript: part 1: with no network policy, nothing gets out — example.com: exit 6 (no name resolution); 1.1.1.1: exit 7
PASS  TypeScript: part 2: an allow rule opens one address and port, and a deny rule wins — allowed 3, 6 (HTTP 301); blocked 4, 5, 7 with exit 7 (refused at once)
PASS  TypeScript: part 3: host names resolve once any allow rule exists — one.one.one.one: exit 0, HTTP 200; step 9 is for Linux
PASS  TypeScript: part 4: the host's loopback — blocked with no policy (exit 7) and with outbound traffic allowed (exit 7); hostLoopback allow: hello from the host
PASS  TypeScript: part 5: a server inside the container — the host reaches it only with hostLoopback allow; ingress.default allow does not open loopback
PASS  TypeScript: part 6: the proxy tunnels only what it allows — example.com allowed; github.com denied by the proxy (exit 7); a direct connection fails (exit 7)
PASS  TypeScript: part 6: MXC tells programs where the proxy is — HTTPS_PROXY, HTTP_PROXY; no NO_PROXY
PASS  TypeScript: part 6: proxy policies that MXC refuses — the Linux proxy policy: MXC error malformed_request; a proxy with a direct rule: MXC error malformed_request
PASS  C#: install or build the program — dotnet.exe
PASS  C#: the program runs, and MXC supports this host — exit 0, 21 steps
PASS  C#: part 1: with no network policy, nothing gets out — example.com: exit 6 (no name resolution); 1.1.1.1: exit 7
PASS  C#: part 2: an allow rule opens one address and port, and a deny rule wins — allowed 3, 6 (HTTP 301); blocked 4, 5, 7 with exit 7 (refused at once)
PASS  C#: part 3: host names resolve once any allow rule exists — one.one.one.one: exit 0, HTTP 200; step 9 is for Linux
PASS  C#: part 4: the host's loopback — blocked with no policy (exit 7) and with outbound traffic allowed (exit 7); hostLoopback allow: hello from the host
PASS  C#: part 5: a server inside the container — the host reaches it only with hostLoopback allow; ingress.default allow does not open loopback
PASS  C#: part 6: the proxy tunnels only what it allows — example.com allowed; github.com denied by the proxy (exit 7); a direct connection fails (exit 7)
PASS  C#: part 6: MXC tells programs where the proxy is — HTTPS_PROXY, HTTP_PROXY; no NO_PROXY
PASS  C#: part 6: proxy policies that MXC refuses — the Linux proxy policy: MXC error malformed_request; a proxy with a direct rule: MXC error malformed_request
PASS  Rust: install or build the program — l200-02-network-policy.exe
PASS  Rust: the program runs, and MXC supports this host — exit 0, 21 steps
PASS  Rust: part 1: with no network policy, nothing gets out — example.com: exit 6 (no name resolution); 1.1.1.1: exit 7
PASS  Rust: part 2: an allow rule opens one address and port, and a deny rule wins — allowed 3, 6 (HTTP 301); blocked 4, 5, 7 with exit 7 (refused at once)
PASS  Rust: part 3: host names resolve once any allow rule exists — one.one.one.one: exit 0, HTTP 200; step 9 is for Linux
PASS  Rust: part 4: the host's loopback — blocked with no policy (exit 7) and with outbound traffic allowed (exit 7); hostLoopback allow: hello from the host
PASS  Rust: part 5: a server inside the container — the host reaches it only with hostLoopback allow; ingress.default allow does not open loopback
PASS  Rust: part 6: the proxy tunnels only what it allows — example.com allowed; github.com denied by the proxy (exit 7); a direct connection fails (exit 7)
PASS  Rust: part 6: MXC tells programs where the proxy is — HTTPS_PROXY, HTTP_PROXY; no NO_PROXY
PASS  Rust: part 6: proxy policies that MXC refuses — the Linux proxy policy: MXC error malformed_request; a proxy with a direct rule: MXC error malformed_request
PASS  All programs print the same output — TypeScript, C#, Rust (line endings and the Rust SDK's "failed to build request:" prefix aside)

32 passed, 0 failed, 0 skipped
```

On Linux, part 3 has two checks for each language, one without the DNS rule and one with it, and the blocked steps expect exit 28. A host without an IPv4 nameserver in `/etc/resolv.conf` reports the second as `SKIP`.

## Clean up

The programs leave no files, and the servers on the host stop when the program ends. To remove the installed packages and build output, run this in the lab's folder.

PowerShell:

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\node_modules, dotnet\bin, dotnet\obj, rust\target
```

bash:

```bash
rm -rf node/node_modules dotnet/bin dotnet/obj rust/target
```

## What you learned

- Without a network policy, a command reaches nothing: no names, no addresses, no host loopback.
- Rules name numeric addresses and ports, and deny wins over allow. On Windows, a blocked connection fails at once; on Linux, it is dropped, and the client waits for its timeout.
- On Linux, a host name needs a DNS rule. On Windows, names resolved without one, so the rules did not limit DNS lookups.
- Host loopback is a setting of its own, apart from outbound and inbound traffic, and must be requested explicitly. ProcessContainer supports it; Bubblewrap refuses it.
- To allow host names, use a proxy: MXC blocks direct connections and sets the proxy variables, and your proxy decides. The policy for it differs by OS, and the Windows form for a proxy without an identity is meant for development and debugging.

## Next lab

- [L200-03](../L200-03-ui-policy/README.md): the UI policy, and why Node.js needs `ui.disable: false` on Windows.
- [L200-05](../L200-05-pre-run-checks/README.md): checks that you can run before you run a command, including the probe fields for host loopback.
- [L400-03](../L400-03-credential-proxy/README.md): protect credentials with a proxy that swaps placeholders for real secrets. It builds on part 6.

## Verification record

| Item | Value |
|---|---|
| Date | 2026-12-23 |
| Windows | Windows 11 Enterprise 26H2, build 26300.10191, x64. Node.js 24.24.0. .NET SDK 9.0.321; the program ran on .NET 8.0.34. The container ran `C:\WINDOWS\System32\curl.exe` 8.21.0 |
| Rust on Windows | Built on GitHub Actions (`windows-latest`, image `windows-2025-vs2026` version 20261213.340.1, Rust 1.100.1, `x86_64-pc-windows-msvc`) and run on the PC above with `verify.mjs --rust-exe`. Not built on that PC |
| Linux | Ubuntu 24.04.1 on WSL2, kernel 6.18.64.2-microsoft-standard-WSL2, bwrap 0.9.0, slirp4netns 1.2.1, iptables 1.8.10 (nf_tables). The sandbox ran `/usr/bin/curl` 8.5.0. Node.js 24.13.1, .NET SDK 10.0.107, Rust 1.100.1. The nameserver in `/etc/resolv.conf` was not a loopback address, so MXC did not use `10.0.2.3` |
| CI | The lab's workflow, run 51922660536, on 2026-12-26. `ubuntu-24.04` (image 20261129.29.1, kernel 7.0.0-1020-azure, x64, Node.js 24.22.3, .NET SDK 11.0.100) and `ubuntu-24.04-arm` (image 20261213.212.1, kernel 7.0.0-1020-azure, AArch64, Node.js 24.24.0, .NET SDK 11.0.101), both with bwrap 0.9.0, slirp4netns 1.2.1, curl 8.5.0 and Rust 1.100.1. On `ubuntu-24.04`, `/etc/resolv.conf` listed only `127.0.0.53`, so the program's DNS rule named `10.0.2.3/32`, slirp's DNS forwarder; on `ubuntu-24.04-arm`, it also listed `127.0.0.100` and `168.63.129.16`, and the rule named `168.63.129.16/32`. Names resolved in both cases. The nameservers change from run to run: in the run before (51921812394), both runners listed only `127.0.0.53` and used `10.0.2.3` |
| SDKs | `@microsoft/mxc-sdk` 1.3.0, `Microsoft.Mxc.Sdk` 1.3.0, `mxc-sdk` 1.3.0 |
| Verify script | Windows: 32 passed. Linux, from a copy of the lab: 35 passed. CI: 35 passed on each Ubuntu runner |
| Step 4 | Run by hand in TypeScript and C# on Windows, and in TypeScript and Rust on Linux, with the output shown above |
| Changed policies | TypeScript, through the verify script, on Windows and Linux. Without the deny rule, the step 7 check failed; with `github.com:443` on the allowlist, the step 17 check failed; with host loopback denied, the step 12 and 14 checks failed; with all outbound traffic allowed in step 18, the step 18 check failed. On Linux, without the DNS rule, the step 9 check failed |
| Load | The PC's CPU was at 95–100% from other work during the runs on Windows and in WSL2. At that load, step 16 ended twice with curl's exit code 28, because curl's 15-second limit ran out: once in the Rust program on Windows, and once in the C# program on Linux. Run again, all checks passed |
| Other checks | The probe on Windows reported `baseContainerSupportsIngressHostLoopbackAllow` and `baseContainerSupportsIdentitylessLoopbackProxy` as `true`. With `wxc-exec` and `lxc-exec` requests that passed `NO_PROXY`, `no_proxy` and `ALL_PROXY` with `inheritDefaultEnv`, the container saw only the variables of step 19. On Windows: the name lookups described in part 3; in proxy mode, the host's web server on another loopback port was not reachable, the proxy answered 403 to plain HTTP, and `cmd.exe`, Node.js 22.24.0 and curl.exe 8.21.0 found the proxy's URL under the lowercase names; MXC refused, before launch and with `malformed_request`, a proxy on a non-loopback address, a DNS name in `cidr`, an ICMP rule with a port, a proxy with `egress.default: "allow"`, and a proxy without `allowedProxyPeer` whose host loopback was denied |
| Not verified | Inbound connections from other machines on a private network; a proxy with an identity (`allowedProxyPeer`); IPv6, ICMP, `endPort` and `except` rules; the unresolved inbound limitation of the Windows proxy mapping that the ProcessContainer guide describes ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L144-L147)); LXC, macOS, Windows on ARM64, and Windows builds other than 26300 |
