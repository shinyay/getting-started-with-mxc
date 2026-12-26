# Experimental backends

English | [日本語](../../ja/architecture/09-experimental-backends.md)

> **Level:** L300–L400 · **Reading time:** about 20 minutes · **Based on:** MXC v1.3.0

MXC v1.3.0 documents five backends outside the production set: MicroVM (NVX), Windows Sandbox, Hyperlight, Windows 365 for Agents and Nanvix, the last now only a name for an earlier runtime. This page explains what "experimental" means in the code, then describes each backend: what it is, what the host needs, how to build or install it, which policy it accepts, which entry points reach it, and its known limits. It ends with a comparison and with what we saw when we ran them on one Windows PC. It is for readers who want to try these backends or read their code. The general mechanism is in [Core concepts](../02-core-concepts.md#experimental-backends-and-authorization), [Overview and layers](01-overview-and-layers.md) and [Contracts and schemas](02-contracts-and-schemas.md). Nothing on this page is a production dependency: the API reference says development-contract fields and experimental backends are "for development and testing" ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/README.md?plain=1#L18-L25)).

## What "experimental" means in v1.3.0

Four checks have to line up before an experimental backend runs.

1. **Registry classification.** The engine's backend registry marks each backend as production or experimental, independently of contract publication, build features and host availability ([backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L4-L8)). MicroVM, Hyperlight, Windows Sandbox and Windows 365 for Agents are experimental ([backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L58-L94)).
2. **The development contract.** Their settings live in `1.1.0-alpha`, not in the stable `1.0.0` ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L475-L494)).
3. **Explicit authorization.** The caller opts in with the executor's `--experimental` flag or the separate experimental option of the V1.Dev JSON APIs ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/README.md?plain=1#L18-L22)). On Windows the executor is `wxc-exec` ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L58-L60)). On Linux it is `lxc-exec` ([linux_executor_arguments.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L38-L40), [linux_executor_arguments.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L117)), and of the experimental backends, the Linux engine has runners for Hyperlight and Windows 365 for Agents only ([run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L290-L318), [hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L40-L42)). On macOS it is `mxc-exec-mac` ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/mxc_darwin/src/main.rs#L48-L50)), and of the experimental backends, the macOS engine has a runner for Windows 365 for Agents only ([run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L327-L345)). On every OS, the engine checks the opt-in before it picks the host's backend ([run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L63-L67)). Contract version and authorization are separate, and the flag is ignored for production backends ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L573-L582)).
4. **The engine check before any work.** `require_experimental_optin` returns `backend_unavailable` when the backend is experimental and the caller has not opted in. Both one-shot resolution and lifecycle dispatch call it, so every entry point reports the same error ([experimental.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/experimental.rs#L4-L33)).

The typed V1 APIs never authorize. Their create-and-run and lifecycle operations always pass the native `experimental` argument as off, so a request for an experimental backend fails with `backend_unavailable` ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L584-L588)). The same page lists only MicroVM, Hyperlight and Windows Sandbox as authorized by the flag ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L575)); the registry and the Windows 365 page show that Windows 365 for Agents needs it too ([w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L23-L25)).

<!-- figure:A09 -->
![Figure A09: Only two kinds of entry point can authorize an experimental backend](../../../assets/figures/en/experimental-opt-in.svg)

<details>
<summary>Description of Figure A09</summary>

