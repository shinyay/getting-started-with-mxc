# ライフサイクルと入出力

[English](../../en/architecture/10-lifecycle-and-io.md) | 日本語

> **レベル：** L300〜L400 · **読む時間：** 約 25 分 · **対象：** MXC v1.3.0

このページでは、3 つのことを説明します。MXC が複数の呼び出しに分けてコンテナーをプロビジョニングし、起動し、実行し、停止し、削除する仕組み、`wxc-exec` がライフサイクルのフェーズを受け取る方法、そしてワークロードの入出力のつなぎ方（キャプチャした出力、ストリーミング出力、PTY（疑似端末）、継承、統合）です。[02 基本概念](../02-core-concepts.md#ライフサイクルワンショットと状態を持つもの)で 2 つのライフサイクルと入出力のモードを知っている読者を想定しています。実際のライフサイクルの実行は [05 IsolationSession](05-isolationsession.md) と [06 WSLc](06-wslc.md) にあるので、このページでは繰り返さずにそちらを参照します。

## ワンショットとライフサイクル

ワンショットのリクエストは、1 回の呼び出しでコンテナーを作成し、コマンドを 1 つ実行し、コンテナーを削除します。ライフサイクルはこれを 5 つの呼び出しに分け、それぞれを別のフェーズとして扱います（[ライフサイクルの設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L129-L144)）。

| フェーズ | 前の状態 | 後の状態 | 保証されること |
|---|---|---|---|
| `provision` | 未プロビジョニング | プロビジョニング済み | コンテナーを割り当て、その ID を返す |
| `start` | プロビジョニング済み | 実行中 | コンテナーがワークロードを受け入れられる |
| `exec` | 実行中 | 実行中 | ワークロードを 1 つ実行する。何回でも呼び出せる |
| `stop` | 実行中 | プロビジョニング済み | コンテナーは止まるが、プロビジョニングしたリソースは残る |
| `deprovision` | プロビジョニング済み | 未プロビジョニング | リソースを解放する。ID はどこにも届かなくなる |

この設計文書には「Detailed design proposal. Compiled 2026-04-28」と書かれています（[状態](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L8)）。利用者向けのガイドは、リリース済みの SDK で同じモデルを説明しています。中身を解釈しない `ContainerId` と、起動、実行、停止、削除の別々の呼び出しです（[コンテナーのライフサイクル](https://github.com/microsoft/mxc/blob/v1.3.0/docs/container-lifecycle.md?plain=1#L57-L69)）。

```mermaid
stateDiagram-v2
    [*] --> Provisioned: provision（コンテナー ID を返す）
    Provisioned --> Running: start
    Running --> Running: exec（繰り返せる）
    Running --> Provisioned: stop
    Provisioned --> [*]: deprovision（ID は無効になる）
```

プラットフォーム側で `provision`、`start`、`stop`、`deprovision` にすることがないバックエンドは、それらのフェーズを何もしない実装のままにできます。`exec` だけは必ず実装します（[ライフサイクルの設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L146-L153)）。ワンショットだけに対応するバックエンドは、ライフサイクルの呼び出しに `unsupported_phase` を返します（[ライフサイクルの設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L155-L163)）。

### ID は呼び出し側が持つ

MXC は呼び出しと呼び出しの間に状態を持ちません。呼び出し側がコンテナー ID を保存し、後のフェーズのたびに渡します（[ライフサイクルの設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L59-L63)）。形式としては正しくても、バックエンドがもう知らないリソースを指す ID は `stale_id` になります（[ライフサイクルの設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L232-L242)）。呼び出しが失敗したときにコンテナーがどの状態に残るかはフェーズごとに決まっていて、呼び出しの途中でプロセスが終了した場合の回復方法も設計に書かれています（[失敗の後](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L1942-L1950)、[回復](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L1957-L1973)）。ID をなくすとコンテナーが残ったままになるので、失敗した後も必ずプロビジョニング解除してください。

MXC は、コンテナー全体のタイムアウトを強制しません。呼び出しをまたいで経過時間を追うには状態が要るため、タイムアウトの扱いは各バックエンドが下位の API で決めます（[ライフサイクルの設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L2063-L2065)）。`process.timeout` は `exec` ごとに渡し、その回のワークロードだけを制限します（[ライフサイクルの設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L901-L902)）。

<!-- figure:A10 -->
![図 A10：ライフサイクルは実行を 5 つのフェーズに分け、その間の ID は呼び出し側が持つ](../../../assets/figures/ja/lifecycle-phases.svg)

<details>
<summary>図 A10 の説明</summary>

ライフサイクルの 5 つのフェーズを、状態のレーンと、順に並べた呼び出しで示した図。レーンは上から、実行中（ワークロードを受け入れる）、プロビジョニング済み（リソースがある）、未プロビジョニング（ID はどこにも届かない）。各呼び出しの丸は、その呼び出しの後の状態のレーンに置き、矢印が順につなぐ。（1）provision で、プロビジョニング済みになり、ID が返る。（2）start で実行中になる。（3）exec と（4）もう一度の exec は、実行中のまま。exec は何度でも呼べる。（5）stop でプロビジョニング済みに戻り、リソースは残る。（6）deprovision で未プロビジョニングになり、ID は無効になる。下の赤い帯は、ライフサイクルを持つのが一部のバックエンドだけであること。V1 の SDK では IsolationSession と WSLc。この PC では、ProcessContainer の provision が malformed\_request、終了コード 1 になった（2026-12-22）。いちばん下の強調した帯は、状態を呼び出し側が持つこと。MXC は呼び出しの間に何も持たないので、コンテナー ID を保存して毎回渡し、失敗した後も必ず deprovision する。

</details>
<!-- /figure:A10 -->

### ライフサイクルに対応するバックエンド

どこを見るかで答えが変わります。

| 情報源 | ライフサイクルのフェーズを持つバックエンド |
|---|---|
| V1 の SDK（`provision`） | IsolationSession と WSLc（[ライフサイクルの設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L296-L299)） |
| `schema.md` | `isolation_session`、`windows_sandbox`、`wslc`。Windows Sandbox には実験的な機能の許可が必要で、IsolationSession には不要（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L791-L793)） |
| 開発用スキーマ 1.1.0-alpha | `windows_sandbox`、`isolation_session`、`microvm`、`wslc`、`w365_agents`（[開発用スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/dev/mxc-config.schema.1.1.0-alpha.json#L201-L286)） |
| エンジンの振り分け | 同じ 5 つ。`provision` のリクエストでそれ以外の封じ込めを指定すると、振り分けの前にパーサーが `malformed_request` として拒否します（[config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L224-L234)、[containment.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/dev/state_aware/provision/containment.rs#L6-L41)）。ライフサイクルの実装を持たないバックエンドが振り分けまで届いた場合は `unsupported_phase` です（[state_aware.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/state_aware.rs#L101-L163)） |
| エンジン内の型付き SDK の経路 | WindowsSandbox、IsolationSession、WSLc のみ（[state_aware.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/state_aware.rs#L345-L351)） |

`schema.md` には MicroVM と Windows 365 for Agents が載っていません。しかし開発用スキーマとエンジンはこの 2 つを扱っていて、v1.1.0 では MicroVM にライフサイクルの操作が加わりました（[v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0)）。これらのバックエンドには開発用の契約と明示的な許可が必要です（[02 基本概念](../02-core-concepts.md#実験的なバックエンドと許可)）。[09 実験的なバックエンド](09-experimental-backends.md)も見てください。セッションのフェーズ（`provision-session` と `deprovision-session`）を持つのは WSLc だけです。コンテナーが参加するセッションを持つバックエンドが、ほかにないためです（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L776-L789)）。

## 実行ツールがフェーズを受け取る方法

作成のリクエストには `phase`、`sandboxId`、`sessionId` がありません。実行ツールでライフサイクルを呼び出すときは、フェーズを `--operation` で、対象を `--container-id` か `--session-id` で指定します。実行ツールはそれらを JSON に差し込んでから、同じ契約のパーサーに渡します（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L48-L55)）。設計にはコマンドラインの例があります（[ライフサイクルの設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L500-L508)）。

```text
wxc-exec.exe policy.json --operation provision-session
wxc-exec.exe policy.json --operation provision
wxc-exec.exe policy.json --operation start --container-id iso:abc
wxc-exec.exe policy.json --operation exec --container-id iso:abc -- command arg
wxc-exec.exe policy.json --operation stop --container-id iso:abc
wxc-exec.exe policy.json --operation deprovision --container-id iso:abc
wxc-exec.exe policy.json --operation deprovision-session --session-id wslcsess:0123456789abcdef0123456789abcdef
```

この受け渡しには、次の決まりがあります。

- `--container-id` は `start`、`exec`、`stop`、`deprovision` で必須で、`provision` では受け付けません（[ライフサイクルの設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L252-L257)）。
- プロビジョニングとセッションのリクエストには、今までどおり `containment` を書きます。ほかのフェーズは、コンテナー ID のプレフィックスで振り分けます（[ライフサイクルの設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L513-L516)）。
- JSON の中の `phase`、`sandboxId`、`sessionId` は、コマンドラインを上書きするのではなく拒否されます。これは単体テストで確認されています（[config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L5188-L5204)）。
- `--operation` は、セットアップのモード、プローブ、強制回収、監査のモードと組み合わせられません（[ライフサイクルの設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L518-L522)）。
- `--operation start` 用に残しておくファイルは、CONTRIBUTING のとおり `<!-- mxc-config: phase=start -->` という目印を付けると、このガイドの CI が確認します。

### エラー

ライフサイクルの失敗には、決まった 12 個のコードを使います（[エラーコード](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L922-L935)）。

| コード | 主な原因 |
|---|---|
| `malformed_request` | JSON の形が正しくない、フィールドが足りないか不明、フェーズに合わないフィールドがある |
| `unsupported_containment` | `containment` か ID のプレフィックスが示すバックエンドが、このビルドにない |
| `unsupported_phase` | ワンショット専用のバックエンドへのライフサイクルの呼び出し、またはその逆 |
| `backend_unavailable` | ランタイムがないか止まっている、または実験的なバックエンドが許可されていない |
| `malformed_id`、`stale_id` | ID を解釈できない、またはもう存在しないリソースを指している |
| `not_provisioned`、`not_started`、`already_started`、`already_stopped` | フェーズがいまの状態に合わない |
| `policy_validation` | 形としては正しいリクエストが、バックエンドの規則に反している |
| `backend_error` | 上記以外。詳細は `details` に入る |

v1.3.0 では、1 つの場合がこの表のとおりになりません。`wslc` か `isolation_session` の機能なしでビルドすると、そのバックエンドに対するライフサイクルの操作は、検査も含めてすべて `backend_unavailable` を返します。ワンショットのリクエストは `unsupported_containment` になります（[state_aware.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/state_aware.rs#L155-L160)、[run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L219-L220)）。Linux でも同じ `backend_unavailable` になり、これはほかの OS のバックエンドに対するライフサイクルの操作に、エラーの契約が割り当てているコードです（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L887)）。Windows と Linux でのライフサイクルの場合は、[L200-05](../../../workshops/L200-05-pre-run-checks/README.ja.md) で確かめられます。

実行ツールの終了コードはこのコードに従います。拒否されたリクエストは `1` で、ホストが使えないときやランタイムの障害は `-1` で終了します（[ライフサイクルの設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L671-L677)）。

### ProcessContainer に対するライフサイクルのフェーズ

ProcessContainer にはライフサイクルがありません。次の実行は、`wxc-exec` がそれをどう拒否するかを示すもので、コンテナーは作成されていません。このページの出力の最後の行（`exit code N`）は実行ツールの終了コードで、読みやすくするために書き足したものです。

このページのリクエストでは、ユーザープロファイルの下に置いた実験用のフォルダーを `%USERPROFILE%\mxc-lab\work` と書いています。MXC はこれらのパスの環境変数を展開しないため、実行するときは完全なパスに書き換えてください。2026-12-22 には、`readonlyPaths` に `%USERPROFILE%\mxc-lab\work` と書くと `policy_validation`（"expected a fully qualified Windows filesystem path"）になりました。`cwd` に書くと失敗せず、相対の `cwd` と同じく、子プロセスは `C:\WINDOWS\System32` で始まりました（[03 ポリシーモデル](03-policy-model.md#封じ込めに影響するプロセスの設定)）。

`provision` に使ったワンショットのリクエストは次のとおりです。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "cmd.exe /d /c echo hello",
    "timeout": 10000,
    "cwd": "%USERPROFILE%\\mxc-lab\\work"
  }
}
```

```text
> wxc-exec.exe start.json --operation provision
{"error":{"code":"malformed_request","message":"Unsupported containment for provision phase"}}
exit code 1

> wxc-exec.exe start.json --operation start --container-id abc
{"error":{"code":"malformed_request","message":"Invalid start request: Invalid configuration at `process`: unknown field `process`, expected one of `$schema`, `_comment`, `version`, `phase`, `sandboxId`, `telemetry` at line 2 column 11"}}
exit code 1
```

`start` のリクエストに書けるのは、`version` といくつかのメタデータのフィールドだけです。最小の本文 `{ "version": "1.0.0" }` にすると、次は ID が確認されます。

```text
> wxc-exec.exe phase-min.json --operation start --container-id abc
{"error":{"code":"malformed_id","message":"sandbox_id \"abc\" is missing the `<prefix>:...` form"}}
exit code 1

> wxc-exec.exe phase-min.json --operation start --container-id processcontainer:abc
{"error":{"code":"unsupported_containment","message":"no state-aware backend registered for prefix \"processcontainer\""}}
exit code 1
```

つまり、ProcessContainer の `provision` は、設計がワンショット専用のバックエンドについて書いている `unsupported_phase` ではなく、`malformed_request` として拒否されます。provision の契約が受け付ける封じ込めはライフサイクルの 5 つだけなので、リクエストはバックエンドに届く前にパーサーで拒否されます（上の表を参照）。また、どのライフサイクルのバックエンドも持たない ID のプレフィックスは `unsupported_containment` になります。どちらも、設計が拒否されたリクエストについて書いているとおり `1` で終了します。

## 入出力

SDK は、名前は違っても同じ起動のモードを提供しています（[Rust API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L14-L22)、[Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L12-L17)、[.NET API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L16-L18)）。

| モード | 呼び出し側が受け取るもの | 補足 |
|---|---|---|
| run（キャプチャした出力） | ワークロードの終了後に stdout、stderr、終了コード | ワークロードの stdin は EOF になる |
| spawn（ストリーミング出力） | 生きたパイプと、wait、kill、dispose を持つプロセスのハンドル | stdin に書き込める。リファレンスが挙げるのは WSLc だが、L200-04 では ProcessContainer と Bubblewrap でも書き込めた |
| PTY | 疑似端末 | バックエンドによる。下を参照 |
| 継承した stdio | ワークロードが呼び出し側のコンソールのハンドルをそのまま使う | v1.1.0 で追加 |
| stdout と stderr の統合パイプ | stdout と stderr を書き込み順に 1 本のパイプで受け取る | ProcessContainer のみ。v1.2.0 で追加 |

モードごとの詳細です。

- **キャプチャした出力。** キャプチャする実行ではワークロードの stdin が EOF になり、生きたプロセスは wait、kill、dispose を自分で持ちます（[ライフサイクルの設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L325-L329)）。
- **ストリーミング出力。** IsolationSession と WSLc は、生きたパイプでの実行に stdin、stdout、stderr を用意します（同じ情報源）。API リファレンスは、WSLc の `spawn` で stdin に書き込めると説明しています（[Rust API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L255-L259)）。.NET では stdin を破棄すると EOF が届きます（[.NET API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L144-L145)）。[L200-04](../../../workshops/L200-04-ways-to-run/README.ja.md) では、ProcessContainer と Bubblewrap でも、3 つの SDK のすべてで stdin に書き込めました。出力のストリームは、wait の前に受け取ります。wait は、誰も受け取っていないストリームを読み切って捨てるからです（[Node SDK の README](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/README.md?plain=1#L105-L107)）。L200-04 では、wait の後でストリームを受け取ると、Node と .NET の SDK は例外を投げ、Rust の `take_stdout()` はエラーなしで `None` を返しました。WSLc のプロセスを kill すると、約 1 分後にそのコンテナーが削除されます（[Rust API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L266-L272)）。
- **PTY。** 作成して実行（ワンショット）の PTY は IsolationSession、Bubblewrap、LXC、Seatbelt で使えます。既存のコンテナーでの PTY は IsolationSession だけです（[Rust API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L24-L30)）。エンジンの中では、ライフサイクルの PTY 実行は Windows 365 for Agents と IsolationSession につながっています（[state_aware.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/state_aware.rs#L460-L499)）。上の 4 つ以外のバックエンドでは、ProcessContainer も含めて、ワンショットの PTY は `unsupported_containment` で失敗します（[dispatch.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/dispatch.rs#L133-L146)）。それでも Node の SDK は、Windows では `node-pty` の下で `wxc-exec` を起動して、ProcessContainer の PTY を開けます。ただし、リクエストが `processcontainer` を指定した場合だけです（[container.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/container.ts#L463-L467)）。L200-04 では、この両方を試します。v1.3.0 からは、リクエストはコマンドラインではなく環境変数 `MXC_CONFIG_BASE64`（`--config-env`）で `wxc-exec` に渡ります（[Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L38-L42)、[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L51-L52)、[v1.3.0](https://github.com/microsoft/mxc/releases/tag/v1.3.0)）。
- **継承した stdio。** ProcessContainer、Bubblewrap、Seatbelt で使えます（[Rust API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L36-L42)、[v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0)）。
- **stdout と stderr の統合パイプ。** `MergedPipes` は 2 つのストリームを 1 本のパイプにまとめます。Rust では `take_stderr()` が `None` を返し、ほかのバックエンドでは `UnsupportedContainment` になります（[Rust API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L44-L48)）。.NET には `SpawnStdio.MergedPipes` があります（[.NET API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L36-L39)）。Node の V1 SDK にはなく、`SpawnStdio` は `'pipes' | 'inherit'` だけです（[Node の型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L856-L864)、[Rust の型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L807-L817)、[v1.2.0](https://github.com/microsoft/mxc/releases/tag/v1.2.0)）。

### `wxc-exec` を通した stdin

上の EOF の決まりは SDK のキャプチャについてのものです。`wxc-exec` 自体は、自分の標準ハンドルをそのままワークロードに渡します。デバッグログには `STDIO mode: passthrough (forwarding parent handles to child)` と出ます。次のリクエストでは、`sort` は実行ツールの stdin に来たものを読みます。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "cmd.exe /d /c sort & echo sort reached end of input",
    "timeout": 10000,
    "cwd": "%USERPROFILE%\\mxc-lab\\work"
  },
  "filesystem": {
    "readonlyPaths": ["%USERPROFILE%\\mxc-lab\\work"]
  }
}
```

```text
> wxc-exec.exe stdin.json < nul
sort reached end of input
exit code 0

> "banana`napple" | wxc-exec.exe stdin.json
apple
banana
sort reached end of input
exit code 0
```

`cwd` は `readonlyPaths` にも入れています。この許可がないと、コンテナーが自分の作業フォルダーを開けないため、`cmd.exe` が `The current directory is invalid.` と出力します。

## タイムアウトと終了

`process.timeout` の単位はミリ秒です。ProcessContainer では、コマンドの終了を待つ時間を制限するもので、その後の後片付けは制限しません（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L498-L504)）。詳しくは ProcessContainer の終了処理のページにあります（[プロセスの終了](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/process-termination.md?plain=1#L9-L35)）。

- ネイティブのランナーでは、`0` と `4294967295` はどちらも期限なしです。
- タイムアウトすると `script timed out after <ms>ms` になります。ただし、それだけではプロセスツリーが終了したことにはなりません。
- MXC はその後 `TerminateJobObject` を呼び、呼び出しごとに最大 5 秒間ジョブを確認します。プロセスが残っていれば、自分の stderr に `sandbox job did not fully drain within the teardown window (continuing)` と書き込みます。

SDK ごとのタイムアウトの報告のしかたです。

| SDK と経路 | 報告 |
|---|---|
| Rust の `wait` | `Exited(code)` の代わりに `WaitResult::TimedOut`（[Rust の型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L925-L933)） |
| Node の `runInContainer` | `timedOut: true` と途中までのテキスト（[Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L35-L36)） |
| Node の ProcessContainer の PTY | `timeoutMs` は `wxc-exec` に届くが、`wait().timedOut` はどちらの場合も `false`（[Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L38-L40)） |
| .NET のキャプチャする実行 | `TimedOut = true` とそれまでに集めたテキスト（[.NET API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L41-L42)） |
| .NET の生きたプロセス | 期限を確認するのは `Wait` か `WaitAsync` の実行中だけ（[プロセスの終了](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/process-termination.md?plain=1#L19)） |

設計は、タイムアウトは型付きのエラーではなく「sentinel exit codes」として表れると書いています（[ライフサイクルの設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L956-L958)）。`wxc-exec` v1.3.0 で `"timeout": 1000` の空ループを実行すると、2 回とも約 2.5〜3.8 秒後に次のように終わりました。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "cwd": "%USERPROFILE%\\mxc-lab\\work",
    "commandLine": "cmd.exe /d /c echo started & for /l %i in (1,1,100000000) do @rem",
    "timeout": 1000
  },
  "filesystem": {
    "readonlyPaths": ["%USERPROFILE%\\mxc-lab\\work"]
  }
}
```

```text
> wxc-exec.exe timeout.json
started

{"error":{"code":"backend_error","message":"script timed out after 1000ms: script timed out after 1000ms"}}
exit code -1
```

実行ツールは、タイムアウトを stderr の `backend_error` のエンベロープとして報告し、ランタイムの障害を表す `-1` で終了します。メッセージは同じ文が 2 回続いています。期限の前に書いた出力（`started`）は、そのまま stdout に届きます。

## 検証した内容

| 内容 | 環境 | 結果 |
|---|---|---|
| ProcessContainer に対する `--operation provision` と `--operation start` | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | 2026-12-22 に確認。上のとおり `malformed_request`、`malformed_id`、`unsupported_containment` で、いずれも終了コード `1` |
| `wxc-exec` を通した stdin（`< nul` とパイプで渡したテキストでの `sort`） | 同上 | 2026-12-22 に確認。実行ツールは自分の stdin をそのまま渡す |
| `"timeout": 1000` を超える空ループ | 同上 | 2026-12-22 に確認（2 回）。`backend_error` のエンベロープ、終了コード `-1` |
| `readonlyPaths` と `cwd` に書いた `%USERPROFILE%\mxc-lab\work` | 同上 | 2026-12-22 に確認。展開されない。`readonlyPaths` では `policy_validation`（終了コード `1`）、`cwd` では子プロセスが `C:\WINDOWS\System32` で始まった（終了コード `0`） |
| IsolationSession と WSLc のライフサイクルのフェーズ | — | このページでは実行していない。[05 IsolationSession](05-isolationsession.md) と [06 WSLc](06-wslc.md) を参照 |
| SDK の run、spawn、PTY、継承した stdio、統合パイプ、タイムアウト | 上の PC の ProcessContainer と、WSL2（Ubuntu 24.04.1）の Bubblewrap。TypeScript、C#、Rust の SDK 1.3.0 | 2026-12-23 に [L200-04](../../../workshops/L200-04-ways-to-run/README.ja.md#検証の記録) で確認。LXC、IsolationSession、WSLc、Seatbelt では実行していない |

## まとめ

| テーマ | 覚えておくこと |
|---|---|
| フェーズ | `provision`、`start`、`exec`（繰り返せる）、`stop`（プロビジョニング済みに戻る）、`deprovision` |
| 状態 | MXC は呼び出しの間に状態を持たない。呼び出し側が ID を保存し、必ずプロビジョニング解除する |
| バックエンド | V1 の SDK は IsolationSession と WSLc。開発用の契約では Windows Sandbox、MicroVM、Windows 365 for Agents も |
| 実行ツール | `--operation` と `--container-id` または `--session-id`。JSON の中の振り分け用フィールドは拒否される |
| エラー | 12 個のコード。拒否されたリクエストは `1`、ランタイムの障害は `-1` で終了 |
| 入出力 | キャプチャ（stdin は EOF）、ストリーミング、PTY、継承、統合（ProcessContainer のみ。Node にはない） |
| タイムアウト | 報告のしかたは SDK ごとに違う。`wxc-exec` は `backend_error` を出して `-1` で終了 |

## 次のステップ

- [05 IsolationSession](05-isolationsession.md)：実際のホストでのライフサイクル全体
- [06 WSLc](06-wslc.md)：WSLc のセッション、stdin のストリーミング、ライフサイクル
- [11 Learning Mode の内部](11-learning-mode-internals.md)：ワンショットの ProcessContainer の実行で、拒否されたアクセスを記録する方法
