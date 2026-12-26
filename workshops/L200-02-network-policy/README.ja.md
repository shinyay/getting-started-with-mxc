# L200-02 ネットワークのポリシー

[English](README.md) | 日本語

> **レベル：** L200 · **所要時間：** 約 60 分 · **実行環境：** Windows、Linux（ステップ 9 は Linux のみ） · **言語：** TypeScript、C#、Rust · **対象：** MXC v1.3.0

## 目的

ネットワークのポリシーを、実際に動かしながら学びます。1 つのプログラムが、MXC で 21 個のステップを 6 つのパートに分けて実行します。ポリシーを何も指定しない場合、アドレスとポートのルール、ホスト名と DNS、ホストのループバック、コンテナーの中のサーバー、自分で書く許可リスト式の HTTP プロキシの 6 つです。ステップごとに結果を予想してから、出力が示す理由を確かめてください。同じリクエストでも、Windows（ProcessContainer）と Linux（Bubblewrap）で結果が違うことがよくあります。どこがなぜ違うのかも、このラボで確かめます。

## 対象者と観点

コンテナーの中で動かすコマンドにネットワークが必要な開発者と、そのポリシーを確認するセキュリティの担当者が対象です。先に [L100-03](../L100-03-sdk-quickstart/README.ja.md) を終えてください。[L200-01](../L200-01-filesystem-policy/README.ja.md) も役に立ちますが、必須ではありません。

コマンドがネットワークを使うようになると、すぐに次のような疑問が出てきます。このラボは、それに答えます。ネットワークのポリシーがないと、コマンドは何に届くのか。ルールにはアドレスしか書けないのに、ホスト名は使えるのか。許可のルールと拒否のルールが同じアドレスを指していたら、どちらが勝つのか。コマンドから PC のループバックのサーバーに届くのか。PC からコンテナーの中のサーバーに届くのか。コマンドの接続先をホスト名の一覧に限るには、どうすればよいのか。

## 前提条件

- [L100-03](../L100-03-sdk-quickstart/README.ja.md#前提条件) と同じ環境：MXC に対応したホストと、実行したい言語のツール。管理者権限は要りません。
- ホストからインターネットへの直接の接続：`1.1.1.1` のポート 443 と 80、`1.0.0.1`、`one.one.one.one`、`example.com`、`github.com` のポート 443。2 つのアドレスは Cloudflare の公開 DNS サービスのもので、HTTPS にも応答します。`one.one.one.one` は、この 2 つのアドレスに解決されます。プロキシの内側にいる場合や、ファイアウォールがこれらの接続先を遮断している場合は、成功するはずのステップが MXC と関係のない理由で失敗します。検証スクリプトは、最初にこれを確かめます。
- コンテナーの中で使う curl：Windows では、プログラムは Windows に付属する `curl.exe` を実行します。Linux では `/usr/bin` の `curl` を実行します（Ubuntu では `sudo apt install curl` で入ります）。Bubblewrap のサンドボックスに見えるのはホストのシステムのフォルダーで、ホームフォルダーや `/opt` を含むそれ以外は隠れます（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L248-L254)）。そのため、Homebrew などでほかの場所に入れた curl は見つかりません。
- C# と Rust のプログラムでは、`PATH` にある Node.js：パート 5 で、コンテナーの中で Node.js の小さなサーバーを動かすためです。TypeScript のプログラムは、自分を実行している Node.js を使います。
- Linux では、パート 2〜6 のネットワークモードに必要な `slirp4netns`、iproute2、util-linux、iptables：[05 MXC の環境の準備](../../docs/ja/05-setup.md#linux) を参照してください。

ラボのサーバーは `127.0.0.1` だけで待ち受けます。本ガイドで使った PC では、ファイアウォールの確認画面は出ませんでした。

以降のコマンドは、ラボのフォルダー（`workshops/L200-02-network-policy`）からの相対パスを使います。

## 手順

### 1. プログラムを読む

3 つのプログラムは [`node/network-policy.ts`](node/network-policy.ts)、[`dotnet/Program.cs`](dotnet/Program.cs)、[`rust/src/main.rs`](rust/src/main.rs) です。どれも、このホストに MXC が対応しているかを確かめ、ホストのループバック（`127.0.0.1`）で 2 つのサーバーを起動してから、21 個のステップを実行します。L200-01 と同じく、各ステップは、番号、題名、状態を表示し、続けてコマンドの出力を字下げして表示します。状態は `exit <code>` です。MXC がリクエストを受け付けなかった場合は `MXC error <code>`、実行しなかった場合は `skipped (<reason>)` になります。

ほとんどのステップは、コンテナーの中で次のように curl を実行します。

```text
curl -sS --connect-timeout 3 --max-time 15 -o <discard> -w "HTTP %{http_code}\n" <url>
```

curl は、応答を受け取ると `HTTP` とステータスコードを表示します。受け取れなかったときはエラーを表示し、理由を表す終了コードで終わります。ホスト名を解決できなかったときは 6、接続に失敗したときは 7、タイムアウトしたときは 28、データの受信に失敗したときは 56 です（[libcurl のエラー](https://curl.se/libcurl/c/libcurl-errors.html)）。実行のたびに同じ出力になるように、プログラムは、応答がないときに curl が表示する `HTTP 000` の行を省き、時間の代わりに `<n>`、ポート番号の代わりに `<host-port>` などのプレースホルダーを表示します。

ホストで動く 2 つのサーバーは次のとおりです。

- `hello from the host` と応答する Web サーバー。パート 4 で、コンテナーからの接続を試みます。
- パート 6 で使う HTTP プロキシ。許可リストにある接続先への `CONNECT` リクエスト（HTTPS がプロキシを通るときの方法）をトンネルでつなぎ、それ以外にはすべて 403 を返します。

パート 2 と 3 のルールは、TypeScript では次のとおりです。

```typescript
const cloudflare = (...addresses: string[]) => addresses.map((address) => ({ cidr: `${address}/32` }));
const https = [{ protocol: 'tcp' as const, port: 443 }];
const oneAddress: NetworkPolicy = { egress: { default: 'deny', allow: [{ to: cloudflare('1.1.1.1'), ports: https }] } };
const twoAddresses: NetworkPolicy = { egress: { default: 'deny', allow: [{ to: cloudflare('1.1.1.1', '1.0.0.1'), ports: https }] } };
const denyOne: NetworkPolicy = { egress: { ...twoAddresses.egress, deny: [{ to: cloudflare('1.0.0.1') }] } };
```

各ステップは、次の関数でリクエストを作ります。渡すポリシーは上のどれかか別のもので、何も渡さないステップもあります。

```typescript
function request(command: string, network?: NetworkPolicy, changes: Partial<ContainerRequest> = {}): ContainerRequest {
  return { command, containment: { type: 'process' }, network, timeoutMs: 30_000, ...changes };
}
```

SDK での名前は次のとおりです。

| 内容 | TypeScript（`@microsoft/mxc-sdk/v1`） | C#（`Microsoft.Mxc.Sdk.V1`） | Rust（`mxc_sdk::v1::policy`） |
|---|---|---|---|
| ポリシー | `network: { egress, ingress, runtimeConfig }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L121-L128)） | `new NetworkPolicy { Egress, Ingress, RuntimeConfig }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L875-L889)） | `NetworkPolicy { egress, ingress, runtime_config }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L469-L480)） |
| 外向き | `egress: { default, allow, deny }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L518-L528)） | `new NetworkEgressPolicy { Default, Allow, Deny }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L829-L843)） | `NetworkEgressPolicy { default, allow, deny }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L428-L439)） |
| ルール | `{ to: [{ cidr }], ports: [{ protocol, port }] }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L543-L577)） | `new NetworkRulePolicy { To, Ports }`。宛先は `new NetworkPeerPolicy("1.1.1.1/32")`、ポートは `new NetworkPortPolicy { Protocol = NetworkProtocol.Tcp, Port = 443 }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L860-L935)） | `NetworkRulePolicy { to, ports }`。宛先は `NetworkPeerPolicy::new("1.1.1.1/32")`、ポートは `NetworkPortPolicy { protocol, port, end_port }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L453-L519)） |
| 内向きとホストのループバック | `ingress: { default, hostLoopback }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L531-L540)） | `new NetworkIngressPolicy { Default, HostLoopback }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L845-L858)） | `NetworkIngressPolicy { default, host_loopback }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L441-L451)） |
| プロキシ | `runtimeConfig: { networkProxy }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L773-L781)） | `new NetworkRuntimeConfig { NetworkProxy }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L937-L948)） | `NetworkRuntimeConfig { network_proxy }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L521-L529)） |
| 動作 | `'allow'`、`'deny'` | `NetworkAction.Allow`、`NetworkAction.Deny`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L816-L827)） | `NetworkAction::Allow`、`NetworkAction::Deny`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L415-L426)） |

Rust では、これらの型のフィールドが `Option` なので、プログラムは値をそれぞれ `Some(...)` で包みます。

### 2. プログラムを実行する

L200-01 と同じく、ラボのフォルダーでターミナルを開き、使う言語のプログラムを実行します。コマンドは PowerShell でも bash でも同じです。

TypeScript：

```bash
cd node
npm ci
node network-policy.ts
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

