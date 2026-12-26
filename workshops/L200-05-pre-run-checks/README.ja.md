# L200-05 実行する前の確認

[English](README.md) | 日本語

> **レベル：** L200 · **所要時間：** 約 40 分 · **実行環境：** Windows、Linux（パート 2 は Windows のみ） · **言語：** TypeScript、C#、Rust · **対象：** MXC v1.3.0

## 目的

MXC でコマンドを実行する前に何を確かめられるか、それぞれの確認で何が分かり何が分からないか、それでも実行が失敗したらどうすればよいかを学びます。1 つのプログラムが、19 のステップを 4 つのパートに分けて実行します。このホストにどのバックエンドがあるかを SDK に聞き、ProcessContainer がリクエストを受け付けるかを確かめ、ライフサイクルのリクエストを実行せずに検査し、最後に、それまでの確認では見つからないエラーを起こします。エラーごとに、エラーのコードと、誰が対処するかを出力します。同じプログラムを TypeScript、C#、Rust で動かすと、答えがホストだけでなく SDK によっても変わることが分かります。最後の手順では、実行ツールの `wxc-exec` と `lxc-exec` で同じ確認を行い、終了コードだけでは区別できない場合を見ます。

## 対象者と観点

MXC の中でコマンドを実行するプログラムを配布する開発者と、ホストでそのプログラムが動くかを知る必要があるプラットフォームエンジニアが対象です。先に [L100-03](../L100-03-sdk-quickstart/README.ja.md) を終えてください。`wxc-exec --probe` は [L100-01](../L100-01-run-with-wxc-exec/README.ja.md) で紹介しています。いくつかのステップが使うファイルシステムのポリシーは、[L200-01](../L200-01-filesystem-policy/README.ja.md) で説明しています。

このラボは、プログラムをほかの PC に配る前に出てくる疑問に答えます。このホストにはどのバックエンドがあり、その答えは SDK によって変わるのか。ProcessContainer が拒否するリクエストを、`probe` はすべて見つけるのか。コンテナーを作らずにリクエストを検査できるのか。起動まで残るのはどのエラーで、それぞれに対処するのは、リクエストを組み立てるコードか、ポリシーか、ホストか。スクリプトは、MXC のエラーとワークロードの終了コードを見分けられるのか。

## 前提条件

- [L100-03](../L100-03-sdk-quickstart/README.ja.md#前提条件) と同じです。MXC が対応しているホストと、実行したい言語のツールが必要です。管理者権限は要りません。
- Linux では、`npm ci` が TypeScript のプログラムのために `node-pty` をビルドします。必要なものと、ビルドを省く方法は [05 環境の準備](../../docs/ja/05-setup.md#linux-の-typescript先に-c-のビルドツールを入れる) にあります。
- Rust のプログラムは、`mxc-sdk` を既定の feature で使います。既定の feature は空です（[Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L43-L57)）。そのため、使えるバックエンドは Windows では ProcessContainer、Linux では Bubblewrap だけです。バックエンドを含まないビルドが何を報告するかを見るため、このラボではこのままにします。WSLc と IsolationSession を加える方法は [05 環境の準備](../../docs/ja/05-setup.md#rustバックエンドはビルド時の-feature-で選ぶ) にあります。
- [コマンドラインでの確認](#4-コマンドラインで確かめる)には、リリースの zip に含まれる、その OS の実行ツールが必要です。Windows では `wxc-exec.exe`、Linux では `lxc-exec` です（[05 環境の準備](../../docs/ja/05-setup.md#手順-3実行ツールを入手する)）。ない場合は、その確認を飛ばしてください。検証スクリプトも、その確認を飛ばします。

以降のコマンドは、ラボのフォルダー（`workshops/L200-05-pre-run-checks`）からの相対パスを使います。

## 手順

### 1. プログラムを読む

3 つのプログラムは [`node/pre-run-checks.ts`](node/pre-run-checks.ts)、[`dotnet/Program.cs`](dotnet/Program.cs)、[`rust/src/main.rs`](rust/src/main.rs) です。どれも、番号の付いた 19 のステップを 4 つのパートに分けて出力します。各ステップは、確認が返したものを出力します。MXC が拒否したときは、エラーのコードと誰が対処するかを出力し、次の行にメッセージを字下げして出力します。それ以外のエラーはプログラムの不具合なので、プログラムを止めます。フォルダーを許可したり拒否したりするステップのために、各プログラムは自分のフォルダーに `workspace` フォルダーと、その中の `secret` フォルダーを作ります。どの PC でも同じ出力になるように、パスは自分のフォルダーからの相対パス（`.`）で出力します。

ステップが使う関数です。

| 内容 | TypeScript（`@microsoft/mxc-sdk/v1`） | C#（`Microsoft.Mxc.Sdk.V1`） | Rust（`mxc_sdk::v1`） |
|---|---|---|---|
| SDK はこのホストでコンテナーを起動できるか。どのバックエンドで起動できるか（ステップ 1） | `getPlatformSupport()`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L87-L102)） | `MxcPlatform.GetPlatformSupport()`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L362-L376)） | `v1::platform_support()`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L207-L221)） |
| ホストにどのバックエンドがあり、それぞれ何に対応しているか（ステップ 2） | `getAvailableBackends()`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L104-L113)） | `MxcPlatform.GetAvailableBackends()`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L353-L359)） | `v1::available_backends()`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L63-L72)） |
| ProcessContainer はこのリクエストを受け付けるか（ステップ 3〜6、Windows） | `probe(request)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L145-L155)） | `MxcContainer.Probe(request)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L108-L114)） | `v1::probe(request)`。Windows にだけある（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L224-L230)） |
| ライフサイクルのリクエストを実行せずに検査する（ステップ 8〜13） | `validateProvision`、`validateStart`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L300-L318)） | `MxcLifecycle.ValidateProvision`、`MxcLifecycle.ValidateStart`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L205-L231)） | `v1::container::validate_provision`、`validate_start`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L171-L192)） |
| リクエストを実行する（ステップ 7、14〜18） | `run(request)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L189-L196)） | `MxcContainer.Run(request)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L117-L123)） | `v1::run(request, options)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L233-L239)） |

各 SDK のリファレンスは、これらの関数を 1 つの表にまとめています（[Node](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L48-L58)、[.NET](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L48-L58)、[Rust](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L50-L61)）。[02 基本概念](../../docs/ja/02-core-concepts.md#実行する前の確認) でも紹介しています。

MXC のエラーの契約は、すべての失敗を、対処できる側によって分類します。実行ツールの終了コードも、同じ分け方に従います（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L868-L891)、[設計：コンテナーのライフサイクル](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L674-L677)）。プログラムは、コードごとに誰が対処するかを出力します。

| コード | 誰が対処するか（プログラムの出力） | 実行ツールの終了コード |
|---|---|---|
| `malformed_request` | fix the code that builds the request（リクエストを組み立てるコードを直す） | 1 |
| `policy_validation` | change the policy（ポリシーを変える） | 1 |
| `unsupported_containment` | choose a backend that this host has（このホストにあるバックエンドを選ぶ） | 1 |
| `backend_unavailable` | the host or this MXC build lacks something; no request change helps（ホストか、この MXC のビルドに足りないものがある。リクエストを変えても解決しない） | -1 |
| `backend_error` | it failed while running; read the message（実行中に失敗した。メッセージを読む） | -1 |
| `malformed_id` とほかのライフサイクルのコード | check the container ID and its state（コンテナーの ID と状態を確かめる） | 1 |

`backend_unavailable` について、契約は「ホスト」としか書いていません。プログラムが「この MXC のビルド」を加えている理由は、パート 3 で分かります。

### 2. プログラムを実行する

ラボのフォルダーでターミナルを開き、使う言語のプログラムを実行します。コマンドは、PowerShell と bash のどちらでも動きます。

TypeScript：

```bash
cd node
npm ci
node pre-run-checks.ts
```

C#：

```bash
cd dotnet
dotnet run
```

Rust：

```bash
cd rust
cargo run --locked
```

### 3. 出力を読む

Windows では、TypeScript のプログラムが次のように出力します。

```text
Part 1. What this host can run
1. Platform support: supported; backends hyperlight, isolation_session, processcontainer, wslc
2. Available backends: 4
   hyperlight: tier none; capabilities none; 0 warning(s)
   isolation_session: tier none; capabilities none; 0 warning(s)
   processcontainer: tier base-container; capabilities captureDenials, filesystemDeniedPaths, filesystemEnumeratePaths, identitylessLoopbackProxy, ingressHostLoopbackAllow; 0 warning(s)
   wslc: tier none; capabilities none; 0 warning(s)

