# ProcessContainer

[English](../../en/architecture/04-processcontainer.md) | 日本語

> **レベル：** L300〜L400 · **読む時間：** 約 25 分 · **対象：** MXC v1.3.0

このページでは、`processcontainer` バックエンドが Windows のプロセスをどう封じ込めるかを説明します。まず、リクエストがプロセスセキュリティ環境（PSEC）を通じて Windows の BaseContainer になるまでの流れと、フォールバックがない理由を見ます。続いて `wxc-exec --probe` の読み方と、ファイルシステム・ネットワーク・UI・環境の設定が OS に届く仕組みを取り上げます。リファレンスに書かれていない、実際のホストで観察した動作も記録します。Windows でリクエストを実行したことがある読者を想定しています。ホストの要件は [05 環境の準備](../05-setup.md#windows)、ポリシーの各フィールドの意味は[アーキテクチャ 03（ポリシーモデル）](03-policy-model.md)を参照してください。

## PSEC の契約

ProcessContainer は、`processmodel.dll` が公開する 2 段階の Windows API の上に成り立っています（[secenv.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/secenv.rs#L4-L29)）。

1. `CreateProcessSecurityEnvironment` が、サンドボックスを記述した「PSEC」の FlatBuffer を受け取り、環境のハンドルを返します。
2. 通常の `CreateProcessW` の呼び出しが `PROC_THREAD_ATTRIBUTE_SECURITY_ENVIRONMENT` でそのハンドルを受け取り、Windows がその環境の中でプロセスを起動します。後片付けは `CloseProcessSecurityEnvironment` が行います。

`IsProcessSecurityEnvironmentVersionSupported` はホストが知っている PSEC のバージョンを返し、サポートの問い合わせは拒否するパス（`FileSystemDeny`）、列挙だけのパス（`FileSystemEnumerate`）、内向きのテーブル（`NetworkIngress`）といった追加機能の有無を返します（[secenv.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/secenv.rs#L58-L73)）。ランナー自身は、これを `CreateProcessW` に結び付けた「PSEC / `CreateProcessSecurityEnvironment` の 2 段階の契約」と説明しています（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L4-L7)）。

この FlatBuffer は「MXC と OS のプロセスセキュリティ環境との契約」です。新しい機能は、バージョン付きのリクエスト契約から実行時のモデルを経て、この FlatBuffer に入ります（[OS 機能の追加](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/process-container-adding-os-features.md?plain=1#L24-L40)）。

## リクエストからプロセスまで

```mermaid
flowchart TD
  A["リクエストの JSON"] --> B["wxc-exec<br/>バージョンごとの解析"]
  B --> C["受け付けの判定<br/>can_backend_service_request：<br/>パス、PSEC の有無、拒否するパス、<br/>列挙、サービス、キャプチャ"]
  C -->|"強制できない"| X["コンテナーを作る前に拒否"]
  C --> D["必要最小の PSEC バージョンを選び<br/>ホストの対応を確かめる"]
  D --> E["build_psec_v1_security_environment_spec<br/>ケーパビリティ、Win32k、UI のマスク、<br/>ファイルシステムの一覧、ネットワーク、サービス"]
  E --> F["CreateProcessSecurityEnvironment<br/>（またはキャプチャのセッション）"]
  F --> G["CreateProcessW<br/>一時停止の状態で、環境の属性を付けて作成"]
  G --> H["ジョブオブジェクトに割り当てる<br/>（ツリーごとの終了、失敗したら起動しない）"]
  H --> I["ResumeThread、待機、後片付け"]
```

| 段階 | コード |
|---|---|
| 受け付けの判定。リクエストごとに 1 つの判定と、拒否ごとのメッセージ | [`can_backend_service_request`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L503-L515)、[`BaseContainerRequestDecision`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L261-L312) |
| PSEC バージョンの選択 | [`supported_security_environment_version`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L653-L666) |
| FlatBuffer の組み立て | [`build_psec_v1_security_environment_spec`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_helpers.rs#L31-L75) |
| 環境の作成 | [`spawn_base`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L955-L1006) |
| プロセスの作成 | [`create_base_process`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L1295-L1316) |
| ジョブオブジェクトと再開 | [`spawn_base`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L1148-L1215) |

子プロセスは一時停止の状態で作られ、ジョブオブジェクトに入ってから再開されます。そのため、子孫のプロセスがツリーごとの終了から逃れることはありません。ジョブオブジェクトを用意できなければ、ランナーは子プロセスを終了させて起動を拒否します。コードのメッセージは「ツリーごと終了できないサンドボックスは実行してはならない」です（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L1148-L1215)）。ジョブは `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` 付きで作られるので、サンドボックスが持ち主より長く残ることもありません（[job_object.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/job_object.rs#L4-L11)）。

<!-- figure:A04 -->
![図 A04：ProcessContainer は、PSEC の環境を付けて Windows のプロセスを作る](../../../assets/figures/ja/processcontainer-launch.svg)

<details>
<summary>図 A04 の説明</summary>

ProcessContainer のリクエストがプロセスになるまでの 7 つの手順を、担い手ごとのレーンに置いた図。レーンは上から、MXC のランナー（wxc-exec か SDK の中）、processmodel.dll（PSEC の関数）、Windows（プロセスを作って動かす）。矢印が番号の順に丸をつなぐ。（1）ランナーが、PSEC で強制できるか確かめる。（2）processmodel.dll が、ホストの対応する PSEC の版を答える。（3）ランナーが FlatBuffer を組み立てる。（4）processmodel.dll がセキュリティ環境を作る。（5）Windows がプロセスを停止した状態で作る。（6）ランナーがプロセスをジョブに入れる。（7）Windows が再開してプロセスを動かす。下の赤い帯は、ジョブに入れられなければ止めること。プロセスは停止した状態で作り、kill-on-close のジョブに入れてから再開する。ジョブに入れられなければ、プロセスを終了して起動を拒否する。いちばん下の強調した帯は、代わりの手段がないこと。v1.1.0 から、PSEC が強制できない要求はコンテナーを作る前に拒否し、AppContainer や DACL の変更には切り替えない。

</details>
<!-- /figure:A04 -->

## フォールバックはない

[v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0) 以降、ProcessContainer にはファイルシステムの仲介やホストの権限変更によるフォールバックがありません。リリースノートには「実行と拒否のキャプチャはネイティブの PSEC を必要とし、対応しないホストやポリシーはワークロードの起動前に拒否される」とあります。開発者ガイドも「AppContainer、ファイルシステムの仲介、ホストの DACL 変更にフォールバックしたり、制限を黙って省いたりしてはならない」と定めています（[OS 機能の追加](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/process-container-adding-os-features.md?plain=1#L81-L83)）。スキーマによれば、スキーマのバージョンも `--experimental` も AppContainer へのフォールバックを有効にしません（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L720)）。`fallback.allowDaclMutation` は互換性のために受け付けますが、無視されます（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L44)）。

## OS のバージョンと実行時のプローブ

リファレンスには、Windows 11 の各リリースで Process Isolation が使える最初のビルドが載っています（[OS バージョンのサポート](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L5-L12)）。

| Windows 11 のリリース | Process Isolation が使える最初のビルド |
|---|---|
| 24H2 | 26100.9278 |
| 25H2 | 26200.9278 |
| 26H2 | 26300.9550 |
| 26H1 | 28000.2804 |

この表は最低ラインであり、最終的な答えではありません。拒否するパスや Learning Mode のキャプチャといった追加機能は実行時のプローブで判定され、「実行時のプローブが常に優先する」とされています（[OS バージョンのサポート](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L35-L55)）。`wxc-exec --probe` は、プロセスを起動せずにホストの報告を表示します。リクエストのファイルを渡すと、ネイティブの ProcessContainer がそのリクエストを強制できないときに終了コード 1 で終わります（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L170-L173)）。2026-12-22 の出力です。

```text
{
  "tier": "base-container",
  "needsDaclAugmentation": false,
  "warnings": [],
  "probes": {
    "baseContainerApiPresent": true,
    "nativeCaptureAvailable": true,
    "guardedCaptureAvailable": false,
    "bfscfgPresent": false,
    "bfsCompiledIn": false,
    "baseContainerSupportsDenyPaths": true,
    "baseContainerSupportsEnumeratePaths": true,
    "baseContainerSupportsIngressHostLoopbackAllow": true,
    "baseContainerSupportsIdentitylessLoopbackProxy": true,
    "isolationSessionAvailable": true,
    "hyperlightAvailable": true,
    "uiCapabilities": {
      "canBlockClipboardRead": true,
      "canBlockClipboardWrite": true,
      "canBlockInputInjection": true,
      "canBlockInputMethodChanges": true,
      "canBlockExternalUiObjects": true,
      "canBlockGlobalUiNamespace": true,
      "canBlockDesktopSwitching": true,
      "canBlockLogoffOrShutdown": true,
      "canBlockSystemParameterChanges": true,
      "canBlockDisplaySettingsChanges": true
    }
  }
}
```

| フィールド | 意味 |
|---|---|
| `tier` | ネイティブの ProcessContainer がリクエストを処理できるときは `base-container`。できなければ出力されない |
| `needsDaclAugmentation` | 互換性のために残されている。「ネイティブの PSEC が DACL を補うことはない」 |
| `error` | リクエストを処理できないときだけ出力され、拒否の理由を示す |
| `baseContainerApiPresent` | PSEC の API セットがある |
| `nativeCaptureAvailable` | PSEC と Learning Mode のキャプチャが使える |
| `guardedCaptureAvailable`、`bfscfgPresent`、`bfsCompiledIn` | 常に `false`。互換性のために残されている |
| `baseContainerSupportsDenyPaths`、`baseContainerSupportsEnumeratePaths` | PSEC が拒否するパスと列挙だけのアクセスに対応している |
| `baseContainerSupportsIngressHostLoopbackAllow` | ホストのループバックの許可と、コンテナー内のループバックサーバー |
| `baseContainerSupportsIdentitylessLoopbackProxy` | `allowedProxyPeer` なしのループバックのプロキシ |
| `isolationSessionAvailable`、`hyperlightAvailable` | ほかの Windows バックエンド。エンジンが値を入れる |
| `uiCapabilities` | このビルドが強制できる UI の制限 |

意味は [probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/probe.rs#L13-L64) と [request_probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/request_probe.rs#L44-L61) によります。プローブは「起動時の環境、ネットワーク、PSEC バージョンの検証の代わりにはならない」とされています（[probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/probe.rs#L99-L101)）。アーキテクチャ 03 の相対パスのリクエストを渡すと、`wxc-exec --probe` は終了コード 1 で終わり、`tier` を出力せず、同じ拒否の理由を `error` に出しました。

## ファイルシステム

MXC は `readwritePaths`、`readonlyPaths`、`deniedPaths`、`enumeratePaths` を、PSEC の `fs_read_write`、`fs_read_only`、`fs_deny`、`fs_enumerate` に渡します（[base_container_helpers.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_helpers.rs#L61-L64)）。パスは完全修飾でなければなりません（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L579-L585)）。拒否される例と重なりの規則は[アーキテクチャ 03](03-policy-model.md) にあります。

アクセスの出どころは明示したポリシーだけではありません。BaseContainer には、Windows の ACL が `ALL_APPLICATION_PACKAGES` に与えているアクセスも加わります（[filesystem.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L5-L9)）。

- このアクセスはフォルダーごとに決まります。親フォルダーが読めても、その下のすべてが読めるとは限りません。
- 明示した `deniedPaths` のルールはこのアクセスより優先します。逆に、グループへの許可がないことは拒否ではなく、明示した許可を取り消しません（[filesystem.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L15-L27)）。
- リポジトリにある基準データは 2026-10-27 に採取したもので、「観察したサンプルであり、Windows の既定のポリシーを保証するものではない」とされています（[filesystem.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L34-L41)）。

## ネットワーク

PSEC はコンテナーごとに WFP の外向きフィルターを適用し、明示した拒否が許可より優先します。WinHTTP のクライアントを呼び出し側のループバックのプロキシに向けることもできます。WinHTTP の代わりにプロキシの環境変数を読むランタイムのために、MXC は `HTTP_PROXY`、`HTTPS_PROXY` とその小文字版を設定すると、ガイドには書かれています（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L29-L31)）。v1.3.0 の MXC は、大文字と小文字を区別せずに `HTTP_PROXY`、`HTTPS_PROXY`、`NO_PROXY`、`ALL_PROXY` を取り除いてから、`HTTP_PROXY` と `HTTPS_PROXY` だけを設定します（[environment.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/environment.rs#L15)、[environment.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/environment.rs#L132-L141)）。コンテナーの中で見える変数は [L200-02](../../../workshops/L200-02-network-policy/README.ja.md#パート-6-自作の許可リスト式プロキシ) で確かめられます。ガイドはその限界を「封じ込めの境界は、インターネットへ直接つなぐケーパビリティがないことにある」と明記しています（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L26-L33)）。ランナーは、WinHTTP 以外の通信スタックではプロキシは保証されないという警告をログに出します（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L694-L700)）。

- `ingress.default: "allow"` は `privateNetworkClientServer` のケーパビリティを加え、プライベートネットワークの通信を双方向で許します。ProcessContainer では、プライベートネットワークへの外向きだけを許して内向きを拒否することはできません（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L37-L48)、[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L292-L300)）。
- DNS 名のルールや透過的なリダイレクトはありません。内向きの設定は `default` と `hostLoopback` の切り替えだけです（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L266-L279)）。
- コンテナーの中でループバックサーバーを動かしたり、整合性レベルの低いリスナーにつないだりするには、ビルド 26100.9550 または 26200.9550 以降が必要です（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L13-L18)）。

このバックエンドで数値の外向きルールが効く例は、アーキテクチャ 03 にあります。

## UI

UI のポリシーは、PSEC の FlatBuffer の 2 つの設定で渡されます（[base_container_helpers.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_helpers.rs#L46-L60)）。

- `disallow_win32k_system_calls` は `ui.disable` です。有効にすると、プロセスはウィンドウを作れず、`NtUser*` や `NtGdi*` も呼べません（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L679)）。
- `ui_restrictions` は、解決した UI のポリシー（クリップボード、合成入力、デスクトップ、アトム、システム設定、IME）から作る `JOB_OBJECT_UILIMIT_*` のマスクです。

ビルドによって使えるかが変わるフラグが 2 つあります。IME の制限はビルド 22621 から、合成入力の制限は 26100 から使えます。ホストが対応する UI の制限は、`wxc-exec --probe` の `uiCapabilities` に出ます（[job_object.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/job_object.rs#L98-L112)、[probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/probe.rs#L135-L136)）。対応していないフラグを外す処理は `set_ui_limits` にあります（[job_object.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/job_object.rs#L264-L270)）。v1.3.0 でこれを呼ぶのはテストだけで、PSEC の経路はこの処理を通さずにマスクを作ります（[base_container_helpers.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_helpers.rs#L46-L51)）。それでも実際に困ることはありません。対応表にある Windows 11 のリリースは、どれもビルド 26100.9278 以降で、2 つの基準を上回っているからです（[OS のバージョンの対応](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L7-L12)）。スキーマは UI の強制を「ジョブオブジェクトの UI 制限と Win32k の緩和策」と説明しています（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L683-L685)）。ただし v1.3.0 では、マスクは PSEC の FlatBuffer の中で渡され、ランナー自身のジョブオブジェクトはツリーごとの終了に使われています。

プログラムが `STATUS_DLL_INIT_FAILED`（0xC0000142）で起動に失敗すると、MXC は Win32k の禁止が原因の可能性が高いというヒントを添え、`ui.disable: false` を勧めます（[launch_diagnostics.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/launch_diagnostics.rs#L234-L245)）。

## 環境、作業ディレクトリ、出力

- **環境。** MXC は子プロセスに必ず明示的な環境ブロックを渡し、`wxc-exec` 自身の変数は渡しません。`env` を省略するとまっさらな既定のユーザーブロックになり、`env` を指定すると `inheritDefaultEnv` がない限りそのまま使われます。プロキシの変数はどちらの場合も加わります（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L96-L110)）。`SYSTEMROOT` と `LOCALAPPDATA` のないブロックは起動前に拒否されます（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L523-L529)）。メッセージはアーキテクチャ 03 に載せています。
- **作業ディレクトリ。** MXC は必ず具体的なディレクトリを渡します。渡さないと「カーネルが子プロセスを黙ってドライブのルートで起動し直す」からです（[working_directory.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/working_directory.rs#L4-L13)）。明示した `cwd` はそのまま渡されます（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L741-L749)）。2026-12-22 には、存在しない `cwd` や相対パスの `cwd` を明示しても失敗せず、子プロセスは `C:\WINDOWS\System32` で起動しました（詳しくはアーキテクチャ 03）。
- **出力の統合。** Rust、C、.NET の拡張された起動 API は統合したパイプを受け付けます。2 つの出力ハンドルが 1 つのパイプを指し、stdout として読まれ、stderr はありません。ほかのバックエンドはこのモードを拒否し、Node の V1 は別々のストリームのままです（[OS バージョンのサポート](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L18-L33)）。ランナーが共有するのはハンドルではなくパイプなので、子プロセスはどちらのハンドルを閉じてもかまいません（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L803-L812)）。このモードは [v1.2.0 のリリース](https://github.com/microsoft/mxc/releases/tag/v1.2.0)で加わりました。

### 専用の一時フォルダー

スキーマには、PSEC が「`LOCALAPPDATA` をコンテナーのプロファイルのパスに置き換えることがある」ため、この変数を渡してもプロセスにホストのパスが見えるとは限らないと書かれています（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L531-L533)）。`TEMP` についての記述はありません。2026-12-22 に、ファイルシステムのポリシーを持たないリクエストで次のコマンドを実行しました。

```text
cmd.exe /c echo TEMP=%TEMP% & echo LOCALAPPDATA=%LOCALAPPDATA% & (echo probe> "%TEMP%\t.txt") && type "%TEMP%\t.txt" & mkdir "%TEMP%\sub" && echo MKDIR=ok & dir /b "%TEMP%" & del "%TEMP%\t.txt" && echo DEL=ok
```

出力（終了コード 1）：

```text
TEMP=%LOCALAPPDATA%\Packages\sandbox.{fc6be02c-8cfb-4ed6-84cf-e017e6e3ee8a}\AC\Temp 
LOCALAPPDATA=%LOCALAPPDATA%\Packages\sandbox.{fc6be02c-8cfb-4ed6-84cf-e017e6e3ee8a}\AC 
probe
MKDIR=ok 
Access is denied.
Access is denied.
```

ここでの `%LOCALAPPDATA%` は、ホストのユーザーのフォルダーを表しています。この実行では次のようになりました。

- `TEMP` と `LOCALAPPDATA` は、実行ごとの `sandbox.{GUID}` というパッケージのフォルダーを指していました。
- ワークロードはそこにファイルを作って読み、フォルダーも作れましたが、フォルダーの一覧とファイルの削除は拒否されました。
- 実行後、`sandbox.{GUID}` のフォルダーは残っていませんでした。

これは 1 つのビルドで観察した動作であり、文書化された契約ではありません。

## Learning Mode のキャプチャとサービス

**ネイティブのキャプチャ。** `processContainer.captureDenials` を指定すると、ランナーは通常の環境の代わりにキャプチャのセッションを始めます。PSEC の環境を作り、起動の前に Learning Mode のトレースを開始してから `CreateProcessW` を呼びます（[native_capture.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/native_capture.rs#L4-L16)、[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L955-L1006)）。キャプチャの方式は実行時のプローブで選ばれ、要求に応えられないホストではコンテナーを作る前に `backend_unavailable` で失敗します（[OS バージョンのサポート](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L35-L51)）。トレースとその分析は [11 Learning Mode の内部](11-learning-mode-internals.md)で扱います。

**サービスの列挙（開発中の契約）。** `processContainer.services.enumerateVisible: true` を指定すると、ワークロードは見えるサービスを列挙できます。サービスの作成、構成、制御はできません。PSEC 1.3 が必要で、ほかのバックエンドや古いホストは作成の前に拒否します（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L103-L112)）。FlatBuffer の組み立ても、PSEC 1.3 より前ではサービスのセクションを受け付けません（[base_container_helpers.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_helpers.rs#L40-L43)）。[v1.3.0 のリリース](https://github.com/microsoft/mxc/releases/tag/v1.3.0)は、これを契約 `1.1.0-alpha` の開発中の機能としています。機能の設計文書は「Status: Proposed」で、「メンテナーによる範囲の承認は保留中」としています（[設計 1900](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1900-services-enumeration/README.md?plain=1#L5-L15)）。安定した約束として扱わないでください。このページでは実行していません。

## ワークロードとしての PowerShell

既定の `ui.disable: true`（Win32k の禁止）のもとでは、PowerShell は起動しません。`powershell.exe` も `pwsh.exe` も `STATUS_DLL_INIT_FAILED`（0xC0000142）で失敗します。この失敗の見え方は、リクエストを送るプログラムによって変わります。Windows が「The application was unable to start correctly (0xc0000142)」というエラーダイアログを表示することがあり、そのとき失敗したプロセスはダイアログへの応答を待ちます。表示するかどうかはエラーモードで決まり、「子プロセスは親プロセスのエラーモードを継承」します（[SetErrorMode](https://learn.microsoft.com/en-us/windows/win32/api/errhandlingapi/nf-errhandlingapi-seterrormode)）。両方の経路は [L200-03](../../../workshops/L200-03-ui-policy/README.ja.md) で示します。

2026-12-23 に、ファイルシステムとネットワークのポリシーを持たない次のワンショットのリクエストを、Node.js から送りました。Node.js は起動時にダイアログを止めます。libuv が `SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX | SEM_NOOPENFILEERRORBOX)` を呼ぶためです（[Node.js v24.24.0 の core.c](https://github.com/nodejs/node/blob/v24.24.0/deps/uv/src/win/core.c#L179-L182)）。

| コマンド | `ui` | タイムアウト | 結果 |
|---|---|---|---|
| `powershell.exe -NoProfile -NonInteractive -Command "exit 0"` | 既定 | 30 秒 | 0.3 秒で 0xC0000142 で終了し、Win32k のヒントを表示 |
| 同じコマンドを `pwsh.exe`（PowerShell 7）で | 既定 | 30 秒 | 同じ。0.2 秒 |
| `powershell.exe -Version` | 既定 | 30 秒 | 同じ。0.3 秒 |
| `powershell.exe -NoProfile -NonInteractive -Command "exit 0"` | `"disable": false` | 30 秒 | 1.7 秒で終了コード 0 |
| `powershell.exe` と `pwsh.exe` での `Write-Output ok`、および `cmd.exe /c echo ok` を各 3 回 | `"disable": false` | 60 秒 | `ok` を表示して終了コード 0。それぞれ 2.4〜5.7 秒、0.9〜1.4 秒、0.3〜0.4 秒 |

2026-12-21 と 2026-12-22 には、ダイアログが有効な PowerShell のウィンドウからリクエストを送りました。既定のポリシーで実行したものには、どれもリクエストから 2 秒以内に、システムログの Application Popup のイベント（イベント ID 26）が記録されています。内容は「`powershell.exe` - Application Error : The application was unable to start correctly (0xc0000142). Click OK to close the application.」です（PowerShell 7 の実行では `pwsh.exe`）。2026-12-22 の実行は次のとおりです。

| コマンド | `ui` | タイムアウト | 結果 | エラーダイアログの記録 |
|---|---|---|---|---|
| `cmd.exe /c exit 0` | 既定 | 30 秒 | 約 2 秒で終了コード 0 | なし |
| `powershell.exe -NoProfile -NonInteractive -Command "exit 0"` | 既定 | 30 秒 | `backend_error`：「script timed out after 30000ms」 | あり |
| 同じコマンドを `pwsh.exe` で | 既定 | 30 秒 | 同じタイムアウト | あり |
| `powershell.exe -NoProfile -NonInteractive -Command "exit 0"` | 既定 | 90 秒 | 90 秒でタイムアウト | あり |
| `powershell.exe -Version` | 既定 | 20 秒 | 約 22 秒で 0xC0000142 で終了し、Win32k のヒントを表示 | あり |
| `powershell.exe -NoProfile -NonInteractive -Command "exit 0"` | `"disable": false` | 30 秒 | 約 27 秒で終了コード 0 | なし |
| `pwsh.exe` と `powershell.exe` で `Write-Output ok` | `"disable": false` | 60 秒 | `ok` を表示して終了コード 0。それぞれ約 17 秒と 22 秒 | なし |

2026-12-21 にも、`powershell.exe -NoProfile -Command ...` が 60 秒のタイムアウトまで終わらず、同じイベントが記録されていました。

成功したリクエストです。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "ui": { "disable": false },
  "process": {
    "commandLine": "powershell.exe -NoProfile -NonInteractive -Command \"exit 0\"",
    "timeout": 30000
  }
}
```

つまり、これらのタイムアウトも同じ起動の失敗でした。プロセスがエラーダイアログへの応答を待ち、MXC のタイムアウトで実行が打ち切られました。`-Version` の実行でもダイアログが記録されましたが、タイムアウトではなく約 22 秒で 0xC0000142 で終わりました。その理由は、このページでは突き止めていません。2026-12-22 に `ui.disable: false` で起動が遅かったことは、2026-12-23 には再現しませんでした。`ui.disable: false` での PowerShell の 7 回の実行はどれも 6 秒未満で、CPU 負荷が 95〜99% と読めた直後に始めた実行も含みます。起動が遅かった原因は突き止められていません。

ワークロードに PowerShell が必要なら、`ui.disable: false` を指定してください。その場合は Win32k の禁止を解くことになる点も考慮してください。エラーダイアログが有効なプログラムからリクエストを送ると、起動に失敗したプログラムがタイムアウトのように見えることがあります。PowerShell 7 は継承したエラーモードをそのまま使い、本ガイドで使った PowerShell 7 ではダイアログが有効でした。Windows PowerShell 5.1 は、起動時に自分でダイアログを無効にします（[L200-03 のステップ 3](../../../workshops/L200-03-ui-policy/README.ja.md#3-ui-セクションなしで-uiprobe-を実行する)）。Microsoft は、アプリケーションが起動時に `SEM_FAILCRITICALERRORS` を指定して `SetErrorMode` を呼び、「エラーモードのダイアログでアプリケーションが止まらないようにする」ことを勧めています（[SetErrorMode](https://learn.microsoft.com/en-us/windows/win32/api/errhandlingapi/nf-errhandlingapi-seterrormode)）。

## 検証した内容

| 内容 | 環境 | 結果 |
|---|---|---|
| `wxc-exec --probe`（リクエストのファイルあり、なし） | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | 2026-12-22 に確認。結果は上のとおり |
| 専用の一時フォルダー | 同じ環境 | 2026-12-22 に観察。結果は上のとおりで、リファレンスには記述がない |
| 既定の UI と `ui.disable: false` での PowerShell | 同じ環境 | 2026-12-21、2026-12-22、2026-12-23 に観察。結果は上のとおり。システムログのイベントは 2026-12-23 に確認。2026-12-22 に起動が遅かった原因は不明 |
| ファイルシステム、ネットワーク、`cwd`、`env` の動作 | 同じ環境 | 2026-12-22 に確認。[アーキテクチャ 03](03-policy-model.md) を参照 |
| 統合したパイプ、ネイティブのキャプチャ、サービスの列挙 | — | このページでは実行していません |

## まとめ

| 項目 | 押さえること |
|---|---|
| 仕組み | PSEC の FlatBuffer、`CreateProcessSecurityEnvironment`、環境の属性を付けた `CreateProcessW` |
| フォールバックなし | v1.1.0 以降、PSEC が強制できないものはコンテナーを作る前に拒否される |
| OS の対応 | リリースの表は最低ライン。判断するのは `wxc-exec --probe` と実行時の確認 |
| ファイルシステム | 明示した一覧と `ALL_APPLICATION_PACKAGES` の ACL。明示した拒否が優先する |
| ネットワーク | WFP の外向きフィルターと WinHTTP のプロキシ。プライベートネットワークは双方向でしか許せない |
| UI | `ui.disable` は Win32k の禁止。ほかの制限は PSEC の仕様に入るジョブオブジェクトの UI マスク |
| 観察した動作 | 誤った `cwd` を明示しても失敗しない。`TEMP` は実行ごとのフォルダー。PowerShell には `ui.disable: false` が必要で、起動の失敗はエラーダイアログを待ってタイムアウトまで続くことがある |

## 次のステップ

- [05 環境の準備](../05-setup.md#windows)：Windows のホストを確かめ、リクエストを実行する
- [アーキテクチャ 03：ポリシーモデル](03-policy-model.md)：ポリシーの各フィールドの意味と検証の仕組み
- [アーキテクチャ 05：IsolationSession](05-isolationsession.md)：もう 1 つのネイティブな Windows バックエンド