Linux では、Windows より実行に時間がかかります。遮断された接続では、curl が接続のタイムアウト（3 秒）まで待つためです。

### 3. 出力を読む

Windows では次のようになります。

```text
MXC is supported on this host.

Part 1. No network policy
1. Fetch https://example.com: exit 6
   curl: (6) Could not resolve host: example.com
2. Fetch https://1.1.1.1: exit 7
   curl: (7) Failed to connect to 1.1.1.1:443 after <n> ms: Could not connect to server

Part 2. Allow an address and a port
3. Fetch https://1.1.1.1 with 1.1.1.1 port 443 allowed: exit 0
   HTTP 301
4. Fetch http://1.1.1.1, port 80: exit 7
   curl: (7) Failed to connect to 1.1.1.1:80 after <n> ms: Could not connect to server
5. Fetch https://1.0.0.1, another address: exit 7
   curl: (7) Failed to connect to 1.0.0.1:443 after <n> ms: Could not connect to server
6. Fetch https://1.0.0.1 with both addresses allowed: exit 0
   HTTP 301
7. Fetch https://1.0.0.1 when a deny rule also names it: exit 7
   curl: (7) Failed to connect to 1.0.0.1:443 after <n> ms: Could not connect to server

Part 3. Host names and DNS
8. Fetch https://one.one.one.one with both addresses allowed: exit 0
   HTTP 200
9. Fetch it again with DNS to the resolver allowed: skipped (Linux only)

Part 4. The host's loopback
10. Fetch http://127.0.0.1:<host-port>/ with no network policy: exit 7
   curl: (7) Failed to connect to 127.0.0.1:<host-port> after <n> ms: Could not connect to server
11. Fetch http://127.0.0.1:<host-port>/ with outbound traffic allowed: exit 7
   curl: (7) Failed to connect to 127.0.0.1:<host-port> after <n> ms: Could not connect to server
12. Fetch http://127.0.0.1:<host-port>/ with host loopback allowed: exit 0
   hello from the host

Part 5. A server inside the container
13. Run a server in the container with host loopback denied: exit 3
   listening on 127.0.0.1:<server-port>
   no client came
   host: could not connect
14. Run it with host loopback allowed: exit 0
   listening on 127.0.0.1:<server-port>
   served a request
   host: got "hello from the container"
15. Run it with inbound traffic allowed: exit 3
   listening on 127.0.0.1:<server-port>
   no client came
   host: could not connect

Part 6. Your own allowlisting proxy
16. Fetch https://example.com through the proxy: exit 0
   HTTP 200
   proxy: CONNECT example.com:443 allowed
17. Fetch https://github.com through the proxy: exit 7
   curl: (7) CONNECT tunnel failed, response 403
   proxy: CONNECT github.com:443 denied
18. Fetch https://1.1.1.1 without the proxy: exit 7
   curl: (7) Failed to connect to 1.1.1.1:443 after <n> ms: Could not connect to server
   proxy: no requests
19. Print the proxy variables in the container: exit 0
   HTTPS_PROXY=http://127.0.0.1:<proxy-port>
   HTTP_PROXY=http://127.0.0.1:<proxy-port>
20. Use the Linux proxy policy instead: MXC error malformed_request
   Configuration parse error: ProcessContainer runtimeConfig.networkProxy requires network.ingress.default='allow'
21. Add a direct allow rule to the proxy policy: MXC error malformed_request
   Configuration parse error: runtimeConfig.networkProxy requires network.egress.default='deny' with no direct allow or deny rules
```

<details>
<summary>Linux では</summary>

