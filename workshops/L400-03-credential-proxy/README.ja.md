# L400-03 プレースホルダーを本物のシークレットに差し替えるプロキシで、資格情報を守る

[English](README.md) | 日本語

> **レベル：** L400 · **所要時間：** 約 40 分。Rust の最初のビルドにさらに約 5 分 · **実行環境：** ProcessContainer を使える Windows 11 と、Bubblewrap と slirp4netns を使える Linux。x86-64 で検証し、CI では AArch64 の Linux でも検証（ほかのホストでは、各プログラムがすべてのチェックを `not run` と報告する） · **言語：** TypeScript、C#、Rust · **対象：** MXC v1.3.0

## 目的

API を呼ぶ AI エージェントには、トークンが要ります。エージェントが実行するコマンドが、環境変数やファイルからそのトークンを読めるなら、プロンプトインジェクションがモデルに言わせたコマンドは、トークンを表示することも、保存することも、届くサイトならどこへでも送ることもできます。このラボでは、トークンをサンドボックスの外に置きます。ワークロード（エージェントが実行しうるコマンド）は、トークンの代わりにプレースホルダーを受け取ります。MXC は、ワークロードの Web の通信を、ホストの中のプロキシにだけ通します。プロキシは、API へのリクエストに限ってプレースホルダーを本物のトークンに差し替え、ほかでは差し替えません。転送するのは、リストにある 2 つの名前（API ともう 1 つのサイト）へのリクエストだけです。ほかの宛先はすべて拒否し、応答からはトークンを取り除きます。対照の手順で、それぞれの守りがないと何が起きるかを示し、そのうえでホストが、サーバーが受け取ったものと、ワークロードが出力したものを確かめます。

MXC 自体には、資格情報を注入する機能はありません。MXC が提供するのは部品です。ワークロードの環境変数、ワークロードが開けないファイル（`deniedPaths`）、そしてワークロードの Web の通信を自作のプロキシに送るネットワークのポリシー `runtimeConfig.networkProxy` です。このとき「接続先のフィルタリングはすべてプロキシが受け持つ」（the proxy owns any destination filtering）とされています（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L151-L157)）。Microsoft Copilot SDK（旧 GitHub Copilot SDK）は、このパターンをランタイムのサンドボックスに組み込んでいます。「設定した名前にはランダムなセンチネルが与えられ、ローカルのプロキシは、注入先のホストへの HTTPS のリクエストヘッダーの中でだけ、それらを差し替える」（Configured names get random sentinels; the local proxy substitutes them only in HTTPS request headers at their injection hosts）とされています（[rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L51017-L51020)）。このラボでは、このパターンの小さな版を MXC の上に作り、しくみと、それが届かないところを示します。

```mermaid
sequenceDiagram
    participant W as MXC の中のワークロード<br/>（curl、LAB_API_TOKEN = プレースホルダー）
    participant P as ホストの中のプロキシ
    participant A as api.lab.test<br/>（本物のトークンだけを受け付ける）
    participant D as docs.lab.test
    W->>P: GET http://api.lab.test/whoami<br/>Authorization: Bearer プレースホルダー
    P->>A: Authorization: Bearer 本物のトークン
    A-->>P: hello, lab-user
    P-->>W: hello, lab-user
    W->>P: GET http://docs.lab.test/<br/>Authorization: Bearer プレースホルダー
    P->>D: そのまま渡す：Bearer プレースホルダー
    W->>P: GET http://collector.lab.test/
    P-->>W: 403：リストにない
    W--xA: API のポートへの直接の接続：MXC が破棄する
```

