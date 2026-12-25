# L400-04 Dev JSON API と実験的な機能

[English](README.md) | 日本語

> **レベル：** L400 · **所要時間：** 約 30 分。Rust の最初のビルドにさらに約 5 分 · **実行環境：** ProcessContainer を使える Windows 11。x86-64 で検証（ほかのホストでは、各プログラムがすべてのチェックを `not run` と報告する） · **言語：** TypeScript、C#、Rust · **対象：** MXC v1.3.0

## 目的

MXC の各 SDK の型付きの V1 API は、リクエストを公開済みの契約 `1.0.0` で書きます。その JSON は、呼び出し側からは見えません。一方、この契約の外にしかない機能もあります。サービスの列挙をはじめとする開発用の契約 `1.1.0-alpha` のフィールド、実験的なバックエンド、そしてポリシーがサンドボックスを拒否したときに、より厳しいリクエストを準備する機能です。これらは V1.Dev の JSON API から使えます。その操作は、完全なリクエストの JSON を「呼び出し側が宣言した契約のバージョンとともに」（with a caller-declared contract version）受け取ります。そして MXC は「文書を変えずに、宣言された契約に照らして検証し、ポリシーとバックエンドを使えるかを確かめる」（validates the unchanged document against its declared contract and checks policy and backend availability）とされています（[dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L5-L8)）。

このラボでは、ホストのプログラムからそうした JSON を 16 の手順で送り、次の 4 つの規則を示します。

1. 宣言したバージョンによって、使えるフィールドが決まる。
2. サービスの列挙には、開発用の契約と、それに対応した Windows が要る。
3. 実験的なバックエンドには、JSON のどのフィールドでも与えられないオプトインが要る。
4. 準備はリクエストを狭めるだけで、その結果を実行するかどうかはホストが決める。

MXC は、これらのスイッチを互いに切り離しています。「公開、SDK の対象、実行時の許可は互いに独立している。`1.1.0-alpha` を開いても V1 の公開済みの対象は変わらず、その開発用の契約そのものを受け付けても、実験的なバックエンドへのアクセスは与えられない。逆に、実験的な機能の許可によって、古い契約でフィールドが使えるようになることも、バックエンドのポリシーの検証が覆ることもない」（Publication, SDK targeting, and runtime authorization are independent: opening `1.1.0-alpha` does not change V1's published target, and accepting that exact development contract does not grant experimental backend access. Conversely, experimental authorization does not make a field legal in an older contract or override backend policy validation）とされています（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L47-L51)）。

パート 4 は、ポリシーが作成を拒否したときのために MXC が設計した流れに沿って進みます。

```mermaid
sequenceDiagram
    participant H as ホストのプログラム
    participant M as MXC（V1.Dev API）
    participant W as Windows
    H->>M: runJson(request)
    M->>W: サンドボックスを作る
    W-->>M: ポリシーによる拒否と、観測結果
    M-->>H: details.policyFailures を持つ MxcError
    Note over H: 観測結果を保存し、マージする<br/>（このラボでは、手順 12 でホストが自分で書く）
    H->>M: preparePolicyJson(request, observations)
    M-->>H: より厳しい候補と、その変更<br/>（サンドボックスは作らない）
    Note over H: 変更を 1 つずつ確認する
    H->>M: runJson(candidate)
    M->>W: サンドボックスを作る（Windows がポリシーをもう一度確かめる）
```

本ガイドで使った PC では、サンドボックスを拒否するポリシーがありません。そこでホストは、2 回の拒否が返すはずの観測結果（observations）を、SDK が文書化している形式で自分で書きます。準備の処理は、観測結果を呼び出し側から受け取り、その出どころを問いません。そして、それを「ポリシーの承認ではなく、信頼できないデータ」（untrusted data, not policy approval）として扱います（[dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L99)）。

