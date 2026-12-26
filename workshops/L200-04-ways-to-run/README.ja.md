# L200-04 ワークロードの実行方法

[English](README.md) | 日本語

> **レベル：** L200 · **所要時間：** 約 45 分 · **実行環境：** Windows、Linux（ステップ 7 と 12 は Windows のみ） · **言語：** TypeScript、C#、Rust · **対象：** MXC v1.3.0

## 目的

SDK が MXC でコマンドを起動する方法と、それぞれの方法でプログラムが受け取るものを学びます。1 つのプログラムが、小さな Node.js のスクリプトを MXC の中で 12 のステップで実行します。ステップは 7 つのパートに分かれます。実行して終わるのを待つ、起動して動いている間にやり取りする、2 つの出力を 1 本のパイプで読む、端末を与える、プログラム自身のストリームを使わせる、タイムアウトや kill で止める、ASCII 以外の文字を出力させる、の 7 つです。同じプログラムを TypeScript、C#、Rust で動かすと SDK の違いが、Windows（ProcessContainer）と Linux（Bubblewrap）で動かすとバックエンドの違いが分かります。

## 対象者と観点

自分のプログラムから MXC の中でコマンドを起動する開発者が対象です。たとえば、ビルドの出力を届いた順に表示するツール、stdin を通してコマンドとやり取りするエージェント、ターミナルのアプリです。先に [L100-03](../L100-03-sdk-quickstart/README.ja.md) を終えてください。Windows でこのプログラムに必要な設定は、[L200-03](../L200-03-ui-policy/README.ja.md) で説明しています。

このラボは、結果を待つだけではないプログラムで出てくる疑問に答えます。`run` と `spawn` はどう使い分けるのか。コマンドが動いている間に、その stdin に書き込めるのか。stdout と stderr を、コマンドが書いた順に 1 つのストリームとして読めるのか。ProcessContainer で端末は使えるのか。コマンドがプログラム自身のストリームを使うと、どうなるのか。コマンドがタイムアウトしたとき、出力はどこまで残るのか。kill したコマンドは何を返すのか。`cmd.exe` が ASCII 以外の文字を `?` と出力するのはなぜで、どうすれば UTF-8 で出力させられるのか。

## 前提条件

