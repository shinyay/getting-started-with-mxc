# ポリシーのレシピ集

[English](../en/09-policy-cookbook.md) | 日本語

> **レベル：** L200–L300 · **読む時間：** 約 30 分 · **対象：** MXC v1.3.0（2026-12-19 リリース）。特に記載のないレシピは、2026-12-26 に、Windows では `wxc-exec`（ProcessContainer）で、WSL2 では `lxc-exec`（Bubblewrap）で実行しました。

このページには、よくある作業のための封じ込めのポリシーを、コピーしてすぐに使える形で集めました。各レシピには、Windows 用と Linux 用のリクエスト、実行したときに起きたこと、注意する点を載せています。レシピをコピーしたら、パスとコマンドを書き換え、確認のためのコマンドは残してください。ポリシーは、何を遮断するかをテストで示せて初めて信頼できます。

レシピは、実行ツール（Windows では `wxc-exec`、Linux では `lxc-exec`）に渡すリクエストのファイルです。SDK では、同じポリシーをそれぞれの型で組み立てます。その例は、ラボで TypeScript、C#、Rust の 3 つの言語で示しています。各設定がなぜそう動くのかは、[アーキテクチャ 03（ポリシーモデル）](architecture/03-policy-model.md)で説明しています。

## 始める前に

### 使うフォルダー

レシピは 1 つのフォルダーの中で作業します。Windows では `C:\mxc-cookbook`、Linux では `/tmp/mxc-cookbook` です。

| パス | 中身 | レシピでの役割 |
|---|---|---|
| `input/data.txt` | `input data` | 読む入力 |
| `output/` | なし | コマンドが書き込む唯一のフォルダー |
| `project/README.md` | `project readme` | プロジェクトのファイル |
| `project/.env` | `API_KEY=not-a-real-key` | プロジェクトの中の秘密のファイル |
| `project/secrets/token.txt` | `token` | プロジェクトの中の秘密のフォルダー |
| `outside.txt` | `outside` | どのレシピも許可しないファイル |

Windows では、PowerShell で次を実行します。

```powershell
$root = 'C:\mxc-cookbook'
New-Item -ItemType Directory -Force "$root\input", "$root\output", "$root\project\secrets" | Out-Null
Set-Content "$root\input\data.txt" 'input data'
Set-Content "$root\project\README.md" 'project readme'
Set-Content "$root\project\.env" 'API_KEY=not-a-real-key'
Set-Content "$root\project\secrets\token.txt" 'token'
Set-Content "$root\outside.txt" 'outside'
```

Linux では次を実行します。

```bash
root=/tmp/mxc-cookbook
mkdir -p "$root/input" "$root/output" "$root/project/secrets"
echo 'input data' > "$root/input/data.txt"
echo 'project readme' > "$root/project/README.md"
echo 'API_KEY=not-a-real-key' > "$root/project/.env"
echo 'token' > "$root/project/secrets/token.txt"
echo 'outside' > "$root/outside.txt"
```

フォルダーに書き込むレシピもあります。本ガイドでの実行と同じく、毎回同じ状態から始めるには、レシピごとにフォルダーを削除して作り直してください。

### レシピを実行する

