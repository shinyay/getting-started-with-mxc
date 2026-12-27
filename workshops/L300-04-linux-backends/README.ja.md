# L300-04 Linux のバックエンド：Bubblewrap と LXC

[English](README.md) | 日本語

> **レベル：** L300 · **所要時間：** 約 45 分 · **実行環境：** Linux（x86-64 で検証）。Bubblewrap は自分のユーザーで、LXC は使い捨てにできるホストで root として実行する（ほかの OS では、プログラムはメッセージを出して止まる） · **言語：** TypeScript、C#、Rust · **対象：** MXC v1.3.0

## 目的

MXC の 2 つの Linux のバックエンドで同じプローブを動かし、中から見えるものを比べます。Bubblewrap は、このホスト自身のシステムフォルダーが見える環境で、プローブをあなたのユーザーとして実行します。LXC は、Alpine のコンテナーの中で、プローブを root として実行します。このコンテナーの root は、ホストで使われていない ID の範囲に当たります。プローブは、誰として、どの権限、ファイル、システムコールで動いているかを報告し、`1.1.1.1` への HTTPS だけを外に出すポリシーの下で、どのネットワークを持つかも報告します。続いて、各バックエンドがホストに求めるものを 1 つずつ取り除き、MXC とラボのチェックが何と言うかを読みます。

```mermaid
flowchart LR
    subgraph host["Linux のホスト"]
        prog["あなたのプログラム<br/>（MXC SDK を使う）"]
        subgraph bw["Bubblewrap：あなたのユーザー、ケーパビリティなし"]
            p1["probe.sh<br/>（ホストのシステムフォルダーの中）"]
        end
        slirp["slirp4netns<br/>tap0 10.0.2.100"]
        subgraph lxc["LXC：root はホストの ID 100000"]
            p2["probe.sh<br/>（Alpine 3.23 の中）"]
        end
        bridge["lxcbr0 10.0.3.1<br/>（dnsmasq）"]
    end
    prog -- "run（あなたのユーザーで）" --> bw
    prog -- "run（root で）" --> lxc
    p1 -- "パート 3" --> slirp
    p2 -- "パート 3、eth0" --> bridge
    slirp -- "1.1.1.1 への HTTPS だけ" --> internet["インターネット"]
    bridge -- "1.1.1.1 への HTTPS だけ" --> internet
```

2 つのバックエンドの仕組みは[アーキテクチャ 07：Linux のバックエンド](../../docs/ja/architecture/07-linux-backends.md)で説明しています。このラボでは、それを SDK から動かし、結果を中から確かめ、それぞれがホストに何を求めるかを示します。

## 対象者と観点

Linux のホストで MXC を運用するプラットフォームエンジニアと、2 つのバックエンドから選ぶ開発者が対象です。SDK の基本を学ぶため、先に [L100-03](../L100-03-sdk-quickstart/README.ja.md) を、ネットワークのポリシーを学ぶため [L200-02](../L200-02-network-policy/README.ja.md) を終えてください。

このラボは、Linux のホストで MXC を動かす前に出てくる疑問に答えます。それぞれのバックエンドで、ワークロードを実行するのは誰で、どの権限を持つのか。ホストのファイルのうち何が見え、それぞれのバックエンドの seccomp フィルターは何を拒否するのか。サンドボックスはどのネットワークとリゾルバーを使うのか。それぞれのバックエンドのために、ホストは何を用意する必要があり、何かが足りないとき MXC は何と言うのか。そして、LXC はホストに何を残すのか。

## 前提条件

- x86-64 か AArch64 の Linux。MXC の Bubblewrap のバックエンドには、そのアーキテクチャ用の seccomp のプログラムが必要です（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L28-L31)）。このガイドでは、x86-64 でだけラボを実行しました。ほかの OS では、各プログラムが stderr に `This lab needs Linux: Bubblewrap and LXC are Linux backends, and this host is not Linux.` と出力し、終了コード 1 で終わります。
- 実行したい言語のツール。[L100-03](../L100-03-sdk-quickstart/README.ja.md#前提条件) と同じです。Linux では、Rust の SDK に `pkg-config` と OpenSSL のヘッダーも必要です（[05 環境の準備](../../docs/ja/05-setup.md#linux-の-rust先に-openssl-を入れる)）。Rust の SDK は、Cargo の機能を有効にしなくても 2 つの Linux のバックエンドを組み込むので、ラボの [`Cargo.toml`](rust/Cargo.toml) では何も有効にしていません。

Bubblewrap には次のものが必要です（手順 2〜4。自分のユーザーで実行します）。

- Bubblewrap 0.5.0 以降（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L32-L45)）。パート 3 のようにネットワークを持つサンドボックスには、さらに `slirp4netns`、util-linux の `unshare` と `nsenter`、iproute2 の `ip`、`iptables` のツール群が必要で、カーネルモジュール `nf_conntrack` が読み込まれている必要もあります（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L65-L77)）。パート 2 のようにネットワークを持たないサンドボックスに必要なのは、Bubblewrap だけです。Ubuntu では、ガイドの 2 つのコマンドを 1 つにまとめた次のコマンドで入れます（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L34-L36)、[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L88-L90)）。

  ```bash
  sudo apt install bubblewrap slirp4netns util-linux iptables iproute2
  ```

- 特権なしのユーザー名前空間。Ubuntu 24.04 以降では、AppArmor がこれを制限します。MXC 自身のメッセージもそう説明しています（[proxy_network.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L1357-L1366)）。次のコマンドが `kernel.apparmor_restrict_unprivileged_userns = 1` と出力したら、ホストは特権なしのユーザー名前空間を拒否します。

  ```bash
  sysctl kernel.apparmor_restrict_unprivileged_userns
  ```

  メッセージは 2 つの対処を挙げています。プログラムにユーザー名前空間を許す AppArmor のプロファイルを用意するか、使い捨てにできるホストでこの設定を解除するかです。このガイドで試したのは後者だけで、ジョブのたびに破棄される GitHub の Ubuntu 24.04 のランナーで試しました。この設定は、次に起動するまで有効です。

  ```bash
  sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0
  ```

  WSL2 の Ubuntu 24.04 には、この設定がありません（`sysctl` が見つけられません）。何もする必要はありません。
- 手順 10 のため、`/usr/bin` に `python3` があること。Ubuntu には入っています。
- Bubblewrap のパートは、root ではなく自分のユーザーで実行してください。root で呼び出す場合は、管理者が `/etc/subuid` と `/etc/subgid` に予約した下位 ID が必要です（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L123-L130)）。また、ラボのチェックは、自分のユーザーで実行することを前提にしています。

LXC には次のものが必要です（手順 5 と 6）。VM など、使い捨てにできるホストで実行してください。ラボの[ワークフロー](../../.github/workflows/l300-04-linux-backends.yml)は、このパートを GitHub の Ubuntu 24.04 のランナーで実行します。このガイドが一度 WSL2 で実行したように、使い続けるホストで実行する場合は、後で[片付け](#片付け)のとおりに元に戻してください。root が必要で、ホストの設定を変えることになります。

- LXC 5.0 以降。`lxc` のパッケージで入れます（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L37-L45)）。Ubuntu では、このパッケージが `lxc-net` も用意します。`lxc-net` は、dnsmasq と一緒にブリッジ `lxcbr0` を動かします。

  ```bash
  sudo apt install lxc
  ```

