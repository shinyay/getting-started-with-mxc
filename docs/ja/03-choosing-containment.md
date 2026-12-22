# 封じ込め方式の選び方

[English](../en/03-choosing-containment.md) | 日本語

> **レベル：** L200 · **読む時間：** 約 20 分 · **対象：** MXC v1.3.0

MXC のバックエンドはどれも同じ種類のリクエストを受け取りますが、それぞれ別の OS の仕組みの上に作られています。そのため、ワークロードをどう隔離するか、ポリシーのどの部分を強制できるかが、バックエンドごとに違います（[プラットフォームの対応](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)）。このページは、選ぶための手引きです。ワークロードに必要なことから始めて封じ込めの種類を選び、対象のホストでバックエンドがポリシーを強制できるかを確かめ、最後にテストで裏付けます。

このページの用語になじみがなければ、先に[基本概念](02-core-concepts.md)を読んでください。

## ワークロードから考える

バックエンドを選ぶ前に、次の質問に答えてください。Microsoft Learn のガイダンスに沿った質問です（[MXC のアーキテクチャ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture#design-guidance-for-coding-agents)、[プラットフォームの対応](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support#choose-a-backend-from-your-requirements)）。

1. アプリが対応しなければならない OS とプロセッサのアーキテクチャは何か。
2. ワークロードには、どのファイル、ネットワークの接続先、UI の機能、デバイス、ホストのツールが必要か。
3. コマンドは 1 つずつ独立しているか。それとも、ID や状態をコマンドの間で保つ必要があるか。
4. 起動時間、リソースの使用量、デプロイ、ユーザーとのやり取りに、どんな制約があるか。
5. ワークロードに必要なのは Windows か、Linux か、デスクトップ全体か、それともほかの実行環境か。
6. ワークロードとそのデータには、どれだけ強い分離の境界が必要か。
7. 使えるバックエンドのそれぞれが、必要なポリシーの制御をすべて強制できるか。

これらの質問に答えるのはホストアプリで、ワークロードではありません。コーディングエージェントが選択肢の比較を手伝うことはできますが、信頼できるロジックか人の承認なしに、自分の権限を選んだり広げたりしてはいけません（[MXC のアーキテクチャ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)）。

## 封じ込めの種類

Microsoft Learn は、出発点として 3 つの種類を挙げています（[MXC のアーキテクチャ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture#choose-a-containment-type)）。

| ワークロードに必要なこと | 出発点の種類 | 理由 |
|---|---|---|
| ホストの一部のツールとパスを使い、起動のコストが低いコマンド | プロセスの分離 | ホストの環境の近くで、タスクに合わせた権限で動く |
| 別の Windows のプロファイルや対話型のセッション | セッションの分離 | ワークロードのユーザーとセッションの状態を、対話中のユーザーの環境から分ける。MXC によるファイル、ネットワーク、UI のフィルタリングはない |
| 別のカーネルやゲストの実行環境 | 仮想化された環境 | VM やマイクロ VM の境界を使う。選んだバックエンドが対応する範囲に限られる |

Windows では、プロセスの分離がよく選ばれます。多くのワークロードは、ホストの一部のリソースと、低い起動のコストを必要とするからです。

MXC v1.3.0 のバックエンドは、次のようにこれらの種類に当てはまります。このガイドでは、独自の Linux のルートファイルシステムを持つコンテナーの行を加えました。WSLc はコンテナーイメージを（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L1-L6)）WSL の仮想マシンの中で動かし（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L858)）、LXC は Linux のディストリビューションからルートファイルシステムを作ります（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1208-L1217)）。

| 種類 | Windows | Linux | macOS |
|---|---|---|---|
| プロセスの分離 | ProcessContainer | Bubblewrap | Seatbelt |
| セッションの分離 | IsolationSession | — | — |
| 独自のルートファイルシステムを持つコンテナー | WSLc | LXC | — |
| 仮想化された環境（実験的） | Windows Sandbox、MicroVM（NVX）、Hyperlight | Hyperlight | — |

`process` インテントは、各ホストで最初の行を選びます。そのため、同じリクエストでも、Windows、Linux、macOS で得られる能力が変わることがあります（[プラットフォームの対応](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)）。また、境界が強いほど制限が多いわけでもありません。IsolationSession はユーザーとセッションを分けますが、ファイルシステムと UI のポリシーを拒否し、ネットワークの制限なしを求めます（[MXC のアーキテクチャ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)、[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L201-L224)）。

## 最初の判断

このフローチャートは、最初の答えを出すためのものです。下の表とテストで確かめてください。