Part 2. Will ProcessContainer take this request? (probe, Windows only)
3. Probe the host: tier base-container; deny paths yes; enumerate paths yes; IsolationSession yes
4. Probe a request that denies a folder: tier base-container, 0 warning(s)
5. Probe a request with a relative path: refused: filesystem.readonlyPaths contains an invalid path "workspace": expected a fully qualified Windows filesystem path; ProcessContainer does not resolve policy paths against process.cwd
6. Probe a request whose environment has no SystemRoot: tier base-container, 0 warning(s)
7. Run that request: policy_validation, change the policy
   The supplied `process.env` cannot launch a Windows process container because it is missing the required variable(s): SYSTEMROOT, LOCALAPPDATA. MXC uses your `process.env` (an environment of 1 variable(s)) verbatim when `process.inheritDefaultEnv` is false. Set `process.inheritDefaultEnv` to true to layer these entries on the default user environment. Alternatively, add the missing variable(s) to `process.env` — any value will do because the Windows requirement is presence-only — or omit `process.env` entirely to use the default user environment.

Part 3. Dry-run lifecycle requests (validate)
8. Validate a WSLc provision: passes, 0 warning(s)
9. Validate a WSLc provision that denies a folder inside a mounted one: policy_validation, change the policy
   WSLC: deniedPaths entry '.\workspace\secret' is nested under readwritePaths entry '.\workspace'. WSLC mounts host paths as flat volumes and has no overlay primitive to mask a subtree of a mounted path, so this deny cannot be enforced — the path would remain accessible through the parent mount. Remove the denied path, or stop mounting its parent.
10. Validate an IsolationSession provision: passes, 0 warning(s)
11. Validate starting a WSLc container that was never provisioned: passes, 0 warning(s)
12. Validate starting an ID with no backend prefix: malformed_id, check the container ID and its state
   sandboxId must carry a backend prefix: not-an-id
13. Validate starting an ID with an unknown prefix: malformed_id, check the container ID and its state
   sandboxId prefix 'abc' does not match a known state-aware backend

Part 4. When it fails anyway: who acts
14. An empty command: malformed_request, fix the code that builds the request
   container request command must be a non-empty string
15. A relative path in the policy: policy_validation, change the policy
   filesystem.readonlyPaths contains an invalid path "workspace": expected a fully qualified Windows filesystem path; ProcessContainer does not resolve policy paths against process.cwd
16. A backend from another OS: unsupported_containment, choose a backend that this host has
   Bubblewrap is only available on Linux
17. A granted folder that does not exist: ran, exit 0
18. A program that does not exist: backend_error, it failed while running; read the message
   CreateProcessW failed with error code 2 (0x00000002). (CreateProcessW(PROC_THREAD_ATTRIBUTE_SECURITY_ENVIRONMENT) failed: WIN32_ERROR(2) (working directory: C:\ (from drive-root fallback (no usable process.cwd or policy directory))))
