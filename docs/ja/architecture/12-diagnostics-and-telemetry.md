# 診断とテレメトリ

[English](../../en/architecture/12-diagnostics-and-telemetry.md) | 日本語

> **レベル：** L300〜L400 · **読む時間：** 約 20 分 · **対象：** MXC v1.3.0

このページでは、MXC が実行について何をどこに出力するかを説明します。対象は、実行ツールが書き出す JSON のエラー行と警告行、`--debug` で得られる説明文、ログファイルや診断コンソールに届くローカルの監査レコード、そして MXC が Microsoft に送る Windows のテレメトリです。`wxc-exec` や SDK の上にツールを作り、失敗を解析したり、ログを集めたり、データ収集について利用者に説明したりする必要がある人に向けています。先に [02 基本概念の「診断とテレメトリ」](../02-core-concepts.md#診断とテレメトリ) を読んでください。拒否の記録については [11 Learning Mode の内部](11-learning-mode-internals.md) を参照してください。

## 混同しやすい 3 つの仕組み

MXC には、出力の仕組みが 3 つあります。それぞれ使う経路も、有効にする方法も、プライバシーの扱いも異なります。

| | 構造化された診断 | ローカルの監査レコード | テレメトリ |
|---|---|---|---|
| 内容 | 1 行に 1 つの JSON オブジェクト（`{"error":…}` または `{"warning":…}`） | `{"event":"mxc.` で始まる 1 行に 1 つの JSON オブジェクト | `Microsoft.MXC` TraceLogging プロバイダーの ETW イベント |
| 出力先 | 実行ツールの stderr（状態を持つ操作のエラーは、`exec` を除いて stdout。後述） | `--log-file` のファイルと `MXC_DIAG_CONSOLE` のパイプだけ。stdout には出ない | Windows の ETW。対象のビルドでだけ Microsoft に送られる |
| 有効にする方法 | 常に有効 | 出力先をつなぐ | ビルドで決まる。リクエストでは変えられない |
| 同意 | 該当しない | 同意は不要。ホストの外には出ない | 必須の診断データは同意が不要 |
| 出典 | [v1.1.0 リリース](https://github.com/microsoft/mxc/releases/tag/v1.1.0)、[script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L198-L224) | [audit.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/audit.rs#L4-L10)、[diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L227-L236) | [telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L13-L22) |

名前が重なっているものがあります。ローカルの監査レコード `mxc.ProcessExited`（[audit.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/audit.rs#L71-L84)）と、テレメトリのイベント `MXC.ProcessExited`（[mxc_telemetry](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_telemetry/mod.rs#L462)）は別物です。アーキテクチャ文書によれば、ETW の要件を満たすのは ETW イベントで、ローカルの監査ログではありません（[テレメトリのアーキテクチャ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md?plain=1#L9-L14)）。また、ローカルの出力先を有効にしても ETW は有効になりません（[テレメトリのアーキテクチャ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md?plain=1#L198-L200)）。

```mermaid
flowchart LR
    W[ワークロード] -->|stdout、stderr| C[呼び出し元]
    X[wxc-exec] -->|stderr にエラーと警告の JSON| C
    X -->|"--debug の説明文（ワンショット）"| C
    X -->|説明文と監査レコード| F["--log-file のファイル"]
    X -->|説明文と監査レコード（トークンが必要）| P[診断コンソールのパイプ]
    X -->|必須イベント| E[Microsoft.MXC ETW プロバイダー]
```

<!-- figure:A12 -->
![図 A12：エラー、監査レコード、テレメトリは別々の経路に出て、有効にする方法も違う](../../../assets/figures/ja/output-channels.svg)

<details>
<summary>図 A12 の説明</summary>

wxc-exec の出力がどこに出るかを、中央の wxc-exec と左右の 4 つの枠で示した図。中央の強調した箱は MXC の実行ツール wxc-exec で、ワークロードの stdout と stderr は、そのまま呼び出し元に流れる。左は呼び出し元のストリームに出るもの。1 つ目は構造化された診断で、常に有効。{"error":…} と {"warning":…} を 1 行に 1 つ、stderr に出す。状態を持つ操作のエラーは stdout で、exec のエラーは stderr。終了コードは、呼び出し側の誤りで 1、ホストと実行時の障害で -1。2 つ目は説明文で、--debug を付けるとワンショットでは stdout に出る。付けなければ保持し、起動前に断られたときだけ stderr に出す。右はファイル、パイプ、ETW に出るもの。1 つ目はローカルの監査レコードで、{"event":"mxc.…"} を、--log-file のファイルと、診断コンソールのパイプ（MXC\_DIAG\_CONSOLE=1 と MXC\_DIAG\_PIPE\_TOKEN が要る）だけに書く。stdout には出ず、ホストの外にも出ない。2 つ目はテレメトリで、Microsoft.MXC の ETW イベント。必須イベントに同意は要らず、対象のビルドでだけ Microsoft に送られ、リクエストでは変えられない。下の帯は、似た名前でも別のものであること。mxc.ProcessExited はローカルの監査レコード、MXC.ProcessExited はテレメトリのイベントで、ローカルの出力先をつないでも ETW は有効にならない。

</details>
<!-- /figure:A12 -->

## 呼び出し元に見えるエラー

### エラーのエンベロープ

v1.1.0 から、実行ツールはエラーと警告を構造化された JSON として stderr に書き出します。目的は「呼び出し元が説明文の照合ではなくコードで判断できるようにする」ことです（[v1.1.0 リリース](https://github.com/microsoft/mxc/releases/tag/v1.1.0)）。形は `{"error":{…}}` で、値が決まっている `code` と `message` を持ち、省略可能なフィールドとして `details`、`operation`、`nativeCode`、`remediation` があります。値がないフィールドは出力されません（[mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L326-L348)）。12 個のコードは [mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L17-L32) に、その意味は [コンテナーのライフサイクルの設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L920-L935) にあります。よく見るコードは [02 基本概念](../02-core-concepts.md#実行する前の確認) にまとめています。

終了コードはエラーコードで決まります。呼び出し元の誤りはすべて 1 で終了し、`backend_unavailable` と `backend_error` は -1 で終了します（[mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L52-L73)）。分岐には終了コードやメッセージではなく、エラーコードを使ってください。

次のリクエストは、存在しない契約のバージョンを指定しています。

<!-- mxc-config: invalid -->
```json
{"version":"9.9.9","containment":"processcontainer","process":{"commandLine":"cmd.exe /c echo hello"}}
```

`wxc-exec.exe bad-version.json` は 1 で終了し、stdout には何も書かず、stderr に次の内容を書きました。

```text
Configuration parse error: Unsupported contract version. Registered versions are: 0.9.0-alpha, 1.0.0, 1.1.0-alpha
{"error":{"code":"malformed_request","message":"Configuration parse error: Unsupported contract version. Registered versions are: 0.9.0-alpha, 1.0.0, 1.1.0-alpha"}}
```

1 行目はエンベロープではありません。`wxc-exec` は、ワークロードを起動する前にワンショットのリクエストを拒否すると、まずバッファーにためた診断ログを stderr に出し、そのあとでエンベロープを出します。リクエストの解析に失敗したとき（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1267-L1285)）と、エンジンがランナーを選ぶ段階で拒否したとき（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1497-L1510)）がこれにあたります。ProcessContainer は、この段階でポリシーを強制できるかを確かめます（[run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L196-L203)）。2026-12-22 には、`readonlyPaths` に完全修飾でないパスを書いたリクエストが、stderr にホストのパスの警告と "SECTION: Request simplified" の行を出してから、`policy_validation` のエンベロープを出しました。そのため、stderr を解析するときは、ストリーム全体を JSON として読むのではなく、`{"error":` で始まる行を探してください。型が間違ったポリシーは JSON を読み込む段階で失敗し、`malformed_request` にフィールドのパスが付きました（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L373-L380)、[config_deserialize.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_deserialize.rs#L147-L152)）。``Invalid configuration at `filesystem.readwritePaths`: invalid type: string "notalist", expected a sequence``。

### エンベロープの出力先

| 状況 | エンベロープの出力先 | 出典 |
|---|---|---|
| ワンショットのリクエストの解析に失敗した | stderr に出して終了する | [main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L784-L801) |
| ワンショットの実行がバックエンドで失敗した | ワークロード自身の stderr のあとに、改行してから stderr に出す | [script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L154-L167) |
| 状態を持つ操作（`--operation`） | stdout。stdout が応答のエンベロープを運ぶため | [main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L526-L532) |
| 状態を持つ操作の `exec` | stderr。stdout はワークロードのものだから | [main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L526-L532) |

バックエンドの失敗では、失敗した段階によってコードが決まります。ポリシーが拒否されれば `policy_validation`、ホストの依存関係がなければ `backend_unavailable`、それ以外は `backend_error` で、`backend_error` には `extended_error` が付くことがあります（[script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L157-L189)）。コンソールに出すときは `details` が取り除かれます（[script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L191-L196)）。警告は成功したときにも、1 行に 1 つの `{"warning":{"message":…}}` として書き出されます（[script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L198-L224)）。SDK はこれらのコードを独自のエラー型に変換します。詳しくは [10 ライフサイクルと入出力](10-lifecycle-and-io.md) を参照してください。

## デバッグ出力

実行ツールは stdin、stdout、stderr をワークロードのために空けておき、`--debug` を付けると MXC 自身の出力が加わります（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L109-L116)）。内部では、`wxc-exec` がロガーのモードを選びます（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L383-L401)）。