```mermaid
flowchart TD
    start(["ワークロードに必要なものは？"]) --> vm{"別のカーネルや<br/>ゲストの OS が必要？"}
    vm -- "Windows で Linux のツール" --> wslc["WSLc"]
    vm -- "実験としての VM" --> exp["Windows Sandbox、MicroVM、<br/>Hyperlight（実験的）"]
    vm -- "いいえ" --> session{"別の Windows の<br/>ユーザーとセッションが必要？"}
    session -- "はい" --> iso["IsolationSession<br/>（ファイル、ネットワーク、UI の<br/>フィルタリングなし）"]
    session -- "いいえ" --> rootfs{"Linux で独自の<br/>ルートファイルシステムが必要？"}
    rootfs -- "はい" --> lxc["LXC"]
    rootfs -- "いいえ" --> proc["process インテント：<br/>ProcessContainer、Bubblewrap、Seatbelt"]
    wslc --> check["必要な制御をすべて<br/>バックエンドが強制するか確かめる"]
    exp --> check
    iso --> check
    lxc --> check
    proc --> check
```

## バックエンドの一覧

### 各バックエンドが動く場所

| バックエンド | `containment` | ホスト | ワークロードを隔離するもの | 使う前に必要なこと |
|---|---|---|---|---|
| ProcessContainer | `processcontainer` | Windows 11 | ネイティブの PSEC で作る、BaseContainer のプロセス環境（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L283-L286)、[filesystem.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L5-L6)） | Process Isolation に対応した Windows のビルド。たとえば 24H2 では 26100.9278（[os-version-support.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L5-L12)） |
| IsolationSession | `isolation_session` | Windows 11 | 専用のセッションを持つ、別の Windows のユーザーアカウント | Session Isolation のビルド、デバイスで Windows が分離セッションを有効にしていること、対話型のサインイン（[availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L5-L27)） |
| WSLc | `wslc` | Windows 10 1903 以降（x64）、2004 以降（ARM64） | WSL の仮想マシンの中の Linux のコンテナー | WSL 3.0.5 以降、実行ファイルの隣の `wslcsdk.dll`、コンテナーイメージ（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L12-L19)） |
| Bubblewrap | `bubblewrap` | Linux（x86-64、AArch64） | root を使わない Linux のユーザー名前空間。ホストのパスはバインドマウントされる | カーネル 3.8 以降と `bwrap`。プロキシやファイアウォールのモードで通信するには、`slirp4netns` などのツールも必要（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L24-L31)、[比較](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1210-L1217)） |
| LXC | `lxc` | Linux | Linux の名前空間と、独自のディストリビューションのルートファイルシステムを持つ LXC のコンテナー | LXC 5.0 以降。ネットワークのフィルタリングには root が必要（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L15-L45)） |
| Seatbelt | `seatbelt` | macOS 15 以降 | プロセスのツリーに適用する、macOS のカーネルのサンドボックス | root、デーモン、インストールは不要（[Seatbelt のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L8-L17)） |
| Windows Sandbox | `windows_sandbox` | Windows Sandbox を含む Windows のエディション | 使い捨ての Windows の VM | Windows Sandbox の機能と再起動。サインインのセッションごとに VM は 1 つ（[Windows Sandbox のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L190-L209)） |
| MicroVM（NVX） | `microvm` | Windows x64 | Linux のマイクロ VM | Windows Hypervisor Platform、署名済みの NVX のランタイム、レジストリのイメージ（[NVX のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L1-L24)、[イメージ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L149)） |
| Hyperlight | `hyperlight` | Windows（WHP）と Linux（KVM）、x86-64 | ハードウェア仮想化を使う、ユニカーネルのゲスト | Hyperlight を含むビルドと、`--setup-hyperlight` でインストールしたゲストのランタイム（[Hyperlight のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L10-L28)） |

最初の 6 つのバックエンドは、安定版の契約 `1.0.0` に含まれます。最後の 3 つには、開発用の契約 `1.1.0-alpha` と、実行するための明示的な許可が必要です（[1.0.0 のポリシー](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L123-L131)、[backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L58-L72)）。同じく実験的な Windows 365 for Agents は、リモートの Windows のクラウド PC でコマンドを実行します。ライフサイクルの操作にだけ対応し、承認されたテナントでだけ使えます（[W365 for Agents のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L5-L25)）。

### 各バックエンドが強制できること

