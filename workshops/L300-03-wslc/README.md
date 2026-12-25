# L300-03 Linux toolchains with WSLc

English | [日本語](README.ja.md)

> **Level:** L300 · **Time:** about 45 minutes · **Runs on:** Windows with WSL 3.0.5 or later (on Linux, the programs only check the host and stop) · **Languages:** TypeScript, C#, Rust · **Based on:** MXC v1.3.0

## Goal

Run Linux tools from a Windows program, in WSLc containers. One program runs three kinds of container: one-shot containers without a network, which read and write a Windows folder; a one-shot container with a server that Windows reaches through a port mapping; and a container that keeps its state for several commands, behind MXC's built-in proxy, which lets out only what the policy allows. You see which images a container can use, what the proxy lets through and how it refuses the rest, who runs the commands, what survives a stop, and what WSLc keeps running and on disk.

```mermaid
flowchart LR
    subgraph win["Windows"]
        prog["Your program<br/>with the MXC SDK"]
        daemon["wxc-wslc-daemon.exe"]
        host["A server of the program<br/>on 127.0.0.1"]
    end
    subgraph vm["WSL VM"]
        one["Part 1: alpine, no network,<br/>the workspace folder mounted"]
        srv["Part 2: alpine,<br/>nc on port 8080"]
        curl["Part 3: curlimages/curl,<br/>kept for several commands"]
        proxy["The built-in proxy"]
    end
    prog -- "run" --> one
    prog -- "GET 127.0.0.1:port,<br/>through a port mapping" --> srv
    prog -- "provision, start, run,<br/>stop, deprovision" --> daemon
    daemon --> curl
    curl -- "its only way out" --> proxy
    proxy -- "HTTPS to 1.1.1.1 only" --> internet["Internet"]
    proxy -- "host.wslc.internal" --> host
```

[Architecture 06: WSLc](../../docs/en/architecture/06-wslc.md) explains how the backend works. This lab uses it from the SDKs, and tries what that page took from the documentation: port mappings, host loopback, and a container lifecycle behind the built-in proxy.

## Audience and perspective

For developers of AI agents, and of tools that need Linux tools on Windows, such as a build or a script that runs only on Linux. Do [L100-03](../L100-03-sdk-quickstart/README.md) first, for the SDK basics. [L300-02](../L300-02-isolation-session/README.md) keeps a container's state with IsolationSession, a Windows account instead of a Linux container.

The lab answers the questions that come up when a Windows program uses Linux containers. Which images can a container use when its network is closed? How does the program reach a server in a container, and how does a container reach a server of the program? What does the built-in proxy let out, and what does a refusal look like to the client? Who runs the commands, and what survives a stop? And what keeps running, and what stays on disk, after the program ends?

## Prerequisites

