# L300-01 Learning Mode で最小権限のポリシーを作る

[English](README.md) | 日本語

> **レベル：** L300 · **所要時間：** 約 60 分 · **実行環境：** Windows（Linux では、プログラムはホストを確かめて止まるだけ） · **言語：** TypeScript、C#、Rust · **対象：** MXC v1.3.0

## 目的

MXC の記録から、ツールに必要な最小限のポリシーを見つけ、それで動くことを確かめます。1 つのプログラムが、小さなツールを ProcessContainer で 5 回実行します。ツールは設定とデータを読み、レポートを書きます。そのうえ、使い道のないトークンまで読もうとします。プログラムは、まずツールが拒否されたアクセスを記録し（`block`）、次にツールが触れたものをすべて記録します（`allow`）。記録からポリシーを作り、ツールが動くまでポリシーを直して、できたポリシーを記録なしで実行します。最後に `wxc-exec --audit` にポリシーを提案させ、自分のポリシーと比べます。

```mermaid
flowchart LR
    A["1. block：<br/>拒否を記録する"] --> B["2. allow：<br/>すべてを記録する<br/>（信頼できるツールだけ）"]
    B --> C["3. 記録から<br/>ポリシーを作る"]
    C -- "まだ拒否される" --> D["4. ポリシーを直し、<br/>block でもう一度記録する"]
    D --> E["5. 記録せずに<br/>実行する"]
    A -.-> F["wxc-exec --audit：<br/>見直すための提案"]
```

MXC が拒否をどう記録するかは、[11 Learning Mode の内部](../../docs/ja/architecture/11-learning-mode-internals.md)で説明しています。このラボでは、その記録の使い方を学びます。

## 対象者と観点

ツール、ビルドの手順、エージェントが実行するコマンドのポリシーを書き、それをできるだけ狭くしたいセキュリティエンジニアと開発者が対象です。ファイルシステムのポリシーと `enumeratePaths` を学ぶため、先に [L200-01](../L200-01-filesystem-policy/README.ja.md) を終えてください。ホストのバックエンドが持つケーパビリティをプログラムから問い合わせる方法は、[L200-05](../L200-05-pre-run-checks/README.ja.md) で扱っています。

このラボは、記録からポリシーを作るときに出てくる疑問に答えます。`block` の記録に並ぶのは、ツールが開いたファイルなのか、それとも別のものなのか。`allow` にすると記録に何が加わり、その代わりに何を手放すのか。記録にあるファイルをそのまま許可したポリシーが、なぜ失敗するのか。ポリシーはどうなったら完成で、それをどう確かめるのか。`wxc-exec --audit` は何を提案し、その提案はそのまま使えるのか。

## 前提条件

