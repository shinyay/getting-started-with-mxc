# WSLc

[English](../../en/architecture/06-wslc.md) | 日本語

> **レベル：** L300〜L400 · **読む時間：** 約 20 分 · **対象：** MXC v1.3.0

このページでは、WSL のコンテナー SDK を通して Windows 上で Linux コンテナーを実行する WSLc バックエンドを説明します。扱うのは次の 5 点です。必要なもの。1 回の実行とライフサイクルの違い。ライフサイクルにデーモンが必要な理由。3 つのネットワークモードと組み込みプロキシの仕組み。拒否されるポリシー。WSLc のリクエストを実行したことがあり、その内側で何が起きているかを知りたい読者を想定しています。WSL のインストールは [05 MXC の環境の準備](../05-setup.md#手順-1ホストを確かめる) を、ポリシーのフィールドは [アーキテクチャ 03（ポリシーモデル）](03-policy-model.md) を、ライフサイクルを持つもう 1 つの Windows のバックエンドは [アーキテクチャ 05（IsolationSession）](05-isolationsession.md) を参照してください。

## 必要なもの

WSLc は安定版のバックエンドで、実験的な機能を有効にする指定は要りません。ただし、ビルドに `wslc` feature が含まれている必要があります（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L7-L10)）。ホストには次の 3 つが必要です（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L12-L19)）。

| 必要なもの | 詳細 |
|---|---|
| WSL 3.0.5 以降 | v1.1.0 では、WSLc のセッションと組み込みプロキシのためにこのバージョンへの更新を求めています（[v1.1.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.1.0)） |
| WSLC SDK | `wslcsdk.dll` を、実行中の実行ファイルと同じフォルダーに置きます。WSLc を使うときだけ読み込まれます（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L110-L112)） |
| コンテナーイメージ | レジストリ、イメージストアにあるもの、またはローカルの tar |

MXC は Windows のバージョンを自分では確かめません。足りないものは SDK の `WslcGetMissingComponents()` が報告します（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L23-L32)）。イメージはまずストアから探します。動作が確認されているレジストリは DockerHub、`mcr.microsoft.com`、`ghcr.io`、`quay.io` です（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L486-L505)）。このページで使った PC では、`wsl.exe --version` が次のように出力しました（ほかの行は省略しています）。

```text
WSL version: 3.1.0.0
Kernel version: 6.18.64.2-1
Windows version: 10.0.26300.10191
```

## 1 回の実行：すべてを 1 つのプロセスの中で行う

作成して実行する（1 回の）リクエストは、`containerId` の名前で WSL のセッション（ユーティリティ VM）を作ります。`containerId` を省略した場合の名前は `mxc-wslc-<uuid>` です（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L395-L402)）。セッションは `wxc-exec` のプロセスに属するため、実行の終わりにプロセスが終了するとコンテナーも削除されます。`lifecycle.destroyOnExit: false` が拒否されるのはこのためです（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L821-L830)）。1 回の実行では、イメージストアとして `%TEMP%\mxc-wslc-sessions` を使います（[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L480-L481)）。

次のリクエストには `network` セクションがないため、コンテナーはネットワークから切り離された状態で動きます。

```json
{
  "version": "1.0.0",
  "containment": "wslc",
  "process": {
    "commandLine": "uname -sr; head -2 /etc/os-release; id; (wget -q -T 5 -O - https://api.github.com/zen && echo NET-OK) || echo NET-BLOCKED",
    "timeout": 600000
  },
  "wslc": {
    "image": "alpine:latest"
  }
}
```

2026-12-22 の出力です（終了コード 0、約 90 秒）。

```text
Linux 6.18.64.2-microsoft-standard-WSL2
NAME="Alpine Linux"
ID=alpine
uid=0(root) gid=0(root) groups=0(root),0(root),1(bin),2(daemon),3(sys),4(adm),6(disk),10(wheel),11(floppy),20(dialout),26(tape),27(video)
NET-BLOCKED
wget: bad address 'api.github.com'
```

