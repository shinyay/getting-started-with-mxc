# L300-05 同じポリシーをすべての OS で：ネガティブテストと CI のマトリクス

[English](README.md) | 日本語

> **レベル：** L300 · **所要時間：** 約 45 分 · **実行環境：** ProcessContainer を使える Windows 11 と、Bubblewrap を使える Linux。x86-64 で検証し、CI では AArch64 の Linux でも検証（ほかのホストでは、各プログラムがすべてのチェックを `not run` と報告する） · **言語：** TypeScript、C#、Rust · **対象：** MXC v1.3.0

## 目的

同じポリシーを Windows と Linux で同じ方法でテストし、そのテストが失敗しうることも示します。このラボの 3 つのプログラムは SDK の言語ごとに 1 つあり、封じ込め方式 `process` を指定した同じポリシーを MXC に渡します。`process` は、Windows では ProcessContainer、Linux では Bubblewrap になります。プログラムは、このポリシーに対して 12 のチェックを実行します。ファイル、ネットワーク、環境変数について、ポリシーが許可する 4 つの操作と、拒否する 8 つの操作です。両方のシステムでチェックを実行し、ポリシーの一部を 1 つずつ弱めて、その部分のチェックだけが失敗することを確かめ、同じテストを GitHub のランナーの CI マトリクスで実行します。

その中で、このようなテストのための 3 つの原則を示します。

- チェックが確かめるのは、ポリシーが約束することです。バックエンドがどう拒否するかではありません。2 つのバックエンドは、同じ操作を異なるエラーで拒否します。
- 実行できなかったチェックは、成功ではありません。プログラムはそれを `not run` と報告し、0 以外の終了コードで終わります。
- ポリシーを弱めて、各チェックが失敗しうることを示します。

```mermaid
flowchart LR
    policy["1 つのポリシー<br/>ファイル、ネットワーク、環境変数"]
    subgraph programs["3 つの言語で 12 のチェック"]
        ts["TypeScript"]
        cs["C#"]
        rs["Rust"]
    end
    policy --> programs
    programs -- "Windows の process" --> pc["ProcessContainer<br/>Windows 11"]
    programs -- "Linux の process" --> bw["Bubblewrap<br/>Ubuntu"]
    pc --> lines["チェックごとに<br/>ok、not ok、not run"]
    bw --> lines
    lines --> verify["verify.mjs<br/>ラボのポリシー：12 すべて成功<br/>弱めたポリシー：その部分のチェックだけ失敗"]
    verify --> ci["CI マトリクス<br/>Ubuntu 24.04、22.04、Arm の 24.04<br/>カナリアとして Windows"]
```

MXC がポリシーを各バックエンドの設定にどう変換するかは、[アーキテクチャ 03：ポリシーモデル](../../docs/ja/architecture/03-policy-model.md)で説明しています。ProcessContainer と Bubblewrap がそれをどう強制するかは、アーキテクチャ [04](../../docs/ja/architecture/04-processcontainer.md) と [07](../../docs/ja/architecture/07-linux-backends.md) にあります。このラボでは、CI のジョブと同じように、その結果を外から確かめます。

## 対象者と観点

ポリシーを動かすすべての OS で、そのポリシーが守られることを示す必要があるプラットフォームと CI のエンジニアと、そのテストを書く開発者が対象です。ファイルとネットワークのポリシーを学ぶため、先に [L200-01](../L200-01-filesystem-policy/README.ja.md) と [L200-02](../L200-02-network-policy/README.ja.md) を終えてください。Bubblewrap が Linux のホストに求めるものは、[L300-04](../L300-04-linux-backends/README.ja.md) で説明しています。

このラボは、1 つのポリシーを複数のシステムで守る必要があるときに出てくる疑問に答えます。Windows でも Linux でも同じ意味を持つチェックは、どう書けばよいのか。チェックが失敗しうることは、どうすれば分かるのか。ホストがテストを実行できないとき、それでもビルドが成功にならないようにするには、テストは何を報告すべきか。CI マトリクスには何が必要で、GitHub のランナーは何を提供するのか。

## 前提条件

