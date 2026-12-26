# Policy model

English | [日本語](../../ja/architecture/03-policy-model.md)

> **Level:** L300–L400 · **Reading time:** about 25 minutes · **Based on:** MXC v1.3.0

This page explains what the policy in an MXC request means: the filesystem, network and UI sections, the process settings that change what the workload can reach, and how a request moves from JSON to an enforced sandbox. It goes deeper into semantics and edge cases than the guides do, and shows how Windows ProcessContainer behaved on real requests. Read [02 Core concepts](../02-core-concepts.md#check-before-you-run) first, and keep the backend comparison in [03 Choosing a containment type](../03-choosing-containment.md#what-each-backend-can-enforce) at hand: this page links that table instead of repeating it.

## What makes up a policy

A request is a closed JSON object: unknown fields are errors, and "a schema-valid request may still be rejected if the selected backend or host cannot enforce it" ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L11-L16)). The parts that decide what the workload can reach are:

| Part | What it controls |
|---|---|
| `filesystem` | `readwritePaths`, `readonlyPaths` and `deniedPaths` |
| `network` | Egress, ingress and host loopback, each with its own default |
| `ui` | Windows and desktop access, the clipboard and synthetic input |
| `process.cwd` | The working directory |
| `process.env`, `process.inheritDefaultEnv` | The environment block the workload starts with |
| `runtimeConfig.networkProxy` | A caller-managed proxy, instead of direct network rules |
| `processContainer`, `seatbelt`, `lxc`, `wslc` | Backend-only settings; only the section that matches the selected backend is accepted |

The sources are the policy contract ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L38-L59)) and the [schema reference](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L151-L160).

The most important rule is about what is missing: "An omitted section is not proof that every backend enforces a restriction" ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L41)). The defaults below are what the contract asks for; whether a backend applies them is a separate question, answered per backend.

<!-- figure:A03 -->
![Figure A03: A policy starts from deny, but each backend decides what it enforces](../../../assets/figures/en/policy-rules.svg)

<details>
<summary>Description of Figure A03</summary>

Six rules for reading a policy, as cards in three columns and two rows. Each card has an icon, a heading and the rule; four of them (top middle, top right, bottom left and bottom right) also show what this guide saw on ProcessContainer. Top left, omitted proves nothing: the defaults ask for deny, each backend decides what it enforces, and IsolationSession sets no UI limit when ui is omitted. Top middle, paths are checked first: ProcessContainer needs fully qualified paths, and Bubblewrap and LXC refuse '..'; readwritePaths set to "work" got policy\_validation (exit 1). Top right, overlaps depend on the backend: Bubblewrap, LXC, WSLc and Seatbelt tighten aliases of one object to the strictest intent; one folder in both ro and rw ended read-only on ProcessContainer. Bottom left, all three directions default to deny: egress, ingress and hostLoopback default to deny, rules are numeric CIDRs and ports, and deny beats allow; allowing only 1.1.1.1:443 returned HTTP 301, and also listing it in deny blocked it. Bottom middle, a proxy is cooperative: a program that ignores the proxy meets only what the backend enforces, and outside WSLc the proxy must be on loopback. Bottom right, env replaces the default: layer it over the default with inheritDefaultEnv: true, which IsolationSession requires; an env with no SYSTEMROOT or LOCALAPPDATA got policy\_validation (1). A red band at the bottom is the result that did not match the documentation: the contract says an unusable cwd fails, but on ProcessContainer a nonexistent or relative cwd did not fail, and the child started in C:\\WINDOWS\\System32 (2026-12-22).

</details>
<!-- /figure:A03 -->

### Process settings that affect containment

- **`cwd`.** The contract says "An unusable path fails rather than falling back", and when `cwd` is omitted each backend picks its own usable default ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L53)). For ProcessContainer the default is the first existing `readwritePaths` folder, then the first existing `readonlyPaths` folder, then the system drive root ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L468-L481)). The run below shows that ProcessContainer did not fail on an unusable explicit `cwd` on 2026-12-22.
- **`env` and `inheritDefaultEnv`.** An omitted `env` uses the backend default. A supplied `env` replaces the default unless `inheritDefaultEnv` is `true`, in which case the entries are layered over it and the caller's entries win ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L55-L56)). ProcessContainer refuses a supplied environment without `SYSTEMROOT` or `LOCALAPPDATA`; IsolationSession requires `inheritDefaultEnv: true` for any supplied `env` ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L61-L65)).

