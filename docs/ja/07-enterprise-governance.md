# 企業での管理

[English](../en/07-enterprise-governance.md) | 日本語

> **レベル：** L300–L400 · **読む時間：** 約 20 分 · **対象：** MXC v1.3.0（2026-12-19 リリース）と GitHub Copilot CLI 1.0.129。このページは、組織でエージェントを管理することについて、Microsoft Learn、Windows Developer Blog、GitHub Docs、VS Code のドキュメント、GitHub Changelog が述べていることを 2026-12-26 に確かめ、MXC v1.3.0 自身が管理対象のデバイスから読み取るものと合わせてまとめたものです。このページのための実行はしていません。実行について書いた箇所は、その実行をしたラボにリンクしています。

組織のデバイスで AI エージェントを動かすなら、どのエージェントを動かしてよいか、エージェントがどこまで届いてよいか、その制限が守られていることをどう示すか、作業を壊した変更をどう元に戻すかを決める必要があります。MXC はその答えの一部で、エージェントが実行するものの周りに境界を設けて、それを強制します。このページは、IT 管理者、プラットフォームチーム、セキュリティのレビュー担当者に向けたものです。2026-12-26 の時点にある管理の仕組みと、それらを結び付ける段階的な展開を説明します。仕組みによって、成熟度は大きく異なります。MXC が初めてなら、先に [01 MXC とは](01-what-is-mxc.md)と [02 基本概念](02-core-concepts.md)を読んでください。Copilot の managed settings が制御するサンドボックスは、[06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md) で説明しています。

## エージェントのガバナンスの層

