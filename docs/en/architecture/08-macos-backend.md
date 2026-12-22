# macOS backend

English | [日本語](../../ja/architecture/08-macos-backend.md)

> **Level:** L300–L400 · **Reading time:** about 15 minutes · **Based on:** MXC v1.3.0

This page explains how the Seatbelt backend contains a workload on macOS: how a run starts, what the generated sandbox profile contains and in which order, which settings change it, how processes are cleaned up, and how Learning Mode works on Seatbelt. It is for readers who write policies for macOS or read the backend's code. Read [Core concepts](../02-core-concepts.md#deny-by-default-and-what-the-backend-provides) first, and the [policy model](03-policy-model.md) for the fields that every backend shares. **This guide has no macOS hands-on labs, and nothing on this page was run on a Mac.** Everything here comes from the upstream documentation and code of MXC v1.3.0.

## At a glance

| Item | Seatbelt |
|---|---|
| Executor | `mxc-exec-mac` ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L12)) |
| `containment` value | `"seatbelt"`, contract `1.0.0` or later ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L13-L14)) |
| Host | macOS 15 (Sequoia) or later; no root, no daemon, no install ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L15)) |
| Boundary | The process tree; no named container and no lifecycle operations ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L16)) |
| Enforced by | The macOS kernel, through a generated profile ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L17)) |
| Status | Production; not in the experimental set ([experimental.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/experimental.rs#L40-L55)) |

## How a run works

MXC translates the JSON policy into a Seatbelt profile and applies it with `sandbox_init()` between `fork()` and `exec()`. The profile is passed as a string, so no temporary file is written ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L19-L23)).

```mermaid
sequenceDiagram
    participant Host as mxc-exec-mac or SDK
    participant PB as profile_builder.rs
    participant Child as Child process
    Host->>PB: ExecutionRequest (policy)
    PB-->>Host: profile string (TinyScheme)
    Host->>Child: fork()
    Child->>Child: sandbox_init(profile) in pre_exec
    Child->>Child: exec /bin/sh -c <command>
    Note over Child: The profile applies to the whole process tree
```