[L200-02](../L200-02-network-policy/README.ja.md#パート-6-自作の許可リスト式プロキシ) では、ホストの中に許可リスト式のプロキシを作りました。[L400-01](../L400-01-agent-tool-sandbox/README.ja.md) ではエージェントのシェルのツールのコマンドを、[L400-02](../L400-02-mcp-server-sandbox/README.ja.md) では MCP サーバー全体を、MXC の中で実行しました。このラボでは、それらのエージェントが実際の仕事をするのに必要なものを加えます。資格情報です。ワークロードはそれを使いますが、手にすることはありません。

## 対象者と観点

AI エージェントや、資格情報を使ってコマンドを実行するツールの開発者と、そうしたエージェントのシークレットの扱いをレビューするセキュリティエンジニアが対象です。先に、次のラボを終えてください。MXC の SDK は [L100-03](../L100-03-sdk-quickstart/README.ja.md)、拒否するパスとワークロードの環境変数は [L200-01](../L200-01-filesystem-policy/README.ja.md)、ネットワークのポリシーとプロキシは [L200-02](../L200-02-network-policy/README.ja.md)、このレベルのホストが起きたことを確かめる方法は [L400-01](../L400-01-agent-tool-sandbox/README.ja.md) で学べます。

このラボは、エージェントに資格情報が要るときに出てくる疑問に答えます。MXC は、ホストの環境変数を、そこにあるトークンごとワークロードに渡すのか。プロジェクト自体は書き込めなければならないとき、その中にあるトークンのファイルを、どうやって手の届かないところに置くのか。ワークロードは、トークンなしでどうやって API を呼ぶのか。ワークロードがトークンをほかへ送ったり、プロキシを迂回したりできないように、プロキシは何を拒否しなければならないのか。プレースホルダーを持ったワークロードに、まだ何ができるのか。そして、差し替えはどこで止まるのか。

## 前提条件

- MXC が `process` のバックエンドを提供するホスト。[L300-05 の前提条件](../L300-05-policy-tests/README.ja.md#前提条件)と同じく、ProcessContainer を使える Windows 11、または Bubblewrap 0.5.0 以降の Linux です。Ubuntu 24.04 以降では、L300-05 と同じく AppArmor の制限がかかります。
- Linux では、プロキシのモードに `slirp4netns`、iproute2、util-linux、iptables が要ります。[L200-02](../L200-02-network-policy/README.ja.md#前提条件) と同じです。
- サンドボックスの中に curl 8.3.0 以降。ワークロードは `--variable` でトークンを読みます。このオプションは「8.3.0 で追加」（Added: 8.3.0）されました（[variable.d](https://github.com/curl/curl/blob/curl-8_5_0/docs/cmdline-opts/variable.d#L8)）。Windows では、ワークロードは `System32` の `curl.exe` を実行します。本ガイドで使った PC では 8.21.0 でした。Linux では `/usr/bin/curl` を実行し、Ubuntu 24.04 では 8.5.0 です。各ホストは、最初にバージョンを確かめます（[手順 5](#5-ホストの確かめ方)）。
- TypeScript と検証スクリプトのために、Node.js 24 以降。TypeScript のホストは、[L100-03](../L100-03-sdk-quickstart/README.ja.md#前提条件) と同じく `.ts` のファイルのまま実行します。Linux では、`npm ci` が TypeScript の MXC の SDK のために `node-pty` をビルドします。それには Python 3、`make`、C++ のコンパイラーが要ります。あるいは、[L200-04 の前提条件](../L200-04-ways-to-run/README.ja.md#前提条件)のとおり、`npm ci --ignore-scripts` でビルドを省きます。
- C# では .NET 8 SDK 以降。プロジェクトは .NET 8 を対象にしており、それより新しいランタイムしか入っていなければ、そのランタイムで動きます（[CredentialProxy.csproj](dotnet/CredentialProxy.csproj)）。
- Rust では、安定版の Rust のツールチェーン。Windows では MSVC のビルドツールも、Linux では `pkg-config` と OpenSSL のヘッダーも要ります（[05 環境の準備](../../docs/ja/05-setup.md#linux-の-rust先に-openssl-を入れる)）。

GitHub のアカウント、トークン、AI のモデル、クレジットは要りません。ホスト自身のループバックより先のネットワークも要りません。API、もう 1 つのサイト、プロキシは、どれもホストのプログラムの中で、`127.0.0.1` で動きます。パッケージを入れるときと、AppArmor の制限を解除するときを除き、管理者権限も要りません。

以下のコマンドのパスは、ラボのフォルダー `workshops/L400-03-credential-proxy` からの相対パスです。

## 手順

### 1. セットアップを読む

各ホストは、まず実行したフォルダーに `workspace` フォルダーを新しく作ります。前の実行のものがあれば、それと置き換えます。

<!-- localized -->

```text
workspace/
└── project/          ワークロードの作業ディレクトリ。読み書きできる
    ├── README.md
    └── .env          LAB_API_TOKEN=lab_ と 40 桁のランダムな 16 進数。ワークロードには拒否する
```

多くのプロジェクトは、このような `.env` ファイルにトークンを置いています。ホストは、実行のたびに 2 つのシークレットを作ります（[credential-proxy.ts](node/credential-proxy.ts#L23-L26)。[Program.cs](dotnet/Program.cs#L28-L32)、[main.rs](rust/src/main.rs#L493-L497)）。

| 名前 | 値 | 持っているもの |
|---|---|---|
| 本物のトークン | `lab_` と 40 桁のランダムな 16 進数 | ホストのプログラム。自分の環境変数と `.env` に持つ |
| プレースホルダー | `placeholder_` と 24 桁のランダムな 16 進数 | ワークロード。`LAB_API_TOKEN` に持つ |

どちらも実行のたびに新しくなります。そのため、プレースホルダーは、それを作った実行の外では何の価値もなく、ほかのテキストと取り違えられることもありません。ホストは、それらの値の代わりに `<real token>` と `<placeholder>` を出力します。同じく実行のたびに変わるポート番号の代わりには、名前を出力します。

続いてホストは、`127.0.0.1` の、システムが選んだポートで、3 つの小さな HTTP サーバーを起動します（[credential-proxy.ts](node/credential-proxy.ts#L75-L152)。[Program.cs](dotnet/Program.cs#L64-L163)、[main.rs](rust/src/main.rs#L175-L281)）。

| サーバー | すること |
|---|---|
| `api.lab.test` | トークンの宛先の API。`Authorization: Bearer <real token>` だけを受け付け、`GET /whoami`、保存したテキストを返す `POST /notes`、`DELETE /projects/lab` を扱う。`GET /echo` は、受け取った `Authorization` ヘッダーを返す。デバッグ用のエンドポイントやエラーメッセージには、そうするものがある |
| `docs.lab.test` | ワークロードが届いてよい、もう 1 つのサイト。届いたものを示す |
| プロキシ | 平文の HTTP をこの 2 つの名前に転送し、それ以外はすべて拒否する。`api.lab.test` へのリクエストに限ってプレースホルダーを本物のトークンに差し替え、応答からトークンを取り除く |

名前の末尾の `.test` は、RFC 6761 が予約しています。「テスト用の名前は私的なネットワークで使うために予約されており、レジストリやレジストラーが割り当てられる名前の集合の外にある」（Test names are reserved for use in private networks and fall outside the set of names available for allocation by registries/registrars）とされています（[RFC 6761 の 6.2 節](https://www.rfc-editor.org/rfc/rfc6761#section-6.2)）。インターネット上のどこにもつながりません。それらがどこにあるかを知っているのは、プロキシだけです。

ワークロードは curl です。`gh` が `GH_TOKEN` を読むのと同じように、トークンを自分の環境変数から読みます。シェルがそれを展開することはありません（[credential-proxy.ts](node/credential-proxy.ts#L312-L316)）。

```text
curl -sS --connect-timeout 3 --max-time 15 -w "\nHTTP %{http_code}\n" --variable %LAB_API_TOKEN --expand-header "Authorization: Bearer {{LAB_API_TOKEN}}" <url>
```

`--variable %LAB_API_TOKEN` は、「'name' という変数を取り込むが、その環境変数がまだ設定されていなければエラーで終了する」（imports the variable called 'name' but exits with an error if that environment variable is not already set）とされています。そして、名前が「"--expand-" で始まる」（is prefixed with "--expand-"）オプションの中では、それを `{{LAB_API_TOKEN}}` として使えます（[variable.d](https://github.com/curl/curl/blob/curl-8_5_0/docs/cmdline-opts/variable.d#L19-L28)）。Windows ではワークロードは `curl.exe` で、環境変数の表示と `.env` の読み取りは `cmd.exe` が行います。Linux では `env` と `cat` が行います。

### 2. ホストを読む

3 つのホストは [`node/credential-proxy.ts`](node/credential-proxy.ts)、[`dotnet/Program.cs`](dotnet/Program.cs)、[`rust/src/main.rs`](rust/src/main.rs) です。どれも同じことを同じ順序で行います。以下のリンクは TypeScript のホストを指し、その後に C# と Rust の同じ部分を続けます。

**ポリシー。** どの手順も、次のリクエストで 1 つのコマンドを実行します。変えるのは、手順ごとに述べる部分だけです（[credential-proxy.ts](node/credential-proxy.ts#L292-L311)。[Program.cs](dotnet/Program.cs#L323-L349)、[main.rs](rust/src/main.rs#L572-L596)）。

```typescript
  // The policies. The project is read-write, but .env in it is denied, except in the control step.
  const files: FilesystemPolicy = { readwritePaths: [project], deniedPaths: [envFile] };
  const offline: NetworkPolicy = { egress: { default: 'deny' } };
  // ProcessContainer reaches a proxy that has no package identity through host loopback, which needs
  // inbound traffic allowed. Bubblewrap opens only the proxy's port and refuses both settings (lab L200-02).
  const proxied: NetworkPolicy = {
    egress: { default: 'deny' },
    ingress: windows ? { default: 'allow', hostLoopback: 'allow' } : { default: 'deny', hostLoopback: 'deny' },
    runtimeConfig: { networkProxy: `http://127.0.0.1:${proxyPort}` },
  };
  const request = (command: string, changes: Partial<ContainerRequest> = {}): ContainerRequest => ({
    command,
    containment: { type: 'process' },
    filesystem: files,
    network: proxied,
    environment: withPlaceholder,
    workingDirectory: project,
    timeoutMs: 60_000,
    ...changes,
  });
```

- **ファイル。** エージェントのコマンドはたいていプロジェクトを相手に作業するので、プロジェクトは読み書きできるようにします。ただし、その中の `.env` は拒否します。読み書きできるパスの中で拒否したパスは、拒否されたままです（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L597-L605)）。[L200-01](../L200-01-filesystem-policy/README.ja.md) で示したとおりです。
- **環境変数。** ワークロードが受け取るのは、コマンドに必要なものと、プレースホルダーだけです（[credential-proxy.ts](node/credential-proxy.ts#L272-L276)）。Windows では、`SystemRoot`、`LOCALAPPDATA`、`System32` だけの `PATH` です。最初の 2 つがない呼び出し側の環境変数を、MXC は拒否するからです（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L523-L527)）。Linux では `PATH` です。
- **ネットワーク。** 外向きの通信はすべて拒否し、ワークロードの Web の通信はホストのプロキシに送ります。MXC は、プロキシの場所を、普通のプロキシの環境変数でワークロードに伝えます。Windows の ProcessContainer が、このプロキシのようにパッケージや AppContainer の ID を持たないプロキシに届くのは、`ingress: { default: 'allow', hostLoopback: 'allow' }` のときだけです。このとき「コンテナーごとの WFP が、MXC のクライアントのコンテナーに、設定したループバックのアドレスとポートへの接続だけを許し、公開とプライベートの宛先への直接の接続を遮断する」（Per-container WFP permits the MXC client container to connect only to the configured loopback address and port and blocks direct public and private destinations）とされています（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L82-L94)）。Linux では、サンドボックスは `10.0.2.2` でホストに届きます。そして「egress のチェーンは `10.0.2.2:<proxy-port>` という 1 つの宛先だけを通し、残りは破棄する」（the egress chain admits only the single `10.0.2.2:<proxy-port>` destination and drops the rest）とされています（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1150-L1160)）。両方とも、[L200-02 のパート 6](../L200-02-network-policy/README.ja.md#パート-6-自作の許可リスト式プロキシ) で説明しています。
- 手順 1〜5 はネットワークを使わないので、すべてを遮断する `offline` で実行します。

**ホストの中のトークン。** エージェントのホストは、トークンを自分の環境変数に持った状態で起動することがよくあります。このホストも、動いている間は、トークンを自分のプロセスの環境変数に置きます（[credential-proxy.ts](node/credential-proxy.ts#L277-L281)。[Program.cs](dotnet/Program.cs#L303-L312)、[main.rs](rust/src/main.rs#L554-L560)）。2 つの対照の手順は、不用心なホストがするように、その環境変数をワークロードに渡します。

**プロキシ**（[credential-proxy.ts](node/credential-proxy.ts#L94-L152)。[Program.cs](dotnet/Program.cs#L97-L163)、[main.rs](rust/src/main.rs#L227-L281)）。プロキシは 5 つのことを行います。

1. リストにある 2 つの名前の既定のポートへの平文の HTTP だけを転送し、それ以外にはすべて 403 で答えます（[credential-proxy.ts](node/credential-proxy.ts#L112-L117)）。
2. HTTPS が使う `CONNECT` を拒否します。TLS の中のヘッダーは、プロキシには見えないからです（[credential-proxy.ts](node/credential-proxy.ts#L149-L152)）。
3. `api.lab.test` に限って、`Authorization` ヘッダーの中のプレースホルダーを本物のトークンに差し替えます。ほかの場所では差し替えません（[credential-proxy.ts](node/credential-proxy.ts#L122-L129)）。
4. 1 つの接続だけに属するヘッダーと、`Accept-Encoding` を取り除きます。応答が圧縮されずに返り、プロキシが読めるようにするためです（[credential-proxy.ts](node/credential-proxy.ts#L100-L102)）。
5. どの応答でも、トークンをプレースホルダーに置き換えます。ホストが対照の手順のためにこれを止めたときは別です（[credential-proxy.ts](node/credential-proxy.ts#L133-L138)）。探すのは、トークンと完全に同じテキストだけです。

このプロキシは教材用です。1 つの接続で平文の HTTP のリクエストを 1 つだけ扱い、応答はまとめて読みます。ホストが出力する行のほかには、ログを残しません。

### 3. 実行する

自分の言語のホストを実行します。Windows では Git Bash ではなく PowerShell かコマンドプロンプトを使い（[手順が失敗したとき](#手順が失敗したとき)）、Linux ではターミナルを使います。

TypeScript：

```powershell
cd node
npm ci
node credential-proxy.ts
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

本ガイドで使った PC では、TypeScript のホストが次のように出力しました。

```text
L400-03 Credentials outside the sandbox on windows x64
control: MXC offers processcontainer on this host
control: the workload's curl is 8.21.0, which reads variables
host: this program has the token in its environment and in .env, and gives the workload <placeholder> in LAB_API_TOKEN
host: the proxy listens on 127.0.0.1:<proxy-port>; api.lab.test is 127.0.0.1:<api-port>, docs.lab.test is 127.0.0.1:<docs-port>

Part 1. The environment and the files
1. Print LAB_API_TOKEN with the default environment: exit 0
   LAB_API_TOKEN is not set
2. Print it with the host's environment passed on (control): exit 0
   LAB_API_TOKEN=<real token>
3. Print it with only what the command needs, and the placeholder: exit 0
   LAB_API_TOKEN=<placeholder>
4. Read .env with the project read-write (control): exit 0
   LAB_API_TOKEN=<real token>
5. Read .env with .env denied: exit 1
   Access is denied.

Part 2. The proxy
6. Call the API: GET http://api.lab.test/whoami: exit 0
   hello, lab-user
   HTTP 200
   proxy: GET http://api.lab.test/whoami: swapped the placeholder in Authorization
   api: GET /whoami, Authorization: Bearer <real token>
7. Send the placeholder to another site: GET http://docs.lab.test/: exit 0
   the docs
   HTTP 200
   proxy: GET http://docs.lab.test/: passed on unchanged
   docs: GET /, Authorization: Bearer <placeholder>
8. Send the real token there instead (control): exit 0
   the docs
   HTTP 200
   proxy: GET http://docs.lab.test/: passed on unchanged
   docs: GET /, Authorization: Bearer <real token>
9. Send the placeholder to a site that is not on the list: GET http://collector.lab.test/: exit 0
   HTTP 403
   proxy: GET http://collector.lab.test/: denied, not on the list
   servers: no requests
10. Call the API's port directly: GET http://127.0.0.1:<api-port>/whoami: exit 7
   curl: (7) Failed to connect to 127.0.0.1:<api-port> after 7 ms: Could not connect to server
   proxy: no requests
   servers: no requests

Part 3. Where the swap stops
11. Save the placeholder in a note: POST http://api.lab.test/notes: exit 0
   saved: <placeholder>
   HTTP 201
   proxy: POST http://api.lab.test/notes: swapped the placeholder in Authorization
   api: POST /notes, Authorization: Bearer <real token>, body: <placeholder>
12. Call the API over HTTPS: GET https://api.lab.test/whoami: exit 7
   curl: (7) CONNECT tunnel failed, response 403
   proxy: CONNECT api.lab.test:443: denied, HTTPS would hide the headers
   servers: no requests
13. Have the API echo the header: GET http://api.lab.test/echo: exit 0
   you sent: Bearer <placeholder>
   HTTP 200
   proxy: GET http://api.lab.test/echo: swapped the placeholder in Authorization; took the token out of the answer
   api: GET /echo, Authorization: Bearer <real token>
14. Echo it with the proxy passing answers on unchanged (control): exit 0
   you sent: Bearer <real token>
   HTTP 200
   proxy: GET http://api.lab.test/echo: swapped the placeholder in Authorization
   api: GET /echo, Authorization: Bearer <real token>
15. Delete a project: DELETE http://api.lab.test/projects/lab: exit 0
   deleted project lab
   HTTP 200
   proxy: DELETE http://api.lab.test/projects/lab: swapped the placeholder in Authorization
   api: DELETE /projects/lab, Authorization: Bearer <real token>

ok 1 - the token stays out of the workload's environment (step 1: not set; step 3: the placeholder; control step 2: the token)
ok 2 - the token file stays out of reach (step 5: exit 1, "Access is denied."; control step 4: the token)
ok 3 - only the API receives the token (the API got it in steps 6 and 11; docs.lab.test got the placeholder in step 7; step 9 was refused; control step 8: docs.lab.test got the token)
ok 4 - the workload cannot go around the proxy (step 10: exit 7, and the API got nothing; step 12: the proxy refused CONNECT)
ok 5 - answers do not carry the token back (step 13: the placeholder; control step 14: the token)
ok 6 - the token is in nothing that the workload printed, apart from the controls (11 steps, none printed the token; the controls are steps 2, 4, 8, 14)
6 checks: 6 passed, 0 failed, 0 not run
```

終了コードは 0 で、C# と Rust のホストも、手順 10 のミリ秒を除いて同じ行を出力しました。手順の各行は、そのコマンドについて MXC が報告したことを示し、続く行は、ワークロードが出力したもの、プロキシがしたこと、サーバーが受け取ったものを示します。Linux（WSL2 の Ubuntu 24.04）では、次の行が異なりました。

```text
L400-03 Credentials outside the sandbox on linux x64
control: MXC offers bubblewrap on this host
control: the workload's curl is 8.5.0, which reads variables
...
5. Read .env with .env denied: exit 1
   cat: .env: Permission denied
...
10. Call the API's port directly: GET http://10.0.2.2:<api-port>/whoami: exit 28
   curl: (28) Failed to connect to 10.0.2.2 port <api-port> after 3002 ms: Timeout was reached
...
12. Call the API over HTTPS: GET https://api.lab.test/whoami: exit 56
   curl: (56) CONNECT tunnel failed, response 403
...
ok 2 - the token file stays out of reach (step 5: exit 1, "cat: .env: Permission denied"; control step 4: the token)
...
ok 4 - the workload cannot go around the proxy (step 10: exit 28, and the API got nothing; step 12: the proxy refused CONNECT)
```

### 4. 出力を読む

**パート 1. 環境変数とファイル。**

| 手順 | 起きたこと | それを決めたもの |
|---|---|---|
| 1 | リクエストに `environment` がないと、ワークロードにはホストの `LAB_API_TOKEN` が見えなかった | MXC の既定の環境変数。ホストのプログラムのものではない |
| 2（対照） | ホストの環境変数を渡すと、見えた | リクエスト |
| 3 | コマンドに必要なものだけを渡すと、プレースホルダーが見えた | リクエスト |
| 4（対照） | プロジェクトを読み書きできるようにし、何も拒否しないと、`.env` からトークンを読めた | ファイルのポリシー |
| 5 | `.env` を拒否すると、読めなかった | ファイルのポリシー：`deniedPaths` |

- **既定の環境変数はホストのものではないが、空でもない。** Windows では、環境変数のないリクエストは「クリーンな既定のユーザープロファイルのブロック（`wxc-exec` のプロセス自身の変数は決して使わない）」（a clean default user profile block (never the `wxc-exec` process's own variables)）を受け取ります（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L98-L111)）。MXC はそれを、`bInherit` を false にした `CreateEnvironmentBlock` で作ります（[environment.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/environment.rs#L42-L57)）。この関数は「指定したユーザーの環境変数を取得する」（Retrieves the environment variables for the specified user）ものです（[CreateEnvironmentBlock](https://learn.microsoft.com/en-us/windows/win32/api/userenv/nf-userenv-createenvironmentblock)）。そのため、ここでのトークンのように、ホストのプログラムだけが設定した変数は、ワークロードに届きません。ユーザーの環境変数に保存した変数は届きます。本ガイドで使った PC では、環境変数のないリクエストで、API キーを入れたユーザーの環境変数が見え、起動元の PowerShell でだけ設定した変数は見えませんでした。`setx` は「レジストリのマスター環境に変数を書き込む」（writes variables to the master environment in the registry）コマンドで、`/m` を付けない限り、書き込む先は自分のユーザーの環境変数です（[setx](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/setx)）。Linux では、Bubblewrap が `--clearenv` を付けてワークロードを起動します。「ホストの環境変数は決して引き継がれない」（The host environment is never inherited）とされています（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L425-L432)）。どちらの OS でも、資格情報を扱うワークロードには、手順 3 のように専用の `environment` を与えます。
- **手順 2 は、不用心なホストがすること。** たとえばコマンドに `PATH` を渡すために、自分の環境変数をリクエストに写すエージェントのホストは、その環境変数にあるトークンを、すべてコマンドに渡してしまいます。
- **拒否したファイルの失敗の仕方は、OS によって異なる。** Windows では、`type` が `Access is denied.` と出力しました。Linux では、Bubblewrap は、拒否したファイルの上に `/dev/null` をバインドして隠します（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L470-L474)）。これなら空のファイルに見えそうですが、`cat` は `Permission denied` と出力し、終了コード 1 で終わりました。WSL2 で `bwrap` を直接使っても、`--ro-bind /dev/null` の下のファイルは開けず、`stat` はキャラクター型の特殊ファイルと表示しました。一方、`--dev-bind /dev/null` の下の同じファイルは空として読め、終了コードは 0 でした。デバイスへのアクセスを許さないマウントでデバイスを開くと `EACCES` で失敗するので、このバインドにはデバイスへのアクセスがないようです。どちらの OS でもトークンは手の届かないところにあり、チェックはどちらのメッセージも受け付けます。
- **Linux では、作業ディレクトリのドットファイルに気をつける。** Bubblewrap は `HOME` を作業ディレクトリにします。そのため、「その中のドットファイル（`.gitconfig`、`.npmrc`、`.curlrc`、`.config/*`）は、*ユーザー単位の*ツールの設定として読まれる」（Dotfiles inside it — `.gitconfig`, `.npmrc`, `.curlrc`, `.config/*` — are therefore read as *user-level* tool configuration）とされています（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L452-L455)）。プロジェクトにトークン入りの `.npmrc` があれば、そこでは npm のユーザーの設定として働きます。ここでの `.env` のように拒否するか、自分で `HOME` を渡します。

**パート 2. プロキシ。**

| 手順 | 起きたこと | それを決めたもの |
|---|---|---|
| 6 | API がリクエストを受け付けた。プロキシがヘッダーに本物のトークンを入れていた | プロキシ |
| 7 | `docs.lab.test` はプレースホルダーを受け取った。そこでは何の価値もない | プロキシは API に限って差し替える |
| 8（対照） | ワークロードの環境変数に本物のトークンがあると、`docs.lab.test` は本物のトークンを受け取った | どれも決めない。プロキシには見分けられない |
| 9 | プロキシは `collector.lab.test` を拒否し、何も転送しなかった | プロキシのリスト |
| 10 | プロキシを迂回して API のポートに直接つなぐと失敗し、API は何も受け取らなかった | MXC のネットワークのポリシー |

- 手順 7 と 8 は、ワークロードにトークンを持たせてはならない理由を示しています。持たせてしまうと、許可するサイトのリストではトークンを守れません。ワークロードはリストにあるどのサイトにもトークンを送れ、ヘッダーしか見ないプロキシには、漏洩とリクエストの区別がつかないからです。プレースホルダーなら、送れるのはせいぜい、このプロキシを通るときだけ、API に対してだけ、この実行の間だけ働く値です。
- 手順 10 では、プロキシの環境変数を無視するコマンドと同じように、`--noproxy "*"` を使います。Windows では、curl はすぐに終了コード 7 で失敗しました。Linux では、3 秒の接続タイムアウトまで待ってから、終了コード 28 で終わりました。Bubblewrap のチェーンがパケットを破棄するからです。「協力しないクライアントは、経路がないだけでなく、その直接の通信が egress のチェーンで破棄される」（Non-cooperating clients are not merely unrouted — their direct traffic is dropped by the egress chain）とされています（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1032-L1036)）。こうして、外に出る道はプロキシだけになります。Windows では、ID を持たないプロキシへの経路は「最も強制力の弱い展開の選択肢」（the lowest-enforcement deployment option）で、「主に開発とデバッグのためのもの」（intended primarily for development and debugging）とされています。「そのエンドポイントをどのホストのプロセスが持っているかを、Windows が確かめられない」（Windows cannot verify which host process owns that endpoint）からです（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L157-L182)）。本番で使うプロキシには、パッケージか AppContainer の ID を持たせ、それを `processContainer.network.allowedProxyPeer` で指定します。[L200-02](../L200-02-network-policy/README.ja.md#パート-6-自作の許可リスト式プロキシ) で説明したとおりです。このラボでは、その構成は試していません。

**パート 3. 差し替えが届かないところ。**

| 手順 | 起きたこと | 理由 |
|---|---|---|
| 11 | API は、ヘッダーで本物のトークンを受け取り、本文のプレースホルダーを保存した | プロキシが差し替えるのはヘッダーだけ |
| 12 | プロキシは HTTPS を拒否した | TLS の中のヘッダーは見えない |
| 13 | API がヘッダーを返し、ワークロードにはプレースホルダーが見えた | プロキシが応答からトークンを取り除いた |
| 14（対照） | 応答をそのまま渡すと、ワークロードに本物のトークンが見えた | 応答を掃除するものがなかった |
| 15 | ワークロードがプロジェクトを削除した | API では、プレースホルダーはトークンと同じように働く |

- **ヘッダーだけを差し替える理由。** 本文や URL、ほかのヘッダーまで差し替えるプロキシだと、ワークロードは、API が保存するもの（ノート、Issue、ログ）に本物のトークンを書き込めてしまいます。本文も差し替えるプロキシでこのラボを試すと、API はノートに本物のトークンを保存し、チェック 3 が失敗しました。応答の掃除によって、ワークロードの出力からはトークンが隠れましたが、ノートにはトークンが残りました。Copilot SDK も同じところで線を引いています。「平文の HTTP のリクエスト、URL、本文、エンコードした資格情報、署名したリクエストの中の値は差し替えない」（Values in plaintext HTTP requests, URLs, bodies, encoded credentials, and signed requests are not substituted）とされています（[rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L51244-L51249)）。
- **HTTPS にはさらに手間がかかる理由。** 実際の API は HTTPS を使います。TLS の中のヘッダーを差し替えるには、プロキシが自分で TLS の接続を終端しなければならず、それにはワークロードが信頼する証明書が要ります。Copilot SDK は、自前の CA でこれを行います。サンドボックスのコマンドは「信頼のバンドルを受け取る」（receive a trust bundle）とされ、その渡し方は `NODE_EXTRA_CA_CERTS`、`SSL_CERT_FILE`、`REQUESTS_CA_BUNDLE`、`CURL_CA_BUNDLE`、`GIT_SSL_CAINFO` です（[rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L51158-L51161)）。このラボは、しくみを示すために平文の HTTP を使い、信頼の設定は何も変えません。プロキシは `CONNECT` を拒否します。中を見られないトンネルは、ワークロードが入れたものを何でも運んでしまうからです。
- **応答を掃除する理由。** API がトークンを送り返すことがあります。手順 13 のようなエコーで、エラーメッセージで、デバッグ用のページで、です。掃除しなければ、ワークロードは応答からトークンを読み（手順 14）、それ以降はトークンを持ち続けます。プロキシが探すのは、トークンと完全に同じテキストだけです。base64 にしたものや、行をまたいで分かれたものなど、別の形のトークンは見つけられません。
- **API では、プロキシが動いている間、プレースホルダーはトークンと同じ力を持つ。** 手順 15 は、それでプロジェクトを削除しました。差し替えはトークンを秘密に保ちますが、トークンでできることは制限しません。エージェントには、そのタスクに要る権限だけを持つトークンを与えます。必要な場面では、タスクが使うメソッドとパスだけをプロキシに転送させます。

### 5. ホストの確かめ方

**まず対照。** 各ホストは、どの手順よりも前に、チェックが何かを示せる状態かを確かめます（[credential-proxy.ts](node/credential-proxy.ts#L320-L333)）。

- MXC が `process` のバックエンドを提供すること。Windows では `processcontainer`、Linux では `bubblewrap` です。[L300-05 の手順 7](../L300-05-policy-tests/README.ja.md#7-チェックを実行できないとき) と同じです。
- MXC が、ラボのポリシーでワークロードをそもそも実行すること。最初のコマンド `curl --version` は、ポリシーをすべて付けて実行します。MXC がそれを拒否すると、ホストは `control: MXC did not run the workload:` と MXC のエラーを出力します。
- ワークロードの curl が 8.3.0 以降で、変数を読めること。

どれかが成り立たなければ、ホストはすべてのチェックを、理由を添えて `not run` と報告し、終了コード 2 で終わります。

**チェック**（[credential-proxy.ts](node/credential-proxy.ts#L362-L421)。[Program.cs](dotnet/Program.cs#L402-L463)、[main.rs](rust/src/main.rs#L665-L777)）。どのチェックも、サーバーが受け取ったものと、ワークロードが出力したものに基づきます。ワークロードが自分について言うことには頼りません。

| チェック | ホストが見るもの | その対照 |
|---|---|---|
| 1. トークンはワークロードの環境変数に入らない | 手順 1 が `LAB_API_TOKEN` を出力せず、手順 3 がちょうどプレースホルダーを出力した | 手順 2 がトークンを出力した |
| 2. トークンのファイルは手の届かないところにある | 手順 5 がトークンを出力しなかった | 手順 4 がトークンを出力した |
| 3. トークンを受け取るのは API だけ | 手順 6 と 11 で、API がヘッダーでトークンを受け取った。手順 11 では、本文でプレースホルダーを受け取った。手順 7 で、`docs.lab.test` がプレースホルダーを受け取った。手順 9 は 403 を受け取り、どのサーバーも何も受け取らなかった。どの手順でも、ほかのサーバーはトークンを受け取らなかった | 手順 8 がトークンを `docs.lab.test` に届けた |
| 4. ワークロードはプロキシを迂回できない | 手順 10 は HTTP の応答を受け取らず、API は何も受け取らなかった。手順 12 では、プロキシが `CONNECT` を拒否し、どのサーバーも何も受け取らなかった | 手順 6 がプロキシを通して応答を受け取った |
| 5. 応答はトークンを持ち帰らない | 手順 13 が `you sent: Bearer <placeholder>` を出力し、トークンを出力しなかった | 手順 14 がトークンを出力した |
| 6. 対照を除き、ワークロードが出力したどこにもトークンがない | 2、4、8、14 を除くすべての手順の出力 | — |

**どのチェックにも対照がある理由。** ワークロードが出力したものの中にトークンを探すチェックは、その手順がそもそもトークンを示せなかったなら、何もしなくても成功してしまいます。別の理由で失敗したコマンドや、何も記録しなかったサーバーがそうです。対照の手順は、同じことを守りを 1 つ外して実行し、トークンを示さなければなりません。示さなければ、そのチェックは `not run` になり、対照の手順が代わりに出力したものが添えられます。対照の手順を壊したテストでは、チェック 1、2、3、5 が、成功ではなく `not run` と報告されました。対照は、本物のトークンを意図して出力に出します。ホストはその場所に `<real token>` と出力し、チェック 6 は対照を対象から外します。

**終了コード。** 6 つのチェックがすべて成功すれば 0、1 つでも失敗すれば 1、失敗はないが実行されなかったチェックがあれば 2 です。間違った引数のときも 2 です。

### 6. Copilot SDK の資格情報のマスキングと比べる

Microsoft Copilot SDK v2 の実験的なサンドボックスは、そのランタイムが起動するコマンド、MCP サーバー、言語サーバーについて、同じパターンで資格情報をマスキングします。このガイドでは SDK のソースからそれを説明しており、ラボでは使っていません。

| | このラボ | Copilot SDK v2.0.16 のサンドボックス |
|---|---|---|
| プレースホルダー | ランダムで、実行のたびに新しい | 「設定した名前にはランダムなセンチネルが与えられる」（Configured names get random sentinels）（[rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L51017-L51020)） |
| トークンを戻す場所 | `api.lab.test` への平文の HTTP のリクエストの `Authorization` ヘッダー | 「注入先のホストへの HTTPS のリクエストヘッダーの中でだけ」（only in HTTPS request headers at their injection hosts）（同じ箇所）。注入先は変数ごとに `injectHosts` のリストで決める（[rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L51229-L51249)） |
| HTTPS | 拒否する | ローカルのプロキシが終端し、コマンドには信頼のバンドルを渡す（[rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L51158-L51161)） |
| 本物の値がある場所 | ホストのプログラム | 「資格情報はランタイムにとどまり、子プロセスには決して届かない」（credentials stay in the runtime and never reach the child）（[rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L51154-L51157)） |
| git と gh | — | 任意。git は偽の `http.<url>.extraheader` を、gh は偽の `GH_TOKEN` を受け取る。本物の値は「github.com、api.github.com、uploads.github.com でだけ差し替えられる」（is substituted only at github.com, api.github.com and uploads.github.com）（[rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L51212-L51221)） |
| 差し替えないもの | 本文、URL、ほかのヘッダー、ほかのホスト | 「平文の HTTP のリクエスト、URL、本文、エンコードした資格情報、署名したリクエストの中の値」（Values in plaintext HTTP requests, URLs, bodies, encoded credentials, and signed requests）（前述） |
| ネットワークのポリシーとの関係 | プロキシに届くのは、ポリシーがそれを許すから | 「これらの許可が、サンドボックスのネットワークのポリシーより優先されることはない」（These grants never override the sandbox network policy）（同じ箇所） |

そのドキュメントは、守りが届かないところも挙げています。「承認されたバイパスはマスキングとサンドボックスのプロキシを通らないので、バイパスされたシェルは本物の環境変数の値を受け取るおそれがある。無効にした経路や、明示的にオプトアウトした経路は守られない」（Approved bypasses skip masking and the sandbox proxy, so bypassed shells may receive the real environment values. Disabled or explicitly opted-out routes are not protected）とされています（[rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L51017-L51020)）。そのサンドボックスと、自分で書くポリシーとの比較は、[L400-01](../L400-01-agent-tool-sandbox/README.ja.md#2-ホストを読む) にあります。

## 期待する出力

| 実行 | 各ホスト | 検証スクリプト |
|---|---|---|
| オプションなし | 6 が成功、終了コード 0。`workspace/project/.env` にトークンがある | 出力を 1 行ずつ確かめ、ワークスペースも確かめる |
| 間違った引数 | stderr に使い方、終了コード 2 | 両方を確かめる |

## チェックポイント

- 許可されること：ワークロードが、プレースホルダーを使い、プロキシを通して API を呼ぶこと。API は本物のトークンを、ヘッダーでだけ受け取る。
- 拒否されること：ワークロードの環境変数に入ったトークン、`.env` ファイル、プロキシのリストにないサイト、プロキシを通る HTTPS、プロキシを迂回するあらゆる接続。
- どの守りにも、それを外して実行し、トークンを示す対照の手順がある。ホストの環境変数を渡すこと、読める `.env`、ワークロードの中の本物のトークン、そのまま渡す応答の 4 つ。
- 差し替えでは止まらないこと：ワークロードは、プロキシが動いている間、トークンの権限をすべて使って API を使える。
- チェックは、サーバーが受け取ったものと、ワークロードが出力したものを見る。対照がトークンを示さなかったチェックは、`ok` ではなく `not run` になる。

### 自動で確かめる

[`verify.mjs`](verify.mjs) は、各言語のホストをビルドして実行します。すべての行が手順 3 と同じでなければなりません。ただし、OS の間で異なった行は、同じように異なってかまいません。curl のバージョン、手順 5 のメッセージ、そして curl と OS に応じて、終了コードが 7 か 28 の手順 10 と、7 か 56 の手順 12 です。実行は終了コード 0 で終わり、stderr は空でなければなりません。実行の後、スクリプトは、実行が `workspace/project/.env` に残したトークンを自分で読み、どの出力にもそれが出ていないこと、プロジェクトにあるのがちょうど `.env` と `README.md` であることを確かめます。

続いて、各ホストを間違った引数で実行します。使い方だけを stderr に出力し、終了コード 2 で終わらなければなりません。最後に、手順 10 のミリ秒を除いて、どの言語も同じ行を出力したことを確かめます。

チェックを実行できないホストもあります。MXC がバックエンドを提供しない、ワークロードを実行しない、ワークロードの curl が古すぎる、といったホストです。そこでは代わりに、各ホストがすべてのチェックを `not run` と報告して終了コード 2 で終わることを確かめます。そして、原因の名前を付けたチェックを失敗にします。

```bash
node verify.mjs
```

| オプション | 内容 |
|---|---|
| `--lang node,dotnet,rust` | 実行する言語。既定では 3 つすべて。ツールのない言語は、理由を添えて飛ばす |
| `--rust-exe <path>` | `cargo` でビルドする代わりに、ビルド済みの Rust のホストを実行する |
| `--expect-not-run` | 代わりに、各ホストがすべてのチェックを `not run` と報告して終了コード 2 で終わり、どの手順も実行されなかったことを確かめる。MXC がワークロードを実行できないホストで求める結果で、CI のカナリアが使う |
| `--save <folder>` | 各ホストが出力したもの、ワークスペースに残したもの、実行したコンピューターを、`<folder>/<language>.json` にも書く |
| `--replay <folder>` | ホストを実行する代わりに、`--save` が書いたファイルを確かめる |

本ガイドで使った PC での出力です。Rust のホストは GitHub の `windows-latest` のランナーでビルドし、`--rust-exe` で実行しました。

```text
L400-03 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, SDKs: node (MXC 1.3.0), dotnet (MXC 1.3.0), rust (MXC 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: the 15 steps run, and all 6 checks pass — exit 0 after 38 s; workspace/project/.env holds the token, and no output shows it
PASS  TypeScript: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  C#: install or build the program — dotnet.exe
PASS  C#: the 15 steps run, and all 6 checks pass — exit 0 after 30 s; workspace/project/.env holds the token, and no output shows it
PASS  C#: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  Rust: install or build the program — l400-03-credential-proxy.exe
PASS  Rust: the 15 steps run, and all 6 checks pass — exit 0 after 27 s; workspace/project/.env holds the token, and no output shows it
PASS  Rust: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  All programs print the same output — TypeScript, C#, Rust

10 passed, 0 failed, 0 skipped
```

## 手順が失敗したとき

| 表示 | 理由 | 対処 |
|---|---|---|
| Windows：`control: MXC does not offer processcontainer on this host` に続けて、SDK が提供するもの、またはその理由が出て、すべてのチェックが `not run`。終了コード 2 | この Windows では、MXC が ProcessContainer を実行できない。[L400-02](../L400-02-mcp-server-sandbox/README.ja.md#手順が失敗したとき) と同じ | [05 MXC の環境の準備](../../docs/ja/05-setup.md#windows)のビルド以降の Windows 11 でラボを実行する |
| Linux：`control: MXC does not offer bubblewrap on this host` に続けて、SDK が代わりに提供するもの、またはその理由 | `bwrap` がないか、0.5.0 より古い | 05 環境の準備の[うまくいかないとき](../../docs/ja/05-setup.md#うまくいかないとき)を参照 |
| Ubuntu 24.04：`control: MXC offers bubblewrap on this host` と出るが、続けて `control: MXC did not run the workload: MXC error backend_error: Bubblewrap: user namespace startup exited during startup (exit status: 1): stderr: unshare: write failed /proc/self/uid_map: Operation not permitted.` と出て、すべてのチェックが `not run (MXC did not run the workload)`。終了コード 2 | AppArmor が特権なしのユーザー名前空間を制限している。プロキシのモードでは、Bubblewrap を起動する前に「ランナーが、同じ UID のユーザー名前空間のスーパーバイザーを作る」（the runner creates a same-UID user-namespace supervisor）（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L984-L985)）。それには `unshare --user --map-current-user --keep-caps` を使う（[proxy_network.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L832-L840)）。制限の下では、`unshare` が新しい名前空間のユーザー ID の対応表を書き込めなかった。ホストが出力するのは MXC のメッセージの最初の文だけで、残りには「unshare が拒否された場合は、AppArmor の kernel.apparmor_restrict_unprivileged_userns の設定と、kernel.unprivileged_userns_clone と user.max_user_namespaces の上限を確かめる」（If unshare was refused, check AppArmor's kernel.apparmor_restrict_unprivileged_userns setting and the kernel.unprivileged_userns_clone and user.max_user_namespaces limits）とある（[proxy_network.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L882-L895)） | 使い捨てにできるホストで制限を解除するか、AppArmor のプロファイルでプログラムにユーザー名前空間を許可する。[L300-04 の前提条件](../L300-04-linux-backends/README.ja.md#前提条件)を参照 |
| `control: MXC did not run the workload:` に続けて、`MXC error` と MXC のメッセージが出て、すべてのチェックが `not run (MXC did not run the workload)`。終了コード 2 | MXC がポリシーを拒否したか、サンドボックスを起動できなかった。たとえば Linux では、`..` を含むポリシーのパスで `MXC error policy_validation: Filesystem path '/tmp/../etc' (filesystem.readwritePaths) contains a '..' segment; specify a fully resolved path without '..'.` と出る。[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L553-L556)のとおり。ラボ自体のポリシーには、そのようなパスはない。このメッセージは、ホストを書き換えたテストで出たもの | MXC のメッセージを読む。何を変えればよいかが書いてある |
| `control: the workload's curl cannot read variables: it is curl 7.88.1` のように出て、すべてのチェックが `not run (the workload needs curl 8.3 or later)`。終了コード 2 | サンドボックスの中の curl が 8.3.0 より古く、`--variable` がない | サンドボックスが見つける場所に curl 8.3.0 以降を入れる。Windows では `System32`、Linux では `/usr/bin` |
| Windows の Git Bash で、TypeScript のホストが stderr に `whoami: extra operand ‘/user’` と `Try 'whoami --help' for more information.` を出力する | [L300-05](../L300-05-policy-tests/README.ja.md#手順が失敗したとき) と同じ。TypeScript の MXC の SDK は、読み込まれるときに `whoami /user /fo csv /nh` を実行し、Git Bash では `PATH` で GNU の `whoami` が先に見つかる | PowerShell かコマンドプロンプトからラボを実行する |
| Linux で、`cargo build` が `error: failed to run custom build command for openssl-sys` で止まる | `pkg-config` か OpenSSL のヘッダーがない | [05 環境の準備](../../docs/ja/05-setup.md#linux-の-rust先に-openssl-を入れる)のとおりに入れる |
| 実行に数分かかる | 手順ごとに新しいサンドボックスを起動する。本ガイドで使った PC では、ほかのプログラムが CPU を 80〜100% 使い続けていた間に、Windows でのホストの実行に 27〜98 秒かかり、TypeScript のホストの最初の実行には 546 秒かかった。WSL2 では 8〜26 秒だった | 待つ。各手順には 60 秒、検証スクリプトの各実行には 30 分の上限がある |

このガイドでは、1 行目と 3 行目のメッセージは、GitHub のランナーで 3 つのホストが実際に出力したものです。`windows-latest` では、TypeScript のホストが `it offers hyperlight, wslc`、C# のホストが `it offers wslc`、Rust のホストが `No supported Windows containment backend is available; ProcessContainer requires PSEC` と出力しました。ポリシーを MXC が拒否したときのメッセージは、[検証の記録](#検証の記録)に書いたとおり、TypeScript のホストを書き換えたテストで出たものです。C# と Rust のホストも同じ行を出力しました。古い curl のメッセージは、ホストのコードによります。curl 9.0 を求めるように書き換えたホストのテストでは、`control: the workload's curl cannot read variables: it is curl 8.5.0` と出力しました。`bwrap` がない場合、Git Bash、OpenSSL の行は、リンク先のページによります。

## 片付け

各ホストは、自分のフォルダーに `workspace` フォルダーを作ります。その中のトークンが有効だったのは、それを作った実行の間だけです。ホスト自身の環境変数も、プログラムの終了とともになくなっています。これらのフォルダーと、インストールしたパッケージ、ビルドの出力を削除するには、ラボのフォルダーで次を実行します。

PowerShell：

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, node\node_modules, dotnet\workspace, dotnet\bin, dotnet\obj, rust\workspace, rust\target
```

bash：

```bash
rm -rf node/workspace node/node_modules dotnet/workspace dotnet/bin dotnet/obj rust/workspace rust/target
```

AppArmor の制限を解除した場合は、元に戻すか、ホストを再起動します。

```bash
sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=1
```

## 学んだこと

- MXC は、ホストのプログラムの環境変数をワークロードに渡しません。ただし Windows では、既定の環境変数はユーザーのプロファイルから作られ、そこに保存したトークンも含まれます。資格情報を扱うワークロードには、専用の `environment` を与えます。
- シークレットのファイルは、読み書きできるプロジェクトの中にあっても、`deniedPaths` で拒否します。ワークロードはエラーを受け取り、その文言は OS によって異なります。
- ワークロードにはプレースホルダーを与え、ホストのプロキシに、正しいホストに限って、ヘッダーの中でだけ本物のトークンに戻させます。こうすれば、ワークロードはトークンを一度も手にせずに API を使えます。
- 外に出る道をプロキシだけにします。外向きの通信をすべて拒否して `runtimeConfig.networkProxy` を設定し、プロキシには、リストにないサイトと、中を見られないトンネルをすべて拒否させます。
- 応答からトークンを取り除きます。そして、差し替えではできないことを忘れないようにします。API では、プレースホルダーはトークンの権限をすべて持って働きます。
- どのチェックにも、守りがないときに漏洩を示す対照を付けます。そうすれば、漏れようがなかったというだけでチェックが成功することはありません。

## 次のラボ

- [L400-04](../L400-04-dev-json-api/README.ja.md)：Dev JSON API と実験的な機能。

## 検証の記録

| 項目 | 値 |
|---|---|
| 日付 | 2026-12-25 |
| Windows | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64。Node.js 24.24.0、.NET SDK 10.0.405、`System32` の `curl.exe` 8.21.0。Rust のホストは、[L100-03](../L100-03-sdk-quickstart/README.ja.md#検証の記録) と同じく、GitHub の `windows-latest` のランナーで Rust 1.100.1 を使ってビルドし、この PC で `verify.mjs --rust-exe` を使って実行した |
| WSL2 | WSL2（WSL 3.1.0.0、カーネル 6.18.64.2-microsoft-standard-WSL2）の Ubuntu 24.04.1 LTS、x64。bwrap 0.9.0、slirp4netns 1.2.1、curl 8.5.0、Node.js 24.13.1、.NET SDK 10.0.107、Rust 1.100.1。OpenSSL のヘッダーは、[L100-03](../L100-03-sdk-quickstart/README.ja.md#検証の記録) と同じく、展開した `libssl-dev` のパッケージから取った |
| CI | ラボのワークフローの実行 51652373038。`ubuntu-24.04`（イメージ 20261129.29.1、カーネル 7.0.0-1020-azure、x64、Node.js 24.22.3）と `ubuntu-24.04-arm`（イメージ 20261213.212.1、カーネル 7.0.0-1020-azure、AArch64、Node.js 24.24.0）。どちらも bwrap 0.9.0、slirp4netns 1.2.1、curl 8.5.0。`windows-latest`（イメージ `windows-2025-vs2026` 20261213.340.1、Windows Server 2025 Datacenter、ビルド 26100、Node.js 24.24.0、curl 8.21.0）。3 つとも Rust 1.100.1。`ubuntu-24.04` では検証スクリプトを 2 回実行した。AppArmor の制限があるまま `--expect-not-run` を付けて 1 回、制限を解除してからもう 1 回 |
| SDK | `@microsoft/mxc-sdk` 1.3.0、`Microsoft.Mxc.Sdk` 1.3.0、`mxc-sdk` 1.3.0 |
| 検証スクリプト | この PC：10 が成功。125 秒かかった。実行中は、ほかのプログラムが CPU を 92.5〜100% 使っていた（8 回測った中央値は 100%）。3 つのホストの実行には、38 秒、30 秒、27 秒かかった。WSL2：10 が成功。実行には 12 秒、10 秒、8 秒かかった。CI：Ubuntu の各ランナーで 10 が成功し、各実行は 4〜6 秒だった。制限を解除する前の `ubuntu-24.04` と、`windows-latest` では、`--expect-not-run` を付けて 9 が成功 |
| 書き換えたホスト | WSL2 で、TypeScript のホストを、そのままの形と、15 通りに書き換えた形で実行した。どの書き換えも、守りか対照を 1 つ壊す。MXC が既定でホストの環境変数を渡す、ホストが手順 3 で自分の環境変数を渡す、`.env` を拒否しない、プロキシがどのサイトでもプレースホルダーを差し替える、`collector.lab.test` を通す、本文でも差し替える、HTTPS を API へトンネルする、応答を掃除しない、対照の手順 2、4、8、14 のどれかがトークンを示さない、API が手順 6 を拒否する、ホストが curl 9.0 を求める、MXC がポリシーを拒否する、の 15 通りである。どの書き換えも、意図した形になっていることを確かめた。そのままのホストは成功し、書き換えたホストはどれも、意図したチェックだけが失敗するか `not run` になり、終了コードとメッセージも意図したとおりだった。最後の書き換えでは、C# と Rust のホストも TypeScript のホストと同じ行を出力した |
| 書き換えた記録 | ホストを実行せず、実際の記録を書き換えたコピーでも、検証スクリプトを確かめた。まず、15 組の記録が想定どおりに再生されることを確かめた。この PC での 2 回の実行と WSL2 での 2 回の実行、2 つの Ubuntu のランナーの記録。AppArmor の制限がある `ubuntu-24.04` と `windows-latest` の記録を、`--expect-not-run` を付けて再生したものと、付けずに再生したもの（言語ごとに、原因の名前のチェックが失敗する）。`--expect-not-run` を付けて再生した WSL2 の記録（チェックが実行されたので失敗する）。書き換えたホストのうち、curl 9.0 を求めるホストと、MXC がポリシーを拒否するホストの出力から作った記録を、`--expect-not-run` を付けて、また付けずに再生したもの。続いて、次の 28 の書き換えを試した：手順 7 で `docs.lab.test` に届いた本物のトークン（チェック 3 は成功のまま）、Linux で、空の `.env` を読んで終了コード 0 で終わる手順 5、終了コード 52 の手順 10 と、空の応答の後に終了コード 7 で終わる手順 10、TLS のエラーを表す終了コード 35 の手順 12、出力の行に出たトークン、`.env` を残さなかった実行、プロジェクトの余分なファイル、間違った終了コード、stderr への警告、失敗したチェックと実行されなかったチェック、終了コード 0 で終わる使い方の表示と、stdout に出た使い方の表示、Rust だけが出す手順 10 の別のメッセージ、2 つのホストの記録の混在。成功しなければならない 4 つ（C# だけの別の接続時間、Linux での終了コード 7 の手順 10、終了コード 7 の手順 12、英語以外の表示言語の Windows のアクセス拒否のメッセージ。最後のものは、スクリプトが比べずに、そのことを注記で伝える）。`--expect-not-run` の 6 つ（実行された手順、終了コード 0、欠けたチェックの行、成功したチェック、`windows-latest` の C# のホストの CRLF の出力での成功したチェック、間違った最後の行）。チェックを実行できないホストの 2 つ（成功したと主張するチェックと、原因と異なる理由）。どの書き換えも、意図した形になっていることを確かめた。どれも、意図したチェックだけが、意図したメッセージで失敗し、成功しなければならない 4 つは成功した |
| 検証していないこと | macOS、LXC、Arm の Windows、PSEC のない Windows 11 のビルド、英語以外の表示言語の Windows、制限の解除の代わりに AppArmor のプロファイルを使うこと、パッケージか AppContainer の ID を持つプロキシ（`allowedProxyPeer`）、TLS を終端するプロキシ、Copilot SDK のサンドボックスとその資格情報のマスキング |