Microsoft Learn は、MXC をより大きなモデルの中に位置付けています。「Microsoft Execution Containers（MXC）は、ポリシーに基づく実行時の境界を提供し、エージェントの実行中のファイルとネットワークへのアクセスを制御するのに役立ちます。ID、エンドポイント管理、データ保護の制御と組み合わせることで、企業での展開のための多層的なガバナンスのモデルになります。」（[Learn：エージェントのガバナンス](https://learn.microsoft.com/en-us/windows/security/application-security/agent-governance)）

2026-11-17 の Windows Developer Blog に載った展開のプレイブックも、同じ考え方から始まります。「エージェントを企業の規模で安全に動かすには、OS の 3 つの基本的な仕組み、つまり ID、封じ込め、管理性が必要です。」（[Enterprise Deployment of Governed Agents on Windows](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)）プレイブックは、製品ごとに役割を割り当てています。

| 役割 | 製品 | プレイブックの言葉 | 出典 |
|---|---|---|---|
| ID | Microsoft Entra Agent ID | 「対応するエージェントのシナリオに、ID の基盤を提供する」 | [プレイブック](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/) |
| 封じ込め | MXC | 「MXC は、ポリシーに基づく封じ込めの層である」「これを採用したエージェントは、対応する実行を、OS が強制する境界の中で行う」 | [プレイブック](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/) |
| エンドポイント管理 | Microsoft Intune | 「Intune は、管理対象の Windows デバイスに MXC の封じ込めのポリシーを届ける。そのため、エージェントのワークロードは、企業が定めた境界の中で動く」 | [プレイブック](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/) |
| 検出、実行時の保護、調査 | Microsoft Defender | 「Microsoft Defender は、対応するローカルのエージェントを検出し、関連するユーザー、デバイス、プロセス、構成された MCP 接続を含む、エンドポイントの状況を提供する」 | [プレイブック](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/) |
| データ損失防止 | Microsoft Purview | 「Microsoft Purview は、データ損失防止のポリシーを、プロンプトやツール呼び出しを含む、対応するローカルのエージェントとのやり取りに広げる」 | [プレイブック](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/) |
| エージェントのレジストリ | Microsoft Agent 365 | 「Microsoft Agent 365 は、対応するローカルのエージェントとその MCP 接続を、統合されたエージェントのレジストリにまとめる」 | [プレイブック](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/) |

ほとんどの行にある「対応する」という言葉に注意してください。どの製品も、その製品が対応するエージェントとシナリオを対象にしています。展開するエージェントについて、各製品のドキュメントを確かめてください。2026-10-07 に MXC の一般提供を発表した記事は、MXC を使うエージェントを挙げていました。「主要なエージェントとエージェントのフレームワークは、すでに MXC に対応しています。GitHub Copilot、OpenClaw、OpenAI Codex、Replit、LM Studio、Unsloth AI などです。」（[Windows Developer Blog、2026-10-07](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)）本ガイドが扱うのは、GitHub Copilot が MXC を管理者にどう見せているかです。ほかのエージェントについては、それぞれのドキュメントを見てください。

デバイスの上でのエージェントの ID は、今後の取り組みとして発表されました。同じ記事は、次のように述べています。「近いうちに Windows では、Microsoft Entra が、Microsoft Agent 365 でエージェントの活動をユーザーの活動と区別できるようになります。」（[Windows Developer Blog、2026-10-07](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)）これはその日付の時点で述べられた計画で、本ガイドは ID についてこれ以上は説明しません。その後の状況は、[14 ロードマップと今後](14-roadmap-and-future.md#組織全体での管理)で追っています。

## 管理者がいま管理できるもの

| 管理の仕組み | 対象 | 2026-12-26 の状況 |
|---|---|---|
| [GitHub Copilot の managed settings](#github-copilot-の-managed-settings)、キー `sandbox` | Copilot CLI、GitHub Copilot app、Agent Host を使う VS Code のセッションの、MXC が強制するローカルサンドボックス | 利用できる。このキーには、Copilot CLI 1.0.93、VS Code 1.141.0、Copilot app 1.1.26 以降が必要（[キーごとのクライアントの対応](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#client-support-by-key)） |
| [Intune の MXC のポリシー](#intune-の-mxc-のポリシー) | MXC を組み込んだエージェントの、管理対象の Windows デバイスでの MXC のコンテナー | プライベートプレビュー。「対応はエージェントとシナリオによって異なる」（[Learn：MXC を使い始める](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/#get-started-with-mxc)） |
| [AgentGovernance CSP](#agentgovernance-csp) | エージェントごとのポリシーの JSON。MDM で配布する | 一部の設定は「開発中で、Windows Insider Preview のビルドにだけ適用される」（[AgentGovernance CSP](https://learn.microsoft.com/en-us/windows/client-management/mdm/agentgovernance-csp)） |
| [MXC のマシン全体のポリシー](#mxc-のマシン全体のポリシー) | WSLc がイメージを取得してよいレジストリと、一部の内部のリクエストの任意のテレメトリ | MXC v1.3.0 に、レジストリの値としてある。管理用テンプレートは見つからなかった |

## GitHub Copilot の managed settings

企業は、Copilot の managed settings の `sandbox` キーで、MXC が強制する Copilot のローカルサンドボックス（[06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md#copilot-が-mxc-を使う仕組み)）を必須にし、それが許す範囲を狭めることができます。4 つの仕組みのうち、本ガイドが実行したのはこれだけです。[L400-05](../../workshops/L400-05-copilot-managed-settings/README.ja.md) は、これを 3 つの段階で適用します。

### キーの働き

このキーは、「Copilot CLI、VS Code の Copilot Agent Host のセッション、GitHub Copilot app に、ローカルサンドボックスの最低限の制限を強制します」。その値は「既定値ではなく制限」です（[Enterprise managed settings：`sandbox`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox)）。リファレンスは、各サブキーを、制限になる値で説明しています。

| managed settings の値 | 働き | サブキー |
|---|---|---|
| `true` | 要件をオンにする。`false` または値がなければ、利用者の選択に任せる | `enabled`、`failIfUnavailable`、`sandboxMcpServers`、`sandboxLspServers` |
| `false` | 機能を取り上げる。`true` または値がなければ、利用者の選択に任せる | `allowBypass`、`addCurrentWorkingDirectory`、`auth.git`、`auth.gh`、`allowDevToolAccess` |
| パスの一覧 | `readwritePaths` と `readonlyPaths` は、利用者の許可を狭める。`deniedPaths` は、利用者の拒否に加わる | `userPolicy.filesystem` |

`learningMode` とネットワークのサブキーは、[計画に入れておく制限](#計画に入れておく制限)で扱います。L400-05 では、[段階 1](../../workshops/L400-05-copilot-managed-settings/README.ja.md#5-段階-1サンドボックスを必須にする) で `enabled: true` と `allowBypass: false` を設定し、[段階 2](../../workshops/L400-05-copilot-managed-settings/README.ja.md#6-段階-2パスを制限する) でパスの規則を加え、[段階 3](../../workshops/L400-05-copilot-managed-settings/README.ja.md#7-段階-3サンドボックスを実行できないときはセッションを止める) で `failIfUnavailable: true` を加えます。

### 配布の方法

配布の方法は 3 つあります（[配布方法を選ぶ](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#choosing-a-deployment-method)）。

| 方法 | 設定の置き場所 | 届く相手 | 変更が届く時期 |
|---|---|---|---|
| サーバーで管理 | エンタープライズの `.github-private` リポジトリにある `copilot/managed-settings.json`（[サーバーで管理する設定の配布](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#deploying-server-managed-settings)） | エンタープライズから Copilot のライセンスを受け取る利用者 | 「更新した設定は、約 1 時間以内に自動的に適用されます。」再起動するか、サインインし直すと、すぐに更新される（[サーバーで管理する設定の配布](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#deploying-server-managed-settings)） |
| MDM | Windows：`HKEY_LOCAL_MACHINE\SOFTWARE\Policies\GitHubCopilot` の下にある `REG_SZ` の値。macOS：`com.github.copilot` の、強制される管理対象の設定。Linux では使えない（[MDM で管理する設定の配布](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#deploying-mdm-managed-settings)） | 対象にしたデバイスにあるローカルのクライアント。利用者のライセンスの出どころは問わない | 「クライアントの再起動は不要で、更新されたポリシーを 1 時間ごとに確認します。」（[MDM で管理する設定の配布](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#deploying-mdm-managed-settings)） |
| ファイル | `%ProgramFiles%\GitHubCopilot\managed-settings.json`、`/Library/Application Support/GitHubCopilot/managed-settings.json`、`/etc/github-copilot/managed-settings.json`（[ファイルによる設定の配布](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#deploying-file-based-settings)） | ファイルがあるすべてのデバイスにあるローカルのクライアント。利用者のライセンスの出どころは問わない | 利用者がクライアントを再起動した後 |

サンドボックスにどの方法を使うかは、次の 3 点で決めます。

- デバイスで管理する設定は、サーバーがなくても効きます。「MDM で管理する設定とファイルによる設定はデバイスから読み込まれるので、サインインやサーバーとのやり取りの前から適用でき、利用者がアカウントを切り替えても有効なままです。」Copilot CLI では、サーバーへのリクエストが失敗し、キャッシュした応答もない場合、「そのセッションでは、サーバーで管理するポリシーを使えません」（[配布方法を選ぶ](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#choosing-a-deployment-method)）。
- macOS と Linux では、ファイルは `root` が所有する通常のファイルで、グループやほかの利用者が書き込めず、シンボリックリンクでないことが必要です。「CLI は、これらの要件を満たさないファイルを拒否します。」（[ファイルによる設定の配布](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#deploying-file-based-settings)）[L400-05 の手順 8](../../workshops/L400-05-copilot-managed-settings/README.ja.md#8-copilot-が拒否するファイルを配布するlinux) に、その拒否の例があります。
- 急ぎの変更には、「時間的な制約のあるポリシーの変更を、Copilot が起動する前に対応するクライアントに届ける必要があるときは、`forceRemoteSettingsRefresh` を使います。」（[起動時に最新のサーバー管理の設定を求める](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#requiring-fresh-server-managed-settings-on-startup)）これを導入した Changelog は、「クライアントが現在のポリシーを確認できない場合は、古いポリシーや確認できていないポリシーで動くのではなく、フェイルクローズします」と補足しています（[GitHub Changelog、2026-10-13](https://blog.github.com/changelog/2026-10-13-enterprise-managed-settings-enforcement-updates/)）。

### 配布元の値の組み合わせ方

ほとんどのキーでは、MDM がサーバーで管理する設定より優先され、その次がファイル、最後が利用者の設定です。`sandbox` キーは例外で、「異なる配布方法の間で、最も制限の強い方向に合成されます」（[配布方法の優先順位](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#precedence-of-deployment-methods)）。

パスの一覧は、文字列として比べられます。「管理された許可の一覧は、利用者が構成した一覧と、パスの文字列の完全一致で照合されます。親や子のパスを含むかどうかでは照合されません。」（[`sandbox.userPolicy.filesystem`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxuserpolicyfilesystem)）たとえば、利用者が許可した `C:\src\app` が残るのは、`readwritePaths` を設定するすべての管理された配布元が、`C:\src\app` そのものを列挙している場合だけです。`C:\src` を列挙しても残りません。

サーバーで管理する設定では、エンタープライズのチームに独自のサンドボックスを与えられます。エンタープライズの既定の設定で、`sandbox` オブジェクト全体を `overridable` で包みます。「このラッパーは、`sandbox` の直下にある唯一のプロパティでなければなりません。」また、「エンタープライズのチームのファイルにある通常の sandbox オブジェクトは、包まれた既定の設定全体を置き換えます。そのため、残すべき制限はすべて含めてください。」（[Enterprise managed settings：`sandbox`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox)）

VS Code には、独自のデバイスのポリシーもあります。Copilot の managed settings は、「両方が同じ制御を構成する場合、値を合成せずに、VS Code のデバイスのポリシーより優先されます」（[Manage AI settings](https://code.visualstudio.com/docs/enterprise/manage-ai-settings#_across-management-solutions)）。VS Code の古いサンドボックスのポリシー、`ChatAgentSandboxEnabled`、`ChatAgentSandboxAllowNetwork`、`ChatAgentSandboxAllowUnsandboxedCommands` は非推奨です。「これらは、Copilot のハーネスのセッションにサンドボックスを強制しません。」（[Manage AI settings](https://code.visualstudio.com/docs/enterprise/manage-ai-settings#_configure-agent-sandboxing)）

### 対応するクライアント

| クライアント | `sandbox` キー |
|---|---|
| Copilot CLI | 1.0.93 から対応 |
| VS Code（Agent Host のセッション） | 1.141.0 から対応 |
| GitHub Copilot app | 1.1.26 から対応 |
| クラウドの Copilot（サンドボックス）、クラウドの Copilot（GitHub Actions） | 対応していない |
| JetBrains の IDE | リファレンスの表では対応していない。下の注を参照 |

出典：[キーごとのクライアントの対応](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#client-support-by-key)（2026-12-26 に確認）。対応する各クライアントについて、「それより古いクライアントからの接続はブロックされます」（[キーごとのクライアントの対応](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#client-support-by-key)）。Changelog は、その影響をはっきり書いています。「古いバージョンの Copilot のクライアントに固定している利用者は、Copilot の利用を再開するために、更新を強制されるようになります。」（[GitHub Changelog、2026-10-13](https://blog.github.com/changelog/2026-10-13-enterprise-managed-settings-enforcement-updates/)）キーを加える前に、クライアントを更新してください。

- **クラウドのセッション。** 「クラウドサンドボックスとローカルサンドボックスは、別々の技術です。」「一方の設定、ポリシー、コマンドは、もう一方には適用されません。」（[クラウドサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-sandboxes#cloud-sandboxes-and-local-sandboxing)）
- **JetBrains の IDE。** 2026-09-08 の Changelog には、「企業で管理するサンドボックスのポリシーがパブリックプレビューに」という節があります。そこには、「エンタープライズの管理者は、JetBrains の IDE の GitHub Copilot について、サンドボックスの動作を一元的に構成できるようになりました」とあります（[GitHub Changelog、2026-09-08](https://blog.github.com/changelog/2026-09-08-enterprise-managed-sandbox-in-copilot-for-jetbrains/)）。一方、リファレンスの表は、JetBrains の IDE を今も対応していないとしています（[キーごとのクライアントの対応](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#client-support-by-key)）。本ガイドはリファレンスに従います。JetBrains の IDE でこのキーに頼る場合は、先にデバイスで試してください。
- **VS Code の Claude と Codex。** 「既定では、Copilot の企業で管理する設定が（サーバーで管理、MDM で管理、ファイルによる配布のいずれかで）適用されるときは常に、VS Code の Claude と Codex のハーネスはオフになります。」VS Code 1.147 からは、管理者がファイルか MDM で `vscode.allowedHarnesses` を使い、これらを許可できます。ただし、「ハーネスを許可しても、そのハーネスが企業で管理する設定を強制するようにはなりません」（[Manage AI settings](https://code.visualstudio.com/docs/enterprise/manage-ai-settings#_claude-and-codex-availability)）。

### 計画に入れておく制限

- **Windows でのネットワークの規則。** 「Windows では、サンドボックスは、プログラムがプロキシの設定に従うことに頼っています。そのため Windows では、これらの制御は、直接の接続に対して同じ保護を提供しません。」（[`sandbox.userPolicy.network`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxuserpolicynetwork)）
- **ホストの規則は、デバイスでの管理だけ。** `allowedHosts` と `blockedHosts` は、「サーバーで管理する `managed-settings.json` ファイルでは対応していません」（[`sandbox.userPolicy.network`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxuserpolicynetwork)）。MDM かファイルで配布してください。
- **Windows でのローカルネットワーク。** 「Windows のプロキシとホストの規則にはローカルネットワークへのアクセスが必要なので、それらを `false` と組み合わせたポリシーでは、そうしたコマンドが起動しなくなります。」（[`sandbox.userPolicy.network`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxuserpolicynetwork)）Windows のデバイスでは、`allowLocalNetwork: false` をホストの規則やプロキシと組み合わせないでください。
- **`learningMode` には、Windows のネイティブの MDM が必要。** 値 `allow` は、「Intune や Windows のレジストリのような、Windows のネイティブのデバイス管理を通じてだけ受け付けられ」、「`managed-settings.json` では無視されます」。管理された `deny` は、「どの管理された配布元から来た場合も優先されます」（[`sandbox.learningMode`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxlearningmode)）。CLI 自身のリファレンスは、`allow` だけでなくキー全体について、「ネイティブの MDM（たとえば Intune やレジストリ）を通じてだけ設定できる」としています（[CLI の構成リファレンス](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference#supported-keys)）。2 つのページの記述がそろうまでは、`learningMode` はネイティブの MDM だけで配布してください。
- **サンドボックスを使えないホスト。** 「対応していない CLI のホストでは、`failIfUnavailable: true` でも強制を求めていない限り、サーバーで管理する `enabled: true` は断られることがあります。」MDM とファイルは、「それでも `enabled: true` を強制するので、サンドボックスの対象のコマンドは、サンドボックスなしで動くのではなく失敗します」（[Enterprise managed settings：`sandbox`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox)）。利用者に何が見えるかは、[06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md#ホストがサンドボックスを使えないとき) で説明しています。[L400-05 の手順 10](../../workshops/L400-05-copilot-managed-settings/README.ja.md#10-展開を計画する) にあるとおり、段階 1 の前にこうしたホストを見つけてください。
- **配布した値は、強制されている証拠にはならない。** 「値を配布しただけでは、すべてのハーネスがそれを同じように強制していることにはなりません。」「承認されたワークフローと、ポリシーがブロックするはずの無害な操作を、意図したハーネスで試してください。」（[Manage AI settings](https://code.visualstudio.com/docs/enterprise/manage-ai-settings#_verify-an-ai-rollout)）

## Intune、AgentGovernance CSP、MXC のマシン全体のポリシー

次の 3 つの仕組みは、特定のエージェントに結び付いていません。それぞれ段階が異なり、MXC そのものの一部なのは最後の 1 つだけです。

### Intune の MXC のポリシー

「Intune による MXC のポリシーの構成はプライベートプレビューで、対応はエージェントとシナリオによって異なります。」（[Learn：MXC を使い始める](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/#get-started-with-mxc)）2026-10-07 の記事は、その目標を次のように説明していました。「Windows 11 で、MXC を組み込んだエージェントが使う MXC のプロセスコンテナーを管理する Intune のポリシーが、まもなく利用できるようになります。これらのポリシーにより、IT 管理者は、エージェントが行うコンテナーの作成のリクエストを Windows がどう評価するか、またそのコンテナーが強制するリソースの境界を制御できるようになります。」（[Windows Developer Blog、2026-10-07](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)）

組織の制限は、エージェント自身のポリシーの上に重なるように考えられています。「これにより、同じエージェントが、異なる企業の境界の中で動作できます。エージェントの開発者が、組織のセキュリティ態勢をアプリケーションに組み込む必要はありません。」（[Windows Developer Blog、2026-10-07](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)）2026-11-17 のプレイブックは、プライベートプレビューでの手順を次のように説明しています。

1. ポリシーの対象にするエージェントを決める。対象は、「MXC に対応するすべてのエージェント、または GitHub Copilot CLI のような特定のエージェント」です。「Intune の MXC のポリシーを、企業としてのアクセスの上限として扱う」とされています（[プレイブック](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)）。利用者は、その範囲の中で、さらにアクセスを狭められます。
2. ポリシーを作る。必要なら、名前を指定したエージェントに範囲を限ります。
3. 作業に必要な場所への読み書きと読み取り専用のアクセスを許可し、機密性の高い場所を拒否する。
4. 「許可するネットワークの宛先と、ブロックする宛先を定義する。」「承認された診断やパイロットのシナリオで、制限を緩めた動作を許すかどうかを構成する。」（[プレイブック](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)）
5. まずパイロットのグループにポリシーを割り当て、その後で、より広いリングに広げる。ポリシーが適用されること、通常の作業が引き続き動くことを確かめます。

同じプレイブックの 2 つの警告は、どの配布方法にも当てはまります。「Microsoft Intune のポリシーは、MDM による展開の一部にすぎません。」「割り当てが成功したことだけでなく、代表的なエンドポイントで、MXC の実際の動作を検証してください。」（[プレイブック](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)）

エージェントの開発者は、自分の既定より厳しい制限を想定しておくべきです。「組織のポリシーがリソースをブロックした場合、エージェントは、利用できる権限の範囲ではタスクを完了できなかったことを説明し、対応していれば利用者や管理者に適切な操作を求めるか、安全な代わりの方法を選ぶべきです。黙って失敗してはいけません。」（[Windows Developer Blog、2026-10-07](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)）[L400-01](../../workshops/L400-01-agent-tool-sandbox/README.ja.md#5-人が承認する) のエージェントは、MXC がリクエストを拒否すると、人に尋ねます。

本ガイドが 2026-12-26 に確かめたページは、どれも、プライベートプレビューにどんな設定があるかも、AgentGovernance CSP を使うかどうかも説明していません。同じデバイスの Copilot CLI に、Intune の MXC のポリシーと Copilot の `sandbox` キーの両方が適用されるとき、それらがどう組み合わさるかも説明していません。本ガイドは、プライベートプレビューを利用できませんでした。どちらかに頼る前に、パイロットのデバイスで両方を一緒に試してください。

### AgentGovernance CSP

Microsoft Learn は、MDM 向けの AgentGovernance 構成サービスプロバイダー（CSP）を文書化しています。「この CSP には、開発中で、Windows Insider Preview のビルドにだけ適用される設定がいくつか含まれています。」（[AgentGovernance CSP](https://learn.microsoft.com/en-us/windows/client-management/mdm/agentgovernance-csp)）どのノードも、適用される OS を Windows Insider Preview とし、エディションを Pro、Enterprise、Education、IoT Enterprise / IoT Enterprise LTSC としています。

| ノード | Learn の説明 |
|---|---|
| `Policy/{AgentId}/SandboxPolicy`。`./Device/Vendor/MSFT/AgentGovernance` と `./User/Vendor/MSFT/AgentGovernance` の両方の下にある | 「指定した管理オブジェクトの、Agent Governance の実行可能なポリシーの完全な JSON。」（[Device/Policy/{AgentId}/SandboxPolicy](https://learn.microsoft.com/en-us/windows/client-management/mdm/agentgovernance-csp#devicepolicyagentidsandboxpolicy)） |
| `ProfileConfig/{ProfileID}/ResourcePolicy`。両方の下にある | 「指定したエージェントのポリシーのプロファイルの、JSON のペイロード。」（[Device/ProfileConfig/{ProfileID}/ResourcePolicy](https://learn.microsoft.com/en-us/windows/client-management/mdm/agentgovernance-csp#deviceprofileconfigprofileidresourcepolicy)） |
| `AgentUsers/{AgentId}`。`./User/Vendor/MSFT/AgentGovernance` の下にあり、`AgentProfileIds`、`ClientId`、`PFN` を持つ | 「エージェント型のアプリケーションを識別する ATID または PFN をキーとする、動的なノード。」（[User/AgentUsers/{AgentId}](https://learn.microsoft.com/en-us/windows/client-management/mdm/agentgovernance-csp#useragentusersagentid)） |

このページは、どちらの JSON のペイロードの形式も公開しておらず、MXC にも Intune にも触れていません。MXC v1.3.0 も、この CSP に触れていません。そのため本ガイドは、この CSP を MXC のポリシーのスキーマと結び付けていません。また、Insider のビルドが必要なこの CSP は使っていません。

### MXC のマシン全体のポリシー

MXC v1.3.0 は、`HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Mxc` の下にある、マシン全体に効く 2 つの値を読み取ります。このキーに書き込めるのは、管理者だけです（[registry_policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/registry_policy.rs#L8-L11)、[policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/telemetry/policy.rs#L134-L135)）。Learn の [IT 管理者向けの MXC のページ](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/microsoft-execution-containers)は、どちらの値にも触れていません。

**`WslcAllowedImageRegistries`**（`REG_MULTI_SZ`）は、[WSLc](architecture/06-wslc.md) がイメージを取得してよいレジストリを制限します。各文字列はレジストリのホストで、`alpine:latest` のような短い名前は `docker.io` に対して解決されます（[wslc-registry-allowlist-policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-registry-allowlist-policy.md?plain=1#L11-L20)）。キーがこの場所にあるため、「標準ユーザーは一覧を広げられません」（[wslc-registry-allowlist-policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-registry-allowlist-policy.md?plain=1#L22-L25)）。

| 値の状態 | 実行時の取得が接続してよいレジストリ |
|---|---|
| ない | どれでもよい。マシンは管理されていない |
| 1 つ以上のホストがある | そのホストだけ |
| あるが空 | なし |
| あるが読み取れない（型が違う、または ACL で隠されている） | なし |

出典：[wslc-registry-allowlist-policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-registry-allowlist-policy.md?plain=1#L27-L39)、[registry_policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/registry_policy.rs#L38-L50)。

この許可リストは、「実行時の取得だけを制御します」（[wslc-registry-allowlist-policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-registry-allowlist-policy.md?plain=1#L41-L49)）。`wxc-exec.exe --setup-wslc`、`wslc.imageTarPath` で渡したイメージ、イメージがすでにキャッシュにある実行は止めません。MXC は次の順で判断します。まずキャッシュにあるイメージを使い、次に呼び出し元の tar ファイルを使います。実行のポリシーが外向きのネットワークを宣言していなければ拒否し、許可リストがそのレジストリを許可していなければ拒否します。取得するのは、その後だけです（[image.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/image.rs#L978-L995)）。3 つ目の確認があるのは、取得が、コンテナーができる前にホストのネットワークで行われるからです（[image.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/image.rs#L732-L741)）。拒否された実行は、「レジストリに接続せずに失敗し、エラーには問題のホストとポリシーの値が示されます」（[wslc-registry-allowlist-policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-registry-allowlist-policy.md?plain=1#L70-L81)）。WSLC SDK も、独自のポリシーでレジストリを拒否することがあります。その拒否は、「MXC より下の層で行われ、この値では構成できません」（[wslc-registry-allowlist-policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-registry-allowlist-policy.md?plain=1#L83-L89)）。

上流のガイドは、管理者として開いた PowerShell でこの値を設定しています（[wslc-registry-allowlist-policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-registry-allowlist-policy.md?plain=1#L51-L68)）。本ガイドは、これを実行していません。

```powershell
# Permit only these two registries, machine-wide. Run elevated.
New-Item -Path 'HKLM:\SOFTWARE\Policies\Mxc' -Force | Out-Null
New-ItemProperty -Path 'HKLM:\SOFTWARE\Policies\Mxc' `
    -Name 'WslcAllowedImageRegistries' `
    -PropertyType MultiString `
    -Value @('mcr.microsoft.com', 'ghcr.io') `
    -Force | Out-Null
```

上流のガイドは、マシンを管理されていない状態に戻すとき、`Remove-ItemProperty` で値を削除します。

**`AllowTelemetry`**（`REG_DWORD`）が効くのは、任意のテレメトリだけです。v1.3.0 で任意のテレメトリが残っているのは、「元の契約の情報を持たない内部のリクエスト」です。それらについては、「明示的に収集を許可するのは値 `3` だけ」で、そのうえ利用者の同意も必要です（[telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L44)）。このポリシーは「上限であり、決して許可を与えるものではありません」（[policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/telemetry/policy.rs#L13-L16)）。4 つの必須イベントには影響しません。「管理用のポリシーを構成しても、これらのイベントは無効になりません」（[telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L36)）。2 種類のテレメトリは、[アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#任意のテレメトリと同意) で説明しています。

コードのコメントによると、このキーの場所は、`Mxc.admx` のテンプレートを Intune やほかの MDM が取り込めるように選ばれました（[policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/telemetry/policy.rs#L134-L149)）。本ガイドは、v1.3.0 に ADMX と ADML のファイルを見つけられませんでした。探したのは、タグの時点のリポジトリ、リリースのアセット `mxc-release-binaries.zip`、npm パッケージ `@microsoft/mxc-sdk` 1.3.0、NuGet パッケージ `Microsoft.Mxc.Sdk` 1.3.0 です（2026-12-26 に確認）。値は Windows のレジストリに直接設定してください。本ガイドは、どちらの値も設定していません。`HKEY_LOCAL_MACHINE` の下への書き込みには管理者の権限が必要で、本ガイドはテスト用の PC でその権限を使わなかったためです。

## Windows 365 のクラウド PC

Windows 365 という名前が付くものは 2 つあります。Windows 365 for Agents は、MXC の実験的なバックエンドです（[アーキテクチャ 09](architecture/09-experimental-backends.md#windows-365-for-agents)）。この節で扱うのは、人が作業に使うクラウド PC の上で MXC を動かすことです。「MXC のプロセスの分離は、クラウド PC の上でも、物理的なデバイスの上と同じように動きます。Windows 365 は独自の分離の仕組みを加えず、クラウド PC のどの部分も、プロセスの分離を妨げません。」（[Windows 365 support for MXC](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs#windows-365-support)）2026-10-07 の記事は、この対応を一般提供として発表しました（[Windows Developer Blog、2026-10-07](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)）。

- **Windows。** 「Windows 11 バージョン 24H2 以降で、対応する `ProcessContainer` の環境があること」（[必要なもの](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs#what-you-need)）。ProcessContainer に対応するビルドは、24H2 が 26100.9278、25H2 が 26200.9278、26H2 が 26300.9550、26H1 が 28000.2804 です（[os-version-support.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L7-L12)）。
- **サイズ。** 「対応するサイズなら、どれでもかまいません。プロセスの分離に、入れ子の仮想化は必要ありません。」（[必要なもの](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs#what-you-need)）呼び出し元が、「セッションや仮想化された環境など」のより強いバックエンドを選ぶ場合は、入れ子の仮想化が必要です（[手順 4](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs#step-4-author-your-policy)）。
- **Node.js。** このページは、「Node.js 18 以降」を求めています（[必要なもの](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs#what-you-need)）。`@microsoft/mxc-sdk` 1.3.0 は `"node": ">=24.0.0"` を宣言しているので（[package.json](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/package.json#L74-L76)）、[05 MXC の環境の準備](05-setup.md#手順-2sdk-を入れる)にあるとおり、Node.js 24 以降を使ってください。
- **.NET。** このページは、`MxcSandbox.GetPlatformSupport()` を呼んでいます（[手順 2](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs#step-2-confirm-the-backend-is-available)）。v1.3.0 では、このメソッドは `MxcPlatform.GetPlatformSupport()` です（[MxcPlatform.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/MxcPlatform.cs#L68-L72)）。
- **Learning Mode。** ProcessContainer で動くので、クラウド PC の上でも動きます。また、「Learning Mode が提供するのは証拠であって、アクセスの判断ではありません。」（[手順 4](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs#step-4-author-your-policy)）

本ガイドは、クラウド PC の上で MXC を実行していません。

## 段階的な展開

2026-11-17 のプレイブックは、MXC を 5 つの段階で展開します（[Enterprise Deployment of Governed Agents on Windows](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)）。同じ段階は、Copilot の managed settings にも当てはまります。以下では段階ごとに、プレイブックが求めることを挙げ、次に本ガイドがそのために用意しているものを示します。

1. **強制する前に観察する。** 「初回のセットアップ、認証、更新、エラーからの回復、頻度の低いワークフロー」も含めて、ワークロードが実際に何をするかを記録し、「集めたデータは、自動的な承認ではなく、ポリシーの根拠として扱う」（[プレイブック](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)）。自分のエージェントでは、MXC の Learning Mode が 2 つのモードで記録します。拒否して記録するモードと、許可して記録するモードです（[L300-01](../../workshops/L300-01-learning-mode/README.ja.md)、[アーキテクチャ 11](architecture/11-learning-mode-internals.md#2-つのケーパビリティと-2-つのモード)）。Learn には、「Learning Mode は現在、Windows の MXC の ProcessContainer で動くワークロードで利用できる」とあります（[Learn：Learning Mode](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/learning-mode)）。MXC は、開発用の契約を使えば、macOS の Seatbelt でも Learning Mode を提供しています（[アーキテクチャ 08](architecture/08-macos-backend.md#seatbelt-での-learning-mode)）。Copilot では、`sandbox.learningMode` が Windows で記録し、その値 `allow` にはネイティブの MDM が必要です。
2. **最小限のポリシーを書く。** 「ワークロードが必要とするフォルダー、ドメイン、ツールへの明示的なアクセスを優先する。」「すべての例外について、理由、担当者、見直しの日付、緊急時のロールバックを記録する。」（[プレイブック](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)）[09 ポリシーのレシピ集](09-policy-cookbook.md)に、よくある作業のための、試したポリシーがあります。Copilot では、利用者がまだ許可してよいフォルダーを、完全に一致する文字列で列挙します（[L400-05 の段階 2](../../workshops/L400-05-copilot-managed-settings/README.ja.md#6-段階-2パスを制限する)）。
3. **リングで検証する。** リング 0 は技術的な検証、リング 1 は事前に説明を受けた早期の利用者、リング 2 は限定的な本番、リング 3 は広い展開です。「各リングを始める前に、次へ進める基準を定める。」（[プレイブック](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)）各ポリシーが何を許可し、何を拒否するかを、すべての種類のホストで試します（[L300-05](../../workshops/L300-05-policy-tests/README.ja.md)）。Copilot では、MDM のデバイスのグループか、エンタープライズのチームから始めます（[L400-05 の手順 10](../../workshops/L400-05-copilot-managed-settings/README.ja.md#10-展開を計画する)）。
4. **強制の度合いを、確信の度合いに合わせる。** ミッションクリティカルなワークロードには、緊急時の代替手段（「たとえば、一時的に制限を緩めるモード」）を用意し、「期間の限定、明示的な承認、すべての記録、インシデント後の見直し、指名された担当者」を伴わせます（[プレイブック](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)）。その代替手段で何を手放すかを、計画に入れてください。Copilot の `learningMode` を `allow` にした場合について、リファレンスは「このモードでは、通常のファイルシステムとプロセスの保護は働きません」としています（[`sandbox.learningMode`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxlearningmode)）。
5. **オプトアウトと、元に戻す方法を残す。** 「除外を、展開の正式な機能として試す。」（[プレイブック](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)）Copilot では、MDM の値、ファイル、サーバーで管理するキーを取り除くと、その段階を元に戻せます。MDM の値は 1 時間ごとに確認され、サーバーで管理する設定は約 1 時間以内に届きます。一方、ファイルは再起動が必要です（[L400-05 の手順 10](../../workshops/L400-05-copilot-managed-settings/README.ja.md#10-展開を計画する)）。

<!-- figure:F07 -->
![図 F07：観察から始めて、5 つの段階で展開する](../../assets/figures/ja/staged-rollout.svg)

<details>
<summary>図 F07 の説明</summary>

MXC を組織に展開する 5 つの段階を、観察から始めて左から右へ上がる階段で示した図。Microsoft のプレイブック（2026-11-17）の段階で、各段に、プレイブックが求めることと、本ガイドで使えるものを書いた。段階 1 は強制する前に観察する段で、ワークロードの実際の動きを記録し、記録は承認ではなく根拠として扱う。本ガイドでは L300-01。段階 2 は最小限のポリシーを書く段で、ワークロードに必要なフォルダー、ドメイン、ツールだけを許可し、例外ごとに理由、担当者、見直しの日付、ロールバックを記録する。本ガイドでは 09 と L400-05。段階 3 はリングで検証する段で、リング 0 の技術的な検証からリング 3 の広い展開へ進み、次へ進める基準を先に決める。本ガイドでは L300-05 と L400-05。段階 4 は強制の度合いを確信に合わせる段で、ミッションクリティカルなワークロードでは、緊急時の代替手段に期間の限定、承認、記録、見直し、担当者を伴わせ、代替手段で手放すものを知る。本ガイドでは 06 の learningMode。最後の段階 5 は見出しを強調した段で、オプトアウトと元に戻す方法を残す。除外を展開の正式な機能として試し、Copilot では設定を取り除けばその段階を戻せる。本ガイドでは L400-05 の手順 10。階段の下の、右へ広がる帯は監視と対応で、Defender は早いリングで監査モード、成熟したリングでブロックモードにする。

</details>
<!-- /figure:F07 -->

### 監視と対応

プレイブックは、展開を Microsoft Defender と Microsoft Purview と組み合わせています。Defender については、「早いリングでは監査モードで始め、エージェントを中断せずに活動を検査して報告する。アラートの質とワークフローとの互換性を確かめたら、成熟したリングをブロックモードに移す」としています（[プレイブック](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)）。また、検出、状況の把握、分類、封じ込め、修正と検証、学習という 6 つの段階からなる、対応のループを定めています。イベントを分類するとは、「そのイベントが、悪意のあるものか、不完全なポリシーにブロックされた想定どおりのワークフローか、製品や機能の欠落か、設計上の制限かを判断する」ことです（[プレイブック](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)）。

プレイブックは「MXC の実行のテレメトリ」に触れていますが、定義はしていません（[プレイブック](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)）。デバイスの上で MXC が出すものは、拒否したリクエストごとにホストアプリが受け取るエラー、ホストが有効にしたログと監査の記録、Learning Mode の記録、そして必須イベントです。必須イベントは、Microsoft に送るために、Windows の ETW に書き出されます（[アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#何がどこに出てどう有効にするか)）。

### プレイブックの例：Copilot CLI

プレイブックには、最初から最後までを通した例があります。「MXC の保護を伴う、GitHub Copilot CLI の管理された展開を考えてみましょう。」企業は、Copilot CLI とその managed settings を有効にし、対象のグループとオプトアウトのグループを作り、ID とセキュリティの設定を確かめます。「次に、エンドポイント管理が、CLI の構成と MXC のポリシーを小さなテストグループに割り当てます。」（[プレイブック](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)）「チームは、代表的なワークフローを Learning Mode で実行し」、レビュー担当者は、正当な活動を最小権限のポリシーにまとめます（[プレイブック](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)）。この例は、どの managed settings を使うのか、CLI の設定と MXC のポリシーがどう関係するのかを説明していません。本ガイドでは、[L400-05](../../workshops/L400-05-copilot-managed-settings/README.ja.md) がテスト用のデバイスでの Copilot の managed settings を、[L300-01](../../workshops/L300-01-learning-mode/README.ja.md) が MXC の Learning Mode を扱っています。

## 検証した内容

| 項目 | 値 |
|---|---|
| 日付 | 2026-12-26 |
| Web ページ | Microsoft Learn、Windows Developer Blog、GitHub Docs、VS Code のドキュメント、GitHub Changelog からの引用は、2026-12-26 に公開中のページと照らし合わせた |
| 上流 | microsoft/mxc からの引用と行は、すべて v1.3.0 のタグと照らし合わせた。ADMX と ADML のファイルは、タグの時点のリポジトリ、リリースのアセット `mxc-release-binaries.zip`、バージョン 1.3.0 の npm と NuGet のパッケージで探した |
| 実行 | このページのための実行はない。[L400-05](../../workshops/L400-05-copilot-managed-settings/README.ja.md) は Copilot の managed settings を GitHub ホストのランナーで、[L300-01](../../workshops/L300-01-learning-mode/README.ja.md) は MXC の Learning Mode を Windows で実行した。日付とバージョンは各ラボにある |
| 確かめていないこと | Intune の MXC のポリシー（プライベートプレビュー）、AgentGovernance CSP（Windows Insider Preview のビルド）、MXC のマシン全体のポリシーの値（管理者の権限が必要）、Windows 365 のクラウド PC、Microsoft Defender、Microsoft Purview、Microsoft Agent 365、Microsoft Entra Agent ID |

## まとめ

- MXC は封じ込めの層です。ID、エンドポイント管理、実行時の保護、データ損失防止、エージェントのレジストリはほかの製品が担い、それぞれが対応するエージェントを対象にします。
- GitHub Copilot で、いま使える仕組みは、Copilot の managed settings の `sandbox` キーです。このキーは制限を加えるだけで、複数の配布元の値を最も制限の強い方向に合成し、古いクライアントをブロックします。
- サーバーがなくても有効でなければならない制限は、MDM かファイルで配布します。Windows でのネットワークの規則、ホストの規則、`learningMode` といった、文書化された制限を計画に入れてください。
- Intune の MXC のポリシーはプライベートプレビューで、AgentGovernance CSP は Insider のビルドに適用されます。MXC 自身は、WSLc のレジストリと任意のテレメトリについて、マシン全体の 2 つの値を読み取ります。
- Windows 365 のクラウド PC の上でも、プロセスの分離は物理的なデバイスと同じように動きます。
- 段階的に展開します。観察し、最小限のポリシーを書き、リングで検証し、試した代替手段と元に戻す方法を残します。

## 次のステップ

- ラボ [L400-05](../../workshops/L400-05-copilot-managed-settings/README.ja.md)：テスト用のデバイスに、Copilot の managed settings を 3 つの段階で適用する
- ラボ [L300-01](../../workshops/L300-01-learning-mode/README.ja.md)：Learning Mode で、ワークロードが必要とするものを記録する
- [08 セキュリティモデル](08-security-model.md)：MXC が守るものと守らないもの
- [06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md)：managed settings が制御するサンドボックス
