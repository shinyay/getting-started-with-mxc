# バックエンドの対応表

[English](../../en/reference/backend-matrix.md) | 日本語

このページでは、MXC v1.3.0 のバックエンドを並べて比べます。どの契約で受け付けるか、どこで動くか、何を強制するか、プログラムからどう呼び出すか、このガイドで実行したかを調べるためのページです。バックエンドを選ぶときは、例を使って違いを説明している [03 封じ込め方式の選び方](../03-choosing-containment.md) から読んでください。内容は 2026-12-27 時点のもので、microsoft/mxc へのリンクはタグ `v1.3.0` に固定しています。

## バックエンドの一覧

<!-- figure:R01 -->
![図 R01：安定版の契約で使えるのは 6 つのバックエンドで、残りの 4 つには 1.1.0-alpha が要る](../../../assets/figures/ja/backend-contracts.svg)

<details>
<summary>図 R01 の説明</summary>

MXC v1.3.0 の 10 のバックエンドを行に、動く場所、受け付ける契約、ライフサイクル、このガイドでの実行を列に並べた表。バックエンドのレジストリにはもう 1 つ vm があるが、これはインテントなので行に入れていない。契約の列とライフサイクルの列では、チェックの印が受け付ける、× の印が受け付けないを表す。最初の 6 行は安定版のバックエンドで、ProcessContainer（Windows 11）、IsolationSession（Windows 11）、WSLc（Windows、WSL を使う）、Bubblewrap（Linux）、LXC（Linux）、Seatbelt（macOS 15 以降）。6 つとも、安定版の契約 1.0.0（0.9.0-alpha も同じ）と開発用の契約 1.1.0-alpha の両方が受け付ける。ライフサイクルの列で受け付けるのは IsolationSession と WSLc だけで、ほかの 4 つは「ワンショットだけ」。この 2 つのセルを囲んだ枠の注 2 は、安定版でライフサイクルを持つのは IsolationSession と WSLc の 2 つで、ほかの 4 つが受け付けるのはワンショットのリクエストだけと書く。最後の 4 行は実験的なバックエンドで、Windows Sandbox（Windows）、MicroVM (NVX)（Windows x64）、Hyperlight（Windows と Linux、x64）、W365 for Agents（クラウド PC）。4 つとも安定版の契約は受け付けず、受け付けるのは 1.1.0-alpha だけ。ライフサイクルの列は、Windows Sandbox と MicroVM が受け付ける、Hyperlight が「ワンショットだけ」、W365 for Agents が「ライフサイクルだけ」。この 4 行の安定版の列を囲んだ、止めることを表す枠の注 1 は、使えるのは 1.1.0-alpha だけで、実験的な 4 つには変わる可能性がある 1.1.0-alpha と、実行時の明示的な許可が要り、本番の設定には安定版を使うと書く。このガイドでの実行の列は、ProcessContainer、IsolationSession、WSLc、Bubblewrap、Windows Sandbox、MicroVM が「実行した」、LXC が「root で実行した」、Hyperlight が「Windows だけ」、Seatbelt と W365 for Agents が「実行していない」。

</details>
<!-- /figure:R01 -->

MXC のバックエンドのレジストリには、11 の項目があります（[backend_registry.rs L34-L95](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L34-L95)）。そのうち 10 がバックエンドです。残る `vm` は、`process` と同じくインテントです。封じ込めの種類を表す名前で、MXC がホストごとにバックエンドに解決します（[models.rs L99-L137](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L99-L137)）。実験的なバックエンドは Windows Sandbox、MicroVM、Hyperlight、Windows 365 for Agents の 4 つで、この組み合わせはテストで固定されています（[backend_registry.rs L177-L188](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L177-L188)）。