19. Errors with operation, nativeCode or remediation: 0 of 8
```

C# と Rust のプログラムも、ステップ 4〜7 と 15〜18 では同じ出力になります。検証スクリプトがこれを比べます。ほかのステップは、以下の各パートで見るとおり、SDK によって異なります。

**パート 1. このホストで何を実行できるか。** プラットフォームの対応状況は、SDK がこのホストでコンテナーを起動できるかと、どのバックエンドで起動できるかを表します。使えるバックエンドは、ホストにあるバックエンドを、それぞれの階層、ケーパビリティ、警告とともに表します（[Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L48-L58)）。どちらの答えも参考の情報です。確認してから起動するまでの間に、ホストが変わることもあります。Windows では、呼び出すたびに答えを調べ直します（[Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L94-L95)）。

答えはホストだけでなく、SDK によっても変わります。同じ PC での結果です。

| SDK | ステップ 1：プラットフォームの対応状況 | ステップ 2：使えるバックエンド |
|---|---|---|
| TypeScript | `hyperlight`、`isolation_session`、`processcontainer`、`wslc` | 同じ 4 つ |
| C# | `isolation_session`、`processcontainer`、`wslc` | TypeScript と同じ 4 つ |
| Rust | `processcontainer` | `processcontainer` |

- C# の SDK は、プラットフォームの対応状況を MXC のネイティブのエンジンから受け取ります。エンジンが Windows で挙げるのは、ProcessContainer、WSLc、IsolationSession、MicroVM だけです（[.NET の型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L966-L979)、[platform.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/platform.rs#L82-L99)）。TypeScript の SDK は、これに加えて Hyperlight と、ホストにあれば Windows Sandbox も挙げます（[platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L285-L288)、[platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L503-L505)）。この 2 つはどちらも実験的なバックエンドで、ホストにあれば使えるバックエンドにも出てきます。一覧にあるバックエンドが、すべて V1 のリクエストで起動できるわけではありません（[Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L53)）。
- Rust のプログラムが ProcessContainer だけを挙げるのは、WSLc、IsolationSession、Hyperlight を組み込む feature なしでクレートをビルドしたからです（[Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L43-L57)）。Rust では、ビルドに含めたバックエンドのうち、このホストで使えるものが返ります。
- ケーパビリティは、バックエンドがこのホストで何を強制できるかを表します。たとえば ProcessContainer は、`deniedPaths` を強制できるときに `filesystemDeniedPaths` を報告します。Linux の Bubblewrap は、プロキシだけを通す外向きの通信をホストが強制できるときに、`proxyEnforcement` を報告します（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1112-L1114)）。

確認は、コンテナーを起動するプログラムの中で、そのプログラムが使う SDK とビルドで行ってください。Linux では、3 つのプログラムがどれも次のように出力します。

```text
1. Platform support: supported; backends bubblewrap
2. Available backends: 1
   bubblewrap: tier none; capabilities proxyEnforcement; 0 warning(s)
```

**パート 2. ProcessContainer はこのリクエストを受け付けるか。** このパートは Windows でだけ動きます。リクエストを渡さないと、`probe` はホストについて答えます（ステップ 3）。ProcessContainer は `base-container` の階層で動き、パスの拒否とフォルダーの一覧に対応していて、ホストには IsolationSession があります。Rust のプログラムが `IsolationSession no` と出力するのは、IsolationSession のバックエンドを含まないビルドは、どのホストでも IsolationSession を使えないと報告するからです（[availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L26-L27)）。

リクエストを渡すと、`probe` はコンテナーを作らずにそのリクエストを評価します。ProcessContainer が受け付けられないリクエストは、例外を投げずに、結果の `error` フィールドで報告します（ステップ 5）。ステップ 4 の拒否を受け付けたのは、このホストがパスの拒否に対応しているからです。対応していないホストでは、`deniedPaths` を含むリクエストは実行の前に拒否されます（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L575-L577)）。ステップ 5 の相対パスは、ステップ 15 の起動と同じメッセージで拒否しました。ProcessContainer には完全修飾のパスが必要で、作業ディレクトリを基準にパスを解決しないからです（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L579-L585)）。

`probe` は、起動時に行う確認をすべて行うわけではありません。環境に `SYSTEMROOT` も `LOCALAPPDATA` もないリクエストを受け付け（ステップ 6）、同じリクエストを起動すると `policy_validation` で拒否されました（ステップ 7）。Node のリファレンスにも、起動時には環境、ネットワークのポリシー、必要な PSEC のバージョンをあらためて検証するとあります（[Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L145-L150)）。`probe` は ProcessContainer がこのホストで何を強制できるかを知るために使い、起動時のエラーも扱ってください。

Windows 以外では、TypeScript の SDK は `Error` を、.NET の SDK は `unsupported_containment` の `MxcException` を投げます。どちらのメッセージも "the request-aware probe is available only for Windows ProcessContainer" です（[probe.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/probe.ts#L91-L95)、[MxcContainer.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/MxcContainer.cs#L36-L46)）。Rust の SDK には Windows 以外で `v1::probe` がないので、それを呼ぶコードはコンパイルできません（[lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/lib.rs#L320-L327)）。Rust のプログラムには、ほかの OS 向けに、このパートの別の版があります。

**パート 3. ライフサイクルのリクエストを実行せずに検査する。** `validateProvision` などの検査の関数は、ライフサイクルの操作のネイティブのドライランを実行します。リクエスト、ポリシー、バックエンドを確かめ、何も作りません（[設計：コンテナーのライフサイクル](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L322-L324)）。

- WSLc が扱えるプロビジョニングは通ります（ステップ 8）。マウントするフォルダーの中のフォルダーを拒否するプロビジョニングは、`policy_validation` で拒否されます（ステップ 9）。WSLc はホストのフォルダーを平らなボリュームとしてマウントするため、その一部を隠せないからです（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L752)）。検査は、何かを作る前に、バックエンドの規則に反するリクエストを見つけます。
- IsolationSession は、すべての通信を許可するネットワークのポリシーで通ります（ステップ 10）。IsolationSession が受け付けるネットワークのポリシーは、これだけです（[IsolationSession の設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-typescript.md?plain=1#L56)）。
- 検査は、コンテナーが存在するかを調べません。一度もプロビジョニングしていない WSLc のコンテナーの開始を検査しても、通ります（ステップ 11）。検査の結果は約束ではありません。リファレンスにも、ホストが変わった場合に後の操作が成功する保証はないとあります（[Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L57-L58)）。
- バックエンドの接頭辞のない ID は、どの SDK でも `malformed_id` になります（ステップ 12）。メッセージは SDK ごとに異なります。
- 未知の接頭辞の場合（ステップ 13）、TypeScript の SDK は `malformed_id` を、C# と Rust の SDK は `unsupported_containment` を返します。MXC の設計に書かれているとおりで、TypeScript の SDK は接頭辞を自分の一覧と照らし合わせ、ほかの SDK は ID の判断を MXC のエンジンに任せます（[設計：コンテナーのライフサイクル](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L925-L928)）。このエラーを扱うプログラムは、どちらのエラーのコードにも備えておく必要があります。

SDK には、ワンショットのリクエストのドライランがありません。検査の関数はライフサイクルの操作にしかなく、リクエストに `dryRun` のオプションもありません（[設計：コンテナーのライフサイクル](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L322-L324)）。ワンショットのリクエストで最も近い確認は `probe` で、Windows でしか使えません。実行ツールには `--dry-run` があり、[コマンドラインでの確認](#4-コマンドラインで確かめる)で使います。

Rust のプログラムと、Linux での 3 つの SDK では、ステップ 8〜11 が `backend_unavailable` になります。

```text
8. Validate a WSLc provision: backend_unavailable, the host or this MXC build lacks something; no request change helps
   the WSLc backend is not available in this build (compiled without the `wslc` feature)
