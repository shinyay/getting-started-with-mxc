# よくある質問

[English](../en/11-faq.md) | 日本語

> **レベル：** すべて · **読む時間：** 約 15 分 · **対象：** MXC v1.3.0（2026-12-19 リリース）。答えは、2026-12-26 に、タグ `v1.3.0` の MXC のリポジトリ、答えからリンクしたほかの出典、このガイドの各ページと照らし合わせました。

このページでは、MXC とこのガイドについての質問に短く答えます。各答えには出典へのリンクがあり、最後に、詳しく説明しているページを示しています。答えに出てくる用語は、[12 用語集](12-glossary.md)で説明しています。

- [基本](#基本)
  - [MXC とは何ですか](#mxc-とは何ですか)
  - [MXC は Docker のようなコンテナーランタイムですか。Docker、Dev Containers、仮想マシンの代わりになりますか](#mxc-は-docker-のようなコンテナーランタイムですかdockerdev-containers仮想マシンの代わりになりますか)
  - [MXC はどの OS で動きますか](#mxc-はどの-os-で動きますか)
  - [MXC はオープンソースですか。ライセンスは何ですか](#mxc-はオープンソースですかライセンスは何ですか)
  - [MXC は誰のためのものですか](#mxc-は誰のためのものですか)
  - [既定で拒否とは、実際にはどういうことですか](#既定で拒否とは実際にはどういうことですか)
- [始め方](#始め方)
  - [管理者権限は必要ですか](#管理者権限は必要ですか)
  - [TypeScript、C#、Rust のどの SDK を使えばよいですか](#typescriptcrust-のどの-sdk-を使えばよいですか)
  - [コードを書かずに MXC を試せますか](#コードを書かずに-mxc-を試せますか)
  - [自分のマシンで MXC を動かせるかどうかは、どう確かめますか](#自分のマシンで-mxc-を動かせるかどうかはどう確かめますか)
  - [リクエストの契約はどのバージョンを使えばよいですか](#リクエストの契約はどのバージョンを使えばよいですか)
- [ポリシー](#ポリシー)
  - [ワークロードにネットワークを使わせるにはどうしますか](#ワークロードにネットワークを使わせるにはどうしますか)
  - [Windows で `env` を設定するとリクエストが失敗するのはなぜですか](#windows-で-env-を設定するとリクエストが失敗するのはなぜですか)
  - [許可したフォルダーの中にある一部のフォルダーだけをブロックできますか](#許可したフォルダーの中にある一部のフォルダーだけをブロックできますか)
  - [MXC でウィンドウ、クリップボード、入力を制限できますか](#mxc-でウィンドウクリップボード入力を制限できますか)
  - [ツールに必要な最小限のポリシーはどう見つけますか](#ツールに必要な最小限のポリシーはどう見つけますか)
- [ワークロードの実行](#ワークロードの実行)
  - [作成して実行する方式と、ライフサイクルの違いは何ですか](#作成して実行する方式とライフサイクルの違いは何ですか)
  - [コマンドの間で状態を保てるバックエンドはどれですか](#コマンドの間で状態を保てるバックエンドはどれですか)
  - [対話的なプログラムを動かせますか](#対話的なプログラムを動かせますか)
  - [長く動きすぎるコマンドはどう止めますか](#長く動きすぎるコマンドはどう止めますか)
- [GitHub Copilot](#github-copilot)
  - [GitHub Copilot は MXC を使っていますか](#github-copilot-は-mxc-を使っていますか)
  - [Copilot CLI でローカルサンドボックスを有効にするにはどうしますか](#copilot-cli-でローカルサンドボックスを有効にするにはどうしますか)
  - [管理者がサンドボックスの使用を必須にできますか](#管理者がサンドボックスの使用を必須にできますか)
- [セキュリティ](#セキュリティ)
  - [MXC はセキュリティ境界ですか。何から守れないのですか](#mxc-はセキュリティ境界ですか何から守れないのですか)
  - [実験的なバックエンドを本番で使えますか](#実験的なバックエンドを本番で使えますか)
  - [MXC は API キーなどのシークレットを守ってくれますか](#mxc-は-api-キーなどのシークレットを守ってくれますか)
  - [AI エージェントのツール呼び出しや MCP サーバーを MXC で動かせますか](#ai-エージェントのツール呼び出しや-mcp-サーバーを-mxc-で動かせますか)
- [トラブルシューティング](#トラブルシューティング)
  - [リクエストが `backend_unavailable` で失敗します。どうすればよいですか](#リクエストが-backend_unavailable-で失敗しますどうすればよいですか)
  - [失敗したのが MXC なのかコマンドなのかを、どう見分けますか](#失敗したのが-mxc-なのかコマンドなのかをどう見分けますか)
  - [ログや診断情報はどこで見られますか](#ログや診断情報はどこで見られますか)
- [リリースと今後](#リリースと今後)
  - [v1.3.0 で何が変わりましたか。どうアップグレードしますか](#v130-で何が変わりましたかどうアップグレードしますか)
  - [今後は何が予定されていますか](#今後は何が予定されていますか)
- [このガイドについて](#このガイドについて)
  - [このガイドは実際に何を、どこで動かしましたか](#このガイドは実際に何をどこで動かしましたか)
  - [誤りを見つけました。どう報告すればよいですか](#誤りを見つけましたどう報告すればよいですか)

## 基本

### MXC とは何ですか

MXC（Microsoft eXecution Container）は、MXC のリポジトリで「信頼できないコード（モデルの出力、プラグイン、ツール）を Windows、Linux、macOS で実行するための、**サンドボックス化されたコード実行システム**」と説明されています（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L3-L6)）。ホストアプリは、ワークロードが何にアクセスしてよいかをポリシーとして書きます。MXC はリクエストを検証し、ポリシーを実際に適用する OS の仕組みであるバックエンドを選んで、ワークロードを起動します（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L39-L46)）。呼び出し方は、TypeScript、C#、Rust の SDK を使う方法と、`wxc-exec.exe` などの実行ツールを使う方法があります。

詳しく：[01 MXC とは](01-what-is-mxc.md)、[02 基本概念](02-core-concepts.md#4-つの層)、[用語集](12-glossary.md)

### MXC は Docker のようなコンテナーランタイムですか。Docker、Dev Containers、仮想マシンの代わりになりますか

いいえ。MXC は新しい種類のコンテナーや仮想マシンではありません。GitHub Docs は MXC を「各 OS で使える分離の仕組みに、共通のインターフェイスを提供するクロスプラットフォームの技術」と説明しています（[GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes)）。分離の実体はバックエンドによって異なり、プロセスのサンドボックス、Linux のコンテナー、別のユーザーセッション、仮想マシンのいずれかです（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L716-L726)）。Docker、Dev Containers、VM は環境全体をパッケージ化したり動かしたりするものですが、MXC は 1 つのコマンドやプログラムが触れられる範囲を制限するものなので、併用できます。

詳しく：[04 比較](04-comparison.md#ひとことで言うと)、[MXC と Docker](04-comparison.md#mxc-と-docker)、[選び方](04-comparison.md#選び方)

### MXC はどの OS で動きますか

Windows 11（x64、ARM64）、Linux（x64、ARM64）、macOS（ARM64、x64）で動きます（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L53-L59)）。既定のバックエンドは、Windows では ProcessContainer、Linux では Bubblewrap、macOS では Seatbelt です。Seatbelt には macOS 15 以降が必要です。Windows の ProcessContainer には最低ビルドがあり、たとえば 24H2 では 26100.9278 以降が必要です（[os-version-support.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L7-L12)）。このガイドのラボは Windows と Linux だけで、macOS のラボはありません。

詳しく：[01 MXC とは](01-what-is-mxc.md#mxc-でのコンテナーの意味)、[05 MXC の環境の準備](05-setup.md#手順-1ホストを確かめる)、[バックエンドの対応表](reference/backend-matrix.md)

### MXC はオープンソースですか。ライセンスは何ですか

はい。MXC は MIT License のオープンソースです（[LICENSE.md](https://github.com/microsoft/mxc/blob/v1.3.0/LICENSE.md)）。2026-10-07 にリリースされたバージョン 1.0.0 が、SDK の最初の安定版のリリースでした。このガイドは MXC とは別のコミュニティのプロジェクトで、こちらも MIT License で公開しています。

詳しく：[01 MXC とは](01-what-is-mxc.md#現在の状況)、[CONTRIBUTING.md](../../CONTRIBUTING.md)

### MXC は誰のためのものですか

自分で書いていないコードを動かすアプリを作る人や運用する人のためのものです。GitHub Copilot はローカルサンドボックスに MXC を使っており、アプリやエージェントの開発者は自分のアプリに SDK を組み込みます。IT 管理者は組織での展開と管理を担います（[01 MXC とは](01-what-is-mxc.md#mxc-を使っているもの)）。このガイドには、セキュリティのレビュー担当者、プラットフォームや CI の担当者、MXC へのコントリビューター向けの学習パスもあります。

詳しく：[00 学習パス](00-learning-paths.md#役割別のパス)

### 既定で拒否とは、実際にはどういうことですか

ワークロードが使えるのは、ポリシーで許可したものだけです。許可していないファイルなどにアクセスするとブロックされ、OS はいつもの「Access is denied」（アクセスが拒否されました）のエラーを返します（[learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L5-L7)）。ネットワークのセクションを書かなければ、外向きと内向きの通信、ホストのループバックはすべて拒否されます（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L156-L160)）。UI のセクションを書かない場合、UI ポリシーを適用するバックエンドではすべて禁止になりますが、適用しないバックエンドでは何も制限されません（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L670-L675)）。なお、プロセスの起動に必要なものはバックエンドが用意するので、システムの環境がまったくない状態で動くわけではありません。

詳しく：[01 MXC とは](01-what-is-mxc.md#既定で拒否)、[02 基本概念](02-core-concepts.md#既定で拒否とバックエンドが用意するもの)

## 始め方

### 管理者権限は必要ですか

ほとんどのラボでは不要です。ProcessContainer は昇格せずに動き（[L100-01](../../workshops/L100-01-run-with-wxc-exec/README.ja.md#前提条件)）、Seatbelt は root を必要としません（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L15)）。Bubblewrap には、root もコンテナーランタイムも要りません（[bubblewrap-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L5-L10)）。LXC は事情が異なります。LXC のガイドには「ホストを特権なしの LXC 用に設定すれば、`network` セクションのない構成は sudo なしで実行できる。それ以外はすべて root が必要」とあります（[lxc-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L66-L69)）。ホストの準備で管理者が必要な作業もあります。たとえば Windows Sandbox の機能を有効にする作業や、IsolationSession のコンテナーが残すフォルダーを削除する作業です。IsolationSession を使うには Windows が分離セッションを有効にしている必要があり、MXC からは有効にできません（[availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L10-L27)）。

詳しく：[05 MXC の環境の準備](05-setup.md#手順-1ホストを確かめる)、[10 トラブルシューティング](10-troubleshooting.md#実行の前にホストに必要なもの)、[残るものと片付け](10-troubleshooting.md#残るものと片付け)

### TypeScript、C#、Rust のどの SDK を使えばよいですか

アプリの言語に合わせて選んでください。3 つの SDK には同じ V1 API があり、SDK を使うラボはどれも 3 つの言語で同じ手順を実行します。パッケージは `@microsoft/mxc-sdk`（Node.js 24 以降）、`Microsoft.Mxc.Sdk`（.NET 8 以降）、`mxc-sdk` クレートです（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L61-L79)）。Node と .NET のパッケージにはネイティブのランタイムが含まれます。Rust のクレートは、MXC と、機能として選んだバックエンドをアプリに組み込んでビルドします。このガイドでは 3 つともバージョン 1.3.0 を使っています。

詳しく：[05 MXC の環境の準備](05-setup.md#手順-2sdk-を入れる)、[L100-03](../../workshops/L100-03-sdk-quickstart/README.ja.md)、[チートシート](reference/cheat-sheet.md)

### コードを書かずに MXC を試せますか

はい、2 つの方法があります。実行ツールの `wxc-exec.exe` はリクエストの JSON ファイルを実行します。L100-01 ではこれを使い、Windows で許可される操作と拒否される操作を試します。GitHub Copilot CLI を使っているなら、L100-02 で MXC を使ったローカルサンドボックスを有効にし、何がブロックされるかを確かめられます。

詳しく：[L100-01](../../workshops/L100-01-run-with-wxc-exec/README.ja.md)、[L100-02](../../workshops/L100-02-copilot-local-sandbox/README.ja.md)、[05 MXC の環境の準備](05-setup.md#mxc-の-2-つの使い方)

### 自分のマシンで MXC を動かせるかどうかは、どう確かめますか

ワークロードを実行する前に、実行ツールか SDK に尋ねます。Windows では、`wxc-exec.exe --probe` がそのリクエストを ProcessContainer で適用できるかどうかを答え（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L170-L173)）、`--dry-run` はリクエストを実行せずに検証します（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L68-L70)）。Linux では、`lxc-exec --available-backends` がホストで使えるバックエンドを一覧にします（[bubblewrap-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1106-L1112)）。SDK にも同じ確認をする関数があります。SDK がホストを「対応している」と答えても、使いたいバックエンドが一覧にあるかを確かめてください。MXC はほかのバックエンドに切り替えて動かすことはしません。

詳しく：[05 MXC の環境の準備](05-setup.md#手順-4mxc-が動くことを確かめる)、[L200-05](../../workshops/L200-05-pre-run-checks/README.ja.md)、[10 トラブルシューティング](10-troubleshooting.md#実行の前にホストに必要なもの)

### リクエストの契約はどのバージョンを使えばよいですか

現在の安定版の契約である `"version": "1.0.0"` を使ってください。`0.9.0-alpha` も最小のサポート対象として受け付けられます。`1.1.0-alpha` は開発用の契約で、変更される可能性があります（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L880-L900)）。表記は完全に一致させる必要があります。既定値、範囲指定、最新版への読み替えはなく、バージョンのないリクエストは拒否されます。`1.1.0-alpha` は開発中の機能や実験的なバックエンドを使うときだけにし、本番では使わないでください。

詳しく：[02 基本概念](02-core-concepts.md#契約のバージョン)、[13 リリースと移行](13-releases-and-migration.md#0x-から-10-へ)

## ポリシー

### ワークロードにネットワークを使わせるにはどうしますか

`network` セクションを追加します。このセクションがないと、すべての通信が拒否されます（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L156-L160)）。外向きのルールでは、数値のアドレス範囲（CIDR）とポートを許可または拒否します。ルールは「直接のネットワークポリシーであり、ホスト名によるフィルターではない」と定められています（[policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L91-L98)）。ホスト名で許可したいときは、ホストが管理するプロキシを動かして `runtimeConfig.networkProxy` に設定します。WSLc 以外では、このとき外向きの通信を拒否にし、外向きのルールは書けません。宛先の絞り込みはプロキシが受け持ちます。プロキシの設定だけで直接の通信が止まるとは限りません（[policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L100-L110)）。Linux では、外向きのルールかプロキシがあると、Bubblewrap は隔離のモードではなくなり、`slirp4netns` などの追加のツールが必要になります（[アーキテクチャ 07](architecture/07-linux-backends.md#ネットワークモードの中身)）。Windows の IsolationSession では、ネットワークをまったく制限できません。リクエストで、すべての通信を許可する必要があります（[アーキテクチャ 03](architecture/03-policy-model.md#ネットワーク)）。

詳しく：[1 つの宛先だけを許可する](09-policy-cookbook.md#1-つの宛先だけを許可する)、[すべての通信を自分のプロキシに通す](09-policy-cookbook.md#すべての通信を自分のプロキシに通す)、[L200-02](../../workshops/L200-02-network-policy/README.ja.md)、[アーキテクチャ 03](architecture/03-policy-model.md#ネットワーク)

### Windows で `env` を設定するとリクエストが失敗するのはなぜですか

`process.env` を指定すると、`process.inheritDefaultEnv: true` も設定しない限り、既定の環境変数がその内容で置き換わります（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L506-L521)）。Windows のプロセスコンテナーには `SYSTEMROOT` と `LOCALAPPDATA` が必要なので、これらを含まない環境（`[]` も含みます）は「使われるのではなく、起動前に拒否される」とされ、エラーは `policy_validation` になります（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L523-L529)）。この 2 つの変数を実際の値で追加し、コマンドに必要なら `PATH` も加えてください。`inheritDefaultEnv` を設定する方法もあります。

詳しく：[コマンドに必要な変数だけを渡す](09-policy-cookbook.md#コマンドに必要な変数だけを渡す)、[アーキテクチャ 03](architecture/03-policy-model.md#封じ込めに影響するプロセスの設定)

### 許可したフォルダーの中にある一部のフォルダーだけをブロックできますか

はい。そのフォルダーを `deniedPaths` に書きます。このガイドのレシピでは、読み書きを許可したフォルダーの中に拒否したフォルダーを置き、Windows でも Linux でも拒否されたままであることを確かめました。Windows で `deniedPaths` を使うには PSEC が拒否に対応している必要があり、対応していないホストではリクエストが実行前に拒否されます（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L575-L577)）。パスが重なったときの扱いはバックエンドごとに決まっています。たとえば Windows の BaseContainer では、拒否したフォルダーの中でも、明示的に許可した子フォルダーは書き込めるままです（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L595-L605)）。

詳しく：[書き込めるプロジェクトの中の秘密を守る](09-policy-cookbook.md#書き込めるプロジェクトの中の秘密を守る)、[アーキテクチャ 03](architecture/03-policy-model.md#パスが重なるとき)、[L200-01](../../workshops/L200-01-filesystem-policy/README.ja.md)

### MXC でウィンドウ、クリップボード、入力を制限できますか

はい。ただし `ui` セクションを適用するのは Windows の ProcessContainer と macOS の Seatbelt だけです（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L683-L691)）。既定では `disable` が `true`、`clipboard` が `"none"`、`injection` が `false` なので、ワークロードはウィンドウもクリップボードも使えず、キーボードやマウスの入力を合成することもできません（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L677-L681)）。IsolationSession と WSLc は `ui` セクションを拒否し、実験的なバックエンドの MicroVM と Windows 365 for Agents も拒否します（[nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L158)、[w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L45-L46)）。それ以外のバックエンドは UI の制限を実装しておらず、セクションを拒否するか無視するかは、各バックエンドのガイドに書かれています（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L683-L691)）。Windows では、UI が必要なプログラムは許可するまで `0xC0000142` で失敗します。

詳しく：[UI を持つプログラムを許可する](09-policy-cookbook.md#ui-を持つプログラムを許可する)、[L200-03](../../workshops/L200-03-ui-policy/README.ja.md)、[アーキテクチャ 03](architecture/03-policy-model.md#ui)

### ツールに必要な最小限のポリシーはどう見つけますか

Windows の ProcessContainer か macOS の Seatbelt で Learning Mode を使います（[learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L16-L20)）。`captureDenials` を既定の `"block"` モードにすると、アクセスは拒否されたまま記録されるので、封じ込めは変わりません。記録を見て必要なものをポリシーに加え、もう一度実行します（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L297-L306)）。`"allow"` モードはすべてのアクセスを許可して記録するので、既定で拒否の原則が緩みます。`wxc-exec --audit` は「分析するワークロードに対するサンドボックスのセキュリティをすべて無効にする」ので、信頼できないコードには使わないでください（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L121-L124)）。

詳しく：[実行の記録からポリシーを作る](09-policy-cookbook.md#実行の記録からポリシーを作る)、[L300-01](../../workshops/L300-01-learning-mode/README.ja.md)、[02 基本概念](02-core-concepts.md#learning-mode)

## ワークロードの実行

### 作成して実行する方式と、ライフサイクルの違いは何ですか

作成して実行する方式（ワンショット）では、1 回の呼び出しでコンテナーを作り、コマンドを 1 つ実行して、コンテナーを削除します。ライフサイクルでは、これを provision、start、exec（何回でも可）、stop、deprovision の 5 つの呼び出しに分けます（[container-lifecycle.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L129-L144)）。provision はコンテナーの ID を返し、その ID はプログラムの側で保持する必要があります。MXC は「呼び出しをまたいで状態を持たない」からです（[container-lifecycle.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L59-L63)）。コマンドの間で状態を保つ必要がなければワンショットを使い、ライフサイクルのコンテナーは失敗したときも含めて必ず deprovision してください。

詳しく：[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#ワンショットとライフサイクル)、[02 基本概念](02-core-concepts.md#ライフサイクルワンショットと状態を持つもの)

### コマンドの間で状態を保てるバックエンドはどれですか

V1 の SDK では、IsolationSession と WSLc がライフサイクルに対応しているので、コンテナーのファイルやプロセスをコマンドの間で保てます（[container-lifecycle.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L296-L299)）。スキーマには Windows Sandbox も載っていますが、実験的なバックエンドで、実験的な機能の許可が必要です（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L791-L793)）。実験的なバックエンドの MicroVM と Windows 365 for Agents にも、開発用の契約 `1.1.0-alpha` でライフサイクルの操作があり、これらにも実験的な機能の許可が必要です（[policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/dev/policy.md?plain=1#L182-L190)）。ProcessContainer、Bubblewrap、LXC、Seatbelt はワンショットだけです。

詳しく：[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#ライフサイクルに対応するバックエンド)、[コマンドの間でコンテナーを残す](09-policy-cookbook.md#コマンドの間でコンテナーを残す)、[L300-02](../../workshops/L300-02-isolation-session/README.ja.md)、[L300-03](../../workshops/L300-03-wslc/README.ja.md)

### 対話的なプログラムを動かせますか

はい。一部のバックエンドでは疑似端末（PTY）を使えます。作成して実行する方式の PTY には、IsolationSession、Bubblewrap、LXC、Seatbelt が対応しています。既存のコンテナーでの PTY に対応しているのは IsolationSession だけです（[api.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L24-L30)）。Node.js の SDK では、`wxc-exec` を通して Windows の ProcessContainer でも PTY を開けます。入力を読むだけのプログラムなら、ストリーミングで起動すると書き込める stdin が得られます。

詳しく：[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#入出力)、[02 基本概念](02-core-concepts.md#入出力)、[L200-04](../../workshops/L200-04-ways-to-run/README.ja.md)

### 長く動きすぎるコマンドはどう止めますか

`process.timeout` をミリ秒で設定します。`0` の意味はバックエンドによって異なり、ProcessContainer、WSLc、LXC ではタイムアウトなしになります（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L498-L504)）。このガイドのレシピでは、3000 ms の制限で無限ループが `backend_error`、終了コード -1（Linux のシェルでは 255）で止まり、制限までに書き出された出力は残りました。

詳しく：[長く動きすぎるコマンドを止める](09-policy-cookbook.md#長く動きすぎるコマンドを止める)、[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#タイムアウトと終了)

## GitHub Copilot

### GitHub Copilot は MXC を使っていますか

はい。ローカルサンドボックスは、2026-10-07 に一般提供になりました。対象は、GitHub Copilot CLI、GitHub Copilot app、Agent Host を使う VS Code のセッションです（[GitHub Changelog](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/)）。この機能は「Microsoft eXecution Container（MXC）を基盤にしています」（[GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes)）。既定では無効です。Copilot のクラウドエージェントとクラウドセッションは MXC を使わず、GitHub がホストする Linux 環境で動きます。

詳しく：[06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md#copilot-が-mxc-を使う場所)、[Copilot が MXC を使う仕組み](06-github-copilot-and-mxc.md#copilot-が-mxc-を使う仕組み)

### Copilot CLI でローカルサンドボックスを有効にするにはどうしますか

`/sandbox enable` を実行します。有効になり、その設定が新しいセッションにも保存されます。1 つのセッションだけで有効にするには `/sandbox enable session` か `--sandbox` オプションを使います。適用中のポリシーは `/sandbox policy` で確認できます。Windows では、Copilot のサンドボックスに Windows 11 バージョン 25H2 の KB5124010 以降、またはバージョン 26H1 の KB5124006 以降が必要です。このガイドでは Copilot CLI 1.0.129 を使いました。

詳しく：[L100-02](../../workshops/L100-02-copilot-local-sandbox/README.ja.md)、[OS ごとに必要なもの](06-github-copilot-and-mxc.md#os-ごとに必要なもの)

### 管理者がサンドボックスの使用を必須にできますか

はい。Copilot のエンタープライズの managed settings にある `sandbox` キーを使います。このキーは、Copilot CLI、VS Code の Agent Host のセッション、Copilot app に対して「ローカルサンドボックスの最低限の制限を強制」します。たとえば `enabled: true` でサンドボックスを必須にし、`allowBypass: false` でサンドボックスの外で実行する手段をなくし、`failIfUnavailable: true` でサンドボックスを使えないホストではセッションをブロックします。このキーには Copilot CLI 1.0.93、VS Code 1.141.0、Copilot app 1.1.26 以降が必要です。ドキュメントには「それより古いクライアントからの接続はブロックされます」とあります（[Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#client-support-by-key)）。

詳しく：[07 企業での管理](07-enterprise-governance.md#github-copilot-の-managed-settings)、[06 組織の managed settings](06-github-copilot-and-mxc.md#組織の-managed-settings)、[L400-05](../../workshops/L400-05-copilot-managed-settings/README.ja.md)

## セキュリティ

### MXC はセキュリティ境界ですか。何から守れないのですか

MXC はバックエンドの仕組みでポリシーを適用するので、境界の強さはバックエンドによって異なります。プロセスのサンドボックスやコンテナーはホストのカーネルを共有し、VM を使うバックエンドは独自のカーネルを持ちます。封じ込めによって、生成された指示、出力、許可された操作が信頼できるものになるわけではありません（[MXC の概要](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/)）。サンドボックスを破棄しても、許可したフォルダーへの書き込みや、許可したネットワークサービスを通じた操作は元に戻りません（[MXC のアーキテクチャ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)）。また、許可したもの、渡した環境変数、MXC の外で動くホストのコードは守れません。

詳しく：[08 セキュリティモデル](08-security-model.md#ワークロードとコンピューターを隔てるもの)、[MXC が守らないもの](08-security-model.md#mxc-が守らないもの)、[01 MXC がしないこと](01-what-is-mxc.md#mxc-がしないこと)

### 実験的なバックエンドを本番で使えますか

いいえ。MicroVM、Hyperlight、Windows Sandbox、Windows 365 for Agents は実験的なバックエンドです。使うには開発用の契約 `1.1.0-alpha` と、明示的なオプトイン（実行ツールの `--experimental` フラグか、V1.Dev JSON API の実験用オプション）が必要です。上流のドキュメントは、開発用の契約のフィールドと実験的なバックエンドについて、「開発とテストのためのもので、本番環境で依存するためのものではない」としています（[api-reference README](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/README.md?plain=1#L18-L25)）。型付きの V1 SDK API はこれらを決して許可しないので、そうしたリクエストは `backend_unavailable` で失敗します（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L584-L588)）。

詳しく：[アーキテクチャ 09](architecture/09-experimental-backends.md#v130-での実験的の意味)、[02 基本概念](02-core-concepts.md#実験的なバックエンドと許可)

### MXC は API キーなどのシークレットを守ってくれますか

ワークロードの手が届かないところにシークレットを置いた場合に限ります。シークレットを含むファイルは拒否し、環境変数はコマンドに必要なものだけを渡してください。Windows では、`env` のないリクエストには既定のユーザープロファイルの環境が渡されるので、ユーザー用に保存した変数がワークロードに届きます（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L98-L111)）。一方、Linux の Bubblewrap はホストの環境変数を引き継ぎません（[bubblewrap-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L427-L430)）。ワークロードがいったんトークンを持つと、接続先の許可リストではそのトークンを守れません。L400-03 では、トークンをホストに置いたままワークロードにはプレースホルダーを渡し、プロキシがそれを本物のトークンに差し替えます。

詳しく：[08 環境変数](08-security-model.md#環境変数)、[ワークロードが持つ資格情報](08-security-model.md#ワークロードが持つ資格情報)、[L400-03](../../workshops/L400-03-credential-proxy/README.ja.md)、[資格情報をワークロードに渡さない](09-policy-cookbook.md#資格情報をワークロードに渡さない)

### AI エージェントのツール呼び出しや MCP サーバーを MXC で動かせますか

はい。L400-01 では Microsoft Copilot SDK 2.0.16 で作ったエージェントのシェルコマンドを MXC で動かし、TypeScript、C#、Rust の 3 つで試します。L400-02 ではローカルの MCP サーバーを stdio でサンドボックスの中で動かします。ポリシーを決めるのはモデルではなくホストアプリです。Microsoft Learn には、コーディングエージェントは「信頼できるロジックか人の承認なしに、自分の権限を選んだり広げたりしてはならない」と書かれています（[MXC のアーキテクチャ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)）。Copilot では、リモートの MCP サーバーはサンドボックスに入りません。

詳しく：[エージェントのツールのコマンドを封じ込める](09-policy-cookbook.md#エージェントのツールのコマンドを封じ込める)、[ローカルの MCP サーバーを実行する](09-policy-cookbook.md#ローカルの-mcp-サーバーを実行する)、[L400-01](../../workshops/L400-01-agent-tool-sandbox/README.ja.md)、[L400-02](../../workshops/L400-02-mcp-server-sandbox/README.ja.md)、[08 誰を信頼するか](08-security-model.md#誰を信頼するか)

## トラブルシューティング

### リクエストが `backend_unavailable` で失敗します。どうすればよいですか

`backend_unavailable` は、バックエンドに必要なものがホストに足りないことを表し、実行ツールは -1 で終了します（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L871-L884)）。よくある原因は、Windows Server や GitHub の `windows-latest` ランナーのように PSEC のない Windows、WSL や WSLc のファイルの不足、Windows のオプション機能が無効なことです。オプトインせずに実験的なバックエンドを使った場合も、同じコードになります（[experimental.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/experimental.rs#L19-L33)）。プローブや使えるバックエンドの一覧でホストを確かめてから、トラブルシューティングの表でメッセージを探してください。

詳しく：[10 実行の前にホストに必要なもの](10-troubleshooting.md#実行の前にホストに必要なもの)、[10 まず何が失敗したかを見分ける](10-troubleshooting.md#まず何が失敗したかを見分ける)

### 失敗したのが MXC なのかコマンドなのかを、どう見分けますか

stderr の最後と終了コードを見ます。MXC がリクエストを拒否した場合は、stderr の最後が 1 行の JSON（エラーのエンベロープ）になり、実行ツールは 1 で終了します。バックエンドがサンドボックスを用意できなかった場合や実行できなかった場合は、エンベロープが `backend_unavailable` か `backend_error` を示し、終了コードは -1（Linux のシェルでは 255）です（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L871-L875)）。エンベロープがなければコマンドは実行されており、終了コードはコマンド自身のものです（[script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L144-L173)）。コマンドがエンベロープに似た行を出力することもあるので、エンベロープは診断情報として扱ってください。MXC のドキュメントは「終了コードと、保持している `ScriptResponse` が正式な結果である」としています（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L896-L899)）。

詳しく：[10 まず何が失敗したかを見分ける](10-troubleshooting.md#まず何が失敗したかを見分ける)、[アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#エラーのエンベロープ)

### ログや診断情報はどこで見られますか

実行ツールには 3 つの方法があります。`--debug` は、リクエストの実行中に MXC の処理の流れを出力します（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L109-L116)）。ワンショットではコマンドの出力と混ざるので、手で実行するときに使ってください。`--log-file <path>` は、MXC の説明文と監査レコードをファイルに追記します。MXC は診断の出力で環境変数の値を伏せますが、このファイルからは「それでもパス、ケーパビリティ、ポリシーの形が分かる」ので、機密情報として扱ってください（[diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L325-L329)）。`MXC_DIAG_CONSOLE=1` は説明文を診断コンソールに送ります。Learning Mode では、コマンドがアクセスしようとしたものを記録できます。

詳しく：[10 詳しい情報を得る](10-troubleshooting.md#詳しい情報を得る)、[アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#デバッグ出力)

## リリースと今後

### v1.3.0 で何が変わりましたか。どうアップグレードしますか

2026-12-19 にリリースされた v1.3.0 では、`1.1.0-alpha` の契約を使う開発中の機能、`wxc-exec` の `--config-env` オプション（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L49-L52)）が追加され、ネイティブライブラリの読み込みが厳しくなりました（[リリースノート](https://github.com/microsoft/mxc/releases/tag/v1.3.0)）。安定版の契約のリクエストは、1.2 から変更する必要はありません。.NET の Release ビルドは `MXC_FFI_DIR` を無視し、Node.js では `MXC_FFI_DIR` を完全修飾パスにする必要があり、完全修飾でない `MXC_BIN_DIR` は無視されます。また、Windows では MXC のネイティブライブラリを `PATH` や作業ディレクトリから探さなくなりました。実行ツールは SDK と同じリリースのものを使ってください。Microsoft Learn にも「SDK パッケージと同じリリースのバイナリーを使う」とあります（[Learn：MXC のリリース](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/releases#command-line-tools)）。

詳しく：[13 v1.3.0](13-releases-and-migration.md#v1302026-12-19)、[1.2 から 1.3 へ](13-releases-and-migration.md#12-から-13-へ)、[チェックリスト](13-releases-and-migration.md#チェックリスト0x-から-130-へ一度に移る)

### 今後は何が予定されていますか

MXC のメンテナーは、マイルストーンを「長期のロードマップとしてではなく、1 か月先の分だけ計画します」と書いています。また、「マイルストーンの日付は計画上の目標で、リリースの日付を保証するものではありません」としています（[repository-management.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/repository-management.md?plain=1#L113-L116)）。2026-12-26 の時点で、発表済みでもまだ一般提供されていないものがあります。たとえば Intune の MXC ポリシー（プライベートプレビュー）や、Windows の ARM64 と Linux での MicroVM です。後者は v1.3.0 のドキュメントで今後の作業とされています（[nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L10-L12)）。どれも約束ではないので、予定を立てる前に出典を読み直してください。

詳しく：[14 ロードマップと今後](14-roadmap-and-future.md#このページの読み方)、[まだ使えないもの](14-roadmap-and-future.md#まだ使えないもの)

## このガイドについて

### このガイドは実際に何を、どこで動かしましたか

ラボは Windows 11 と Linux で動かしました。macOS のラボはありません。各ラボには、許可した操作が成功し、拒否した操作が想定どおりの理由で失敗することを確かめる検証スクリプトと、日付、OS のビルド、使ったバージョンを書いた検証の記録があります。ラボは 2026-12-23 から 2026-12-26 にかけて検証しました。各ページには、何をいつ動かしたかを書いています。CI では、MXC へのリンクが v1.3.0 に固定されていることと、英語と日本語のページの構成が一致していることを確かめています。

詳しく：[ハンズオンラボ](../../README.ja.md#ハンズオンラボ)、[このガイドの確認方法](../../README.ja.md#-このガイドの確認方法)、[00 学習パス](00-learning-paths.md#ラボを動かす環境)

### 誤りを見つけました。どう報告すればよいですか

訂正は歓迎します。[CONTRIBUTING.ja.md](../../CONTRIBUTING.ja.md) に、プルリクエストを出す前のルールと実行するチェックが書いてあります。英語と日本語の両方のページを更新し、何を確かめたかを書くことも含まれます。このガイドはコミュニティのガイドで、Microsoft や GitHub の公式の出版物ではありません。MXC 自体のセキュリティの脆弱性を見つけた場合は、公開の Issue を作らないでください。MXC の SECURITY.md には「公開の GitHub Issue でセキュリティの脆弱性を報告しないでください」とあります（[SECURITY.md](https://github.com/microsoft/mxc/blob/v1.3.0/SECURITY.md?plain=1#L10-L14)）。

詳しく：[コントリビューション](../../README.ja.md#-コントリビューション)、[08 セキュリティモデル](08-security-model.md)

## 次のステップ

- [12 用語集](12-glossary.md)：答えに出てくる用語
- [10 トラブルシューティング](10-troubleshooting.md)：実行が失敗したときの対処
- [00 学習パス](00-learning-paths.md)：役割とレベルに合わせた始め方
- [チートシート](reference/cheat-sheet.md)：実行ツールのオプション、リクエストのフィールド、SDK の呼び出し、エラーコードを 1 ページにまとめたもの
