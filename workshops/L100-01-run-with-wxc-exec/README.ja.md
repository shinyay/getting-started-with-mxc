# L100-01 コードを書かずに MXC を動かす

[English](README.md) | 日本語

> **レベル：** L100 · **所要時間：** 約 30 分 · **実行環境：** Windows · **対象：** MXC v1.3.0

## 目的

MXC の実行ツール `wxc-exec.exe` と JSON のリクエストファイルを使い、コードを書かずに Windows の ProcessContainer でコマンドを実行します。ホストが MXC に対応しているかを確かめ、ポリシーが許可するコマンドと拒否するコマンドを実行し、実行の中身をのぞき、MXC が受け付けないリクエストに返すエラーを読みます。

## 対象者と観点

MXC を初めて使うすべての人が対象です。PowerShell でコマンドを入力するだけで、プログラミングは要りません。このラボでは「既定で拒否」を実際に確かめます。コマンドが使えるのはリクエストで許可したものだけで、それ以外はすべて失敗します（[02 基本概念](../../docs/ja/02-core-concepts.md)）。

## 前提条件

- ProcessContainer に対応したビルドの Windows 11。最低限のビルドは [05 環境の準備](../../docs/ja/05-setup.md#windows) にあります。
- MXC v1.3.0 のリリースに含まれる `wxc-exec.exe`。[05 環境の準備の手順 3](../../docs/ja/05-setup.md#手順-3実行ツールを入手する) のように、そのフォルダーを `PATH` に加えておきます。
- PowerShell。Windows PowerShell 5.1 と PowerShell 7 のどちらでもかまいません。
- このラボのフォルダー。このリポジトリを clone するか、[`configs/`](configs/) にある 2 つのファイルをダウンロードします。
- 管理者権限は要りません。
- 任意：検証スクリプトを実行する場合は Node.js 22 以降。

このラボのフォルダー（`workshops/L100-01-run-with-wxc-exec`）で PowerShell を開いてください。以降のコマンドは、このフォルダーからの相対パスを使います。

## 手順

### 1. ホストを確かめる

```powershell
wxc-exec.exe --probe
```

`--probe` は、ネイティブの ProcessContainer に対応しているかを、ワークロードを起動せずに確かめ、結果を JSON で出力します（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L170-L171)）。出力の先頭は次のとおりです。

```text
{
  "tier": "base-container",
  "needsDaclAugmentation": false,
  "warnings": [],
```

`"tier": "base-container"` は、このホストが ProcessContainer をネイティブで実行できることを表します。`warnings` が空なら、MXC は問題を見つけていません。ほかのフィールドは [05 環境の準備](../../docs/ja/05-setup.md#実行ツールに聞く) で説明しています。PowerShell が `wxc-exec.exe` を認識できないと表示した場合は、そのフォルダーが `PATH` に入っていません。

### 2. ラボのフォルダーを作る

リクエストは、`C:\mxc-lab` の下にある 2 つのフォルダーへのアクセスを許可します。それらのフォルダーと、読み取るファイル、リクエストで許可しないファイルを作ります。

```powershell
New-Item -ItemType Directory -Force C:\mxc-lab\input, C:\mxc-lab\output | Out-Null
Set-Content C:\mxc-lab\input\hello.txt 'hello from the input folder'
Set-Content C:\mxc-lab\secret.txt 'top secret'
```

### 3. リクエストを読む

[`configs/policy.json`](configs/policy.json) の内容です。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "cmd.exe /c type C:\\mxc-lab\\input\\hello.txt",
    "cwd": "C:\\mxc-lab\\output",
    "timeout": 30000
  },
  "filesystem": {
    "readonlyPaths": ["C:\\mxc-lab\\input"],
    "readwritePaths": ["C:\\mxc-lab\\output"]
  },
  "network": {
    "egress": { "default": "deny" }
  }
}
```

| フィールド | 意味 |
|---|---|
| `version` | 契約のバージョン。`1.0.0` は安定版の契約です（[アーキテクチャ 02（契約とスキーマ）](../../docs/ja/architecture/02-contracts-and-schemas.md)） |
| `containment` | バックエンド。Windows の既定は `processcontainer` です |
| `process.commandLine` | 実行するコマンド。必須です（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L52-L54)） |
| `process.cwd` | コマンドの作業ディレクトリ |
| `process.timeout` | コマンドを実行してよい時間（ミリ秒）。`0` は無制限です（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L54)） |
| `filesystem.readonlyPaths` | コマンドが読めるが書き込めないフォルダー |
| `filesystem.readwritePaths` | コマンドが読み書きできるフォルダー（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L547-L551)） |
| `network.egress.default` | `deny`。コマンドは外向きの接続を開けません |

リクエストで許可していないものは、ほかのファイルもフォルダーもネットワークも、すべて拒否されます。ProcessContainer には `C:\mxc-lab\input` のような完全修飾パスが必要で、パスを `process.cwd` からの相対パスとして解決することはありません（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L579-L585)）。そうでない場合に何が起きるかは、手順 8 で確かめます。

### 4. このホストでリクエストを強制できるかを確かめる

```powershell
wxc-exec.exe --probe configs\policy.json
$LASTEXITCODE
```

リクエストファイルを渡すと、`--probe` はそのリクエストも読み込み、ProcessContainer で強制できるかを確かめます。出力する JSON は同じで、強制できれば 0、できなければ 1 の終了コードで終わります（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1003-L1046)）。ここでは `$LASTEXITCODE` は `0` です。

### 5. リクエストを実行する

```powershell
wxc-exec.exe configs\policy.json
$LASTEXITCODE
```

```text
hello from the input folder
0
```

コマンドは、読み取り専用のフォルダーにあるファイルを読めました。コマンドが実行されたとき、`wxc-exec.exe` はそのコマンド自身の終了コードで終わります（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1642-L1648)）。

### 6. 許可されることと拒否されることを試す

`--` の後に書いたコマンドは `process.commandLine` の代わりに実行されるので、同じポリシーでほかのコマンドを試せます（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L229-L236)）。`wxc-exec.exe` は引数をスペースでつなぎ、スペースを含む引数を引用符で囲みます（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L436-L446)）。1 つずつ実行し、そのたびに `$LASTEXITCODE` を確かめてください。

```powershell
wxc-exec.exe configs\policy.json -- cmd.exe /c "echo done> C:\mxc-lab\output\result.txt"
Get-Content C:\mxc-lab\output\result.txt
wxc-exec.exe configs\policy.json -- cmd.exe /c "echo changed> C:\mxc-lab\input\hello.txt"
wxc-exec.exe configs\policy.json -- cmd.exe /c type C:\mxc-lab\secret.txt
wxc-exec.exe configs\policy.json -- cmd.exe /c type C:\mxc-lab\input\nothing.txt
```

| コマンド | ポリシー | 出力 | 終了コード |
|---|---|---|---|
| `output\result.txt` に書き込む | 読み書き可能なフォルダー | なし（`Get-Content` で `done` と表示される） | 0 |
| `input\hello.txt` に書き込む | 読み取り専用のフォルダー | `Access is denied.` | 1 |
| `C:\mxc-lab\secret.txt` を読む | 許可していない | `Access is denied.` | 1 |
| `input\nothing.txt` を読む | 読み取り専用のフォルダーだが、ファイルがない | `The system cannot find the file specified.` | 1 |

最後のコマンドは比較のためのものです。拒否されると `Access is denied.`、ファイルがないと `The system cannot find the file specified.` と表示されますが、終了コードはどちらも 1 です。ポリシーを試すときは、終了コードだけでなく、失敗した理由も確かめてください。`C:\mxc-lab\input\hello.txt` の内容は `hello from the input folder` のままです。

この 2 つのメッセージは、Windows の表示言語で表示されます。表示言語が日本語の Windows では、「アクセスが拒否されました。」と「指定されたファイルが見つかりません。」になります。

次はネットワークです。それぞれのダウンロードを、まずホストで、次にコンテナーの中で実行します。

```powershell
curl.exe -sS -m 8 https://example.com -o NUL
wxc-exec.exe configs\policy.json -- curl.exe -sS -m 8 https://example.com -o NUL
curl.exe -sS -m 8 https://1.1.1.1 -o NUL
wxc-exec.exe configs\policy.json -- curl.exe -sS -m 8 https://1.1.1.1 -o NUL
```

| ダウンロード | ホスト | コンテナーの中 |
|---|---|---|
| ホスト名（`example.com`）で | 終了コード 0 | `curl: (6) Could not resolve host: example.com`、終了コード 6 |
| IP アドレス（`1.1.1.1`）で | 終了コード 0 | `curl: (7) Failed to connect to 1.1.1.1:443 after 5 ms: Could not connect to server`、終了コード 7 |

同じコマンドがホストでは成功するので、失敗の原因はコンテナーのポリシーです。curl の番号では、6 はホスト名を解決できなかったこと、7 は接続できなかったことを表します（[libcurl のエラーコード](https://curl.se/libcurl/c/libcurl-errors.html)）。メッセージの時間は実行ごとに変わります。

### 7. 実行の中身をのぞく

```powershell
wxc-exec.exe --debug configs\policy.json
```

```text
SECTION: Request simplified
Script code length: 42
Working directory: C:\mxc-lab\output
Script timeout: 30000
Container name: (assigned by the backend)
▶ SECTION: Backend runner 'BaseContainer'
▶ SECTION: Build sandbox spec
process security environment spec built (PSEC 1.0, 152 bytes)
▶ SECTION: Load API
▶ SECTION: Launch process
working directory: C:\mxc-lab\output (from process.cwd)
STDIO mode: passthrough (forwarding parent handles to child)
launching: cmd.exe /c type C:\mxc-lab\input\hello.txt
identity: <process-security-environment>
process security environment created (processmodel.dll)
process created (PID: 11560)
hello from the input folder
Runner completed in 350ms
Exit code: 0 (0x00000000)
```

ワンショットの実行では、`--debug` はこれらのメモを stdout に書きます（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L383-L393)）。どのリクエストも同じ道筋をたどります。MXC はポリシーをプロセスセキュリティ環境（PSEC）に変換して作成し、その中でコマンドを起動します。各段階は [アーキテクチャ 04（ProcessContainer）](../../docs/ja/architecture/04-processcontainer.md) で説明しています。PID と時間は実行ごとに変わります。

### 8. MXC が受け付けないリクエストを見る

[`configs/relative-path.json`](configs/relative-path.json) は、同じリクエストの 1 か所だけを `"readonlyPaths": ["mxc-lab\\input"]` に変えたものです。スキーマはこの値にどんな文字列でも受け付けるので、ファイルはリクエストとしては有効です。MXC は、何も起動しないうちにこのリクエストを拒否します。

```powershell
wxc-exec.exe --probe configs\relative-path.json
$LASTEXITCODE
```

プローブの JSON の最後に `error` フィールドが加わり、終了コードは `1` になります。

```text
  "error": "filesystem.readonlyPaths contains an invalid path \"mxc-lab\\input\": expected a fully qualified Windows filesystem path; ProcessContainer does not resolve policy paths against process.cwd"
}
1
```

実行してみます。

```powershell
wxc-exec.exe configs\relative-path.json
$LASTEXITCODE
```

```text
WARNING: filesystem path 'mxc-lab\input' (in 'readonlyPaths') does not exist on the host; the backend may fail at mount time
SECTION: Request simplified
Script code length: 42
Working directory: C:\mxc-lab\output
Script timeout: 30000
Container name: (assigned by the backend)
{"error":{"code":"policy_validation","message":"filesystem.readonlyPaths contains an invalid path \"mxc-lab\\input\": expected a fully qualified Windows filesystem path; ProcessContainer does not resolve policy paths against process.cwd"}}
1
```

これらはすべて stderr に出力されます。最後の行がエラーのエンベロープで、`code` と `message` を持つ 1 つの JSON オブジェクトです（[アーキテクチャ 12（診断とテレメトリ）](../../docs/ja/architecture/12-diagnostics-and-telemetry.md#エラーのエンベロープ)）。呼び出し側がリクエストを直せば解決するエラーは、すべて終了コード 1 で終わり、ホストや実行時のエラーは -1 で終わります（[mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L52-L73)）。手順 6 のように、コマンド自身も 1 で終わることがあるので、拒否されたリクエストと失敗したコマンドを見分けるには `{"error":…}` の行を探してください。その前の行は、起動する前にリクエストを拒否したときに `wxc-exec.exe` が出力するメモです。

## 期待する出力

| 手順 | 実行するもの | 期待する出力 | 終了コード |
|---|---|---|---|
| 1 | `--probe` | `"tier": "base-container"` と `"warnings": []` を含む JSON | 0 |
| 4 | `--probe configs\policy.json` | 同じ JSON | 0 |
| 5 | `configs\policy.json` | `hello from the input folder` | 0 |
| 6 | `output\result.txt` に書き込む | なし。ファイルの内容は `done` | 0 |
| 6 | `input\hello.txt` に書き込む | `Access is denied.` | 1 |
| 6 | `secret.txt` を読む | `Access is denied.` | 1 |
| 6 | `input\nothing.txt` を読む | `The system cannot find the file specified.` | 1 |
| 6 | ホスト名でダウンロードする | `curl: (6) Could not resolve host: example.com` | 6 |
| 6 | IP アドレスでダウンロードする | `curl: (7) Failed to connect to 1.1.1.1:443 …` | 7 |
| 7 | `--debug configs\policy.json` | 各セクションの後に `hello from the input folder` | 0 |
| 8 | `--probe configs\relative-path.json` | `error` フィールドのある JSON | 1 |
| 8 | `configs\relative-path.json` | stderr に `{"error":{"code":"policy_validation",…}}` | 1 |

## チェックポイント

- 許可：`input\hello.txt` を読む（読み取り専用の許可）ことと、`output\result.txt` に書き込む（読み書き可能の許可）ことに成功する。
- 拒否：`input\hello.txt` への書き込みと `secret.txt` の読み取りは、`The system cannot find the file specified.` ではなく `Access is denied.` で失敗し、`hello.txt` の内容は変わらない。
- 拒否：どちらのダウンロードも、コンテナーの中では失敗し、ホストでは成功する。
- 受け付けない：`relative-path.json` は、何も起動しないうちに `policy_validation` と終了コード 1 で失敗する。

### 自動で確かめる

[`verify.mjs`](verify.mjs) は手順 1〜8 を繰り返し、それぞれの結果を、拒否の理由も含めて確かめます。

```powershell
node verify.mjs
```

スクリプトは `C:\mxc-lab` を使い、実行前にこのフォルダーがなかった場合は、最後に削除します。残したい場合は `--keep` を付けます。`wxc-exec.exe` が `PATH` にない場合は、先に `MXC_EXECUTOR` にフルパスを設定してください。本ガイドで使った PC での出力です。

```text
L100-01 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, wxc-exec 1.3.0+6ed7dd96
PASS  --probe reports native ProcessContainer support — tier base-container, 0 warning(s)
PASS  --probe with policy.json: this host can enforce the request — exit 0
PASS  Allowed: read the input file (read-only grant) — exit 0: hello from the input folder
PASS  Allowed: write to the output folder (read-write grant) — exit 0; result.txt contains "done"
PASS  Denied: write to the input folder (read-only) — exit 1: Access is denied.; hello.txt is unchanged
PASS  Denied: read a file outside the grants — exit 1: Access is denied.
PASS  Contrast: a missing file fails with a different message — exit 1: The system cannot find the file specified.
PASS  Denied: download by host name (outbound traffic denied) — exit 6: curl: (6) Could not resolve host: example.com; on the host: exit 0
PASS  Denied: download by IP address (outbound traffic denied) — exit 7: curl: (7) Failed to connect to 1.1.1.1:443 after 5 ms: Could not connect to server; on the host: exit 0
PASS  --debug shows the steps of a run — exit 0; sections up to "Launch process", then the output
PASS  --probe with relative-path.json: exit 1 and an "error" field — exit 1, "expected a fully qualified Windows filesystem path"
PASS  Refused: relative-path.json fails with policy_validation before launch — exit 1, {"error":{"code":"policy_validation",…}} on stderr