| リクエスト | ロガー | 効果 |
|---|---|---|
| ワンショット、`--debug` なし | バッファー | 説明文はメモリーに保持される。stderr に出るのは、起動の前にリクエストが拒否されたときだけで、成功したときや実行中に失敗したときは出ない（[script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L154-L155)） |
| ワンショット、`--debug` あり | コンソール | 説明文がリクエストの実行中に出力される |
| 状態を持つ操作（`--debug` の有無を問わない） | バッファー | `--debug` を付けても説明文は stdout に書かれない。単体テストで確認されている（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L2168-L2191)） |

`--debug` を付けると、次の ワンショットのリクエストは以下を出力し、stderr は空のままでした。説明文は stdout に出て、ワークロードの `hello` と混ざりました。

```json
{"version":"1.0.0","containment":"processcontainer","process":{"commandLine":"cmd.exe /c echo hello"}}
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
process created (PID: 37476)
hello
Runner completed in 842ms
Exit code: 0 (0x00000000)
```

そのため、`--debug` は手で実行するときに使い、ワークロードの stdout を解析するツールでは使わないでください。各セクションは [04 ProcessContainer](04-processcontainer.md) で説明している流れに沿っています。プロセスのセキュリティ環境の仕様を作り、`processmodel.dll` を読み込み、プロセスを起動します。