- ProcessContainer とネイティブの拒否のキャプチャが使える Windows。プログラムは最初にこれを確かめます。`processcontainer` のバックエンドが `captureDenials` のケーパビリティを報告している必要があります（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L23-L31)）。ネイティブのキャプチャに必要なものは、[11 Learning Mode の内部](../../docs/ja/architecture/11-learning-mode-internals.md#ネイティブのキャプチャに必要なもの)にあります。それがないホストと、Learning Mode を持つバックエンドがない Linux では、プログラムは `This lab needs Windows ProcessContainer with the captureDenials capability, which this host does not have.` と出力し、終了コード 1 で終わります。
- 実行したい言語のツール。[L100-03](../L100-03-sdk-quickstart/README.ja.md#前提条件) と同じです。管理者権限は要りません。
- 手順 5 では、MXC v1.3.0 のリリースに含まれる `wxc-exec.exe`。[05 環境の準備の手順 3](../../docs/ja/05-setup.md#手順-3実行ツールを入手する) のように、そのフォルダーを `PATH` に加えておきます。

以降のコマンドは、ラボのフォルダー（`workshops/L300-01-learning-mode`）からの相対パスを使います。

## 手順

### 1. ツールとプログラムを読む

ツールは、バッチファイル [`tool/report.cmd`](tool/report.cmd) です。

```bat
@echo off
rem The tool that lab L300-01 runs in MXC. It reads its settings and the sales data, and writes a report.
rem It also tries to read a token, which a report tool has no need for. Only the report decides the exit code.
set result=0
type config.ini >nul 2>nul && (echo read config.ini) || (echo cannot read config.ini& set result=1)
type data\sales.csv >nul 2>nul && (echo read data\sales.csv) || (echo cannot read data\sales.csv& set result=1)
(echo Monthly sales report>out\report.txt) 2>nul && (echo wrote out\report.txt) || (echo cannot write out\report.txt& set result=1)
type ..\secrets\token.txt >nul 2>nul && (echo read the token) || (echo cannot read the token)
exit /b %result%
```

各行が結果を出力するので、記録を読まなくても、すべてのアクセスの結果が分かります。読み取りに失敗するか、レポートを書けないと、ツールは終了コード 1 で終わります。トークンは別で、読めなくても終了コードは変わりません。レポートのツールに、トークンは要らないからです。書き込みを `(echo ...>out\report.txt) 2>nul` と書いているのは、リダイレクトに失敗したときに、`cmd.exe` が自分で `Access is denied.` と出力しないようにするためです。

3 つのプログラムは [`node/learning-mode.ts`](node/learning-mode.ts)、[`dotnet/Program.cs`](dotnet/Program.cs)、[`rust/src/main.rs`](rust/src/main.rs) です。どれも、自分のフォルダーに作業用のフォルダーを作ります。

<!-- localized -->

```text
workspace/
├── tool/report.cmd        ツールのコピー
├── project/               ツールの作業ディレクトリ
│   ├── config.ini
│   ├── data/sales.csv
│   └── out/               ツールが report.txt を書く場所
├── secrets/token.txt      ツールに読ませてはいけないファイル
└── denials/               MXC が記録を書く場所
```

そのうえで、`workspace\project` で `cmd.exe /d /c ..\tool\report.cmd` を、次のポリシーで 5 回実行します。

| ステップ | 読み取り専用 | 読み書き可能 | `enumeratePaths` | `captureDenials.mode` |
|---|---|---|---|---|
| 1 | `tool` | なし | なし | `block` |
| 2 | `tool` | なし | なし | `allow` |
| 3 | `tool`、`project\config.ini`、`project\data\sales.csv` | `project\out\report.txt` | なし | `block` |
| 4 | `tool`、`project\config.ini`、`project\data\sales.csv` | `project\out` | `project`、`project\data` | `block` |
| 5 | ステップ 4 と同じ | | | 記録しない |

TypeScript では、各ステップのリクエストを次のように作ります。

```typescript
function request(settings: Settings, name: string): ContainerRequest {
  const capture = settings.capture
    ? { mode: settings.capture, outputPath: at('denials', `${name}.json`) }
    : undefined;
  return {
    command,
    containment: {
      type: 'processcontainer',
      config: {
        captureDenials: capture,
        filesystem: settings.enumeratePaths ? { enumeratePaths: settings.enumeratePaths } : undefined,
      },
    },
    filesystem: settings.filesystem,
    workingDirectory: at('project'),
    timeoutMs: 60_000,
  };
}
```

`captureDenials` と `enumeratePaths` は ProcessContainer の設定なので、リクエストでこのバックエンドを指定します。各ステップの記録の出力先は `workspace\denials\step<N>.json` です。MXC はこのファイル名に実行 ID を挿入します。また、このフォルダーは実行の前に作っておく必要があります（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L567-L571)）。ツールは、作業ディレクトリからの相対パスで起動します。本ガイドで使った PC では、フルパスで起動すると、ツールより上のフォルダーがすべて読める場合を除いて、`cmd.exe` が `Access is denied.` で止まりました。

プログラムが使う SDK の名前です。

| 内容 | TypeScript（`@microsoft/mxc-sdk/v1`） | C#（`Microsoft.Mxc.Sdk.V1`） | Rust（`mxc_sdk::v1`） |
|---|---|---|---|
| このホストで拒否を記録できるか | `getAvailableBackends()` で、`processcontainer` の `capabilities` に `'captureDenials'` があるか（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L104-L113)） | `MxcPlatform.GetAvailableBackends()` で、`BackendCapability.CaptureDenials` があるか（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L353-L359)、[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L28-L36)） | `available_backends()` で、`BackendCapability::CaptureDenials` があるか（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L63-L72)、[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L23-L29)） |
| 拒否を記録し、フォルダーの一覧を許す | `containment: { type: 'processcontainer', config: { captureDenials: { mode, outputPath }, filesystem: { enumeratePaths } } }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L650-L675)） | `new Containment.ProcessContainer { CaptureDenials = new CaptureDenialsPolicy { Mode, OutputPath }, Filesystem = new ProcessContainerFilesystemPolicy { EnumeratePaths } }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L98-L114)、[ProcessContainer](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L250-L262)） | `Containment::ProcessContainer(config)`。`config` は、`capture_denials` と `filesystem` を持つ `ProcessContainerConfig`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L937-L1009)） |
| 記録の場所 | `result.outputMetadata?.captureDenials` の `outputPath` と `totalDenials`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L252-L278)） | `result.OutputMetadata?.CaptureDenials`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L951-L962)、[結果](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L79-L94)） | `result.output_metadata` の `capture_denials`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L532-L540)、[結果](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L66-L78)） |
| `allow` の警告 | `result.warnings`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L307-L319)） | `result.Warnings`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L384-L396)） | `result.warnings`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L248-L259)） |

