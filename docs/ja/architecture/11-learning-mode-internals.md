# Learning Mode の内部

[English](../../en/architecture/11-learning-mode-internals.md) | 日本語

> **レベル：** L300〜L400 · **読む時間：** 約 25 分 · **対象：** MXC v1.3.0

このページでは、サンドボックス内のワークロードが拒否されたアクセスを MXC がどう記録し、その記録をどう書き出すか、そして `wxc-exec --audit` がそれをどう調整済みのポリシーに変えるかを説明します。Learning Mode の目的を [02 基本概念](../02-core-concepts.md#learning-mode)で知っていて、ProcessContainer のリクエストを実行したことがある読者を想定しています。コンテナー自体については先に [04 ProcessContainer](04-processcontainer.md) を、調整済みのポリシーが変更するファイルシステムのフィールドについては [03 ポリシーモデル](03-policy-model.md) を読んでください。

## Learning Mode があるところ

Learning Mode は、ネイティブのプロセスセキュリティ環境（PSEC）のキャプチャを使う Windows の ProcessContainer と、macOS の Seatbelt で使えます（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L16-L20)）。Seatbelt の Learning Mode は v1.1.0 で加わり（[v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0)）、[08 macOS のバックエンド](08-macos-backend.md)で説明しています。その設計文書はいまも「Status: Proposed」のままで、Linux のバックエンドを対象外としています（[設計 1591](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1591-seatbelt-learning-mode/README.md?plain=1#L38-L46)）。v1.3.0 の Bubblewrap と LXC には Learning Mode がありません。このページの残りは Windows についての説明です。

## 2 つのケーパビリティと 2 つのモード

オペレーティングシステムが何を記録するかは、予約された 2 つのケーパビリティで決まります（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L22-L42)）。

| ケーパビリティ | 記録するもの | 強制 | `captureDenials.mode` |
|---|---|---|---|
| `learningModeLogging`（拒否して記録） | 失敗したアクセスチェックすべて | 変わらない。アクセスは拒否されたまま | `block`（既定） |
| `permissiveLearningMode`（許可して記録） | すべてのアクセスチェック | 弱まる。アクセスは許可される | `allow` |

モードとケーパビリティの対応は同じ文書にあります（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L173-L176)）。ここから次の決まりが出てきます。

- ポリシーの `processContainer.capabilities` にはどちらのケーパビリティも書けません。パーサーは大文字と小文字を区別せずに両方を拒否します。これらを加えるのは、キャプチャと監査の入り口だけです（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L57-L62)）。
- 許可して記録は、実行の間ずっと既定で拒否を無効にします。どの入り口もセキュリティ警告を報告します。Rust と C# は結果と一緒に返し、`wxc-exec` は stderr に出力します（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L44-L56)）。
- Learning Mode の使い方は 3 つあります。開発者の `--audit` のループ、`captureDenials` を求めるアプリ、そして `allow` モードでのフリートの監査です（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L88-L131)）。

## ネイティブのキャプチャに必要なもの

MXC がネイティブのキャプチャを使うのは、Windows が PSEC のライフサイクルと、互換性のある Learning Mode のトレース API を公開しているときだけです（[ホストの選択](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L139-L171)）。

- ホストがネットワークのソースに対応していれば、`ACCESS | NETWORK` を指定した `StartLearningModeTraceWithOptions` を優先します。対応していなければ、アクセスだけを記録する `StartLearningModeTrace` を使います。
- ネイティブのキャプチャが使えないか、ポリシー全体を守れない場合、リクエストはコンテナーを作成する前に `backend_unavailable` で失敗します。ランナーは内部の `NativeCaptureUnavailable` エラーをこのコードに変換します（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L295-L310)）。
- AppContainer の仲介、ホストの DACL の変更、WPR への切り替えはありません。v0.8.0 では条件付きの WPR への切り替えが加わりましたが（[v0.8.0](https://github.com/microsoft/mxc/releases/tag/v0.8.0)）、v1.1.0 で従来の切り替えが削除され、ネイティブの PSEC が必須になりました（[v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0)）。
- PSEC の API には LPAC トークンのオプションがないため、`processContainer.leastPrivilege: true` は拒否されます。`filesystem.deniedPaths` には `PSE_SUPPORT_FS_DENY` が必要です。

使えるかどうかの確認は `is_native_capture_available` が行います（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L404-L421)）。

