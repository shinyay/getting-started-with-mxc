# 基本概念

[English](../en/02-core-concepts.md) | 日本語

> **レベル：** L100〜L200 · **読む時間：** 約 25 分 · **対象：** MXC v1.3.0

このページでは、MXC を組み込むときに必ず出会う構成要素を説明します。ホストとワークロード、リクエストとその契約のバージョン、封じ込めとバックエンド、ライフサイクル、入出力、そして何かを起動する前に行う確認です。MXC が初めてなら、先に [MXC とは](01-what-is-mxc.md) を読んでください。

## 4 つの層

Microsoft Learn は、MXC を組み込んだ構成を 4 つの層で説明しています（[MXC のアーキテクチャ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)）。

| 層 | 責任 |
|---|---|
| ホストアプリまたはエージェントのランタイム | タスクを分類し、信頼できるポリシーの既定値を選び、入力を渡し、出力と承認を扱う |
| MXC の SDK とポリシーの契約 | 対応状況を調べ、ワークロードをバージョン付きのリクエストに変換し、サンドボックスを起動し、ライフサイクルの操作と診断を提供する |
| MXC の実行層 | リクエストを検証し、バックエンドを決め、契約をプラットフォームの操作に変換する |
| 封じ込めのバックエンド | 環境を作り、プラットフォームとバックエンドが対応するポリシーの機能を強制する |

<!-- figure:F02 -->
![図 F02：4 つの層：ホストが決め、バックエンドが強制する](../../assets/figures/ja/four-layers.svg)

<details>
<summary>図 F02 の説明</summary>

MXC を組み込んだアプリの 4 つの層を、上から下へ積んだ図。名前の欄の間の下向きの矢印は、リクエストがホストからバックエンドへ下りていくことを示す。列は役割と例。いちばん上のホストのアプリ（エージェントのランタイムも。信頼される側）はポリシーを決める層で、作業を分類し、既定値を選び、入力を渡し、出力と承認を扱う。例は GitHub Copilot やあなたのアプリで、ワークロードに権限を選ばせない。2 段目の SDK とポリシーの契約（契約には版がある）は、ワークロードをリクエストにする層で、対応状況を調べ、版のあるリクエストを作り、サンドボックスを起動する。例は @microsoft/mxc-sdk、Microsoft.Mxc.Sdk、mxc-sdk で、SDK 1.3.0 の型付き V1 API は契約 1.0.0 を使う。3 段目の MXC の実行層（エンジン）は、検証してバックエンドを選び、契約をプラットフォームの操作に変換する。主にアプリのプロセスの中で動き、Rust は直接、Node と .NET は mxc\_ffi 経由で使う。Node は一部の場面で実行ツールを起動する。いちばん下の封じ込めのバックエンド（OS のしくみ）は、環境を作ってポリシーを強制する層で、対応する範囲で強制し、形の正しいリクエストでも断ることがある。例は ProcessContainer、Bubblewrap、Seatbelt などで、強制できる範囲はバックエンドごとに違う。

</details>
<!-- /figure:F02 -->

Rust の SDK は、エンジンをあなたのプロセスの中で動かします。Node と .NET の SDK は、C のライブラリ `mxc_ffi` をプロセスに読み込み、それを通して同じエンジンを呼び出します（[repository-architecture.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L103-L130)）。`wxc-exec.exe` などの実行ツールは、同じエンジンで作られた別のプログラムです。npm のパッケージには実行ツールも入っていて、Node の SDK はいくつかの場面でそれを実行します。たとえば、Windows の `getPlatformSupport()` は `wxc-exec --probe` を実行します（[platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L152-L161)）。

## ホストとワークロード

**ホスト**は、信頼できるあなたのアプリやエージェントのランタイムです。SDK を呼び出し、権限を選び、入力を渡し、結果を扱います（[MXC の概要](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/)）。**ワークロード**は、封じ込めの下で動くコマンド、スクリプト、プロセスです。

