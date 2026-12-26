# L300-02 状態を保つコンテナー（IsolationSession）

[English](README.md) | 日本語

> **レベル：** L300 · **所要時間：** 約 45 分 · **実行環境：** Windows、デスクトップにサインインした状態（Linux では、プログラムはホストを確かめて止まるだけ） · **言語：** TypeScript、C#、Rust · **対象：** MXC v1.3.0

## 目的

1 つのタスクが終わるまで、同じコンテナーを使い続けます。エージェントは、あるコマンドでツールを入れ、次のコマンドでそれを使うことがよくあります。そのため、各コマンドから、それまでのコマンドが残したものが見えなければなりません。1 つのプログラムが IsolationSession のコンテナーを作り、その中でコマンドをいくつか実行し、停止してからもう一度開始して、最後に削除します。コマンドを実行するのは誰か、ホストとコンテナーがどうファイルをやり取りするか、停止しても何が残るか、異常終了したプログラムが残したコンテナーをどう扱えばよいかを確かめます。

```mermaid
flowchart LR
    P["provision：<br/>新しい Windows アカウントと<br/>共有フォルダー"] --> S["start：<br/>そのアカウントの<br/>セッションを開始"]
    S --> R["そのアカウントで<br/>コマンドを実行"]
    R --> T["stop：<br/>アカウントと<br/>ファイルは残る"]
    T -- "もう一度 start" --> S
    T --> D["deprovision：<br/>アカウント、プロファイル、<br/>共有フォルダーを削除"]
```

このバックエンドの仕組みは[アーキテクチャ 05：IsolationSession](../../docs/ja/architecture/05-isolationsession.md)で説明しています。このラボでは、それを SDK から使います。

## 対象者と観点

AI エージェントや、1 か所で複数のコマンドを実行するツールの開発者が対象です。SDK の基本を学ぶため、先に [L100-03](../L100-03-sdk-quickstart/README.ja.md) を終えてください。そのコマンドのためだけに作られるコンテナーで、コマンドを 1 つ実行する方法は [L200-04](../L200-04-ways-to-run/README.ja.md) で扱っています。

このラボは、コンテナーが 1 つのコマンドより長く生きるときに出てくる疑問に答えます。コマンドを実行するのはどのアカウントで、そのアカウントは何を読み書きできるのか。コンテナーにファイルを渡し、結果を受け取るにはどうするのか。停止して開始し直しても残るものは何か。コンテナーを作ったプログラムが異常終了すると、そのコンテナーはどうなるのか。そして、コンテナーを削除した後、PC には何が残るのか。

## 前提条件

