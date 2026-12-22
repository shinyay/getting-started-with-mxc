# 契約とスキーマ

[English](../../en/architecture/02-contracts-and-schemas.md) | 日本語

> **レベル：** L300〜L400 · **読む時間：** 約 20 分 · **対象：** MXC v1.3.0

このページでは、リクエストの JSON を契約として説明します。MXC v1.3.0 が受け付けるバージョン、文書が `ExecutionRequest` になるまでの流れ、スキーマのファイルの出どころ、そして呼び出し側を壊さずに契約を変えていく方法です。契約のバージョンは [02 基本概念](../02-core-concepts.md#契約のバージョン) で、実験的なバックエンドの許可は [同じページ](../02-core-concepts.md#実験的なバックエンドと許可) で紹介しました。このページではコードの中まで踏み込みます。解析が全体の流れのどこにあるかは [01 全体像とレイヤー](01-overview-and-layers.md) で示しています。以下の失敗するリクエストは、どれも `wxc-exec.exe` と ProcessContainer で実行し、出力は表示されたとおりに写しています。

## 厳密に指定する 3 つのバージョン

リクエストは `version` で契約を指定します。MXC v1.3.0 が受け付ける文字列は、ちょうど 3 つです（[containment-policy の README](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/README.md?plain=1#L7-L16)）。

| `version` | 状態 | スキーマのファイル |
|---|---|---|
| `0.9.0-alpha` | 公開済み。サポートされる最小のバージョン | `schemas/stable/mxc-config.schema.0.9.0-alpha.json` |
| `1.0.0` | 公開済み。現在の安定版の契約で、変更されない | `schemas/stable/mxc-config.schema.1.0.0.json` |
| `1.1.0-alpha` | 開発中。変更可能で、公開までに変わることがある | `schemas/dev/mxc-config.schema.1.1.0-alpha.json` |

文字列は、登録されている綴りと完全に一致するかどうかで判定します。ソースには "No semantic version ranges or normalization are applied" とあり、セマンティックバージョンの範囲指定も正規化も行いません（[version.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/version.rs#L4-L40)）。そのため `1.0`、`1.0.1`、`1.1.0` はどれも拒否されます。同じ 3 つの値は [`schema-version.json`](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/schema-version.json#L3-L11) にも `min`、`stableLatest`、`maxSupported` として載っていますが、これらの定数は、その範囲にあるほかのバージョンを認めるものではありません（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L164-L178)）。

## JSON から `ExecutionRequest` まで

解析は決まった手順で進み、すべて `mxc_common` の中で行われます。

1. [`probe_version`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/version.rs#L67-L86) は `version` だけを読み、ほかのフィールドは無視します。`version` がない、重複している、文字列でない場合は "Invalid version declaration" になり、知らない文字列ならサポートされないバージョンになります（[version.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_contract/version.rs#L43-L56)）。
2. [`parse_exact_mxc_request_json`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L619-L625) は、文書をそのバージョン専用のパーサーに渡します。[`parse_exact_v0_9`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L421-L442)、[`parse_exact_v1_0`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L514-L535)、[`parse_exact_development`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L599-L617) のどれかです。それぞれが契約ごとの閉じた Rust の型にデシリアライズするので、知らないフィールドはエラーになります。
3. [`config_contract_adapters`](https://github.com/microsoft/mxc/tree/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_contract_adapters) にあるバージョンごとのアダプター（`v0_9`、`v1_0`、`dev`）が、型付きのリクエストを変換します。ワンショットのリクエストは `CommonRequestIR` に、ライフサイクルのリクエストは状態を持つ処理の入力になります（[v1_0 のアダプター](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_contract_adapters/v1_0/mod.rs#L12-L31)）。
4. [`CommonRequestIR`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/common_request_ir.rs#L4-L33) は、バージョンに依存しない中間形式です。`pub(crate)` で、それ自体の JSON やスキーマは持ちません（[schema-codegen.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/build-and-test/schema-codegen.md?plain=1#L44-L48)）。
5. [`normalize_common_request_ir`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1441-L1463) は IR を確かめ（たとえば、ワンショットの入口に送られた `phase` や `sandboxId` を拒否します）、エンジンとすべてのバックエンドが受け取る [`ExecutionRequest`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L1068-L1116) を組み立てます。

バージョンごとにアダプターがあるので、エンジンとバックエンドが契約のバージョンを目にすることはありません。1 つの契約にしかないフィールドは、その契約のアダプターで処理します。

## スキーマのファイルとコード生成

基準になるのは Rust の契約の型です。JSON Schema のファイル、TypeScript のワイヤー型、C# の型は、この型から生成されます（[schema-codegen.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/build-and-test/schema-codegen.md?plain=1#L5-L18)）。

- 公開済みのスキーマは変更されません。安定版のスキーマは "PUBLISHED IMMUTABLE FILE - DO NOT EDIT" というコメントで始まり（[1.0.0 のスキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/stable/mxc-config.schema.1.0.0.json#L1-L6)）、マージベースにある安定版のスキーマが変更または削除されると `check-contract-codegen.js` が失敗します（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L496-L506)）。
- 開発用のスキーマは "GENERATED FILE" です（[1.1.0-alpha のスキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/dev/mxc-config.schema.1.1.0-alpha.json#L1-L6)）。エディターと検証のために派生させたファイルで、基準は Rust の型のままです（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L211-L219)）。
- 廃止されたバージョンのファイルはリポジトリに残りますが、パーサーはそのバージョンを拒否します（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L211-L213)）。

このガイドは 3 つのスキーマを変更せずにコピーして持っていて、文書に載せたリクエストの JSON をすべて、CI でこれらのスキーマに照らして検証しています（[schemas/mxc](../../../schemas/mxc/README.md)）。

## 3 つのバージョンの軸

MXC は 3 種類のバージョンを分けて扱います（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L152-L193)）。

| 軸 | 答える問い | 置き場所 |
|---|---|---|
| スキーマのバージョン | どのフィールドがあり、何を受け付けるか | リクエストの JSON の `version` |
| 製品のバージョン | 手元にある MXC のバイナリと SDK のパッケージ。v1.3.0 など | Rust のワークスペース、npm と .NET のパッケージのバージョン |
| ホストのケーパビリティ | この OS が何を適用できるか | 実行時に調べる。リクエストの文字列にはならない |

製品のリリースでは、契約を変えずにバグを修正できます。また、スキーマの `version` で Windows のバックエンドが決まるわけではありません。ProcessContainer がポリシーをすべて適用するにはネイティブの PSEC への対応が必要で、それを決めるのは実行時のホストです。

SDK には 2 系統の API があります（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L99-L116)）。型付きの V1 API（`ContainerRequest` とライフサイクルの型）は `1.0.0` だけを対象にしていて、呼び出し側はバージョンを指定しません。V1.Dev API（`mxc_sdk::v1::dev`、`Microsoft.Mxc.Sdk.V1.Dev`、`@microsoft/mxc-sdk/v1/dev`）は、呼び出し側が `version` を宣言した JSON を受け取ります。"Dev" という名前は開発用の契約を選ぶものではなく、`1.1.0-alpha` を選んでも実験的なバックエンドは許可されません（[dev の policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/dev/policy.md?plain=1#L3-L11)）。許可は文書の外にある別のスイッチで、実行ツールでは `--experimental`、`mxc_ffi` のエクスポートでは整数の引数 `experimental` です（[mxc_ffi lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/src/lib.rs#L26-L35)）。.NET の SDK では、[01 全体像とレイヤー](01-overview-and-layers.md) で示したとおり、型付きの V1 の `Run` は常に `0` を渡し、V1.Dev の `RunJson` は呼び出し側の experimental のオプションを渡します。

## 実行の前に拒否されるリクエスト

リクエストが失敗する場所は 3 つあります。バージョンのプローブ、厳密なパーサー、解析のあとの確認です。最初の 2 つでは `malformed_request` になります。

登録されていないバージョンを `unknown-version.json` として保存します。

<!-- mxc-config: invalid -->
```json
{
  "version": "2.0.0",
  "containment": "processcontainer",
  "process": { "commandLine": "cmd.exe /c echo hello" }
}
```

```powershell
wxc-exec.exe unknown-version.json
```

実行ツールは `1` で終了し、標準エラー出力に 1 行のメッセージとエラーの JSON を書き出します。

```text
Configuration parse error: Unsupported contract version. Registered versions are: 0.9.0-alpha, 1.0.0, 1.1.0-alpha
{"error":{"code":"malformed_request","message":"Configuration parse error: Unsupported contract version. Registered versions are: 0.9.0-alpha, 1.0.0, 1.1.0-alpha"}}
```

`version` がない場合は、ほかのフィールドを読む前にプローブで止まります（終了コード `1`。ここからはエラーの JSON だけを示します）。

<!-- mxc-config: invalid -->
```json
{
  "containment": "processcontainer",
  "process": { "commandLine": "cmd.exe /c echo hello" }
}
```

```text
{"error":{"code":"malformed_request","message":"Configuration parse error: Invalid version declaration: missing field `version` at line 4 column 1"}}
```

開発用の契約のフィールドを `1.0.0` の文書で使うと、知らないフィールドとして扱われます。`processContainer.services` は `1.1.0-alpha` にしかありません（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L88-L112)、[dev のスキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/dev/mxc-config.schema.1.1.0-alpha.json#L1341-L1345)）。

<!-- mxc-config: invalid -->
```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": { "commandLine": "sc.exe query type= service state= all" },
  "processContainer": {
    "services": { "enumerateVisible": true }
  }
}
```

```text
{"error":{"code":"malformed_request","message":"Configuration parse error: Invalid one-shot request: Invalid configuration at `processContainer.services`: unknown field `services`, expected one of `leastPrivilege`, `learningMode`, `capabilities`, `captureDenials`, `ui`, `filesystem`, `network` at line 6 column 14"}}
```

`"version": "1.1.0-alpha"` にすると、同じ文書を解析できます。ただし、このホストではやはり失敗します。このフィールドには PSEC 1.3 が必要で、この Windows のビルドにはないからです。実行ツールは、[01 全体像とレイヤー](01-overview-and-layers.md) で示した "SECTION: Request simplified" の行を出力したあと、`-1` で終了します。

```json
{
  "version": "1.1.0-alpha",
  "containment": "processcontainer",
  "process": { "commandLine": "sc.exe query type= service state= all" },
  "processContainer": {
    "services": { "enumerateVisible": true }
  }
}
```

```text
{"error":{"code":"backend_unavailable","message":"Windows ProcessContainer requires PSEC 1.3 service enumeration support for processContainer.services"}}
```

これが一般的な規則で、スキーマに合っていても適用できるとは限りません。ポリシーの文書には "A schema-valid request may still be rejected if the selected backend or host cannot enforce it" とあり、スキーマに合ったリクエストでも、選んだバックエンドやホストが適用できなければ拒否されることがあります（[1.0.0 の policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L11-L16)）。上のメッセージは ProcessContainer のランナーが出しています（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L288-L299)）。規則によっては、もっと早く、リクエストの解析中に確かめられます。1.0.0 のポリシーによると、ProcessContainer でプロキシを使うには内向き（ingress）の通信を許可する必要があります（[1.0.0 の policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L100-L114)）。次のリクエストはスキーマに合っています。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": { "commandLine": "cmd.exe /c echo hello" },
  "network": {
    "egress": { "default": "deny" },
    "ingress": { "default": "deny" }
  },
  "runtimeConfig": { "networkProxy": "http://127.0.0.1:8080" }
}
```

```text
{"error":{"code":"malformed_request","message":"Configuration parse error: ProcessContainer runtimeConfig.networkProxy requires network.ingress.default='allow'"}}
```

終了コードは `1` です。この確認は共通のネットワークのパーサーにあります（[network_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/network_parser.rs#L346-L382)）。`normalize_common_request_ir` が `ExecutionRequest` を組み立てる途中でこれを呼ぶので（[config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1694-L1702)）、バックエンドのコードではなく `malformed_request` を返します。すべてのバックエンドに共通するほかの規則は [`validate_common`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/validator.rs#L147-L175) にあります。

エラーコードは決まった集合で、ほかの値は返りません（[設計：コンテナーのライフサイクル](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L920-L935)。2026-04-28 にまとめられた設計案です）。バージョン管理の設計は、失敗ごとにコードと終了コードを対応づけています（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L868-L894)）。

| 対処するのはだれか | コード | 終了コード |
|---|---|---|
| リクエスト：別のリクエストなら成功する | `policy_validation` | `1` |
| ホスト：リクエストを変えても解決しない | `backend_unavailable` | `-1` |
| ランタイム：受け付けた実行の途中 | `backend_error` | `-1` |
| フェーズに固有のエラー | `malformed_request`、`unsupported_containment`、`unsupported_phase`、`malformed_id` | `1` |

同じ設計には、SDK v1 との互換性のために残しているコードがあると書かれています。そのため、上の PSEC 1.3 の実行のように、バックエンドが適用できないポリシーでも `backend_unavailable` を返すことがあります。

<!-- figure:A02 -->
![図 A02：リクエストがどこで止まるかで、返るエラーが決まる](../../../assets/figures/ja/request-checks.svg)

<details>
<summary>図 A02 の説明</summary>

リクエストの JSON がプロセスとして動くまでの 5 つの確認を、左から右へ並べた図。各段の中に、そこで止まったときに返るエラーのコードを書いた。1 は版を読む段で、probe\_version は version だけを読む。version がない、重複している、登録されていないときは malformed\_request。2 は版どおりに解析する段で、版ごとの閉じた型で解析する。services など、1.0.0 にないフィールドは malformed\_request。3 は正規化の段で、CommonRequestIR を ExecutionRequest にする。ワンショットのリクエストに phase があると malformed\_request。4 はバックエンドを選ぶ段で、resolve\_runner が containment を解決する。実験的なバックエンドを許可なしで使ったときと、Windows のビルドに MicroVM がないときは backend\_unavailable。それ以外で、ビルドに含まれないものやほかの OS のものは unsupported\_containment。5 はこのホストで強制する段で、ランナーがサンドボックスを作る。ホストが強制できなければ backend\_unavailable、実行中に失敗すれば backend\_error。通ればプロセスが動き、終了コードはワークロードのものになる。下の赤い帯は、スキーマに合っていても強制できるとは限らないこと。この PC では、1.1.0-alpha で processContainer.services を指定したリクエストが 1〜4 を通り、PSEC 1.3 がないため、5 で backend\_unavailable になった。2026-12-22 に確かめた。

</details>
<!-- /figure:A02 -->

## ルーティングのフィールドは実行ツールが入れる

ライフサイクルのリクエストは `phase` を持ち、既存のサンドボックスに対する操作は `sandboxId` か `sessionId` を持ちます（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L48-L51)）。実行ツールは、これらのルーティングの値をコマンドラインの `--operation`、`--container-id`、`--session-id` からだけ受け取ります。そして、同じ厳密なパーサーを呼ぶ前に、値を文書に挿入します（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L53-L57)、[splice.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/splice.rs#L204-L222)）。一方、`mxc_ffi` のような JSON をそのまま受け取る入口は、`phase` を含む文書も受け付けます（[config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L743-L748)）。

次のファイル `phase-in-file.json` は、スキーマの上では正しい `1.0.0` の `exec` の文書ですが、実行ツールはどちらの方法で渡しても拒否します。

```json
{
  "version": "1.0.0",
  "phase": "exec",
  "sandboxId": "processcontainer:0123",
  "process": { "commandLine": "cmd.exe /c echo hello" }
}
```

```powershell
wxc-exec.exe phase-in-file.json
```

```text
{"error":{"code":"malformed_request","message":"state-aware lifecycle requests require --operation; remove 'phase' and 'sandboxId' from the config JSON"}}
```

`--operation` がないとき、実行ツールはワンショットのリクエストだけを実行し、`phase` を含む文書を拒否します（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1255-L1286)）。`--operation` を付けると、挿入した `phase` がファイルの中の `phase` と重複します。

```powershell
wxc-exec.exe phase-in-file.json --operation exec --container-id processcontainer:0123
```

```text
{"error":{"code":"malformed_request","message":"Invalid phase declaration: duplicate field `phase` at line 5 column 63"}}
```

どちらも終了コードは `1` で、何も作成されません。2 つ目のエラーは標準エラー出力ではなく標準出力に出ます。`wxc-exec` は、状態を持つ処理のエラーを標準出力に、ワンショットのエラーを標準エラー出力に書き出すからです（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L784-L802)）。この規則は単体テストで固定されています（[config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L5188-L5204)）。ProcessContainer にはライフサイクルがないので、このページでは実際のライフサイクルの操作は実行しません。それは [10 ライフサイクルと入出力](10-lifecycle-and-io.md)で行います。

## 契約の変え方

規則は、バージョン管理の設計で決められています。

- **公開済みの契約は変わりません。** 公開済みのスキーマは編集も削除もできません（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L141-L145)）。公開済みの契約のどれにもない機能は、`1.1.0-alpha` からしか使えません（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L164-L178)）。
- **型付きの V1 API は追加によって広がります。** 公開済みの 1.x の契約が広がるのに合わせて広がり、どの契約を対象にするかは SDK が決めます（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L99-L109)）。スキーマの機能を新たに公開するのは、SDK のマイナーリリースです（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L122-L135)）。
- **互換性を壊すスキーマの系列は、V1 を置き換えずに V2 の名前空間として並べて置きます。** 設計には、V1 の呼び出し側を壊すため V2 まで待つ変更が挙げられていますが（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L996-L1007)）、この一覧は設計の段階のもので、約束ではありません。
- **SDK のバージョンとスキーマのバージョンは別々に進みます。** 開発中のプレリリースは、公開済みのメジャーの系列が受け付けるフィールドを残さなければならず、受け付けているフィールドを削除するには新しいメジャーの契約が必要です（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L141-L150)）。

`1.1.0-alpha` が公開されるまでは、その中身はどれも変わる可能性があります。本番のリクエストは `1.0.0` で書いてください。

## 検証した内容

| 内容 | 環境 | 結果 |
|---|---|---|
| バージョン `2.0.0` と、`version` なし | Windows 11 Enterprise 26H2, build 26300.10191, x64, wxc-exec v1.3.0 | 終了コード 1、`malformed_request`（2026-12-22） |
| `1.0.0` での `processContainer.services` | 同じ Windows のホスト | 終了コード 1、`malformed_request`、知らないフィールド（2026-12-22） |
| `1.1.0-alpha` での `processContainer.services` | 同じ Windows のホスト | 解析は成功。終了コード -1、`backend_unavailable`（PSEC 1.3 がない）（2026-12-22） |
| 内向きの通信を拒否したままのプロキシ、`1.0.0` | 同じ Windows のホスト | 終了コード 1、解析中に `malformed_request`（2026-12-22） |
| ファイルの中の `phase`。`--operation exec` なしとあり | 同じ Windows のホスト | どちらも終了コード 1、`malformed_request`。何も作成されない（2026-12-22） |

## まとめ

| 項目 | 覚えておくこと |
|---|---|
| バージョン | `0.9.0-alpha`、`1.0.0`、`1.1.0-alpha` の 3 つだけ。範囲指定も正規化もない |
| 流れ | `probe_version` → 厳密なパーサー → アダプター → `CommonRequestIR` → `normalize_common_request_ir` → `ExecutionRequest` |
| 基準 | Rust の契約の型。スキーマは生成され、公開済みのものは変わらない |
| 軸 | スキーマのバージョン、製品のバージョン、ホストのケーパビリティはそれぞれ独立 |
| 実験的 | 文書や `1.1.0-alpha` では許可されない。許可できるのは `--experimental` か引数 `experimental` だけ |
| 拒否 | バージョンと形の誤りは `malformed_request`、ホストの問題は `backend_unavailable`。スキーマに合っていても適用できるとは限らない |
| ルーティング | 実行ツールは `phase` と ID をコマンドラインから受け取り、ファイルからは受け取らない |

## 次のステップ

- [03 ポリシーモデル](03-policy-model.md)：ポリシーのフィールドが各バックエンドで何を意味するか。
- [04 ProcessContainer](04-processcontainer.md)：ProcessContainer が解析のあとに行う確認。
- [02 基本概念](../02-core-concepts.md#実行する前の確認)：起動する前のプローブとドライラン。
- [01 全体像とレイヤー](01-overview-and-layers.md)：解析が全体の流れのどこにあるか。