## キャプチャの流れ

順序が大切です。トレースは、ワークロードが最初のアクセスをする前に始まります。

```mermaid
flowchart TD
    A[captureDenials を含むリクエスト] --> B{ネイティブの PSEC キャプチャを使えるか}
    B -- いいえ --> X[backend_unavailable。コンテナーは作成しない]
    B -- はい --> C[セキュリティ環境を作成し、トレースを開始]
    C --> D[ワークロードを起動]
    D --> E[ワークロードが終了し、回収される]
    E --> F[ETL を閉じてデコード]
    F --> G["denials.&lt;run-id&gt;.json と .verbose.json"]
    G --> H[stderr にポインターの行を 1 行]
    F --> I{retainEtl}
    I -- いいえ --> J[ETL を削除]
    I -- はい --> K[ETL を保持用の場所へ移動]
```

ランナーの中では次のように進みます。

1. キャプチャのセッションは、セキュリティ環境と一緒に始まります（"security environment and trace started"）（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L952-L966)）。プロセスを起動するのはその後です（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L1058-L1072)）。
2. 子プロセスを回収した後、ETL を閉じてデコードし、書き出します（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L1520-L1537)）。処理は `decode_and_write_denials` にあります（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L1762-L1775)）。
3. MXC は `outputPath` に実行 ID を差し込み、構造化されたポインターの行を stderr に 1 行書きます（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L567-L578)）。

<!-- figure:A11 -->
![図 A11：キャプチャは、ワークロードより前にトレースを始め、終わった後に拒否を書き出す](../../../assets/figures/ja/capture-pipeline.svg)

<details>
<summary>図 A11 の説明</summary>

captureDenials を含むリクエストのネイティブのキャプチャを、左から右へ 4 つの段と成果で示した図。1 は使えるかを確かめる段で、PSEC のライフサイクルと Learning Mode のトレース API が要る。使えないとき、またはポリシー全体を守れないときは backend\_unavailable で、コンテナーは作らず、代わりの手段もない。2 はトレースを始める段で、トレースはセキュリティ環境と一緒に、ワークロードの最初のアクセスより前に始まる。ホストが扱えれば ACCESS と NETWORK、なければ ACCESS だけを記録する。3 はワークロードを動かす段で、block は拒否して記録する learningModeLogging、allow は許可して記録する permissiveLearningMode。ワークロードが終了するまで記録する。4 は ETL を閉じて読み解く段で、子プロセスの回収の後に拒否を書き出し、一意の拒否は 10,000 件まで。ETL は既定で削除し、retainEtl なら retained に移し、7 日以上前のものは後のキャプチャで消す。右端の強調した箱は成果で、denials.\<run-id\>.json と .verbose.json、stderr にポインターの行を 1 行書く。下の赤い帯は、allow は実行の間ずっと既定の拒否を止めること。セキュリティ警告は、wxc-exec が stderr に出し、Rust と C# は結果と一緒に返す。この PC では、block が終了コード 1、allow が 0 で、拒否はどちらも 18 件だった（2026-12-22）。

</details>
<!-- /figure:A11 -->

### 出力ファイル

- **対処に使うファイル** `denials.<run-id>.json` には、拒否されたリソースとその種類、アクセスの種類、そして要約が入ります。上限は一意の拒否 10,000 件と、処理するイベント 1,000,000 件です（[出力の形式](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L178-L233)）。
- **詳細版のファイル** `denials.<run-id>.verbose.json` には、生のイベントのシグネチャと理由が残ります（[詳細版のファイル](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L402-L407)）。形式にはバージョン 3〜6 があり、Windows の結果はすべてバージョン 6 で書かれます（[バージョン](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L455-L467)）。
- 2 つのファイルは両方とも書かれるか、両方とも失敗します。ポインターの行には詳細版のパスは入りません（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L551-L555)）。

### ETL とその削除

