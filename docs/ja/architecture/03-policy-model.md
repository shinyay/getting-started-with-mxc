# ポリシーモデル

[English](../../en/architecture/03-policy-model.md) | 日本語

> **レベル：** L300〜L400 · **読む時間：** 約 25 分 · **対象：** MXC v1.3.0

このページでは、MXC のリクエストに書くポリシーの意味を説明します。ファイルシステム、ネットワーク、UI の各セクションと、ワークロードが触れられる範囲を変えるプロセスの設定を取り上げ、リクエストが JSON から強制されたサンドボックスになるまでの流れを追います。ガイドよりも意味と境界条件に踏み込み、Windows の ProcessContainer で実際のリクエストがどう動いたかも示します。先に [02 基本概念](../02-core-concepts.md#実行する前の確認)を読み、[03 封じ込め方式の選び方](../03-choosing-containment.md#各バックエンドが強制できること)のバックエンド比較を手元に置いてください。このページではその表を繰り返さず、リンクで参照します。

## ポリシーを構成するもの

リクエストは閉じた JSON オブジェクトです。未知のフィールドはエラーになり、「スキーマに合ったリクエストでも、選んだバックエンドやホストが強制できなければ拒否されることがある」と定められています（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L11-L16)）。ワークロードが触れられる範囲を決めるのは次の部分です。

| 部分 | 決めること |
|---|---|
| `filesystem` | `readwritePaths`、`readonlyPaths`、`deniedPaths` |
| `network` | 外向き、内向き、ホストのループバック。それぞれに既定値がある |
| `ui` | ウィンドウとデスクトップへのアクセス、クリップボード、合成入力 |
| `process.cwd` | 作業ディレクトリ |
| `process.env`、`process.inheritDefaultEnv` | ワークロードが起動するときの環境ブロック |
| `runtimeConfig.networkProxy` | 直接のネットワークルールの代わりに使う、呼び出し側が管理するプロキシ |
| `processContainer`、`seatbelt`、`lxc`、`wslc` | バックエンド専用の設定。選んだバックエンドに対応するセクションだけを受け付ける |

出典はポリシーの契約（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L38-L59)）と[スキーマのリファレンス](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L151-L160)です。

いちばん大事なのは、書かなかった部分の扱いです。契約は「セクションを省略しても、すべてのバックエンドが制限を強制する証拠にはならない」と述べています（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L41)）。以下の既定値は契約が求める内容です。バックエンドが実際に適用するかどうかは別の問題で、バックエンドごとに答えが違います。

<!-- figure:A03 -->
![図 A03：ポリシーは拒否から始まるが、何を強制するかはバックエンドが決める](../../../assets/figures/ja/policy-rules.svg)

<details>
<summary>図 A03 の説明</summary>

ポリシーを読むための 6 つの決まりを、3 列 2 段のカードに並べた図。各カードには、アイコン、見出し、決まりの説明がある。そのうち 4 枚（上の段の中央と右、下の段の左と右）には、このガイドが ProcessContainer で確かめた結果も示した。上の段の左、省略は強制の証拠ではない：既定は拒否を求めるが、何を強制するかはバックエンドが決める。IsolationSession は ui を省くと UI を制限しない。上の段の中央、パスは最初に確かめる：ProcessContainer は完全修飾のパスを求め、Bubblewrap と LXC は .. を拒否する。readwritePaths に "work" を書くと policy\_validation（終了コード 1）になった。上の段の右、重なりはバックエンドで違う：Bubblewrap、LXC、WSLc、Seatbelt は、同じものの別名を最も厳しい指定にそろえる。同じフォルダーを ro と rw の両方に入れると、ProcessContainer では読み取り専用になった。下の段の左、3 つの向きはどれも既定で拒否：egress、ingress、hostLoopback は省くと deny で、規則は CIDR とポートで書き、deny が勝つ。1.1.1.1:443 だけを許可すると HTTP 301 が返り、同じ規則を deny にも書くと接続できなかった。下の段の中央、プロキシは協力に頼る：プロキシを使わないプログラムは、バックエンドの強制だけが止める。WSLc のほかでは、プロキシをループバックに置く。下の段の右、env は既定を置き換える：既定に重ねるには inheritDefaultEnv: true にし、IsolationSession ではこれが必須。SYSTEMROOT と LOCALAPPDATA がない env は policy\_validation（1）になった。下の赤い帯は、文書と違った結果。契約では、使えない cwd は失敗するとされるが、ProcessContainer では、存在しない cwd も相対の cwd も失敗せず、C:\\WINDOWS\\System32 で始まった（2026-12-22）。