レシピを `recipe.json` などのファイルに保存し、実行ツールに渡します。実行ツールの入手先は [05 MXC の環境の準備](05-setup.md#手順-3実行ツールを入手する)に、動くことの確かめ方は[手順 4](05-setup.md#手順-4mxc-が動くことを確かめる)にあります。

```powershell
wxc-exec.exe recipe.json
```

```bash
lxc-exec recipe.json
```

実行せずにリクエストを確かめるには、`--dry-run` を付けます。リクエストを検証して終了し、`--probe` より多くの問題を見つけます（[L200-05](../../workshops/L200-05-pre-run-checks/README.ja.md)）。

返ってくるものは次のとおりです。

- コマンド自身の出力。コマンドが自分で終了したときは、その終了コードも返ります。
- MXC が失敗したときは、stderr に 1 行の JSON `{"error":{"code":"…","message":"…"}}` が出ます。このとき実行ツールは、`backend_unavailable` と `backend_error` では -1 で、ほかの 10 個のコードでは 1 で終了します（[mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L53-L73)）。Linux では、-1 は 255 として現れます。例外が 1 つあります。プログラムが `0xC0000142` で起動に失敗したとき、`wxc-exec` は UI のポリシーについてのヒントを含む `backend_error` を出力しますが、終了コードはプログラム自身のものです（[L200-03](../../workshops/L200-03-ui-policy/README.ja.md#3-ui-セクションなしで-uiprobe-を実行する)）。
- コマンド自身が失敗したときは、JSON の行は出ません。MXC は終了コードをそのまま返し、何も加えません（[script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L144-L173)）。そのため、終了コード 1 だけでは、どちらが失敗したのか分かりません。JSON の行を探してください。
- 警告は、1 件ごとに `{"warning":{"message":"…"}}` の行で出ます。実行が成功したときも出ます（[script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L212-L224)）。

### ネットワークのレシピで使うホストのヘルパー

ネットワークのレシピのうち 2 つは、ホストで動くものを必要とします。`127.0.0.1:8765` の Web サーバーと、`example.com:443` だけを許可する `127.0.0.1:8766` のプロキシです。次のスクリプトを `cookbook-host.mjs` として保存し、別のターミナルで Node.js で実行してください。止めるときは <kbd>Ctrl</kbd>+<kbd>C</kbd> を押します。

```js
// cookbook-host.mjs: a loopback web server and an allowlist proxy for the policy cookbook.
import http from 'node:http';
import net from 'node:net';

http.createServer((req, res) => {
  console.log(`server: ${req.method} ${req.url}`);
  res.end('hello from the host\n');
}).listen(8765, '127.0.0.1');

const allowed = new Set(['example.com:443']);
const proxy = http.createServer((req, res) => {
  console.log(`proxy: plain HTTP ${req.url} -> 403`);
  res.writeHead(403).end();
});
proxy.on('connect', (req, client, head) => {
  if (!allowed.has(req.url)) {
    console.log(`proxy: CONNECT ${req.url} -> 403`);
    client.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    return;
  }
  console.log(`proxy: CONNECT ${req.url} -> 200`);
  const [host, port] = req.url.split(':');
  const upstream = net.connect(Number(port), host, () => {
    client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    if (head.length) upstream.write(head);
    upstream.pipe(client);
    client.pipe(upstream);
  });
  upstream.on('error', () => client.destroy());
  client.on('error', () => upstream.destroy());
});
proxy.listen(8766, '127.0.0.1', () => console.log('listening on 127.0.0.1:8765 and 127.0.0.1:8766'));
```

このプロキシは、これらのレシピのためだけのものです。確かめるのは各 `CONNECT` リクエストのホストとポートだけで、ほかには何も確かめません。資格情報も扱うプロキシは、[L400-03](../../workshops/L400-03-credential-proxy/README.ja.md) で作ります。

### すべてのレシピに共通の決まり

1. **頼りにする既定値は書く。** ネットワークと UI は、省略すると既定で拒否になります。ただし、「セクションを省略しても、すべてのバックエンドが制限を強制する証拠にはならない」とされています（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L41)）。このページのレシピは、どれも `"egress": { "default": "deny" }` を書いています。
2. **`cwd` には、ポリシーで許可したフォルダーを指定する。** `cwd` がないと、ProcessContainer は、存在する最初の `readwritePaths` のフォルダー、なければ存在する最初の `readonlyPaths` のフォルダー、それもなければシステムドライブのルートでコマンドを開始します。Bubblewrap は、ポリシーからフォルダーを選びません（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L468-L485)）。コンテナーはドライブのルートを読めません。ルートで開始した `cmd.exe` は `The current directory is invalid.` と表示し、組み込みのコマンドは動いたものの、ほかのプログラムは起動できませんでした。
3. **完全なパスを使う。** ProcessContainer は完全修飾でないパスを拒否し、Bubblewrap と LXC は `..` を含むパスを拒否します（[アーキテクチャ 03](architecture/03-policy-model.md#ファイルシステム)）。
4. **成功すべきことと一緒に、失敗すべきことも試す。** どのレシピも、遮断されるはずのコマンドを実行します。表には両方の結果を載せています。
5. **終了コードだけでなく stderr も読む。** 理由は[レシピを実行する](#レシピを実行する)で説明しました。

<!-- figure:F09 -->
![図 F09：同じ拒否でも、Windows と Linux では表示が違う](../../assets/figures/ja/denials-per-os.svg)

<details>
<summary>図 F09 の説明</summary>

同じ拒否でも、Windows と Linux では表示が違うことを示す表。行は、コマンドが止められた 8 つの場面。列は Windows（ProcessContainer）と Linux（Bubblewrap）。セルは、2026-12-26 に wxc-exec と lxc-exec で実行したときに表示されたメッセージの要点。ファイルの 4 行では、Windows はどれも「Access is denied.」と表示した。Linux は、許可のないファイルと拒否したフォルダー内を読むと No such file or directory、拒否したファイルを読むと Permission denied、読み取り専用の場所に書くと Read-only file system と表示した。Linux の最初の 3 つのセルは枠で囲み、注 1 を付けた。注 1 によると、Linux では隠し方が表示に出る。許可のないパスは存在せず、拒否したフォルダーは空で、拒否したファイルは開けない /dev/null になる。ルールにないアドレスに接続する場面と、プロキシを通らずに接続する場面では、Windows は curl: (7) で、それぞれ 5 ms と 4 ms で失敗し、Linux は curl: (28) で、5 秒でタイムアウトした。Linux のこの 2 つのセルは枠で囲み、注 2 を付けた。Linux はタイムアウトし、Windows はすぐ失敗した。ルールかプロキシがあると、Linux の curl は自分のタイムアウトまで待った。プロキシが断るホストに接続すると、どちらも応答 403 だが、curl の終了コードは Windows が 7、Linux が 56。process.timeout を超えると、どちらも backend\_error で、終了コードは Windows が -1、Linux が 255。この 2 行は 1 つの枠で囲み、注 3 を付けた。終了コードは OS ごとに違って見える。同じ 403 でも、2 つの版の curl は 7 と 56 を返し、Linux のシェルは -1 を 255 と表示する。終了コードではなく、403 や backend\_error を確かめる。下の強調した帯は結論で、特定のメッセージではなく、アクセスが失敗することを確かめる。成功すべきことと一緒に失敗すべきことを OS ごとに試し、どのクライアントにもタイムアウトを付ける。

</details>
<!-- /figure:F09 -->

## レシピの一覧

| レシピ | 使う場面 | 主な設定 | Windows | Linux |
|---|---|---|---|---|
| [入力を読んで 1 つのフォルダーにだけ書く](#入力を読んで-1-つのフォルダーにだけ書く) | 入力ファイルから出力ファイルを作るコマンド | `filesystem` | あり | あり |
| [書き込めるプロジェクトの中の秘密を守る](#書き込めるプロジェクトの中の秘密を守る) | 秘密を含むプロジェクトを、コマンドが変更する | `filesystem.deniedPaths` | あり | あり |
| [中身を読ませずにフォルダーの一覧を見せる](#中身を読ませずにフォルダーの一覧を見せる) | ツールに必要なのはファイルの名前だけで、中身は要らない | `processContainer.filesystem.enumeratePaths` | あり | — |
| [コマンドに必要な変数だけを渡す](#コマンドに必要な変数だけを渡す) | プロファイルに保存した変数を、コマンドに見せてはいけない | `process.env` | あり | あり |
| [すべての通信を遮断する](#すべての通信を遮断する) | ネットワークを使わないコマンド | `network` | あり | あり |
| [1 つの宛先だけを許可する](#1-つの宛先だけを許可する) | アドレスが決まっている 1 つのサービス | `network.egress.allow` | あり | あり |
| [ホストのサーバーに接続する](#ホストのサーバーに接続する) | `127.0.0.1` で動くローカルのサービス | `network.ingress.hostLoopback` | あり | 拒否される |
| [すべての通信を自分のプロキシに通す](#すべての通信を自分のプロキシに通す) | ホスト名で決まる接続先を、自分のプロキシに判断させる | `runtimeConfig.networkProxy` | あり | あり |
| [長く動きすぎるコマンドを止める](#長く動きすぎるコマンドを止める) | すべてのコマンド | `process.timeout` | あり | あり |
| [UI を持つプログラムを許可する](#ui-を持つプログラムを許可する) | ウィンドウを使うプログラム | `ui` | L200-03 から | — |
| [実行の記録からポリシーを作る](#実行の記録からポリシーを作る) | コマンドに何が必要か分からない | `processContainer.captureDenials` | あり | — |
| [エージェントのツールのコマンドを封じ込める](#エージェントのツールのコマンドを封じ込める) | コマンドをモデルが選ぶ | ここまでのすべて | あり | あり |
| [コマンドの間でコンテナーを残す](#コマンドの間でコンテナーを残す) | 複数のコマンドで 1 つのコンテナーを使う | ライフサイクルのリクエスト | L300-02 と L300-03 から | — |

「—」は、Linux 版がないレシピです。「L200-03 から」のように書いたものは、リクエストをラボから取ったもので、このページのためには実行し直していません。

## ファイル

### 入力を読んで 1 つのフォルダーにだけ書く

入力ファイルから出力ファイルを作るコマンドに使います。変換ツール、ビルドの手順、テストの実行などです。

Windows：

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "filesystem": {
    "readonlyPaths": ["C:\\mxc-cookbook\\input"],
    "readwritePaths": ["C:\\mxc-cookbook\\output"]
  },
  "network": { "egress": { "default": "deny" } },
  "process": {
    "commandLine": "cmd.exe /d /c type C:\\mxc-cookbook\\input\\data.txt & copy /y C:\\mxc-cookbook\\input\\data.txt C:\\mxc-cookbook\\output\\copy.txt & echo x> C:\\mxc-cookbook\\input\\new.txt & type C:\\mxc-cookbook\\outside.txt",
    "cwd": "C:\\mxc-cookbook\\output",
    "timeout": 30000
  }
}
```

Linux：

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "filesystem": {
    "readonlyPaths": ["/tmp/mxc-cookbook/input"],
    "readwritePaths": ["/tmp/mxc-cookbook/output"]
  },
  "network": { "egress": { "default": "deny" } },
  "process": {
    "commandLine": "cat /tmp/mxc-cookbook/input/data.txt; cp /tmp/mxc-cookbook/input/data.txt /tmp/mxc-cookbook/output/copy.txt && echo copied; echo x > /tmp/mxc-cookbook/input/new.txt; cat /tmp/mxc-cookbook/outside.txt",
    "cwd": "/tmp/mxc-cookbook/output",
    "timeout": 30000
  }
}
```

| 確認 | Windows | Linux |
|---|---|---|
| `input/data.txt` を読む | `input data` | `input data` |
| `output` にコピーする | `1 file(s) copied.` | `copied` |
| `input` に書き込む | `Access is denied.` | `sh: 1: cannot create /tmp/mxc-cookbook/input/new.txt: Read-only file system` |
| 許可のない `outside.txt` を読む | `Access is denied.` | `cat: /tmp/mxc-cookbook/outside.txt: No such file or directory` |
| 終了コード | 1 | 1 |

どちらの OS でも、ホストに新しくできたファイルは `output/copy.txt` だけでした。

- 終了コードはコマンド自身のものです。最後に実行した `type` と `cat` が失敗したためで、MXC はエラーを出力していません。
- Linux では、許可のないパスはサンドボックスの中に存在しません。Bubblewrap は、読み取り専用のベースラインと許可からサンドボックスのファイルシステムを組み立て、`/tmp` はサンドボックス専用の空のフォルダーになります（[アーキテクチャ 07](architecture/07-linux-backends.md#ベースラインのサンドボックス)）。Windows では、ファイルは存在しますが、開こうとすると拒否されます。

### 書き込めるプロジェクトの中の秘密を守る

`.env` ファイルや鍵のフォルダーのような秘密も含むプロジェクトを、コマンドが変更する必要があるときに使います。

Windows：

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "filesystem": {
    "readwritePaths": ["C:\\mxc-cookbook\\project"],
    "deniedPaths": ["C:\\mxc-cookbook\\project\\secrets", "C:\\mxc-cookbook\\project\\.env"]
  },
  "network": { "egress": { "default": "deny" } },
  "process": {
    "commandLine": "cmd.exe /d /c type README.md & echo x> notes.txt & type .env & type secrets\\token.txt & echo x> secrets\\new.txt",
    "cwd": "C:\\mxc-cookbook\\project",
    "timeout": 30000
  }
}
```

Linux：

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "filesystem": {
    "readwritePaths": ["/tmp/mxc-cookbook/project"],
    "deniedPaths": ["/tmp/mxc-cookbook/project/secrets", "/tmp/mxc-cookbook/project/.env"]
  },
  "network": { "egress": { "default": "deny" } },
  "process": {
    "commandLine": "cat README.md; echo x > notes.txt && echo wrote notes.txt; cat .env; echo \".env exit=$?\"; cat secrets/token.txt; echo x > secrets/new.txt",
    "cwd": "/tmp/mxc-cookbook/project",
    "timeout": 30000
  }
}
```

| 確認 | Windows | Linux |
|---|---|---|
| `README.md` を読む | `project readme` | `project readme` |
| プロジェクトに `notes.txt` を書く | 書き込めた | `wrote notes.txt` |
| 拒否したファイル `.env` を読む | `Access is denied.` | `cat: .env: Permission denied` |
| 拒否したフォルダーの中の `secrets/token.txt` を読む | `Access is denied.` | `cat: secrets/token.txt: No such file or directory` |
| `secrets` に書き込む | `Access is denied.` | `sh: 1: cannot create secrets/new.txt: Read-only file system` |
| 終了コード | 1 | 2。失敗したリダイレクトによる |

- 読み書き可能な許可の中にある拒否したパスは、どちらの OS でも拒否されたままです。ProcessContainer でのこの組み合わせは、スキーマに書かれています（[アーキテクチャ 03](architecture/03-policy-model.md#パスが重なるとき)）。Bubblewrap は深いパスを親より後にマウントするので、拒否が勝ちます（[アーキテクチャ 07](architecture/07-linux-backends.md#ファイルシステムのポリシーとマウント)）。
- エラーのメッセージは OS によって違います。Bubblewrap は、拒否したフォルダーには空の読み取り専用のフォルダーを、拒否したファイルにはデバイスへのアクセスを許さないマウントの上の `/dev/null` を重ねます（[アーキテクチャ 07](architecture/07-linux-backends.md#ファイルシステムのポリシーとマウント)）。特定のメッセージではなく、アクセスが失敗することを確かめてください。
- Windows の `deniedPaths` には OS のネイティブの対応が必要で、`wxc-exec --probe` はこれを `baseContainerSupportsDenyPaths` として報告します。対応がないと、MXC は実行前にリクエストを拒否します（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L575-L577)）。

### 中身を読ませずにフォルダーの一覧を見せる

Windows だけのレシピです。ツリーを検索するときのように、どのファイルがあるかはツールに見せたいが、中身は読ませたくないときに使います。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "filesystem": { "readwritePaths": ["C:\\mxc-cookbook\\output"] },
  "network": { "egress": { "default": "deny" } },
  "processContainer": {
    "filesystem": { "enumeratePaths": ["C:\\mxc-cookbook"] }
  },
  "process": {
    "commandLine": "cmd.exe /d /c (for %f in (C:\\mxc-cookbook\\*) do @echo %~nxf) & (for /d %f in (C:\\mxc-cookbook\\*) do @echo %~nxf\\) & type C:\\mxc-cookbook\\outside.txt",
    "cwd": "C:\\mxc-cookbook\\output",
    "timeout": 30000
  }
}
```

| 確認 | `enumeratePaths` あり | `processContainer` を除いた同じリクエスト |
|---|---|---|
| `C:\mxc-cookbook` のファイルの一覧 | `outside.txt` | 何も出ない |
| フォルダーの一覧 | `input\`、`output\`、`project\` | 何も出ない |
| `outside.txt` を読む | `Access is denied.` | `Access is denied.` |
| 終了コード | 1 | 1 |

- この設定は ProcessContainer のものです。PSEC 1.1 が必要で、プローブはこれを `baseContainerSupportsEnumeratePaths` として報告します。`leastPrivilege` とは組み合わせられず、ほかのバックエンドはこの設定を拒否します（[アーキテクチャ 03](architecture/03-policy-model.md#列挙だけのアクセス)）。
- コマンドは、一覧を `dir` ではなく `for` で取ります。`dir` は、ポリシーで `C:\` も読めるようにしない限り、`Access is denied.` と表示しました（[L200-01](../../workshops/L200-01-filesystem-policy/README.ja.md#パート-3-一覧は見られるが中身は読めないフォルダー)）。

## 環境変数

### コマンドに必要な変数だけを渡す

ユーザープロファイルに保存した変数をコマンドに見せたくないときや、決まった環境変数でコマンドを動かしたいときに使います。

Windows：`<user>` はアカウント名です。`LOCALAPPDATA` には `$env:LOCALAPPDATA` の値を書いてください。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "network": { "egress": { "default": "deny" } },
  "process": {
    "commandLine": "cmd.exe /d /c set",
    "env": [
      "APP_MODE=test",
      "SystemRoot=C:\\Windows",
      "LOCALAPPDATA=C:\\Users\\<user>\\AppData\\Local"
    ],
    "timeout": 30000
  }
}
```

Linux：

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "network": { "egress": { "default": "deny" } },
  "process": {
    "commandLine": "env",
    "env": ["APP_MODE=test"],
    "timeout": 30000
  }
}
```

レシピを実行したスクリプトは、自分の環境に `HOST_SECRET` を設定していました。Windows では、コマンドは次の 8 つの変数を表示しました。ID は `…` に置き換えています。

```text
APP_MODE=test
COMSPEC=C:\WINDOWS\SYSTEM32\cmd.exe
LOCALAPPDATA=C:\Users\<user>\AppData\Local\Packages\sandbox.{…}\AC
PATHEXT=.COM;.EXE;.BAT;.CMD;.VBS;.JS;.WS;.MSC
PROMPT=$P$G
SystemRoot=C:\Windows
TEMP=C:\Users\<user>\AppData\Local\Packages\sandbox.{…}\AC\Temp
TMP=C:\Users\<user>\AppData\Local\Packages\sandbox.{…}\AC\Temp
```

Linux では次のとおりです。

```text
APP_MODE=test
PWD=/
```

- `HOST_SECRET` は、どちらの OS でも現れませんでした。MXC は呼び出し元の環境変数を渡しません（[L200-01](../../workshops/L200-01-filesystem-policy/README.ja.md#パート-4-環境変数)）。
- `env` を指定すると、既定の環境変数を置き換えます。`inheritDefaultEnv: true` にすると、置き換えずに既定の環境変数の上に重ねます（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L506-L521)）。`env` がなければ、コマンドはバックエンドの既定の環境変数を受け取ります。Windows ではユーザープロファイルの環境変数で、そこに保存したトークンも含まれます（[L400-03](../../workshops/L400-03-credential-proxy/README.ja.md)）。
- Windows では `SystemRoot` と `LOCALAPPDATA` が必要で、ないと MXC は開始前にリクエストを拒否します（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L523-L529)）。この検査は、どんな値でも通ります。しかし Windows は、渡された `LOCALAPPDATA` の下にコンテナー専用のフォルダーを作り、`LOCALAPPDATA`、`TEMP`、`TMP` をそこに向けました（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L531-L533)）。このフォルダーは、実行の後には消えていました。`LOCALAPPDATA` には実際の値を渡してください。
- `COMSPEC`、`PATHEXT`、`PROMPT` は `cmd.exe` が加えたものです（[L200-01](../../workshops/L200-01-filesystem-policy/README.ja.md#パート-4-環境変数)）。
- コマンドが名前でプログラムを起動するなら、`PATH` も加えてください。`SystemRoot` と `LOCALAPPDATA` だけのとき、`cmd.exe /d /c curl.exe --version` は `'curl.exe' is not recognized as an internal or external command, operable program or batch file.` と表示しました。Linux では、`PATH` がないと `sh` が組み込みの検索パスを使います（[L200-01](../../workshops/L200-01-filesystem-policy/README.ja.md#パート-4-環境変数)）。
- Linux で `PWD=/` になったのは、リクエストに `cwd` がなく、スクリプトをサンドボックスの中にないフォルダーで実行したためです（[L200-01](../../workshops/L200-01-filesystem-policy/README.ja.md#パート-2-作業ディレクトリ)）。

## ネットワーク

### すべての通信を遮断する

ネットワークを使わないすべてのコマンドに使います。外向き、内向き、ホストのループバックの通信は、`network` を省略したときも既定で拒否されます（[アーキテクチャ 03](architecture/03-policy-model.md#ネットワーク)）。それでも、決まり 1 のとおり書いておきます。[エージェントのレシピ](#エージェントのツールのコマンドを封じ込める)では、3 つの方向をすべて書いています。

```json
{
  "network": {
    "egress": { "default": "deny" },
    "ingress": { "default": "deny", "hostLoopback": "deny" }
  }
}
```

この設定では、`curl https://1.1.1.1/` はどちらの OS でも失敗しました。Windows では `curl: (7) Failed to connect to 1.1.1.1:443 after 15 ms`、Linux では同じエラーが 0 ms で出ました。Linux では、ルールもプロキシもない外向きの拒否は隔離モードになり、サンドボックスには自分のループバックインターフェイスしかありません（[アーキテクチャ 07](architecture/07-linux-backends.md#ネットワークモードの中身)）。

### 1 つの宛先だけを許可する

アドレスとポートが決まっている 1 つのサービスにだけ、コマンドを接続させるときに使います。

Windows：

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "filesystem": { "readwritePaths": ["C:\\mxc-cookbook\\output"] },
  "network": {
    "egress": {
      "default": "deny",
      "allow": [{ "to": [{ "cidr": "1.1.1.1/32" }], "ports": [{ "protocol": "tcp", "port": 443 }] }]
    }
  },
  "process": {
    "commandLine": "cmd.exe /d /c curl.exe -sS -o NUL -w \"1.1.1.1: HTTP %{http_code}\\n\" --max-time 5 https://1.1.1.1/ & curl.exe -sS -o NUL --max-time 5 https://1.0.0.1/ || echo 1.0.0.1: blocked",
    "cwd": "C:\\mxc-cookbook\\output",
    "timeout": 30000
  }
}
```

Linux：

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "filesystem": { "readwritePaths": ["/tmp/mxc-cookbook/output"] },
  "network": {
    "egress": {
      "default": "deny",
      "allow": [{ "to": [{ "cidr": "1.1.1.1/32" }], "ports": [{ "protocol": "tcp", "port": 443 }] }]
    }
  },
  "process": {
    "commandLine": "curl -sS -o /dev/null -w '1.1.1.1: HTTP %{http_code}\\n' --max-time 5 https://1.1.1.1/; curl -sS -o /dev/null --max-time 5 https://1.0.0.1/ || echo 1.0.0.1: blocked",
    "cwd": "/tmp/mxc-cookbook/output",
    "timeout": 30000
  }
}
```

| 確認 | Windows | Linux |
|---|---|---|
| 許可した `https://1.1.1.1/` | `1.1.1.1: HTTP 301` | `1.1.1.1: HTTP 301` |
| 許可していない `https://1.0.0.1/` | `curl: (7) Failed to connect to 1.0.0.1:443 after 5 ms: Could not connect to server` | `curl: (28) Connection timed out after 5003 milliseconds` |
| 実行全体の時間 | 1.5 秒 | 5.3 秒 |

- ルールは数値で書きます。書けるのはアドレスの範囲とポートで、ホスト名は書けません（[アーキテクチャ 03](architecture/03-policy-model.md#ネットワーク)）。接続先を名前で決めるには、[プロキシ](#すべての通信を自分のプロキシに通す)を使います。
- Linux では、ルールを書くと、Bubblewrap はファイアウォールで強制するモードに切り替わります（[アーキテクチャ 07](architecture/07-linux-backends.md#ネットワークモードの中身)）。このモードでは、許可していないアドレスへの接続は拒否されずにタイムアウトしました。ここでの `--max-time` のように、どのクライアントにもタイムアウトを付けてください。Windows では、接続はすぐに失敗しました。

### ホストのサーバーに接続する

Windows だけのレシピです。テスト用のサーバーのように、自分の PC の `127.0.0.1` で待ち受けているサービスに、コマンドを接続させるときに使います。先に[ヘルパー](#ネットワークのレシピで使うホストのヘルパー)を起動してください。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "network": {
    "egress": { "default": "deny" },
    "ingress": { "hostLoopback": "allow" }
  },
  "process": {
    "commandLine": "curl.exe -sS --max-time 5 http://127.0.0.1:8765/",
    "timeout": 30000
  }
}
```

| リクエスト | 結果 |
|---|---|
| このリクエスト | `hello from the host`、終了コード 0 |
| `ingress` を除いた同じリクエスト | `curl: (7) Failed to connect to 127.0.0.1:8765 after 0 ms: Could not connect to server`、終了コード 7 |
| Linux で、`"containment": "bubblewrap"` にし、サンドボックスから見たホストのアドレス `10.0.2.2` を使った同じリクエスト | 12 ms で拒否、終了コード 255 |

Linux では、`lxc-exec` は次のように出力しました。

```text
{"error":{"code":"backend_error","message":"Bubblewrap: network.ingress.hostLoopback='allow' is not supported. The sandbox's loopback belongs to its own network namespace and is not the host's, so the host cannot dial a sandbox listener and nothing bridges the two. Use network.ingress.hostLoopback='deny'."}}
```

- Windows では、この設定にネイティブの対応が必要で、プローブはこれを `baseContainerSupportsIngressHostLoopbackAllow` として報告します。設定は両方向を要求しますが、どの方向が使えるかは Windows のビルドによって違います（[L200-02](../../workshops/L200-02-network-policy/README.ja.md#パート-4-ホストのループバック)）。
- このリクエストは `curl.exe` を直接実行するので、フォルダーの許可も `cwd` も要りません。
- Linux では、Bubblewrap はこの設定を拒否し（[bwrap_command.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L633)）、`10.0.2.2` への通信をすべてのルールより先に破棄します（[L200-02](../../workshops/L200-02-network-policy/README.ja.md#パート-4-ホストのループバック)）。

### すべての通信を自分のプロキシに通す

接続先をホスト名で決めたいときや、すべての接続を 1 か所で判断して記録したいときに使います。先に[ヘルパー](#ネットワークのレシピで使うホストのヘルパー)を起動してください。Windows と Linux では、必要なポリシーが違います。

Windows：

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "filesystem": { "readwritePaths": ["C:\\mxc-cookbook\\output"] },
  "network": {
    "egress": { "default": "deny" },
    "ingress": { "default": "allow", "hostLoopback": "allow" }
  },
  "runtimeConfig": { "networkProxy": "http://127.0.0.1:8766" },
  "process": {
    "commandLine": "cmd.exe /d /c curl.exe -sS -o NUL -w \"example.com: HTTP %{http_code}\\n\" --max-time 10 https://example.com/ & curl.exe -sS -o NUL --max-time 10 https://www.bing.com/ || echo www.bing.com: refused & curl.exe -sS -o NUL --max-time 5 --noproxy * https://1.1.1.1/ || echo direct: blocked",
    "cwd": "C:\\mxc-cookbook\\output",
    "timeout": 60000
  }
}
```

Linux：

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "filesystem": { "readwritePaths": ["/tmp/mxc-cookbook/output"] },
  "network": { "egress": { "default": "deny" } },
  "runtimeConfig": { "networkProxy": "http://127.0.0.1:8766" },
  "process": {
    "commandLine": "curl -sS -o /dev/null -w 'example.com: HTTP %{http_code}\\n' --max-time 10 https://example.com/; curl -sS -o /dev/null --max-time 10 https://www.bing.com/ || echo www.bing.com: refused; curl -sS -o /dev/null --max-time 5 --noproxy '*' https://1.1.1.1/ || echo direct: blocked",
    "cwd": "/tmp/mxc-cookbook/output",
    "timeout": 60000
  }
}
```

| 確認 | Windows | Linux |
|---|---|---|
| プロキシを通した、一覧にある `https://example.com/` | `example.com: HTTP 200` | `example.com: HTTP 200` |
| プロキシを通した、一覧にない `https://www.bing.com/` | `curl: (7) CONNECT tunnel failed, response 403` | `curl: (56) CONNECT tunnel failed, response 403` |
| `--noproxy` で直接接続する `https://1.1.1.1/` | `curl: (7) Failed to connect to 1.1.1.1:443 after 4 ms: Could not connect to server` | `curl: (28) Connection timed out after 5002 milliseconds` |
| プロキシの記録 | `CONNECT example.com:443 -> 200` と `CONNECT www.bing.com:443 -> 403` | 同じ |

- MXC はプロキシのアドレスを一般的なプロキシの環境変数でコマンドに渡し、curl はそれを使いました。Linux では、これらの変数は `10.0.2.2` を指します。サンドボックスからは、このアドレスでホストのプロキシに届きます（[L200-02](../../workshops/L200-02-network-policy/README.ja.md#パート-6-自作の許可リスト式プロキシ)）。
- 判断するのはプロキシで、MXC はプロキシを唯一の出口にします。直接の接続が失敗したのは、外向きの通信を拒否していたためです。契約は「協調的なプロキシの設定だけでは、任意の直接のソケットが遮断される保証にはならない」と警告しており、プロキシと直接のルールは組み合わせられません（[アーキテクチャ 03](architecture/03-policy-model.md#呼び出し側が管理するプロキシ)）。
- Windows では、このプロキシのようにパッケージの ID を持たないプロキシには、`ingress.default: "allow"` と `hostLoopback: "allow"` が必要です。Bubblewrap はこの 2 つをどちらも拒否し、外向きの拒否だけで足ります。Windows は Linux のポリシーを `malformed_request` で、Linux は Windows のポリシーを `backend_error` で拒否します（[L200-02](../../workshops/L200-02-network-policy/README.ja.md#パート-6-自作の許可リスト式プロキシ)）。
- ProcessContainer のガイドは、この Windows の構成を「最も強制力の弱い展開の選択肢」と呼び、「主に開発とデバッグのためのもの」としています（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L177-L181)）。ID を持つプロキシを `processContainer.network.allowedProxyPeer` に指定すると、Windows による強制が加わります。最も強く強制できるのは、パッケージ化した AppContainer のプロキシです（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L214-L225)）。
- 拒否されたトンネルを報告する終了コードは、2 つの curl のバージョンで違いました。終了コードではなく、403 が返ったことを確かめてください。

## プロセスと UI

### 長く動きすぎるコマンドを止める

すべてのコマンドに使います。上限は、通常の実行でかかる最長の時間より長くします。

Windows：

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "network": { "egress": { "default": "deny" } },
  "process": {
    "commandLine": "cmd.exe /d /c echo started & for /l %i in (0,0,1) do @rem",
    "timeout": 3000
  }
}
```

Linux：

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "network": { "egress": { "default": "deny" } },
  "process": {
    "commandLine": "echo started; sleep 30; echo finished",
    "timeout": 3000
  }
}
```

| 確認 | Windows | Linux |
|---|---|---|
| 上限までの出力 | `started` | `started` |
| stderr の出力 | `{"error":{"code":"backend_error","message":"script timed out after 3000ms: script timed out after 3000ms"}}` | `{"error":{"code":"backend_error","message":"script timed out after 3000ms: Bubblewrap: script timed out"}}` |
| 終了コード | -1 | 255 |
| 実行全体の時間 | 3.3 秒 | 3.0 秒 |

- `process.timeout` の単位はミリ秒で、`0` の意味はバックエンドによって違います（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L500)）。ProcessContainer では、上限がかかるのはコマンドを待つ時間で、その後の片付けは含みません。また、すべての子プロセスが終了したことも確かめません（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L502)）。
- タイムアウトは `backend_error` なので、どちらの実行ツールも -1 で終了します。Linux ではこれが 255 として現れ、Windows の Node.js は 4294967295 と報告します。
- 上限までに書き出された出力は残りました。
- Windows のコマンドは、CPU のコアを 1 つ使い続けるループです。コンテナーの中では、`timeout.exe` と `waitfor.exe` は何も出力せずにすぐ終了しました。

### UI を持つプログラムを許可する

Windows だけのレシピです。リクエストは [L200-03](../../workshops/L200-03-ui-policy/README.ja.md) から取ったもので、ラボでは 2026-12-23 に実行しました。このページのためには実行し直していません。

`ui` セクションがないと `ui.disable` は `true` になり、Windows は UI のシステムコールを遮断します。すると、`user32.dll` をインポートするプログラムは、起動する前に `0xC0000142` で失敗します。Node.js、Git、PowerShell のようなコンソールのプログラムも同じです。`cmd.exe` と `curl.exe` は動きます（[L200-03](../../workshops/L200-03-ui-policy/README.ja.md#3-ui-セクションなしで-uiprobe-を実行する)）。こうしたプログラムを動かすには、UI を許可します。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "C:\\mxc-ui\\bin\\UiProbe.exe info",
    "timeout": 30000
  },
  "filesystem": {
    "readonlyPaths": ["C:\\mxc-ui\\bin"]
  },
  "ui": {
    "disable": false
  }
}
```

- `ui.disable: false` にすると、プログラムはウィンドウを作れます。クリップボードと入力の注入は、`ui.clipboard`（`none`、`read`、`write`、`all`）と `ui.injection` で許可しない限り、遮断されたままです（[アーキテクチャ 03](architecture/03-policy-model.md#ui)）。
- `processContainer.ui` では、デスクトップの分離や IME などの Windows の設定を加えられます。[L200-03](../../workshops/L200-03-ui-policy/README.ja.md#5-アトムとウィンドウを分離する) では、これらを 1 つずつ試し、最後はすべてを許可する [`relaxed.json`](../../workshops/L200-03-ui-policy/configs/relaxed.json) まで進みます。
- IsolationSession と WSLc は `ui` セクションを拒否します。macOS では、Seatbelt が独自の UI のポリシーを強制します（[アーキテクチャ 03](architecture/03-policy-model.md#ui)）。

## 実行の記録からポリシーを作る

Windows だけのレシピです。Learning Mode は macOS の Seatbelt にもありますが、Linux のバックエンドにはありません（[アーキテクチャ 11](architecture/11-learning-mode-internals.md)）。コマンドがどのファイルを必要とするのか分からないときに使います。MXC に遮断したものを記録させ、作業に必要なものだけを許可します。

1. 今のポリシーに `block` モードの `captureDenials` を加えて、コマンドを実行します。アクセスは拒否されたまま記録されます（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L297-L306)）。このレシピのコマンドは、ポリシーがまだ許可していない `input` を読みます。

   ```json
   {
     "version": "1.0.0",
     "containment": "processcontainer",
     "filesystem": { "readwritePaths": ["C:\\mxc-cookbook\\output"] },
     "network": { "egress": { "default": "deny" } },
     "processContainer": {
       "captureDenials": { "mode": "block", "outputPath": "C:\\mxc-cookbook\\denials.json" }
     },
     "process": {
       "commandLine": "cmd.exe /d /c type C:\\mxc-cookbook\\input\\data.txt & echo x> C:\\mxc-cookbook\\output\\result.txt",
       "cwd": "C:\\mxc-cookbook\\output",
       "timeout": 60000
     }
   }
   ```

   コマンドは `Access is denied.` と表示し、`wxc-exec` は記録の場所を示す 1 行を stderr に出力しました。

   ```text
   {"type":"captureDenials","outputPath":"C:\\mxc-cookbook\\denials.<run-id>.json","exitCode":0,"totalDenials":7,"deniedResourcesTruncated":false}
   ```

   MXC は、実行どうしで上書きしないように、ファイル名に実行 ID（プロセス ID とランダムな接尾辞）を入れます（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L566-L578)）。隣には `denials.<run-id>.verbose.json` も書き出されました。

2. 記録を読みます。`denials` のリストには 7 件ありました。各項目には、プロセス ID とタイムスタンプもあります。`<SID>` は、アカウントのセキュリティ識別子を表します。

   | `resourceType` | `accessType` | `resource` |
   |---|---|---|
   | `file` | `write` | `C:\WINDOWS` |
   | `other` | `read` | `\REGISTRY\USER\<SID>\Console` |
   | `ui` | `unknown` | `ConvertToGui` |
   | `file` | `read` | `C:\` |
   | `file` | `write` | `C:\` |
   | `file` | `read` | `C:\mxc-cookbook\` |
   | `file` | `read` | `C:\mxc-cookbook\input\` |

3. 作業に必要なものだけを許可します。この作業は `input` を読むので、読み取り専用で加えます。ほかの項目は 2 回の実行の両方に現れ、それらがなくてもコマンドは作業を終えました。[L300-01](../../workshops/L300-01-learning-mode/README.ja.md) でも、`C:\WINDOWS` への書き込みのチェックはどの記録にもありました。

4. 許可を加えて、もう一度実行します。

   ```json
   {
     "version": "1.0.0",
     "containment": "processcontainer",
     "filesystem": {
       "readonlyPaths": ["C:\\mxc-cookbook\\input"],
       "readwritePaths": ["C:\\mxc-cookbook\\output"]
     },
     "network": { "egress": { "default": "deny" } },
     "processContainer": {
       "captureDenials": { "mode": "block", "outputPath": "C:\\mxc-cookbook\\denials.json" }
     },
     "process": {
       "commandLine": "cmd.exe /d /c type C:\\mxc-cookbook\\input\\data.txt & echo x> C:\\mxc-cookbook\\output\\result.txt",
       "cwd": "C:\\mxc-cookbook\\output",
       "timeout": 60000
     }
   }
   ```

   コマンドは `input data` と表示し、記録は 6 件になりました。前回と同じ項目から、`C:\mxc-cookbook\input\` だけがなくなっています。

5. `captureDenials` を外し、記録なしで結果を試します。ここでは、それが[入力を読んで 1 つのフォルダーにだけ書く](#入力を読んで-1-つのフォルダーにだけ書く)のポリシーです。そのレシピの確認には、失敗すべきことも含まれています。

- 記録には、アカウントのセキュリティ識別子とフォルダーの名前が入ります。共有する前に中身を確かめてください。
- `mode: "allow"` は、すべてのアクセスを通して記録します（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L173-L176)）。スキーマは、これを「既定の拒否を緩める」ものとしています（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L297-L301)）。`wxc-exec --audit` はこのモードを使ってポリシーを提案しますが、その許可は作業に必要な範囲よりはるかに広いものでした（[L300-01](../../workshops/L300-01-learning-mode/README.ja.md#5-wxc-exec-にポリシーを提案させる)）。ポリシーは、代わりに `block` の記録から作ってください。

## エージェントとツール

### エージェントのツールのコマンドを封じ込める

モデルがコマンドを選び、ホストがそれを実行するときに使います。ポリシーはホストが選びます。コマンドはプロジェクトを読み、1 つのフォルダーに書けますが、プロジェクトの変更、秘密の読み取り、ネットワークへの接続はできません。

Windows：

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "filesystem": {
    "readonlyPaths": ["C:\\mxc-cookbook\\project"],
    "readwritePaths": ["C:\\mxc-cookbook\\output"],
    "deniedPaths": ["C:\\mxc-cookbook\\project\\secrets", "C:\\mxc-cookbook\\project\\.env"]
  },
  "network": {
    "egress": { "default": "deny" },
    "ingress": { "default": "deny", "hostLoopback": "deny" }
  },
  "process": {
    "commandLine": "cmd.exe /d /c type C:\\mxc-cookbook\\project\\README.md & echo summary> C:\\mxc-cookbook\\output\\summary.txt & echo x> C:\\mxc-cookbook\\project\\changed.txt & type C:\\mxc-cookbook\\project\\.env & curl.exe -sS -o NUL --max-time 5 https://1.1.1.1/ || echo network: blocked",
    "cwd": "C:\\mxc-cookbook\\output",
    "env": ["CI=true"],
    "inheritDefaultEnv": true,
    "timeout": 60000
  }
}
```

Linux：

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "filesystem": {
    "readonlyPaths": ["/tmp/mxc-cookbook/project"],
    "readwritePaths": ["/tmp/mxc-cookbook/output"],
    "deniedPaths": ["/tmp/mxc-cookbook/project/secrets", "/tmp/mxc-cookbook/project/.env"]
  },
  "network": {
    "egress": { "default": "deny" },
    "ingress": { "default": "deny", "hostLoopback": "deny" }
  },
  "process": {
    "commandLine": "cat /tmp/mxc-cookbook/project/README.md; echo summary > /tmp/mxc-cookbook/output/summary.txt && echo wrote summary.txt; echo x > /tmp/mxc-cookbook/project/changed.txt; cat /tmp/mxc-cookbook/project/.env; echo \".env exit=$?\"; curl -sS -o /dev/null --max-time 5 https://1.1.1.1/ || echo network: blocked",
    "cwd": "/tmp/mxc-cookbook/output",
    "env": ["CI=true"],
    "inheritDefaultEnv": true,
    "timeout": 60000
  }
}
```

| 確認 | Windows | Linux |
|---|---|---|
| プロジェクトの `README.md` を読む | `project readme` | `project readme` |
| `output/summary.txt` を書く | 書き込めた | `wrote summary.txt` |
| プロジェクトに書き込む | `Access is denied.` | `sh: 1: cannot create /tmp/mxc-cookbook/project/changed.txt: Read-only file system` |
| `.env` を読む | `Access is denied.` | `cat: /tmp/mxc-cookbook/project/.env: Permission denied` |
| `https://1.1.1.1/` に接続する | 15 ms で `curl: (7)` が出た後に `network: blocked` | 0 ms で `curl: (7)` が出た後に `network: blocked` |
| 終了コード | 0 | 0 |

- 3 つの手順が失敗したのに、終了コードは最後のコマンドの 0 でした。ツールの呼び出しは、終了コードだけでなく結果で判断してください。
- `inheritDefaultEnv: true` は既定の環境変数を残し、`CI=true` を加えます。Windows では、既定はユーザープロファイルの環境変数です。資格情報を扱うツールには、[コマンドに必要な変数だけを渡す](#コマンドに必要な変数だけを渡す)のように、自分で組み立てた `env` を渡してください。
- [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.ja.md) では、これを GitHub Copilot SDK のエージェントに組み込みます。各コマンドはモデルが選び、ポリシーはホストが選び、ポリシーを広げるかどうかは人が決めます。

### ローカルの MCP サーバーを実行する

[L400-02](../../workshops/L400-02-mcp-server-sandbox/README.ja.md) では、ローカルの MCP サーバーをサンドボックスの中で動かします。アプリは、これまでどおりサーバーの stdin と stdout を通して MCP でやり取りします。サーバーには、ランタイムとコード、読み取り専用のデータ、書き込める 1 つのフォルダーを与えます。ネットワークは、ツールが必要とするときだけ与えます。

### 資格情報をワークロードに渡さない

[L400-03](../../workshops/L400-03-credential-proxy/README.ja.md) では、秘密のファイルを拒否し、ワークロードにはトークンの代わりにプレースホルダーを渡します。本物のトークンは、ホストのプロキシが正しい接続先に対してだけ差し込みます。ワークロードは、トークンを一度も持たずに API を使えます。

## コマンドの間でコンテナーを残す

Windows だけのレシピです。ライフサイクルのリクエスト（provision、start、exec、stop、deprovision）を使うと、複数のコマンドで 1 つのコンテナーを共有できます。V1 の SDK でこれらのフェーズを持つバックエンドは、IsolationSession と WSLc です（[アーキテクチャ 10](architecture/10-lifecycle-and-io.md)）。次の provision のリクエストはラボから取ったもので、ラボでは 2026-12-24 に実行しました。このページのためには実行し直していません。`wxc-exec` はこれらを `--operation provision` で実行し、次のフェーズで使うコンテナーの ID を表示します。コマンドは各ラボの手順 4 にあります。

IsolationSession（[L300-02](../../workshops/L300-02-isolation-session/README.ja.md#4-コンテナーを残してもう一度実行する) から）：

<!-- mxc-config: phase=provision -->
```json
{
  "version": "1.0.0",
  "containment": "isolation_session",
  "network": {
    "egress": { "default": "allow" },
    "ingress": { "default": "allow", "hostLoopback": "allow" }
  }
}
```

IsolationSession はネットワークを制限できないので、リクエストでは 3 つの方向をすべて許可する必要があります（[アーキテクチャ 03](architecture/03-policy-model.md#バックエンドごとの補足)）。コマンドは、自分の PC 上の別のユーザーとして動きます。

WSLc（[L300-03](../../workshops/L300-03-wslc/README.ja.md#4-コンテナーを残してもう一度実行する) から）：

<!-- mxc-config: phase=provision -->
```json
{
  "version": "1.0.0",
  "containment": "wslc",
  "network": {
    "egress": { "default": "deny" },
    "ingress": { "default": "deny", "hostLoopback": "deny" }
  },
  "wslc": {
    "provision": { "image": "alpine:latest" }
  }
}
```

コンテナーは `alpine:latest` のイメージで動きます。3 つの方向をすべて拒否し、ルールもないので、ネットワークはありません（[アーキテクチャ 06](architecture/06-wslc.md#ネットワーク)）。

## よくある落とし穴

| 落とし穴 | 起きたこと | 対処 |
|---|---|---|
| フォルダーの許可も `cwd` もない（Windows） | コマンドは `C:\` で始まった。`cmd.exe` は `The current directory is invalid.` と表示し、ほかのプログラムを起動できなかった | `cwd` に許可したフォルダーを指定する |
| 明示した `cwd` が存在しない（Windows） | エラーにならず、コマンドは `C:\WINDOWS\System32` で始まった（[アーキテクチャ 03](architecture/03-policy-model.md#封じ込めに影響するプロセスの設定)） | フォルダーが存在し、許可されていることを確かめる |
| Windows の `dir` | `C:\` への許可がないと `Access is denied.` | 一覧は `for` で取る |
| 同じ `cmd.exe` の行の後ろにある `%errorlevel%` | `cmd.exe` は行を読んだ時点で、つまりどのコマンドも実行する前に展開する。`curl.exe … & echo %errorlevel%` は、`curl.exe` が見つからなかったのに 0 と表示した | `\|\|` と `&&` を使うか、コマンドを分ける |
| 起動しなかったプログラムの後の `\|\| echo blocked` | 遮断されたように見える | プログラム自身のエラーを出力に残し、成功すべきリクエストも 1 つ確かめる |
| `PATH` のない自分の `env`（Windows） | `'curl.exe' is not recognized as an internal or external command` | `PATH` を加えるか、`inheritDefaultEnv` を使う |
| `SystemRoot` か `LOCALAPPDATA` のない `env`（Windows） | 開始前に `policy_validation` で拒否された | 両方を渡す |
| ネットワークのルールを書いた Linux での、許可していない接続先 | クライアントは自分のタイムアウトまで待った | どのクライアントにもタイムアウトを付ける |
| もう一方の OS のプロキシのポリシー | Windows では `malformed_request`、Linux では `backend_error` | OS ごとにポリシーを分ける |
| 読み取り専用の許可の下にある、存在しない `deniedPaths` のエントリ（bwrap 0.11.0 より前） | 開始前に `backend_error`（[アーキテクチャ 07](architecture/07-linux-backends.md#ファイルシステムのポリシーとマウント)） | 先にパスを作る |
| 終了コード 1 | コマンドも MXC も返すことがある | stderr に JSON の行があるかを見る |
| Learning Mode の記録 | アカウントのセキュリティ識別子とフォルダーの名前が入る | 共有する前に確かめる |

## 検証した内容

| 項目 | 値 |
|---|---|
| 日付 | 2026-12-26 |
| Windows | Windows 11 Enterprise 26H2, build 26300.10191, x64。リリースの `wxc-exec` v1.3.0 x64。Windows に付属の curl 8.21.0。実行中の CPU 負荷は 5〜57% |
| Linux | 同じ PC の WSL2：Ubuntu 24.04.1 LTS、カーネル 6.18.64.2-microsoft-standard-WSL2。Bubblewrap 0.9.0。リリースの `lxc-exec` v1.3.0 x64。curl 8.5.0。ロードアベレージは 0.29 |
| 方法 | スクリプトが、レシピごとにフォルダーを作り、必要なときはヘルパーを起動し、実行ツールでリクエストを実行して、出力と作られたファイルを記録した。`env` のレシピは、`<user>` をアカウント名に置き換えたコピーで実行した。準備のコマンドと `cookbook-host.mjs` も、このページに載せたとおりに実行した。それを使って、プロキシのレシピは両方の OS で、ホストのループバックのレシピは Windows で通った。このページのリクエストは、すべて v1.3.0 のスキーマでも検査している |
| ラボから取り、実行し直していないもの | UI のリクエスト（L200-03、2026-12-23）と provision のリクエスト（L300-02 と L300-03、2026-12-24） |
| 検証していないもの | LXC、WSLc、macOS でのワンショットのレシピ。ARM64 の Windows。26300 以外の Windows のビルド |

## まとめ

- 拒否から始めます。フォルダーは 1 つずつ許可し、ネットワークの既定値を書き、既定の環境変数に秘密が含まれうるときは、自分で組み立てた環境変数を渡します。
- `cwd` には許可したフォルダーを指定し、パスは完全なパスで書きます。
- どのポリシーも失敗すべきコマンドで確かめ、MXC のエラーは stderr で読みます。
- Windows と Linux では、エラーのメッセージ、ホストのループバック、プロキシのポリシーが違います。それぞれの OS で試してください。
- コマンドに必要なものを知るには、`block` モードで記録し、作業に必要なものを許可して、できたポリシーを記録なしで試します。

## 次のステップ

- [アーキテクチャ 03（ポリシーモデル）](architecture/03-policy-model.md)：各フィールドの意味
- [10 トラブルシューティング](10-troubleshooting.md)：レシピがうまくいかないとき
- レシピのもとになったラボ：ファイルは [L200-01](../../workshops/L200-01-filesystem-policy/README.ja.md)、ネットワークは [L200-02](../../workshops/L200-02-network-policy/README.ja.md)、UI は [L200-03](../../workshops/L200-03-ui-policy/README.ja.md)、Learning Mode は [L300-01](../../workshops/L300-01-learning-mode/README.ja.md)
