# MXC 入門ガイド（Microsoft eXecution Container）

[![Docs check](https://github.com/shinyay/getting-started-with-mxc/actions/workflows/docs-check.yml/badge.svg)](https://github.com/shinyay/getting-started-with-mxc/actions/workflows/docs-check.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![MXC v1.3.0](https://img.shields.io/badge/MXC-v1.3.0-0078d4)](https://github.com/microsoft/mxc/releases/tag/v1.3.0)

[English](README.md) | 日本語

> **AI エージェントが実行しようとするコマンドのような信頼できないコードを、許可した範囲のアクセスだけで実行する。**

英語と日本語で読める MXC のガイドです。最初の `wxc-exec` コマンドから、エンジンのソースコードまでを扱います。MXC とは何か、どのように動くのかを説明し、Windows と Linux で試せる 4 段階のハンズオンラボを用意しています。開発者、セキュリティエンジニア、プラットフォームエンジニア、IT 管理者、コントリビューターを対象にしています。

> [!NOTE]
> これはコミュニティによるガイドで、Microsoft や GitHub の公式な文書ではありません。対象は、2026-12-19 にリリースされた **MXC v1.3.0** です。記載内容は、2026-12-21 に v1.3.0 の資料と実機で確認しました。
>
> 🚧 このガイドは段階的に公開しています。リンクのない項目は予定で、今後の更新で追加します。

---

## 📖 MXC とは

MXC は、オープンソースのソフトウェアです。README では、「信頼できないコード（モデルの出力、プラグイン、ツール）を Windows、Linux、macOS で実行するための、サンドボックス化されたコード実行システム」と説明されています（[README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L3-L6)）。ホストアプリと呼ばれるアプリが、MXC の SDK を使って、ワークロードと、そのワークロードがアクセスしてよいものを記述します。MXC はそのリクエストを検証してバックエンドを選び、ポリシーを適用するコンテナーの中でワークロードを実行します（[README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L39-L46)）。ポリシーで許可していないアクセスは拒否されます（[learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L5-L7)）。

プロジェクトの [README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L1) では Microsoft eXecution Container、[Microsoft Learn](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/) では Microsoft Execution Containers（日本語版では「Microsoft実行コンテナー」）と呼ばれていますが、どちらも同じプロジェクトです（[用語の対応表](docs/ja/reference/terminology.md)）。

```mermaid
flowchart LR
    host["ホストアプリ<br/>アプリ、エージェント、ツール"] -->|"ワークロード + ポリシー"| sdk["MXC の SDK<br/>.NET、Node、Rust"]
    sdk --> mxc["MXC<br/>リクエストを検証し<br/>バックエンドを選ぶ"]
    mxc --> backend["バックエンド<br/>ProcessContainer、WSLc、<br/>Bubblewrap、Seatbelt など"]
    backend --> workload["ワークロード<br/>ポリシーが許可した<br/>ものにだけアクセスできる"]
```

MXC は、2026-10-07 の [v1.0.0](https://github.com/microsoft/mxc/releases/tag/v1.0.0) で一般提供（GA）になりました。同じ日に GitHub は、GitHub Copilot のローカルサンドボックスが「Microsoft eXecution Container (MXC) によって実現されている」と発表しています（[GitHub Changelog](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/)）。

プラットフォームごとに、既定のバックエンドと、選択できるほかのバックエンドがあります（[README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L53-L59)）。

| プラットフォーム | 既定のバックエンド | ほかのバックエンド | 開発用の契約でだけ使えるもの |
|---|---|---|---|
| Windows 11（x64、ARM64） | ProcessContainer | IsolationSession、WSLc | Windows Sandbox、MicroVM（x64 のみ）、Hyperlight |
| Linux（x64、ARM64） | Bubblewrap | LXC | Hyperlight |
| macOS（ARM64、x64） | Seatbelt | — | — |

最後の列のバックエンドは、安定版の契約 `1.0.0` には含まれていません（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/stable/mxc-config.schema.1.0.0.json)）。使うには開発用の契約 `1.1.0-alpha` が必要で、MXC はこれらをすべて実験的なバックエンドとして登録しています（[backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L58-L72)）。プロジェクトの README で実験的と示されているのは、Windows のものだけです。

---

## 🗺️ 学習パス

役割に合ったパスを選んでください。各パスは、[学習パス](docs/ja/00-learning-paths.md)でレベル別、役割別に説明しています。

| こんな人は | 最初に | 次に |
|---|---|---|
| 🟢 MXC が初めての人 | [MXC とは](docs/ja/01-what-is-mxc.md) → [基本概念](docs/ja/02-core-concepts.md) → [L100-01](workshops/L100-01-run-with-wxc-exec/README.ja.md) | [L100-02](workshops/L100-02-copilot-local-sandbox/README.ja.md)、[L100-03](workshops/L100-03-sdk-quickstart/README.ja.md) |
| 🤖 GitHub Copilot を使っている人 | [GitHub Copilot と MXC](docs/ja/06-github-copilot-and-mxc.md) → [L100-02](workshops/L100-02-copilot-local-sandbox/README.ja.md) | [セキュリティモデル](docs/ja/08-security-model.md) |
| 🧑‍💻 アプリ開発者 | [基本概念](docs/ja/02-core-concepts.md) → [環境の準備](docs/ja/05-setup.md) → [L100-03](workshops/L100-03-sdk-quickstart/README.ja.md) | [L200-01](workshops/L200-01-filesystem-policy/README.ja.md)、[L200-02](workshops/L200-02-network-policy/README.ja.md)、[L200-04](workshops/L200-04-ways-to-run/README.ja.md)、[L200-05](workshops/L200-05-pre-run-checks/README.ja.md) |
| 🦾 AI エージェントの開発者 | [L100-03](workshops/L100-03-sdk-quickstart/README.ja.md) → [L200-04](workshops/L200-04-ways-to-run/README.ja.md) | [L300-02](workshops/L300-02-isolation-session/README.ja.md)、[L300-03](workshops/L300-03-wslc/README.ja.md)、[L400-01](workshops/L400-01-agent-tool-sandbox/README.ja.md)、[L400-02](workshops/L400-02-mcp-server-sandbox/README.ja.md)、[L400-03](workshops/L400-03-credential-proxy/README.ja.md) |
| 🔒 セキュリティエンジニア | [セキュリティモデル](docs/ja/08-security-model.md) → [L200-02](workshops/L200-02-network-policy/README.ja.md)、[L200-03](workshops/L200-03-ui-policy/README.ja.md) | [L300-01](workshops/L300-01-learning-mode/README.ja.md)、[L400-03](workshops/L400-03-credential-proxy/README.ja.md) |
| 🏗️ プラットフォームや CI のエンジニア | [封じ込め方式の選び方](docs/ja/03-choosing-containment.md) → [L300-04](workshops/L300-04-linux-backends/README.ja.md) | [L300-05](workshops/L300-05-policy-tests/README.ja.md)、[L400-06](workshops/L400-06-build-from-source/README.ja.md) |
| 🏢 IT 管理者 | [企業での管理](docs/ja/07-enterprise-governance.md) → [L400-05](workshops/L400-05-copilot-managed-settings/README.ja.md) | [セキュリティモデル](docs/ja/08-security-model.md) |
| 🔬 エキスパート、コントリビューター | アーキテクチャの 01〜13 | [L400-04](workshops/L400-04-dev-json-api/README.ja.md)、[L400-06](workshops/L400-06-build-from-source/README.ja.md)、[L400-07](workshops/L400-07-windows-sandbox/README.ja.md)、[L400-08](workshops/L400-08-microvm-hyperlight/README.ja.md) |

---

## 📚 収録内容

### ガイド

| 文書 | 内容 |
|---|---|
| [00 学習パス](docs/ja/00-learning-paths.md) | レベル別、役割別のおすすめの順序 |
| [01 MXC とは](docs/ja/01-what-is-mxc.md) | MXC をまったく知らない人のための説明 |
| [02 基本概念](docs/ja/02-core-concepts.md) | ホストアプリ、ワークロード、ポリシー、バックエンド、ライフサイクル、入出力、既定で拒否 |
| [03 封じ込め方式の選び方](docs/ja/03-choosing-containment.md) | バックエンドの種類と選び方 |
| [04 比較](docs/ja/04-comparison.md) | Docker、Dev Containers、Windows Sandbox、VM、AppContainer、gVisor と Firecracker、Copilot のクラウドサンドボックス |
| [05 環境の準備](docs/ja/05-setup.md) | OS ごとの要件、SDK と `wxc-exec` の導入、動作の確認 |
| [06 GitHub Copilot と MXC](docs/ja/06-github-copilot-and-mxc.md) | Copilot CLI、GitHub Copilot app、VS Code のローカルサンドボックス |
| [07 企業での管理](docs/ja/07-enterprise-governance.md) | Intune、Copilot の managed settings、段階的な展開、Microsoft Entra Agent ID、Defender、Purview、Agent 365、Windows 365 |
| [08 セキュリティモデル](docs/ja/08-security-model.md) | 脅威モデル、MXC が守れることと守れないこと、残るリスク、多層防御 |
| [09 ポリシーのレシピ集](docs/ja/09-policy-cookbook.md) | よくある作業のためのポリシー |
| [10 トラブルシューティング](docs/ja/10-troubleshooting.md) | よくある失敗と対処 |
| [11 FAQ](docs/ja/11-faq.md) | よくある質問 |
| [12 用語集](docs/ja/12-glossary.md) | MXC の用語の解説 |
| [13 リリースと移行](docs/ja/13-releases-and-migration.md) | v0.6 から v1.3 までの変更と、文書の記述と実際の動作の既知の違い |
| [14 ロードマップと今後](docs/ja/14-roadmap-and-future.md) | 公開資料に書かれた計画や方向性を、それぞれの日付とともに紹介します。いずれも約束されたものではありません。 |

### アーキテクチャ

| 文書 | 内容 |
|---|---|
| [01 全体像とレイヤー](docs/ja/architecture/01-overview-and-layers.md) | crate、実行ツール、SDK の構成と、リクエストがそれらを通る流れ |
| [02 契約とスキーマ](docs/ja/architecture/02-contracts-and-schemas.md) | リクエストの JSON と、契約のバージョン管理 |
| [03 ポリシーモデル](docs/ja/architecture/03-policy-model.md) | ファイルシステム、ネットワーク、UI のポリシーと、各バックエンドでの適用のしかた |
| [04 ProcessContainer](docs/ja/architecture/04-processcontainer.md) | BaseContainer による Windows のプロセスの分離 |
| [05 IsolationSession](docs/ja/architecture/05-isolationsession.md) | Windows の分離セッション（isolation session）でワークロードを実行する仕組み |
| [06 WSLc](docs/ja/architecture/06-wslc.md) | WSL を使って Windows 上で動かす Linux のコンテナー |
| [07 Linux のバックエンド](docs/ja/architecture/07-linux-backends.md) | Bubblewrap と LXC |
| [08 macOS のバックエンド](docs/ja/architecture/08-macos-backend.md) | Seatbelt |
| [09 実験的なバックエンド](docs/ja/architecture/09-experimental-backends.md) | MicroVM（NVX）、Windows Sandbox、Hyperlight、Windows 365 for Agents、Nanvix |
| [10 ライフサイクルと入出力](docs/ja/architecture/10-lifecycle-and-io.md) | コンテナーのプロビジョニング、実行、停止と、出力のキャプチャ、ストリーミング、PTY |
| [11 Learning Mode の内部](docs/ja/architecture/11-learning-mode-internals.md) | 拒否されたアクセスを記録し、調整済みのポリシーに変える仕組み |
| [12 診断とテレメトリ](docs/ja/architecture/12-diagnostics-and-telemetry.md) | 構造化された診断、デバッグ用の出力、必須の診断イベント |
| [13 ソースコードの歩き方](docs/ja/architecture/13-walking-through-the-source.md) | MXC のソースコードのどこに何があるか |

### ハンズオンラボ

SDK を使うラボでは、同じことを TypeScript、C#、Rust で行います。各ラボには検証スクリプトがあり、許可される操作が成功すること、拒否される操作が想定どおりの理由で失敗することを確かめます。[ラボのカタログ](workshops/README.ja.md)では、ラボをレベルと観点で整理し、各ラボの構成と検証の方法を説明しています。

| ID | ラボ | 対象 | 環境 |
|---|---|---|---|
| [L100-01](workshops/L100-01-run-with-wxc-exec/README.ja.md) | コードを書かずに MXC を試す：`wxc-exec` で JSON のリクエストを実行し、`--probe` と、許可と拒否を確かめる | すべての人 | Windows |
| [L100-02](workshops/L100-02-copilot-local-sandbox/README.ja.md) | GitHub Copilot のローカルサンドボックスで MXC を体験する | Copilot の利用者 | Windows、Linux |
| [L100-03](workshops/L100-03-sdk-quickstart/README.ja.md) | SDK のクイックスタート：入力を読み、出力フォルダーにだけ書き込み、拒否を確かめる | アプリ開発者 | Windows、Linux |
| [L200-01](workshops/L200-01-filesystem-policy/README.ja.md) | ファイルシステムのポリシー | アプリ開発者 | Windows、Linux |
| [L200-02](workshops/L200-02-network-policy/README.ja.md) | ネットワークのポリシーと、自作する許可リスト式の HTTP プロキシ | 開発者、セキュリティエンジニア | Windows、Linux |
| [L200-03](workshops/L200-03-ui-policy/README.ja.md) | UI のポリシー：ウィンドウ、クリップボード、入力の注入 | セキュリティエンジニア | Windows |
| [L200-04](workshops/L200-04-ways-to-run/README.ja.md) | ワークロードの実行方法：run、spawn、PTY、統合した出力、継承した stdio、タイムアウト | 開発者 | Windows、Linux |
| [L200-05](workshops/L200-05-pre-run-checks/README.ja.md) | 実行前の確認：対応状況、利用できるバックエンド、プローブ、ドライラン、エラー | 開発者、プラットフォームエンジニア | Windows、Linux |
| [L300-01](workshops/L300-01-learning-mode/README.ja.md) | Learning Mode で最小権限のポリシーを作る | セキュリティエンジニア、開発者 | Windows |
| [L300-02](workshops/L300-02-isolation-session/README.ja.md) | 状態を保持するコンテナー：IsolationSession のライフサイクル | AI エージェントの開発者 | Windows（IsolationSession が使える環境） |
| [L300-03](workshops/L300-03-wslc/README.ja.md) | WSLc で Linux のツールチェーンを使う | AI エージェントの開発者 | Windows（WSL 3.0.5 以降） |
| [L300-04](workshops/L300-04-linux-backends/README.ja.md) | Linux のバックエンド：Bubblewrap と LXC | プラットフォームエンジニア | Linux |
| [L300-05](workshops/L300-05-policy-tests/README.ja.md) | 同じポリシーをすべての OS で：ネガティブテストと CI のマトリクス | プラットフォームと CI のエンジニア | Windows、Linux |
| [L400-01](workshops/L400-01-agent-tool-sandbox/README.ja.md) | Microsoft Copilot SDK で作った AI エージェントのツール呼び出しを封じ込める | AI エージェントの開発者 | Windows、Linux |
| [L400-02](workshops/L400-02-mcp-server-sandbox/README.ja.md) | ローカルの MCP サーバーをサンドボックスの中で動かす | AI エージェントの開発者 | Windows、Linux |
| [L400-03](workshops/L400-03-credential-proxy/README.ja.md) | プレースホルダーを本物のシークレットに差し替えるプロキシで、資格情報を守る | セキュリティエンジニア | Windows、Linux |
| [L400-04](workshops/L400-04-dev-json-api/README.ja.md) | Dev JSON API と実験的な機能 | エキスパート | Windows |
| [L400-05](workshops/L400-05-copilot-managed-settings/README.ja.md) | IT 管理者向け：Copilot の managed settings と段階的な展開 | IT 管理者 | Windows、Linux |
| [L400-06](workshops/L400-06-build-from-source/README.ja.md) | MXC をソースからビルドし、内部を追う | コントリビューター | Windows、Linux |
| [L400-07](workshops/L400-07-windows-sandbox/README.ja.md) | Windows Sandbox（実験的） | エキスパート | Windows（Windows Sandbox の機能が必要） |
| [L400-08](workshops/L400-08-microvm-hyperlight/README.ja.md) | MicroVM（NVX）と Hyperlight（実験的） | エキスパート | Windows x64（ハイパーバイザーが動いている環境） |

### リファレンス

| 文書 | 内容 |
|---|---|
| [出典](docs/ja/reference/sources.md) | このガイドの出典。MXC v1.3.0 に固定しています |
| [用語](docs/ja/reference/terminology.md) | このガイドで使う用語の日英対応 |
| [バックエンドの対応表](docs/ja/reference/backend-matrix.md) | 各バックエンドが対応している機能 |
| [チートシート](docs/ja/reference/cheat-sheet.md) | コマンド、リクエストのフィールド、API を 1 ページにまとめたもの |

### その他の資料

- ラボをワークショップとして実施するための[講師用ガイド](workshops/facilitator-guide.ja.md)と、[理解度チェック](workshops/quizzes/ja/README.md)（概念とレベルごとのラボについての 51 問）
- [スライド](slides/README.ja.md)：MXC を初めて知る人に向けた紹介（18 枚）と、ワークショップを進めるためのデッキ（25 枚）。それぞれ英語と日本語の HTML ファイルです
- 文書 00〜10、13、14、アーキテクチャ 01〜13、バックエンドの対応表、チートシート、講師用ガイドの SVG と PNG の図と、その[ソース](assets/figures/source/README.ja.md)
- GitHub Copilot などの AI エージェントのための [Agent Skills](.github/skills/README.ja.md)。PC で実行できるラボを調べ、MXC の実行が失敗した理由を説明し、リクエストのファイルと、Learning Mode が提案したポリシーを確かめます

---

## ⚡ 前提条件

必要なものは各ラボに記載します。おおまかには次のとおりです。

- [ ] **Windows のラボ：** ProcessContainer の最小ビルド以上の Windows 11。24H2 は 26100.9278、25H2 は 26200.9278、26H2 は 26300.9550、26H1 は 28000.2804 です（[OS バージョンの対応](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L7-L12)）。IsolationSession には、より新しいビルドと、ほかの条件も必要です。
- [ ] **WSLc のラボ：** WSL 3.0.5 以降（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L17)）
- [ ] **Linux のラボ：** WSL2 の Ubuntu などの Linux ディストリビューションと、Bubblewrap 0.5.0 以降（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L45)）。Bubblewrap をプロキシだけのモードか、ファイアウォールで強制するモードで動かすラボには、`slirp4netns` などのツールも必要です（[環境の準備](docs/ja/05-setup.md#linux)）。LXC のラボには LXC 5.0 以降が必要です（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L40)）。
- [ ] **TypeScript のラボ：** Node.js 24 以降。Windows では、Node.js 24 系の 24.21.0 以降か、26.8.0 以降が必要です（[Node の SDK](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/README.md?plain=1#L22-L24)）。
- [ ] **C# のラボ：** .NET 8 以降の SDK。MXC の SDK は `net8.0` と `net10.0` を対象にしています（[.NET の SDK](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/README.md?plain=1#L19-L22)）。
- [ ] **Rust のラボ：** stable の Rust。Windows では MSVC のビルドツールも必要です（[クイックスタート](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/quickstart)）。
- [ ] **Git**（このリポジトリのクローンに使います）

---

## 🏗️ リポジトリの構成

<!-- localized -->
```text
.
├── docs/
│   ├── en/                  # ガイド、アーキテクチャ、リファレンス（英語）
│   └── ja/                  # 同じ文書の日本語版
├── workshops/               # ハンズオンラボ L100〜L400、講師用ガイド、理解度チェック
├── slides/                  # HTML のスライドと、そのソース
├── assets/figures/          # SVG と PNG の図と、そのソース
├── schemas/mxc/1.3.0/       # MXC v1.3.0 からコピーしたリクエストのスキーマ
├── scripts/                 # このリポジトリのチェック
└── .github/
    ├── skills/              # MXC のための Agent Skills
    └── workflows/           # CI
```

---

## ✅ このガイドの確認方法

- **出典：** 事実の記述には出典をリンクしています。microsoft/mxc へのリンクはタグ `v1.3.0` に固定し、リンク先のファイルと行がそのタグに存在することを CI で確かめています。主な出典は[出典](docs/ja/reference/sources.md)にまとめています。
- **実機での実行：** 各ラボには、検証スクリプトと、日付、OS のビルド、使ったバージョンを書いた検証の記録があります。検証できなかったことは、そう明記します。
- **CI でのラボの実行：** GitHub Actions が、ほとんどのラボを、変更のたびと毎週、GitHub の Ubuntu と Windows のランナーで実行します。また、すべてのラボを Windows でビルドし、MXC とラボが使うパッケージの新しいバージョンが出ていないかを毎日確かめます（[CI](workshops/README.ja.md#ci)）。
- **2 つの言語：** 英語版と日本語版で、見出し、コードブロック、表、リンクがそろっていることを CI で確かめています。
- **リクエストファイル：** このリポジトリにある MXC のリクエスト JSON を、CI が v1.3.0 のスキーマで検証しています。
- **文書と実際の動作：** MXC の文書の記述と、私たちが確認した動作が違う場合は、両方を示します。

---

## 🤝 コントリビューション

修正や改善を歓迎します。ルールと実行するチェックについては、[CONTRIBUTING.ja.md](CONTRIBUTING.ja.md) を参照してください。

---

## 📚 参考資料

| 資料 | リンク |
|---|---|
| MXC のリポジトリ | [github.com/microsoft/mxc](https://github.com/microsoft/mxc) |
| MXC v1.3.0 のリリース | [github.com/microsoft/mxc/releases/tag/v1.3.0](https://github.com/microsoft/mxc/releases/tag/v1.3.0) |
| Microsoft Learn：MXC の概要 | [learn.microsoft.com/windows/apps/develop/mxc](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/) |
| Microsoft Learn：IT 管理者向けの MXC | [learn.microsoft.com/windows/security/…/microsoft-execution-containers](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/microsoft-execution-containers) |
| GitHub Docs：ローカルサンドボックスの使い方 | [docs.github.com/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing) |
| すべての出典 | [docs/ja/reference/sources.md](docs/ja/reference/sources.md) |

---

## ✍️ 作者

- github: <https://github.com/shinyay>
- bluesky: <https://bsky.app/profile/yanashin.bsky.social>
- twitter: <https://twitter.com/yanashin18618>
- mastodon: <https://mastodon.social/@yanashin>
- linkedin: <https://www.linkedin.com/in/yanashin/>

## 📄 ライセンス

[MIT License](LICENSE) のもとで公開しています。[`schemas/mxc/`](schemas/mxc/README.md) にある MXC のスキーマは、microsoft/mxc から、その MIT License のもとでコピーしたものです。