</details>
<!-- /figure:A03 -->

### 封じ込めに影響するプロセスの設定

- **`cwd`**：契約には「使えないパスはフォールバックせずに失敗する」とあり、`cwd` を省略すると各バックエンドが使える既定値を選びます（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L53)）。ProcessContainer の既定値は、存在する最初の `readwritePaths` のフォルダー、次に存在する最初の `readonlyPaths` のフォルダー、最後にシステムドライブのルートです（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L468-L481)）。後で示すとおり、2026-12-22 の実行では、使えない `cwd` を明示しても ProcessContainer は失敗しませんでした。
- **`env` と `inheritDefaultEnv`**：`env` を省略するとバックエンドの既定の環境を使います。`env` を指定すると既定の環境を置き換えます。`inheritDefaultEnv` が `true` なら既定の環境の上に重ね、呼び出し側の値が優先されます（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L55-L56)）。ProcessContainer は `SYSTEMROOT` か `LOCALAPPDATA` のない環境を拒否し、IsolationSession は `env` を指定するなら `inheritDefaultEnv: true` を求めます（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L61-L65)）。

Windows の ProcessContainer で、この 2 つの変数を含まない `env` を指定した例です。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "env": ["GREETING=hello"],
    "commandLine": "cmd.exe /c echo hi",
    "timeout": 30000
  }
}
```

リクエストはスキーマに合っているので、拒否するのは起動前のバックエンドです（終了コード 1）。

```text
{"error":{"code":"policy_validation","message":"The supplied `process.env` cannot launch a Windows process container because it is missing the required variable(s): SYSTEMROOT, LOCALAPPDATA. MXC uses your `process.env` (an environment of 1 variable(s)) verbatim when `process.inheritDefaultEnv` is false. Set `process.inheritDefaultEnv` to true to layer these entries on the default user environment. Alternatively, add the missing variable(s) to `process.env` — any value will do because the Windows requirement is presence-only — or omit `process.env` entirely to use the default user environment."}}
```

存在しない `cwd` を明示したときは、契約と違う動きになりました。`"cwd": "C:\\mxc-lab\\does-not-exist"` で `cmd.exe /c cd` を実行すると次のように表示され、終了コードは 0 でした。相対パスの `"cwd": "work"` でも同じ表示でした。

```text
C:\WINDOWS\System32
```

`--debug` のログを見ると、MXC はコードの意図どおりパスをそのまま渡しています（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L741-L749)）。そのうえで、子プロセスは別のフォルダーで起動しました。スキーマには、使えない値は「黙って置き換えずに起動を失敗させる」とあります（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L470-L472)）。この差が解消されるまでは、誤った `cwd` で実行が止まることを当てにしないでください。フォルダーが存在し、ポリシーで許可されていることを自分で確かめてください。

## ファイルシステム

| フィールド | 契約での意味 |
|---|---|
| `readwritePaths` | 読み書き可能なパス |
| `readonlyPaths` | 読み取り専用のパス |
| `deniedPaths` | 拒否するパス。「強制の方法と、許可との関係はバックエンドによって異なる」 |

（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L57-L59)）

パスの書き方は、選んだホストとバックエンドの流儀に従います（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L65)）。何かを作る前に、次の 2 つの検査でパスが拒否されます。

- **ProcessContainer は完全修飾の Windows パスを求めます。** 3 つのリストと `processContainer.filesystem.enumeratePaths` が対象です。`secret.txt`、`C:secret.txt`、`\secret.txt` はドライランでも拒否され、パスを `process.cwd` から解決することはありません（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L579-L585)）。[v1.2.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.2.0)には、ドライランを含めてこの拒否が載っています。
- **Bubblewrap と LXC はポリシーのパスに含まれる `..` を拒否します。** シンボリックリンクによって行き先が変わるためです（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L553-L557)）。同じリリースノートに、この拒否も載っています。

ProcessContainer で相対パスを指定した例です（2026-12-22 に実行）。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "filesystem": { "readwritePaths": ["work"] },
  "process": { "cwd": "C:\\mxc-lab\\work", "commandLine": "cmd.exe /c echo hi", "timeout": 30000 }
}
```

