# 実験的なバックエンド

[English](../../en/architecture/09-experimental-backends.md) | 日本語

> **レベル：** L300〜L400 · **読む時間：** 約 20 分 · **対象：** MXC v1.3.0

MXC v1.3.0 のドキュメントには、本番用ではないバックエンドが 5 つ載っています。MicroVM（NVX）、Windows Sandbox、Hyperlight、Windows 365 for Agents、Nanvix です。このうち Nanvix は、いまでは以前のランタイムの名前として残っているだけです。このページでは、まずコードの上で「実験的」が何を意味するかを説明し、次にバックエンドごとに、概要、ホストの要件、ビルドやインストールの方法、受け付けるポリシー、使えるエントリポイント、既知の制限をまとめます。最後に比較表と、1 台の Windows PC で実際に動かした結果を載せます。これらのバックエンドを試したい人や、コードを読みたい人に向けたページです。仕組み全体については [基本概念](../02-core-concepts.md#実験的なバックエンドと許可)、[全体像とレイヤー](01-overview-and-layers.md)、[契約とスキーマ](02-contracts-and-schemas.md) を参照してください。このページの内容はどれも本番で頼るものではありません。API リファレンスも、開発用の契約のフィールドと実験的なバックエンドは「開発とテスト用」だと書いています（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/README.md?plain=1#L18-L25)）。

## v1.3.0 での「実験的」の意味

実験的なバックエンドが動くには、次の 4 つの条件がそろう必要があります。

1. **レジストリでの分類。** エンジンのバックエンドレジストリは、バックエンドごとに本番用か実験的かを記録します。この分類は、契約の公開、ビルド時の機能、ホストで使えるかどうかとは別に決まります（[backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L4-L8)）。MicroVM、Hyperlight、Windows Sandbox、Windows 365 for Agents は実験的に分類されています（[backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L58-L94)）。
2. **開発用の契約。** これらの設定は安定版の `1.0.0` ではなく `1.1.0-alpha` にあります（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L475-L494)）。
3. **明示的な許可。** 呼び出し側が、実行ツールの `--experimental` か、V1.Dev の JSON API にある独立した実験用オプション（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/README.md?plain=1#L18-L22)）で明示的に有効にします。Windows の実行ツールは `wxc-exec` です（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L58-L60)）。Linux では `lxc-exec` で（[linux_executor_arguments.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L38-L40)、[linux_executor_arguments.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L117)）、Linux のエンジンが実行できる実験的なバックエンドは Hyperlight と Windows 365 for Agents だけです（[run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L290-L318)、[hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L40-L42)）。macOS では `mxc-exec-mac` で（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/mxc_darwin/src/main.rs#L48-L50)）、macOS のエンジンが実行できる実験的なバックエンドは Windows 365 for Agents だけです（[run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L327-L345)）。どの OS でも、エンジンは許可を確かめてから、そのホストのバックエンドを選びます（[run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L63-L67)）。契約のバージョンと許可は別のもので、本番用のバックエンドではこのフラグは無視されます（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L573-L582)）。
4. **処理の前に行うエンジンのチェック。** `require_experimental_optin` は、バックエンドが実験的で呼び出し側が有効にしていなければ `backend_unavailable` を返します。作成して実行する場合の解決処理とライフサイクルの振り分けの両方がこれを呼ぶので、どのエントリポイントからでも同じエラーになります（[experimental.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/experimental.rs#L4-L33)）。

型付きの V1 API は、決して許可を出しません。作成して実行する操作もライフサイクルの操作も、ネイティブの `experimental` 引数を常にオフで渡すので、実験的なバックエンドを要求すると `backend_unavailable` で失敗します（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L584-L588)）。同じページは、フラグで許可されるバックエンドとして MicroVM、Hyperlight、Windows Sandbox だけを挙げています（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L575)）。ただし、レジストリと Windows 365 のページを見ると、Windows 365 for Agents にもこのフラグが必要です（[w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L23-L25)）。

<!-- figure:A09 -->
![図 A09：実験的なバックエンドを許可できる入口は、2 種類だけ](../../../assets/figures/ja/experimental-opt-in.svg)

<details>
<summary>図 A09 の説明</summary>

