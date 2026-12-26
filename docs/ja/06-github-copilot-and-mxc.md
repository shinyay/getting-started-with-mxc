# GitHub Copilot と MXC

[English](../en/06-github-copilot-and-mxc.md) | 日本語

> **レベル：** L100–L300 · **読む時間：** 約 15 分 · **対象：** MXC v1.3.0（2026-12-19 リリース）と GitHub Copilot CLI 1.0.129。このページは、GitHub Docs、VS Code のドキュメント、GitHub Changelog、Copilot CLI のヘルプがローカルサンドボックスについて述べていることを、2026-12-26 に確かめてまとめたものです。このページのための実行はしていません。実行について書いた箇所は、その実行をしたラボにリンクしています。

GitHub Copilot は、エージェントとして動くとき、ビルド、テスト、パッケージのインストール、スクリプトといったコマンドを手元のコンピューターで実行します。Copilot のローカルサンドボックスは、そうしたコマンドが届く範囲を制限します。このサンドボックスは「Microsoft eXecution Container（MXC）を基盤にしています」（[GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#how-local-sandboxing-works)）。このページでは、Copilot がどこで MXC を使うか、そのサンドボックスが何を許し、何を対象にしないか、自分のエージェントのツールをどう封じ込めるかを説明します。ホストアプリ、ワークロード、ポリシー、バックエンドという言葉になじみがなければ、先に [02 基本概念](02-core-concepts.md)を読んでください。

## Copilot が MXC を使う場所

GitHub は 2026-10-07 に、ローカルサンドボックスが「GitHub Copilot CLI、GitHub Copilot app、Agent Host を使う VS Code のセッションで一般提供になった」と発表しました（[GitHub Changelog](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/)）。「ローカルサンドボックスは、既定ではオフになっています。」（[GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#local-sandboxing)）

| Copilot が動く場所 | サンドボックスをオンにする方法 | 補足 |
|---|---|---|
| Copilot CLI | `/sandbox enable` でオンにし、新しいセッションのために設定を保存する。`/sandbox enable session` または `--sandbox` は、そのセッションだけでオンにする（`copilot help sandbox`） | [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.ja.md) で試す |
| GitHub Copilot app | 今のセッションでは `/sandbox on` または `/sandbox off`。リポジトリかフォルダーの設定では **Sandbox new sessions**（[GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#enabling-local-sandboxing)） | 設定は CLI とは別。クラウドのセッションや、SSH のホストや WSL のディストリビューションのようなリモートのホストで動くセッションには適用されない（[GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#introduction)） |
| VS Code | Copilot のセッションの権限のピッカーにある **Sandbox**（[Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_control-sandboxing-for-the-current-session)）。新しいセッションの既定は `chat.agent.sandbox.enabled` で決まり、既定値は `off`（[Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_set-the-default-for-new-sessions)） | 対象は Copilot のセッションで、Claude や Codex のセッションは含まない（[Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_sandboxing-by-harness)）。Windows での対応は Experimental とされている（[Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_check-platform-availability)） |
| Copilot クラウドエージェントとクラウドのセッション | 該当しない | MXC ではない。クラウドサンドボックスでは、GitHub がホストする Linux の環境でセッション全体が動く（[04 比較](04-comparison.md#copilot-のクラウドサンドボックスとローカルサンドボックス)） |
| Copilot SDK で作った自分のエージェント | SDK の実験的な `permissions.sandbox`、または MXC でコマンドを実行する自作のツール | [自分のエージェント](#自分のエージェント)を参照 |

## Copilot が MXC を使う仕組み

MXC の用語でいえば、Copilot はホストアプリです。「Copilot は、どのパスを読み書きできるか、ネットワークへのアクセスを許すかといった、強制したいサンドボックスのポリシーを宣言します。MXC は、OS に合った分離のバックエンドを使って、そのポリシーを適用します。」（[GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#how-local-sandboxing-works)）

| MXC の用語 | Copilot では |
|---|---|
| ホストアプリ | Copilot CLI、Copilot app、VS Code。サンドボックスのプロセスを始める前に、作業ディレクトリ、利用者の設定、組織の managed settings、Copilot 自身による許可から、ポリシーを決める（[ファイルシステムのポリシーを理解する](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing#how-the-policy-is-built)） |
| ワークロード | シェルのコマンドとそれが起動するプログラム、ファイルの検索。既定では、ローカルの MCP サーバーと言語サーバー（LSP）も（[GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#enabling-local-sandboxing)） |
| ポリシー | 読み書き可能、読み取り専用、拒否するパスと、ネットワークの設定、資格情報。`/sandbox policy` で、実際に適用されるポリシーを表示できる（[ファイルシステムのポリシーを理解する](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing#checking-what-the-current-policy-allows)） |
| バックエンド | macOS では Seatbelt、Linux では Bubblewrap、Windows では BaseContainer を使う ProcessContainer（`copilot help sandbox`） |
| 既定で拒否 | 「サンドボックスは既定で拒否します。パスを明示的に許可しない限り、コマンドはそのパスを使えません。」（[ファイルシステムのポリシーを理解する](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing#permission-levels)） |

GitHub Docs は、このサンドボックスを分離の方式のうち「軽量な側」に置き、「コマンドを別の仮想マシンやコンテナーの中で実行するものではない」と説明しています（[GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#how-local-sandboxing-works)）。Copilot CLI には MXC が含まれていますが、どのバージョンの MXC かは、`copilot --version` にもヘルプにも表示されません（[L100-02](../../workshops/L100-02-copilot-local-sandbox/README.ja.md#1-copilot-cli-とホストを確かめる)）。

<!-- figure:F06 -->
![図 F06：Copilot がポリシーを決め、MXC が OS ごとのバックエンドで強制する](../../assets/figures/ja/copilot-and-mxc.svg)

<details>
<summary>図 F06 の説明</summary>

GitHub Copilot のローカルサンドボックスで、Copilot と MXC がどう役割を分けるかを、中央の MXC と左右の 5 つの枠で示した図。中央の強調した箱は MXC で、Copilot のローカルサンドボックスを支える。既定で拒否し、許可していないパスはコマンドから使えない。別の VM もコンテナーも使わず、分離の方式の中では軽量な側にある。左の 1 つ目の枠はホストアプリとしての Copilot で、Copilot CLI、Copilot app、VS Code が当たる。サンドボックスのプロセスを始める前に、作業ディレクトリ、利用者の設定、組織の managed settings、Copilot 自身による許可からポリシーを決める。/sandbox policy で、実際に適用されるポリシーを表示できる。左の 2 つ目の枠はワークロードで、シェルのコマンドとそれが起動するプログラム、ファイルの検索、既定ではローカルの MCP サーバーと LSP サーバーも、サンドボックスで動く。右の 3 つの枠は、上から Windows、macOS、Linux のバックエンドと、Copilot CLI がそこで必要とするもの。Windows は ProcessContainer で、BaseContainer を使い、Windows 11 25H2 なら KB5124010 以降、26H1 なら KB5124006 以降が要る。GitHub Docs は 26H2 を挙げていない。macOS は Seatbelt で、macOS 15（Sequoia）以降。古い macOS でも止めないが、テストされていない。Linux は Bubblewrap で、PATH 上の bwrap 0.5.0 以降と、既定のネットワークのための slirp4netns などが要り、musl ベースのシステムは対象外。下の帯は、サンドボックスの対象外のものの一部で、Copilot の組み込みのファイルツール、リモートの MCP サーバー、マスクしていない環境変数、Windows での直接の接続を挙げている。Copilot クラウドエージェントとクラウドのセッションは MXC を使わない。

</details>
<!-- /figure:F06 -->

### OS ごとに必要なもの

| OS | バックエンド | Copilot CLI に必要なもの |
|---|---|---|
| macOS | Seatbelt | macOS 15（Sequoia）以降。それより古い macOS でも Copilot は止めないが、「バックエンドはそこではテストされていない」（[GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#cross-platform-support)） |
| Linux | Bubblewrap | `PATH` 上の `bwrap` 0.5.0 以降。既定のポリシーはネットワークを許可するので、ほかにも `slirp4netns`、util-linux 2.35 以降、`iptables` と `ip6tables` とそれぞれの restore ツール、`/dev/net/tun` へのアクセス、特権なしのユーザー名前空間とネットワーク名前空間などが必要。Alpine など musl ベースのディストリビューションには対応していない（`copilot help sandbox`） |
| Windows | BaseContainer を使う ProcessContainer | KB5124010 以降を適用した Windows 11 バージョン 25H2、または KB5124006 以降を適用したバージョン 26H1（[ローカルサンドボックスを使う](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing#prerequisites)）。このページには 26H2 が載っていない。MXC 自体は、26H2 ではビルド 26300.9550 以降を必要とする（[05 MXC の環境の準備](05-setup.md#windows)）。[L100-02](../../workshops/L100-02-copilot-local-sandbox/README.ja.md#前提条件) はビルド 26300.10191 で成功した |

Windows については、「Windows のビルド番号だけでは、サンドボックスを使えるとは決まりません。BaseContainer の OS 契約が有効になっていて、ポリシーに必要なケーパビリティをホストが報告する必要があります」とされています（`copilot help sandbox`）。

### ホストがサンドボックスを使えないとき

MXC と同じく、Copilot もポリシーを黙って弱めることはしません。「求められた機能にホストが対応していなければ、Copilot は、制限を弱めてコマンドを実行するのではなく、必要な条件を報告します。」（[GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#cross-platform-support)）サンドボックスをまったく使えないホストで何が起きるかは、誰がサンドボックスを求めたかで変わります。

| サンドボックスを求めたもの | サンドボックスを使えないホストで Copilot CLI がすること |
|---|---|
| 利用者が保存した設定 `sandbox.enabled: true` | そのセッションではサンドボックスをオフにし、通知を表示する。コマンドはサンドボックスなしで動き、保存した設定はそのまま残る |
| `--sandbox`、またはデバイスに配布された managed settings | サンドボックスで実行するコマンド、MCP サーバーと LSP サーバー、拡張機能が、どれも失敗する |
| サンドボックスを必須にし、`failIfUnavailable: true` も指定した managed settings | そのセッションでの、モデルへのリクエストとツールの実行を止める |
| GitHub を通じて届いた要件（サーバーで管理する設定）で、`failIfUnavailable` がないもの | 要件を適用しないので、セッションはサンドボックスなしで動く。ポリシーが `forceRemoteSettingsRefresh` も指定していて、新しい取得に失敗したときは、前回の取得でキャッシュした要件が有効なまま残り、サンドボックスで実行するコマンドは失敗する |

この表は、`copilot help sandbox` と [GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#if-your-host-does-not-support-local-sandboxing) に基づいています。Copilot app では、サンドボックスを使うはずのセッションが、このようなホストでも始まることがあります。ただし、サンドボックスで実行するコマンドは失敗します。こうした場合は [L400-05](../../workshops/L400-05-copilot-managed-settings/README.ja.md) で示しています。

## 既定でサンドボックスが許すもの

サンドボックスをオンにすると、Copilot CLI は「妥当な初期のポリシーを用意します」（`copilot help sandbox`）。

| 対象 | 既定 |
|---|---|
| ファイル | 読み書き可能：作業ディレクトリと一時ディレクトリ。読み取り専用：`PATH` 上のディレクトリと、`JAVA_HOME` のようなツールの変数が示すディレクトリ、プラットフォームのシステムの場所、Copilot のセッションとプロセスのログ、利用者のスキルのディレクトリ。「ホームディレクトリは、全体としては許可されない」（`copilot help sandbox`）。パッケージマネージャーのキャッシュと構成ファイルも許可される。「ほとんどの場所は読み取り専用」で、npm のキャッシュなど一部は書き込める（[ファイルシステムのポリシーを理解する](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing#package-manager-caches)） |
| Git | リポジトリのサブディレクトリで作業していても、リポジトリ全体を読める（[ファイルシステムのポリシーを理解する](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing#git-repositories)）。`.git/config` と `.git/hooks` は読み取り専用のまま。「サンドボックスの外の git が、これらのファイルに書かれたプログラムを実行するため」（`copilot help sandbox`） |
| ネットワーク | 外向きの接続と、ローカルネットワークへの接続を許可する（`copilot help sandbox`）。VS Code：「サンドボックスをオンにしても、既定では外向きのネットワークアクセスはブロックされません。」（[Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_understand-the-sandbox-boundary)） |
| 資格情報 | `git` と `gh` は、トークンをマスクするローカルのプロキシを通じて認証する（`copilot help sandbox`） |
| バイパス | サンドボックスがブロックしたコマンドを、利用者の承認を得て、サンドボックスの外で実行できる（`copilot help sandbox`） |

これらの既定は、普段のビルドが動くように決められています。そのため、MXC に自分で書くポリシー（書き出すまで何も許可されない）よりも広くなっています（[09 ポリシーのレシピ集](09-policy-cookbook.md)）。GitHub Docs は、その影響を 2 つ挙げています。1 つは、「許可される構成ファイルの中には、パッケージのレジストリの資格情報を含むものがあり、書き込めるキャッシュは、サンドボックスの外で実行するコマンドと共有されることがある」ことです（[ファイルシステムのポリシーを理解する](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing#package-manager-caches)）。もう 1 つは、「サンドボックスのコマンドは、今いるサブディレクトリの外にあるファイルも読める。プロジェクトのほかの場所にある機密のファイルも含む」ことです（[ファイルシステムのポリシーを理解する](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing#git-repositories)）。

セッションで何が許可されているかは、`/sandbox policy` で確かめます。`/sandbox policy npm install` は、そのコマンドが受け取るアクセスを、コマンドを実行せずに表示します（[ファイルシステムのポリシーを理解する](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing#checking-what-the-current-policy-allows)）。`.env` のようなファイルに手が届かないようにするには、拒否するパスを追加します。拒否するパスには、`**/.env` や `*.pem` のようなグロブを使えます（`copilot help sandbox`）。

ある既定について、GitHub Docs の記述が食い違っています。「ローカルサンドボックスを使う」は、「インターネットへの外向きのアクセスと、ローカルネットワークへのアクセスは、既定でオン」としています（[ローカルサンドボックスを使う](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing#using-local-sandboxing-in-copilot-cli)）。一方、CLI の構成リファレンスは、`sandbox.userPolicy.network.allowLocalNetwork` の既定値を `false` としています（[CLI の構成リファレンス](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference#user-settings-copilotsettingsjson)）。L100-02 のセッションは、ローカルネットワークへのアクセスをオンと報告しました（[L100-02](../../workshops/L100-02-copilot-local-sandbox/README.ja.md#5-copilot-の記録を読む)）。

## サンドボックスが対象にしないもの

- **Copilot の組み込みのファイルツール**。「組み込みのファイルツールは Copilot 自身の中で動き、Copilot 自身はサンドボックスに入っていません。そのため、OS のサンドボックスは、これらのツールの動作を制限できません。」これらのツールは自分でポリシーを確かめ、「ベストエフォートで」従います（[GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#enabling-local-sandboxing)）。
- **リモートの MCP サーバー**。「リモートの MCP サーバーは、サンドボックスに入ることがありません。」（[GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#configuring-local-sandboxing)）
- **利用者の環境変数**。「サンドボックスは、決まったブロックリストにあるものを除いて、シェルの環境を引き継ぎます。そのため、環境にすでにあるほかの資格情報（たとえば `AWS_ACCESS_KEY_ID`）は、マスキングを設定しない限り見えたままです」（`copilot help sandbox`）。MXC のワークロードは、ホストアプリが渡す環境を受け取ります（[08 セキュリティモデル](08-security-model.md#環境変数)）。Copilot が渡すのは、利用者の環境です。
- **Windows での直接の接続**。ホストのルールと上流のプロキシは、ローカルのプロキシを通じて働きます。「Windows では、サンドボックスは、プログラムがプロキシの設定に従うことに頼っています。そのため、これらの制御は、直接の接続に対して macOS や Linux と同じ保護にはなりません。」（[GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#proxy-support)）プロキシには直接の通信の拒否が必要な理由は、[08 セキュリティモデル](08-security-model.md#見た目より広いネットワークのアクセス)で説明しています。
- **Linux でのローカルネットワークへのアクセス**。「Linux では、bubblewrap は、起動したプロセス（シェルのコマンドや、ローカルの MCP サーバーと LSP サーバーを含む）について、ローカルネットワークへのアクセスを個別に制御できません。」（[GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#proxy-support)）
- **利用者のアカウント**。「サンドボックスのプロセスも、実行するマシンでは利用者のアカウントで動きます。サンドボックスは、仮想マシンでも、ユーザーアカウントの境界でも、エンドポイントのセキュリティの代わりでもありません。」（[Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_understand-the-sandbox-boundary)）
- **外で実行することを認めたコマンド**。「承認したコマンドのバイパスは、資格情報のマスキングとサンドボックスのプロキシを通りません。コマンドは通常の環境で動き、その環境には本物のシークレットの値が含まれていることがあります。」（[ローカルサンドボックスを使う](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing#running-a-single-command-outside-the-sandbox)）

MXC のどのホストアプリにも共通する限界は、[08 セキュリティモデル](08-security-model.md#mxc-が守らないもの)で説明しています。

## 資格情報

Copilot は、[L400-03](../../workshops/L400-03-credential-proxy/README.ja.md) と同じ方法で、トークンをサンドボックスに入れないようにしています。「サンドボックスのツールはプレースホルダーを受け取り、ローカルのプロキシは、承認された HTTPS の宛先にだけ本物の資格情報を渡します。」（[GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#configuring-local-sandboxing)）

- `auth.git` と `auth.gh` は、この方法で `git` と `gh` を認証します。ほかの変数は `credentials.envVars` でマスクし、変数ごとに、その値を受け取ってよいホストを指定します（`copilot help sandbox`）。
- 「差し替えるのは、HTTPS のリクエストヘッダーだけです。」平文の HTTP、URL、リクエストの本文は差し替えません。ファイルや、設定していない変数にあるシークレットのコピーも、保護の対象外です（`copilot help sandbox`）。
- Windows では、サンドボックスのコマンドはホストのループバックを通じてローカルのプロキシに接続するので、**Allow local network** をオンのままにする必要があります。この設定は、「資格情報のプロキシへのアクセスだけでなく、プライベートネットワークへのアクセスも許可します」（[ローカルサンドボックスを使う](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing#using-local-sandboxing-in-copilot-cli)）。
- システムの証明書しか信頼しないツールには、Copilot のプロキシの証明機関のインストールが必要です。Windows では、証明機関はマシンの Local Machine Root ストアに入るので、Windows が管理者の承認を求めます。そして、「マシンのルートは、そのデバイスのすべてのユーザーから信頼されます」（`copilot help sandbox`）。[L100-02](../../workshops/L100-02-copilot-local-sandbox/README.ja.md#6-任意対話型のセッションで試す) では、インストールせずに進めます。

## 再試行、バイパス、Learning Mode

サンドボックスがコマンドをブロックすると、Copilot は、より広いアクセスでもう一度試すことへの承認を求めることがあります。利用者は、承認するか、ブロックされた結果のままにするかを選べます。ポリシーがバイパスを許していれば、セッションの残りでサンドボックスをオフにすることもできます。バイパスの要求は「既定で有効で、サンドボックスの設定でオフにできます」（[ローカルサンドボックスを使う](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing#running-a-single-command-outside-the-sandbox)）。そのキーは `allowBypass` です（`copilot help sandbox`）。

対応している Windows のホストでは、「承認された再試行が、ネットワークの制限を保ったまま、まずファイルとプロセスの制限を緩めることがある」とされています。その結果には `sandbox relaxed` というラベルが付きます。それでもコマンドがブロックされれば、Copilot CLI は次に完全なバイパスを使うことができ、その結果には `sandbox bypassed` というラベルが付きます（[ローカルサンドボックスを設定する](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/configuring-local-sandbox-settings#allowing-sandbox-bypass)）。

組織は、managed settings の `sandbox.learningMode` キーで、Windows のデバイスでの動作を選べます。このキーは、「Windows で、サンドボックスのコマンドのアクセスの記録を制御します」（[Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxlearningmode)）。

- `deny`（既定）：「ファイルシステムとプロセスの制限を強制し、ブロックしたアクセスを記録します。」（[Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxlearningmode)）
- `allow`：「本来ならブロックされるファイルシステムとプロセスへのアクセスを記録し、許可します。ネットワークの制限は維持されます。このモードでは、通常のファイルシステムとプロセスの保護は働きません。」（[Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxlearningmode)）

値 `allow` は、「Intune や Windows のレジストリのような、Windows のネイティブのデバイス管理を通じてだけ受け付けられ」、「`managed-settings.json` では無視されます」（[Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxlearningmode)）。「利用者の設定と SDK のホストは、このキーを設定できません」。また、`allow` が適用されている間は、ステータス行に `sandbox relaxed` と表示されます（[CLI の構成リファレンス](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference#supported-keys)）。同じリファレンスは、`allow` の目的を次のように説明しています。「これにより、管理者は、制限を固める前に、対象のグループのコマンドが何を必要とするかを観察できます。封じ込めのためのモードではありません。」（[CLI の構成リファレンス](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference#supported-keys)）

この 2 つの値は、MXC の Learning Mode の 2 つのキャプチャのモード、拒否して記録と許可して記録に当たります（[L300-01](../../workshops/L300-01-learning-mode/README.ja.md)、[アーキテクチャ 11](architecture/11-learning-mode-internals.md#2-つのケーパビリティと-2-つのモード)）。MXC は両方を Windows で提供し、macOS でも開発用の契約を使えば Seatbelt で提供しています（[アーキテクチャ 08](architecture/08-macos-backend.md#seatbelt-での-learning-mode)）。一方、Copilot のこのキーは Windows だけに適用されます。Copilot がアクセスをどう記録し、記録をどこに置くかを、GitHub Docs は説明していません。本ガイドもこのキーは試していません。

## 組織の managed settings

組織は、managed settings の `sandbox` キーで、サンドボックスを必須にし、その範囲を狭めることができます。このキーは、「ローカルサンドボックスの最低限の制限を強制」するもので、「既定値ではなく制限」を課します（[Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox)）。ほとんどの設定と違い、複数の配布元の値は、「1 つの配布元がほかを上書きするのではなく、最も制限の強い方向に合成されます。必須にした切り替えはオンのまま残り、すべての配布元の拒否するパスは足し合わされ、利用者が許可できるパスは狭めることしかできません」（[ファイルシステムのポリシーを理解する](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing#enterprise-managed-policies)）。

このキーには、Copilot CLI 1.0.93、VS Code 1.141.0、Copilot app 1.1.26 以降が必要です。「それより古いクライアントからの接続はブロックされます」（[Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#client-support-by-key)）。VS Code の Claude と Codex のハーネスは、「Copilot の、企業で管理するサンドボックスの設定を強制できません」。そのため、この設定が適用されるとオフになります。ただし、管理者が許可した場合は使えます（[Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_sandboxing-by-harness)）。

managed settings の配布方法と段階的な展開は [07 企業での管理](07-enterprise-governance.md)で説明しています。テスト用のデバイスに適用する手順は [L400-05](../../workshops/L400-05-copilot-managed-settings/README.ja.md) にあります。

## 自分のエージェント

Copilot SDK で作るエージェントでは、コマンドを MXC で実行する方法が 2 つあります。

| | SDK の `permissions.sandbox` | MXC を呼び出す自作のツール |
|---|---|---|
| サンドボックスで動くもの | SDK のランタイムが起動するもの：ランタイムのシェル、MCP サーバー、言語サーバー、拡張機能（[types.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/types.ts#L4794-L4800)） | 自作のツールが実行するコマンド |
| ポリシーを作るもの | ランタイムが、指定したポリシーを「自動で見つけた基本のポリシーに」統合する（[rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L50961-L51028)）。基本のポリシーは、既定で作業ディレクトリ、開発ツールとそのキャッシュ、一時フォルダーも許可する | ホストが何もないところから作る。許可はすべてコードに書かれている |
| コマンドをサンドボックスの外で実行すること | ホストが `allowBypass` を指定したときだけ提供され、要求ごとにホストが承認または拒否する。Copilot CLI と違い、既定ではオフ（[rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L50991-L50994)） | ホストの実装による |
| 状態 | 実験的。Copilot SDK 2.0.16 では、`SandboxConfig` に `@experimental` が付いている（[rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L50961-L50962)） | MXC の安定版の契約 `1.0.0` |
| 本ガイドでは | 実行していない | [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.ja.md)。TypeScript、C#、Rust で実行した |

どちらの方法でも、ポリシーを選ぶのはホストであり、モデルではありません（[08 セキュリティモデル](08-security-model.md#誰を信頼するか)）。L400-01 は、ホストにほかに何が要るかも示しています。より広いアクセスの要求を承認する人と、エージェントが実際にしたことの確認です。

## 検証した内容

| 項目 | 値 |
|---|---|
| 日付 | 2026-12-26 |
| Web ページ | GitHub Docs、VS Code のドキュメント、GitHub Changelog からの引用は、2026-12-26 に公開中のページと照らし合わせた |
| Copilot CLI のヘルプ | `copilot help sandbox` と書いた引用は、Copilot CLI 1.0.129 のヘルプからのもの |
| Copilot SDK | `permissions.sandbox` についての行は、microsoft/copilot-sdk の v2.0.16 タグと照らし合わせた |
| 実行 | このページのための実行はない。[L100-02](../../workshops/L100-02-copilot-local-sandbox/README.ja.md) は Copilot CLI のサンドボックスを Windows と WSL2 で、[L400-05](../../workshops/L400-05-copilot-managed-settings/README.ja.md) は managed settings の下で実行した。[L400-01](../../workshops/L400-01-agent-tool-sandbox/README.ja.md) は Copilot SDK 2.0.16 で作ったエージェントを実行した。日付とバージョンは各ラボにある |
| 確かめていないこと | Copilot app と VS Code。macOS。資格情報のマスキングとプロキシの証明機関。緩めた再試行と `sandbox.learningMode`。SDK の `permissions.sandbox` |

## まとめ

- Copilot のローカルサンドボックスの実体は MXC です。Copilot がコマンドごとにポリシーを作り、MXC が Seatbelt、Bubblewrap、ProcessContainer でそれを強制します。
- 既定ではオフです。セッションだけでオンにするか、設定を保存してオンにし、`/sandbox policy` で結果を確かめます。
- 既定のポリシーは、MXC に自分で書くポリシーより広く、作業フォルダー、開発ツールとそのキャッシュ、ネットワークを許可します。
- Copilot の組み込みのファイルツール、リモートの MCP サーバー、マスクしていない環境変数、Windows での直接の接続は、対象外です。
- 組織は managed settings でサンドボックスを必須にし、範囲を狭められます。複数の配布元の値は、最も制限の強い方向に合成されます。
- 自分のエージェントでは、ツールの呼び出しごとに、ホストが選んだポリシーで MXC を使って実行します。

## 次のステップ

- ラボ [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.ja.md)：Copilot CLI のサンドボックスで、作業フォルダーへの書き込みが許可され、それ以外は拒否されることを確かめる
- [07 企業での管理](07-enterprise-governance.md)：managed settings、Intune、そのほかの企業向けの管理
- [08 セキュリティモデル](08-security-model.md)：MXC が守るものと守らないもの
- ラボ [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.ja.md)：自分のエージェントのツールを MXC で封じ込める
