# リリースと移行

[English](../en/13-releases-and-migration.md) | 日本語

> **レベル：** L200–L400 · **読む時間：** 約 30 分（違いの表を除く） · **対象：** MXC v1.3.0（2026-12-19 リリース）。リリースの履歴は、2026-12-26 に、リリースノートと各リリースのタグの時点のリポジトリから読みました。文書と動作の違いは、本ガイドが 2026-12-21 から 2026-12-27 に実行して確かめたものです。

このページは、バージョンについてのページです。v0.6.1 から v1.3.0 までの 9 つのリリースで何が変わったか、v1.3.0 に移るときにリクエスト、コード、ホストの何を変えるか、新しいリリースをどう追うかを示します。最後の部分では、MXC v1.3.0 の動作が文書の記述と違っていた箇所を集めます。発表されたものの、まだリリースされていないものについては、[14 ロードマップと今後](14-roadmap-and-future.md)を参照してください。

## リリースの一覧

MXC は、2026-06-02 から 9 回リリースされています。図 F13 は、それらを時系列に並べ、それぞれが受け付けるリクエストのバージョンを示します。

<!-- figure:F13 -->
![図 F13：リリースは v1.3.0 まで進んだが、安定版の契約は 1.0.0 のまま](../../assets/figures/ja/release-timeline.svg)

<details>
<summary>図 F13 の説明</summary>

MXC のリリースは v1.3.0 まで進んだが、リクエストの安定版の契約は 1.0.0 のままであることを示す、時系列の図。2026-06-02 から 2026-12-19 までの 9 回のリリースを、公開日（UTC）の順に、リクエストの version の扱いで分けた 4 つの期間に並べた。カードには、リクエストの version に書ける値を、値が前と同じリリースには主な変更を書いた。値は契約のバージョンで、リリースの番号ではない。v0.6.1〜v0.8.0 はバージョンの範囲で受け付け、version は省略できる。v0.6.1（2026-06-02）は 0.4〜0.7。v0.7.0-rc1（2026-06-13）は 0.4〜0.8。v0.8.0（2026-08-22）は 0.6〜0.9 で、0.4 と 0.5 は使えなくなる。v0.9.0（2026-09-29）からは完全に一致する値だけで、version は必須。v0.9.0 の値は 0.6.0-alpha〜0.9.0-alpha で、開発用は 0.10.0-alpha。v1.0.0（2026-10-07）からは安定版の契約が 1.0.0 になり、値は 0.9.0-alpha と 1.0.0 で、開発用は 1.1.0-alpha。v1.0.1（2026-10-17）は最初のパッチリリース。今の期間として強調した v1.1.0〜v1.3.0 は、v1.0.0 と同じ値を受け付ける。v1.1.0（2026-11-15）は実験的な MicroVM と Windows 365 for Agents のバックエンド、v1.2.0（2026-12-05）はライフサイクルのコンテナーでの WSLc の組み込みのプロキシ、v1.3.0（2026-12-19）はサービスの列挙と Windows 365 のプールの検出という開発用の機能を加えた。

</details>
<!-- /figure:F13 -->

日付は、GitHub が各リリースを公開した日（UTC）で、2026-12-26 に GitHub の REST API で確かめました。v0.6.1 から v0.9.0 までは、GitHub でプレリリースとされています。3 列目は、各リリースが受け付けるリクエストの `version` フィールドの値です。