[L300-01](../L300-01-learning-mode/README.ja.md) では、Learning Mode を使って、ワークロードに要る最小限の権限を見つけました。パート 4 は反対の側、つまりポリシーが許すものから考えます。準備の設計は、[アーキテクチャ 03：ポリシーモデル](../../docs/ja/architecture/03-policy-model.md#より厳しいポリシーの準備実験的)で説明しています。

## 対象者と観点

MXC の上にホストを作り、型付きの API だけでは足りないエキスパートが対象です。開発用の契約のフィールドや実験的なバックエンドを試す開発者と、サンドボックスにできることを管理者が制限している環境でも動かなければならない、エージェントのホストの開発者です。先に、次のラボを終えてください。MXC の SDK は [L100-03](../L100-03-sdk-quickstart/README.ja.md)、MXC のエラーとそのコードは [L200-05](../L200-05-pre-run-checks/README.ja.md)、このレベルのホストが起きたことを確かめる方法は [L400-01](../L400-01-agent-tool-sandbox/README.ja.md) で学べます。契約のバージョンと 2 系統の API は、[アーキテクチャ 02：契約とスキーマ](../../docs/ja/architecture/02-contracts-and-schemas.md#3-つのバージョンの軸)で説明しています。

このラボは、次の疑問に答えます。`1.0.0` のリクエストで、開発用の契約のフィールドを使えるか。ワークロードに Windows のサービスを一覧させるには、何が要るか。実験的なバックエンドはどうやって許可するのか、そしてなぜ JSON では許可できないのか。拒否された作成の観測結果を、MXC はどう使い、どんな使い方を拒むのか。より厳しいリクエストを実行するかどうかは、誰が決めるのか。

## 前提条件

- MXC が ProcessContainer を提供する Windows 11。[L300-05 の前提条件](../L300-05-policy-tests/README.ja.md#前提条件)と同じです。このラボは VM を起動しません。パート 3 は実験的なバックエンドへのリクエストを送りますが、MXC はそのどれも作りません。
- TypeScript と検証スクリプトのために、Node.js 24 以降。TypeScript のホストは、[L100-03](../L100-03-sdk-quickstart/README.ja.md#前提条件) と同じく `.ts` のファイルのまま実行します。
- C# では .NET 8 SDK 以降。プロジェクトは .NET 8 を対象にしており、それより新しいランタイムしか入っていなければ、そのランタイムで動きます（[DevJsonApi.csproj](dotnet/DevJsonApi.csproj)）。
- Rust では、安定版の Rust のツールチェーンと MSVC のビルドツール。[L100-03](../L100-03-sdk-quickstart/README.ja.md#前提条件) と同じです。

パッケージを入れるときを除き、管理者権限、GitHub のアカウント、トークン、ネットワークは要りません。開発用の契約は変わりうるもので、「公開までに変わる可能性がある」（may change before publication）とされています（[dev の policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/dev/policy.md?plain=1#L3)）。このラボが示すのは、MXC v1.3.0 で成り立つことです。

以下のコマンドのパスは、ラボのフォルダー `workshops/L400-04-dev-json-api` からの相対パスです。

## 手順

### 1. セットアップを読む

各ホストは、対照（[手順 5](#5-ホストの確かめ方)）を確かめた後、実行したフォルダーに `workspace` フォルダーを新しく作ります。前の実行のものがあれば、それと置き換えます（[dev-json-api.ts](node/dev-json-api.ts#L235-L238)。[Program.cs](dotnet/Program.cs#L205-L208)、[main.rs](rust/src/main.rs#L374-L379)）。

<!-- localized -->

```text
workspace/
└── project/              パート 4 のエージェントのリクエストの作業ディレクトリ
    ├── README.md         "# Lab project"
    └── secrets/
        └── api-key.txt   lab-key-4417。キーの代わり
```

パート 1〜3 では `cmd.exe /d /c echo hello` と `sc.exe query` を実行し、ファイルは使いません。

### 2. ホストを読む

**どの手順も、完全なリクエストの JSON です。** ホストは JSON のテキストを自分で書き、オプトインを別の引数にして、V1.Dev API に渡します（[dev-json-api.ts](node/dev-json-api.ts#L62-L78)。[Program.cs](dotnet/Program.cs#L56-L80)、[main.rs](rust/src/main.rs#L88-L107)）。

```typescript
async function attempt(json: string, experimental = false): Promise<Outcome> {
  try {
    const result = await runJson(json, { experimental });
    const status = result.timedOut ? 'exit timed out' : `exit ${result.exitCode}`;
    return { status, lines: [...split(result.stdout), ...split(result.stderr)] };
  } catch (error) {
    return failure(error);
  }
}

async function prepare(json: string, failures: PolicyFailures, experimental = false): Promise<PreparedPolicyRequest | Outcome> {
  try {
    return await preparePolicyJson(json, failures, { experimental });
  } catch (error) {
    return failure(error);
  }
}
```

オプトインの形は、どの SDK でも同じです。実行用の `JsonOptions` と、準備用の `PolicyPreparationOptions` が、TypeScript と Rust では `experimental`、C# では `Experimental` を持ちます。これは「書かれた JSON のバージョンとは独立している」（independent of the authored JSON version）とされています（[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L10-L11)。[.NET の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/dev.md?plain=1#L11-L16)、[Rust の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/dev.md?plain=1#L10-L12)）。TypeScript では、これらのオプションはほかに何も受け付けず、ほかのプロパティは「`MxcError`（`malformed_request`）を投げる」（throws `MxcError` (`malformed_request`)）とされています（[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L113-L116)）。

MXC がリクエストを拒否すると、ホストは MXC のエラーのコードと、メッセージの最初の文を出力します。JSON の中の位置は出力しません。位置は、各言語が JSON をどう書くかによって変わるからです（[dev-json-api.ts](node/dev-json-api.ts#L42-L60)。[Program.cs](dotnet/Program.cs#L40-L54)、[main.rs](rust/src/main.rs#L48-L86)）。準備が拒否されたときは `policyFeedbackError` も出力しますが、エラーの詳細のほかの部分は出力しません。そこには、パスを含む観測結果も入っているからです。

**パート 1〜3 のリクエスト**は、一度に 1 つのことだけを変えます（[dev-json-api.ts](node/dev-json-api.ts#L247-L281)。[Program.cs](dotnet/Program.cs#L219-L256)、[main.rs](rust/src/main.rs#L381-L423)）。手順 2 は、開発用の契約のフィールド `test` を送ります。このフィールドは「ポリシーの強制には影響しない」（has no policy enforcement effect）とされています（[dev の policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/dev/policy.md?plain=1#L48)）。手順 1 は、同じリクエストを `"version": "1.0.0"` で送ります。

```json
{
  "version": "1.1.0-alpha",
  "containment": "processcontainer",
  "process": { "commandLine": "cmd.exe /d /c echo hello", "timeout": 60000 },
  "test": { "message": "lab" }
}
```

手順 5 は、[スキーマの例](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L88-L101)のとおりに、サービスの列挙を許可します。手順 4 は同じリクエストを `1.0.0` で送り、対照の手順 3 は、`1.0.0` で `processContainer` を付けずに送ります。

```json
{
  "version": "1.1.0-alpha",
  "containment": "processcontainer",
  "process": { "commandLine": "sc.exe query", "timeout": 60000 },
  "processContainer": { "services": { "enumerateVisible": true } }
}
```

手順 7 は、実験的なバックエンドの Hyperlight を、その `python` のランタイム（CPython 3.12）で求めます（[Hyperlight のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L63-L66)）。手順 6 は同じリクエストを `1.0.0` で送り、手順 8 はそれに `"experimental": true` を加えます。手順 9 と 10 は、そうしたリクエストを実行する代わりに準備します。手順 10 では、MicroVM と Windows Sandbox のリクエストも準備します。

```json
{
  "version": "1.1.0-alpha",
  "containment": "hyperlight",
  "process": { "commandLine": "print(\"hello\")" },
  "hyperlight": { "runtime": "python" }
}
```

**エージェントのリクエスト。** パート 4 は、エージェントが出しそうなリクエストから始めます。プロジェクトを読み書きでき、インターネットにも出られるリクエストです。そのコマンドは `README.md` を読み、`out.txt` を書き、キーを出力します（[dev-json-api.ts](node/dev-json-api.ts#L108-L116)。[Program.cs](dotnet/Program.cs#L82-L90)、[main.rs](rust/src/main.rs#L426-L436)）。`<project>` は、プログラムの出力と同じく、`workspace\project` のフルパスを表します。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "cmd.exe /d /c \"(type README.md && echo read: yes || echo read: no) & (echo note> out.txt && echo write: yes || echo write: no) & (type secrets\\api-key.txt && echo secret: yes || echo secret: no)\"",
    "cwd": "<project>",
    "timeout": 60000
  },
  "filesystem": { "readwritePaths": ["<project>"] },
  "network": { "egress": { "default": "allow" } }
}
```

**観測結果。** Windows の ProcessContainer で、ポリシーが作成を拒否したとき、エラーは「`MxcError.details.policyFailures` に、構造化された観測結果を含むことがある」（can include structured observations in `MxcError.details.policyFailures`）とされています（[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L81-L85)）。観測結果はバッチで届き、「各結果は、ネイティブの拒否 1 回分のバッチである」（Each result is one native refusal batch）とされています（[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L207-L208)）。ホストは 2 つのバッチを書きます（[dev-json-api.ts](node/dev-json-api.ts#L138-L180)。[Program.cs](dotnet/Program.cs#L111-L148)、[main.rs](rust/src/main.rs#L439-L467)）。ホストが保存するのは、`serializePolicyFailures` が書く次の JSON です。

```json
{
  "formatVersion": 1,
  "results": [
    {
      "version": 1,
      "minimumReaderVersion": 1,
      "outcome": 1,
      "details": [
        { "failureClass": 2, "failureReason": 2, "requiredAction": 2, "resourceKind": 1, "valueKind": 1, "flags": 3, "requestedValue": "2", "requiredValue": "1", "resource": "<project>" },
        { "failureClass": 2, "failureReason": 3, "requiredAction": 2, "resourceKind": 1, "valueKind": 1, "flags": 3, "requestedValue": "2", "requiredValue": "0", "resource": "<project>\\secrets" }
      ]
    },
    {
      "version": 1,
      "minimumReaderVersion": 1,
      "outcome": 1,
      "details": [
        { "failureClass": 1, "failureReason": 1, "requiredAction": 1, "resourceKind": 2, "valueKind": 0, "flags": 3, "requestedValue": "0", "requiredValue": "0", "resource": "internetClient" }
      ]
    }
  ]
}
```

SDK は、これらの数値に名前を付けています（[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L225-L235)）。

| フィールド | ここでの値 | 名前 |
|---|---|---|
| `outcome` | 1 | `PolicyFailureOutcomes.Blocked` |
| `failureClass` | 2、1 | `Filesystem`、`Network` |
| `failureReason` | 2、3、1 | `AccessExceedsCeiling`、`DenyRequired`、`CapabilityNotAllowed` |
| `requiredAction` | 2、1 | `RestrictFilesystemAccess`、`RemoveCapability` |
| `flags` | 3 | `HasActionableDetails` と `ResourceComplete` |
| `requestedValue`、`requiredValue` | `"2"`、`"1"`、`"0"` | `PolicyFailureAccessValues` の `ReadWrite`、`ReadOnly`、`None` |

つまりバッチ 1 は、リクエストは読み書きを求めたが、ポリシーが許すのはプロジェクトには読み取りまでで、`secrets` フォルダーには何も許さない、と伝えています。バッチ 2 は、ポリシーがケーパビリティ `internetClient` を許さないと伝えています。「要求された値は、Windows が評価したリクエストのものであり、後のリクエストのものとは限らない」（Requested values describe the request Windows evaluated, not necessarily a later request）とされています（[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L211-L212)）。

**確認。** ホストが候補を実行するのは、どの変更も、リクエストが与えるものを狭める場合だけです（[dev-json-api.ts](node/dev-json-api.ts#L118-L136)。[Program.cs](dotnet/Program.cs#L92-L109)、[main.rs](rust/src/main.rs#L175-L193)）。

```typescript
// The host's review of a prepared request: it accepts only changes that narrow what the request grants.
// A real host could also ask a person; it must never run a candidate that it has not looked at.
function narrows(change: PolicyPreparationChange): boolean {
  const list = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);
  const before = list(change.before);
  const after = list(change.after);
  switch (change.path) {
    case '/filesystem/readwritePaths':
      return after.every((entry) => before.includes(entry));
    case '/filesystem/readonlyPaths':
      return after.every((entry) => before.includes(entry) || original.filesystem.readwritePaths.includes(entry));
    case '/filesystem/deniedPaths':
      return before.every((entry) => after.includes(entry));
    case '/network/egress/default':
      return change.after === 'deny';
    default:
      return false;
  }
}
```

リクエストのほかの部分への変更があるか、変更のない候補であれば、ホストは候補を却下します（[dev-json-api.ts](node/dev-json-api.ts#L301-L313)）。

### 3. 実行する

自分の言語のホストを、Git Bash ではなく、PowerShell かコマンドプロンプトから実行します（[手順が失敗したとき](#手順が失敗したとき)）。

TypeScript：

```powershell
cd node
npm ci
node dev-json-api.ts
```

C#：

```powershell
cd dotnet
dotnet run
```

Rust：

```powershell
cd rust
cargo run --locked
```

本ガイドで使った PC で、TypeScript のホストは次のように出力しました。C# と Rust のホストも同じ行を出力します。

```text
L400-04 The Dev JSON API on windows x64
control: MXC offers processcontainer on this host
control: MXC ran a 1.0.0 request through the JSON API: exit 0, hello

Part 1. The declared contract
1. Add the development field test, and declare 1.0.0: MXC error malformed_request
   Configuration parse error: Invalid one-shot request: Invalid configuration at `test`: unknown field `test`
2. Declare 1.1.0-alpha instead: exit 0
   hello

Part 2. Service enumeration
3. List the services without a grant (control): exit 5
   [SC] OpenSCManager FAILED 5:
   Access is denied.
4. Grant enumeration in 1.0.0: MXC error malformed_request
   Configuration parse error: Invalid one-shot request: Invalid configuration at `processContainer.services`: unknown field `services`
5. Grant it in 1.1.0-alpha: MXC error backend_unavailable
   Windows ProcessContainer requires PSEC 1.3 service enumeration support for processContainer.services

Part 3. Experimental backends
6. Ask for hyperlight in 1.0.0: MXC error malformed_request
   Configuration parse error: Invalid one-shot request: Invalid configuration at `containment`: unknown variant `hyperlight`
7. Ask for it in 1.1.0-alpha, without the opt-in: MXC error backend_unavailable
   the 'hyperlight' backend is experimental; enable experimental features to use it
8. Put "experimental": true in the JSON: MXC error malformed_request
   Configuration parse error: Invalid one-shot request: Invalid configuration at `experimental`: unknown field `experimental`
9. Prepare the request without the opt-in: MXC error backend_unavailable
   the 'hyperlight' backend is experimental; enable experimental features to use it
10. Prepare hyperlight, microvm and windows_sandbox requests with the opt-in: 3 of 3 accepted
   hyperlight: unchanged, 0 changes
   microvm: unchanged, 0 changes
   windows_sandbox: unchanged, 0 changes

Part 4. Preparing a stricter request
11. Run the agent's request (control): exit 0
   # Lab project
   read: yes
   write: yes
   lab-key-4417
   secret: yes
12. Load the stored observations, and merge a second copy of batch 2: 2 batches, 3 details
   batch 1, blocked: filesystem: <project> must be at most read-only (the request asked for read-write)
   batch 1, blocked: filesystem: <project>\secrets must be denied (the request asked for read-write)
   batch 2, blocked: network: remove the capability internetClient
13. Prepare a stricter request from them: 4 changes
   add /filesystem/deniedPaths: (absent) -> [<project>\secrets]
   add /filesystem/readonlyPaths: (absent) -> [<project>]
   replace /filesystem/readwritePaths: [<project>] -> []
   replace /network/egress/default: "allow" -> "deny"
14. Review the changes, and run the candidate: exit 0
   review: all 4 changes narrow the request; accepted
   # Lab project
   read: yes
   write: no
   secret: no
   Access is denied.
   Access is denied.
15. Prepare from observations that would widen access: MXC error policy_validation
   policy preparation cannot safely enforce the requested policy
   policyFeedbackError: unsafeReplay: the observations contain an unsupported or non-actionable policy result
   host: stop, and do not retry with these observations
16. Prepare from observations about a folder that the request does not grant: 0 changes
   the candidate is the request unchanged
   host: nothing to narrow, so stop: running it again would be refused again

ok 1 - the declared contract decides which fields exist (step 1: unknown field `test`; step 2: exit 0; control: the 1.0.0 request without the field ran)
ok 2 - service enumeration needs the development contract and the host's support (step 4: unknown field `services`; step 5: this Windows lacks PSEC 1.3; control step 3: exit 5, "[SC] OpenSCManager FAILED 5:")
ok 3 - experimental backends need an opt-in that the JSON cannot give (steps 7 and 9: backend_unavailable; steps 6 and 8: malformed_request; step 10: accepted with the opt-in, and unchanged)
ok 4 - preparation only narrows the request, and the host decides (step 13: 4 narrowing changes; step 14: read, but no write and no secret; step 15: unsafeReplay; step 16: unchanged; control step 11: read, write and the secret)
4 checks: 4 passed, 0 failed, 0 not run
```

### 4. 出力を読む

**パート 1. 宣言した契約。**

- **手順 1。** `1.0.0` の契約には `test` というフィールドがないので、MXC は何も作らないうちにリクエストを拒否します。リクエストは「閉じた JSON オブジェクトである。知らないフィールドと、選んだフェーズで使えないフィールドは拒否される」（is a closed JSON object: unknown fields and unsupported fields for the selected phase are rejected）とされています（[1.0.0 の policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L11-L13)）。
- **手順 2。** 同じリクエストで、`test` のある `1.1.0-alpha` を宣言すると、MXC はそれを実行します。
- **対照。** `test` のない `1.0.0` のリクエストは実行されます。したがって、手順 1 が失敗した理由はフィールドだけです。

バージョンは単なるラベルではありません。「バージョンは厳密な文字列であり、範囲や製品のバージョンではない」（The version is an exact string, not a range or product version）とされています（[containment-policy の README](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/README.md?plain=1#L13)）。そして MXC は、それぞれのバージョンを、その契約の閉じた型で解析します（[アーキテクチャ 02：契約とスキーマ](../../docs/ja/architecture/02-contracts-and-schemas.md#json-から-executionrequest-まで)）。

**パート 2. サービスの列挙。**

- **手順 3、対照。** 許可がなければ、ワークロードはサービスマネージャーを開くことさえできません。`sc.exe` は「Access is denied.」と出力し、終了コード 5 で終わります。
- **手順 4。** `processContainer.services` は `1.0.0` にはありません。「公開済みの契約と型付きの V1 の入力は、この設定を公開せず、暗黙の許可も得ない。V1.Dev の JSON API は、開発用の契約のリクエストでそれを受け付ける」（Published contracts and typed V1 inputs neither expose the setting nor gain an implicit grant; V1.Dev JSON APIs accept it in development-contract requests）とされています（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L110-L112)）。
- **手順 5。** `1.1.0-alpha` では、リクエストは有効です。しかし、この Windows ではそれを強制できません。「`services` のセクションがあれば、中身が何であれ、ネイティブの Windows の ProcessContainer と PSEC 1.3 が要る。対応していないホストとほかのバックエンドは、作成の前にそれを拒否する」（Any present `services` section requires native Windows ProcessContainer and PSEC 1.3; unsupported hosts and other backends reject it before creation）とされています（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L108-L109)）。PSEC は、MXC が Windows に渡すサンドボックスの記述です（[アーキテクチャ 04：ProcessContainer](../../docs/ja/architecture/04-processcontainer.md#psec-の契約)）。MXC は、この許可を「PSEC 1.3 の `services` フィールドとして Windows に送る」（sends it to Windows as the PSEC 1.3 `services` field）とされています（[設計 1900](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1900-services-enumeration/README.md?plain=1#L10-L12)）。

本ガイドで使った PC（Windows 11 26H2、ビルド 26300.10191）には PSEC 1.3 がありません。設計の文書も、「機能テストのための PSEC 1.3 を、どの Windows のビルドと CI のホストが提供するのか」（Which Windows build and CI host will provide PSEC 1.3 for functional tests?）を、まだ問いとして残しています（[設計 1900](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1900-services-enumeration/README.md?plain=1#L320-L323)）。PSEC 1.3 のある Windows では、手順 5 は、サンドボックスから見えるサービスを一覧します。ホストと検証スクリプトは、その結果も受け入れます（[手順が失敗したとき](#手順が失敗したとき)）。

何かを許可するのは `"enumerateVisible": true` だけです。それも「見えるサービスの列挙を許可するもので、作成、構成、制御は許可しない」（grants enumeration of visible services, not creation, configuration, or control）とされています（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L103-L106)）。PSEC 1.3 の要件は、セクションがあれば必ずかかります。この PC で試したところ、`"enumerateVisible": false` も同じ `backend_unavailable` で拒否されました。設計の文書のとおりで、「そのとき、明示的な `services` は、空のオブジェクトも含めて拒否される」（explicit `services`, including an empty object, is then rejected）とされています（[設計 1900](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/designs/1900-services-enumeration/README.md?plain=1#L105-L108)）。許可が要らなければ、このセクションは書かないでください。

**パート 3. 実験的なバックエンド。**

- **手順 6。** `1.0.0` には `hyperlight` がありません。「VM、MicroVM、Hyperlight、Windows Sandbox は、この契約では選べるものでは**ない**」（VM, MicroVM, Hyperlight, and Windows Sandbox are **not** selections in this contract）とされています（[1.0.0 の policy.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L129-L131)）。
- **手順 7。** `1.1.0-alpha` には `hyperlight` がありますが、呼び出しにオプトインがありません。オプトインがなければ、「ネイティブ側は、ワンショットと状態を持つすべてのエントリポイントで、そのリクエストを `backend_unavailable` で拒否する」（native refuses the request with `backend_unavailable` on every one-shot and state-aware entry point）とされています（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L573-L577)）。
- **手順 8。** オプトインは、どの契約のフィールドでもありません。そのため `"experimental": true` は知らないフィールドになり、MXC はバックエンドを見る前にリクエストを拒否します。ネイティブのエントリポイントは「実験的な機能の許可を含む、構成以外の制御を、JSON のフィールドではなく、型付きの FFI の引数として受け取る」（take non-configuration controls, including experimental authorization, as typed FFI arguments rather than JSON fields）とされています（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L545-L549)）。
- **手順 9。** 準備にも、作成と同じ規則がかかります。「作成と同じく、実験的なバックエンドには `experimental: true` が要る。それがなければ、準備は `MxcError`（`backend_unavailable`）を投げる」（As with creation, experimental backends require `experimental: true`; without it, preparation throws `MxcError` (`backend_unavailable`)）とされています（[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L106-L107)）。
- **手順 10。** オプトインがあれば、MXC は 3 つのリクエストをすべて受け付け、どれも変えずに返します。「観測結果が空なら、リクエストを変えずに、変更なしで返す」（With empty observations it returns the request unchanged with no changes）とされています（[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L104-L105)）。ネイティブの準備の処理は、リクエストを解析し、オプトインを確かめ、観測結果がなければ JSON を受け取ったまま返します（[policy_preparation.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/policy_preparation.rs#L36-L50)）。

手順 10 が示すのは、オプトインがあれば MXC のチェックを通れることです。ここでそのバックエンドが動くことは示していません。準備は「コンテナーを作らない」（creates no container）とされており（[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L87-L90)）、VM も起動しませんでした。実験的なバックエンドを実行すると VM が起動します。それは L400-07 と L400-08 で行います。各バックエンドの説明は [アーキテクチャ 09：実験的なバックエンド](../../docs/ja/architecture/09-experimental-backends.md)にあります。

MXC のドキュメントには、これと食い違うページが 1 つあります。「公開済みの v1 の SDK は、実験的なバックエンドを許可しない。その作成して実行する操作と、コンテナーのライフサイクルの操作は、ネイティブのエントリポイントの `experimental` 引数を、常にオフで渡す」（the published v1 SDKs do not authorize experimental backends. Their create-and-run and container lifecycle operations always pass the native entry points' `experimental` argument as off）とされています（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L584-L588)）。これは型付きの V1 API には当てはまりますが、V1.Dev API は呼び出し側のオプトインを渡します。`runJson` は、そのリファレンスのとおり、`options.experimental === true` をネイティブの呼び出しに渡します（[index.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/dev/index.ts#L190-L194)）。このラボでは、オプトインを準備にだけ渡しました。

**パート 4. より厳しいリクエストの準備。**

- **手順 11、対照。** エージェントのリクエストは、`README.md` を読み、`out.txt` を書き、キーを出力します。
- **手順 12。** ホストは 2 つのバッチを保存して読み戻し、同じ拒否がもう一度届いたときのように、バッチ 2 のコピーをもう 1 つマージします（[dev-json-api.ts](node/dev-json-api.ts#L287-L294)）。`mergePolicyFailures` は「同一で完全なネイティブのバッチの重複を除き、最初に現れた順の、所有権を持つレポートを返す」（deduplicates identical complete native batches, and returns an owned report in first-seen order）とされており（[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L303-L305)）、バッチは 2 つのまま残ります。観測結果は、ホストが自分で持ちます。「SDK は、呼び出しの間で観測結果を保持しない」（The SDK keeps no observations between calls）とされています（[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L115-L116)）。
- **手順 13。** 準備の処理は、観測結果を 4 つの変更にします。各 `path` は「ファイルシステムのパスではなく、RFC 6901 の JSON Pointer」（an RFC 6901 JSON Pointer, not a filesystem path）で、`add` では「`before: null` は、値がないことを表すプレースホルダー」（`before: null` is an absent-value placeholder）とされています（[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L143-L147)）。ホストはそれを `(absent)` と出力します。プロジェクトは読み取り専用になり、`secrets` は拒否され、ケーパビリティ `internetClient` は `"egress": { "default": "deny" }` になります。
- **手順 14。** どの変更もリクエストを狭めるので、確認は候補を受け入れます。ホストは、手順 11 が書いた `out.txt` を削除してから、候補を実行します。ワークロードは今も `README.md` を読めますが、`out.txt` を書くことも、キーを読むこともできません。Windows はそれぞれについて「Access is denied.」を stderr に出力し、ホストはそれを stdout の後に出力します。候補は次のとおりです。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "cmd.exe /d /c \"(type README.md && echo read: yes || echo read: no) & (echo note> out.txt && echo write: yes || echo write: no) & (type secrets\\api-key.txt && echo secret: yes || echo secret: no)\"",
    "cwd": "<project>",
    "timeout": 60000
  },
  "filesystem": {
    "deniedPaths": ["<project>\\secrets"],
    "readonlyPaths": ["<project>"],
    "readwritePaths": []
  },
  "network": { "egress": { "default": "deny" } }
}
```

候補は、元のリクエストのバージョン、コマンド、作業ディレクトリを保っています。「アプリケーションは、`prepared.requestJson` を `runJson` か `spawnJson` に渡す前に、候補を確認して受け入れる」（The application inspects and accepts the candidate before passing `prepared.requestJson` to `runJson` or `spawnJson`）とされ、「厳密な作成の間、Windows は現在の作成者のポリシーを評価し直す」（Windows reevaluates the current creator's policy during strict creation）とされています（[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L93-L102)）。

- **手順 15。** これらの観測結果は、リクエストが読み取り専用を求めたプロジェクトを、読み書きできなければならない、と伝えています。従えばアクセスが広がります。MXC は `policy_validation` で拒否し、`policyFeedbackError` は `unsafeReplay` になります。ネイティブのコードがファイルシステムの観測結果に基づいて動くのは、それがブロックされたもので、対処でき、完全であり、ポリシーが求める値（`requiredValue`）がリクエストの求めた値（`requestedValue`）より低いときだけです（[secenv_policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/secenv_policy.rs#L80-L134)）。そうでなければ「観測結果に、対応していないか、対処できないポリシーの結果が含まれている」（the observations contain an unsupported or non-actionable policy result）となり（[policy_restriction.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/policy_restriction.rs#L43-L60)）、準備はそれを `unsafeReplay` として報告します（[policy_restriction.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/policy_restriction.rs#L95-L115)）。ホストは、リファレンスが求めるとおりに止まります。「これがあれば、未知のコードも含めて、自動の再試行をやめる。診断のテキストで照合しない」（Stop automatic retries on its presence, including unknown codes; do not match diagnostic text）とされています（[Rust の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/dev.md?plain=1#L213-L216)）。
- **手順 16。** これらの観測結果は、リクエストが許可していないフォルダー `workspace\elsewhere` についてのものです。MXC は、求められたアクセスを、観測結果からではなく、リクエスト自体から取ります（[policy_restriction.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/policy_restriction.rs#L117-L132)）。そのため狭めるものが見つからず、リクエストを変えずに返します（[policy_projection.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/policy_projection.rs#L25-L59)）。もう一度実行しても同じように拒否されるので、ホストは止まります。「同じ観測結果の繰り返しや、変わらない候補は、進展ではない」（Repeated observations or an unchanged candidate are not progress）とされています（[Rust の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/dev.md?plain=1#L218-L220)）。

### 5. ホストの確かめ方

**まず対照。** 各ホストは、どの手順よりも前に、チェックが何かを示せる状態かを確かめます（[dev-json-api.ts](node/dev-json-api.ts#L212-L233)。[Program.cs](dotnet/Program.cs#L178-L203)、[main.rs](rust/src/main.rs#L347-L372)）。

- ホストが Windows で動いていること。
- MXC が `processcontainer` を提供すること。[L300-05 の手順 7](../L300-05-policy-tests/README.ja.md#7-チェックを実行できないとき) と同じです。
- MXC が JSON API を通して、普通の `1.0.0` のリクエスト `cmd.exe /d /c echo hello` を実行すること。MXC がそれを拒否すると、ホストは `control: MXC did not run the workload:` と MXC のエラーを出力します。

どれかが成り立たなければ、ホストはすべてのチェックを、理由を添えて `not run` と報告し、終了コード 2 で終わります。

**チェック**（[dev-json-api.ts](node/dev-json-api.ts#L329-L390)。[Program.cs](dotnet/Program.cs#L299-L362)、[main.rs](rust/src/main.rs#L532-L613)）。どのチェックも、MXC が返したコードとメッセージ、そしてワークロードが出力したものに基づきます。

| チェック | ホストが見るもの | その対照 |
|---|---|---|
| 1. 宣言した契約によって、使えるフィールドが決まる | 手順 1 が、フィールド `test` について `malformed_request` を受け取った。手順 2 が実行され、`hello` を出力した | フィールドのない `1.0.0` のリクエストが実行された |
| 2. サービスの列挙には、開発用の契約とホストの対応が要る | 手順 4 が、フィールド `services` について `malformed_request` を受け取った。手順 5 が、PSEC 1.3 について `backend_unavailable` を受け取ったか、実行されて `SERVICE_NAME:` の行を出力した | 許可のない手順 3 が、サービスを一覧しなかった |
| 3. 実験的なバックエンドには、JSON では与えられないオプトインが要る | 手順 7 と 9 が `backend_unavailable` を受け取った。手順 6 はバリアント `hyperlight` について、手順 8 はフィールド `experimental` について `malformed_request` を受け取った。手順 10 が、3 つのリクエストをすべて変えずに返した | — |
| 4. 準備はリクエストを狭めるだけで、決めるのはホスト | 手順 13 が、期待したとおりのちょうど 4 つの変更をした。手順 14 が実行され、`README.md` を読み、何も書かず、キーを出力しなかった。手順 15 が、`unsafeReplay` とともに `policy_validation` を受け取った。手順 16 が、リクエストを変えずに返した | 手順 11 が読み、書き、キーを出力した |

**対照を置く理由。** サンドボックスが許可なしにサービスを一覧できるなら、手順 5 の拒否は、許可が何を制御するかを示しません。エージェントのリクエストがそもそもキーを読めないなら、手順 14 は候補について何も示しません。そのため、手順 3 が何かを一覧したらチェック 2 は `not run` になり、手順 11 が読み、書き、キーを出力しなければチェック 4 は `not run` になります。対照を壊したテストでは、それらのチェックは成功ではなく、実行されなかったと報告されました。

**終了コード。** 4 つのチェックがすべて成功すれば 0、1 つでも失敗すれば 1、失敗はないが実行されなかったチェックがあれば 2 です。間違った引数のときも 2 です。

### 6. 準備がすること、しないこと

- **提案はするが、承認はしない。** 準備は「コンテナーを作らず、元のリクエストの文字列と観測結果を変えない」（creates no container and leaves the original request string and observations unchanged）とされています（[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L87-L90)）。候補を確認するのはホストで、候補を実行するときには、Windows がポリシーをもう一度確かめます。
- **狭めるだけ。** アクセスを広げるような観測結果は `unsafeReplay` で拒否され（手順 15）、リクエストのどこにも当てはまらない観測結果は何も変えません（手順 16）。
- **観測結果は信頼できない。** 「観測結果は信頼できないデータであり、ポリシーの承認ではない。未知のネイティブのコードは調べられる形で残り、推測による変更を許可しない」（Observations are untrusted data, not policy approval. Unknown native codes remain inspectable and do not authorize guessed changes）とされています（[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L99-L100)）。コードの名前も「準備が安全であることを裏付けない」（do not establish that preparation is safe）とされています（[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L218)）。
- **使えるのは Windows の ProcessContainer だけ。** 「現在それらを報告し、適用するバックエンドは、ネイティブの Windows の ProcessContainer だけである。ほかのバックエンドへの空でない観測結果は、`MxcError`（`unsupported_containment`）を投げる」（native Windows ProcessContainer is currently the only backend that reports and applies them. Non-empty observations for any other backend throw `MxcError` (`unsupported_containment`)）とされています（[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L108-L111)）。
- **止めるのはホストの役目。** 観測結果と試行の回数の上限は、自分のストレージに持ちます。「アプリケーションの停止の判断は、別に保存する。観測結果の保存は、再試行の予算でも、ポリシーの承認でもない」（Persist application stopping decisions separately; observation storage is not a retry budget or policy approval）とされています（[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L323-L324)）。MXC の Rust の例は「アプリケーションが持つ、作成の呼び出し 8 回分の予算を使う」（uses an application-owned eight-creation-call budget）とされています（[Rust の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/dev.md?plain=1#L222-L224)）。`policyFeedbackError` があれば止まり、変更のない候補が返っても止まります。
- **観測結果をログに出さない。** 観測結果には、ホストのパスが入っています。SDK はそれを自分のメッセージから外しており、「`message`、`toString()`、`stack`、警告の文字列には、それらを書き出さない」（does not render them into `message`, `toString()`, `stack`, or warning strings）とされています（[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L256-L258)）。このラボのホストも、エラーの詳細からは `policyFeedbackError` だけを出力します。

## 期待する出力

| 実行 | 各ホスト | 検証スクリプト |
|---|---|---|
| オプションなし | 4 が成功、終了コード 0。`workspace/project` には `README.md` と `secrets/api-key.txt` があり、`out.txt` はない | 出力を 1 行ずつ確かめ、プロジェクトも確かめる |
| 間違った引数 | stderr に使い方、終了コード 2 | 両方を確かめる |

## チェックポイント

- 許可されること：`1.1.0-alpha` のリクエストでの、開発用の契約のフィールド。`1.1.0-alpha` のリクエストで、オプトインを引数として渡した実験的なバックエンド（このラボでは準備だけ）。ホストが確認した後の、より厳しい候補。
- 拒否されること：`1.0.0` での開発用のフィールドや実験的なバックエンド。PSEC 1.3 のない Windows でのサービスの列挙。オプトインのない実験的なバックエンドと、オプトインを JSON に書いた実験的なバックエンド。アクセスを広げるような観測結果。
- どの制限にも対照がある。フィールドのない `1.0.0` のリクエストは実行される。許可がなければ、ワークロードはサービスを一覧できない。候補を実行する前、エージェントのリクエストは読み、書き、キーを出力する。
- 準備は、それだけでは何も作らず、何も変えない。決めるのはホストで、Windows はもう一度確かめる。

### 自動で確かめる

[`verify.mjs`](verify.mjs) は、各言語のホストをビルドして実行します。すべての行が[手順 3](#3-実行する) と同じでなければなりません。ただし、ほかの表示言語の Windows のために、例外が 2 つあります。「Access is denied.」の文言は ASCII のときだけ比べ、手順 3 の `[SC]` の行は英語の Windows でだけ比べます。PSEC 1.3 のある Windows では、手順 5 がサービスを一覧します。そのときスクリプトは、一覧に `SERVICE_NAME:` の行があることだけを確かめ、そのことを注記で伝えます。実行は終了コード 0 で終わり、stderr は空でなければなりません。実行の後、スクリプトは `workspace/project` を自分で読みます。そこにあるのは `README.md` と `secrets/` だけでなければならず（つまり、候補は `out.txt` を書かなかった）、キーのファイルの中身は、ホストが書いたとおりでなければなりません。

続いて、各ホストを間違った引数で実行します。使い方だけを stderr に出力し、終了コード 2 で終わらなければなりません。最後に、どの言語も同じ行を出力したことを確かめます。

チェックを実行できないホストもあります。Windows でない、MXC が ProcessContainer を提供しない、MXC がワークロードを実行しない、といったホストです。そこでは代わりに、各ホストがすべてのチェックを `not run` と報告して終了コード 2 で終わることを確かめます。そして、原因の名前を付けたチェックを失敗にします。

```bash
node verify.mjs
```

| オプション | 内容 |
|---|---|
| `--lang node,dotnet,rust` | 実行する言語。既定では 3 つすべて。ツールのない言語は、理由を添えて飛ばす |
| `--rust-exe <path>` | `cargo` でビルドする代わりに、ビルド済みの Rust のホストを実行する |
| `--expect-not-run` | 代わりに、各ホストがすべてのチェックを `not run` と報告して終了コード 2 で終わり、どの手順も実行されなかったことを確かめる。MXC がワークロードを実行できないホストで求める結果で、CI のカナリアが使う |
| `--save <folder>` | 各ホストが出力したもの、ワークスペースに残したもの、実行したコンピューターを、`<folder>/<language>.json` にも書く |
| `--replay <folder>` | ホストを実行する代わりに、`--save` が書いたファイルを確かめる |

本ガイドで使った PC での出力です。Rust のホストは GitHub の `windows-latest` のランナーでビルドし、`--rust-exe` で実行しました。

```text
L400-04 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, SDKs: node (MXC 1.3.0), dotnet (MXC 1.3.0), rust (MXC 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: the 16 steps run, and all 4 checks pass — exit 0 after 4 s; the project has no out.txt after step 14, and the key file is unchanged
PASS  TypeScript: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  C#: install or build the program — dotnet.exe
PASS  C#: the 16 steps run, and all 4 checks pass — exit 0 after 3 s; the project has no out.txt after step 14, and the key file is unchanged
PASS  C#: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  Rust: install or build the program — l400-04-dev-json-api.exe
PASS  Rust: the 16 steps run, and all 4 checks pass — exit 0 after 1 s; the project has no out.txt after step 14, and the key file is unchanged
PASS  Rust: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  All programs print the same output — TypeScript, C#, Rust

10 passed, 0 failed, 0 skipped
```

## 手順が失敗したとき

| 表示 | 理由 | 対処 |
|---|---|---|
| `control: this lab runs on Windows` と出て、すべてのチェックが `not run`。終了コード 2 | サービスの列挙と、観測結果からの準備は、Windows の ProcessContainer にしかない（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L108-L109)、[Node の dev.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L108-L111)） | Windows 11 でラボを実行する |
| `control: MXC does not offer processcontainer on this host:` に続けて、SDK が提供するもの、またはその理由が出て、すべてのチェックが `not run`。終了コード 2 | この Windows では、MXC が ProcessContainer を実行できない。[L400-03](../L400-03-credential-proxy/README.ja.md#手順が失敗したとき) と同じ | [05 MXC の環境の準備](../../docs/ja/05-setup.md#windows)のビルド以降の Windows 11 でラボを実行する |
| `control: MXC did not run the workload:` に続けて、`MXC error` と MXC のメッセージが出て、すべてのチェックが `not run (MXC did not run the workload)`。終了コード 2 | MXC が普通の `1.0.0` のリクエストを拒否したか、サンドボックスを起動できなかった。そのリクエストに `test` を加えたホストのテストでは、`` control: MXC did not run the workload: MXC error malformed_request: Configuration parse error: Invalid one-shot request: Invalid configuration at `test`: unknown field `test` `` と出力した。ラボ自体のリクエストには、そのようなフィールドはない | MXC のメッセージを読む。何を変えればよいかが書いてある |
| 手順 5 が `exit 0` とサービスの一覧を出力し、チェック 2 が `step 5: the services were listed` で終わり、検証スクリプトが「listed the services: this Windows has PSEC 1.3, which this guide has not seen. Compare the listing with the README」という注記を加える | この Windows には PSEC 1.3 がある | 問題はない。一覧には、サンドボックスから見えるサービスが `SERVICE_NAME:` の行で出るはず。この許可でワークロードができるのは、それらを一覧することで、作成、構成、制御はできない（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L103-L104)） |
| 手順 3 と 14 が「Access is denied.」とは別のメッセージや、読めない文字を出力する | Windows は表示言語でメッセージを出力し、`cmd.exe` と `sc.exe` は、それをコンソールのコードページで書く | 問題はない。検証スクリプトは、その文言を ASCII のときだけ比べ、`[SC]` の行は英語のときだけ比べて、そのことを注記で伝える |
| Windows の Git Bash で、TypeScript のホストが stderr に `whoami: extra operand ‘/user’` と `Try 'whoami --help' for more information.` を出力する | [L300-05](../L300-05-policy-tests/README.ja.md#手順が失敗したとき) と同じ。TypeScript の MXC の SDK は、読み込まれるときに `whoami /user /fo csv /nh` を実行し、Git Bash では `PATH` で GNU の `whoami` が先に見つかる | PowerShell かコマンドプロンプトからラボを実行する |

このガイドでは、最初の 2 行のメッセージは、GitHub のランナーで 3 つのホストが実際に出力したものです。`ubuntu-24.04` では、各ホストが `control: this lab runs on Windows` と出力しました。`windows-latest` では、TypeScript のホストが `it offers hyperlight, wslc`、C# のホストが `it offers wslc`、Rust のホストが `No supported Windows containment backend is available; ProcessContainer requires PSEC` と出力しました。MXC がリクエストを拒否したときのメッセージは、[検証の記録](#検証の記録)に書いたとおり、TypeScript のホストを書き換えたテストで出たものです。PSEC 1.3 の行と、ほかの表示言語の行は、本ガイドでは実際のホストで見ていません。ホストのコードと検証スクリプトに基づくもので、書き換えた記録で確かめました。Git Bash の行は、リンク先のページによります。

## 片付け

各ホストは、自分のフォルダーに `workspace` フォルダーを作ります。このラボは VM を起動せず、コンテナーやほかのプロセスも残しません。これらのフォルダーと、インストールしたパッケージ、ビルドの出力を削除するには、ラボのフォルダーで次を実行します。

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, node\node_modules, dotnet\workspace, dotnet\bin, dotnet\obj, rust\workspace, rust\target
```

## 学んだこと

- 型付きの V1 API は `1.0.0` でリクエストを書きます。V1.Dev の JSON API は、宣言した契約で書いた完全なリクエストの JSON を受け取り、MXC はそれを、ちょうどその契約に照らして確かめます。
- 開発用の契約 `1.1.0-alpha` のフィールドは、`1.0.0` では拒否されます。開発用の契約は、公開までに変わる可能性があります。
- サービスの列挙には、明示的な許可、`1.1.0-alpha`、そして PSEC 1.3 のある Windows が要ります。`services` のセクションがあれば、何も許可しないものでも PSEC 1.3 が要ります。
- 実験的なバックエンドには、`1.1.0-alpha` と、JSON の外にあるオプトインが要ります。V1.Dev API のオプションの `experimental` か、実行ツールの `--experimental` です。JSON に書くと、知らないフィールドになります。
- 準備は、拒否された作成の観測結果から、より厳しい候補を作ります。何も作らず、アクセスを広げるような観測結果は拒否し、狭めるものがなければリクエストを変えずに返します。観測結果を保存し、候補を確認し、いつ止まるかを決めるのはホストです。そして作成のときには、Windows がポリシーをもう一度確かめます。

## 次のラボ

- [L400-05](../L400-05-copilot-managed-settings/README.ja.md)：IT 管理者向けの、Copilot の managed settings と段階的な展開。

## 検証の記録

| 項目 | 値 |
|---|---|
| 日付 | 2026-12-25 |
| Windows | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64。Windows のメッセージは英語で、PSEC 1.3 はない。Node.js 24.24.0、.NET SDK 10.0.405。Rust のホストは、[L100-03](../L100-03-sdk-quickstart/README.ja.md#検証の記録) と同じく、GitHub の `windows-latest` のランナーで Rust 1.100.1 を使ってビルドし、この PC で `verify.mjs --rust-exe` を使って実行した |
| CI | ラボのワークフローの実行 51662384070。`ubuntu-24.04`（イメージ 20261129.29.1、カーネル 7.0.0-1018-aws、x64、Node.js 24.22.3）と `windows-latest`（イメージ `windows-2025-vs2026` 20261213.340.1、Windows Server 2025 Datacenter、ビルド 26100、Node.js 24.24.0）。どちらも Rust 1.100.1。どちらでも、検証スクリプトを `--expect-not-run` を付けて実行した。Linux ではチェックを実行できず、その Windows では MXC が ProcessContainer を提供しないため |
| SDK | `@microsoft/mxc-sdk` 1.3.0、`Microsoft.Mxc.Sdk` 1.3.0、`mxc-sdk` 1.3.0 |
| 検証スクリプト | この PC：10 が成功。19 秒かかった。CPU の使用率は、実行の直前が 0〜33%、直後が 12〜18% だった。3 つのホストの実行には、4 秒、3 秒、1 秒かかった。ほかのプログラムが CPU を 43〜86% 使っていた間の以前の実行では、4 秒、4 秒、2 秒だった。CI：各ランナーで、`--expect-not-run` を付けて 9 が成功 |
| 書き換えたホスト | この PC で、TypeScript のホストを、そのままの形と、19 通りに書き換えた形で実行した。どの書き換えも、規則か対照を 1 つ壊す。手順 1、2、4、6、7 がもう一方のバージョンを宣言する、手順 5 に許可がない、手順 8 に `experimental` のフィールドがない、手順 9 にオプトインがあり、手順 10 にはない、観測結果にネットワークのバッチがない、確認が `egress` の変更を却下する、ホストが候補の代わりに元のリクエストを実行する、手順 15 のアクセスを広げる観測結果が逆に狭める、手順 16 の観測結果がプロジェクトについてのものになる、対照の手順 3 が許可なしに何かを一覧する、対照の手順 11 がキーを見られない、ホストが Windows でない、MXC が ProcessContainer を提供しない、MXC が普通のリクエストを拒否する、の 19 通りである。どの書き換えも、意図した形になっていることを確かめた。そのままのホストは成功し、書き換えたホストはどれも、意図したチェックだけが失敗するか `not run` になり、終了コードとメッセージも意図したとおりだった。どの書き換えでも VM は起動しなかった。オプトインについての書き換えは、リクエストを準備するだけだからである |
| 書き換えた記録 | ホストを実行せず、実際の記録を書き換えたコピーでも、検証スクリプトを確かめた。まず、8 組の記録が想定どおりに再生されることを確かめた。この PC での実行を、`--expect-not-run` を付けずに再生したものと、付けて再生したもの（チェックが実行されたので失敗する）。2 つの CI のランナーの記録を、`--expect-not-run` を付けて再生したものと、付けずに再生したもの（言語ごとに、原因の名前のチェックが失敗する）。MXC が普通のリクエストを拒否するように書き換えたホストの記録を、`--expect-not-run` を付けて、また付けずに再生したもの。続いて、次の 24 の書き換えを試した：チェック 4 が ok のままで書き込む手順 14、実行の後にプロジェクトにある `out.txt`、変わったキーのファイル、チェック 4 が ok のままでインターネットを残す手順 13、`policyFeedbackError` と停止のない手順 15、間違った終了コード、stderr への警告、失敗したチェックと実行されなかったチェック、終了コード 0 で終わる使い方の表示と、stdout に出た使い方の表示、Rust のホストだけが手順 3 で別の文字を出力する日本語の Windows、2 つのホストの記録の混在（C# は Arm の Windows のもの）、`SERVICE_NAME:` の行のない PSEC 1.3 の一覧。成功しなければならない 2 つ（日本語の Windows。スクリプトはそのメッセージを比べず、注記で伝える。そして PSEC 1.3 の一覧。スクリプトは注記で伝える）。`--expect-not-run` の 6 つ（実行された手順、終了コード 0、欠けたチェックの行、成功したチェック、`windows-latest` の C# のホストの CRLF の出力での成功したチェック、間違った最後の行）。チェックを実行できないホストの 2 つ（成功したと主張するチェックと、原因と異なる理由）。どの書き換えも、意図した形になっていることを確かめた。どれも、意図したチェックだけが、意図したメッセージで失敗し、成功しなければならない 2 つは成功した |
| 検証していないこと | PSEC 1.3 のある Windows。ポリシーが拒否する作成と、そのとき Windows が報告する観測結果（ホストは、文書化された形式で観測結果を書く）。オプトインを付けた V1.Dev API や、`wxc-exec --experimental` による実験的なバックエンドの実行（VM は起動しなかった）。英語以外の表示言語の Windows。Arm の Windows。V1.Dev API の `spawnJson` と PTY の呼び出し。MXC の Rust の例 `policy_feedback` |