```text
MXC is supported on this host.

Part 1. No network policy
1. Fetch https://example.com: exit 6
   curl: (6) Could not resolve host: example.com
2. Fetch https://1.1.1.1: exit 7
   curl: (7) Failed to connect to 1.1.1.1 port 443 after <n> ms: Couldn't connect to server

Part 2. Allow an address and a port
3. Fetch https://1.1.1.1 with 1.1.1.1 port 443 allowed: exit 0
   HTTP 301
4. Fetch http://1.1.1.1, port 80: exit 28
   curl: (28) Failed to connect to 1.1.1.1 port 80 after <n> ms: Timeout was reached
5. Fetch https://1.0.0.1, another address: exit 28
   curl: (28) Failed to connect to 1.0.0.1 port 443 after <n> ms: Timeout was reached
6. Fetch https://1.0.0.1 with both addresses allowed: exit 0
   HTTP 301
7. Fetch https://1.0.0.1 when a deny rule also names it: exit 28
   curl: (28) Failed to connect to 1.0.0.1 port 443 after <n> ms: Timeout was reached

Part 3. Host names and DNS
8. Fetch https://one.one.one.one with both addresses allowed: exit 6
   curl: (6) Could not resolve host: one.one.one.one
9. Fetch it again with DNS to the resolver allowed: exit 0
   HTTP 200
   DNS rule: 172.28.80.1/32, port 53

Part 4. The host's loopback
10. Fetch http://127.0.0.1:<host-port>/ with no network policy: exit 7
   curl: (7) Failed to connect to 127.0.0.1 port <host-port> after <n> ms: Couldn't connect to server
11. Fetch http://10.0.2.2:<host-port>/ with outbound traffic allowed: exit 28
   curl: (28) Failed to connect to 10.0.2.2 port <host-port> after <n> ms: Timeout was reached
12. Fetch http://127.0.0.1:<host-port>/ with host loopback allowed: MXC error backend_error
   Bubblewrap: network.ingress.hostLoopback='allow' is not supported.

Part 5. A server inside the container
13. Run a server in the container with host loopback denied: exit 3
   listening on 127.0.0.1:<server-port>
   no client came
   host: could not connect
14. Run it with host loopback allowed: MXC error backend_error
   Bubblewrap: network.ingress.hostLoopback='allow' is not supported.
   host: could not connect
15. Run it with inbound traffic allowed: MXC error backend_error
   Bubblewrap: network.ingress.default='allow' is not supported.
   host: could not connect

Part 6. Your own allowlisting proxy
16. Fetch https://example.com through the proxy: exit 0
   HTTP 200
   proxy: CONNECT example.com:443 allowed
17. Fetch https://github.com through the proxy: exit 56
   curl: (56) CONNECT tunnel failed, response 403
   proxy: CONNECT github.com:443 denied
18. Fetch https://1.1.1.1 without the proxy: exit 28
   curl: (28) Failed to connect to 1.1.1.1 port 443 after <n> ms: Timeout was reached
   proxy: no requests
19. Print the proxy variables in the container: exit 0
   ALL_PROXY=http://10.0.2.2:<proxy-port>/
   FTP_PROXY=http://10.0.2.2:<proxy-port>/
   HTTPS_PROXY=http://10.0.2.2:<proxy-port>/
   HTTP_PROXY=http://10.0.2.2:<proxy-port>/
   all_proxy=http://10.0.2.2:<proxy-port>/
   ftp_proxy=http://10.0.2.2:<proxy-port>/
   http_proxy=http://10.0.2.2:<proxy-port>/
   https_proxy=http://10.0.2.2:<proxy-port>/
20. Use the Windows proxy policy instead: MXC error backend_error
   Bubblewrap: network.ingress.default='allow' is not supported.
21. Add a direct allow rule to the proxy policy: MXC error malformed_request
   Configuration parse error: runtimeConfig.networkProxy requires network.egress.default='deny' with no direct allow or deny rules
```

</details>

ステップ 9 は `/etc/resolv.conf` にあるリゾルバーのアドレスを表示するので、表示されるアドレスは環境によって異なります。同じホストでは、3 つの言語が同じ文字列を表示します。ただし Rust の SDK は、`malformed_request` のメッセージの前に `failed to build request:` を付けます。Windows ではステップ 20 と 21、Linux ではステップ 21 です。以下では、パートごとに説明します。

#### パート 1. ネットワークのポリシーなし

ステップ 1 と 2 は、`network` のセクションのないリクエストを送ります。どちらの OS でも、ホスト名は解決できず（終了コード 6）、アドレスへの接続も失敗します（終了コード 7）。

ポリシーを省くと、最も厳しいポリシーになります。外向きの通信、内向きの通信、ホストのループバックが、どれも既定で `deny` になるためです（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L69-L72)）。

- **Windows。** コンテナーには、ネットワークのケーパビリティがまったく与えられません。ProcessContainer のガイドはこれを Model 3 と呼び、`network` のブロックを省いた場合、空にした場合、明示的に拒否を書いた場合は同じだとしています（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L237-L263)）。
- **Linux。** Bubblewrap は `--unshare-net` を使い、ループバックのインターフェースだけを持つ専用のネットワーク名前空間でコマンドを実行します。root も slirp4netns も要りません（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L592-L596)、[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L855-L857)）。中のインターフェースの一覧は、[アーキテクチャ 07](../../docs/ja/architecture/07-linux-backends.md#ネットワークモードの中身) にあります。

#### パート 2. アドレスとポートを許可する

| ステップ | ポリシー | 接続先 | 結果 |
|---|---|---|---|
| 3 | `1.1.1.1` への TCP 443 を許可 | `https://1.1.1.1` | 許可：`HTTP 301` |
| 4 | 同じ | `http://1.1.1.1`、ポート 80 | 遮断 |
| 5 | 同じ | `https://1.0.0.1` | 遮断 |
| 6 | `1.1.1.1` と `1.0.0.1` への TCP 443 を許可 | `https://1.0.0.1` | 許可：`HTTP 301` |
| 7 | 同じものに加えて `1.0.0.1` を拒否 | `https://1.0.0.1` | 遮断 |

- **ルールは接続先を指定し、拒否が勝つ。** ルールは、CIDR ブロックの一覧である `to` と、省略できる `ports` を持ちます。`ports` の各要素は、プロトコルとポートです。`ports` のないルールは、すべてのポートとプロトコルに適用されます。拒否は許可より優先し、ルールは「ホスト名のフィルタリングではなく、直接のネットワークポリシー」です（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L91-L98)）。そのため、`ports` のないステップ 7 の拒否ルールは、`1.0.0.1` をすべてのポートで遮断し、ポート 443 を許可するルールはもう効きません。
- **遮断された接続の失敗のしかたは、OS によって違う。** Windows では、curl はすぐに終了コード 7 で失敗します。ルールを強制するのは、コンテナーごとの WFP のフィルターです（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L26-L28)）。Linux では、パケットが破棄されるので、curl は接続のタイムアウト（3 秒）まで待ってから、終了コード 28 で終わります。ルールが 1 つでもあると、拒否のルールであっても、リクエストはファイアウォールで強制するモードになります。このモードは、サンドボックス専用のネットワーク名前空間の中で slirp4netns と iptables のチェーンを使い、root は要りません（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L607-L612)、[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L837-L843)）。ステップ 1 と 2 にはルールがなかったので、Linux でもすぐに失敗しました。