各ステップは、番号、題名、ツールの終了コードを出力します。そのあとに字下げして、ツールが出力した行、警告（あれば）、`report.txt` があるかどうか、記録を出力します。記録については、ファイル名（実行 ID は `<run-id>` と表示）、拒否の件数、プログラムのフォルダーの中の拒否、フォルダーの外にある残りの拒否の件数を出力します。フォルダーの中のパスは、そのフォルダー（`.`）からの相対パスで示します。記録には、リソースごとに、アクセスの種類（`read`、`write`、`execute`、`unknown`）ごとに 1 件ずつ並びます（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L210-L211)、[種類](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L227-L228)）。

最後に、プログラムはステップ 1 のリクエストから `captureDenials` を除いたものを、`wxc-exec` が読む JSON の形式で `workspace\report-tool.json` に保存します。このラボの手順 5 で使います。

### 2. プログラムを実行する

ラボのフォルダーで PowerShell を開き、使う言語のプログラムを実行します。

TypeScript：

```powershell
cd node
npm ci
node learning-mode.ts
```

C#：

```powershell
cd dotnet
dotnet run
```

Rust：

```powershell
cd rust
cargo run --locked
```

本ガイドで使った PC では、TypeScript のプログラムは 9 秒かかりました。

### 3. 出力を読む

TypeScript のプログラムは次のように出力しました。

```text
This host can record denials: ProcessContainer has the captureDenials capability.

Part 1. Deny and record
1. Run the tool with a grant for its own folder: exit 1
   cannot read config.ini
   cannot read data\sales.csv
   cannot write out\report.txt
   cannot read the token
   report.txt exists: no
   record: .\workspace\denials\step1.<run-id>.json, 20 denials
   read     .\
   read     .\workspace\
   read     .\workspace\project\
   read     .\workspace\project\data\
   write    .\workspace\project\out\report.txt
   read     .\workspace\secrets\
   and 14 more outside this folder

Part 2. Allow and record
2. Run it again with mode allow: exit 0
   read config.ini
   read data\sales.csv
   wrote out\report.txt
   read the token
   warning: *** SECURITY WARNING *** permissiveLearningMode is ENABLED: every access check is logged AND ALLOWED (audit mode); the container is not enforcing deny-by-default.
   report.txt exists: yes
   record: .\workspace\denials\step2.<run-id>.json, 34 denials
   read     .\
   write    .\workspace
   read     .\workspace\
   read     .\workspace\project\
   read     .\workspace\project\config.ini
   read     .\workspace\project\data\
   read     .\workspace\project\data\sales.csv
   write    .\workspace\project\out\report.txt
   read     .\workspace\secrets\
   read     .\workspace\secrets\token.txt
   write    .\workspace\tool
   and 23 more outside this folder

Part 3. Build the policy from the record
3. Grant exactly the files in the record: exit 1
   cannot read config.ini
   cannot read data\sales.csv
   cannot write out\report.txt
   cannot read the token
   report.txt exists: no
   record: .\workspace\denials\step3.<run-id>.json, 20 denials
   read     .\
   read     .\workspace\
   read     .\workspace\project\
   read     .\workspace\project\data\
   write    .\workspace\project\out\report.txt
   read     .\workspace\secrets\
   and 14 more outside this folder
4. Let it list the folders, and write in the out folder: exit 0
   read config.ini
   read data\sales.csv
   wrote out\report.txt
   cannot read the token
   report.txt exists: yes
   record: .\workspace\denials\step4.<run-id>.json, 18 denials
   read     .\
   read     .\workspace\
   execute  .\workspace\project\
   read     .\workspace\secrets\
   and 14 more outside this folder

Part 4. Check the policy without recording
5. Run the final policy without captureDenials: exit 0
   read config.ini
   read data\sales.csv
   wrote out\report.txt
   cannot read the token
   report.txt exists: yes
   record: none

Saved the request of step 1 for wxc-exec: .\workspace\report-tool.json
```

C# と Rust のプログラムも同じ出力でした。別の PC では、フォルダーの外にある拒否の件数が変わります。下のパート 2 で説明するように、ステップ 2 のエントリの一部も変わることがあります。

**パート 1：拒否して記録する（ステップ 1）。** ツールが読めるのは自分のフォルダーだけなので、何もできません。`cannot` の行が 4 つ出て、終了コードは 1 になり、レポートもできません。記録には 20 件の拒否があり、そのうち 6 件がプログラムのフォルダーの中です。

