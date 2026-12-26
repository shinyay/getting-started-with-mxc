# 学習パス

[English](../en/00-learning-paths.md) | 日本語

> **レベル：** すべて · **読む時間：** 約 10 分 · **対象：** MXC v1.3.0（2026-12-19 リリース）

このガイドには、4 つのレベルの文書とハンズオンラボがあります。MXC を初めて知る人向けの L100 から、エキスパートとコントリビューター向けの L400 までです。このページでは、どこから始めて、次に何を読み、何を試せばよいかを、レベル別と役割別に示します。

このガイドは段階的に公開しています。リンクのない項目は予定で、今後の更新で追加します。

## レベル

| レベル | このレベルを終えるとできること | 文書 | ラボ |
|---|---|---|---|
| L100 入門 | MXC とは何か、いつ使うかを説明できる。環境を準備し、実行ツール、GitHub Copilot、SDK のいずれかでコマンドを封じ込めて実行できる | [01 MXC とは](01-what-is-mxc.md)、[02 基本概念](02-core-concepts.md)、[03 封じ込め方式の選び方](03-choosing-containment.md)、[04 比較](04-comparison.md)、[05 環境の準備](05-setup.md) | [L100-01](../../workshops/L100-01-run-with-wxc-exec/README.ja.md)、[L100-02](../../workshops/L100-02-copilot-local-sandbox/README.ja.md)、[L100-03](../../workshops/L100-03-sdk-quickstart/README.ja.md) |
| L200 実践 | ファイルシステム、ネットワーク、UI のポリシーを書ける。ワークロードの実行方法を選び、実行する前にホストを確認できる | [09 ポリシーのレシピ集](09-policy-cookbook.md)、[10 トラブルシューティング](10-troubleshooting.md) | L200-01〜L200-05 |
| L300 応用 | Learning Mode でワークロードに必要な最小権限を見つけられる。呼び出しをまたいでコンテナーの状態を保持し、WSLc と Linux のバックエンドを使い、1 つのポリシーをすべての OS でテストできる | [08 セキュリティモデル](08-security-model.md)、[アーキテクチャの 01〜13](architecture/01-overview-and-layers.md) | L300-01〜L300-05 |
| L400 エキスパート | AI エージェントのツールや MCP サーバーを封じ込め、資格情報をサンドボックスに入れずに済ませられる。開発用の契約と実験的なバックエンドを使い、組織で MXC を管理し、ソースコードを扱える | [06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md)、[07 企業での管理](07-enterprise-governance.md)、[13 リリースと移行](13-releases-and-migration.md)、[14 ロードマップと今後](14-roadmap-and-future.md) | L400-01〜L400-08 |

[ラボのカタログ](../../workshops/README.ja.md)には、すべてのラボを、環境と状況とともに載せています。

各レベルを始める前に必要なこと：

- **L100：** 特にありません。インストールするものは、環境の準備のページで説明します。
- **L200：** TypeScript、C#、Rust のいずれかで、小さなプログラムを読んで実行できること。SDK を使うラボはどれも 3 つの言語で同じことをするので、知っている言語を選んでください。
- **L300：** Windows と Linux のコマンドラインに慣れていること。IsolationSession が使える Windows のビルドや、WSL 3.0.5 以降など、特定のホストが必要なラボがあります。
- **L400：** アプリ、エージェント、CI のパイプラインを作った経験があるか、組織でデバイスを管理していること。

<!-- figure:F00 -->
![図 F00：4 つのレベルで、最初の 1 コマンドからエージェントとソースコードまで進む](../../assets/figures/ja/learning-paths.svg)

<details>
<summary>図 F00 の説明</summary>