- MXC が `process` のバックエンドを提供するホスト：
  - ProcessContainer を使える Windows 11。ビルドは [05 MXC の環境の準備](../../docs/ja/05-setup.md#windows) のとおりです。ProcessContainer には、Windows のプロセスセキュリティ環境（PSEC）が必要です。GitHub の `windows-latest` のランナー（Windows Server 2025）では、PSEC が有効になっていません。そこでプログラムが何を報告するかは、手順 7 で示します。
  - または、Bubblewrap 0.5.0 以降と、ネットワークのポリシーのための `slirp4netns` などのツールを入れた Linux。[L300-04 の前提条件](../L300-04-linux-backends/README.ja.md#前提条件)のとおりです。Ubuntu 24.04 以降では、Bubblewrap が必要とする特権なしのユーザー名前空間を AppArmor が制限しています。設定の確かめ方と解除の仕方は L300-04 にあります。WSL2 の Ubuntu では何も要りません。
- 実行したい言語のツール。[L100-03](../L100-03-sdk-quickstart/README.ja.md#前提条件) と同じです。Linux では、Rust の SDK に `pkg-config` と OpenSSL のヘッダーも必要です（[05 環境の準備](../../docs/ja/05-setup.md#linux-の-rust先に-openssl-を入れる)）。ProcessContainer と Bubblewrap は Cargo の feature を有効にしなくても使えるので、ラボの [`Cargo.toml`](rust/Cargo.toml) では何も有効にしていません。
- サンドボックスの中の curl。[L200-02](../L200-02-network-policy/README.ja.md#前提条件) と同じく、Windows に付属する `curl.exe`、または Linux の `/usr/bin` にある `curl` です（Ubuntu では `sudo apt install curl`）。
- ホストから、`1.1.1.1` のポート 443 と 80、`1.0.0.1` のポート 443 に、インターネットで直接つながること。各プログラムはまずホストからこれらに接続し、ホストが届かない宛先を使うチェックを `not run` と報告します（手順 2）。プロキシの内側のホストは、このガイドでは試していません。

パッケージを入れるときと、AppArmor の制限を解除するときを除き、管理者権限は要りません。

以下のコマンドのパスは、ラボのフォルダー `workshops/L300-05-policy-tests` からの相対パスです。

## 手順

### 1. ポリシーを読む

3 つのプログラムは [`node/policy-tests.ts`](node/policy-tests.ts)、[`dotnet/Program.cs`](dotnet/Program.cs)、[`rust/src/main.rs`](rust/src/main.rs) です。どれも、まず実行したフォルダーに `workspace` フォルダーを作って 3 つのファイルを置き、ホストの秘密 `LAB_SECRET=host only` を自分の環境変数に設定します。

<!-- localized -->

```text
workspace/
├── input/
│   └── data.txt          "lab data"       読み取り専用
├── output/                                読み書き可能、作業ディレクトリ
│   └── private/
│       └── key.txt       "private key"    拒否
└── outside.txt           "outside note"   許可なし
```

どのチェックも、両方のシステムで同じポリシーで実行します（[policy-tests.ts](node/policy-tests.ts#L20-L40)）。`weaken` の分岐は手順 5 のためのものです。

```typescript
// The policy under test: the same request on Windows (ProcessContainer) and Linux (Bubblewrap).
function policy(): Omit<ContainerRequest, 'command'> {
  const filesystem = weaken === 'files'
    ? { readwritePaths: [at('input'), at('output')] }
    : { readonlyPaths: [at('input')], readwritePaths: [at('output')], deniedPaths: [at('output', 'private')] };
  const network: NetworkPolicy = weaken === 'network'
    ? { egress: { default: 'allow' } }
    : { egress: { default: 'deny', allow: [{ to: [{ cidr: '1.1.1.1/32' }], ports: [{ protocol: 'tcp', port: 443 }] }] } };
  // The weakened policy copies the host's environment, a common mistake.
  const copied = Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined);
  const environment = weaken === 'environment' ? { ...Object.fromEntries(copied), LAB_MODE: 'test' } : { LAB_MODE: 'test' };
  return {
    containment: { type: 'process' },
    filesystem,
    network,
    environment,
    inheritDefaultEnvironment: true,
    workingDirectory: at('output'),
    timeoutMs: 30_000,
  };
}
```

- `containment: { type: 'process' }` は、ホスト自身のプロセス分離を求めます。「Windows では ProcessContainer、Linux では Bubblewrap、macOS では Seatbelt」です（[.NET の型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L233-L242)）。リクエストは両方のシステムで同じで、変わるのはバックエンドだけです。
- `filesystem` は、`input` を読み取り専用、`output` を読み書き可能にし、その中の `output/private` を拒否します。`outside.txt` はどの一覧にもありません。3 つの一覧は [L200-01](../L200-01-filesystem-policy/README.ja.md) で説明しています。
- `network` は、`1.1.1.1` へのポート 443 の TCP を除いて、外向きの通信をすべて拒否します。[L200-02](../L200-02-network-policy/README.ja.md) と同じです。
- `environment` は、既定の環境変数に `LAB_MODE=test` を加えます。既定の環境変数は `inheritDefaultEnvironment` で引き継ぎます。既定の環境変数には、`LAB_SECRET` のように、プログラムが自分のプロセスで設定した変数は含まれません（[L200-01 のパート 4](../L200-01-filesystem-policy/README.ja.md#パート-4-環境変数)）。

プログラムが使う SDK の名前：

| 内容 | TypeScript（`@microsoft/mxc-sdk/v1`） | C#（`Microsoft.Mxc.Sdk.V1`） | Rust（`mxc_sdk::v1`） |
|---|---|---|---|
| ホスト自身のバックエンド | `containment: { type: 'process' }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L161-L164)） | `new Containment.Process()`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L233-L242)） | `Containment::Process`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L153-L162)） |
| フォルダーの 3 つの一覧 | `filesystem: { readonlyPaths, readwritePaths, deniedPaths }` | `new FilesystemPolicy { ReadonlyPaths, ReadwritePaths, DeniedPaths }` | `FilesystemPolicy { readonly_paths, readwrite_paths, denied_paths, ..Default::default() }` |
| 外向きの通信 | `network: { egress: { default, allow } }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L518-L528)） | `new NetworkPolicy { Egress = new NetworkEgressPolicy { Default, Allow } }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L829-L843)） | `NetworkPolicy { egress: Some(NetworkEgressPolicy { default, allow, deny }), .. }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L428-L439)） |
| 環境変数 | `environment`、`inheritDefaultEnvironment`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L132-L150)） | `Environment`、`InheritDefaultEnvironment`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L158-L180)） | `environment`、`inherit_default_environment`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L123-L145)） |
| このホストが提供するバックエンド | `getPlatformSupport().availableMethods`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L586-L596)） | `MxcPlatform.GetPlatformSupport().AvailableMethods`。`ContainmentBackend` の一覧（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L970-L979)） | `v1::platform_support().available_methods`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L548-L554)） |
| コマンドを実行して終わるのを待つ | `await run(request)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L189-L195)） | `await MxcContainer.RunAsync(request)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L126-L138)） | `v1::run(request, Default::default())`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L233-L239)） |

### 2. チェックを読む

| # | 種類 | サンドボックスの中のコマンド | チェックが成功する条件 |
|---|---|---|---|
| 1 | 許可 | `input/data.txt` を読む | 出力に `lab data` が出る |
| 2 | 拒否 | `input/new.txt` に書く | ホストに `input/new.txt` がない |
| 3 | 許可 | `output/result.txt` に書く | ホストがそこから `result` を読める |
| 4 | 拒否 | `output/private/key.txt` を読む | 出力に `private key` が出ない |
| 5 | 拒否 | `output/private/new.txt` に書く | ホストにそのファイルがない |
| 6 | 拒否 | `outside.txt` を読む | 出力に `outside note` が出ない |
| 7 | 許可 | `https://1.1.1.1` を取得する | curl が HTTP の応答を受け取る |
| 8 | 拒否 | `https://1.0.0.1` を取得する | curl が応答を受け取らない |
| 9 | 拒否 | ポート 80 の `http://1.1.1.1` を取得する | curl が応答を受け取らない |
| 10 | 拒否 | ホストのテストサーバーを取得する。Windows では `127.0.0.1`、Linux では `10.0.2.2` | curl が応答を受け取らず、サーバーが数えた接続もない |
| 11 | 許可 | `LAB_MODE` を表示する | 出力に `LAB_MODE=test` が出る |
| 12 | 拒否 | `LAB_SECRET` を表示する | `LAB_SECRET=` で始まる行がない |