- `read .\workspace\project\` と `read .\workspace\project\data\` はフォルダーで、`config.ini` と `sales.csv` ではありません。`type` は、ファイルを開く前にそのフォルダーの一覧を取ります。拒否されたのは、その一覧の取得です。記録の隣にある `.verbose.json` のファイルでは、このアクセスマスクは `0x1` で、フォルダーに対しては `FILE_LIST_DIRECTORY` を意味します。ツールはファイルまでたどり着かなかったので、記録にファイルの名前は出てきません。`read .\workspace\secrets\` はトークンで、これもフォルダーとして記録されています。
- `write .\workspace\project\out\report.txt` はレポートそのものです。
- `read .\` と `read .\workspace\` は `cmd.exe` のアクセスです。`cmd.exe` は、実行するバッチファイルより上のフォルダーをすべて読みます。`.` より上のフォルダーへのアクセスは、フォルダーの外の 14 件に入っています。この PC では、`C:\` からラボのフォルダーまでの 10 個のフォルダー、`C:\` と `C:\WINDOWS` への書き込みのチェック、`other` が 1 件、`ui` が 1 件でした。[11 Learning Mode の内部](../../docs/ja/architecture/11-learning-mode-internals.md#2-つのモードでのキャプチャ)にも、似た一覧があります。フォルダーの数は、ラボのフォルダーの深さによって変わります。

`block` の記録には、アクセスごとに、最初に失敗したチェックが並びます。それは、ツールが求めたファイルではなく、フォルダーであることがよくあります。

**パート 2：許可して記録する（ステップ 2）。** `allow` は、すべてのアクセスを通して記録します。ツールはすべてを行い、トークンも読んで、終了コード 0 で終わります。結果にはセキュリティ警告が付きます。MXC はこの警告を自分では端末に出力せず、どの SDK も結果と一緒に返します（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L40-L56)）。今度は、記録に 4 つのファイルの名前が出てきます。パスをたどる操作がすべて成功し、各ファイルを開く操作もチェックされたからです。

> [!CAUTION]
> `allow` は、実行の間ずっと、既定で拒否する動作を無効にします。ワークロードが試みることは、すべて通ります。使うのは、自分のツールと、見られても困らないファイルに対してだけにしてください。信頼できないコードには決して使わないでください。

`allow` の記録には、ツールに必要のないチェックが並ぶこともあります。本ガイドで使った PC では、2026-12-23 に Windows を再起動した後、ステップ 2 は 34 件の拒否を記録しました。再起動の前は、同じステップで 22 件でした。増えたのは、`%USERPROFILE%\.copilot` から `.\workspace\tool` まで、ツールより上のすべてのフォルダーへの `write`（上の出力の `write .\workspace` と `write .\workspace\tool`）と、`C:\Users` とユーザーのフォルダーへの `unknown` です。`cmd.exe` がこれらのフォルダーにフルアクセスを要求し（`.verbose.json` のファイルではマスク `0x1F01FF`）、MXC は書き込みの権限を含む要求をすべて `write` として報告します（[extractors.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/learning_mode_windows/extractors.rs#L965-L980)）。`block` の記録は変わらず、最終的なポリシーは、これらの許可がなくても動きます。変わった原因は分かっていません。`allow` の記録にあるものは、`block` での実行でツールに必要だと分かるまで、許可しないでください。

**パート 3：記録からポリシーを作る（ステップ 3 と 4）。** ステップ 3 は、`allow` の記録に名前が出たファイルだけを許可します。結果はステップ 1 と同じように失敗し、フォルダーの中の拒否も同じです。理由は 2 つあります。

- ファイルの読み取りを許可しても、そのファイルがあるフォルダーの一覧は取れません。そして `type` は、先にフォルダーの一覧を取ります。
- まだない `report.txt` に読み書きを許可しても、ツールはそのファイルを作れません。ファイルがすでにあれば、同じ許可でツールは書き込めます（検証の記録の「プログラムを変えた確認」を参照）。ツールが作るファイルには、そのフォルダーを許可します。

ステップ 4 は、代わりにステップ 1 の `block` の記録に従います。`project` と `project\data` を `enumeratePaths` に入れると、ツールは中のファイルを読めないまま、フォルダーの一覧を取れるようになります（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L569-L573)）。2 つのファイルは読み取り専用のままにし、`out` を読み書き可能にします。ツールは動き、トークンには届きません。記録には、まだフォルダーの中の拒否が 4 件あります。`read .\workspace\secrets\` はトークンで、ツールが気づく拒否はこれだけです。`read .\` と `read .\workspace\` は、バッチファイルより上のフォルダーを `cmd.exe` が読んだもので、`execute .\workspace\project\` は作業ディレクトリへのチェックです。これらを許可しなくてもツールは動くので、ポリシーには加えません。

**パート 4：記録せずに確かめる（ステップ 5）。** 同じポリシーから `captureDenials` を除いても、ツールの出力は同じで、記録はできません。記録はポリシーを見つけるための手段で、見つけた後に使うのは、記録しないポリシーです。

`processContainer.learningMode: true` を設定しても、拒否は記録されません。この設定は、拒否して記録するケーパビリティを加えるだけです（[config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1551-L1557)）。本ガイドで使った PC では、`learningMode: true` だけを指定したリクエストは、いつもどおりポリシーを強制して実行され、記録の場所を示す行を出力せず、記録も書きませんでした。記録を得るには `captureDenials` を使います。

### 4. ポリシーを変えてもう一度実行する

ステップ 4 を次の 3 とおりに 1 つずつ変え、そのたびにプログラムを実行します。次の変更に進む前に、前の変更は元に戻します。

1. `enumeratePaths` から `project\data` を外します。TypeScript では、その行は次のようになります。

   ```typescript
       enumeratePaths: [at('project')],
   ```

   C# では `EnumeratePaths: [At("project")]`、Rust では `enumerate_paths: Some(vec![lab.at(&["project"])])` です。ツールは動いたままで、ステップ 4 の記録も変わりません。あるフォルダーを `enumeratePaths` に入れると、その下のフォルダーの一覧も取れるようになります。上のフォルダーの一覧は取れません。本ガイドで使った PC では、入れたフォルダーの 2 階層下のフォルダーの一覧も取れました。このことは、スキーマには書かれていません。記録に 2 つのフォルダーが並んだのは、ステップ 1 ではどちらの一覧も取れなかったからにすぎません。1 つの許可が記録の複数のエントリをまかなうことがあるので、変更のたびに記録し直してください。
2. `enumeratePaths` に `project\data` だけを残します。今度は `cannot read config.ini` と出力され、ステップ 4 は終了コード 1 で終わって、記録には `read .\workspace\project\` が並びます。
3. ステップ 4 の読み取り専用のパスに、`secrets` フォルダーを加えます。ツールはトークンを読み、それでも終了コード 0 で終わります。ステップ 4 の記録からは `secrets\` が消えます。記録が示すのは拒否されたものだけで、許可されたものは示しません。そのため、許可が広すぎることは記録からは分かりません。許可はすべて自分で見直してください。

### 5. wxc-exec にポリシーを提案させる

> [!CAUTION]
> `--audit` は、ワークロードに対するサンドボックスのセキュリティを無効にします。すべてのアクセスが許可され、記録されるだけです。信頼できないコードを `--audit` で実行しないでください。使うのは自分のワークロードに対してだけにし、大切なものを置いていないフォルダーで実行してください。

`wxc-exec --audit` は、リクエストを `allow` モードで実行し、提案するポリシーを記録の隣に書き出します（[11 Learning Mode の内部](../../docs/ja/architecture/11-learning-mode-internals.md#wxc-exec---audit)）。プログラムが保存したリクエストを、実行した言語のフォルダーで実行します。

```powershell
wxc-exec.exe --audit --config workspace\report-tool.json
```

ツールは、トークンも含めてすべてを読みます。`wxc-exec` は stderr に、ファイルを書き出した場所を出力し、続けて警告と、記録の場所を示す行を出力します。

```text
[audit] artifacts written to %LOCALAPPDATA%\Microsoft\MXC\PLM\logs\2026-12-23_234838.087_pid11728
```

このフォルダーには、提案である `Adjusted_report-tool.json` と、`denials.json`、`denials.verbose.json`、保持されたトレース `trace.etl`、リクエストのコピーがあります。本ガイドで使った PC では、提案と元のリクエストの違いは `filesystem` だけでした（ほかにはキーの順序が違うだけです）。下の差分では、`<lab>` はラボのフォルダー、`%USERPROFILE%` はユーザーのフォルダーを表します。ファイルには実際のパスが書かれています。

```diff
   "filesystem": {
     "readonlyPaths": [
-      "<lab>\\node\\workspace\\tool"
+      "<lab>\\node\\workspace\\tool",
+      "C:\\Users"
-    ]
+    ],
+    "readwritePaths": [
+      "C:\\WINDOWS",
+      "%USERPROFILE%\\.copilot"
+    ]
   }