The two kinds of entry point that can authorize an experimental backend, as a table with entry points in rows and backends in columns. A mark says whether a request passes the engine's opt-in check. The columns are the production ProcessContainer (like every production backend) and the experimental MicroVM (NVX), Hyperlight, Windows Sandbox and W365 for Agents; the subhead of W365 for Agents, "Approved tenants", means it works only in approved tenants. The rows come in three groups: the executor (wxc-exec on Windows), the V1.Dev JSON APIs and the typed V1 APIs. In the wxc-exec row without --experimental, only ProcessContainer passes, and the four experimental backends get backend\_unavailable. In the row with --experimental, all five pass. The V1.Dev JSON APIs behave the same way: without the experimental option the four experimental backends get backend\_unavailable, and with it all five pass. In the typed V1 APIs row (every operation, create-and-run and lifecycle alike), only ProcessContainer passes, and the four experimental backends get backend\_unavailable. Three notes are on the right. Note 1 frames MicroVM and Hyperlight in the two wxc-exec rows and gives this PC's results: without --experimental they got backend\_unavailable, and with it both ran with exit code 0 (2026-12-22). Note 2 frames Windows Sandbox with --experimental: it passed the check, but the feature is off on this PC, so the host check returned backend\_unavailable with exit code -1 (2026-12-22). Note 3 is a red frame around the four experimental columns of the typed V1 row: the typed V1 APIs always pass experimental as off, so they never authorize. The V1.Dev and typed V1 rows come from the v1.3.0 documents and code; this page did not run them. The highlighted band at the bottom says that four checks line up: the registry marks the backend experimental, its settings are in the 1.1.0-alpha contract, the caller opts in, and the engine checks before any work.

</details>
<!-- /figure:A09 -->

## MicroVM (NVX)

**What it is.** The `microvm` backend runs a command in a Linux guest on a Windows x64 host, using the signed NVX agent bundle ([nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L5-L8)). Windows ARM64 and Linux hosts have no active execution path ([nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L10-L12)).