カーネルは WSL2 のカーネルで、ワークロードは `alpine` の既定のユーザーである root として動いています。ユーザーはイメージで決まります。[L300-03](../../../workshops/L300-03-wslc/README.ja.md#3-出力を読む) では、`curlimages/curl` のライフサイクルのコマンドは `curl_user`（uid 100）で動きました。ネットワークがないため、名前解決も失敗します。

## ライフサイクル：デーモンがコンテナーを動かし続ける

WSLC SDK には、別のプロセスからセッションにつなぎ直す仕組みがありません。セッションは、それを作ったプロセスに属します（[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L22-L28)）。そのため、別々の `wxc-exec` の呼び出しは、名前付きパイプでユーザーごとのデーモン `wxc-wslc-daemon.exe` と通信します。SDK を呼び出して stdio を送り返すのはこのデーモンで、Windows Sandbox のデーモンと同じ仕組みです（[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L35-L41)）。ソースは [`src/mxc-sdk/src/bin/wslc_daemon/`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/bin/wslc_daemon) にあります。1 つのデーモンが複数のセッションを持ち、300 秒間使われないとすべてを終了します（[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L51-L54)、[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L846)）。

動いているデーモンが見つからないと、クライアントは、自分が読み込んだ MXC のネイティブモジュールのフォルダーから `wxc-wslc-daemon.exe` を起動します。そのフォルダーは、`wxc-exec.exe` のフォルダー、npm のパッケージの `bin\x64`、NuGet のパッケージのネイティブのフォルダー、Rust のプログラムのフォルダーのどれかです。ただし、Rust のプログラムのフォルダーには、Cargo はデーモンを置きません（[daemon_client.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_client.rs#L20-L25)、[daemon_client.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_client.rs#L726-L742)、[05 環境の準備](../05-setup.md#rustバックエンドはビルド時の-feature-で選ぶ)）。デーモンは、パイプで待ち受けを始めると `%TEMP%\mxc-wslc\state-aware\daemon.json` を公開し、終了するときに削除します（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/wslc_daemon/main.rs#L17-L21)、[daemon_record.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_record.rs#L81-L104)）。同じユーザーのクライアントはどれも、この記録でデーモンを見つけます。デーモンをどのフォルダーから起動したかは関係ありませんが、プロトコルのバージョン（v1.3.0 では 13）は同じである必要があります（[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L823-L826)、[daemon_protocol.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_protocol.rs#L58)）。使われていないとは、コンテナーがなく、処理中の要求もなく、前回の確認から新しい接続もない状態のことで、確認は 15 秒ごとに行われます（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/wslc_daemon/main.rs#L208-L217)）。2026-12-24 に [L300-03](../../../workshops/L300-03-wslc/README.ja.md#3-出力を読む) で、3 つの SDK と `wxc-exec` からこの動きを確かめました。デーモンは、最後の実行が終わってから 314〜321 秒後に終了しました。

| フェーズ | デーモンが行うこと |
|---|---|
| provision | セッションを用意し、イメージを解決し、サンドボックスのネットワークまたはプロキシを作ってから、プロセスを生かし続ける init プロセス付きでコンテナーを作る。コンテナーは **起動しない** |
| start | `WslcStartContainer` |
| exec | 動いているコンテナーの中で `WslcCreateContainerProcess`。タイムアウトで終了するのはプロセスで、コンテナーではない |
| stop | `WslcStopContainer` |
| deprovision | `WslcDeleteContainer` の後、サンドボックスのプロキシのコンテナーとネットワークを削除する。セッションは次の provision のために残る |

出典：[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L441-L450)。ID の形式は `wslc:<16 進数 32 桁>` です（[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L428)）。バックエンドをまたいだライフサイクルは [10 ライフサイクルと入出力](10-lifecycle-and-io.md)で扱います。

### ストアのスロット

セッションのイメージは、`storage.vhdx` を入れたホストのフォルダーであるストアに置かれます。デーモンは `%TEMP%\mxc-wslc-sessions` ではなく、プールからストアを借ります（[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L464-L482)）。

```text
%LOCALAPPDATA%\mxc\wslc-store-slots\slot-0, slot-1, …
```

セッションは、空いているスロットのうち番号が最も小さいものを使います。2 種類のストアを分けているのは、1 つのストアの VHDX には同時に 1 つのセッションしか入れないためです。以前、デーモンが 1 回の実行用のストアを使っていたときには、1 回の実行が `0x80070020` で失敗していました（[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L488-L491)）。外向きの通信の既定が拒否なら、スロットにキャッシュされていないイメージは拒否されます。組み込みプロキシを使う場合も同じですが、メッセージは常に `WSLC isolated provision refused` で始まります（[image.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/image.rs#L817-L828)）。`wxc-exec.exe --setup-wslc --image alpine:latest --wslc-daemon-slots 1` でスロットに事前にイメージを入れておきます（[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L500-L511)）。このページで使った PC では以前の実行で `slot-0` がすでにあったため、次の切り離された状態での provision でもイメージが見つかりました。

### ライフサイクルの実行例

provision では、イメージとネットワークの状態を決めます。この例ではすべてを拒否しています。

<!-- mxc-config: phase=provision -->
```json
{
  "version": "1.0.0",
  "containment": "wslc",
  "network": {
    "egress": {
      "default": "deny"
    },
    "ingress": {
      "default": "deny",
      "hostLoopback": "deny"
    }
  },
  "wslc": {
    "provision": {
      "image": "alpine:latest"
    }
  }
}
```

1 回目の exec でファイルを書き、2 回目でそれを読み返します。

<!-- mxc-config: phase=exec -->
```json
{
  "process": {
    "commandLine": "echo state > /tmp/state.txt; cat /tmp/state.txt; hostname"
  },
  "version": "1.0.0"
}
```

<!-- mxc-config: phase=exec -->
```json
{
  "process": {
    "commandLine": "cat /tmp/state.txt && echo STATE-KEPT"
  },
  "version": "1.0.0"
}
```

start、stop、deprovision では `{ "version": "1.0.0" }` を使います。2026-12-22 の 6 つの呼び出しの出力を順に示します（provision が約 79 秒、start が 1.9 秒、exec がそれぞれ約 1 秒、stop が 11.4 秒、deprovision が 0.5 秒）。

```text
{"result":{"sandboxId":"wslc:f4d8939cfafa4742a7aae63e75ea22f5"}}
{"result":{}}
state
589f227d7f8a
state
STATE-KEPT
{"result":{}}
{"result":{}}
```

2 回目の exec で 1 回目のファイルが見えたので、呼び出しの間もコンテナーは動き続けていました。`wxc-wslc-daemon.exe` は provision で起動し、アイドルのタイムアウトで終了するまでそのままにしました。

## ネットワーク

ネットワークの状態は、provision（または 1 回の実行の開始時）にポリシーから決まります（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L522-L528)、[policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/policy.rs#L184-L209)）。

| モード | 条件 | コンテナーが得るもの |
|---|---|---|
| 切り離し（`None`） | 外向き、内向き、ホストのループバックがすべて `deny` か省略で、allow のルール、ポートマッピング、プロキシがない | ネットワークなし |
| ブリッジ | 3 つすべてが `allow` で、外向きの規則がない | セッションの NAT ネットワーク。フィルターなし |
| 組み込みプロキシ（`Proxied`） | それ以外のすべての組み合わせ | プロキシだけが外への出口になる内部ネットワーク |

イメージの取得はホストのネットワークで行うため、外向きの既定が `allow` のときだけ許可されます（[policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/policy.rs#L131-L143)）。それ以外では、ストアにないイメージは、コンテナーを作る前に `policy_validation` で拒否されます。メッセージは `WSLC image '<name>' is not cached, and this sandbox's egress default is deny` です（[image.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/image.rs#L986-L995)、[image.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/image.rs#L829-L840)、[error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/error.rs#L44)）。先に `wxc-exec.exe --setup-wslc --image <イメージ>` で、1 回の実行用のストアにイメージを入れておいてください（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L126-L131)）。このページで使った PC でも、2026-12-21 の最初の切り離された状態での実行はこの理由で拒否され、`--setup-wslc --image alpine:latest` の後に動きました。このページの切り離しとプロキシの例は、`alpine:latest` と `curlimages/curl:latest` が `%TEMP%\mxc-wslc-sessions` に入った状態で実行しました。

ライフサイクルでは、ブリッジのサンドボックスごとに専用のネットワーク `mxc-wslc-net-<key>` が、`10.231.0.0/16` の中で空いている最も小さい `/24` に作られます。そのため、1 つのセッションに入るブリッジのサンドボックスは最大 256 個です（[v1.2.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.2.0)、[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L138-L140)）。プロキシを使うサンドボックスは `/24` を 2 つ使うため、1 つのセッションに入るのは最大 128 個です（[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L194)）。

### 組み込みプロキシ

v1.1.0 で 1 回の実行の TCP/IPv4 の外向きの通信向けにプロキシが追加されました。v1.2.0 ではライフサイクル、既定値の混在、ポートマッピング、独自のプロキシ、ホストのループバックにも使えるようになりました（[v1.1.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.1.0)、[v1.2.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.2.0)）。MXC は、ワークロードの隣に 2 つのネットワークとゲートウェイのコンテナーを作ります（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L547-L562)、[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L609-L611)）。

<!-- figure:A06 -->
![図 A06：プロキシのモードでは、ワークロードの出口はゲートウェイだけになる](../../../assets/figures/ja/wslc-proxy.svg)

<details>
<summary>図 A06 の説明</summary>

WSLc の組み込みプロキシを、左のワークロード、中央のゲートウェイ、右の外向きのネットワークの 3 つで示した図。左のワークロードのコンテナーは、内部ネットワーク 10.231.1.0/24 だけにつながる。外への経路がなく、NET\_RAW を外してあり、HTTP\_PROXY と HTTPS\_PROXY は 10.231.1.254:3128、読み取り専用の resolv.conf はゲートウェイを指す。文書によれば、hostLoopback が allow なら、host.wslc.internal（10.231.1.3）でゲートウェイ経由で Windows の 127.0.0.1 に届く。左から中央へ「CONNECT で頼む」の矢印。中央の強調した箱はゲートウェイのコンテナーで、10.231.1.254:3128 のプロキシと DNS。IPv4 の CIDR とポートで TCP を絞り、deny が allow に勝ち、ループバック、リンクローカル、マルチキャスト、10.231.0.0/16 は常に拒否する。中央から右へ「許可した先だけ」の矢印。右の外向きのネットワークは 10.231.0.0/24 で、NAT でインターネットにつながる。ここにつながるのはゲートウェイだけ。ゲートウェイは、何かを許可したときだけ DNS を転送し、DNS は外向きの規則の対象外。この PC では curl が、許可した先で 200、拒否した先で 000 を返した。図のアドレスは 1 回の実行のもので、ライフサイクルでは、空いている /24 をサンドボックスごとに 2 つ使う。下の赤い帯は、プロキシや CONNECT を使わないクライアントは失敗すること。この PC では、許可したアドレスへの nc は止まり、BusyBox の wget は HTTP 400 を受け取った。wget の原因は確かめていない（2026-12-22）。DNS の問い合わせからデータが漏れうることは既知の問題。

</details>
<!-- /figure:A06 -->

- ワークロードは内部ネットワーク（`10.231.1.0/24`）だけに参加し、`NET_RAW` を外されます。ゲートウェイを指す読み取り専用の `resolv.conf` が渡されます。MXC は、`HTTP_PROXY`、`HTTPS_PROXY`、`ALL_PROXY`、`FTP_PROXY` の大文字と小文字の 8 つの環境変数に `http://10.231.1.254:3128` を設定します（[proxy_env.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/proxy_env.rs#L62-L76)）。さらに `NODE_USE_ENV_PROXY=1` を加え（[egress_gateway.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/egress_gateway.rs#L436-L444)）、ホストのループバックを許可したときは `NO_PROXY` に `host.wslc.internal` を設定します（[process_env.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/process_env.rs#L90-L106)）。ガイドが挙げているのは `HTTP_PROXY` と `HTTPS_PROXY` とその小文字の形だけです（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L557-L559)）。2026-12-24 に [L300-03](../../../workshops/L300-03-wslc/README.ja.md#3-出力を読む) で、ライフサイクルのコンテナーでこれらをすべて表示しました。
- ゲートウェイは、外向きのネットワーク `mxc-wslc-gw-<key>-egress`（`10.231.0.0/24`）にもつながり、この NAT のネットワークを通って外に出ます。ワークロードがここにつながることはありません（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L545-L555)）。
- ゲートウェイは TCP を IPv4 の CIDR とポートでフィルターします。`deny` は `allow` より優先され、ループバック、リンクローカル、マルチキャスト、`10.231.0.0/16` は常に拒否されます。プロキシの環境変数を無視するクライアントは、`CONNECT` を使うように設定する必要があります（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L566-L572)）。
- DNS は、何かが許可されているときだけ転送され、外向きの規則の対象外です。DNS の問い合わせを通じてデータが漏れることは、既知の問題としてガイドに挙げられています（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L574-L583)）。
- ゲートウェイは静的にリンクした musl のバイナリで、`mxc-wslc-gateway.tar` として `wslcsdk.dll` の隣に同梱されます。ビルド時にはイメージ ID が確認されます（[ゲートウェイのイメージ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/build-and-test/wslc-gateway-image.md?plain=1#L5-L18)）。
- ライフサイクルでは、provision でプロキシが作られ、stop で止まるのはワークロードだけで、deprovision でワークロード、プロキシ、そのネットワークが削除されます（[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L185-L188)）。プロキシを使うサンドボックスは、`10.231.0.0/16` から空いている `/24` を 2 つずつ使います。この範囲はブリッジ型のサンドボックスと共有するため、1 つのセッションでプロキシを使うサンドボックスは最大 128 個です。プロキシは、それぞれの内部ネットワークの `.254` に置かれます。つまり、上のアドレスは 1 回の実行のものです（[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L190-L194)）。

次のリクエストは、実行中に `api.github.com` が解決された 2 つのアドレスへの TCP 443 を許可し、それ以外をすべて拒否します。`curlimages/curl` は `HTTPS_PROXY` に従います。

```json
{
  "version": "1.0.0",
  "containment": "wslc",
  "process": {
    "commandLine": "for u in https://api.github.com/zen https://www.microsoft.com/; do code=$(curl -s -o /dev/null -w \"%{http_code}\" -m 10 \"$u\"); echo \"$u -> $code\"; done",
    "timeout": 600000
  },
  "network": {
    "egress": {
      "default": "deny",
      "allow": [
        {
          "to": [
            {
              "cidr": "20.27.177.116/32"
            },
            {
              "cidr": "20.29.134.17/32"
            }
          ],
          "ports": [
            {
              "port": 443,
              "protocol": "tcp"
            }
          ]
        }
      ]
    },
    "ingress": {
      "default": "deny",
      "hostLoopback": "deny"
    }
  },
  "wslc": {
    "image": "curlimages/curl:latest"
  }
}
```

2026-12-22 の出力です（終了コード 0）。`000` は curl が応答を受け取れなかったことを表します。

```text
https://api.github.com/zen -> 200
https://www.microsoft.com/ -> 000
```

同じ日に同じ状態で試したほかの 2 つのクライアントは、異なる結果になりました。

| クライアント | 結果 | 理由 |
|---|---|---|
| 許可したアドレスのポート 443 への `nc -z` | `BLOCKED-443` | raw ソケットはプロキシの環境変数を通らず、内部ネットワークには外への経路がありません。設計でも、こうした接続は失敗するとしています（[設計 1462](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1462-wslc-builtin-proxy/README.md?plain=1#L50-L52)） |
| `alpine` の BusyBox `wget` | 両方の URL で `HTTP/1.1 400 Bad Request` | ゲートウェイは、解釈できないリクエストと、`CONNECT` でも絶対形式の `http://` の URL へのリクエストでもないリクエストに 400 を返します（[proxy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wslc_gateway/src/proxy.rs#L131-L178)）。そのため、BusyBox `wget` は HTTPS のリクエストを別の形で送ったと考えられます。リクエストそのものは記録していません |

拒否されたリクエストについて、`[WSLC][gateway]` の行はコンソールに表示されませんでした。ガイドには、実行ログに表示されると書かれています（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L601-L602)）。

### ホストのループバック、ポートマッピング、独自のプロキシ

- **ホストのループバック。** `hostLoopback: "allow"` にすると、`host.wslc.internal`（`10.231.1.3`）からゲートウェイを通して Windows の `127.0.0.1` 上の TCP サービスに届きます。ゲートウェイには `NET_ADMIN` と WSL 3.0.5 が必要です（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L606-L622)）。2026-12-24 に [L300-03](../../../workshops/L300-03-wslc/README.ja.md#3-出力を読む) で、プロキシを使うライフサイクルのコンテナーから、この方法でプログラムのサーバーに接続しました。
- **ポートマッピング。** TCP だけです。プロキシを使う場合、マッピングはゲートウェイに設定され、ゲートウェイがワークロードに中継します。`network.ingress` の指定にかかわらず Windows の `127.0.0.1` だけで待ち受け、開ける接続はマッピングごとに最大 512 です（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L414-L423)）。そのため、ポートマッピングのほかは切り離された状態のコンテナーも、プロキシを使って動きます（[policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/policy.rs#L25-L26)）。2026-12-24 に [L300-03](../../../workshops/L300-03-wslc/README.ja.md#3-出力を読む) で、3 つの SDK から、そうした 1 回の実行のコンテナーのポート 8080 を Windows の `127.0.0.1` の空いているポートにマッピングしました。ライフサイクルでは、ガイドはポートマッピングを `wslc.provision.portMappings` に書いており、これにはスキーマ `1.1.0-alpha` が必要です（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L425-L426)）。SDK の型付きのプロビジョニングのリクエストにはポートマッピングがなく、こちらは実行していません。
- **独自のプロキシ。** `runtimeConfig.networkProxy` を指定すると、ワークロードのプロキシの環境変数は代わりに指定したプロキシを指します（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L557-L558)）。外向きの規則とは組み合わせられません（[policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/policy.rs#L66-L70)）。

### 設計の状態

設計 1462（組み込みプロキシ）は、実装の PR が並び、v1.1.0 と v1.2.0 でプロキシが出荷された後も「Status: Proposed」のままです（[設計 1462](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1462-wslc-builtin-proxy/README.md?plain=1#L5-L12)）。プロキシを使う条件の表は、上のモードの表と一致します（[設計 1462](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1462-wslc-builtin-proxy/README.md?plain=1#L74-L79)）。ホスト名によるフィルターと、DNS 以外の外向きの UDP は対象外です（[設計 1462](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1462-wslc-builtin-proxy/README.md?plain=1#L61-L68)）。

設計 1763 は、ポートマッピングが Windows の LAN のアドレスで待ち受けられるように、省略可能な `windowsAddress` を提案しています。状態は「Proposed」、実装は「Not started」です。v1.3.0 の機能ではなく、提案として扱ってください（[設計 1763](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1763-wslc-lan-port-mappings/README.md?plain=1#L5-L16)）。

## ポリシー

WSLc は filesystem、UI、network の順に確かめ、そのフェーズでデーモンが適用できない指定を拒否します（[policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/policy.rs#L4-L30)、[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L751-L760)）。

| フィールド | 1 回の実行と provision | 後のフェーズ |
|---|---|---|
| `readwritePaths` / `readonlyPaths` | ボリュームとしてマウント。`C:\workspace` は `/mnt/c/workspace` になる | 拒否（provision で固定） |
| `deniedPaths` | 単独なら受け付ける（一覧にないパスはそもそもマウントされない）。マウントしたパスの下にあると拒否 | 拒否 |
| `network` | 切り離し、ブリッジ、プロキシのどれかを選ぶ | 拒否（provision で固定） |
| `ui` | 拒否 | 拒否 |
| `lifecycle` | 1 回の実行では `destroyOnExit: true` だけ。ライフサイクルでは拒否 | 拒否 |

- **UI。** 確かめるのは値ではなく、指定があるかどうかです。すべてを禁止する `ui` を明示しても、指定がない場合と区別できないため、`ui` セクションはどれも拒否されます（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L811-L819)）。
- **ファイルシステム。** マウントは上のドライブパスの対応に従います。1 回の実行の `process.cwd` も同じように変換され、`exec` では `/work` のようなコンテナー内のパスを指定します（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L736-L757)）。
- **環境変数。** 既定はイメージ自身の `ENV` です。`inheritDefaultEnv` なしで `process.env` を指定すると、それに置き換わります（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L761-L775)）。

## 検証した内容

| 内容 | 環境 | 結果 |
|---|---|---|
| `wsl.exe --version` と、切り離された状態での 1 回の実行のリクエスト | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64、wxc-exec v1.3.0、WSL 3.1.0.0 | 2026-12-22 に確認。結果はこのページのとおり |
| 許可した宛先と拒否した宛先での組み込みプロキシ（`curl`、`nc`、BusyBox `wget`） | 同上 | 2026-12-22 に確認。結果はこのページのとおり |
| ライフサイクルの provision、start、2 回の exec、stop、deprovision | 同上 | 2026-12-22 に確認。結果はこのページのとおり |
| TypeScript、C#、Rust の SDK からの、1 回の実行でのポートマッピング、ホストのループバック、組み込みプロキシを使うライフサイクル | 同上。Node.js 24.24.0、.NET SDK 10.0.405、GitHub Actions でビルドした Rust のプログラム | 2026-12-24 に [L300-03](../../../workshops/L300-03-wslc/README.ja.md#検証の記録) で確認 |
| ブリッジのネットワーク、ライフサイクルでのポートマッピング、独自のプロキシ | — | 実行していない。文書の記述による |

## まとめ

| 項目 | 押さえること |
|---|---|
| 必要なもの | WSL 3.0.5 以降、実行ファイルの隣の `wslcsdk.dll`、レジストリ、ストア、tar のいずれかから得るイメージ |
| 1 回の実行 | 1 つのプロセスがセッションを持つ。ストアは `%TEMP%\mxc-wslc-sessions` |
| ライフサイクル | `wxc-wslc-daemon.exe` がセッションを持つ。provision は停止したコンテナーを作る。ストアのスロットは `%LOCALAPPDATA%\mxc\wslc-store-slots` の下 |
| ネットワークモード | すべて拒否なら切り離し、すべて許可ならブリッジ、それ以外は組み込みプロキシ |
| 組み込みプロキシ | `10.231.1.254:3128` で、TCP を IPv4 の CIDR とポートでフィルターする。クライアントはプロキシの環境変数か `CONNECT` を使う必要がある |
| ポリシー | `ui` は指定があるだけで拒否。ファイルシステムは provision でマウントし、その後は固定 |

## 次のステップ

- [アーキテクチャ 05：IsolationSession](05-isolationsession.md)：ライフサイクルを持つもう 1 つの Windows のバックエンド
- [アーキテクチャ 07：Linux のバックエンド](07-linux-backends.md)：Linux ホストでの Bubblewrap と LXC
- [03 封じ込め方式の選び方](../03-choosing-containment.md#バックエンドの一覧)：バックエンドを比べる