1. `profile_builder.rs` turns the request into a TinyScheme profile string for `sandbox_init()` (or `sandbox-exec -p`) ([profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L4-L5)).
2. The runner forks. In `Command::pre_exec`, the child calls `sandbox_init()` with a C string that was allocated before the fork, then execs `/bin/sh -c <script>` ([seatbelt_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/seatbelt_runner.rs#L1070-L1080), [seatbelt_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/seatbelt_runner.rs#L239)).
3. The child keeps the parent's Mach bootstrap namespace. That is what lets command-line tools and GUI apps reach the system services they need ([seatbelt_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/seatbelt_runner.rs#L4-L14)).

Two details matter when you read this code. `sandbox_init` is marked deprecated in the macOS headers since 10.8 but still ships, so MXC looks it up with `dlsym` before it relies on it ([seatbelt_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/seatbelt_runner.rs#L109-L117)). And `sandbox_init` is not formally async-signal-safe, although it is called between `fork()` and `exec()`; the code notes that Chromium and other macOS sandboxes use the same pattern ([seatbelt_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/seatbelt_runner.rs#L983-L993)).

The executor `mxc-exec-mac` mirrors the command line of `lxc-exec`, and on any other platform it prints an error and exits 1 ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/mxc_darwin/src/main.rs#L4-L10)). Its options are a config path, `--config`, `--config-base64`, `--debug`, `--experimental`, `--dry-run`, `--log-file` and `--audit` ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/mxc_darwin/src/main.rs#L29-L65)).

## The generated profile

### Shape and order

The profile denies by default, adds the baseline and the policy's allows, and ends with the policy's denies. Seatbelt is last-match-wins within an operation, so the trailing denies win over earlier allows ([profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L10-L26)):

```text
(version 1)
(deny default)
;; baseline allow rules required for any process to start ...
;; policy-derived allow rules (filesystem readonly/readwrite, network) ...
;; policy-derived deny rules (deniedPaths) ...
```

The builder writes the sections in this order ([profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L158-L218)):

1. The baseline, the read-only system paths, the developer directory and the terminal.
2. Filesystem allows, then the folder grants of settings such as `keychainAccess` and `guiAccess`, then the policy entries inside those folders again.
3. Network, nested PTY, UI and the custom lists' allows.
4. The denies of settings (Keychain, UI, nested PTY, custom lists).
5. `deniedPaths`, last, so they win on conflict.

<!-- figure:A08 -->
![Figure A08: Seatbelt applies the last matching rule, so MXC writes deniedPaths last](../../../assets/figures/en/seatbelt-profile-order.svg)

<details>
<summary>Description of Figure A08</summary>

The order in which MXC writes a Seatbelt profile, as five layers from top to bottom; arrows between the layer names show the order. The first layer denies by default: the profile opens with (version 1) and (deny default), so anything not allowed is denied; in captureDenials allow mode, (allow default (with report) …) takes the place of (deny default). Next is the baseline, which is always present and allows what any process needs: fork and exec, sysctl reads, five Mach services, reads of /System and other system locations, and four devices. The third layer holds the policy allows, including those that settings add: files, network, nested PTY, UI and the custom lists. Files come first: the policy paths, the folders that settings such as keychainAccess open, then the policy entries inside those folders. The fourth layer holds the setting denies: Keychain, UI, nested PTY and the custom lists. The last layer holds the deniedPaths denies; because the last matching rule wins within an operation, they beat every earlier allow. A dashed frame on the right is profileOverride, a last resort: when set, its text replaces every generated layer, and filesystem, network and ui are ignored for the profile. MXC still appends its two cleanup rules and rejects overrides that use the com.microsoft.mxc.run. prefix; the override cannot be combined with captureDenials or the custom lists, and the profile that --debug prints is a starting point. The figure is drawn from the v1.3.0 documents and code; this guide did not run it on a Mac.

</details>
<!-- /figure:A08 -->

### The always-on baseline

Every profile allows process fork and exec, signals within the same sandbox, `sysctl` reads, unfiltered metadata reads, and lookups of five system Mach services ([profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L266-L284)). It also allows reading system locations and reading and writing four devices ([profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L286-L316)):

| Access | Paths |
|---|---|
| Read only | `/bin`, `/sbin`, `/usr/bin`, `/usr/sbin`, `/usr/lib`, `/usr/libexec`, `/usr/share`, `/System`, `/Library`, `/private/etc`, `/private/var/db/timezone`, `/private/var/db/dyld`, `/private/var/select`, the active developer directory |
| Read and write | `/dev/null`, `/dev/zero`, `/dev/random`, `/dev/urandom` |
| Read data only | `/` itself, so the loader can resolve paths |

The developer directory comes from the `xcode-select` link, and only when root owns the link and every directory above it; `DEVELOPER_DIR` is ignored ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L187-L194)). Paths protected by System Integrity Protection stay unwritable whatever the policy says ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L196-L197)). [Core concepts](../02-core-concepts.md#deny-by-default-and-what-the-backend-provides) summarizes this baseline; the rest of this section goes further.

### Filesystem rules

| Field | Generated rule |
|---|---|
| `readonlyPaths` | Allow `file-read*`, plus a paired deny of `file-write*`, `network-bind` and `network-outbound` for every entry |
| `readwritePaths` | Allow `file-read*`, `file-write*`, `network-bind` and `network-outbound` (UNIX sockets) |
| `deniedPaths` | Deny `file-read*`, `file-read-metadata`, `file-write*`, `network-bind` and `network-outbound`, emitted last |

([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L89-L95))

Two details explain the deny rule. It names `network-outbound` so the sandbox cannot `connect()` to a UNIX socket inside a denied folder, such as a Docker or ssh-agent socket, through a broader allow. It names `file-read-metadata` because the baseline grants metadata reads unfiltered, and without it a denied path would still answer `stat()` with its real size and timestamps ([profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L421-L443)). Allows are emitted from shallow to deep, so the deepest rule wins at a path, and `deniedPaths` outranks all of them ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L102-L113)).

### Network

Seatbelt is an on/off switch for outbound traffic plus a loopback exception. Its `(remote ...)` filter accepts only `*` and `localhost`, so it cannot filter by host name, IP address, CIDR, port or protocol, and non-empty `egress.allow` or `egress.deny` lists are rejected ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L84-L87), [seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L217-L223)). The backend declares egress default, ingress default, host loopback and runtime proxy, and not per-rule egress ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L199-L204)).

- Omitting `network` denies all IP networking ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L212-L215)).
- `ingress.hostLoopback` defaults to `"deny"`, so `egress.default: "allow"` alone reaches the internet but not `localhost` ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L225-L245)).
- `localhost` means every address of this machine, including LAN addresses; a literal `127.0.0.1` is a profile syntax error ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L258-L265)).
- Inbound access is all or nothing: `hostLoopback: "allow"` with `ingress.default: "deny"` is rejected, and a workload that binds `0.0.0.0` is reachable from the LAN ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L267-L292)).