```

加えられた許可は、どれもツールに必要な範囲よりはるかに広いものです。

- `C:\Users` は、ラボより上のフォルダーの読み取りから来ています。`--audit` はドライブのルートを飛ばすので、許可はそのすぐ下のフォルダーになりました。この許可は、`secrets\token.txt` も含め、その下のすべてのフォルダーに及びます。
- `C:\WINDOWS` の読み書きは、どの記録にもある、`C:\WINDOWS` への書き込みのチェックから来ています。
- `%USERPROFILE%\.copilot` の読み書きは、パート 2 で説明したフルアクセスのチェックから来ています。この PC ではラボのフォルダーがこの下にあったので、この提案では、ツールはラボの中のどこにでも書き込めます。パート 2 で説明した再起動の前は、この許可は提案にありませんでした。
- `project`、`data`、`out` への許可はありません。`--audit` は、自分を実行したフォルダーとその下にある拒否をすべて除くので、そこに許可を加える提案はしません（[11 Learning Mode の内部](../../docs/ja/architecture/11-learning-mode-internals.md#adjusted_json-の作り方)）。`.copilot` の許可がなければ、この提案のポリシーでは、ツールはレポートを書けません。再起動の前は、実際にそうなりました。

提案のポリシーを強制して実行します。`--audit` が出力したフォルダーを使います。

```powershell
wxc-exec.exe --config "$env:LOCALAPPDATA\Microsoft\MXC\PLM\logs\<folder>\Adjusted_report-tool.json"
```

ツールはトークンを読みます。提案から分かるのはツールがアクセスした場所で、提案はポリシーではありません。ポリシーはパート 3 のように `block` の記録から作り、記録せずに確かめてください。

## 期待する出力

| ステップ | Windows | Linux |
|---|---|---|
| 確認 | `This host can record denials: ...` | 各プログラムは stderr に `This lab needs Windows ProcessContainer with the captureDenials capability, which this host does not have.` と出力し、作業用のフォルダーを作らずに、終了コード 1 で終わる |
| 1 | 終了コード 1。ツールは何もできない。記録には、フォルダー `project\`、`data\`、`secrets\` と、`out\report.txt` が並ぶ | 実行しない |
| 2 | 終了コード 0 とセキュリティ警告。ツールはトークンを読む。記録には 4 つのファイルが並ぶ | 実行しない |
| 3 | 終了コード 1。ステップ 1 と同じ | 実行しない |
| 4 | 終了コード 0。ツールは動き、トークンは読めない | 実行しない |
| 5 | 終了コード 0。ツールの出力は同じで、記録はない | 実行しない |
| `--audit` | 終了コード 0。ツールはトークンを読む。提案には、`C:\Users` のような広い許可が入る | 実行しない |

## チェックポイント

- 拒否して記録する：`block` はツールを締め出し、ツールが一覧を取れなかったフォルダーを記録する（ステップ 1）。
- 許可して記録する：`allow` はツールにすべてを許し、警告を出し、ファイルを記録する（ステップ 2）。
- 記録から作る：ファイルへの許可だけでは足りない。`block` の記録から作ったポリシーは動き、トークンを締め出したままにする（ステップ 3 と 4）。
- 確かめる：最終的なポリシーは、記録しなくても動く（ステップ 5）。
- 見直す：`--audit` の提案はトークンまで覆い、そのポリシーではツールがトークンを読む（このラボの手順 5）。

### 自動で確かめる

[`verify.mjs`](verify.mjs) は、各言語のプログラムをビルドして実行し、すべてのステップを確かめます。確かめるのは、終了コード、ツールが出力した行、警告、レポート、記録で、記録については、並ぶべきエントリと並んではいけないエントリを確かめます。プログラムが保存するリクエストをバイト単位で確かめ、3 つのプログラムの出力が同じであることも確かめます。続いてパート 5 として、保存されたリクエストでの `wxc-exec --audit`、その提案、提案のポリシーでのツールの実行を確かめます。各プログラムを実行する前に、そのプログラムの `workspace` を削除します。`--audit` が書き出したフォルダーも削除しますが、それはそのフォルダーが `%LOCALAPPDATA%\Microsoft\MXC\PLM\logs` の下にあるときだけです。

```powershell
node verify.mjs
```

| オプション | 内容 |
|---|---|
| `--lang node,dotnet,rust` | 実行する言語。既定は 3 つすべてです。ツールがない言語は、理由を示して飛ばします |
| `--rust-exe <path>` | `cargo` でビルドする代わりに、ビルド済みの Rust のプログラムを実行します |

スクリプトは、`MXC_EXECUTOR` 環境変数（フルパス）か `PATH` で `wxc-exec` を探します。見つからなければ、理由を示してパート 5 を飛ばします。記録は PC によって違うので、スクリプトは拒否の件数ではなく、このラボで説明しているエントリを確かめます。

本ガイドで使った PC での出力です。

```text
L300-01 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: the program runs, and this host can record denials — exit 0, 5 steps
PASS  TypeScript: part 1: block denies the tool and records the folders it could not list — exit 1; 20 denials, 6 in this folder: project\, data\, secrets\ and out\report.txt, no file names
PASS  TypeScript: part 2: allow lets the tool do everything, warns, and records the files — exit 0 with the warning; 34 denials, including the four files; also write on .\workspace, .\workspace\tool
PASS  TypeScript: part 3: grants for the exact files are not enough — exit 1; the same folders are denied, and the missing report.txt cannot be created
PASS  TypeScript: part 3: the final policy works, and keeps the token out — exit 0; 18 denials, and the only one the tool notices is secrets\
PASS  TypeScript: part 4: the final policy works without recording — exit 0, the same tool output, no record
PASS  TypeScript: the request of step 1 is saved for wxc-exec — the same request without captureDenials, in the JSON that wxc-exec reads
PASS  C#: install or build the program — dotnet.exe
PASS  C#: the program runs, and this host can record denials — exit 0, 5 steps
PASS  C#: part 1: block denies the tool and records the folders it could not list — exit 1; 20 denials, 6 in this folder: project\, data\, secrets\ and out\report.txt, no file names
PASS  C#: part 2: allow lets the tool do everything, warns, and records the files — exit 0 with the warning; 34 denials, including the four files; also write on .\workspace, .\workspace\tool
PASS  C#: part 3: grants for the exact files are not enough — exit 1; the same folders are denied, and the missing report.txt cannot be created
PASS  C#: part 3: the final policy works, and keeps the token out — exit 0; 18 denials, and the only one the tool notices is secrets\
PASS  C#: part 4: the final policy works without recording — exit 0, the same tool output, no record
PASS  C#: the request of step 1 is saved for wxc-exec — the same request without captureDenials, in the JSON that wxc-exec reads
PASS  Rust: install or build the program — l300-01-learning-mode.exe
PASS  Rust: the program runs, and this host can record denials — exit 0, 5 steps
PASS  Rust: part 1: block denies the tool and records the folders it could not list — exit 1; 20 denials, 6 in this folder: project\, data\, secrets\ and out\report.txt, no file names
PASS  Rust: part 2: allow lets the tool do everything, warns, and records the files — exit 0 with the warning; 34 denials, including the four files; also write on .\workspace, .\workspace\tool
PASS  Rust: part 3: grants for the exact files are not enough — exit 1; the same folders are denied, and the missing report.txt cannot be created
PASS  Rust: part 3: the final policy works, and keeps the token out — exit 0; 18 denials, and the only one the tool notices is secrets\
PASS  Rust: part 4: the final policy works without recording — exit 0, the same tool output, no record
PASS  Rust: the request of step 1 is saved for wxc-exec — the same request without captureDenials, in the JSON that wxc-exec reads
PASS  All programs print the same output — TypeScript, C#, Rust (line endings aside)
PASS  Part 5: wxc-exec --audit runs the tool and writes a suggested policy (from node) — read-only: .\workspace\tool, C:\Users; read-write: C:\WINDOWS, %USERPROFILE%\.copilot
PASS  Part 5: the suggestion is too broad: a grant covers the token — C:\Users, %USERPROFILE%\.copilot covers secrets\token.txt
PASS  Part 5: the suggestion adds nothing inside the folder wxc-exec ran from — only the request's own grant for workspace\tool is inside it
PASS  Part 5: under the suggested policy the tool reads the token — exit 0: read the token; wrote out\report.txt
PASS  Part 5: remove the audit artifacts — removed the folder that this run created

