# L200-01 ファイルシステムのポリシー

[English](README.md) | 日本語

> **レベル：** L200 · **所要時間：** 約 60 分 · **実行環境：** Windows、Linux（パート 3 は Windows のみ） · **言語：** TypeScript、C#、Rust · **対象：** MXC v1.3.0

## 目的

ファイルシステムのポリシーを、実際に動かしながら一通り学びます。1 つのプログラムが、MXC で 19 個のコマンドを 5 つのパートに分けて実行します。重なる許可、作業ディレクトリを指定しないリクエスト、一覧は見られるが中身は読めないフォルダー、コマンドの環境変数、`PATH` にあるツールへの許可の 5 つです。コマンドごとに結果を予想してから、出力が示す理由を確かめてください。

## 対象者と観点

ポリシーを書くアプリ開発者と、ポリシーを確認するセキュリティの担当者が対象です。先に [L100-03](../L100-03-sdk-quickstart/README.ja.md) を終えてください。このラボでも同じ形のリクエストを使い、プログラムも同じ作りです。

ポリシーのフォルダーが 3 つ以上になると、すぐに次のような疑問が出てきます。このラボは、それに答えます。フォルダーが 2 つの一覧に入っているときや、別の規則を持つフォルダーの中にあるときは、どちらの規則が勝つのか。リクエストで指定しないと、コマンドはどこで始まるのか。どの環境変数を受け取るのか。SDK のヘルパーはどのフォルダーを足してくれて、何を外すのか。

## 前提条件

[L100-03](../L100-03-sdk-quickstart/README.ja.md#前提条件) と同じです。MXC に対応したホスト（ProcessContainer に対応した Windows 11、または Bubblewrap を入れた Linux）と、実行したい言語のツールが必要です。管理者権限は要りません。

以降のコマンドは、ラボのフォルダー（`workshops/L200-01-filesystem-policy`）からの相対パスを使います。

## 手順

### 1. プログラムを読む

3 つのプログラムは [`node/filesystem-policy.ts`](node/filesystem-policy.ts)、[`dotnet/Program.cs`](dotnet/Program.cs)、[`rust/src/main.rs`](rust/src/main.rs) です。どれも、このホストに MXC が対応しているかを確かめ、ホストとして下のファイルを作ってから、1 ステップに 1 つずつコマンドを実行します（全 19 ステップ）。各ステップは、番号、題名、状態を表示し、続けてコマンドの出力を字下げして表示します。状態は `exit <code>` です。MXC がリクエストを受け付けなかった場合は `MXC error <code>`、実行しなかった場合は `skipped (Windows only)` になります。

プログラムは、実行したフォルダーに次の `workspace` フォルダーを作ります。右の列は、フォルダーの規則とファイルの中身です。

<!-- localized -->

```text
workspace/
├── project/                readwritePaths（ステップ 10 以外の作業ディレクトリ）
│   ├── secrets/            deniedPaths
│   │   └── token.txt       "secret token"
│   └── vault/              deniedPaths
│       ├── other.txt       "vault note"
│       └── inbox/          readwritePaths
├── docs/                   readonlyPaths
│   ├── guide.txt           "Read me first."
│   └── drafts/             readwritePaths
├── shared/                 readonlyPaths と readwritePaths
├── catalog/                許可なし（パート 3 で enumeratePaths）
│   └── item.txt            "catalog item"
├── tools/                  許可なし（パート 5 でツールのポリシー）
│   ├── hello.cmd           Windows 用："hello from a tool" と表示
│   └── hello.sh            Linux 用："hello from a tool" と表示
└── outside.txt             許可なし："outside note"
```

TypeScript でのポリシーは次のとおりです。`at(...)` は `workspace` の下のフルパスを作り、`project` は `at('project')` です。

```typescript
// The policy for parts 1 to 3. Every step runs in the project folder.
const filesystem = {
  readwritePaths: [project, at('docs', 'drafts'), at('shared'), at('project', 'vault', 'inbox')],
  readonlyPaths: [at('docs'), at('shared')],
  deniedPaths: [at('project', 'secrets'), at('project', 'vault')],
};

function request(command: string, changes: Partial<ContainerRequest> = {}): ContainerRequest {
  return { command, containment: { type: 'process' }, filesystem, workingDirectory: project, timeoutMs: 30_000, ...changes };
}
```

パートごとに、このリクエストの 1 か所を変えます。パート 2 は `workingDirectory` を外し、パート 3 は `enumeratePaths` を付けて ProcessContainer のバックエンドを選びます。パート 4 は環境変数を設定し、パート 5 はヘルパーが返したフォルダーを足します。SDK での名前は次のとおりです。

| 内容 | TypeScript（`@microsoft/mxc-sdk/v1`） | C#（`Microsoft.Mxc.Sdk.V1`） | Rust（`mxc_sdk::v1`） |
|---|---|---|---|
| 3 つの一覧 | `filesystem: { readwritePaths, readonlyPaths, deniedPaths }` | `new FilesystemPolicy { ReadwritePaths, ReadonlyPaths, DeniedPaths }` | `FilesystemPolicy { readwrite_paths, readonly_paths, denied_paths, ..Default::default() }` |
| 一覧だけを許す（Windows） | `containment: { type: 'processcontainer', config: { filesystem: { enumeratePaths } } }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L650-L676)） | `new Containment.ProcessContainer { Filesystem = new ProcessContainerFilesystemPolicy { EnumeratePaths } }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L1037-L1047)） | `Containment::ProcessContainer(config)`。`config.filesystem` は `enumerate_paths` を持つ `ProcessContainerFilesystem`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L1002-L1010)） |
| 環境変数 | `environment`、`inheritDefaultEnvironment`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L132-L150)） | `Environment`、`InheritDefaultEnvironment`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L158-L180)） | `environment`、`inherit_default_environment`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L123-L145)） |
| ツールのヘルパー | `policy.filesystem.getAvailableToolsPolicy(environment, options)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L69-L84)） | `Policy.Filesystem.GetAvailableToolsPolicy(environment)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L78-L86)） | `policy::filesystem::available_tools_policy(environment, options)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L75-L88)） |

Rust の `ProcessContainerConfig` と `ProcessContainerFilesystem` は、クレートの外から構造体リテラルで作れません。そのため、プログラムは `::default()` から始めてフィールドを設定します。

コマンドには、OS に最初から入っているものだけを使います。Windows では `cmd.exe` の組み込みコマンド（`type`、`echo`、`cd`、`for`、`set`）、Linux では `sh`、`cat`、`pwd`、`env` です。本ガイドで使った PC では、`where`、`git`、`node` のような別のプログラムは、既定の UI ポリシーのもとでは起動できず、終了コード `0xC0000142` で終わりました。理由は [L200-03](../L200-03-ui-policy/README.ja.md) で説明します。

### 2. プログラムを実行する

ラボのフォルダーでターミナルを開き、使う言語のプログラムを実行します。コマンドは PowerShell でも bash でも同じです。

TypeScript：

```bash
cd node
npm ci
node filesystem-policy.ts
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