#### パート 3. ホスト名と DNS

ステップ 8 は、`one.one.one.one` の 2 つのアドレスへの TCP 443 を許可し、名前で接続します。DNS サーバーを指定するルールはありません。

- **Linux：名前は解決できない（終了コード 6）。** サンドボックスは自分で名前を解決するので、その DNS の問い合わせは、ルールが許可していないほかのパケットと同じように破棄されます。ステップ 9 は、`/etc/resolv.conf` にあるリゾルバーへのポート 53 のルールを加えます。すると名前が解決できます。systemd-resolved の `127.0.0.53` のように、ホストのネームサーバーがすべてループバックアドレスのときは、MXC は代わりに slirp の DNS フォワーダー（`10.0.2.3`）をサンドボックスに使わせます。このときのルールには、`10.0.2.3/32`、ポート 53、プロトコル `any` を指定する必要があり、許可するルールがなければ、MXC は起動時に警告を出します（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L628-L640)、[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L669-L676)）。プログラムは、どちらの場合にも対応しています。ガイドは、フォワーダーが設計上ホストのリゾルバーに届くことも警告しています。「名前解決は、アドレスでフィルタリングされたサンドボックスが届く、唯一のホストのループバックのサービスである」（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L678-L681)）。
- **Windows：DNS のルールがなくても名前が解決できる（終了コード 0）。** ProcessContainer が名前をどう解決するかは、v1.3.0 の文書には書かれていません。ProcessContainer のガイドにあるのは、DNS 名で指定する永続的なルールは対象外だということだけです（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L266-L279)）。2026-12-23 に、本ガイドで使った PC で確かめた結果は次のとおりです。
  - ネットワークのポリシーがないと、名前は解決できなかった（ステップ 1）。
  - 2 つのアドレスへの TCP 443 だけを許可するルールでは、`one.one.one.one` が解決できた（ステップ 8）。`www.debian.org` も解決できた。この名前は、実行の前にも後にも、ホストの `Get-DnsClientCache` の一覧になかった。
  - DNS サーバーに自分で問い合わせを送る `nslookup` は、同じルールのもとでタイムアウトした。
  - パート 6 のプロキシのモードでも、`example.com` と `www.debian.org` を解決できた。curl の `--noproxy` でプロキシを通さないリクエストは、名前の解決ではなく、接続の段階で失敗した（終了コード 7）。

  解釈：Windows では、何らかのネットワークアクセスを持つコンテナーの中のコマンドは、任意の名前を解決させることができ、外向きのルールはその名前解決をフィルタリングしません。名前解決の問い合わせはデータを外に持ち出す手段になり得るので、Windows のポリシーを確認するときは、DNS が開いているものとして扱ってください。

#### パート 4. ホストのループバック

| ステップ | ポリシー | Windows | Linux |
|---|---|---|---|
| 10 | なし | 遮断：終了コード 7 | 遮断：終了コード 7。`127.0.0.1` はサンドボックス自身のループバックのため |
| 11 | すべての外向きの通信を許可：`egress.default: "allow"` | 遮断：終了コード 7 | `10.0.2.2` で遮断：終了コード 28 |
| 12 | `ingress.hostLoopback: "allow"` | 許可：`hello from the host` | MXC が拒否：`backend_error` |

- **ホストのループバックは独立した設定。** ホストのループバックは `ingress.default` とは別に既定で `deny` になり、「ホストのループバックへのアクセスは明示的に要求しなければならない」とされています（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L158-L160)）。すべての外向きの通信を許可しても、ホストのループバックは閉じたままです（ステップ 11）。
- **Windows。** `hostLoopback: "allow"` にすると、コンテナーからホストの Web サーバーに接続できます（ステップ 12）。この設定は両方向を要求しますが、どの方向が使えるかは Windows のビルドによって異なります（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L119)）。ビルド 26100.9278 と 26200.9278 では、整合性レベルが中（通常のプログラムのレベル）のホストのリスナーに接続できます。ビルド 26100.9550 と 26200.9550 では、コンテナーの中のサーバーにも対応します（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L13-L18)）。この対応はプローブの `baseContainerSupportsIngressHostLoopbackAllow` でわかり（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L622)）、本ガイドで使った PC では `true` でした。読み方は [L200-05](../L200-05-pre-run-checks/README.ja.md) で扱います。
- **Linux。** サンドボックスの中では、`127.0.0.1` はサンドボックス自身のループバックで、ホストは slirp のゲートウェイ（`10.0.2.2`）にあります。ステップ 11 はこのアドレスを使います。MXC は、`egress.default: "allow"` であっても、すべてのルールより先に `10.0.2.2` への通信を破棄します（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L727-L730)、[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L875-L880)）。`hostLoopback: "allow"` は拒否します。slirp4netns は内向きの半分を転送できず、外向きの半分だけを許すと「双方向のフィールドの半分だけを、そのフィールドの名前で受け入れる」ことになるからです（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L859-L869)）。

#### パート 5. コンテナーの中のサーバー

ステップ 13〜15 は、コンテナーの中で Node.js の小さなサーバーを動かします。サーバーはコンテナーの中の `127.0.0.1` で待ち受け、1 つのリクエストに応答します。5 秒以内にリクエストが来なければ、終了コード 3 で終わります。その間、ホストのプログラムは、コンテナーが終わるまで 0.25 秒ごとに、自分の `127.0.0.1` の同じポートへの接続を試みます。

| ステップ | ポリシー | Windows | Linux |
|---|---|---|---|
| 13 | ホストのループバックを拒否 | ホストは接続できなかった | 同じ |
| 14 | `ingress.hostLoopback: "allow"` | ホストが接続できた：`hello from the container` | MXC が拒否：`backend_error` |
| 15 | `ingress.default: "allow"`、ホストのループバックは拒否 | ホストは接続できなかった | MXC が拒否：`backend_error` |