- Windows with WSL 3.0.5 or later ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L12-L19)). `wsl --version` prints the version, and `wsl --update` updates it ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L57-L74)). The programs first ask the SDK whether this host can run WSLc containers. If it cannot, they print `This host cannot run WSLc containers. See the prerequisites of this lab.` and exit with code 1. On Linux, they print `This lab needs WSLc, a Windows backend; this host is not Windows.` and exit with code 1.
- `wxc-exec.exe` from the MXC v1.3.0 release, with its folder on `PATH`, as in [05 Setup, step 3](../../docs/en/05-setup.md#step-3-get-the-executors). Keep the files that are next to it in the release: `wslcsdk.dll`, `wxc-wslc-daemon.exe` and `mxc-wslc-gateway.tar`. You need `wxc-exec` for the next prerequisite, for step 4 and for Rust.
- The images `alpine:latest` and `curlimages/curl:latest` in the image stores, and `python:3.12-alpine` not in them. A container whose policy denies outgoing traffic can use only images that are already in its store, because MXC would pull the image on the host's network, outside the policy ([architecture 06](../../docs/en/architecture/06-wslc.md#networking)). One-shot runs use the store `%TEMP%\mxc-wslc-sessions`, and a container lifecycle uses a store slot of the daemon, `%LOCALAPPDATA%\mxc\wslc-store-slots\slot-0` ([architecture 06](../../docs/en/architecture/06-wslc.md#store-slots)). This command fills both. It took 37.5 seconds on the PC used for this guide:

  ```powershell
  wxc-exec.exe --setup-wslc --image alpine:latest --image curlimages/curl:latest --wslc-daemon-slots 1
  ```

  Run it as the user who runs the lab, and while no WSLc container exists: a store admits one live session at a time, and the daemon keeps its slot until it has been idle for 300 seconds ([wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L483-L491), [WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L881)).
- Internet access to `1.1.1.1` on port 443, for step 9. No administrator rights.
- The tools for each language that you want to run, as in [L100-03](../L100-03-sdk-quickstart/README.md#prerequisites). For Rust, the SDK compiles WSLc only with its `wslc` feature, which the lab's [`Cargo.toml`](rust/Cargo.toml) turns on. Without it, the SDK leaves `wslc` out of the available backends ([probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/probe.rs#L263-L275)). A Rust program also needs `wslcsdk.dll`, `wxc-wslc-daemon.exe` and `mxc-wslc-gateway.tar` next to it, and Cargo does not put them there ([05 Setup](../../docs/en/05-setup.md#rust-backends-are-build-features)). Step 2 copies them. The npm and NuGet packages have all three next to their native library.

The commands below use paths relative to the lab's folder, `workshops/L300-03-wslc`.

## Steps

### 1. Read the program

The three programs are [`node/linux-tools.ts`](node/linux-tools.ts), [`dotnet/Program.cs`](dotnet/Program.cs) and [`rust/src/main.rs`](rust/src/main.rs). Each runs 18 steps in three parts:

| Part | Steps | What the program does |
|---|---|---|
| 1. One-shot runs in an isolated container | 1–3 | Asks whether this host can run WSLc containers, runs Linux tools on the workspace folder without a network, and runs an image that is not in the store |
| 2. A port mapping | 4 | Runs a server on port 8080 in a container, maps it to a free port on Windows `127.0.0.1`, and asks it from the program |
| 3. A container that keeps its state, behind the built-in proxy | 5–18 | Provisions a container whose policy lets out only HTTPS to `1.1.1.1` and lets it reach the host's `127.0.0.1`. Starts it, shows who runs the commands, what gets out and which proxy variables are set, stops it and starts it again, and deprovisions it |

The programs use two network policies. In TypeScript:

```typescript
// No network at all: every default is deny, and there are no rules.
const isolated: NetworkPolicy = { egress: { default: 'deny' }, ingress: { default: 'deny', hostLoopback: 'deny' } };

// Only HTTPS to 1.1.1.1 goes out, and the container may reach servers on the host's 127.0.0.1.
// Anything other than all-deny or all-allow puts the container behind the built-in proxy.
const proxied: NetworkPolicy = {
  egress: { default: 'deny', allow: [{ to: [{ cidr: '1.1.1.1/32' }], ports: [{ protocol: 'tcp', port: 443 }] }] },
  ingress: { default: 'deny', hostLoopback: 'allow' },
};
```

The policy chooses the network mode: isolated when everything is denied, bridged when everything is allowed, and the built-in proxy for anything else ([architecture 06](../../docs/en/architecture/06-wslc.md#networking)). Parts 1 and 2 use `isolated`, and part 3 uses `proxied`.

A one-shot run names its image in the containment. Part 1 mounts the workspace folder, and part 2 adds a port mapping:

```typescript
const oneShot = (command: string, image: string, more: Partial<ContainerRequest> = {}): ContainerRequest => ({
  command,
  containment: { type: 'wslc', config: { image } },
  network: isolated,
  timeoutMs: 120_000,
  ...more,
});

const linux = await run(oneShot(tools, 'alpine:latest', {
  filesystem: { readwritePaths: [workspace] },
  workingDirectory: workspace,
}));

const server = await spawn(oneShot(serve, 'alpine:latest', {
  containment: { type: 'wslc', config: { image: 'alpine:latest', portMappings: [{ windowsPort: port, containerPort: 8080 }] } },
}));
```

A lifecycle starts with a provision request, which names the image and the network. MXC keeps no list of containers, so the program saves the ID as soon as provision returns, as in L300-02:

```typescript
const provisioned = await provisionContainer({ containment: 'wslc', image, network: proxied });
id = provisioned.containerId;
writeFileSync(idFile, `${id}\n`);
```

When the program starts and finds `workspace\container-id.txt`, it deprovisions that container first. After an error, a `finally` block deprovisions the container.

The comments of all three SDKs say that a WSLc lifecycle takes only an isolated or a bridged network ([lifecycle-types.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/lifecycle-types.ts#L131-L138), [LifecycleTypes.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/LifecycleTypes.cs#L71-L76), [wslc.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/configs/wslc.rs#L11-L16)). The lifecycle guide says that a lifecycle runs behind the built-in proxy too ([wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L175-L183)), and part 3 works in all three SDKs.

The SDK names that the programs use:

| What | TypeScript (`@microsoft/mxc-sdk/v1`) | C# (`Microsoft.Mxc.Sdk.V1`) | Rust (`mxc_sdk::v1`) |
|---|---|---|---|
| Can this host run WSLc containers? | `getAvailableBackends()` lists `wslc` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L104-L113)) | `MxcPlatform.GetAvailableBackends()` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L353-L359)) | `available_backends()` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L63-L72)) |
| A one-shot run | `run`, `spawn` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L189-L195), [API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L209-L217)) | `MxcContainer.RunAsync`, `SpawnAsync` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L126-L161)) | `run`, `spawn` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L233-L239), [API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L255-L263)) |
| The image and the port mappings of a one-shot run | `containment: { type: 'wslc', config: { image, portMappings } }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L169-L172), [types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L1065-L1082)) | `Containment.Wslc` with `Image` and `PortMappings`, a list of `WslcPortMapping` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L287-L305), [types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L1595-L1607)) | `Containment::Wslc` with a `WslcConfig`, whose `port_mappings` is a `Vec<(u16, u16)>` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L153-L162), [types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L1091-L1109)) |
| Check a provision request without creating anything | `validateProvision` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L300-L308)) | `MxcLifecycle.ValidateProvision` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L205-L213)) | `container::validate_provision` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L171-L180)) |
| The provision request | `{ containment: 'wslc', image, network }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L727-L735), [lifecycle-types.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/lifecycle-types.ts#L121-L151)) | `new WslcProvisionRequest { Image, Network }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L1610-L1624)) | `ProvisionRequest::wslc(image, image_tar_path)`, then `set_network` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L680-L696)) |
| Create and remove | `provisionContainer`, `deprovisionContainer` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L158-L166), [API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L60-L66)) | `MxcLifecycle.ProvisionContainer`, `DeprovisionContainer` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L194-L202), [API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L331-L339)) | `container::provision_container`, `deprovision_container` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L91-L112)) |
| Start and stop | `startContainer`, `stopContainer` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L264-L279)) | `MxcLifecycle.StartContainer`, `StopContainer` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L216-L222), [API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L313-L319)) | `container::start_container`, `stop_container` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L128-L143)) |
| Run a command and wait for it | `runInContainer(id, request)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L198-L206)) | `MxcLifecycle.RunInContainer(id, request)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L301-L310)) | `container::run_in_container(&id, request, options)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L242-L252)) |

Each step prints its number, its title and its result, and the steps that take time print how long they took. Detail lines are indented. An MXC error prints as its code and the first part of its message.

### 2. Run the program

Open PowerShell in the lab's folder and run the program in your language.

TypeScript:

```powershell
cd node
npm ci
node linux-tools.ts
```

C#:

```powershell
cd dotnet
dotnet run
```

Rust. Build the program, copy the three WSLc files from the folder of `wxc-exec` next to it, then run it:

```powershell
cd rust
cargo build --locked
$release = Split-Path (Get-Command wxc-exec.exe).Source
Copy-Item "$release\wslcsdk.dll", "$release\wxc-wslc-daemon.exe", "$release\mxc-wslc-gateway.tar" target\debug\
cargo run --locked
```

On the PC used for this guide, each program took about 40 seconds. Most of it went to the three one-shot runs of parts 1 and 2, and to the stop in step 13. The timings are in the [verification record](#verification-record).

### 3. Read the output

The TypeScript program printed this in the run of the verification record. The line before part 1, which step 4 explains, is left out:

```text
Part 1. One-shot runs in an isolated container
1. Can this host run WSLc containers: yes
2. Run Linux tools on a Windows folder (alpine:latest): exit 0 (6.9 s)
   kernel: Linux 6.18.64.2-microsoft-standard-WSL2
   distribution: Alpine Linux v3.25
   user: root (uid 0)
   directory: /mnt/c/.../node/workspace (the workspace folder)
   network: blocked
   Windows reads workspace\from-linux.txt, which awk wrote from input.txt: "total: 405"