| バックエンド | ファイル | ネットワーク | UI | ライフサイクルの操作 |
|---|---|---|---|---|
| ProcessContainer | 読み取り専用、読み書き可能、拒否するパス。拒否するパスには、ホストの対応が必要 | 既定で拒否か許可。アドレス、範囲、プロトコル、ポートのルール。WinHTTP のプロキシ。内向きは、既定値とホストのループバックの切り替えだけ | 強制する | なし |
| IsolationSession | 拒否される | すべてを許可する必要がある | 拒否される | あり |
| WSLc | 読み取り専用と読み書き可能のパスをマウントする。拒否するパスは、マウントと重なると拒否される | すべて許可、すべて拒否、または組み込みのプロキシによるフィルタリング | 拒否される | あり |
| Bubblewrap | 読み取り専用、読み書き可能、拒否するパス。ホストのそれ以外の部分は見えない。読み取り専用でバインドした場所の下にある、存在しないパスを拒否するには、bwrap 0.11.0 以降と、特権なしで使える OverlayFS が必要 | 既定で拒否。数値のアドレスと CIDR のルール、またはループバックのプロキシ。許可した IPv6 の宛先にも届かない | 強制しない | なし |
| LXC | 読み取り専用、読み書き可能、拒否するパス | iptables で強制するルール（root が必要）。ループバックのプロキシ。IPv6 の外向きの通信はない | 強制しない | なし |
| Seatbelt | 読み取り専用、読み書き可能、拒否するパス | 外向きの通信をすべて許可するか、すべてブロックする。ループバックの例外。ホストやアドレスのルールはない | 強制する | なし |
| Windows Sandbox | 既存のディレクトリを、読み取り専用か読み書き可能でマップする | 外部との通信は、ゲストのファイアウォールがブロックする。ネットワークの節は拒否される | ライフサイクルの操作では拒否される。作成して実行の場合は記載がない | あり（実験的） |
| MicroVM（NVX） | ランタイムが対応していれば、読み取り専用、読み書き可能、拒否するパス | ランタイムが対応していれば、既定値、CIDR、プロトコル、ポートのルール、ホストのループバック、プロキシ | 拒否される | あり（実験的） |
| Hyperlight | ディレクトリが、ゲストの `/host/<name>` に現れる | 拒否される。ゲストにはネットワークがない | 強制しない | なし |

出典：ProcessContainer は [networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L20-L48) と [schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L569-L577)、IsolationSession は [schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L201-L224)、WSLc は [WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L522-L528) と [WSLc のライフサイクルのガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L752-L757)。ほかは [Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1271-L1291)（存在しないパスの拒否は [L44-L52](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L44-L52)）、[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L443-L459)、[Seatbelt のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L64-L87)、[Windows Sandbox のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L149-L172)（UI は [L166-L171](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L166-L171)）、[NVX のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L140-L160)、[Hyperlight のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L122-L133)。UI の列は [schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L668-L691)。

「強制しない」は、そのバックエンドが UI の制限をまったく適用しないことを指します。2026-12-21 に、`ui` の節を含むリクエストを、WSL2 の Bubblewrap（Ubuntu 24.04、`lxc-exec` v1.3.0）と、Windows 11 の Hyperlight（`wxc-exec --experimental` v1.3.0）で実行しました。どちらもエラーにならず、節を含まない同じリクエストと同じように動きました。LXC は確かめていません。ライフサイクルの操作とは、プロビジョニング、開始、実行、停止、プロビジョニング解除を別々の呼び出しで行うことで、V1 の SDK では IsolationSession と WSLc でだけ使えます（[プラットフォームの対応](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)）。

<!-- figure:F03 -->
![図 F03：境界が強いほど、制御できることが多いわけではない](../../assets/figures/ja/backend-controls.svg)

<details>
<summary>図 F03 の説明</summary>