ポリシーを決めるのはホストです。ツール、プラグイン、スクリプト、AI が生成したコマンドは、自分に何が必要かを伝えることはできますが、自分の封じ込めのモデルを選んだり、自分のアクセスを広げたりしてはいけません（[MXC のポリシーを作成して検証する](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy)）。AI エージェントでいえば、エージェントがより広いポリシーを提案することはあっても、それを受け入れるかどうかは、信頼できるコードか人が決めるということです。

## リクエスト：ポリシー、実行の設定、ランタイムの設定

リクエストは、3 種類の設定を組み合わせたものです（[MXC のアーキテクチャ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)）。

- **ポリシー**：ファイル、ネットワーク、UI など、ワークロードが何にアクセスしてよいか。
- **実行の設定**：何を、どこで、どの封じ込めで実行するか。コマンド、作業ディレクトリ、環境変数、タイムアウト、バックエンドなど。
- **ランタイムの設定**：ワークロードの実行中に必要な値。ホストがすでに起動したプロキシのアドレスなど。

V1 の SDK は、この 3 つを 1 つの `ContainerRequest` にまとめ、安定版の契約 `1.0.0` への変換も行います。TypeScript で書いたリクエストの例です。

```typescript
import { run, type ContainerRequest } from '@microsoft/mxc-sdk/v1';

const request: ContainerRequest = {
  command: 'cmd.exe /c type C:\\mxc-lab\\input\\hello.txt',
  workingDirectory: 'C:\\mxc-lab\\output',
  timeoutMs: 30_000,
  filesystem: {
    readonlyPaths: ['C:\\mxc-lab\\input'],
    readwritePaths: ['C:\\mxc-lab\\output'],
  },
  network: { egress: { default: 'deny' } },
};

const result = await run(request);
console.log(result.stdout);
```

実行ツールと V1.Dev の JSON API は、代わりに **MXC のリクエスト JSON** を受け取ります。公開されたスキーマに従う、バージョン付きの JSON 文書です（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L36-L46)）。同じリクエストを JSON で書くと、次のようになります。

```json
{
  "version": "1.0.0",
  "containment": "process",
  "process": {
    "commandLine": "cmd.exe /c type C:\\mxc-lab\\input\\hello.txt",
    "cwd": "C:\\mxc-lab\\output",
    "timeout": 30000
  },
  "filesystem": {
    "readonlyPaths": ["C:\\mxc-lab\\input"],
    "readwritePaths": ["C:\\mxc-lab\\output"]
  },
  "network": {
    "egress": { "default": "deny" }
  }
}
```

2 つの形は互換ではありません。たとえば、SDK の `timeoutMs` は JSON では `process.timeout`、SDK の `ui.allowInputInjection` は JSON では `ui.injection` です（[MXC のアーキテクチャ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)）。コードでは SDK の型を使い、JSON を書くときはスキーマに従ってください。

## 契約のバージョン

MXC のリクエスト JSON は、どれも契約の `version` を正確に宣言します。バージョンの範囲や「最新」という指定はなく、バージョンがないときの既定値もありません（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L880-L900)）。

| `version` | v1.3.0 での位置づけ |
|---|---|
| `0.9.0-alpha` | 公開済み。サポートされる最も古い契約 |
| `1.0.0` | 公開済み。現在の安定版の契約。公開済みの契約は変更されない |
| `1.1.0-alpha` | 開発用の契約。実験的な機能を含み、予告なく変わることがある |

出典：[containment-policy/README.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/README.md?plain=1#L7-L16)、[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L6-L10)、[1.0.0 のポリシー](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L3-L9)。

この設計から、いくつかのルールが導かれます。

- **リクエストは閉じたオブジェクトです。** 知らないフィールドは拒否されます。契約のフィールドのほかに使えるのは、エディターでの検証に使う `$schema` と、`_comment` だけです（[1.0.0 のポリシー](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L11-L16)）。
- **正しいリクエストでも、拒否されることがあります。** スキーマの検証が確かめるのは形だけです。そのあと、選ばれたバックエンドが、このホストでポリシーを強制できるかを確かめます（[containment-policy/README.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/README.md?plain=1#L13-L16)）。
- **3 つのバージョンは独立しています。** 契約のバージョン、SDK と製品のリリース、ホストの能力は、別々の問題です（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L107-L153)）。たとえば、SDK のリリース 1.3.0 でも、型付きの V1 API が使うのは契約 `1.0.0` です。
- **型付きの SDK が契約を選びます。** V1 の SDK は内部で `1.0.0` を対象にしているので、`ContainerRequest` でバージョンを指定することはありません（[MXC のポリシーを作成して検証する](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy)）。

## 封じ込め：インテントとバックエンド

`containment` フィールドで、ワークロードをどう隔離するかを選びます。MXC がホストに合わせて解決する**抽象的なインテント**と、特定の仕組みを強制する**具体的なバックエンド**を指定できます。特定のバックエンドが必要な場合を除いて、インテントを使ってください（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L701-L728)）。