本ガイドの 4 つのレベルを、左から右へ上がる階段で示した図。レベルごとにラボがあり、SDK を使うラボは TypeScript、C#、Rust で同じことをする。L100（入門）は封じ込めて実行する段で、L100-01 wxc-exec で実行、L100-02 GitHub Copilot のローカルサンドボックス、L100-03 SDK のクイックスタートのラボがある。L200（実践）はポリシーを書く段で、L200-01〜03 ファイル、ネットワーク、UI、L200-04 実行のしかた、L200-05 実行前の確認。L300（応用）は最小権限とバックエンドの使い分けの段で、L300-01 Learning Mode、L300-02 と 03 状態の保持と WSLc、L300-04 Linux のバックエンド、L300-05 同じポリシーを各 OS で。最後の L400（エキスパート）はゴールで、見出しを強調した。エージェント、組織、内部の段で、L400-01〜03 エージェント、MCP、資格情報、L400-04 と 06 開発用 API とソース、L400-05 IT 管理者、L400-07 と 08 実験的なバックエンド。階段の上の矢印は、各レベルが前のレベルを前提にし、知っていることは飛ばしてよいことを示す。階段の下の右へ広がる帯は、レベルごとに合わせて読む文書で、L100 は 01〜05、L200 は 09 と 10、L300 は 08 とアーキテクチャ、L400 は 06、07、13、14。いちばん下の帯に、どのレベルでも両方を確かめる、つまり許可したことは成功し、拒否したことは正しい理由で失敗することを確かめると書いた。

</details>
<!-- /figure:F00 -->

## 全体の地図

矢印は、次に進むとよい先を指しています。すべての矢印をたどる必要はなく、知っていることは飛ばしてかまいません。

```mermaid
flowchart LR
    subgraph L100["L100 入門"]
        D01["01 MXC とは"] --> D02["02 基本概念"]
        D02 --> D03["03 封じ込め方式の選び方"]
        D02 --> D05["05 環境の準備"]
        D03 --> D04["04 比較"]
        D05 --> L10001["L100-01<br/>wxc-exec"]
        D05 --> L10002["L100-02<br/>GitHub Copilot"]
        D05 --> L10003["L100-03<br/>SDK のクイックスタート"]
    end
    subgraph L200["L200 実践"]
        L20001["L200-01 ファイルシステム"]
        L20002["L200-02 ネットワーク"]
        L20003["L200-03 UI"]
        L20004["L200-04 実行方法"]
        L20005["L200-05 実行前の確認"]
    end
    subgraph L300["L300 応用"]
        L30001["L300-01 Learning Mode"]
        L30002["L300-02 IsolationSession"]
        L30003["L300-03 WSLc"]
        L30004["L300-04 Linux のバックエンド"]
        L30005["L300-05 同じポリシーをすべての OS で"]
    end
    subgraph L400["L400 エキスパート"]
        L40001["L400-01 AI エージェントのツール"]
        L40002["L400-02 MCP サーバー"]
        L40003["L400-03 資格情報"]
        L40004["L400-04 Dev JSON API"]
        L40005["L400-05 IT 管理者"]
        L40006["L400-06 ソースコード"]
        L40007["L400-07 Windows Sandbox"]
        L40008["L400-08 MicroVM と Hyperlight"]
    end
    L10001 --> L20001
    L10003 --> L20001
    L10003 --> L20004
    L20001 --> L20002 --> L20003
    L20004 --> L20005
    L20002 --> L30001
    L20004 --> L30002
    L20004 --> L30003
    L20005 --> L30004 --> L30005
    L30002 --> L40001
    L30003 --> L40001
    L30005 --> L40001
    L40001 --> L40002 --> L40003
    L30001 --> L40005
    L30005 --> L40006
    L40006 --> L40004
    L40004 --> L40007
    L40004 --> L40008
```

## 役割別のパス