境界が強いバックエンドほど、ポリシーで制御できることが多いわけではないことを示す表。MXC v1.3.0 のバックエンドのうち 9 つを行に、境界（何がワークロードを分けるか）と、強制できるポリシー（ファイル、ネットワーク、UI）を列に並べた。印は、チェックが強制する、? が一部か条件つき、赤い × が指定すると拒否。印で表せないセルは文で書いた。ProcessContainer（Windows のプロセス）は、ファイルが一部か条件つきで、ネットワークと UI を強制する。IsolationSession（専用のセッションを持つ、別の Windows のユーザーアカウント）は、ファイルや UI の節を指定すると拒否し、ネットワークはすべて許可が必須。この行を赤い枠と注 1 で囲み、IsolationSession は境界だけを作り、ファイル、ネットワーク、UI は MXC で制限できないと書いた。WSLc（WSL VM 内のコンテナー）は、ファイルとネットワークが一部か条件つきで、UI は指定すると拒否。Bubblewrap（Linux のプロセス）は、ファイルが一部か条件つきで、読み取り専用でバインドした場所の下にある、存在しないパスを拒否するには、bwrap 0.11.0 以降と、特権なしで使える OverlayFS が要る。ネットワークも一部か条件つきで、UI は強制しない。LXC（Linux のコンテナー）は、ファイルを強制し、ネットワークは一部か条件つき、UI は強制しない。Bubblewrap と LXC の UI を囲む枠と注 2 に、この 2 つは UI を制限せず、Bubblewrap は ui の有無にかかわらずエラーなく動いた（2026-12-21 に確認）と書いた。Seatbelt（macOS のプロセス）は、ファイルと UI を強制し、ネットワークは一部か条件つき。表に載せた実験的な 3 つのバックエンドを、枠と注 3 で囲んだ。Windows Sandbox（Windows の VM）は、ファイルが一部か条件つきで、外部との通信を遮断し、ネットワークの節を指定すると拒否する。UI は、ライフサイクルの操作では ui の節を拒否し、作成して実行する場合については記載がない。MicroVM (NVX)（Windows x64 上の Linux のマイクロ VM）は、ファイルとネットワークが一部か条件つきで、UI は指定すると拒否。Hyperlight（Windows と Linux のマイクロ VM）は、ファイルが一部か条件つき、ネットワークはなく指定すると拒否、UI は強制しない。注 3 には、契約 1.1.0-alpha と明示的な許可が必要で、本番には使わないと書いた。列の見出しを強調した。

</details>
<!-- /figure:F03 -->

## 見落としやすい点

- **`ui` を省略しても、すべてが禁止されるとは限りません。** UI のポリシーを強制するバックエンドでは、`ui` の節を省略すると、すべてが禁止されます。強制しないバックエンドでは、節を書いても書かなくても、何も制限されません。IsolationSession と WSLc は、`ui` の節があると拒否します（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L670-L691)）。
- **直接の外向きの通信をブロックしていなければ、プロキシはワークロードの協力に頼るものです。** クライアントは、プロキシの変数を無視できます。ProcessContainer の境界は、インターネットに直接つながる能力がないことです（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L29-L32)）。Seatbelt では、外向きの通信の制限は強制されますが、プロキシを使うかどうかはワークロードの協力に頼ります（[Seatbelt のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L74)）。ブリッジ型のネットワークを使う WSLc のリクエストでは、外部のプロキシは何も強制しません（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L697-L700)）。
- **ホスト名でフィルタリングするバックエンドはありません。** ProcessContainer は数値の接続先を選び、DNS 名の永続的なルールはありません（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L266-L279)）。Seatbelt には、ホスト名を扱う仕組みがありません（[Seatbelt のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L75)）。Bubblewrap では、ホスト名のポリシーは外部のプロキシの役割です（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1285-L1286)）。特定のホスト名を許可するには、ホストが管理するプロキシを動かし、ワークロードの通信をそこに通してください。
- **パスのルールは OS ごとに違います。** ProcessContainer は、完全修飾の Windows のパスを求めます（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L579-L585)）。Bubblewrap と LXC は、`..` を含むポリシーのパスを拒否します（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L553-L557)）。WSLc は、`C:\workspace` を `/mnt/c/workspace` にマウントします（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L736-L740)）。
- **MXC に対応した Windows のビルドでも、機能が欠けていることがあります。** たとえば、拒否するパスには、ホストの対応が必要です（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L569-L577)）。ビルドの表とプローブの両方を確かめてください（[プラットフォームの対応](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)）。
- **WSLc は対話型ではありません。** 端末の入力は転送されず、GUI のアプリや長時間動くサーバーは、対応するワークロードではありません（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L842-L858)）。
- **Rust の SDK では、クレートの feature が必要です。** IsolationSession、WSLc、MicroVM、Hyperlight は、それぞれ `isolation_session`、`wslc`、`microvm`、`hyperlight` の feature で有効になり、既定で有効な feature はありません（[Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L43-L57)）。

## 実行時に確かめ、両方の側をテストする