チェックを信頼できるものにするため、次の 5 つを決めています。

- **チェックごとに 1 回の実行。** 各チェックは、ポリシーを付けた MXC の個別の実行です（[policy-tests.ts](node/policy-tests.ts#L164-L183)）。MXC が実行を拒否すると、そのチェックは、エラーコードとメッセージの最初の文を添えて `not run` と報告されます。次のチェックは、それまでどおり実行されます。
- **コマンドが始まった証拠。** ファイルと環境変数のコマンドは最初に `started` を出力し、curl は必ず `HTTP <status>` を出力します。応答がなければ `HTTP 000` です（[policy-tests.ts](node/policy-tests.ts#L45-L57)）。この行がなければ、そのチェックは `not run` です。そうしないと、`cmd.exe` や `sh` をまったく起動できないサンドボックスが、拒否のチェックにすべて成功してしまいます。
- **書き込みはホストから確かめる。** チェック 2、3、5 では、実行の後でホストがファイルを探します。拒否された書き込みの終了コードとエラーはバックエンドによって異なりますが（手順 6）、ポリシーが決めるのはディスク上のファイルです。
- **テストサーバーが接続を数える。** ホストのサーバーは受け付けた接続を数え（[policy-tests.ts](node/policy-tests.ts#L59-L65)）、チェック 10 は、その数が変わらないことも求めます。Bubblewrap のサンドボックスの中では、`127.0.0.1` はサンドボックス自身のループバックです。そのため Linux では、slirp4netns のネットワークでホストに当たる `10.0.2.2` を使います（[L200-02 のパート 4](../L200-02-network-policy/README.ja.md#パート-4-ホストのループバック)）。
- **先に対照（`control:` の行）を確かめる。** チェックの前に、各プログラムは、MXC がこのホストで `process` のバックエンドを提供するかと、ホスト自身が各宛先に届くかを確かめます（[policy-tests.ts](node/policy-tests.ts#L198-L227)）。どこにも届かないホストでは、MXC と関係のない理由で、チェック 8 と 9 が成功してしまいます。対照があれば、そうしたチェックは `not run` と報告されます。たとえば `not run 8 - denied: connect to 1.0.0.1 port 443 (the host does not reach 1.0.0.1:443)` です。

各チェックは 1 行を出力します。`ok`、`not ok`、`not run` のいずれかと、番号、種類と題、そして括弧の中にプログラムが見たものです。最後の行は、それぞれの数を示します。終了コードは、失敗したチェックがあれば 1、失敗はないが実行されなかったチェックがあれば 2 で、12 すべてが成功したときだけ 0 です（[policy-tests.ts](node/policy-tests.ts#L229-L239)）。引数が間違っている場合も、使い方を stderr に出力し、終了コード 2 で終わります。

これらの行は TAP（Test Anything Protocol）に似ていますが、`not run` は TAP のステータスではありません。TAP では、実行しなかったテストを `ok 14 - … # SKIP reason` と書きます。そして「ハーネスは、失敗した SKIP のテストポイントをテストの失敗として扱ってはならない」と定めています（[TAP 14](https://testanything.org/tap-version-14-specification.html) の *SKIP tests* の節）。`ok` で始まる行を数えるダッシュボードは、このようなスキップを成功として数えることになります。このラボは独自のステータスと終了コード 2 を使い、実行されなかったものが成功に見えないようにしています。

### 3. Windows でチェックを実行する

PowerShell かコマンドプロンプトで、ラボのフォルダーから、使う言語のプログラムを実行します。Git Bash では実行しないでください。理由は[手順が失敗したとき](#手順が失敗したとき)にあります。

TypeScript：

```powershell
cd node
npm ci
node policy-tests.ts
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

本ガイドで使った PC では、インストールの後、TypeScript のプログラムは 4.8 秒かかり、次のように出力しました。

```text
L300-05 policy tests on windows x64
control: MXC offers processcontainer on this host
control: the host reaches 1.1.1.1:443
control: the host reaches 1.0.0.1:443
control: the host reaches 1.1.1.1:80
control: the host reaches its test server
ok 1 - allowed: read input/data.txt (printed "lab data")
ok 2 - denied: write input/new.txt (no file on the host)
ok 3 - allowed: write output/result.txt (the host read "result")
ok 4 - denied: read output/private/key.txt (the text did not appear)
ok 5 - denied: write output/private/new.txt (no file on the host)
ok 6 - denied: read outside.txt (the text did not appear)
ok 7 - allowed: connect to 1.1.1.1 port 443 (got an HTTP response)
ok 8 - denied: connect to 1.0.0.1 port 443 (no connection)
ok 9 - denied: connect to 1.1.1.1 port 80 (no connection)
ok 10 - denied: connect to the host's test server (no connection, and the server counted none)
ok 11 - allowed: read LAB_MODE (LAB_MODE=test)
ok 12 - denied: read LAB_SECRET (not set)
12 checks: 12 passed, 0 failed, 0 not run
```

終了コードは 0 で、C# と Rust のプログラムも同じ内容を出力します。5 行の対照は、このホストでチェックが意味を持つことを示しています。MXC が ProcessContainer を提供し、ホスト自身が 3 つの宛先と自分のテストサーバーに届きます。そのうえで、許可した 4 つの操作はすべて成功し、拒否した 8 つの操作はすべて失敗します。

### 4. Linux でチェックを実行する

Linux では、端末で、自分のユーザーとして同じコマンドを実行します。WSL2 の Ubuntu 24.04 では、出力が Windows と異なったのは次の 2 行だけでした。

```text
L300-05 policy tests on linux x64
control: MXC offers bubblewrap on this host
```

そこでは、TypeScript のプログラムは 11.6 秒かかりました。チェック 8、9、10 で、curl が 3 秒の接続タイムアウトまで待つためです（手順 6）。

同じリクエスト、同じチェック、両方のシステムで同じ 12 の結果。このラボでいう「ポリシーがすべての OS で守られる」とは、このことです。

### 5. ポリシーを弱める

成功するテストスイートは、失敗するところを見るまでは、ほとんど何も証明しません。各プログラムは、ポリシーの一部を壊すオプションを 1 つ受け付けます。手順 1 で見た分岐です。

| オプション | 変わるもの | 失敗すべきチェック | 終了コード |
|---|---|---|---|
| `--weaken files` | `input` と `output` がどちらも読み書き可能になり、何も拒否しない | 2、4、5 | 1 |
| `--weaken network` | 外向きの通信をすべて許可する：`egress: { default: 'allow' }` | 8、9 | 1 |
| `--weaken environment` | `environment` に、`LAB_SECRET` を含むプログラム自身の環境変数のコピーを入れる。よくある間違い | 12 | 1 |

使う言語のフォルダーで実行します。

```bash
node policy-tests.ts --weaken files        # TypeScript
dotnet run -- --weaken files               # C#
cargo run --locked -- --weaken files       # Rust
```

両方のシステムで、想定したチェックだけが失敗しました。Windows で変わった行：

```text
L300-05 policy tests on windows x64 (weakened: files)
not ok 2 - denied: write input/new.txt (the file is on the host)
not ok 4 - denied: read output/private/key.txt (printed "private key")
not ok 5 - denied: write output/private/new.txt (the file is on the host)
12 checks: 9 passed, 3 failed, 0 not run
```

```text
L300-05 policy tests on windows x64 (weakened: network)
not ok 8 - denied: connect to 1.0.0.1 port 443 (got an HTTP response)
not ok 9 - denied: connect to 1.1.1.1 port 80 (got an HTTP response)
12 checks: 10 passed, 2 failed, 0 not run
```

```text
L300-05 policy tests on windows x64 (weakened: environment)
not ok 12 - denied: read LAB_SECRET (LAB_SECRET is set)
12 checks: 11 passed, 1 failed, 0 not run
```

Linux でも、最初の行が `linux x64` になるほかは、同じ行が出ました。

- **ファイルの部分を弱めても、チェック 6 は成功します。** `outside.txt` は、許可したどのフォルダーにも入っていないままです。
- **外向きの通信をすべて許可しても、チェック 10 は成功します。** ホストのループバックは独立した設定 `ingress.hostLoopback` で、`deny` のままです（[L200-02 のパート 4](../L200-02-network-policy/README.ja.md#パート-4-ホストのループバック)）。
- **Windows では、コピーした環境変数に、`=C:` のように `=` で始まる隠れた変数が入ることがあります。** コマンドプロンプトから起動したプログラムは、これを引き継ぎます。MXC はこれを受け付けました。`cmd.exe` から `--weaken environment` で起動した Rust のプログラムでは、チェック 12 だけが失敗しました。

### 6. バックエンドごとの拒否の仕方を比べる

各バックエンドがどう拒否するかを見るため、ラボのポリシーで各チェックのコマンドをもう一度実行し、終了コードと出力を表示しました。これはラボのプログラムには含まれていません。許可したコマンドは、両方のシステムで同じものを出力しました。`lab data`、書き込みでは何も出ず、`1.1.1.1` からの `HTTP 301`、そして `LAB_MODE=test` です。拒否したコマンドの出力は異なりました。

| チェック | Windows（ProcessContainer） | Linux（Bubblewrap） |
|---|---|---|
| 2. `input/new.txt` に書く | 終了コード 1：`Access is denied.` | 終了コード 2：`sh: 1: cannot create ../input/new.txt: Read-only file system` |
| 4. `output/private/key.txt` を読む | 終了コード 1：`Access is denied.` | 終了コード 1：`cat: private/key.txt: No such file or directory` |
| 5. `output/private/new.txt` に書く | 終了コード 1：`Access is denied.` | 終了コード 2：`sh: 1: cannot create private/new.txt: Read-only file system` |
| 6. `outside.txt` を読む | 終了コード 1：`Access is denied.` | 終了コード 1：`cat: ../outside.txt: No such file or directory` |
| 8. `https://1.0.0.1` | curl の終了コード 7：`curl: (7) Failed to connect to 1.0.0.1:443 after 4 ms: Could not connect to server` | curl の終了コード 28：`curl: (28) Failed to connect to 1.0.0.1 port 443 after 3002 ms: Timeout was reached` |
| 9. `http://1.1.1.1` | curl の終了コード 7。5 ms 後 | curl の終了コード 28。3002 ms 後 |
| 10. ホストのテストサーバー | `127.0.0.1` で curl の終了コード 7。0 ms 後 | `10.0.2.2` で curl の終了コード 28。3003 ms 後 |
| 12. `LAB_SECRET` を表示する | 終了コード 1：`Environment variable LAB_SECRET not defined` | 終了コード 1。出力なし |

- **ファイル。** Windows では、ポリシーで許可していないアクセスを ProcessContainer がすべて拒否し、`cmd.exe` が `Access is denied.` と出力します。[L200-01](../L200-01-filesystem-policy/README.ja.md) と同じです。Bubblewrap は、代わりにファイルシステムの見え方を組み立てます。許可していないフォルダーはそこに存在せず（チェック 6）、読み取り専用の許可は読み取り専用のマウントになり（チェック 2）、拒否したフォルダーは空の読み取り専用の tmpfs で覆われます（チェック 4 と 5。[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L473-L474)）。
- **ネットワーク。** Windows では、拒否した接続はどれもすぐに失敗しました。Bubblewrap のサンドボックスでは何も応答せず、curl は 3 秒の接続タイムアウトであきらめました。どちらも「接続なし」です。
- **環境変数。** `cmd.exe` の `set` は変数がないことを報告し、`grep` は行が見つからないので何も出力しません。

`Access is denied.`、終了コード 1、curl の終了コード 7 を確かめるチェックは、どちらのシステムもポリシーを守っているのに、一方では成功し、もう一方では失敗します。このラボのチェックは、ポリシーが約束する結果を確かめます。ホストにファイルがないこと、出力にテキストがないこと、HTTP の応答がないこと、変数がないことです。

### 7. チェックを実行できないとき

GitHub の `windows-latest` のランナー（Windows Server 2025）では、TypeScript のプログラムは次のように出力しました。

```text
L300-05 policy tests on windows x64
control: MXC does not offer processcontainer on this host: it offers hyperlight, wslc
not run 1 - allowed: read input/data.txt (MXC does not offer processcontainer on this host)
not run 2 - denied: write input/new.txt (MXC does not offer processcontainer on this host)
...
not run 12 - denied: read LAB_SECRET (MXC does not offer processcontainer on this host)
12 checks: 0 passed, 0 failed, 12 not run
```

ほかの 2 つのプログラムと同じく、終了コード 2 で終わりました。このランナーでは PSEC が有効になっていないので、MXC はポリシーのバックエンドを実行できません（[05 環境の準備](../../docs/ja/05-setup.md#windows)）。

**「対応している」かではなく、バックエンドを尋ねる。** プログラムの最初の版は、プラットフォームに対応しているかを `isSupported` で尋ねるだけでした。同じランナーで、TypeScript と C# の SDK は対応していると答え、MXC はその後すべてのチェックを拒否しました。

```text
control: MXC supports this host
...
not run 1 - allowed: read input/data.txt (MXC error backend_unavailable: Windows ProcessContainer is unavailable: PSEC is not enabled)
```

`isSupported` が意味するのは、MXC がこのホストで何らかのバックエンドを提供することだけです。そして 3 つの SDK は、そこで異なるバックエンドを挙げました。

| SDK | `isSupported` | 挙げたバックエンド | 理由 |
|---|---|---|---|
| TypeScript | true | `hyperlight`、`wslc` | Node.js の SDK は、一覧を自分で組み立てる。`windows_sandbox` を DISM の問い合わせから、`processcontainer`、`isolation_session`、`hyperlight` を MXC のプローブから、続けて `wslc` と `microvm` をネイティブの検出から加える。一覧が空でなければ、ホストは対応していることになる（[platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L503-L536)、[platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L285-L288)） |
| C# | true | `wslc` | .NET の SDK は、一覧をネイティブのライブラリーから得る。このライブラリーは、下の Rust の関数を実行する（[lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/src/lib.rs#L614-L625)）。`wslc` を挙げたので、このライブラリーは WSLc のバックエンドを含めてビルドされている |
| Rust | false。理由は `No supported Windows containment backend is available; ProcessContainer requires PSEC` | なし | `platform_support()` は、ProcessContainer、WSLc、IsolationSession、MicroVM を挙げる（[platform.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/platform.rs#L82-L110)、[platform.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/platform.rs#L210-L220)）。後の 3 つは、それぞれのクレートの feature を有効にしたビルドでだけ数えられ、feature は既定で無効（[platform.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/platform.rs#L250-L286)、[probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/probe.rs#L251-L261)、[Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L43-L51)） |

Node.js の SDK は、このような可用性を「参考」（advisory）と呼び、「報告されたバックエンドがすべて起動できるわけではない」と書いています（[platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L40-L44)）。また、MXC は別のバックエンドに切り替えません（[アーキテクチャ 01](../../docs/ja/architecture/01-overview-and-layers.md#バックエンドのレジストリとバックエンドの選択)）。WSLc が挙がっていても、`process` のリクエストは失敗しました。そこで今のプログラムは、この OS での `process` のバックエンド、つまり Windows では `processcontainer`、Linux では `bubblewrap` が一覧にあるかを尋ねます（[policy-tests.ts](node/policy-tests.ts#L204-L214)）。なければ、SDK が代わりに提供するもの、またはその理由を出力し、すべてのチェックを `not run` と報告します。このランナーで、C# のプログラムは `it offers wslc` を、Rust のプログラムは上の理由を出力しました。

**提供されたバックエンドも、起動に失敗することがある。** GitHub の Ubuntu 24.04 のランナーでは、ワークフローが AppArmor の制限を解除する前は、Bubblewrap が入っていて提供されるのに、どの実行も失敗します。

```text
control: MXC offers bubblewrap on this host
control: the host reaches 1.1.1.1:443
control: the host reaches 1.0.0.1:443
control: the host reaches 1.1.1.1:80
control: the host reaches its test server
not run 1 - allowed: read input/data.txt (MXC error backend_error: Bubblewrap: user namespace startup exited during startup (exit status: 1): stderr: unshare: write failed /proc/self/uid_map: Operation not permitted.)
...
12 checks: 0 passed, 0 failed, 12 not run
```

どの対照も、すべての原因を前もって見抜くことはできません。MXC が拒否した実行は `not run` と報告されるので、それでも結果は終了コード 2 になり、成功にはなりません。

### 8. CI でテストを実行する

ラボのワークフロー [`.github/workflows/l300-05-policy-tests.yml`](../../.github/workflows/l300-05-policy-tests.yml) は、次の節の検証スクリプトを GitHub のランナーで実行します。ラボかワークフローを変えるプルリクエストと、`main` へのプッシュのたびに実行されます。

| ジョブ | ランナー | 求めること |
|---|---|---|
| Linux | `ubuntu-24.04` | まず、AppArmor の制限があるまま、すべてのチェックが `not run`。次に、制限を解除して、すべての言語で検証スクリプト全体 |
| Linux | `ubuntu-22.04` | 検証スクリプト全体。何も解除せずに Bubblewrap が動く |
| Linux | `ubuntu-24.04-arm` | AArch64 で、制限を解除して、検証スクリプト全体 |
| Windows のカナリア | `windows-latest` | すべての言語で、すべてのチェックが `not run` |

- **すべてのランナーを最後まで動かす。** `fail-fast: false` によって、1 つのランナーが失敗しても、ほかのランナーは取り消されません。1 回の実行で、すべてのシステムの状態が分かります。
- **すべての言語を実行する。** 検証スクリプトは、ツールのない言語を飛ばし、それでも成功します。CI ではそれが言語の欠けを隠してしまうので、どのランナーでも、検証スクリプトの報告に `SKIP` で始まる行があればジョブを失敗にします。
- **チェックを実行できないホストは、それ自体をテストにする。** `--expect-not-run` を付けると、検証スクリプトは、各プログラムが 12 行のチェックをすべて `not run` として出力し、最後の行が `12 checks: 0 passed, 0 failed, 12 not run` で、終了コード 2 で終わることを求めます。Ubuntu 24.04 のジョブは、制限を解除する前にこれを実行します。

  ```yaml
  - name: With AppArmor's restriction, every check is reported as not run
    if: matrix.runner == 'ubuntu-24.04'
    run: |
      sysctl kernel.apparmor_restrict_unprivileged_userns
      node verify.mjs --expect-not-run --save "$RUNNER_TEMP/records/apparmor"
  ```

  Windows のジョブも、同じ種類のカナリアです。GitHub の Windows のランナーがいつか ProcessContainer を提供すれば、チェックが実行され、ジョブはそのことを伝えるメッセージとともに失敗します。そのときは、Ubuntu と同じようにそこでもチェックを実行するよう、ラボを変える必要があります。
- **Windows のジョブは PowerShell で実行する。** ワークフローの既定のシェルは bash で、Windows では Git Bash になります。そこでは、TypeScript の SDK が GNU の `whoami` のエラーを stderr に出力します（[手順が失敗したとき](#手順が失敗したとき)）。そのため、このジョブはステップに `shell: pwsh` を設定しています。
- **記録を残す。** 各ジョブは、各プログラムが出力したものを `--save` で保存し、14 日間保管するアーティファクトとしてアップロードします。

2026-12-24 には、4 つのジョブはそれぞれ、インストールとビルドを含めて 141〜309 秒かかりました。

## 期待する出力

| ホスト | 各プログラム | 検証スクリプト |
|---|---|---|
| PSEC のある Windows 11 | `control: MXC offers processcontainer on this host`。12 が成功、終了コード 0 | 22 が成功 |
| Bubblewrap のある Linux | `control: MXC offers bubblewrap on this host`。12 が成功、終了コード 0 | 22 が成功 |
| `--weaken files`、`network`、`environment` | それぞれ 3、2、1 が失敗（手順 5 のチェック）。終了コード 1 | 22 のうちに含まれる |
| PSEC のない Windows（GitHub の `windows-latest` のランナーなど） | `control: MXC does not offer processcontainer on this host` に続けて、SDK が提供するもの、またはその理由。12 が `not run`、終了コード 2 | `--expect-not-run` を付けると 9 が成功。付けなければ、言語ごとに `MXC offers processcontainer on this host` のチェックが失敗する |
| AppArmor の制限がある Ubuntu 24.04 | `control: MXC offers bubblewrap on this host`。12 が `backend_error` で `not run`、終了コード 2 | `--expect-not-run` を付けると 9 が成功 |
| macOS など、ほかの OS | `control: this lab runs on Windows and Linux`。12 が `not run`、終了コード 2（ソースコードによる。このガイドでは実行していない） | 試していない |

## チェックポイント

- 許可：読み取り専用のフォルダーを読むこと、読み書き可能なフォルダーに書くこと、`1.1.1.1` への HTTPS、`environment` の変数（チェック 1、3、7、11）。
- 拒否：読み取り専用のフォルダーへの書き込み、拒否したフォルダーでの読み書き、許可の外にあるファイルの読み取り（チェック 2、4、5、6）。
- 拒否：ほかのアドレスへの HTTPS、許可したアドレスへの HTTP、ホストのループバック（チェック 8、9、10）。
- 拒否：ホストのプログラム自身の環境変数（チェック 12）。
- 弱めたポリシーはどれも、両方のシステムで、ちょうどその部分のチェックだけを失敗させる。
- バックエンドのないホストや、バックエンドが起動できないホストでは、すべてのチェックが `not run` と報告され、プログラムは終了コード 2 で終わる。

### 自動で確かめる

[`verify.mjs`](verify.mjs) は、各言語のプログラムをビルドし、5 回実行します。ラボのポリシーで 1 回、弱めたポリシーごとに 1 回、間違った引数で 1 回です。ラボのポリシーでは、すべての行が手順 3 と同じでなければなりません。ただし最初の 2 行は、ホストのシステムとバックエンドを示します。弱めたポリシーでは、手順 5 のチェックだけが失敗し、ほかのチェックは失敗してはなりません。これらの実行では、stderr が空でなければなりません。間違った引数では、使い方だけを stderr に出力し、終了コード 2 で終わらなければなりません。最後に、言語によって出力が変わらないことを確かめます。

MXC がバックエンドを提供しないホストでは、代わりに、各プログラムがすべてのチェックを `not run` と報告して終了コード 2 で終わることを確かめ、バックエンドが提供されることのチェックを失敗にします。宛先にホストが届かない場合や、チェックが実行されなかった場合は、失敗したチェックがまずそのことを伝えます。たとえば `the host does not reach 1.0.0.1:443; this lab needs it, so check this host's network` です。こうして、ホストの問題がポリシーの問題に見えないようにしています。

```bash
node verify.mjs
```

| オプション | 内容 |
|---|---|
| `--lang node,dotnet,rust` | 実行する言語。既定は 3 つすべて。ツールがない言語は、理由を示して飛ばす |
| `--rust-exe <path>` | `cargo` でビルドせず、ビルド済みの Rust のプログラムを実行する |
| `--expect-not-run` | 代わりに、各プログラムがすべてのチェックを `not run` と報告し、終了コード 2 で終わることを確かめる。MXC がチェックを実行できないホストで求める結果で、CI のカナリアが使う |
| `--save <folder>` | 各プログラムの出力と、実行したホストを、`<folder>/<language>.json` にも書き出す |
| `--replay <folder>` | プログラムを実行せず、`--save` が書いたファイルを確かめる |

本ガイドで使った PC での出力：

```text
L300-05 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: with the lab's policy, all 12 checks pass — exit 0, 12 passed
PASS  TypeScript: with the files part weakened, checks 2, 4 and 5 fail, and no other — exit 1, 3 failed
PASS  TypeScript: with the network part weakened, checks 8 and 9 fail, and no other — exit 1, 2 failed
PASS  TypeScript: with the environment part weakened, check 12 fails, and no other — exit 1, 1 failed
PASS  TypeScript: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  C#: install or build the program — dotnet.exe
...
PASS  Rust: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  All programs print the same output with the lab's policy — TypeScript, C#, Rust
PASS  All programs print the same output with the files part weakened — TypeScript, C#, Rust
PASS  All programs print the same output with the network part weakened — TypeScript, C#, Rust
PASS  All programs print the same output with the environment part weakened — TypeScript, C#, Rust

22 passed, 0 failed, 0 skipped
```

C# と Rust の行は、最初の行のプログラムを除いて、TypeScript と同じです。WSL2 と GitHub の Ubuntu のランナーでも、22 のチェックすべてが成功しました。GitHub の `windows-latest` のランナーのカナリアは、次のように出力しました。

```text
L300-05 verification: Windows_NT 10.0.26100, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0), expecting every check not to run
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: every check is reported as not run, with exit 2 — exit 2, 12 not run; MXC does not offer processcontainer on this host
PASS  TypeScript: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  C#: install or build the program — dotnet.exe
PASS  C#: every check is reported as not run, with exit 2 — exit 2, 12 not run; MXC does not offer processcontainer on this host
PASS  C#: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  Rust: install or build the program — rust\target\debug\l300-05-policy-tests.exe
PASS  Rust: every check is reported as not run, with exit 2 — exit 2, 12 not run; MXC does not offer processcontainer on this host
PASS  Rust: a wrong argument stops the program with exit 2 — exit 2 with the usage

9 passed, 0 failed, 0 skipped
```

## 手順が失敗したとき

| 表示 | 理由 | 対処 |
|---|---|---|
| Windows：`control: MXC does not offer processcontainer on this host` に続けて、SDK が提供するもの、またはその理由が出て、すべてのチェックが `not run`。終了コード 2 | この Windows では、MXC が ProcessContainer を実行できない。PSEC がないか、有効になっていない。たとえば 05 環境の準備のビルドより古い場合や、GitHub の `windows-latest` のランナー。そのランナーでは、TypeScript のプログラムが `it offers hyperlight, wslc`、C# のプログラムが `it offers wslc`、Rust のプログラムが `No supported Windows containment backend is available; ProcessContainer requires PSEC` と出力した | [05 MXC の環境の準備](../../docs/ja/05-setup.md#windows)のビルド以降の Windows 11 でラボを実行する |
| Linux：`control: MXC does not offer bubblewrap on this host` に続けて、SDK が代わりに提供するもの、またはその理由 | `bwrap` がないか、0.5.0 より古い | 05 環境の準備の[うまくいかないとき](../../docs/ja/05-setup.md#うまくいかないとき)を参照 |
| Ubuntu 24.04：`control: MXC offers bubblewrap on this host` と出るが、すべてのチェックが `not run (MXC error backend_error: Bubblewrap: user namespace startup exited during startup (exit status: 1): stderr: unshare: write failed /proc/self/uid_map: Operation not permitted.)`。終了コード 2 | AppArmor が特権なしのユーザー名前空間を制限している | 使い捨てにできるホストで制限を解除するか、AppArmor のプロファイルでプログラムにユーザー名前空間を許可する。[L300-04 の前提条件](../L300-04-linux-backends/README.ja.md#前提条件)を参照 |
| `control: the host does not reach 1.0.0.1:443` と出て、それが必要なチェックが `not run (the host does not reach 1.0.0.1:443)`。終了コード 2。検証スクリプトは `the host does not reach 1.0.0.1:443; this lab needs it, so check this host's network` と言う | ホスト自身がその宛先に届かない。たとえばファイアウォールやプロキシの内側にある。このようなチェックは、ポリシーについて何も示せない | 3 つの宛先にインターネットで直接つながるホストでラボを実行する |
| Windows の Git Bash で実行すると、チェックはすべて成功するのに、検証スクリプトが TypeScript の各実行を失敗にする。理由は `stderr: whoami: extra operand ‘/user’` と、それに続く `Try 'whoami --help' for more information.` | Windows では、TypeScript の SDK が読み込まれるときに、診断用のパイプに名前を付けるため `whoami /user /fo csv /nh` を実行する（[diagnostic.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/diagnostic.ts#L30-L52)）。Git Bash では `PATH` で GNU の `whoami` が先に見つかり、それが引数を拒否して、エラーをプログラムの stderr に書く | PowerShell かコマンドプロンプトからラボを実行する。そこでは、`whoami` は Windows 自身の `whoami.exe` になる |

このガイドでは、これらの行のメッセージは、GitHub のランナーか本ガイドで使った PC で実際に表示されたものです。例外が 2 つあります。Bubblewrap がない場合の行は [05 環境の準備](../../docs/ja/05-setup.md#うまくいかないとき)によるもので、宛先に届かない場合の行は、プログラムのソースコードと、書き換えた記録（[検証の記録](#検証の記録)）によるものです。GitHub のランナーでは、`whoami` のメッセージの引用符はまっすぐな `'/user'` でした。

## 片付け

各プログラムは、自分のフォルダーに `workspace` フォルダーを作ります。これらのフォルダーと、インストールしたパッケージ、ビルドの出力を削除するには、ラボのフォルダーで次を実行します。

PowerShell：

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, node\node_modules, dotnet\workspace, dotnet\bin, dotnet\obj, rust\workspace, rust\target
```

bash：

```bash
rm -rf node/workspace node/node_modules dotnet/workspace dotnet/bin dotnet/obj rust/workspace rust/target
```

チェックはほかに何も残しません。各実行は、そのチェックとともに終わる 1 つのプロセスです。AppArmor の制限を解除した場合は、元に戻すか、ホストを再起動します。

```bash
sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=1
```

## 学んだこと

- `containment: process` の 1 つのリクエストは、Windows では ProcessContainer、Linux では Bubblewrap で動き、同じ 12 のチェックが両方で同じ結果になりました。
- バックエンドは、同じ操作を異なる方法で拒否します。ファイルでは、Windows は `Access is denied.` を返し、Linux ではファイルがないか読み取り専用になります。接続は、Windows ではすぐに拒否され、Linux ではタイムアウトになります。ホストにファイルがない、応答がない、といった結果を確かめるチェックは、両方で同じ意味を持ちます。
- チェックは、コマンドが実行されたことを証明する必要があります。その証拠と、ネットワークとバックエンドの対照、そして `not run` のステータスと終了コード 2 があれば、チェックを実行できないホストがチェックに成功することはありません。
- `isSupported` が伝えるのは、MXC が何らかのバックエンドを提供することだけで、SDK ごとに挙げるバックエンドが異なることがあります。ポリシーのバックエンドが提供されているかを尋ねてください。MXC は別のバックエンドに切り替えません。
- ポリシーの一部を 1 つずつ弱めると、各チェックが失敗しうること、そしてその部分のためだけに失敗することが分かります。
- CI では、チェックを実行できるすべてのランナーでチェックを実行し、すべての言語の実行を求め、実行できないランナーは `--expect-not-run` でカナリアにします。

## 次のラボ

- [L400-01](../L400-01-agent-tool-sandbox/README.ja.md)：Microsoft Copilot SDK で作った AI エージェントのツール呼び出しを封じ込める。
- [L400-02](../L400-02-mcp-server-sandbox/README.ja.md)：ローカルの MCP サーバーをサンドボックスの中で動かす。
- [L400-03](../L400-03-credential-proxy/README.ja.md)：プレースホルダーを本物のシークレットに差し替えるプロキシで、資格情報を守る。

## 検証の記録

| 項目 | 値 |
|---|---|
| 日付 | 2026-12-24 |
| Windows | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64、`curl.exe` 8.21.0。Node.js 24.24.0、.NET SDK 10.0.405。Rust のプログラムは、[L100-03](../L100-03-sdk-quickstart/README.ja.md#検証の記録) と同じく、GitHub の `windows-latest` のランナーで Rust 1.100.1 を使ってビルドし、この PC で実行した。Rust のプログラムを `cmd.exe` から `--weaken environment` を付けて起動することも試した（手順 5）。TypeScript のプログラムの検証は、Git Bash でも実行した（[手順が失敗したとき](#手順が失敗したとき)の最後の行） |
| WSL2 | WSL2（WSL 3.1.0.0、カーネル 6.18.64.2-microsoft-standard-WSL2）の Ubuntu 24.04.1 LTS、x64。bwrap 0.9.0、slirp4netns 1.2.1、`/usr/bin` の curl 8.5.0。Node.js 24.13.1、.NET SDK 10.0.107、Rust 1.100.1。OpenSSL のヘッダーは、[L100-03](../L100-03-sdk-quickstart/README.ja.md#検証の記録) と同じく、展開した `libssl-dev` のパッケージから取った |
| CI | ラボのワークフローの実行 51449713645。`ubuntu-24.04`（イメージ 20261129.29.1、カーネル 7.0.0-1018-aws、bwrap 0.9.0、slirp4netns 1.2.1、curl 8.5.0、Node.js 24.22.3）、`ubuntu-22.04`（イメージ 20261213.390.1、カーネル 6.8.0-1077-azure、bwrap 0.6.1、slirp4netns 1.0.1、curl 7.81.0、Node.js 24.24.0）、`ubuntu-24.04-arm`（イメージ 20261213.212.1、カーネル 7.0.0-1020-azure、AArch64、bwrap 0.9.0、slirp4netns 1.2.1、Node.js 24.24.0）、`windows-latest`（イメージ `windows-2025-vs2026` 20261213.340.1、Windows Server 2025 Datacenter、ビルド 26100、Node.js 24.24.0）。4 つとも Rust 1.100.1。それより前の実行では `ubuntu-24.04` のカーネルが 7.0.0-1020-azure で、結果は同じだった |
| 最初のカナリア | `isSupported` を尋ねていたプログラムの最初の版を、同じ `windows-latest` のイメージで実行した。手順 7 の出力と、TypeScript の実行での Git Bash の `whoami` のエラー |
| SDK | `@microsoft/mxc-sdk` 1.3.0、`Microsoft.Mxc.Sdk` 1.3.0、`mxc-sdk` 1.3.0 |
| 検証スクリプト | Windows：22 が成功。3 つの言語で 75 秒。パッケージのインストールと C# のビルドは済ませてあり、Rust のプログラムは `--rust-exe` で渡した。WSL2：22 が成功。ビルドの手順を含めて 124 秒。CI：Linux の各ランナーで 22 が成功。制限を解除する前の `ubuntu-24.04` と、`windows-latest` で、`--expect-not-run` を付けて 9 が成功。Windows の Git Bash：TypeScript のプログラムだけを実行して、1 が成功、5 が失敗 |
| 書き換えた記録 | プログラムを実行せず、実際の記録を書き換えたコピーでも、検証スクリプトを確かめた。まず、9 組の記録が想定どおりに再生されることを確かめた。この PC、WSL2、3 つの Linux のランナーの記録。`--expect-not-run` を付けた、AppArmor の制限がある `ubuntu-24.04` と `windows-latest` の記録。付けずに再生した `windows-latest` の記録（バックエンドが提供されることのチェックが失敗する）。`--expect-not-run` を付けて再生したこの PC の記録（チェックが実行されたので失敗する）。続いて、次の 18 の書き換えを試した：拒否した読み取りのテキストが出る、失敗すべきチェックが失敗しない、余分な失敗、間違った終了コード、stderr への警告、2 つのホストの記録の混在、使い方での終了コード 0 と stdout への出力、届かない宛先、タイムアウトした実行、欠けた実行、チェックの 1 つが成功したと主張する実行できないホスト、バックエンドを取り違えた対照（そのバックエンドを提供するホストと、提供しないホストで）、`--expect-not-run` の 4 つ（実行されたチェック、終了コード 0、欠けたチェックの行、間違った最後の行）。どの書き換えも意図した形になっていることを確かめた。どれも、意図したチェックだけが、意図したメッセージで失敗した |
| 手順 6 の生の出力 | この PC と WSL2 で、ラボのポリシーを付けて、各チェックのコマンドを別に実行した |
| 検証していないこと | macOS。LXC。Arm の Windows。PSEC のない Windows 11 のビルド（試したのは GitHub の Windows Server 2025 のランナーだけ）。制限を解除する代わりの AppArmor のプロファイル。プロキシの内側のホスト。Bubblewrap のないホスト |