```

Linux では、WSLc と IsolationSession はほかの OS のバックエンドです。エラーの契約は、ほかの OS のバックエンドに対するライフサイクルの操作に `backend_unavailable` を割り当てています（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L887)）。一方、ビルドに含まれていないバックエンドには、同じ表が `unsupported_containment` を割り当てています（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L885)）。ワンショットのリクエストは実際にこのコードになり、"WSLC backend not compiled. Rebuild with --features wslc." と報告されます（[run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L219-L220)）。しかしライフサイクルの関数は、Windows でも `backend_unavailable` を返しました（[state_aware.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/state_aware.rs#L37-L51)）。プログラムが「ホストか、この MXC のビルド」と出力するのは、このためです。[アーキテクチャ 10（ライフサイクルと入出力）](../../docs/ja/architecture/10-lifecycle-and-io.md#エラー)にも、この違いを書いています。

**パート 4. それでも失敗するとき：誰が対処するか。** このパートのステップは、それまでの確認では見つからないリクエストや、プログラムが確認せずに送るかもしれないリクエストを実行します。

- ステップ 14 の空のコマンドは、リクエストを組み立てるコードの誤りで、`malformed_request` になります。どこで見つかるかは SDK ごとに違います。TypeScript の SDK は、リクエストそのものを確かめます（"container request command must be a non-empty string"）。C# の SDK は、MXC のパーサーから、JSON の中の位置とともにエラーを受け取ります。Rust の SDK は "script parameter is required" と報告します。
- ステップ 15 のポリシーは、バックエンドが受け付けられないもので、`policy_validation` になります。Windows では、ポリシーに相対パスがあります。Linux では `..` を含むパスがあり、Bubblewrap はこれを拒否します。MXC は親のフォルダーを子より先にマウントするので、`..` を含むパスがあると、親の許可が子の制限より後に適用されて、その制限が隠れてしまうおそれがあるからです。シンボリックリンクによって意味が変わるため、MXC は `..` を自分で取り除きません（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L476-L481)）。
- ステップ 16 はほかの OS のバックエンドを指定し、`unsupported_containment` になります（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L887)）。
- ステップ 17 は、存在しないフォルダーを許可します。ProcessContainer はコマンドを実行し、終了コードは 0 でした。Linux では、Bubblewrap の確認は存在しないフォルダーを飛ばしましたが（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L609-L617)）、`bwrap` がそのフォルダーをマウントできず、実行は `backend_error` で失敗しました。メッセージの前半は、サンドボックスが終わった後に MXC が試みたことで、原因は最後の `bwrap:` の後にあります。
- ステップ 18 は、存在しないプログラムを実行します。Windows では `CreateProcessW` がエラー 2（ファイルが見つからない）で失敗し、MXC は `backend_error` を報告します。メッセージにある作業ディレクトリの `C:\` は、[L200-01](../L200-01-filesystem-policy/README.ja.md#パート-2-作業ディレクトリ) で説明したフォールバックによるものです。Linux では Bubblewrap がコマンドを `sh -c` で実行するので（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L262)）、シェルが `not found` と報告し、MXC はエラーではなく、終了コード 127 の通常の終了として報告します。プログラムは、エラーだけでなく終了コードも確かめる必要があります。
- ステップ 19：どのエラーにも `operation`、`nativeCode`、`remediation` はありませんでした。MXC が `operation` と `nativeCode` を設定するのは、プラットフォームの呼び出しの最中に失敗した場合だけで、現在は IsolationSession と WSLc のライフサイクルの操作がこれに当たります。3 つとも省略されることがある前提で扱い、`code` で分岐してください（[設計：コンテナーのライフサイクル](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L679-L699)）。

Linux では、ステップ 15〜18 が次のように出力します。

```text
15. A path with ".." in the policy: policy_validation, change the policy
   Filesystem path './workspace/../workspace' (filesystem.readonlyPaths) contains a '..' segment; specify a fully resolved path without '..'.