- **サーバーは、どのポリシーでも待ち受けられる。** サンドボックス自身のループバックでは待ち受けができ、それは「ホストからの内向きの経路を開くものではない」とされています（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L741-L742)）。Windows で、コンテナーの中でループバックのサーバーを動かすには、ビルド 26100.9550、26200.9550 以降が必要です（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L13-L18)）。
- **Windows：ホストを入れるのは `hostLoopback` だけ**（ステップ 14）。`ingress.default: "allow"` は、AppContainer のケーパビリティ `privateNetworkClientServer` を与え、プライベートネットワークとの双方向の通信を許します。ホストのループバックは、これとは別の制御です（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L37-L41)）。ステップ 15 は、前者が後者を開かないことを示しています。ほかのマシンからの接続は、このラボでは試していません。ループバック以外のアドレスで待ち受けるサーバーには、Windows ファイアウォールが許可を求めるためです。
- **Linux：内向きの通信は許されない。** Bubblewrap は、サンドボックスを起動する前に、どちらの `allow` の設定も拒否します（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L737-L739)）。

Windows では、コンテナーの中の Node.js は `ui.disable: false` のときだけ動きます。理由は [L200-03](../L200-03-ui-policy/README.ja.md) で説明します。どちらの OS でも、リクエストは Node.js の実行ファイルのフォルダーへの読み取り専用のアクセスも許可します。

#### パート 6. 自作の許可リスト式プロキシ

ルールに書けるのは、数値のアドレスだけです。ProcessContainer には DNS 名のルールがなく、Bubblewrap はルールの中の DNS 名を拒否します（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L266-L279)、[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L614-L618)）。コマンドの接続先をホスト名で限るには、コマンドの前に HTTP プロキシを置きます。リクエストの `runtimeConfig.networkProxy` に、ホストのループバックにあるプロキシを指定すると、MXC は直接の接続を遮断し、プロキシの場所をコマンドに伝えます。接続先のフィルタリングは、プロキシが担います（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L151-L156)、[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L100-L114)）。

プロキシは、ホストのプログラムの一部です。TypeScript での中心部分は次のとおりです。

```typescript
const allowList = new Set(['example.com:443']);
proxy.on('connect', (incoming: http.IncomingMessage, client: net.Socket, head: Buffer) => {
  const target = incoming.url ?? '';
  if (!allowList.has(target)) {
    proxyLog.push(`proxy: CONNECT ${target} denied`);
    client.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n');
    return;
  }
  proxyLog.push(`proxy: CONNECT ${target} allowed`);
  // Connect to the destination, then copy bytes in both directions.
});
```

プロキシのためのポリシーは、OS によって異なります。

```typescript
const proxyPolicy = (forWindows: boolean): NetworkPolicy => ({
  egress: { default: 'deny' },
  ingress: forWindows ? { default: 'allow', hostLoopback: 'allow' } : { default: 'deny', hostLoopback: 'deny' },
  runtimeConfig: { networkProxy: proxyUrl },
});
```

| ステップ | 示すこと | Windows | Linux |
|---|---|---|---|
| 16 | プロキシを通した `https://example.com` | `HTTP 200`。プロキシが許可した | 同じ |
| 17 | プロキシを通した `https://github.com` | プロキシが 403 を返した。終了コード 7 | 同じ。ただし終了コードは 56 |
| 18 | curl の `--noproxy` でプロキシを通さない `https://1.1.1.1` | 遮断：終了コード 7。プロキシには何も届かなかった | 遮断：3 秒の接続タイムアウトの後、終了コード 28。プロキシには何も届かなかった |
| 19 | コンテナーの中のプロキシの変数 | `HTTP_PROXY` と `HTTPS_PROXY` | 大文字と小文字の 8 個の変数 |
| 20 | もう一方の OS のプロキシのポリシー | `MXC error malformed_request` | `MXC error backend_error` |
| 21 | 直接の許可ルールを加えたプロキシ | `MXC error malformed_request` | 同じ |

- **OS ごとに、別のプロキシのポリシーが必要。**
  - Windows では、プロキシに `ingress.default: "allow"` が必要です。このラボのプロキシのように、パッケージや AppContainer の ID を持たないプロキシには、`hostLoopback: "allow"` も必要です。このとき WFP は、コンテナーからプロキシのアドレスとポートへの接続だけを許します（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L82-L94)、[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L190-L192)）。本ガイドで使った PC では、プロキシのモードで、ループバックの別のポートにあるホストの Web サーバーへの接続は、終了コード 7 で失敗しました。ガイドはこの構成を「最も強制力の弱い展開の選択肢」と呼び、「主に開発とデバッグのためのもの」としています。どのプロセスがエンドポイントを持っているかを Windows が確かめられず、ホストのループバックが両方向に開くためです（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L157-L182)、[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L163-L168)）。ID を持つプロキシの場合は、`processContainer.network.allowedProxyPeer` にプロキシのパッケージファミリーか AppContainer のプロファイルを指定し、`hostLoopback: "deny"` のままにします。最も強く強制できるのは、パッケージ化した AppContainer のプロキシです（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L96-L113)、[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L214-L225)）。このラボでは、この構成は試していません。
  - Linux では、Bubblewrap はどちらの `allow` の設定も拒否し（ステップ 20）、`hostLoopback` の値にかかわらず、ゲートウェイ `10.0.2.2` のプロキシのアドレスとポートだけを開けます（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L882-L891)）。
  - そのため、両方の OS で使える 1 つのプロキシのポリシーはなく、プログラムは OS に応じてポリシーを選びます。Windows は Linux のポリシーをリクエストの解析の時点で拒否し（`malformed_request`）、Linux ではバックエンドが Windows のポリシーを拒否します（`backend_error`）。