| 値 | 種類 | 選ばれるもの | 契約 |
|---|---|---|---|
| `process` | インテント | Windows では ProcessContainer、Linux では Bubblewrap、macOS では Seatbelt | `1.0.0` |
| `processcontainer` | バックエンド | ネイティブの PSEC（BaseContainer）による Windows のプロセスの分離 | `1.0.0` |
| `isolation_session` | バックエンド | 新しく用意した Windows のユーザーアカウントと、その専用のセッション | `1.0.0` |
| `wslc` | バックエンド | WSL のコンテナーの SDK を使う、Windows 上の Linux のコンテナー | `1.0.0` |
| `bubblewrap` | バックエンド | ユーザー名前空間を使う、特権の要らない Linux のサンドボックス | `1.0.0` |
| `lxc` | バックエンド | Linux の LXC のコンテナー。これに解決されるインテントはない | `1.0.0` |
| `seatbelt` | バックエンド | macOS のサンドボックス。macOS 15 以降 | `1.0.0` |
| `vm` | インテント | VM による完全な分離。Windows では Windows Sandbox に解決される | `1.1.0-alpha` |
| `windows_sandbox` | バックエンド | 使い捨ての Windows Sandbox の VM（実験的） | `1.1.0-alpha` |
| `microvm` | インテントとバックエンド | Windows x64 で NVX を使うマイクロ VM（実験的） | `1.1.0-alpha` |
| `hyperlight` | バックエンド | Unikraft を使う Hyperlight のマイクロ VM（実験的） | `1.1.0-alpha` |

`1.0.0` の契約が受け付けるのは、最初の 7 つの値だけです（[1.0.0 のポリシー](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L125-L131)）。`containment` を省略すると、リクエストはホストのネイティブなプロセスのサンドボックスを使います（[1.0.0 のポリシー](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L39)）。型付きの SDK の既定は、`Process` インテントです（[container-lifecycle.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/container-lifecycle.md?plain=1#L39-L43)）。

バックエンド固有の設定は、`processContainer` や `wslc` のように、バックエンドの名前の節に書きます。別のバックエンドの節を含むリクエストは、「Multiple containment backends configured」というエラーで拒否されます（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L730-L732)）。

より強い分離の仕組みを選んでも、すべての制御が保証されるわけではありません。たとえば IsolationSession は、ユーザーとセッションを分けて隔離しますが、ファイルシステムと UI のポリシーを拒否し、ネットワークの制限なしを求めます（[MXC のアーキテクチャ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)）。[封じ込め方式の選び方](03-choosing-containment.md)を見てください。

## 実験的なバックエンドと許可

MicroVM、Hyperlight、Windows Sandbox、W365 for Agents は、実験的なバックエンドとして登録されています（[backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L58-L92)）。使うには、別々の 2 つのものが必要です。