この表を短くまとめたものが [README](../../README.ja.md#%EF%B8%8F-学習パス) にあります。

| あなたは | 最初に | 次に | さらに深めるには |
|---|---|---|---|
| MXC が初めての人 | [01 MXC とは](01-what-is-mxc.md) → [02 基本概念](02-core-concepts.md) → [05 環境の準備](05-setup.md) → [L100-01](../../workshops/L100-01-run-with-wxc-exec/README.ja.md) | [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.ja.md)、[L100-03](../../workshops/L100-03-sdk-quickstart/README.ja.md) | [03 封じ込め方式の選び方](03-choosing-containment.md)、[04 比較](04-comparison.md) |
| GitHub Copilot を使っている人 | [01 MXC とは](01-what-is-mxc.md) → [06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md) → [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.ja.md) | [08 セキュリティモデル](08-security-model.md) | [09 ポリシーのレシピ集](09-policy-cookbook.md) |
| アプリ開発者 | [02 基本概念](02-core-concepts.md) → [05 環境の準備](05-setup.md) → [L100-03](../../workshops/L100-03-sdk-quickstart/README.ja.md) | [L200-01](../../workshops/L200-01-filesystem-policy/README.ja.md)、[L200-02](../../workshops/L200-02-network-policy/README.ja.md)、[L200-04](../../workshops/L200-04-ways-to-run/README.ja.md)、[L200-05](../../workshops/L200-05-pre-run-checks/README.ja.md) | [03 封じ込め方式の選び方](03-choosing-containment.md)、[09 ポリシーのレシピ集](09-policy-cookbook.md) |
| AI エージェントの開発者 | [L100-03](../../workshops/L100-03-sdk-quickstart/README.ja.md) → [L200-04](../../workshops/L200-04-ways-to-run/README.ja.md) | [L300-02](../../workshops/L300-02-isolation-session/README.ja.md)、[L300-03](../../workshops/L300-03-wslc/README.ja.md) | [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.ja.md)、[L400-02](../../workshops/L400-02-mcp-server-sandbox/README.ja.md)、[L400-03](../../workshops/L400-03-credential-proxy/README.ja.md) |
| セキュリティエンジニア | [08 セキュリティモデル](08-security-model.md) → [L200-02](../../workshops/L200-02-network-policy/README.ja.md)、[L200-03](../../workshops/L200-03-ui-policy/README.ja.md) | [L300-01](../../workshops/L300-01-learning-mode/README.ja.md) | [L400-03](../../workshops/L400-03-credential-proxy/README.ja.md)、[アーキテクチャの 03 ポリシーモデル](architecture/03-policy-model.md) |
| プラットフォームや CI のエンジニア | [03 封じ込め方式の選び方](03-choosing-containment.md) → [05 環境の準備](05-setup.md) → [L300-04](../../workshops/L300-04-linux-backends/README.ja.md) | [L300-05](../../workshops/L300-05-policy-tests/README.ja.md) | [L400-06](../../workshops/L400-06-build-from-source/README.ja.md) |
| IT 管理者 | [01 MXC とは](01-what-is-mxc.md) → [07 企業での管理](07-enterprise-governance.md) → [L400-05](../../workshops/L400-05-copilot-managed-settings/README.ja.md) | [08 セキュリティモデル](08-security-model.md) | [14 ロードマップと今後](14-roadmap-and-future.md) |
| エキスパート、コントリビューター | [アーキテクチャの 01〜13](architecture/01-overview-and-layers.md) | [L400-04](../../workshops/L400-04-dev-json-api/README.ja.md)、[L400-06](../../workshops/L400-06-build-from-source/README.ja.md) | [L400-07](../../workshops/L400-07-windows-sandbox/README.ja.md)、[L400-08](../../workshops/L400-08-microvm-hyperlight/README.ja.md) |

### MXC が初めての人

まず [01 MXC とは](01-what-is-mxc.md) と [02 基本概念](02-core-concepts.md) を読み、このガイド全体で使う言葉（ホスト、ワークロード、ポリシー、バックエンド、既定で拒否）を押さえてください。次に、[05 環境の準備](05-setup.md) でコンピューターを準備し、[L100-01](../../workshops/L100-01-run-with-wxc-exec/README.ja.md) で最初のリクエストを実行します。[L100-03](../../workshops/L100-03-sdk-quickstart/README.ja.md) までは、コードを書く必要はありません。

### GitHub Copilot を使っている人

GitHub Copilot CLI、GitHub Copilot app、Agent Host を使う VS Code のセッションのローカルサンドボックスは、MXC で実現されています（[GitHub Changelog、2026-10-07](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/)）。[06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md) では、Copilot が MXC をどう使うかを説明します。[L100-02](../../workshops/L100-02-copilot-local-sandbox/README.ja.md) では、MXC のコードを書かずに、サンドボックスが何を許可し、何を拒否するかを確かめます。そのあと、[08 セキュリティモデル](08-security-model.md)で、サンドボックスが守るものと守らないものを説明します。

### アプリ開発者

[02 基本概念](02-core-concepts.md) でリクエストの組み立て方を学び、[05 環境の準備](05-setup.md) で使う言語の SDK をインストールして、[L100-03](../../workshops/L100-03-sdk-quickstart/README.ja.md) でクイックスタートを実行します。そのあとの L200 のラボで、ポリシーの各部分と、ワークロードの各実行方法を扱います。リリースする前に、[L200-05](../../workshops/L200-05-pre-run-checks/README.ja.md) で、実行時にホストを確認する方法を試してください。

### AI エージェントの開発者

エージェントはモデルが選んだコマンドを実行します。そのため、ホストアプリがポリシーを決め、コマンドを 1 つずつコンテナーの中で実行し、結果を確かめる必要があります。[L200-04](../../workshops/L200-04-ways-to-run/README.ja.md) では、ストリーミングや端末を含む、ワークロードの実行方法を扱います。[L300-02](../../workshops/L300-02-isolation-session/README.ja.md) と [L300-03](../../workshops/L300-03-wslc/README.ja.md) では、呼び出しをまたいでコンテナーを保持します。[L400-01](../../workshops/L400-01-agent-tool-sandbox/README.ja.md)〜L400-03 では、これらを、Microsoft Copilot SDK（旧 GitHub Copilot SDK）で作ったエージェントのツール、MCP サーバー（[L400-02](../../workshops/L400-02-mcp-server-sandbox/README.ja.md)）、資格情報（[L400-03](../../workshops/L400-03-credential-proxy/README.ja.md)）に当てはめます。

### セキュリティエンジニア

[08 セキュリティモデル](08-security-model.md)で、MXC が守るものと守らないものを押さえてから、境界を自分で試してください。[L200-02](../../workshops/L200-02-network-policy/README.ja.md) ではネットワークのポリシーを、[L200-03](../../workshops/L200-03-ui-policy/README.ja.md) では UI のポリシーを試します。[L300-01](../../workshops/L300-01-learning-mode/README.ja.md) では Learning Mode でワークロードに必要な最小権限を見つけ、[L400-03](../../workshops/L400-03-credential-proxy/README.ja.md) ではシークレットをサンドボックスに入れずに済ませます。

### プラットフォームや CI のエンジニア

[03 封じ込め方式の選び方](03-choosing-containment.md) では、OS ごとに使うバックエンドと、各バックエンドが強制できることを説明します。[L300-04](../../workshops/L300-04-linux-backends/README.ja.md) では Linux の Bubblewrap と LXC を扱い、[L300-05](../../workshops/L300-05-policy-tests/README.ja.md) では同じネガティブテストを CI のマトリクスですべての OS で実行し、[L400-06](../../workshops/L400-06-build-from-source/README.ja.md) では MXC をソースからビルドします。

### IT 管理者

[07 企業での管理](07-enterprise-governance.md)では、Intune、Copilot の managed settings、段階的な展開を扱います。[L400-05](../../workshops/L400-05-copilot-managed-settings/README.ja.md) では、Copilot の managed settings をテスト用のデバイスに適用します。[14 ロードマップと今後](14-roadmap-and-future.md#組織全体での管理)には、Microsoft と GitHub が今後について述べたことを、それぞれの日付とともにまとめています。

### エキスパート、コントリビューター

[アーキテクチャの文書](architecture/01-overview-and-layers.md)では、リクエストが JSON からバックエンドに届くまでを追い、各バックエンドを詳しく説明します。[L400-04](../../workshops/L400-04-dev-json-api/README.ja.md) では開発用の契約と実験的な機能を使い、[L400-06](../../workshops/L400-06-build-from-source/README.ja.md) ではソースコードで内部を追います。[L400-07](../../workshops/L400-07-windows-sandbox/README.ja.md) と [L400-08](../../workshops/L400-08-microvm-hyperlight/README.ja.md) では、ホストが対応していれば、実験的なバックエンドを試します。

## ラボを動かす環境

ラボは Windows 11 と Linux で動きます。必要なホストは各ラボに書いてあり、[README](../../README.ja.md#ハンズオンラボ) にすべてのラボとその環境の一覧があります。macOS と実験的なバックエンドについては説明しますが、macOS のラボはありません。

## 次のステップ

- MXC が初めてなら、[01 MXC とは](01-what-is-mxc.md)
- MXC が何かは知っていて、試してみたいなら、[05 環境の準備](05-setup.md)