3. Run an image that you did not put in the store (python:3.12-alpine): policy_validation: WSLC image 'python:3.12-alpine' is not cached, and this sandbox's egress default is deny. (5.0 s)

Part 2. A port mapping
4. Serve on port 8080 in the container, mapped to 127.0.0.1:<port> on Windows: exit 0 (7.7 s)
   Windows asked http://127.0.0.1:<port>/ and got: 200 "hello from wslc" (after 6.2 s)
   the server in the container saw: GET / HTTP/1.1

Part 3. A container that keeps its state, behind the built-in proxy
5. Validate the provision request: passes, 0 warning(s)
6. Provision (curlimages/curl:latest): wslc:984cd45c2a25474991dcd731715677d7 (0.6 s)
   saved the container ID to .\workspace\container-id.txt
7. Start (0.2 s)
8. Who runs the commands, and leave a file in /tmp: exit 0
   uid=100(curl_user) gid=101(curl_group) groups=101(curl_group),101(curl_group)
   wrote /tmp/state.txt
9. Five requests: exit 0
   https://1.1.1.1/ -> CONNECT 200, HTTP 301, curl exit 0
   https://1.0.0.1/ -> CONNECT 403, HTTP 000, curl exit 7
   http://1.1.1.1/ -> CONNECT 000, HTTP 403, curl exit 0
   https://www.microsoft.com/ -> CONNECT 403, HTTP 000, curl exit 7
   https://1.1.1.1/ without the proxy -> CONNECT 000, HTTP 000, curl exit 7
