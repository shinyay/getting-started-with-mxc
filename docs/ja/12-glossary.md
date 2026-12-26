# 用語集

[English](../en/12-glossary.md) | 日本語

> **レベル：** すべて · **読む時間：** 通して読むと約 25 分。必要な用語だけ引いてください · **対象：** MXC v1.3.0（2026-12-19 リリース）。定義は、2026-12-26 に、タグ `v1.3.0` の MXC のリポジトリ、定義からリンクしたほかの出典、このガイドの各ページと照らし合わせました。

このページでは、MXC とこのガイドの用語を、テーマごとに説明します。各項目では、MXC v1.3.0 での意味を説明し、出典と、詳しく説明しているページにリンクしています。リクエスト、コマンド、API に現れる用語には、そこでの書き方を「表記」として示しています。[用語](reference/terminology.md)のページは、このガイドが各用語に使う英語と日本語の語だけをまとめたものです。

- [MXC とその構成](#mxc-とその構成)：[MXC](#mxc)、[ホストアプリ](#ホストアプリ)、[ワークロード](#ワークロード)、[コンテナー](#コンテナー)、[バックエンド](#バックエンド)、[バックエンドのレジストリ](#バックエンドのレジストリ)、[封じ込め](#封じ込め)、[実行ツール](#実行ツール)、[SDK](#sdk)、[エンジンと FFI 層](#エンジンと-ffi-層)、[V1 API](#v1-api)、[V1.Dev API](#v1dev-api)
- [リクエストと契約](#リクエストと契約)：[リクエスト（MXC のリクエスト JSON）](#リクエストmxc-のリクエスト-json)、[契約と `version`](#契約と-version)、[安定版の契約（`1.0.0`）](#安定版の契約100)、[開発用の契約（`1.1.0-alpha`）](#開発用の契約110-alpha)、[`0.9.0-alpha`](#090-alpha)、[封じ込めのインテントとバックエンド名](#封じ込めのインテントとバックエンド名)、[バックエンドのセクション](#バックエンドのセクション)、[スキーマ](#スキーマ)、[実験的な機能のオプトイン](#実験的な機能のオプトイン)、[中間表現](#中間表現)
- [ポリシーとその構成](#ポリシーとその構成)：[ポリシー](#ポリシー)、[既定で拒否](#既定で拒否)、[ファイルシステムのポリシー](#ファイルシステムのポリシー)、[`enumeratePaths`](#enumeratepaths)、[作業ディレクトリ](#作業ディレクトリ)、[環境変数](#環境変数)、[ネットワークのポリシー](#ネットワークのポリシー)、[ホストのループバック](#ホストのループバック)、[実行時のネットワークプロキシ](#実行時のネットワークプロキシ)、[UI のポリシー](#ui-のポリシー)、[Windows のケーパビリティ](#windows-のケーパビリティ)、[最小権限](#最小権限)
- [ワークロードの実行](#ワークロードの実行)：[作成して実行（ワンショット）](#作成して実行ワンショット)、[ライフサイクル](#ライフサイクル)、[ライフサイクルのフェーズ](#ライフサイクルのフェーズ)、[コンテナー ID](#コンテナー-id)、[セッション（WSLc）](#セッションwslc)、[永続コンテナーと一時コンテナー](#永続コンテナーと一時コンテナー)、[キャプチャした出力](#キャプチャした出力)、[ストリーミング出力](#ストリーミング出力)、[PTY（疑似端末）](#pty疑似端末)、[継承した stdio](#継承した-stdio)、[stdout と stderr の統合パイプ](#stdout-と-stderr-の統合パイプ)、[タイムアウト](#タイムアウト)、[プローブ](#プローブ)、[ドライラン](#ドライラン)、[階層（`tier`）](#階層tier)
- [バックエンドと OS の機能](#バックエンドと-os-の機能)：[ProcessContainer](#processcontainer)、[BaseContainer](#basecontainer)、[PSEC](#psec)、[AppContainer](#appcontainer)、[IsolationSession](#isolationsession)、[エージェントのアカウント（IsolationSession）](#エージェントのアカウントisolationsession)、[WSLc](#wslc)、[WSLC SDK（`wslcsdk.dll`）](#wslc-sdkwslcsdkdll)、[WSLc の組み込みプロキシとゲートウェイ](#wslc-の組み込みプロキシとゲートウェイ)、[`host.wslc.internal`](#hostwslcinternal)、[Bubblewrap](#bubblewrap)、[ユーザー名前空間](#ユーザー名前空間)、[seccomp](#seccomp)、[slirp4netns](#slirp4netns)、[LXC](#lxc)、[Seatbelt](#seatbelt)、[Windows Sandbox](#windows-sandbox)、[MicroVM（NVX）](#microvmnvx)、[Hyperlight](#hyperlight)、[Windows 365 for Agents](#windows-365-for-agents)、[Nanvix](#nanvix)
- [Learning Mode と診断](#learning-mode-と診断)：[Learning Mode](#learning-mode)、[`captureDenials`](#capturedenials)、[拒否して記録、許可して記録](#拒否して記録許可して記録)、[`--audit`](#--audit)、[拒否の記録](#拒否の記録)、[調整済みのリクエスト（`Adjusted_*.json`）](#調整済みのリクエストadjusted_json)、[トレース（ETL）](#トレースetl)、[エラーのエンベロープ](#エラーのエンベロープ)、[エラーコード](#エラーコード)、[終了コード](#終了コード)、[`--debug`](#--debug)、[`--log-file`](#--log-file)、[診断コンソール](#診断コンソール)、[必須の診断イベント](#必須の診断イベント)、[テレメトリの同意](#テレメトリの同意)
- [GitHub Copilot と管理](#github-copilot-と管理)：[ローカルサンドボックス](#ローカルサンドボックス)、[クラウドサンドボックス](#クラウドサンドボックス)、[`/sandbox` コマンド](#sandbox-コマンド)、[managed settings と `sandbox` キー](#managed-settings-と-sandbox-キー)、[`learningMode`（managed settings）](#learningmodemanaged-settings)、[Agent Host（VS Code）](#agent-hostvs-code)、[Microsoft Copilot SDK](#microsoft-copilot-sdk)、[MCP サーバー](#mcp-サーバー)、[Intune の MXC ポリシー](#intune-の-mxc-ポリシー)、[AgentGovernance CSP](#agentgovernance-csp)、[MXC のマシンポリシー（`HKLM\SOFTWARE\Policies\Mxc`）](#mxc-のマシンポリシーhklmsoftwarepoliciesmxc)

## MXC とその構成

### MXC

MXC（Microsoft eXecution Container）は、モデルが生成したコードやプラグイン、ツールのような信頼できないコードを、Windows、Linux、macOS のサンドボックスで実行する仕組みです。OS のプロセスのサンドボックスから完全な VM まで複数の封じ込めバックエンドを用意し、それらを 1 つのポリシーモデルと型付きの SDK の背後にまとめています（[README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L3-L6)）。

詳しく：01 MXC とは（[MXC をひとことで言うと](01-what-is-mxc.md#mxc-をひとことで言うと)、[現在の状況](01-what-is-mxc.md#現在の状況)）

### ホストアプリ

ホストアプリは、MXC を呼び出す側のプログラムです。リクエストを組み立て、ワークロードを起動し、その出力を読み取ります。信頼されるのはホストで、ワークロードは信頼されません。そのため、ポリシーはホストの側で書きます。

詳しく：[02 基本概念](02-core-concepts.md#ホストとワークロード)、[08 セキュリティモデル](08-security-model.md#誰を信頼するか)

### ワークロード

ワークロードは、コンテナーの中で動くコマンドやプログラムです（[上流の用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L11)）。MXC はこれを信頼できないものとして扱い、ポリシーで許可したものだけを使わせます。

詳しく：[02 基本概念](02-core-concepts.md#ホストとワークロード)

### コンテナー

MXC のコンテナーは、バックエンドが 1 つのワークロードのために作る隔離された環境です（[上流の用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L9)）。バックエンドによって、プロセスのサンドボックスにも、OS のセッションにも、VM にもなります。Docker のようなイメージ型のコンテナーを指すとは限りません。

詳しく：[01 MXC とは](01-what-is-mxc.md#mxc-でのコンテナーの意味)

### バックエンド

バックエンドは、OS の機能を使って実際にワークロードを封じ込める実装です。ProcessContainer、Bubblewrap、Seatbelt などがあります（[上流の用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L10)）。ポリシーで何を強制できるかは、バックエンドによって変わります。

詳しく：[03 封じ込め方式の選び方](03-choosing-containment.md#バックエンドの一覧)、[バックエンドの対応表](reference/backend-matrix.md)

### バックエンドのレジストリ

バックエンドのレジストリは、エンジンの中にある一覧で、各バックエンドが実験的かどうかと、どの OS でホストのプローブがそのバックエンドを報告できるかを記録しています。テストはこれを使って、どのバックエンドにもプローブでの扱いが決められていることを確かめます。ホストで使えるバックエンドを調べるのは、プローブ自身です（[backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L4-L31)）。実行時にエンジンがレジストリを使うのは、オプトインのない実験的なバックエンドを拒否するときだけです（[experimental.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/experimental.rs#L19-L33)）。

詳しく：[アーキテクチャ 01](architecture/01-overview-and-layers.md#バックエンドのレジストリとバックエンドの選択)

### 封じ込め

**表記：** `containment`

封じ込めは、MXC がワークロードに対して行うことで、ワークロードが触れられる範囲を制限します。リクエストの `containment` フィールドには、封じ込めのインテントか、特定のバックエンドの名前を書きます（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L701-L712)）。

詳しく：[03 封じ込め方式の選び方](03-choosing-containment.md#封じ込めの種類)、[02 基本概念](02-core-concepts.md#封じ込めインテントとバックエンド)

### 実行ツール

**表記：** `wxc-exec`、`lxc-exec`、`mxc-exec-mac`

実行ツールは、MXC のリクエスト JSON のファイルを受け取って実行するコマンドラインのプログラムです。Windows では `wxc-exec`、Linux では `lxc-exec`、macOS では `mxc-exec-mac` を使います。上流の README では、プラットフォームごとの実行用のバイナリとされ、テストのときや、アプリに SDK を組み込めないときに使います（[README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L76-L79)）。

詳しく：[05 MXC の環境の準備](05-setup.md#手順-3実行ツールを入手する)、[アーキテクチャ 01](architecture/01-overview-and-layers.md#実行ツールで見えること)、[L100-01](../../workshops/L100-01-run-with-wxc-exec/README.ja.md#目的)

### SDK

**表記：** `mxc-sdk`、`Microsoft.Mxc.Sdk`、`@microsoft/mxc-sdk`

MXC の SDK は 3 つあります。Rust のクレート `mxc-sdk`、.NET のパッケージ `Microsoft.Mxc.Sdk`、Node のパッケージ `@microsoft/mxc-sdk` です。Node と .NET のパッケージにはネイティブのランタイムが含まれ、Rust のクレートはエンジンと選んだバックエンドをアプリに組み込みます（[README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L61-L79)）。

詳しく：05 MXC の環境の準備（[手順 2：SDK を入れる](05-setup.md#手順-2sdk-を入れる)、[Rust：バックエンドはビルド時の feature で選ぶ](05-setup.md#rustバックエンドはビルド時の-feature-で選ぶ)）、[L100-03](../../workshops/L100-03-sdk-quickstart/README.ja.md#目的)

### エンジンと FFI 層

**表記：** `mxc_engine`、`mxc_ffi`

エンジン（`mxc-sdk` クレートの中の `mxc_engine`）は、リクエストを検査してバックエンドに渡します（[リポジトリの構成](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L26-L30)）。その手前にある C ABI が `mxc_ffi` で、Node と .NET の SDK はこれを使います。`mxc_ffi` はバージョンを厳密に指定した JSON だけを受け付け、実験的な機能のオプトインとドライランは JSON とは別の引数で受け取ります（[lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/src/lib.rs#L26-L35)）。

詳しく：アーキテクチャ 01（[レイヤーとリクエストの流れ](architecture/01-overview-and-layers.md#レイヤーとリクエストの流れ)、[各クライアントがエンジンに届くまで](architecture/01-overview-and-layers.md#各クライアントがエンジンに届くまで)）

### V1 API

**表記：** `V1`

V1 API は、各 SDK の型付き API です。リクエストを安定版の契約 `1.0.0` で書き出すので、JSON を自分で扱う必要はありません（[バージョン管理](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L99-L116)）。

詳しく：[02 基本概念](02-core-concepts.md#契約のバージョン)、[L400-04](../../workshops/L400-04-dev-json-api/README.ja.md#目的)

### V1.Dev API

**表記：** `V1.Dev`

V1.Dev API（Dev JSON API）は、呼び出し側が契約のバージョンを宣言した完全なリクエスト JSON を受け取ります。そのため、`1.0.0` にないフィールドも使えます。実験的なバックエンドには別のオプションが必要で、本番での利用は想定されていません（[API リファレンス](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/README.md?plain=1#L18-L25)）。名前の「Dev」は、開発用の契約を選ぶという意味ではありません（[バージョン管理](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L99-L116)）。

詳しく：[L400-04](../../workshops/L400-04-dev-json-api/README.ja.md#目的)、[アーキテクチャ 02](architecture/02-contracts-and-schemas.md#3-つのバージョンの軸)

## リクエストと契約

### リクエスト（MXC のリクエスト JSON）

リクエストは、何をどのポリシーで実行するかを MXC に伝える JSON の文書です（[上流の用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L18)）。実行ツールはこれをファイルから読み、FFI 層も同じ契約を受け付けます。型付きの SDK では SDK がこれを組み立てます（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L36-L46)）。

詳しく：[02 基本概念](02-core-concepts.md#リクエストポリシー実行の設定ランタイムの設定)、[アーキテクチャ 02](architecture/02-contracts-and-schemas.md#json-から-executionrequest-まで)

### 契約と `version`

**表記：** `version`

契約は、リクエストのフィールドとその意味を固定したものです（[開発者向け用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/glossary.md?plain=1#L14)）。どのリクエストも `version` で契約を 1 つ指定します。表記は完全に一致する必要があり、ほかのバージョンへの代替はありません（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L880-L900)）。

詳しく：[02 基本概念](02-core-concepts.md#契約のバージョン)、[アーキテクチャ 02](architecture/02-contracts-and-schemas.md#厳密に指定する-3-つのバージョン)

### 安定版の契約（`1.0.0`）

**表記：** `1.0.0`

`1.0.0` は最初の安定版の契約で、現在の安定版です（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L886-L896)）。各 SDK の型付きの V1 API は、このバージョンで書き出します。

詳しく：[02 基本概念](02-core-concepts.md#契約のバージョン)、[アーキテクチャ 02](architecture/02-contracts-and-schemas.md#厳密に指定する-3-つのバージョン)

### 開発用の契約（`1.1.0-alpha`）

**表記：** `1.1.0-alpha`

`1.1.0-alpha` は開発用の契約で、変更される可能性があります（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L897)）。Seatbelt の Learning Mode のように、この契約にしかない機能もあります。こうした機能は、実行ツールか V1.Dev API で使います（[Seatbelt のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L412-L420)）。

詳しく：[02 基本概念](02-core-concepts.md#契約のバージョン)、[L400-04](../../workshops/L400-04-dev-json-api/README.ja.md#目的)

### `0.9.0-alpha`

**表記：** `0.9.0-alpha`

`0.9.0-alpha` は公開済みの古い契約で、v1.3.0 が受け付ける最も古いバージョンです（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L891-L900)）。`1.0.1` のようにそれ以外の表記は拒否されます。

詳しく：[アーキテクチャ 02](architecture/02-contracts-and-schemas.md#厳密に指定する-3-つのバージョン)

### 封じ込めのインテントとバックエンド名

**表記：** `process`、`vm`

`containment` に `process` のようなインテントを書くと、分離の種類だけを指定し、ホストに合ったバックエンドを MXC に選ばせることになります。`processcontainer` や `bubblewrap` のようなバックエンド名を書くと、そのバックエンドを指定します（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L701-L728)）。インテントの `vm` は開発用の契約 `1.1.0-alpha` にだけあり、Windows では実験的なバックエンドの Windows Sandbox が選ばれます（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L713)）。インテントはリクエストをほかのホストに持っていきやすく、バックエンド名は結果を予測しやすくします。

詳しく：[02 基本概念](02-core-concepts.md#封じ込めインテントとバックエンド)、[アーキテクチャ 01](architecture/01-overview-and-layers.md#バックエンドのレジストリとバックエンドの選択)

### バックエンドのセクション

**表記：** `processContainer`、`wslc`、`seatbelt`、`lxc`、`isolationSession`

バックエンドのセクションは、リクエストの中で 1 つのバックエンド専用の設定を書く部分で、`processContainer` や `wslc` などがあります。受け付けられるのは、選んだ `containment` に合うセクションだけです。ほかのバックエンドのセクションがあるリクエストは拒否されます（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L730-L732)）。Bubblewrap には専用のセクションがないので、Bubblewrap のリクエストにバックエンドのセクションがあると拒否されます（[models.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L71-L85)）。

詳しく：[02 基本概念](02-core-concepts.md#封じ込めインテントとバックエンド)、[アーキテクチャ 03](architecture/03-policy-model.md#ポリシーを構成するもの)

### スキーマ

スキーマは、契約を JSON で記述したものです。上流では、この意味にだけ「スキーマ」を使い、規則そのものは「契約」と呼びます（[開発者向け用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/glossary.md?plain=1#L46)）。エディターやテストで、実行する前にリクエストをスキーマと照合できます。

詳しく：[アーキテクチャ 02](architecture/02-contracts-and-schemas.md#スキーマのファイルとコード生成)

### 実験的な機能のオプトイン

**表記：** `--experimental`

実験的なバックエンド（MicroVM、Hyperlight、Windows Sandbox など）は、呼び出し側がオプトインしたときだけ動きます。たとえば `wxc-exec --experimental` を使います。オプトインがなければ、リクエストは `backend_unavailable` で失敗します。型付きの V1 SDK はオプトインせず、契約のバージョンでも許可にはなりません（[バージョン管理](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L561-L588)）。

詳しく：[02 基本概念](02-core-concepts.md#実験的なバックエンドと許可)、[アーキテクチャ 09](architecture/09-experimental-backends.md#v130-での実験的の意味)、[L400-04](../../workshops/L400-04-dev-json-api/README.ja.md#目的)

### 中間表現

**表記：** `CommonRequestIR`

中間表現（`CommonRequestIR`）は、契約ごとのアダプターがリクエスト JSON から組み立てる、バージョンに依存しない形です。バックエンドはこれを受け取ります（[common_request_ir.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/common_request_ir.rs#L4-L8)）。内部の構造で JSON の形はないため、利用者が書くことはありません。

詳しく：[アーキテクチャ 02](architecture/02-contracts-and-schemas.md#json-から-executionrequest-まで)

## ポリシーとその構成

### ポリシー

ポリシーは、リクエストの中でワークロードが触れてよい範囲を決める部分です。ファイル、ネットワーク、UI などを指定します（[上流の用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L12)）。ポリシーで許可していないものは拒否されます。

詳しく：[01 MXC とは](01-what-is-mxc.md#ポリシーで制御できること)、[アーキテクチャ 03](architecture/03-policy-model.md#ポリシーを構成するもの)

### 既定で拒否

既定で拒否とは、ポリシーで許可しない限り、ワークロードに何のアクセスも与えないという原則です（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L5-L7)）。作ったばかりのポリシーで最初は失敗しやすいのも、Learning Mode があるのも、この原則のためです。

詳しく：[01 MXC とは](01-what-is-mxc.md#既定で拒否)、[02 基本概念](02-core-concepts.md#既定で拒否とバックエンドが用意するもの)

### ファイルシステムのポリシー

**表記：** `readonlyPaths`、`readwritePaths`、`deniedPaths`

ファイルシステムのポリシーには、ワークロードが読み取れるパス（`readonlyPaths`）、読み書きできるパス（`readwritePaths`）、まったく触れられないパス（`deniedPaths`）を並べます（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L543-L551)）。ProcessContainer では、これらに完全修飾の Windows パスを書く必要があり、相対パスはドライランでも拒否されます（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L579-L585)）。

詳しく：[アーキテクチャ 03](architecture/03-policy-model.md#ファイルシステム)、[L200-01](../../workshops/L200-01-filesystem-policy/README.ja.md#目的)

### `enumeratePaths`

**表記：** `enumeratePaths`

`processContainer.filesystem.enumeratePaths` を使うと、ワークロードはフォルダーの中身を一覧できますが、ファイルの内容は読めません（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L569-L573)）。ProcessContainer 専用で、PSEC 1.1 が必要です。`leastPrivilege` とは同時に使えません。

詳しく：[アーキテクチャ 03](architecture/03-policy-model.md#列挙だけのアクセス)、[09 ポリシーのレシピ集](09-policy-cookbook.md#中身を読ませずにフォルダーの一覧を見せる)

### 作業ディレクトリ

**表記：** `cwd`

作業ディレクトリ（`process.cwd`）は、ワークロードが起動するときのフォルダーです（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L468-L474)）。それだけではアクセスの許可になりません。たとえば Bubblewrap では、ベースラインにもポリシーのパスにも含まれない `cwd` を指定すると、実行が失敗します（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L362-L363)）。また、ポリシーのパスは、このフォルダーを基準には解決されません（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L579-L585)）。

詳しく：[アーキテクチャ 03](architecture/03-policy-model.md#封じ込めに影響するプロセスの設定)、[アーキテクチャ 04](architecture/04-processcontainer.md#環境作業ディレクトリ出力)

### 環境変数

**表記：** `env`、`inheritDefaultEnv`

`process.env` でワークロードの環境変数を指定し、`inheritDefaultEnv` で既定の環境変数も渡すかどうかを決めます（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L506-L512)）。環境変数には秘密情報が入ることがあるので、コマンドに必要なものだけを渡します。

詳しく：[09 ポリシーのレシピ集](09-policy-cookbook.md#コマンドに必要な変数だけを渡す)、[08 セキュリティモデル](08-security-model.md#環境変数)

### ネットワークのポリシー

**表記：** `egress`、`ingress`

ネットワークのポリシーは、外向き（`egress`）と内向き（`ingress`）の通信を制御します。どちらも、ホストのループバックも、既定では拒否されます（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L156-L160)）。強制のしかたはバックエンドごとに違うので、使うバックエンドで何ができるかを確認してください。

詳しく：[アーキテクチャ 03](architecture/03-policy-model.md#ネットワーク)、[08 セキュリティモデル](08-security-model.md#見た目より広いネットワークのアクセス)、[L200-02](../../workshops/L200-02-network-policy/README.ja.md#目的)

### ホストのループバック

**表記：** `hostLoopback`

ホストのループバックは、ワークロードからホスト自身のループバックアドレスにあるサービス（ローカルのサーバーなど）へのアクセスです（[上流の用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L22)）。`network.ingress.hostLoopback` という独立した設定で、既定では拒否されます（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L156-L160)）。

詳しく：[09 ポリシーのレシピ集](09-policy-cookbook.md#ホストのサーバーに接続する)、[アーキテクチャ 06](architecture/06-wslc.md#ホストのループバックポートマッピング独自のプロキシ)

### 実行時のネットワークプロキシ

**表記：** `runtimeConfig.networkProxy`

`runtimeConfig.networkProxy` は、呼び出し側が動かす HTTP または HTTPS のプロキシをワークロードに使わせる設定です。これにより、呼び出し側が通信を確認したり絞り込んだりできます。WSLc 以外では、プロキシの URL にループバックのアドレスを使い、外向きの通信の既定を拒否にする必要があり、外向きのルールは書けません。宛先の絞り込みはプロキシが受け持ちます（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L100-L110)）。プロキシの設定だけで、ソケットを直接開くプログラムが止まるとは限らず、止まるかどうかはバックエンドによります。

詳しく：[アーキテクチャ 03](architecture/03-policy-model.md#呼び出し側が管理するプロキシ)、[09 ポリシーのレシピ集](09-policy-cookbook.md#すべての通信を自分のプロキシに通す)、[L400-03](../../workshops/L400-03-credential-proxy/README.ja.md#目的)

### UI のポリシー

**表記：** `ui.disable`、`clipboard`、`injection`

UI のポリシー（`ui`）は、ワークロードがデスクトップを使えるかを制御します。`disable`、クリップボードへのアクセス（`none`、`read`、`write`、`all`）、入力の挿入を指定します。強制するのは ProcessContainer と Seatbelt で、IsolationSession と WSLc は `ui` のセクションを拒否します（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L670-L695)）。

詳しく：[アーキテクチャ 03](architecture/03-policy-model.md#ui)、[L200-03](../../workshops/L200-03-ui-policy/README.ja.md#目的)

### Windows のケーパビリティ

**表記：** `capabilities`、`internetClient`、`privateNetworkClientServer`

ケーパビリティは、封じ込めたプロセスに特定の資源へのアクセスを開く Windows の許可で、`internetClient` や `privateNetworkClientServer` などがあります。ProcessContainer は、この 2 つを `egress` と `ingress` の既定値から決めます（[ネットワーク](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L37-L48)）。それ以外は `processContainer.capabilities` で追加します。

詳しく：[04 比較](04-comparison.md#mxc-と-appcontainer)、[アーキテクチャ 04](architecture/04-processcontainer.md#ネットワーク)

### 最小権限

**表記：** `leastPrivilege`

最小権限とは、ワークロードに必要なものだけを許可するという考え方で、MXC のポリシーはこの考え方で書きます。`processContainer.leastPrivilege` というキーは別物で、ネイティブの PSEC では `true` が拒否されます。PSEC に LPAC トークンのオプションがないためです。

詳しく：[アーキテクチャ 11](architecture/11-learning-mode-internals.md#ネイティブのキャプチャに必要なもの)、[L300-01](../../workshops/L300-01-learning-mode/README.ja.md#目的)

## ワークロードの実行

### 作成して実行（ワンショット）

作成して実行は、1 回の呼び出しでコンテナーを作り、ワークロードを実行し、終了したらコンテナーを片付ける使い方です（[上流の用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L13)）。MXC の最も簡単な使い方です。

詳しく：[02 基本概念](02-core-concepts.md#ライフサイクルワンショットと状態を持つもの)、[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#ワンショットとライフサイクル)、[L200-04](../../workshops/L200-04-ways-to-run/README.ja.md#目的)

### ライフサイクル

ライフサイクルは、コンテナーを状態を持って使う方法です。コンテナーを一度作り、別々の呼び出しで複数のコマンドを実行します（[上流の用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L14)）。MXC は呼び出しの間に状態を持たず、コンテナー ID は呼び出し側が保持します（[ライフサイクルの設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L59-L63)）。

詳しく：[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#ライフサイクルに対応するバックエンド)、[バックエンドの対応表](reference/backend-matrix.md)

### ライフサイクルのフェーズ

**表記：** `provision`、`start`、`exec`、`stop`、`deprovision`

ライフサイクルには 5 つのフェーズがあります。`provision`（プロビジョニング）でコンテナーを作り、`start` で起動し、`exec` でコマンドを実行し、`stop` で停止し、`deprovision`（プロビジョニング解除）で削除します（[コンテナーのライフサイクル](https://github.com/microsoft/mxc/blob/v1.3.0/docs/container-lifecycle.md?plain=1#L57-L65)）。実行ツールでは、フェーズを `--operation` で指定します（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L48-L57)）。

詳しく：[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#実行ツールがフェーズを受け取る方法)、[L200-04](../../workshops/L200-04-ways-to-run/README.ja.md#目的)

### コンテナー ID

**表記：** `ContainerId`、`sandboxId`、`--container-id`

コンテナー ID は、`provision` が返す中身を解釈しない値です（[上流の用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L17)）。保存しておき、後のフェーズにそのまま渡します。中身を解析したり、自分で組み立てたりしてはいけません（[コンテナーのライフサイクル](https://github.com/microsoft/mxc/blob/v1.3.0/docs/container-lifecycle.md?plain=1#L67-L69)）。

詳しく：[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#id-は呼び出し側が持つ)

### セッション（WSLc）

**表記：** `sessionId`、`--session-id`、`provision-session`、`deprovision-session`

WSLc のセッションは、コンテナーを収める WSL のユーティリティ VM です。`provision-session` と `deprovision-session` というセッション用のフェーズがあり、`wslc` でだけ使えます（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L776-L790)）。実行ツールでは、セッションを `--session-id` で指定します。

詳しく：[アーキテクチャ 06](architecture/06-wslc.md#ライフサイクルデーモンがコンテナーを動かし続ける)、[アーキテクチャ 02](architecture/02-contracts-and-schemas.md#ルーティングのフィールドは実行ツールが入れる)

### 永続コンテナーと一時コンテナー

永続コンテナーは、プロビジョニングを解除するまで呼び出しをまたいで残ります。一時コンテナーは 1 回の実行の間だけ存在します（[上流の用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L15)）。どちらも、ホストを再起動した後まで残るとは保証されていません。

詳しく：[09 ポリシーのレシピ集](09-policy-cookbook.md#コマンドの間でコンテナーを残す)、[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#ワンショットとライフサイクル)

### キャプチャした出力

キャプチャした出力とは、MXC がワークロードの stdout と stderr を集め、終了時にまとめて返す方式です（[上流の用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L19)）。最も簡単ですが、終わるまで何も見えません。

詳しく：[02 基本概念](02-core-concepts.md#入出力)、[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#入出力)

### ストリーミング出力

ストリーミング出力は、ワークロードの実行中に出力を呼び出し側へ渡す方式です（[上流の用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L20)）。長いコマンドや、出力に応じてホストが動く必要があるときに使います。

詳しく：[02 基本概念](02-core-concepts.md#入出力)、[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#入出力)

### PTY（疑似端末）

PTY（疑似端末）を使うと、ワークロードは対話型の端末で動いているように振る舞えます（[上流の用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L21)）。どのバックエンドで使えるかは、SDK や、ワンショットかライフサイクルかによって異なります（[Node の API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L21-L26)）。

詳しく：[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#入出力)

### 継承した stdio

**表記：** `stdio: 'inherit'`

継承した stdio では、ワークロードが新しいパイプではなく、ホストのプロセス自身の stdin、stdout、stderr（コンソールなど）を使います。ProcessContainer、Bubblewrap、Seatbelt で使えます（[Node の API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L27-L31)）。

詳しく：[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#入出力)

### stdout と stderr の統合パイプ

**表記：** `MergedPipes`

統合パイプでは、stdout と stderr を 1 本のパイプに流し、stdout として読みます。パイプへの書き込みの順序は保たれますが、ワークロードの中でのバッファリングは MXC では取り除けません（[.NET の API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L36-L38)）。対応しているのは ProcessContainer だけで、Rust と .NET の SDK から使います。ほかのバックエンドは拒否します（[OS バージョンの対応](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L18-L33)）。

詳しく：[02 基本概念](02-core-concepts.md#入出力)、[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#入出力)

### タイムアウト

**表記：** `timeout`

`process.timeout` は実行の制限時間で、単位はミリ秒です。`0` の意味はバックエンドによって変わります（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L498-L504)）。止まったコマンドがいつまでも動き続けないように設定します。

詳しく：[09 ポリシーのレシピ集](09-policy-cookbook.md#長く動きすぎるコマンドを止める)、[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#タイムアウトと終了)

### プローブ

**表記：** `--probe`

プローブは、実行する前にホストで何ができるかを調べる操作です。`wxc-exec --probe` は、プロセスを起動せずに ProcessContainer の対応状況を JSON で報告します。リクエストを渡した場合は、ホストがそれを強制できなければ終了コード 1 で終わります（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L170-L171)）。

詳しく：[02 基本概念](02-core-concepts.md#実行する前の確認)、[05 MXC の環境の準備](05-setup.md#実行ツールに聞く)、[L200-05](../../workshops/L200-05-pre-run-checks/README.ja.md#目的)

### ドライラン

**表記：** `--dry-run`

ドライランは、リクエストを解析して検証し、実行せずに終わる操作です（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L68-L70)）。契約やパスの誤りは早く見つかりますが、実行して初めて起きる問題は見つかりません。

詳しく：[02 基本概念](02-core-concepts.md#実行する前の確認)、[L200-05](../../workshops/L200-05-pre-run-checks/README.ja.md#目的)

### 階層（`tier`）

**表記：** `tier`、`base-container`

階層は、ランタイムが報告する Windows の ProcessContainer の種類で、`wxc-exec --probe` の出力などに現れます。現在のネイティブ実行が報告するのは `base-container` だけです。互換性のため、古い AppContainer の値も読み取れます（[Node の型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L381-L392)）。

詳しく：[05 MXC の環境の準備](05-setup.md#実行ツールに聞く)

## バックエンドと OS の機能

### ProcessContainer

**表記：** `processcontainer`、`processContainer`

ProcessContainer は Windows のプロセス用バックエンドです。ネイティブの PSEC API を使い、ワークロードを BaseContainer の中で実行します。PSEC が使えないとき、またはリクエストを強制できないときは、コンテナーを作る前に拒否します（[ネットワーク](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L281-L286)）。`containment` の値は `processcontainer`、バックエンドのセクションは `processContainer` です（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L720)、[models.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L75)）。

詳しく：アーキテクチャ 04（[PSEC の契約](architecture/04-processcontainer.md#psec-の契約)、[フォールバックはない](architecture/04-processcontainer.md#フォールバックはない)）、[L100-01](../../workshops/L100-01-run-with-wxc-exec/README.ja.md#目的)

### BaseContainer

BaseContainer は、PSEC が ProcessContainer のワークロードのために作る Windows のコンテナーです（[ファイルシステム](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L5)）。AppContainer と関係はありますが、同じものではありません。ネットワークのポリシーは今も AppContainer のケーパビリティに対応付けられますが（[ネットワーク](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L37-L48)）、v1.3.0 には AppContainer へのフォールバックはありません（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L720)）。

詳しく：[アーキテクチャ 04](architecture/04-processcontainer.md#psec-の契約)、[04 比較](04-comparison.md#mxc-と-appcontainer)

### PSEC

**表記：** `CreateProcessSecurityEnvironment`

PSEC は、プロセスのセキュリティ環境を作る Windows の API（`CreateProcessSecurityEnvironment`）です。ProcessContainer は、これを子プロセスに結び付けます（[バージョン管理](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L820-L830)）。使えるポリシーの機能は、Windows のビルドが持つ PSEC のバージョンで決まります。

詳しく：アーキテクチャ 04（[PSEC の契約](architecture/04-processcontainer.md#psec-の契約)、[OS のバージョンと実行時のプローブ](architecture/04-processcontainer.md#os-のバージョンと実行時のプローブ)）

### AppContainer

**表記：** `appcontainer`

AppContainer は、アプリ向けの Windows の分離機能です（[Microsoft Learn](https://learn.microsoft.com/en-us/windows/win32/secauthz/appcontainer-isolation)）。ProcessContainer は AppContainer と関係はありますが、同じものではありません。ネットワークのポリシーは今も AppContainer のケーパビリティに対応付けられますが（[ネットワーク](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L37-L48)）、v1.3.0 には AppContainer へのフォールバックはありません（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L720)）。`appcontainer` は 0.9 の契約では `processcontainer` の別名でしたが、1.0.0 の契約では受け付けられません（[ポリシー 0.9.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/0.9.0/policy.md?plain=1#L125-L129)、[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L123-L131)）。

詳しく：[04 比較](04-comparison.md#mxc-と-appcontainer)

### IsolationSession

**表記：** `isolation_session`、`isolationSession`

IsolationSession は、ワークロードを新しい Windows のエージェントのアカウントとして専用の OS セッションで動かす Windows のバックエンドです。そのため、ワークロードの操作が呼び出し側のユーザーの状態に影響しません（[設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L7-L12)）。ホストで使えるかどうかは、プローブの出力で分かります（[利用条件](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L41-L44)）。`containment` の値は `isolation_session`、バックエンドのセクションは `isolationSession` です（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L726)、[models.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L80)）。

詳しく：アーキテクチャ 05（[分離セッションとは](architecture/05-isolationsession.md#分離セッションとは)、[使える条件](architecture/05-isolationsession.md#使える条件)）、[L300-02](../../workshops/L300-02-isolation-session/README.ja.md#目的)

### エージェントのアカウント（IsolationSession）

エージェントのアカウントは、分離セッションのために OS が作る Windows のユーザーアカウントです。名前は OS が付けるもので、呼び出し側が中身を解釈することは想定されていません（[設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L59-L62)）。作成して実行する方式では実行のたびに新しいアカウントが作られますが、ライフサイクルでは、セッションとそのアカウントが、削除するまで複数の実行で使われます（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L726)）。ワークロードは、あなたではなくこのアカウントとして動きます。

詳しく：[アーキテクチャ 05](architecture/05-isolationsession.md#分離セッションとは)

### WSLc

**表記：** `wslc`

WSLc は、WSL のコンテナー SDK を通じて Windows 上で Linux のコンテナーを動かすバックエンドです。実験的な機能のオプトインが要らない安定したバックエンドですが、WSL 3.0.5 以降と WSLC SDK が必要で、Rust でビルドするときは `wslc` の Cargo の機能も必要です（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L7-L19)）。

詳しく：[アーキテクチャ 06](architecture/06-wslc.md#必要なもの)、[L300-03](../../workshops/L300-03-wslc/README.ja.md#目的)

### WSLC SDK（`wslcsdk.dll`）

**表記：** `wslcsdk.dll`

WSLC SDK は、MXC が WSL とやり取りするためのクライアントライブラリ `wslcsdk.dll` です。MXC とは別に用意し、実行するプログラムと同じフォルダーに置く必要があります（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L18)）。

詳しく：[アーキテクチャ 06](architecture/06-wslc.md#必要なもの)、[05 MXC の環境の準備](05-setup.md#手順-3実行ツールを入手する)

### WSLc の組み込みプロキシとゲートウェイ

**表記：** `mxc-wslc-gateway`

WSLc のポリシーで外向きの通信を絞り込むと、MXC はプロキシと DNS サーバーを動かすゲートウェイのコンテナーを追加します。ワークロードは外への経路がない内部ネットワークにだけ参加し、プロキシ用の環境変数はゲートウェイを指します（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L547-L562)）。

詳しく：アーキテクチャ 06（[組み込みプロキシ](architecture/06-wslc.md#組み込みプロキシ)、[ネットワーク](architecture/06-wslc.md#ネットワーク)）

### `host.wslc.internal`

**表記：** `host.wslc.internal`

`host.wslc.internal` は、ホストのループバックを許可したときに、WSLc のワークロードが Windows の `127.0.0.1` にある TCP サービスへ接続するための名前です。外向きのルールはここには適用されません（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L606-L611)）。

詳しく：[アーキテクチャ 06](architecture/06-wslc.md#ホストのループバックポートマッピング独自のプロキシ)

### Bubblewrap

**表記：** `bubblewrap`、`bwrap`

Bubblewrap は Linux の既定のバックエンドです。`bwrap` と Linux のユーザー名前空間を使うので、root 権限もコンテナーのランタイムも要りません（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L5-L10)）。

詳しく：[アーキテクチャ 07](architecture/07-linux-backends.md#bubblewrap)、[L300-04](../../workshops/L300-04-linux-backends/README.ja.md#目的)

### ユーザー名前空間

ユーザー名前空間は、プロセスに専用のユーザー ID とグループ ID を与える Linux カーネルの機能で、特権のないユーザーでもサンドボックスを作れるようにします。Bubblewrap はこれに依存します（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L728)）。ディストリビューションによっては制限されていて、Bubblewrap が失敗するよくある原因になります。

詳しく：[アーキテクチャ 07](architecture/07-linux-backends.md#bubblewrap)、[10 トラブルシューティング](10-troubleshooting.md#詳しい情報を得る)

### seccomp

seccomp は、システムコールを絞り込む Linux カーネルの機能です。Bubblewrap は常に seccomp のフィルターを適用し、一覧にないソケットの種類や io_uring を使えなくします。フィルターを設定できなければ、起動は中止されます（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L287-L293)）。

詳しく：[アーキテクチャ 07](architecture/07-linux-backends.md#seccomp-とケーパビリティ)

### slirp4netns

**表記：** `slirp4netns`

slirp4netns は、Bubblewrap がサンドボックス専用のネットワーク名前空間をネットワークにつなぐために使う Linux のツールです。Bubblewrap は、ネットワークを使う専用名前空間のモードで、名前空間の中の iptables のルールと組み合わせてこれを必要とします（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L65-L71)）。分離モードではこれを使わず、`--unshare-net` だけになります（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L837-L843)）。

詳しく：[アーキテクチャ 07](architecture/07-linux-backends.md#ネットワークモードの中身)、[05 MXC の環境の準備](05-setup.md#手順-3実行ツールを入手する)

### LXC

**表記：** `lxc`

LXC は、ワークロードを LXC のシステムコンテナーで動かす Linux のバックエンドです。LXC 5.0 以降と root 権限が必要です。ただし、特権なしの LXC を設定したホストで、`network` セクションのないリクエストを動かす場合は root が要りません（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L37-L45)）。

詳しく：アーキテクチャ 07（[LXC](architecture/07-linux-backends.md#lxc)、[特権なしのコンテナー](architecture/07-linux-backends.md#特権なしのコンテナー)）

### Seatbelt

**表記：** `seatbelt`、`profileOverride`

Seatbelt は macOS のバックエンドで、`mxc-exec-mac` で動かします。macOS 15 以降が必要で、生成したサンドボックスのプロファイルを `sandbox_init()` で適用します（[Seatbelt のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L12-L23)）。`profileOverride` を使うと、生成したプロファイルを TinyScheme で書いたものに置き換えます。このとき、`filesystem`、`network`、`ui` のポリシーはプロファイルの生成に使われません。ただし、MXC はプロセスの後片付けのための 2 つのルールを末尾に追加します（[Seatbelt のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L367)）。

詳しく：アーキテクチャ 08（[概要](architecture/08-macos-backend.md#概要)、[生成されるプロファイル](architecture/08-macos-backend.md#生成されるプロファイル)、[`profileOverride`](architecture/08-macos-backend.md#profileoverride)）

### Windows Sandbox

**表記：** `windows_sandbox`、`windowsSandbox`

Windows Sandbox は実験的なバックエンドで、`--experimental` が必要です。作成して実行のたびに新しい使い捨ての VM を使い、ライフサイクルではホスト上の切り離されたデーモンを経由します（[Windows Sandbox のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L7-L18)）。`containment` の値は `windows_sandbox`、バックエンドのセクションは `windowsSandbox` です（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L721)、[models.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L77)）。

詳しく：[アーキテクチャ 09](architecture/09-experimental-backends.md#windows-sandbox)、[L400-07](../../workshops/L400-07-windows-sandbox/README.ja.md#目的)

### MicroVM（NVX）

**表記：** `microvm`

MicroVM は実験的なバックエンドで、署名済みの NVX エージェントバンドルを使い、Linux のゲストでコマンドを実行します。v1.3.0 では Windows x64 でだけ使えます（[NVX のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L5-L12)）。

詳しく：[アーキテクチャ 09](architecture/09-experimental-backends.md#microvmnvx)、[L400-08](../../workshops/L400-08-microvm-hyperlight/README.ja.md#目的)

### Hyperlight

**表記：** `hyperlight`

Hyperlight は実験的なバックエンドで、Linux の KVM または Windows の WHP の上で、Hyperlight のマイクロ VM に Unikraft のゲストを起動します（[Hyperlight のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L5-L8)）。どの OS でも実験的な扱いです（[backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L63-L67)）。

詳しく：[アーキテクチャ 09](architecture/09-experimental-backends.md#hyperlight)、[L400-08](../../workshops/L400-08-microvm-hyperlight/README.ja.md#目的)

### Windows 365 for Agents

**表記：** `w365_agents`、`w365Agents`

Windows 365 for Agents は実験的なバックエンドで（[backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L88-L94)）、ワークロードをクラウド PC で動かします。承認されたテナントでしか使えず、対応しているのはライフサイクルだけで、作成して実行には対応していません（[W365 のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L5-L16)）。`containment` の値は `w365_agents`、バックエンドのセクションは `w365Agents` です（[W365 のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L327)、[models.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L82)）。

詳しく：[アーキテクチャ 09](architecture/09-experimental-backends.md#windows-365-for-agents)

### Nanvix

Nanvix は、以前の `microvm` バックエンドで使われていたランタイムです。v1.3.0 では使えず、`microvm` は代わりに署名付きの NVX ランタイムを使います（[Nanvix のページ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nanvix/nanvix.md?plain=1#L3-L8)）。

詳しく：[アーキテクチャ 09](architecture/09-experimental-backends.md#nanvix)

## Learning Mode と診断

### Learning Mode

Learning Mode は、ワークロードが試みたアクセスを記録し、何を許可するか判断できるようにする機能です。拒否して記録するモードはポリシーを保ったまま、拒否したアクセスだけを記録します。許可して記録するモードは、すべてのアクセスを許可して記録します（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L22-L42)）。Windows の ProcessContainer と macOS の Seatbelt で使えます（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L16-L18)）。v1.3.0 の Linux のバックエンドにはありません。

詳しく：[02 基本概念](02-core-concepts.md#learning-mode)、[アーキテクチャ 11](architecture/11-learning-mode-internals.md#learning-mode-があるところ)、[L300-01](../../workshops/L300-01-learning-mode/README.ja.md#目的)

### `captureDenials`

**表記：** `captureDenials`、`captureDenials.mode`

`captureDenials` は、Learning Mode を有効にするリクエストの設定です。`mode` は `block`（既定値。拒否して記録）か `allow`（許可して記録）です（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L172-L176)）。Seatbelt では `1.1.0-alpha` が必要なので、型付きの V1 の設定では有効にできません（[Seatbelt のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L412-L420)）。

詳しく：[アーキテクチャ 11](architecture/11-learning-mode-internals.md#2-つのケーパビリティと-2-つのモード)、[L300-01](../../workshops/L300-01-learning-mode/README.ja.md#目的)

### 拒否して記録、許可して記録

**表記：** `learningModeLogging`、`permissiveLearningMode`

拒否して記録（`learningModeLogging`）は、アクセスを拒否したまま、失敗したチェックをすべて記録します。許可して記録（`permissiveLearningMode`）は、すべてのアクセスを許可して記録するため、その実行の間は既定で拒否が働きません（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L44-L56)）。信頼できないコードでは、許可して記録を使わないでください。

詳しく：[アーキテクチャ 11](architecture/11-learning-mode-internals.md#2-つのケーパビリティと-2-つのモード)

### `--audit`

**表記：** `--audit`、`--audit-verbose`

`wxc-exec --audit` は ProcessContainer 用の開発者向けオプションで、ワークロードを許可して記録で動かし、その後でポリシーを提案します。サンドボックスの保護を外すうえ、`captureDenials` とは同時に使えません（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L100-L104)）。自分のコードにだけ使ってください。

詳しく：[アーキテクチャ 11](architecture/11-learning-mode-internals.md#wxc-exec---audit)、[L300-01](../../workshops/L300-01-learning-mode/README.ja.md#5-wxc-exec-にポリシーを提案させる)

### 拒否の記録

**表記：** `denials.json`

拒否の記録は、Learning Mode が書き出すファイルです。`denials.<run-id>.json` には拒否されたリソースとアクセスの種類が並び（[出力形式](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L178-L184)）、隣の `.verbose.json` には秘密の値を伏せた詳細が残ります（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L402-L407)）。`--audit` では、それぞれ `denials.json` と `denials.verbose.json` という名前になります。

詳しく：アーキテクチャ 11（[出力ファイル](architecture/11-learning-mode-internals.md#出力ファイル)、[`wxc-exec --audit`](architecture/11-learning-mode-internals.md#wxc-exec---audit)）

### 調整済みのリクエスト（`Adjusted_*.json`）

**表記：** `Adjusted_*.json`

`--audit` で実行した後、`wxc-exec` は `Adjusted_<ファイル名>` を書き出します。これは、記録された読み取りと書き込みを許可として追加したリクエストのコピーです。`wxc-exec` を実行したフォルダーの中など、一部のパスは追加されないので、使う前に内容を確認してください。

詳しく：[アーキテクチャ 11](architecture/11-learning-mode-internals.md#adjusted_json-の作り方)、[L300-01](../../workshops/L300-01-learning-mode/README.ja.md#5-wxc-exec-にポリシーを提案させる)

### トレース（ETL）

**表記：** `retainEtl`、`etlPath`

Windows では、Learning Mode はまず ETW のトレース（`.etl`）を記録し、それを解析して拒否の記録を作ります。トレースは解析の後に削除されますが、`captureDenials.retainEtl` を `true` にすると残せます（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L586-L592)）。

詳しく：[アーキテクチャ 11](architecture/11-learning-mode-internals.md#etl-とその削除)

### エラーのエンベロープ

**表記：** `error`

エラーのエンベロープは、MXC が失敗を伝える JSON の形です。`error` オブジェクトに、決まった値の `code` とメッセージ、省略できるフィールドが入ります（[mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L326-L334)）。プログラムでは、メッセージの文字列ではなく `code` で分岐します。

詳しく：[アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#エラーのエンベロープ)

### エラーコード

**表記：** `malformed_request`、`policy_validation`、`backend_unavailable`、`backend_error`

エラーコードは、エラーのエンベロープの `code` の値で、`malformed_request`、`policy_validation`、`backend_unavailable`、`backend_error` など 12 個の決まった名前のどれかです（[mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L17-L49)）。コードを見れば、障害の種類が分かります。呼び出し側の誤りなら 1 で終了し、ホストの問題（`backend_unavailable`）か実行時の問題（`backend_error`）なら -1 で終了します（[mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L53-L61)）。

詳しく：[10 トラブルシューティング](10-troubleshooting.md#エラーコード)、[L200-05](../../workshops/L200-05-pre-run-checks/README.ja.md#目的)

### 終了コード

実行ツールの終了コードは、ワークロードが動いた場合はその終了コードです。一方で、MXC のエラーも終了コードに対応しており、呼び出し側の誤りは `1`、`backend_unavailable` と `backend_error` は `-1` になります（[mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L52-L60)）。ワークロードが同じ値で終了することもあるので、エラーの出力も確認してください。

詳しく：[L200-05](../../workshops/L200-05-pre-run-checks/README.ja.md#目的)、[10 トラブルシューティング](10-troubleshooting.md#エラーコード)

### `--debug`

**表記：** `--debug`

`--debug` を付けると、実行ツールは MXC の診断出力を表示します（[README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L109-L119)）。本ガイドで実行したときは、解析、選んだバックエンドのランナー、サンドボックスの仕様など、実行の各段階が表示されました（[アーキテクチャ 01](architecture/01-overview-and-layers.md#実行ツールで見えること)）。リクエストがどこで止まったかを調べるときに使います。

詳しく：[アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#デバッグ出力)、[アーキテクチャ 01](architecture/01-overview-and-layers.md#実行ツールで見えること)

### `--log-file`

**表記：** `--log-file`

`--log-file <パス>` は、診断情報と構造化された監査レコードをファイルに書き出します。診断コンソールは要りません（[診断](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L35-L41)）。出力の値は伏せられますが、パスやポリシーの形は分かるので、機密情報として扱ってください（[診断](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L325-L329)）。

詳しく：[アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#--log-file)、[10 トラブルシューティング](10-troubleshooting.md#詳しい情報を得る)

### 診断コンソール

**表記：** `MXC_DIAG_CONSOLE`、`mxc-diagnostic-console.exe`

診断コンソール（`mxc-diagnostic-console.exe`）は、MXC の診断出力をその場で表示します。`MXC_DIAG_CONSOLE=1` を設定するとこの出力が有効になり、拒否して記録の Learning Mode も加わります。パイプには `MXC_DIAG_PIPE_TOKEN` も必要です（[診断](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L35-L41)）。

詳しく：[アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#mxc_diag_console-と診断コンソール)

### 必須の診断イベント

必須の診断イベントは、MXC が安全性と最新の状態を保つために送る 4 つのテレメトリのイベントです。同意の設定でも MXC の設定でも止められません（[テレメトリ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L13-L22)）。送るのはサポート対象の Windows のビルドだけで、デバッグビルドは送りません（[テレメトリ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L34)）。`0.9.0-alpha`、`1.0.0`、`1.1.0-alpha` のリクエストは、この 4 つだけを送ります（[テレメトリ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L36)）。

詳しく：[アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#windows-の必須イベント)、[02 基本概念](02-core-concepts.md#診断とテレメトリ)

### テレメトリの同意

**表記：** `--telemetry-consent`、`AllowTelemetry`

テレメトリの同意が対象とするのは任意のテレメトリだけです。任意のテレメトリは、契約の出所が示されていない内部のリクエストに適用され、`0.9.0-alpha`、`1.0.0`、`1.1.0-alpha` を使うリクエストには適用されません（[同意の設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry-consent-design.md?plain=1#L12-L15)）。`wxc-exec --telemetry-consent` とマシンのポリシー `AllowTelemetry` は、この任意のテレメトリに作用します（[テレメトリ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L40-L44)）。

詳しく：アーキテクチャ 12（[任意のテレメトリと同意](architecture/12-diagnostics-and-telemetry.md#任意のテレメトリと同意)、[上流の文書の食い違い](architecture/12-diagnostics-and-telemetry.md#上流の文書の食い違い)）

## GitHub Copilot と管理

### ローカルサンドボックス

ローカルサンドボックスは、エージェントのコマンドを自分のマシン上のサンドボックスで実行する GitHub Copilot の機能です（[GitHub Docs](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#local-sandboxing)）。MXC が基盤で、Copilot CLI、Copilot app、Agent Host を使う VS Code のセッションで一般提供されています（[GitHub Changelog](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/)）。

詳しく：06 GitHub Copilot と MXC（[Copilot が MXC を使う場所](06-github-copilot-and-mxc.md#copilot-が-mxc-を使う場所)、[Copilot が MXC を使う仕組み](06-github-copilot-and-mxc.md#copilot-が-mxc-を使う仕組み)）、[L100-02](../../workshops/L100-02-copilot-local-sandbox/README.ja.md#目的)

### クラウドサンドボックス

クラウドサンドボックスは、Copilot のエージェントを自分のマシンではなくリモートの環境で動かします（[GitHub Docs](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-sandboxes#cloud-sandboxes-and-local-sandboxing)）。これは MXC ではありません。MXC が使われているのはローカルサンドボックスだけです。

詳しく：[04 比較](04-comparison.md#copilot-のクラウドサンドボックスとローカルサンドボックス)

### `/sandbox` コマンド

**表記：** `/sandbox`、`--sandbox`

`/sandbox` は、Copilot の中からローカルサンドボックスを操作するコマンドです。Copilot CLI では、`/sandbox enable` で有効にすると、以降のセッションでも有効なままになります（[GitHub Docs](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#enabling-local-sandboxing)）。1 つのセッションだけで有効にするには、`/sandbox enable session` か、起動時のオプション `--sandbox` を使います（`copilot help sandbox`、Copilot CLI 1.0.129）。CLI の `/sandbox policy` は、有効なパス、ネットワークの設定、ケーパビリティを表示します（[ローカルサンドボックスを使う](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing#sandbox-commands)）。Copilot app では、`/sandbox on` か `/sandbox off` で、現在のセッションだけを切り替えます（[GitHub Docs](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#enabling-local-sandboxing)）。VS Code には、現在のセッション用の独自の操作があります（[VS Code のドキュメント](https://code.visualstudio.com/docs/agents/run/agent-sandboxing#_control-sandboxing-for-the-current-session)）。

詳しく：[06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md#copilot-が-mxc-を使う仕組み)、[L100-02](../../workshops/L100-02-copilot-local-sandbox/README.ja.md#目的)

### managed settings と `sandbox` キー

**表記：** `sandbox`

managed settings は、企業が Copilot の設定をまとめて管理する仕組みです。`sandbox` キーは、Copilot CLI、VS Code の Agent Host のセッション、Copilot app に対して、ローカルサンドボックスの最低限の制限を強制します（[GitHub Docs](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox)）。Copilot CLI 1.0.93、VS Code 1.141.0、Copilot app 1.1.26 以降が必要です。

詳しく：[06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md#組織の-managed-settings)、[07 企業での管理](07-enterprise-governance.md#github-copilot-の-managed-settings)、[L400-05](../../workshops/L400-05-copilot-managed-settings/README.ja.md#目的)

### `learningMode`（managed settings）

**表記：** `sandbox.learningMode`

`sandbox` キーの `learningMode` は、`deny`（既定値）か `allow` です（[GitHub Docs](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxlearningmode)）。それぞれ MXC の拒否して記録と許可して記録に対応します。`allow` は Windows のネイティブなデバイス管理からしか設定できず、この設定は Windows 専用です。このガイドでは試していません。

詳しく：[06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md#再試行バイパスlearning-mode)

### Agent Host（VS Code）

VS Code のドキュメントは、Agent Host を「エージェントのハーネスを実行し、そのセッションを管理する専用のプロセス」と説明しています。ワークスペースのある別のマシンで動かすこともできます（[VS Code のドキュメント](https://code.visualstudio.com/docs/agents/concepts/agent-host)）。ローカルサンドボックスは、Agent Host を使う VS Code のセッションで一般提供されています（[GitHub Changelog](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/)）。

詳しく：[06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md#copilot-が-mxc-を使う場所)

### Microsoft Copilot SDK

**表記：** `permissions.sandbox`、`SandboxConfig`

Microsoft Copilot SDK（旧 GitHub Copilot SDK）を使うと、Copilot を基盤に自分のエージェントを作れます。その `permissions.sandbox` オプションは実験的で、Copilot SDK 2.0.16 では `SandboxConfig` に `@experimental` が付いています（[rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L50961-L50962)）。

詳しく：[06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md#自分のエージェント)

### MCP サーバー

MCP サーバーは、Model Context Protocol で AI アプリにツールを提供するサーバーです。Copilot のローカルサンドボックスは、既定でローカルの MCP サーバーも対象にしますが、リモートの MCP サーバーはサンドボックスに入れません。MXC を使えば、ローカルの MCP サーバーを自分のポリシーで動かすこともできます。

詳しく：[06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md#copilot-が-mxc-を使う仕組み)、[L400-02](../../workshops/L400-02-mcp-server-sandbox/README.ja.md#目的)

### Intune の MXC ポリシー

Microsoft Learn には、Intune で MXC を管理する方法が書かれています。これはプライベートプレビューで、対応はエージェントやシナリオによって異なります（[Microsoft Learn](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/#get-started-with-mxc)）。

詳しく：[07 企業での管理](07-enterprise-governance.md#intune-の-mxc-のポリシー)

### AgentGovernance CSP

AgentGovernance CSP は Windows のデバイス管理のインターフェイスです。Microsoft Learn は、この CSP について「開発中で、Windows Insider Preview のビルドにだけ適用される設定がいくつか含まれている」としています（[Microsoft Learn](https://learn.microsoft.com/en-us/windows/client-management/mdm/agentgovernance-csp)）。そのページは MXC に触れておらず、このガイドでも MXC とは結び付けていません。

詳しく：[07 企業での管理](07-enterprise-governance.md#agentgovernance-csp)

### MXC のマシンポリシー（`HKLM\SOFTWARE\Policies\Mxc`）

**表記：** `WslcAllowedImageRegistries`、`AllowTelemetry`

MXC は、マシン全体の設定を `HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Mxc` から読みます。このキーに書き込めるのは管理者だけです（[registry_policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/registry_policy.rs#L8-L11)）。文書化されている値は 2 つで、WSLc がイメージを取得してよいレジストリの許可リスト `WslcAllowedImageRegistries`（[許可リストのポリシー](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-registry-allowlist-policy.md?plain=1#L9-L15)）と、任意のテレメトリだけを制限する `AllowTelemetry`（[テレメトリ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L44)）です。

詳しく：[07 企業での管理](07-enterprise-governance.md#mxc-のマシン全体のポリシー)

## 次のステップ

- [用語](reference/terminology.md)：各用語の英語と日本語の対応
- [02 基本概念](02-core-concepts.md)：主な用語のつながり
- [11 よくある質問](11-faq.md)：MXC とこのガイドについての質問への短い答え
- [チートシート](reference/cheat-sheet.md)：各項目に出てくるオプション、リクエストのフィールド、SDK の呼び出し