> [!WARNING]
> 開始したコンテナーは、どれも `C:\Users` に隠しフォルダーを 1 つ残します。名前は `<computername>_<agent>_$` で、小文字のコンピューター名の後に、コンテナーのアカウント名が続きます。プロビジョニング解除でアカウントとそのプロファイルは削除されますが、このフォルダーは残ります。開くことも削除することも、管理者にしかできません。このガイドで使った PC では、開始したコンテナーはすべてこのフォルダーを残し、プロビジョニングしただけのコンテナーは何も残しませんでした。プログラムを 3 つの言語で実行するとフォルダーが 3 つ増え、検証スクリプトを実行するとさらに 3 つ増えます。一覧の出し方と、管理者が削除する方法は[片付け](#片付け)にあります。

- IsolationSession が使える Windows。`wxc-exec --probe` が `isolationSessionAvailable: true` を報告する必要があります。条件は[アーキテクチャ 05](../../docs/ja/architecture/05-isolationsession.md#使える条件)にあります。ラボは、デスクトップにサインインした状態で実行してください。文書によると、サインインなしで動くスケジュールされたタスク、サービスが動く Session 0、リモートの PowerShell セッションでは、セッションの作成に失敗します。プログラムは最初に `isolationSessionAvailable` を確かめます。`false` なら `This host cannot create isolation sessions. See the prerequisites of this lab.` と出力し、終了コード 1 で終わります。Linux では `This lab needs IsolationSession, a Windows backend; this host is not Windows.` と出力し、終了コード 1 で終わります。
- 実行したい言語のツール。[L100-03](../L100-03-sdk-quickstart/README.ja.md#前提条件) と同じです。Rust の SDK は、Cargo の機能 `isolation_session` を有効にしたときだけ IsolationSession を組み込みます。ラボの [`Cargo.toml`](rust/Cargo.toml) で有効にしてあります。有効にしないと、プローブは `false` を報告し（[probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/probe.rs#L278-L289)）、プログラムは手順 1 で止まります。
- 管理者権限は要りません。必要なのは、隠しフォルダーを削除するときだけです。
- 手順 4 では、MXC v1.3.0 のリリースに含まれる `wxc-exec.exe`。[05 環境の準備の手順 3](../../docs/ja/05-setup.md#手順-3実行ツールを入手する) のように、そのフォルダーを `PATH` に加えておきます。

以降のコマンドは、ラボのフォルダー（`workshops/L300-02-isolation-session`）からの相対パスを使います。

## 手順

### 1. ツールとプログラムを読む

ツールは、エージェントが一度入れて後のコマンドで使うツールの代わりです。[`tool/count-lines.cmd`](tool/count-lines.cmd) の中身は次のとおりです。

```bat
@echo off
rem L300-02: a stand-in for a tool that an agent installs once and uses in later commands.
rem Prints how many lines the file passed as the first argument has.
for /f %%n in ('type "%~1" ^| find /c /v ""') do echo %%n lines in %~nx1
```

3 つのプログラムは [`node/agent-session.ts`](node/agent-session.ts)、[`dotnet/Program.cs`](dotnet/Program.cs)、[`rust/src/main.rs`](rust/src/main.rs) です。どれも、5 つのパートに分かれた 20 の手順を実行します。

| パート | 手順 | プログラムが行うこと |
|---|---|---|
| 1. 何かを作る前に | 1–3 | このホストで分離セッションを作れるかを確かめ、プロビジョニングのリクエストを 2 つ検査する。1 つはすべての通信を許可し、もう 1 つは外向きの通信を遮断する |
| 2. コンテナーを作る | 4–6 | コンテナーをプロビジョニングして ID を保存し、ツールとその入力を共有フォルダーにコピーして、コンテナーを開始する |
| 3. 1 つのコンテナーで複数のコマンド | 7–12 | コマンドを実行するアカウントを表示し、ツールをエージェントのプロファイルに入れて使い、あなたのファイルを読み、`C:\Users\Public` に書き込み、環境変数を設定する |
| 4. 停止して、もう一度開始する | 13–16 | コンテナーを停止し、停止中にコマンドを実行し、もう一度開始して、入れたツールをまた使う |
| 5. プロビジョニング解除 | 17–20 | 結果を共有フォルダーからコピーし、コンテナーのプロビジョニングを解除し、古い ID でコマンドを実行し、共有フォルダーを確かめる |

あなたのファイルとは `%TEMP%\mxc-l300-02\secret.txt` です。プログラムはこのファイルをパート 1 の前に作り、最後に削除します。一時フォルダーは、あなたのプロファイルの中にあります。

TypeScript では、パート 2 は次のようになっています。

```typescript
const allowAll: IsolationSessionNetworkConfig = {
  egress: { default: 'allow' },
  ingress: { default: 'allow', hostLoopback: 'allow' },
};

const provisioned = await provisionContainer({ containment: 'isolation_session', network: allowAll });
id = provisioned.containerId;
writeFileSync(idFile, `${id}\n`);
const agent = provisioned.metadata!.agentUserName;
const shared = provisioned.metadata!.ephemeralWorkspacePath;
```

IsolationSession はネットワークをフィルターできないため、プロビジョニングのリクエストでは、すべての通信を許可すると明示する必要があります（[アーキテクチャ 05](../../docs/ja/architecture/05-isolationsession.md#ポリシーの制限)）。MXC はコンテナーの一覧を持たないので、コンテナー ID をなくすと、そのコンテナーには二度とアクセスできません（[state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L398)）。プログラムは、プロビジョニングが終わるとすぐに ID を `workspace\container-id.txt` に書き、プロビジョニング解除の後でこのファイルを削除します。起動したときにこのファイルが見つかれば、まずそのコンテナーのプロビジョニングを解除します。エラーが起きたときは、`finally` ブロックでコンテナーのプロビジョニングを解除します。それより前にプロセスが強制終了された場合は、次の実行がこのファイルを使って後片付けをします（手順 4）。

プログラムが使う SDK の名前は次のとおりです。

| 内容 | TypeScript（`@microsoft/mxc-sdk/v1`） | C#（`Microsoft.Mxc.Sdk.V1`） | Rust（`mxc_sdk::v1`） |
|---|---|---|---|
| このホストで分離セッションを作れるか | `probe().probes.isolationSessionAvailable`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L145-L155)、[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L600-L628)） | `MxcContainer.Probe().Probes.IsolationSessionAvailable`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L108-L114)、[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L983-L1010)） | `probe(None)?.probes.isolation_session_available`。Windows だけ（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L224-L230)、[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L558-L580)、[lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/lib.rs#L324-L325)） |
| 何も作らずにリクエストを検査する | `validateProvision`、`validateProcess`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L291-L308)） | `MxcLifecycle.ValidateProvision`、`ValidateProcess`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L205-L213)、[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L276-L285)） | `container::validate_provision`、`validate_process`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L158-L180)） |
| プロビジョニングのリクエスト | `{ containment: 'isolation_session', network }`。`network` は `IsolationSessionNetworkConfig`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L349-L365)） | `new IsolationSessionProvisionRequest(network)`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L508-L520)） | `ProvisionRequest::isolation_session(None)` の後に `set_network`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L680-L696)） |
| 作成と削除 | `provisionContainer`、`deprovisionContainer`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L158-L166)、[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L60-L66)） | `MxcLifecycle.ProvisionContainer`、`DeprovisionContainer`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L194-L202)、[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L331-L339)） | `container::provision_container`、`deprovision_container`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L91-L112)） |
| エージェントのアカウントと共有フォルダー | `metadata.agentUserName`、`metadata.ephemeralWorkspacePath`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L368-L378)） | `IsolationSessionProvisionMetadata` の `AgentUserName`、`EphemeralWorkspacePath`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L492-L505)） | `ProvisionMetadata::IsolationSessionProvision` の `agent_user_name`、`ephemeral_workspace_path`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L289-L299)、[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L658-L666)） |
| 開始と停止 | `startContainer`、`stopContainer`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L264-L279)） | `MxcLifecycle.StartContainer`、`StopContainer`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L216-L222)、[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L313-L319)） | `container::start_container`、`stop_container`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L128-L143)） |
| コマンドを実行して終わるまで待つ | `runInContainer(id, request)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L198-L206)） | `MxcLifecycle.RunInContainer(id, request)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L301-L310)） | `container::run_in_container(&id, request, options)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L242-L252)） |
| エラー | `MxcError`。`code` と `nativeCode` を持つ（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L418-L440)） | `MxcException`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L585-L609)）。手順 3 では `ArgumentException` | `Error`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L177-L211)） |

各手順は、番号、題名、結果を出力し、ライフサイクルの手順はかかった時間も出力します。詳細の行は字下げされます。MXC のエラーは、コード、Windows のエラーコード（ある場合）、メッセージの最初の部分の順に出力されます。

### 2. プログラムを実行する

ラボのフォルダーで PowerShell を開き、使う言語のプログラムを実行します。

TypeScript：

```powershell
cd node
npm ci
node agent-session.ts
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

