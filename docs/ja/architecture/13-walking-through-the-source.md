# ソースコードの歩き方

[English](../../en/architecture/13-walking-through-the-source.md) | 日本語

> **レベル：** L300〜L400 · **読む時間：** 約 20 分 · **対象：** MXC v1.3.0

このページは、`v1.3.0` タグの時点の MXC のソースコードの地図です。各フォルダーに何があるか、リクエストの各部分を処理するコードがどこにあるか、プロジェクトのビルドとテストの方法、新しい機能がリポジトリの中をどう進むかを説明します。コードを読みたい人、バックエンドをデバッグしたい人、コントリビューションを準備したい人に向けています。手を動かす部分は[ラボ L400-06](../../../workshops/L400-06-build-from-source/README.ja.md)で扱います。そこでは MXC をソースからビルドし、リクエストがここで紹介するファイルを通る様子を追います。このページでは何もビルドしません。

## リポジトリの地図

`v1.3.0` のリポジトリが管理しているファイルは 2,662 個です（`git ls-files` で 2026-12-22 に数えました）。上流によるレイアウトの概要は [repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L9-L24) と [CONTRIBUTING.md](https://github.com/microsoft/mxc/blob/v1.3.0/CONTRIBUTING.md?plain=1#L195-L204) にあります。

| フォルダー | ファイル数 | 内容 |
|---|---|---|
| [`src/`](https://github.com/microsoft/mxc/tree/v1.3.0/src) | 1,419 | Rust のワークスペース。`mxc-sdk` クレート、実行ツールとツール類、FFI ライブラリ、テスト用の補助 |
| [`tests/`](https://github.com/microsoft/mxc/tree/v1.3.0/tests) | 679 | リクエストのファイル（`configs`、449）、ホストのテストスクリプト（`scripts`、136）、例、ポリシー、回帰テスト |
| [`sdk/`](https://github.com/microsoft/mxc/tree/v1.3.0/sdk) | 189 | Node SDK（`node`、106）と .NET SDK（`dotnet`、81） |
| [`samples/`](https://github.com/microsoft/mxc/tree/v1.3.0/samples) | 96 | Rust、TypeScript、C# のシナリオ別サンプル |
| [`docs/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs) | 85 | 利用者向けの文書、ポリシーのガイド、`development` の文書 |
| [`scripts/`](https://github.com/microsoft/mxc/tree/v1.3.0/scripts) | 66 | コード生成のチェックや検証のマトリックスなど、CI の補助 |
| [`.azure-pipelines/`](https://github.com/microsoft/mxc/tree/v1.3.0/.azure-pipelines) | 51 | ファジングのビルドを含む Azure Pipelines の定義 |
| [`.github/`](https://github.com/microsoft/mxc/tree/v1.3.0/.github) | 44 | 定期実行の検証を含む GitHub Actions のワークフロー |
| [`schemas/`](https://github.com/microsoft/mxc/tree/v1.3.0/schemas) | 9 | 生成された JSON Schema。`stable`（0.4.0-alpha〜1.0.0）と `dev`（1.1.0-alpha） |
| [`external/`](https://github.com/microsoft/mxc/tree/v1.3.0/external) | 3 | `windows-sdk/ProcessSecurityEnvironment.fbs` などの外部の定義 |

`src/` の中では、`mxc-sdk` が 825 個（`src` に 442 個、`tests` に 352 個）、`testing` が 550 個（そのうち 535 個がファジング用で、大半はコーパス）、`tools` が 30 個、`ffi` が 11 個です。ワークスペースのメンバーは [src/Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/Cargo.toml#L1-L17) にあり、`testing/fuzz` は除外されています。ワークスペースのバージョンは 1.3.0 です（[src/Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/Cargo.toml#L40-L43)）。`samples/` は別の Cargo ワークスペースです（[samples/Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/samples/Cargo.toml)）。

[`src/mxc-sdk/src`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src) にあるクレートのソースは、主に 3 つに分かれます。

- [`core/`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/core)：特定のバックエンドに依存しないもの。`mxc_contract`、`mxc_common`、`mxc_engine`、`mxc_telemetry`、`mxc_pty`、`mxc_schema_support`、Learning Mode のモジュールなどです。
- [`backends/`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/backends)：バックエンドごとのフォルダー。`process_container`、`isolation_session`、`wslc`、`windows_sandbox`、`w365agents`、`bubblewrap`、`lxc`、`seatbelt`、`hyperlight`、`nanvix`、`nvx` があります。
- [`bin/`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/bin)：補助のバイナリ。Windows Sandbox のデーモンとゲスト、WSLC のデーモンです（[src/mxc-sdk/Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L30-L41)）。

## どのコードがどこにあるか

| 部分 | 場所 | 補足 |
|---|---|---|
| 実行ツールの入り口 | [`src/tools/wxc`](https://github.com/microsoft/mxc/tree/v1.3.0/src/tools/wxc)、[`src/tools/lxc`](https://github.com/microsoft/mxc/tree/v1.3.0/src/tools/lxc)、[`src/tools/mxc_darwin`](https://github.com/microsoft/mxc/tree/v1.3.0/src/tools/mxc_darwin) | Windows 用の `wxc-exec`、Linux 用の `lxc-exec`、macOS 用の実行ツール |
| リクエストの解析 | [config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L727) | `load_mxc_request_from_json_with_options`。ワンショットの契約は `load_one_shot_request_from_contract` を通る（[L153](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L153)） |
| 契約の型とバージョン | [`core/mxc_contract`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/core/mxc_contract) | `published`（0.9.0-alpha、1.0.0）、`dev`（1.1.0-alpha）、バージョンの登録簿（[registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/registry.rs#L248)）。[02 契約とスキーマ](02-contracts-and-schemas.md) を参照 |
| 契約のアダプター | [`config_contract_adapters`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_contract_adapters) | 契約の系統ごとに `v0_9`、`v1_0`、`dev` のフォルダー |
| 正規化 | [common_request_ir.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/common_request_ir.rs) | どの契約もこの共通の形に変換される（[schema-codegen.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/build-and-test/schema-codegen.md?plain=1#L44-L48)） |
| エンジンとバックエンドの登録簿 | [run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L59)、[backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L99)、[dispatch.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/dispatch.rs#L58) | `resolve_runner`、バックエンドの一覧、`spawn_runner` |
| 実験的な機能の関門 | [experimental.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/experimental.rs#L21) | `require_experimental_optin`。[run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L64) から呼ばれる |
| ProcessContainer | [`backends/process_container`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/backends/process_container) | [base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L342) と [secenv.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/secenv.rs#L59)。[04 ProcessContainer](04-processcontainer.md) を参照 |
| ほかのバックエンド | [`backends/`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/backends) | それぞれ 1 つのフォルダー。アーキテクチャの 05〜09 を参照 |
| FFI | [`src/ffi/mxc_ffi`](https://github.com/microsoft/mxc/tree/v1.3.0/src/ffi/mxc_ffi) | SDK が呼ぶ C ABI（`mxc_run_json`、`mxc_spawn_json`、`mxc_run_state_aware_json` など）（[lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/src/lib.rs#L4-L35)） |
| Node のバインディング | [`sdk/node/src`](https://github.com/microsoft/mxc/tree/v1.3.0/sdk/node/src) | `native-library.ts`、`bindings/`（koffi）、`v1/container.ts`、`generated/` にある生成されたワイヤー型 |
| .NET のバインディング | [`sdk/dotnet/Microsoft.Mxc.Sdk`](https://github.com/microsoft/mxc/tree/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk) | `Native/`（P/Invoke と `NativeLibraryResolver.cs`）と `V1/MxcContainer.cs` |
| 診断、監査、テレメトリ | [`mxc_common`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/core/mxc_common)、[`mxc_telemetry`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/core/mxc_telemetry) | `diagnostic.rs`、`audit.rs`、`mxc_error.rs`、`telemetry/`。[12 診断とテレメトリ](12-diagnostics-and-telemetry.md) を参照 |
| Learning Mode | [`learning_mode_core`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/core/learning_mode_core)、[`learning_mode_windows`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/core/learning_mode_windows) | `wxc-exec --audit` は [`src/tools/wxc/src/audit.rs`](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit.rs) にある。[11 Learning Mode の内部](11-learning-mode-internals.md) を参照 |
| スキーマの生成ツール | [`src/tools/mxc_schema_gen`](https://github.com/microsoft/mxc/tree/v1.3.0/src/tools/mxc_schema_gen) | `schemas/` と SDK のワイヤー型を書き出す |

上流のリポジトリのアーキテクチャ文書は、このファイルのパスを `mxc_engine/src/backend_registry.rs` と書いています（[repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L58)）。`v1.3.0` での実際のパスは、上のリンクのとおり `src/mxc-sdk/src/core/mxc_engine/backend_registry.rs` です。

## ビルド

リポジトリの直下にある `build.bat` は、Windows ですべてをビルドします。Rust のワークスペースをビルドし、バイナリを SDK のフォルダーにコピーし、.NET SDK をビルドしてパッケージにし、Node SDK をビルドして、その統合テストを実行せずにコンパイルします（[build.bat](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L71-L216)）。フラグは次のとおりです（[build.bat](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L273-L290)）。

| フラグ | 効果 |
|---|---|
| `--debug`, `--release` | ビルドのプロファイル |
| `--x64`, `--arm64`, `--all` | 対象のアーキテクチャ。`--all` は両方と NuGet パッケージをビルドする |
| `--with-microvm` | `microvm` feature を加え、署名済みの NVX ランタイムを同梱する（x64） |
| `--with-wslc` | `wslc` feature を加える |
| `--with-isolation-session` | `isolation_session` feature を加える |
| `--with-hyperlight` | `hyperlight` feature を加える（x86_64 のみ） |

フラグと Cargo の feature や .NET のビルドプロパティとの対応は [build.bat](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L40-L51) にあります。feature は [src/mxc-sdk/Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L43-L58) で定義されています。`default` は空で、`wslc`、`isolation_session`、`microvm`、`hyperlight` はそれぞれ 1 つのバックエンドの依存関係を取り込みます。`test-support`、`isosession-test-support`、`schema-gen` はテストとコード生成のためのものです。実行ツールと FFI のクレートは、これらの feature の一部だけを引き継ぎます。`wxc` には `schema-gen` がなく、`mxc_ffi` には `microvm`、`hyperlight`、`schema-gen` がありません（[wxc](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/Cargo.toml#L31-L39)、[mxc_ffi](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/Cargo.toml#L22-L39)）。Linux と macOS では、`build.sh` と `build-mac.sh` が同じ役割を担います（[CONTRIBUTING.md](https://github.com/microsoft/mxc/blob/v1.3.0/CONTRIBUTING.md?plain=1#L206-L250)）。

MXC の公式のビルドパイプラインは、既定のビルドより多くの feature を付けて、リリースするバイナリをビルドします。Windows x64 では `hyperlight isolation_session microvm wslc dotnetsdk`、Windows Arm64 ではそこから `dotnetsdk` を除いたもの、Linux の実行ツールでは `hyperlight` を付け、macOS では何も付けません（[1ES.Build.Stages.yml](https://github.com/microsoft/mxc/blob/v1.3.0/.azure-pipelines/templates/1ES.Build.Stages.yml#L17-L58)）。`dotnetsdk` は `mxc_ffi` の C# のバインディングを生成するだけで（[build.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/build.rs#L4-L14)）、`build.bat` にはこれを付けるフラグがありません。そのため、フラグを付けずにビルドしたものは、リリース版と違います。両者のプローブは、[ラボ L400-06](../../../workshops/L400-06-build-from-source/README.ja.md#19-プローブを比べる)で比べます。

ツールチェーンは [src/rust-toolchain.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/rust-toolchain.toml#L28-L31) で Rust 1.93 に固定されています。これより新しい Rust では、`wslc` feature を使うと `wslcsdk.dll` が実行ファイルの隣ではなくビルド用のフォルダーに残ることが確認されています。この問題と回避策は [05 セットアップ](../05-setup.md#rustバックエンドはビルド時の-feature-で選ぶ) で説明しています。`build.bat` は、ローカル用の SDK パッケージも `output\packages` に作ります（[sdk/dotnet/README.md](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/README.md?plain=1#L364-L369)）。

## テスト

コマンドは CONTRIBUTING にまとまっています（[CONTRIBUTING.md](https://github.com/microsoft/mxc/blob/v1.3.0/CONTRIBUTING.md?plain=1#L297-L323)）。

```text
cargo test -p mxc-sdk --lib
cargo test -p mxc-sdk --test 'wxc_e2e_tests_*'
npm test
```

| 種類 | 場所 | 実行のタイミング |
|---|---|---|
| 単体テスト | `#[cfg(test)]` モジュールと [`src/mxc-sdk/tests`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/tests) | ローカルで `cargo test` を使って |
| 実行ツールの E2E テスト | `src/mxc-sdk/tests/wxc_e2e_tests_e2e_*.rs` の 11 ファイル。バックエンドや領域ごとに 1 つ | ローカルで、そのバックエンドがあるホストで |
| ホストのテストスクリプト | [`tests/scripts`](https://github.com/microsoft/mxc/tree/v1.3.0/tests/scripts)。`run_examples.ps1` や `run_lxc_all_tests.sh` など | ローカルでビルドしたあと |
| スキーマのコード生成のチェック | `check-contract-codegen.js`、`validate-configs.js`、ワイヤーの適合テスト、`check-schema-versions.js` | CI で（[schema-codegen.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/build-and-test/schema-codegen.md?plain=1#L131-L154)） |
| ファジング | [`src/testing/fuzz`](https://github.com/microsoft/mxc/tree/v1.3.0/src/testing/fuzz) | ローカルでは cargo-fuzz で。CI では [Fuzz.Build.yml](https://github.com/microsoft/mxc/blob/v1.3.0/.azure-pipelines/Fuzz.Build.yml) で毎日 |
| 定期実行の検証 | [Validation.Tests.Scheduled.yml](https://github.com/microsoft/mxc/blob/v1.3.0/.github/workflows/Validation.Tests.Scheduled.yml#L3-L16) | 毎日 08:00（UTC）に nightly のプラン、日曜にはさらに weekly のプラン（[L60-L79](https://github.com/microsoft/mxc/blob/v1.3.0/.github/workflows/Validation.Tests.Scheduled.yml#L60-L79)）。PR では実行しない |

- スキーマと SDK のワイヤー型は、Rust の契約の型から `cargo run -p mxc_schema_gen` で生成します。安定版のスキーマは変更できず、生成したファイルがコミット済みのものと違えば CI が失敗します（[schema-codegen.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/build-and-test/schema-codegen.md?plain=1#L5-L57)）。
- ファジングの対象は `config_parser`、`base64_decode`、`validator` の 3 つです。ファジングは Windows でだけ動き、nightly のツールチェーンが必要です。たとえば `cargo +nightly fuzz run config_parser ..\..\tests\configs -- -max_total_time=30` のように実行します（[fuzzing.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/build-and-test/fuzzing.md?plain=1#L11-L59)）。パイプラインは毎日 00:00 UTC に AddressSanitizer 付きで実行され、結果を OneFuzz に送ります。PR ではこの送信を省きます（[fuzzing.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/build-and-test/fuzzing.md?plain=1#L74-L91)）。
- 定期実行の検証は、ソースからビルドしません。同じワークフローの実行でビルドのジョブが作った成果物を、`scripts/ci/validation-test-matrix.json` のマトリックスに従ってテストします。文書には「Validation runs on a schedule, not on PRs.」（検証は PR ではなく定期的に実行する）とあります（[ci-validation-infrastructure.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/build-and-test/ci-validation-infrastructure.md?plain=1#L22-L32)）。

## 機能が追加される流れ

コントリビューター向けのガイドは、次の順序を示しています（[authoring-a-new-feature.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/authoring-a-new-feature.md?plain=1#L20-L34)）。

1. Issue を作る。メンテナーが `feature-accepted` を付けますが、ガイドはこれを「not a release commitment」（リリースの約束ではない）としています。
2. 必要に応じて設計や API のレビューを受ける。仕様は `designs/<issue-number>-<feature-name>/` に置きます（[L53-L71](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/authoring-a-new-feature.md?plain=1#L53-L71)）。
3. 契約、バックエンド、SDK の順に PR を出す（[L166-L181](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/authoring-a-new-feature.md?plain=1#L166-L181)）。変更の種類ごとに既存の経路を探すための表があります（[L183-L203](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/authoring-a-new-feature.md?plain=1#L183-L203)）。
4. 実際のホストで機能テストを行う。ガイドには「Unit or request-construction tests do not replace functional tests.」（単体テストやリクエストを組み立てるテストは、機能テストの代わりにならない）とあります（[L216-L217](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/authoring-a-new-feature.md?plain=1#L216-L217)）。

ガイドは、公開済みの v1 SDK は実験的な機能を許可せず、ネイティブの `experimental` 引数を常にオフで渡すとしています（[L155-L158](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/authoring-a-new-feature.md?plain=1#L155-L158)）。これは型付きの V1 API に当てはまります。同じパッケージにある V1.Dev の JSON API には、別に実験用オプションがあります（[09](09-experimental-backends.md)）。

### OS の機能が ProcessContainer に届くまで

ProcessContainer は、`PROC_THREAD_ATTRIBUTE_SECURITY_ENVIRONMENT` を使ってプロセスのセキュリティ環境を `CreateProcessW` に渡します（[process-container-adding-os-features.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/process-container-adding-os-features.md?plain=1#L24-L40)）。新しい OS の機能は、FlatBuffers のスキーマ `external/windows-sdk/ProcessSecurityEnvironment.fbs` から始まり、そこからバインディングが生成されます（[L44-L62](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/process-container-adding-os-features.md?plain=1#L44-L62)）。次に、バックエンドが `can_backend_service_request()` で、ホストがそのリクエストに応えられるかどうかを報告します（[L72-L83](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/process-container-adding-os-features.md?plain=1#L72-L83)）。テストと変更するファイルの一覧もガイドにあります（[L85-L112](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/process-container-adding-os-features.md?plain=1#L85-L112)）。

## 最初にコードを読む順序

ワンショットのリクエストを 1 つ、`wxc-exec` から `CreateProcessW` まで追いかけます。上流によるリクエストの流れの図は [repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L66-L84) にあります。

```mermaid
flowchart TD
    A["wxc-exec main.rs：解析"] --> B["config_parser.rs：契約とアダプター"]
    B --> C["run.rs：resolve_runner と実験的な機能の関門"]
    C --> D["base_container_runner.rs：for_request"]
    D --> E["secenv.rs：processmodel.dll"]
    E --> F["CreateProcessW"]
```

1. [main.rs L1262](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1262)：`wxc-exec` が JSON をパーサーに渡します。先に [01 全体像とレイヤー](01-overview-and-layers.md) を読んでください。
2. [config_parser.rs L727](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L727)：バージョンから契約が決まり、そのアダプターが共通のリクエストを作ります。[02 契約とスキーマ](02-contracts-and-schemas.md) と [03 ポリシーモデル](03-policy-model.md) を参照してください。
3. [main.rs L1497](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1497) と [run.rs L59](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L59-L64)：エンジンがバックエンドを選び、実験的な機能の関門を通します。
4. [base_container_runner.rs L342](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L342)：リクエストから ProcessContainer のランナーを組み立てます。
5. [base_container_runner.rs L981](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L981-L984) と [secenv.rs L759](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/secenv.rs#L754-L765)：`secenv` が `processmodel.dll` の `CreateProcessSecurityEnvironment`（[secenv.rs L477](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/secenv.rs#L477)）を呼び、セキュリティ環境を作ります。
6. [base_container_runner.rs L1301](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L1301)：`CreateProcessW` がワークロードを起動します。[04 ProcessContainer](04-processcontainer.md) を参照してください。

`wxc-exec --debug` は、これらの段階ごとにセクションを出力します。[12 診断とテレメトリ](12-diagnostics-and-telemetry.md) に例があります。

<!-- figure:A13 -->
![図 A13：1 つのリクエストは、コードの 6 つの段を通って CreateProcessW に届く](../../../assets/figures/ja/first-walk.svg)

<details>
<summary>図 A13 の説明</summary>

ProcessContainer のワンショットのリクエストが、wxc-exec から CreateProcessW に届くまでの 6 つの段を、上から順に表にした図。列は、段、v1.3.0 のコードのファイルと行、そこですること、詳しく説明している本ガイドのアーキテクチャ文書の番号。1 は受け取る段で、wxc/src/main.rs の 1262 行で、wxc-exec が JSON をパーサーに渡す（01）。2 は契約を選ぶ段で、config\_parser.rs の 727 行で、版で契約が決まり、そのアダプターが共通のリクエストを作る（02、03）。3 はバックエンドを選ぶ段で、wxc/src/main.rs の 1497 行と mxc\_engine/run.rs の 59 行で、resolve\_runner がバックエンドを選び、実験的な機能の関門を通す（09）。4 はランナーを組む段で、base\_container\_runner.rs の 342 行で、for\_request がリクエストから ProcessContainer のランナーを作る（04）。5 は環境を作る段で、base\_container\_runner.rs の 981 行と secenv.rs の 759 行で、secenv が processmodel.dll の CreateProcessSecurityEnvironment を呼び、セキュリティ環境を作る（04）。6 は起動する段で、base\_container\_runner.rs の 1301 行で、CreateProcessW がワークロードを起動する（04）。

</details>
<!-- /figure:A13 -->

## 検証した内容

| 内容 | 環境 | 結果 |
|---|---|---|
| フォルダーごとの `git ls-files` の件数 | `v1.3.0` タグ（読み取りのみ） | 2,662 ファイル。件数は上の地図のとおり（2026-12-22） |
| 表に挙げた関数の行番号 | `v1.3.0` タグ（読み取りのみ） | どのリンクも、名前を挙げた関数や呼び出しを指している（2026-12-22） |
| `bash build.sh --debug` | WSL 2（Ubuntu 24.04、x64）と、GitHub の `ubuntu-24.04` と `ubuntu-24.04-arm` のランナー | `lxc-exec` と `libmxc_ffi.so` がビルドされ、fmt と clippy も成功した。WSL 2 で 183 秒、ランナーで 83 秒と 84 秒。Git が実行ビットなしで保存しているため、`./build.sh` は拒否される（[ラボ L400-06](../../../workshops/L400-06-build-from-source/README.ja.md#3-buildsh-でビルドする)）（2026-12-25） |
| `build.bat --debug --x64`。`--with-isolation-session --with-hyperlight` なしとあり | GitHub の `windows-latest` のランナー。プローブは Windows 11 Enterprise 26H2, build 26300.10191, x64 | どちらもビルドでき、339 秒と 301 秒かかった。PC では、フラグなしのビルドの `wxc-exec --probe` が `isolationSessionAvailable` と `hyperlightAvailable` を `false` と報告し、リリース版の `wxc-exec` とフラグ付きのビルドは `true` と報告した（2026-12-25） |
| `bwrap_command.rs` の環境変数のテストに絞った `cargo test -p mxc-sdk --lib` と、`MXC_BWRAP_TESTS_REQUIRE_EXECUTION=1` を付けた Bubblewrap の仕様化テスト | WSL 2 と、GitHub の Linux のランナー | 14 と 16 のテストが成功した。`lxc-exec` がなくても仕様化テストは 16 がすべて成功したが、そのうち 14 は何も実行しなかった（2026-12-25） |
| テスト一式、ファジング、`cargo metadata` | 実行していない | 上にリンクした文書とファイルによる |

## まとめ

| 項目 | 覚えておくこと |
|---|---|
| レイアウト | `src/mxc-sdk` にコアとバックエンド、`src/tools` に実行ツール、`src/ffi` に C ABI、`sdk/` に Node と .NET の SDK がある。 |
| リクエスト | パーサー、契約のアダプター、共通のリクエスト、エンジンと登録簿、実験的な機能の関門、バックエンドのランナーの順に進む。 |
| ビルド | `build.bat` の `--with-…` フラグで Cargo の feature を有効にする。Rust は 1.93 に固定。 |
| テスト | 単体テストと E2E テストはローカルで。コード生成のチェックとファジングは CI で。機能の検証は PR ではなく定期実行で。 |
| 機能の追加 | Issue、設計、契約、バックエンド、SDK、実際のホストでの機能テストの順。 |

## 次のステップ

- [ラボ L400-06](../../../workshops/L400-06-build-from-source/README.ja.md)：MXC をソースからビルドし、リクエストがこれらのファイルを通る様子を追います。
- [01 全体像とレイヤー](01-overview-and-layers.md)
- [04 ProcessContainer](04-processcontainer.md)
- [12 診断とテレメトリ](12-diagnostics-and-telemetry.md)
