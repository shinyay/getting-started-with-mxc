# macOS のバックエンド

[English](../../en/architecture/08-macos-backend.md) | 日本語

> **レベル：** L300〜L400 · **読む時間：** 約 15 分 · **対象：** MXC v1.3.0

このページでは、Seatbelt バックエンドが macOS でワークロードをどう封じ込めるかを説明します。実行の始まり方、生成されるサンドボックスのプロファイルの中身と並び順、それを変える設定、プロセスの後片付け、Seatbelt での Learning Mode を扱います。macOS 向けのポリシーを書く人や、バックエンドのコードを読む人を想定しています。先に[基本概念](../02-core-concepts.md#既定で拒否とバックエンドが用意するもの)を、全バックエンド共通のフィールドについては[ポリシーモデル](03-policy-model.md)を読んでおいてください。**このガイドには macOS のハンズオンラボがなく、このページの内容は Mac で実行していません。** すべて MXC v1.3.0 のアップストリームのドキュメントとコードに基づいています。

## 概要

| 項目 | Seatbelt |
|---|---|
| 実行ツール | `mxc-exec-mac`（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L12)） |
| `containment` の値 | `"seatbelt"`。契約は `1.0.0` 以降（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L13-L14)） |
| ホスト | macOS 15（Sequoia）以降。root、デーモン、インストールは不要（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L15)） |
| 境界 | プロセスツリー。名前付きのコンテナーもライフサイクル操作もありません（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L16)） |
| 強制するもの | 生成されたプロファイルを通じた macOS カーネル（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L17)） |
| 状態 | 本番用。実験的なバックエンドの一覧には入っていません（[experimental.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/experimental.rs#L40-L55)） |

## 実行の流れ

MXC は JSON のポリシーを Seatbelt のプロファイルに変換し、`fork()` と `exec()` の間で `sandbox_init()` を使って適用します。プロファイルは文字列として渡すので、一時ファイルは作りません（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L19-L23)）。

```mermaid
sequenceDiagram
    participant Host as mxc-exec-mac または SDK
    participant PB as profile_builder.rs
    participant Child as 子プロセス
    Host->>PB: ExecutionRequest（ポリシー）
    PB-->>Host: プロファイル文字列（TinyScheme）
    Host->>Child: fork()
    Child->>Child: pre_exec で sandbox_init(profile)
    Child->>Child: /bin/sh -c <command> を exec
    Note over Child: プロファイルはプロセスツリー全体に適用される
```