- アプレット `udhcpc` を含む BusyBox。MXC はこれを使って、ホストで各コンテナーのアドレスを予約します（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L109-L111)、[reserve-address.sh](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/reserve-address.sh#L156-L157)）。`busybox --list | grep -x udhcpc` が何も出力しなければ、`sudo apt install busybox-static` を実行します。GitHub のランナーには、`busybox-static` が最初から入っていました。
- root のための、ホストで使われていない ID の範囲と、それをコンテナーに割り当てる ID マップ。MXC は、root がホストの root に当たるコンテナーではコマンドを実行しません（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L76-L96)）。次のコマンドは `100000`〜`165535` を予約するので、先に、`/etc/subuid` と `/etc/subgid` のほかのエントリがこの範囲を使っていないことを確かめます。Ubuntu では、最初に作ったユーザーがすでに `100000:65536` を持っていることがよくあります。このガイドが LXC を実行した WSL2 のディストリビューションも、そうでした。その場合は `165536:65536` のような空いている範囲を選び、これらのコマンドと[片付け](#片付け)で、`100000` の代わりにその先頭の値を使います。出力の `uid_map` には、[LXC の出力を読む](#6-lxc-の出力を読む)で `100000` となっているところに、その値が出ます。範囲を予約するには、次を実行します。

  ```bash
  for file in /etc/subuid /etc/subgid; do
    sudo grep -Fxq 'root:100000:65536' "$file" || echo 'root:100000:65536' | sudo tee -a "$file" > /dev/null
  done
  printf '%s\n' 'lxc.idmap = u 0 100000 65536' 'lxc.idmap = g 0 100000 65536' | sudo tee -a /etc/lxc/default.conf > /dev/null
  ```

  Ubuntu の `/etc/lxc/default.conf` には `lxc.idmap` の行がありません。行がある場合は、LXC のガイドのとおりに置き換えてください。
- ほかのユーザーが、ラボの `workload` フォルダーまでのすべてのフォルダーに入れて、`workload/probe.sh` を読めること。LXC は、コンテナーの root ユーザー（上のコマンドでは、ホストの ID 100000）として、許可したフォルダーをマウントします。この ID はあなたでもあなたのグループでもないので、ほかのユーザーに対する権限だけが適用されます。Ubuntu はホームフォルダーをモード 750 で作るので、ほかのユーザーはホームフォルダーに入れません。どのフォルダーで止まるかは、次のコマンドで確かめます。

  ```bash
  namei -l "$PWD/workload"
  ```

  ラボを `/tmp` などホームフォルダーの外にコピーするか、`chmod o+x ~` でほかのユーザーがホームフォルダーに入れるようにします。`chmod o+x ~` の後は、ほかのユーザーも、名前を知っているファイルなら、ファイル自体の権限が許す範囲で開けるようになります。LXC のガイドが `chmod o+x ~` を挙げているのは、root なしで LXC を動かす場合だけです（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L66-L74)）。root に ID マップを使う場合にも、同じことが当てはまります。
- Docker が入っていると、ホストのファイアウォールがコンテナーの通信を破棄することがあります。Docker は、起動時に IP 転送を有効にすると、ルールが許可しない転送パケットを破棄する設定にもします（[Docker のドキュメント](https://docs.docker.com/engine/network/packet-filtering-firewalls/#docker-on-a-router)）。そして、`lxcbr0` の通信は転送されます。`sudo iptables -S FORWARD` の最初の行が `-P FORWARD DROP` なら、`lxcbr0` の通信を許可します。使い続けるホストでは、Docker の `DOCKER-USER` チェーンに 2 つのルールを加えます。このチェーンは、Docker が自分のルールより先に処理するものです（[Docker のドキュメント](https://docs.docker.com/engine/network/firewall-iptables/#allow-forwarding-between-host-interfaces)）。1 つ目はコンテナーが送るものを、2 つ目はそれへの返信だけを許可します。

  ```bash
  sudo iptables -I DOCKER-USER 1 -i lxcbr0 -j ACCEPT
  sudo iptables -I DOCKER-USER 2 -o lxcbr0 -m conntrack --ctstate RELATED,ESTABLISHED -j ACCEPT
  ```

  WSL2 では、この 2 つのルールで足り、ポリシーは `DROP` のままでした（[検証の記録](#検証の記録)）。1 つ目のルールは、通信が入ってくるインターフェイスだけを指定しているので、`lxcbr0` からどのインターフェイスへの転送も許可します。Docker の例では、出ていくインターフェイスも `-o` で指定しています。このガイドでは、その形は試していません。これらのコマンドは動いているルールを変えるだけで、ルールを保存しません。[片付け](#片付け)で削除します。GitHub のランナー（ラボのワークフロー）のように使い捨てにするホストでは、代わりに、転送される通信をすべて許可してもかまいません。

  ```bash
  sudo iptables -P FORWARD ACCEPT
  ```

  Docker の `ip-forward-no-drop` オプションは、このガイドでは試していません。
- 最初の実行で、ホストからインターネットに接続できること。MXC は各コンテナーを `lxc-create -t download` で作り、このコマンドが Alpine 3.23 のイメージを、ポリシーの外にあるホストのネットワークでダウンロードします（[lxc_container.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_container.rs#L172-L181)）。`lxc-create` は、後の実行のために、イメージを `/var/cache/lxc/download` に残します。
- ネットワークを持つ最初の実行で、MXC は `lxc-net` のアドレスの予約を有効にし、`lxc-net` を再起動します。このとき、`lxcbr0` につながったほかのコンテナーのネットワークが少しの間切れます（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L121-L123)、[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L142-L143)）。

以降のコマンドは、ラボのフォルダー（`workshops/L300-04-linux-backends`）からの相対パスを使います。

## 手順

### 1. プログラムを読む

3 つのプログラムは [`node/linux-backends.ts`](node/linux-backends.ts)、[`dotnet/Program.cs`](dotnet/Program.cs)、[`rust/src/main.rs`](rust/src/main.rs) です。指定したバックエンド（既定の `bubblewrap` か `lxc`）で [`workload/probe.sh`](workload/probe.sh) を実行し、その `name: value` の行を、3 つのパートにわたる 15 の手順に変えます。

| パート | 手順 | プログラムがすること |
|---|---|---|
| 1. このホストにあるもの | 1–2 | プラットフォームに対応しているか、このホストがどのバックエンドを動かせるかを、バックエンドのケーパビリティと警告と一緒に SDK に尋ねる |
| 2. バックエンドの中、ネットワークなし | 3–11 | `probe.sh inside` を実行し、実行しているユーザー、ケーパビリティとその他の制限、ルートファイルシステム、ラボのフォルダーのうち見えるもの、ユーザー名前空間を作れるか、seccomp フィルターが 8 つのシステムコールをどう扱うか、ネットワークインターフェイスを出力する |
| 3. バックエンドの中、`1.1.1.1` への HTTPS を許可 | 12–15 | `probe.sh network` を実行し、ネットワークインターフェイス、リゾルバー、2 つの HTTPS サーバーのどちらにプローブが届くかを出力する |

TypeScript では、バックエンドとパート 3 のネットワークのポリシーは次のとおりです。

```typescript
const containment: mxc.Containment = backend === 'lxc'
  ? { type: 'lxc', config: { distribution: 'alpine', release: '3.23' } }
  : { type: 'bubblewrap' };
// Only HTTPS to 1.1.1.1 goes out. Everything else, DNS included, stays denied.
const httpsTo1111: mxc.NetworkPolicy = {
  egress: { default: 'deny', allow: [{ to: [{ cidr: '1.1.1.1/32' }], ports: [{ protocol: 'tcp', port: 443 }] }] },
};
```

各パートは 1 回の実行です。ポリシーが許可するのは `workload` フォルダーの読み取りだけで、プローブは引数としてラボのフォルダーを受け取り、ラボのほかの部分が見えるかを確かめます。パート 2 はネットワークのポリシーを渡さないので、どちらのバックエンドでもすべての通信が拒否されます。パート 3 は `httpsTo1111` を渡します。

```typescript
const result = await mxc.run({
  command: `sh ${quoted(probe)} ${part} ${quoted(lab)}`,
  containment,
  filesystem: { readonlyPaths: [workload] },
  network,
  timeoutMs: 120_000,
});
```

プローブは POSIX のシェルスクリプトで、Ubuntu では dash、Alpine では BusyBox の ash で動きます。手順 10 では `python3` を起動し、8 つのシステムコール（うち 5 つは `socket`）を呼んで、それぞれのエラー番号を出力します。Alpine のイメージには `python3` がないので、LXC ではこの手順を飛ばします。

プログラムが使う SDK の名前：

| 内容 | TypeScript（`@microsoft/mxc-sdk/v1`） | C#（`Microsoft.Mxc.Sdk.V1`） | Rust（`mxc_sdk::v1`） |
|---|---|---|---|
| プラットフォームに対応しているか、どのバックエンドがあるか | `getPlatformSupport()`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L87-L102)） | `MxcPlatform.GetPlatformSupport()`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L362-L376)） | `platform_support()`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L207-L221)） |
| このホストが動かせるバックエンドと、そのケーパビリティ | `getAvailableBackends()`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L104-L113)） | `MxcPlatform.GetAvailableBackends()`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L353-L359)） | `available_backends()`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L63-L72)） |
| コマンドを実行して、終わるのを待つ | `run`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L189-L195)） | `MxcContainer.RunAsync`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L126-L138)） | `run`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L233-L239)） |
| Bubblewrap | `{ type: 'bubblewrap' }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L184-L186)） | `new Containment.Bubblewrap()`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L194-L202)） | `Containment::Bubblewrap`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L153-L162)） |
| LXC と、イメージのディストリビューションとリリース | `{ type: 'lxc', config: { distribution, release } }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L173-L176)、[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L404-L414)） | `new Containment.Lxc { Distribution, Release }`。既定は `alpine` と `3.23`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L218-L229)） | `LxcConfig` を指定した `Containment::Lxc`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L153-L162)、[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L966-L979)） |