実行ツールはまずホストのパスに関する警告とログを表示し、続いて次のエラーを返しました（終了コード 1）。メッセージはバックエンドの判定から来ています（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L280-L287)）。

```text
{"error":{"code":"policy_validation","message":"filesystem.readwritePaths contains an invalid path \"work\": expected a fully qualified Windows filesystem path; ProcessContainer does not resolve policy paths against process.cwd"}}
```

### パスが重なるとき

重なりの解決方法はバックエンドによって違います。

**Bubblewrap、LXC、WSLc、Seatbelt** は、強制の直前に別名を探します。別名とは、同じ実体を指す異なる文字列です。別名どうしは最も厳しい意図、つまり `denied` > `readonly` > `readwrite` にそろえます（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L609-L617)）。コードは `normalize_object_conflicts` で、「Strictest intent among the aliases」（別名の中で最も厳しい意図）というコメントがあります（[filesystem_object.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/filesystem_object.rs#L355-L365)）。

**Windows の BaseContainer（ProcessContainer）** はリストを PSEC に渡し、`readwritePaths` と `deniedPaths` について次の規則を文書にしています（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L595-L605)）。

- 同じフォルダーが両方のリストにあれば拒否されます。
- 拒否した親の下で明示的に読み書きを許可した子は、読み書きできるままです。自分の許可を持たない兄弟は拒否されたままです。

`deniedPaths` には PSEC の拒否パスのサポート（`PSE_SUPPORT_FS_DENY`）が必要で、ないホストではリクエストが実行前に拒否されます（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L575-L577)）。`ALL_APPLICATION_PACKAGES` に与えられた Windows のアクセス許可からもアクセスが生じることがあり、明示した `deniedPaths` はそれより優先されます（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L587-L593)）。このグループについては[アーキテクチャ 04](04-processcontainer.md)で扱います。