10. Ask the host's server at host.wslc.internal: exit 0
   reply: host says <token> (this run's token)
11. The proxy variables of the commands: exit 0
   ALL_PROXY, FTP_PROXY, HTTPS_PROXY, HTTP_PROXY, all_proxy, ftp_proxy, http_proxy, https_proxy = http://10.231.1.254:3128
   NODE_USE_ENV_PROXY = 1
   NO_PROXY, no_proxy = host.wslc.internal
12. Read /tmp/state.txt in the next command: exit 0; kept
13. Stop (10.1 s)
14. Run a command while it is stopped: not_started: sandbox wslc:984cd45c2a25474991dcd731715677d7 is not started
15. Start again (0.2 s)
16. Read /tmp/state.txt after the stop: exit 0; kept
17. Deprovision (0.4 s)
18. Run a command after deprovision: not_provisioned: unknown sandbox wslc:984cd45c2a25474991dcd731715677d7
```

The C# and Rust programs print the same, apart from the timings, the container IDs and the language's folder in step 2.

**Part 1. One-shot runs in an isolated container.** Step 1 asks the SDK which backends this host can run, which creates nothing. Step 2 runs six Linux commands in one container from `alpine:latest`. The kernel is the WSL2 kernel, and the commands run as root, the image's default user. The policy mounts the workspace folder at its Windows path with the drive as a folder, `/mnt/c/...`, and `workingDirectory` makes it the current folder ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L736-L757)). `awk` writes a file there, and Windows reads it. With every default set to deny, the container has no network, and `nc` cannot connect to `1.1.1.1`. Step 3 names an image that is not in the store. MXC would have to pull it on the host's network, outside the policy, so it refuses the request before any container exists ([image.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/image.rs#L829-L840)). The rest of the message says how to put the image in the store. Each one-shot run creates a WSL session of its own and ends it ([architecture 06](../../docs/en/architecture/06-wslc.md#one-shot-everything-inside-one-process)); on the PC used for this guide, each took 4 to 8 seconds.

**Part 2. A port mapping.** The container runs BusyBox `nc` as a server that answers one request on port 8080, and the request maps a free port on Windows `127.0.0.1` to it. The mapping exists only once the container runs, so the program asks until the server answers. Port mappings carry TCP only, and listen only on Windows `127.0.0.1`, whatever `network.ingress` says. On a container that is not bridged, a port mapping also selects the built-in proxy, which holds the mapping and relays it to the workload ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L404-L423), [policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/policy.rs#L25-L26)).

`nc` exits when the client closes the connection, and the container ends with it: 0.7 to 1.5 seconds after the answer. A client that keeps the connection open for reuse keeps the container running. With the default settings of `HttpClient`, the C# program's container ran about 15 seconds longer, so the program closes the connection as soon as it has read the answer:

```csharp
// HttpClient keeps a connection open for reuse, so nc would run on until the pool closes it.
// PooledConnectionLifetime = 0 closes the connection as soon as the answer is read.
using var http = new HttpClient(new SocketsHttpHandler { UseProxy = false, PooledConnectionLifetime = TimeSpan.Zero }) { Timeout = TimeSpan.FromSeconds(3) };
```

A one-shot run is meant for a command that ends: the guide lists long-running servers as unsupported, because "MXC expects the process to exit within the configured timeout" ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L857)). For a container lifecycle, the guide puts port mappings in `wslc.provision.portMappings` of a JSON request, which needs schema `1.1.0-alpha` ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L425-L426)). The typed provision requests of the three SDKs have no port mappings.

**Part 3. A container that keeps its state, behind the built-in proxy.** Step 5 checks the provision request without creating anything. In step 6, the daemon creates the proxy and the container, which does not run until step 7 starts it ([architecture 06](../../docs/en/architecture/06-wslc.md#lifecycle-a-daemon-keeps-the-container-warm)). Provision took 0.5 to 0.7 seconds because a daemon was already running; when the daemon had to start first, provision took 2 to 9 seconds. In step 8, the commands run as `curl_user` (uid 100), the default user of `curlimages/curl`, where part 1's commands ran as root in `alpine`.

Step 9 sends five requests with `curl`. `%{http_connect}` is the status of the proxy's answer to `CONNECT`, and `%{http_code}` the status of the HTTP answer; `000` means that there was none:

| Request | `CONNECT` | HTTP | curl exit | What happened |
|---|---|---|---|---|
| `https://1.1.1.1/` | 200 | 301 | 0 | The rule allows TCP 443 to `1.1.1.1`. The proxy connected, and the server answered with a redirect |
| `https://1.0.0.1/` | 403 | 000 | 7 | No rule allows `1.0.0.1`, so the proxy refused the `CONNECT` |
| `http://1.1.1.1/` | 000 | 403 | 0 | For `http://`, curl sends the request to the proxy without `CONNECT`. The proxy checks it in the same way, and refuses port 80 |
| `https://www.microsoft.com/` | 403 | 000 | 7 | The proxy resolves the name itself and checks the address. No rule allows it |
| `https://1.1.1.1/` with `--noproxy '*'` | 000 | 000 | 7 | curl ignores the proxy and connects directly, but the container's only network has no route out |

The proxy filters TCP by IPv4 address and port ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L564-L572)). Its source gives these answers ([proxy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wslc_gateway/src/proxy.rs#L47-L118)):

| Status | When |
|---|---|
| 403 | The rules deny the address and port, the policy denies name lookups, or the policy denies host loopback |
| 502 | The proxy could not connect, or the name did not resolve |
| 504 | Looking up and connecting took more than 30 seconds |
| 400 | The proxy could not use the request: it was malformed or incomplete, or it was neither a `CONNECT` nor a request for an absolute `http://` URL ([proxy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wslc_gateway/src/proxy.rs#L131-L178)) |

The proxy resolves names only when egress defaults to allow or an allow rule exists ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L574-L577)). Here an allow rule exists, so the 403 for `www.microsoft.com` means that no rule allows its addresses; the run did not record the reason that the proxy logged. curl 8.24.0 exits with code 7 both when the proxy refuses `CONNECT` and when there is no route; `%{http_connect}` tells the two apart.

In step 10, the container reaches the program's server on Windows `127.0.0.1` at `host.wslc.internal`, because the policy allows host loopback. Egress rules don't apply to it ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L604-L622)).

Step 11 shows the proxy variables. MXC sets eight variables to the proxy's address: `HTTP_PROXY`, `HTTPS_PROXY`, `ALL_PROXY` and `FTP_PROXY`, in upper and lower case ([proxy_env.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/proxy_env.rs#L62-L76)). It adds `NODE_USE_ENV_PROXY=1`, so that Node.js uses them ([egress_gateway.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/egress_gateway.rs#L436-L444)). `NO_PROXY` exempts `host.wslc.internal` when host loopback is allowed, and is empty otherwise ([process_env.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/process_env.rs#L90-L106), [proxy_env.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/proxy_env.rs#L21-L28)). The guide names only `HTTP_PROXY` and `HTTPS_PROXY` and their lower-case forms ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L557-L559)). `10.231.1.254` is the proxy on the container's internal network. Each lifecycle container takes two free `/24` networks in `10.231.0.0/16`, so the address can differ ([wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L191-L194)).