各手順は、番号、題、結果を出力します。詳細の行は字下げします。MXC のエラーは、コードと、対処すべき側（[L200-05](../L200-05-pre-run-checks/README.ja.md) と同じ）を出力し、続けてメッセージを 1 行ずつ字下げして出力します。

### 2. Bubblewrap でプログラムを実行する

自分のユーザーで、ラボのフォルダーから、使う言語のプログラムを実行します。

TypeScript：

```bash
cd node
npm ci
node linux-backends.ts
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

WSL2 では、ビルドの後、各プログラムは数秒で終わりました。

### 3. Bubblewrap の出力を読む

WSL2 の Ubuntu 24.04 で、TypeScript のプログラムは次のように出力しました。

```text
Part 1. What this host offers
1. Platform support: supported; backends bubblewrap
2. Available backends: 1
   bubblewrap: capabilities proxyEnforcement; 0 warning(s)

Part 2. Inside Bubblewrap, with no network
3. Run the probe: exit 0; 0 warning(s)
4. Identity: uid 1000, gid 1000 (this program: uid 1000); uid_map 1000 0 1
5. Capabilities: effective 0000000000000000 (none); bounding 0000000000000000 (none)
6. Other limits: NoNewPrivs 1; Seccomp 2; filters 1
7. Root file system: Ubuntu 24.04.1 LTS (this host: Ubuntu 24.04.1 LTS)
8. Host folders: <lab> contains workload; writing to workload: Read-only file system
9. A new user namespace (unshare -U true): Operation not permitted
10. System calls (python3): 8 result(s)
   socket AF_INET: allowed
   socket AF_UNIX: allowed
   socket AF_NETLINK: allowed
   socket AF_ALG: 1 Operation not permitted
   socket AF_VSOCK: 1 Operation not permitted
   io_uring_setup: 38 Function not implemented
   clone3 with size 0: 38 Function not implemented
   unshare(CLONE_NEWUSER): 1 Operation not permitted
11. Network interfaces: lo

Part 3. Inside Bubblewrap, with HTTPS to 1.1.1.1 allowed
12. Run the probe: exit 0; 0 warning(s)
13. Network interfaces: lo, tap0; tap0 10.0.2.100/24; gateway 10.0.2.2
14. Resolver: 172.28.80.1 (this host: 172.28.80.1)
15. HTTPS from the sandbox: 1.1.1.1 reached; 1.0.0.1 blocked
```

C# と Rust のプログラムも同じ出力です。`<lab>` はラボのフォルダーを表します。どの PC でも同じ出力になるように置き換えています。

**パート 1：このホストにあるもの。** LXC が入っていないので、ここで使える Linux のバックエンドは Bubblewrap だけです。`proxyEnforcement` は、このホストがプロキシだけのネットワークを強制できることを表します。パート 3 のような外向きのルールを使えるかどうかも、ツールと名前空間についての同じ確認で決まります（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L65-L77)）。確認に失敗しても Bubblewrap は一覧に残りますが、このケーパビリティがなくなり、理由を説明する警告が付きます（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1112-L1114)）。手順 4 でその例を見ます。

**パート 2：誰が、どの制限で動くか。** プローブはあなたのユーザーとして動きます（手順 4）。`uid_map` の 1 つ目の数はサンドボックスの中の ID、2 つ目は親のユーザー名前空間での ID です。`1000 0 1` は、あなたの ID を、`bwrap` が先に作る外側のユーザー名前空間の root に対応付けます。その root は、ホストではやはりあなたです。Bubblewrap は、サンドボックスを用意するため（たとえば `/dev/pts` をマウントするため）に、外側の名前空間で root を必要とします。その後、内側に入れ子にした名前空間で、ワークロードにあなた自身の ID を与えます（[bubblewrap.c](https://github.com/containers/bubblewrap/blob/v0.9.0/bubblewrap.c#L3052-L3069)、[bubblewrap.c](https://github.com/containers/bubblewrap/blob/v0.9.0/bubblewrap.c#L3209-L3247)）。ワークロードはケーパビリティを 1 つも持たず、no-new-privileges が有効で、seccomp フィルターが 1 つ動いています（手順 6。`Seccomp 2` はフィルターモードです）。MXC は `--cap-drop ALL` ですべてのケーパビリティを落とします（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L261)）。さらに、サンドボックスのケーパビリティの集合が空になり、no-new-privileges が有効になるまで、各起動を Bubblewrap の起動時の関門で待たせます（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L272-L279)）。

**ホストのうち見えるもの。** ルートファイルシステムはホスト自身のものです（手順 7）。MXC は Bubblewrap に、`/usr/bin`、`/usr/lib`、`/etc` など、ホストの一部のシステムフォルダーを読み取り専用でマウントさせます。ホームフォルダーを含むホストのほかの部分は、ポリシーが許可しない限り見えません（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L248-L254)）。ラボのフォルダーのうち、プローブに見えるのは許可した `workload` フォルダーだけで、そこへの書き込みは `EROFS` で失敗します（手順 8）。

**seccomp フィルターが拒否するもの。** `unshare -U` は失敗します（手順 9）。MXC のフィルターは新しいユーザー名前空間を拒否します。新しいユーザー名前空間を作ると、ワークロードはその中ですべてのケーパビリティを持つからです。手順 10 は、フィルターの動きをシステムコールごとに示します。`socket` は Unix、IPv4、IPv6、netlink のファミリーで許可され、`AF_ALG` や `AF_VSOCK` などそれ以外のファミリーでは `EPERM` で失敗します。`io_uring_setup` は `ENOSYS` で失敗します。io_uring は、seccomp が検査できないソケットを作れるからです。`clone3` は、seccomp がそのフラグを検査できないので、すべて `ENOSYS` で失敗し、glibc は `clone` に切り替えます。`CLONE_NEWUSER` を指定した `unshare` と `clone` は `EPERM` で失敗します（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L257-L259)、[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L287-L306)）。ネットワークのポリシーがないので、サンドボックスにはループバックのインターフェイスしかありません（手順 11）。

**パート 3：ネットワーク。** 許可のルールがあると、MXC はサンドボックスに専用のネットワーク名前空間を与え、`slirp4netns` でつなぎます。`tap0` のアドレスは `10.0.2.100` で、ホストへのゲートウェイは `10.0.2.2` です（手順 13）。その名前空間にある既定で拒否するチェーンが、`1.1.1.1` への TCP 443 だけを外に出すので、`1.0.0.1` はブロックされます（手順 15）（[アーキテクチャ 07](../../docs/ja/architecture/07-linux-backends.md#ネットワークモードの中身)）。

リゾルバー（手順 14）は、ホストによって変わります。WSL2 では、サンドボックスはホスト自身のネームサーバー `172.28.80.1` を使います。これは Windows のホストです。ホストのネームサーバーがすべてループバックのアドレス（systemd-resolved の `127.0.0.53` など）だと、サンドボックスは自分のネットワーク名前空間からそこに届きません。そこで MXC は、サンドボックスのリゾルバーを slirp の DNS フォワーダー `10.0.2.3` に向けます。フォワーダーは、問い合わせをホストのネームサーバーに渡します（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L620-L643)、[proxy_network.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L1636-L1655)）。このラボを実行したときの GitHub の Ubuntu のランナーがこの場合に当たり、`/etc/resolv.conf` には `127.0.0.53` しかありませんでした。そこでは手順 12 が、ポリシーが DNS を許可していないので名前は解決できない、と警告しました（[bwrap_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_runner.rs#L481-L487)）。

```text
12. Run the probe: exit 0; 1 warning(s)
   warning: WARNING: Bubblewrap pointed the sandbox at slirp's DNS forwarder 10.0.2.3 because the host resolves through a loopback nameserver, but network.egress does not admit UDP or TCP port 53 to it, so queries are dropped and names will not resolve. Add an allow rule for '10.0.2.3/32' on port 53 with protocol 'any' if the workload needs to resolve names; a resolver falls back to TCP for answers that do not fit a datagram.