- [L100-03](../L100-03-sdk-quickstart/README.ja.md#前提条件) と同じです。MXC が対応しているホストと、実行したい言語のツールが必要です。管理者権限は要りません。
- `PATH` 上の Node.js。C# と Rust のプログラムにも必要です。どのステップも、コンテナーの中で同じ Node.js のスクリプト [`workload/workload.cjs`](workload/workload.cjs) を実行します。C# と Rust のプログラムは `PATH` で最初に見つかる Node.js で、TypeScript のプログラムは自分を実行している Node.js で、このスクリプトを実行します。
- Linux では、`npm ci` が TypeScript のプログラムのために `node-pty` をソースからビルドします。`@microsoft/mxc-sdk` 1.3.0 は `node-pty` 1.1.0 に依存していて（[package.json](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/package.json#L69-L72)）、その npm パッケージには Windows と macOS 向けのビルド済みのバイナリしかありません。Linux では、インストールスクリプトが `node-gyp` でビルドします（[node-pty の package.json](https://github.com/microsoft/node-pty/blob/v1.1.0/package.json#L41)）。これには Python 3、`make`、C++ のコンパイラーが必要です（[node-pty の README](https://github.com/microsoft/node-pty/blob/v1.1.0/README.md?plain=1#L83-L91)）。Ubuntu では `sudo apt install build-essential python3` で入れます。C++ のコンパイラーがないと、`npm ci` は ``gyp ERR! stack Error: `make` failed with exit code: 2`` で止まります。SDK が `node-pty` を読み込むのは、Windows の ProcessContainer で端末を開くときだけなので（[container.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/container.ts#L463-L467)、[process-container-pty.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/bindings/process-container-pty.ts#L21-L29)）、Linux では `npm ci --ignore-scripts` でビルドを省くこともできます。本ガイドで使った PC の Linux では、その場合もプログラムは 12 のステップをすべて実行しました。

以降のコマンドは、ラボのフォルダー（`workshops/L200-04-ways-to-run`）からの相対パスを使います。

## 手順

### 1. プログラムを読む

3 つのプログラムは [`node/ways-to-run.ts`](node/ways-to-run.ts)、[`dotnet/Program.cs`](dotnet/Program.cs)、[`rust/src/main.rs`](rust/src/main.rs) です。どれも、MXC がホストに対応していることを確かめてから、12 のステップを実行します。各ステップは、番号、題名、状態を出力し、そのあとに受け取ったものを字下げして出力します。状態は `exit <code>`、`timed out`、MXC がリクエストを拒否したときの `MXC error <code>`、または `skipped (<reason>)` です。

各ステップは、ステップごとに選んだモードでワークロードを実行します。

| モード | ワークロードがすること |
|---|---|
| `streams` | stdout に `out 1`、stderr に `err 1` を書き、続けて `out 2` と `err 2` を書いて、終了コード 3 で終わる |
| `stdin` | stdin を最後まで読み、読んだバイト数と内容を出力する |
| `slow` | `first` を出力し、2 秒後に `second` を出力する |
| `terminal` | stdin と stdout が端末かどうかと、端末の大きさを出力し、大きさが変わるのを最大 5 秒待つ |
| `inherit` | stdout と stderr に 1 行ずつ書く |
| `ticks` | 何かに止められるまで、250 ミリ秒ごとに `tick 1`、`tick 2` と出力する |

ワークロードは各行を `fs.writeSync` で書くので、行はすぐにプロセスから出ていきます。そのため、プログラムは各行がいつ届いたかを見分けられます。

各ステップは、TypeScript では次のようなリクエストを、SDK の関数の 1 つに渡します。

```typescript
function request(command: string, changes: Partial<ContainerRequest> = {}): ContainerRequest {
  return {
    command,
    containment: { type: 'process' },
    filesystem: { readonlyPaths: [workloadFolder, path.dirname(process.execPath)] },
    workingDirectory: workloadFolder,
    // Node.js needs UI access on Windows (lab L200-03).
    ui: windows ? { disable: false } : undefined,
    timeoutMs: 30_000,
    ...changes,
  };
}
```

このリクエストが許可するのは、ワークロードのフォルダーと Node.js のフォルダーの読み取りだけです。Windows では `ui.disable: false` も設定します。[L200-03](../L200-03-ui-policy/README.ja.md) で見たとおり、既定の UI のポリシーでは Node.js が起動しないからです。コマンドは `"<node>" --preserve-symlinks-main workload.cjs <mode>` です。`--preserve-symlinks-main` がないと、Windows の Node.js はスクリプトの実際のパスを `C:\` からフォルダーを 1 つずつたどって調べ、コンテナーが読めない最初のフォルダーで `EPERM` になって止まります。

ステップが使う関数です。

| 内容 | TypeScript（`@microsoft/mxc-sdk/v1`） | C#（`Microsoft.Mxc.Sdk.V1`） | Rust（`mxc_sdk::v1`） |
|---|---|---|---|
| 実行して待つ（ステップ 1、2、9、12） | `run(request)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L189-L196)） | `MxcContainer.RunAsync(request)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L126-L138)） | `v1::run(request, options)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L233-L239)） |
| 起動する（ステップ 3、4、10、11） | `spawn(request)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L209-L218)） | `MxcContainer.SpawnAsync(request)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L152-L161)） | `v1::spawn(request, options)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L255-L263)） |
| ストリームを選ぶ（ステップ 5、8） | `spawnWithExtendedOptions(request, { stdio })`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L252-L262)） | `MxcContainer.SpawnWithExtendedOptions(request, new SpawnExtendedOptions { Stdio = ... })`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L175-L191)） | `v1::spawn_with_extended_options(request, options)`。`options.stdio` を設定する（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L295-L313)） |
| 端末（ステップ 6、7） | `spawnWithPty(request, { size })`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L243-L250)） | `MxcContainer.SpawnWithPty(request, new SpawnWithPtyOptions { Size = ... })`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L164-L172)） | `v1::spawn_with_pty(request, SpawnWithPtyOptions { size, ..Default::default() })`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L283-L292)） |
| 起動したプロセスのストリーム | `standardInput`、`standardOutput`、`standardError`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L459-L476)） | `StandardInput`、`StandardOutput`、`StandardError`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L698-L727)） | `take_stdin()`、`take_stdout()`、`take_stderr()`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L313-L342)） |
| 待つ、kill する | `wait()`（`{ exitCode, timedOut }` を返す）と `kill()`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L1053-L1062)） | `WaitAsync()`（`WaitResult { ExitCode, TimedOut }` を返す）と `Kill()`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L1582-L1592)） | `wait()`（`WaitResult::Exited(code)` か `WaitResult::TimedOut` を返す）と `kill()`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L925-L934)） |

各 SDK のリファレンスは、これらの関数の表から始まります（[Node](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L10-L46)、[.NET](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L10-L46)、[Rust](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L14-L48)）。[10 ライフサイクルと入出力](../../docs/ja/architecture/10-lifecycle-and-io.md#入出力) で、これらを比べています。

### 2. プログラムを実行する

ラボのフォルダーでターミナルを開き、使う言語のプログラムを実行します。コマンドは PowerShell でも bash でも同じです。

TypeScript：

```bash
cd node
npm ci
node ways-to-run.ts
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

Windows では、TypeScript のプログラムは次のように出力します。