L100-03 と同じく、`npm ci` は `@microsoft/mxc-sdk` 1.3.0 を入れます。最後にインストールスクリプトについての警告が出ることがありますが、そのままラボを進めて構いません（[L100-03](../L100-03-sdk-quickstart/README.ja.md#2-プログラムを実行する)）。

### 3. 出力を読む

Windows では次のようになります。

```text
MXC is supported on this host.

Part 1. Read-write, read-only and denied folders
1. Write notes.txt in the read-write folder: exit 0
   notes.txt exists: yes
2. Read secrets/token.txt in the denied subfolder: exit 1
   Access is denied.
3. Read docs/guide.txt in the read-only folder: exit 0
   Read me first.
4. Write docs/new.txt in the read-only folder: exit 1
   Access is denied.
   new.txt exists: no
5. Write docs/drafts/draft.txt, a read-write folder in the read-only one: exit 0
   draft.txt exists: yes
6. Write shared/shared.txt, a folder in both lists: exit 1
   Access is denied.
   shared.txt exists: no
7. Write vault/inbox/message.txt, a read-write folder in the denied one: exit 0
   message.txt exists: yes
8. Read vault/other.txt in the denied folder: exit 1
   Access is denied.
9. Read outside.txt, which no grant covers: exit 1
   Access is denied.

Part 2. The working directory
10. Print the working directory of a request that names none: exit 0
   .\workspace\project

Part 3. A folder that can be listed but not read
11. List catalog without enumeratePaths: exit 0
   (no output)
12. List catalog with enumeratePaths: exit 0
   item.txt
13. Read catalog/item.txt with enumeratePaths: exit 1
   Access is denied.

Part 4. The environment
14. Run with the default environment: exit 0
   variables: 43; LAB_GREETING: not set; LAB_HOST_ONLY: not set
15. Run with only LAB_GREETING: MXC error policy_validation
   The supplied `process.env` cannot launch a Windows process container because it is missing the required variable(s): SYSTEMROOT, LOCALAPPDATA.
16. Run with LAB_GREETING, SystemRoot and LOCALAPPDATA: exit 0
   variables: 8; LAB_GREETING: hello; LAB_HOST_ONLY: not set
   names: COMSPEC, LAB_GREETING, LOCALAPPDATA, PATHEXT, PROMPT, SystemRoot, TEMP, TMP
17. Run with LAB_GREETING added to the default environment: exit 0
   variables: 44; LAB_GREETING: hello; LAB_HOST_ONLY: not set

Part 5. Grants for the tools on PATH
18. Run tools/hello without a grant for it: exit 1
   Access is denied.
19. Run it with the tools policy for PATH=workspace/tools: exit 0
   read-only from the helper: .\workspace\tools
   hello from a tool
```

ラボをどこに置いても出力が変わらないように、プログラムはパスを、実行したフォルダーを `.` とした相対パスで表示します。ステップ 14 と 17 の変数の数は、ユーザープロファイルによって変わります。

<details>
<summary>Linux では</summary>

```text
MXC is supported on this host.

Part 1. Read-write, read-only and denied folders
1. Write notes.txt in the read-write folder: exit 0
   notes.txt exists: yes
2. Read secrets/token.txt in the denied subfolder: exit 1
   cat: secrets/token.txt: No such file or directory
3. Read docs/guide.txt in the read-only folder: exit 0
   Read me first.
4. Write docs/new.txt in the read-only folder: exit 2
   sh: 1: cannot create ../docs/new.txt: Read-only file system
   new.txt exists: no
5. Write docs/drafts/draft.txt, a read-write folder in the read-only one: exit 0
   draft.txt exists: yes
6. Write shared/shared.txt, a folder in both lists: exit 2
   sh: 1: cannot create ../shared/shared.txt: Read-only file system
   shared.txt exists: no
7. Write vault/inbox/message.txt, a read-write folder in the denied one: exit 0
   message.txt exists: yes
8. Read vault/other.txt in the denied folder: exit 1
   cat: vault/other.txt: No such file or directory
9. Read outside.txt, which no grant covers: exit 1
   cat: ../outside.txt: No such file or directory

Part 2. The working directory
10. Print the working directory of a request that names none: exit 0
   .

Part 3. A folder that can be listed but not read
11. List catalog without enumeratePaths: skipped (Windows only)
12. List catalog with enumeratePaths: skipped (Windows only)
13. Read catalog/item.txt with enumeratePaths: skipped (Windows only)

Part 4. The environment
14. Run with the default environment: exit 0
   variables: 4; LAB_GREETING: not set; LAB_HOST_ONLY: not set
   names: HOME, PATH, PWD, TERM
15. Run with only LAB_GREETING: exit 0
   variables: 2; LAB_GREETING: hello; LAB_HOST_ONLY: not set
   names: LAB_GREETING, PWD
16. Run with LAB_GREETING, SystemRoot and LOCALAPPDATA: skipped (Windows only)
17. Run with LAB_GREETING added to the default environment: exit 0
   variables: 5; LAB_GREETING: hello; LAB_HOST_ONLY: not set
   names: HOME, LAB_GREETING, PATH, PWD, TERM

Part 5. Grants for the tools on PATH
18. Run tools/hello without a grant for it: exit 2
   sh: 0: cannot open ../tools/hello.sh: No such file
19. Run it with the tools policy for PATH=workspace/tools: exit 0
   read-only from the helper: ./workspace/tools
   hello from a tool
```

</details>

同じホストでは、3 つの言語が同じ出力をします。以下でパートごとに説明します。

#### パート 1. 重なる許可

| ステップ | コマンドがすること | 結果を決めるもの | 結果 |
|---|---|---|---|
| 1 | `project/notes.txt` に書き込む | `project` は読み書き可能 | 許可 |
| 2 | `project/secrets/token.txt` を読む | `project/secrets` は、読み書き可能な `project` の中で拒否 | 拒否 |
| 3 | `docs/guide.txt` を読む | `docs` は読み取り専用 | 許可 |
| 4 | `docs/new.txt` に書き込む | `docs` は読み取り専用 | 拒否 |
| 5 | `docs/drafts/draft.txt` に書き込む | `docs/drafts` は、読み取り専用の `docs` の中で読み書き可能 | 許可 |
| 6 | `shared/shared.txt` に書き込む | `shared` は `readonlyPaths` と `readwritePaths` の両方にある | 拒否 |
| 7 | `project/vault/inbox/message.txt` に書き込む | `project/vault/inbox` は、拒否した `project/vault` の中で読み書き可能 | 許可 |
| 8 | `project/vault/other.txt` を読む | `project/vault` は、読み書き可能な `project` の中で拒否。`inbox` の許可で、ほかの部分が開くことはない | 拒否 |
| 9 | `outside.txt` を読む | どの許可にも含まれない | 拒否 |

この表は、どちらの OS でも次の 2 つの規則で説明できます。

- **より具体的なパスの規則が優先されます**（ステップ 2、5、7、8）。あるフォルダーの規則は、別の規則を持つ親フォルダーの中でも、そのフォルダーに適用されます。Windows については、拒否した親の中にある読み書き可能な子について、スキーマが「親を拒否しても、より具体的な子の許可は取り消されない」と書いています。拒否したフォルダーのほかの部分は、拒否されたままです。「その子の許可を持たない兄弟は、拒否した親がもっと広い読み書きの許可の下にあっても、拒否されたままになる」とされています（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L595-L605)）。Linux では、Bubblewrap が各エントリを実際のパスにマウントするので、「許可の中にある拒否や読み取り専用のパスは有効で、拒否したディレクトリの中の許可は見えたまま」になります（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L518-L522)）。
- **2 つの一覧に入っているフォルダーには、厳しいほうの規則が適用されます**（ステップ 6）。Linux では、Bubblewrap が同じものを指すエントリを最も厳しい意図に揃えます。厳しさの順は `denied` > `readonly` > `readwrite` です（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L609-L611)）。Windows について v1.3.0 の文書が書いているのは、`readwritePaths` と `deniedPaths` の組み合わせだけで、そのフォルダーは拒否されます（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L599)）。`readwritePaths` と `readonlyPaths` の組み合わせについては書かれていません。このラボでは読み取り専用が優先され、[アーキテクチャ 03](../../docs/ja/architecture/03-policy-model.md#パスが重なるとき) の `wxc-exec` での実行と同じ結果になりました。

L100-03 と同じく、メッセージは OS によって異なります。

- **Windows。** ProcessContainer がアクセスを拒否し、`cmd.exe` が `Access is denied.` と表示して、終了コード 1 で終わります。`deniedPaths` には、拒否するパスへの PSEC の対応が必要です。対応していないホストでは、MXC は `deniedPaths` を含むリクエストをすべて拒否します（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L575-L577)）。この対応はプローブの `baseContainerSupportsDenyPaths` でわかり（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L601-L629)）、本ガイドで使った PC では `true` でした。読み方は [L200-05](../L200-05-pre-run-checks/README.ja.md) で扱います。
- **Linux。** Bubblewrap は、アクセスを 1 つずつ確かめるのではなく、ファイルシステムの見え方を組み立てます（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L469-L474)）。拒否したフォルダーは空の読み取り専用の tmpfs で覆われるので、中のファイルは存在しないことになり（`No such file or directory`）、読み取り専用の許可は読み取り専用のマウントになります（`Read-only file system`。このあと `sh` は終了コード 2 で終わります）。`outside.txt` はそもそもマウントされません。拒否したフォルダーを覆うマウントは許可のあとに作られるので、拒否したフォルダーの中の許可は、それ自身のアクセス権を保ちます（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L486-L492)）。