1. 開発用の契約 `1.1.0-alpha` のリクエスト。安定版の契約では、これらのバックエンドを選べないためです。
2. MXC を呼び出すときの明示的な許可。`wxc-exec --experimental`、または V1.Dev の JSON API の実験的なオプションです。型付きの V1 の操作は、実験的なバックエンドを許可しません。許可がなければ、MXC はリクエストを `backend_unavailable` で拒否します（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L561-L588)、[SDK の API リファレンス](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/README.md?plain=1#L18-L25)）。

開発用の契約を選んだだけでは、何も許可されません（[MXC のポリシーを作成して検証する](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy)）。開発用の契約のフィールドと実験的なバックエンドは、開発とテストのためのもので、本番環境で依存するためのものではありません（[SDK の API リファレンス](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/README.md?plain=1#L23-L25)）。

## ライフサイクル：ワンショットと状態を持つもの

MXC には、コンテナーの使い方が 2 つあります（[glossary.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L13-L17)）。

- **作成して実行**（一時的、ワンショット）：コンテナーの準備、ワークロードの実行、後片付けを、1 回の呼び出しで行います。
- **ライフサイクル**（永続化できる）：プロビジョニング、開始、実行、停止、プロビジョニング解除を別々の呼び出しで行い、複数のコマンドで 1 つの環境を共有します。

| フェーズ | 実行できる状態 | 結果 | 出力 |
|---|---|---|---|
| `provision` | プロビジョニング前 | プロビジョニング済み | 不透明なコンテナー ID と、任意のメタデータ |
| `start` | プロビジョニング済み | 実行中 | 任意のメタデータ |
| `exec` | 実行中 | 実行中 | ライブのストリーム、またはキャプチャした出力 |
| `stop` | 実行中 | プロビジョニング済み | 任意のメタデータ |
| `deprovision` | プロビジョニング済み | プロビジョニング前 | 任意のメタデータ |

出典：[container-lifecycle.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/container-lifecycle.md?plain=1#L57-L69)。

```mermaid
stateDiagram-v2
    state "プロビジョニング済み" as Provisioned
    state "実行中" as Running
    [*] --> Provisioned: provision
    Provisioned --> Running: start
    Running --> Running: exec
    Running --> Provisioned: stop
    Provisioned --> [*]: deprovision
```

ライフサイクルについて知っておくこと：

- ワンショットの実行を優先してください。操作ごとに新しい狭いサンドボックスを使えば、残る状態が少なくなり、1 つの広いポリシーを避けられます。ライフサイクルは、インストールしたツールやプロファイルなど、ワークロードが状態に依存する場合にだけ使ってください（[MXC のアーキテクチャ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)）。
- V1 の SDK では、ライフサイクルの操作は IsolationSession と WSLc でだけ使えます（[プラットフォームの対応](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)）。
- `provision` が返すコンテナー ID は保存し、そのまま渡してください。解析したり、自分で組み立てたりしないでください（[container-lifecycle.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/container-lifecycle.md?plain=1#L67-L69)）。ID はログにも残さないでください。たとえば、WSLc のセッション ID を持っている同じユーザーのプロセスは、どれもそのセッションを解放できます（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L870-L873)）。MicroVM のガイドも、コンテナー ID をログとテレメトリに残さないよう求めています（[nvx.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L240)）。
- コンテナーを持つのはバックエンドです。MXC は呼び出しをまたいで状態を持たないので、ID の保存と後片付けはアプリが行います。後のフェーズが失敗した場合も同じです（[設計：コンテナーのライフサイクル](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L59-L63)、[MXC のアーキテクチャ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)）。

## 入出力

ホストが動作中のワークロードとどうやり取りするかは、コンテナーがどれだけの間存在するかとは別に選びます（[MXC のアーキテクチャ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)）。

| 方式 | ホストが得るもの | Node V1 の操作 |
|---|---|---|
| キャプチャ | ワークロードの終了後に、stdout と stderr の全体 | `run` |
| ストリーミング | ワークロードの実行中に、stdin、stdout、stderr のライブのパイプ | `spawn` |
| PTY | 入力、まとめた出力、サイズ変更を扱える対話型の端末 | `spawnWithPty` |
| 継承 | ワークロードが、ホストのプロセスの標準ストリームをそのまま使う | `spawnWithExtendedOptions` と `stdio: 'inherit'` |

出典：[glossary.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L19-L21)、[Node の API リファレンス](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L10-L31)。

すべてのバックエンドが、すべての方式に対応しているわけではありません。たとえば、作成して実行する PTY は IsolationSession、Bubblewrap、LXC、Seatbelt に、既存のコンテナーでの PTY は IsolationSession だけに、継承したストリームは ProcessContainer、Bubblewrap、Seatbelt に対応しています（[Node の API リファレンス](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L21-L31)）。Rust と .NET では、stdout と stderr を 1 本のパイプにまとめることもできます。これは ProcessContainer でだけ使えます（[os-version-support.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L18-L33)）。

## 既定で拒否と、バックエンドが用意するもの

ポリシーで許可していないものはすべて拒否されますが、プロセスの起動に必要な OS のリソースはバックエンドが用意します（[MXC のポリシーを作成して検証する](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy)）。

ワークロードが許可なしで書ける場所は、バックエンドによって違います。

- **ProcessContainer**：ネイティブの PSEC は、`LOCALAPPDATA` をコンテナーのプロファイルの中のパスに置き換えることがあります（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L531-L533)）。2026-12-21 に既定の環境で確かめたところ、`LOCALAPPDATA` と `TEMP` は、実行ごとに新しいフォルダーを指していました。ワークロードはそこにファイルを書いて読み戻せましたが、一覧の表示と削除はできず、フォルダーは実行の後に残りませんでした。
- **Bubblewrap**：サンドボックスには最小限の `/tmp` が用意されます（[bubblewrap-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L242-L262)）。同じ日に確かめたところ、`/tmp` は空の状態で始まり、`/dev/shm` にも書けました。どちらに書いたファイルも、ホストには現れませんでした。
- **Seatbelt**：MXC が生成するプロファイルには、`/dev/null`、`/dev/zero`、`/dev/random`、`/dev/urandom` の 4 つのデバイスの読み書きを許可する、基本の規則が常に入ります（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L165-L182)）。`deniedPaths` の規則はプロファイルの最後に置かれ、これらを含む、それより前のすべての許可より優先されます（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L89-L95)）。`profileOverride` を指定すると、生成されるプロファイルは置き換えられます（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L367)）。設定によっては、書き込めるパスが増えます。たとえば `guiAccess`（UI を有効にする必要があり、契約 `1.1.0-alpha` で非推奨）は、`/private/tmp` と `/private/var/folders` への書き込みも許可します。ただし、そのフォルダー自体やその下を指す読み取り専用の指定と、拒否するパスの指定は、引き続き適用されます（[seatbelt-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L374-L389)）。Mac では確かめていません。