13. Network interfaces: lo, tap0; tap0 10.0.2.100/24; gateway 10.0.2.2
14. Resolver: 10.0.2.3 (this host: 127.0.0.53)
15. HTTPS from the sandbox: 1.1.1.1 reached; 1.0.0.1 blocked
```

プローブはアドレスしか使わないので、名前の解決は必要ありません。

ランナーによっては、`168.63.129.16` のように、ループバックではないネームサーバーも並んでいます（[L200-02 の記録](../L200-02-network-policy/README.ja.md#検証の記録)）。MXC がリゾルバーを置き換えるのは、ネームサーバーがすべてループバックのアドレスの場合だけなので（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L637-L640)）、警告と `10.0.2.3` が出るのもその場合だけです。検証スクリプトは `/etc/resolv.conf` を読み、当てはまる方の結果を期待します。

### 4. slirp4netns を壊す

MXC は、ホストのツールを最初に `PATH` から探し、次に一般的なシステムフォルダーから探して、最初に見つかったものを使います。それが失敗すると、リクエストも失敗します。MXC はほかのコピーを試しません（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L197-L214)）。ラボには、どの呼び出しにも失敗する `slirp4netns`（[`stubs/broken-slirp4netns/slirp4netns`](stubs/broken-slirp4netns/slirp4netns)）があります。`node` フォルダーで、そのフォルダーを `PATH` の先頭に置いて実行します。

```bash
PATH="$(dirname "$PWD")/stubs/broken-slirp4netns:$PATH" node linux-backends.ts
```

手順 2 と 12 が変わり、パート 2 の残りはこれまでどおり動きます。

```text
2. Available backends: 1
   bubblewrap: capabilities none; 1 warning(s)
     warning: Bubblewrap: runtimeConfig.networkProxy requires a working slirp4netns installation (<lab>/stubs/broken-slirp4netns/slirp4netns --version exited with exit status: 1)
...
12. Run the probe: backend_error, it failed while running; read the message
   Bubblewrap: network.egress requires a working slirp4netns installation (<lab>/stubs/broken-slirp4netns/slirp4netns --version exited with exit status: 1)
13. Network interfaces: not run
```

パート 1 の時点で、ネットワークを持つサンドボックスはここでは失敗することが分かり、原因のツールも示されます。ネットワークを持たないサンドボックスには `slirp4netns` が要らないので、パート 2 はそのまま動きます。パート 3 では、MXC はサンドボックスを起動する前にツールを確かめ、そのツールを示すメッセージで実行を拒否します（[proxy_network.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L2224-L2242)）。ポリシーが求めるネットワークなしでプローブを動かすことはしません。Bubblewrap のガイドは、自動で代わりの方式に切り替える仕組みを意図して用意していない、と書いています（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1096-L1101)）。

### 5. LXC でプログラムを実行する

LXC の前提条件をそろえたホストで、プログラムを root として、引数 `lxc` を付けて実行します。`sudo` は `PATH` を初期化するので、ツールはフルパスで指定します。ビルドの出力を自分のユーザーのものにしておくため、ビルドは自分のユーザーで行い、実行だけを root で行います。

TypeScript（`node` フォルダーで `npm ci` を実行した後）：

```bash
sudo "$(command -v node)" linux-backends.ts lxc
```

C#（`dotnet` フォルダーで）：

```bash
dotnet build
sudo "$(command -v dotnet)" bin/Debug/net8.0/LinuxBackends.dll lxc
```

Rust（`rust` フォルダーで）：

```bash
cargo build --locked
sudo target/debug/l300-04-linux-backends lxc
```

GitHub のランナーでは、3 つのプログラムで合わせて 44 秒かかりました。新しい Ubuntu のホストでは、ホストが必要なものをそろえるまで、次の順に失敗に出会います。それぞれのメッセージは[手順が失敗したとき](#手順が失敗したとき)にあります。

1. LXC がないと、手順 1 と 2 に `lxc` が出ず、手順 3 と 12 が、LXC のランタイムがないと伝えます。
2. ID マップがないと、手順 3 と 12 が、`uid_map` の 1 行目がホストの ID 0 に対応していると伝えます。
3. ラボがモード 750 のホームフォルダーにあると、手順 3 と 12 は、コンテナーが中止されたことしか伝えません。
4. BusyBox がないと、手順 12 が、BusyBox を求めるメッセージで失敗します。パート 2 はネットワークが要らないので動きます。
5. Docker の `FORWARD DROP` があると、手順 15 で両方のアドレスがブロックされます。

### 6. LXC の出力を読む

GitHub の Ubuntu 24.04 のランナーで、TypeScript のプログラムは次のように出力しました。

```text
Part 1. What this host offers
1. Platform support: supported; backends lxc
2. Available backends: 1
   lxc: capabilities none; 0 warning(s)

Part 2. Inside LXC (alpine 3.23), with no network
3. Run the probe: exit 0; 0 warning(s)
4. Identity: uid 0, gid 0 (this program: uid 0); uid_map 0 100000 65536
5. Capabilities: effective 000001ffffffcfff (39 of 41; not net_admin, net_raw); bounding 000001ffffffcfff (39 of 41; not net_admin, net_raw)
6. Other limits: NoNewPrivs 0; Seccomp 2; filters 1
7. Root file system: Alpine Linux v3.23 (this host: Ubuntu 24.04.5 LTS)
8. Host folders: <lab> contains workload; writing to workload: Read-only file system
9. A new user namespace (unshare -U true): allowed
10. System calls (python3): skipped, python3 is not in this root file system
11. Network interfaces: lo