1. `profile_builder.rs` が要求を `sandbox_init()`（または `sandbox-exec -p`）向けの TinyScheme のプロファイル文字列に変換します（[profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L4-L5)）。
2. ランナーが fork します。子プロセスは `Command::pre_exec` の中で、fork 前に確保した C 文字列を渡して `sandbox_init()` を呼び、`/bin/sh -c <script>` を exec します（[seatbelt_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/seatbelt_runner.rs#L1070-L1080)、[seatbelt_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/seatbelt_runner.rs#L239)）。
3. 子プロセスは親の Mach ブートストラップ名前空間をそのまま引き継ぎます。そのため、コマンドラインツールも GUI アプリも必要なシステムサービスに到達できます（[seatbelt_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/seatbelt_runner.rs#L4-L14)）。

このコードを読むときに押さえておきたい点が 2 つあります。`sandbox_init` は macOS のヘッダーで 10.8 から非推奨とされていますが、今も同梱されています。そこで MXC は、使う前に `dlsym` で存在を確かめます（[seatbelt_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/seatbelt_runner.rs#L109-L117)）。また、`sandbox_init` は正式には async-signal-safe ではありませんが、`fork()` と `exec()` の間で呼ばれます。Chromium などほかの macOS サンドボックスも同じ方法を使っている、とコードに注記があります（[seatbelt_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/seatbelt_runner.rs#L983-L993)）。

実行ツール `mxc-exec-mac` のコマンドラインは `lxc-exec` にそろえてあり、macOS 以外ではエラーを表示して終了コード 1 で終わります（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/mxc_darwin/src/main.rs#L4-L10)）。指定できるのは、設定ファイルのパス、`--config`、`--config-base64`、`--debug`、`--experimental`、`--dry-run`、`--log-file`、`--audit` です（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/mxc_darwin/src/main.rs#L29-L65)）。

## 生成されるプロファイル

### 形と並び順

プロファイルは既定で拒否し、ベースラインとポリシーの許可を加え、最後にポリシーの拒否を置きます。Seatbelt では同じ操作に対して最後に一致した規則が勝つので、末尾の拒否がそれより前の許可に優先します（[profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L10-L26)）。

```text
(version 1)
(deny default)
;; baseline allow rules required for any process to start ...
;; policy-derived allow rules (filesystem readonly/readwrite, network) ...
;; policy-derived deny rules (deniedPaths) ...
```

ビルダーは次の順に書き出します（[profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L158-L218)）。

1. ベースライン、読み取り専用のシステムパス、開発者ディレクトリ、ターミナル。
2. ファイルシステムの許可。次に `keychainAccess` や `guiAccess` などの設定が開くフォルダー、その後でそれらのフォルダー内にあるポリシーの項目をもう一度。
3. ネットワーク、入れ子の PTY、UI、カスタムリストの許可。
4. 設定による拒否（キーチェーン、UI、入れ子の PTY、カスタムリスト）。
5. `deniedPaths`。最後に置くので、衝突したときはこちらが勝ちます。

<!-- figure:A08 -->
![図 A08：Seatbelt では最後に一致した規則が勝つので、MXC は deniedPaths を最後に書く](../../../assets/figures/ja/seatbelt-profile-order.svg)

<details>
<summary>図 A08 の説明</summary>

MXC が Seatbelt のプロファイルを書く順を、上から下へ 5 つの層で示した図。名前の欄の間の矢印が、書く順を示す。最初は既定で拒否する層で、プロファイルは (version 1) と (deny default) で始まり、許可しないものはすべて拒否する。captureDenials の allow モードでは、(deny default) が (allow default (with report) …) に置き換わる。次は常に入るベースラインで、どのプロセスにも要るものを許可する。fork と exec、sysctl の読み取り、5 つの Mach サービス、/System などの読み取り、4 つのデバイス。3 つ目は、設定によるものを含むポリシーの許可で、ファイル、ネットワーク、入れ子の PTY、UI、カスタムリストを許可する。ファイルが先で、ポリシーのパス、keychainAccess などの設定が開くフォルダー、そのフォルダーの中にあるポリシーの項目の順に書く。4 つ目は設定の拒否で、キーチェーン、UI、入れ子の PTY、カスタムリスト。最後は deniedPaths の拒否で、同じ操作では最後に一致した規則が勝つため、それより前のどの許可よりも優先する。右の破線の枠は profileOverride で、最後の手段。書くと、生成する層の代わりにその内容をそのまま使い、filesystem、network、ui はプロファイルの生成に使わない。それでも MXC は後片付けの規則を 2 つ後ろに足し、接頭辞 com.microsoft.mxc.run. を使うプロファイルは拒否する。captureDenials やカスタムリストとは併用できず、--debug が出すプロファイルを出発点にできる。この図は v1.3.0 の文書とコードから描いたもので、本ガイドでは Mac で実行していない。

</details>
<!-- /figure:A08 -->

### 常に入るベースライン

どのプロファイルでも、プロセスの fork と exec、同じサンドボックス内でのシグナル、`sysctl` の読み取り、フィルターなしのメタデータ読み取り、5 つのシステム Mach サービスの参照を許可します（[profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L266-L284)）。さらに、システムの場所の読み取りと、4 つのデバイスの読み書きを許可します（[profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L286-L316)）。

| アクセス | パス |
|---|---|
| 読み取り専用 | `/bin`、`/sbin`、`/usr/bin`、`/usr/sbin`、`/usr/lib`、`/usr/libexec`、`/usr/share`、`/System`、`/Library`、`/private/etc`、`/private/var/db/timezone`、`/private/var/db/dyld`、`/private/var/select`、有効な開発者ディレクトリ |
| 読み書き | `/dev/null`、`/dev/zero`、`/dev/random`、`/dev/urandom` |
| データの読み取りのみ | `/` 自体。ローダーがパスを解決するため |

開発者ディレクトリは `xcode-select` のリンクから決まり、リンクとその上のすべてのディレクトリを root が所有している場合に限って使われます。`DEVELOPER_DIR` は無視されます（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L187-L194)）。System Integrity Protection で保護されたパスは、ポリシーに関係なく書き込めません（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L196-L197)）。[基本概念](../02-core-concepts.md#既定で拒否とバックエンドが用意するもの)にこのベースラインの要約があります。この節ではさらに踏み込みます。

### ファイルシステムの規則

| フィールド | 生成される規則 |
|---|---|
| `readonlyPaths` | `file-read*` を許可し、すべての項目に `file-write*`、`network-bind`、`network-outbound` の拒否を対で加える |
| `readwritePaths` | `file-read*`、`file-write*`、`network-bind`、`network-outbound`（UNIX ソケット）を許可 |
| `deniedPaths` | `file-read*`、`file-read-metadata`、`file-write*`、`network-bind`、`network-outbound` を拒否。最後に出力 |

（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L89-L95)）

拒否の規則には理由のある細部が 2 つあります。`network-outbound` を明示するのは、拒否したフォルダー内の UNIX ソケット（Docker や ssh-agent のソケットなど）に、より広い許可を経由して `connect()` できないようにするためです。`file-read-metadata` を明示するのは、ベースラインがメタデータの読み取りをフィルターなしで許可しているからです。これがないと、拒否したパスでも `stat()` が本当のサイズとタイムスタンプを返してしまいます（[profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L421-L443)）。許可は浅いパスから深いパスの順に出力されるので、あるパスでは最も深い規則が勝ちます。`deniedPaths` はそのすべてに優先します（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L102-L113)）。