| バックエンド | `containment` | 実験的 | ワンショットのリクエスト | ライフサイクルのリクエスト | レジストリの項目 |
|---|---|---|---|---|---|
| ProcessContainer | `processcontainer` | いいえ | `0.9.0-alpha`、`1.0.0`、`1.1.0-alpha` | — | [L35-L39](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L35-L39) |
| IsolationSession | `isolation_session` | いいえ | `0.9.0-alpha`、`1.0.0`、`1.1.0-alpha` | `0.9.0-alpha`、`1.0.0`、`1.1.0-alpha` | [L73-L77](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L73-L77) |
| WSLc | `wslc` | いいえ | `0.9.0-alpha`、`1.0.0`、`1.1.0-alpha` | `0.9.0-alpha`、`1.0.0`、`1.1.0-alpha` | [L40-L44](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L40-L44) |
| Bubblewrap | `bubblewrap` | いいえ | `0.9.0-alpha`、`1.0.0`、`1.1.0-alpha` | — | [L83-L87](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L83-L87) |
| LXC | `lxc` | いいえ | `0.9.0-alpha`、`1.0.0`、`1.1.0-alpha` | — | [L45-L49](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L45-L49) |
| Seatbelt | `seatbelt` | いいえ | `0.9.0-alpha`、`1.0.0`、`1.1.0-alpha` | — | [L78-L82](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L78-L82) |
| Windows Sandbox | `windows_sandbox` | はい | `1.1.0-alpha` | `1.1.0-alpha` | [L68-L72](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L68-L72) |
| MicroVM（NVX） | `microvm` | はい | `1.1.0-alpha` | `1.1.0-alpha` | [L58-L62](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L58-L62) |
| Hyperlight | `hyperlight` | はい | `1.1.0-alpha` | — | [L63-L67](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L63-L67) |
| Windows 365 for Agents | `w365_agents` | はい | — | `1.1.0-alpha` | [L88-L94](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L88-L94) |