Part 3. Inside LXC (alpine 3.23), with HTTPS to 1.1.1.1 allowed
12. Run the probe: exit 0; 0 warning(s)
13. Network interfaces: lo, eth0; eth0 10.0.3.81/24; gateway 10.0.3.1
14. Resolver: 10.0.3.1 (this host: 127.0.0.53)
15. HTTPS from the sandbox: 1.1.1.1 reached; 1.0.0.1 blocked
```

C# と Rust のプログラムも、`eth0` のアドレスを除いて同じ出力です。このアドレスは、`lxc-net` が新しいコンテナーごとに割り当てます。

**パート 1。** ランナーには Bubblewrap がなかったので、バックエンドは `lxc` だけです。LXC は、バックエンドのケーパビリティを 1 つも報告しません。

**パート 2：root だが、ホストの root ではない。** プローブはコンテナーの中で root として動きます（手順 4）。`uid_map 0 100000 65536` は、その root を、前提条件で用意した範囲の先頭であるホストの ID 100000 に対応付けます。MXC は、LXC がコンテナーを起動した後でこのマップを読み、ホストの ID 0 に対応する行が 1 つでもあれば、コマンドを実行する前にコンテナーを止めます（[lxc_container.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_container.rs#L491-L545)）。コンテナーの root は、このカーネルの 41 のケーパビリティのうち 39 を持ちます。MXC が起動のたびに、その前に `net_admin` と `net_raw` を取り除くので、ワークロードは自分のファイアウォールを変えられません（[network_startup.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/network_startup.rs#L19-L27)、[lxc_container.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_container.rs#L313-L335)）。これらのケーパビリティが効くのはコンテナーのユーザー名前空間の中だけで、ホストでは効きません。MXC の LXC のバックエンドは、seccomp フィルターも no-new-privileges も自分では設定しません。手順 6 のフィルター 1 つは、LXC のコンテナーの設定によるものです。

**専用のルートファイルシステム。** コンテナーは、ホストの Ubuntu ではなく Alpine Linux 3.23 で動きます（手順 7）。LXC が、ダウンロードしたイメージからルートファイルシステムを作ります。ラボのフォルダーのうち、プローブに見えるのはここでも許可した `workload` フォルダーだけで、読み取り専用です（手順 8）。MXC は、そのフォルダーをコンテナーの同じパスにバインドするマウントの設定を書きます（[lxc_container.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_container.rs#L404-L429)、[アーキテクチャ 07](../../docs/ja/architecture/07-linux-backends.md#ファイルシステムのポリシーとマウントの設定)）。ここでは `unshare -U` が動きます（手順 9）。MXC の Bubblewrap のフィルターと違い、LXC のフィルターは、ワークロードがユーザー名前空間を作ることを許します。Alpine には `python3` がないので、手順 10 は飛ばします。

**パート 3：ブリッジ。** コンテナーは、LXC のブリッジ `lxcbr0` につながる `eth0` を持ちます。そのアドレスは、MXC が `lxc-net` の DHCP のプールから予約したものです（手順 13）（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L105-L123)）。リゾルバーは、ホストが何を使っていても、ブリッジの dnsmasq（`10.0.3.1`）です（手順 14）。MXC は外向きのルールを、コンテナー自身のネットワーク名前空間にあるチェーンに書き、そのチェーンをコンテナーの `OUTPUT` チェーンにつなぎます。そのため、コンテナーから出られるのは `1.1.1.1` への HTTPS だけです（手順 15）（[network_iptables.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/network_iptables.rs#L326-L351)、[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L261-L264)）。実行の後、ホストで `sudo iptables -S` を実行しても、MXC のルールは表示されませんでした。ここでもポリシーは DNS を拒否します。外向きのルールは、ポート 53 もほかの宛先と同じように扱います（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L256-L259)）。

実行のたびに、ランダムな名前の新しいコンテナーが作られ、SDK は実行が終わるとそれを削除します（[container.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/container.ts#L224-L233)）。実行の後、`sudo lxc-ls -f` は何も出力しませんでした。

### 7. ホストと比べる

ラボのフォルダーで、どのサンドボックスにも入れずに、ホストでプローブを実行します。

```bash
sh workload/probe.sh inside .
```

WSL2 で、手順 3 と同じユーザーで実行すると、次のように出力しました。

```text
uid: 1000
gid: 1000
uid_map: 0 0 4294967295
CapEff: 0000000000000000 (none)
CapBnd: 000001ffffffffff (all 41)
NoNewPrivs: 0
Seccomp: 0
Seccomp_filters: 0
os: Ubuntu 24.04.1 LTS
lab folder: README.ja.md README.md dotnet node rust stubs verify.mjs workload
write to workload: allowed
unshare -U: allowed
seccomp: socket AF_INET: allowed
seccomp: socket AF_UNIX: allowed
seccomp: socket AF_NETLINK: allowed
seccomp: socket AF_ALG: allowed
seccomp: socket AF_VSOCK: allowed
seccomp: io_uring_setup: allowed
seccomp: clone3 with size 0: 22 Invalid argument
seccomp: unshare(CLONE_NEWUSER): allowed
interfaces: lo, eth0, ...
```

最後の行はホストのインターフェイスの一覧で、ここでは途中で切っています。サンドボックスの外では、同じユーザーがラボ全体を見て、そこに書き込めて、ユーザー名前空間を作れます。seccomp フィルターもありません。サイズ 0 の `clone3` はカーネルに届き、カーネルが `EINVAL` で拒否します。サンドボックスの中では、カーネルが呼び出しを見る前に、フィルターが `ENOSYS` を返していました。通常のユーザーは、ホストでも有効なケーパビリティを持ちませんが、バウンディングセットには 41 個すべてがあります。サンドボックスの中では、MXC がどちらも空にします。

## 期待する出力

| パート | Bubblewrap（自分のユーザー） | LXC（root） |
|---|---|---|
| 1 | `proxyEnforcement` 付きの `bubblewrap`。警告なし | バックエンドのケーパビリティも警告もない `lxc` |
| 2 | 自分の ID、`uid_map <自分の ID> 0 1`、ケーパビリティなし、`NoNewPrivs 1`、seccomp フィルター 1 つ。ホスト自身のシステム。ラボのうち `workload` だけが見え、読み取り専用。フィルターは `unshare -U` と一覧の呼び出しを拒否する。`lo` だけ | root（ホストの ID 100000 に対応）。41 のケーパビリティのうち 39 で、`net_admin` と `net_raw` がない。`NoNewPrivs 0`、seccomp フィルター 1 つ。Alpine Linux v3.23。ラボのうち `workload` だけが見え、読み取り専用。`unshare -U` は許可。手順 10 は飛ばす。`lo` だけ |
| 3 | `tap0` `10.0.2.100/24`、ゲートウェイ `10.0.2.2`。ホストのリゾルバー。ただし、ホストのネームサーバーがすべてループバックなら、警告付きで `10.0.2.3`。`1.1.1.1` に届き、`1.0.0.1` はブロック | ブリッジの `eth0`、ゲートウェイ `10.0.3.1`（リゾルバーも同じ）。`1.1.1.1` に届き、`1.0.0.1` はブロック |
| このラボの手順 4 | 手順 2 から `proxyEnforcement` が消え、`slirp4netns` についての警告が出る。パート 2 はこれまでどおり動く。手順 12：壊れた `slirp4netns` を示す `backend_error` | — |
| ほかの OS | 各プログラムが stderr に `This lab needs Linux: Bubblewrap and LXC are Linux backends, and this host is not Linux.` と出力し、終了コード 1 で終わる | 同じ |

## チェックポイント

- 許可：どちらのバックエンドでも、許可した `workload` フォルダーの読み取り（手順 8）。
- 拒否：どちらのバックエンドでも、そこへの書き込み（`EROFS`）と、ラボのフォルダーのほかの部分を見ること（手順 8）。
- MXC の Bubblewrap のフィルターが拒否：新しいユーザー名前空間（`EPERM`）、一覧にないソケットのファミリー（`EPERM`）、`io_uring_setup` と `clone3`（`ENOSYS`）（手順 9 と 10）。
- LXC で許可：root がホストの特権のない ID に当たるコンテナーでの、新しいユーザー名前空間（手順 4 と 9）。
- 拒否：ポリシーにネットワークがないときのすべての接続。どちらのバックエンドでも `lo` だけ（手順 11）。
- 許可：`1.1.1.1` への HTTPS。拒否：`1.0.0.1` への HTTPS。どちらのバックエンドでも同じ（手順 15）。
- 拒否：`slirp4netns` が壊れているときの、ネットワークを持つ Bubblewrap のサンドボックス。メッセージがそのツールを示す。ネットワークのないサンドボックスは動く（このラボの手順 4）。
- 拒否：root がホストの root に当たる LXC のコンテナーでのコマンド（このラボの手順 5）。

### 自動で確かめる

[`verify.mjs`](verify.mjs) は、選んだバックエンドで各言語のプログラムをビルドして実行し、出力からすべての手順を、このホストについての事実（あなたの ID、システム、ネームサーバー、`python3` があるか）と照らして確かめます。Bubblewrap では、手順 4 のように、壊れた `slirp4netns` を `PATH` の先頭に置いて、各プログラムをもう一度実行します。また、言語によって出力が変わらないことも確かめます。ほかの OS では、各プログラムがメッセージを出して止まることだけを確かめます。

```bash
node verify.mjs
node verify.mjs --backend lxc
```

| オプション | 内容 |
|---|---|
| `--backend bubblewrap` または `lxc` | バックエンド。既定は `bubblewrap` |
| `--lang node,dotnet,rust` | 実行する言語。既定は 3 つすべて。ツールがない言語は、理由を示して飛ばす |
| `--rust-exe <path>` | `cargo` でビルドせず、ビルド済みの Rust のプログラムを実行する |
| `--save <folder>` | 各プログラムの出力と、チェックが使うこのホストについての事実を、`<folder>/<language>.<backend>.json` にも書き出す |
| `--replay <folder>` | プログラムを実行せず、`--save` が書いたファイルを確かめる |

スクリプトは自分のユーザーで実行してください。Bubblewrap では、root での実行を拒否します。LXC では、プログラムを自分のユーザーでビルドし、`sudo -n` で実行します。`sudo` がパスワードを求める場合は、プログラムの実行を飛ばします。LXC では、root で実行することもできます。また、チェックだけでは分からない 3 つの失敗を説明します。特権なしのユーザー名前空間を拒否するホスト、ラボまでの途中にほかのユーザーが入れないフォルダーがある場合、そしてファイアウォールがコンテナーの通信を破棄する LXC のホストです。

WSL2 の Ubuntu 24.04 での Bubblewrap の出力：

```text
L300-04 verification (bubblewrap): Linux 6.18.64.2-microsoft-standard-WSL2, x64, Node.js 24.13.1, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node
PASS  TypeScript: the program runs to the end — exit 0, 15 steps
PASS  TypeScript: part 1: the SDK offers Bubblewrap, with proxy enforcement — backends bubblewrap; bubblewrap: proxyEnforcement, no warning
PASS  TypeScript: part 2: the probe runs as you, with no capabilities, no new privileges and a seccomp filter — uid 1000, uid_map 1000 0 1, no capabilities, NoNewPrivs 1, seccomp mode 2 with 1 filter(s)
PASS  TypeScript: part 2: the sandbox shows the host's system folders, and of the lab only the granted folder, read-only — Ubuntu 24.04.1 LTS; <lab> shows only workload, and a write fails with EROFS
PASS  TypeScript: part 2: the seccomp filter refuses a new user namespace and the calls on its list — unshare -U: EPERM; AF_ALG and AF_VSOCK: EPERM; io_uring_setup and clone3: ENOSYS
PASS  TypeScript: part 2: with no network, the sandbox has only the loopback interface — lo
PASS  TypeScript: part 3: slirp4netns gives the sandbox its own network, and only HTTPS to 1.1.1.1 gets out — tap0 10.0.2.100/24 via 10.0.2.2; resolver the host's (172.28.80.1); 1.1.1.1 reached, 1.0.0.1 blocked
PASS  TypeScript: with a broken slirp4netns first on PATH: the program runs to the end — exit 0, 15 steps
PASS  TypeScript: with a broken slirp4netns: the runs with no network still work, and the run with one fails with a message that names the tool — step 2: no proxyEnforcement and one warning; steps 3 to 11 unchanged; step 12: backend_error that names the stub
PASS  C#: install or build the program — dotnet
...
PASS  Rust: with a broken slirp4netns: the runs with no network still work, and the run with one fails with a message that names the tool — step 2: no proxyEnforcement and one warning; steps 3 to 11 unchanged; step 12: backend_error that names the stub
PASS  All programs print the same output — TypeScript, C#, Rust
PASS  All programs print the same output with the broken slirp4netns — TypeScript, C#, Rust