実験的なバックエンドを許可できる 2 種類の入口を、行に入口、列にバックエンドを置いた表で示した図。印は、エンジンの許可の確認を通るかどうか。列は、本番の ProcessContainer（ほかの本番のバックエンドも同じ）と、実験的な MicroVM（NVX）、Hyperlight、Windows Sandbox、W365 for Agents。W365 for Agents の列の見出しには、使えるのは承認されたテナントだけと添えてある。行は 3 つの組に分かれ、実行ツール（Windows の wxc-exec）、V1.Dev の JSON API、型付きの V1 API の順。wxc-exec の --experimental なしの行は、ProcessContainer だけが通り、実験的な 4 つは backend\_unavailable。--experimental ありの行は、5 つとも通る。V1.Dev の JSON API も同じで、実験用のオプションがなければ実験的な 4 つは backend\_unavailable、あれば 5 つとも通る。型付きの V1 API の行（作成と実行もライフサイクルも含む、すべての操作）は、ProcessContainer だけが通り、実験的な 4 つは backend\_unavailable。右の注は 3 つ。注 1 は wxc-exec の 2 行の MicroVM と Hyperlight の枠で、この PC で確かめた結果。--experimental なしでは backend\_unavailable、ありではどちらも終了コード 0 で動いた（2026-12-22）。注 2 は --experimental ありの Windows Sandbox の枠で、確認を通っても、この PC では機能が無効なので、ホストの確認で backend\_unavailable、終了コード -1 になった（2026-12-22）。注 3 は型付きの V1 API の実験的な 4 列を囲む赤い枠で、型付きの V1 API は experimental を常にオフで渡すので、許可を出さない。V1.Dev と型付きの V1 の行は v1.3.0 の文書とコードによるもので、このページでは実行していない。下の強調した帯は、4 つがそろって動くこと。レジストリが実験的と分類し、設定は 1.1.0-alpha の契約にあり、呼び出し側が許可し、エンジンが処理の前に確かめる。

</details>
<!-- /figure:A09 -->

## MicroVM（NVX）

**概要。** `microvm` バックエンドは、署名済みの NVX エージェントバンドルを使い、Windows x64 ホスト上の Linux ゲストでコマンドを実行します（[nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L5-L8)）。Windows ARM64 と Linux のホストには、いま使える実行経路がありません（[nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L10-L12)）。