既定では ETL は削除されます。`retainEtl` を指定すると、`%LOCALAPPDATA%\Microsoft\MXC\capture-denials\working` から `retained` へ移され、ポインターの行に `etlPath` が加わります（[ETL の保持](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L586-L601)）。失敗した実行でも ETL が残ることがあります。後のキャプチャが始まるときに、保持されている 7 日以上前の `capture.etl` が削除されます（[削除](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L603-L615)、[v1.2.0](https://github.com/microsoft/mxc/releases/tag/v1.2.0)）。期間は定数 `RETAINED_CAPTURE_MAX_AGE` で決まり（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L157-L158)）、削除の処理も同じファイルにあります（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L2141-L2168)）。

## 2 つのモードでのキャプチャ

ワークロードは、読み取り専用で許可したフォルダーの中のファイルと、その外のファイルを読みます。実験用のフォルダーはユーザープロファイルの下にあったので、ここでは `%USERPROFILE%\mxc-lab` と書きます。MXC はリクエストのパスの環境変数を展開しないため、リクエストを実行するときは完全なパスに書き換えてください（[10 ライフサイクルと入出力](10-lifecycle-and-io.md#processcontainer-に対するライフサイクルのフェーズ)）。`block` のリクエストは次のとおりです。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "cmd.exe /d /c type \"%USERPROFILE%\\mxc-lab\\lm\\work\\input.txt\" & type \"%USERPROFILE%\\mxc-lab\\lm\\secret\\note.txt\"",
    "cwd": "%USERPROFILE%\\mxc-lab\\lm\\work",
    "timeout": 30000
  },
  "filesystem": {
    "readonlyPaths": ["%USERPROFILE%\\mxc-lab\\lm\\work"]
  },
  "processContainer": {
    "captureDenials": {
      "mode": "block",
      "outputPath": "%USERPROFILE%\\mxc-lab\\lm\\denials\\block.json"
    }
  }
}
```

`block` モードでは 2 つ目のファイルが拒否されます。stdout には 1 つ目のファイルが出て、stderr には `cmd.exe` の拒否のメッセージと、ファイル名に実行 ID が入った MXC のポインターの行が出ました。終了コードは `1` でした。

```text
input file inside the granted folder
Access is denied.
{"type":"captureDenials","outputPath":"%USERPROFILE%\\mxc-lab\\lm\\denials\\block.20688_43d06b826393bf6989875bf654619e54.json","exitCode":1,"totalDenials":18,"deniedResourcesTruncated":false}
```

同じリクエストを `"mode": "allow"` にすると、両方のファイルを読み（stdout の最初の 2 行）、stderr にセキュリティ警告とポインターの行を出して、`0` で終了します。

```text
input file inside the granted folder
harmless note outside the granted folder