- **決めるのはプロキシ**（ステップ 16 と 17）。403 を返すのは自分のプロキシで、curl はそれを `CONNECT tunnel failed, response 403` と報告します。終了コードは curl のバージョンによって異なり、Windows の curl 8.21.0 では 7、Linux の curl 8.5.0 では 56 でした。
- **直接の接続は遮断される**（ステップ 18）。`--noproxy 1.1.1.1` を付けると、curl は直接接続します。接続先はアドレスなので、名前の解決は要りません。Windows では、接続はすぐに失敗します（終了コード 7）。Linux では、MXC がサンドボックスのネットワーク名前空間に「既定で DROP する `MXC_EGRESS` チェーン」を設定し、「ループバックとプロキシのエンドポイントだけを許可」します（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L994-L996)）。そのためパケットは破棄され、curl は 3 秒の接続タイムアウトの後にあきらめます（終了コード 28）。ホスト名なら、Linux ではもっと手前で失敗します。「プロキシだけのチェーンはポート 53 を開けず、プロキシがワークロードの代わりに名前を解決する」からです（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L664-L665)）。どちらの OS でも、プロキシには何も届きませんでした。
- **MXC はプロキシの場所をプログラムに伝える**（ステップ 19）。使うのは、curl のような協調的なツールが読む環境変数です。
  - Windows では、MXC は大文字と小文字を区別せずに `HTTP_PROXY`、`HTTPS_PROXY`、`NO_PROXY`、`ALL_PROXY` を取り除いてから、`HTTP_PROXY` と `HTTPS_PROXY` を設定します（[environment.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/environment.rs#L15)、[environment.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/environment.rs#L132-L141)）。ProcessContainer のガイドには小文字版も設定すると書かれていますが（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L29-L31)）、v1.3.0 では設定されません。それでも本ガイドで使った PC では、小文字の名前で探しても値が見つかりました。Windows の環境変数は、大文字と小文字を区別しないためです（[Node.js](https://nodejs.org/api/process.html#processenv)）。プロキシのモードのコンテナーでは、環境にある名前は大文字だけでしたが、`cmd.exe` の `%http_proxy%` も Node.js の `process.env.http_proxy` も、プロキシの URL を返しました。curl.exe は、平文の HTTP のプロキシを小文字の `http_proxy` からしか読みません（[curl](https://curl.se/docs/manpage.html#ENVIRONMENT)）。その curl.exe も `Uses proxy env variable http_proxy` と表示し、リクエストをプロキシに送りました。WinHTTP を使うプログラムのために、MXC はコンテナーの WinHTTP のプロキシも設定します（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L186-L188)）。
  - Linux では、MXC は `HTTP_PROXY`、`HTTPS_PROXY`、`ALL_PROXY`、`FTP_PROXY` を大文字と小文字の両方で設定し、どれも `10.0.2.2` を指します。呼び出し側がこれらの名前と `NO_PROXY` に設定した値は取り除き、`NO_PROXY` は決して設定しません。「除外した接続先が、設定したプロキシのポリシーを迂回してしまう」からです（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1026-L1031)）。
- **MXC は直接のルールを持つプロキシを拒否する**（ステップ 21）。ルールとプロキシは「異なる接続のモデルを選ぶもので、組み合わせられない」とされています（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L151-L152)）。Rust の SDK は、このような解析エラーのメッセージの前に `failed to build request:` を付けます（[mod.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/policy/exact/mod.rs#L85-L87)）。
- **プロキシの設定は協調的なもの。** 「協調的なプロキシの設定だけでは、任意の直接のソケットが遮断される保証にはならない」とされています（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L108-L110)）。このラボでは、どちらのバックエンドも、ステップ 18 の `1.1.1.1` への直接の接続を遮断しました。それ以外は、自分のプロキシが決めます。このプロキシは、一覧にある `host:port` の組と完全に一致する `CONNECT` リクエストだけをトンネルでつなぎ、平文の HTTP を含め、それ以外にはすべて 403 を返します。

### 4. ポリシーを変えてもう一度実行する

プロキシの許可リストに `github.com:443` を加えます。TypeScript では次のようにします。

```typescript
const allowList = new Set(['example.com:443', 'github.com:443']);
```

C# では `var allowList = new HashSet<string> { "example.com:443", "github.com:443" };`、Rust では `const ALLOW_LIST: [&str; 2] = ["example.com:443", "github.com:443"];` と書きます。

もう一度プログラムを実行すると、Windows でも Linux でも、ステップ 17 が成功します。

```text
17. Fetch https://github.com through the proxy: exit 0
   HTTP 200
   proxy: CONNECT github.com:443 allowed
```

MXC が強制するポリシーは変わっていません。変わったのは、自分のプログラムの一覧です。プロキシを使うと、コマンドがどこに接続できるかをホストアプリが決めます。先に進む前に、変更を元に戻してください。

## 期待する出力

| ステップ | Windows | Linux |
|---|---|---|
| 1 | 終了コード 6。`Could not resolve host: example.com` | 同じ |
| 2 | 終了コード 7。`Failed to connect to 1.1.1.1:443` | 終了コード 7。`Failed to connect to 1.1.1.1 port 443` |
| 3 | 終了コード 0。`HTTP 301` | 同じ |
| 4 | 終了コード 7 | 終了コード 28。`Timeout was reached` |
| 5 | 終了コード 7 | 終了コード 28。`Timeout was reached` |
| 6 | 終了コード 0。`HTTP 301` | 同じ |
| 7 | 終了コード 7 | 終了コード 28。`Timeout was reached` |
| 8 | 終了コード 0。`HTTP 200` | 終了コード 6。`Could not resolve host: one.one.one.one` |
| 9 | 実行しない（Linux のみ） | 終了コード 0。`HTTP 200` と DNS のルール |
| 10 | 終了コード 7 | 同じ |
| 11 | 終了コード 7 | 終了コード 28。接続先は `10.0.2.2` |
| 12 | 終了コード 0。`hello from the host` | `MXC error backend_error`。`hostLoopback='allow' is not supported` |
| 13 | 終了コード 3。`host: could not connect` | 同じ |
| 14 | 終了コード 0。`host: got "hello from the container"` | `MXC error backend_error`。`host: could not connect` |
| 15 | 終了コード 3。`host: could not connect` | `MXC error backend_error`。`host: could not connect` |
| 16 | 終了コード 0。`HTTP 200`、`proxy: CONNECT example.com:443 allowed` | 同じ |
| 17 | 終了コード 7。`CONNECT tunnel failed, response 403`、`proxy: CONNECT github.com:443 denied` | 終了コード 56。表示される行は同じ |
| 18 | 終了コード 7。`Failed to connect to 1.1.1.1:443`、`proxy: no requests` | 終了コード 28。`Failed to connect to 1.1.1.1 port 443`、`Timeout was reached`、`proxy: no requests` |
| 19 | 終了コード 0。`HTTPS_PROXY`、`HTTP_PROXY` | 終了コード 0。8 個の変数 |
| 20 | `MXC error malformed_request` | `MXC error backend_error` |
| 21 | `MXC error malformed_request` | 同じ |

## チェックポイント

- 許可：ステップ 3 と 6、それにプロキシを通るステップ 16 が、HTTP の応答を受け取る。Windows ではステップ 8、12、14 も、Linux ではステップ 9 も成功する。
- 正しい理由で遮断：ステップ 1、2、4、5、7、10 が、curl の名前解決か接続のエラーで失敗する。Linux では、ルールのあるリクエストはパケットの破棄で遮断されるので、curl はタイムアウトして終了コード 28 で終わる。ステップ 7 は、拒否が許可より優先することを示す。
- ホストのループバックは明示的に要求する必要がある：すべての外向きの通信を許可しても、ステップ 11 は失敗する。Windows では、どちらの方向も `hostLoopback: "allow"` だけが開き（ステップ 12 と 14）、`ingress.default: "allow"` では開かない（ステップ 15）。Linux では、MXC はコマンドの開始前にどちらも拒否する。
- 決めるのはプロキシ：`example.com` は通り、`github.com` はプロキシの 403 を受け取り、直接の接続はプロキシに届かずに失敗する（ステップ 16〜18）。
- MXC はプロキシの変数を設定し、`NO_PROXY` は設定しない（ステップ 19）。
- MXC は、もう一方の OS のプロキシのポリシーと、直接のルールを持つプロキシを拒否する（ステップ 20 と 21）。
- 同じ結果：同じホストでは、Rust の SDK が付ける接頭辞を除き、TypeScript、C#、Rust が同じ出力をする。

