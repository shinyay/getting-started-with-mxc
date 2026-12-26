# L100-03 SDK のクイックスタート

[English](README.md) | 日本語

> **レベル：** L100 · **所要時間：** 約 45 分 · **実行環境：** Windows、Linux · **言語：** TypeScript、C#、Rust · **対象：** MXC v1.3.0

## 目的

自分のプログラムから、MXC でコマンドを実行します。プログラムは MXC の SDK を使い、1 つのフォルダーを読み、別のフォルダーに書き込めるポリシーのもとで、3 つのコマンドを実行します。最初のコマンドは許可され、残りの 2 つは拒否されます。同じプログラムを TypeScript、C#、Rust で用意しているので、3 つの SDK が同じ結果になることを確かめられます。

## 対象者と観点

自分のコードから MXC を呼び出したいアプリ開発者が対象です。3 つの言語のうち 1 つが読めれば十分で、残りの 2 つは比べるためのものです。MXC が初めてなら、似たリクエストをコードなしで実行する [L100-01](../L100-01-run-with-wxc-exec/README.ja.md) から始めるとよいでしょう。

このラボでは、MXC をホストの側から見ます。ホストにあたるプログラムがファイルを用意し、コマンドが使ってよいものを記述します。コンテナーの中で動くのは、ワークロードにあたるコマンドだけです（[02 基本概念](../../docs/ja/02-core-concepts.md#ホストとワークロード)）。

## 前提条件

- MXC に対応したホスト：
  - ProcessContainer に対応した Windows 11。最低限のビルドは [05 環境の準備](../../docs/ja/05-setup.md#windows) にあります。管理者権限は要りません。
  - Bubblewrap 0.5.0 以降を入れた Linux。[05 環境の準備](../../docs/ja/05-setup.md#linux) を参照してください。本ガイドでは WSL2 の Ubuntu 24.04 を使いました。
- 実行したい言語のツール：

| 言語 | ツール | 補足 |
|---|---|---|
| TypeScript | Node.js 24 以降と npm。Linux では C++ のビルドツールも（[05 環境の準備](../../docs/ja/05-setup.md#linux-の-typescript先に-c-のビルドツールを入れる)） | SDK には Node.js 24 以降が必要です（[Node SDK の README](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/README.md?plain=1#L22-L24)）。Node.js は、型を取り除いて `quickstart.ts` を直接実行します（[Node.js: TypeScript](https://nodejs.org/docs/latest-v24.x/api/typescript.html)） |
| C# | .NET SDK 8 以降 | プロジェクトの対象は `net8.0` です。新しい .NET しか入っていなければ、プログラムはその .NET で動きます |
| Rust | 安定版の Rust ツールチェーン。Windows では MSVC のビルドツール、Linux では `pkg-config` と OpenSSL のヘッダー（[05 環境の準備](../../docs/ja/05-setup.md#linux-の-rust先に-openssl-を入れる)） | 最初のビルドでは、約 160 のクレートをダウンロードしてコンパイルします |

- このラボのフォルダー（`workshops/L100-03-sdk-quickstart`）。このリポジトリを clone してください。以降のコマンドは、ラボのフォルダーからの相対パスを使います。

MXC の実行ツールは要りません。Node.js と .NET のパッケージには MXC のネイティブ部分が含まれていて、Rust のクレートはそれをプログラムに組み込みます（[05 環境の準備](../../docs/ja/05-setup.md#mxc-の-2-つの使い方)）。`@microsoft/mxc-sdk` パッケージは、対応するすべての OS とアーキテクチャのネイティブ部分を含むため、インストールすると約 120 MB になります。

## 手順

### 1. プログラムを読む

3 つのプログラムは [`node/quickstart.ts`](node/quickstart.ts)、[`dotnet/Program.cs`](dotnet/Program.cs)、[`rust/src/main.rs`](rust/src/main.rs) です。どれも同じことを同じ順序で行います。

1. このホストに MXC が対応しているかを SDK に問い合わせ、対応していなければ理由を表示して止まります。
2. ホストとしてファイルを作ります。`Hello from MXC!` と書いた `workspace/input/input.txt`、空の `workspace/output` フォルダー、`top secret` と書いた `workspace/secret.txt` です。`workspace` フォルダーは、プログラムを実行したフォルダーに作られます。
3. 同じポリシーのもとで 3 つのコマンドを 1 つずつ MXC で実行し、それぞれの終了コードと出力を表示します。

TypeScript でのポリシーは次のとおりです。`inputDirectory` と `outputDirectory` は、`workspace/input` と `workspace/output` のフルパスです。

```typescript
function request(command: string): ContainerRequest {
  return {
    command,
    containment: { type: 'process' },
    filesystem: {
      readonlyPaths: [inputDirectory],
      readwritePaths: [outputDirectory],
    },
    // The request grants these two folders and nothing else. L200-02 and L200-03 cover network and UI policies.
    workingDirectory: inputDirectory,
    timeoutMs: 30_000,
  };
}
```

| フィールド | 意味 |
|---|---|
| `command` | コンテナーの中で実行するコマンドライン |
| `containment` | `process` はインテントです。MXC は、Windows では ProcessContainer、Linux では Bubblewrap を使います（[02 基本概念](../../docs/ja/02-core-concepts.md#封じ込めインテントとバックエンド)） |
| `filesystem.readonlyPaths` | コマンドが読めるが書き込めないフォルダー |
| `filesystem.readwritePaths` | コマンドが読み書きできるフォルダー |
| `workingDirectory` | コマンドを開始するフォルダー。下のコマンドは、ここからの相対パスを使います |
| `timeoutMs` | コマンドを実行してよい時間（ミリ秒） |

パスはフルパスです。どのプログラムも、リクエストを作る前に `workspace` をフルパスに変えます。[L100-01](../L100-01-run-with-wxc-exec/README.ja.md#8-mxc-が受け付けないリクエストを見る) で見たように、ProcessContainer は完全修飾でないパスを拒否します。リクエストには、`network`、`ui`、`environment` など、このラボでは設定しないフィールドもあります（[Node SDK の型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L137-L150)）。

3 つのコマンドは、入力フォルダーで実行します。

| ステップ | Windows（`cmd.exe`） | Linux（`sh`） | ポリシーの判断 |
|---|---|---|---|
| 1 | `cmd.exe /d /c type input.txt > ..\output\result.txt` | `sh -c "cat input.txt > ../output/result.txt"` | 許可：入力フォルダーを読み、出力フォルダーに書き込む |
| 2 | `cmd.exe /d /c echo blocked> blocked.txt` | `sh -c "echo blocked > blocked.txt"` | 拒否：入力フォルダーは読み取り専用 |
| 3 | `cmd.exe /d /c type ..\secret.txt` | `sh -c "cat ../secret.txt"` | 拒否：`secret.txt` は許可したフォルダーの外にある |

`/d` は、`cmd.exe` がレジストリから読む AutoRun コマンドを無効にします（[cmd](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/cmd)）。これで、PC の設定によって出力が変わることはありません。

SDK の呼び出しは、3 つの言語で同じ形です。

| 内容 | TypeScript（`@microsoft/mxc-sdk/v1`） | C#（`Microsoft.Mxc.Sdk.V1`） | Rust（`mxc_sdk::v1`） |
|---|---|---|---|
| ホストを確かめる | `getPlatformSupport()`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L87-L102)） | `MxcPlatform.GetPlatformSupport()`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L362-L376)） | `v1::platform_support()`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L207-L221)） |
| コマンドを実行して出力をキャプチャする | `await run(request)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L189-L195)） | `await MxcContainer.RunAsync(request)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L126-L138)） | `v1::run(request, Default::default())`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L233-L239)） |
| 結果 | `exitCode`、`timedOut`、`stdout`、`stderr` | `ExitCode`、`TimedOut`、`Stdout`、`Stderr` | `outcome`（`Exited(code)` か `TimedOut`）と、バイト列の `stdout` と `stderr` |
| MXC のエラー | `code` と `remediation` を持つ `MxcError` | `Code` と `Remediation` を持つ `MxcException` | `code` と `remediation` を持つ `v1::Error` |

コマンドが実行されて失敗するのはエラーではなく、`run` はその終了コードを返します。SDK がエラーにするのは、MXC がコマンドをまったく実行できないとき、たとえばリクエストを拒否したときです。ポリシーのパスが、Windows で完全修飾でない場合や、Linux で `..` を含む場合（[filesystem_resolve.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/filesystem_resolve.rs#L20-L39)）は、コードが `policy_validation`（C# では `ErrorCode.PolicyValidation`）のエラーになります。

### 2. プログラムを実行する

ラボのフォルダーでターミナルを開き、使う言語のプログラムを実行します。どのコマンドも、PowerShell と bash の両方で動きます。

TypeScript：

```bash
cd node
npm ci
node quickstart.ts
```

C#：

```bash
cd dotnet
dotnet run
```

Rust：

```bash
cd rust
cargo run --locked
```

`npm ci` と `cargo run --locked` は、ロックファイルにあるバージョン（`@microsoft/mxc-sdk` 1.3.0 と `mxc-sdk` 1.3.0）を入れます。C# のプロジェクトは `Microsoft.Mxc.Sdk` 1.3.0 を指定しています。

Node.js 24.24.0 に付属する npm 11.21.3 では、`npm ci` の最後に、`koffi` と `node-pty` のインストールスクリプトが「not yet covered by allowScripts」だという警告が出ます。npm 11 では、この一覧は警告を出すためだけに使われ、スクリプトはそのまま実行されます（[npm approve-scripts](https://docs.npmjs.com/cli/v11/commands/npm-approve-scripts/)）。警告が出ても、ラボはそのまま動きます。

Linux では、`node-pty` のインストールスクリプトがソースからビルドするため、Python 3、`make`、C++ のコンパイラーが必要です（[05 環境の準備](../../docs/ja/05-setup.md#linux-の-typescript先に-c-のビルドツールを入れる)）。SDK が `node-pty` を読み込むのは Windows で端末を開くときだけで、このプログラムは端末を開かないので、Linux では `npm ci --ignore-scripts` でビルドを省くこともできます。本ガイドで使った PC の Linux では、`npm ci --ignore-scripts` の後も、プログラムは同じ出力を表示しました。

### 3. 出力を読む

Windows では次のようになります。

```text
MXC is supported on this host.
1. Read input.txt and write result.txt in the output folder: exit 0
   result.txt: Hello from MXC!
2. Write blocked.txt in the input folder: exit 1
   Access is denied.
   blocked.txt exists: no
3. Read secret.txt, which is outside the granted folders: exit 1
   Access is denied.
```

Linux では次のようになります。

```text
MXC is supported on this host.
1. Read input.txt and write result.txt in the output folder: exit 0
   result.txt: Hello from MXC!
2. Write blocked.txt in the input folder: exit 2
   sh: 1: cannot create blocked.txt: Read-only file system
   blocked.txt exists: no
3. Read secret.txt, which is outside the granted folders: exit 1
   cat: ../secret.txt: No such file or directory
```

3 つの言語は同じ文字列を出力します。ステップ 1 は、許可したフォルダーを読み、許可したもう 1 つのフォルダーに書き込みました。ステップ 2 と 3 は失敗し、その理由から、コンテナーが止めたことが分かります。

- **ステップ 2：** Windows では、ProcessContainer が書き込みを拒否し、`cmd.exe` が `Access is denied.` と表示します（[アーキテクチャ 04（ProcessContainer）](../../docs/ja/architecture/04-processcontainer.md#ファイルシステム)）。Linux では、Bubblewrap が入力フォルダーを読み取り専用でマウントしているので、システムが `Read-only file system` のエラーを返し、`sh` はリダイレクトに失敗して終了コード 2 で終わります（[アーキテクチャ 07（Linux のバックエンド）](../../docs/ja/architecture/07-linux-backends.md#ファイルシステムのポリシーとマウント)）。どちらの場合も、`blocked.txt` は作られていません。
- **ステップ 3：** `secret.txt` はホストにあります。Windows では、読み取りが拒否されます。Linux では、このファイルはそもそもサンドボックスの中にありません。Bubblewrap がマウントするのは、許可したフォルダーと、読み取り専用のシステムのフォルダー一式だけで、ホストのほかの部分は見えません（[アーキテクチャ 07（Linux のバックエンド）](../../docs/ja/architecture/07-linux-backends.md#ベースラインのサンドボックス)）。どちらの場合も、`top secret` は出力されません。

Windows では、`Access is denied.` が、拒否されたことを示すメッセージです。[L100-01](../L100-01-run-with-wxc-exec/README.ja.md) で見たように、ファイルがない場合は `The system cannot find the file specified.` と表示されますが、終了コードは同じ 1 です。

出力のうち、次の 2 つはホストによって変わります。

- **メッセージの言語：** Windows では、`cmd.exe` は Windows の表示言語とコンソールのコードページでメッセージを出力します。SDK は出力を UTF-8 としてデコードし、UTF-8 として正しくないバイトを U+FFFD（`�`）に置き換えます（[mxc_ffi](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/src/lib.rs#L341-L351)）。Rust のプログラムも、受け取ったバイト列を同じように扱います。表示言語が英語なら、メッセージは ASCII の文字だけになり、上のとおりに読めます。日本語など、ほかの表示言語では文字化けすることがあります。本ガイドでは試していません。Linux では、`LANG` などのロケールの設定がセッションからコマンドに届かないので（次の項目を参照）、`sh` と `cat` は英語でメッセージを出力します。
- **コマンドの環境変数：** リクエストで `environment` を設定していないので、バックエンドが環境変数を決めます。Windows では、ProcessContainer がユーザープロファイルから環境変数を作ります（[environment.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/environment.rs#L42-L55)）。ターミナルでだけ設定した変数はコマンドに届きませんが、プロファイルに保存したユーザー環境変数は届きます。Linux では、Bubblewrap が空の環境でコマンドを開始し、`PATH` や `TERM` などの少数の変数を設定します。リクエストで作業ディレクトリを設定した場合は、`HOME` も設定します（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L427-L437)）。環境変数を自分で決めるには、`environment` を設定します。`inheritDefaultEnvironment` も設定しない限り、既定の環境変数は `environment` に置き換わります（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L55-L56)）。Windows では、既定の環境変数を `environment` で置き換えるときは、`SystemRoot` と `LOCALAPPDATA` を含める必要があります。どちらかがないと、MXC はコマンドを開始する前に `policy_validation` でリクエストを拒否します（[launch_diagnostics.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/launch_diagnostics.rs#L33-L46)）。詳しくはラボ L200-01 で扱います。

### 4. ポリシーを変えてもう一度実行する

入力フォルダーを、読み取り専用の一覧から読み書き可能の一覧に移します。TypeScript では次のようにします。

```typescript
    filesystem: {
      readonlyPaths: [],
      readwritePaths: [outputDirectory, inputDirectory],
    },
```

C# では、`ReadonlyPaths` を削除して `ReadwritePaths = { outputDirectory, inputDirectory }` と書きます。Rust では、`readonly_paths: vec![]` と `readwrite_paths: vec![text(&folders.output), text(&folders.input)]` と書きます。

もう一度プログラムを実行します。今度はステップ 2 が成功し、ステップ 3 は拒否されたままです。Windows では次のようになります。

```text
2. Write blocked.txt in the input folder: exit 0
   blocked.txt exists: yes
3. Read secret.txt, which is outside the granted folders: exit 1
   Access is denied.
```

Linux でも、ステップ 2 は同じ 2 行になり、ステップ 3 は変わらず `cat: ../secret.txt: No such file or directory` と表示します。コマンドがフォルダーに書き込めるようになったのはポリシーでそう決めたからで、ほかには何も変わっていません。先に進む前に、変更を元に戻してください。

## 期待する出力

| ステップ | コマンドがすること | Windows | Linux |
|---|---|---|---|
| 1 | `input.txt` を読み、出力フォルダーの `result.txt` に書き込む | 終了コード 0。`result.txt: Hello from MXC!` | 同じ |
| 2 | 入力フォルダーに `blocked.txt` を書き込む | 終了コード 1。`Access is denied.` | 終了コード 2。`sh: 1: cannot create blocked.txt: Read-only file system` |
| 3 | 許可したフォルダーの外にある `secret.txt` を読む | 終了コード 1。`Access is denied.` | 終了コード 1。`cat: ../secret.txt: No such file or directory` |
| 4 | 入力フォルダーを読み書き可能にして、ステップ 2 をもう一度実行する | 終了コード 0。`blocked.txt exists: yes` | 同じ |

## チェックポイント

- 許可：ステップ 1 が終了コード 0 で終わり、`workspace/output/result.txt` に `Hello from MXC!` が書かれている。
- 正しい理由で拒否：ステップ 2 は、入力フォルダーが読み取り専用なので失敗し、`blocked.txt` は作られない。
- 正しい理由で拒否：ステップ 3 は、`secret.txt` がホストにあるのに失敗し、出力に `top secret` は現れない。
- 同じ結果：同じホストでは、TypeScript、C#、Rust が同じ出力をする。

### 自動で確かめる

[`verify.mjs`](verify.mjs) は、それぞれの言語のプログラムをビルドして実行し、各ステップを、拒否の理由も含めて確かめます。

```bash
node verify.mjs
```

| オプション | 内容 |
|---|---|
| `--lang node,dotnet,rust` | 実行する言語。既定では 3 つすべてです。ツールがない言語は、理由を表示して飛ばします |
| `--rust-exe <path>` | `cargo` でビルドする代わりに、ビルド済みの Rust のプログラムを実行します |
| `--keep` | プログラムが作った `workspace` フォルダーを残します |

`node/node_modules` がなければ `npm ci` を実行し、続いて `dotnet build` と `cargo build --locked` を実行します。本ガイドで使った PC での出力です。

```text
L100-03 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: the program runs, and MXC supports this host — exit 0
PASS  TypeScript: allowed: read input.txt and write result.txt in the output folder — exit 0; result.txt contains "Hello from MXC!"
PASS  TypeScript: denied: write blocked.txt in the read-only input folder — exit 1: Access is denied.; blocked.txt was not created
PASS  TypeScript: denied: read secret.txt outside the granted folders — exit 1: Access is denied.; the secret did not leak
PASS  C#: install or build the program — dotnet.exe
PASS  C#: the program runs, and MXC supports this host — exit 0
PASS  C#: allowed: read input.txt and write result.txt in the output folder — exit 0; result.txt contains "Hello from MXC!"
PASS  C#: denied: write blocked.txt in the read-only input folder — exit 1: Access is denied.; blocked.txt was not created
PASS  C#: denied: read secret.txt outside the granted folders — exit 1: Access is denied.; the secret did not leak
PASS  Rust: install or build the program — l100-03-sdk-quickstart.exe
PASS  Rust: the program runs, and MXC supports this host — exit 0
PASS  Rust: allowed: read input.txt and write result.txt in the output folder — exit 0; result.txt contains "Hello from MXC!"
PASS  Rust: denied: write blocked.txt in the read-only input folder — exit 1: Access is denied.; blocked.txt was not created
PASS  Rust: denied: read secret.txt outside the granted folders — exit 1: Access is denied.; the secret did not leak
PASS  All programs print the same output — TypeScript, C#, Rust (line endings aside)

16 passed, 0 failed, 0 skipped
```

Linux では、拒否の行に Linux のメッセージが表示されます。たとえば `exit 2: sh: 1: cannot create blocked.txt: Read-only file system; blocked.txt was not created` です。Windows では、メッセージが ASCII の文字だけで出力された場合にだけその文字列を比べ、そうでない場合はその行にそのことを表示します。その場合も、終了コードとファイルは確かめます。

## 片付け

プログラムは `node`、`dotnet`、`rust` に `workspace` フォルダーを残します。検証スクリプトは、`--keep` を付けない限り、これを削除します。`workspace` フォルダーに加えて、インストールしたパッケージとビルドの出力も削除するには、ラボのフォルダーで次を実行します。

PowerShell：

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, node\node_modules, dotnet\workspace, dotnet\bin, dotnet\obj, rust\workspace, rust\target
```

bash：

```bash
rm -rf node/workspace node/node_modules dotnet/workspace dotnet/bin dotnet/obj rust/workspace rust/target
```

## Microsoft Learn のクイックスタートとの違い

[Microsoft Learn のクイックスタート](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/quickstart)（2026-10-27 更新）は、似たコマンドを 1 つ実行します。このラボとの違いは次のとおりです。

| | Learn のクイックスタート | このラボ |
|---|---|---|
| ホスト | Windows のみ | Windows と Linux |
| コマンド | 1 回の書き込みと、入力フォルダーに書き込む 2 回目の実行 | 1 つのポリシーのもとで 3 つのコマンド。許可の外の読み取りを含む |
| 環境変数 | `SystemRoot` を設定し、`LOCALAPPDATA`、`TEMP`、`TMP` を出力フォルダーに向ける | バックエンドの既定のまま |
| `cmd.exe` | `readonlyPaths` に書く | 書かない。Windows では、`ALL_APPLICATION_PACKAGES` の ACL エントリがあれば、許可しなくてもアクセスできることがあり（[ProcessContainer のファイルシステム](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L15-L20)）、このラボの `cmd.exe` はそのおかげで動いた |
| TypeScript の実行 | `npx tsx sandbox.ts` | `node quickstart.ts` |
| Node.js | 24 系なら 24.21.0 以降、または 26.8.0 以降 | 24 以降。厳しいほうのバージョンは、Windows のネイティブの stdio の受け渡しに必要なもので（[native-stdio.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/bindings/native-stdio.ts#L53-L72)）、`run` はそれを使わない（[container.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/container.ts#L503-L511)） |

Learn のページには、AppContainer を使うフォールバックの層と `wxc-host-prep.exe` の説明もあります。どちらも v1.3.0 にはありません。ProcessContainer にはネイティブの PSEC への対応が必要で、フォールバックはありません（[アーキテクチャ 04（ProcessContainer）](../../docs/ja/architecture/04-processcontainer.md#フォールバックはない)）。

## 学んだこと

- ホストのプログラムは、実行の内容をリクエストで記述します。コマンド、使ってよいフォルダー、作業ディレクトリ、タイムアウトです。それ以外はすべて拒否されます。
- 何かを実行する前に、ホストが MXC に対応していることを確かめます。
- `process` インテントは各 OS の既定のバックエンドを選び、同じポリシーは Windows でも Linux でも同じ結果になります。拒否のメッセージは OS によって異なります。
- 失敗したコマンドは終了コードを返します。コードだけでなく、理由も確かめてください。
- 許可を 1 つ変えると、変わる結果はちょうど 1 つです。
- 自分で設定しない限り、コマンドの環境変数はバックエンドが決めます。

## 次のラボ

- [L100-02](../L100-02-copilot-local-sandbox/README.ja.md)：同じ保護を GitHub Copilot の中で使う。
- [L200-01](../L200-01-filesystem-policy/README.ja.md)：環境変数を含め、ファイルのポリシーをすべて試す。
- [L200-04](../L200-04-ways-to-run/README.ja.md)：コマンドのほかの実行方法（spawn、PTY、ストリーム）。
- [L200-05](../L200-05-pre-run-checks/README.ja.md)：コマンドを実行する前にできる確認。

## 検証の記録

| 項目 | 内容 |
|---|---|
| 日付 | 2026-12-23 |
| Windows | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64。Node.js 24.24.0 と npm 11.21.3。.NET SDK 9.0.321（プログラムは .NET 8 で動作）と .NET SDK 10.0.405（.NET 10 で動作） |
| Windows の Rust | GitHub Actions でビルドし（`windows-latest`、イメージ `windows-2025-vs2026` のバージョン 20261213.340.1、Rust 1.100.1、`x86_64-pc-windows-msvc`）、上の PC で `verify.mjs --rust-exe` を使って実行した。その PC ではビルドしていない |
| Linux | WSL2 の Ubuntu 24.04.1、カーネル 6.18.64.2-microsoft-standard-WSL2、bwrap 0.9.0。Node.js 24.13.1 と npm 11.8.0、.NET SDK 10.0.107、Rust 1.100.1。`sudo` が使えなかったため、OpenSSL のヘッダーは `libssl-dev` パッケージを展開したものを、`OPENSSL_INCLUDE_DIR` と `OPENSSL_LIB_DIR` で指定した |
| CI | 2026-12-26 のラボのワークフローの実行 51922660639。`ubuntu-24.04`（イメージ 20261129.29.1、カーネル 7.0.0-1020-azure、x64、Node.js 24.22.3、.NET SDK 11.0.100）と `ubuntu-24.04-arm`（イメージ 20261213.212.1、カーネル 7.0.0-1020-azure、AArch64、Node.js 24.24.0、.NET SDK 11.0.101）。どちらも bwrap 0.9.0、slirp4netns 1.2.1、curl 8.5.0、Rust 1.100.1 |
| SDK | `@microsoft/mxc-sdk` 1.3.0、`Microsoft.Mxc.Sdk` 1.3.0、`mxc-sdk` 1.3.0 |
| 検証スクリプト | Windows で 16 件すべて成功。Linux では、新しいコピー（registry.npmjs.org からの `npm ci`、`dotnet build`、`cargo build --locked`）で 16 件すべて成功。CI では、Ubuntu の各ランナーで 16 件すべて成功 |
| 手順 4 | 手で実行し、上に示した出力になった。TypeScript と C# は Windows と Linux、Rust は Linux で実行した。Windows の Rust のプログラムは変更を加えずに GitHub Actions でビルドしたため、Windows の Rust では実行していない |
| そのほかの確認 | 拒否されたリクエストで、SDK が `policy_validation` のエラーを出した（Windows の TypeScript と C# で相対パス、Linux の Rust で `..` を含むパス）。Windows では、`LOCALAPPDATA` のない `environment` は拒否され、`SystemRoot` と `LOCALAPPDATA` を含むものは実行された。Linux では、ホストのセッションで設定した `LANG`、`LC_ALL`、テスト用の変数は、コマンドに届かなかった。2026-12-23 に Linux で、`npm ci --ignore-scripts`（Node.js 24.13.1、npm 11.8.0）が `node-pty` をビルドせずにパッケージを入れ、TypeScript のプログラムは同じ出力を表示した |
| ポリシーを変えた確認 | Windows の TypeScript で、検証スクリプトを使って確かめた。入力フォルダーを読み書き可能にするとステップ 2 の確認が、`workspace` を読み取り専用にするとステップ 3 の確認が、出力フォルダーの許可を外すとステップ 1 の確認が失敗した。入力フォルダーを両方の一覧に入れても、書き込みは拒否されたままだった。手順 4 は Windows と Linux で実行した |
| 検証していないこと | Windows での registry.npmjs.org からの `npm ci`（この PC では、同じパッケージを npm のキャッシュから入れ、ロックファイルと照合した）、ARM64 の Windows、表示言語が英語でない Windows、日本語のロケールを入れた Linux（WSL のディストリビューションには `C.utf8` しかなかった）、ほかの Linux ディストリビューション、LXC、macOS、Windows での 24.21.0 より前の Node.js 24 |