A caller-supplied `env` without the two variables, on Windows ProcessContainer:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "env": ["GREETING=hello"],
    "commandLine": "cmd.exe /c echo hi",
    "timeout": 30000
  }
}
```

The request is schema-valid, so the rejection comes from the backend before launch (exit status 1):

```text
{"error":{"code":"policy_validation","message":"The supplied `process.env` cannot launch a Windows process container because it is missing the required variable(s): SYSTEMROOT, LOCALAPPDATA. MXC uses your `process.env` (an environment of 1 variable(s)) verbatim when `process.inheritDefaultEnv` is false. Set `process.inheritDefaultEnv` to true to layer these entries on the default user environment. Alternatively, add the missing variable(s) to `process.env` — any value will do because the Windows requirement is presence-only — or omit `process.env` entirely to use the default user environment."}}
```

An explicit `cwd` that does not exist behaved differently from the contract. With `"cwd": "C:\\mxc-lab\\does-not-exist"` and `cmd.exe /c cd`, the run printed the following and exited 0; a relative `"cwd": "work"` printed the same:

```text
C:\WINDOWS\System32
```

The `--debug` log shows that MXC passed the path through unchanged, as the code intends ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L741-L749)); the child then started in another folder. The schema says an unusable value "fails the launch rather than being silently replaced" ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L470-L472)). Until this is resolved, do not rely on a bad `cwd` to stop a run: check that the folder exists and that the policy grants it.

## Filesystem

| Field | Meaning in the contract |
|---|---|
| `readwritePaths` | Paths granted read and write access |
| `readonlyPaths` | Paths granted read access |
| `deniedPaths` | Denied paths; "Enforcement and interactions with grants are backend-specific" |

([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L57-L59))

Path strings follow the conventions of the selected host and backend ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L65)). Two checks reject paths before anything is created:

- **ProcessContainer requires fully qualified Windows paths** in all three lists and in `processContainer.filesystem.enumeratePaths`. `secret.txt`, `C:secret.txt` and `\secret.txt` are rejected, including in dry runs, and paths are not resolved against `process.cwd` ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L579-L585)). The [v1.2.0 release notes](https://github.com/microsoft/mxc/releases/tag/v1.2.0) list this rejection, dry runs included.
- **Bubblewrap and LXC reject a `..` segment** in a policy path, because symbolic links can change where it leads ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L553-L557)). The same release notes list this rejection.

A relative path on ProcessContainer, run on 2026-12-22:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "filesystem": { "readwritePaths": ["work"] },
  "process": { "cwd": "C:\\mxc-lab\\work", "commandLine": "cmd.exe /c echo hi", "timeout": 30000 }
}
```

The executor first printed a host-path warning and its log lines, and then this error (exit status 1). The message comes from the backend's request decision ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L280-L287)):

```text
{"error":{"code":"policy_validation","message":"filesystem.readwritePaths contains an invalid path \"work\": expected a fully qualified Windows filesystem path; ProcessContainer does not resolve policy paths against process.cwd"}}
```

### Overlapping paths

How overlaps resolve depends on the backend.

**Bubblewrap, LXC, WSLc and Seatbelt** look for aliases just before enforcement: different strings that name the same object. They tighten the aliases to the strictest intent, `denied` > `readonly` > `readwrite` ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L609-L617)). The code is `normalize_object_conflicts`, with the comment "Strictest intent among the aliases" ([filesystem_object.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/filesystem_object.rs#L355-L365)).

**Windows BaseContainer (ProcessContainer)** passes the lists to PSEC and documents these rules for `readwritePaths` and `deniedPaths` ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L595-L605)):

- The same folder in both lists is denied.
- A read-write child explicitly granted under a denied parent stays readable and writable; a sibling without its own grant stays denied.