Steps 12 to 16 show that `/tmp` keeps its file between commands and across a stop: stop keeps the container, and start runs it again. A command in a stopped container fails with `not_started` (step 14). Stop took 10.1 seconds every time. MXC stops the container with `SIGTERM` and a 10-second timeout ([container_steps.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/container_steps.rs#L1983-L2000)), and the container's first process is a shell loop that keeps it alive, `while true; do sleep 86400; done` ([container_steps.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/container_steps.rs#L968-L973)). This guide's reading, not checked further: the loop does not end on `SIGTERM`, so stop waits for the whole timeout. Deprovision removes the container, its proxy and its networks ([wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L185-L189)), and the old ID then gives `not_provisioned` (step 18).

**The daemon.** The lifecycle steps go through `wxc-wslc-daemon.exe`, because a WSL session belongs to the process that created it ([architecture 06](../../docs/en/architecture/06-wslc.md#lifecycle-a-daemon-keeps-the-container-warm)). Parts 1 and 2 don't use it: without the daemon next to it, the Rust program ran them and stopped at provision. When no daemon runs, the first lifecycle call starts one from the folder of the MXC native module that the program loaded ([daemon_client.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_client.rs#L20-L25), [daemon_client.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_client.rs#L726-L742)). On the PC used for this guide:

| Started by | The daemon's folder |
|---|---|
| The TypeScript program | `node\node_modules\@microsoft\mxc-sdk\bin\x64` |
| The C# program | `dotnet\bin\Debug\net8.0\runtimes\win-x64\native` |
| The Rust program | The folder of the executable |
| `wxc-exec` | The folder of `wxc-exec.exe` |

The daemon records itself in `%TEMP%\mxc-wslc\state-aware\daemon.json` ([daemon_record.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_record.rs#L81-L104)), and a running daemon serves every client, whichever folder it came from. The clients and the daemon must speak the same protocol version, which is 13 in MXC v1.3.0 ([wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L823-L826), [daemon_protocol.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_protocol.rs#L58)). The daemon runs in a console of its own, with a hidden window ([daemon_client.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_client.rs#L652-L656)), and exits once it has held no container and served no request for 300 seconds ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/wslc_daemon/main.rs#L19-L21), [main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/wslc_daemon/main.rs#L50-L56)).

### 4. Leave a container behind, and run again

If the program is killed after provision, its container stays, and so does the daemon that holds it. Make such a container yourself with `wxc-exec`, and give its ID to the TypeScript program. In the `node` folder:

```powershell
New-Item -ItemType Directory -Force workspace | Out-Null
$leftover = (wxc-exec.exe ..\configs\leftover.provision.json --operation provision | ConvertFrom-Json).result.sandboxId
Set-Content workspace\container-id.txt $leftover
node linux-tools.ts
wxc-exec.exe ..\configs\leftover.deprovision.json --operation deprovision --container-id $leftover
```

[`configs/leftover.provision.json`](configs/leftover.provision.json) provisions an isolated `alpine:latest` container. The program's first line is:

```text
Found .\workspace\container-id.txt from an earlier run: deprovisioned that container
```

Then the program runs as before. The last command fails, because the container is gone: `wxc-exec` prints the error on stdout and exits with code 1:

```text
{"error":{"code":"not_provisioned","message":"unknown sandbox wslc:19737896d25d4b0bbf6a9ff129b5b92e"}}
```

The daemon that `wxc-exec` started for the leftover container ran the program's lifecycle steps too. The C# and Rust programs behave the same, with `workspace` in their own folders.

## Expected output

| Part | Windows | Linux |
|---|---|---|
| Check | Step 1: `yes` | Each program prints `This lab needs WSLc, a Windows backend; this host is not Windows.` on stderr and exits with code 1, without a workspace |
| 1 | Linux tools run as root in Alpine, in the workspace folder, without a network, and Windows reads the file that `awk` wrote. The image that is not in the store: `policy_validation` | Not run |
| 2 | Windows gets `200 "hello from wslc"` from the server in the container, and the run ends soon after | Not run |
| 3 | The commands run as `curl_user`. Only HTTPS to `1.1.1.1` gets out; the proxy refuses the other requests with 403, and a direct connection has no route. The host's server answers at `host.wslc.internal`. `/tmp` keeps its file across a stop. A stopped container: `not_started`; a removed one: `not_provisioned` | Not run |
| Step 4 of this lab | The first line reports the leftover container, and `wxc-exec` cannot deprovision it afterwards (`not_provisioned`) | Not run |

## Checkpoints

- Allowed: Linux tools read and write the Windows folder that the policy mounts (step 2).
- Denied: every network connection from an isolated container (step 2), and an image that is not in the store, before any container exists (step 3).
- Allowed: Windows reaches a server in an otherwise isolated container, through a port mapping on `127.0.0.1` (step 4).
- Allowed by the proxy: only what a rule allows, HTTPS to `1.1.1.1` (step 9).
- Denied by the proxy, with 403: another address, another port, and a name whose addresses no rule allows (step 9).
- Denied: a connection that ignores the proxy, because the container's network has no route out (step 9).
- Allowed: the host's `127.0.0.1` at `host.wslc.internal`, because the policy allows host loopback (step 10).
- Kept: a file in `/tmp`, between commands and across a stop and a start (steps 12 and 16).
- Refused: a command in a stopped container (`not_started`, step 14) and in a removed one (`not_provisioned`, step 18).
- Recovered: a container that an interrupted run left is removed by the next run (step 4 of this lab).

Step 3 needs an image that is not in the one-shot store. If you put `python:3.12-alpine` there, for example while you followed the WSLc guide, step 3 runs it and prints `exit 0`. `wxc-exec` v1.3.0 has no option that removes an image from a store, so change the image of step 3 to one that you have not pulled.

### Check them automatically

[`verify.mjs`](verify.mjs) builds and runs the program in each language and checks every step from the output. Before each program runs, it provisions a container with `wxc-exec` and [`configs/leftover.provision.json`](configs/leftover.provision.json), and puts its ID in the program's `workspace\container-id.txt`, as in step 4. After the run, it checks with `wxc-exec` that both containers are gone, and that `workspace\container-id.txt` was removed. With `wxc-exec`, it also deprovisions a container that a failed run left, including one whose program the ten-minute limit stopped. Before it creates anything, it looks for a `workspace\container-id.txt` that an earlier run left, and deprovisions that container with `wxc-exec`, as the program does when it starts. Without `wxc-exec`, it stops instead and asks you to remove that container first ([Clean up](#clean-up)). In part 2, it checks that the run ended less than 10 seconds after the answer. It notes where the daemon that ran the lifecycle steps was started from. It also checks that the three programs print the same, apart from the timings, the container IDs and the folders.

```powershell
node verify.mjs
```

| Option | What it does |
|---|---|
| `--lang node,dotnet,rust` | The languages to run. All three by default. A language whose tools are missing is skipped, with the reason |
| `--rust-exe <path>` | Runs a Rust program that is already built, instead of building it with `cargo` |
| `--save <folder>` | Also writes what each program printed, and what was left afterwards, to `<folder>\<language>.json` |
| `--replay <folder>` | Checks the files that `--save` wrote, instead of running the programs. Creates nothing |

The script finds `wxc-exec` through the `MXC_EXECUTOR` environment variable (its full path) or `PATH`. Without it, the programs run without a leftover container, and the script cannot check that the containers are gone. For Rust, it copies `wslcsdk.dll`, `wxc-wslc-daemon.exe` and `mxc-wslc-gateway.tar` next to the program from the folder of `wxc-exec`, when they are missing.

The output on the PC used for this guide:

```text
L300-03 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: leave a container behind for the program to find (wxc-exec provision) — wslc:f003435181b64708801dc2067bd12597, its ID in .\workspace\container-id.txt
PASS  TypeScript: the program runs, and this host can run WSLc containers — exit 0, 18 steps
PASS  TypeScript: the container that an earlier run left is deprovisioned first — wslc:f003435181b64708801dc2067bd12597 is gone (wxc-exec deprovision: not_provisioned)
PASS  TypeScript: part 1: Linux tools run on a Windows folder without a network, and an image that is not in the store is refused — kernel: Linux 6.18.64.2-microsoft-standard-WSL2; policy_validation: WSLC image 'python:3.12-alpine' is not cached, and this sandbox's egress default is deny.
PASS  TypeScript: part 2: a server in an otherwise isolated container answers on 127.0.0.1 through a port mapping — 200 "hello from wslc" after 6.2 s; the run ended 1.5 s later
PASS  TypeScript: part 3: provision and start a container behind the built-in proxy; commands run as the image's user — wslc:984cd45c2a25474991dcd731715677d7, uid=100(curl_user)
PASS  TypeScript: part 3: the proxy lets out only HTTPS to 1.1.1.1, and the host's 127.0.0.1 is reachable at host.wslc.internal — allowed: CONNECT 200, HTTP 301, curl exit 0; denied: CONNECT 403; the proxy is http://10.231.1.254:3128
PASS  TypeScript: part 3: /tmp survives commands and a stop; a stopped or removed container refuses commands — not_started, then not_provisioned; wslc:984cd45c2a25474991dcd731715677d7 is gone (wxc-exec deprovision: not_provisioned)
NOTE  TypeScript: where the WSLc daemon that ran the lifecycle steps was started from — the folder of wxc-exec
PASS  C#: install or build the program — dotnet.exe
PASS  C#: leave a container behind for the program to find (wxc-exec provision) — wslc:7521d25168524a8ebdb98c5c11302b51, its ID in .\workspace\container-id.txt
PASS  C#: the program runs, and this host can run WSLc containers — exit 0, 18 steps
PASS  C#: the container that an earlier run left is deprovisioned first — wslc:7521d25168524a8ebdb98c5c11302b51 is gone (wxc-exec deprovision: not_provisioned)
PASS  C#: part 1: Linux tools run on a Windows folder without a network, and an image that is not in the store is refused — kernel: Linux 6.18.64.2-microsoft-standard-WSL2; policy_validation: WSLC image 'python:3.12-alpine' is not cached, and this sandbox's egress default is deny.
PASS  C#: part 2: a server in an otherwise isolated container answers on 127.0.0.1 through a port mapping — 200 "hello from wslc" after 5.3 s; the run ended 0.7 s later
PASS  C#: part 3: provision and start a container behind the built-in proxy; commands run as the image's user — wslc:39806ea3914546e59280723a531a652f, uid=100(curl_user)
PASS  C#: part 3: the proxy lets out only HTTPS to 1.1.1.1, and the host's 127.0.0.1 is reachable at host.wslc.internal — allowed: CONNECT 200, HTTP 301, curl exit 0; denied: CONNECT 403; the proxy is http://10.231.1.254:3128
PASS  C#: part 3: /tmp survives commands and a stop; a stopped or removed container refuses commands — not_started, then not_provisioned; wslc:39806ea3914546e59280723a531a652f is gone (wxc-exec deprovision: not_provisioned)
NOTE  C#: where the WSLc daemon that ran the lifecycle steps was started from — the folder of wxc-exec
PASS  Rust: install or build the program — l300-03-wslc.exe; copied wslcsdk.dll, wxc-wslc-daemon.exe, mxc-wslc-gateway.tar from the folder of wxc-exec
PASS  Rust: leave a container behind for the program to find (wxc-exec provision) — wslc:142e77e633604209a3a783917421a726, its ID in .\workspace\container-id.txt
PASS  Rust: the program runs, and this host can run WSLc containers — exit 0, 18 steps
PASS  Rust: the container that an earlier run left is deprovisioned first — wslc:142e77e633604209a3a783917421a726 is gone (wxc-exec deprovision: not_provisioned)
PASS  Rust: part 1: Linux tools run on a Windows folder without a network, and an image that is not in the store is refused — kernel: Linux 6.18.64.2-microsoft-standard-WSL2; policy_validation: WSLC image 'python:3.12-alpine' is not cached, and this sandbox's egress default is deny.
PASS  Rust: part 2: a server in an otherwise isolated container answers on 127.0.0.1 through a port mapping — 200 "hello from wslc" after 4.9 s; the run ended 0.7 s later
PASS  Rust: part 3: provision and start a container behind the built-in proxy; commands run as the image's user — wslc:e4ed0cc308b44a08bed61e8e72589a2b, uid=100(curl_user)
PASS  Rust: part 3: the proxy lets out only HTTPS to 1.1.1.1, and the host's 127.0.0.1 is reachable at host.wslc.internal — allowed: CONNECT 200, HTTP 301, curl exit 0; denied: CONNECT 403; the proxy is http://10.231.1.254:3128
PASS  Rust: part 3: /tmp survives commands and a stop; a stopped or removed container refuses commands — not_started, then not_provisioned; wslc:e4ed0cc308b44a08bed61e8e72589a2b is gone (wxc-exec deprovision: not_provisioned)
NOTE  Rust: where the WSLc daemon that ran the lifecycle steps was started from — the folder of wxc-exec
PASS  All programs print the same output from part 1 on, apart from timings, container IDs and folders — TypeScript, C#, Rust (line endings aside)

28 passed, 0 failed, 0 skipped, 3 noted
```

The leftover container that the script provisions with `wxc-exec` starts the daemon, so all three programs use the daemon from the folder of `wxc-exec`. On Linux, the script checks that each program stops with its message and exit code 1, and creates no workspace.

## When a step fails

| What you see | Why | What to do |
|---|---|---|
| Step 1 prints `no`, then `This host cannot run WSLc containers. See the prerequisites of this lab.` | MXC asks the WSLC SDK what is missing on this host ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L28-L32)), for example WSL older than 3.0.5. A Rust program built without the `wslc` feature reports `no` too | Check `wsl --version`, and run `wsl --update` ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L878)) |
| The program stops after step 1 with `policy_validation: WSLC image 'alpine:latest' is not cached, and this sandbox's egress default is deny.` | The image is not in the one-shot store | Run the command of the [prerequisites](#prerequisites) that fills the stores |
| The program stops after step 5 with `policy_validation: WSLC isolated provision refused: daemon image store slot 0 at '<folder>' is cold for image 'curlimages/curl:latest'.` | The image is not in the daemon's store slot. The message says "isolated" for any network, the built-in proxy included ([image.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/image.rs#L817-L828)) | Wait until the daemon has exited, then run the command of the prerequisites, with `--wslc-daemon-slots 1` |
| The program stops after step 5 with `backend_unavailable: failed to reach the WSLc daemon: spawn wslc daemon <folder>\wxc-wslc-daemon.exe: The system cannot find the file specified.` | `wxc-wslc-daemon.exe` is not next to the Rust program | Copy the three WSLc files, as in step 2 |
| `WSLc store unavailable: the image store at <folder> is already held by another live session` | Another process holds the store: a one-shot run that has not ended, or a daemon, which keeps its slot until it has been idle for 300 seconds ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L881)) | Don't run two copies of the lab at once, or fill the stores while a daemon runs. Wait for the other run to end, or for the daemon to exit |
| Step 9's first line shows `CONNECT 502` | The proxy could not connect to `1.1.1.1:443` ([proxy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wslc_gateway/src/proxy.rs#L112-L118)), for example without internet access. The verify script says that this step needs internet access | Check that Windows reaches `https://1.1.1.1/` |

The messages in the second and fourth rows were seen on the PC used for this guide, the second one for `python:3.12-alpine` in step 3. The others come from the source and the guide.

## Clean up

If a run stopped before it deprovisioned its container, the container's ID is still in `workspace\container-id.txt`. Remove that container before you remove the workspaces, because the ID is the only way to reach it. Run the program again, which deprovisions that container first, or deprovision it yourself, in the folder of that language:

```powershell
wxc-exec.exe ..\configs\leftover.deprovision.json --operation deprovision --container-id (Get-Content workspace\container-id.txt)
Remove-Item workspace\container-id.txt
```

Then remove the workspaces, the installed packages and the build output. In the lab's folder:

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, dotnet\workspace, rust\workspace, node\node_modules, dotnet\bin, dotnet\obj, rust\target
```

The daemon exits by itself once it has held no container and served no request for 300 seconds. It checks every 15 seconds, so it exits 300 to 315 seconds after the last request, plus the time it takes to shut down, and removes `%TEMP%\mxc-wslc\state-aware\daemon.json` as it exits. A container that you leave provisioned keeps it running ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/wslc_daemon/main.rs#L19-L21), [idle check](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/wslc_daemon/main.rs#L208-L217)). To see whether a daemon runs:

```powershell
Get-Process wxc-wslc-daemon -ErrorAction SilentlyContinue
```

MXC records the proxy's containers and networks in `%LOCALAPPDATA%\Microsoft\MXC\wslc\stores` and removes the records with them ([WSLc guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L657-L687)). After the runs for this guide, no record and no `mxc-wslc-gw-*` file in `%TEMP%` was left.

The images stay in the stores, so later runs need no pull. On the PC used for this guide, the two `storage.vhdx` files, in `%TEMP%\mxc-wslc-sessions` and in `%LOCALAPPDATA%\mxc\wslc-store-slots\slot-0`, were 203 MB and 145 MB right after the verification run, and 231 MB and 168 MB after a few more runs. The lifecycle guide says to reclaim the disk of the slots by deleting `%LOCALAPPDATA%\mxc\wslc-store-slots` while no daemon is running ([wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L525-L526)). It does not say how to empty `%TEMP%\mxc-wslc-sessions`. Neither was tried for this guide; if you delete a store, fill it again before you run the lab.

## What you learned

- A WSLc container is a Linux container from an image, in the WSL VM. The image decides the user: root in `alpine`, `curl_user` in `curlimages/curl`.
- With outgoing traffic denied, a container can use only images that are already in its store. One-shot runs and lifecycles use different stores, so fill both before you run.
- The policy chooses the network: none when everything is denied, the session's network when everything is allowed, and the built-in proxy for anything in between, including a port mapping on an all-deny container.
- The built-in proxy lets out TCP by IPv4 address and port, and refuses the rest with 403. A client that ignores the proxy variables has no route out. The proxy checks a name by its addresses.
- A port mapping listens only on Windows `127.0.0.1`. `host.wslc.internal` reaches the host's `127.0.0.1` when the policy allows host loopback.
- A lifecycle runs through a per-user daemon, which starts from the folder of the MXC native module, serves every client, and exits once it has held no container and served no request for 300 seconds. A Rust program needs the daemon and the proxy's image next to it.
- Save the container ID as soon as provision returns, deprovision in a `finally` block, and remove a container that a crashed run left before you create a new one.

## Next lab

- [L300-04](../L300-04-linux-backends/README.md): Linux backends, Bubblewrap and LXC.
- [L400-01](../L400-01-agent-tool-sandbox/README.md): run an AI agent's shell commands in MXC.
- [L400-02](../L400-02-mcp-server-sandbox/README.md): run a local MCP server in a container.

## Verification record

| Item | Value |
|---|---|
| Date | 2026-12-24 |
| Windows | Windows 11 Enterprise 26H2, build 26300.10191, x64. WSL 3.1.0.0, kernel 6.18.64.2-1. Node.js 24.24.0. .NET SDK 10.0.405; the program ran on .NET 10.0.16, because its `RollForward` is `Major`. `wxc-exec` v1.3.0 x64 from the release, with `wslcsdk.dll`, `wxc-wslc-daemon.exe` and `mxc-wslc-gateway.tar` next to it |
| Images | `alpine:latest` and `curlimages/curl:latest` in both stores, put there with the command of the prerequisites, which took 37.5 seconds. `python:3.12-alpine` in neither |
| Rust on Windows | Built on GitHub Actions (`windows-latest`, image `windows-2025-vs2026` version 20261213.340.1, Rust 1.100.1, `x86_64-pc-windows-msvc`) and run on the PC above with `verify.mjs --rust-exe`. Not built on that PC. The build put `wslcsdk.dll` and `mxc-wslc-gateway.tar` in `target\debug\build`, with the same SHA-256 as those in the release zip, and built no `wxc-wslc-daemon.exe`. The verify script copied the three files from the folder of `wxc-exec` |
| Linux | Ubuntu 24.04.1 on WSL2, kernel 6.18.64.2-microsoft-standard-WSL2. Node.js 24.13.1, .NET SDK 10.0.107, Rust 1.100.1 |
| SDKs | `@microsoft/mxc-sdk` 1.3.0, `Microsoft.Mxc.Sdk` 1.3.0, `mxc-sdk` 1.3.0 |
| Verify script | Windows: 28 passed and 3 noted, in 117 seconds for the three languages. The CPU load (`\Processor(_Total)\% Processor Time`, every 5 seconds) was 14–53% during the run. Linux: 6 passed, in 65 seconds |
| Changed programs and records | The script was checked against changed records of real runs, without running containers. Each of 18 changes on Windows and 5 on Linux was caught by the check meant for it, for the expected reason. Two of the Windows records came from real faulty runs: the C# program with the default settings of `HttpClient`, whose container ended 15.6 seconds after the answer, and the Rust program without `wxc-wslc-daemon.exe`. One change on each system that should pass (other timings, container IDs and proxy address; a message that ends with CRLF) passed |
| Timings | Steps 2, 3 and 4, the answer in step 4, then provision, start, stop, start again and deprovision, in seconds. TypeScript: 6.9, 5.0, 7.7, 6.2, 0.6, 0.2, 10.1, 0.2, 0.4. C#: 5.5, 4.5, 6.0, 5.3, 0.7, 0.3, 10.1, 0.2, 0.4. Rust: 5.4, 4.1, 5.6, 4.9, 0.5, 0.2, 10.1, 0.2, 0.4. A daemon was already running; when the daemon had to start first, provision took 2 to 9 seconds |
| The daemon | Started from the folders in step 3, for each of the four clients. In the verify run, the leftover container that `wxc-exec` provisioned started it, and all three programs used that daemon. After step 4 of this lab, it exited by itself between 314 and 321 seconds after the step ended, and removed `daemon.json` |
| Where | On the PC used for this guide and in WSL2 on it. Not in CI |
| Not verified | Bridged networking and a custom proxy; port mappings in a container lifecycle; a store without the proxy's image, where MXC imports `mxc-wslc-gateway.tar`; deleting the stores; step 9 without internet access; a host where WSLc is not available, and a Rust build without the `wslc` feature; Windows on ARM64, and Windows builds other than 26300; more than one daemon slot |
