# 出典

[English](../../en/reference/sources.md) | 日本語

このガイドは、2026-12-19 にリリースされた **MXC v1.3.0** を対象にしています。ガイドに書く事実には、ここに挙げた出典か、その中のより具体的な箇所へのリンクを付けます。

- [microsoft/mxc](https://github.com/microsoft/mxc) へのリンクは、タグ [`v1.3.0`](https://github.com/microsoft/mxc/tree/v1.3.0)（コミット `6ed7dd96129b1acce9abcf612a353e5ef93cf20c`、2026-12-18）に固定しています。`main` などのブランチを指すリンクや、このタグに存在しないファイル・行を指すリンクがあると、CI の文書チェックが失敗します。一部のページ（主に [13 リリースと移行](../13-releases-and-migration.md)）は、それより前のリリースの内容を示すために、そのリリースのタグのファイルにもリンクしています。そうしたリンクについては、CI はリリースのタグを指していることだけを確かめます。
- 外部のページは 2026-12-21 から 2026-12-26 にかけて確認しました。各ページの日付は、ページに表示された公開日か更新日です。GitHub Docs などのページには日付が表示されないので、「—」にしています。
- 文書の記述と、私たちが確認した実際の動作が違う場合は、両方を書き、それぞれの出どころを示します。
- 出典に書かれた計画や今後の作業は、記載の日付の時点での記述です。実現が約束されたものではありません。

## microsoft/mxc（v1.3.0）

### リリース

| 出典 | 内容 |
|---|---|
| [Release v1.3.0](https://github.com/microsoft/mxc/releases/tag/v1.3.0)（2026-12-19） | v1.3.0 の変更点と既知の制限 |
| [All releases](https://github.com/microsoft/mxc/releases) | v0.6.1（2026-06-02）から v1.3.0 まで。一般提供（GA）となった v1.0.0（2026-10-07）を含む |
| [`README.md`](https://github.com/microsoft/mxc/blob/v1.3.0/README.md) | MXC の概要、プラットフォームごとのバックエンド、SDK のパッケージ、診断、テレメトリ、ソースからのビルド |

### 概念、要求、ポリシー

| 出典 | 内容 |
|---|---|
| [`docs/glossary.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md) | 利用者向けの用語集 |
| [`docs/examples.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/examples.md) | リクエストの例 |
| [`docs/troubleshooting.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/troubleshooting.md) | よくある失敗と対処 |
| [`docs/schema.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md) | リクエストの JSON、契約のバージョン、作成して実行するリクエストとライフサイクルのリクエスト、実行ツールでの指定方法 |
| [`schemas/stable/mxc-config.schema.1.0.0.json`](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/stable/mxc-config.schema.1.0.0.json) | 安定版の契約 `1.0.0`（JSON Schema） |
| [`schemas/dev/mxc-config.schema.1.1.0-alpha.json`](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/dev/mxc-config.schema.1.1.0-alpha.json) | 開発用の契約 `1.1.0-alpha`（JSON Schema） |
| [`schemas/schema-version.json`](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/schema-version.json) | 対応する契約の範囲と、SDK のメジャーバージョンごとの対象となる安定版の契約 |
| [`docs/containment-policy/README.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/README.md) | 契約ごとのポリシー文書の索引 |
| [`docs/containment-policy/1.0.0/policy.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md) | 安定版の契約のポリシーの意味 |
| [`docs/containment-policy/dev/policy.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/dev/policy.md) | 開発用の契約のポリシーの意味 |
| [`docs/containment-policy/0.9.0/policy.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/0.9.0/policy.md) | 対応する最も古い契約のポリシーの意味 |

### バックエンド

| 出典 | 内容 |
|---|---|
| [`docs/backends/process-container/os-version-support.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md) | ProcessContainer と IsolationSession に必要な Windows の最小ビルド |
| [`docs/backends/process-container/filesystem.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md) | ProcessContainer でのファイルシステムの制限 |
| [`docs/backends/process-container/networking.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md) | ProcessContainer でのネットワークの制限 |
| [`docs/backends/process-container/UIPolicy_Schema.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md) | ProcessContainer の UI ポリシー |
| [`docs/backends/process-container/process-termination.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/process-termination.md) | ProcessContainer のワークロードの終わり方 |
| [`docs/backends/isolation-session/availability.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md) | IsolationSession が使える条件 |
| [`docs/backends/wslc/wsl-container-getting-started.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md) | WSLc の準備、イメージ、ネットワーク、組み込みプロキシ |
| [`docs/backends/wslc/wslc-state-aware.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md) | WSLc のライフサイクル操作 |
| [`docs/backends/wslc/wslc-registry-allowlist-policy.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-registry-allowlist-policy.md) | イメージを取得してよいレジストリのポリシー |
| [`docs/backends/bwrap/bubblewrap-backend.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md) | Bubblewrap バックエンド（Linux） |
| [`docs/backends/lxc/lxc-backend.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md) | LXC バックエンド（Linux） |
| [`docs/backends/seatbelt/seatbelt-backend.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md) | Seatbelt バックエンド（macOS） |
| [`docs/backends/nvx/nvx.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md) | MicroVM（NVX）バックエンド（実験的） |
| [`docs/backends/windows-sandbox/windows-sandbox.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md) | Windows Sandbox バックエンド（実験的） |
| [`docs/backends/windows-sandbox/windows-sandbox-reference.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md) | Windows Sandbox のリファレンス |
| [`docs/backends/hyperlight/hyperlight-backend.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md) | Hyperlight バックエンド（実験的） |
| [`docs/backends/w365agents/w365agents-backend.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md) | Windows 365 for Agents バックエンド（実験的） |
| [`docs/backends/nanvix/nanvix.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nanvix/nanvix.md) | Nanvix（文書のスタブ） |

### ライフサイクル、Learning Mode、テレメトリ

| 出典 | 内容 |
|---|---|
| [`docs/container-lifecycle.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/container-lifecycle.md) | provision、start、exec、stop、deprovision |
| [`docs/learning-mode.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md) | 拒否して記録（deny and record）、許可して記録（allow and record）、`--audit` |
| [`docs/telemetry.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md) | 必須の診断イベントと管理者による制御 |

### SDK とサンプル

| 出典 | 内容 |
|---|---|
| [`docs/api-reference/README.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/README.md) | V1 API リファレンスの索引 |
| [`docs/api-reference/dotnet/v1/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs/api-reference/dotnet/v1) | .NET の V1 と V1.Dev の API（`api.md`、`types.md`、`dev.md`） |
| [`docs/api-reference/node/v1/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs/api-reference/node/v1) | Node の V1 と V1.Dev の API |
| [`docs/api-reference/rust/v1/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs/api-reference/rust/v1) | Rust の V1 と V1.Dev の API |
| [`sdk/dotnet/README.md`](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/README.md) | .NET SDK のガイド |
| [`sdk/node/README.md`](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/README.md) | Node SDK のガイド |
| [`src/mxc-sdk/README.md`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/README.md) | Rust SDK のガイド |
| [`samples/README.md`](https://github.com/microsoft/mxc/blob/v1.3.0/samples/README.md) | .NET、Node、Rust の公式サンプル 10 本 |

### アーキテクチャと開発

| 出典 | 内容 |
|---|---|
| [`docs/development/README.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/README.md) | コントリビューター向け文書の索引 |
| [`docs/development/glossary.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/glossary.md) | コントリビューター向けの用語集 |
| [`docs/development/architecture/repository-architecture.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md) | crate、実行ツール、SDK の構成と、リクエストがそれらを通る流れ |
| [`docs/development/architecture/container-lifecycle.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md) | ライフサイクルの内部、実行ツールのプロトコル、ID |
| [`docs/development/architecture/versioning.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md) | 契約と SDK のバージョン管理 |
| [`docs/development/architecture/telemetry.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md) | テレメトリの設計 |
| [`docs/development/architecture/telemetry-consent-design.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry-consent-design.md) | テレメトリの同意の設計 |
| [`docs/development/architecture/backends/isolation-session/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs/development/architecture/backends/isolation-session) | IsolationSession のワンショット実行とライフサイクルの内部 |
| [`docs/development/architecture/designs/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs/development/architecture/designs) | 設計提案 1462、1591、1615、1634、1763、1821、1874、1900 |
| [`docs/development/plans/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs/development/plans) | 計画：NVX、Nanvix、バックエンド対応の probe API、SDK V2 のエラーコード、Bubblewrap |
| [`docs/development/guides/diagnostics.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md) | 診断出力と `--debug` |
| [`docs/development/guides/process-container-adding-os-features.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/process-container-adding-os-features.md) | ProcessContainer に OS の機能を加える方法と、フォールバックを禁じる規則 |
| [`docs/development/build-and-test/`](https://github.com/microsoft/mxc/tree/v1.3.0/docs/development/build-and-test) | ビルド、テスト、ファジング、CI での検証 |
| [`docs/development/guides/authoring-a-new-feature.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/authoring-a-new-feature.md) | 新しい機能を提案からリリースまで進める手順。設計のレビュー、PR の順序、テスト |
| [`docs/repository-management.md`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/repository-management.md) | メンテナーがリリースとマイルストーンをどう計画するかと、バックログの Issue の意味 |
| [`CONTRIBUTING.md`](https://github.com/microsoft/mxc/blob/v1.3.0/CONTRIBUTING.md) | コントリビューター向けのビルドとテストのコマンド |
| [`SECURITY.md`](https://github.com/microsoft/mxc/blob/v1.3.0/SECURITY.md) | セキュリティの脆弱性の報告のしかた。公開の Issue ではなく、[https://aka.ms/SECURITY.md](https://aka.ms/SECURITY.md) の説明に従う |

### ソースコード

アーキテクチャの文書は、説明している動作を実装したコードの行にリンクしています。そのコードは次のフォルダーにあります。

| 出典 | 内容 |
|---|---|
| [`src/Cargo.toml`](https://github.com/microsoft/mxc/blob/v1.3.0/src/Cargo.toml) | Rust のワークスペースとそのメンバー |
| [`src/mxc-sdk/`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk) | Rust SDK の crate。リクエストの解析と契約（`src/core/mxc_common`、`src/core/mxc_contract`）、エンジン（`src/core/mxc_engine`）、バックエンド（`src/backends/`） |
| [`src/ffi/mxc_ffi/`](https://github.com/microsoft/mxc/tree/v1.3.0/src/ffi/mxc_ffi) | Node と .NET の SDK が読み込む C ABI |
| [`src/tools/`](https://github.com/microsoft/mxc/tree/v1.3.0/src/tools) | 実行ツールの `wxc-exec`、`lxc-exec`、`mxc-exec-mac` と、WSLc のゲートウェイやスキーマの生成ツールなどの補助ツール |
| [`sdk/node/src/`](https://github.com/microsoft/mxc/tree/v1.3.0/sdk/node/src) | Node SDK |
| [`sdk/dotnet/Microsoft.Mxc.Sdk/`](https://github.com/microsoft/mxc/tree/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk) | .NET SDK |
| [`tests/scripts/`](https://github.com/microsoft/mxc/tree/v1.3.0/tests/scripts) | ローカルでビルドしたあと、実際のホストでバックエンドをテストするスクリプト |
| [`.github/workflows/`](https://github.com/microsoft/mxc/tree/v1.3.0/.github/workflows) | GitHub Actions のワークフロー。定期実行の検証を含む |
| [`.azure-pipelines/`](https://github.com/microsoft/mxc/tree/v1.3.0/.azure-pipelines) | Azure Pipelines の定義。毎日のファジングのビルドを含む |

## パッケージ

| パッケージ | レジストリ |
|---|---|
| Rust `mxc-sdk` | [crates.io](https://crates.io/crates/mxc-sdk) |
| .NET `Microsoft.Mxc.Sdk` | [NuGet](https://www.nuget.org/packages/Microsoft.Mxc.Sdk) |
| .NET `Microsoft.Mxc.Sdk.Nvx.Runtime`（MicroVM のランタイム。任意） | [NuGet](https://www.nuget.org/packages/Microsoft.Mxc.Sdk.Nvx.Runtime) |
| Node `@microsoft/mxc-sdk` | [npm](https://www.npmjs.com/package/@microsoft/mxc-sdk) |
| Node `@microsoft/mxc-sdk-nvx-runtime-win32-x64`（MicroVM のランタイム。任意） | [npm](https://www.npmjs.com/package/@microsoft/mxc-sdk-nvx-runtime-win32-x64) |

## Microsoft Learn

| ページ | 日付 |
|---|---|
| [Microsoft Execution Containers overview](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/) | 2026-12-02 |
| [Architecture and containment models](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture) | 2026-10-27 |
| [Containment options and platform support](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support) | 2026-10-27 |
| [Author and validate an MXC policy](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy) | 2026-10-27 |
| [MXC policy examples](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/examples) | 2026-10-27 |
| [Create and refine MXC policies with Learning Mode](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/learning-mode) | 2026-10-27 |
| [Quickstart: Run a workload with the MXC SDK](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/quickstart) | 2026-10-27 |
| [MXC releases](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/releases) | 2026-10-27 |
| [Microsoft Execution Containers for IT administrators](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/microsoft-execution-containers) | 2026-11-17 |
| [Agent governance](https://learn.microsoft.com/en-us/windows/security/application-security/agent-governance) | 2026-11-17 |
| [AgentGovernance CSP](https://learn.microsoft.com/en-us/windows/client-management/mdm/agentgovernance-csp)（Windows Insider Preview） | 2026-12-07 |
| [Windows 365 support for MXC](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs) | 2026-10-28 |
| [How does Microsoft Intune support Agent 365?](https://learn.microsoft.com/en-us/microsoft-agent-365/guidance/intune-agent-365) | 2026-10-23 |
| [Windows Sandbox](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/) | 2026-03-29 |
| [Use and configure Windows Sandbox](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-configure-using-wsb-file) | 2026-03-29 |
| [Hyper-V virtualization in Windows Server and Windows](https://learn.microsoft.com/en-us/windows-server/virtualization/hyper-v/overview) | 2025-08-05 |
| [AppContainer isolation](https://learn.microsoft.com/en-us/windows/win32/secauthz/appcontainer-isolation) | 2025-07-08 |
| [SetErrorMode function](https://learn.microsoft.com/en-us/windows/win32/api/errhandlingapi/nf-errhandlingapi-seterrormode) | 2024-06-17 |
| [SendInput function](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendinput) | 2018-12-05 |
| [PostMessageW function](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-postmessagew) | 2023-03-21 |
| [RAWINPUTDEVICE structure](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-rawinputdevice) | 2018-12-05 |
| [JOBOBJECT_BASIC_UI_RESTRICTIONS structure](https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-jobobject_basic_ui_restrictions) | 2018-12-05 |

これらのページには日本語版もあります（アドレスの `en-us` を `ja-jp` に置き換えます）。このガイドでは、内容を確認した英語版を出典にしています。

## 発表

| 出典 | 日付 |
|---|---|
| Windows Developer Blog：[Windows platform security for AI agents](https://blogs.windows.com/windowsdeveloper/2026/06/02/windows-platform-security-for-ai-agents/)（MXC のプレビュー） | 2026-06-02 |
| Windows Developer Blog：[Microsoft Execution Containers: Policy-driven containment for AI agents](https://blogs.windows.com/windowsdeveloper/2026/10/07/microsoft-execution-containers-policy-driven-containment-for-ai-agents/)（一般提供） | 2026-10-07 |
| Windows Developer Blog：[Enterprise Deployment of Governed Agents on Windows](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/) | 2026-11-17 |
| Windows Command Line Blog：[Bringing local models and sandboxed tools to Windows and GitHub Copilot](https://commandline.microsoft.com/local-models-sandboxed-tools-github-windows/) | 2026-10-07 |
| Microsoft Mechanics：[Microsoft Execution Containers: Security and Controls](https://techcommunity.microsoft.com/blog/microsoftmechanicsblog/microsoft-execution-containers--security-and-controls/4582422) | 2026-12-15 |

## GitHub Copilot と VS Code

| 出典 | 日付 |
|---|---|
| GitHub Docs：[About cloud sandboxes](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-sandboxes) | — |
| GitHub Docs：[About cloud and local sandboxes](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes) | — |
| GitHub Docs：[Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing) | — |
| GitHub Docs：[Configuring local sandbox settings](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/configuring-local-sandbox-settings) | — |
| GitHub Docs：[Understanding local sandboxing](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing) | — |
| GitHub Docs：[Enterprise managed settings: `sandbox`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox) | — |
| GitHub Docs：[Deploying enterprise managed settings](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings) | — |
| GitHub Docs：[Scope and test settings for teams](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/scope-and-test-settings-for-teams) | — |
| GitHub Docs：[Copilot CLI configuration directory reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference) | — |
| GitHub Docs：[Copilot CLI command reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference) | — |
| Copilot CLI 1.0.129：組み込みのヘルプ（`copilot help sandbox` と `copilot help environment`） | — |
| GitHub Changelog：[Cloud and local sandboxes for GitHub Copilot now in public preview](https://blog.github.com/changelog/2026-06-02-cloud-and-local-sandboxes-for-github-copilot-now-in-public-preview/) | 2026-06-02 |
| GitHub Changelog：[Enterprise-managed sandbox in Copilot for JetBrains](https://blog.github.com/changelog/2026-09-08-enterprise-managed-sandbox-in-copilot-for-jetbrains/) | 2026-09-08 |
| GitHub Changelog：[Local sandboxing in the GitHub Copilot app](https://blog.github.com/changelog/2026-09-23-local-sandboxing-in-the-github-copilot-app/) | 2026-09-23 |
| GitHub Changelog：[Local sandboxing for GitHub Copilot now generally available](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/) | 2026-10-07 |
| GitHub Changelog：[Enterprise managed settings enforcement updates](https://blog.github.com/changelog/2026-10-13-enterprise-managed-settings-enforcement-updates/) | 2026-10-13 |
| VS Code：[Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing) | 2026-12-15 |
| VS Code：[Manage AI settings in enterprise environments](https://code.visualstudio.com/docs/enterprise/manage-ai-settings) | 2026-12-15 |
| Microsoft Copilot SDK（旧 GitHub Copilot SDK）：[リリース v2.0.16](https://github.com/microsoft/copilot-sdk/releases/tag/v2.0.16) と、そのタグのソース（たとえば [`nodejs/src/generated/rpc.ts`](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts) の `SandboxConfig`） | 2026-12-18 |
| Copilot CLI が示す、対応している Windows のバージョンへのリンク [https://aka.ms/ghcp-sandbox-os-support](https://aka.ms/ghcp-sandbox-os-support)。2026-12-26 には、Microsoft サポートのページ「September 22, 2026—KB5124010 (OS Builds 26300.9550, 26200.9550, and 26100.9550) Preview」に転送された | 2026-09-22 |

[L400-05](../../../workshops/L400-05-copilot-managed-settings/README.ja.md) にある GitHub Docs からの引用は、2026-12-25 に、[github/docs](https://github.com/github/docs/tree/4810584fb4e8cbac9a162cda0bdcad0b35de0dea) リポジトリのコミット `4810584` にあるこれらのページのソースと照らし合わせました。

## ほかの分離技術とツール

[比較](../04-comparison.md)、[環境の準備](../05-setup.md)、[アーキテクチャ 04](../architecture/04-processcontainer.md)、ラボの [L200-03](../../../workshops/L200-03-ui-policy/README.ja.md) では、次のページも出典にしています。

| 出典 | 日付 |
|---|---|
| Docker Docs：[Docker Engine](https://docs.docker.com/engine/) | — |
| Docker Docs：[Networking overview](https://docs.docker.com/engine/network/) | — |
| Docker Learn：[What is a container?](https://docs.docker.com/learn/content/what-is-a-container/) | — |
| [Development Containers](https://containers.dev/) | — |
| VS Code：[Developing inside a Container](https://code.visualstudio.com/docs/devcontainers/containers) | 2026-12-15 |
| gVisor：[What is gVisor?](https://gvisor.dev/docs/) | — |
| [Firecracker](https://firecracker-microvm.github.io/) | — |
| Node.js：[Modules: TypeScript](https://nodejs.org/docs/latest-v24.x/api/typescript.html) | — |
| Node.js：[v24.24.0 の libuv の `core.c`](https://github.com/nodejs/node/blob/v24.24.0/deps/uv/src/win/core.c#L179-L182)（起動時に設定するエラーモード） | — |