A proxy (`runtimeConfig.networkProxy`) is accepted only with a denied egress default. As long as `ingress.hostLoopback` stays `"deny"`, the kernel then limits outbound traffic to the proxy's port; with `"allow"`, outbound traffic reaches every port on this host. Whether a client uses the proxy is cooperative: MXC sets `HTTP_PROXY`, `HTTPS_PROXY` and `ALL_PROXY`, and macOS has no per-process proxy policy like WinHTTP ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L297-L338)). Destination rules belong on the proxy, not in the request ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L340-L344)).

### UI, settings and custom lists

The `ui` policy denies the WindowServer and Launch Services lookups (`ui.disable`), the pasteboard (`ui.clipboard`) and `IOHIDLibUserClient` (`ui.injection`) by default ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L351-L357)). Seatbelt's own settings sit under a top-level `seatbelt` key ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L359-L374)):

| Setting | Contract | What it does |
|---|---|---|
| `nestedPty` | `1.0.0` | Default `true`; lets the workload allocate its own PTYs |
| `keychainAccess` | `1.0.0` | Default `false`; opens the Keychain services |
| `profileOverride` | `1.0.0` | Replaces the generated profile; last resort |
| `extraMachLookups` | `1.0.0` | Deprecated in `1.1.0-alpha`; use `customMachLookups.allow` |
| `guiAccess` | `1.0.0` | Deprecated in `1.1.0-alpha`; allows every Mach lookup and registration, IOKit client and shared-memory region, and needs UI enabled |
| `customMachLookups`, `customMachRegisters`, `customIoKits`, `customPosixShm` | `1.1.0-alpha` | Grant only the named Mach services, IOKit classes and POSIX shared-memory regions |
| `captureDenials` | `1.1.0-alpha` | Learning Mode (see below) |

The typed V1 `SeatbeltConfig` has only the five `1.0.0` settings ([seatbelt.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/configs/seatbelt.rs#L6-L34)). The custom lists shipped in [v1.2.0](https://github.com/microsoft/mxc/releases/tag/v1.2.0) in the development contract, which also deprecated `guiAccess` and `extraMachLookups`. Each list has `default`, `allow` and `deny`; `deny` wins over `allow`, `default: "allow"` and MXC's own grants, and an entry ending in `*` is a prefix ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L585-L589)). `customPosixShm` uses four access lists instead (`read`, `readWrite`, `create`, `own`) ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L596-L611)). MXC rejects a custom list together with `profileOverride`, `customMachLookups` together with `extraMachLookups`, and `allow` or `deny` entries that contradict a setting ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L613-L626)).

<!-- mxc-config: skip -->
```json
"seatbelt": {
    "customMachLookups": {
        "default": "deny",
        "allow": ["com.apple.CARenderServer", "com.apple.fonts*"],
        "deny": []
    },
    "customIoKits": {
        "allow": ["AGXDeviceUserClient", "IOSurfaceRootUserClient"]
    }
}
```

This fragment comes from the upstream example ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L564-L583)); it needs a request with `version` `1.1.0-alpha`.

### `profileOverride`

When `profileOverride` is set, the builder returns the override as is, and every `filesystem`, `network` and `ui` setting is ignored for profile generation ([profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L133-L140), [seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L367)). MXC still appends its two process-cleanup rules after the override and rejects an override that uses their `com.microsoft.mxc.run.` names ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L694-L705)). It cannot be combined with `captureDenials` or with the custom lists ([profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L133-L138), [seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L615)). `--debug` prints the cleanup rules after the generated profile, so the profile can be copied into `profileOverride` as a starting point ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L701-L702)).

## Process cleanup

When the main process exits, times out or is killed, MXC kills every process the run started, including background jobs and children that called `setsid()` ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L672-L682)). macOS offers unprivileged programs nothing like Windows job objects or Linux PID namespaces ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L713-L715)), so MXC marks each run instead. Each run gets eight random IDs, and MXC adds two rules to the end of the profile ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L686-L692)):

```scheme
(deny mach-lookup (global-name-prefix "com.microsoft.mxc.run."))
(allow mach-lookup (global-name-regex #"^com\.microsoft\.mxc\.run\.(<id1>|...|<id8>)$"))
```