**Host.** Windows Hypervisor Platform, hardware virtualization and a running hypervisor; the page says to enable the `HypervisorPlatform` optional feature and restart ([nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L21-L24)). See [Observed on this PC](#observed-on-this-pc) for what happened when it was disabled.

**Build and install.** Build with `build.bat --with-microvm` ([build.bat](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L21)), which turns on the Cargo feature `microvm` ([Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L51)). The `aci_edge_sandboxes` crate stages a signed bundle, which must be distributed complete beside the executor ([nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L35-L41)). Release ZIPs include it; Node and .NET callers install `@microsoft/mxc-sdk-nvx-runtime-win32-x64` or `Microsoft.Mxc.Sdk.Nvx.Runtime` ([nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L43-L48)). Signatures are checked at build time, not again at run time ([nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L50-L63)).

**Request.** Every creation request needs a registry image in `microvm.image`, with a registry host such as `mcr.microsoft.com`; commands run in the guest's POSIX shell ([nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L106-L120)). This is the request we ran:

```json
{
  "version": "1.1.0-alpha",
  "containment": "microvm",
  "process": {
    "commandLine": "uname -a",
    "timeout": 120000
  },
  "microvm": {
    "image": "mcr.microsoft.com/azurelinux/base/core:3.0"
  }
}
```

**Policy, entry points and lifecycle** ([nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L140-L160)):

- Filesystem and network policy (including CIDR, protocol and port rules) and the runtime proxy are mapped to the agent when the runtime declares the matching capability; a `ui` section, writable stdin and PTY are rejected.
- Rust `v1::dev::run_json` and `spawn_json`, the C ABI, Node and .NET JSON entry points, and the executor; typed V1 requests do not expose MicroVM.
- Lifecycle (provision, start, exec, stop, deprovision) is supported; policy is fixed at provision, and agent state lives in `%LOCALAPPDATA%\Microsoft\MXC\nvx` ([nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L100-L104)).
- The workload timeout is at most one hour, and captured output at most 64 MiB.

## Windows Sandbox

**What it is.** VM-level isolation using Windows Sandbox: create-and-run starts a fresh disposable VM per call, and lifecycle operations share one VM through a detached host daemon ([windows-sandbox.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L7-L18)). The guest runs `process.commandLine` through `cmd.exe /C` ([windows-sandbox.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L114)).

**Host.** A Windows edition that supports Windows Sandbox, the optional feature enabled (a reboot is needed), and hardware virtualization ([windows-sandbox.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L190-L199)). It needs no Cargo feature of its own; `wxc-exec` has features only for MicroVM, WSLC, Hyperlight and IsolationSession ([Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/Cargo.toml#L31-L39)).

**Policy** ([windows-sandbox.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L149-L171)):

- Read-only and read-write paths map existing directories at the same path; denied paths are accepted only outside those shares.
- Any `network.egress` or `network.ingress` section is rejected, even an empty one; the guest firewall blocks external networking. A proxy is rejected.
- Lifecycle accepts filesystem policy only at provision.

**Security model and limits.** The guest is a separate Windows instance, guest connections present a random per-launch nonce, and same-user processes remain inside the trust boundary ([windows-sandbox.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L173-L188)). Only one VM per logon session, every create-and-run call pays the VM boot, directories only, block-only networking, and no idle timeout for lifecycle containers ([windows-sandbox.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L201-L209)).

## Hyperlight

**What it is.** Hyperlight runs source code for a guest runtime inside a micro-VM that boots a Unikraft unikernel, in the executor's own process, with KVM on Linux and WHP on Windows ([hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L5-L8), [hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L140-L146)). `process.commandLine` is source code, not a command line, and the runtime is `agent` (CPython with data libraries), `python`, `python-shell`, `node`, `bash` or `dotnet-jit` ([hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L44-L70)).

**Host, build and install.** x86_64 with `/dev/kvm` or WHP, a build with `--with-hyperlight`, and OpenSSL on Linux ([hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L10-L19)). The flag turns on the Cargo feature `hyperlight` ([build.bat](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L24), [Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L52-L57)). Runtimes are installed once per machine with `--setup-hyperlight` ([hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L21-L27)). The probe reports `hyperlightAvailable` ([platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L288)).

**Policy and runs** ([hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L122-L133)):

- Read-write and read-only directories appear in the guest at `/host/<basename>`; denied paths are checked at preflight.
- `network` is rejected: the guest runs without networking. Wiring the egress model onto the backend's host-proxied sockets "is the next step".
- `workingDirectory` is rejected.
- Each run restores a warm snapshot, and the guest's stdout goes straight to the process's stdout, so `ScriptResponse.standard_out` stays empty ([hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L110-L120)). The page describes create-and-run requests only.

This is the request we ran:

```json
{
  "version": "1.1.0-alpha",
  "containment": "hyperlight",
  "process": {
    "commandLine": "import sys, platform; print('hello from hyperlight', sys.version.split()[0], platform.system())",
    "timeout": 60000
  },
  "hyperlight": {
    "runtime": "python"
  }
}
```

## Windows 365 for Agents

**What it is.** The `w365_agents` backend runs commands on a remote Windows Cloud PC. The integration is in development and available only in an approved tenant; MXC does not set up tenant access, pools or credentials ([w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L5-L9)). The [Windows 365 for Agents overview](https://learn.microsoft.com/en-us/windows-365/agents/introduction-windows-365-for-agents) describes the service.

**Lifecycle only.** There is no create-and-run. `provision` checks out a Cloud PC, `start` waits for readiness, `exec` runs commands, and `stop` or `deprovision` releases it ([w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L11-L16)). The Rust, .NET and Node V1.Dev JSON APIs work on Windows, Linux and macOS; `wxc-exec` exposes the lifecycle commands on Windows only. Typed APIs, PTY and placement sessions are unavailable, and local probes do not check availability ([w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L18-L25)).

**What MXC can and cannot enforce.** Local filesystem, network, UI, clipboard and proxy policies are rejected before any service work, because MXC cannot enforce them on the Cloud PC ([w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L44-L46)). Kill reports `remote_termination_unsupported`; neither kill nor disposal releases the reservation ([w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L276-L278)). Tokens come from the caller's environment (`W365A_GRAPH_TOKEN`, `W365A_CP_TOKEN`, `W365A_DP_TOKEN`) ([w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L50-L55)).

**Pool discovery and routing (v1.3.0).** Without a `poolId`, provision lists the caller's assigned pools from Microsoft Graph (`/beta/me/cloudPcPools`), reads `poolUrl` from each pool resource and checks out only from pools whose `availableSessionsCount` is above zero ([w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L83-L104)). MXC then saves nonsecret `connection.json` routing records per pool and session ([w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L158-L167)) and returns `w365:{poolId}:{sessionId}` as the `sandboxId` ([w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L282-L284)). Both arrived in the [v1.3.0 release](https://github.com/microsoft/mxc/releases/tag/v1.3.0). The designs behind the backend still say "Proposed": [design 1615](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1615-w365a-backend/README.md?plain=1#L5-L11) has design approval pending, and [design 1821](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1821-w365-discovery-routing/README.md?plain=1#L5-L8) says "Implementation PRs: Not started" although v1.3.0 shipped discovery and routing.

**Other limits.** A 120-second deadline covers pool selection, `start` waits up to 120 seconds, `process.timeout` is at most 600,000 ms, and HTTP proxies are not supported ([w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L71), [w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L233), [w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L249), [w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L224)). We did not run this backend.

## Nanvix

In v1.3.0, Nanvix is not a separate backend. The upstream page says the current `microvm` implementation uses the signed NVX runtime on Windows x64, and the previous Nanvix runtime, its Linux execution path and its filesystem copy-back workflow "are not available in this phase" ([nanvix.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nanvix/nanvix.md?plain=1#L3-L8)). Read the MicroVM section above for what `microvm` does in v1.3.0.

## Comparison

| | MicroVM (NVX) | Windows Sandbox | Hyperlight | Windows 365 for Agents | Nanvix |
|---|---|---|---|---|---|
| Boundary | Linux guest VM | Disposable Windows VM | Unikernel micro-VM in the executor's process | Remote Cloud PC | — (name now served by NVX) |
| Host OS | Windows x64 | Windows | Windows x64, Linux x86_64 | Windows, Linux, macOS (caller) | — |
| Run modes | Create-and-run, lifecycle | Create-and-run, lifecycle | Create-and-run | Lifecycle only | — |
| Network | Rules if the runtime declares them; proxy | Blocked; any network policy rejected | None; policy rejected | Local policy rejected | — |
| Filesystem | Read-only, read-write, denied | Directory shares at the same path | `/host/<basename>` mounts | Local policy rejected | — |
| Status | Experimental | Experimental | Experimental | Experimental, approved tenants | Previous runtime unavailable |

Sources: the sections above. For lifecycle support across all backends, see [Lifecycle and I/O](10-lifecycle-and-io.md).

## Stated future work

These are statements in the v1.3.0 documents, not commitments.

- NVX: Windows ARM64 and Linux host support is "future work" ([nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L10-L12)).
- Hyperlight: wiring the egress model onto the host-proxied sockets "is the next step" ([hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L132)).
- Windows 365 for Agents: "Work is underway to make it widely available" ([w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L5-L6)).

## Observed on this PC

We ran `wxc-exec.exe` v1.3.0 (x64) on Windows 11 Enterprise 26H2 (build 26300.10191) on 2026-12-22. The state of the optional features, read without changing them:

```text
Name                          InstallState
----                          ------------
VirtualMachinePlatform                   1
HypervisorPlatform                       2
Microsoft-Hyper-V-All                    1
Containers-DisposableClientVM            2
```

`1` is enabled and `2` is disabled. `wxc-exec.exe --probe` reported `"hyperlightAvailable": true`; the probe has no MicroVM field.

**Without `--experimental`**, both requests stopped at the engine check:

```text
{"error":{"code":"backend_unavailable","message":"the 'microvm' backend is experimental; enable experimental features to use it"}}
{"error":{"code":"backend_unavailable","message":"the 'hyperlight' backend is experimental; enable experimental features to use it"}}
```

**With `--experimental`**, MicroVM printed the guest kernel (exit 0, 6.6 s) and Hyperlight printed the guest's Python version (exit 0, 1.9 s):

```text
Linux nvx-sandbox 6.18.38 #1 SMP PREEMPT_DYNAMIC Fri Nov  6 20:10:54 UTC 2026 x86_64 x86_64 x86_64 GNU/Linux
hello from hyperlight 3.12.15 Unikraft
```

**Windows Sandbox** with `--experimental` failed at the host check, because the feature is disabled (exit -1):

```text
{"error":{"code":"backend_unavailable","extended_error":"WindowsSandbox.exe not found; enable the Windows Sandbox optional feature","message":"Windows Sandbox is not available on this host. Enable the 'Containers-DisposableClientVM' optional feature and reboot."}}
```

The request was the upstream example with a `cmd /c echo` command:

```json
{
  "version": "1.1.0-alpha",
  "containment": "windows_sandbox",
  "process": {
    "commandLine": "cmd /c echo hello from wsb",
    "timeout": 120000
  }
}
```

What these runs add to the documents:

1. **`HypervisorPlatform` was disabled, yet MicroVM and Hyperlight ran.** WHP was still used: the log of the NVX template capture (written 2026-12-21) records `openvmm --hypervisor whp` and a configured WHP partition. On this host, with Hyper-V enabled, the documented step of enabling the feature and restarting the host was not needed. This does not show that WHP is unnecessary ([nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L21-L24), [hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L17)).
2. **The NuGet runtime error.** The [v1.3.0 release notes](https://github.com/microsoft/mxc/releases/tag/v1.3.0) mention MSB3030 as a known limitation of the NVX runtime package. In our tests the error was MSB3021, caused by a path over 260 characters. On 2026-12-21, a short project folder fixed it. On 2026-12-25, the same error appeared 30 times in the folder of [L400-08](../../../workshops/L400-08-microvm-hyperlight/README.md#when-a-step-fails), so that lab's `Directory.Build.props` moves the build output to a short folder in the temp folder.
3. **SDK listing of Hyperlight.** On 2026-12-21, Node listed `hyperlight` among the available methods (it adds it when the probe reports `hyperlightAvailable`, [platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L288)), but a streaming `runJson` request for it returned `unsupported_containment`; .NET did not list it among the methods and exposes only the `HyperlightAvailable` fact ([PlatformDiscovery.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/PlatformDiscovery.cs#L168)). This page did not run SDKs on 2026-12-22. [L400-08](../../../workshops/L400-08-microvm-hyperlight/README.md#step-8-the-same-through-the-sdks) did on 2026-12-25 and 2026-12-26: through the development JSON API, a Hyperlight request gets `unsupported_containment` in TypeScript, C# and Rust, also when the Rust program is built with the feature `hyperlight` of `mxc-sdk` ([dispatch.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/dispatch.rs#L80-L97)). It did not check the lists of methods.
4. **README mark.** The README's backend table lists `hyperlight` for Linux without the experimental mark it has on Windows ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L55-L59)), while the registry marks Hyperlight experimental on both ([backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L63-L67)).
5. **Lifecycle list.** The schema says the backends supporting lifecycle "today" are `isolation_session`, `windows_sandbox` and `wslc` ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L791-L793)), but MicroVM and Windows 365 for Agents also support lifecycle operations.

The hands-on parts are two labs: [L400-07](../../../workshops/L400-07-windows-sandbox/README.md) (Windows Sandbox, on a PC where the feature is enabled) and [L400-08](../../../workshops/L400-08-microvm-hyperlight/README.md) (MicroVM, with a short Hyperlight section, on Windows x64 with a running hypervisor).

## What was verified

| What | Environment | Result |
|---|---|---|
| Optional feature state | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | `HypervisorPlatform` and `Containers-DisposableClientVM` disabled; Hyper-V enabled |
| `wxc-exec --probe` | Same | `hyperlightAvailable: true` |
| MicroVM and Hyperlight without `--experimental` | Same | `backend_unavailable`, exit -1 |
| MicroVM and Hyperlight with `--experimental` | Same | Ran, exit 0 |
| Windows Sandbox with `--experimental` | Same | `backend_unavailable` (feature disabled), exit -1 |
| Windows 365 for Agents, Nanvix, SDK entry points | None | Not run; from the v1.3.0 documents and code |

## Summary

| Topic | Remember |
|---|---|
| Authorization | Registry marks the backend; the caller opts in; the engine checks first; typed V1 never authorizes |
| MicroVM | Linux guest via signed NVX bundle; Windows x64; JSON only; lifecycle supported |
| Windows Sandbox | Disposable Windows VM; no network policy; needs the optional feature |
| Hyperlight | In-process unikernel; source for a runtime; no network; create-and-run |
| Windows 365 for Agents | Approved tenants; lifecycle only; remote Cloud PC; local policy rejected |
| Nanvix | The previous runtime is unavailable; `microvm` uses NVX |

## Next steps

- [Overview and layers](01-overview-and-layers.md) for the backend registry
- [Contracts and schemas](02-contracts-and-schemas.md) for the development contract
- [Lifecycle and I/O](10-lifecycle-and-io.md)
- [macOS backend](08-macos-backend.md)