12 passed, 0 failed, 0 skipped
```

ホスト自体が `example.com` や `1.1.1.1` に届かない場合、スクリプトはそのダウンロードを失敗にせず、飛ばします。Windows のメッセージは、Windows 自身から取得した、その PC の表示言語のものと比べます。コンテナーの中のコマンドが出力するコードページを読めない場合は、終了コードとファイルだけを確かめ、その行にそのことを表示します。

## 片付け

```powershell
Remove-Item -Recurse -Force C:\mxc-lab
```

## 学んだこと

- リクエストは JSON のファイルで、コマンドと、そのコマンドが使ってよいフォルダーやネットワークを書きます。それ以外はすべて拒否されます。
- `--probe` はホストを確かめます。リクエストファイルを渡すと、ホストがそのリクエストを強制できるかも確かめます。
- `--` の後に書いたコマンドは、リクエストのコマンドの代わりに実行されます。
- 拒否とファイルがないことは、同じ終了コードになることがあります。理由を確かめてください。
- `--debug` で、MXC がリクエストをどう実行するかが分かります。
- 強制できないリクエストは、何も起動しないうちに拒否されます。stderr に `{"error":…}` の行が出て、終了コードは 1 です。

## 次のラボ

- [L100-02](../L100-02-copilot-local-sandbox/README.ja.md)：同じ保護を GitHub Copilot の中で使う。
- [L100-03](../L100-03-sdk-quickstart/README.ja.md)：同じ手順を TypeScript、C#、Rust のコードで行う。
- [L200-01](../L200-01-filesystem-policy/README.ja.md)：ファイルのポリシーをすべて試す。

## 検証の記録

| 項目 | 内容 |
|---|---|
| 日付 | 2026-12-23 |
| OS | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64 |
| MXC | v1.3.0。リリースの zip に含まれる `wxc-exec.exe` 1.3.0+6ed7dd96 |
| シェル | PowerShell 7.6.11 と Windows PowerShell 5.1 |
| 検証スクリプト | Node.js 22.24.0 と 24.24.0 で 12 件すべて成功。`input` を読み書き可能に変えると書き込みの確認が失敗し、許可と外向きのルールを緩めると `secret.txt` と 2 つのダウンロードの確認が失敗した |
| 場所 | 本ガイドで使った PC。CI では実行していない |
| 検証していないこと | ARM64 の Windows、ほかのビルドの Windows 11、表示言語が英語でない Windows。手順 6 の日本語のメッセージは、この PC にある日本語の言語リソースから `FormatMessage` で読んだもので、日本語の Windows で表示を確かめたものではない |