32 passed, 0 failed, 0 skipped
```

C# と Rust の行は、最初の行のプログラムを除いて、TypeScript と同じです。ネームサーバーがすべてループバックのアドレスの GitHub のランナーでは、パート 3 の行は `resolver 10.0.2.3, with the warning about DNS` となります。GitHub の Ubuntu 24.04 のランナーでの LXC の出力：

```text
L300-04 verification (lxc): Linux 7.0.0-1020-azure, x64, Node.js 24.22.3, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node
PASS  TypeScript: the program runs to the end — exit 0, 15 steps
PASS  TypeScript: part 1: the SDK offers LXC — backends lxc; lxc: capabilities none, 0 warning(s)
NOTE  TypeScript: NoNewPrivs and the seccomp filters in the LXC container — NoNewPrivs 0, 1 filter(s)
PASS  TypeScript: part 2: root in the container is an unused range of host IDs, and lacks net_admin and net_raw — uid 0 in the container is 100000 on the host (65536 IDs); effective 000001ffffffcfff, without net_admin and net_raw
NOTE  TypeScript: unshare -U true in the LXC container — allowed
PASS  TypeScript: part 2: the container has its own root file system, and of the lab only the granted folder, read-only — Alpine Linux v3.23; <lab> shows only workload, and a write fails with EROFS; no python3 in Alpine
PASS  TypeScript: part 2: with no network, the container has only the loopback interface — lo
PASS  TypeScript: part 3: the container gets a veth on the LXC bridge with its dnsmasq as the resolver, and only HTTPS to 1.1.1.1 gets out — eth0 10.0.3.81/24 via 10.0.3.1, which is also the resolver; 1.1.1.1 reached, 1.0.0.1 blocked
PASS  C#: install or build the program — dotnet
...
PASS  Rust: part 3: the container gets a veth on the LXC bridge with its dnsmasq as the resolver, and only HTTPS to 1.1.1.1 gets out — eth0 10.0.3.76/24 via 10.0.3.1, which is also the resolver; 1.1.1.1 reached, 1.0.0.1 blocked
PASS  All programs print the same output, apart from the address of eth0 — TypeScript, C#, Rust