### ネットワーク

Seatbelt で切り替えられるのは外向き通信のオンとオフ、それにループバックの例外だけです。`(remote ...)` フィルターが受け付けるのは `*` と `localhost` だけなので、ホスト名、IP アドレス、CIDR、ポート、プロトコルでは絞り込めません。空でない `egress.allow` や `egress.deny` は拒否されます（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L84-L87)、[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L217-L223)）。バックエンドが宣言しているケーパビリティは、外向きの既定、内向きの既定、ホストのループバック、ランタイムのプロキシで、規則単位の外向き制御は含みません（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L199-L204)）。

- `network` を省略すると、IP ネットワークはすべて拒否されます（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L212-L215)）。
- `ingress.hostLoopback` の既定値は `"deny"` です。`egress.default: "allow"` だけではインターネットには出られても `localhost` には届きません（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L225-L245)）。
- `localhost` は LAN のアドレスも含め、このマシンのすべてのアドレスを指します。`127.0.0.1` のような IP をそのまま書くと、プロファイルの構文エラーになります（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L258-L265)）。
- 内向きのアクセスは全部許すか全部拒むかのどちらかです。`ingress.default: "deny"` で `hostLoopback: "allow"` を指定すると拒否されます。`0.0.0.0` にバインドしたワークロードには LAN から到達できます（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L267-L292)）。

プロキシ（`runtimeConfig.networkProxy`）は、外向きの既定が拒否のときだけ受け付けます。`ingress.hostLoopback` が `"deny"` のままなら、カーネルは外向き通信をプロキシのポートに限ります。`"allow"` にすると、このホストのすべてのポートへ外向きに接続できます。クライアントがプロキシを使うかどうかは、クライアントの協力次第です。MXC は `HTTP_PROXY`、`HTTPS_PROXY`、`ALL_PROXY` を設定しますが、macOS には WinHTTP のようなプロセス単位のプロキシポリシーがありません（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L297-L338)）。宛先の規則は要求ではなくプロキシ側で設定します（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L340-L344)）。

### UI、設定、カスタムリスト

`ui` ポリシーは既定で、WindowServer と Launch Services の参照（`ui.disable`）、ペーストボード（`ui.clipboard`）、`IOHIDLibUserClient`（`ui.injection`）を拒否します（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L351-L357)）。Seatbelt 固有の設定は、最上位の `seatbelt` キーの下に書きます（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L359-L374)）。

| 設定 | 契約 | 内容 |
|---|---|---|
| `nestedPty` | `1.0.0` | 既定値は `true`。ワークロードが自分の PTY を確保できる |
| `keychainAccess` | `1.0.0` | 既定値は `false`。キーチェーンのサービスを開く |
| `profileOverride` | `1.0.0` | 生成されたプロファイルを置き換える。最後の手段 |
| `extraMachLookups` | `1.0.0` | `1.1.0-alpha` で非推奨。`customMachLookups.allow` を使う |
| `guiAccess` | `1.0.0` | `1.1.0-alpha` で非推奨。Mach の参照と登録、IOKit クライアント、共有メモリ領域をすべて許可し、UI の有効化が必要 |
| `customMachLookups`、`customMachRegisters`、`customIoKits`、`customPosixShm` | `1.1.0-alpha` | 名前を挙げた Mach サービス、IOKit クラス、POSIX 共有メモリ領域だけを許可する |
| `captureDenials` | `1.1.0-alpha` | Learning Mode（後述） |