残したい結果は、読み書きを許可したパスに書いてください。

次のプロセスの設定は、初めての人が戸惑いやすいところです。

- **作業ディレクトリを指定しても、アクセスは許可されません。** `cwd` を設定しても、そのフォルダーにはアクセスできません。フォルダーをファイルシステムのリストに加えてください（[MXC のポリシーを作成して検証する](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy)）。`cwd` を省略すると、各バックエンドが使えるディレクトリを選びます。ProcessContainer は、存在する最初の読み書き可能なパス、次に最初の読み取り専用のパス、最後にシステムドライブのルートを使います（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L468-L486)）。
- **環境変数は、決まった表に従います。** 環境を省略するとバックエンドの既定値になり、空のリストを渡すと何も渡されません。ただし、`inheritDefaultEnv` も設定した場合は別です（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L506-L521)）。ProcessContainer では、自分でリストを渡すときに `SYSTEMROOT` と `LOCALAPPDATA` が必要です。IsolationSession では、既定の環境を置き換えられません（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L523-L529)）。
- **タイムアウトの単位はミリ秒です。** `0` が何を意味するかは、バックエンドによって違います（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L498-L504)）。
- **Windows のポリシーのパスは、完全修飾でなければなりません。** ProcessContainer は、`secret.txt` や `C:secret.txt` のような相対パスを、ドライランでも拒否します（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L579-L585)）。

## 実行する前の確認

どの SDK でも、何かを起動する前に、ホストが何に対応しているかを調べられます（[プラットフォームの対応](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)）。

| 知りたいこと | TypeScript | .NET | Rust |
|---|---|---|---|
| そもそもコンテナーを起動できるか | `getPlatformSupport()` | `MxcPlatform.GetPlatformSupport()` | `v1::platform_support()` |
| このホストにはどのバックエンドがあるか | `getAvailableBackends()` | `MxcPlatform.GetAvailableBackends()` | `v1::available_backends()` |
| ProcessContainer はこのリクエストを強制できるか（Windows） | `probe()` | `MxcContainer.Probe()` | `v1::probe()` |