16. A backend from another OS: unsupported_containment, choose a backend that this host has
   ProcessContainer (PSEC) is only available on Windows
17. A granted folder that does not exist: backend_error, it failed while running; read the message
   Bubblewrap: could not read the sandbox's capabilities from /proc/<pid>/status: No such file or directory (os error 2): bwrap: Can't find source path ./missing-folder: No such file or directory
18. A program that does not exist: ran, exit 127; stderr: sh: 1: ./missing-program: not found
```

`<pid>` はプロセス ID で、実行するたびに変わります。

### 4. コマンドラインで確かめる

実行ツールを使うと、コマンドラインでリクエストのファイルを確かめられます。`wxc-exec.exe` には、リクエストを検査して実行せずに終わる `--dry-run` と、`probe` と同じ JSON を出力し、ProcessContainer がリクエストを強制できないときは 1 で終わる `--probe` があります（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L68-L70)、[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L170-L173)）。`lxc-exec` には `--dry-run` と `--available-backends` があります（[linux_executor_arguments.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L42-L48)）。リクエストのファイルは [`configs/windows`](configs/windows) と [`configs/linux`](configs/linux) にあります。

Windows では、PowerShell で次を実行します。

```powershell
wxc-exec.exe --dry-run configs\windows\env-without-systemroot.json; $LASTEXITCODE
wxc-exec.exe --probe configs\windows\env-without-systemroot.json | Out-Null; $LASTEXITCODE
wxc-exec.exe configs\windows\missing-program.json; $LASTEXITCODE
wxc-exec.exe configs\windows\workload-exit-1.json; $LASTEXITCODE
```

本ガイドで使った PC での終了コードと、エンベロープのエラーのコードです。

| リクエスト | `--dry-run` | `--probe` | 実行 |
|---|---|---|---|
| `echo.json` | 0：`Dry run completed. Result: validation passed` | 0 | — |
| `relative-path.json` | 1：`policy_validation` | 1：`error` フィールドに理由 | 1：`policy_validation` |
| `env-without-systemroot.json` | 1：`Result: validation failed: …` と `policy_validation` | 0 | 1：`policy_validation` |
| `missing-program.json` | 0 | 0 | -1：`backend_error` |
| `workload-exit-1.json` | — | — | 1（エンベロープなし） |
| `configs\linux\echo.json` | 1：`unsupported_containment` | — | — |

PowerShell は終了コード -1 を `-1` と表示し、Node.js は 4294967295 と読みます。`missing-program.json` を実行すると、stderr に次のエンベロープが出力されました。

```text
{"error":{"code":"backend_error","extended_error":"CreateProcessW(PROC_THREAD_ATTRIBUTE_SECURITY_ENVIRONMENT) failed: WIN32_ERROR(2) (working directory: C:\\ (from drive-root fallback (no usable process.cwd or policy directory)))","message":"CreateProcessW failed with error code 2 (0x00000002)."}}
```

Linux では、bash で次を実行します。

```bash
lxc-exec --available-backends
lxc-exec --dry-run configs/linux/dot-dot.json; echo $?
lxc-exec configs/linux/missing-program.json; echo $?
lxc-exec configs/linux/workload-exit-255.json; echo $?
(cd configs && lxc-exec linux/relative-path.json; echo $?)
```

| リクエスト | `--dry-run` | 実行 |
|---|---|---|
| `echo.json` | 0：`validation passed` | — |
| `dot-dot.json` | 1：`Result: validation failed: …` と `policy_validation` | 1：`policy_validation` |
| `relative-path.json`（ラボのフォルダーから） | 0 | 0。`hi` を出力 |
| `relative-path.json`（`configs` から） | 0。`configs` が存在しないという `WARNING` が出る | 255（-1）：`backend_error` |
| `missing-program.json` | 0 | 127。`sh: 1: /tmp/mxc-lab-missing-program: not found` を出力し、エンベロープはない |
| `workload-exit-255.json` | — | 255（エンベロープなし） |
| `configs/windows/echo.json` | 1：`unsupported_containment` | — |

表から分かることは次のとおりです。

- **`--dry-run` は `--probe` より多くを確かめます。** `--probe` はパート 2 の `probe` と同じく `SYSTEMROOT` のないリクエストを通しましたが、`--dry-run` はこれを見つけました。存在しないプログラムは、どちらも見つけませんでした。
- **終了コードが重なります。** 実行ツールは、拒否したリクエストでは 1、`backend_unavailable` と `backend_error` では -1 で終わりますが、ワークロードの終了コードも同じように出てきます。`workload-exit-1.json` は、`policy_validation` と同じ 1 で終わります。Linux では、`workload-exit-255.json` が、-1 と同じ 255 で終わります。両者を見分けられるのは stderr のエラーのエンベロープだけですが、ワークロードも stderr に書くので、エンベロープに見える行を出力できます。MXC は、エンベロープを認証された結果ではなく診断の情報として扱うように求めていて、信頼できるのは終了コードと、呼び出し側が保持する応答だとしています（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L896-L899)）。2 つを確実に見分ける必要があるプログラムでは、SDK を使えます。SDK は、MXC のエラーを型の付いた値として、ワークロードの出力とは別に返します。
- **Linux では、相対パスは `lxc-exec` を実行したフォルダーを基準に解決されます**（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L514-L519)）。同じファイルが、ラボのフォルダーからは動き、`configs` からは失敗しました。`configs` から実行すると、パスが `configs/configs` を指すからです。ドライランは警告を出しただけでした（[config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1211-L1226)）。絶対パスを使ってください。Windows の ProcessContainer は、パート 2 のとおり相対パスを拒否します。
- **結果は、ログの行がどこに出たかではなく、終了コードとエンベロープで判断してください。** 本ガイドで使った PC では、ドライランを行ったとき、実行ツールはログの行を stdout に出力しました。ドライランの前にリクエストを拒否したときは、ログの行を stderr に、エンベロープの前に出力しました（[アーキテクチャ 12（診断とテレメトリ）](../../docs/ja/architecture/12-diagnostics-and-telemetry.md#エラーのエンベロープ)）。

ライフサイクルのリクエストも、`--operation` を使って同じように確かめられます。

```powershell
wxc-exec.exe --operation provision --dry-run configs\windows\wslc-nested-deny.provision.json
```

終了コードは 1 で、エンベロープは、ライフサイクルの操作が応答を書く stdout に出力されました（[アーキテクチャ 12（診断とテレメトリ）](../../docs/ja/architecture/12-diagnostics-and-telemetry.md#エンベロープの出力先)）。

```text
{"error":{"code":"policy_validation","message":"WSLC: deniedPaths entry 'C:\\mxc-lab\\workspace\\secret' is nested under readwritePaths entry 'C:\\mxc-lab\\workspace'. WSLC mounts host paths as flat volumes and has no overlay primitive to mask a subtree of a mounted path, so this deny cannot be enforced — the path would remain accessible through the parent mount. Remove the denied path, or stop mounting its parent."}}
```

この PC にはそのフォルダーがないため、stderr には `WARNING` の行が 2 つ出力されました。

`wxc-exec` には `--available-backends` がありません。代わりに `--probe` が、同じ確認から得たホストの情報を、別の名前で報告します（[probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/probe.rs#L95-L104)、[probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/probe.rs#L122-L133)、[request_probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/request_probe.rs#L46-L61)）。

| `--probe` のフィールド | 使えるバックエンドでの表し方 |
|---|---|
| `nativeCaptureAvailable` | ケーパビリティ `captureDenials` |
| `baseContainerSupportsDenyPaths` | ケーパビリティ `filesystemDeniedPaths` |
| `baseContainerSupportsEnumeratePaths` | ケーパビリティ `filesystemEnumeratePaths` |
| `baseContainerSupportsIngressHostLoopbackAllow` | ケーパビリティ `ingressHostLoopbackAllow` |
| `baseContainerSupportsIdentitylessLoopbackProxy` | ケーパビリティ `identitylessLoopbackProxy` |
| `isolationSessionAvailable` | バックエンド `isolation_session` |
| `hyperlightAvailable` | バックエンド `hyperlight` |

## 期待する出力

| ステップ | Windows | Linux |
|---|---|---|
| 1 | 対応。TypeScript：`hyperlight`、`isolation_session`、`processcontainer`、`wslc`。C#：`hyperlight` を除いた同じもの。Rust：`processcontainer` | 対応：`bubblewrap` |
| 2 | TypeScript と C#：4 つのバックエンド。Rust：`processcontainer`。ProcessContainer の階層は `base-container` | `bubblewrap`（`proxyEnforcement` あり） |
| 3 | `tier base-container`。Rust：`IsolationSession no` | この OS では使えない |
| 4 | `tier base-container` | 飛ばす |
| 5 | 拒否：完全修飾のパスではない | 飛ばす |
| 6 | `tier base-container` | 飛ばす |
| 7 | `policy_validation`：`SYSTEMROOT` と `LOCALAPPDATA` がない | 飛ばす |
| 8 | 通る。Rust：`backend_unavailable` | `backend_unavailable` |
| 9 | `policy_validation`：マウントするフォルダーの中での拒否。Rust：`backend_unavailable` | `backend_unavailable` |
| 10 | 通る。Rust：`backend_unavailable` | `backend_unavailable` |
| 11 | 通る。Rust：`backend_unavailable` | `backend_unavailable` |
| 12 | `malformed_id` | `malformed_id` |
| 13 | TypeScript：`malformed_id`。C# と Rust：`unsupported_containment` | 同じ |
| 14 | `malformed_request` | `malformed_request` |
| 15 | `policy_validation`：相対パス | `policy_validation`：`..` を含むパス |
| 16 | `unsupported_containment`：Bubblewrap は Linux だけ | `unsupported_containment`：ProcessContainer は Windows だけ |
| 17 | 実行し、終了コード 0 | `backend_error`：`bwrap` がフォルダーを見つけられない |
| 18 | `backend_error`：`CreateProcessW` のエラー 2 | 実行し、終了コード 127 |
| 19 | `0 of 8`。Rust：`0 of 11` | `0 of 10` |

WSLc や IsolationSession のないホストではステップ 8〜11 の結果が、パスの拒否に対応していないホストではステップ 4 の結果が変わります。

## チェックポイント

- 動く：検出の関数は、両方の OS の 3 つの SDK のすべてで答えを返し、ステップ 1 と 2 の一覧は、V1 のリクエストで起動できるバックエンドについて一致する。ProcessContainer、WSLc、IsolationSession が扱えるリクエストは、`probe` か検査を通る（ステップ 4、6、8、10、11）。
- 何かが動く前に、正しい理由で拒否される：Windows では、`probe` が相対パスを拒否する（ステップ 5）。検査は、WSLc が強制できない拒否（ステップ 9）と、使えない ID（ステップ 12 と 13）を拒否する。残りは起動時に、対処すべき側のコードで拒否される（ステップ 7、14〜16）。
- 実行するまで見つからない：`SYSTEMROOT` のない環境は `probe` を通り（ステップ 6）、存在しないフォルダーやプログラムは、コマンドを実行して初めて分かる（ステップ 17 と 18）。
- コマンドラインでは：`--dry-run` は `SYSTEMROOT` がないことを見つけるが、`--probe` は見つけない。終了コードだけでは、拒否されたリクエストと、同じコードで終わったワークロードを見分けられない。

### 自動で確かめる

[`verify.mjs`](verify.mjs) は、各言語のプログラムをビルドして実行し、各エラーのコードとメッセージを含めて、すべてのステップを確かめます。SDK の動きが同じステップでは言語どうしを比べ、実行ツールが見つかれば、コマンドラインでの確認も行います。

```bash
node verify.mjs
```

| オプション | 内容 |
|---|---|
| `--lang node,dotnet,rust` | 実行する言語。既定は 3 つすべてです。ツールがない言語は、理由を示して飛ばします |
| `--rust-exe <path>` | `cargo` でビルドする代わりに、ビルド済みの Rust のプログラムを実行します |

コマンドラインでの確認には、`MXC_EXECUTOR` に `wxc-exec.exe` か `lxc-exec` のフルパスを設定するか、そのフォルダーを `PATH` に加えてください。どちらもなければ、その確認は飛ばします。確認は、3 か所でホストの違いを考慮します。WSLc や IsolationSession のないホストでは、ステップ 8〜11 を確かめる代わりに注記し、パスの拒否に対応していないホストでは、ステップ 4 を注記します。実験的なバックエンドは、ステップ 1 と 2 の一覧の片方にだけ出てきてもかまいません。

本ガイドで使った PC での出力です。

```text
L200-05 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: the program runs to the end — exit 0, 19 steps
PASS  TypeScript: part 1: platform support and the available backends agree — backends hyperlight, isolation_session, processcontainer, wslc
PASS  TypeScript: part 2: probe refuses a relative path, but not an environment without SystemRoot — host: tier base-container; deny paths yes; enumerate paths yes; IsolationSession yes; the request without SystemRoot passed probe (tier base-container, 0 warning(s)) and was refused at launch: policy_validation
PASS  TypeScript: part 3: validate checks lifecycle requests without creating anything — WSLc: a nested deny is refused (policy_validation), an ID that was never provisioned passes; IsolationSession passes; an ID with no prefix: malformed_id; an unknown prefix: malformed_id
PASS  TypeScript: part 4: each error names who acts — a missing folder: ran; a missing program: backend_error; none of the 8 errors had operation, nativeCode or remediation
PASS  C#: install or build the program — dotnet.exe
PASS  C#: the program runs to the end — exit 0, 19 steps
PASS  C#: part 1: platform support and the available backends agree — backends isolation_session, processcontainer, wslc; also in the available backends: hyperlight
PASS  C#: part 2: probe refuses a relative path, but not an environment without SystemRoot — host: tier base-container; deny paths yes; enumerate paths yes; IsolationSession yes; the request without SystemRoot passed probe (tier base-container, 0 warning(s)) and was refused at launch: policy_validation
PASS  C#: part 3: validate checks lifecycle requests without creating anything — WSLc: a nested deny is refused (policy_validation), an ID that was never provisioned passes; IsolationSession passes; an ID with no prefix: malformed_id; an unknown prefix: unsupported_containment
PASS  C#: part 4: each error names who acts — a missing folder: ran; a missing program: backend_error; none of the 8 errors had operation, nativeCode or remediation
PASS  Rust: install or build the program — l200-05-pre-run-checks.exe
PASS  Rust: the program runs to the end — exit 0, 19 steps
PASS  Rust: part 1: platform support and the available backends agree — backends processcontainer
PASS  Rust: part 2: probe refuses a relative path, but not an environment without SystemRoot — host: tier base-container; deny paths yes; enumerate paths yes; IsolationSession no; the request without SystemRoot passed probe (tier base-container, 0 warning(s)) and was refused at launch: policy_validation
PASS  Rust: part 3: validate checks lifecycle requests without creating anything — WSLc: backend_unavailable (not in this build); IsolationSession: backend_unavailable (not in this build); an ID with no prefix: malformed_id; an unknown prefix: unsupported_containment
PASS  Rust: part 4: each error names who acts — a missing folder: ran; a missing program: backend_error; none of the 11 errors had operation, nativeCode or remediation
PASS  All programs print the same output in steps 4, 5, 6, 7, 15, 16, 17, 18 — TypeScript, C#, Rust
PASS  wxc-exec: --dry-run and --probe pass a request that can run — --dry-run: exit 0; --probe: exit 0, tier base-container
PASS  wxc-exec: a relative path is refused by --dry-run, --probe and the launch — exit 1 each time: policy_validation, and an "error" field from --probe
PASS  wxc-exec: an environment without SystemRoot passes --probe, but not --dry-run or the launch — --probe: exit 0; --dry-run and the launch: exit 1, policy_validation
PASS  wxc-exec: a missing program passes every check and fails at launch with exit -1 — --dry-run and --probe: exit 0; the launch: exit 4294967295 (-1), backend_error
PASS  wxc-exec: a workload that exits 1 gives the same exit code as policy_validation — exit 1 and no error envelope: only the envelope tells the two apart
PASS  wxc-exec: --dry-run refuses a backend from another OS — exit 1, unsupported_containment
PASS  wxc-exec: --operation provision --dry-run checks a lifecycle request — exit 1, {"error":{"code":"policy_validation",…}} on stdout