**ホスト。** Windows Hypervisor Platform、ハードウェア仮想化、動作中のハイパーバイザーが必要です。ページには、オプション機能 `HypervisorPlatform` を有効にして再起動するよう書かれています（[nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L21-L24)）。この機能が無効なときに何が起きたかは [この PC で観察したこと](#この-pc-で観察したこと) を参照してください。

**ビルドとインストール。** `build.bat --with-microvm` でビルドします（[build.bat](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L21)）。このフラグで Cargo の機能 `microvm` が有効になります（[Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L51)）。署名済みのバンドルは `aci_edge_sandboxes` クレートが用意し、実行ツールの隣にそろった状態で配布する必要があります（[nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L35-L41)）。リリースの ZIP には含まれています。Node と .NET から使う場合は `@microsoft/mxc-sdk-nvx-runtime-win32-x64` または `Microsoft.Mxc.Sdk.Nvx.Runtime` をインストールします（[nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L43-L48)）。署名はビルド時に確認され、実行時には確認し直しません（[nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L50-L63)）。

**要求。** 作成の要求には必ず、`mcr.microsoft.com` のようなレジストリホストを含むイメージを `microvm.image` に指定します。コマンドはゲストの POSIX シェルで実行されます（[nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L106-L120)）。実際に実行した要求は次のとおりです。

```json
{
  "version": "1.1.0-alpha",
  "containment": "microvm",
  "process": {
    "commandLine": "uname -a",
    "timeout": 120000
  },
  "microvm": {
    "image": "mcr.microsoft.com/azurelinux/base/core:3.0"
  }
}
```

**ポリシー、エントリポイント、ライフサイクル**（[nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L140-L160)）

- ファイルシステムとネットワークのポリシー（CIDR、プロトコル、ポートのルールを含む）と実行時のプロキシは、ランタイムが対応するケーパビリティを宣言していればエージェントに渡されます。`ui` セクション、書き込み可能な stdin、PTY は拒否されます。
- 使えるのは Rust の `v1::dev::run_json` と `spawn_json`、C ABI、Node と .NET の JSON エントリポイント、実行ツールです。型付きの V1 の要求では MicroVM を指定できません。
- ライフサイクル（provision、start、exec、stop、deprovision）に対応しています。ポリシーは provision の時点で固定され、エージェントの状態は `%LOCALAPPDATA%\Microsoft\MXC\nvx` に置かれます（[nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L100-L104)）。
- ワークロードのタイムアウトは最長 1 時間、取得できる出力は最大 64 MiB です。

## Windows Sandbox

**概要。** Windows Sandbox を使った VM レベルの分離です。作成して実行する場合は呼び出しごとに使い捨ての VM を新しく起動し、ライフサイクルの操作では、切り離されたホストのデーモンを通じて 1 つの VM を共有します（[windows-sandbox.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L7-L18)）。ゲストは `process.commandLine` を `cmd.exe /C` で実行します（[windows-sandbox.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L114)）。

**ホスト。** Windows Sandbox に対応した Windows のエディション、有効にしたオプション機能（再起動が必要）、ハードウェア仮想化が必要です（[windows-sandbox.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L190-L199)）。専用の Cargo の機能はありません。`wxc-exec` の機能は MicroVM、WSLC、Hyperlight、IsolationSession の分だけです（[Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/Cargo.toml#L31-L39)）。

**ポリシー**（[windows-sandbox.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L149-L171)）

- 読み取り専用と読み書き可能のパスは、既存のディレクトリを同じパスに割り当てます。拒否するパスは、これらの共有の外にある場合にだけ受け付けます。
- `network.egress` や `network.ingress` のセクションは、空であっても拒否されます。ゲストのファイアウォールが外部とのネットワークをブロックします。プロキシも拒否されます。
- ライフサイクルでは、ファイルシステムのポリシーを provision の時点でだけ受け付けます。

**セキュリティモデルと制限。** ゲストは別の Windows インスタンスです。ゲストからの接続は起動ごとのランダムな nonce を提示し、同じユーザーのプロセスは信頼境界の内側に残ります（[windows-sandbox.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L173-L188)）。VM はログオンセッションごとに 1 つだけで、作成して実行するたびに VM の起動時間がかかります。共有できるのはディレクトリだけ、ネットワークはブロックのみで、ライフサイクルのコンテナーにはアイドルタイムアウトがありません（[windows-sandbox.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L201-L209)）。

## Hyperlight

**概要。** Hyperlight は、ゲストのランタイム向けのソースコードを、Unikraft のユニカーネルを起動するマイクロ VM の中で実行します。マイクロ VM は実行ツール自身のプロセスの中で動き、Linux では KVM、Windows では WHP を使います（[hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L5-L8)、[hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L140-L146)）。`process.commandLine` はコマンドラインではなくソースコードです。ランタイムは `agent`（データ処理ライブラリ付きの CPython）、`python`、`python-shell`、`node`、`bash`、`dotnet-jit` から選びます（[hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L44-L70)）。

**ホスト、ビルド、インストール。** `/dev/kvm` か WHP のある x86_64、`--with-hyperlight` を付けたビルド、Linux では OpenSSL が必要です（[hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L10-L19)）。このフラグで Cargo の機能 `hyperlight` が有効になります（[build.bat](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L24)、[Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L52-L57)）。ランタイムは `--setup-hyperlight` でマシンごとに 1 回インストールします（[hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L21-L27)）。プローブは `hyperlightAvailable` を報告します（[platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L288)）。

**ポリシーと実行**（[hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L122-L133)）

- 読み書き可能と読み取り専用のディレクトリは、ゲストの `/host/<basename>` に現れます。拒否するパスは事前チェックで確認します。
- `network` は拒否されます。ゲストはネットワークなしで動きます。外向きのモデルをバックエンドのホスト経由のソケットにつなぐことが「次のステップ」とされています。
- `workingDirectory` は拒否されます。
- 実行のたびにウォームなスナップショットを復元します。ゲストの stdout はプロセスの stdout に直接出るので、`ScriptResponse.standard_out` は空のままです（[hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L110-L120)）。ページが説明しているのは、作成して実行する要求だけです。

実際に実行した要求は次のとおりです。

```json
{
  "version": "1.1.0-alpha",
  "containment": "hyperlight",
  "process": {
    "commandLine": "import sys, platform; print('hello from hyperlight', sys.version.split()[0], platform.system())",
    "timeout": 60000
  },
  "hyperlight": {
    "runtime": "python"
  }
}
```

## Windows 365 for Agents

**概要。** `w365_agents` バックエンドは、リモートの Windows Cloud PC でコマンドを実行します。この統合は開発中で、承認されたテナントでしか使えません。テナントへのアクセス、プール、資格情報の準備は MXC では行いません（[w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L5-L9)）。サービスについては [Windows 365 for Agents の概要](https://learn.microsoft.com/ja-jp/windows-365/agents/introduction-windows-365-for-agents) を参照してください。

**ライフサイクルのみ。** 作成して実行する方法はありません。`provision` で Cloud PC を確保し、`start` で準備ができるまで待ち、`exec` でコマンドを実行し、`stop` または `deprovision` で解放します（[w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L11-L16)）。Rust、.NET、Node の V1.Dev JSON API は Windows、Linux、macOS で動きますが、`wxc-exec` のライフサイクルコマンドは Windows でしか使えません。型付きの API、PTY、配置セッションは使えず、ローカルのプローブでは使えるかどうかを確認しません（[w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L18-L25)）。

**MXC が強制できることとできないこと。** ローカルのファイルシステム、ネットワーク、UI、クリップボード、プロキシのポリシーは、サービスの処理を始める前に拒否されます。MXC には Cloud PC 上でそれらを強制する手段がないためです（[w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L44-L46)）。kill は `remote_termination_unsupported` を返し、kill でも破棄でも予約は解放されません（[w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L276-L278)）。トークンは呼び出し側の環境変数（`W365A_GRAPH_TOKEN`、`W365A_CP_TOKEN`、`W365A_DP_TOKEN`）から読み取ります（[w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L50-L55)）。

**プールの検出とルーティング（v1.3.0）。** `poolId` を指定しないと、provision は Microsoft Graph（`/beta/me/cloudPcPools`）から呼び出し側に割り当てられたプールを一覧し、各プールのリソースから `poolUrl` を読み取ります。そして `availableSessionsCount` が 0 より大きいプールからだけ確保します（[w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L83-L104)）。そのあと MXC は、秘密情報を含まないルーティングの記録 `connection.json` をプールとセッションごとに保存し（[w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L158-L167)）、`sandboxId` として `w365:{poolId}:{sessionId}` を返します（[w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L282-L284)）。どちらも [v1.3.0 のリリース](https://github.com/microsoft/mxc/releases/tag/v1.3.0) で加わりました。一方、このバックエンドの設計文書はいまも「Proposed」のままです。[設計 1615](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1615-w365a-backend/README.md?plain=1#L5-L11) は設計の承認待ちで、[設計 1821](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1821-w365-discovery-routing/README.md?plain=1#L5-L8) は、v1.3.0 で検出とルーティングが出荷されたにもかかわらず「Implementation PRs: Not started」と書いています。

**その他の制限。** プールの選択には 120 秒の期限があり、`start` は最長 120 秒待ちます。`process.timeout` は最大 600,000 ms で、HTTP プロキシには対応していません（[w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L71)、[w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L233)、[w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L249)、[w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L224)）。このバックエンドは実行していません。

## Nanvix

v1.3.0 では、Nanvix は独立したバックエンドではありません。アップストリームのページによると、現在の `microvm` の実装は Windows x64 で署名済みの NVX ランタイムを使います。以前の Nanvix ランタイム、その Linux での実行経路、ファイルシステムのコピーバックの仕組みは「このフェーズでは使えません」（[nanvix.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nanvix/nanvix.md?plain=1#L3-L8)）。v1.3.0 の `microvm` が何をするかは、上の MicroVM の節を参照してください。

## 比較

| | MicroVM（NVX） | Windows Sandbox | Hyperlight | Windows 365 for Agents | Nanvix |
|---|---|---|---|---|---|
| 境界 | Linux ゲストの VM | 使い捨ての Windows VM | 実行ツールのプロセス内のユニカーネルのマイクロ VM | リモートの Cloud PC | —（名前は NVX が引き継ぎ） |
| ホスト OS | Windows x64 | Windows | Windows x64、Linux x86_64 | Windows、Linux、macOS（呼び出し側） | — |
| 実行方法 | 作成して実行、ライフサイクル | 作成して実行、ライフサイクル | 作成して実行 | ライフサイクルのみ | — |
| ネットワーク | ランタイムが宣言すればルールを適用、プロキシ | ブロック。ネットワークのポリシーはすべて拒否 | なし。ポリシーは拒否 | ローカルのポリシーは拒否 | — |
| ファイルシステム | 読み取り専用、読み書き可能、拒否 | 同じパスでのディレクトリ共有 | `/host/<basename>` へのマウント | ローカルのポリシーは拒否 | — |
| 状態 | 実験的 | 実験的 | 実験的 | 実験的、承認済みテナントのみ | 以前のランタイムは使えない |

出典は上の各節です。すべてのバックエンドのライフサイクル対応については [ライフサイクルと入出力](10-lifecycle-and-io.md) を参照してください。

## 記載されている今後の作業

ここに挙げるのは v1.3.0 のドキュメントにある記述で、約束ではありません。

- NVX：Windows ARM64 と Linux のホストへの対応は「今後の作業」です（[nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L10-L12)）。
- Hyperlight：外向きのモデルをホスト経由のソケットにつなぐことが「次のステップ」です（[hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L132)）。
- Windows 365 for Agents：「広く使えるようにする作業が進んでいます」（[w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L5-L6)）。

## この PC で観察したこと

2026-12-22 に、Windows 11 Enterprise 26H2（ビルド 26300.10191）で `wxc-exec.exe` v1.3.0（x64）を実行しました。オプション機能の状態は、変更せずに読み取りました。

```text
Name                          InstallState
----                          ------------
VirtualMachinePlatform                   1
HypervisorPlatform                       2
Microsoft-Hyper-V-All                    1
Containers-DisposableClientVM            2
```

`1` は有効、`2` は無効です。`wxc-exec.exe --probe` は `"hyperlightAvailable": true` を報告しました。プローブには MicroVM のフィールドはありません。

**`--experimental` を付けない場合**、どちらの要求もエンジンのチェックで止まりました。

```text
{"error":{"code":"backend_unavailable","message":"the 'microvm' backend is experimental; enable experimental features to use it"}}
{"error":{"code":"backend_unavailable","message":"the 'hyperlight' backend is experimental; enable experimental features to use it"}}
```

**`--experimental` を付けた場合**、MicroVM はゲストのカーネルを表示し（終了コード 0、6.6 秒）、Hyperlight はゲストの Python のバージョンを表示しました（終了コード 0、1.9 秒）。

```text
Linux nvx-sandbox 6.18.38 #1 SMP PREEMPT_DYNAMIC Fri Nov  6 20:10:54 UTC 2026 x86_64 x86_64 x86_64 GNU/Linux
hello from hyperlight 3.12.15 Unikraft
```

**Windows Sandbox** は `--experimental` を付けても、機能が無効なためホストのチェックで失敗しました（終了コード -1）。

```text
{"error":{"code":"backend_unavailable","extended_error":"WindowsSandbox.exe not found; enable the Windows Sandbox optional feature","message":"Windows Sandbox is not available on this host. Enable the 'Containers-DisposableClientVM' optional feature and reboot."}}
```

要求は、アップストリームの例のコマンドを `cmd /c echo` にしたものです。

```json
{
  "version": "1.1.0-alpha",
  "containment": "windows_sandbox",
  "process": {
    "commandLine": "cmd /c echo hello from wsb",
    "timeout": 120000
  }
}
```

これらの実行から、ドキュメントに補足できることは次のとおりです。

1. **`HypervisorPlatform` は無効でしたが、MicroVM と Hyperlight は動きました。** それでも WHP は使われています。NVX のテンプレート取得時のログ（2026-12-21 に記録）には `openvmm --hypervisor whp` と、WHP パーティションを構成した記録があります。Hyper-V が有効なこのホストでは、ドキュメントにある「有効にして再起動」の手順は不要でした。WHP が不要だという意味ではありません（[nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L21-L24)、[hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L17)）。
2. **NuGet のランタイムのエラー。** [v1.3.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.3.0) は、NVX ランタイムのパッケージの既知の制限として MSB3030 を挙げています。試したときのエラーは MSB3021 で、原因は 260 文字を超えるパスでした。2026-12-21 には、プロジェクトのフォルダーを短いパスにすると解消しました。2026-12-25 には、[L400-08](../../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順が失敗したとき) のフォルダーで同じエラーが 30 回出ました。そのため、このラボの `Directory.Build.props` は、ビルドの出力を一時フォルダーの下の短いフォルダーに移しています。
3. **SDK での Hyperlight の扱い。** 2026-12-21 には、Node は `hyperlight` を使える方式の一覧に含めていました（プローブが `hyperlightAvailable` を報告すると追加します。[platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L288)）。しかし、ストリーミングの `runJson` で要求すると `unsupported_containment` が返りました。.NET は方式の一覧に含めず、`HyperlightAvailable` という事実だけを公開しています（[PlatformDiscovery.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/PlatformDiscovery.cs#L168)）。2026-12-22 には、このページでは SDK を実行していません。[L400-08](../../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順-8sdk-で同じことをする) では 2026-12-25 と 2026-12-26 に実行し、開発用の JSON API で Hyperlight を要求すると、TypeScript、C#、Rust のどれでも `unsupported_containment` が返りました。Rust のプログラムを `mxc-sdk` の機能 `hyperlight` を有効にしてビルドしても同じです（[dispatch.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/dispatch.rs#L80-L97)）。方式の一覧は確かめていません。
4. **README の印。** README のバックエンドの表は、Linux の `hyperlight` に、Windows では付いている実験的の印を付けていません（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L55-L59)）。一方、レジストリは両方で Hyperlight を実験的としています（[backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L63-L67)）。
5. **ライフサイクルの一覧。** スキーマは「現時点で」ライフサイクルに対応するバックエンドを `isolation_session`、`windows_sandbox`、`wslc` としています（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L791-L793)）。しかし、MicroVM と Windows 365 for Agents もライフサイクルの操作に対応しています。

ハンズオンは 2 つのラボです。[L400-07](../../../workshops/L400-07-windows-sandbox/README.ja.md)（Windows Sandbox。機能が有効な PC で実施）と、[L400-08](../../../workshops/L400-08-microvm-hyperlight/README.ja.md)（MicroVM。Hyperlight の短い節付き。ハイパーバイザーが動いている Windows x64 で実施）です。

## 検証した内容

| 内容 | 環境 | 結果 |
|---|---|---|
| オプション機能の状態 | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64、wxc-exec v1.3.0 | `HypervisorPlatform` と `Containers-DisposableClientVM` は無効、Hyper-V は有効 |
| `wxc-exec --probe` | 同上 | `hyperlightAvailable: true` |
| `--experimental` なしの MicroVM と Hyperlight | 同上 | `backend_unavailable`、終了コード -1 |
| `--experimental` 付きの MicroVM と Hyperlight | 同上 | 実行できた。終了コード 0 |
| `--experimental` 付きの Windows Sandbox | 同上 | `backend_unavailable`（機能が無効）、終了コード -1 |
| Windows 365 for Agents、Nanvix、SDK のエントリポイント | なし | 実行していない。v1.3.0 のドキュメントとコードに基づく |

## まとめ

| トピック | 覚えておくこと |
|---|---|
| 許可 | レジストリがバックエンドに印を付け、呼び出し側が有効にし、エンジンが最初に確認する。型付きの V1 は決して許可しない |
| MicroVM | 署名済みの NVX バンドルによる Linux ゲスト。Windows x64。JSON のみ。ライフサイクルに対応 |
| Windows Sandbox | 使い捨ての Windows VM。ネットワークのポリシーは不可。オプション機能が必要 |
| Hyperlight | プロセス内のユニカーネル。ランタイム向けのソースを実行。ネットワークなし。作成して実行のみ |
| Windows 365 for Agents | 承認済みテナントのみ。ライフサイクルのみ。リモートの Cloud PC。ローカルのポリシーは拒否 |
| Nanvix | 以前のランタイムは使えない。`microvm` は NVX を使う |

## 次のステップ

- [全体像とレイヤー](01-overview-and-layers.md)（バックエンドレジストリ）
- [契約とスキーマ](02-contracts-and-schemas.md)（開発用の契約）
- [ライフサイクルと入出力](10-lifecycle-and-io.md)
- [macOS のバックエンド](08-macos-backend.md)
