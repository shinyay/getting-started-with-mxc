# 全体像とレイヤー

[English](../../en/architecture/01-overview-and-layers.md) | 日本語

> **レベル：** L300〜L400 · **読む時間：** 約 20 分 · **対象：** MXC v1.3.0

このページは、アーキテクチャの文書群の入口です。MXC のソースコードが crate、実行ツール、SDK にどう分かれているか、そして 1 つのリクエストが JSON から封じ込められたプロセスになるまでの流れを説明します。[02 基本概念](../02-core-concepts.md#4-つの層) の 4 つの層を知っていて、[05 MXC の環境の準備](../05-setup.md) のとおりにリクエストを実行したことがある読者を想定しています。各節では、処理を担う関数を v1.3.0 のソースコードの行へのリンクとともに示します。

アーキテクチャの文書：

- [01 全体像とレイヤー](01-overview-and-layers.md)：このページです。
- [02 契約とスキーマ](02-contracts-and-schemas.md)：リクエストの JSON と、契約のバージョン管理。
- [03 ポリシーモデル](03-policy-model.md)：ファイルシステム、ネットワーク、UI のポリシーと、各バックエンドでの適用のしかた。
- [04 ProcessContainer](04-processcontainer.md)：BaseContainer による Windows のプロセスの分離。
- [05 IsolationSession](05-isolationsession.md)：Windows の分離セッションでワークロードを実行する仕組み。
- [06 WSLc](06-wslc.md)：WSL を使って Windows 上で動かす Linux のコンテナー。
- [07 Linux のバックエンド](07-linux-backends.md)：Bubblewrap と LXC。
- [08 macOS のバックエンド](08-macos-backend.md)：macOS の Seatbelt のサンドボックスのプロファイルと、Seatbelt での Learning Mode。
- [09 実験的なバックエンド](09-experimental-backends.md)：MicroVM（NVX）、Windows Sandbox、Hyperlight、Windows 365 for Agents、Nanvix と、コードの上で「実験的」が意味すること。
- [10 ライフサイクルと入出力](10-lifecycle-and-io.md)：複数の呼び出しにまたがるコンテナーのライフサイクルと、ワークロードの入出力のつなぎ方。
- [11 Learning Mode の内部](11-learning-mode-internals.md)：拒否されたアクセスを記録し、調整済みのポリシーに変える仕組み。
- [12 診断とテレメトリ](12-diagnostics-and-telemetry.md)：JSON のエラーと警告、`--debug` の出力、監査レコード、Windows のテレメトリ。
- [13 ソースコードの歩き方](13-walking-through-the-source.md)：ソースツリーの地図と、MXC のビルドとテストの方法。

## リポジトリの構成

MXC は 1 つの Rust のワークスペースと、その Rust のコードを包む TypeScript と C# の SDK でできています（[repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L5-L24)）。ワークスペースのメンバーは [src/Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/Cargo.toml#L1-L16) に並んでいます。

| パス | 内容 |
|---|---|
| `src/mxc-sdk` | `mxc-sdk` crate。公開されている Rust の SDK であり、共通部分、エンジン、すべてのバックエンドもここに含まれます |
| `src/ffi/mxc_ffi` | `mxc_ffi`。Node と .NET の SDK が読み込む C の ABI です |
| `src/tools/wxc`、`src/tools/lxc`、`src/tools/mxc_darwin` | 実行ツールの `wxc-exec`（Windows）、`lxc-exec`（Linux）、`mxc-exec-mac`（macOS） |
| `src/tools/*`（そのほか） | `mxc_schema_gen`、`wslc_gateway`、`mxc_diagnostic_console` などの補助ツール |
| `src/testing/*` | エンドツーエンドのテストで使うテスト用のドライバーとプロキシ |
| `sdk/node`、`sdk/dotnet` | TypeScript と C# の SDK |

共通部分、エンジン、バックエンドは `mxc-sdk` の中のモジュールで、別々の crate ではありません。`mxc_common` はリクエストのモデル、解析、正規化、検証の土台で、`mxc_engine` がディスパッチを受け持ち、バックエンドは `src/mxc-sdk/src/backends/` の下にあります（[repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L26-L56)）。実行ツールのバイナリは、各ツールのマニフェストで宣言されています。たとえば [`wxc-exec`](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/Cargo.toml#L8-L10)、[`lxc-exec`](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/Cargo.toml#L8-L10)、[`mxc-exec-mac`](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/mxc_darwin/Cargo.toml#L8-L10) です。

## レイヤーとリクエストの流れ

どのクライアントから呼んでも、コードの中では同じ道筋をたどります。リポジトリにはこの流れの図があります（[repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L66-L84)）。次の図は、同じ流れに関数名を添えたものです。

```mermaid
flowchart TD
    A["リクエストの JSON<br/>（契約のバージョンを厳密に指定）"] --> B["probe_version<br/>parse_exact_mxc_request_json"]
    B --> C["バージョンごとのアダプター<br/>（v0_9、v1_0、dev）"]
    C --> D["CommonRequestIR<br/>（非公開）"]
    D --> E["normalize_common_request_ir<br/>validator"]
    E --> F["ExecutionRequest"]
    F --> G["mxc_engine：resolve_runner / spawn_runner<br/>実験的なバックエンドの確認"]
    G --> H["バックエンドのランナー<br/>（ProcessContainer、Bubblewrap など）"]
    H --> I["OS の仕組み<br/>（PSEC、名前空間、Seatbelt など）"]
```

| 段階 | 実装の場所 |
|---|---|
| `version` フィールドだけを読む | [`probe_version`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/version.rs#L67-L86) |
| そのバージョン専用のパーサーで解析する | [`parse_exact_mxc_request_json`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L619-L625) |
| ワンショットの文書を `ExecutionRequest` にする | [`load_one_shot_request`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L649-L672) |
| バージョンに依存しない `CommonRequestIR` を正規化する | [`normalize_common_request_ir`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1441-L1463)。`ExecutionRequest` は [L1794-L1797](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1794-L1797) で組み立てます |
| すべてのバックエンドに共通する規則を確かめる | [`validate_common`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/validator.rs#L147-L175) |
| `containment` を具体的なバックエンドに対応づける | [models.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L90-L138) |
| 完了まで実行するランナーを選ぶ | [`resolve_runner`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L48-L74) |
| ストリーミング用のランナーを選ぶ | [`spawn_runner`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/dispatch.rs#L50-L99) |
| オプトインのない実験的なバックエンドを拒否する | [`require_experimental_optin`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/experimental.rs#L19-L33) |

`ExecutionRequest` は、正規化されてバージョンに依存しなくなったリクエストで、すべてのバックエンドがこれを受け取ります（[models.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L1068-L1116)）。解析は共通ですが、適用は各バックエンドの役割です（[repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L55-L56)）。流れの前半にあたる解析は [02 契約とスキーマ](02-contracts-and-schemas.md) で詳しく説明します。ライフサイクルの `phase` を持つリクエストは状態を持つ処理の別の経路を通ります。こちらは [10 ライフサイクルと入出力](10-lifecycle-and-io.md)で説明します。

## 各クライアントがエンジンに届くまで

クライアントは 4 種類あり、どれも同じエンジンにたどり着きます（[repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L90-L133)）。

<!-- figure:A01 -->
![図 A01：4 種類のクライアントは、入り口が違っても同じエンジンに届く](../../../assets/figures/ja/clients-and-engine.svg)

<details>
<summary>図 A01 の説明</summary>

4 種類のクライアントが、左から中央の 1 つの箱へ集まる図。左には入り口を 4 つ積んである。いちばん上の Rust SDK（mxc-sdk クレート）はプロセス内で動き、run、spawn、spawn\_with\_pty がエンジンを直接呼ぶ。Node SDK（@microsoft/mxc-sdk）は mxc\_ffi を読み込み、対応状況の確認と ProcessContainer の PTY では同梱の実行ツールも起動する。.NET SDK（Microsoft.Mxc.Sdk）も mxc\_ffi を読み込む。型付きの V1 は experimental に 0 を渡し、V1.Dev は呼び出し側の指定を渡す。いちばん下の実行ツール（wxc-exec、lxc-exec、mxc-exec-mac）は、リクエストのファイルを読む別のプログラムで、--experimental を受け取る。--operation を受け取るのは wxc-exec だけ。4 本の矢印が集まる中央の強調した箱は、1 つのパーサーと 1 つのエンジンで、mxc-sdk の中の mxc\_common と mxc\_engine にあたる。中の流れは probe\_version、版ごとのパーサー、アダプター、CommonRequestIR、ExecutionRequest の順。resolve\_runner は、実験的なバックエンドの許可を確かめてから、ホストのバックエンドを選ぶ。中央から右へ出る矢印の先はバックエンドのランナーで、Windows は ProcessContainer、IsolationSession、WSLc、Linux は Bubblewrap と LXC、macOS は Seatbelt。実験的なバックエンドは許可したときだけ使われる。その下の注は、リクエストは自分を許可できないこと。mxc\_ffi は experimental と dry-run を、リクエストの JSON とは別の引数で受け取る。

</details>
<!-- /figure:A01 -->

| クライアント | エンジンへの届き方 | ソース |
|---|---|---|
| Rust の SDK | 同じプロセスの中で、`run`、`spawn`、`spawn_with_pty` がエンジンを直接呼びます | [lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/lib.rs#L4-L19) |
| Node の SDK | `mxc_ffi` を読み込み、`mxc_run_json` などのエクスポートを呼びます | [run.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/bindings/run.ts#L64-L87) |
| .NET の SDK | `NativeMethods.mxc_run_json` を通して `mxc_ffi` を読み込みます | [MxcContainer.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/MxcContainer.cs#L202-L216) |
| 実行ツール | 別のプログラムで、ファイルや引数を解析してエンジンを呼びます | [main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1255-L1286) |

`mxc_ffi` が受け付けるのは、バージョンを厳密に指定したリクエストの JSON だけです。実験的なバックエンドを許可するかどうかと、ドライランかどうかは別の整数の引数で渡すので、リクエストの文書が自分自身に実験的なアクセスを許可することはできません（[mxc_ffi lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/src/lib.rs#L26-L35)）。[`mxc_run_json`](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/src/lib.rs#L380-L413) を見ると、2 番目の引数が `experimental` です。.NET の型付きの V1 API は常に `0` を渡し、V1.Dev の `RunJson` は呼び出し側が experimental のオプションを設定したときだけ `1` を渡します（[V1.Dev MxcContainer.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/Dev/MxcContainer.cs#L18-L27)）。

Node の SDK は、いくつかの場面で実行ツールを自分で実行します。`getPlatformSupport()` の例は [02 基本概念](../02-core-concepts.md#4-つの層) で説明しました。ProcessContainer の PTY のセッションもその 1 つで、node-pty の下で `wxc-exec --config-env` を使ってリクエストを起動します（[process-container-pty.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/bindings/process-container-pty.ts#L154-L171)）。そのため npm のパッケージ `@microsoft/mxc-sdk` には `bin/<arch>/` の下に実行ツールが含まれていて、SDK はまずそこを探します（[platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L1094-L1100)）。リポジトリのバインディングの図にも、TypeScript の SDK から実行ツールへの線と `mxc_ffi` への線の両方があります（[repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L103-L124)）。

## バックエンドのレジストリとバックエンドの選択

エンジンはバックエンドの一覧を 1 つの表 [`BACKENDS`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L34-L95) で管理していて、それぞれに `experimental` のフラグがあります。この分類は、契約がそのバックエンドを公開しているか、どの Cargo の機能（feature）でビルドしたか、ホストで動かせるか、の 3 つとは独立しています（[backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L4-L8)）。

| v1.3.0 での分類 | バックエンド |
|---|---|
| 安定版 | ProcessContainer、WSLc、LXC、`vm`（抽象的なインテント）、IsolationSession、Seatbelt、Bubblewrap |
| 実験的 | MicroVM、Hyperlight、Windows Sandbox、Windows 365 for Agents |

つまり、レジストリで安定版のバックエンドでも、ホストによっては失敗します。どの確認で止まるかによって、エラーが変わります。

- **実験的なバックエンドでオプトインがない場合：** `resolve_runner` はホストごとの処理より先に `require_experimental_optin` を呼び、結果は `backend_unavailable` になります（[run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L48-L74)）。オプトインのしかたは [09 実験的なバックエンド](09-experimental-backends.md#v130-での実験的の意味)で説明します。
- **ビルドに含まれていない場合：** WSLc と IsolationSession には `wslc` と `isolation_session` の機能が必要です。機能がないとき、ワンショットのリクエストは "Rebuild with --features …" というメッセージとともに `unsupported_containment` を返します（[run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L204-L223)、[L267-L281](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L267-L281)）。一方、ライフサイクルのリクエストは、検査も含めて `backend_unavailable` を返し、メッセージは "the WSLc backend is not available in this build (compiled without the `wslc` feature)" です（[state_aware.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/state_aware.rs#L37-L51)、[L155-L160](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/state_aware.rs#L155-L160)）。エラーの表では、ビルドに含まれていないバックエンドは `unsupported_containment` になっています（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L885)）。ライフサイクルの場合の動きは、Rust の SDK を既定の機能で使う [L200-05](../../../workshops/L200-05-pre-run-checks/README.ja.md) で確かめられます。
- **MicroVM は例外：** Windows で、`microvm` の機能を付けずにビルドした場合や、x64 以外の CPU 向けにビルドした場合は、代わりに `backend_unavailable` を返します。メッセージは "MicroVM requires Windows x64 and a build with --features microvm" です（[run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L236-L248)）。
- **ホストが違う場合：** Windows で LXC、Bubblewrap、Seatbelt を選ぶと `unsupported_containment` になります。MXC がほかのバックエンドに切り替えて実行することはありません（[run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L224-L235)）。

抽象的なインテントは、ホストごとに解決されます（[models.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L99-L137)）。`process` は Windows では ProcessContainer、Linux では Bubblewrap、macOS では Seatbelt になり、`vm` は Windows では Windows Sandbox になります。Windows ではそのあと [`resolve_runner_inner_windows`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L185-L283) がランナーを作ります。ProcessContainer のランナーは `BaseContainerRunner` です。ほかに、WSLc、Windows Sandbox、IsolationSession のランナーと、MicroVM 用の NVX のランナーがあります。NVX のランナーは、`microvm` の機能を付けた x64 のビルドにだけ含まれます。Linux と macOS の選択は [L290-L320](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L290-L320) と [L327-L346](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L327-L346) にあります。Linux と macOS での実行の流れは、それぞれ [07 Linux のバックエンド](07-linux-backends.md) と [08 macOS のバックエンド](08-macos-backend.md#実行の流れ)で追っています。OS ごとの既定のバックエンドは [MXC の README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L53-L59) にも載っています。

## ビルドの機能

追加の依存関係が必要なバックエンドは、`mxc-sdk` の Cargo の機能で切り替えます（[Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L43-L58)）。既定の機能は空で、任意の機能は `wslc`、`isolation_session`、`microvm`、`hyperlight`、`schema-gen` です。Windows の実行ツールは、バックエンドの 4 つの機能を `mxc-sdk` に引き渡し（[wxc の Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/Cargo.toml#L31-L39)）、Rust の SDK はどのバックエンドにどの機能が必要かを説明しています（[lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/lib.rs#L34-L55)）。機能を有効にするとバックエンドを使えるようになりますが、それで安定版になるわけではなく、実験的なバックエンドが許可されるわけでもありません。ビルドのコマンドと機能の一覧は、[13 ソースコードの歩き方](13-walking-through-the-source.md)で扱います。

## 実行ツールで見えること

実行ツールを使うと、これらのレイヤーを外から最も手軽に観察できます。`wxc-exec` のヘルプには、レイヤーに対応するオプションが並んでいます。

```powershell
wxc-exec.exe --help
```

```text
Windows Container Executor

Usage: wxc-exec.exe [OPTIONS] [CONFIG_PATH] [-- <COMMAND>...]
```

オプションのうち、`--experimental`（"Enable experimental features"）は、エンジンが確認するオプトインです。`--dry-run`（"Parse and validate config then exit without executing"）を付けると、解析のあとで止まります。`--operation` はライフサイクルの操作を選び、`--probe` はホストの ProcessContainer が何を適用できるかを報告します。ヘルプによると、プローブはプロセスを起動せずに JSON を出力します。

```powershell
wxc-exec.exe --probe
```

```text
{
  "tier": "base-container",
  "needsDaclAugmentation": false,
  "warnings": [],
  "probes": {
    "baseContainerApiPresent": true,
    "nativeCaptureAvailable": true,
    "guardedCaptureAvailable": false,
    "bfscfgPresent": false,
    "bfsCompiledIn": false,
    "baseContainerSupportsDenyPaths": true,
    "baseContainerSupportsEnumeratePaths": true,
    "baseContainerSupportsIngressHostLoopbackAllow": true,
    "baseContainerSupportsIdentitylessLoopbackProxy": true,
    "isolationSessionAvailable": true,
    "hyperlightAvailable": true,
    "uiCapabilities": {
```

上の出力は `uiCapabilities` で切っています。このホストでは、その後に続く 10 個の UI のケーパビリティがすべて `true` でした。実行の段階を見るには、最小限のリクエストを `hello.json` として保存し、`--debug` を付けて実行します。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "cmd.exe /c echo hello"
  }
}
```

```powershell
wxc-exec.exe --debug hello.json
```

```text
SECTION: Request simplified
Script code length: 21
Working directory:
Script timeout: 0
Container name: (assigned by the backend)
▶ SECTION: Backend runner 'BaseContainer'
▶ SECTION: Build sandbox spec
process security environment spec built (PSEC 1.0, 80 bytes)
▶ SECTION: Load API
▶ SECTION: Launch process
working directory: C:\ (from drive-root fallback (no usable process.cwd or policy directory))
STDIO mode: passthrough (forwarding parent handles to child)
launching: cmd.exe /c echo hello
identity: <process-security-environment>
process security environment created (processmodel.dll)
process created (PID: 50232)
hello
Runner completed in 6498ms
Exit code: 0 (0x00000000)
```

セクションはレイヤーの順に並んでいます。"Request simplified" は、`wxc-exec` が解析と正規化を終え、`resolve_runner` を呼ぶ直前に出力します（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1470-L1497)）。"Backend runner 'BaseContainer'" は `resolve_runner` が選んだランナーで、"Build sandbox spec" は `BaseContainerRunner` がリクエストを PSEC の仕様に変換する段階です（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L702)）。PID と時間は実行のたびに変わります。`--log-file` を付けると、`wxc-exec` は秘密情報を伏せた入力の JSON と、同じく伏せた `ExecutionRequest` の全体も書き出します（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1457-L1490)）。`--dry-run` を加えると "Request simplified" のあとで止まり、`Dry run completed. Result: validation passed` と出力します。この出力の詳細は、[12 診断とテレメトリ](12-diagnostics-and-telemetry.md)で扱います。

Linux の `lxc-exec --help` には、`--probe` も `--operation` もありません。代わりに `--available-backends` があり、ホストのバックエンドを JSON で報告します。

```bash
lxc-exec --available-backends
```

```text
[
  {
    "backend": "bubblewrap",
    "capabilities": [
      "proxyEnforcement"
    ]
  }
]
```

LXC が表示されないのは、この WSL のディストリビューションに LXC のツールを入れていないためです。検出では、`lxc-ls --version` が正常に終了したときだけ LXC を表示します（[availability.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/availability.rs#L34-L38)）。表示される環境でも、LXC が使われるのはリクエストで名前を指定したときだけです（[lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/lib.rs#L49-L51)）。この rustdoc のコメントには LXC に root 権限が必要とも書かれていますが、v1.2.0 からは条件が狭くなりました。詳しくは [07 Linux のバックエンド](07-linux-backends.md#必要なものと権限)で説明します。

## テストの場所

Rust の単体テストと契約のテストは `src/mxc-sdk/src/` と `src/mxc-sdk/tests/` の下に、実行ツールのエンドツーエンドのテストは `src/mxc-sdk/tests/wxc_e2e_tests_*` にあります。ホストに依存するバックエンドのテスト群は `tests/scripts/` の下にあり、定期的なバックエンドの検証は CI で動きます（[repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L135-L142)）。実行のしかたは、[13 ソースコードの歩き方](13-walking-through-the-source.md)で説明します。

## 検証した内容

| 内容 | 環境 | 結果 |
|---|---|---|
| `wxc-exec.exe --help` と `--probe` | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | 終了コード 0。上に示したヘルプとプローブの JSON（2026-12-22） |
| ProcessContainer での `wxc-exec.exe --debug hello.json` | 同じ Windows のホスト | 終了コード 0。`hello` と上に示したセクションを出力（2026-12-22） |
| `wxc-exec.exe --debug --dry-run hello.json` | 同じ Windows のホスト | 終了コード 0。"Request simplified" のあとで止まり、`validation passed` を出力（2026-12-22） |
| `lxc-exec --help` と `--available-backends` | Ubuntu 24.04.1 on WSL2 (WSL 3.1.0.0, kernel 6.18.64.2-microsoft-standard-WSL2), bwrap 0.9.0, lxc-exec v1.3.0 | 終了コード 0。`--probe` と `--operation` はなく、報告されたのは `bubblewrap` だけ（2026-12-22） |

## まとめ

| 項目 | 覚えておくこと |
|---|---|
| crate | 1 つのワークスペース。`mxc-sdk` に SDK、共通部分、エンジン、バックエンドがあり、`mxc_ffi` が C の ABI |
| 流れ | 厳密なパーサー → `CommonRequestIR` → `normalize_common_request_ir` → `ExecutionRequest` → エンジン → バックエンド |
| クライアント | Rust は同じプロセスの中、Node と .NET は `mxc_ffi` 経由、実行ツールは別のプログラム。Node は実行ツールも実行する |
| レジストリ | 安定版か実験的か。契約、ビルドの機能、ホストとは独立 |
| 失敗 | オプトインのない実験的なバックエンドは `backend_unavailable`、ホスト違いや機能の不足は `unsupported_containment`。ただし MicroVM は、機能がないときや x64 以外のビルドでは `backend_unavailable` |
| 実行ツール | `--debug` で段階が見え、`--dry-run` は解析のあとで止まり、`--probe` と `--available-backends` はホストを報告する |

## 次のステップ

- [02 契約とスキーマ](02-contracts-and-schemas.md)：流れの前半にあたる解析の仕組み。
- [03 ポリシーモデル](03-policy-model.md)：`ExecutionRequest` のポリシーが各バックエンドで何を意味するか。
- [04 ProcessContainer](04-processcontainer.md)："Build sandbox spec" のあとに起きること。
- [02 基本概念](../02-core-concepts.md#実行する前の確認)：リクエストを実行する前の確認。
