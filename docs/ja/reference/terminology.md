# 用語

[English](../../en/reference/terminology.md) | 日本語

このページでは、このガイドで使う用語を英語と日本語で対応させています。英語の用語は、MXC の[利用者向け用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md)と[コントリビューター向け用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/glossary.md)に合わせています。日本語の用語は、自然に読める範囲で Microsoft Learn の日本語版に合わせています。このガイドで別の語を選んだ場合は、補足にそう書いています。

次のものは翻訳しません。

- バックエンドや製品の名前。ProcessContainer、IsolationSession、WSLc、Bubblewrap、LXC、Seatbelt、MicroVM（NVX）、Windows Sandbox、Hyperlight、Windows 365 for Agents、Nanvix、AppContainer、BaseContainer など
- JSON のキーと値、API 名、コマンド、オプション、ファイル名、エラーコード。`containment`、`processcontainer`、`wxc-exec --probe`、`backend_unavailable` など
- Learning Mode。Microsoft Learn の日本語版では「学習モード」と呼んでいます。このガイドでは、有効にするための設定やオプションが英語なので、日英どちらでも英語の名前を使います。

WSLc は、Microsoft Learn と同じ表記にしています（[アーキテクチャ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)）。MXC のリポジトリでは WSLC と WSLc の両方が使われていて、JSON の値は `wslc` です。

## MXC とその構成要素

| 英語 | 日本語 | 補足 |
|---|---|---|
| MXC (Microsoft eXecution Container) | MXC（Microsoft eXecution Container） | プロジェクトの [README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md) では Microsoft eXecution Container と書かれています。Microsoft Learn では、英語版が Microsoft Execution Containers、日本語版が Microsoft実行コンテナーです。 |
| host app | ホストアプリ | MXC の SDK を使い、ポリシーを決めてワークロードを起動するアプリ。Microsoft Learn の日本語版では「ホスト アプリ」と書きます。 |
| workload | ワークロード | コンテナーの中で動くコマンドやプログラム（[用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L11)） |
| container | コンテナー | ワークロードが動く、隔離された環境。バックエンドによって、プロセスの分離、Linux のコンテナー、ユーザーセッション、VM のいずれかになります（[用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L9)）。 |
| backend | バックエンド | コンテナーの技術 1 つを MXC で実装したもの（[用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L10)）。リクエストの `containment` の値で選びます。 |
| containment | 封じ込め | ワークロードが触れられる範囲を制限すること。リクエストでは、`containment` キーでバックエンドを指定します（例：`"processcontainer"`）。Microsoft Learn の日本語版では「コンテインメント」も使われています。 |
| executor | 実行ツール | リクエストを実行するコマンドラインのプログラム。Windows は `wxc-exec`（[Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/Cargo.toml#L9)）、Linux は `lxc-exec`（[Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/Cargo.toml#L9)）、macOS は `mxc-exec-mac`（[Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/mxc_darwin/Cargo.toml#L9)）です。`lxc-exec` は Bubblewrap のリクエストも実行します（[例](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L234)）。 |
| SDK | SDK | .NET の `Microsoft.Mxc.Sdk`、Node の `@microsoft/mxc-sdk`、Rust の `mxc-sdk` |

## リクエスト、契約、ポリシー

| 英語 | 日本語 | 補足 |
|---|---|---|
| MXC request JSON | MXC のリクエスト JSON | 封じ込めのルールと操作を記述する、バージョン付きの JSON（[用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L18)） |
| request | リクエスト | |
| contract | 契約 | リクエストが従う形式。`version` フィールドで指定します。MXC v1.3.0 が受け付けるのは `0.9.0-alpha`、`1.0.0`、`1.1.0-alpha` だけで、ほかの値や指定のないリクエストは拒否します（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L164-L167)）。 |
| stable contract | 安定版の契約 | `1.0.0`。公開済みの契約は変更されません（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L16)）。V1 の SDK はこの契約を対象にしています（[schema-version.json](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/schema-version.json#L8-L10)）。 |
| development contract | 開発用の契約 | `1.1.0-alpha`。実験的な機能を含み、予告なく変わることがあります（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L8-L10)）。 |
| policy | ポリシー | コンテナーが適用するアクセスのルール。`FilesystemPolicy` など（[用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L12)） |
| deny by default | 既定で拒否 | ポリシーで許可していないアクセスを、MXC はブロックします（[learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L5-L7)）。 |
| allow / deny | 許可 / 拒否 | |
| read-only, read-write and denied paths | 読み取り専用、読み書き可能、拒否するパス | `readonlyPaths`、`readwritePaths`、`deniedPaths` |
| capability | ケーパビリティ | `processContainer.capabilities` に書く `internetClient` などの Windows のケーパビリティと、Linux のケーパビリティ。「機能」（feature）と区別するため、カタカナで書きます。 |

## ワークロードの実行