{"warning":{"message":"*** SECURITY WARNING *** permissiveLearningMode is ENABLED: every access check is logged AND ALLOWED (audit mode); the container is not enforcing deny-by-default."}}
{"type":"captureDenials","outputPath":"%USERPROFILE%\\mxc-lab\\lm\\denials\\allow.50328_fc1a2cdbc6967790a703259b1bc0701f.json","exitCode":0,"totalDenials":18,"deniedResourcesTruncated":false}
```

`block` の拒否のファイルからの抜粋です（全部で 18 件）。

```json
{
  "denials": [
    {
      "resource": "C:\\WINDOWS",
      "resourceType": "file",
      "accessType": "write",
      "pid": 16456,
      "filetime": "134423910067196255"
    },
    {
      "resource": "C:\\Users\\",
      "resourceType": "file",
      "accessType": "read",
      "pid": 45648,
      "filetime": "134423910068937116"
    },
    {
      "resource": "%USERPROFILE%\\mxc-lab\\lm\\secret\\",
      "resourceType": "file",
      "accessType": "read",
      "pid": 45648,
      "filetime": "134423910069166581"
    }
  ],
  "summary": {
    "exitCode": 1,
    "totalDenials": 18,
    "deniedResourcesTruncated": false
  }
}
```

18 件からわかることです。

- `type` は、`C:\` から `secret\` までのすべてのフォルダーで読み取りを拒否されていて、`note.txt` そのものは載っていません。`allow` モードではたどる途中で止まらないので、`note.txt` も載ります。
- ファイルとは関係のないものもあります。`C:\WINDOWS` への書き込みのチェック、ユーザーの `Console` レジストリキーの読み取り、`ConvertToGui` という名前の `ui` の項目です。
- 詳細版のファイル（バージョン 6）は 28 回の発生を数え、切り捨てはありませんでした。

## `wxc-exec --audit`

> [!CAUTION]
> `--audit` は、ワークロードに対するサンドボックスのセキュリティを無効にします。すべてのアクセスが許可され、記録されるだけです。信頼できないコードを `--audit` で実行しないでください。自分のワークロードに対して、大切なものが何もないフォルダーでだけ使ってください。

`--audit`（と、詳細を加える `--audit-verbose`）は、Windows の ProcessContainer 専用の開発者向けツールです（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L217-L227)）。

- ほかのバックエンドと、`captureDenials` をすでに含むリクエストでは拒否されます（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L335-L350)）。
- `allow` モードの `captureDenials` に ETL の保持を強制的に有効にして包んだ、互換性のためのラッパーです（[audit.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit.rs#L36-L40)）。実行ツールは `permissiveLearningMode` を差し込み、`WARNING: --audit enabled - AppContainer restrictions will NOT be enforced` をログに書きます（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1339-L1391)）。
- 実行の後、出力を `denials.json`、`denials.verbose.json`、`trace.etl` に移します（[audit.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit.rs#L47-L166)）。移す先は `%LOCALAPPDATA%\Microsoft\MXC\PLM\logs\<timestamp>_pid<pid>` です（[compatibility.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit/compatibility.rs#L28-L44)）。
- 続いてリクエストのスナップショットをコピーし、その隣に `Adjusted_<ファイル名>` を書きます。ETL をもう一度デコードすることはありません（[compatibility.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit/compatibility.rs#L115-L219)、[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L100-L113)）。

### `Adjusted_*.json` の作り方

`update_from_access_events` が拒否を 1 件ずつ見ていきます（[config.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit/config.rs#L448-L641)）。

- その前に、`wxc-exec` は一部の拒否を除きます。アクセスの種類が `unknown` のファイルの拒否と、`wxc-exec` 自身を実行しているフォルダー（カレントディレクトリ）とその下にあるファイルの拒否は、すべて除かれます（[config_inputs.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit/config_inputs.rs#L19-L33)、[config_inputs.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit/config_inputs.rs#L54-L74)、[compatibility.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit/compatibility.rs#L166-L170)）。2 つ目の規則は単体テストで確かめられています（[config_inputs.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit/config_inputs.rs#L160-L179)）が、[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L100-L113) には書かれていません。そのため、`--audit` を実行したフォルダーの中には、提案が許可を加えることはありません。その影響は [L300-01](../../../workshops/L300-01-learning-mode/README.ja.md#5-wxc-exec-にポリシーを提案させる) で確かめられます。
- 書き込みはそのパスを `filesystem.readwritePaths` に、読み取りは `filesystem.readonlyPaths` に加えます。
- 監査しているバイナリ自体、8.3 形式の短い名前（拒否したフォルダーの別名かもしれないため）、`deniedPaths` の下のパス、ドライブのルートだけのパス、既存の許可に含まれるパスは飛ばします。

分析が切り捨てられた場合と、加えられるものが何もない場合は、調整済みのファイルを作りません（[compatibility.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit/compatibility.rs#L158-L178)）。ファイル名は `Adjusted_` にリクエストのファイル名を付けたものです（[config.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit/config.rs#L665-L694)）。

### 監査の実行

`captureDenials` を除いた同じリクエストを `audit.json` として保存し、`wxc-exec.exe --audit --config audit.json` で実行しました。両方のファイルが出力され、終了コードは `0` で、stderr は次のとおりでした。

```text
[audit] artifacts written to %LOCALAPPDATA%\Microsoft\MXC\PLM\logs\2026-12-22_144254.473_pid21520