`deniedPaths` needs PSEC denied-path support (`PSE_SUPPORT_FS_DENY`); without it the request is rejected before execution ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L575-L577)). Access can also come from Windows permissions for `ALL_APPLICATION_PACKAGES`, and an explicit `deniedPaths` rule takes precedence over it ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L587-L593)); [architecture 04](04-processcontainer.md) covers that group.

A denied folder inside a read-write grant, run on 2026-12-22. `C:\mxc-lab\work` holds `readme.txt` and `secret\token.txt`:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "filesystem": {
    "readwritePaths": ["C:\\mxc-lab\\work"],
    "deniedPaths": ["C:\\mxc-lab\\work\\secret"]
  },
  "process": {
    "cwd": "C:\\mxc-lab\\work",
    "commandLine": "cmd.exe /c type \"C:\\mxc-lab\\work\\readme.txt\" & type \"C:\\mxc-lab\\work\\secret\\token.txt\" & echo x> \"C:\\mxc-lab\\work\\secret\\new.txt\"",
    "timeout": 30000
  }
}
```

The grant worked, and both reading and writing inside the denied folder failed (exit status 1):

```text
hello
Access is denied.
Access is denied.
```

The documentation does not cover the same folder in `readonlyPaths` and `readwritePaths` on ProcessContainer. In a run on 2026-12-22, a write into such a folder printed `Access is denied.` and exited 1, while the same request with only `readwritePaths` printed `WRITE=ok`. In that run, read-only won.

The request parser explains it. When two lists hold the same string, it keeps only the entry in the stricter list, before any backend sees the request, and says so only with `--debug`: `deniedPaths` over `processContainer.filesystem.enumeratePaths`, over `readonlyPaths`, over `readwritePaths` ([config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1142-L1209)). It compares the strings as written, so two spellings of one folder, such as `C:\work` and `C:\WORK`, reach the backend, which decides. Windows Sandbox refuses such a pair ([L400-07, step 3](../../../workshops/L400-07-windows-sandbox/README.md#step-3-see-what-mxc-refuses-before-it-starts-a-vm)), and accepts the same string in both lists as read-only ([step 4](../../../workshops/L400-07-windows-sandbox/README.md#step-4-see-what-mxc-accepts-and-then-finds-busy)).

### Enumeration-only access

`processContainer.filesystem.enumeratePaths` lets the workload query or list a path without reading file contents. It is ProcessContainer-only, needs PSEC 1.1 `fs_enumerate` support ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L569-L573)), and cannot be combined with `leastPrivilege` ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L135)). Other backends reject it in common validation ([validator.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/validator.rs#L164-L172)).

## Network

Network policy has three directions, and each has its own default ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L69-L72), [schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L156-L160)):

| Setting | Default when omitted |
|---|---|
| `network.egress.default` | `deny`, also when `network` or `network.egress` is omitted |
| `network.ingress.default` | `deny` |
| `network.ingress.hostLoopback` | `deny`, resolved independently of `ingress.default` |

Rules are numeric. `egress.allow` and `egress.deny` hold rules with `to` (IPv4 or IPv6 `cidr`, optional `except`) and `ports` (`protocol` of `tcp`, `udp`, `icmp` or `any`, `port`, and an inclusive `endPort`). Deny wins over allow, and the rules are "direct network policy, not hostname filtering" ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L91-L98)).

Allowing HTTPS to one address on ProcessContainer, run on 2026-12-22:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "network": {
    "egress": {
      "default": "deny",
      "allow": [{ "to": [{ "cidr": "1.1.1.1/32" }], "ports": [{ "protocol": "tcp", "port": 443 }] }]
    }
  },
  "process": {
    "commandLine": "C:\\Windows\\System32\\curl.exe -sS -o NUL -w \"HTTP %{http_code}\\n\" --max-time 5 --ssl-no-revoke https://1.1.1.1/",
    "timeout": 30000
  }
}
```

| Variation | Output | Exit |
|---|---|---|
| No `network` section | `curl: (7) Failed to connect to 1.1.1.1:443 after 57 ms: Could not connect to server` and `HTTP 000` | 7 |
| The request above | `HTTP 301` | 0 |
| The same rule in both `allow` and `deny` | `curl: (7) Failed to connect to 1.1.1.1:443 after 53 ms: Could not connect to server` and `HTTP 000` | 7 |