| 英語 | 日本語 | 補足 |
|---|---|---|
| create-and-run (transient, one-shot) | 作成して実行（一時的、ワンショット） | 準備、実行、後片付けを 1 回の呼び出しで行う方式。Node V1 の `run` や `spawn` など（[用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L13)） |
| lifecycle | ライフサイクル | プロビジョニング、開始、実行、停止、プロビジョニング解除を、別々の操作として行う方式（[用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L14)） |
| persistent / transient container | 永続コンテナー / 一時コンテナー | 呼び出しをまたいで残るコンテナー / 実行後に片付けられるコンテナー。どちらも、ホストを再起動した後まで残ることは保証されていません（[用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L15)）。 |
| provision / deprovision | プロビジョニング / プロビジョニング解除 | コンテナーのリソースを割り当てる / 解放する操作（[用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L16)） |
| container ID | コンテナー ID | プロビジョニングで返される ID。そのまま渡し、解析したり自分で組み立てたりしないでください（[用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L17)）。 |
| captured output | キャプチャした出力 | プログラムの終了後にまとめて返される出力。Node V1 の `run` など（[用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L19)） |
| streaming output | ストリーミング出力 | プログラムの実行中に読める出力。Node V1 の `spawn` など（[用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L20)） |
| PTY (pseudoterminal) | PTY（疑似端末） | 入力、まとめた出力、サイズ変更を扱える対話型の端末。Node V1 の `spawnWithPty` など（[用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L21)） |
| combined stdout/stderr pipe | stdout と stderr の統合パイプ | 2 つのストリームを 1 本で運ぶパイプ。ProcessContainer でだけ使えます。.NET の `SpawnStdio.MergedPipes` など（[API リファレンス](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L16)） |
| timeout | タイムアウト | `process.timeout`。単位はミリ秒（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/stable/mxc-config.schema.1.0.0.json#L920-L924)） |
| probe | プローブ | `wxc-exec --probe` は、この Windows がネイティブの ProcessContainer に対応しているかを、ワークロードを起動せずに確かめ、結果を JSON で出力します（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L170)）。 |
| dry run | ドライラン | コンテナーを起動せずに対応状況を確かめること（[サンプル](https://github.com/microsoft/mxc/blob/v1.3.0/samples/README.md?plain=1#L24)） |
| experimental | 実験的 | MXC が実験的と位置づけているバックエンドや機能。Windows の MicroVM や Hyperlight など（[README](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L55-L59)）。実行するときに、`wxc-exec --experimental` のような明示的なオプトインが必要です。 |
| opt in | オプトイン | |

## ネットワーク

| 英語 | 日本語 | 補足 |
|---|---|---|
| egress / ingress | 外向き / 内向き | `network.egress` と `network.ingress`。アウトバウンド / インバウンドとも言います。 |
| host loopback | ホストのループバック | コンテナーとホストの間のループバック通信。ほかのマシンからのアクセスは含みません。`network.ingress.hostLoopback` で設定します（[用語集](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L22)）。 |
| proxy | プロキシ | |
| allowlist | 許可リスト | |
| port mapping | ポートマッピング | |

## Learning Mode と診断

| 英語 | 日本語 | 補足 |
|---|---|---|
| Learning Mode | Learning Mode | ポリシーが拒否したアクセスを、あとで確認できる記録に変えます（[learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L11)）。最小権限のポリシーを作るのに役立ちます。Windows では ProcessContainer、macOS では Seatbelt で使えます（[learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L16-L18)）。 |
| deny and record | 拒否して記録 | 拒否したアクセスを、拒否したまま記録します。`captureDenials` の `mode: "block"` など（[learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L97)） |
| allow and record | 許可して記録 | アクセスを許可して記録します。実行中は既定の拒否が働きません。`wxc-exec --audit` や、`captureDenials` の `mode: "allow"` など（[learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L175)） |
| denial record | 拒否の記録 | たとえば `--audit` は、`denials.json`、`denials.verbose.json`、`trace.etl` と、調整済みのリクエスト `Adjusted_*.json` を書き出します（[learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L110-L112)）。 |
| least privilege | 最小権限 | Microsoft Learn の日本語版では「最小特権」と書きます。 |
| diagnostics | 診断 | |
| telemetry | テレメトリ | |

## セキュリティ

| 英語 | 日本語 | 補足 |
|---|---|---|
| sandbox | サンドボックス | |
| isolation | 分離 | Microsoft Learn の日本語版では「隔離」も使われています（例：隔離環境）。 |
| threat model | 脅威モデル | |
| defense in depth | 多層防御 | |
| attack surface | 攻撃対象領域 | |
| sandbox escape | サンドボックスからの脱出 | |
| prompt injection | プロンプトインジェクション | |
| secret / credential | シークレット / 資格情報 | |

## GitHub Copilot と管理

| 英語 | 日本語 | 補足 |
|---|---|---|
| local sandboxing | ローカルサンドボックス | セッションは自分のマシンで動かしたまま、Copilot が実行するコマンドを OS のサンドボックスの中で動かします（[GitHub Docs](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/understanding-local-sandboxing)）。 |
| cloud sandbox | クラウドサンドボックス | GitHub がホストし、Copilot のセッションごとに作る隔離された Linux 環境。セッション全体が、自分のマシンではなくそこで動きます（[GitHub Docs](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-sandboxes)）。 |
| managed settings | managed settings | 管理者が配布する Copilot の設定。`sandbox` キーを含みます（[GitHub Docs](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox)）。英語のまま書きます。 |
| agent | エージェント | |
| tool call | ツール呼び出し | |

## このガイドで使う言葉

| 英語 | 日本語 | 補足 |
|---|---|---|
| lab | ラボ | |
| workshop | ワークショップ | |
| hands-on | ハンズオン | |
| learning path | 学習パス | |
| persona | ペルソナ | |
| verify script | 検証スクリプト | 各ラボで、許可される操作が成功すること、拒否される操作が想定どおりの理由で失敗することを確かめるスクリプト |
| checkpoint | チェックポイント | |
| facilitator | 講師 | |
| knowledge check | 理解度チェック | |