26 passed, 0 failed, 0 skipped
```

Linux では、パート 2 は `probe` が Windows 専用であることを、パート 3 は 3 つの SDK のすべてで WSLc と IsolationSession が `backend_unavailable` になることを確かめ、コマンドラインでの確認には `lxc-exec` を使います。こちらも 26 件すべてが成功しました。

## 片付け

各プログラムは、自分のフォルダーに `workspace` フォルダーを作ります。そのフォルダーと、入れたパッケージ、ビルドの出力を削除するには、ラボのフォルダーで次を実行します。

PowerShell：

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, node\node_modules, dotnet\workspace, dotnet\bin, dotnet\obj, rust\workspace, rust\target
```

bash：

```bash
rm -rf node/workspace node/node_modules dotnet/workspace dotnet/bin dotnet/obj rust/workspace rust/target
```

## 学んだこと

- プラットフォームの対応状況と使えるバックエンドは、ホストだけでなく、このホストでの SDK とそのビルドを表します。同じ PC で、3 つの SDK のプラットフォームの対応状況には、4 つ、3 つ、1 つのバックエンドが挙がりました。確認は、コンテナーを起動するプログラムの中で行います。
- `probe` は、ProcessContainer がこのホストでリクエストを強制できるかを教えてくれます。Windows でだけ使えます。環境は確かめないので、`probe` を通ったリクエストが、起動時に拒否されることもあります。
- 検査の関数は、何も作らずにライフサイクルのリクエストを確かめ、WSLc の入れ子の拒否のような、バックエンドの規則に反するリクエストを見つけます。SDK にはワンショットのリクエストのドライランがなく、実行ツールには `--dry-run` があります。
- エラーのコードは、誰が対処するかを表します。リクエストを組み立てるコード（`malformed_request`）、ポリシー（`policy_validation`）、バックエンドの選択（`unsupported_containment`）、ホストかビルド（`backend_unavailable`）です。`backend_error` は、実行中に起きた失敗です。
- 存在しないフォルダーやプログラムは、コマンドを実行して初めて分かります。報告のしかたはバックエンドによって違い、一方ではエラー、もう一方では通常の終了コードになります。
- 実行ツールの終了コードは、ワークロードの終了コードと重なります。エラーのエンベロープは診断の情報として使い、両者を見分ける必要があるプログラムでは SDK を使います。
- Linux では、ポリシーの相対パスが、実行するフォルダーによって変わります。絶対パスを使います。