Every process in the run inherits the profile and cannot remove it. To clean up, MXC asks macOS which processes allow all eight names and deny random control names under the prefix; no such service exists, so the rules grant nothing ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L694-L699), [run_marker.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/run_marker.rs#L4-L16), [seatbelt_policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/seatbelt_policy.rs#L51)). MXC freezes every match before killing any and scans until two scans find nothing new ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L707-L709)). Cleanup is best effort: a scan cannot prove nothing is left, MXC stops after 5 seconds of new processes, and apps that macOS starts for the workload (for example with `open`) run outside the sandbox ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L711-L723)).

## Learning Mode on Seatbelt

Seatbelt is the macOS backend for Learning Mode; [Learning Mode internals](11-learning-mode-internals.md) covers the shared report format and the Windows side. On Seatbelt, `seatbelt.captureDenials` needs the development contract `1.1.0-alpha`. The typed V1 SDK settings send `1.0.0` requests, so use `mxc-exec-mac` or the V1.Dev JSON APIs ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L412-L420)).

| Mode | Behavior |
|---|---|
| `block` (default) | Blocked accesses stay blocked and are recorded |
| `allow` | Accesses the policy would block by default are allowed and recorded; `deniedPaths`, `hostLoopback: "deny"`, `nestedPty`, custom `deny` entries and explicit settings are still enforced |

([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L431-L435))

How it works: every deny rule carries the run's `(with message "<tag>")`, and allow mode replaces `(deny default)` with `(allow default (with report) ...)` ([profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L28-L32), [profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L146-L156)). MXC reads the reports with `log stream` ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L496-L498)). `mxc-exec-mac --audit` runs a config in allow mode with a temporary report and cannot be combined with `captureDenials` ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/mxc_darwin/src/main.rs#L60-L68), [seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L466-L468)).

Limits from the backend page: at most 10,000 distinct denials and 4,096 verbose groups, log lines over 64 KiB skipped, the raw log capped at 1 GiB ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L470-L479)); no `profileOverride`, network reports show only the port, missing paths and paths over about 900 bytes are not reported ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L481-L498)).

The design behind it is [design 1591](https://github.com/microsoft/mxc/tree/v1.3.0/docs/development/architecture/designs/1591-seatbelt-learning-mode). At v1.3.0 its page still says "Status: Proposed" with a draft implementation PR ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1591-seatbelt-learning-mode/README.md?plain=1#L5-L8)), while the [v1.1.0 release notes](https://github.com/microsoft/mxc/releases/tag/v1.1.0) list Seatbelt Learning Mode as shipped. Treat the backend page and the code as the description of shipped behavior. The design lists what is not covered: live permission prompts, policy changes during a run, automatic policy generation, a complete record of every access, `profileOverride`, and Linux backends ([README.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1591-seatbelt-learning-mode/README.md?plain=1#L38-L46)). Its API proposal says the typed SDKs map the field only once contract `1.1.0` is published ([api.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1591-seatbelt-learning-mode/api.md?plain=1#L14-L18)); that is a plan, not a commitment.

## Limits to keep in mind

- No per-host network filtering. The backend page lists `pf`, `/etc/hosts` and a Network Extension as alternatives, and only the last as "Possible future" ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L896-L903)).
- Terminal apps cannot start a login shell, because a sandboxed process may not exec the setuid `/usr/bin/login` ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L914-L918)).
- No container to attach to; every invocation is a fresh process tree ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L920-L921)).
- The host environment is never inherited; the child starts from a cleared environment ([seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L500-L504)).

## What was verified

| What | Environment | Result |
|---|---|---|
| Any Seatbelt run | None | Not run. This guide has no macOS environment; the page is based on the v1.3.0 documentation and code |
| Line ranges cited on this page | The v1.3.0 source tree | Checked against the tag on 2026-12-22 |

## Summary

| Topic | Remember |
|---|---|
| Mechanism | Policy → profile string → `fork()` → `sandbox_init()` in the child → `exec()` |
| Order | Deny default, baseline, allows, setting denies, then `deniedPaths` last |
| Network | On/off plus loopback; no host, CIDR, port or protocol rules; proxy use is cooperative |
| Settings | `guiAccess` and `extraMachLookups` are deprecated; custom lists need `1.1.0-alpha` |
| `profileOverride` | Replaces the policy; MXC still appends cleanup rules |
| Learning Mode | `captureDenials` in `1.1.0-alpha`; design 1591 still says "Proposed" |

## Next steps

- [Core concepts](../02-core-concepts.md#learning-mode) for Learning Mode across backends
- [Linux backends](07-linux-backends.md) for the closest comparison
- [Learning Mode internals](11-learning-mode-internals.md)
- [Experimental backends](09-experimental-backends.md)
