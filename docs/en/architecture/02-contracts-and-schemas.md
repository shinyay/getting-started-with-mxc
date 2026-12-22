# Contracts and schemas

English | [日本語](../../ja/architecture/02-contracts-and-schemas.md)

> **Level:** L300–L400 · **Reading time:** about 20 minutes · **Based on:** MXC v1.3.0

This page explains the request JSON as a contract: which versions MXC v1.3.0 accepts, how a document becomes an `ExecutionRequest`, where the schema files come from, and how the project changes contracts without breaking callers. [02 Core concepts](../02-core-concepts.md#contract-versions) introduced the contract versions and [experimental authorization](../02-core-concepts.md#experimental-backends-and-authorization); this page goes into the code. [01 Overview and layers](01-overview-and-layers.md) shows where parsing sits in the whole flow. Every failing request below was run with `wxc-exec.exe` and ProcessContainer, and the outputs are copied as printed.

## Three exact versions

A request names its contract in `version`, and MXC v1.3.0 accepts exactly three strings ([containment-policy README](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/README.md?plain=1#L7-L16)):

| `version` | Status | Schema file |
|---|---|---|
| `0.9.0-alpha` | Published; the minimum supported | `schemas/stable/mxc-config.schema.0.9.0-alpha.json` |
| `1.0.0` | Published; the current stable contract, immutable | `schemas/stable/mxc-config.schema.1.0.0.json` |
| `1.1.0-alpha` | Development; mutable, may change before publication | `schemas/dev/mxc-config.schema.1.1.0-alpha.json` |

The strings are matched by their complete registered spelling: "No semantic version ranges or normalization are applied" ([version.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/version.rs#L4-L40)). So `1.0`, `1.0.1` and `1.1.0` are all rejected. The same three values appear in [`schema-version.json`](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/schema-version.json#L3-L11) as `min`, `stableLatest` and `maxSupported`, but these constants do not authorize other versions inside the range ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L164-L178)).

## From JSON to `ExecutionRequest`

Parsing runs in fixed steps, all in `mxc_common`:

1. [`probe_version`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/version.rs#L67-L86) reads only `version` and ignores every other field. A missing, duplicate or non-string `version` is an "Invalid version declaration"; an unknown string is an unsupported version ([version.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/version.rs#L43-L56)).
2. [`parse_exact_mxc_request_json`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L619-L625) hands the document to the exact parser for that version: [`parse_exact_v0_9`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L421-L442), [`parse_exact_v1_0`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L514-L535) or [`parse_exact_development`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L599-L617). Each deserializes into the closed Rust types of its contract, so an unknown field is an error.
3. A version adapter in [`config_contract_adapters`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_contract_adapters) (`v0_9`, `v1_0` or `dev`) converts the typed request. A one-shot request becomes a `CommonRequestIR`; a lifecycle request becomes state-aware input ([v1_0 adapter](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_contract_adapters/v1_0/mod.rs#L12-L31)).
4. [`CommonRequestIR`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/common_request_ir.rs#L4-L33) is the version-neutral intermediate form. It is `pub(crate)` and has no JSON or schema surface of its own ([schema-codegen.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/build-and-test/schema-codegen.md?plain=1#L44-L48)).
5. [`normalize_common_request_ir`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1441-L1463) checks the IR (for example, it rejects `phase` or `sandboxId` sent to a one-shot entry point) and builds the [`ExecutionRequest`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L1068-L1116) that the engine and every backend receive.

Because each version has its own adapter, the engine and the backends never see contract versions. A field that exists in only one contract is handled in that contract's adapter.

## Schema files and code generation

The Rust contract types are the authority. The JSON Schema files, the TypeScript wire types and the C# types are generated from them ([schema-codegen.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/build-and-test/schema-codegen.md?plain=1#L5-L18)):

- Published schemas are immutable. The stable schema starts with the comment "PUBLISHED IMMUTABLE FILE - DO NOT EDIT" ([1.0.0 schema](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/stable/mxc-config.schema.1.0.0.json#L1-L6)), and `check-contract-codegen.js` fails if a stable schema present at the merge base is changed or removed ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L496-L506)).
- The development schema is a "GENERATED FILE" ([1.1.0-alpha schema](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/dev/mxc-config.schema.1.1.0-alpha.json#L1-L6)); it is the derived editor and validation artifact, and the Rust types stay the authority ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L211-L219)).
- Retired versions stay in the repository as files, but the parser rejects them ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L211-L213)).

This guide keeps unmodified copies of the three schemas and validates every request JSON in its documents against them in CI ([schemas/mxc](../../../schemas/mxc/README.md)).

## Three version axes

MXC keeps three versions apart ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L152-L193)):

| Axis | Answers | Where it lives |
|---|---|---|
| Schema version | Which fields exist and what they accept | `version` in raw request JSON |
| Product version | Which MXC binaries and SDK packages you have, such as v1.3.0 | The Rust workspace, npm and .NET package versions |
| Host capability | What this OS can enforce | Probed at run time, never a string in the request |

A product release can fix bugs without changing the contract, and the schema `version` does not select the Windows backend; ProcessContainer needs native PSEC support for the complete policy, which the host decides at run time.

The SDKs expose two API families ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L99-L116)). The typed V1 APIs (`ContainerRequest` and the lifecycle types) target exactly `1.0.0`, and callers do not supply a version. The V1.Dev APIs (`mxc_sdk::v1::dev`, `Microsoft.Mxc.Sdk.V1.Dev`, `@microsoft/mxc-sdk/v1/dev`) take JSON whose `version` the caller declares. "Dev" does not select the development contract, and choosing `1.1.0-alpha` does not authorize experimental backends ([dev policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/dev/policy.md?plain=1#L3-L11)). Authorization is a separate switch outside the document: `--experimental` on the executors, and the `experimental` integer argument of the `mxc_ffi` exports ([mxc_ffi lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/src/lib.rs#L26-L35)). In the .NET SDK, the typed V1 `Run` always passes `0`, and V1.Dev `RunJson` passes the caller's experimental option, as shown in [01 Overview and layers](01-overview-and-layers.md).

## Rejected before the run

A request can fail at three points: the version probe, the exact parser, and the checks after parsing. The first two produce `malformed_request`.

An unregistered version, saved as `unknown-version.json`:

<!-- mxc-config: invalid -->
```json
{
  "version": "2.0.0",
  "containment": "processcontainer",
  "process": { "commandLine": "cmd.exe /c echo hello" }
}
```

```powershell
wxc-exec.exe unknown-version.json
```

The executor exits with `1` and writes a plain line and then the error JSON to stderr:

```text
Configuration parse error: Unsupported contract version. Registered versions are: 0.9.0-alpha, 1.0.0, 1.1.0-alpha
{"error":{"code":"malformed_request","message":"Configuration parse error: Unsupported contract version. Registered versions are: 0.9.0-alpha, 1.0.0, 1.1.0-alpha"}}
```

Without `version`, the probe stops before any other field is read (exit `1`; only the error JSON is shown from here on):

<!-- mxc-config: invalid -->
```json
{
  "containment": "processcontainer",
  "process": { "commandLine": "cmd.exe /c echo hello" }
}
```

```text
{"error":{"code":"malformed_request","message":"Configuration parse error: Invalid version declaration: missing field `version` at line 4 column 1"}}
```

A field from the development contract in a `1.0.0` document is an unknown field. `processContainer.services` exists only in `1.1.0-alpha` ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L88-L112), [dev schema](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/dev/mxc-config.schema.1.1.0-alpha.json#L1341-L1345)):

<!-- mxc-config: invalid -->
```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": { "commandLine": "sc.exe query type= service state= all" },
  "processContainer": {
    "services": { "enumerateVisible": true }
  }
}
```

```text
{"error":{"code":"malformed_request","message":"Configuration parse error: Invalid one-shot request: Invalid configuration at `processContainer.services`: unknown field `services`, expected one of `leastPrivilege`, `learningMode`, `capabilities`, `captureDenials`, `ui`, `filesystem`, `network` at line 6 column 14"}}
```

With `"version": "1.1.0-alpha"` the same document parses. On this host it still fails, because the field needs PSEC 1.3, which this Windows build does not have. The executor exits with `-1`, after printing the "SECTION: Request simplified" lines shown in [01 Overview and layers](01-overview-and-layers.md):

```json
{
  "version": "1.1.0-alpha",
  "containment": "processcontainer",
  "process": { "commandLine": "sc.exe query type= service state= all" },
  "processContainer": {
    "services": { "enumerateVisible": true }
  }
}
```

```text
{"error":{"code":"backend_unavailable","message":"Windows ProcessContainer requires PSEC 1.3 service enumeration support for processContainer.services"}}
```

That is the general rule: schema-valid is not the same as enforceable. "A schema-valid request may still be rejected if the selected backend or host cannot enforce it" ([1.0.0 policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L11-L16)). The message above comes from the ProcessContainer runner ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L288-L299)). Some rules are checked earlier, while the request is parsed. The 1.0.0 policy says a ProcessContainer proxy needs ingress allowed ([1.0.0 policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L100-L114)). This request is valid against the schema:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": { "commandLine": "cmd.exe /c echo hello" },
  "network": {
    "egress": { "default": "deny" },
    "ingress": { "default": "deny" }
  },
  "runtimeConfig": { "networkProxy": "http://127.0.0.1:8080" }
}
```

```text
{"error":{"code":"malformed_request","message":"Configuration parse error: ProcessContainer runtimeConfig.networkProxy requires network.ingress.default='allow'"}}
```

It exits with `1`. The check is in the shared network parser ([network_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/network_parser.rs#L346-L382)), which `normalize_common_request_ir` calls while it builds the `ExecutionRequest` ([config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1694-L1702)), so it reports `malformed_request` rather than a backend code. Other rules shared by all backends are in [`validate_common`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/validator.rs#L147-L175).

The error codes form a closed set ([design: container lifecycle](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L920-L935), a design proposal compiled 2026-04-28). The versioning design maps each failure to a code and an exit code ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L868-L894)):

| Who must act | Code | Exit code |
|---|---|---|
| The request: a different request would succeed | `policy_validation` | `1` |
| The host: no change to the request helps | `backend_unavailable` | `-1` |
| The runtime, during an accepted run | `backend_error` | `-1` |
| Phase-specific errors | `malformed_request`, `unsupported_containment`, `unsupported_phase`, `malformed_id` | `1` |

The same design notes that some codes are kept for SDK v1 compatibility, so a policy the backend cannot enforce can still report `backend_unavailable`, as in the PSEC 1.3 run above.

<!-- figure:A02 -->
![Figure A02: Where a request stops decides which error it gets](../../../assets/figures/en/request-checks.svg)

<details>
<summary>Description of Figure A02</summary>

The five checks between a request JSON and a running process, from left to right. Inside each stage is the error code that a request gets when it stops there. Stage 1 reads the version: probe\_version reads only version, and a missing, duplicate or unregistered version gets malformed\_request. Stage 2 parses exactly, with one closed parser per version; an unknown field, such as services in 1.0.0, gets malformed\_request. Stage 3 normalizes CommonRequestIR into ExecutionRequest; a one-shot request with a phase gets malformed\_request. Stage 4 chooses a backend: resolve\_runner resolves containment; an experimental backend without the opt-in, or MicroVM not in a Windows build, gets backend\_unavailable; any other backend that is not built in or belongs to another OS gets unsupported\_containment. Stage 5 enforces on this host: the runner builds the sandbox; if the host cannot enforce the request, it gets backend\_unavailable, and a failure during the run gets backend\_error. Otherwise the process runs, and the exit code is the workload's. A red band at the bottom says that schema-valid is not the same as enforceable: on this PC, on 2026-12-22, a 1.1.0-alpha request with processContainer.services passed checks 1 to 4 and got backend\_unavailable at 5, because PSEC 1.3 is missing.

</details>
<!-- /figure:A02 -->

## Routing fields belong to the executor

Lifecycle requests carry `phase`, and operations on an existing sandbox carry `sandboxId` or `sessionId` ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L48-L51)). The executors take these routing values from the command line only: `--operation`, `--container-id` and `--session-id`. They insert them into the document before calling the same exact parser ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L53-L57), [splice.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/splice.rs#L204-L222)). The raw JSON entry points such as `mxc_ffi` still accept phase-bearing documents ([config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L743-L748)).

This file, `phase-in-file.json`, is a valid `1.0.0` `exec` document by the schema, but an executor refuses it either way:

```json
{
  "version": "1.0.0",
  "phase": "exec",
  "sandboxId": "processcontainer:0123",
  "process": { "commandLine": "cmd.exe /c echo hello" }
}
```

```powershell
wxc-exec.exe phase-in-file.json
```

```text
{"error":{"code":"malformed_request","message":"state-aware lifecycle requests require --operation; remove 'phase' and 'sandboxId' from the config JSON"}}
```

Without `--operation`, the executor runs one-shot requests only and rejects a document with `phase` ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1255-L1286)). With `--operation`, the inserted `phase` collides with the one in the file:

```powershell
wxc-exec.exe phase-in-file.json --operation exec --container-id processcontainer:0123
```

```text
{"error":{"code":"malformed_request","message":"Invalid phase declaration: duplicate field `phase` at line 5 column 63"}}
```

Both exit with `1`, and nothing is provisioned. The second error goes to stdout, not stderr: `wxc-exec` writes state-aware errors to stdout and one-shot errors to stderr ([main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L784-L802)). A unit test pins this rule ([config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L5188-L5204)). ProcessContainer has no lifecycle, so this page does not run a real lifecycle operation; [10 Lifecycle and I/O](10-lifecycle-and-io.md) does.

## How contracts evolve

The versioning design sets the rules:

- **Published contracts never change.** A published schema cannot be edited or removed ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L141-L145)). Capabilities that no published contract declares are reachable only through `1.1.0-alpha` ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L164-L178)).
- **Typed V1 APIs grow additively** as published 1.x contracts grow, and the SDK owns the exact target ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L99-L109)). Newly exposed schema capabilities are a minor SDK release ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L122-L135)).
- **A breaking schema line gets a side-by-side V2 namespace** instead of replacing V1. The design lists changes that would break V1 callers and therefore wait for V2 ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L996-L1007)); that list is design work, not a commitment.
- **SDK and schema versions move independently.** A development prerelease must keep the fields that the published major line accepts, and removing an accepted field needs a new major contract ([versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L141-L150)).

Until `1.1.0-alpha` is published, anything in it may change. Write production requests against `1.0.0`.

## What was verified

| What | Environment | Result |
|---|---|---|
| Version `2.0.0`, and no `version` | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | Exit 1, `malformed_request` (2026-12-22) |
| `processContainer.services` with `1.0.0` | Same Windows host | Exit 1, `malformed_request`, unknown field (2026-12-22) |
| `processContainer.services` with `1.1.0-alpha` | Same Windows host | Parsed; exit -1, `backend_unavailable` (no PSEC 1.3) (2026-12-22) |
| Proxy with ingress denied, `1.0.0` | Same Windows host | Exit 1, `malformed_request` while parsing (2026-12-22) |
| `phase` in the file, without and with `--operation exec` | Same Windows host | Exit 1, `malformed_request` both times; nothing provisioned (2026-12-22) |

## Summary

| Topic | Remember |
|---|---|
| Versions | Exactly `0.9.0-alpha`, `1.0.0` and `1.1.0-alpha`; no ranges, no normalization |
| Pipeline | `probe_version` → exact parser → adapter → `CommonRequestIR` → `normalize_common_request_ir` → `ExecutionRequest` |
| Authority | Rust contract types; schemas are generated, and published ones are immutable |
| Axes | Schema version, product version and host capability are independent |
| Experimental | Never granted by the document or by `1.1.0-alpha`; only by `--experimental` or the `experimental` argument |
| Rejections | Version and shape: `malformed_request`; host: `backend_unavailable`; schema-valid is not enforceable |
| Routing | Executors take `phase` and IDs from the command line, never from the file |

## Next steps

- [03 Policy model](03-policy-model.md): what the policy fields mean for each backend.
- [04 ProcessContainer](04-processcontainer.md): the checks that ProcessContainer makes after parsing.
- [02 Core concepts](../02-core-concepts.md#check-before-you-run): probe and dry-run before you launch.
- [01 Overview and layers](01-overview-and-layers.md): where parsing sits in the whole flow.