読み書き可能な許可の中に拒否するフォルダーを置いた例です（2026-12-22 に実行）。`C:\mxc-lab\work` には `readme.txt` と `secret\token.txt` があります。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "filesystem": {
    "readwritePaths": ["C:\\mxc-lab\\work"],
    "deniedPaths": ["C:\\mxc-lab\\work\\secret"]
  },
  "process": {
    "cwd": "C:\\mxc-lab\\work",
    "commandLine": "cmd.exe /c type \"C:\\mxc-lab\\work\\readme.txt\" & type \"C:\\mxc-lab\\work\\secret\\token.txt\" & echo x> \"C:\\mxc-lab\\work\\secret\\new.txt\"",
    "timeout": 30000
  }
}
```

許可は効き、拒否したフォルダーでは読み取りも書き込みも失敗しました（終了コード 1）。

```text
hello
Access is denied.
Access is denied.
```

同じフォルダーを ProcessContainer の `readonlyPaths` と `readwritePaths` の両方に書いた場合については、文書に記述がありません。2026-12-22 の実行では、そのフォルダーへの書き込みは `Access is denied.` を表示して終了コード 1 になり、`readwritePaths` だけにした同じリクエストは `WRITE=ok` を表示しました。この実行では読み取り専用が勝ちました。

理由はリクエストのパーサーにあります。2 つのリストに同じ文字列があると、パーサーはバックエンドに渡す前に、厳しい方のリストのエントリだけを残し、そのことを `--debug` のときだけ表示します。厳しい順に、`deniedPaths`、`processContainer.filesystem.enumeratePaths`、`readonlyPaths`、`readwritePaths` です（[config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1142-L1209)）。比べるのは書かれたとおりの文字列なので、`C:\work` と `C:\WORK` のように同じフォルダーを別の書き方で書くと、両方がバックエンドに渡り、扱いはバックエンドが決めます。Windows Sandbox は、そのような組を拒否し（[L400-07 の手順 3](../../../workshops/L400-07-windows-sandbox/README.ja.md#手順-3vm-を起動する前に-mxc-が拒否するものを見る)）、両方のリストにある同じ文字列は読み取り専用として受け付けます（[手順 4](../../../workshops/L400-07-windows-sandbox/README.ja.md#手順-4mxc-が受け付けた後にビジーになるものを見る)）。

### 列挙だけのアクセス

`processContainer.filesystem.enumeratePaths` を使うと、ワークロードはファイルの中身を読まずに、パスの情報を問い合わせたり一覧を取ったりできます。ProcessContainer 専用で、PSEC 1.1 の `fs_enumerate` のサポートが必要です（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L569-L573)）。`leastPrivilege` とは組み合わせられません（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L135)）。ほかのバックエンドでは共通の検証で拒否されます（[validator.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/validator.rs#L164-L172)）。

## ネットワーク

ネットワークのポリシーには 3 つの方向があり、それぞれに既定値があります（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L69-L72)、[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L156-L160)）。

| 設定 | 省略したときの既定値 |
|---|---|
| `network.egress.default` | `deny`。`network` や `network.egress` を省略したときも同じ |
| `network.ingress.default` | `deny` |
| `network.ingress.hostLoopback` | `deny`。`ingress.default` とは別に決まる |

ルールは数値で書きます。`egress.allow` と `egress.deny` のルールには、`to`（IPv4 か IPv6 の `cidr` と、任意の `except`）と `ports`（`tcp`、`udp`、`icmp`、`any` のいずれかの `protocol`、`port`、範囲の終わりを含む `endPort`）を書けます。拒否が許可より優先され、ルールは「直接のネットワークポリシーであり、ホスト名によるフィルターではない」と定められています（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L91-L98)）。

ProcessContainer で 1 つのアドレスへの HTTPS だけを許可した例です（2026-12-22 に実行）。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "network": {
    "egress": {
      "default": "deny",
      "allow": [{ "to": [{ "cidr": "1.1.1.1/32" }], "ports": [{ "protocol": "tcp", "port": 443 }] }]
    }
  },
  "process": {
    "commandLine": "C:\\Windows\\System32\\curl.exe -sS -o NUL -w \"HTTP %{http_code}\\n\" --max-time 5 --ssl-no-revoke https://1.1.1.1/",
    "timeout": 30000
  }
}
```

| 条件 | 出力 | 終了コード |
|---|---|---|
| `network` セクションなし | `curl: (7) Failed to connect to 1.1.1.1:443 after 57 ms: Could not connect to server` と `HTTP 000` | 7 |
| 上のリクエスト | `HTTP 301` | 0 |
| 同じルールを `allow` と `deny` の両方に書く | `curl: (7) Failed to connect to 1.1.1.1:443 after 53 ms: Could not connect to server` と `HTTP 000` | 7 |

`to` を使わずにルールへ直接 `cidr` を書くと、スキーマのエラーになります。実行ツールは `malformed_request` として「unknown field `cidr`, expected `to` or `ports`」を返します。

<!-- mxc-config: invalid -->
```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "network": { "egress": { "default": "deny", "allow": [{ "cidr": "1.1.1.1/32" }] } },
  "process": { "commandLine": "cmd.exe /c echo hi" }
}
```

### 呼び出し側が管理するプロキシ

`runtimeConfig.networkProxy` には、呼び出し側が動かす HTTP か HTTPS のプロキシを指定します。WSLc 以外ではループバックアドレス上になければなりません。外向きは `deny` に決まり、ルールは書けません。宛先のフィルターはプロキシが担います。契約は「協調的なプロキシの設定だけでは、任意の直接のソケットが遮断される保証にはならない」と警告しています。プロキシの設定を無視するプログラムを止めるのは、バックエンドが強制する内容だけです。ProcessContainer ではさらに `ingress.default: "allow"` が必要で、`allowedProxyPeer` の ID と `hostLoopback: "deny"` を組み合わせるか、`hostLoopback: "allow"` にします（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L100-L114)）。