## 次のラボ

- [L300-01](../L300-01-learning-mode/README.ja.md)：Learning Mode で、ワークロードに必要な最小限の権限を見つける。
- [L300-02](../L300-02-isolation-session/README.ja.md) と [L300-03](../L300-03-wslc/README.ja.md)：状態を保つコンテナーをプロビジョニングし、開始し、停止する。このラボで検査したライフサイクルのリクエストを使う。
- [L300-05](../L300-05-policy-tests/README.ja.md)：1 つのポリシーをすべての OS で使い、このラボのような確認を CI で行う。

## 検証の記録

| 項目 | 内容 |
|---|---|
| 日付 | 2026-12-23 |
| Windows | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64。Node.js 24.24.0。.NET SDK 9.0.321（プログラムは .NET 8.0.34 で動作）。リリースの zip の `wxc-exec.exe` 1.3.0+6ed7dd96 |
| Windows の Rust | GitHub Actions でビルドし（`windows-latest`、イメージ `windows-2025-vs2026` のバージョン 20261213.340.1、Rust 1.100.1、`x86_64-pc-windows-msvc`）、上の PC で `verify.mjs --rust-exe` を使って実行した。その PC ではビルドしていない |
| Linux | WSL2 の Ubuntu 24.04.1、カーネル 6.18.64.2-microsoft-standard-WSL2、bwrap 0.9.0。Node.js 24.13.1 と npm 11.8.0、.NET SDK 10.0.107、Rust 1.100.1。v1.3.0 のリリースの zip の `lxc-exec` |
| CI | 2026-12-26 のラボのワークフローの実行 51922660727。`ubuntu-24.04`（イメージ 20261129.29.1、カーネル 7.0.0-1018-aws、x64、Node.js 24.22.3、.NET SDK 11.0.100）と `ubuntu-24.04-arm`（イメージ 20261213.212.1、カーネル 7.0.0-1020-azure、AArch64、Node.js 24.24.0、.NET SDK 11.0.101）。どちらも bwrap 0.9.0、slirp4netns 1.2.1、curl 8.5.0、Rust 1.100.1。検証スクリプトは、ラボの npm パッケージ（`@microsoft/mxc-sdk` の `bin/x64` と `bin/arm64`）の `lxc-exec` を実行した |
| SDK | `@microsoft/mxc-sdk` 1.3.0、`Microsoft.Mxc.Sdk` 1.3.0、`mxc-sdk` 1.3.0（既定の feature） |
| 検証スクリプト | Windows：26 件成功。Linux：26 件成功。CI：Ubuntu の各ランナーで 26 件成功 |
| プログラムとリクエストを変えた確認 | 検証スクリプトを TypeScript で使い、10 の変更が、どれもそれを見つけるための確認で検出されることを確かめた。Windows：ステップ 6 と 7 のリクエストに `SYSTEMROOT` と `LOCALAPPDATA` を追加（パート 2 が失敗）、ステップ 15 を完全修飾のパスに（パート 4）、ステップ 16 をこの OS のバックエンドに（パート 4）、ステップ 9 の拒否を削除（パート 3）、`relative-path.json` を完全修飾のパスに、`env-without-systemroot.json` に 2 つの変数を追加（それぞれ `wxc-exec` の確認 1 件）。Linux：ステップ 15 の `..` を削除（パート 4）、ステップ 16 をこの OS のバックエンドに（パート 4）、`dot-dot.json` の `..` を削除、`workload-exit-255.json` を `exit 0` に（それぞれ `lxc-exec` の確認 1 件） |
| 負荷 | Windows で検証スクリプトを実行している間、PC のほかの処理のため、CPU の使用率は 96〜99% だった。時間に依存する確認はない |
| 検証していないこと | WSLc、IsolationSession、パスの拒否のいずれかがない Windows のホスト（検証スクリプトが注記する分岐）。Windows Sandbox か MicroVM があるホスト（ステップ 1 と 2 の実験的なバックエンド）。LXC。macOS。`wslc` と `isolation_session` の feature を有効にした Rust のプログラム。ARM64 の Windows と、26300 以外のビルドの Windows |