書き込みのステップでは、そのあとホストにファイルがあるかどうかも表示します。拒否された書き込みはファイルを残さず、`secret token`、`vault note`、`outside note` も出力に現れません。

#### パート 2. 作業ディレクトリ

ステップ 10 は `workingDirectory` を外し、コマンドは開始したフォルダーを表示します。

- **Windows では `.\workspace\project`。** ProcessContainer は、`readwritePaths` のうち実在する最初のフォルダーでコマンドを開始します。なければ `readonlyPaths` の同様のフォルダー、それもなければシステムドライブのルートです（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L481)、[working_directory.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/working_directory.rs#L63-L74)）。ここでは、読み書き可能な最初のエントリである `project` です。
- **Linux では `.`、つまりプログラムを実行したフォルダー。** Bubblewrap はポリシーからフォルダーを選ばず、リクエストに作業ディレクトリがなければ、MXC は `--chdir` を渡しません（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L483)、[bwrap_command.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L680-L695)）。すると bwrap 0.9.0 は、呼び出し元のフォルダーがサンドボックスの中にあればそこで、なければ `$HOME` で、それもなければ `/` でコマンドを開始します（[bubblewrap.c](https://github.com/containers/bubblewrap/blob/v0.9.0/bubblewrap.c#L3277-L3297)）。この場合、MXC は `HOME` を設定しません（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L446-L449)）。

つまり Linux では、コマンドを開始するフォルダーは、プログラムをどこで実行したかで変わります。2026-12-23 に、許可を `node/workspace/project` の 1 つだけにして作業ディレクトリを指定しないリクエストで、`pwd` と `ls -A` を 3 つのフォルダーから実行しました。

| プログラムを実行したフォルダー | コマンドを開始したフォルダー |
|---|---|
| 許可したフォルダーを含む、ラボの `node` フォルダー | 同じフォルダー。ただし `ls -A` で見えたのは `workspace` だけでした。bwrap は許可したフォルダーの親を、空のフォルダーとして作ります |
| `/tmp` | `/tmp`。サンドボックス専用の空の `/tmp` です |
| サンドボックスの中にない `/mnt/c` | `/` |

コマンドが相対パスを使うなら、必ず `workingDirectory` を設定してください。なお Windows では、存在しないフォルダーを明示しても失敗しません。この PC では、コマンドは `C:\WINDOWS\System32` で始まりました（[アーキテクチャ 04](../../docs/ja/architecture/04-processcontainer.md#環境作業ディレクトリ出力)）。

#### パート 3. 一覧は見られるが中身は読めないフォルダー

このパートは Windows でだけ実行します。`catalog` には許可がありません。

- **ステップ 11** は `for` でこのフォルダーの一覧を取りますが、何も表示されません。アクセスできないので、ファイルが 1 つも見つからないからです。
- **ステップ 12** は `catalog` を `enumeratePaths` に入れます。これは、コマンドが「ファイルの中身を読まずに問い合わせたり列挙したりできる」パスを指定する、ProcessContainer の設定です（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L569-L573)）。今度は `item.txt` が表示されます。
- **ステップ 13** はもう一方を示します。`item.txt` を読むことは、やはり拒否されます。

この設定は ProcessContainer のバックエンドのものなので、これらのリクエストでは `process` インテントではなく、そのバックエンドを指定します。ほかのバックエンドはこの設定を拒否します（[validator.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/validator.rs#L164-L172)）。そのため、プログラムは Linux ではこのパートを飛ばします。PSEC 1.1 の対応が必要で、これはプローブの `baseContainerSupportsEnumeratePaths` でわかります（この PC では `true`）。また、`leastPrivilege` とは組み合わせられません（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L135)）。

プログラムは一覧を `dir` ではなく `for` で取ります。この PC では、`dir` は読み書き可能なフォルダーの中でも `Access is denied.` と表示し、`C:\` も読めるようにしたときだけ動きました。ドライブのルートへの許可は、そのルートだけに適用され、下のフォルダーには及びません（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L651-L658)）。

#### パート 4. 環境変数

| ステップ | リクエストで設定するもの | Windows | Linux |
|---|---|---|---|
| 14 | なし | この PC では 43 個。ユーザープロファイルの環境変数 | 4 個：`HOME`、`PATH`、`PWD`、`TERM` |
| 15 | `LAB_GREETING` だけの `environment` | 拒否：`MXC error policy_validation`。`SYSTEMROOT` と `LOCALAPPDATA` を名指しする | 2 個：`LAB_GREETING`、`PWD` |
| 16 | `LAB_GREETING`、`SystemRoot`、`LOCALAPPDATA` の `environment` | 8 個：その 3 つ、Windows が加える `TEMP` と `TMP`、`cmd.exe` が加える `COMSPEC`、`PATHEXT`、`PROMPT` | 実行しない |
| 17 | `LAB_GREETING` の `environment` と `inheritDefaultEnvironment` | 44 個：ステップ 14 と `LAB_GREETING` | 5 個：ステップ 14 と `LAB_GREETING` |

- **コマンドが、ホストのプログラムの環境変数を受け取ることはありません。** どのプログラムも、何かを実行する前に自分のプロセスに `LAB_HOST_ONLY` を設定しますが、どのステップにもこの変数は見えません。Windows では、既定の環境変数はホストのプログラムからではなく、`CreateEnvironmentBlock` でユーザープロファイルから作られます（[environment.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/environment.rs#L42-L55)）。ターミナルでだけ設定した変数は現れませんが、プロファイルに保存した変数は現れます。Linux では、Bubblewrap が `--clearenv` で始めます（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L427-L432)）。Windows の既定の環境変数には自分の変数が含まれるので、プログラムは、変数が少ないときだけ名前を表示します。
- **`environment` は既定の環境変数を置き換えます。** `inheritDefaultEnvironment` を設定すると、既定の環境変数に追加する形になります（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L506-L521)）。Windows では、MXC は渡された環境変数を、プロキシの変数を除いてそのまま使います（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L96-L110)）。その中には `SystemRoot` と `LOCALAPPDATA` が必要で、ないと MXC は何も開始せずにリクエストを拒否します（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L523-L529)、[launch_diagnostics.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/launch_diagnostics.rs#L33-L46)）。プログラムはメッセージの最初の文だけを表示します。残りの部分には直し方が書かれています。
- **ステップ 16 で、MXC より下の層が加える変数がわかります。** `COMSPEC`、`PATHEXT`、`PROMPT` は、ないときに `cmd.exe` が加えます。`TEMP` と `TMP` は Windows が加えます。2026-12-23 に同じ環境変数で `node.exe` を実行すると、見えたのは `LAB_GREETING`、`LOCALAPPDATA`、`SystemRoot`、`TEMP`、`TMP` でした。`TEMP` と `TMP` はコンテナー専用のフォルダーを指し、`LOCALAPPDATA` もそのフォルダーに変わっていました（[アーキテクチャ 04](../../docs/ja/architecture/04-processcontainer.md#専用の一時フォルダー)）。
- **Linux のステップ 15 には `PATH` がありません。** それでも `env` が動いたのは、MXC がコマンドを `/bin/sh` で実行し、Ubuntu の `sh` である dash が、`PATH` がないときに組み込みの検索パスを使うからです（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L456-L461)）。dash はその検索パスを子プロセスに渡しません。`PWD` は bwrap が常に設定し（[bubblewrap.c](https://github.com/containers/bubblewrap/blob/v0.9.0/bubblewrap.c#L3297)）、ステップ 14 と 17 の `HOME` は作業ディレクトリです（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L434-L449)）。

#### パート 5. PATH にあるツールへの許可

ステップ 18 は、どの許可にも含まれない `tools/hello` を実行し、失敗します。Windows では `Access is denied.` で、Linux ではフォルダーがサンドボックスの中にないので、`sh` がスクリプトを開けません。ステップ 19 は、`PATH` を `tools` フォルダーにした環境変数を渡して、ツールのヘルパーに許可を求めます。ヘルパーはそのフォルダーを読み取り専用の許可として返し、プログラムがそれをポリシーに足すと、ツールが動きます。

ヘルパーは次のように動きます（[filesystem.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/policy/filesystem.ts#L257-L322)）。

- `PATH` と、ツールや SDK を指すよく知られた変数を読みます。たとえば `JAVA_HOME`、`GOROOT`、`CARGO_HOME`、`DOTNET_ROOT`、`NODE_PATH`、`VIRTUAL_ENV` です（[filesystem.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/policy/filesystem.ts#L66-L111)）。引数を渡さなければ、自分のプログラムの環境変数を読みます。
- 存在しないフォルダーと、システムのフォルダーを外します。Windows では `%WINDIR%` の下すべて、Linux では `/bin`、`/sbin`、`/usr/bin`、`/usr/sbin`、`/boot`、`/proc`、`/sys`、`/dev` です（[filesystem.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/policy/filesystem.ts#L128-L142)）。
- TypeScript と Rust では、ProcessContainer 用のオプションを付けると、ACL がすでに `ALL APPLICATION PACKAGES` にアクセスを許しているフォルダーも外します。ProcessContainer は、そうしたフォルダーを許可なしで読めるからです（[filesystem.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/policy/filesystem.ts#L144-L171)、[policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/policy.rs#L332-L376)）。オプションは、TypeScript では `{ containerType: 'processcontainer' }`、Rust では `ToolsPolicyOptions` です（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L644-L656)）。C# のメソッドにはオプションがありません（[Filesystem.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/Policy/Filesystem.cs#L48-L95)）。
- Windows では、`PATH` に `pwsh.exe` があると、PSReadLine の履歴フォルダーを読み書き可能として加えます（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L71-L77)）。

ヘルパーは許可を返すだけです。コンテナーの中の `PATH` は変えません。Linux では、コマンドの `PATH` はパート 4 で見た既定のままなので、許可したフォルダーにあるツールでも、パスを書くか、`environment` で `PATH` を設定する必要があります。Windows では、`ALL APPLICATION PACKAGES` が読めるフォルダーにあるツールは、許可がなくても動くことがあります。そうしたフォルダーを集めた MXC のサンプルには、`C:\Program Files` が含まれています（[ベースライン](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/common-filesystem-baseline.json#L4-L6)、[filesystem.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L15-L27)）。

同じ形で許可を返すヘルパーがほかに 2 つあります。ホストの一時フォルダーを読み書き可能として返す `getTemporaryFilesPolicy` と、ユーザープロファイルにあるアプリケーションのフォルダーを読み取り専用として返す `getUserProfilePolicy` です（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L116-L133)）。この 3 つが自分の PC で何を返すかは、`npm ci` のあとで `node` フォルダーで次を実行すると確かめられます。

```bash
node -e "import('@microsoft/mxc-sdk/v1').then(({ policy: { filesystem: f } }) => console.log(f.getAvailableToolsPolicy(), f.getTemporaryFilesPolicy(), f.getUserProfilePolicy()))"
```

本ガイドで使った PC では、ツールのヘルパーは、Windows で読み取り専用のフォルダーを 31 個と読み書き可能なフォルダーを 1 個、WSL で読み取り専用のフォルダーを 52 個返しました。WSL では、`PATH` に `/mnt/c` の下の Windows のフォルダーも入っているためです。こうした一覧は、使う前に中身を確かめてください。コマンドは、一覧にあるすべてのフォルダーを読めるようになります。

### 4. ポリシーを変えてもう一度実行する

`shared` を `readonlyPaths` から外し、読み書き可能だけにします。TypeScript では次のようにします。

```typescript
  readonlyPaths: [at('docs')],
```

C# では `ReadonlyPaths = { At("docs") }`、Rust では `let mut readonly_paths = vec![self.at(&["docs"])];` と書きます。

もう一度プログラムを実行すると、Windows でも Linux でも、ステップ 6 が成功します。

```text
6. Write shared/shared.txt, a folder in both lists: exit 0
   shared.txt exists: yes
```

題名は「in both lists」のままですが、変えたのはポリシーだけです。先に進む前に、変更を元に戻してください。

## 期待する出力

| ステップ | Windows | Linux |
|---|---|---|
| 1 | 終了コード 0。`notes.txt exists: yes` | 同じ |
| 2 | 終了コード 1。`Access is denied.` | 終了コード 1。`cat: secrets/token.txt: No such file or directory` |
| 3 | 終了コード 0。`Read me first.` | 同じ |
| 4 | 終了コード 1。`Access is denied.`、`new.txt exists: no` | 終了コード 2。`sh: 1: cannot create ../docs/new.txt: Read-only file system`、`new.txt exists: no` |
| 5 | 終了コード 0。`draft.txt exists: yes` | 同じ |
| 6 | 終了コード 1。`Access is denied.`、`shared.txt exists: no` | 終了コード 2。`sh: 1: cannot create ../shared/shared.txt: Read-only file system`、`shared.txt exists: no` |
| 7 | 終了コード 0。`message.txt exists: yes` | 同じ |
| 8 | 終了コード 1。`Access is denied.` | 終了コード 1。`cat: vault/other.txt: No such file or directory` |
| 9 | 終了コード 1。`Access is denied.` | 終了コード 1。`cat: ../outside.txt: No such file or directory` |
| 10 | 終了コード 0。`.\workspace\project` | 終了コード 0。`.` |
| 11 | 終了コード 0。出力なし | 実行しない |
| 12 | 終了コード 0。`item.txt` | 実行しない |
| 13 | 終了コード 1。`Access is denied.` | 実行しない |
| 14 | 終了コード 0。プロファイルの環境変数 | 終了コード 0。`HOME`、`PATH`、`PWD`、`TERM` |
| 15 | `MXC error policy_validation` | 終了コード 0。`LAB_GREETING`、`PWD` |
| 16 | 終了コード 0。8 個の変数 | 実行しない |
| 17 | 終了コード 0。ステップ 14 と `LAB_GREETING` | 同じ |
| 18 | 終了コード 1。`Access is denied.` | 終了コード 2。`sh: 0: cannot open ../tools/hello.sh: No such file` |
| 19 | 終了コード 0。`hello from a tool` | 同じ |

## チェックポイント

- 許可：ステップ 1、3、5、7 が終了コード 0 で終わり、書き込んだファイルがホストにある。
- 正しい理由で拒否：ステップ 2、4、6、8、9 が失敗する。理由は、Windows では `Access is denied.`。Linux では、読み取りはファイルがサンドボックスの中にないため、書き込みはファイルシステムが読み取り専用のため。拒否された書き込みはファイルを残さず、拒否したファイルの中身も現れない。
- より具体的なパスの規則が優先され（ステップ 2、5、7、8）、2 つの一覧に入っているフォルダーには厳しいほうの規則が適用される（ステップ 6）。
- `workingDirectory` がないと、コマンドは Windows では `project` で、Linux ではプログラムのフォルダーで始まる（ステップ 10）。
- Windows：`catalog` の一覧は `enumeratePaths` があるときだけ見え、中のファイルは読めないまま（ステップ 11〜13）。
- `LAB_HOST_ONLY` は一度も現れない。Windows では、`SystemRoot` と `LOCALAPPDATA` のない環境変数は `policy_validation` で拒否される（ステップ 15）。既定の環境変数に追加すると、増える変数はちょうど 1 つ（ステップ 17）。
- ツールのヘルパーが返したフォルダーがあるときだけ、ツールが動く（ステップ 18、19）。
- 同じ結果：同じホストでは、TypeScript、C#、Rust が同じ出力をする。

### 自動で確かめる

[`verify.mjs`](verify.mjs) は、それぞれの言語のプログラムをビルドして実行し、すべてのパートを、拒否の理由も含めて確かめます。

```bash
node verify.mjs
```

| オプション | 内容 |
|---|---|
| `--lang node,dotnet,rust` | 実行する言語。既定では 3 つすべてです。ツールがない言語は、理由を表示して飛ばします |
| `--rust-exe <path>` | `cargo` でビルドする代わりに、ビルド済みの Rust のプログラムを実行します |
| `--keep` | プログラムが作った `workspace` フォルダーを残します |

本ガイドで使った PC での出力です。

```text
L200-01 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: the program runs, and MXC supports this host — exit 0, 19 steps
PASS  TypeScript: part 1: grants that overlap — allowed 1, 3, 5, 7; denied 2, 4, 6, 8, 9 (exit 1: Access is denied.); no file content leaked
PASS  TypeScript: part 2: the working directory of a request that names none — .\workspace\project
PASS  TypeScript: part 3: enumeratePaths lists a folder but does not let the command read it — without it, nothing listed; with it, item.txt listed, and reading it gives exit 1: Access is denied.
PASS  TypeScript: part 4: the environment — default 43 variables; only LAB_GREETING refused (policy_validation); explicit 8; added to the default 44; LAB_HOST_ONLY never seen
PASS  TypeScript: part 5: the tools policy grants the folder on PATH — without it, exit 1: Access is denied.; with it, exit 0: hello from a tool
PASS  C#: install or build the program — dotnet.exe
PASS  C#: the program runs, and MXC supports this host — exit 0, 19 steps
PASS  C#: part 1: grants that overlap — allowed 1, 3, 5, 7; denied 2, 4, 6, 8, 9 (exit 1: Access is denied.); no file content leaked
PASS  C#: part 2: the working directory of a request that names none — .\workspace\project
PASS  C#: part 3: enumeratePaths lists a folder but does not let the command read it — without it, nothing listed; with it, item.txt listed, and reading it gives exit 1: Access is denied.
PASS  C#: part 4: the environment — default 43 variables; only LAB_GREETING refused (policy_validation); explicit 8; added to the default 44; LAB_HOST_ONLY never seen
PASS  C#: part 5: the tools policy grants the folder on PATH — without it, exit 1: Access is denied.; with it, exit 0: hello from a tool
PASS  Rust: install or build the program — l200-01-filesystem-policy.exe
PASS  Rust: the program runs, and MXC supports this host — exit 0, 19 steps
PASS  Rust: part 1: grants that overlap — allowed 1, 3, 5, 7; denied 2, 4, 6, 8, 9 (exit 1: Access is denied.); no file content leaked
PASS  Rust: part 2: the working directory of a request that names none — .\workspace\project
PASS  Rust: part 3: enumeratePaths lists a folder but does not let the command read it — without it, nothing listed; with it, item.txt listed, and reading it gives exit 1: Access is denied.
PASS  Rust: part 4: the environment — default 43 variables; only LAB_GREETING refused (policy_validation); explicit 8; added to the default 44; LAB_HOST_ONLY never seen
PASS  Rust: part 5: the tools policy grants the folder on PATH — without it, exit 1: Access is denied.; with it, exit 0: hello from a tool
PASS  All programs print the same output — TypeScript, C#, Rust (line endings aside)

22 passed, 0 failed, 0 skipped
```

Linux では、パート 3 は言語ごとに `SKIP` と表示され、拒否の行には Linux のメッセージが表示されます。たとえば `denied 2, 8, 9 (exit 1: cat: secrets/token.txt: No such file or directory) and 4, 6 (exit 2: sh: 1: cannot create ../docs/new.txt: Read-only file system)` です。Windows では、L100-03 と同じく、メッセージが ASCII の文字だけで出力された場合にだけその文字列を比べます。

## 片付け

プログラムは `node`、`dotnet`、`rust` に `workspace` フォルダーを残します。検証スクリプトは、`--keep` を付けない限り、これを削除します。`workspace` フォルダーに加えて、インストールしたパッケージとビルドの出力も削除するには、ラボのフォルダーで次を実行します。

PowerShell：

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, node\node_modules, dotnet\workspace, dotnet\bin, dotnet\obj, rust\workspace, rust\target
```

bash：

```bash
rm -rf node/workspace node/node_modules dotnet/workspace dotnet/bin dotnet/obj rust/workspace rust/target
```

## 学んだこと

- より具体的なパスの規則が優先されます。拒否したフォルダーや読み取り専用のフォルダーの中の許可はそれ自身のアクセス権を保ち、許可の中の拒否したフォルダーは拒否されたままです。
- 2 つの一覧に入っているフォルダーには、厳しいほうの規則が適用されます。Linux では文書に書かれています。Windows での読み取り専用と読み書き可能の組み合わせは、このラボで確かめた結果です。
- 拒否の理由は OS によって異なります。Windows では `Access is denied.`、Linux ではファイルが存在しないか、ファイルシステムが読み取り専用です。
- `workingDirectory` がないと、Windows は最初に許可したフォルダーでコマンドを始め、Linux はプログラムを実行した場所によって決まるフォルダーで始めます。必ず設定してください。
- Windows では、`enumeratePaths` を使うと、ファイルを読ませずにフォルダーの一覧だけを見せられます。
- コマンドが、ホストのプログラムの環境変数を受け継ぐことはありません。`environment` は、`inheritDefaultEnvironment` も設定しない限り既定の環境変数を置き換え、Windows では `SystemRoot` と `LOCALAPPDATA` を含める必要があります。
- ツールのヘルパーは、`PATH` などの変数を読み取り専用の許可に変えます。コンテナーの中の `PATH` は設定せず、C# 版には ProcessContainer 用の絞り込みがありません。

## 次のラボ

- [L200-02](../L200-02-network-policy/README.ja.md)：ネットワークのポリシー。
- [L200-03](../L200-03-ui-policy/README.ja.md)：UI のポリシーと、プログラムによって `ui.disable: false` が必要になる理由。
- [L200-05](../L200-05-pre-run-checks/README.ja.md)：プローブを含む、コマンドを実行する前にできる確認。
- [L300-01](../L300-01-learning-mode/README.ja.md)：Learning Mode で、コマンドに必要な許可を見つける。

## 検証の記録

| 項目 | 内容 |
|---|---|
| 日付 | 2026-12-23 |
| Windows | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64。Node.js 24.24.0 と npm 11.21.3。.NET SDK 9.0.321。プログラムは .NET 8.0.34 で動作 |
| Windows の Rust | GitHub Actions でビルドし（`windows-latest`、イメージ `windows-2025-vs2026` のバージョン 20261213.340.1、Rust 1.100.1、`x86_64-pc-windows-msvc`）、上の PC で `verify.mjs --rust-exe` を使って実行した。その PC ではビルドしていない |
| Linux | WSL2 の Ubuntu 24.04.1、カーネル 6.18.64.2-microsoft-standard-WSL2、bwrap 0.9.0。Node.js 24.13.1 と npm 11.8.0、.NET SDK 10.0.107、Rust 1.100.1。OpenSSL のヘッダーは L100-03 と同じ方法で用意した |
| CI | 2026-12-26 のラボのワークフローの実行 51922660535。`ubuntu-24.04`（イメージ 20261129.29.1、カーネル 7.0.0-1020-azure、x64、Node.js 24.22.3、.NET SDK 11.0.100）と `ubuntu-24.04-arm`（イメージ 20261213.212.1、カーネル 7.0.0-1020-azure、AArch64、Node.js 24.24.0、.NET SDK 11.0.101）。どちらも bwrap 0.9.0、slirp4netns 1.2.1、curl 8.5.0、Rust 1.100.1 |
| SDK | `@microsoft/mxc-sdk` 1.3.0、`Microsoft.Mxc.Sdk` 1.3.0、`mxc-sdk` 1.3.0 |
| 検証スクリプト | Windows で 22 件すべて成功。Linux では、ラボのコピー（`npm ci`、`dotnet build`、`cargo build --locked`）で 19 件成功、3 件は実行しない（パート 3）。CI では、Ubuntu の各ランナーで 19 件成功、3 件は実行しない（パート 3） |
| 手順 4 | TypeScript で、Windows と Linux で手で実行し、上に示した出力になった。C# と Rust では実行していない |
| ポリシーを変えた確認 | Windows と Linux の TypeScript で、検証スクリプトを使って確かめた。`project/secrets` の拒否を外すとステップ 2 の確認が、`project/vault` の拒否を外すとステップ 8 の確認が、`shared` を読み書き可能だけにするとステップ 6 の確認が、`inheritDefaultEnvironment` を外すとステップ 17 の確認が、ツールのヘルパーが返したフォルダーを足さないとステップ 19 の確認が失敗した。Windows では `enumeratePaths` を空にするとステップ 12 の確認が、Linux ではステップ 10 に作業ディレクトリを付けるとステップ 10 の確認が失敗した |
| 負荷 | Windows と WSL2 で実行している間、PC のほかの処理のため、CPU の使用率は 95〜100% だった。この負荷で Linux で実行したとき、TypeScript のプログラムが最初のステップの前に止まったことが 1 回あった。Node.js の SDK は `bwrap --version` の実行を 5 秒で打ち切る（[platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L651)）。この確認がタイムアウトし、`getPlatformSupport` は、理由に `timed out after 5000ms` を含めて、`Neither LXC nor Bubblewrap is available on this system` と報告した。もう一度実行すると、すべての確認が成功した |
| そのほかの確認 | Windows のプローブは、`baseContainerSupportsDenyPaths` と `baseContainerSupportsEnumeratePaths` を `true` と報告した。Windows では、渡した環境変数に Windows が加える変数を `node.exe` で確かめ、`C:\` を読めないと `dir` が拒否されることを確かめた。Linux では、作業ディレクトリがないときの開始フォルダーを、パート 2 のとおり 3 つのフォルダーから確かめた。ツールのヘルパーの `containerType: 'processcontainer'` オプションを Windows の TypeScript で試し、読み取り専用の 31 個のフォルダーのうち 14 個が外れた。外れたフォルダーにはどれも ACL に `ALL APPLICATION PACKAGES` のエントリがあり、残ったフォルダーにはなかった |
| 検証していないこと | ARM64 の Windows、表示言語が英語でない Windows、拒否するパスや `enumeratePaths` に PSEC が対応していない Windows、ほかの Linux ディストリビューションと dash 以外のシェル、LXC、macOS、Rust の `ToolsPolicyOptions` を ProcessContainer 用にした場合 |