直接のルールとランタイムのプロキシは「異なる接続モデルを選ぶもので、組み合わせられない」とされています（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L151-L156)）。ProcessContainer では、両者は PSEC の別の形にもなります（[base_container_helpers.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_helpers.rs#L105-L110)）。

### バックエンドごとの補足

- 各バックエンドは対応するネットワーク機能を宣言し、`validate_network_policy_support` がそれ以外を拒否します。メッセージは「network.egress allow/deny rules are not supported by the selected backend」などです（[validator.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/validator.rs#L61-L75)）。
- IsolationSession はネットワークを制限できません。リクエストでは 3 つの動作をすべて `allow` にし、ルールもプロキシも書かないでください（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L146-L154)）。
- Bubblewrap はポリシーから 3 つのネットワークモードのいずれかを選びます。モードの一覧は [05 環境の準備](../05-setup.md#linux)、組み立て方は[アーキテクチャ 07](07-linux-backends.md)を参照してください。

## UI

| フィールド | 既定値 | 意味 |
|---|---|---|
| `ui.disable` | `true` | UI へのアクセスを無効にする。ProcessContainer では Win32k のシステムコールを禁止する緩和策になる |
| `ui.clipboard` | `none` | `none`、`read`、`write`、`all` |
| `ui.injection` | `false` | キーボードやマウスの合成入力を許すか |

（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L116-L118)、[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L677-L681)）

UI のポリシーを実装しているのは、Windows の ProcessContainer と macOS の Seatbelt です。IsolationSession と WSLc は `ui` セクションを指定すると拒否し、省略しても既定値を強制しません。契約は「省略した UI のポリシーを、ほかのバックエンドが強制すると考えてはならない」と注意しています（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L118-L121)、[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L683-L695)）。

ProcessContainer では、共通の処理がこのセクションを具体的な制限に変えます。クリップボードは既定で読み書きとも遮断し、合成入力は許可しない限り遮断します。`processContainer.ui` では `isolation`、`desktopSystemControl`、`ime`、`systemSettings` を追加できます（[ui_policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/ui_policy.rs#L44-L127)、[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L136)）。これらが Windows に届く仕組みは[アーキテクチャ 04](04-processcontainer.md)で説明します。

## JSON から強制まで

```mermaid
flowchart TD
  A["リクエストの JSON<br/>filesystem、network、ui、process、runtimeConfig"] --> B["スキーマの検証<br/>閉じたオブジェクト、バージョン付きの契約"]
  B -->|"未知のフィールド、型の誤り"| E1["malformed_request"]
  B --> C["正規化<br/>既定値の決定（外向きは deny、ui.disable は true）<br/>env の重ね合わせか置き換え"]
  C --> D["共通の検証<br/>validate_common、ネットワークの対応フラグ"]
  D -->|"未対応の機能"| E2["policy_validation"]
  D --> F["バックエンドの検証<br/>パス、環境、PSEC の対応、ホストの確認"]
  F -->|"強制できないリクエスト"| E2
  F -->|"ホストでバックエンドが動かない"| E3["backend_unavailable"]
  F --> G["強制<br/>PSEC、bwrap と iptables、Seatbelt のプロファイルなど"]
  G -->|"実行時の失敗"| E4["backend_error"]
```

| エラーコード | 現れるとき | 終了コード |
|---|---|---|
| `malformed_request` | JSON が契約に合わない。未知のフィールドなど | 1 |
| `policy_validation` | このバックエンドが行わないことを求めている。相対パスや環境変数の不足など | 1 |
| `backend_unavailable` | ホストでバックエンドが動かない、または必要なネイティブ機能がない | -1 |
| `backend_error` | 実行時にワークロードが失敗した。タイムアウトなど | -1 |

コードと終了コードの規則は [mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L35-L58) にあります。ProcessContainer では、パスの誤りは `policy_validation`、ネイティブ機能の不足（拒否するパス、列挙、サービス、キャプチャ）は `backend_unavailable` になります（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L261-L312)）。対応していないファイルシステム、ネットワーク、UI のポリシーは「選んだバックエンドが拒否し、黙って適用することはない」とされています（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L153-L154)）。終了コードの列は規則であって、保証ではありません。2026-12-22 には、`STATUS_DLL_INIT_FAILED` で失敗した ProcessContainer のワークロードが `backend_error` を出しながら、子プロセス自身の終了コード -1073741502 で終わりました（[アーキテクチャ 04](04-processcontainer.md)）。

## より厳しいポリシーの準備（実験的）