### 自動で確かめる

[`verify.mjs`](verify.mjs) は、ホストからラボの接続先に直接届くことを確かめてから、それぞれの言語のプログラムをビルドして実行し、すべてのパートを、失敗の理由も含めて確かめます。

```bash
node verify.mjs
```

| オプション | 内容 |
|---|---|
| `--lang node,dotnet,rust` | 実行する言語。既定では 3 つすべてです。ツールがない言語は、理由を表示して飛ばします |
| `--rust-exe <path>` | `cargo` でビルドする代わりに、ビルド済みの Rust のプログラムを実行します |

最初の確認には意味があります。遮断された接続がポリシーの働きを示すのは、同じ接続がホストからなら成功する場合だけです。パート 5 で 3 つの言語が同じ Node.js を使うように、C# と Rust のプログラムは、スクリプトを実行している Node.js のフォルダーを `PATH` の先頭に置いて実行します。

本ガイドで使った PC での出力です。

```text
L200-02 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  The host reaches the lab's destinations directly — 1.1.1.1:443, 1.1.1.1:80, 1.0.0.1:443, one.one.one.one:443, example.com:443, github.com:443
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: the program runs, and MXC supports this host — exit 0, 21 steps
PASS  TypeScript: part 1: with no network policy, nothing gets out — example.com: exit 6 (no name resolution); 1.1.1.1: exit 7
PASS  TypeScript: part 2: an allow rule opens one address and port, and a deny rule wins — allowed 3, 6 (HTTP 301); blocked 4, 5, 7 with exit 7 (refused at once)
PASS  TypeScript: part 3: host names resolve once any allow rule exists — one.one.one.one: exit 0, HTTP 200; step 9 is for Linux
PASS  TypeScript: part 4: the host's loopback — blocked with no policy (exit 7) and with outbound traffic allowed (exit 7); hostLoopback allow: hello from the host
PASS  TypeScript: part 5: a server inside the container — the host reaches it only with hostLoopback allow; ingress.default allow does not open loopback
PASS  TypeScript: part 6: the proxy tunnels only what it allows — example.com allowed; github.com denied by the proxy (exit 7); a direct connection fails (exit 7)
PASS  TypeScript: part 6: MXC tells programs where the proxy is — HTTPS_PROXY, HTTP_PROXY; no NO_PROXY
PASS  TypeScript: part 6: proxy policies that MXC refuses — the Linux proxy policy: MXC error malformed_request; a proxy with a direct rule: MXC error malformed_request
PASS  C#: install or build the program — dotnet.exe
PASS  C#: the program runs, and MXC supports this host — exit 0, 21 steps
PASS  C#: part 1: with no network policy, nothing gets out — example.com: exit 6 (no name resolution); 1.1.1.1: exit 7
PASS  C#: part 2: an allow rule opens one address and port, and a deny rule wins — allowed 3, 6 (HTTP 301); blocked 4, 5, 7 with exit 7 (refused at once)
PASS  C#: part 3: host names resolve once any allow rule exists — one.one.one.one: exit 0, HTTP 200; step 9 is for Linux
PASS  C#: part 4: the host's loopback — blocked with no policy (exit 7) and with outbound traffic allowed (exit 7); hostLoopback allow: hello from the host
PASS  C#: part 5: a server inside the container — the host reaches it only with hostLoopback allow; ingress.default allow does not open loopback
PASS  C#: part 6: the proxy tunnels only what it allows — example.com allowed; github.com denied by the proxy (exit 7); a direct connection fails (exit 7)
PASS  C#: part 6: MXC tells programs where the proxy is — HTTPS_PROXY, HTTP_PROXY; no NO_PROXY
PASS  C#: part 6: proxy policies that MXC refuses — the Linux proxy policy: MXC error malformed_request; a proxy with a direct rule: MXC error malformed_request
PASS  Rust: install or build the program — l200-02-network-policy.exe
PASS  Rust: the program runs, and MXC supports this host — exit 0, 21 steps
PASS  Rust: part 1: with no network policy, nothing gets out — example.com: exit 6 (no name resolution); 1.1.1.1: exit 7
PASS  Rust: part 2: an allow rule opens one address and port, and a deny rule wins — allowed 3, 6 (HTTP 301); blocked 4, 5, 7 with exit 7 (refused at once)
PASS  Rust: part 3: host names resolve once any allow rule exists — one.one.one.one: exit 0, HTTP 200; step 9 is for Linux
PASS  Rust: part 4: the host's loopback — blocked with no policy (exit 7) and with outbound traffic allowed (exit 7); hostLoopback allow: hello from the host
PASS  Rust: part 5: a server inside the container — the host reaches it only with hostLoopback allow; ingress.default allow does not open loopback
PASS  Rust: part 6: the proxy tunnels only what it allows — example.com allowed; github.com denied by the proxy (exit 7); a direct connection fails (exit 7)
PASS  Rust: part 6: MXC tells programs where the proxy is — HTTPS_PROXY, HTTP_PROXY; no NO_PROXY
PASS  Rust: part 6: proxy policies that MXC refuses — the Linux proxy policy: MXC error malformed_request; a proxy with a direct rule: MXC error malformed_request
PASS  All programs print the same output — TypeScript, C#, Rust (line endings and the Rust SDK's "failed to build request:" prefix aside)

32 passed, 0 failed, 0 skipped
```

Linux では、パート 3 の確認が言語ごとに 2 つ（DNS のルールなしと、あり）になり、遮断されるステップでは終了コード 28 を期待します。`/etc/resolv.conf` に IPv4 のネームサーバーがないホストでは、2 つ目の確認は `SKIP` と表示されます。

## 片付け

プログラムはファイルを残さず、ホストのサーバーはプログラムの終了とともに止まります。インストールしたパッケージとビルドの出力を削除するには、ラボのフォルダーで次を実行します。