型付きの V1 の `SeatbeltConfig` にあるのは、`1.0.0` の 5 つの設定だけです（[seatbelt.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/configs/seatbelt.rs#L6-L34)）。カスタムリストは [v1.2.0](https://github.com/microsoft/mxc/releases/tag/v1.2.0) で開発用の契約に入り、同じリリースで `guiAccess` と `extraMachLookups` が非推奨になりました。各リストには `default`、`allow`、`deny` があります。`deny` は `allow`、`default: "allow"`、MXC 自身の許可のいずれにも優先し、末尾が `*` の項目は前方一致になります（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L585-L589)）。`customPosixShm` だけは代わりに 4 つのアクセスリスト（`read`、`readWrite`、`create`、`own`）を使います（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L596-L611)）。カスタムリストと `profileOverride` の組み合わせ、`customMachLookups` と `extraMachLookups` の組み合わせ、設定と矛盾する `allow` や `deny` の項目は拒否されます（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L613-L626)）。

<!-- mxc-config: skip -->
```json
"seatbelt": {
    "customMachLookups": {
        "default": "deny",
        "allow": ["com.apple.CARenderServer", "com.apple.fonts*"],
        "deny": []
    },
    "customIoKits": {
        "allow": ["AGXDeviceUserClient", "IOSurfaceRootUserClient"]
    }
}
```

この断片はアップストリームの例から取りました（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L564-L583)）。`version` が `1.1.0-alpha` の要求で使います。

### `profileOverride`

`profileOverride` を設定すると、ビルダーはその内容をそのまま返し、`filesystem`、`network`、`ui` の設定はプロファイルの生成に使われなくなります（[profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L133-L140)、[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L367)）。それでも MXC はプロセスの後片付け用の 2 つの規則をその後ろに追加し、それらの `com.microsoft.mxc.run.` という名前を使うプロファイルを拒否します（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L694-L705)）。`captureDenials` やカスタムリストとは組み合わせられません（[profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L133-L138)、[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L615)）。`--debug` は後片付けの規則を生成したプロファイルの後に別に表示するので、プロファイルをそのまま `profileOverride` の出発点としてコピーできます（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L701-L702)）。

## プロセスの後片付け

メインのプロセスが終了するか、タイムアウトするか、強制終了されると、MXC はその実行が起動したすべてのプロセスを終了させます。バックグラウンドジョブや、`setsid()` を呼んだ子プロセスも対象です（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L672-L682)）。macOS には、特別な権限のないプログラムが使える Windows のジョブオブジェクトや Linux の PID 名前空間に当たるものがありません（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L713-L715)）。そこで MXC は実行ごとに目印を付けます。実行ごとに 8 つのランダムな ID を作り、プロファイルの末尾に 2 つの規則を追加します（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L686-L692)）。

```scheme
(deny mach-lookup (global-name-prefix "com.microsoft.mxc.run."))
(allow mach-lookup (global-name-regex #"^com\.microsoft\.mxc\.run\.(<id1>|...|<id8>)$"))
```

実行内のすべてのプロセスはこのプロファイルを引き継ぎ、外すことはできません。後片付けのとき、MXC は 8 つの名前をすべて許可し、同じ接頭辞の下のランダムな対照用の名前を拒否するプロセスはどれかを macOS に問い合わせます。この接頭辞のサービスは存在しないので、これらの規則は何も許可しません（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L694-L699)、[run_marker.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/run_marker.rs#L4-L16)、[seatbelt_policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/seatbelt_policy.rs#L51)）。MXC は一致したプロセスをすべて凍結してから終了させ、2 回続けて新しいプロセスが見つからなくなるまで走査を繰り返します（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L707-L709)）。後片付けはベストエフォートです。走査では何も残っていないことを証明できず、5 秒たっても新しいプロセスが現れ続ければ MXC は打ち切ります。また、macOS がワークロードの代わりに起動したアプリ（`open` で開いたものなど）はサンドボックスの外で動きます（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L711-L723)）。

## Seatbelt での Learning Mode

Learning Mode に対応する macOS のバックエンドは Seatbelt です。共通のレポート形式と Windows 側については [Learning Mode の内部](11-learning-mode-internals.md)で扱います。Seatbelt で `seatbelt.captureDenials` を使うには、開発用の契約 `1.1.0-alpha` が必要です。型付きの V1 SDK の設定は `1.0.0` の要求を送るので、`mxc-exec-mac` か V1.Dev の JSON API を使います（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L412-L420)）。