ワンショットの列は、各契約のリクエストの型（[`0.9.0-alpha`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/published/v0_9_0_alpha/one_shot.rs#L13-L34)、[`1.0.0`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/published/v1_0_0/one_shot.rs#L14-L33)、[`1.1.0-alpha`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/dev/one_shot.rs#L15-L45)）に基づいています。`0.9.0-alpha` は、古い名前の `appcontainer` と `macos_sandbox` も受け付けます。ライフサイクルの列は、provision の型（[`0.9.0-alpha`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/published/v0_9_0_alpha/state_aware/provision/containment.rs#L4-L11)、[`1.0.0`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/published/v1_0_0/state_aware/provision/containment.rs#L4-L11)、[`1.1.0-alpha`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/dev/state_aware/provision/containment.rs#L4-L17)）に基づいています。WSLc のセッションの操作と、provision でのポートマッピングには、`1.1.0-alpha` が必要です（[schema.md L746-L751](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L746-L751)）。

実験的かどうかは、契約のバージョンとは別の区分です。実験的なバックエンドへのリクエストには、まだ変わる可能性がある開発用の契約 `1.1.0-alpha` を使います。さらに呼び出し側は、リクエストを実行するときに、実験的なバックエンドを許可しなければなりません。実行ツールでは `--experimental` を付け、V1.Dev の JSON API では実験的な機能のオプションを指定します。許可がなければ、MXC はリクエストを `backend_unavailable` で拒否します（[schema.md L891-L897](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L891-L897)、[versioning.md L573-L580](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L573-L580)、[nvx.md L145](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L145)、[02 基本概念](../02-core-concepts.md#実験的なバックエンドと許可)）。

`process` は、Windows では ProcessContainer、Linux では Bubblewrap、macOS では Seatbelt に解決されます。`vm` は `1.1.0-alpha` にだけあり、Windows では Windows Sandbox に解決されます（[dev/one_shot.rs L30-L38](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/dev/one_shot.rs#L30-L38)、[02 基本概念](../02-core-concepts.md#封じ込めインテントとバックエンド)）。v1.3.0 に Nanvix という名前のバックエンドはありません。`microvm` は NVX のランタイムで動き、以前の Nanvix のランタイムは使えません（[nanvix.md L1-L8](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nanvix/nanvix.md?plain=1#L1-L8)）。

## 各バックエンドが動く場所

ホストと前提条件は、[03 封じ込め方式の選び方](../03-choosing-containment.md#各バックエンドが動く場所) で詳しく説明しています。この表はその要約で、Rust の SDK のビルドに必要な feature を加えています。feature が必要なバックエンドを Rust のプログラムで使えるのは、その feature を有効にしたときだけです。既定で有効な feature はありません（[Cargo.toml L43-L57](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L43-L57)、[mod.rs L15-L51](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/mod.rs#L15-L51)）。

| バックエンド | ホスト | ホストに必要なもの | Rust の feature | 出典 |
|---|---|---|---|---|
| ProcessContainer | Windows 11 | Process Isolation に対応したビルド | なし | [os-version-support.md L5-L12](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L5-L12) |
| IsolationSession | Windows 11 | Session Isolation に対応したビルド、Windows による分離セッションの有効化、対話型のサインイン | `isolation_session` | [availability.md L5-L27](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L5-L27) |
| WSLc | Windows 10 1903 以降（x64）、2004 以降（ARM64） | WSL 3.0.5 以降、実行ファイルと同じフォルダーの `wslcsdk.dll`、コンテナーのイメージ | `wslc` | [wsl-container-getting-started.md L12-L19](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L12-L19) |
| Bubblewrap | Linux（x86-64 または AArch64） | カーネル 3.8 以降と `bwrap`。ネットワークをフィルタリングするには、`slirp4netns` などのツール | なし | [bubblewrap-backend.md L24-L31](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L24-L31)、[L1210-L1217](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1210-L1217) |
| LXC | Linux | LXC 5.0 以降と root。`network` セクションのないリクエストは、ホストを準備すれば root なしで実行できる | なし | [lxc-backend.md L37-L45](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L37-L45)、[L66-L69](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L66-L69) |
| Seatbelt | macOS 15 以降 | インストールは不要で、root も要らない。Learning Mode は `log` ツールで拒否を読み取る | なし | [seatbelt-backend.md L8-L17](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L8-L17)、[probe.rs L135-L161](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/probe.rs#L135-L161) |
| Windows Sandbox | Windows Sandbox を含む Windows のエディション | Windows Sandbox の機能の有効化と再起動、ハードウェアの仮想化 | なし | [windows-sandbox.md L190-L199](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L190-L199) |
| MicroVM（NVX） | Windows x64 | Windows Hypervisor Platform と、動いているハイパーバイザー | `microvm` | [nvx.md L10-L24](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L10-L24) |
| Hyperlight | Windows または Linux（x86-64） | WHP か KVM、`--with-hyperlight` を付けたビルド、`--setup-hyperlight` で入れたゲストのランタイム | `hyperlight` | [hyperlight-backend.md L10-L28](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L10-L28) |
| Windows 365 for Agents | 呼び出し側は Windows、Linux、macOS。コマンドはリモートの Windows のクラウド PC で動く | 承認されたテナント、許可されたプール、ID とサービスの資格情報 | なし | [w365agents-backend.md L5-L21](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L5-L21) |

## 各バックエンドが強制すること

ファイル、ネットワーク、UI の比較と、その条件は、[03 封じ込め方式の選び方](../03-choosing-containment.md#各バックエンドが強制できること) と図 F03 にあります。この表はそれを短くまとめ、環境変数、Learning Mode、Windows 365 for Agents を加えています。

| バックエンド | ファイル | 環境変数 | ネットワーク | UI | Learning Mode | 出典 |
|---|---|---|---|---|---|---|
| ProcessContainer | 読み取り専用、読み書き可能、拒否するパス。内容を読まずに一覧だけを取れるパス | 既定の環境変数を置き換えるブロックには、`SYSTEMROOT` と `LOCALAPPDATA` が必要 | アドレス、範囲、プロトコル、ポートのルールと、プロキシ | 強制する | あり | [schema.md L569-L577](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L569-L577)、[L523-L533](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L523-L533)、[networking.md L20-L48](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L20-L48) |
| IsolationSession | 拒否される | エージェントのアカウントの環境に追加する。`inheritDefaultEnv: true` のときだけ | すべてを許可する必要がある | 拒否される | なし | [schema.md L201-L224](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L201-L224)、[schema.md L526-L529](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L526-L529)、[05 IsolationSession](../architecture/05-isolationsession.md#ポリシーの制限) |
| WSLc | 読み取り専用か読み書き可能でマウントする。マウントと重なる拒否するパスは拒否される | イメージの `ENV` | すべて許可、すべて拒否、または組み込みのプロキシによるフィルタリング | 拒否される | なし | [wsl-container-getting-started.md L522-L528](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L522-L528)、[L736-L745](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L736-L745)、[wslc-state-aware.md L749-L757](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L749-L757)、[schema.md L535-L538](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L535-L538) |
| Bubblewrap | 読み取り専用、読み書き可能、拒否するパス | `PATH` と `TERM`。`process.cwd` を指定したときは `HOME` も | 数値のアドレスのルール、またはループバックのプロキシ | 強制しない | なし | [bubblewrap-backend.md L434-L450](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L434-L450)、[L1271-L1291](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1271-L1291) |
| LXC | 読み取り専用、読み書き可能、拒否するパス | `PATH` と `TERM`。`process.cwd` を指定したときは `HOME` も | iptables によるルール（root が必要）、またはループバックのプロキシ | 強制しない | なし | [lxc-backend.md L224-L241](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L224-L241)、[L443-L459](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L443-L459) |
| Seatbelt | 読み取り専用、読み書き可能、拒否するパス | `PATH`、`HOME`、`TERM`。`PWD` は常に設定される | 外向きの通信をすべて許可するか、すべて拒否する。ループバックは別に許可できる | 強制する | あり（`1.1.0-alpha` で） | [seatbelt-backend.md L64-L87](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L64-L87)、[L506-L523](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L506-L523) |
| Windows Sandbox | 既存のフォルダーを、読み取り専用か読み書き可能でマップする | 記載がない。このガイドの実行では、`process.env` はゲストに届かなかった（[L400-07 の手順 5](../../../workshops/L400-07-windows-sandbox/README.ja.md#手順-5使い捨ての-vm-でプローブを実行する)） | 確立したホストとの接続だけが許可される。ネットワークの節とプロキシは拒否される | ライフサイクルの操作では拒否される | なし | [windows-sandbox.md L155-L157](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L155-L157)、[L159-L161](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L159-L161)、[L180](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L180)、[bridge.rs L203-L208](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/bridge.rs#L203-L208)、[03](../03-choosing-containment.md#各バックエンドが強制できること) |
| MicroVM（NVX） | ランタイムが対応していれば、読み取り専用、読み書き可能、拒否するパス | ゲストの環境に追加する。`inheritDefaultEnv: true` のときだけ | ランタイムが対応していれば、ルール、ホストのループバック、プロキシ | 拒否される | なし | [nvx.md L155-L158](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L155-L158)、[L178-L183](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L178-L183) |
| Hyperlight | フォルダーが、ゲストの `/host/<name>` に現れる | 記載がない。このガイドの実行では、`process.env` はメッセージなしで受け付けられ、ゲストには届かなかった（[L400-08 の手順 9](../../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順-9hyperlight)） | 拒否される。ゲストにはネットワークがない | 強制しない | なし | [hyperlight-backend.md L129-L132](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L129-L132)、[mod.rs L469-L475](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/hyperlight/common/mod.rs#L469-L475)、[03](../03-choosing-containment.md#各バックエンドが強制できること) |
| Windows 365 for Agents | 拒否される | クラウド PC の環境。追加するには `inheritDefaultEnv: true` が必要 | 拒否される | 拒否される | なし | [w365agents-backend.md L44-L46](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L44-L46)、[L244-L247](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L244-L247) |

UI のポリシーを強制するのは、ProcessContainer と Seatbelt だけです。IsolationSession と WSLc は `ui` セクションを拒否します。UI のポリシーを強制しないバックエンドでは、セクションがあってもなくても、何も制限されません（[schema.md L668-L691](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L668-L691)）。Learning Mode も、ProcessContainer と Seatbelt にしかありません（[learning-mode.md L16-L20](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L16-L20)）。Seatbelt で使うには `1.1.0-alpha` のリクエストが必要で、`mxc-exec-mac` か V1.Dev の JSON API から送ります（[seatbelt-backend.md L412-L420](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L412-L420)）。

## 各バックエンドの呼び出し方

実行の方法の列は、[02 基本概念](../02-core-concepts.md#入出力) の入出力の方式（キャプチャ、ストリーミング、PTY、継承）で書いています。ライフサイクルは、provision、start、exec、stop、deprovision の操作のことです（[02 基本概念](../02-core-concepts.md#ライフサイクルワンショットと状態を持つもの)）。

| バックエンド | 実行の方法 | 型付きの V1 API | このガイドでの実行 |
|---|---|---|---|
| ProcessContainer | キャプチャ、ストリーミング、継承、stdout と stderr をまとめた 1 本のパイプ（.NET と Rust）。Node.js では `wxc-exec` を使う PTY | あり | Windows 11 で、L100-01 とその後の多くのラボで実行した（[L100-01](../../../workshops/L100-01-run-with-wxc-exec/README.ja.md#検証の記録)） |
| IsolationSession | キャプチャ、ストリーミング、PTY（プロビジョニングしたコンテナーでも）、ライフサイクル | あり | 3 つの SDK すべてで実行した（[L300-02](../../../workshops/L300-02-isolation-session/README.ja.md#検証の記録)） |
| WSLc | キャプチャ、ストリーミング（stdin は、stdin を指定して起動したときだけ）、ライフサイクル。PTY はない | あり | WSL 3.1.0.0 で実行した（[L300-03](../../../workshops/L300-03-wslc/README.ja.md#検証の記録)） |
| Bubblewrap | キャプチャ、ストリーミング、PTY、継承 | あり | WSL2 と、GitHub の Ubuntu のランナーで実行した（[L300-04](../../../workshops/L300-04-linux-backends/README.ja.md#検証の記録)）。Arm のランナー `ubuntu-24.04-arm` でも実行した（[L300-05](../../../workshops/L300-05-policy-tests/README.ja.md#検証の記録)） |
| LXC | キャプチャ、ストリーミング、PTY | あり | WSL2 と、GitHub の Ubuntu のランナーで、root として実行した（[L300-04](../../../workshops/L300-04-linux-backends/README.ja.md#検証の記録)） |
| Seatbelt | キャプチャ、ストリーミング、PTY、継承 | あり | 実行していない |
| Windows Sandbox | 作成して実行（stdin はバッファーにためられ、上限は 64 MiB）と、アイドル時のタイムアウトがないライフサイクルの操作 | なし | `wxc-exec` で実行した（[L400-07](../../../workshops/L400-07-windows-sandbox/README.ja.md#検証の記録)） |
| MicroVM（NVX） | キャプチャ、stdout と stderr のストリーミング（stdin と PTY はない）、ライフサイクル | なし | 実行した（[L400-08](../../../workshops/L400-08-microvm-hyperlight/README.ja.md#検証の記録)） |
| Hyperlight | 実行ツールで作成して実行する。出力は、実行ツールの stdout と stderr にそのまま出る。SDK からは実行を拒否される | なし | Windows でだけ実行した（[L400-08 の手順 9](../../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順-9hyperlight)） |
| Windows 365 for Agents | ライフサイクルだけ。キャプチャかストリーミング。PTY はない | なし | 実行していない |

起動の操作と、それぞれが対応するバックエンドは、API リファレンスに載っています（[Node.js api.md L10-L42](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L10-L42)、[.NET api.md L10-L37](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L10-L37)、[Rust api.md L14-L22](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L14-L22)）。ほかのバックエンドの制限は、それぞれのガイドにあります（[wsl-container-getting-started.md L284-L286](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L284-L286)、[windows-sandbox.md L201-L209](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L201-L209)、[nvx.md L143-L148](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L143-L148)、[hyperlight-backend.md L116-L120](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L116-L120)、[w365agents-backend.md L11-L25](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L11-L25)）。

安定版の 6 つのバックエンドには、3 つの SDK のどれにも、型付きの V1 の値かクラスがあります（[types.ts L111-L118](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/types.ts#L111-L118)、[ContainerRequest.cs L99-L213](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/ContainerRequest.cs#L99-L213)、[policy.rs L569-L594](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/policy.rs#L569-L594)）。実験的な 4 つは、実験的な機能を許可したうえで、実行ツールか、V1.Dev の API を含む JSON のエントリポイントから使います（[versioning.md L573-L580](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L573-L580)、[nvx.md L144-L145](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L144-L145)、[w365agents-backend.md L18-L25](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L18-L25)）。MXC 1.3.0 の SDK では Hyperlight を実行できません。SDK の JSON のエントリポイントは、`unsupported_containment` で拒否しました（[L400-08 の手順 8](../../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順-8sdk-で同じことをする)）。

SDK の検出で報告されるバックエンドは、SDK とそのビルドによって変わります。このガイドで使った PC では、TypeScript、C#、Rust の SDK のプラットフォームの対応状況に、それぞれ 4 つ、3 つ、1 つのバックエンドが載りました（[L200-05](../../../workshops/L200-05-pre-run-checks/README.ja.md#学んだこと)）。検出の結果は、コンテナーを実行するプログラムの中で確かめてください。

## 出典どうしが食い違う点

ここに挙げる食い違いは、上の表に関わるものです。[13 リリースと移行](../13-releases-and-migration.md#文書と動作の違い) には、これらを含め、このガイドが見つけた違いをすべて載せています。

| 項目 | ある出典の記載 | ほかの出典、または実行の結果 | 13 の該当箇所 |
|---|---|---|---|
| ライフサイクルを持つバックエンド | `isolation_session`、`windows_sandbox`、`wslc`（[schema.md L791-L793](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L791-L793)） | MicroVM と Windows 365 for Agents にも、ライフサイクルの操作がある（[nvx.md L144-L145](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L144-L145)、[w365agents-backend.md L11-L16](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L11-L16)） | [ライフサイクル](../13-releases-and-migration.md#ライフサイクル) |
| ライフサイクルのリクエストの契約 | IsolationSession は `0.9.0-alpha`、WSLc は `0.9.0-alpha` か `1.1.0-alpha` を使う（[schema.md L746-L751](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L746-L751)） | `1.0.0` もこれらのリクエストを定めていて（[schema.md L753-L755](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L753-L755)）、`wxc-exec` は `1.0.0` で、この 2 つのバックエンドをプロビジョニングした | [ライフサイクル](../13-releases-and-migration.md#ライフサイクル) |
| ProcessContainer へのライフサイクルの呼び出し | `unsupported_phase`（[container-lifecycle.md L925-L926](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L925-L926)） | `malformed_request` | [ライフサイクル](../13-releases-and-migration.md#ライフサイクル) |
| 実験的なバックエンド | MicroVM、Hyperlight、Windows Sandbox（[versioning.md L573-L576](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L573-L576)） | Windows 365 for Agents も実験的（[backend_registry.rs L88-L94](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L88-L94)） | [実験的なバックエンド](../13-releases-and-migration.md#実験的なバックエンド) |
| Linux での Hyperlight | Windows で実験的（[README.md L55-L59](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L55-L59)） | Windows と Linux で実験的（[backend_registry.rs L63-L67](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L63-L67)） | [実験的なバックエンド](../13-releases-and-migration.md#実験的なバックエンド) |
| Windows Hypervisor Platform | `HypervisorPlatform` の機能を有効にして再起動する（[nvx.md L21-L24](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L21-L24)） | Hyper-V が有効で、この機能が無効の PC で、MicroVM と Hyperlight が動いた | [実験的なバックエンド](../13-releases-and-migration.md#実験的なバックエンド) |
| Windows Sandbox での `process.env` | schema.md は環境変数の表の例外として 2 つのバックエンドを挙げているが、Windows Sandbox は含まれていない（[schema.md L523-L529](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L523-L529)）。Windows Sandbox のガイドには `process.env` の記載がない | バックエンドがゲストに渡すのは、コマンド、作業ディレクトリ、タイムアウトだけ（[bridge.rs L203-L208](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/bridge.rs#L203-L208)）。`process.env` で設定した変数は、ゲストでは空だった（[L400-07 の手順 5](../../../workshops/L400-07-windows-sandbox/README.ja.md#手順-5使い捨ての-vm-でプローブを実行する)） | [実験的なバックエンド](../13-releases-and-migration.md#実験的なバックエンド) |
| Hyperlight での `process.env` | schema.md が挙げる 2 つの例外に Hyperlight は含まれず（[schema.md L523-L529](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L523-L529)）、構成の表にも `process.env` の行がない（[hyperlight-backend.md L124-L133](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L124-L133)） | これを含むリクエストは終了コード 0 で終わったが、変数はゲストに届かず、そのことを知らせるメッセージもなかった（[mod.rs L469-L475](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/hyperlight/common/mod.rs#L469-L475)、[L400-08 の手順 9](../../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順-9hyperlight)） | [実験的なバックエンド](../13-releases-and-migration.md#実験的なバックエンド) |
| SDK での実験的なバックエンド | 公開されている v1 の SDK は、実験的なバックエンドを許可しない（[versioning.md L584-L588](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L584-L588)） | 型付きの V1 API についてはそのとおり。V1.Dev の JSON API では、オプトインを付けると MicroVM が動いた | [SDK](../13-releases-and-migration.md#sdk) |
| SDK での Hyperlight | Node.js の SDK は、プローブが報告すれば `hyperlight` を一覧に載せる（[platform.ts L285-L288](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L285-L288)） | SDK は `unsupported_containment` で実行を拒否した | [SDK](../13-releases-and-migration.md#sdk) |
| Node.js での ProcessContainer の PTY | 実行ツールを使う ProcessContainer の PTY がある（[Node.js api.md L38-L42](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L38-L42)） | 使えるのは `{ type: 'processcontainer' }` のときだけで、`{ type: 'process' }` は拒否された | [SDK](../13-releases-and-migration.md#sdk) |
| LXC と root | LXC には root が必要（[lib.rs L49-L50](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/lib.rs#L49-L50)） | `network` セクションのないリクエストは、ホストを準備すれば root なしで実行できる（[lxc-backend.md L66-L69](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L66-L69)） | [Bubblewrap と LXC](../13-releases-and-migration.md#bubblewrap-と-lxc) |

## このページで確かめていないこと

- 作成して実行するリクエストに `ui` セクションがあるとき、Windows Sandbox がどう扱うか。また、LXC がそのセクションを拒否するか、無視するか。
- SDK の JSON のエントリポイントで Windows Sandbox を実行できるか。このガイドでは、`wxc-exec` でだけ実行しました。
- Linux での Hyperlight、Seatbelt、Windows 365 for Agents、Arm の Windows。このガイドでは実行していません。Arm で実行したバックエンドは Bubblewrap だけで、GitHub の `ubuntu-24.04-arm` のランナーで実行しました（[L300-05](../../../workshops/L300-05-policy-tests/README.ja.md#検証の記録)）。

## 次のステップ

- [チートシート](cheat-sheet.md)：実行ツールのオプション、リクエストのフィールド、SDK の呼び出し、エラーコードを 1 ページにまとめたもの
- [03 封じ込め方式の選び方](../03-choosing-containment.md)：ワークロードに合うバックエンドの選び方
- [アーキテクチャ 09（実験的なバックエンド）](../architecture/09-experimental-backends.md)：実験的なバックエンドのしくみと、このガイドで実行したときに見たこと
- [13 リリースと移行](../13-releases-and-migration.md#文書と動作の違い)：v1.3.0 の文書と動作について、このガイドが見つけた違いのすべて