PowerShell：

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\node_modules, dotnet\bin, dotnet\obj, rust\target
```

bash：

```bash
rm -rf node/node_modules dotnet/bin dotnet/obj rust/target
```

## 学んだこと

- ネットワークのポリシーがないと、コマンドはどこにも届きません。名前の解決も、アドレスへの接続も、ホストのループバックも使えません。
- ルールには数値のアドレスとポートを書き、拒否が許可より優先します。Windows では遮断された接続はすぐに失敗し、Linux ではパケットが破棄されて、クライアントはタイムアウトまで待ちます。
- Linux では、ホスト名を使うには DNS のルールが必要です。Windows では DNS のルールがなくても名前が解決でき、ルールは名前解決を制限しませんでした。
- ホストのループバックは、外向きと内向きの通信とは別の設定で、明示的に要求する必要があります。ProcessContainer は対応し、Bubblewrap は拒否します。
- ホスト名で許可するには、プロキシを使います。MXC は直接の接続を遮断してプロキシの変数を設定し、接続先は自分のプロキシが決めます。そのためのポリシーは OS によって異なり、ID を持たないプロキシのための Windows の形は、開発とデバッグ向けです。

## 次のラボ

- [L200-03](../L200-03-ui-policy/README.ja.md)：UI のポリシーと、Windows で Node.js に `ui.disable: false` が必要な理由。
- [L200-05](../L200-05-pre-run-checks/README.ja.md)：ホストのループバックについてのプローブの項目を含む、コマンドを実行する前にできる確認。
- [L400-03](../L400-03-credential-proxy/README.ja.md)：プレースホルダーを本物のシークレットに差し替えるプロキシで、資格情報を守る。パート 6 の続きです。

## 検証の記録

| 項目 | 内容 |
|---|---|
| 日付 | 2026-12-23 |
| Windows | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64。Node.js 24.24.0。.NET SDK 9.0.321。プログラムは .NET 8.0.34 で動作。コンテナーでは `C:\WINDOWS\System32\curl.exe` 8.21.0 を実行した |
| Windows の Rust | GitHub Actions でビルドし（`windows-latest`、イメージ `windows-2025-vs2026` のバージョン 20261213.340.1、Rust 1.100.1、`x86_64-pc-windows-msvc`）、上の PC で `verify.mjs --rust-exe` を使って実行した。その PC ではビルドしていない |
| Linux | WSL2 の Ubuntu 24.04.1、カーネル 6.18.64.2-microsoft-standard-WSL2、bwrap 0.9.0、slirp4netns 1.2.1、iptables 1.8.10（nf_tables）。サンドボックスでは `/usr/bin/curl` 8.5.0 を実行した。Node.js 24.13.1、.NET SDK 10.0.107、Rust 1.100.1。`/etc/resolv.conf` のネームサーバーがループバックアドレスではなかったため、MXC は `10.0.2.3` を使わなかった |
| CI | 2026-12-26 のラボのワークフローの実行 51922660536。`ubuntu-24.04`（イメージ 20261129.29.1、カーネル 7.0.0-1020-azure、x64、Node.js 24.22.3、.NET SDK 11.0.100）と `ubuntu-24.04-arm`（イメージ 20261213.212.1、カーネル 7.0.0-1020-azure、AArch64、Node.js 24.24.0、.NET SDK 11.0.101）。どちらも bwrap 0.9.0、slirp4netns 1.2.1、curl 8.5.0、Rust 1.100.1。`ubuntu-24.04` の `/etc/resolv.conf` には `127.0.0.53` しかなく、プログラムの DNS のルールは、slirp の DNS フォワーダーの `10.0.2.3/32` を指定した。`ubuntu-24.04-arm` には `127.0.0.100` と `168.63.129.16` もあり、ルールは `168.63.129.16/32` を指定した。どちらでも名前を解決できた。ネームサーバーは実行ごとに変わり、1 つ前の実行（51921812394）では、どちらのランナーにも `127.0.0.53` しかなく、`10.0.2.3` を使った |
| SDK | `@microsoft/mxc-sdk` 1.3.0、`Microsoft.Mxc.Sdk` 1.3.0、`mxc-sdk` 1.3.0 |
| 検証スクリプト | Windows で 32 件すべて成功。Linux では、ラボのコピーで 35 件すべて成功。CI では、Ubuntu の各ランナーで 35 件すべて成功 |
| 手順 4 | Windows では TypeScript と C#、Linux では TypeScript と Rust で手で実行し、上に示した出力になった |
| ポリシーを変えた確認 | Windows と Linux の TypeScript で、検証スクリプトを使って確かめた。拒否のルールを外すとステップ 7 の確認が、許可リストに `github.com:443` を加えるとステップ 17 の確認が、ホストのループバックを拒否するとステップ 12 と 14 の確認が、ステップ 18 で外向きの通信をすべて許可するとステップ 18 の確認が失敗した。Linux では、DNS のルールを外すとステップ 9 の確認が失敗した |
| 負荷 | Windows と WSL2 で実行している間、PC のほかの処理のため、CPU の使用率は 95〜100% だった。この負荷では、ステップ 16 が、curl の 15 秒の制限を超えて終了コード 28 で終わったことが 2 回あった。1 回は Windows の Rust のプログラム、もう 1 回は Linux の C# のプログラムだった。もう一度実行すると、すべての確認が成功した |
| そのほかの確認 | Windows のプローブは、`baseContainerSupportsIngressHostLoopbackAllow` と `baseContainerSupportsIdentitylessLoopbackProxy` を `true` と報告した。`NO_PROXY`、`no_proxy`、`ALL_PROXY` を `inheritDefaultEnv` とともに渡す `wxc-exec` と `lxc-exec` のリクエストでも、コンテナーに見えたのはステップ 19 の変数だけだった。Windows では、パート 3 で説明した名前解決を確かめた。プロキシのモードでは、ループバックの別のポートにあるホストの Web サーバーに届かず、平文の HTTP にはプロキシが 403 を返した。`cmd.exe`、Node.js 22.24.0、curl.exe 8.21.0 は、小文字の名前でもプロキシの URL を得た。また、ループバック以外のアドレスにあるプロキシ、`cidr` に書いた DNS 名、ポートを指定した ICMP のルール、`egress.default: "allow"` を使うプロキシ、ホストのループバックを拒否した `allowedProxyPeer` のないプロキシは、MXC が起動前に `malformed_request` で拒否した |
| 検証していないこと | プライベートネットワークのほかのマシンからの内向きの接続、ID を持つプロキシ（`allowedProxyPeer`）、IPv6、ICMP、`endPort` と `except` を使うルール、ProcessContainer のガイドが書いている、Windows のプロキシの対応付けで未解決の内向きの制限（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L144-L147)）、LXC、macOS、ARM64 の Windows、26300 以外のビルドの Windows |