| リリース | 公開日（UTC） | 受け付けるリクエストの `version` | 主な変更 |
|---|---|---|---|
| [v0.6.1](https://github.com/microsoft/mxc/releases/tag/v0.6.1) | 2026-06-02 | 0.4 から 0.7。比べるのはメジャーとマイナーの番号だけ（[config_parser.rs](https://github.com/microsoft/mxc/blob/v0.6.1/src/core/wxc_common/src/config_parser.rs#L500-L501)）。`version` は省略できる（[L538-L541](https://github.com/microsoft/mxc/blob/v0.6.1/src/core/wxc_common/src/config_parser.rs#L538-L541)） | リリースノートに変更の一覧はない |
| [v0.7.0-rc1](https://github.com/microsoft/mxc/releases/tag/v0.7.0-rc1) | 2026-06-13 | 0.4 から 0.8。比べ方は同じ（[config_parser.rs](https://github.com/microsoft/mxc/blob/v0.7.0-rc1/src/core/wxc_common/src/config_parser.rs#L518-L519)）。`version` は引き続き省略できる（[L555-L558](https://github.com/microsoft/mxc/blob/v0.7.0-rc1/src/core/wxc_common/src/config_parser.rs#L555-L558)） | Seatbelt（macOS）が安定版になる。トップレベルの未知のフィールドを拒否する |
| [v0.8.0](https://github.com/microsoft/mxc/releases/tag/v0.8.0) | 2026-08-22 | 0.6 から 0.9。比べ方は同じ（[config_parser.rs](https://github.com/microsoft/mxc/blob/v0.8.0/src/core/wxc_common/src/config_parser.rs#L327-L328)）。`version` は引き続き省略できる（[L343-L346](https://github.com/microsoft/mxc/blob/v0.8.0/src/core/wxc_common/src/config_parser.rs#L343-L346)） | 方向別のネットワークポリシー、プロキシだけの外向き通信、Learning Mode の拒否の記録。Bubblewrap はファイルシステムを既定で拒否する |
| [v0.9.0](https://github.com/microsoft/mxc/releases/tag/v0.9.0) | 2026-09-29 | 完全に一致する値だけで、`version` は必須：`0.6.0-alpha` から `0.9.0-alpha` と、開発用の `0.10.0-alpha`（[version.rs](https://github.com/microsoft/mxc/blob/v0.9.0/src/core/mxc_config_contract/src/version.rs#L37-L44)） | IsolationSession と WSLc が安定版になる。`network.egress` と `network.ingress`。Node.js 24 |
| [v1.0.0](https://github.com/microsoft/mxc/releases/tag/v1.0.0) | 2026-10-07 | `0.9.0-alpha` と `1.0.0`、開発用の `1.1.0-alpha`（[version.rs](https://github.com/microsoft/mxc/blob/v1.0.0/src/mxc-sdk/src/core/mxc_contract/version.rs#L33-L35)） | Rust、.NET、Node.js の V1 SDK が安定版になる。NuGet と crates.io に初めてパッケージが公開される。0.9 より前の契約は廃止 |
| [v1.0.1](https://github.com/microsoft/mxc/releases/tag/v1.0.1) | 2026-10-17 | v1.0.0 と同じ（[version.rs](https://github.com/microsoft/mxc/blob/v1.0.1/src/mxc-sdk/src/core/mxc_contract/version.rs#L33-L35)） | WSLc、ProcessContainer、Bubblewrap、Seatbelt、PTY、テレメトリの修正 |
| [v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0) | 2026-11-15 | v1.0.0 と同じ（[version.rs](https://github.com/microsoft/mxc/blob/v1.1.0/src/mxc-sdk/src/core/mxc_contract/version.rs#L33-L35)） | 実験的な MicroVM（NVX）と Windows 365 for Agents のバックエンド、Dev JSON API。ProcessContainer のフォールバックを削除。WSL 3.0.5 以上 |
| [v1.2.0](https://github.com/microsoft/mxc/releases/tag/v1.2.0) | 2026-12-05 | v1.0.0 と同じ（[version.rs](https://github.com/microsoft/mxc/blob/v1.2.0/src/mxc-sdk/src/core/mxc_contract/version.rs#L35-L37)） | ライフサイクルのコンテナーでの WSLc の組み込みのプロキシ、出力の統合パイプ、ポリシーの準備の API。パスの検査が厳しくなる。LXC が特権で動かなくなる |
| [v1.3.0](https://github.com/microsoft/mxc/releases/tag/v1.3.0) | 2026-12-19 | v1.0.0 と同じ（[version.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/version.rs#L33-L40)） | 開発用の機能：サービスの列挙、Windows 365 のプールの検出、IsolationSession の新しい実装。ネイティブライブラリーの読み込みが厳しくなる |

関わるバージョン番号は 2 つあります。リクエストは `1.0.0` のような契約のバージョンを指定し、パッケージとリリースの zip は 1.3.0 のようなリリースのバージョンを持ちます。「SDK パッケージのバージョンは、MXC のポリシーのスキーマのバージョンとは独立している」（[Learn：MXC のリリース](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/releases#versioning)）。安定版の契約は、v1.0.0 から `1.0.0` のままです（[schema-version.json](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/schema-version.json#L3-L11)）。v0.9.0 以降、バージョンは完全に一致しなければなりません。「バージョンがない場合、廃止されたバージョン、`0.6.1-alpha`、`0.10.0-alpha`、`1.0.1` のような登録されていない表記は拒否される」（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L899-L900)）。v1.3.0 の 3 つの契約は、[アーキテクチャ 02](architecture/02-contracts-and-schemas.md#厳密に指定する-3-つのバージョン)で説明しています。

## リリースごとの変更

新しいものから順に並べます。この節では、実行ツール（`wxc-exec`、`lxc-exec`、`mxc-exec-mac`）や SDK から MXC を使うときに関わる変更を挙げ、CI、テスト、内部のコードの変更は省きます。各リリースのノートには、すべてのプルリクエストが載っています。ノートにない変更については、それを示すソースにリンクします。

### v1.3.0（2026-12-19）

v1.3.0 は、開発用の機能を加え、ネイティブライブラリーの読み込みを厳しくしました（[リリースノート](https://github.com/microsoft/mxc/releases/tag/v1.3.0)）。サービスの列挙と Windows 365 のプールの検出は、V1.Dev の JSON API を通じて開発用の契約 `1.1.0-alpha` を使うので、安定版の契約に加わったものではありません。

- **新機能（開発用）：** `processContainer.services.enumerateVisible` による Windows のサービスの列挙。ネイティブの ProcessContainer と PSEC 1.3 が必要で、サービスの作成、構成、制御は許可しません（[L400-04](../../workshops/L400-04-dev-json-api/README.ja.md)）。Windows 365 のプールの検出と永続的なルーティング。承認されたテナントで、実験的な機能のオプトインが必要です。IsolationSession の新しい実装。`isosession-new` の Cargo の機能を有効にしたビルドと、`--experimental --use-new-isosession` が必要です。既定は従来の実装のままで、どちらも Windows のプレビューの API を使います。
- **`wxc-exec` の新しいオプション：** `--config-env` は、base64 にしたリクエストを環境変数 `MXC_CONFIG_BASE64` から読みます。リクエストがコマンドラインに載りません（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L49-L52)）。
- **アップグレードの注意：** .NET の Release ビルドは、`MXC_FFI_DIR` も Cargo のチェックアウトの出力も使わなくなり、Windows では既定のローダーのフォールバックが `PATH` と作業ディレクトリを探さなくなりました。ネイティブのアセットは、アプリケーションの隣か、実行時のアセットのディレクトリに置いてください。Node.js は完全修飾の `MXC_FFI_DIR` を必要とし、完全修飾でない `MXC_BIN_DIR` は無視します。Node.js は ProcessContainer の PTY のリクエストを環境変数で `wxc-exec` に渡すようになったので、同じリリースの `wxc-exec` を配置してください。Windows 365 との統合では、プロビジョニングのときに Graph のトークンと `userObjectId` を渡す必要があります。
- **修正：** 名前空間のバインドマウント（snapd や LXD のマウントなど）があるホストでの、Bubblewrap の拒否のオーバーレイ。DHCP の予約を失敗させることがあった、LXC の MAC アドレスの競合。Seatbelt では、ハードリンクを含め、同じファイルを指すパスに最も厳しいポリシーが適用されます。既存のコンテナーで、呼び出し側のタイムアウトがプロセスを終わらせたときの結果。IsolationSession は、サンドボックス ID のアカウント名に含まれる制御文字を拒否します。macOS の Node.js は、プラットフォームの検出が一時的に失敗したときに再試行します。
- **文書にある制限：** 既存の IsolationSession で、MXC の `cmd.exe` のラッパーを終了させたりタイムアウトさせたりすると、要求したコマンドとその子プロセスが動き続けることがあります。.NET で NVX のランタイムを使うと、深い NuGet のキャッシュのパスが `MSB3030` を起こすことがあり、ノートは短い `NUGET_PACKAGES` のフォルダーを勧めています。本ガイドでは、代わりに `MSB3021` が出ました。原因はプロジェクトのフォルダーの深さでした（[インストールとビルド](#インストールとビルド)）。

### v1.2.0（2026-12-05）

v1.2.0 は、ライフサイクルのコンテナーでの WSLc の組み込みのプロキシ、出力の統合パイプ、ポリシーの準備の API を加え、Linux のバックエンドを強化しました（[リリースノート](https://github.com/microsoft/mxc/releases/tag/v1.2.0)）。

- **新機能：** 作成して実行とライフサイクルの両方のモードで使える、WSLc の組み込みのプロキシ。外向き、内向き、`hostLoopback` の既定値の組み合わせ、CIDR とポートによる TCP の外向きの規則、ポートマッピング、独自のプロキシが使えます。`hostLoopback: "allow"` では、`host.wslc.internal` で Windows の `127.0.0.1` に届き、WSL 3.0.5 以上が必要です（[アーキテクチャ 06](architecture/06-wslc.md)）。stdout と stderr の統合パイプ（Rust の `MergedPipes`、.NET の `SpawnStdio.MergedPipes`）。ProcessContainer だけで使えます（[L200-04](../../workshops/L200-04-ways-to-run/README.ja.md)）。
- **新機能（実験的）：** ポリシーの準備の API。ProcessContainer がポリシーを拒否したとき、修正したリクエストと変更の一覧を返します。`1.1.0-alpha` での Seatbelt の `customMachLookups`、`customMachRegisters`、`customIoKits`、`customPosixShm`。SDK からは `v1::dev` の名前空間を使います。`wxc-exec --use-new-isosession`。`--experimental` が必要です（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L62-L65)）。
- **変更：** ProcessContainer は、完全修飾でない Windows のパスを、`wxc-exec --dry-run` でも拒否します。Bubblewrap と LXC は、`..` を含むパスを拒否します。WSLc のブリッジのライフサイクルのサンドボックスは、それぞれ専用のネットワークを持ち、1 つのセッションに最大 256 個までです。Bubblewrap のワークロードは、すべてのケーパビリティを外され、ユーザー名前空間を作れず、ホストの環境変数を引き継がず、root のときは予約した下位 ID で動きます。LXC のコンテナーは、特権で動かなくなりました。`captureDenials` は、保存した ETL のトレースファイルを 7 日後に削除します。
- **非推奨：** Seatbelt の `guiAccess` と `extraMachLookups`。代わりにカスタムのリストを使います。

### v1.1.0（2026-11-15）

v1.1.0 は、実験的な MicroVM と Windows 365 for Agents のバックエンド、Dev JSON API、Seatbelt の Learning Mode を加えました（[リリースノート](https://github.com/microsoft/mxc/releases/tag/v1.1.0)）。

- **新機能（実験的）：** Windows x64 での MicroVM（NVX）バックエンド。Windows ハイパーバイザープラットフォームと NVX のランタイム（NuGet の `Microsoft.Mxc.Sdk.Nvx.Runtime`、npm の `@microsoft/mxc-sdk-nvx-runtime-win32-x64`）が必要で、書き込める stdin と PTY には対応しません。Windows 365 for Agents バックエンド。承認されたプールとサービスの資格情報で、ライフサイクルの操作に使います。Dev JSON API：`mxc_sdk::v1::dev`、`Microsoft.Mxc.Sdk.V1.Dev`、`@microsoft/mxc-sdk/v1/dev`。開発用の契約での Seatbelt の Learning Mode（`seatbelt.captureDenials`）。詳しくは [アーキテクチャ 09](architecture/09-experimental-backends.md)を参照してください。
- **新機能：** ワークロードを呼び出し側の stdin、stdout、stderr につなぐ、拡張した spawn のオプション。ProcessContainer、Bubblewrap、Seatbelt で使えます。`deprovision-session` で使う `wxc-exec --session-id`（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L98-L100)）。
- **変更：** ProcessContainer から、従来のファイルシステムのブローカーと、ホストの権限によるフォールバックがなくなりました。実行と拒否の記録にはネイティブの PSEC が必要で、対応していないホストやポリシーは、起動の前に拒否されます（[アーキテクチャ 04](architecture/04-processcontainer.md#フォールバックはない)）。`wxc-host-prep` ツールのソースは、[v1.0.1 のツリー](https://github.com/microsoft/mxc/tree/v1.0.1/src/host/wxc_host_prep)にはあり、v1.1.0 にはありません。WSLc は、開発用の契約でのセッションのライフサイクルの操作と、作成して実行での TCP/IPv4 の外向き通信をフィルタリングする組み込みのプロキシを加え、WSL 3.0.5 以上が必要になりました。Bubblewrap には、ソケットのアドレスファミリーと `io_uring` を制限する seccomp のフィルターが、常に適用されます。.NET の SDK は .NET 8 と .NET 10 を対象とし、.NET 9 のアプリケーションは .NET 8 のアセンブリを使います。実行ツールは、エラーと警告を構造化した JSON で stderr に出します。対応する Windows のビルドでは 4 つの必須の診断イベントが収集され、リクエストの設定、同意の取り消し、管理用のポリシーでは止められません（[アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#windows-の必須イベント)）。
- **`wxc-exec` から削除：** AppContainer のプロファイルを削除する `--delete` と `--containername`（[v1.0.1 の main.rs](https://github.com/microsoft/mxc/blob/v1.0.1/src/tools/wxc/src/main.rs#L46-L52)）。

### v1.0.1（2026-10-17）

v1.0.1 は最初のパッチリリースで、安定版の契約は `1.0.0` のままです（[リリースノート](https://github.com/microsoft/mxc/releases/tag/v1.0.1)）。

- **変更：** PSEC 1.0 のホストでも、`hostLoopback: "allow"` と外向きのポリシーが許せば、ProcessContainer からループバックでホストのサービスに届きます。WSLc は、`wslc.portMappings` と、省略したかすべて `deny` の `network` セクションとを組み合わせた作成して実行のリクエストを、検証の段階で拒否します。WSLc のライフサイクルのデーモンは、最大 8 つのコンテナーの実行を同時に処理し、実行中のコンテナーへの 2 つ目の実行は `busy` で断ります。
- **`wxc-exec`：** 新しい `--wslc-daemon-slots` は、`--setup-wslc` と一緒に使い、ライフサイクルのストアのスロットを事前に準備します（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L157-L163)）。`--allow-testing-features` はなくなりました。
- **修正：** `captureDenials` が WFP のネットワークの拒否を報告します。WSLc の作成して実行は `HRESULT 0x80070020` や `WSLC_E_INVALID_SESSION_NAME` で失敗しなくなり、ライフサイクルの操作はほかのコンテナーの実行を待たなくなり、古いライフサイクルのデーモンは拒否されます。Bubblewrap は、`systemd-resolved` のようなループバックのスタブリゾルバーを使うホストでも DNS を解決します。Seatbelt の `deniedPaths` は、ファイルのメタデータを見せなくなりました。macOS の PTY のデッドロックと、Linux のファイル記述子の競合。Windows での、テレメトリの同意のストアのロック。

### v1.0.0（2026-10-07）

v1.0.0 は、Rust、.NET、Node.js の SDK の最初の安定版です（[リリースノート](https://github.com/microsoft/mxc/releases/tag/v1.0.0)）。

- **新機能：** V1 のエントリーポイント。Rust の `mxc_sdk::v1`、.NET の `Microsoft.Mxc.Sdk.V1`、Node.js の `@microsoft/mxc-sdk/v1` です。「V1 は、1.x のリリースの間、互換性を保つ境界である」（[リリースノート](https://github.com/microsoft/mxc/releases/tag/v1.0.0)）。完了までの実行、パイプや PTY を使った spawn、不透明な `ContainerId` によるライフサイクルの管理ができ、バックエンドの検出、ファイルシステムのポリシー、テレメトリの同意のための型付きの API があります。NuGet（`Microsoft.Mxc.Sdk`）と crates.io（`mxc-sdk`）に、初めてパッケージが公開されました。契約 `1.0.0` が安定版で、`1.1.0-alpha` が開発用の契約です（[v1.0.0 の schema-version.json](https://github.com/microsoft/mxc/blob/v1.0.0/schemas/schema-version.json#L3-L8)）。
- **破壊的変更：** V1 のエントリーポイントからインポートし、古いリクエストとライフサイクルの型を、`ContainerRequest`、`ProvisionRequest`、`ExecutionRequest`、`ContainerId` と、操作ごとのオプションに置き換えます。0.9 より前の契約は廃止されました（[version.rs](https://github.com/microsoft/mxc/blob/v1.0.0/src/mxc-sdk/src/core/mxc_contract/version.rs#L33-L35)）。npm のパッケージのルートは、何もエクスポートしません（[index.ts](https://github.com/microsoft/mxc/blob/v1.0.0/sdk/node/src/index.ts#L42)）。`wxc-exec` の `--sandbox-id` は `--container-id` になりました。

### v0.9.0（2026-09-29）

v0.9.0 は、IsolationSession と WSLc を安定版にし、更新プログラムを適用した Windows 11 のビルドで ProcessContainer を使えるようにしました（[リリースノート](https://github.com/microsoft/mxc/releases/tag/v0.9.0)）。

- **契約：** `0.9.0-alpha` が安定版、`0.10.0-alpha` が開発用です。このリリースから、`version` は必須で、完全に一致しなければなりません（[v0.9.0 の schema.md](https://github.com/microsoft/mxc/blob/v0.9.0/docs/schema.md?plain=1#L532-L536)）。新しいポリシーは、`network.egress`、`network.ingress`、`runtimeConfig.networkProxy` を使います。`process.inheritDefaultEnv` で、渡した環境変数がバックエンドの既定の環境を置き換えるか、その上に重なるかを選べます。
- **新機能：** IsolationSession と WSLc が安定版の契約に加わり、実験的な機能のオプトインが要らなくなりました。IsolationSession には、Windows のビルド 26340.9212 以上と、その OS の機能が必要です。Windows Sandbox、MicroVM、Hyperlight は実験的なままです。ProcessContainer は、更新プログラムを適用した Windows 11 で動きます。24H2 と 25H2 は KB5120998 でプロセスの分離を得て、KB5124010 で `network.ingress.hostLoopback` と `processContainer.filesystem.enumeratePaths` のための OS の対応が加わりました（26H1 では KB5124006）。Node.js の SDK で、テレメトリの同意の照会、要求、取り消しができます。`wxc-exec` は、`--operation` と `--sandbox-id` でライフサイクルの操作を実行します。
- **破壊的変更：** Node.js の SDK には Node.js 24 以上が必要で、Windows では 24 系の 24.21.0 以上か、26.8.0 以上が必要です。ノートは 26.8.0 以上を勧めています。Seatbelt の `launchMethod` は、0.9 のスキーマから削除されました。

### v0.8.0（2026-08-22）

v0.8.0 は、Windows、Linux、macOS で一貫した、失敗したら閉じる（fail-closed）サンドボックスを目指したリリースです（[リリースノート](https://github.com/microsoft/mxc/releases/tag/v0.8.0)）。

- **契約：** `0.8.0-alpha` が安定版です。このリリースは 0.6 から 0.9 を受け付けるので、0.4 と 0.5 のリクエストは使えなくなりました（[config_parser.rs](https://github.com/microsoft/mxc/blob/v0.8.0/src/core/wxc_common/src/config_parser.rs#L327-L328)）。
- **新機能：** 方向別のネットワークポリシー。IP または CIDR、プロトコル、ポートによる外向きの規則、内向きとホストのループバックへのアクセス、コンテナーの HTTP/S プロキシを分けて指定します。ProcessContainer、Bubblewrap、LXC、Seatbelt での、プロキシだけの外向き通信。ProcessContainer での、Learning Mode の拒否の記録。バックエンドは共通の 0.8 の契約を検証し、「安全に強制できないポリシーを、黙って弱めずに拒否する」ようになりました（[リリースノート](https://github.com/microsoft/mxc/releases/tag/v0.8.0)）。
- **変更：** Bubblewrap は、ファイルシステムを既定で拒否します。ProcessContainer のすべての機能を使うには、Windows Insider Preview のビルド 26340.9212 以上が必要だと、ノートは書いていました。WSLc、IsolationSession、Windows Sandbox には、まだ実験的な機能のオプトインが必要でした。

### v0.7.0-rc1（2026-06-13）

v0.7.0-rc1 で、Seatbelt（macOS）が実験的から安定版になりました（[リリースノート](https://github.com/microsoft/mxc/releases/tag/v0.7.0-rc1)）。トップレベルに未知のフィールドがあるリクエストは拒否されます。スキーマ `0.7.0-alpha` が、安定版として固定されました。`--probe` は、UI のケーパビリティの情報を報告します。Bubblewrap と LXC は、ホスト名を IPv4 のアドレスだけに解決します。このリリースは、npm のパッケージのバージョン 0.7.0 にリンクしています。

### v0.6.1（2026-06-02）

v0.6.1 のノートには、変更の一覧がありません（[リリースノート](https://github.com/microsoft/mxc/releases/tag/v0.6.1)）。npm のパッケージへのリンクと、バイナリーの案内だけです。リクエストの `version` は省略でき、0.4 から 0.7 のどの値も受け付けられました。

## v1.3.0 への移行

手順は、リリースの系列を 1 つずつ進む形で示します。0.x から一度に移るときは、最後の[チェックリスト](#チェックリスト0x-から-130-へ一度に移る)を使ってください。*提案* と書いた点は本ガイドの助言で、それ以外はリリースノートと v1.3.0 の文書に基づきます。

### 0.x から 1.0 へ

**リクエスト**

- `version` を正確に `"1.0.0"` にするか、`"0.9.0-alpha"` のままにします。バージョンのないリクエスト、`"0.8.0-alpha"` のような廃止されたバージョン、`"1.0.1"` のような登録されていない表記は、拒否されます（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L882-L900)）。
- `defaultPolicy` や `allowedHosts` のような、廃止された契約のネットワークのフィールドを置き換えます。「サポートされているどの契約も、これらを受け付けない」（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L195-L198)）。代わりに、`network.egress`、`network.ingress`、`runtimeConfig.networkProxy` を使います。例は [09 ポリシーのレシピ集](09-policy-cookbook.md#ネットワーク)にあります。
- Seatbelt の `launchMethod` を削除します。
- *提案：* コマンドが既定の環境変数に頼っていたなら、既定値に任せず、`process.inheritDefaultEnv` を意図して設定してください。

**コード**

- Node.js：パッケージのルートは何もエクスポートしないので、`@microsoft/mxc-sdk/v1` からインポートします。パッケージには Node.js 24 以上が必要で（[package.json](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/package.json#L74-L76)）、Windows では 24.21.0 以上か 26.8.0 以上が必要です。
- Node.js の関数名が変わりました。下の表は、新旧の名前を目的で対応させたものです。リクエストと結果の型も変わったので、名前を変えるだけでなく、呼び出しを書き直すことになります。

| 0.9.0（パッケージのルート） | 1.x（`@microsoft/mxc-sdk/v1`） |
|---|---|
| `spawnSandbox`、`spawnSandboxAsync`、`spawnSandboxFromConfig` | `run`、`spawn`、`spawnWithPty` |
| `provisionSandbox`、`startSandbox`、`stopSandbox`、`deprovisionSandbox` | `provisionContainer`、`startContainer`、`stopContainer`、`deprovisionContainer` |
| `execInSandbox`、`execInSandboxAsync` | `runInContainer`、`spawnInContainer`、`spawnInContainerWithPty` |
| `queryTelemetryConsentAsync`、`requestTelemetryConsent`、`withdrawTelemetryConsentAsync` | `getTelemetryConsentStatus`、`requestTelemetryConsent`、`withdrawTelemetryConsent` |
| `getPlatformSupport` | `getPlatformSupport`、`getAvailableBackends`、`probe` |
| `getAvailableToolsPolicy`、`getUserProfilePolicy`、`getTemporaryFilesPolicy` | 名前空間 `policy.filesystem` の同じ名前の関数 |

出典：Node.js の SDK の [v0.9.0 の index.ts](https://github.com/microsoft/mxc/blob/v0.9.0/sdk/node/src/index.ts)、[v1/index.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/index.ts#L59-L155)、[filesystem.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/policy/filesystem.ts#L276)、[CHANGELOG.md](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/CHANGELOG.md?plain=1#L24-L37)。

- .NET：`Microsoft.Mxc.Sdk.V1` の名前空間を使います。完全なリクエストには `MxcContainer` と `ContainerRequest` を、ライフサイクルの操作には `MxcLifecycle` と、`ProvisionRequest`、`ContainerId`、`ExecutionRequest` を使います（[CHANGELOG.md](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/CHANGELOG.md?plain=1#L21-L24)）。`Microsoft.Mxc.Sdk` のパッケージは、1.0.0 から NuGet にあります。
- Rust：`mxc-sdk` のクレートの `mxc_sdk::v1` を使います。このクレートは、1.0.0 から crates.io にあります。

**実行ツールとホスト**

- `wxc-exec`：`--sandbox-id` の代わりに `--container-id` を使います。
- Windows 11 の 24H2 と 25H2 では、プロセスの分離に KB5120998 が、ホストのループバックと一覧だけのパスに KB5124010 以降が必要です。26H1 では KB5124006 以降が必要です。現在の最小のビルドは、[os-version-support.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L7-L12) にあります。
- WSLc と IsolationSession に、`--experimental` は要らなくなりました。

### 1.0 から 1.1 へ

- 安定版の契約は `1.0.0` のままなので、リクエストを変える必要はありません。`fallback.allowDaclMutation` は今も受け付けられ、無視されます（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L399-L403)）。*提案：* 効果がないので、削除してください。
- ProcessContainer にはネイティブの PSEC が必要で、フォールバックはありません。フォールバックでだけ動いていたホストは、起動の前に拒否されます（[アーキテクチャ 04](architecture/04-processcontainer.md#フォールバックはない)）。*提案：* セットアップのスクリプトから `wxc-host-prep.exe` を外してください。そのソースは v1.1.0 でリポジトリからなくなり、v1.3.0 の zip にも入っていません。
- WSLc には、WSL 3.0.5 以上が必要です。
- 実行ツールは、エラーを JSON で stderr に出します。「呼び出し側が、文面を照合する代わりにコードを調べられるように」するためです（[リリースノート](https://github.com/microsoft/mxc/releases/tag/v1.1.0)）。コードは `error.code` にあります（[アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#エラーのエンベロープ)）。
- .NET：SDK は .NET 8 と .NET 10 を対象とします。SDK をソースからビルドするには、.NET 10 SDK が必要です。
- Dev のエントリーポイント（`v1::dev`、`V1.Dev`、`v1/dev`）は、開発用の契約の機能と、実験的なバックエンドのためのものです。型付きの V1 API は、安定版の契約を対象とします。
- `wxc-exec`：`--delete` と `--containername` はなくなりました。

### 1.1 から 1.2 へ

- ProcessContainer：`C:\…` や UNC パスのような、完全修飾の Windows のパスを書きます。相対パスとドライブ相対のパスは、`--dry-run` でも拒否されます。
- Bubblewrap と LXC：パスから `..` を取り除きます。
- Bubblewrap：コマンドは、ホストの環境変数を引き継がなくなりました。*提案：* コマンドに必要な変数は、`process.env` で渡してください。
- LXC：コンテナーは特権なしで動きます。`network` セクションのないリクエストは、ホストを特権なしの LXC 用に設定すれば root なしで動き、それ以外はすべて root が必要です（[lxc-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L66-L69)）。
- Seatbelt：`guiAccess` と `extraMachLookups` は非推奨になり、カスタムのリストに置き換わりました。プログラムに必要な許可を調べるには Learning Mode を使うよう、ノートは勧めています。
- WSLc のブリッジのライフサイクルと `hostLoopback: "allow"` には、WSL 3.0.5 以上が必要です。
- Learning Mode：保存した `captureDenials` の ETL のトレースは、7 日後に削除されます。*提案：* 残したいトレースは、コピーしておいてください。

### 1.2 から 1.3 へ

- 安定版の契約のリクエストは、変える必要がありません。Windows 365 のライフサイクルのリクエストでは、プロビジョニングのときに Graph のトークンと `userObjectId` を加えます。
- .NET：Release ビルドは `MXC_FFI_DIR` を無視します。ネイティブのアセットは、アプリケーションの隣か、実行時のアセットのディレクトリに配置してください。
- Node.js：`MXC_FFI_DIR` や `MXC_BIN_DIR` を設定するなら、完全修飾のパスにします。PTY のリクエストが環境変数で渡されるようになったので、SDK と同じリリースの `wxc-exec` を配置してください。
- Windows：MXC のネイティブライブラリーを見つけるのに、`PATH` や作業ディレクトリを当てにしないでください。

### チェックリスト：0.x から 1.3.0 へ一度に移る

1. **リクエスト：** `"version": "1.0.0"` と正確に書き、ネットワークは方向別のフィールドで指定します。ProcessContainer のパスは完全修飾にし、Linux のパスに `..` を含めず、`launchMethod` と `fallback.allowDaclMutation` は削除します。
2. **SDK：** Node.js 24 以上（Windows では 24.21.0 以上か 26.8.0 以上）で `@microsoft/mxc-sdk/v1` から、.NET 8 以上で `Microsoft.Mxc.Sdk.V1` から、Rust で `mxc_sdk::v1` から使います。`MXC_FFI_DIR` と `MXC_BIN_DIR` を設定するなら、完全修飾にします。
3. **実行ツール：** `wxc-exec`、`lxc-exec`、`mxc-exec-mac` は、SDK と同じリリースから取ります。「SDK パッケージと同じリリースのバイナリーを使う」（[Learn：MXC のリリース](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/releases#command-line-tools)）。`--sandbox-id` ではなく `--container-id` を使います。
4. **ホスト：** Windows では、ネイティブの PSEC に対応したビルドを使い、`wxc-host-prep` は使いません。WSLc には WSL 3.0.5 以上が必要です。Linux では、Bubblewrap 0.5.0 以上か LXC 5.0 以上が必要です（[05 MXC の環境の準備](05-setup.md#linux)）。
5. *提案：* ワークロードを動かす前に、各リクエストを `--dry-run` で、ホストを SDK の検出の API で確かめてください（[L200-05](../../workshops/L200-05-pre-run-checks/README.ja.md)）。

## 新しいリリースを追う

### リリースが発表される場所

- **GitHub Releases：** [リリースのページ](https://github.com/microsoft/mxc/releases)に、各リリースのノートがあります。変更の概要と、あればアップグレードや移行の注意、そしてプルリクエストの一覧です。Atom のフィード `https://github.com/microsoft/mxc/releases.atom` には、リリース候補の `v1.3.0-rc1` や `v1.3.0-rc2` のような、リリースのないタグも載ります。
- **Microsoft Learn：** [MXC のリリース](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/releases)のページは、パッケージとリリースノートにリンクしています。2026-12-26 の時点でも、`wxc-host-prep.exe` が載っていました（[インストールとビルド](#インストールとビルド)を参照）。
- **SDK の変更履歴：** SDK の `CHANGELOG.md` には、1.x のリリースの節がありません。v1.3.0 の時点では、0.9.0 以降の変更が Unreleased の下にあります（[Node.js](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/CHANGELOG.md?plain=1#L10)、[.NET](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/CHANGELOG.md?plain=1#L10)）。リリースノートを読んでください。

### リリースに含まれるもの

各リリースのアセットは、「署名済みのバイナリーを含む」 `mxc-release-binaries.zip` の 1 つです（[v1.3.0 のリリース](https://github.com/microsoft/mxc/releases/tag/v1.3.0)）。中身は [05 MXC の環境の準備](05-setup.md#手順-3実行ツールを入手する)に一覧があります。リリースのページには、zip の SHA-256 のダイジェストが表示されます。ダウンロードしたファイルと比べてください。

```powershell
Get-FileHash .\mxc-release-binaries.zip -Algorithm SHA256
```

### パッケージのバージョン

SDK のパッケージは、リリースと同じバージョンで公開されます。2026-12-26 の時点で、どのパッケージも最新は 1.3.0 でした。

| パッケージ | レジストリ | 2026-12-26 の最新 |
|---|---|---|
| `@microsoft/mxc-sdk` | npm | 1.3.0 |
| `@microsoft/mxc-sdk-nvx-runtime-win32-x64` | npm | 1.3.0 |
| `Microsoft.Mxc.Sdk` | NuGet | 1.3.0 |
| `Microsoft.Mxc.Sdk.Nvx.Runtime` | NuGet | 1.3.0 |
| `mxc-sdk` | crates.io | 1.3.0 |

パッケージマネージャーを使わずに最新のバージョンを確かめるには、公開されている API に問い合わせます。本ガイドは、npm のバージョンを jsDelivr の npm の API で、NuGet のバージョンを NuGet の検索サービスで読みました。

```powershell
(Invoke-RestMethod 'https://data.jsdelivr.com/v1/packages/npm/@microsoft/mxc-sdk').tags.latest
(Invoke-RestMethod 'https://azuresearch-usnc.nuget.org/query?q=packageid:Microsoft.Mxc.Sdk&prerelease=true&semVerLevel=2.0.0').data.version
(Invoke-RestMethod 'https://crates.io/api/v1/crates/mxc-sdk' -UserAgent 'mxc-version-check').crate.max_stable_version
```

crates.io は、2026-12-19 の 00:54（UTC）に 1.3.0 を公開しました。GitHub のリリースの約 2 時間前です。

### 手元のバージョンを確かめる

- **`wxc-exec`** には、`--version` オプションがありません（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L34-L35)）。代わりに、ファイルのバージョン情報を読みます。リリースとコミットが分かります（[build_mxc_build_common.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/build/build_mxc_build_common.rs#L13-L19)）。次のコマンドは、ファイルを実行せずに読みます。

  ```powershell
  (Get-Item .\wxc-exec.exe).VersionInfo | Select-Object FileVersion, ProductVersion
  ```

  v1.3.0 の zip の `wxc-exec.exe` では、次のように表示されました。

  ```text
  FileVersion ProductVersion
  ----------- --------------
  1.3.0       1.3.0+6ed7dd96
  ```

- **`lxc-exec` と `mxc-exec-mac`** にも、バージョンのオプションはありません（[linux_executor_arguments.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L11-L12)、[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/mxc_darwin/src/main.rs#L29-L30)）。また、バージョン情報を持つのは Windows のバイナリーだけです（[build_mxc_build_common.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/build/build_mxc_build_common.rs#L26-L37)）。どのリリースから取り出したかを、控えておいてください。
- **SDK** が報告するのは、パッケージのバージョンではなく、契約のバージョンです。Node.js の `SDK_CONTRACT_VERSION`（[contract-version.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/contract-version.ts#L5)）と .NET の `MxcLifecycle.SdkContractVersion`（[MxcLifecycle.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/MxcLifecycle.cs#L28)、[SchemaVersions.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/SchemaVersions.cs#L29)）は、`1.0.0` です。パッケージのバージョンは、パッケージマネージャーに尋ねます。ラボ [L100-03](../../workshops/L100-03-sdk-quickstart/README.ja.md) のフォルダーでは、`npm ls @microsoft/mxc-sdk` が `@microsoft/mxc-sdk@1.3.0` を、`dotnet list package` が `Microsoft.Mxc.Sdk` の `1.3.0` を表示し、`Cargo.lock` の `mxc-sdk` の項目は `version = "1.3.0"` でした。

### 本ガイドが新しいバージョンに気付くしくみ

このリポジトリの [release-watch のワークフロー](../../.github/workflows/release-watch.yml)は、毎日実行されます。本ガイドが使うバージョンを、GitHub Releases、npm、NuGet、crates.io の最新の安定版と比べます。比べるのは、MXC の `v1.3.0` と、ラボが固定している MXC SDK、Microsoft Copilot SDK、GitHub Copilot CLI のパッケージのバージョンです。リリース候補のような、`v1.3.0` より新しくてリリースのないタグも一覧にします。新しいバージョンが出ている間、ワークフローは表を載せた Issue をこのリポジトリで開いておき、本ガイドが最新のバージョンに追いつくと閉じます。また、毎週月曜日には、[Copilot SDK drift のワークフロー](../../.github/workflows/copilot-sdk-drift.yml)が、各言語の Microsoft Copilot SDK の最新の安定版でラボ [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.ja.md) を実行します。自分で比べるには、Node.js 24 以降で、リポジトリのルートで次を実行します。

```bash
npm ci
node scripts/release-watch.mjs
```

2026-12-26 には、どの行も `same` で、最後の行は `This guide uses the latest versions.` でした。

## 文書と動作の違い

本ガイドを書いた 2026-12-21 から 2026-12-27 に、上流の文書の記述と、MXC v1.3.0 の実際の動作を比べました。下の表は、その違いを分野ごとに挙げたものです。1 列目は文書の記述の引用か要約、2 列目は本ガイドで確かめたこと、3 列目は詳しい説明のあるページやラボへのリンクです。

特に断りのない限り、実行した環境は、Windows 11 Enterprise 26H2（ビルド 26300.10191、x64）、同じ PC の WSL2 の Ubuntu 24.04.1、または GitHub がホストするランナーです。表の行は、バグの報告ではありません。文書が古いこともあれば、本ガイドの環境が文書の想定と違うこともあり、どちらとも読めることもあります。行の内容を当てにする前に、上流の最新の文書を確かめてください。

<!-- gaps:start -->

### インストールとビルド

| 文書の記述 | このガイドで確かめたこと | 詳しくは |
| --- | --- | --- |
| [v1.3.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.3.0)は、NuGet のキャッシュのパスが深いときの `MSB3030` を挙げ、`NUGET_PACKAGES` のフォルダーを短くするよう勧めている。 | このガイドで出たのは `MSB3021`（コピーしたパスが 260 文字を超えた）。原因はプロジェクトのフォルダーの深さで、プロジェクトのフォルダーを短くすると解決した（2026-12-25）。 | [10 トラブルシューティング](10-troubleshooting.md#ビルドとインストール)、[アーキテクチャ 09](architecture/09-experimental-backends.md#この-pc-で観察したこと)、[L400-08 の「手順が失敗したとき」](../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順が失敗したとき) |
| Learn の[リリース](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/releases#command-line-tools)と[クイックスタート](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/quickstart#prerequisites)のページは、AppContainer を使うフォールバックの段階と、`wxc-host-prep.exe` というツールを説明している。 | v1.3.0 のリリースに `wxc-host-prep.exe` はなく、v1.3.0 のリポジトリにも出てこない（ソースは v1.1.0 で削除された）。ProcessContainer にはネイティブの PSEC 対応が必要で、フォールバックはない（[schema.md L720](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L720)）。 | [L100-03 の「Microsoft Learn のクイックスタートとの違い」](../../workshops/L100-03-sdk-quickstart/README.ja.md#microsoft-learn-のクイックスタートとの違い)、[アーキテクチャ 04](architecture/04-processcontainer.md#フォールバックはない) |
| ビルドツールに触れた文書はない。Node SDK は `node-pty` に依存している（[package.json L69-L72](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/package.json#L69-L72)）。 | `node-pty` には Linux 用のビルド済みバイナリがないので、`npm ci` がコンパイルし、python3、make、C++ コンパイラーがないと失敗する。SDK がこれを読み込むのは Windows だけなので、`npm ci --ignore-scripts` なら動く。 | [05 MXC の環境の準備](05-setup.md#linux-の-typescript先に-c-のビルドツールを入れる) |
| CONTRIBUTING.md は、Linux では `./build.sh` でビルドするとしている（[CONTRIBUTING.md L219-L225](https://github.com/microsoft/mxc/blob/v1.3.0/CONTRIBUTING.md?plain=1#L219-L225)）。 | `build.sh` は実行ビットなし（git のモード 100644）で保存されているので、クローンしたばかりの状態で `./build.sh` を実行すると `Permission denied` で失敗し、終了コードは 126（WSL の Ubuntu 24.04、2026-12-25）。`bash build.sh` なら動く。 | [L400-06 の手順 3](../../workshops/L400-06-build-from-source/README.ja.md#3-buildsh-でビルドする) |
| CONTRIBUTING.md も `build.sh` も、OpenSSL のヘッダーや `pkg-config` を挙げていない。挙げているのは Hyperlight のページだけで、それも `--with-hyperlight` のため（[hyperlight-backend.md L17](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L17)）。 | mxc-sdk は、どのプラットフォームでも `native-tls` を使う（[Cargo.toml L70](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L70)）。クリーンな WSL の Ubuntu では、既定のビルドが `openssl-sys` で `Could not find directory of OpenSSL installation` と失敗した（2026-12-25）。GitHub の Ubuntu ランナーには、どちらも最初から入っている。 | [L400-06 の Linux（パート 1〜3）](../../workshops/L400-06-build-from-source/README.ja.md#linuxパート-13)、[05 MXC の環境の準備](05-setup.md#linux-の-rust先に-openssl-を入れる) |
| `build.sh` は `Warning: liblxc-dev (or lxc-devel) not found. LXC bindings may fail to compile.` と警告する（[build.sh L60-L63](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L60-L63)）。 | liblxc-dev がなくても、デバッグビルドは成功した（WSL、2026-12-25）。ビルドの中に liblxc を使うものはない。LXC のバックエンドは `lxc-*` のコマンドラインツールを実行するので、それらが必要になるのは実行するときだけ。 | [L400-06 の手順 3](../../workshops/L400-06-build-from-source/README.ja.md#3-buildsh-でビルドする) |
| README.md は `build.bat --all` を「現在のアーキテクチャ向けのリリースビルド」とし、`./build.sh --all` も挙げている（[README.md L176-L185](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L176-L185)）。 | `build.bat --all` は、CONTRIBUTING.md のとおり、x64 と ARM64 と NuGet パッケージをビルドする（[build.bat L282](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L282)）。`build.sh` には `--all` がなく、`Unknown option: --all` で終了コード 1 になる（WSL、2026-12-25）。 | [L400-06 の手順 17](../../workshops/L400-06-build-from-source/README.ja.md#17-buildbat-でビルドする) |
| ビルドスクリプトが失敗をどう伝えるかを書いたページはない。 | `build.bat` に不明なオプションを渡すと、`Unknown argument` と使い方を表示して、終了コード 0 で終わる（[build.bat L27-L28](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L27-L28)、[build.bat L290](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L290)）。その npm の手順は `&` で実行される。`build.sh` は `npm install` の失敗を無視する（[build.sh L148](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L148)）。終了コードだけでなく、ビルドされたファイルを確かめる。 | [L400-06 の手順 17](../../workshops/L400-06-build-from-source/README.ja.md#17-buildbat-でビルドする) |
| README.md と CONTRIBUTING.md は、機能フラグなしの `build.bat` と `./build.sh` をビルドの方法として示し、`--with-microvm` と `--with-hyperlight` は追加のオプションとして出てくるだけ（[CONTRIBUTING.md L213-L225](https://github.com/microsoft/mxc/blob/v1.3.0/CONTRIBUTING.md?plain=1#L213-L225)）。 | 公式のパイプラインは、Windows x64 を `hyperlight isolation_session microvm wslc dotnetsdk` 付きでビルドしている（[1ES.Build.Stages.yml L17-L58](https://github.com/microsoft/mxc/blob/v1.3.0/.azure-pipelines/templates/1ES.Build.Stages.yml#L17-L58)）。素の `build.bat` でビルドしたものは、プローブで IsolationSession と Hyperlight を使えないと報告した。同じ環境で、リリース版の wxc-exec は使えると報告する（2026-12-25）。 | [L400-06 の手順 19](../../workshops/L400-06-build-from-source/README.ja.md#19-プローブを比べる) |
| CONTRIBUTING.md は、PR の前に `cargo clippy --workspace --all-targets -- -D warnings` を実行するとしている（[CONTRIBUTING.md L285-L293](https://github.com/microsoft/mxc/blob/v1.3.0/CONTRIBUTING.md?plain=1#L285-L293)）。 | プルリクエストの lint ジョブは `--all-features --release` を加える（[Lint.Job.yml L13-L24](https://github.com/microsoft/mxc/blob/v1.3.0/.github/workflows/Lint.Job.yml#L13-L24)）。`build.bat` も、フラグで有効にする機能なしで lint を実行する。`--all-features` で、いまの時点でより多くの問題が見つかるかは試していない。 | [L400-06 の手順 17](../../workshops/L400-06-build-from-source/README.ja.md#17-buildbat-でビルドする) |
| 成功した `build.bat` の実行でエラーの行が出ることに触れたページはない。 | どの実行でも、`mxc_ffi.dll` をコピーした後に `The system cannot find the file specified.` が 2 回出る（CI、2026-12-25）。原因はブロックの中にある 2 行の `::` コメントで（[build.bat L144-L145](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L144-L145)）、失敗したものはない。 | [L400-06 の手順 17](../../workshops/L400-06-build-from-source/README.ja.md#17-buildbat-でビルドする) |

### SDK

| 文書の記述 | このガイドで確かめたこと | 詳しくは |
| --- | --- | --- |
| Rust のサンプルは、`../../../src/core/mxc-sdk` というパスで SDK に依存している（[Cargo.toml L8](https://github.com/microsoft/mxc/blob/v1.3.0/samples/run-with-io-captured/rust/Cargo.toml#L8)）。 | v1.3.0 ではクレートは `src/mxc-sdk` にあるので、このパスは解決できず、サンプルは配布されたままではビルドできない。パスを `src/mxc-sdk` に向ける。 | — |
| Node SDK は、プローブが報告すれば `hyperlight` を使える方式として挙げる。SDK の実行経路では使えないことを書いた文書はない。 | Node の `runJson` は、`unsupported_containment` で拒否した。メッセージは `the mxc engine does not yet support streaming for the 'hyperlight' backend`（[dispatch.rs L94-L97](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/dispatch.rs#L94-L97)）。.NET は挙げない（2026-12-21）。 | [アーキテクチャ 09](architecture/09-experimental-backends.md#この-pc-で観察したこと)、[L400-08 の手順 8](../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順-8sdk-で同じことをする) |
| クレートの README のビルドの注意書きは、OpenSSL に触れていない（[README.md L204-L210](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/README.md?plain=1#L204-L210)）。 | `mxc-sdk` 1.3.0 は常に `native-tls` に依存する（[Cargo.toml L70](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L70)）。Ubuntu 24.04 では、`pkg-config` と OpenSSL のヘッダーを入れるまでビルドが失敗した（2026-12-21）。 | [05 MXC の環境の準備](05-setup.md#linux-の-rust先に-openssl-を入れる)、[10 トラブルシューティング](10-troubleshooting.md#ビルドとインストール) |
| クレートの文書は、`wslc` 機能を有効にすると `wslcsdk.dll` が cargo のプロファイルのフォルダーに置かれるとしている（[lib.rs L57-L61](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/lib.rs#L57-L61)）。 | Rust 1.100.1 では、ビルドスクリプトが 1 段下の `target\<profile>\build\` に置き（[build_wslc_common.rs L112-L118](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/build/build_wslc_common.rs#L112-L118)）、DLL を実行ファイルの隣にコピーするまで、バックエンドの一覧に `wslc` が出なかった。MXC が固定している Rust 1.93 では、正しい場所に置かれる（2026-12-21）。 | [05 MXC の環境の準備](05-setup.md#rustバックエンドはビルド時の-feature-で選ぶ)、[10 トラブルシューティング](10-troubleshooting.md#windows-のホスト) |
| [Learn のリリースのページ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/releases)は、SDK のパッケージはツールを `PATH` に置かないとしており、文書は実行ツールをリリースの ZIP として説明している。 | npm パッケージ `@microsoft/mxc-sdk` 1.3.0 には、`bin/x64` と `bin/arm64` に実行ツールが入っていて、Node SDK はそれを自分で実行する（[platform.ts L152-L161](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L152-L161)）。NuGet パッケージには入っていない（2026-12-21）。 | [05 MXC の環境の準備](05-setup.md#手順-3実行ツールを入手する) |
| SDK のエラーメッセージが言語によって違うことを書いた文書はない。 | Rust SDK は、リクエストの解析のメッセージの前に `failed to build request:` を付けるので、`malformed_request` の文面が Node や .NET と違う（[mod.rs L84-L87](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/policy/exact/mod.rs#L84-L87)）（2026-12-23）。 | [L200-02 の手順 3](../../workshops/L200-02-network-policy/README.ja.md#3-出力を読む)、[L200-02 の自動の確認](../../workshops/L200-02-network-policy/README.ja.md#自動で確かめる) |
| spawn のリファレンスが挙げるのは WSLC だけで、「WSLC では、`standardInput` に書き込める」とある（[Node api.md L211-L213](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L211-L213)。.NET と Rust も同じ）。 | 3 つの SDK のどれでも、spawn の stdin は ProcessContainer と Bubblewrap でも書き込めた。ワークロードは、ホストが書いたバイトを読んだ。 | [L200-04 の手順 3](../../workshops/L200-04-ways-to-run/README.ja.md#3-出力を読む)、[10 ライフサイクルと入出力](architecture/10-lifecycle-and-io.md#入出力) |
| Node のリファレンスは「実行ツールを使う ProcessContainer の PTY」に触れているが（[Node api.md L38-L42](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L38-L42)）、どの封じ込めの種類でそれが使われるかは書いていない。 | `{ type: 'process' }` を指定した `spawnWithPty` は、`unsupported_containment` で失敗した。実行ツールを使う経路になるのは `{ type: 'processcontainer' }` だけ。 | [L200-04 の手順 3](../../workshops/L200-04-ways-to-run/README.ja.md#3-出力を読む) |
| stdio のストリーミングのサンプルは、Windows では `ui` のポリシーなしで `powershell.exe` を実行する（[main.ts L13-L14](https://github.com/microsoft/mxc/blob/v1.3.0/samples/run-with-io-stdio-streaming/node/src/main.ts#L13-L14)）。 | Windows では、約 0.5 秒後に、何も出力せずに -1073741502（0xC0000142）で終了した。既定の UI のポリシーが PowerShell の起動を止めるため。Linux のコマンドは動く。 | [L200-04 の手順 3](../../workshops/L200-04-ways-to-run/README.ja.md#3-出力を読む) |
| .NET のリファレンスは、待つと、取り出していない stdin がファイルの終わりを受け取るとしか書いていない（[.NET api.md L143-L145](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L143-L145)）。 | `Wait` か `WaitAsync` の後で `StandardOutput` や `StandardError` を取り出すと、`InvalidOperationException` が投げられる。Node の README が Node について書いているとおり、出力のストリームは待つ前に取り出す。 | [L200-04 の手順 4](../../workshops/L200-04-ways-to-run/README.ja.md#4-プログラムを変えてもう一度実行する) |
| 実行ツールを使う ProcessContainer の PTY が、Node.js でどう終わるかを書いた文書はない。 | `wait()` と `dispose()` の後もパイプが開いたままで、Node.js は自分では終了しなかった（[process-container-pty.ts L131-L140](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/bindings/process-container-pty.ts#L131-L140)）。最後に `process.exit()` を呼ぶ。 | [L200-04 の手順 3](../../workshops/L200-04-ways-to-run/README.ja.md#3-出力を読む) |
| Rust のリファレンスは「待つと、取り出していない stdin が閉じられる」としか書いていない（[Rust api.md L259](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L259)）。 | `wait()` は、取り出していない stdout と stderr も捨て、その後の `take_stdout()` はエラーなしで `None` を返す。Node と .NET では、代わりに例外が投げられる。`MxcProcess::wait` の rustdoc には、このことが書いてある。 | [L200-04 の手順 4](../../workshops/L200-04-ways-to-run/README.ja.md#4-プログラムを変えてもう一度実行する) |
| LXC のガイドは `distribution` と `release` を必須としている（[lxc-backend.md L196-L201](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L196-L201)）。Node の型では省略でき、既定値は `alpine` と `3.19` とされている（[types.ts L538-L547](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/types.ts#L538-L547)）。 | Node SDK のコードに、これらの既定値を当てはめるものはない。両方を明示的に渡す。省略した場合は試していない。 | [L300-04 の手順 1](../../workshops/L300-04-linux-backends/README.ja.md#1-プログラムを読む) |
| リファレンスは `PlatformSupport` を、どの SDK でも同じように説明している（[Node types.md L580-L596](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L580-L596)）。 | PSEC のない Windows のホストで、Node は対応あり（hyperlight、wslc）、.NET は対応あり（wslc）、Rust は対応なしと報告した。その後、ProcessContainer のリクエストは `backend_unavailable` で失敗した。`isSupported` ではなく、自分のバックエンドが `availableMethods` にあるかを確かめる。 | [L300-05 の手順 7](../../workshops/L300-05-policy-tests/README.ja.md#7-チェックを実行できないとき)、[05 MXC の環境の準備](05-setup.md#うまくいかないとき) |
| Node SDK が Windows で読み込まれるときに `whoami` を実行することに触れた文書はない。 | Git Bash の下では GNU の `whoami` が代わりに応答し、どのプログラムも stderr に `whoami: extra operand '/user'` と書く（[diagnostic.ts L30-L52](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/diagnostic.ts#L30-L52)）。PowerShell か cmd から実行する。 | [L300-05 の「手順が失敗したとき」](../../workshops/L300-05-policy-tests/README.ja.md#手順が失敗したとき) |
| 要求された値は「Windows が評価したリクエストを表すもので、後のリクエストを表すとは限らない」（[Node dev.md L211-L212](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L211-L212)）。 | 準備の処理は、要求されたアクセスを、観察からではなくリクエストから取る（[policy_restriction.rs L129-L130](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/policy_restriction.rs#L129-L130)）。許可していないフォルダーについての観察からは、変更が 0 件になる。 | [L400-04 の手順 4](../../workshops/L400-04-dev-json-api/README.ja.md#4-出力を読む) |
| バージョン管理の設計文書は「公開済みの v1 SDK は、実験的なバックエンドを許可しない」としている（[versioning.md L584-L588](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L584-L588)）。 | 型付きの V1 API ではそのとおり。V1.Dev の JSON API は、呼び出し側の `experimental` のオプトインをそのまま渡し（[dev/index.ts L190-L194](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/dev/index.ts#L190-L194)）、準備の処理はそれがあれば実験的なバックエンドを受け付けた。 | [L400-04 の手順 4](../../workshops/L400-04-dev-json-api/README.ja.md#4-出力を読む)、[09 実験的なバックエンド](architecture/09-experimental-backends.md#v130-での実験的の意味) |
| クレートを使う側の Rust ツールチェーンを挙げたページはない。MXC が 1.93 に固定しているのは、自分のビルドのためだけ（[rust-toolchain.toml L28-L31](https://github.com/microsoft/mxc/blob/v1.3.0/src/rust-toolchain.toml#L28-L31)）。 | `microvm` 機能を有効にすると、mxc-sdk 1.3.0 は Cargo 1.100.1 ではビルドに失敗し（`failed to run custom build command for mxc-sdk v1.3.0`、`NotFound`）、Rust 1.93.1 ではビルドできた（windows-latest、2026-12-25）（[verify_nvx_runtime_signatures.rs L24-L33](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/build/verify_nvx_runtime_signatures.rs#L24-L33)）。 | [L400-08 の「手順が失敗したとき」](../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順が失敗したとき) |

### 実行ツールとその出力

| 文書の記述 | このガイドで確かめたこと | 詳しくは |
| --- | --- | --- |
| 終了についてのガイドは、タイムアウトが `script timed out after <ms>ms` と報告されるとしている（[process-termination.md L25](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/process-termination.md?plain=1#L25)）。そのエラーコードを書いた文書はない。 | タイムアウトは汎用の `backend_error` で、終了コードは -1。メッセージでは同じ文が繰り返される（`script timed out after 1000ms: script timed out after 1000ms`）（[sandbox_process.rs L703-L707](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/sandbox_process.rs#L703-L707)）（2026-12-22）。 | [10 トラブルシューティング](10-troubleshooting.md#遅い実行タイムアウト終わらない実行)、[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#タイムアウトと終了)、[09 ポリシーのレシピ集](09-policy-cookbook.md#長く動きすぎるコマンドを止める) |
| 実行ツールの文書は、ワークロードが標準入力から何を読むかを書いていない。 | `wxc-exec` は自分の標準入力をワークロードに渡すので、入力を読むコマンドはキーボードからの入力を待つ。出力をキャプチャする SDK の実行では、ファイルの終わりになる（2026-12-22）。 | [10 トラブルシューティング](10-troubleshooting.md#遅い実行タイムアウト終わらない実行)、[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#wxc-exec-を通した-stdin) |
| エラーコードの対応表では、`backend_error` は終了コード -1 になる（[mxc_error.rs L53-L61](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L53-L61)）。 | DLL の初期化に失敗した実行は、`backend_error` を出力したが、終了コードは子プロセスの状態の -1073741502（0xC0000142）だった（2026-12-22）。 | [アーキテクチャ 03](architecture/03-policy-model.md#json-から強制まで)、[10 トラブルシューティング](10-troubleshooting.md#サンドボックスの中でコマンドが失敗したとき) |
| コードのコメントは、状態を持つ操作が失敗すると「1 で終了する」としている（[main.rs L526-L530](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L526-L530)）。 | 終了コードはエラーコードで決まる。リクエストのエラーは 1、`backend_unavailable` と `backend_error` は -1（[mxc_error.rs L53-L73](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L53-L73)）。ソースから読んだもので、実行はしていない。 | — |
| 実行ツールの終了コードを一覧にした上流のページはなく、ソースにしかない（[mxc_error.rs L59-L73](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L59-L73)）。 | タイムアウトは `backend_error` で、終了コードは -1（Linux では 255、Windows の Node.js では 4294967295）。ほかの MXC のエラーは 1 で終了する。ワークロード自身が 1 で終了したときと同じなので、両者を区別できるのは stderr の JSON のエンベロープだけ（[script_runner.rs L144-L162](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L144-L162)）（2026-12-26）。 | [10 トラブルシューティング](10-troubleshooting.md#まず何が失敗したかを見分ける)、[09 ポリシーのレシピ集](09-policy-cookbook.md#長く動きすぎるコマンドを止める) |

### リクエストとポリシー

| 文書の記述 | このガイドで確かめたこと | 詳しくは |
| --- | --- | --- |
| ポリシーのリファレンスは、スキーマに合ったリクエストでも、それを強制できないバックエンドやホストに拒否されることがあるとしている（[policy.md L14-L15](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L14-L15)）。 | ProcessContainer のプロキシの規則は共通のパーサーが確かめ、`malformed_request` として失敗する。メッセージは `ProcessContainer runtimeConfig.networkProxy requires network.ingress.default='allow'`（[network_parser.rs L376-L381](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/network_parser.rs#L376-L381)）。 | [アーキテクチャ 02](architecture/02-contracts-and-schemas.md#実行の前に拒否されるリクエスト)、[L200-02 の手順 3](../../workshops/L200-02-network-policy/README.ja.md#3-出力を読む) |
| MXC がリクエストのパスの中の環境変数を展開しないことを書いた文書はない。 | `readonlyPaths` の `%USERPROFILE%\mxc-lab\work` は `policy_validation`（`expected a fully qualified Windows filesystem path`）で拒否された。`cwd` の `%USERPROFILE%` は拒否されず、コマンドは `C:\WINDOWS\System32` で起動した（2026-12-22）。完全なパスを書く。 | [10 トラブルシューティング](10-troubleshooting.md#mxc-がリクエストを拒否したとき)、[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#検証した内容) |
| ProcessContainer のネットワークのガイドは、DNS 名のルールは対象外だとしか書いておらず（[networking.md L266-L279](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L266-L279)）、名前がどう解決されるかは書いていない。 | 2 つのアドレスへの TCP 443 だけを許可するルールでも、ほかのホスト名は解決できた（その後、curl は接続に失敗した）。一方で、`nslookup` はタイムアウトした（2026-12-23）。Windows では、名前解決は開いているものとして扱う。Bubblewrap にはポート 53 のルールが必要。 | [L200-02 のパート 3](../../workshops/L200-02-network-policy/README.ja.md#パート-3-ホスト名と-dns)、[03 封じ込め方式の選び方](03-choosing-containment.md#見落としやすい点)、[アーキテクチャ 04](architecture/04-processcontainer.md#ネットワーク) |
| ネットワークのガイドは、MXC が `HTTP_PROXY`、`HTTPS_PROXY` と「その小文字版」を設定するとしている（[networking.md L29-L31](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L29-L31)）。 | MXC が設定するのは、大文字の 2 つの名前だけ（[environment.rs L132-L141](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/environment.rs#L132-L141)）。Windows では名前の大文字と小文字を区別しないので、cmd.exe、Node.js、curl では小文字の名前でも参照できた（2026-12-23）。 | [L200-02 のパート 6](../../workshops/L200-02-network-policy/README.ja.md#パート-6-自作の許可リスト式プロキシ)、[アーキテクチャ 04](architecture/04-processcontainer.md#ネットワーク) |
| ポリシーのリファレンスは、`networkProxy` を 1 つの設定として説明し、ProcessContainer で必要な内向きの設定と `hostLoopback` を挙げている（[policy.md L110-L114](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L110-L114)）。Bubblewrap がそれらを拒否することは書いていない。 | Bubblewrap は内向きの `allow` を拒否する（[bubblewrap-backend.md L859-L869](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L859-L869)）ので、Windows と Linux の両方で使えるプロキシのポリシーは 1 つもない。OS ごとに選ぶ（2026-12-23）。 | [L200-02 のパート 6](../../workshops/L200-02-network-policy/README.ja.md#パート-6-自作の許可リスト式プロキシ) |
| それぞれのバックエンドが、もう一方の OS 用のプロキシのポリシーをどう報告するかを書いた文書はない。 | Windows は解析中に `malformed_request` として拒否し（[network_parser.rs L376-L381](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/network_parser.rs#L376-L381)）、Bubblewrap は `backend_error` として拒否する。メッセージは `Bubblewrap: network.ingress.default='allow' is not supported.`（[bwrap_command.rs L624-L629](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L624-L629)）（2026-12-23）。 | [L200-02 の手順 3](../../workshops/L200-02-network-policy/README.ja.md#3-出力を読む)、[アーキテクチャ 02](architecture/02-contracts-and-schemas.md#実行の前に拒否されるリクエスト) |
| `enumeratePaths` は「プロセスが、ファイルの内容を読まずに問い合わせたり列挙したりできるパス」（[schema.md L573](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L573)）。 | 指定したフォルダーのサブフォルダーも一覧できたが、親フォルダーはできなかった。ファイルの内容は読めないままだった。指定したフォルダーでも `dir` は `Access is denied.` で失敗し、`for %f in (*)` は動いた。 | [L300-01 の手順 4](../../workshops/L300-01-learning-mode/README.ja.md#4-ポリシーを変えてもう一度実行する) |
| `readwritePaths` は「プロセスが読み書きできるパス」（[schema.md L549](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L549)）。 | ProcessContainer では、まだ存在しないファイルに読み書きを許可しても、ワークロードはそのファイルを作れない。ファイルができた後なら書き込める。代わりにフォルダーを許可する。 | [L300-01 の手順 3](../../workshops/L300-01-learning-mode/README.ja.md#3-出力を読む) |
| ランタイムのプロキシは「呼び出し側が管理する HTTP/S のエンドポイントで、宛先のフィルターはすべてプロキシが担う」（[schema.md L151-L157](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L151-L157)）。シークレットの扱いをどこが担うかを書いた文書はない。 | MXC v1.3.0 には、資格情報の注入もマスキングもない。Copilot SDK のサンドボックスは、それを自分のプロキシで行う。MXC だけを使う場合は、ホストがそのプロキシを作る。 | [L400-03 の手順 6](../../workshops/L400-03-credential-proxy/README.ja.md#6-copilot-sdk-の資格情報のマスキングと比べる) |
| Windows のプロキシだけを通す外向きの通信は「強制の度合いがもっとも低い展開方法」（[networking.md L179-L180](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L179-L180)）。Linux では、直接の通信は「外向きのチェーンで破棄される」（[bubblewrap-backend.md L1034-L1036](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1034-L1036)）。 | プロキシを迂回する接続は、Windows ではすぐに失敗した（curl の終了コード 7）が、Linux ではクライアントのタイムアウトまで待った（終了コード 28）。「強制の度合いがもっとも低い」という記述は、プロキシのエンドポイントをどのホストのプロセスが持っているかを Windows が確かめられないことを指しており（同じ行）、ほかの外向きの通信が通るという意味ではない。 | [L400-03 の手順 4](../../workshops/L400-03-credential-proxy/README.ja.md#4-出力を読む) |
| `services` のエントリーが空か false なら権限は増えないが、「`services` セクションがあれば、どんなものでも … PSEC 1.3 が必要」（[schema.md L105-L109](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L105-L109)）。 | このセクションを、空でも常に書くホストでは、PSEC 1.3 がないとすべての作成が失敗する（`backend_unavailable`）。セクションは、許可するときだけ書く。 | [L400-04 の手順 4](../../workshops/L400-04-dev-json-api/README.ja.md#4-出力を読む) |
| IT 管理者向けの Learn の MXC のページは、MXC のマシン全体のポリシーの値のどちらにも触れていない。 | MXC は `HKLM\SOFTWARE\Policies\Mxc` の下の `AllowTelemetry` と `WslcAllowedImageRegistries` を読む（[telemetry.md L44](https://github.com/microsoft/mxc/blob/v1.3.0/docs/telemetry.md?plain=1#L44)、[wslc-registry-allowlist-policy.md L9-L15](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-registry-allowlist-policy.md?plain=1#L9-L15)）。v1.3.0 には ADMX ファイルが付属しないので、値を直接設定する（2026-12-26 に読んだ。実行はしていない）。 | [07 企業での管理](07-enterprise-governance.md#mxc-のマシン全体のポリシー) |

### ProcessContainer

| 文書の記述 | このガイドで確かめたこと | 詳しくは |
| --- | --- | --- |
| スキーマのリファレンスは、PSEC が `LOCALAPPDATA` をコンテナーのプロファイルのパスに置き換えることがある、としか書いていない（[schema.md L531-L533](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L531-L533)）。 | 実行ごとに、`%LOCALAPPDATA%\Packages\sandbox.{GUID}\AC\Temp` の下に、専用で書き込める `TEMP` が用意された。ファイルを書いて読み戻すことはできたが、一覧も削除もできず、実行の後にはフォルダーがなくなっていた（2026-12-21）。 | [アーキテクチャ 04](architecture/04-processcontainer.md#専用の一時フォルダー)、[09 ポリシーのレシピ集](09-policy-cookbook.md#コマンドに必要な変数だけを渡す) |
| ポリシーのリファレンスは、`cwd` を省略すると、各バックエンドが「自分で使える既定値」を選ぶ、としか書いていない（[policy.md L53](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L53)）。 | ProcessContainer は、最初に許可したフォルダーを使い、なければ `C:\` を使う（[working_directory.rs L19-L21](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/working_directory.rs#L19-L21)）。コンテナーは `C:\` を読めないので、`cmd.exe` は `The current directory is invalid.` と出力した（2026-12-22）。 | [10 トラブルシューティング](10-troubleshooting.md#サンドボックスの中でコマンドが失敗したとき)、[09 ポリシーのレシピ集](09-policy-cookbook.md#よくある落とし穴)、[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#wxc-exec-を通した-stdin) |
| ポリシーのリファレンスは、使えない `cwd` はフォールバックせずに失敗するとしている（[policy.md L53](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L53)、[schema.md L470-L472](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L470-L472)）。 | ProcessContainer では、存在しない `cwd`、相対パスの `cwd`、`%USERPROFILE%` を含む `cwd` は、どれも失敗しなかった。コマンドは `C:\WINDOWS\System32` で起動し、終了コードは 0（[working_directory.rs L4-L13](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/working_directory.rs#L4-L13)）（2026-12-22）。 | [10 トラブルシューティング](10-troubleshooting.md#サンドボックスの中でコマンドが失敗したとき)、[アーキテクチャ 03](architecture/03-policy-model.md#封じ込めに影響するプロセスの設定)、[09 ポリシーのレシピ集](09-policy-cookbook.md#よくある落とし穴) |
| スキーマのリファレンスは、`readwritePaths` と `deniedPaths` の両方にあるフォルダーは扱っているが、`readonlyPaths` と `readwritePaths` の両方にある場合は扱っていない（[schema.md L595-L605](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L595-L605)）。 | 両方のリストにあるフォルダーは、ProcessContainer では読み取り専用になり、書き込みは拒否された（2026-12-22）。これが保証された動作かどうかを書いた文書はない。 | [アーキテクチャ 03](architecture/03-policy-model.md#パスが重なるとき) |
| 既定の UI のポリシー（`ui.disable: true`）では PowerShell が起動できないことを書いた文書はない。 | PowerShell は DLL の初期化に失敗した（0xC0000142）。呼び出し側でエラーのダイアログが有効なときは、代わりにタイムアウトまで止まったままになった。`ui.disable: false` では動いたが、17〜27 秒かかった（2026-12-21〜23）。 | [アーキテクチャ 04](architecture/04-processcontainer.md#ワークロードとしての-powershell)、[10 トラブルシューティング](10-troubleshooting.md#サンドボックスの中でコマンドが失敗したとき)、[L200-03 の手順 3](../../workshops/L200-03-ui-policy/README.ja.md#3-ui-セクションなしで-uiprobe-を実行する) |
| スキーマのリファレンスは、ProcessContainer が UI を「ジョブオブジェクトの UI の制限と、Win32k の緩和策によって」強制するとしている（[schema.md L683-L685](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L683-L685)）。 | v1.3.0 の MXC は、UI のマスクを、コンテナーの仕様の `ui_restrictions` として PSEC に渡す（[base_container_helpers.rs L44-L61](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_helpers.rs#L44-L61)）。MXC 自身のジョブオブジェクトは、プロセスツリーを終了させるためのもの。 | [アーキテクチャ 04](architecture/04-processcontainer.md#ui) |
| コードのコメントは、UI のマスクは OS のビルドが対応するものに絞り込まれるとしている（[job_object.rs L264-L270](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/job_object.rs#L264-L270)）。 | その関数を使うのはテストだけで、起動の経路は絞り込んでいないマスクを渡す（[base_container_helpers.rs L46-L51](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_helpers.rs#L46-L51)）。対応しているどのビルドにも両方のフラグがあるので、実際の影響はない。 | [アーキテクチャ 04](architecture/04-processcontainer.md#ui) |
| DLL の初期化に失敗したときのヒントは、SDK の SandboxPolicy に `ui.allowWindows: true` を勧めている（[launch_diagnostics.rs L234-L244](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/launch_diagnostics.rs#L234-L244)）。 | v1.3.0 のどの SDK にも `allowWindows` はなく、フィールドは `disable`（.NET では `Disable`）（[types.md L205-L215](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L205-L215)）。どの SDK でも `ui.disable: false` を設定する（2026-12-23）。 | [L200-03 の手順 3](../../workshops/L200-03-ui-policy/README.ja.md#3-ui-セクションなしで-uiprobe-を実行する)、[10 トラブルシューティング](10-troubleshooting.md#サンドボックスの中でコマンドが失敗したとき) |
| UI のポリシーの草案は、`isolation`、`desktopSystemControl`、`systemSettings`、`ime` を `ui` の直下に置いている（[UIPolicy_Schema.md L42-L60](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L42-L60)）。 | v1.3.0 はこれらを `processContainer.ui` に置くことを求め（[schema.md L696-L699](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L696-L699)）、平らな形は `malformed_request` で拒否する。メッセージは "unknown field `isolation`, expected one of `disable`, `clipboard`, `injection`"（2026-12-23）。 | [L200-03 の手順 9](../../workshops/L200-03-ui-policy/README.ja.md#9-mxc-が拒否するリクエストを見る)、[L200-03 の手順 5](../../workshops/L200-03-ui-policy/README.ja.md#5-アトムとウィンドウを分離する) |
| スキーマのリファレンスの UI の表は、許可する側の値でも拒否されることがあるとは書いていない（[schema.md L677-L681](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L677-L681)）。ほかの部分が「それでも拒否することがある」と書いているのは草案だけ（[UIPolicy_Schema.md L102](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L102)）。 | もっとも許可する値にしても、クリップボード、デスクトップ、システムパラメーター、ディスプレイの呼び出しはアクセス拒否で失敗し、注入した入力は記録されなかった（2026-12-23）。それぞれをどの部分が拒否しているかを書いた文書はない。 | [L200-03 の手順 4](../../workshops/L200-03-ui-policy/README.ja.md#4-uidisable-false-で-gui-のサブシステムを許可する)、[アーキテクチャ 03](architecture/03-policy-model.md#ui) |
| `injection` が false のとき、MXC は「`SendInput` による合成入力の注入をブロックする」（[UIPolicy_Schema.md L203-L204](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L203-L204)）。ブロックされた呼び出しがワークロードからどう見えるかは書いていない。 | `SendInput` は成功したかのように 1 を返したが、入力はセッションに届かなかった（2026-12-23）。ジョブの制限と UIPI のどちらが落としたのかは突き止めていない。 | [L200-03 の手順 7](../../workshops/L200-03-ui-policy/README.ja.md#7-入力を注入する) |
| `clipboard` の「none」は読み書きをブロックする。「クリップボードを完全に分離する」（[UIPolicy_Schema.md L85-L102](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L85-L102)）。 | `OpenClipboard` はエラー 5 で失敗したが、`IsClipboardFormatAvailable(CF_UNICODETEXT)` は true を返した。封じ込められたプロセスでも、クリップボードにテキストがあることは分かる。 | [L200-03 の手順 4](../../workshops/L200-03-ui-policy/README.ja.md#4-uidisable-false-で-gui-のサブシステムを許可する) |
| ハンドルの分離は、ジョブの外が所有する USER ハンドルを「プロセスが見たり操作したりできないよう制限する」（[UIPolicy_Schema.md L113](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L113)）。 | `FindWindow` は、それでもホストのウィンドウのハンドルを返した。所有者の PID は 0 と読め、`PostMessage` は 1400（`ERROR_INVALID_WINDOW_HANDLE`）で失敗した。プロセスはウィンドウを見つけられるが、使うことはできない。 | [L200-03 の手順 5](../../workshops/L200-03-ui-policy/README.ja.md#5-アトムとウィンドウを分離する) |
| MXC の文書はこれに触れていない。終了コードが 0xC0000142 のとき、MXC はプログラムが起動できなかったというヒントを出す。 | 呼び出し元のウィンドウがエラーのダイアログを表示する場合（PowerShell 7、cmd）、Windows は `The application was unable to start correctly (0xc0000142)` を表示し、実行はタイムアウトで終わる（`backend_error`、`script timed out`、終了コード -1）。Node.js から実行すると、すぐに終わる。 | [04 ProcessContainer](architecture/04-processcontainer.md#ワークロードとしての-powershell)、[10 トラブルシューティング](10-troubleshooting.md#遅い実行タイムアウト終わらない実行) |
| `cwd` も許可したフォルダーもないとき、ProcessContainer は「システムドライブのルート（`%SystemDrive%\`）」で起動する（[schema.md L481](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L481)）。 | コンテナーはそのフォルダーを読めない。`cmd.exe /d /c curl.exe …` は `The current directory is invalid.` と出力し、プログラムは起動しなかった。組み込みのコマンドは動いた（2026-12-26）。`cwd` には必ず許可したフォルダーを設定する。 | [09 ポリシーのレシピ集](09-policy-cookbook.md#すべてのレシピに共通の決まり)、[10 トラブルシューティング](10-troubleshooting.md#サンドボックスの中でコマンドが失敗したとき) |
| MXC の起動時のメッセージは、`LOCALAPPDATA` について `any value will do because the Windows requirement is presence-only` と言っている（[launch_diagnostics.rs L76-L83](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/launch_diagnostics.rs#L76-L83)）。 | この値で、コンテナー専用のフォルダーと `TEMP` の場所が決まる。`LOCALAPPDATA` を許可した出力フォルダーにすると、`TEMP` は許可の中の `…\output\Packages\sandbox.{GUID}\AC\Temp` になった（2026-12-26）。本当のフォルダーを渡す。 | [09 ポリシーのレシピ集](09-policy-cookbook.md#コマンドに必要な変数だけを渡す) |

### IsolationSession

| 文書の記述 | このガイドで確かめたこと | 詳しくは |
| --- | --- | --- |
| 2 回目の start や stop は「HRESULT を返し」、それが `backend_error` に対応付けられる。2 回目のプロビジョニング解除は `stale_id` になる（[state-aware-rust.md L398-L402](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L398-L402)）。 | 2 回目の start、stop、プロビジョニング解除は、どれも成功した。プロビジョニング解除の後の start や run は `stale_id`（`The provision was not found.`）、start の前の run は `backend_error`（`No active session exists.`）になった。 | [05 IsolationSession](architecture/05-isolationsession.md#検証した内容) |
| 一時的なワークスペースは「サンドボックスのプロビジョニングを解除すると削除される」（[state-aware-rust.md L121](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L121)）。ほかに残るものに触れた文書はない。 | 開始したコンテナーは、どれもプロビジョニング解除の後に隠しフォルダー `C:\Users\<computername>_<agent>_$` を残した。管理者でないユーザーは一覧できるが開けず、削除には管理者が必要。プロビジョニングしただけのコンテナーは何も残さなかった。 | [L300-02 の片付け](../../workshops/L300-02-isolation-session/README.ja.md#片付け)、[10 トラブルシューティング](10-troubleshooting.md#残るものと片付け) |
| ライフサイクルのポリシーの拒否は「`policy_validation` を出す」（[oneshot.md L280-L284](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L280-L284)）。.NET の `ValidateProvision` は `ValidationResult` を返す。 | すべて許可ではない IsolationSession のネットワークは、Node では `malformed_request`、.NET では `ArgumentException`（`ValidateProvision` からでも）、Rust では `policy_validation` になった。 | [05 IsolationSession](architecture/05-isolationsession.md#ポリシーの制限) |

### WSLc

| 文書の記述 | このガイドで確かめたこと | 詳しくは |
| --- | --- | --- |
| 設計 1462（WSLc の組み込みプロキシ）は、まだ「Status: Proposed」となっている（[1462 README.md L5-L12](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1462-wslc-builtin-proxy/README.md?plain=1#L5-L12)）。 | 実装の PR が載っていて、v1.1.0 と v1.2.0 でプロキシは出荷された。状態の行が古い。 | [アーキテクチャ 06](architecture/06-wslc.md#設計の状態) |
| WSLc のガイドは、拒否されたリクエストは実行ログに `[WSLC][gateway]` の行として出るとしている（[wsl-container-getting-started.md L601-L602](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L601-L602)）。 | 拒否されたリクエストについて、`wxc-exec` のコンソールにそのような行は出なかった（2026-12-22）。どこに出るのかは確かめていない。 | [アーキテクチャ 06](architecture/06-wslc.md#組み込みプロキシ) |
| WSLc のガイドは、ほとんどの HTTP クライアントは `HTTPS_PROXY` と `HTTP_PROXY` を通してプロキシを使うとしている（[wsl-container-getting-started.md L570-L572](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L570-L572)）。 | `alpine` イメージの BusyBox の `wget` は、許可した HTTPS のアドレスに対して `HTTP/1.1 400 Bad Request` を受け取った。`curl` は動いた（2026-12-22）。原因は確かめていない。 | [アーキテクチャ 06](architecture/06-wslc.md#組み込みプロキシ) |
| WSLc のガイドは、プロキシは TCP を IPv4 の CIDR とポートでフィルターするとしているが（[wsl-container-getting-started.md L566](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L566)）、アドレスが複数あるサービスには触れていない。 | `api.github.com` は、実行ごとに違うアドレスに解決された（2026-12-22）。サービスが使うアドレスをすべて許可しないと、実行がときどき失敗することがある。 | [アーキテクチャ 06](architecture/06-wslc.md#組み込みプロキシ) |
| WSLc のガイドは、イメージがキャッシュにないと実行時に取得されるので、pull の手順は省けるとしている（[wsl-container-getting-started.md L116-L117](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L116-L117)）。 | 外向きの既定値が `deny` のとき、MXC はキャッシュにないイメージを `policy_validation` で拒否した。メッセージは `WSLC image '<name>' is not cached, and this sandbox's egress default is deny.`（[image.rs L986-L994](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/image.rs#L986-L994)）。先にイメージを pull する（2026-12-21）。 | [10 トラブルシューティング](10-troubleshooting.md#mxc-がリクエストを拒否したとき)、[L300-03 の「手順が失敗したとき」](../../workshops/L300-03-wslc/README.ja.md#手順が失敗したとき) |
| SDK のコメントは、3 つの軸の allow と deny を混ぜた設定（mixed posture）は「強制できないので拒否される」としている（[lifecycle-types.ts L131-L139](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/lifecycle-types.ts#L131-L139)）。 | MXC はそれを受け付け、WSLc のガイドのとおり、組み込みプロキシの後ろでサンドボックスを動かした（[wslc-state-aware.md L177-L181](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L177-L181)）。許可した宛先には届き、それ以外は 403 になった。 | [06 WSLc](architecture/06-wslc.md#組み込みプロキシ) |
| WSLc のガイドは `HTTP_PROXY`、`HTTPS_PROXY`、`NO_PROXY` を挙げている（[wsl-container-getting-started.md L557-L559](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L557-L559)）。 | MXC は、`ALL_PROXY` と `FTP_PROXY`（大文字と小文字の両方）と `NODE_USE_ENV_PROXY=1` も設定する（[proxy_env.rs L67-L76](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/proxy_env.rs#L67-L76)）。 | [L300-03 の手順 3](../../workshops/L300-03-wslc/README.ja.md#3-出力を読む) |
| キャッシュにないイメージを拒否するメッセージは `WSLC isolated provision refused` と言う（[image.rs L817-L828](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/image.rs#L817-L828)）。 | 外向きの既定値が deny なら、プロキシを通すサンドボックスでも「isolated」と言う。ソースから読んだもので、実行では見ていない。 | [L300-03 の「手順が失敗したとき」](../../workshops/L300-03-wslc/README.ja.md#手順が失敗したとき) |

### Bubblewrap と LXC

| 文書の記述 | このガイドで確かめたこと | 詳しくは |
| --- | --- | --- |
| Bubblewrap のガイドは、「最小限の」`/tmp` を用意するとしか書いていない（[bubblewrap-backend.md L256](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L256)）。 | `/tmp` は専用で、開始時は空で、書き込めた。`/dev/shm` も同じだった。どちらもホストからは見えなかった。`/var/tmp` は拒否され、`TMPDIR` は設定されていなかった（2026-12-21、Ubuntu 24.04、bwrap 0.9.0）。 | [02 基本概念](02-core-concepts.md#既定で拒否とバックエンドが用意するもの) |
| Bubblewrap のガイドの比較表は、LXC には root が必要としていて（[bubblewrap-backend.md L1210-L1217](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1210-L1217)）、クレートの文書も同じ（[lib.rs L49-L50](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/lib.rs#L49-L50)）。 | v1.2.0 から LXC のコンテナーは特権なしで動き、LXC のガイドは、ホストを準備した後なら、`network` セクションのないポリシーを root 以外で実行できるとしている（[lxc-backend.md L37-L45](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L37-L45)）。 | [アーキテクチャ 07](architecture/07-linux-backends.md#bubblewrap-と-lxc-の比較) |
| Bubblewrap と LXC が、どんなときにサンドボックスにネットワークをまったく与えないかを比べた文書はない。 | Bubblewrap は `egress` だけで決める（[bwrap_command.rs L569-L586](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L569-L586)）。LXC は、内向きの既定値と `hostLoopback` も見る（[network_iptables.rs L32-L50](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/network_iptables.rs#L32-L50)）。 | [アーキテクチャ 07](architecture/07-linux-backends.md#bubblewrap-と-lxc-の比較)、[アーキテクチャ 07 のネットワークのフィルター](architecture/07-linux-backends.md#ネットワークのフィルター) |
| LXC のガイドは、コンテナーにどのケーパビリティが残るかを書いていない。 | MXC は開始のたびに `net_admin` と `net_raw` を取り除くので、ワークロードは自分のファイアウォールを変えられない（[network_startup.rs L19-L27](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/network_startup.rs#L19-L27)）。 | [アーキテクチャ 07](architecture/07-linux-backends.md#ネットワークのフィルター) |
| ユーザー向けのガイドは AppArmor に触れていない。`kernel.apparmor_restrict_unprivileged_userns` を挙げているのは、使えるかどうかの確認と、プロキシモードのエラーだけ。 | Ubuntu 24.04 では、外向きをすべて遮断したポリシーが `could not read the sandbox's capabilities … Failed RTM_NEWADDR: Operation not permitted` で失敗し、原因が見えない。プロキシモードは `unshare` で失敗し、AppArmor の名前を出す。 | [L300-04 の「手順が失敗したとき」](../../workshops/L300-04-linux-backends/README.ja.md#手順が失敗したとき)、[10 トラブルシューティング](10-troubleshooting.md#linux-のホスト) |
| ID マップのないコンテナーを拒否するメッセージは、`main` の LXC のガイドにリンクしている（[lxc_container.rs L528-L534](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_container.rs#L528-L534)）。 | v1.3.0 の利用者は、いまの `main` のページにたどり着く。代わりに、タグの時点のガイド [lxc-backend.md L76-L96](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L76-L96) を読む。 | [L300-04 の「手順が失敗したとき」](../../workshops/L300-04-linux-backends/README.ja.md#手順が失敗したとき) |
| LXC のガイドは、`chmod o+x ~` を root なしで実行する場合にだけ挙げている（[lxc-backend.md L66-L74](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L66-L74)）。 | root と ID マップを使う場合でも、「その他」の実行権限がないホームフォルダーの下を許可すると、`safe_mount: 1220 Permission denied - Failed to mount …` で失敗した。コンテナーの root は従属 ID だから。 | [L300-04 の前提条件](../../workshops/L300-04-linux-backends/README.ja.md#前提条件) |
| LXC のガイドは、開始の失敗がどう報告されるかを書いていない。 | SDK が報告するのは `Received container state "ABORTING" instead of "RUNNING"` だけ。`lxc-exec` は `lxc-start` 自身のエラーをそのまま伝える。原因を見るには、同じリクエストを `lxc-exec` で実行する。 | [07 Linux のバックエンド](architecture/07-linux-backends.md#ファイルシステムのポリシーとマウントの設定) |
| LXC の前提条件は、カーネル、LXC、BusyBox、root を挙げている（[lxc-backend.md L37-L45](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L37-L45)）。ホストの FORWARD チェーンやフォルダーの権限には触れていない。 | 使えるかどうかの確認は、その後に失敗したホストでも警告を出さなかった。Docker の FORWARD DROP の後ろでは、許可した宛先に、エラーもなく届かなかった。 | [L300-04 の前提条件](../../workshops/L300-04-linux-backends/README.ja.md#前提条件) |
| MXC は、コンテナーを破棄するときにアドレスの予約を削除し、`lxc-net` の予約の仕組みを有効にする（[lxc-backend.md L113-L123](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L113-L123)）。何が残るかは書いていない。 | ホストには、予約の設定（`/var/lib/mxc-lxc-network`、`/etc/lxc/dnsmasq.conf` の 1 行、`/etc/default/lxc` の `LXC_DHCP_CONFILE`）、ダウンロードしたイメージ、AppArmor が有効なホストではコンテナーごとに 1 つの AppArmor のプロファイルが残る。 | [L300-04 の片付け](../../workshops/L300-04-linux-backends/README.ja.md#片付け) |
| 拒否したファイルは「`/dev/null` でマスクされる」（[bubblewrap-backend.md L474](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L474)）とあり、空のファイルとして読めるように思える。 | 拒否したファイルを開くと、`Permission denied` で失敗する（終了コード 1）。`/dev/null` が、デバイスにアクセスできないマウントの上にバインドされているため。結果は Windows（`Access is denied.`）と同じで、空のファイルのように思わせるのは書き方だけ。 | [07 Linux のバックエンド](architecture/07-linux-backends.md#ファイルシステムのポリシーとマウント) |
| Bubblewrap のトラブルシューティングの表は、`not installed or not on PATH` と `requires 'slirp4netns' on PATH` を挙げている（[bubblewrap-backend.md L1263-L1264](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1263-L1264)）。 | MXC は、`/usr/bin` など 6 つの決まったフォルダーも探す（[host_tools.rs L10-L17](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/host_tools.rs#L10-L17)）。`PATH=/nonexistent` でも、`PATH` に `slirp4netns` がなくても、実行は成功した（WSL2、2026-12-26）。 | [10 トラブルシューティング（Linux のホスト）](10-troubleshooting.md#linux-のホスト) |
| 相対パスのエントリーは「MXC の作業ディレクトリから解決される」（[bubblewrap-backend.md L514-L519](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L514-L519)）。スキーマが相対パスを拒否するのは ProcessContainer だけ（[schema.md L579-L585](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L579-L585)）。 | 存在しない相対パスを指定すると、出るのは `backend_error` の `could not read the sandbox's capabilities from /proc/<pid>/status` と終了コード 255 だけで、パスが出てくるのは bwrap 自身の stderr の行だけ。`--dry-run` は警告を出して通る（WSL2、2026-12-26）。 | [10 トラブルシューティング](10-troubleshooting.md#mxc-がリクエストを拒否したとき) |
| Bubblewrap、LXC、WSLC が適用の直前に行う確認では、「存在しないパスは飛ばす」（[schema.md L609-L614](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L609-L614)）。 | Bubblewrap では、存在しない完全なパスを `readonlyPaths` か `readwritePaths` に書くと、実行が止まった。`bwrap: Can't find source path <path>: No such file or directory` の後に `backend_error` が出て、終了コードは 255。MXC の確認はパスを通したが、`bwrap` がマウントできなかった。`--dry-run` は `the backend may fail at mount time` という警告を出して通す（[config_parser.rs L1211-L1226](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1211-L1226)）（WSL2、2026-12-26）。 | [10 トラブルシューティング](10-troubleshooting.md#mxc-がリクエストを拒否したとき) |

### Learning Mode

| 文書の記述 | このガイドで確かめたこと | 詳しくは |
| --- | --- | --- |
| [Microsoft Learn の Learning Mode のページ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/learning-mode#plan-for-capture-prerequisites)は、MXC が昇格したヘルパー `plm.exe` を起動して、WPR のトレースを記録するとしている。 | v1.3.0 には WPR の経路がない。MXC 自身のガイドは、WPR のキャプチャへのフォールバックはないとしている（[learning-mode.md L148-L152](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L148-L152)）。キャプチャには、PSEC のネイティブの Learning Mode 対応が必要。 | [アーキテクチャ 11](architecture/11-learning-mode-internals.md#ネイティブのキャプチャに必要なもの) |
| `wxc-exec` とワイヤの型のコードコメントは、いまも WPR のトレースのパイプラインを説明している（[main.rs L1339-L1340](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1339-L1340)、[wire.rs L136-L141](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/wire.rs#L136-L141)）。 | MXC 自身のガイドは、WPR のキャプチャはないとしている（[learning-mode.md L148-L152](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L148-L152)）。v1.1.0 で削除された。コメントが古い。 | [アーキテクチャ 11](architecture/11-learning-mode-internals.md#ネイティブのキャプチャに必要なもの) |
| Learning Mode の文書は、提案されるポリシーがどれだけ広くなりうるかを警告していない。 | 作業フォルダーがユーザープロファイルの下にあると、`Adjusted_audit.json` は、2 回の実行で、読み取り専用の `C:\Users` と、読み書き可能な `C:\WINDOWS` を加えた（2026-12-22）。使う前に見直す。 | [アーキテクチャ 11](architecture/11-learning-mode-internals.md#検証した内容)、[09 ポリシーのレシピ集](09-policy-cookbook.md#実行の記録からポリシーを作る)、[L300-01 の手順 5](../../workshops/L300-01-learning-mode/README.ja.md#5-wxc-exec-にポリシーを提案させる) |
| Learning Mode のガイドは、Adjusted の設定を例外なしで説明している（[learning-mode.md L100-L113](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L100-L113)）。 | `wxc-exec --audit` は、実行したフォルダーとその下についての拒否を、すべて除外する（[config_inputs.rs L25-L27](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/audit/config_inputs.rs#L25-L27)）。プロジェクトのフォルダーから実行すると、提案はそこに何も許可しなかった。別のフォルダーから実行する。 | [L300-01 の手順 5](../../workshops/L300-01-learning-mode/README.ja.md#5-wxc-exec-にポリシーを提案させる)、[11 Learning Mode の内部](architecture/11-learning-mode-internals.md#adjusted_json-の作り方) |
| Learn には「Learning Mode は現在、Windows の MXC ProcessContainer で動くワークロードで使える」とある（[Learning Mode で MXC のポリシーを調整する](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/learning-mode)）。 | MXC には macOS の Seatbelt の Learning Mode もあり、`mxc-exec-mac` か V1.Dev の JSON API から、`1.1.0-alpha` のリクエストで使う（[seatbelt-backend.md L412-L420](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L412-L420)）。型付きの V1 API については、Learn のページは正しい。 | [07 企業での管理](07-enterprise-governance.md#段階的な展開) |

### ライフサイクル

| 文書の記述 | このガイドで確かめたこと | 詳しくは |
| --- | --- | --- |
| スキーマのリファレンスは「IsolationSession は公開済みの `0.9.0-alpha` を使う」とし、WSLC は `0.9.0-alpha` か開発用の `1.1.0-alpha` を使うとしている（[schema.md L746-L751](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L746-L751)）。次の段落では、`0.9.0-alpha` と `1.0.0` のどちらも「作成して実行する JSON リクエストと、IsolationSession と WSLC のライフサイクルの JSON リクエストを記述する」としている（[schema.md L753-L755](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L753-L755)）。 | `"version": "1.0.0"` のライフサイクルのリクエストは動いた。L300-02（IsolationSession）と L300-03（WSLc）のプロビジョニングのファイルは 2026-12-24 に実行でき、2026-12-26 にも `wxc-exec --operation provision --dry-run` が IsolationSession のファイルを受け付けた。 | [L300-02 の手順 4](../../workshops/L300-02-isolation-session/README.ja.md#4-コンテナーを残してもう一度実行する)、[L300-03 の手順 4](../../workshops/L300-03-wslc/README.ja.md#4-コンテナーを残してもう一度実行する)、[チートシート](reference/cheat-sheet.md#このページのための実行) |
| スキーマのリファレンスは、ライフサイクルに対応するバックエンドは「現在」`isolation_session`、`windows_sandbox`、`wslc` だとしている（[schema.md L791-L793](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L791-L793)）。 | MicroVM と W365 for Agents にも、実験的なバックエンドとしてライフサイクルの操作がある（[nvx.md L144-L145](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L144-L145)、[w365agents-backend.md L12-L14](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L12-L14)）。 | [アーキテクチャ 10](architecture/10-lifecycle-and-io.md#ライフサイクルに対応するバックエンド)、[アーキテクチャ 09](architecture/09-experimental-backends.md#この-pc-で観察したこと) |
| ライフサイクルのアーキテクチャは、一時的な実行だけのバックエンドに対する状態を持つ呼び出しには `unsupported_phase` を挙げている（[container-lifecycle.md L925-L926](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L925-L926)）。 | ProcessContainer のリクエストでプロビジョニングすると、`malformed_request` が返った。メッセージは `Unsupported containment for provision phase`（[config_parser.rs L230](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L230)）（2026-12-22）。 | [10 トラブルシューティング](10-troubleshooting.md#mxc-がリクエストを拒否したとき)、[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#processcontainer-に対するライフサイクルのフェーズ) |
| 「このビルドに含まれていないバックエンド」は `unsupported_containment` になる（[versioning.md L885](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L885)）。 | それらの機能なしでビルドした場合、WSLc と IsolationSession のライフサイクルの操作は、検証も含めて `backend_unavailable` を返す（[state_aware.rs L37-L51](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/state_aware.rs#L37-L51)）。ワンショットの実行は `unsupported_containment` を返す。 | [01 全体像とレイヤー](architecture/01-overview-and-layers.md#バックエンドのレジストリとバックエンドの選択)、[L200-05 の手順 3](../../workshops/L200-05-pre-run-checks/README.ja.md#3-出力を読む) |
| Windows Sandbox のガイドは、ライフサイクルの `start` の出力が開いたままになることを書いていない。 | `wxc-exec --operation start` は VM の準備ができると終了するが、それが起動したデーモンが stdout と stderr を引き継ぐ（[state_aware.rs L515-L523](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L515-L523)）。出力を最後まで読む呼び出し側は、`stop` まで待つことになる（2026-12-25）。代わりに、プロセスの終了を待つ。 | [L400-07 の手順 6](../../workshops/L400-07-windows-sandbox/README.ja.md#手順-6ライフサイクルの段階を通して-1-つの-vm-を保つ) |
| 「Stop は `STOP` を送り、デーモンと VM の終了を待って、レコードを `Provisioned` に戻す」（[windows-sandbox-reference.md L211-L212](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L211-L212)）。 | コードは `Stopped` を書く（[state_aware.rs L923](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L923)）。2 回目の `stop` は `already_stopped`（`sandbox wsb:… is already stopped`）を返し、`start` の前の `stop` は `sandbox wsb:… is not started` を返す（2026-12-25）。 | [L400-07 の手順 6](../../workshops/L400-07-windows-sandbox/README.ja.md#手順-6ライフサイクルの段階を通して-1-つの-vm-を保つ) |
| 「exec が失敗すると … デーモンは保持しているゲストのスロットを使えないものとして記録する」「その後の exec はすべてすぐに失敗する」（[windows-sandbox-reference.md L195-L201](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L195-L201)）。 | `process.timeout` に達した exec は `execution failed: process timed out after 5000ms` で失敗したが、次の exec は動いた（2026-12-25）。スロットを使えないものにするのは、ブリッジの障害か、ホストのウォッチドッグ（タイムアウト + 30 秒）だけ（[control_server.rs L389-L418](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/windows_sandbox_daemon/control_server.rs#L389-L418)）。 | [L400-07 の手順 6](../../workshops/L400-07-windows-sandbox/README.ja.md#手順-6ライフサイクルの段階を通して-1-つの-vm-を保つ) |
| 上流は、残った `vmmem*` プロセスが「新しい起動を妨げない」としか書いていない（[windows-sandbox-reference.md L256-L257](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L256-L257)）。 | `stop` と `deprovision`（終了コード 0）の後も、VM のプロセスが動いている約 5.5〜11 分の間、マップしたホストのフォルダーは使用中のままで、削除は EBUSY で失敗した（2026-12-26）。マップしたフォルダーは、それらのプロセスが終わってから削除する。 | [L400-07 の片付け](../../workshops/L400-07-windows-sandbox/README.ja.md#片付け)、[10 トラブルシューティング](10-troubleshooting.md#残るものと片付け) |

### 実験的なバックエンド

| 文書の記述 | このガイドで確かめたこと | 詳しくは |
| --- | --- | --- |
| MicroVM のガイドは、ワークロードを実行する前に、オプション機能 `HypervisorPlatform` を有効にして再起動するよう書いている（[nvx.md L21-L24](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L21-L24)）。 | Hyper-V が有効で `HypervisorPlatform` が無効なホストで、MicroVM も Hyperlight も動いた（2026-12-21）。WHP はそれでも使われていた。MXC は `winhvplatform.dll` が読み込めるかどうかしか確かめない（[run.rs L415-L431](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L415-L431)）。WHP が不要という意味ではない。 | [アーキテクチャ 09](architecture/09-experimental-backends.md#この-pc-で観察したこと)、[L400-08 の前提条件](../../workshops/L400-08-microvm-hyperlight/README.ja.md#前提条件) |
| README のバックエンドの表は、Hyperlight を Windows でだけ実験的としている（[README.md L55-L59](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L55-L59)）。 | バックエンドのレジストリは、Hyperlight を Windows でも Linux でも実験的としている（[backend_registry.rs L63-L67](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L63-L67)）ので、Linux での実行にも実験的な機能のオプトインが必要。 | [01 MXC とは](01-what-is-mxc.md#mxc-でのコンテナーの意味)、[アーキテクチャ 09](architecture/09-experimental-backends.md#この-pc-で観察したこと) |
| バージョン管理の文書は、実験的なフラグで許可されるバックエンドとして、MicroVM、Hyperlight、Windows Sandbox を挙げている（[versioning.md L573-L576](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L573-L576)）。 | W365 for Agents も実験的で、このフラグが必要（[backend_registry.rs L88-L94](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L88-L94)、[w365agents-backend.md L23](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L23)）。 | [アーキテクチャ 09](architecture/09-experimental-backends.md#v130-での実験的の意味) |
| 機能の追加のガイドは、公開済みの v1 SDK は「実験的な機能を決して許可しない」としている（[authoring-a-new-feature.md L155-L158](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/authoring-a-new-feature.md?plain=1#L155-L158)。[versioning.md L584-L588](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L584-L588) も同じ）。 | 型付きの V1 API ではそのとおり。同じパッケージにある V1.Dev の JSON API は、実験用のオプションを渡す（[MxcContainer.cs L26-L27](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/Dev/MxcContainer.cs#L26-L27)、[api-reference/README.md L18-L22](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/README.md?plain=1#L18-L22)）。 | [アーキテクチャ 09](architecture/09-experimental-backends.md#v130-での実験的の意味)、[L400-04 の手順 4](../../workshops/L400-04-dev-json-api/README.ja.md#4-出力を読む)、[アーキテクチャ 13](architecture/13-walking-through-the-source.md#機能が追加される流れ) |
| Windows Sandbox のガイドは、最初の起動が遅いことに触れていない。ゲストはログオンの後に `bootstrap.cmd` を実行し（[vm.rs L97-L99](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/vm.rs#L97-L99)）、MXC はそれを 360 秒待つ（[rendezvous.rs L13](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/rendezvous.rs#L13)）。 | 機能を有効にした後の最初の起動には数分かかり、サンドボックスのウィンドウはログオンの前に切断され、592.7 秒後に `rendezvous failed … after 360s` で実行が失敗した。3 回の起動のうち、ゲストまで届いたのは 1 回で、原因は分からなかった。もう一度実行する。 | [L400-07 の手順 5](../../workshops/L400-07-windows-sandbox/README.ja.md#手順-5使い捨ての-vm-でプローブを実行する)、[10 トラブルシューティング](10-troubleshooting.md#遅い実行タイムアウト終わらない実行) |
| 「作成して実行の stdin はバッファーされ、上限は 64 MiB」（[windows-sandbox.md L205](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L205)）。stdin を閉じることや、`wxc-exec` を最後まで終わらせることを、ホストに求める記述はない。 | 実行はコマンドを始める前に stdin をすべて読むので、stdin を開いたままにしたランナーはいつまでも待った。そこで `wxc-exec` を強制終了すると、VM が動いたまま残った。stdin を閉じ、切り離した状態で起動し、終了を待つ。 | [L400-07 の手順 5](../../workshops/L400-07-windows-sandbox/README.ja.md#手順-5使い捨ての-vm-でプローブを実行する)、[手順 7](../../workshops/L400-07-windows-sandbox/README.ja.md#手順-7mxc-の破棄と回復のしくみを読む) |
| 回収は、所有が証明された、取り残された VM を破棄し、残った `vmmem*` プロセスは「新しい起動を妨げない」（[windows-sandbox-reference.md L245-L257](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L245-L257)）。 | 回収の後、古い実行のフォルダーは、後の実行が削除するまで（120 秒後）空のまま残り、`vmmemWindowsSandbox` は、Windows が VM を停止するまで約 6 分残った。 | [L400-07 の手順 5](../../workshops/L400-07-windows-sandbox/README.ja.md#手順-5使い捨ての-vm-でプローブを実行する) |
| Windows Sandbox の VM は、ログオンセッションごとに 1 つしか動かず、MXC は「証明のない VM」には手を付けない（[windows-sandbox.md L91-L94](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L91-L94)）。ほかのツールが起動したサンドボックスもこれに含まれることを、ガイドは書いていない。 | ほかのツールが起動したサンドボックス（たとえば `wsb.exe` で起動したもの）があると、MXC は起動を拒否する。実行の前に `WindowsSandbox*` と `wsb.exe` のプロセスを確かめ、あれば待つ。ほかのツールのサンドボックスは決して閉じない。 | [L400-07 の前提条件](../../workshops/L400-07-windows-sandbox/README.ja.md#前提条件) |
| 作成して実行で出力をキャプチャすると書いているのは、NVX のガイドだけ（[nvx.md L101](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L101)）。WSLc と Windows Sandbox のガイドは、`wxc-exec` が出力をその場で表示するかどうかを書いていない。 | `wxc-exec` のワンショットの実行は、Windows Sandbox、MicroVM、WSLc では、出力を最後にまとめて表示した。Hyperlight はストリーミングした。 | [L400-08 の手順 5](../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順-5終了コード出力時間メモリ) |
| 「マップするパスは、存在するディレクトリの絶対パスでなければならない」（[windows-sandbox.md L163-L164](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L163-L164)）。 | 相対パスは現在のフォルダーから解決され、ホストでの完全なパスでマップされる（[policy.rs L110](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/policy.rs#L110)）。`readonlyPaths: ["inputs"]` は、`inputs` があるフォルダーから実行すると通り、別のフォルダーからでは拒否された（2026-12-25）。 | [L400-07 の自動の確認](../../workshops/L400-07-windows-sandbox/README.ja.md#自動で確かめる) |
| 「読み取り専用と読み書きのエントリーが矛盾すると拒否される」（[windows-sandbox.md L163-L164](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L163-L164)）。 | 同じパスの文字列が両方のリストにあると、リクエストのパーサーは何も言わずに読み取り専用として扱い、ログを出すのは `--debug` のときだけ（[config_parser.rs L1166-L1172](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1166-L1172)）。拒否されるのは、書き方の違う組だけ（2026-12-25）。 | [L400-07 の手順 4](../../workshops/L400-07-windows-sandbox/README.ja.md#手順-4mxc-が受け付けた後にビジーになるものを見る) |
| Windows Sandbox のガイドは、`--dry-run` が何を確かめるかを書いていない。 | ファイルをマップするリクエストのドライランは、`validation passed` と出力して終了コード 0 で終わったが、実行では `… is a file; Windows Sandbox can only map directories` で拒否された。フォルダーの確認は、実行がポリシーを組み立てるときにしか行われない（[one_shot.rs L51-L62](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L51-L62)）（2026-12-25）。 | [L400-07 の手順 3](../../workshops/L400-07-windows-sandbox/README.ja.md#手順-3vm-を起動する前に-mxc-が拒否するものを見る) |
| Windows Sandbox のガイドは、`process.env` に触れていない。 | バックエンドがゲストに送るのは、コマンド、作業ディレクトリ、タイムアウトだけ（[bridge.rs L203-L208](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/bridge.rs#L203-L208)）。`process.env` に設定した変数は、ライフサイクルの exec でもワンショットの実行でも、ゲストでは空だった（2026-12-25）。 | [L400-07 の手順 5](../../workshops/L400-07-windows-sandbox/README.ja.md#手順-5使い捨ての-vm-でプローブを実行する) |
| 「通常の片付けでは、名前でプロセスを終了しない。記録した PID と作成時刻による所有の証明を使う」（[windows-sandbox-reference.md L307-L308](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L307-L308)）。 | 上流にある、状態を持つ操作のテストスクリプトは、最後の「Final reap」で Windows Sandbox のデーモンと `WindowsSandbox*` のプロセスを、名前ですべて強制終了する（[run_windows_sandbox_state_aware_tests.ps1 L415-L420](https://github.com/microsoft/mxc/blob/v1.3.0/tests/scripts/run_windows_sandbox_state_aware_tests.ps1#L415-L420)）。そのため、ほかの人のサンドボックスも終了させてしまうことになる。読んだだけで、実行はしていない。 | [L400-07 の手順 7](../../workshops/L400-07-windows-sandbox/README.ja.md#手順-7mxc-の破棄と回復のしくみを読む) |
| Windows Sandbox のガイドは、`network` セクションのあるリクエストがどのメッセージを受け取るかを書いていない。 | 許可のルールだけのリクエストも、`ingress` セクションだけのリクエストも、`network.egress.default is not supported by the selected backend` で拒否された（2026-12-25）。共通のリクエストの確認が先に動くため（[validator.rs L78](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/validator.rs#L78)）。 | [L400-07 の手順 3](../../workshops/L400-07-windows-sandbox/README.ja.md#手順-3vm-を起動する前に-mxc-が拒否するものを見る) |
| 「リクエストの検証とホストのプローブは、キャプチャより先に行う」（[nvx.md L326](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L326)。[nvx.md L186-L188](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L186-L188) も同じ）。 | NVX の状態がまっさらなとき、存在しない `readonlyPaths` のフォルダーを含むリクエストは、拒否されるまでの 5.63 秒の間に、テンプレートを 2 つキャプチャし、イメージ（82,842,143 バイト）を pull した。その後、同じ拒否は 0.36 秒で返った。`--dry-run` は警告を出すだけ（2026-12-26）。 | [L400-08 の手順 3](../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順-3mxc-と-nvx-エージェントが拒否するものを見る) |
| `runtimeConfig.networkProxy` は「ランタイムのプロキシ機能と、0 と 53 以外のポートを必要とする」（[nvx.md L157](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L157)）。 | `network` セクションのないプロキシは、`a network proxy needs a network section whose egress default is deny` で拒否された（ドライラン、2026-12-25）。外向きを allow にしたプロキシは試していない。 | [L400-08 の手順 3](../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順-3mxc-と-nvx-エージェントが拒否するものを見る) |
| Hyperlight の設定の表には `process.env` の行がなく、`network` と `workingDirectory` は「事前チェックで拒否」とされている（[hyperlight-backend.md L124-L133](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L124-L133)）。 | `process.env` に `LAB=…` を指定したリクエストは終了コード 0 で終わり、ゲストからは `LAB = None` と見えた。何も報告されなかった（[mod.rs L469-L475](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/hyperlight/common/mod.rs#L469-L475)）（2026-12-25、テスト用の PC と CI）。 | [L400-08 の手順 9](../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順-9hyperlight) |
| 「各ディレクトリは、ゲストの `/host/<basename>` に現れる」（[hyperlight-backend.md L129-L130](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L129-L130)）。 | `readonlyPaths` にファイルを指定すると、事前チェックは通ったが、スナップショットの復元で失敗した。`backend_error`、終了コード -1、`… The directory name is invalid. (os error 267)`（2026-12-25）。マウントを組み立てる処理は、ディレクトリかどうかを確かめない（[mod.rs L549-L598](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/hyperlight/common/mod.rs#L549-L598)）。 | [L400-08 の手順 9](../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順-9hyperlight) |
| container-lifecycle.md は、各バックエンドのページに「フェーズごとの冪等性の振る舞い」を書くよう求めている（[container-lifecycle.md L1910-L1912](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L1910-L1912)）が、nvx.md には書かれていない。 | MicroVM では、2 回目の `start` は `already_started`、2 回目の `stop` は `already_stopped` になる。一度も開始していないサンドボックスの `stop` も、`not_started` ではなく `already_stopped` になる（[container-lifecycle.md L931-L933](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L931-L933)）。プロビジョニング解除の後の exec は `stale_id` になる（2026-12-25/26）。 | [L400-08 の手順 7](../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順-7ライフサイクルを段階ごとに) |
| エージェントは「テンプレートのキャプチャを、プロセスの標準エラーに報告する」。実行ツールでは、そこにワークロードの標準エラーも流れる（[nvx.md L348-L349](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L348-L349)）。 | その行には、ユーザープロファイルを含む状態のフルパスが入る。出力は `aci_edge_agent: template store C:\Users\<user>\AppData\Local\Microsoft\MXC\nvx\templates: captured generation 1 …`（CI、2026-12-25）。ログを共有する前に伏せる。 | [L400-08 の手順 3](../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順-3mxc-と-nvx-エージェントが拒否するものを見る) |
| 「MicroVM は、ホストから導いた CPU のプロファイルを使い、固定はしない … 対応しないホストは、やはり起動時に失敗する」（[nvx.md L26-L27](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L26-L27)）。エラーコードや CPU の一覧はない。 | ある windows-latest のランナーで、OpenVMM は `[E_CPU_UNLISTED]`（CPUID 0xd.17/0xd.18、AMX のタイルの状態）で CPU を拒否した。MXC は最初、スナップショットが使えないと警告しただけで（[runner.rs L306-L314](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/nvx/runner.rs#L306-L314)）、その後の MicroVM の開始はすべて `backend_error` で失敗した（2026-12-26）。 | [L400-08 の「手順が失敗したとき」](../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順が失敗したとき) |

### 診断とテレメトリ

| 文書の記述 | このガイドで確かめたこと | 詳しくは |
| --- | --- | --- |
| テレメトリのアーキテクチャは、`--log-file` の各行の先頭に `[<unix-seconds>]` のスタンプが 1 つ付くように示している（[telemetry.md L581-L586](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/telemetry.md?plain=1#L581-L586)）。 | ファイルへの出力先は、書き込む断片ごとにスタンプを付けるので、1 行に複数のスタンプが入ることがある（`[1797917052] Script code length: [1797917052] 21[1797917052]`）（2026-12-22）。 | [アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#--log-file) |
| README は、`--debug` で MXC の診断の出力が加わるとしている（[README.md L109-L116](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L109-L116)）。文書は、拒否されたリクエストについては JSON のエンベロープしか示していない。 | ワンショットのリクエストが起動の前に拒否されると、`wxc-exec` は、`--debug` がなくても、バッファーしたログを stderr に出し、その後にエンベロープを出す（[main.rs L1267-L1285](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1267-L1285)）（2026-12-22）。 | [アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#エラーのエンベロープ)、[アーキテクチャ 02](architecture/02-contracts-and-schemas.md#実行の前に拒否されるリクエスト)、[10 トラブルシューティング](10-troubleshooting.md#まず何が失敗したかを見分ける) |
| コードのコメントは、診断の出力は「モードに関係なく」stderr に出るとしている（[main.rs L526-L532](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L526-L532)）。 | ワンショットの実行では、`--debug` の出力が stdout に出て、ワークロードの出力と混ざった（2026-12-22）。コメントは、状態を持つ操作の経路のことを書いている。 | [アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#デバッグ出力)、[L100-01 の手順 7](../../workshops/L100-01-run-with-wxc-exec/README.ja.md#7-実行の中身をのぞく) |

### GitHub Copilot

| 文書の記述 | このガイドで確かめたこと | 詳しくは |
| --- | --- | --- |
| [ローカルサンドボックスの使い方](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing#prerequisites)は、KB5124010 以降の Windows 11 25H2 と、KB5124006 以降の 26H1 を挙げている。26H2 は挙がっていない。 | ローカルサンドボックスは、Windows 11 26H2、ビルド 26300.10191 で動いた（2026-12-21）。ビルド番号だけでは決まらず、ホストが BaseContainer に対応していると報告する必要がある。 | [06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md#os-ごとに必要なもの)、[05 MXC の環境の準備](05-setup.md#windows) |
| [CLI の設定のリファレンス](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference)は、`allowLocalNetwork` の既定値を `false` としている。[ローカルサンドボックスの使い方](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing)は、ローカルネットワークへのアクセスは既定で有効としている。 | Copilot CLI 1.0.129 と 1.0.130-0 は、新しいセッションで `allowLocalNetwork: true` と報告し、`copilot help sandbox` もそれと一致する（2026-12-23）。 | [06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md#既定でサンドボックスが許すもの)、[L100-02 の手順 5](../../workshops/L100-02-copilot-local-sandbox/README.ja.md#5-copilot-の記録を読む) |
| Copilot がポリシーを読めないときは、「読めるようになるまで、サンドボックスを有効のままにすることがある」（[ローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#enterprise-policy-enforcement)）。CLI は、所有者や権限が正しくないファイルを「拒否する」（[managed settings の配布](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings)）。 | グループが書き込めるファイルやシンボリックリンクがあると、`--no-sandbox` を付けても、Copilot CLI 1.0.129 はデバイス全体で起動しなくなった。メッセージは `Copilot will not start until the managed policy can be resolved.` | [L400-05 の手順 8](../../workshops/L400-05-copilot-managed-settings/README.ja.md#8-copilot-が拒否するファイルを配布するlinux) |
| Linux の要件はパッケージだけを挙げている。bubblewrap、slirp4netns、util-linux、iptables、`/dev/net/tun`（[ローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#cross-platform-support)）。 | Ubuntu 24.04 では、AppArmor の既定の設定が、サンドボックスに必要なユーザー名前空間をブロックする。ホストは Copilot の確認を通ったが、サンドボックスの中のコマンドはすべて失敗した。`copilot help sandbox` には、この sysctl の名前が出ている。 | [L400-05 の「サンドボックスを使えないホストでは」](../../workshops/L400-05-copilot-managed-settings/README.ja.md#サンドボックスを使えないホストでは)、[10 トラブルシューティング](10-troubleshooting.md#copilot-のローカルサンドボックス) |
| managed settings でサンドボックスを必須にすると、「通常の設定や起動オプションではオフにできない」（[ローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#enabling-local-sandboxing)）。 | サンドボックスを必須にし、フェイルクローズの設定をしていないとき、Copilot CLI 1.0.129 の警告は、`--no-sandbox` が無視されるにもかかわらず、`or turn off the sandbox` と言う。 | [L400-05 の手順 5](../../workshops/L400-05-copilot-managed-settings/README.ja.md#5-段階-1サンドボックスを必須にする) |
| エンタープライズのリファレンスは、managed の `deniedPaths` は「絶対パスにすべき」としている（[Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxuserpolicyfilesystem)）。 | `copilot help sandbox`（Copilot CLI 1.0.129）は、拒否するパスについて "also accept globs such as `**/.env` and `*.pem`" と書いている。managed の `**/.env` で、Linux での `.env` の読み取りは実際に拒否された。 | [L400-05 の段階 2](../../workshops/L400-05-copilot-managed-settings/README.ja.md#6-段階-2パスを制限する) |
| エンタープライズのリファレンスは、クライアントごとの対応表で `sandbox` を JetBrains IDE では非対応としている（[Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings)）。 | [2026-09-08 の変更履歴](https://github.blog/changelog/2026-09-08-enterprise-managed-sandbox-in-copilot-for-jetbrains/)は、管理者が「JetBrains IDE の GitHub Copilot について、サンドボックスの動作を一元的に設定できるようになった」としている（パブリックプレビュー）。2026-12-26 に確認した。試してはいない。 | [07 企業での管理](07-enterprise-governance.md#対応するクライアント) |
| CLI のリファレンスは、`sandbox.learningMode` は「ネイティブの MDM でしか設定できない」とし、`managed-settings.json` の値は「無視される」としている（[CLI の設定ディレクトリのリファレンス](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference#supported-keys)）。 | エンタープライズのリファレンスが、Windows のネイティブのデバイス管理に限っているのは `allow` だけ（[Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxlearningmode)）。どちらも managed の `deny` が優先されるとしているが、ファイルで配布した `deny` がそれに当たるかははっきりしない。試していない（2026-12-26 に確認）。 | [07 企業での管理](07-enterprise-governance.md#計画に入れておく制限) |
| 「Sandbox Copilot agent sessions」は `manage-ai-settings#_deploy-copilot-managed-sandbox-settings` にリンクしている（[VS Code のドキュメント](https://code.visualstudio.com/docs/agents/run/agent-sandboxing)）。 | そのアンカーはもうなく、内容は [Configure agent sandboxing](https://code.visualstudio.com/docs/enterprise/manage-ai-settings#_configure-agent-sandboxing) の下にある（2026-12-26 に確認）。 | [06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md#組織の-managed-settings) |

### Microsoft Learn とほかの Microsoft のページ

| 文書の記述 | このガイドで確かめたこと | 詳しくは |
| --- | --- | --- |
| Windows 365 のページは、TypeScript SDK に「Node.js 18 以降」を求めている（[必要なもの](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs#what-you-need)）。 | `@microsoft/mxc-sdk` 1.3.0 は `"node": ">=24.0.0"` を宣言していて（[package.json L74-L76](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/package.json#L74-L76)）、その README も Node.js 24 以降を求めている。 | [07 企業での管理](07-enterprise-governance.md#windows-365-のクラウド-pc) |
| Windows 365 のページは `MxcSandbox.GetPlatformSupport()` を呼んでいる（[手順 2](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs#step-2-confirm-the-backend-is-available)）。 | v1.3.0 にあるのは `MxcPlatform.GetPlatformSupport()` で（[MxcPlatform.cs L72](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/MxcPlatform.cs#L72)）、Learn の[プラットフォームのサポート](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support#start-with-runtime-discovery)のページもそう書いている。`MxcSandbox` は、ネイティブのハンドルの型でしかない。 | [07 企業での管理](07-enterprise-governance.md#windows-365-のクラウド-pc) |

### 設計文書と計画

| 文書の記述 | このガイドで確かめたこと | 詳しくは |
| --- | --- | --- |
| Bubblewrap の計画には状態の行がなく、そのネットワークの設計は、ホストのネットワーク名前空間を、LXC の root の iptables マネージャーと共有する（[plans/bubblewrap-backend.md L266-L295](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/bubblewrap-backend.md?plain=1#L266-L295)）。 | 出荷されたバックエンドは、専用のネットワーク名前空間、`slirp4netns`、名前空間の中の iptables を使い、root は要らない（[bubblewrap-backend.md L1214-L1216](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1214-L1216)）。計画は経緯として読む。 | [アーキテクチャ 07](architecture/07-linux-backends.md#最初の計画) |
| 設計 1591、1615、1821、1900 はまだ「Proposed」となっていて、1821 は実装の PR を「Not started」としている（[1821 README.md L5-L8](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1821-w365-discovery-routing/README.md?plain=1#L5-L8)）。 | これらが説明する機能は、リリースに入っている。v1.1.0 から Seatbelt の Learning Mode と W365 for Agents バックエンドが、v1.3.0 で W365 のプールの検出とサービスの列挙が入った。どれも実験的な機能か開発用の機能。状態の行が古い。 | [アーキテクチャ 08](architecture/08-macos-backend.md#seatbelt-での-learning-mode)、[アーキテクチャ 09](architecture/09-experimental-backends.md#windows-365-for-agents)、[L400-04](../../workshops/L400-04-dev-json-api/README.ja.md) |
| リポジトリのアーキテクチャの文書は、レジストリを `mxc_engine/src/backend_registry.rs` としている（[repository-architecture.md L58-L64](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/repository-architecture.md?plain=1#L58-L64)）。 | ファイルは [`src/mxc-sdk/src/core/mxc_engine/backend_registry.rs`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs) にある。 | [アーキテクチャ 13](architecture/13-walking-through-the-source.md#どのコードがどこにあるか) |
| PSEC 1.3 を含む Windows のビルドを挙げたユーザー向けの文書はなく、設計でも未解決の問題として残っている（[設計 1900 L320-L323](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1900-services-enumeration/README.md?plain=1#L320-L323)）。 | Windows 11 26H2 ビルド 26300.10191 には含まれていない。`services` のリクエストは、すべて `backend_unavailable` で拒否される。 | [L400-04 の手順 3](../../workshops/L400-04-dev-json-api/README.ja.md#3-実行する) |
| container-lifecycle.md は、Windows Sandbox は `deniedPaths` を「プロビジョニング時のベストエフォートの拒否としてのみ」扱うとし、windows-sandbox.md の「Known gap (`deniedPaths`)」という注意書きを参照している（[container-lifecycle.md L1756-L1759](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L1756-L1759)）。 | v1.3.0 の windows-sandbox.md にそのような注意書きはなく、フィールドの表には「共有の外では受け付け、マップした共有と重なると拒否する」とあるだけ（[windows-sandbox.md L157](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L157)）。検索で確かめた。 | [08 セキュリティモデル](08-security-model.md#見た目どおりに働かないリクエスト) |

<!-- gaps:end -->

## 検証した内容

| 項目 | 値 |
|---|---|
| 日付 | 2026-12-26 |
| リリース | v0.6.1 から v1.3.0 までのノートと公開日は、GitHub の REST API から得た。受け付けるリクエストのバージョン、`wxc-exec` のオプション、Node.js のエクスポートは、各リリースのタグの時点のソースから読んだ |
| パッケージ | 2026-12-26 の時点の、jsDelivr の npm の API、NuGet の検索サービス、crates.io の API のバージョン |
| バージョンの確認 | v1.3.0 の zip の `wxc-exec.exe` のバージョン情報を、実行せずに読んだ。ラボ L100-03 のフォルダーで、`npm ls`、`dotnet list package`、`Cargo.lock` を確かめた |
| リリースの監視 | 2026-12-26 に、WSL2 上でこのリポジトリを新しくコピーし、Node.js 24.13.1 で `node scripts/release-watch.mjs` を公開の API に対して実行した。どの行も `same` だった。ワークフローが Issue を開き、更新し、閉じる動作は、`npm test` で GitHub の API の代役に対してだけ確かめた |
| 違い | 各行は、リンク先のページかラボで確かめた。文書の側は、2026-12-26 に v1.3.0 の時点のものを読み直した。ホストに残るものについての LXC の行は、WSL2 での実行の後、2026-12-27 に補った |
| 確かめていないこと | 実際のアプリケーションを、あるリリースから次のリリースへ移行すること。v1.3.0 以外のリリースの zip。macOS。移行の表の Node.js の名前は、目的で対応させたもので、実行はしていない |

## まとめ

- MXC は、2026-06-02 から 2026-12-19 までに 9 回リリースされました。v1.0.0 で SDK が安定版になり、それ以降、安定版のリクエストの契約は `1.0.0` です。
- パッケージのバージョンと契約のバージョンは、別の番号です。リクエストは、`"version": "1.0.0"` のように契約を正確に指定します。
- 0.x からの移行では、リクエストと SDK の呼び出しを書き直します。1.x の中での移行では、リクエストよりも、ホスト、パス、配置の変更が中心です。
- 実行ツールは、SDK と同じリリースのものを使ってください。`wxc-exec` に `--version` オプションはありませんが、ファイルのバージョンでリリースが分かります。
- 本ガイドは、v1.3.0 の文書と動作の違いを、15 の分野で 141 件見つけました。当てにする前に、上流の最新の文書を確かめてください。

## 次のステップ

- [14 ロードマップと今後](14-roadmap-and-future.md)：発表されたものの、まだリリースされていないもの
- [05 MXC の環境の準備](05-setup.md)：v1.3.0 の SDK と実行ツールを入れる
- [アーキテクチャ 02（契約とスキーマ）](architecture/02-contracts-and-schemas.md)：リクエストのバージョンのしくみ
- [10 トラブルシューティング](10-troubleshooting.md)：実行が失敗したときにすること