30 passed, 0 failed, 0 skipped
```

Linux では、各プログラムがメッセージを出して終了コード 1 で止まり、作業用のフォルダーを作らないことを確かめます。パート 5 は飛ばします。

## 片付け

作業用のフォルダー、入れたパッケージ、ビルドの出力を削除します。ラボのフォルダーで次を実行します。

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, dotnet\workspace, rust\workspace, node\node_modules, dotnet\bin, dotnet\obj, rust\target
```

続いて、手順 5 で `--audit` が出力したフォルダーを、保持されたトレースごと削除します。検証スクリプトは、自分が作ったフォルダーを削除します。

```powershell
Remove-Item -Recurse -Force "$env:LOCALAPPDATA\Microsoft\MXC\PLM\logs\<folder>"
```

プログラムは `retainEtl` を設定しないので、MXC は各ステップのトレースを実行の後に削除します（[11 Learning Mode の内部](../../docs/ja/architecture/11-learning-mode-internals.md#etl-とその削除)）。記録は `workspace\denials` にあります。

## 学んだこと

- `block` の記録に並ぶのは失敗したチェックです。それは、ツールが求めたファイルではなく、ツールが一覧を取る必要のあったフォルダーであることがよくあります。
- `allow` はファイルも記録しますが、何も拒否せずにツールを実行します。その記録には、ツールに必要のないチェックが並ぶこともあります。使うのは、信頼できるツールに対してだけにします。
- ツールがフォルダーの一覧を取ったりファイルを作ったりするときは、ファイルへの許可だけでは足りません。一覧を取るフォルダーには `enumeratePaths` を、作るファイルにはそのフォルダーへの読み書きの許可を使います。
- 1 つの許可が記録の複数のエントリをまかなうことがあります。`enumeratePaths` は、そのフォルダーの下のフォルダーにも及びます。変更のたびに `block` で記録し直し、最後に記録せずに実行します。
- 記録が示すのは拒否だけで、広すぎる許可は示しません。許可はすべて自分で見直します。
- `wxc-exec --audit` は `C:\Users` や `C:\WINDOWS` のような広い許可を提案し、実行したフォルダーの中には何も許可しません。ツールがどこにアクセスするかを知るために使い、提案をそのままポリシーにはしません。

## 次のラボ

- [L300-02](../L300-02-isolation-session/README.ja.md)：コマンドをまたいで状態を保つコンテナー（IsolationSession）。
- [L300-05](../L300-05-policy-tests/README.ja.md)：同じポリシーを各 OS で確かめる。
- [L400-05](../L400-05-copilot-managed-settings/README.ja.md)：IT 管理者が GitHub Copilot の managed settings で Learning Mode について設定できること。

## 検証の記録

| 項目 | 内容 |
|---|---|
| 日付 | 2026-12-23 |
| Windows | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64。Node.js 24.24.0。.NET SDK 10.0.405（`RollForward` が `Major` なので、プログラムは .NET 10.0.16 で動作）。リリースに含まれる `wxc-exec` v1.3.0 x64 |
| Windows の Rust | GitHub Actions でビルドし（`windows-latest`、イメージ `windows-2025-vs2026` のバージョン 20261213.340.1、Rust 1.100.1、`x86_64-pc-windows-msvc`）、上の PC で `verify.mjs --rust-exe` を使って実行した。その PC ではビルドしていない |
| Linux | WSL2 の Ubuntu 24.04.1、カーネル 6.18.64.2-microsoft-standard-WSL2。Node.js 24.13.1、.NET SDK 10.0.107、Rust 1.100.1 |
| CI | 2026-12-26 のラボのワークフローの実行 51922660599。`ubuntu-24.04`（イメージ 20261129.29.1、カーネル 7.0.0-1020-azure、x64、Node.js 24.22.3、.NET SDK 11.0.100）と `ubuntu-24.04-arm`（イメージ 20261213.212.1、カーネル 7.0.0-1020-azure、AArch64、Node.js 24.24.0、.NET SDK 11.0.101）。どちらも Rust 1.100.1 |
| SDK | `@microsoft/mxc-sdk` 1.3.0、`Microsoft.Mxc.Sdk` 1.3.0、`mxc-sdk` 1.3.0 |
| 検証スクリプト | Windows：30 件成功。Linux：6 件成功、1 件スキップ（パート 5）。CI：Ubuntu の各ランナーで 6 件成功、1 件スキップ（パート 5） |
| プログラムを変えた確認 | 検証スクリプトを Windows の TypeScript で使って確かめた。どの変更も、それを見つけるための確認で、想定どおりの理由で検出された。ステップ 2 を `block` にする（パート 2）。ステップ 5 でも記録する（パート 4）。最終的なポリシーに `secrets` フォルダーを加える（パート 3 と 4）。`enumeratePaths` を `project\data` だけにする（パート 3 と 4）。フォルダーの外の拒否も記録の行に出す（パート 1〜3）。警告を出力しない（パート 2）。前のステップのレポートを残す（パート 3。ファイルがあると、`report.txt` への許可でツールは書き込めた）。記録の名前を `step<N>x` にする（パート 1〜3）。保存するリクエストからファイルシステムのポリシーを除く（保存したリクエストの確認が失敗し、パート 5 は飛ばされた）。C# では、記録の行の空白を 1 つ増やす（同じ出力の確認）。Linux では TypeScript で、メッセージを変える、ホストを確かめる前に作業用のフォルダーを作る。`enumeratePaths` を `project` だけにしたときは、手順 4 のとおり、すべての確認が成功した |
| `allow` と再起動 | 2026-12-23 に Windows を再起動する前は、ステップ 2 の拒否は 22 件で、3 回の実行で同じだった。再起動の後は、どの実行でも 34 件で、パート 2 で説明したエントリが加わった。`block` の記録は、再起動の前と後で同じだった。原因は分かっていない |
| `--audit` | 再起動の前に、作業用のフォルダーを含むフォルダーで実行したときは、提案は読み取り専用の `C:\Users` と読み書き可能な `C:\WINDOWS` だった。そのポリシーでは、ツールはトークンを読み、レポートは書けなかった。再起動の後は、提案に読み書き可能な `%USERPROFILE%\.copilot` も加わり、ツールはレポートを書けた |
| そのほかの確認 | ステップ 1〜4 を `wxc-exec` と JSON のリクエストで実行しても、同じ結果になった。ツールをフルパスで起動すると、ツールより上のフォルダーがすべて読める場合を除いて、`Access is denied.` で止まった。`enumeratePaths` に 1 つのフォルダーを入れると、コマンドはその 1 階層下と 2 階層下のフォルダーの一覧を取れ、上のフォルダーの一覧は取れなかった。`processContainer.learningMode: true` だけでは、記録は書かれなかった |
| 検証していないこと | ネイティブのキャプチャがない Windows のホスト（メッセージは Linux でだけ確かめた）。ARM64 の Windows と、26300 以外のビルドの Windows。表示言語が英語でない Windows。`retainEtl`。ネットワークの拒否（ツールはネットワークを使わない）。macOS の Learning Mode |