このガイドで使った PC では、各プログラムのライフサイクルの 5 つの手順（手順 4、6、13、15、18）に、合わせて 50〜68 秒かかりました。プロビジョニングは約 2 秒で、残りは開始、停止、プロビジョニング解除の時間です。時間の内訳は[検証の記録](#検証の記録)にあります。

### 3. 出力を読む

検証の記録の実行で、TypeScript のプログラムは次のように出力しました。パート 1 の前の行（手順 4 で説明します）は省き、コンピューター名は置き換えてあります。

```text
Part 1. Before you create anything
1. Can this host create isolation sessions: yes
2. Validate a provision request that allows all traffic: passes
3. Validate a provision request that blocks outgoing traffic: malformed_request: IsolationSession requires network egress, ingress, and hostLoopback defaults set to allow, with no rules.

Part 2. Create the container
4. Provision: agent account M5-N6 (2.1 s)
   shared folder: C:\Users\M5-N6\Shared
   saved the container ID to .\workspace\container-id.txt
5. Copy a tool and its input to the shared folder: count-lines.cmd, input.txt
6. Start (19.6 s)

Part 3. Several commands in one container
7. Who runs the commands: <computername>\m5-n6, in C:\Windows\System32
8. Install the tool in the agent's profile: exit 0; installed count-lines.cmd in C:\Users\M5-N6\tools
9. Use the tool; it writes result.txt in the shared folder: exit 0; result.txt says "3 lines in input.txt"
10. Read %TEMP%\mxc-l300-02\secret.txt: exit 1; Access is denied.
11. Write in C:\Users\Public, which every user can write to: exit 0; written by the agent
12. Set an environment variable: policy_validation: process.env without process.inheritDefaultEnv=true is not supported by the isolation session backend
   with inheritDefaultEnvironment: exit 0; GREETING=hello

Part 4. Stop and start again
13. Stop (10.6 s)
14. Run a command while it is stopped: backend_error (0x80070520): No active session exists.
15. Start again (3.8 s)
16. Use the installed tool again: exit 0; 3 lines in input.txt

Part 5. Deprovision
17. Copy result.txt from the shared folder to .\workspace\result.txt
18. Deprovision (14.0 s)
   removed .\workspace\container-id.txt
19. Run a command after deprovision: stale_id (0x80070490): The provision was not found.
20. The shared folder exists: no
```

C# と Rust のプログラムも、時間、エージェントの名前、手順 3 を除けば同じ内容を出力します。

**パート 1. 何かを作る前に。** 手順 1 はプローブに問い合わせるだけで、何も作りません。手順 2 では、IsolationSession が受け付ける唯一のネットワークの設定を検査します。手順 3 では、外向きの通信を遮断するリクエストを、3 つの SDK がどれも拒否します。ただし、拒否する場所もエラーも SDK ごとに違います。

| SDK | 手順 3 の出力 | リクエストが止まる場所 |
|---|---|---|
| TypeScript | `malformed_request: IsolationSession requires network egress, ingress, and hostLoopback defaults set to allow, with no rules.` | MXC に届く前の SDK の中（[state-aware-helper.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/state-aware-helper.ts#L141-L155)）。TypeScript の型がそもそもこのリクエストを受け付けないため、プログラムはキャストして送っている |
| C# | `ArgumentException: IsolationSession requires directional egress, ingress, and host-loopback defaults set to Allow, with no rules.` | SDK の中。`ValidateProvision` からでも、`MxcException` ではなく `ArgumentException` を投げる（[MxcLifecycle.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/MxcLifecycle.cs#L609-L622)）。プログラムはこれを捕捉している。捕捉する前は、C# のプログラムはこの手順で異常終了した |
| Rust | `policy_validation: the network is unrestricted and cannot be filtered or denied` | MXC の IsolationSession バックエンドの中（[policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/policy.rs#L137-L155)、メッセージは [L42-L45](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/policy.rs#L42-L45)） |

設定からプロビジョニングのリクエストを組み立てるプログラムは、これらすべてに備えておく必要があります。

**パート 2. コンテナーを作る。** プロビジョニングは、Windows が名前を決めた新しいローカルアカウント（`M5-N6` など）を作ります。そのプロファイルのフォルダーには、ホストとコンテナーが共有するフォルダー `Shared` があります。このフォルダーには、コンテナーを開始する前からファイルをコピーできます（手順 5）。このガイドで使った PC で `icacls` を見ると、`Shared` に対して、エージェントのアカウントはフルコントロール、プロビジョニングしたユーザーは変更の権限を持っていました。開始（手順 6）では、そのアカウントの Windows のセッションが始まります。プロビジョニングが約 2 秒だったのに対し、開始には 19〜23 秒かかりました。

**パート 3. 1 つのコンテナーで複数のコマンド。** コマンドはエージェントのアカウントで、既定では `C:\Windows\System32` で実行されます（手順 7）。そのため、プログラムは共有フォルダーを使うコマンドに `workingDirectory` を設定しています。エージェントは標準のローカルユーザーです。このガイドで使った PC では、`net user` で見るとグループは `Users` だけで、`whoami /groups` の整合性レベルは Medium でした。エージェントが触れられるのは、そうしたユーザーが触れられる範囲です。あなたのプロファイルはエージェントに対して閉じられていて（手順 10：`Access is denied.`）、エージェントのプロファイルも、共有フォルダー以外はあなたに対して閉じられています。ホストから、コマンドがそこに書いたファイルを読もうとすると `EPERM` で失敗しました。一方で、エージェントは `C:\Users\Public` のように全員が書き込める場所に書き込め（手順 11）、システムのファイルを読め、ネットワークにも届きます。コンテナーの中で実行した `curl.exe https://github.com` は 200 を返しました。IsolationSession には、これを狭めるファイルシステムやネットワークのポリシーがありません（[アーキテクチャ 05](../../docs/ja/architecture/05-isolationsession.md#ポリシーの制限)）。手順 12 では、環境変数だけを指定すると拒否されます。どのプロセスもエージェント自身の環境変数から始まり、バックエンドはそれを置き換えられないからです。`inheritDefaultEnvironment: true` を付けると、変数はその環境変数に追加されます。

**パート 4. 停止して、もう一度開始する。** 停止するとセッションは終わりますが、アカウントとそのファイルは残ります。停止したコンテナーでコマンドを実行すると、`backend_error` と Windows のコード `0x80070520` で失敗します（手順 14）。次に開始すると、手順 8 でエージェントのプロファイルに入れたツールがまだ残っています（手順 16）。

**パート 5. プロビジョニング解除。** プロビジョニング解除でアカウント、プロファイル、共有フォルダーが削除されるため、プログラムは先に `result.txt` をコピーしておきます（手順 17）。その後、古い ID を使うと `stale_id` と Windows のコード `0x80070490` になります（手順 19）。手順 14 と 19 のメッセージは Windows の API から来ていて、MXC はそれをそのまま渡します（[error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/error.rs#L107-L121)）。そのため、表示言語によっては翻訳されたメッセージになることがあります。判断には、メッセージではなく、コードと Windows のエラーコードを使ってください。

プロビジョニング解除で削除されないのは、[警告](#前提条件)で説明した `C:\Users` の隠しフォルダーです。

### 4. コンテナーを残して、もう一度実行する

プロビジョニングの後でプログラムが強制終了されると（たとえば開始の途中で <kbd>Ctrl</kbd>+<kbd>C</kbd> を押すと）、そのコンテナーは、PC 上のアカウントとともに残ります。`wxc-exec` でそうしたコンテナーを自分で作り、その ID を TypeScript のプログラムに渡してみます。`node` フォルダーで次を実行します。

```powershell
New-Item -ItemType Directory -Force workspace | Out-Null
$leftover = (wxc-exec.exe ..\configs\leftover.provision.json --operation provision | ConvertFrom-Json).result
Set-Content workspace\container-id.txt $leftover.sandboxId
net user $leftover.metadata.agentUserName
node agent-session.ts
net user $leftover.metadata.agentUserName
```

[`configs/leftover.provision.json`](configs/leftover.provision.json) は、プログラムが送るものと同じプロビジョニングのリクエストです。最初の `net user` は新しいアカウントを表示します。プログラムの最初の行は次のとおりです。

```text
Found .\workspace\container-id.txt from an earlier run: deprovisioned that container
```

その後、プログラムはこれまでと同じように動き、最後の `net user` はアカウントが存在しないことを報告します（英語の Windows では `The user name could not be found.`）。残したコンテナーは一度も開始していないので、`C:\Users` に隠しフォルダーは残りません。C# と Rust のプログラムも、それぞれのフォルダーの `workspace` を使って同じように動きます。

## 期待する出力

| パート | Windows | Linux |
|---|---|---|
| 確認 | 手順 1：`yes` | 各プログラムが stderr に `This lab needs IsolationSession, a Windows backend; this host is not Windows.` と出力し、ワークスペースを作らずに終了コード 1 で終わる |
| 1 | 手順 2 は通る。手順 3 は拒否され、エラーは SDK ごとに違う | 実行しない |
| 2 | Windows が名前を決めたアカウントと、その共有フォルダー | 実行しない |
| 3 | コマンドはそのアカウントで動く。ツールは入り、動く。あなたのファイル：`Access is denied.`。`C:\Users\Public`：書き込める。環境変数は `inheritDefaultEnvironment` を付けたときだけ | 実行しない |
| 4 | 停止中のコマンド：`backend_error (0x80070520)`。開始した後もツールは残っている | 実行しない |
| 5 | 古い ID：`stale_id (0x80070490)`。共有フォルダーはなくなる | 実行しない |
| このラボの手順 4 | 最初の行が残ったコンテナーを報告し、その後、そのアカウントはなくなっている | 実行しない |

## チェックポイント

- 許可：1 つのコンテナーの中で、エージェントのアカウントが自分のセッションでコマンドを何度も実行する（パート 3）。
- 許可：ホストとコンテナーは、共有フォルダーを通して双方向にファイルをやり取りする（パート 2、3、5）。
- 保持：エージェントのプロファイルに入れたツールは、停止と開始の後も残る（パート 4）。
- 拒否：あなたのファイル。拒否するのは Windows のファイルのアクセス許可で、MXC のポリシーではない（手順 10）。
- 拒否されない：`C:\Users\Public` への書き込み、システムのファイルの読み取り、ネットワークの利用など、ローカルユーザーなら誰でもできること（手順 11）。
- 作成前に拒否：ネットワークを制限するプロビジョニングのリクエスト。拒否するのは各 SDK か MXC（手順 3）。
- 拒否：`inheritDefaultEnvironment` のない環境変数（手順 12）、停止中のコンテナーでのコマンド（手順 14）、削除したコンテナーの ID（手順 19）。
- 回復：中断した実行が残したコンテナーは、次の実行が削除する（このラボの手順 4）。

### 自動で確かめる

[`verify.mjs`](verify.mjs) は、各言語のプログラムをビルドして実行し、出力からすべての手順を確かめます。各プログラムを実行する前に、`wxc-exec` と [`configs/leftover.provision.json`](configs/leftover.provision.json) でコンテナーを 1 つプロビジョニングし、その ID をプログラムの `workspace\container-id.txt` に入れます（手順 4 と同じです）。実行後は、両方のアカウントがなくなったこと、プロファイルと共有フォルダーがなくなったこと、`result.txt` がコピーされたこと、`C:\Users\Public` と `%TEMP%` に何も残っていないことを確かめます。Windows が `C:\Users` に残したものも記録します。さらに、時間、エージェントの名前、手順 3 を除いて、3 つのプログラムの出力が同じであることも確かめます。最後に、失敗した実行が残したコンテナーがあれば、そのプロビジョニングを解除します。スクリプトが 10 分の制限時間でプログラムを止めた場合も同じです。何かを作る前には、前の実行が残した `workspace\container-id.txt` を探します。その ID のアカウントがまだ存在すれば、スクリプトは止まり、先にそのコンテナーを片付けるよう求めます（[片付け](#片付け)）。そのコンテナーにアクセスする手段は ID しかないからです。アカウントがもうなければ、ファイルを削除します。

```powershell
node verify.mjs
```

| オプション | 内容 |
|---|---|
| `--lang node,dotnet,rust` | 実行する言語。既定は 3 つすべて。ツールがない言語は、理由を示して飛ばす |
| `--rust-exe <path>` | `cargo` でビルドせず、ビルド済みの Rust のプログラムを実行する |
| `--save <folder>` | 各プログラムの出力と、実行後に残っていたものを `<folder>\<language>.json` にも書き出す |
| `--replay <folder>` | プログラムを実行せず、`--save` が書いたファイルを確かめる。何も作らない |

スクリプトは、`MXC_EXECUTOR` 環境変数（フルパス）か `PATH` から `wxc-exec` を探します。見つからなければ、残ったコンテナーなしでプログラムを実行します。スクリプトを 1 回実行するたびに、言語ごとにコンテナーを 1 つ開始するので、`C:\Users` の隠しフォルダーが 3 つ増えます。フォルダーを増やさずに実行結果を確かめ直すには、`--save` で保存しておき、`--replay` で確かめます。

このガイドで使った PC での出力は次のとおりです。

```text
L300-02 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: leave a container behind for the program to find (wxc-exec provision) — account F4-P3, its ID in .\workspace\container-id.txt
PASS  TypeScript: the program runs, and this host can create isolation sessions — exit 0, 20 steps
PASS  TypeScript: step 4 names the agent account and its shared folder — M5-N6, C:\Users\M5-N6\Shared
PASS  TypeScript: the container that an earlier run left is deprovisioned first — F4-P3 is gone (net user exits with 2)
PASS  TypeScript: part 1: validation passes the all-allow request and refuses the one that blocks outgoing traffic — malformed_request: IsolationSession requires network egress, ingress, and hostLoopback defaults set to allow, with no rules.
PASS  TypeScript: part 2: provision creates an agent account with a shared folder in its profile, and start starts it — account M5-N6, shared folder C:\Users\M5-N6\Shared
PASS  TypeScript: part 3: commands run as the agent, share files with the host, and cannot read your files — the agent's own account; Access is denied.
PASS  TypeScript: part 4: a stopped container refuses commands, and the installed tool survives stop and start — backend_error (0x80070520): No active session exists.
PASS  TypeScript: part 5: deprovision removes the account, its profile and the shared folder; the ID becomes stale — M5-N6 is gone (net user exits with 2), and so is its profile; .\workspace\result.txt kept the result
PASS  TypeScript: the program leaves nothing in C:\Users\Public or %TEMP% — mxc-l300-02.txt and %TEMP%\mxc-l300-02 are gone
NOTE  TypeScript: what Windows keeps in C:\Users for the agent account — <computername>_M5-N6_$ (hidden; only an administrator can open or remove it)
NOTE  TypeScript: what Windows keeps for the leftover account, which never started — nothing
PASS  C#: install or build the program — dotnet.exe
PASS  C#: leave a container behind for the program to find (wxc-exec provision) — account V6-B4, its ID in .\workspace\container-id.txt
PASS  C#: the program runs, and this host can create isolation sessions — exit 0, 20 steps
PASS  C#: step 4 names the agent account and its shared folder — V8-X3, C:\Users\V8-X3\Shared
PASS  C#: the container that an earlier run left is deprovisioned first — V6-B4 is gone (net user exits with 2)
PASS  C#: part 1: validation passes the all-allow request and refuses the one that blocks outgoing traffic — ArgumentException: IsolationSession requires directional egress, ingress, and host-loopback defaults set to Allow, with no rules.
PASS  C#: part 2: provision creates an agent account with a shared folder in its profile, and start starts it — account V8-X3, shared folder C:\Users\V8-X3\Shared
PASS  C#: part 3: commands run as the agent, share files with the host, and cannot read your files — the agent's own account; Access is denied.
PASS  C#: part 4: a stopped container refuses commands, and the installed tool survives stop and start — backend_error (0x80070520): No active session exists.
PASS  C#: part 5: deprovision removes the account, its profile and the shared folder; the ID becomes stale — V8-X3 is gone (net user exits with 2), and so is its profile; .\workspace\result.txt kept the result
PASS  C#: the program leaves nothing in C:\Users\Public or %TEMP% — mxc-l300-02.txt and %TEMP%\mxc-l300-02 are gone
NOTE  C#: what Windows keeps in C:\Users for the agent account — <computername>_V8-X3_$ (hidden; only an administrator can open or remove it)
NOTE  C#: what Windows keeps for the leftover account, which never started — nothing
PASS  Rust: install or build the program — l300-02-isolation-session.exe
PASS  Rust: leave a container behind for the program to find (wxc-exec provision) — account K8-F9, its ID in .\workspace\container-id.txt
PASS  Rust: the program runs, and this host can create isolation sessions — exit 0, 20 steps
PASS  Rust: step 4 names the agent account and its shared folder — G8-P9, C:\Users\G8-P9\Shared
PASS  Rust: the container that an earlier run left is deprovisioned first — K8-F9 is gone (net user exits with 2)
PASS  Rust: part 1: validation passes the all-allow request and refuses the one that blocks outgoing traffic — policy_validation: the network is unrestricted and cannot be filtered or denied
PASS  Rust: part 2: provision creates an agent account with a shared folder in its profile, and start starts it — account G8-P9, shared folder C:\Users\G8-P9\Shared
PASS  Rust: part 3: commands run as the agent, share files with the host, and cannot read your files — the agent's own account; Access is denied.
PASS  Rust: part 4: a stopped container refuses commands, and the installed tool survives stop and start — backend_error (0x80070520): No active session exists.
PASS  Rust: part 5: deprovision removes the account, its profile and the shared folder; the ID becomes stale — G8-P9 is gone (net user exits with 2), and so is its profile; .\workspace\result.txt kept the result
PASS  Rust: the program leaves nothing in C:\Users\Public or %TEMP% — mxc-l300-02.txt and %TEMP%\mxc-l300-02 are gone
NOTE  Rust: what Windows keeps in C:\Users for the agent account — <computername>_G8-P9_$ (hidden; only an administrator can open or remove it)
NOTE  Rust: what Windows keeps for the leftover account, which never started — nothing
PASS  All programs print the same output from part 1 on, apart from timings, agent names and step 3 — TypeScript, C#, Rust (line endings aside)

34 passed, 0 failed, 0 skipped, 6 noted
```

Linux では、各プログラムがメッセージを出して終了コード 1 で止まり、ワークスペースを作らないことを確かめます。

## 片付け

コンテナーのプロビジョニングを解除する前に実行が止まった場合は、そのコンテナーの ID が `workspace\container-id.txt` に残り、そのアカウントも PC に残っています。そのコンテナーにアクセスする手段は ID しかないので、ワークスペースを削除する前に、そのコンテナーのプロビジョニングを解除してください。プログラムをもう一度実行すれば、最初にそのコンテナーのプロビジョニングを解除します。自分で解除する場合は、その言語のフォルダーで次を実行します。

```powershell
wxc-exec.exe ..\configs\leftover.deprovision.json --operation deprovision --container-id (Get-Content workspace\container-id.txt)
Remove-Item workspace\container-id.txt
```

続いて、ワークスペース、インストールしたパッケージ、ビルドの出力を削除します。ラボのフォルダーで次を実行します。

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, dotnet\workspace, rust\workspace, node\node_modules, dotnet\bin, dotnet\obj, rust\target
```

アカウントがもう存在しない隠しフォルダーの一覧は、PowerShell で次のように出せます。管理者権限は要りません。

```powershell
$prefix = $env:COMPUTERNAME + '_'
Get-ChildItem C:\Users -Directory -Force |
  Where-Object { $_.Name -like "$prefix*" -and $_.Name.EndsWith('_$') } |
  Where-Object { -not (Get-LocalUser -Name $_.Name.Substring($prefix.Length, $_.Name.Length - $prefix.Length - 2) -ErrorAction SilentlyContinue) } |
  Select-Object Name, CreationTime
```

アカウントの確認は欠かせません。Windows は、まだ存在する自分のアカウント `WsiAccount` にも、同じ形の名前のフォルダーを残しています。一覧にあるフォルダーを削除するには、管理者権限が必要です。管理者として実行した PowerShell で、一覧のフォルダーごとに次を実行します。

```powershell
$folder = 'C:\Users\<computername>_<agent>_$'
takeown.exe /f $folder /r /d y
icacls.exe $folder /grant Administrators:F /t
Remove-Item -LiteralPath $folder -Recurse -Force
```

> [!CAUTION]
> この 3 つのコマンドは、このガイドでは実行していません。ガイドでは管理者権限を使わないためです。これらのフォルダーは Windows が作ったもので、管理者権限なしでは中身を読めませんでした。削除する前に一覧を確かめ、アカウントがまだ存在するフォルダーは削除しないでください。

## 学んだこと

- IsolationSession のコンテナーは、自分のセッションを持つ新しいローカルの Windows アカウントです。コマンドはそのアカウントで動き、ファイルは、コマンドをまたいでも停止の後でも、そのプロファイルに残ります。
- コンテナーを分離しているのは Windows のファイルのアクセス許可で、MXC のポリシーではありません。エージェントは、標準のローカルユーザーが読めるものだけを読み、そうしたユーザーが書ける場所に書きます。ネットワークは開いています。
- ホストとコンテナーは、共有フォルダーでファイルをやり取りします。プロビジョニング解除でフォルダーが削除されるので、その前に結果をコピーしてください。
- MXC はコンテナーの一覧を持ちません。プロビジョニングが終わったらすぐに ID を保存し、`finally` ブロックでプロビジョニングを解除してください。新しいコンテナーを作る前には、異常終了した実行が残したコンテナーを削除してください。
- 不正なプロビジョニングのリクエストをどう拒否するかは、SDK ごとに違います。MXC のエラーに加えて、SDK 自身の例外も処理してください。
- エラーは、コードと Windows のエラーコードで判断してください。メッセージは Windows から来るので、翻訳されていることがあります。
- プロビジョニング解除の後も、開始したコンテナーごとに `C:\Users` に隠しフォルダーが残ります。削除できるのは管理者だけです。

## 次のラボ

- [L300-03](../L300-03-wslc/README.ja.md)：WSLc のコンテナーで Linux のツールを使う。状態を保つコンテナーも扱う。
- [L400-01](../L400-01-agent-tool-sandbox/README.ja.md)：AI エージェントのシェルコマンドを MXC で実行する。
- [L400-02](../L400-02-mcp-server-sandbox/README.ja.md)：ローカルの MCP サーバーをコンテナーで動かす。

## 検証の記録

| 項目 | 値 |
|---|---|
| 日付 | 2026-12-24 |
| Windows | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64。デスクトップにサインインした状態。Node.js 24.24.0。.NET SDK 10.0.405。プログラムの `RollForward` が `Major` なので、.NET 10.0.16 で動いた。`wxc-exec` はリリースの v1.3.0 x64 |
| Windows の Rust | GitHub Actions（`windows-latest`、イメージ `windows-2025-vs2026` のバージョン 20261213.340.1、Rust 1.100.1、`x86_64-pc-windows-msvc`）でビルドし、上の PC で `verify.mjs --rust-exe` を使って実行した。その PC ではビルドしていない |
| Linux | WSL2 の Ubuntu 24.04.1、カーネル 6.18.64.2-microsoft-standard-WSL2。Node.js 24.13.1、.NET SDK 10.0.107、Rust 1.100.1 |
| CI | 2026-12-26 のラボのワークフローの実行 51922660656。`ubuntu-24.04`（イメージ 20261129.29.1、カーネル 7.0.0-1020-azure、x64、Node.js 24.22.3、.NET SDK 11.0.100）と `ubuntu-24.04-arm`（イメージ 20261213.212.1、カーネル 7.0.0-1020-azure、AArch64、Node.js 24.24.0、.NET SDK 11.0.101）。どちらも Rust 1.100.1 |
| SDK | `@microsoft/mxc-sdk` 1.3.0、`Microsoft.Mxc.Sdk` 1.3.0、`mxc-sdk` 1.3.0 |
| 検証スクリプト | Windows：34 件成功、注記 6 件（3 つの言語で 243 秒）。Linux：6 件成功。CI：Ubuntu の各ランナーで 6 件成功 |
| 変更したプログラムと記録 | 実際の実行の記録を変更し、コンテナーを作らずにスクリプトを確かめた。Windows の 15 件と Linux の 5 件の変更は、どれも、そのためのチェックが想定どおりの理由で検出した。通るべき 2 件の変更（別のエージェントと別の時間、CRLF で終わるメッセージ）は通った。TypeScript では、変更を 1 件実際に実行した。プログラムが残ったコンテナーを無視し、プロビジョニングの直後に失敗する変更で、失敗したのはプログラムが動くことのチェックだけだった。プログラムの `finally` ブロックが自分のコンテナーのプロビジョニングを解除し、スクリプトが残ったコンテナーのプロビジョニングを解除した |
| 時間 | プロビジョニング、開始、停止、2 回目の開始、プロビジョニング解除の順の秒数。TypeScript：2.1、19.6、10.6、3.8、14.0。C#：2.2、18.7、7.9、13.9、14.4。Rust：2.2、22.9、7.7、25.1、10.5。PC の負荷は高く、CPU 使用率（`\Processor(_Total)\% Processor Time`、5 秒ごと）は、実行の直前が約 30%、実行中が 52〜99% だった |
| 繰り返した呼び出し | TypeScript の SDK では、2 回目の開始と 2 回目の停止が成功し、2 回目のプロビジョニング解除も成功した。文書では、開始や停止を繰り返すと `backend_error`、プロビジョニング解除を繰り返すと `stale_id` になるとされている（[state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L398-L402)）。最初の開始より前のコマンドは `backend_error (0x80070520)` で、プロビジョニング解除の後の開始とコマンドは `stale_id (0x80070490)` で失敗した |
| `C:\Users` に残ったもの | 開始したコンテナーは、どれも隠しフォルダー `<computername>_<agent>_$` を残した。この PC では 2026-12-21 から 2026-12-24 までに 11 個で、1 回の実行のリクエスト 1 件と、`wxc-exec` での実行を含む。プロビジョニングしただけのコンテナーは何も残さなかった（7 件で確認）。2026-12-21 に `wxc-exec` で実行した 1 件は、エージェントのプロファイルのフォルダーも残した。原因は分かっていない。Windows は、自分の `WsiAccount` にも同じ形のフォルダーを残している |
| 機能なしの Rust | `isolation_session` を付けずにビルドしたもの（上と同じ GitHub Actions）は、`1. Can this host create isolation sessions: no` と前提条件のメッセージを出力し、終了コード 1 で終わった |
| 検証していないこと | 隠しフォルダーの削除（管理者権限が必要）。`isolationSessionAvailable` が `false` のホスト。ARM64 の Windows と、26300 以外のビルドの Windows。英語以外の表示言語。新しい実装（`--use-new-isosession`）。1 つのコンテナーでの複数のコマンドの同時実行。サインアウトや再起動をまたいで動き続けるコンテナー |