Putting `cidr` directly on a rule, without `to`, is a schema error. The executor reports it as `malformed_request` with "unknown field `cidr`, expected `to` or `ports`":

<!-- mxc-config: invalid -->
```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "network": { "egress": { "default": "deny", "allow": [{ "cidr": "1.1.1.1/32" }] } },
  "process": { "commandLine": "cmd.exe /c echo hi" }
}
```

### A caller-managed proxy

`runtimeConfig.networkProxy` names an HTTP or HTTPS proxy that the caller runs. Outside WSLc it must be on the loopback address. Egress must resolve to `deny` with no rules, and the proxy filters destinations. The contract warns that "a cooperative proxy setting alone is not a guarantee that arbitrary direct sockets are blocked": a program that ignores the proxy setting is held back only by what the backend enforces. ProcessContainer also needs `ingress.default: "allow"` for a proxy, and either an `allowedProxyPeer` identity with `hostLoopback: "deny"` or `hostLoopback: "allow"` ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L100-L114)).

Direct rules and a runtime proxy "select different connectivity models and cannot be combined" ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L151-L156)). On ProcessContainer they also become different PSEC forms ([base_container_helpers.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_helpers.rs#L105-L110)).

### Backend notes

- Each backend declares which network features it supports, and `validate_network_policy_support` rejects the rest with messages such as "network.egress allow/deny rules are not supported by the selected backend" ([validator.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/validator.rs#L61-L75)).
- IsolationSession cannot restrict networking: its request must set all three actions to `allow`, without rules or a proxy ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L146-L154)).
- Bubblewrap chooses one of three network modes from the policy; [05 Setting up MXC](../05-setup.md#linux) lists them and [architecture 07](07-linux-backends.md) shows how they are built.

## UI

| Field | Default | Meaning |
|---|---|---|
| `ui.disable` | `true` | Disable UI access. On ProcessContainer this is the Win32k system-call mitigation |
| `ui.clipboard` | `none` | `none`, `read`, `write` or `all` |
| `ui.injection` | `false` | Whether synthetic keyboard and mouse input is allowed |

([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L116-L118), [schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L677-L681))

Windows ProcessContainer and macOS Seatbelt implement UI policy. IsolationSession and WSLc reject a supplied `ui` section and do not enforce its defaults when it is absent. The contract's advice: "Do not assume another backend enforces an omitted UI policy" ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L118-L121), [schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L683-L695)).

On ProcessContainer the shared resolver turns the section into concrete restrictions: the clipboard is blocked in both directions by default, injection is blocked unless allowed, and `processContainer.ui` adds `isolation`, `desktopSystemControl`, `ime` and `systemSettings` ([ui_policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/ui_policy.rs#L44-L127), [policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L136)). [Architecture 04](04-processcontainer.md) shows how they reach Windows.

## From JSON to enforcement

```mermaid
flowchart TD
  A["Request JSON<br/>filesystem, network, ui, process, runtimeConfig"] --> B["Schema validation<br/>closed object, versioned contract"]
  B -->|"unknown field or wrong type"| E1["malformed_request"]
  B --> C["Normalization<br/>defaults resolved (egress deny, ui.disable true)<br/>env layered or replaced"]
  C --> D["Common validation<br/>validate_common, network support flags"]
  D -->|"feature not supported"| E2["policy_validation"]
  D --> F["Backend validation<br/>paths, env, PSEC support, host checks"]
  F -->|"request cannot be enforced"| E2
  F -->|"host cannot run the backend"| E3["backend_unavailable"]
  F --> G["Enforcement<br/>PSEC, bwrap and iptables, Seatbelt profile, ..."]
  G -->|"failure at run time"| E4["backend_error"]
```

| Error code | When it appears | Exit status |
|---|---|---|
| `malformed_request` | The JSON does not match the contract, for example an unknown field | 1 |
| `policy_validation` | The request asks for something this backend will not do, for example a relative path or a missing environment variable | 1 |
| `backend_unavailable` | The host cannot run the backend or lacks a needed native feature | -1 |
| `backend_error` | The workload failed at run time, for example a timeout | -1 |

The codes and the exit-status rule are in [mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L35-L58). On ProcessContainer, path errors are `policy_validation` and missing native support (denied paths, enumeration, services, capture) is `backend_unavailable` ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L261-L312)). Unsupported filesystem, network or UI policy is "rejected by the selected backend, not silently applied" ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L153-L154)). Read the exit-status column as the rule, not a guarantee: on 2026-12-22, a ProcessContainer workload that failed with `STATUS_DLL_INIT_FAILED` printed a `backend_error` but exited with the child's own status, -1073741502 ([architecture 04](04-processcontainer.md)).

## Preparing a stricter policy (experimental)

When native creation on ProcessContainer is refused for policy reasons, an application can ask MXC to propose a stricter request. The feature design (Status: Accepted, implemented in PR #1718) describes a separate operation that "prepares a candidate restricted request without creating a container". The application "inspects, accepts, edits or rejects that candidate" and then submits its chosen JSON through ordinary creation ([design 1634](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1634-creation-policy-correction/README.md?plain=1#L5-L15)).

- Preparation "does not call `CreateProcessSecurityEnvironment`, start a trace, create a container or execute a workload" ([design 1634](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1634-creation-policy-correction/README.md?plain=1#L116-L118)).
- Each change is restrictive only, for example lowering a writable path to read-only or adding a deny exception ([design 1634](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1634-creation-policy-correction/README.md?plain=1#L126-L132)), and MXC must "prove effective access cannot increase" ([design 1634](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1634-creation-policy-correction/README.md?plain=1#L322-L327)).
- The API is in the development namespaces `mxc_sdk::v1::dev`, `Microsoft.Mxc.Sdk.V1.Dev` and `@microsoft/mxc-sdk/v1/dev` ([api.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1634-creation-policy-correction/api.md?plain=1#L8-L13)).

The [v1.2.0 release](https://github.com/microsoft/mxc/releases/tag/v1.2.0) added these "experimental policy-preparation APIs" and says "The corrected request never grants more access than the original". This page did not run the API.

## What was verified

| What | Environment | Result |
|---|---|---|
| A denied folder inside a read-write grant | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | Verified on 2026-12-22: read allowed, read and write in the denied folder failed |
| The same folder as read-only and read-write | The same | Verified on 2026-12-22: the write failed; read-only won |
| A relative policy path | The same | Verified on 2026-12-22: `policy_validation`, as shown |
| An unusable explicit `cwd` (nonexistent or relative) | The same | Verified on 2026-12-22: no failure; the child started in `C:\WINDOWS\System32`, unlike the documentation |
| `env` without `SYSTEMROOT` and `LOCALAPPDATA` | The same | Verified on 2026-12-22: `policy_validation`, as shown |
| Egress denied by default, a numeric allow rule, deny wins | The same | Verified on 2026-12-22, as shown |
| Proxies, UI fields, other backends, the preparation API | — | Not run for this page |

## Summary

| Topic | Remember |
|---|---|
| Omitted sections | The defaults are a request, not proof; each backend says what it enforces |
| Filesystem | Fully qualified paths on ProcessContainer; no `..` on Bubblewrap and LXC; overlaps are backend-specific |
| Network | Egress, ingress and host loopback each default to `deny`; numeric rules only; deny wins |
| Proxy | Loopback only, no direct rules with it, and it is not a socket block by itself |
| UI | ProcessContainer and Seatbelt enforce it; IsolationSession and WSLc reject it |
| Errors | `malformed_request` and `policy_validation` exit 1; `backend_unavailable` and `backend_error` exit -1 |
| Preparation API | Experimental; proposes a stricter request, never runs it |

## Next steps

- [03 Choosing a containment type](../03-choosing-containment.md#details-that-are-easy-to-miss): the backend comparison and its caveats
- [Architecture 04: ProcessContainer](04-processcontainer.md): how Windows enforces this policy
- [Architecture 07: Linux backends](07-linux-backends.md): how Bubblewrap and LXC enforce it
