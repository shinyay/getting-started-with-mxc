# Walking through the source

English | [日本語](../../ja/architecture/13-walking-through-the-source.md)

> **Level:** L300–L400 · **Reading time:** about 20 minutes · **Based on:** MXC v1.3.0

This page is a map of the MXC source code at the `v1.3.0` tag: what each folder holds, where to find the code for each part of a request, how the project is built and tested, and how a new feature travels through the repository. It is for readers who want to read the code, debug a backend or prepare a contribution. [Lab L400-06](../../../workshops/L400-06-build-from-source/README.md) is the hands-on part: it builds MXC from source and traces a request through these files. This page does not build anything.

## A map of the repository

At `v1.3.0` the repository tracks 2,662 files (`git ls-files`, counted on 2026-12-22). The upstream overview of the layout is in [repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L9-L24) and [CONTRIBUTING.md](https://github.com/microsoft/mxc/blob/v1.3.0/CONTRIBUTING.md?plain=1#L195-L204).

| Folder | Files | What lives there |
|---|---|---|
| [`src/`](https://github.com/microsoft/mxc/tree/v1.3.0/src) | 1,419 | The Rust workspace: the `mxc-sdk` crate, the executors and tools, the FFI library and test helpers |
| [`tests/`](https://github.com/microsoft/mxc/tree/v1.3.0/tests) | 679 | Request files (`configs`, 449), host test scripts (`scripts`, 136), examples, policies and regression tests |
| [`sdk/`](https://github.com/microsoft/mxc/tree/v1.3.0/sdk) | 189 | The Node SDK (`node`, 106) and the .NET SDK (`dotnet`, 81) |
| [`samples/`](https://github.com/microsoft/mxc/tree/v1.3.0/samples) | 96 | Scenario samples in Rust, TypeScript and C# |
| [`docs/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs) | 85 | User documentation, policy guides and the `development` documents |
| [`scripts/`](https://github.com/microsoft/mxc/tree/v1.3.0/scripts) | 66 | CI helpers, such as the code generation checks and the validation matrix |
| [`.azure-pipelines/`](https://github.com/microsoft/mxc/tree/v1.3.0/.azure-pipelines) | 51 | Azure Pipelines definitions, including the fuzzing build |
| [`.github/`](https://github.com/microsoft/mxc/tree/v1.3.0/.github) | 44 | GitHub Actions workflows, including the scheduled validation |
| [`schemas/`](https://github.com/microsoft/mxc/tree/v1.3.0/schemas) | 9 | Generated JSON Schemas: `stable` (0.4.0-alpha to 1.0.0) and `dev` (1.1.0-alpha) |
| [`external/`](https://github.com/microsoft/mxc/tree/v1.3.0/external) | 3 | External definitions, such as `windows-sdk/ProcessSecurityEnvironment.fbs` |

Inside `src/`, `mxc-sdk` holds 825 files (442 in `src`, 352 in `tests`), `testing` holds 550 (535 of them for fuzzing, mostly corpus), `tools` holds 30 and `ffi` holds 11. The workspace members are listed in [src/Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/Cargo.toml#L1-L17), which excludes `testing/fuzz`, and the workspace version is 1.3.0 ([src/Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/Cargo.toml#L40-L43)). `samples/` is a separate Cargo workspace ([samples/Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/samples/Cargo.toml)).

The crate source under [`src/mxc-sdk/src`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src) has three main parts:

- [`core/`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/core): everything that does not depend on one backend, such as `mxc_contract`, `mxc_common`, `mxc_engine`, `mxc_telemetry`, `mxc_pty`, `mxc_schema_support` and the Learning Mode modules.
- [`backends/`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/backends): one folder per backend: `process_container`, `isolation_session`, `wslc`, `windows_sandbox`, `w365agents`, `bubblewrap`, `lxc`, `seatbelt`, `hyperlight`, `nanvix` and `nvx`.
- [`bin/`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/bin): helper binaries, the Windows Sandbox daemon and guest and the WSLC daemon ([src/mxc-sdk/Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L30-L41)).

## Where is the code for …

| Part | Where | Notes |
|---|---|---|
| Executor entry points | [`src/tools/wxc`](https://github.com/microsoft/mxc/tree/v1.3.0/src/tools/wxc), [`src/tools/lxc`](https://github.com/microsoft/mxc/tree/v1.3.0/src/tools/lxc), [`src/tools/mxc_darwin`](https://github.com/microsoft/mxc/tree/v1.3.0/src/tools/mxc_darwin) | `wxc-exec` for Windows, `lxc-exec` for Linux, and the macOS executor |
| Parsing a request | [config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L727) | `load_mxc_request_from_json_with_options`; one-shot contracts go through `load_one_shot_request_from_contract` ([L153](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L153)) |
| Contract types and versions | [`core/mxc_contract`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/core/mxc_contract) | `published` (0.9.0-alpha, 1.0.0), `dev` (1.1.0-alpha) and the version registry ([registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/registry.rs#L248)); see [02 Contracts and schemas](02-contracts-and-schemas.md) |
| Contract adapters | [`config_contract_adapters`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_contract_adapters) | One folder per contract line: `v0_9`, `v1_0` and `dev` |
| Normalization | [common_request_ir.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/common_request_ir.rs) | The common form that every contract is mapped to ([schema-codegen.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/build-and-test/schema-codegen.md?plain=1#L44-L48)) |
| Engine and backend registry | [run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L59), [backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L99), [dispatch.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/dispatch.rs#L58) | `resolve_runner`, the list of backends, and `spawn_runner` |
| Experimental gate | [experimental.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/experimental.rs#L21) | `require_experimental_optin`, called from [run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L64) |
| ProcessContainer | [`backends/process_container`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/backends/process_container) | [base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L342) and [secenv.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/secenv.rs#L59); see [04 ProcessContainer](04-processcontainer.md) |
| Other backends | [`backends/`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/backends) | One folder each; see architecture 05 to 09 |
| FFI | [`src/ffi/mxc_ffi`](https://github.com/microsoft/mxc/tree/v1.3.0/src/ffi/mxc_ffi) | The C ABI (`mxc_run_json`, `mxc_spawn_json`, `mxc_run_state_aware_json` and others) that the SDKs call ([lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/src/lib.rs#L4-L35)) |
| Node binding | [`sdk/node/src`](https://github.com/microsoft/mxc/tree/v1.3.0/sdk/node/src) | `native-library.ts`, `bindings/` (koffi), `v1/container.ts` and the generated wire types in `generated/` |
| .NET binding | [`sdk/dotnet/Microsoft.Mxc.Sdk`](https://github.com/microsoft/mxc/tree/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk) | `Native/` (P/Invoke and `NativeLibraryResolver.cs`) and `V1/MxcContainer.cs` |
| Diagnostics, audit and telemetry | [`mxc_common`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/core/mxc_common), [`mxc_telemetry`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/core/mxc_telemetry) | `diagnostic.rs`, `audit.rs`, `mxc_error.rs`, `telemetry/`; see [12 Diagnostics and telemetry](12-diagnostics-and-telemetry.md) |
| Learning Mode | [`learning_mode_core`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/core/learning_mode_core), [`learning_mode_windows`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/core/learning_mode_windows) | `wxc-exec --audit` lives in [`src/tools/wxc/src/audit.rs`](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit.rs); see [11 Learning Mode internals](11-learning-mode-internals.md) |
| Schema generator | [`src/tools/mxc_schema_gen`](https://github.com/microsoft/mxc/tree/v1.3.0/src/tools/mxc_schema_gen) | Writes `schemas/` and the SDK wire types |

The upstream repository architecture document writes the file's path as `mxc_engine/src/backend_registry.rs` ([repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L58)); at `v1.3.0` the file is `src/mxc-sdk/src/core/mxc_engine/backend_registry.rs`, as linked above.

## Building

`build.bat` at the repository root builds everything on Windows: the Rust workspace, then copies the binaries into the SDK folders, then builds and packs the .NET SDK, builds the Node SDK and compiles its integration tests without running them ([build.bat](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L71-L216)). Its flags ([build.bat](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L273-L290)):

| Flag | Effect |
|---|---|
| `--debug`, `--release` | Build profile |
| `--x64`, `--arm64`, `--all` | Target architecture; `--all` builds both and a NuGet package |
| `--with-microvm` | Adds the `microvm` feature and bundles the signed NVX runtime (x64) |
| `--with-wslc` | Adds the `wslc` feature |
| `--with-isolation-session` | Adds the `isolation_session` feature |
| `--with-hyperlight` | Adds the `hyperlight` feature (x86_64 only) |

The flags map to Cargo features and .NET build properties in [build.bat](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L40-L51). The features are defined in [src/mxc-sdk/Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L43-L58): `default` is empty, and `wslc`, `isolation_session`, `microvm` and `hyperlight` each pull in the dependencies of one backend; `test-support`, `isosession-test-support` and `schema-gen` are for tests and code generation. The executors and the FFI crate each forward a subset of these features: `wxc` has no `schema-gen`, and `mxc_ffi` has no `microvm`, `hyperlight` or `schema-gen` ([wxc](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/Cargo.toml#L31-L39), [mxc_ffi](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/Cargo.toml#L22-L39)). On Linux and macOS, `build.sh` and `build-mac.sh` play the same role ([CONTRIBUTING.md](https://github.com/microsoft/mxc/blob/v1.3.0/CONTRIBUTING.md?plain=1#L206-L250)).

MXC's official build pipeline builds the released binaries with more features than a default build: `hyperlight isolation_session microvm wslc dotnetsdk` on Windows x64, the same without `dotnetsdk` on Windows Arm64, `hyperlight` for the Linux executor, and none on macOS ([1ES.Build.Stages.yml](https://github.com/microsoft/mxc/blob/v1.3.0/.azure-pipelines/templates/1ES.Build.Stages.yml#L17-L58)). `dotnetsdk` only generates the C# bindings of `mxc_ffi` ([build.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/build.rs#L4-L14)), and `build.bat` has no flag for it. So a build without the flags differs from the released one; [lab L400-06](../../../workshops/L400-06-build-from-source/README.md#19-compare-the-probes) compares their probes.

The toolchain is pinned to Rust 1.93 in [src/rust-toolchain.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/rust-toolchain.toml#L28-L31). With a newer Rust, the `wslc` feature has been seen to leave `wslcsdk.dll` in the build folder instead of next to the executable; [05 Setup](../05-setup.md#rust-backends-are-build-features) describes this and its workaround. `build.bat` also produces local SDK packages under `output\packages` ([sdk/dotnet/README.md](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/README.md?plain=1#L364-L369)).

## Tests

CONTRIBUTING lists the commands ([CONTRIBUTING.md](https://github.com/microsoft/mxc/blob/v1.3.0/CONTRIBUTING.md?plain=1#L297-L323)):

```text
cargo test -p mxc-sdk --lib
cargo test -p mxc-sdk --test 'wxc_e2e_tests_*'
npm test
```

| Kind | Where | When it runs |
|---|---|---|
| Unit tests | `#[cfg(test)]` modules and [`src/mxc-sdk/tests`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/tests) | Locally, with `cargo test` |
| Executor E2E tests | 11 files `src/mxc-sdk/tests/wxc_e2e_tests_e2e_*.rs`, one per backend or area | Locally, on a host that has the backend |
| Host test scripts | [`tests/scripts`](https://github.com/microsoft/mxc/tree/v1.3.0/tests/scripts), such as `run_examples.ps1` and `run_lxc_all_tests.sh` | After a local build |
| Schema code generation checks | `check-contract-codegen.js`, `validate-configs.js`, wire conformance tests and `check-schema-versions.js` | In CI ([schema-codegen.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/build-and-test/schema-codegen.md?plain=1#L131-L154)) |
| Fuzzing | [`src/testing/fuzz`](https://github.com/microsoft/mxc/tree/v1.3.0/src/testing/fuzz) | Locally with cargo-fuzz; daily in [Fuzz.Build.yml](https://github.com/microsoft/mxc/blob/v1.3.0/.azure-pipelines/Fuzz.Build.yml) |
| Scheduled validation | [Validation.Tests.Scheduled.yml](https://github.com/microsoft/mxc/blob/v1.3.0/.github/workflows/Validation.Tests.Scheduled.yml#L3-L16) | The nightly plan every day at 08:00 UTC, plus the weekly plan on Sunday ([L60-L79](https://github.com/microsoft/mxc/blob/v1.3.0/.github/workflows/Validation.Tests.Scheduled.yml#L60-L79)); not on PRs |

- Schemas and SDK wire types are generated from the Rust contract types with `cargo run -p mxc_schema_gen`; stable schemas are immutable, and CI fails if the generated files differ from the committed ones ([schema-codegen.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/build-and-test/schema-codegen.md?plain=1#L5-L57)).
- There are three fuzz targets: `config_parser`, `base64_decode` and `validator`. Fuzzing runs on Windows only and needs the nightly toolchain, for example `cargo +nightly fuzz run config_parser ..\..\tests\configs -- -max_total_time=30` ([fuzzing.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/build-and-test/fuzzing.md?plain=1#L11-L59)). The pipeline runs every day at 00:00 UTC with AddressSanitizer and submits to OneFuzz, which it skips for PRs ([fuzzing.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/build-and-test/fuzzing.md?plain=1#L74-L91)).
- The scheduled validation never builds from source: it tests the artifacts that the build jobs of the same workflow run produced, using the matrix in `scripts/ci/validation-test-matrix.json`. "Validation runs on a schedule, not on PRs." ([ci-validation-infrastructure.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/build-and-test/ci-validation-infrastructure.md?plain=1#L22-L32)).

## How a feature is added

The guide for contributors describes this order ([authoring-a-new-feature.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/authoring-a-new-feature.md?plain=1#L20-L34)):

1. An issue. Maintainers add `feature-accepted`, which the guide says is "not a release commitment".
2. A design or API review when needed, with specs in `designs/<issue-number>-<feature-name>/` ([L53-L71](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/authoring-a-new-feature.md?plain=1#L53-L71)).
3. Pull requests in order: contract, then backend, then SDK ([L166-L181](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/authoring-a-new-feature.md?plain=1#L166-L181)). A table helps find the existing path for each kind of change ([L183-L203](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/authoring-a-new-feature.md?plain=1#L183-L203)).
4. Functional tests on real hosts. "Unit or request-construction tests do not replace functional tests." ([L216-L217](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/authoring-a-new-feature.md?plain=1#L216-L217)).

The guide says that the published v1 SDKs never authorize experimental features and always pass the native `experimental` argument as off ([L155-L158](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/authoring-a-new-feature.md?plain=1#L155-L158)). That holds for the typed V1 APIs; the V1.Dev JSON APIs in the same packages have a separate experimental option ([09](09-experimental-backends.md)).

### How an OS feature reaches ProcessContainer

ProcessContainer passes a process security environment to `CreateProcessW` through `PROC_THREAD_ATTRIBUTE_SECURITY_ENVIRONMENT` ([process-container-adding-os-features.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/process-container-adding-os-features.md?plain=1#L24-L40)). A new OS feature starts in the FlatBuffers schema `external/windows-sdk/ProcessSecurityEnvironment.fbs`, from which bindings are generated ([L44-L62](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/process-container-adding-os-features.md?plain=1#L44-L62)). The backend then reports through `can_backend_service_request()` whether the host can serve the request ([L72-L83](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/process-container-adding-os-features.md?plain=1#L72-L83)). The guide lists the tests and the files to change ([L85-L112](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/process-container-adding-os-features.md?plain=1#L85-L112)).

## A first walk through the code

Follow one one-shot request from `wxc-exec` to `CreateProcessW`. The upstream request flow diagram is in [repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L66-L84).

```mermaid
flowchart TD
    A["wxc-exec main.rs: parse"] --> B["config_parser.rs: contract and adapter"]
    B --> C["run.rs: resolve_runner and experimental gate"]
    C --> D["base_container_runner.rs: for_request"]
    D --> E["secenv.rs: processmodel.dll"]
    E --> F["CreateProcessW"]
```

1. [main.rs L1262](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1262): `wxc-exec` hands the JSON to the parser. Read [01 Overview and layers](01-overview-and-layers.md) first.
2. [config_parser.rs L727](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L727): the version picks a contract, and its adapter produces the common request. See [02 Contracts and schemas](02-contracts-and-schemas.md) and [03 Policy model](03-policy-model.md).
3. [main.rs L1497](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1497) and [run.rs L59](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L59-L64): the engine picks a backend and applies the experimental gate.
4. [base_container_runner.rs L342](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L342): the ProcessContainer runner is built from the request.
5. [base_container_runner.rs L981](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L981-L984) and [secenv.rs L759](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/secenv.rs#L754-L765): `secenv` calls `CreateProcessSecurityEnvironment` ([secenv.rs L477](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/secenv.rs#L477)), an export of `processmodel.dll`, to create the security environment.
6. [base_container_runner.rs L1301](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L1301): `CreateProcessW` starts the workload. See [04 ProcessContainer](04-processcontainer.md).

`wxc-exec --debug` prints a section for each of these steps, as shown in [12 Diagnostics and telemetry](12-diagnostics-and-telemetry.md).

<!-- figure:A13 -->
![Figure A13: One request passes six steps in the code on its way to CreateProcessW](../../../assets/figures/en/first-walk.svg)

<details>
<summary>Description of Figure A13</summary>

The six steps of a one-shot ProcessContainer request from wxc-exec to CreateProcessW, as a table read from top to bottom. The columns are the step, the file and line of the code at v1.3.0, what happens there, and the number of this guide's architecture document that explains it. Step 1, receive: at line 1262 of wxc/src/main.rs, wxc-exec hands the JSON to the parser (01). Step 2, pick the contract: at line 727 of config\_parser.rs, the version picks a contract, and its adapter builds the common request (02, 03). Step 3, pick a backend: at line 1497 of wxc/src/main.rs and line 59 of mxc\_engine/run.rs, resolve\_runner picks a backend and applies the experimental gate (09). Step 4, build the runner: at line 342 of base\_container\_runner.rs, for\_request builds the ProcessContainer runner from the request (04). Step 5, create the environment: at line 981 of base\_container\_runner.rs and line 759 of secenv.rs, secenv calls CreateProcessSecurityEnvironment, an export of processmodel.dll, to create the security environment (04). Step 6, launch: at line 1301 of base\_container\_runner.rs, CreateProcessW starts the workload (04).

</details>
<!-- /figure:A13 -->

## What was verified

| What | Environment | Result |
|---|---|---|
| `git ls-files` counts per folder | The `v1.3.0` tag, read only | 2,662 files; the counts in the map above (2026-12-22) |
| Line numbers of the functions in the tables | The `v1.3.0` tag, read only | Each link points at the named function or call (2026-12-22) |
| `bash build.sh --debug` | WSL 2 (Ubuntu 24.04, x64) and GitHub's `ubuntu-24.04` and `ubuntu-24.04-arm` runners | Built `lxc-exec` and `libmxc_ffi.so`, and fmt and clippy passed, in 183 s in WSL 2 and 83 and 84 s on the runners. `./build.sh` is refused, because Git stores it without the executable bit ([lab L400-06](../../../workshops/L400-06-build-from-source/README.md#3-build-with-buildsh)) (2026-12-25) |
| `build.bat --debug --x64`, without and with `--with-isolation-session --with-hyperlight` | GitHub's `windows-latest` runner; the probes on Windows 11 Enterprise 26H2, build 26300.10191, x64 | Both built, in 339 and 301 s. On the PC, `wxc-exec --probe` of the build without the flags reported `isolationSessionAvailable` and `hyperlightAvailable` as `false`, where the released `wxc-exec` and the build with the flags reported `true` (2026-12-25) |
| `cargo test -p mxc-sdk --lib`, filtered to the environment tests of `bwrap_command.rs`, and the Bubblewrap characterization tests with `MXC_BWRAP_TESTS_REQUIRE_EXECUTION=1` | WSL 2 and GitHub's Linux runners | 14 and 16 tests passed. Without `lxc-exec`, all 16 characterization tests passed too, and 14 of them ran nothing (2026-12-25) |
| The full test suites, fuzzing, `cargo metadata` | Not run | Taken from the documents and files linked above |

## Summary

| Topic | Remember |
|---|---|
| Layout | `src/mxc-sdk` holds the core and the backends; `src/tools` the executors; `src/ffi` the C ABI; `sdk/` the Node and .NET SDKs. |
| A request | Parser, contract adapter, common request, engine and registry, experimental gate, backend runner. |
| Build | `build.bat` with `--with-…` flags that turn on Cargo features; Rust pinned to 1.93. |
| Tests | Unit and E2E tests locally; code generation checks and fuzzing in CI; functional validation on a schedule, not on PRs. |
| Features | Issue, design, contract, backend, SDK, functional tests on real hosts. |

## Next steps

- [Lab L400-06](../../../workshops/L400-06-build-from-source/README.md): build MXC from source and trace a request through these files.
- [01 Overview and layers](01-overview-and-layers.md)
- [04 ProcessContainer](04-processcontainer.md)
- [12 Diagnostics and telemetry](12-diagnostics-and-telemetry.md)
