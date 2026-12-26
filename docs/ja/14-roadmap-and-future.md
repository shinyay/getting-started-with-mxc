# ロードマップと今後

[English](../en/14-roadmap-and-future.md) | 日本語

> **レベル：** すべて · **読む時間：** 約 20 分 · **対象：** MXC v1.3.0（2026-12-19 リリース）。このページの発言とその状況は、2026-12-26 に確かめました。

このページは、MXC の今後について Microsoft、GitHub、MXC のメンテナーが述べたことを、出典と日付を添えて集め、それぞれが 2026-12-26 の時点でどうなっていたかを示します。いま使えるものと、予定にとどまるものを見分けるために使ってください。どれも約束ではありません。発言を前提に計画を立てる前に、出典を読み直してください。

## このページの読み方

MXC のメンテナーは、1 か月ずつ計画を立てています。「月に 2 回のリリースを目指しています。マイルストーンは、長期のロードマップとしてではなく、1 か月先の分だけ計画します。」また、「マイルストーンの日付は計画上の目標で、リリースの日付を保証するものではありません」とも書いています（[repository-management.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/repository-management.md?plain=1#L113-L116)）。マイルストーンのない未解決の Issue はバックログで、「今後の作業の候補であり、リリースの予定には入っていません」（[repository-management.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/repository-management.md?plain=1#L118-L120)）。

Microsoft は一般提供の発表で、方向性を 1 文で示しました。「封じ込めのバックエンド、ポリシーの作成、管理のしやすさ、可観測性を広げ、コンテナーで対応するシナリオを増やしながら、MXC は改善を続けます。」（[Windows Developer Blog、2026-10-07](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)）

下の各表は、発言を引用し、さらに次の 2 つを示します。

- **出典と日付。** ブログの記事と GitHub Changelog では、公開された日付です。Microsoft Learn や VS Code のように随時更新されるページでは、[出典](reference/sources.md)にそのページの日付として載せた日付です。本ガイドは、それらのページを 2026-12-26 に読みました。MXC のリポジトリのファイルでは、v1.3.0 の時点でそのファイルが最後に変更された日付です。
- **2026-12-26 の状況。** 本ガイドが確かめたことと、その出典です。*v1.3.0 にはない* は、v1.3.0 の文書がまだ今後の作業として書いていて、v1.3.0 までのどのリリースノートもそれを発表していないことを表します。

## 現在の状況

図 F14 は、主な発表を、使えるもの、実験的またはプレビューのもの、発表または提案の段階のものの 3 つに分けて示します。

<!-- figure:F14 -->
![図 F14：安定版か一般提供になっているのは、1 列目だけ](../../assets/figures/ja/roadmap-status.svg)

<details>
<summary>図 F14 の説明</summary>

Microsoft、GitHub、MXC のメンテナーによる主な発表を、2026-12-26 の状況で 3 つの列に分け、安定版か一般提供になっているのは 1 列目だけであることを示す図。1 列目は使えるもの（安定版か一般提供）。MXC と V1 SDK は一般提供（2026-10-07、v1.0.0）で、SDK は Rust、.NET、Node.js。WSLc は v0.9.0 から安定版で、WSL で Linux コンテナーを動かす。Copilot のローカルサンドボックスは、CLI、app、VS Code（Agent Host のセッション）で一般提供（2026-10-07）。Windows 365 の MXC への対応は、クラウド PC 上の MXC で一般提供（2026-10-07）。2 列目は実験的またはプレビューのもので、オプトイン、承認、Insider ビルドのどれかが要る。MicroVM バックエンド（NVX）は v1.1.0 から実験的で Windows x64 だけ（ARM64 と Linux のホストは今後の作業）、Windows 365 for Agents バックエンドは v1.1.0 から実験的で承認されたテナントだけ。Intune の MXC のポリシーはプライベートプレビュー、AgentGovernance CSP は Windows Insider Preview ビルドだけ。Windows での VS Code のサンドボックスは、2026-12-15 の文書でも実験的で、BaseContainer と OS の更新を適用した Windows 11 が要る。3 列目は発表・提案の段階のもので、まだ提供されていない。Entra でのエージェントの ID と Agent 365 の制御は発表済みで、日付は示されていない。LAN のアドレスでの WSLc のポートマッピングは設計 1763 で、実装は未着手。フック、フォアグラウンド、生の入力の UI のポリシーは、スキーマの文書で今後の変更とされている。SDK での型付きのキャプチャ診断は設計 1874 で、実装は未着手。SDK v2 のエラーコードは、次のメジャーバージョンの SDK で予定されている。下の帯は、どれも約束ではないこと。MXC が計画するのは 1 か月先までなので、発言をもとに計画する前に出典を読み直す。帯には、これまでのリリースは図 F13 という参照を置いた。

</details>
<!-- /figure:F14 -->

## 2026 年 6 月のロードマップ

Microsoft は 2026-06-02 に MXC を紹介したとき、「現在ロードマップにある、MXC のそのほかの封じ込めの機能」を挙げました（[Windows Developer Blog、2026-06-02](https://blogs.windows.com/windowsdeveloper/2026/06/02/windows-platform-security-for-ai-agents/)）。v1.3.0 までに、3 つともリリースに入りました。そのうち 2 つは、実験的なバックエンドとしてです。

| 2026-06-02 のロードマップの項目 | 2026-12-26 の状況 |
|---|---|
| **Micro-VM。**「ハイパーバイザーによるハードウェアの分離と軽量なイメージを使う Micro-VM は、よりリスクの高いワークロードに適していることがあります。」（[Windows Developer Blog](https://blogs.windows.com/windowsdeveloper/2026/06/02/windows-platform-security-for-ai-agents/)） | v1.1.0 から、MicroVM バックエンド（NVX）として実験的に提供されている。「Windows x64 上の MicroVM で Linux のワークロードを実行する」（[v1.1.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.1.0)）。詳しくは[アーキテクチャ 09](architecture/09-experimental-backends.md#microvmnvx)とラボ [L400-08](../../workshops/L400-08-microvm-hyperlight/README.ja.md) |
| **Linux コンテナー。**「WSL を通じて、Linux を主に使うエージェントのツールチェーンにも、封じ込めのモデルを広げます。」（[Windows Developer Blog](https://blogs.windows.com/windowsdeveloper/2026/06/02/windows-platform-security-for-ai-agents/)） | 記事はバックエンドの名前を挙げていない。WSL を通じて Linux コンテナーを実行する WSLc は、v0.9.0 で安定版になった。「スキーマ 0.9 は、IsolationSession と WSL Container（`wslc`）を含む、最初の安定版のスキーマのリリースです。」（[v0.9.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v0.9.0)）詳しくは[アーキテクチャ 06](architecture/06-wslc.md) |
| **Windows 365 for Agents との MXC の統合。**「今後 MXC との統合が加わることで、Windows 365 for Agents は、軽量なローカルの分離から、より強力なハードウェアによる境界までを、1 つの SDK とポリシーのモデルで扱えるようになります。」（[Windows Developer Blog](https://blogs.windows.com/windowsdeveloper/2026/06/02/windows-platform-security-for-ai-agents/)） | v1.1.0 から、Windows 365 for Agents バックエンドとして実験的に提供されている（[v1.1.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.1.0)）。このバックエンドは「承認されたテナントでしか使えません。広く使えるようにする作業が進んでいます。」（[w365agents-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L5-L6)）詳しくは[アーキテクチャ 09](architecture/09-experimental-backends.md#windows-365-for-agents) |

Windows 365 の名前が付いた発言は 3 つあり、それぞれ別のものを指しています。

- **サービス。**「一般提供になった Windows 365 for Agents は、封じ込めをローカルのデバイスの外へ広げます。」（[Windows Developer Blog、2026-06-02](https://blogs.windows.com/windowsdeveloper/2026/06/02/windows-platform-security-for-ai-agents/)）
- **そのサービスのための MXC のバックエンド。** 上の表のとおり、実験的で、承認されたテナントに限られます。
- **人が作業に使うクラウド PC の上の MXC。**「Windows 365 の MXC への対応が一般提供になり、開発者はクラウド PC で、既存の作業と並行してエージェントを実行できます。適切な分離のモデルを使うことで、エージェントの実行を分けて安全に保ちやすくなります。」（[Windows Developer Blog、2026-10-07](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)）この対応についての Microsoft Learn のページは、MXC のプロセスの分離が「クラウド PC の上でも、物理的なデバイスの上と同じように動く」と述べています（[Windows 365 support for MXC](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs#windows-365-support)）。詳しくは [07 企業での管理](07-enterprise-governance.md#windows-365-のクラウド-pc)を参照してください。

## MXC とバックエンド

| 発言 | 出典と日付 | 2026-12-26 の状況 |
|---|---|---|
| 「最初のリリースでは非対話型のセッションに対応し、追加の機能は今後のリリースで提供することを目標にしています。」 | [Windows Developer Blog](https://blogs.windows.com/windowsdeveloper/2026/06/02/windows-platform-security-for-ai-agents/)、2026-06-02。セッションの分離について | IsolationSession は v0.9.0 で安定版になった（[v0.9.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v0.9.0)）。対話型のセッションについてのその後の発言は、本ガイドでは見つからなかった |
| 「従来の実装が引き続き既定で、どちらも現在は Windows のプレビュー API を使います。」 | [v1.3.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.3.0)、2026-12-19。IsolationSession の新しい実装について | 開発用の機能。新しい実装を選ぶには、「Cargo の `isosession-new` 機能を有効にしたビルドと、`--experimental --use-new-isosession` が必要です」（[v1.3.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.3.0)）。詳しくは[アーキテクチャ 05](architecture/05-isolationsession.md#従来の実装と新しい実装) |
| 「OS の API は、いずれ公開の Windows SDK に入る見込みです」…「そのマイルストーンはまだ先で、当面はプライベートのバインディングが実際に使う方法であり続けます。」 | [oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L197-L203)、2026-12-08 | v1.3.0 の IsolationSession は、プライベートのバインディングを通じてその OS の API を使っている（同じ行） |
| 「今後のメジャーリリースで修正する予定で、そのときには IsolationSession がこれらの引用符を自動で付けます。」 | [schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L422-L426)、2026-12-17 | v1.3.0 にはない。それまでの回避策として、スキーマの文書は、外側にもう 1 組の引用符を付ける方法と、それを付けない場合を説明している（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L415-L432)）。詳しくは[アーキテクチャ 05](architecture/05-isolationsession.md#ポリシーの制限) |
| 「これらを `lxc-exec` と `mxc-exec-mac` に広げることは、追跡している今後の作業です。Linux と macOS に監査証跡が要らないという設計上の判断ではありません。」 | [telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md?plain=1#L747-L752)、2026-11-13 | v1.3.0 にはない。Linux と macOS で MXC が出す監査レコードは、`mxc.PolicyHash` だけ（[telemetry.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md?plain=1#L738-L745)） |
| 「Windows ARM64 と Linux のホストには、いま使える MicroVM の実行経路がありません。これらのプラットフォームへの対応は今後の作業です。」 | [nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L10-L12)、2026-11-20 | v1.3.0 にはない。「このバックエンドが対応するのは Windows x64 だけです。」（[nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L10)） |
| NVX の計画は PTY を未対応とし、「今後の作業が必要」としている | [nvx-integration.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/nvx-integration.md?plain=1#L255)、2026-10-30 | v1.3.0 にはない。「書き込み可能な stdin と PTY の操作は、ワークロードを起動する前に拒否されます。」（[nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L147)） |
| 「最初のリリースでは、プライベートレジストリの資格情報に対応しません。今後の資格情報は、承認されたホストのプロバイダーを使う必要があります。」 | [nvx-integration.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/nvx-integration.md?plain=1#L463)、2026-10-30 | v1.3.0 にはない。「MXC には、レジストリの資格情報のための別の入力はありません。」（[nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L115-L116)） |
| Hyperlight のネットワークのソケットについて、「`1.1.0-alpha` の外向きの通信のモデルをそこにつなぐことが次の段階です」 | [hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L132)、2026-10-28 | v1.3.0 にはない。`network` のセクションは、「このリリースでは事前の検査で拒否されます。ゲストはネットワークなしで動きます。」（[hyperlight-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L132)） |
| 「この設計は、コンテナーに Windows の LAN のアドレスで到達できるように、各マッピングに省略可能な `windowsAddress` を加えます。」 | [設計 1763](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1763-wslc-lan-port-mappings/README.md?plain=1#L10-L12)、2026-12-17 | 状態は「Proposed」で、「Implementation PRs: Not started」（[設計 1763](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1763-wslc-lan-port-mappings/README.md?plain=1#L5-L8)）。v1.3.0 では、「WSLC のポートマッピングは、Windows の `127.0.0.1` でしか待ち受けません。」（[設計 1763](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1763-wslc-lan-port-mappings/README.md?plain=1#L10)）詳しくは[アーキテクチャ 06](architecture/06-wslc.md#設計の状態) |
| 「拒否された exec は、汎用の `backend_error` として SDK の呼び出し元に届き、再試行すれば成功することは示されません。」…「これは今後の作業として追跡しています。」 | [wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L943-L947)、2026-11-30 | v1.3.0 にはない。同じ行で、先送りした項目とされている |

2026-10-07 の記事は、MicroVM を「Windows 11 と Linux、実験的」と挙げていました（[Windows Developer Blog、2026-10-07](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)）。v1.1.0 からは、`microvm` バックエンドは NVX を使います（[v1.1.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.1.0)）。以前の Nanvix ランタイム、Linux での実行経路、ファイルシステムのコピーバックの仕組みは、「このフェーズでは使えません」（[nanvix.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nanvix/nanvix.md?plain=1#L7-L8)）。

## ポリシーと Learning Mode

| 発言 | 出典と日付 | 2026-12-26 の状況 |
|---|---|---|
| UI のポリシー：「未解決のアーキテクチャ上の問題は、対象を絞った許可をどこに置くかです。」スキーマの文書は、その答えを「TBD」（未定）としている | [UIPolicy_Schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L311-L322)、2026-10-09 | 文書の、今後の拡張についての節にある、未解決の問題 |
| UI のポリシーの「Upcoming Changes」（今後の変更）：フック（「少なくとも、ジョブの外に届く低レベル（`WH_KEYBOARD_LL`、`WH_MOUSE_LL`）、CBT（`WH_CBT`）、デバッグ（`WH_DEBUG`）のフックを防ぐ」）、フォアグラウンド（「プロセスがフォアグラウンドを変えられるかどうかを制御する新しいフィールド」）、生の入力（「プロセスが生の入力を観察し、影響を与えられるかどうかを制御する新しいフィールド」） | [UIPolicy_Schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L324-L330)、2026-10-09 | v1.3.0 にはない。`ui` のセクションにそうしたフィールドはなく（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L677-L697)）、v1.0.0 から v1.3.0 までのどのリリースノートも触れていない |
| 「型付きの V1 SDK での公開と、契約の公開：予定していない。別の仕様で扱う。」 | [設計 1900](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1900-services-enumeration/README.md?plain=1#L315)、2026-12-07。Windows のサービスの列挙について | サービスの列挙は v1.3.0 で出荷されたが、開発用の契約だけ。「これらは、リリース済みの安定版の契約への追加ではありません。」（[v1.3.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.3.0)）ラボ [L400-04](../../workshops/L400-04-dev-json-api/README.ja.md) で使う |
| 「Learning Mode は現在、Windows の MXC の ProcessContainer で動くワークロードで使えます。」 | [Learn：Learning Mode](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/learning-mode)、2026-10-27 | 現在もそのとおり。macOS の Seatbelt にも v1.1.0 から開発用の契約で独自の Learning Mode があるが、Learn のページはそれに触れていない（[v1.1.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.1.0)、[アーキテクチャ 08](architecture/08-macos-backend.md#seatbelt-での-learning-mode)） |
| 「SDK が持つ結果の値と、既存の詳細なキャプチャの JSON のパーサーを、Rust、.NET、Node の V1 API で公開する。」 | [設計 1874](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1874-typed-capture-diagnostics/README.md?plain=1#L10-L11)、2026-12-04 | 状態は「Proposed」で、「Implementation PRs: Not started」（[設計 1874](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1874-typed-capture-diagnostics/README.md?plain=1#L5-L8)） |

## 組織全体での管理

| 発言 | 出典と日付 | 2026-12-26 の状況 |
|---|---|---|
| 「Microsoft Entra と Intune を使った Agent 365 のポリシーベースの制御で、MXC の制約を特定のエージェントに適用することになります。」 | [Windows Developer Blog](https://blogs.windows.com/windowsdeveloper/2026/06/02/windows-platform-security-for-ai-agents/)、2026-06-02 | Intune の MXC のポリシーはプライベートプレビュー。「Intune による MXC のポリシーの構成はプライベートプレビューで、対応はエージェントとシナリオによって異なります。」（[Learn：MXC の概要](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/#get-started-with-mxc)、2026-12-02）詳しくは [07 企業での管理](07-enterprise-governance.md#intune-の-mxc-のポリシー) |
| 「Windows 11 で、MXC を組み込んだエージェントが使う MXC のプロセスコンテナーを管理する Intune のポリシーが、まもなく利用できるようになります。」 | [Windows Developer Blog](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)、2026-10-07 | 同じプライベートプレビュー |
| 「近いうちに Windows では、Microsoft Entra が、Microsoft Agent 365 でエージェントの活動をユーザーの活動と区別できるようになります。」 | [Windows Developer Blog](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)、2026-10-07 | 発表済み。本ガイドが 2026-12-26 に読んだページには、日付が書かれていない |
| 「この CSP には、開発中で、Windows Insider Preview のビルドにしか適用されない設定が含まれています。」 | [AgentGovernance CSP](https://learn.microsoft.com/en-us/windows/client-management/mdm/agentgovernance-csp)、2026-12-07 | プレビュー。Windows Insider Preview のビルドで使う。詳しくは [07 企業での管理](07-enterprise-governance.md#agentgovernance-csp) |

## GitHub Copilot

| 発言 | 出典と日付 | 2026-12-26 の状況 |
|---|---|---|
| 「このリリースは、Copilot が開始するシェルコマンドの実行の分離に重点を置いています。エージェント型のワークフローの成熟に合わせて、CLI のレベルでの、より広い分離の土台を築くものです。」 | [GitHub Changelog](https://blog.github.com/changelog/2026-06-02-cloud-and-local-sandboxes-for-github-copilot-now-in-public-preview/)、2026-06-02 | ローカルサンドボックスは 2026-10-07 に、「GitHub Copilot CLI、GitHub Copilot app、Agent Host を使う VS Code のセッション」で一般提供になった（[GitHub Changelog](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/)）。CLI のレベルでの、より広い分離についてのその後の発言は、本ガイドでは見つからなかった。詳しくは [06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md) |
| 「また、ガバナンスに関わる managed settings のキーに、クライアントの最低バージョンの要件を順に加えていきます。最初は `sandbox` キーです。」 | [GitHub Changelog](https://blog.github.com/changelog/2026-10-13-enterprise-managed-settings-enforcement-updates/)、2026-10-13 | `sandbox` では有効になっている。キーが適用されると、古いクライアントはブロックされる。詳しくは [07 企業での管理](07-enterprise-governance.md#対応するクライアント) |
| JetBrains の IDE について、「企業で管理するサンドボックスのポリシーを、パブリックプレビューで提供」 | [GitHub Changelog](https://blog.github.com/changelog/2026-09-08-enterprise-managed-sandbox-in-copilot-for-jetbrains/)、2026-09-08 | GitHub Docs のリファレンスの表は、JetBrains の IDE を、`sandbox` キーに対応していないクライアントとしてまだ示している。詳しくは [07 企業での管理](07-enterprise-governance.md#対応するクライアント) |
| 「Local ハーネスは非推奨で、2027 年 2 月に削除されます。」 | [VS Code：Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_local-harness-deprecated)、2026-12-15 | 非推奨。「それまでに、ワークフローを Copilot ハーネスに移してください。」（[VS Code](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_local-harness-deprecated)） |
| Windows では、VS Code に「BaseContainer と、下に挙げる必要な OS の更新を適用した Windows 11」が必要 | [VS Code：Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_check-platform-availability)、2026-12-15 | VS Code は、Windows での対応を Experimental（実験的）としている（同じセクション） |
| `vscode.allowedHarnesses` について、「サーバーで管理する設定は、このキーにまだ対応していません」 | [VS Code：Manage AI settings](https://code.visualstudio.com/docs/enterprise/manage-ai-settings#_claude-and-codex-availability)、2026-12-15 | まだ対応していない。このキーは、ファイルか MDM で配布する（[07 企業での管理](07-enterprise-governance.md#対応するクライアント)） |

## SDK とパートナー

| 発言 | 出典と日付 | 2026-12-26 の状況 |
|---|---|---|
| 「下に挙げる箇所は、変更すると公開済みの SDK の呼び出し元が壊れるため、まだ SDK v1 のコードを報告します。」…「次のメジャーバージョンの SDK で、まとめて移します。」 | [sdk-v2-error-codes.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/sdk-v2-error-codes.md?plain=1#L17-L19)、2026-10-28 | 作業中で、Issue [#1595](https://github.com/microsoft/mxc/issues/1595) で追跡している。v1.3.0 にはない。これまでのリリースのメジャーバージョンは、どれも 0 か 1 |
| 「ほかにも多くの企業が、MXC への対応をリリースする予定です。Anthropic Claude Code、Box、Egnyte、Heidi Health、Nous Research の Hermes Agent、Manus、Perplexity、Raycast、Simular などです。」 | [Windows Developer Blog](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)、2026-10-07 | 本ガイドでは、それぞれの製品を確かめていない |

## 上流の設計文書

機能の設計は [`docs/development/architecture/designs/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs/development/architecture/designs) に、計画は [`docs/development/plans/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs/development/plans) にあります。設計のテンプレートには、「メンテナーが設計を承認するまで、Status は Proposed のままにします。承認されたら、マージの前に Accepted に変えます。」とあります（[feature-spec-template.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/feature-spec-template.md?plain=1#L15-L16)）。設計が出荷されたことを示す状態はないため、状態の行を見ても、機能があるかどうかは分かりません。Proposed とされた 7 つの設計のうち、5 つはリリースに入っています。

| 設計または計画 | v1.3.0 での状態の行 | v1.3.0 までにリリースに入ったか |
|---|---|---|
| [1462：WSLC の組み込みの外向きプロキシ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1462-wslc-builtin-proxy/README.md?plain=1#L5) | Proposed | 入った。作成して実行する場合の外向きの通信は v1.1.0 で、ライフサイクルのコンテナー、内向きの通信、ポートマッピング、独自のプロキシは v1.2.0 で入った（[v1.1.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.1.0)、[v1.2.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.2.0)） |
| [1591：Seatbelt の Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1591-seatbelt-learning-mode/README.md?plain=1#L5) | Proposed | 入った。v1.1.0 から開発用の契約で（[v1.1.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.1.0)） |
| [1615：Windows 365 for Agents バックエンド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1615-w365a-backend/README.md?plain=1#L5-L11) | Proposed。設計の承認待ち | 入った。v1.1.0 から実験的なバックエンドとして（[v1.1.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.1.0)） |
| [1634：呼び出し元が持つ Windows のポリシーの準備](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1634-creation-policy-correction/README.md?plain=1#L5) | Accepted | 入った。v1.2.0 で、実験的なポリシー準備の API として（[v1.2.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.2.0)） |
| [1763：Windows の LAN のアドレスでの WSLC のポートマッピング](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1763-wslc-lan-port-mappings/README.md?plain=1#L5-L8) | Proposed。実装は未着手 | 入っていない |
| [1821：W365 のプールの検出と、保存したルーティング](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1821-w365-discovery-routing/README.md?plain=1#L5-L8) | Proposed。実装は未着手 | 入った。v1.3.0 で開発用の機能として（[v1.3.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.3.0)） |
| [1874：型付きのキャプチャ診断](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1874-typed-capture-diagnostics/README.md?plain=1#L5-L8) | Proposed。実装は未着手 | 入っていない |
| [1900：Windows のサービスの列挙のポリシー](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1900-services-enumeration/README.md?plain=1#L5-L8) | Proposed。メンテナーによる範囲の承認待ち | 入った。v1.3.0 で開発用の機能として（[v1.3.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.3.0)） |
| [計画：NVX の統合](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/nvx-integration.md?plain=1#L3) | Integration proposal（統合の提案） | 入った。v1.1.0 から、ライフサイクルの操作を含む実験的なバックエンドとして（[v1.1.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.1.0)）。計画のライフサイクルの節は、このバックエンドが「公開されたライフサイクルの操作を、現在は拒否する」と書いたまま（[nvx-integration.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/nvx-integration.md?plain=1#L207-L209)） |
| [計画：バックエンドの対応を調べる API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/backend-support-probe-api.md?plain=1#L10) | Design proposal（設計の提案） | 一部。計画は、後続の作業を、macOS では実装済み、Linux では一部実装済み、Windows では未着手としている（[backend-support-probe-api.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/backend-support-probe-api.md?plain=1#L187-L196)） |
| [計画：Bubblewrap バックエンド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/bubblewrap-backend.md?plain=1#L1) | なし。題名では実現可能性の評価としている | 入った。Bubblewrap は Linux の本番用のバックエンド（[アーキテクチャ 07](architecture/07-linux-backends.md)） |
| [計画：NanVix の統合](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/nanvix-integration.md?plain=1#L1) | なし | 置き換えられた。「現在の `microvm` の実装は、Windows x64 で署名済みの NVX ランタイムを使います。」（[nanvix.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nanvix/nanvix.md?plain=1#L3-L4)） |
| [計画：SDK v2 のエラーコード](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/sdk-v2-error-codes.md?plain=1#L10) | 作業中。Issue [#1595](https://github.com/microsoft/mxc/issues/1595) | 入っていない |

[13 リリースと移行](13-releases-and-migration.md#設計文書と計画)では、文書と動作の違いの中で、古くなった状態の行も挙げています。

## まだ使えないもの

| 項目 | 理由 | 詳しくは |
|---|---|---|
| Intune の MXC のポリシー | プライベートプレビュー | [組織全体での管理](#組織全体での管理) |
| Microsoft Entra でのエージェントの ID と、ローカルのエージェントに対する Agent 365 の制御 | 発表済みで、日付は示されていない | [組織全体での管理](#組織全体での管理) |
| AgentGovernance CSP | Windows Insider Preview のビルドだけ | [組織全体での管理](#組織全体での管理) |
| Windows 365 for Agents バックエンド | 承認されたテナントだけ | [2026 年 6 月のロードマップ](#2026-年-6-月のロードマップ) |
| Windows の LAN のアドレスでの WSLc のポートマッピング | 提案の段階で、実装は未着手 | [MXC とバックエンド](#mxc-とバックエンド) |
| Windows ARM64 と Linux のホストでの MicroVM | 今後の作業 | [MXC とバックエンド](#mxc-とバックエンド) |
| フック、フォアグラウンド、生の入力についての UI のポリシー | スキーマの文書で、今後の変更として挙がっている | [ポリシーと Learning Mode](#ポリシーと-learning-mode) |
| SDK での型付きのキャプチャ診断 | 提案の段階で、実装は未着手 | [ポリシーと Learning Mode](#ポリシーと-learning-mode) |
| SDK v2 のエラーコード | 次のメジャーバージョンの SDK で予定されている | [SDK とパートナー](#sdk-とパートナー) |

## 今後の動きを追う

- **MXC のリリース。** microsoft/mxc の[リリース](https://github.com/microsoft/mxc/releases)と[マイルストーン](https://github.com/microsoft/mxc/milestones)です。使っているバージョンの確かめ方と、新しいリリースの追い方は、[13 リリースと移行](13-releases-and-migration.md#新しいリリースを追う)で説明しています。
- **設計文書。** 新しい設計は、designs のフォルダーに追加されます。上のリンクは v1.3.0 の時点のフォルダーです。新しいものを見るには、GitHub で既定のブランチに切り替えてください。
- **Microsoft Learn。** [MXC のリリース](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/releases)です。Intune の MXC のポリシーの状況は、[MXC の概要](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/#get-started-with-mxc)で確かめます。
- **GitHub と VS Code。** [GitHub Changelog](https://github.blog/changelog/) と [VS Code のリリースノート](https://code.visualstudio.com/updates)です。
- **Windows。** [Windows Developer Blog](https://blogs.windows.com/windowsdeveloper/) です。

## 検証した内容

| 項目 | 値 |
|---|---|
| 日付 | 2026-12-26 |
| 方法 | すべての引用を出典と照らし合わせた。出典は、v1.3.0 のタグの時点のファイル、GitHub のリリースノート、Web のページで、Web のページは 2026-12-26 に読んだ。それぞれの状況は、v0.6.1 から v1.3.0 までのリリースノートと照らし合わせ、UI のポリシーについては v1.3.0 のスキーマとソースとも照らし合わせた |
| 確かめていないこと | Intune の MXC のポリシー（プライベートプレビュー）、AgentGovernance CSP（Insider のビルド）、Windows 365 for Agents バックエンド（承認されたテナント）、パートナーの製品、2026-12-26 より後に公開されたもの |

## まとめ

- MXC は 1 か月先までしか計画しません。そのため、このページの発言は方向性であって、日付ではありません。
- 2026 年 6 月のロードマップにあった 3 つの封じ込めの機能は、どれもリリースに入りました。WSLc は安定版で、MicroVM と Windows 365 for Agents のバックエンドは実験的です。
- 組織全体で MXC を管理する仕組みは、まだプレビューの段階です。Intune の MXC のポリシーはプライベートプレビュー、AgentGovernance CSP は Insider のビルド向けで、Entra と Agent 365 でのエージェントの ID は、日付のないまま発表されています。
- VS Code では、Local ハーネスが 2027 年 2 月に削除されます。
- 設計の状態の行では、出荷されたかどうかは分かりません。リリースノートで確かめてください。

## 次のステップ

- [13 リリースと移行](13-releases-and-migration.md)：各リリースで変わったことと、文書と動作の違い
- [07 企業での管理](07-enterprise-governance.md)：管理者がいま管理できるもの
- [アーキテクチャ 09（実験的なバックエンド）](architecture/09-experimental-backends.md)：v1.3.0 の MicroVM、Hyperlight、Windows Sandbox、Windows 365 for Agents
- [出典](reference/sources.md)：本ガイドが使うすべての出典と、その日付