実行ツールにも、似たオプションがあります。Windows では `wxc-exec --probe` と `--dry-run`（[wxc の main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L68-L70)、[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L170-L173)）、Linux では `lxc-exec --available-backends` です（[bubblewrap-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1106-L1112)）。検出は最初の確認であって、証明ではありません。確認してから起動するまでの間にホストが変わることもあるので、起動時のエラーも扱い、許可した操作と拒否した操作の両方をテストしてください（[プラットフォームの対応](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)）。

MXC がリクエストを拒否するときのエラーには、決まった一連のコードのどれかが付くので、コードで分岐できます。よく出るのは、`malformed_request`（形が正しくない）、`policy_validation`（バックエンドがポリシーを守れない）、`backend_unavailable`（依存するものがない、または実験的なバックエンドが許可されていない）、`unsupported_containment`（このビルドがそのバックエンドを知らない）です（[設計：コンテナーのライフサイクル](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L920-L935)）。

## Learning Mode

実際のツールのために既定で拒否のポリシーを書くのは、難しい作業です。ツールが触れるパスを、すべて知っている必要があるからです。Learning Mode は、拒否されたアクセスを見えるようにします（[learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L5-L14)）。

| モード | 何が起きるか | 強制 |
|---|---|---|
| 拒否して記録 | 拒否されたアクセスがすべて記録され、拒否されたままになる | 変わらない。診断に使っても安全 |
| 許可して記録 | すべてのアクセスが記録され、許可される | 弱まる。サンドボックスは既定で拒否しなくなる |

出典：[learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L22-L40)。

`wxc-exec --audit` は、許可して記録のモードを使ってポリシーを提案します。ワークロードに対するサンドボックスのセキュリティをすべて無効にするので、信頼できないコードの実行には決して使わないでください（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L121-L124)）。提案された許可をすべて確認したら、学習の設定を外し、強制した状態で最後のテストを実行してください（[MXC のポリシーを作成して検証する](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy)）。

## 診断とテレメトリ

- 実行ツールは、標準入力、標準出力、標準エラーをワークロードのために使います。MXC 自体の診断の出力を見るには、`--debug` を付けてください（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L109-L116)）。
- 対象の Windows のビルドでは、MXC は必須の診断データを Microsoft に送ります。実行の開始と終了、分類された失敗、プロセスの終了についての 4 つのイベントです。同意は要らず、管理用のポリシーでもブロックされません。ほかのプラットフォームでは、テレメトリは何もしません（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L140-L157)）。公開済みの `1.0.0` のポリシーのガイドには、送信には同意と、それを許可するポリシーが必要だと書かれたままです（[1.0.0 のポリシー](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L45)）。v1.3.0 の動作を説明しているのは README のほうです。

## まとめ

| 概念 | 覚えておくこと |
|---|---|
| ホスト | 信頼できる側。ポリシーを決めるのはホストで、ワークロードではない。 |
| リクエスト | ポリシー、実行の設定、ランタイムの設定。コードでは SDK の型を、実行ツールには MXC のリクエスト JSON を使う。 |
| 契約のバージョン | 正確な文字列。`1.0.0` が安定版で、`1.1.0-alpha` は開発用。 |
| 封じ込め | `process` のようなインテントか、具体的なバックエンド。強制できることはバックエンドごとに違う。 |
| 実験的 | 開発用の契約と明示的な許可が必要。本番用ではない。 |
| ライフサイクル | 既定はワンショット。ライフサイクルの操作は IsolationSession と WSLc で使う。 |
| 入出力 | バックエンドに応じて、キャプチャ、ストリーミング、PTY、継承。 |
| 既定で拒否 | 最小限を許可する。作業ディレクトリの指定は許可ではない。 |
| 確認 | 検出、プローブ、ドライランのあと、許可したことと拒否したことをテストする。 |

## 次のステップ

- [封じ込め方式の選び方](03-choosing-containment.md)
- [MXC とほかの分離技術の比較](04-comparison.md)
- [MXC の環境の準備](05-setup.md)