{"warning":{"message":"*** SECURITY WARNING *** permissiveLearningMode is ENABLED: every access check is logged AND ALLOWED (audit mode); the container is not enforcing deny-by-default."}}
{"type":"captureDenials","outputPath":"%LOCALAPPDATA%\\Microsoft\\MXC\\PLM\\logs\\2026-12-22_144254.473_pid21520\\denials.json","exitCode":0,"totalDenials":18,"deniedResourcesTruncated":false,"etlPath":"%LOCALAPPDATA%\\Microsoft\\MXC\\PLM\\logs\\2026-12-22_144254.473_pid21520\\trace.etl"}
```

フォルダーには `Adjusted_audit.json`（897 バイト）、`audit.json`（842）、`denials.json`（4,273）、`denials.verbose.json`（34,802）、`trace.etl`（7,309）がありました。キーの順序（`version` が最後に移動）を除くと、`Adjusted_audit.json` とリクエストの違いは `filesystem` だけです。

```diff
   "filesystem": {
     "readonlyPaths": [
-      "%USERPROFILE%\\mxc-lab\\lm\\work"
+      "%USERPROFILE%\\mxc-lab\\lm\\work",
+      "C:\\Users"
-    ]
+    ],
+    "readwritePaths": [
+      "C:\\WINDOWS"
+    ]
   }
```

この結果は広すぎます。`C:\Users\` の読み取りは、飛ばされたドライブのルートの次の祖先だったので加えられ、それより深いフォルダーは `secret\` も含めてすべてこれに含まれました。`C:\WINDOWS` への書き込みのチェックは、Windows フォルダーへの読み書きの許可になりました。調整済みのファイルは、使う前に必ず確認してください。ワークロードに本当に必要な許可だけを残し、広すぎる許可は個々のファイルに置き換えます。

## 型付きのキャプチャ診断（設計 1874）

設計 1874 は、SDK が持つ結果の値と、既存の詳細版のキャプチャ JSON を読むパーサーを、Rust、.NET、Node の V1 API で提供することを提案しています。状態は「Proposed」で、issue には `feature-accepted` のラベルが付いていて、「Implementation PRs: Not started」です（[設計 1874](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1874-typed-capture-diagnostics/README.md?plain=1#L5-L12)）。キャプチャ、成果物の形式、出力のパスは変わりません（[設計 1874](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1874-typed-capture-diagnostics/README.md?plain=1#L90-L94)）。v1.3.0 には、これに依存するものはありません。

## 検証した内容

| 内容 | 環境 | 結果 |
|---|---|---|
| `block` モードの `captureDenials` | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | 2026-12-22 に確認（2 回）。2 つ目のファイルは拒否、拒否 18 件、終了コード `1` |
| `allow` モードの `captureDenials` | 同上 | 2026-12-22 に確認（2 回）。セキュリティ警告、両方のファイルを読める、拒否 18 件、終了コード `0` |
| `wxc-exec --audit` と `Adjusted_audit.json` | 同上 | 2026-12-22 に確認（2 回）。成果物は 5 つ。2 回とも `C:\Users` の読み取りと `C:\WINDOWS` の書き込みが加わった |
| ネイティブのキャプチャがないホスト（`backend_unavailable`） | — | 実行していない。このホストにはネイティブのキャプチャがある |
| Seatbelt の Learning Mode | — | このページでは実行していない。[08 macOS のバックエンド](08-macos-backend.md)を参照 |

## まとめ

| テーマ | 覚えておくこと |
|---|---|
| ケーパビリティ | 拒否して記録は強制を保つ。許可して記録は強制を無効にする |
| モード | `captureDenials.mode` は `block`（既定）か `allow` |
| 必要なもの | ネイティブの PSEC の Learning Mode のエクスポート。なければコンテナーを作る前に `backend_unavailable`。WPR への切り替えはない |
| 出力 | `denials.<run-id>.json`、隣の `.verbose.json`、stderr のポインターの行 1 行 |
| ETL | 保持しない限り削除。保持した 7 日以上前のファイルは次のキャプチャで削除 |
| `--audit` | ProcessContainer のみ。`captureDenials` とは併用できない。信頼できないコードには使わない。`Adjusted_*.json` は必ず確認する |
| ほかのプラットフォーム | Seatbelt には Learning Mode がある。Linux のバックエンドにはない |

## 次のステップ

- [08 macOS のバックエンド](08-macos-backend.md)：Seatbelt の Learning Mode
- [12 診断とテレメトリ](12-diagnostics-and-telemetry.md)：stderr に出るほかの構造化された行
- [10 ライフサイクルと入出力](10-lifecycle-and-io.md)：実行の出力と終了コードの報告のしかた