```text
MXC is supported on this host.

Part 1. Run: wait for the end, then read everything
1. Run and capture the output: exit 3
   stdout: out 1
   stdout: out 2
   stderr: err 1
   stderr: err 2
2. Run a command that reads stdin: exit 0
   stdout: read 0 bytes

Part 2. Spawn: read and write while it runs
3. Spawn and read the output as it comes: exit 0
   stdout: first
   stdout: second
   "second" came 1 s or more after "first"
4. Spawn and write to stdin: exit 0
   wrote: hello from the host
   stdout: read 20 bytes: hello from the host

Part 3. One pipe for stdout and stderr
5. Spawn with one pipe for stdout and stderr: skipped (the TypeScript SDK has no such mode)

Part 4. A terminal
6. Run in a terminal (PTY): MXC error unsupported_containment
   the mxc engine does not yet support PTY spawning for the 'processcontainer' backend
7. Run in a terminal with ProcessContainer named: exit 0
   terminal: stdin is a terminal, stdout is a terminal, 100x30
   terminal: waiting for a resize
   terminal: resized to 120x40

Part 5. Share this program's streams
the workload writes this to stdout
the workload writes this to stderr
8. Share this program's streams (inherit): exit 0
   streams to read: none

Part 6. Timeouts and stopping
9. Run with a 10-second timeout: timed out
   stdout: tick 1 ... tick <n>
10. Spawn with a 10-second timeout: timed out
   stdout: tick 1 ... tick <n>
11. Spawn and kill it after tick 2: exit -1
   killed after: tick 2
   timed out: no

Part 7. Text that is not ASCII
12. Print text that is not ASCII from cmd.exe: exit 0
   sent: caf\u00E9 \u65E5\u672C\u8A9E
   as is: caf\uFFFD ???
   after chcp 65001 in an outer cmd.exe: caf\u00E9 \u65E5\u672C\u8A9E
```

C# と Rust のプログラムも、ステップ 5、6、7 を除いて同じ出力になります。この 3 つのステップは、Linux の出力と合わせて下に示します。パートごとに説明します。

**パート 1. run：終わるのを待ってから、すべてを読む。** `run` はコマンドが終わるまで待ち、stdout と stderr を 2 つのテキストとして、終了コードとタイムアウトしたかどうかと一緒に返します（[Node の型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L307-L320)）。終了コードはワークロードのもので、3 です。2 つの別々のテキストになるので、ストリームの間の順序は失われます。ワークロードは `out 1`、`err 1`、`out 2`、`err 2` の順に書きました。ステップ 2 では、コマンドが stdin を読むとすぐに EOF が返りました。stdin を読むコマンドが、来ない入力を待ち続けることはありません。結果だけが必要なときは `run` を使います。

**パート 2. spawn：動いている間に読み書きする。** `spawn` はコマンドが起動するとすぐに、そのストリームを持つプロセスのオブジェクトを返します。ステップ 3 では、`first` はすぐに届き、`second` は 2 秒後、ワークロードがそれを書いたときに届きました。ステップ 4 では、プログラムがコマンドの stdin に 1 行書いて閉じ、コマンドはその行を読んで答えました。stdin を閉じると、コマンドに EOF が届きます。TypeScript では `end()`、C# では `Dispose()`、Rust ではストリームを破棄（drop）します。API リファレンスが `spawn` で stdin に書き込めると説明しているのは、WSLc だけです（[Node](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L211-L213)、[.NET](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L143-L145)、[Rust](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L257-L259)）。このラボでは、ProcessContainer と Bubblewrap でも、3 つの SDK のすべてで stdin に書き込めました。