22 passed, 0 failed, 0 skipped, 6 noted
```

`NOTE` の行は、ラボが LXC に求めないことを記録します。no-new-privileges が有効か、seccomp フィルターがいくつあるか、`unshare -U` が動くかです。

## 手順が失敗したとき

| 表示 | 理由 | 対処 |
|---|---|---|
| Bubblewrap：手順 2 が `capabilities none; 1 warning(s)` を示し、警告が `Bubblewrap: runtimeConfig.networkProxy requires unprivileged user and network namespaces, which this host refused` で始まる。手順 3 は `backend_error` と `Bubblewrap: could not read the sandbox's capabilities from /proc/<PID>/status: No such file or directory (os error 2): bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted` で、手順 12 は `Bubblewrap: user namespace startup exited during startup (exit status: 1): stderr: unshare: write failed /proc/self/uid_map: Operation not permitted. …` で失敗する。検証スクリプトは、Bubblewrap が必要とする特権なしのユーザー名前空間をホストが拒否するとしてパート 1 を失敗にし、パート 2 と 3 を飛ばす | Ubuntu 24.04 以降で、AppArmor が特権なしのユーザー名前空間を制限している。手順 3 のメッセージは、サンドボックスが終了した後で MXC が読めなかったものから始まる。`bwrap:` の後が Bubblewrap 自身のエラー | [前提条件](#前提条件)を参照。ユーザー名前空間を許す AppArmor のプロファイルを用意するか、使い捨てにできるホストで `kernel.apparmor_restrict_unprivileged_userns` を解除する |
| Bubblewrap：手順 2 が `capabilities none` を示し、警告が `runtimeConfig.networkProxy requires 'slirp4netns'` か `requires a working slirp4netns installation` と言う。手順 12 は、`network.egress` について同じ言葉の `backend_error` で失敗する | `slirp4netns` がないか、MXC が最初に見つけたコピーが動かない。手順 4 と同じ（[proxy_network.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L2224-L2242)） | `slirp4netns` を入れる。MXC が `PATH` で最初に見つけるコピーは `command -v slirp4netns` で分かる |
| `Bubblewrap: root requires a reserved allocation of at least 65536 IDs in /etc/subuid; ask the administrator to provision an unused subordinate range` | Bubblewrap を root で実行した。root で呼び出すと、ワークロードは root ではなく、予約された下位 ID で動く（[identity.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/identity.rs#L467-L476)） | Bubblewrap のパートは自分のユーザーで実行する |
| Bubblewrap：手順 12 が `1 warning(s)` と、slirp の DNS フォワーダー `10.0.2.3` にサンドボックスを向けたという警告を示し、手順 14 が `10.0.2.3` を示す | 失敗ではない。ホストのネームサーバーがすべてループバックのアドレスで、ポリシーが DNS を許可していない | このラボでは何もしない。名前を解決するワークロードには、警告のとおり、`10.0.2.3/32` へのポート 53 をプロトコル `any` で許可するルールが必要 |
| LXC：手順 1 と 2 に `lxc` が出ず、手順 3 と 12 が `backend_error` と ``LXC: the LXC runtime is not available on this host — `lxc-ls --version` did not run. Install the LXC tools (e.g. apt install lxc) and make sure they are on PATH, or select a backend this host can provide.`` で失敗する | LXC が入っていない（[lxc_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_runner.rs#L1029-L1032)） | `sudo apt install lxc` |
| LXC：手順 3 と 12 が `backend_error` と `Failed to start container: Container '<name>': Invalid /proc/<PID>/uid_map: row 1: maps to outside ID 0.  MXC will not run the requested command.  Assign unused nonzero host UID/GID ranges to the LXC launcher in /etc/subuid and /etc/subgid, configure matching lxc.idmap entries, and recreate containers with unsafe mappings.  See https://github.com/microsoft/mxc/blob/main/docs/backends/lxc/lxc-backend.md` で失敗する | root に ID マップがないので、コンテナーの root がホストの root になる。MXC は、コマンドを実行する前にコンテナーを止める（[lxc_container.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_container.rs#L519-L545)） | [前提条件](#前提条件)のように、範囲と ID マップを加える。メッセージのリンクは `main` ブランチを指す。v1.3.0 については [LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L76-L96) を読む |
| LXC：手順 3 と 12 が `backend_error` と `Failed to start container: lxc-start failed: lxc-start: <name>: ../src/lxc/lxccontainer.c: wait_on_daemonized_start: 878 Received container state "ABORTING" instead of "RUNNING"` で失敗し、続けて `To get more details, run the container in foreground mode` と出る。検証スクリプトは `step 3: LXC could not run the probe. It mounts the granted folder as the container's root user, an unused host ID that gets only the permissions for other users, and other users cannot search /home/<user> (mode 750)` と言う | ほかのユーザーが `workload` までのフォルダーに入れないので、LXC がマウントできない。SDK は `lxc-start` を既定のモードで実行する。このモードはコンテナーをバックグラウンドで起動し、その状態しか伝えない（[lxc_container.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_container.rs#L574-L582)） | ラボをホームフォルダーの外にコピーするか、[前提条件](#前提条件)のように、`namei -l` が示すフォルダーに `chmod o+x` を実行する。`lxc-start` 自身のエラーを見るには、下のように、同じ許可で `lxc-exec` を実行する |
| LXC：手順 15 が `1.1.1.1 blocked; 1.0.0.1 blocked` を示す。検証スクリプトは `step 15: the allowed address is blocked too. Check the FORWARD policy of the host's firewall: Docker sets it to DROP` と言う | ホストの `FORWARD` チェーンが、コンテナーの通信を破棄している。たとえば Docker が入っている場合 | [前提条件](#前提条件)を参照 |
| ネットワークを持つ LXC：`Networked LXC requires BusyBox with udhcpc; install busybox-static on Debian/Ubuntu` | MXC は、ホストで BusyBox の `udhcpc` を使ってアドレスを予約する（[reserve-address.sh](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/reserve-address.sh#L156-L157)） | `sudo apt install busybox-static` |

このガイドでは、これらの行のメッセージは、GitHub の Ubuntu のランナーか WSL2 で実際に表示されたものです。例外が 3 つあります。root のメッセージは `lxc-exec` で表示されたもので、`slirp4netns` がない場合と BusyBox がない場合のメッセージは、ソースコードによるものです。

npm のパッケージに含まれる実行ツール `lxc-exec` は、`lxc-start` をフォアグラウンドで起動し、そのエラーを残します（[signal_cleanup.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/signal_cleanup.rs#L316-L364)、[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/main.rs#L92-L97)）。`node` フォルダーで `npm ci` を実行した後、ラボのフォルダーで、プログラムと同じ許可を与えて実行します（AArch64 では `bin/arm64`）。

```bash
printf '{"version":"1.0.0","containment":"lxc","lxc":{"distribution":"alpine","release":"3.23"},"process":{"commandLine":"true","timeout":60000},"filesystem":{"readonlyPaths":["%s"]}}\n' "$PWD/workload" > /tmp/l300-04-lxc.json
sudo node/node_modules/@microsoft/mxc-sdk/bin/x64/lxc-exec /tmp/l300-04-lxc.json
```

ラボがモード 750 のホームフォルダーにあると、JSON のエラーが出力され、そのメッセージが原因を示します。`Failed to start container: lxc-start exited before startup finished; lxc-start: lxc-start: mxc-<ID>: ../src/lxc/utils.c: safe_mount: 1220 Permission denied - Failed to mount "<lab>/workload" onto …` と、その数行後の `lxc_setup: 4410 Failed to setup mount entries` です。失敗した実行は、コンテナーを残しませんでした。

## 片付け

インストールしたパッケージとビルドの出力を削除します。ラボのフォルダーで次を実行します。

```bash
rm -rf node/node_modules dotnet/bin dotnet/obj rust/target
```

Bubblewrap は何も残しません。各実行は 1 つのプロセスで、ネットワークの補助プロセスもそれと一緒に終わります。AppArmor の設定を解除した場合は、元に戻すか、ホストを再起動します。

```bash
sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=1
```

LXC は、ホストにもっと多くのものを残します。SDK は実行のたびにコンテナーを削除しますが、次のものは残ります。

| 残るもの | 場所 | 作ったもの |
|---|---|---|
| Alpine 3.23 のイメージ。GitHub のランナーでも WSL2 でも 3.4 MB | `/var/cache/lxc/download/alpine/3.23` | 最初の実行の `lxc-create` |
| AppArmor が有効なホストでは、実行したコンテナーごとの、コンパイル済みの AppArmor のプロファイル。失敗した実行の分も含む。ラボのワークフローの 19 個のコンテナーの後で 484 KB。WSL2 のカーネルは AppArmor を含むが有効にしておらず、そこでの実行では何も残らなかった | `/var/cache/lxc/apparmor` | LXC |
| MXC のアドレスの予約のフォルダーと、そのロック | `/var/lib/mxc-lxc-network` | MXC（[reserve-address.sh](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/reserve-address.sh#L14-L16)） |
| `dhcp-hostsfile=/var/lib/mxc-lxc-network/reservations` | `lxc-net` が使う dnsmasq のファイル。`lxc-net` にファイルがなければ、MXC が作る `/etc/lxc/dnsmasq.conf` | MXC。その後 `lxc-net` を再起動する（[reserve-address.sh](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/reserve-address.sh#L87-L99)、[reserve-address.sh](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/reserve-address.sh#L236-L302)） |
| `LXC_DHCP_CONFILE=/etc/lxc/dnsmasq.conf`（`lxc-net` に dnsmasq のファイルがなかった場合） | `/etc/default/lxc` の末尾 | MXC |
| ID マップ、`DOCKER-USER` のルールか `FORWARD` のポリシー、ホームフォルダーのモード | `/etc/subuid`、`/etc/subgid`、`/etc/lxc/default.conf`、ファイアウォール、`~` | 前提条件で変えたあなた |

ホストを破棄するか、変更を 1 つずつ元に戻します。MXC が `/etc/lxc/dnsmasq.conf` を作った GitHub のランナーでは、次のコマンドの後、ラボによる変更は何も残らず、`lxc-net` は動き続けていました。

```bash
sudo rm -rf /var/cache/lxc/download/alpine/3.23
sudo sed -i '\|^dhcp-hostsfile=/var/lib/mxc-lxc-network/reservations$|d' /etc/lxc/dnsmasq.conf
sudo grep -q '[^[:space:]]' /etc/lxc/dnsmasq.conf || sudo rm /etc/lxc/dnsmasq.conf
sudo sed -i '\|^LXC_DHCP_CONFILE=/etc/lxc/dnsmasq.conf$|d' /etc/default/lxc
sudo systemctl restart lxc-net
sudo rm -rf /var/lib/mxc-lxc-network
sudo sed -i '/^lxc\.idmap = [ug] 0 100000 65536$/d' /etc/lxc/default.conf
sudo sed -i '/^root:100000:65536$/d' /etc/subuid /etc/subgid
```

3 つ目のコマンドは、`/etc/lxc/dnsmasq.conf` にほかに何も残っていない場合だけ、ファイルを削除します。`lxc-net` が最初から dnsmasq のファイルを持っていた場合は、そのファイルから `dhcp-hostsfile` の行を削除してください。`100000:65536` 以外の範囲を予約した場合は、最後の 2 つのコマンドでその先頭の値を使います。

続けて、前提条件で変えたものを元に戻します。`DOCKER-USER` の 2 つのルールを加えた場合は、削除します。

```bash
sudo iptables -D DOCKER-USER -i lxcbr0 -j ACCEPT
sudo iptables -D DOCKER-USER -o lxcbr0 -m conntrack --ctstate RELATED,ESTABLISHED -j ACCEPT
```

Docker が設定したポリシーを変えた場合は `sudo iptables -P FORWARD DROP`、`chmod o+x ~` を実行した場合は `chmod o-x ~` を実行します。これらのコマンドは、空のフォルダー `/var/cache/lxc/download/alpine` と、AppArmor がプロファイルを作ったホストでは `/var/cache/lxc/apparmor` を残します。

LXC そのものを外すには、インストールで加わったパッケージを、設定ファイルも含めて削除（purge）します。`/var/log/apt/history.log` に一覧があります。WSL2 では、`lxc` と `busybox-static` で 40 個のパッケージが加わり、この削除で、そのすべてとシステムユーザー `dnsmasq` が消えました。残ったのは、パッケージのスクリプトやプログラムが作ったものです。グループ `rdma`、リースファイル `/var/lib/misc/dnsmasq.lxcbr0.leases`、空のフォルダーを含む `/var/cache/lxc`、それに `/run/lxc` と `/run/adduser` です（`/run` はディストリビューションの再起動で空になります）。これらは MXC ではなく、Ubuntu のパッケージによるものです。前からあったものでなく、ほかに使っているものがなければ、削除してかまいません。

## 学んだこと

- Bubblewrap は、ホスト自身のシステムフォルダーの中で、ワークロードをあなたのユーザーとして動かします。ケーパビリティはなく、新しい特権も得られず、seccomp フィルターが、新しいユーザー名前空間、一覧にないソケットのファミリー、io_uring、`clone3` を拒否します。root は要りません。
- LXC は、専用のルートファイルシステムを持つコンテナーの中で、ワークロードを root として動かします。MXC は、その root がホストの root に当たる場合は実行を拒否し、`net_admin` と `net_raw` を取り除きます。それ以外は LXC 自身の設定で決まります。
- どちらのバックエンドも、ポリシーにネットワークがなければすべての通信を拒否し、ルールが許可したものだけを外に出します。Bubblewrap は `slirp4netns` の後ろにある専用の名前空間で、LXC はホストのブリッジの後ろにあるコンテナーの名前空間で、これを行います。
- リゾルバーは異なります。Bubblewrap はホストのネームサーバーを使い、ホストのネームサーバーがすべてループバックなら slirp のフォワーダーを使います。LXC はブリッジの dnsmasq を使います。どちらでも、ポート 53 を許可しないポリシーでは DNS は拒否されます。
- `getAvailableBackends` は、実行の前に、ホストに何が足りないかを教えてくれます。`proxyEnforcement` のない Bubblewrap は、ネットワークを持つサンドボックスを動かせず、その理由を伝えます。
- LXC がホストに求めるものは、MXC の確認で分かるものより多くあります。ID マップ、ほかのユーザーが入れるフォルダー、ブリッジの通信を外に出す `FORWARD` チェーン、BusyBox です。`lxc-start` が失敗したとき、SDK はコンテナーが中止されたことしか伝えません。原因は `lxc-exec` で分かります。

## 次のラボ

- [L300-05](../L300-05-policy-tests/README.ja.md)：1 つのポリシーをすべての OS で確かめる。ネガティブテストと CI のマトリクス。
- [L400-01](../L400-01-agent-tool-sandbox/README.ja.md)：AI エージェントのシェルコマンドを MXC で実行する。
- [L400-02](../L400-02-mcp-server-sandbox/README.ja.md)：ローカルの MCP サーバーをサンドボックスで動かす。

## 検証の記録

| 項目 | 値 |
|---|---|
| 日付 | 2026-12-24。WSL2 の LXC は 2026-12-27 |
| WSL2 の Bubblewrap | WSL2（WSL 3.1.0.0、カーネル 6.18.64.2-microsoft-standard-WSL2）の Ubuntu 24.04.1 LTS、x64。bwrap 0.9.0、slirp4netns 1.2.1。Node.js 24.13.1、.NET SDK 10.0.107、Rust 1.100.1。`sudo` が使えなかったので、OpenSSL のヘッダーは、[L100-03](../L100-03-sdk-quickstart/README.ja.md#検証の記録) と同じく、展開した `libssl-dev` のパッケージから取った。ネームサーバーは Windows のホストの `172.28.80.1` で、AppArmor の設定はない |
| CI の Bubblewrap | GitHub の `ubuntu-24.04` のランナー（Ubuntu 24.04.5 LTS、カーネル 7.0.0-1020-azure、bwrap 0.9.0、slirp4netns 1.2.1、Node.js 24.22.3）と `ubuntu-22.04` のランナー（Ubuntu 22.04.5 LTS、カーネル 6.8.0-1077-azure、bwrap 0.6.1、slirp4netns 1.0.1、Node.js 24.24.0）。Rust 1.100.1。どちらも `127.0.0.53` しかなかったので、サンドボックスは `10.0.2.3` を使い、DNS についての警告が出た。24.04 では、`kernel.apparmor_restrict_unprivileged_userns` を解除する前の実行で、[手順が失敗したとき](#手順が失敗したとき)の 1 行目のメッセージが出た |
| WSL2 の LXC | 上の WSL2 のディストリビューション。実行のために `lxc` 1:5.0.3-2ubuntu7.3（LXC 5.0.3）と `busybox-static` 1:1.36.1-6ubuntu3.1 を入れた。Docker 29.2.1 があり、`FORWARD DROP` を設定していた。`sudo` が使えなかったので、`wsl.exe -d Ubuntu-24.04 -u root` で root として実行した。ユーザーがすでに `100000:65536` を持っていたので、root には `165536:65536` を割り当てた。ホームフォルダーのモードが 750 なので、ラボは `/var/tmp` にコピーした。次の順に実行した。`DOCKER-USER` のルールを加える前に TypeScript のプログラム（手順 15 は `1.1.1.1 blocked; 1.0.0.1 blocked` を示した）。[前提条件](#前提条件)の 2 つのルール。手順 5 のとおりに各プログラム。3 つの言語すべてで検証スクリプト。最後に、`165536` を使った[片付け](#片付け)のコマンド、ルールとラボのコピーの削除、40 個のパッケージの削除（purge）、purge の後に残ったものの削除。インストールの前とこれらの後に、同じ方法でホストの状態を記録した（パッケージの一覧からファイアウォールのルールまで、同じ 48 の項目）。2 つの記録の違いは、記録した時刻のほかは、Docker のパケットのカウンター、apt のログ、一時フォルダーだけだった。一時フォルダーでは、実行のために作ったフォルダーがなくなり、関係のないサービスが自分のフォルダーを作っていた |
| CI の LXC | GitHub の `ubuntu-24.04` のランナー（カーネル 7.0.0-1020-azure）。LXC 5.0.3、Node.js 24.22.3、Rust 1.100.1。`busybox-static` は最初から入っていて、Docker の `FORWARD DROP` があった。ワークフローは次の順に実行した。ID マップなしで TypeScript のプログラム。モード 750 のホームフォルダーにラボを置いて検証スクリプトと、同じ許可で `lxc-exec`。`FORWARD DROP` の下で検証スクリプト。3 つの言語すべてで検証スクリプト。手順 5 のとおりに各プログラム。最後に[片付け](#片付け)のコマンドと、ラボによるものが残っていないことの確認 |
| LXC がない場合 | 2026-12-24 に、LXC が入っていなかった WSL2 で、`lxc` を指定した TypeScript のプログラム（[手順が失敗したとき](#手順が失敗したとき)の行） |
| SDK | `@microsoft/mxc-sdk` 1.3.0、`Microsoft.Mxc.Sdk` 1.3.0、`mxc-sdk` 1.3.0 |
| 検証スクリプト | WSL2 の Bubblewrap：32 件成功。プログラムがビルド済みの状態で、3 つの言語で 29 秒。CI の Bubblewrap：各ランナーで 32 件成功。CI の LXC：22 件成功、注記 6 件。ビルドを含めて 93 秒。WSL2 の LXC：22 件成功、注記 6 件。TypeScript と Rust のプログラムがビルド済みの状態で 59 秒。C# のプログラムは、スクリプトがビルドし直す。Windows 11（Node.js 24.24.0、.NET SDK 10.0.405）：4 件成功。TypeScript と C# のプログラムがメッセージを出して止まった。Rust は、その PC に Rust のツールチェーンがないため飛ばした |
| 変更した記録 | 実際の実行の記録を変更し、プログラムを実行せずにスクリプトを確かめた。WSL2 の Bubblewrap の記録では、32 件の変更を試した。スクリプトが検出すべき 28 件はどれも、そのためのチェックが想定どおりの理由で失敗し、通るべき 4 件（`python3` がない、別のリリースの別のユーザー、`127.0.0.53` で名前を解決するホスト、CRLF の改行）は通った。リゾルバーをすでに固定している両方のランナーの記録では、28 件の変更が当てはまり、検出すべき 25 件は同じように失敗し、通るべき 3 件は通った。ランナーの LXC の記録では、13 件の変更のうち 11 件を検出し、通るべき 2 件（ブリッジの別のアドレス、ほかのユーザーが入れないフォルダーがあるのにプローブが動いた場合）は通った。Windows の記録では、5 件の変更のうち 4 件を検出し、CRLF で終わるメッセージは通った。LXC の失敗のうち 2 件は、実際に失敗した実行でも確かめた。モード 750 のホームフォルダーと、`FORWARD DROP` である |
| 検証していないこと | AArch64。ユーザー名前空間を許す AppArmor のプロファイル。使い続けるホストに入れたままにした LXC。出ていくインターフェイスも指定した `DOCKER-USER` のルール。Docker の `ip-forward-no-drop`。BusyBox のないホスト。`slirp4netns` がない場合（確かめたのは壊れた場合だけ）。下位 ID を予約した root での Bubblewrap。Windows での Rust のプログラム。AppArmor のキャッシュの削除 |