どの SDK も、いまのホストが何に対応しているかを報告できます。プラットフォームの対応状況、使えるバックエンド、そして Windows では特定のリクエストのプローブです。[実行する前の確認](02-core-concepts.md#実行する前の確認)を見てください。検出は最初の確認であって証明ではなく、アプリやコーディングエージェントにホストを変更する許可を与えるものでもありません。バックエンドに準備が必要なら、ホストを管理する人に、そのバックエンドの文書に書かれた手順で準備してもらってください（[プラットフォームの対応](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)）。

そのうえで、対応するホストの構成をすべて、ポジティブテストとネガティブテストでテストしてください。起動に成功したことは、MXC がリクエストを受け付けたことを示すだけです。制限が効いているかどうかは、ネガティブテストで分かります（[プラットフォームの対応](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)）。

| 範囲 | ポジティブテスト | ネガティブテスト |
|---|---|---|
| ファイル | 入力のファイルを読む。出力のフォルダーに書く | 読み取り専用のフォルダーに書く。どの許可にも含まれないファイルを読む |
| ネットワーク | 許可した接続先に接続する | 許可していない接続先に接続する |
| UI | ウィンドウを開かずにツールを動かす | ウィンドウを開く。またはクリップボードを読む |
| ライフサイクル | ある `exec` で書いた状態が、次の `exec` で残っている | `deprovision` のあとは、状態が消えている |

ネガティブテストが、正しい理由で失敗することを確かめてください。読み取りは、ファイルがないからではなく、アクセスが拒否されたから失敗しなければなりません。このガイドのラボの検証スクリプトは、このルールに従っています。

## よくあるシナリオの出発点

これは、このガイドからの提案です。それぞれ、上の確認で確かめてください。

| シナリオ | 最初に試すもの | 理由 |
|---|---|---|
| コーディングエージェントが、Windows のリポジトリでビルドとテストのコマンドを実行する | `process`（ProcessContainer）。コマンドごとに 1 回ずつ実行する | 起動のコストが低い。ソースは読み取り専用、出力は読み書き可能、ネットワークは拒否するかプロキシを通す |
| 同じエージェントを Linux や macOS で動かす | `process`（Bubblewrap か Seatbelt） | 同じリクエストを使える。ネットワークのルールと UI の違いをテストする |
| エージェントに、Windows で Linux のツールチェーンが必要 | WSLc | Linux のイメージを動かす。外向きの通信のフィルタリングは、組み込みのプロキシを通す |
| インストールしたツールを、コマンドの間で残す必要がある | WSLc か IsolationSession と、ライフサイクルの操作 | V1 の SDK でライフサイクルの操作に対応しているのは、この 2 つのバックエンド |
| ツールを別の Windows のユーザーとして実行する必要がある | IsolationSession | ユーザーとセッションは分かれるが、ファイルやネットワークはフィルタリングしない |
| VM の境界を試したい | MicroVM、Windows Sandbox、Hyperlight | 開発とテストのためだけ。本番用ではない |

## 実験的なバックエンド

Windows Sandbox、MicroVM（NVX）、Hyperlight、Windows 365 for Agents には、開発用の契約と明示的な許可が必要です。開発とテストのためのもので、本番用ではありません（[基本概念](02-core-concepts.md#実験的なバックエンドと許可)）。文書に書かれた制限には、次のものがあります。

- **Windows Sandbox：** 作成して実行の呼び出しのたびに新しい VM が起動し、サインインのセッションごとに動かせる VM は 1 つだけで、ネットワークは常にブロックされます（[Windows Sandbox のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L201-L209)）。
- **MicroVM（NVX）：** Windows x64 だけで使えます。Windows ARM64 と Linux のホストへの対応は、今後の作業とされています（[NVX のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L9-L11)）。書き込みのできる stdin と PTY は拒否されます（[NVX のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L147)）。
- **Hyperlight：** コマンドラインではなく、Python や Node.js などのゲストのランタイムでソースコードを実行します。ネットワークはありません（[Hyperlight のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L44-L46)、[構成](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L132)）。
- **Nanvix：** 以前の Nanvix のランタイムは、v1.3.0 では使えません。`microvm` は、現在は NVX を使います（[nanvix.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nanvix/nanvix.md?plain=1#L1-L8)）。

## まとめ

- ワークロードに必要なことから始め、種類を選び、それからバックエンドを選びます。
- 1 回に 1 つのコマンドを実行するなら、`process` がよい既定値です。OS ごとに別のバックエンドが選ばれます。
- 境界が強いことと、制限が多いことは同じではありません。IsolationSession はユーザーとセッションを分けますが、ファイル、ネットワーク、UI は MXC で制限できません。
- 必要な制御をすべてバックエンドが強制するかを確かめ、許可したことと拒否したことをテストしてください。

## 次のステップ

- [MXC とほかの分離技術の比較](04-comparison.md)
- [MXC の環境の準備](05-setup.md)