## ログファイルと診断コンソール

### `--log-file`

`--log-file <path>` は、診断の説明文と監査レコードをファイルに追記します。ファイルがなければ作成し、パイプやトークンは必要ありません（[diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L35-L41)）。ファイルを開けない場合、`wxc-exec` は警告のエンベロープを書き出して処理を続けます（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L396-L400)）。ログには、伏せ字にした入力、解析後のリクエスト、サンドボックスの仕様の詳細、プロセスのライフサイクル、セクションの区切りが入ります（[diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L206-L212)）。環境変数の値は `<redacted>` になり、コマンドは 200 文字で切られます（[diagnostic.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/diagnostic.rs#L158-L163)）。それでもパス、ケーパビリティ、ポリシーの形は見えるので、ファイルは機密情報として扱ってください（[diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L325-L329)）。

成功する実行と不明なバージョンの実行の両方に `--log-file diag.log` を付けたところ、ファイルは 88 行になりました。stdout と stderr は、このオプションがないときと同じでした。以下はファイル中の監査レコード（`[<unix-seconds>]` の刻印は取り除いています）と、書かれたままの説明文 1 行です。

```text
{"event":"mxc.PolicyHash","backend":"processcontainer","policy_hash":"sha256:c0843634538d6b6bd76661215cfa6d75ec0da39f2d43c326262667b4d5ede919","config_schema_version":"1.0.0"}
{"event":"mxc.NetworkPolicyApplied","backend":"processcontainer","identity":"redacted","tier":"base-container","enforcement_mode":"capabilities","default_policy":"block","proxy_port":0,"firewall_rules_created":0,"firewall_applied":false,"status":"success"}
{"event":"mxc.ProcessExited","backend":"processcontainer","identity":"redacted","tier":"base-container","pid":30120,"exit_code":0}
{"event":"mxc.SandboxTornDown","backend":"processcontainer","identity":"redacted","tier":"base-container","pid":30120,"status":"success","firewall_rules_removed":0,"firewall_removal_ok":true,"bfs_removed":false,"proxy_stopped":false,"preserve_policy":false,"container_released":false}
{"event":"mxc.ConfigRejected","correlation_id":"70a406f6","backend":"unknown","reason":"schema_violation"}
[1797917052] Script code length: [1797917052] 21[1797917052]
```

- 最初の 4 レコードは成功した実行のもので、最後の 1 つは拒否された実行のものです。拒否されたリクエストにはまだサンドボックスの ID がないため、`mxc.ConfigRejected` は代わりに `correlation_id` を持ちます（[diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L221-L225)）。
- レコードの種類は `mxc.ProcessExited` から `mxc.SandboxIdentity` までの 8 つです。どのレコードも `event` キーで始まり、文字列、整数、真偽値だけを持ちます。設定値、パス、コマンドライン、生の UPN は含みません（[audit.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/audit.rs#L12-L43)）。
- 文書では、ファイルの出力先は各行の先頭に `[<unix-seconds>]` の刻印と空白を 1 つずつ付けると説明しています（[テレメトリのアーキテクチャ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md?plain=1#L581-L586)）。2026-12-22 に確認したところ、監査レコードの行には刻印が 1 つずつ付いていましたが、何回かに分けて書かれる説明文の行には、上の最後の行のように書き込みのたびに刻印が付いていました。文書が勧めるとおり、刻印のあとの `{"event":"mxc.` を照合し（[テレメトリのアーキテクチャ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md?plain=1#L588-L600)）、説明文は解析しないでください。

### `MXC_DIAG_CONSOLE` と診断コンソール

2 つ目の出力先は、自分で起動する `mxc-diagnostic-console.exe` への名前付きパイプです（[diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L245-L257)）。今回使った v1.3.0 のリリースファイルでは、`wxc-exec.exe` と同じ場所にあります。両方のプロセスに同じ `MXC_DIAG_PIPE_TOKEN` が必要です。トークンは 32 文字以上の 16 進数で、たとえば `[guid]::NewGuid().ToString("N")` で作れます（[diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L16-L33)）。有効なトークンがないと、`wxc-exec` はパイプを使わずにワークロードを実行します（[diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L56-L63)）。`MXC_DIAG_CONSOLE=1` を設定してトークンを設定しなかったところ、`hello` が出力され、stderr に次の行が出ました。

```text
[MXC Diagnostics] Refusing an unauthenticated diagnostic pipe; set MXC_DIAG_PIPE_TOKEN to a high-entropy token.
```

`MXC_DIAG_CONSOLE=1` の効果はパイプを開くことだけではありません。Windows の ProcessContainer での実行では、`wxc-exec` が `learningModeLogging` ケーパビリティを追加します。そのため、拒否されたアクセスチェックは拒否されたまま記録されます（[diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L71-L80)、[diagnostic.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/diagnostic.rs#L148-L155)）。コンソールはこれらの ETW イベントをリアルタイムで読むため、管理者権限が必要です。また、`--collect` オプションが保存するのは表示用に整えたログで、ETL ファイルや拒否の JSON ではありません（[diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L82-L93)）。拒否のレポートを保存したいときは、[11 Learning Mode の内部](11-learning-mode-internals.md) で説明している `captureDenials` か `--audit` を使ってください。

## テレメトリ

### Windows の必須イベント

プロバイダーは `Microsoft.MXC` で、Rust の `tracelogging` クレートで書かれています。ほかのプラットフォームでは、すべての関数が何もしません（[mxc_telemetry](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_telemetry/mod.rs#L4-L16)）。サポートされるすべての契約（`0.9.0-alpha`、`1.0.0`、`1.1.0-alpha`）で、MXC は 4 つの必須イベントを収集します（[telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L13-L22)）。

| イベント | 目的 | 定義の場所 |
|---|---|---|
| `MXC.ExecutionStart` | 実行またはライフサイクル操作の開始 | [mod.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_telemetry/mod.rs#L222) |
| `MXC.ExecutionEnd` | 実行またはライフサイクル操作の終了 | [mod.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_telemetry/mod.rs#L288) |
| `MXC.Error` | 分類された失敗 | [mod.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_telemetry/mod.rs#L356) |
| `MXC.ProcessExited` | プロセスの終了 | [mod.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_telemetry/mod.rs#L462) |

- 同意も、リクエストでのオプトインも必要ありません。これらを制御する MXC の設定やレジストリキーもありません（[telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L22)）。
- `telemetry` を省略しても、`telemetry.enabled` を `false` にしても、同意を取り消しても、管理用のポリシーを構成しても、これらは止まりません。これらの契約では、ほかのイベントは収集されません（[telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L36-L38)）。
- 収集されるのは、Microsoft のテレメトリに送る経路を持つ、サポート対象の Windows のビルドだけです。ソースからのリリースビルドは同梱の署名済みテレメトリコンポーネントを使います。デバッグビルドは送られません。`MXC_TELEMETRY_COMPONENT_PATH` を空にすると、送信経路のないリリースビルドになります。macOS と Linux にはテレメトリがありません（[telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L34)）。
- `MXC.Error` が持つのは `config_error` や `policy_error` などの分類と終了コードで、メッセージ本文は持ちません。メッセージにはパスやユーザー名が含まれることがあるためです（[テレメトリのアーキテクチャ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md?plain=1#L301-L317)）。
- MXC 自身は ETW イベントを書くだけです。収集セッションを始めたり、ネットワークのサービスに接続したりはしません（[テレメトリのアーキテクチャ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md?plain=1#L152-L157)）。

v1.1.0 のリリースで、この 4 つのイベントはサポートされるすべての契約で必須になりました（[v1.1.0 リリース](https://github.com/microsoft/mxc/releases/tag/v1.1.0)）。MXC を組み込む製品は、この収集を自社のプライバシーに関する開示に含める必要があります（[telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L26-L30)）。

### 任意のテレメトリと同意

任意のテレメトリが残っているのは、元の契約の情報を持たない内部のリクエストだけです。サポートされる契約を使うリクエストには適用されません（[テレメトリの同意の設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry-consent-design.md?plain=1#L12-L15)）。このようなリクエストでは、イベントを書くたびに、その時点で次の 4 つの条件をすべて満たす必要があります（[テレメトリの同意の設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry-consent-design.md?plain=1#L21-L34)）。

1. 実行がテレメトリを求めている。
2. ユーザーが現在のバージョンについて同意している。
3. 管理用のポリシーが止めていない。ポリシーは止めることしかできず、ユーザーを参加させることはできません。
4. プラットフォームとプロバイダーが使える。

それ以外の場合（未回答、「いいえ」、取り消し、壊れた状態、読み取りの失敗）は、任意のテレメトリは送られません。任意のイベントに含まれるのは、MXC のバージョンとチャネル、ビルドにデバッグ用のアサーションがあるかどうか、要求されたサンドボックスの種類と選ばれたバックエンド、結果、終了コード、所要時間、失敗の分類と段階、ランダムなセッション ID、そして無害化した Learning Mode のシグネチャです。コマンド、資格情報、完全なファイルパス、ユーザー名、ワークロードの出力、生の ETL、自由形式のエラー本文は含みません（[テレメトリのアーキテクチャ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md?plain=1#L363-L383)）。

同意の API と `wxc-exec --telemetry-consent` は残っています。同意を読み取って保存し、ポリシーを報告しますが、必須イベントは制御しません（[telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L40-L44)）。各 SDK での同意の流れは [run-with-telemetry サンプル](https://github.com/microsoft/mxc/tree/v1.3.0/samples/run-with-telemetry) で確認できます。

### 上流の文書の食い違い

公開されている `1.0.0` のポリシーのガイドには、Windows では出力に同意と、それを許可する管理用のポリシーが必要だと、今も書かれています（[1.0.0 のポリシー](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L45)）。一方、README と `docs/telemetry.md` は v1.3.0 の動作として、必須イベントにはどちらも不要だと説明しています（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L140-L157)）。[02 基本概念](../02-core-concepts.md#診断とテレメトリ) にも同じ違いを記録しています。v1.3.0 については README に従ってください。

## 何がどこに出て、どう有効にするか

| 見えるもの | 出力先 | 有効にする方法 | 出典 |
|---|---|---|---|
| ワークロードの出力 | stdout と stderr | 常に | [README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L109-L116) |
| `{"error":…}` と `{"warning":…}` | stderr。状態を持つ操作のエラーは、`exec` を除いて stdout | 常に | [main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L526-L532) |
| 診断の説明文 | stdout（ワンショット） | `--debug` | [main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L383-L393) |
| 説明文と監査レコード | ファイル | `--log-file <path>` | [diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L35-L41) |
| 説明文、監査レコード、リアルタイムの拒否 | `mxc-diagnostic-console.exe` | `MXC_DIAG_CONSOLE=1` と `MXC_DIAG_PIPE_TOKEN` | [diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L16-L33) |
| 必須のテレメトリ | Windows の ETW。Microsoft に送られる | 対象の Windows のビルド。リクエストごとには止められない | [telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L34-L36) |

## 検証した内容

| 内容 | 環境 | 結果 |
|---|---|---|
| `wxc-exec.exe --help` | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | `--debug`、`--log-file`、`--audit`、`--telemetry-consent` が表示された（2026-12-22） |
| ワンショットの `cmd.exe /c echo hello`（`--debug` なしとあり） | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | どちらも終了コード 0。なしでは stdout に `hello`、stderr は空。ありでは説明文と `hello` が stdout に出て、stderr は空（2026-12-22） |
| 不明なバージョン `9.9.9` | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | 終了コード 1、stdout は空、stderr に説明文 1 行のあと `malformed_request`（2026-12-22） |
| 文字列にした `filesystem.readwritePaths` | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | 終了コード 1、フィールドのパス付きの `malformed_request`（2026-12-22） |
| 完全修飾でないパスを書いた `readonlyPaths` | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | 終了コード 1、stdout は空。stderr にホストのパスの警告、"SECTION: Request simplified" の行、`policy_validation` の順（2026-12-22） |
| 両方のリクエストに `--log-file` | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | 88 行。監査レコードは 5 つ。説明文は書き込みのたびに刻印が付いた（2026-12-22） |
| トークンなしの `MXC_DIAG_CONSOLE=1` | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | 終了コード 0、`hello`、stderr に拒否の行（2026-12-22） |
| `build.bat --debug --x64` のデバッグビルドに `--debug` | Windows 11 Enterprise 26H2, build 26300.10191, x64。wxc-exec v1.3.0 は GitHub の `windows-latest` のランナーでビルド（[ラボ L400-06](../../../workshops/L400-06-build-from-source/README.ja.md#18-wxc-exec---debug-をコードに対応させる)） | 最初の行が `telemetry: Required diagnostics are not collected by this build` で、リリース版の `wxc-exec` はこの行を出力しない。デバッグビルドは、必須イベントを収集する対象ではない（[mod.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/telemetry/mod.rs#L264-L268)）（2026-12-25） |
| ETW イベント、同意、ライフサイクルの `--debug` | 実行していない | 上にリンクした文書とコードによる |

## まとめ

| 項目 | 覚えておくこと |
|---|---|
| エラーのエンベロープ | `{"error":{"code":…}}` で、コードは決まった 12 個。呼び出し元の誤りは 1、ホストや実行時の問題は -1 で終了する。 |
| stderr の解析 | `{"error":` の行を探す。その前に説明文が来ることがある。 |
| `--debug` | ワンショットの実行では、説明文がワークロードの出力と一緒に stdout に出る。ライフサイクルではバッファーにとどまる。 |
| 監査レコード | `{"event":"mxc.…"}` は `--log-file` かコンソールのパイプにだけ出る。ETW ではなく、同意は不要で、何も送られない。 |
| `MXC_DIAG_CONSOLE` | `MXC_DIAG_PIPE_TOKEN` が必要。拒否したうえで記録するログも有効になる。 |
| 必須のテレメトリ | 対象の Windows のビルドで 4 つのイベント。同意は不要で、`telemetry.enabled: false` やポリシーでは止まらない。 |
| 任意のテレメトリ | 契約の情報を持たない内部のリクエストだけで、4 つの条件がそろったときに限る。 |

## 次のステップ

- [11 Learning Mode の内部](11-learning-mode-internals.md)
- [10 ライフサイクルと入出力](10-lifecycle-and-io.md)
- [13 ソースコードの歩き方](13-walking-through-the-source.md)