どのプログラムも、待つ前に出力のストリームを受け取り、読み始めています。待つと、誰も受け取っていないストリームが読み切られ、その出力は捨てられます。パイプがいっぱいになってコマンドが止まらないようにするためです（[Node SDK の README](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/README.md?plain=1#L105-L107)、[sandbox.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/sandbox.rs#L405-L407)）。先に待つとどうなるかは、手順 4 で試します。

MXC 自身のストリーミングのサンプル [run-with-io-stdio-streaming](https://github.com/microsoft/mxc/tree/v1.3.0/samples/run-with-io-stdio-streaming) は、Windows では UI のポリシーなしで `powershell.exe` を実行します。本ガイドで使った PC では、その Windows のコマンドはすぐに終了コード -1073741502（0xC0000142）で終わり、何も出力しませんでした。UI へのアクセスが必要なプログラムについて、L200-03 で見たのと同じ失敗です。Linux のコマンドは動きました。

**パート 3. stdout と stderr を 1 本のパイプで。** Windows では、C# と Rust のプログラムは次のように出力します。

```text
5. Spawn with one pipe for stdout and stderr: exit 3
   stdout: out 1
   stdout: err 1
   stdout: out 2
   stdout: err 2
   stderr stream: none
```

C# の `SpawnStdio.MergedPipes` と Rust の `SpawnStdio::MergedPipes` は、stdout と stderr を 1 本のパイプにつなぎます。それを stdout として読み、stderr のストリームはありません。行は、ワークロードが書いた順に届きました。順序が保たれるのはパイプへの書き込みについてで、コマンドの中のバッファリングは MXC には元に戻せません（[.NET API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L36-L39)）。このモードに対応しているのは ProcessContainer だけです。Linux では、MXC はコマンドを起動する前にこれを拒否しました（[dispatch.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/dispatch.rs#L173-L187)）。

```text
5. Spawn with one pipe for stdout and stderr: MXC error unsupported_containment
   the mxc engine does not support merged-stdio spawning for the 'bubblewrap' backend
```

TypeScript の SDK には、このモードがありません。`SpawnStdio` は `'pipes'` か `'inherit'` だけなので（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L854-L864)）、TypeScript のプログラムはステップ 5 を飛ばします。

**パート 4. 端末。** `spawnWithPty` は、コマンドを疑似端末（PTY）につなぎます。コマンドからは、stdin と stdout が、プログラムが選んだ大きさの端末に見えます。プログラムは、エスケープシーケンスを含めて端末の表示を読み、端末の大きさを変えられます。各プログラムは、エスケープシーケンスと、端末が描き直した行を取り除いてから、表示された内容を出力します。Linux では、3 つのプログラムとも次のように出力します。

```text
6. Run in a terminal (PTY): exit 0
   terminal: stdin is a terminal, stdout is a terminal, 100x30
   terminal: waiting for a resize
   terminal: resized to 120x40
7. Run in a terminal with ProcessContainer named: skipped (Windows only)
```

ワークロードには 100x30 の端末が見え、プログラムがそれを 120x40 にすると、ワークロードはそれに気づきました。Windows での結果は、SDK と、リクエストでのバックエンドの指定のしかたによって変わります。

- 既定のバックエンドを求める `containment: { type: 'process' }` では、3 つの SDK とも、ステップ 6 を `unsupported_containment` で拒否しました。MXC のエンジンが端末を開くのは、IsolationSession、Bubblewrap、LXC、Seatbelt だけです（[dispatch.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/dispatch.rs#L133-L146)、[Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L21-L22)）。
- TypeScript の SDK には、もう 1 つの方法があります。リクエストで `{ type: 'processcontainer' }` を指定すると、`node-pty` が作る疑似コンソールの中で `wxc-exec` を実行します（[container.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/container.ts#L463-L467)、[process-container-pty.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/bindings/process-container-pty.ts#L154-L155)）。ステップ 7 は、これが大きさの変更も含めて動くことを示しています。C# と Rust の SDK にはこの方法がなく、ステップ 7 も拒否しました。

```text
6. Run in a terminal (PTY): MXC error unsupported_containment
   the mxc engine does not yet support PTY spawning for the 'processcontainer' backend
7. Run in a terminal with ProcessContainer named: MXC error unsupported_containment
   the mxc engine does not yet support PTY spawning for the 'processcontainer' backend
```

ステップ 7 について、3 つ補足します。

- Windows では、ワークロードは `mode con` でコンソールの大きさを調べます。本ガイドで使った PC では、MXC があってもなくても、Node.js は疑似コンソールの大きさが変わったことに気づきませんでしたが、`mode con` は新しい大きさを示しました。
- ステップ 7 の後、TypeScript のプログラムは `process.exit()` で自分を終わらせます。コマンドが終わった後も `node-pty` がハンドルを開いたままにしていて、それが Node.js を動かし続けるからです。この呼び出しがないと、プログラムは 12 のステップをすべて出力した 90 秒後もまだ動いていました。SDK の後片付けはストリームを閉じますが、端末は閉じません（[process-container-pty.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/bindings/process-container-pty.ts#L121-L140)）。
- この方法では、`wxc-exec` のタイムアウトでコマンドが終わっても、`wait()` は `timedOut: false` を報告します（[Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L38-L40)）。このラボでは試していません。

**パート 5. プログラムのストリームを共有する。** `stdio: 'inherit'`（C# では `SpawnStdio.Inherit`、Rust では `SpawnStdio::Inherit`）では、コマンドはプログラム自身の stdin、stdout、stderr を使い、プロセスのオブジェクトには読むストリームがありません（`streams to read: none`）。ワークロードの 2 行はプログラムの stdout と stderr に直接出るので、ステップ 8 の行より前に表示されます。ステップ 8 の行は、コマンドが終わった後にプログラムが出力するからです。どのプログラムも、行が順番どおりに表示されるように、コマンドを起動する前に、それまでに出力したものをすべて書き出しています。このモードに対応しているのは、ProcessContainer、Bubblewrap、Seatbelt です（[Node API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L27-L31)）。

**パート 6. タイムアウトと停止。** `timeoutMs: 10_000` では、MXC は約 10 秒後にコマンドを止めました。本ガイドで使った PC では、ほかの処理で CPU が 100% に張り付いた状態で、呼び出しは 10.4〜11.6 秒後に戻りました。`run` は、それまでにコマンドが書いたものを返し、タイムアウトを報告しました（ステップ 9）。`spawn` では、`wait` がタイムアウトを報告し、プログラムが読んだ行は残りました（ステップ 10）。届く tick の数はタイミングによって変わるので、プログラムは最後の 1 つを `<n>` と出力します。タイムアウトを 10 秒にしたのは、PC がとても忙しくても tick が 2 つ以上届くようにするためです。ワークロードの起動には時間がかかります。CPU が 100% の状態では、`spawn` から戻るまでに 0.4〜4.1 秒かかり、最初の tick は、たいていその 0.9〜2.4 秒後に届きましたが、もっと遅れることもありました。この負荷では、タイムアウトが 1 秒のときは、TypeScript のプログラムに `tick 1` しか届きませんでした。ステップ 10 に tick が 1 つも届かなかったことも、3 秒のときに Rust のプログラムで 1 回、5 秒のときに TypeScript のプログラムで 1 回ありました。ステップ 11 では、プログラムは `tick 2` が届いたときにコマンドを kill し、`wait` はタイムアウトではなく、終了コード -1 を報告しました。Rust では、タイムアウトは終了コードを持たない `WaitResult::TimedOut` で、kill は `WaitResult::Exited(-1)` です（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L925-L934)）。その後、動き続けているワークロードのプロセスはありませんでした。検証スクリプトがこれを確かめます。ワークロードが、プログラムより長く動き続けることもありません。TypeScript のプログラムが 60 秒のタイムアウトで起動し、終わるのを待たなかったワークロードは、Windows ではプログラムが終わった 3 秒後にはなくなっていました。Linux では、プログラムが終わった時点で動いていませんでした。ProcessContainer は、起動するワークロードをすべてジョブオブジェクトに入れ、入れられなければ実行しません（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L1147-L1160)）。ジョブは、閉じられたときに中のプロセスを終わらせ、遅くともプログラムが終わったときに閉じられます（[job_object.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/job_object.rs#L9-L11)）。Bubblewrap は `--die-with-parent` を付けて実行されます（[bwrap_command.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L848-L854)）。

**パート 7. ASCII 以外の文字。** このパートは Windows だけで実行します。SDK は出力を UTF-8 としてデコードし、UTF-8 として正しくないバイトを U+FFFD に置き換えます（[mxc_ffi](https://github.com/microsoft/mxc/blob/v1.3.0/src/ffi/mxc_ffi/src/lib.rs#L341-L351)）。Rust のプログラムも、受け取ったバイトに同じことをします。一方、`cmd.exe` はコンソールのコードページで書きます。本ガイドで使った PC では、コンテナーの中のコードページは 437 でした。そのため、`café 日本語` は `caf\uFFFD ???` として返ってきました。コードページ 437 には `é` がありますが、そのバイトは UTF-8 として正しくありません。日本語の文字はコードページ 437 にないので、`cmd.exe` はそれらを `?` と書きました。プログラムは、どのコンソールでも同じに見えるように、ASCII 以外の文字を `\uXXXX` と表示します。

`chcp 65001` はコンソールを UTF-8 に切り替えますが、同じコマンドラインの `chcp 65001 >nul & echo café 日本語` は、この PC ではやはりコードページ 437 で書かれました。`chcp` の後に起動した 2 つ目の `cmd.exe` は、UTF-8 で書きます。

```text
cmd.exe /d /c "chcp 65001 >nul & cmd.exe /d /c echo café 日本語"
```

外側の `cmd.exe` は、リダイレクトのエラーなど自分のメッセージを、元のコードページのまま書きます。コードページは Windows の言語の設定によって変わるので、`as is` の行は、お使いの PC では違うことがあります。

### 4. プログラムを変えてもう一度実行する

ステップ 3 の 2 行を入れ替えて、プログラムがストリームを受け取る前に待つようにします。TypeScript では次のようにします。

```typescript
    const result = await slow.wait();
    const reading = Promise.all([collect(slow.standardOutput, 'stdout', lines), collect(slow.standardError, 'stderr', lines)]);
```

C# では、`var result = await slow.WaitAsync();` を `var reading = ...` の前に置きます。Rust では、`let outcome = slow.wait()?;` を `let readers = ...` の前に置きます。

プログラムをもう一度実行します。SDK によって反応が違います。

- **TypeScript** はステップ 3 で止まり、`standard output is unavailable because wait() began draining it; access the stream before awaiting process completion` を出して、終了コード 1 で終わります（[container-process.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/container-process.ts#L153-L183)）。
- **C#** はステップ 3 で止まり、`this standard stream is being drained internally by a wait; take StandardOutput/StandardError before calling Wait/WaitAsync` を出して、終了コード 1 で終わります（[MxcProcess.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/MxcProcess.cs#L380-L410)）。
- **Rust** はエラーを報告しません。ステップ 3 は `exit 0` と `(no output)` を示します。`wait()` がストリームを受け取ってコマンドの出力を捨てたので、`take_stdout()` は `None` を返しました（[ProcessContainer](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L2000-L2009)、[Bubblewrap](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_runner.rs#L1289-L1300)）。Rust の API リファレンスにはこのことが書かれておらず、`wait` のドキュメントコメントに書かれています（[sandbox.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/sandbox.rs#L405-L407)）。

決まりはどの SDK でも同じですが、破ったときに知らせてくれるのは TypeScript と .NET の SDK だけです。先に進む前に、変更を元に戻してください。

## 期待する出力

| ステップ | Windows | Linux |
|---|---|---|
| 1 | 終了コード 3。stdout に `out 1` と `out 2`、stderr に `err 1` と `err 2` | 同じ |
| 2 | 終了コード 0。`read 0 bytes` | 同じ |
| 3 | 終了コード 0。`first` と、その 1 秒以上後に `second` | 同じ |
| 4 | 終了コード 0。`read 20 bytes: hello from the host` | 同じ |
| 5 | C# と Rust：終了コード 3。1 本のパイプに `out 1`、`err 1`、`out 2`、`err 2` が届き、stderr のストリームはない。TypeScript：飛ばす | C# と Rust：`MXC error unsupported_containment`。TypeScript：飛ばす |
| 6 | `MXC error unsupported_containment` | 終了コード 0。100x30 の端末が 120x40 に変わる |
| 7 | TypeScript：終了コード 0。100x30 の端末が 120x40 に変わる。C# と Rust：`MXC error unsupported_containment` | 飛ばす（Windows のみ） |
| 8 | 終了コード 0。ワークロードの行がプログラム自身の stdout と stderr に出て、読むストリームはない | 同じ |
| 9 | タイムアウト。タイムアウトまでに書かれた tick | 同じ |
| 10 | タイムアウト。タイムアウトまでに読んだ tick | 同じ |
| 11 | 終了コード -1 で、タイムアウトではない | 同じ |
| 12 | 終了コード 0。そのままでは `caf\uFFFD ???`、`chcp 65001` の後は送ったとおりの文字 | 飛ばす（Windows のみ） |

## チェックポイント

- 動く：`run` は両方のストリームと終了コードを返し、`spawn` は書かれた行を 1 行ずつ届け、stdin で入力を受け取る（ステップ 1〜4）。どちらのバックエンドでも、3 つの SDK のすべてで動く。
- 正しい理由で拒否される：バックエンドが対応していない実行方法は、コマンドが起動する前に、`unsupported_containment` と、バックエンドの名前を含むメッセージで拒否される。Bubblewrap での 1 本のパイプ（ステップ 5）と、MXC のエンジンを通した ProcessContainer での端末（ステップ 6 と 7）がこれに当たる。
- 正しい理由で終わる：タイムアウトはコマンドを終わらせ、タイムアウトを報告し、それまでの出力を残す（ステップ 9 と 10）。kill はタイムアウトではなく、終了コード -1 になる（ステップ 11）。動き続けるワークロードは残らない。
- 同じ：同じホストでは、3 つの言語の出力は、ステップ 5 と 7 を除いて同じになる。

### 自動で確かめる

[`verify.mjs`](verify.mjs) は、各言語のプログラムをビルドして実行し、すべてのパートを確かめます。それぞれの拒否の理由と、動き続けるワークロードのプロセスが残らないことも確かめます。

```bash
node verify.mjs
```

| オプション | 内容 |
|---|---|
| `--lang node,dotnet,rust` | 実行する言語。既定は 3 つすべてです。ツールがない言語は、理由を示して飛ばします |
| `--rust-exe <path>` | `cargo` でビルドする代わりに、ビルド済みの Rust のプログラムを実行します |

C# と Rust のプログラムは、スクリプトを実行している Node.js のフォルダーを `PATH` の先頭に置いて実行されます。そのため、3 つの言語とも同じ Node.js でワークロードを実行します。動き続けているワークロードを見つけるため、スクリプトは、各プログラムの前と後に、コマンドラインに `workload.cjs` を含むプロセスを一覧にします。ステップ 9 か 10 に届いた tick が 2 つ未満なら、スクリプトは、ワークロードの起動が遅かったのかもしれないと表示します。PC がとても忙しいときは、ラボをもう一度実行してください。

本ガイドで使った PC での出力です。

```text
L200-04 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: the program runs, and MXC supports this host — exit 0, 12 steps
PASS  TypeScript: part 1: run waits for the end and returns all the output — exit 3 with both streams; a command that reads stdin gets end-of-file
PASS  TypeScript: part 2: spawn streams the output and takes input while the command runs — each line arrived when it was written; the command read what the program wrote
PASS  TypeScript: part 3: one pipe for stdout and stderr — skipped: the TypeScript SDK has no such mode
PASS  TypeScript: part 4: a terminal — the default containment is refused; with ProcessContainer named, the workload sees a terminal and its resize
PASS  TypeScript: part 5: the workload writes to this program's own streams — its stdout line came before step 8, and its stderr line went to stderr
PASS  TypeScript: part 6: timeouts end the command, and so does kill — run and spawn timed out and kept the output so far; kill gave exit -1
PASS  TypeScript: part 7: cmd.exe writes UTF-8 after chcp 65001 — as is: caf\uFFFD ???; after chcp 65001: as sent
PASS  TypeScript: no workload is left running — none
PASS  C#: install or build the program — dotnet.exe
PASS  C#: the program runs, and MXC supports this host — exit 0, 12 steps
PASS  C#: part 1: run waits for the end and returns all the output — exit 3 with both streams; a command that reads stdin gets end-of-file
PASS  C#: part 2: spawn streams the output and takes input while the command runs — each line arrived when it was written; the command read what the program wrote
PASS  C#: part 3: one pipe for stdout and stderr — both streams on stdout, in the order written
PASS  C#: part 4: a terminal — refused, with the default containment and with ProcessContainer named
PASS  C#: part 5: the workload writes to this program's own streams — its stdout line came before step 8, and its stderr line went to stderr
PASS  C#: part 6: timeouts end the command, and so does kill — run and spawn timed out and kept the output so far; kill gave exit -1
PASS  C#: part 7: cmd.exe writes UTF-8 after chcp 65001 — as is: caf\uFFFD ???; after chcp 65001: as sent
PASS  C#: no workload is left running — none
PASS  Rust: install or build the program — l200-04-ways-to-run.exe
PASS  Rust: the program runs, and MXC supports this host — exit 0, 12 steps
PASS  Rust: part 1: run waits for the end and returns all the output — exit 3 with both streams; a command that reads stdin gets end-of-file
PASS  Rust: part 2: spawn streams the output and takes input while the command runs — each line arrived when it was written; the command read what the program wrote
PASS  Rust: part 3: one pipe for stdout and stderr — both streams on stdout, in the order written
PASS  Rust: part 4: a terminal — refused, with the default containment and with ProcessContainer named
PASS  Rust: part 5: the workload writes to this program's own streams — its stdout line came before step 8, and its stderr line went to stderr
PASS  Rust: part 6: timeouts end the command, and so does kill — run and spawn timed out and kept the output so far; kill gave exit -1
PASS  Rust: part 7: cmd.exe writes UTF-8 after chcp 65001 — as is: caf\uFFFD ???; after chcp 65001: as sent
PASS  Rust: no workload is left running — none
PASS  All programs print the same output, apart from steps 5 and 7 — TypeScript, C#, Rust (line endings aside)
31 passed, 0 failed, 0 skipped
```

Linux では、パート 3 は `unsupported_containment` を、パート 4 はステップ 6 の端末を期待し、パート 7 は飛ばします。

## 片付け

プログラムはファイルを残しません。入れたパッケージとビルドの出力を削除するには、ラボのフォルダーで次を実行します。

PowerShell：

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\node_modules, dotnet\bin, dotnet\obj, rust\target
```

bash：

```bash
rm -rf node/node_modules dotnet/bin dotnet/obj rust/target
```

## 学んだこと

- `run` はコマンドが終わった後にすべてを返し、コマンドの stdin には EOF を与えます。`spawn` はコマンドが動いている間にストリームを渡し、ProcessContainer と Bubblewrap では stdin に書き込めました。
- 出力のストリームは、待つ前に受け取ります。後で受け取ると、TypeScript と .NET の SDK は例外を投げ、Rust はエラーなしで出力を渡しません。
- 2 つの出力を 1 本のパイプで受け取れるのは、ProcessContainer での C# と Rust だけで、書き込みの順序が保たれます。
- 端末は、Bubblewrap では 3 つの SDK のすべてで使えます。Windows の ProcessContainer で端末を開けるのは TypeScript の SDK だけで、`wxc-exec` と `node-pty` を使い、リクエストが `processcontainer` を指定したときに限られます。
- ストリームを継承すると、コマンドはプログラム自身の stdout と stderr に書き、読むものはありません。
- タイムアウトはそれまでの出力を残し、終了コードではなくタイムアウトとして報告されます。kill は終了コード -1 になります。
- `cmd.exe` はコンソールのコードページで書き、SDK は UTF-8 としてデコードします。UTF-8 を得るには、`chcp 65001` の後に 2 つ目の `cmd.exe` でコマンドを実行します。

## 次のラボ

- [L200-05](../L200-05-pre-run-checks/README.ja.md)：コマンドを実行する前にできる確認。ホストが対応しているバックエンドなど。
- [L300-02](../L300-02-isolation-session/README.ja.md) と [L300-03](../L300-03-wslc/README.ja.md)：状態を保つコンテナーで、同じ実行方法を使って複数のコマンドを実行する。
- [L400-02](../L400-02-mcp-server-sandbox/README.ja.md)：ローカルの MCP サーバーをサンドボックスの中で実行し、`spawn` を使って stdin と stdout でやり取りする。

## 検証の記録

| 項目 | 内容 |
|---|---|
| 日付 | 2026-12-23 |
| Windows | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64。Node.js 24.24.0。.NET SDK 9.0.321（プログラムは .NET 8.0.34 で動作） |
| Windows の Rust | GitHub Actions でビルドし（`windows-latest`、イメージ `windows-2025-vs2026` のバージョン 20261213.340.1、Rust 1.100.1、`x86_64-pc-windows-msvc`）、上の PC で `verify.mjs --rust-exe` を使って実行した。その PC ではビルドしていない |
| Linux | WSL2 の Ubuntu 24.04.1、カーネル 6.18.64.2-microsoft-standard-WSL2、bwrap 0.9.0。Node.js 24.13.1 と npm 11.8.0、.NET SDK 10.0.107、Rust 1.100.1。`npm ci` は g++ 13.3.0、GNU Make 4.3、Python 3.12.3 で `node-pty` をビルドした |
| CI | 2026-12-26 のラボのワークフローの実行 51922660561。`ubuntu-24.04`（イメージ 20261129.29.1、カーネル 7.0.0-1018-aws、x64、Node.js 24.22.3、.NET SDK 11.0.100）と `ubuntu-24.04-arm`（イメージ 20261213.212.1、カーネル 7.0.0-1020-azure、AArch64、Node.js 24.24.0、.NET SDK 11.0.101）。どちらも bwrap 0.9.0、slirp4netns 1.2.1、curl 8.5.0、Rust 1.100.1 |
| SDK | `@microsoft/mxc-sdk` 1.3.0、`Microsoft.Mxc.Sdk` 1.3.0、`mxc-sdk` 1.3.0 |
| 検証スクリプト | Windows：31 件成功。Linux：31 件成功。CI：Ubuntu の各ランナーで 31 件成功 |
| プログラムを変えた確認 | 検証スクリプトを TypeScript で使って確かめた。Windows と Linux の両方で、ステップ 4 で stdin に書き込んで閉じない（パート 2 が失敗）、ステップ 11 でコマンドを kill しない（パート 6）、ステップ 8 でストリームを共有せずにパイプを求める（パート 5）。Windows では、ステップ 7 で ProcessContainer を指定しない（パート 4）。Linux では、ステップ 10 のタイムアウトを 100 ミリ秒にする（パート 6。起動の遅いワークロードについてのメッセージが出た）。どの変更も、それを見つけるための確認で検出された。MXC の外で、コマンドラインに `workload.cjs` を含むプロセスを動かしたままにすると、Linux では最後の確認で検出された。Windows では、そのプロセスはプログラムと一緒に終わっていたので、見つけるものがなかった。その原因は調べていない。プログラムが終わった後も動き続けるワークロードは、パート 6 のとおり作れなかった |
| 負荷 | Windows で検証スクリプトを実行している間、PC のほかの処理のため、CPU の使用率は 95〜100% だった。ステップ 9 と 10 はタイミングに左右される。この負荷では、ステップ 10 が、タイムアウトが 1 秒のときに失敗し（TypeScript。`tick 1` だけ）、3 秒と 5 秒のときにも 1 回ずつ失敗した（Rust と TypeScript。tick なし）。10 秒では、すべての確認が成功した |
| 手順 4 | TypeScript と C# は Windows で、Rust は Windows（GitHub Actions でビルド）と Linux で実行した。出力は上のとおり |
| そのほかの確認 | `npm ci --ignore-scripts`：Windows では、ステップ 7 は npm パッケージに含まれるビルド済みの `node-pty` を使った。Linux では、プログラムは 12 のステップをすべて実行した。Linux で C++ のコンパイラーがない状態（`CXX=false` で再現）では、`npm ci` は `node-pty` で失敗した。最後の `process.exit()` がないと、Windows の TypeScript のプログラムは、ステップ 12 を出力した 90 秒後もまだ動いていた。MXC のサンプル `run-with-io-stdio-streaming` を TypeScript の SDK で実行した結果は、パート 2 のとおり |
| 検証していないこと | ProcessContainer で TypeScript の SDK が開いた端末の、タイムアウトしたときの `wait().timedOut`。ビルドツールのない Linux（`CXX=false` での再現だけ）。表示言語が英語でない Windows（ステップ 12 の `as is` の行）。LXC、IsolationSession、WSLc、macOS での端末と継承したストリーム。ARM64 の Windows と、26300 以外のビルドの Windows |