ProcessContainer でのネイティブな作成がポリシーを理由に拒否されたとき、アプリケーションは MXC に、より厳しいリクエストを提案させることができます。機能設計（Status: Accepted、PR #1718 で実装）は、「コンテナーを作らずに、制限を強めた候補のリクエストを用意する」独立した操作を説明しています。アプリケーションは「その候補を確認し、受け入れ、編集し、または却下し」、選んだ JSON を通常の作成に渡します（[設計 1634](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1634-creation-policy-correction/README.md?plain=1#L5-L15)）。

- 準備の処理は「`CreateProcessSecurityEnvironment` を呼ばず、トレースも始めず、コンテナーを作らず、ワークロードも実行しない」とされています（[設計 1634](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1634-creation-policy-correction/README.md?plain=1#L116-L118)）。
- 変更は制限を強める方向だけです。書き込み可能なパスを読み取り専用に下げる、拒否の例外を足す、といったものです（[設計 1634](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1634-creation-policy-correction/README.md?plain=1#L126-L132)）。MXC は「実効的なアクセスが増えないことを証明する」必要があります（[設計 1634](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1634-creation-policy-correction/README.md?plain=1#L322-L327)）。
- API は開発用の名前空間 `mxc_sdk::v1::dev`、`Microsoft.Mxc.Sdk.V1.Dev`、`@microsoft/mxc-sdk/v1/dev` にあります（[api.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1634-creation-policy-correction/api.md?plain=1#L8-L13)）。

[v1.2.0 のリリース](https://github.com/microsoft/mxc/releases/tag/v1.2.0)はこの「experimental policy-preparation APIs」を追加し、「修正したリクエストが元のリクエストより多くのアクセスを与えることはない」と述べています。このページでは API を実行していません。

## 検証した内容

| 内容 | 環境 | 結果 |
|---|---|---|
| 読み書き可能な許可の中の拒否するフォルダー | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | 2026-12-22 に確認。読み取りは成功し、拒否したフォルダーでの読み書きは失敗 |
| 同じフォルダーを読み取り専用と読み書き可能の両方に指定 | 同じ環境 | 2026-12-22 に確認。書き込みは失敗し、読み取り専用が勝った |
| 相対パスのポリシー | 同じ環境 | 2026-12-22 に確認。結果は上のとおり `policy_validation` |
| 使えない `cwd` の明示（存在しない、相対パス） | 同じ環境 | 2026-12-22 に確認。失敗せず、子プロセスは `C:\WINDOWS\System32` で起動。文書の記述と異なる |
| `SYSTEMROOT` と `LOCALAPPDATA` のない `env` | 同じ環境 | 2026-12-22 に確認。結果は上のとおり `policy_validation` |
| 既定で拒否される外向き通信、数値の許可ルール、拒否の優先 | 同じ環境 | 2026-12-22 に確認。結果は上のとおり |
| プロキシ、UI のフィールド、ほかのバックエンド、準備の API | — | このページでは実行していません |

## まとめ

| 項目 | 押さえること |
|---|---|
| 省略したセクション | 既定値は要求であって証拠ではない。何を強制するかはバックエンドごとに確認する |
| ファイルシステム | ProcessContainer は完全修飾パス。Bubblewrap と LXC は `..` を拒否。重なりの扱いはバックエンドごとに違う |
| ネットワーク | 外向き、内向き、ホストのループバックはどれも既定で拒否。ルールは数値だけで、拒否が優先 |
| プロキシ | ループバックだけ。直接のルールとは併用できず、それだけではソケットを遮断しない |
| UI | ProcessContainer と Seatbelt が強制し、IsolationSession と WSLc は拒否する |
| エラー | `malformed_request` と `policy_validation` は終了コード 1、`backend_unavailable` と `backend_error` は -1 |
| 準備の API | 実験的。より厳しいリクエストを提案するだけで、実行はしない |

## 次のステップ

- [03 封じ込め方式の選び方](../03-choosing-containment.md#見落としやすい点)：バックエンドの比較と注意点
- [アーキテクチャ 04：ProcessContainer](04-processcontainer.md)：Windows がこのポリシーを強制する仕組み
- [アーキテクチャ 07：Linux のバックエンド](07-linux-backends.md)：Bubblewrap と LXC がポリシーを強制する仕組み