| モード | 動作 |
|---|---|
| `block`（既定） | 拒否したアクセスは拒否したまま記録する（拒否して記録） |
| `allow` | ポリシーが既定で拒否するアクセスを許可して記録する（許可して記録）。`deniedPaths`、`hostLoopback: "deny"`、`nestedPty`、カスタムリストの `deny` 項目、明示した設定は引き続き強制される |

（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L431-L435)）

仕組みとしては、すべての拒否の規則に実行ごとの `(with message "<tag>")` が付き、`allow` モードでは `(deny default)` が `(allow default (with report) ...)` に置き換わります（[profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L28-L32)、[profile_builder.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/seatbelt/common/profile_builder.rs#L146-L156)）。MXC はレポートを `log stream` で読み取ります（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L496-L498)）。`mxc-exec-mac --audit` は設定を一時的なレポート付きの `allow` モードで実行するもので、`captureDenials` とは併用できません（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/mxc_darwin/src/main.rs#L60-L68)、[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L466-L468)）。

バックエンドのページにある上限は、異なる拒否が最大 10,000 件、詳細のグループが最大 4,096 件、64 KiB を超えるログ行は読み飛ばし、生のログは 1 GiB までです（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L470-L479)）。また、`profileOverride` とは使えず、ネットワークのレポートにはポートしか出ず、存在しないパスと約 900 バイトを超えるパスは報告されません（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L481-L498)）。

この機能の設計は [design 1591](https://github.com/microsoft/mxc/tree/v1.3.0/docs/development/architecture/designs/1591-seatbelt-learning-mode) です。v1.3.0 の時点でも、そのページは「Status: Proposed」のままで、実装の PR は下書きとされています（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1591-seatbelt-learning-mode/README.md?plain=1#L5-L8)）。一方、[v1.1.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.1.0)は Seatbelt の Learning Mode を出荷済みとしています。出荷された動作の説明としては、バックエンドのページとコードを基準にしてください。設計が対象外としているのは、実行中の許可の確認、実行中のポリシー変更、ポリシーの自動生成、すべてのアクセスの完全な記録、`profileOverride`、Linux のバックエンドです（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1591-seatbelt-learning-mode/README.md?plain=1#L38-L46)）。API の提案には、型付きの SDK がこのフィールドに対応するのは契約 `1.1.0` が公開されてから、とあります（[api.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1591-seatbelt-learning-mode/api.md?plain=1#L14-L18)）。これは計画であり、約束ではありません。

## 注意しておきたい制限

- ホスト単位のネットワークの絞り込みはありません。バックエンドのページは代替案として `pf`、`/etc/hosts`、Network Extension を挙げ、「Possible future」としているのは最後の 1 つだけです（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L896-L903)）。
- ターミナルアプリはログインシェルを起動できません。サンドボックス内のプロセスは setuid の `/usr/bin/login` を exec できないためです（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L914-L918)）。
- 接続できるコンテナーはなく、呼び出すたびに新しいプロセスツリーになります（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L920-L921)）。
- ホストの環境変数は引き継がれず、子プロセスは空の環境から始まります（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L500-L504)）。

## 検証した内容

| 内容 | 環境 | 結果 |
|---|---|---|
| Seatbelt での実行 | なし | 実行していません。このガイドには macOS の環境がなく、このページは v1.3.0 のドキュメントとコードに基づいています |
| このページで引用した行範囲 | v1.3.0 のソースツリー | 2026-12-22 にタグと照合しました |

## まとめ

| トピック | 覚えておくこと |
|---|---|
| 仕組み | ポリシー → プロファイル文字列 → `fork()` → 子プロセスで `sandbox_init()` → `exec()` |
| 並び順 | 既定で拒否、ベースライン、許可、設定による拒否、最後に `deniedPaths` |
| ネットワーク | オンとオフ、それにループバックだけ。ホスト、CIDR、ポート、プロトコルの規則はない。プロキシの利用はクライアントの協力次第 |
| 設定 | `guiAccess` と `extraMachLookups` は非推奨。カスタムリストには `1.1.0-alpha` が必要 |
| `profileOverride` | ポリシーを置き換える。後片付けの規則は MXC が追加する |
| Learning Mode | `1.1.0-alpha` の `captureDenials`。design 1591 は「Proposed」のまま |

## 次のステップ

- バックエンドをまたいだ Learning Mode については[基本概念](../02-core-concepts.md#learning-mode)
- いちばん近い比較対象として [Linux のバックエンド](07-linux-backends.md)
- [Learning Mode の内部](11-learning-mode-internals.md)
- [実験的なバックエンド](09-experimental-backends.md)
