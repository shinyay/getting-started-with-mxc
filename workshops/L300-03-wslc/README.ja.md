# L300-03 WSLc で Linux のツールチェーンを使う

[English](README.md) | 日本語

> **レベル：** L300 · **所要時間：** 約 45 分 · **実行環境：** WSL 3.0.5 以降の Windows（Linux では、プログラムはホストを確かめて止まるだけ） · **言語：** TypeScript、C#、Rust · **対象：** MXC v1.3.0

## 目的

Windows のプログラムから、WSLc のコンテナーで Linux のツールを実行します。1 つのプログラムが、3 種類のコンテナーを動かします。1 つ目は、ネットワークを持たず、Windows のフォルダーを読み書きするワンショットのコンテナーです。2 つ目は、サーバーを動かすワンショットのコンテナーで、Windows からはポートマッピングを通してそのサーバーに接続します。3 つ目は、複数のコマンドにわたって状態を保つコンテナーで、MXC の組み込みプロキシの後ろで動きます。このプロキシは、ポリシーが許可した通信だけを外に出します。コンテナーが使えるイメージはどれか、プロキシが何を通し、残りをどう拒否するか、コマンドを実行するのは誰か、停止しても何が残るか、WSLc が何を動かし続け、ディスクに何を残すかを確かめます。

```mermaid
flowchart LR
    subgraph win["Windows"]
        prog["あなたのプログラム<br/>（MXC SDK を使う）"]
        daemon["wxc-wslc-daemon.exe"]
        host["プログラムのサーバー<br/>（127.0.0.1）"]
    end
    subgraph vm["WSL の VM"]
        one["パート 1：alpine、ネットワークなし、<br/>ワークスペースのフォルダーをマウント"]
        srv["パート 2：alpine、<br/>ポート 8080 の nc"]
        curl["パート 3：curlimages/curl、<br/>複数のコマンドで使い続ける"]
        proxy["組み込みプロキシ"]
    end
    prog -- "run" --> one
    prog -- "ポートマッピングを通して<br/>GET 127.0.0.1:port" --> srv
    prog -- "provision、start、run、<br/>stop、deprovision" --> daemon
    daemon --> curl
    curl -- "外に出る唯一の経路" --> proxy
    proxy -- "1.1.1.1 への HTTPS だけ" --> internet["インターネット"]
    proxy -- "host.wslc.internal" --> host
```

このバックエンドの仕組みは[アーキテクチャ 06：WSLc](../../docs/ja/architecture/06-wslc.md)で説明しています。このラボでは、それを SDK から使います。また、そのページが文書だけを根拠に書いたこと（ポートマッピング、ホストのループバック、組み込みプロキシの後ろで動くコンテナーのライフサイクル）を実際に試します。

## 対象者と観点

AI エージェントの開発者と、Windows で Linux のツールを必要とするツール（Linux でしか動かないビルドやスクリプトなど）の開発者が対象です。SDK の基本を学ぶため、先に [L100-03](../L100-03-sdk-quickstart/README.ja.md) を終えてください。[L300-02](../L300-02-isolation-session/README.ja.md) では、Linux のコンテナーではなく Windows のアカウントを使う IsolationSession で、コンテナーの状態を保ちます。

このラボは、Windows のプログラムが Linux のコンテナーを使うときに出てくる疑問に答えます。ネットワークを閉じたコンテナーは、どのイメージを使えるのか。プログラムはコンテナーの中のサーバーにどう接続し、コンテナーはプログラムのサーバーにどう接続するのか。組み込みプロキシは何を外に出し、拒否はクライアントからどう見えるのか。コマンドを実行するのは誰で、停止しても何が残るのか。そして、プログラムが終わった後、何が動き続け、ディスクに何が残るのか。

## 前提条件

- WSL 3.0.5 以降の Windows（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L12-L19)）。`wsl --version` でバージョンを表示し、`wsl --update` で更新できます（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L57-L74)）。プログラムは最初に、このホストで WSLc のコンテナーを動かせるかを SDK に尋ねます。動かせなければ `This host cannot run WSLc containers. See the prerequisites of this lab.` と出力し、終了コード 1 で終わります。Linux では `This lab needs WSLc, a Windows backend; this host is not Windows.` と出力し、終了コード 1 で終わります。
- MXC v1.3.0 のリリースに含まれる `wxc-exec.exe`。[05 環境の準備の手順 3](../../docs/ja/05-setup.md#手順-3実行ツールを入手する) のように、そのフォルダーを `PATH` に加えておきます。リリースでその隣にあるファイル（`wslcsdk.dll`、`wxc-wslc-daemon.exe`、`mxc-wslc-gateway.tar`）も、そのまま残してください。`wxc-exec` は、次の前提条件、手順 4、Rust で使います。
- イメージストアに `alpine:latest` と `curlimages/curl:latest` があり、`python:3.12-alpine` がないこと。外向きの通信を拒否するポリシーのコンテナーは、すでにストアにあるイメージしか使えません。MXC がイメージを取得すると、ポリシーの外にあるホストのネットワークを使うことになるからです（[アーキテクチャ 06](../../docs/ja/architecture/06-wslc.md#ネットワーク)）。ワンショットの実行はストア `%TEMP%\mxc-wslc-sessions` を使い、コンテナーのライフサイクルはデーモンのストアのスロット `%LOCALAPPDATA%\mxc\wslc-store-slots\slot-0` を使います（[アーキテクチャ 06](../../docs/ja/architecture/06-wslc.md#ストアのスロット)）。次のコマンドで、両方にイメージを入れます。このガイドで使った PC では 37.5 秒かかりました。

  ```powershell
  wxc-exec.exe --setup-wslc --image alpine:latest --image curlimages/curl:latest --wslc-daemon-slots 1
  ```

  このコマンドは、ラボを実行するユーザーで、WSLc のコンテナーが 1 つもないときに実行してください。1 つのストアを使えるのは、一度に 1 つの動いているセッションだけで、デーモンは、300 秒アイドルになるまでスロットを保持します（[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L483-L491)、[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L881)）。
- 手順 9 のため、インターネット上の `1.1.1.1` のポート 443 に接続できること。管理者権限は要りません。
- 実行したい言語のツール。[L100-03](../L100-03-sdk-quickstart/README.ja.md#前提条件) と同じです。Rust の SDK は、Cargo の機能 `wslc` を有効にしたときだけ WSLc を組み込みます。ラボの [`Cargo.toml`](rust/Cargo.toml) で有効にしてあります。有効にしないと、SDK は利用できるバックエンドに `wslc` を含めません（[probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/probe.rs#L263-L275)）。Rust のプログラムには、隣に `wslcsdk.dll`、`wxc-wslc-daemon.exe`、`mxc-wslc-gateway.tar` も必要ですが、Cargo はそこに置きません（[05 環境の準備](../../docs/ja/05-setup.md#rustバックエンドはビルド時の-feature-で選ぶ)）。手順 2 でコピーします。npm と NuGet のパッケージでは、3 つともネイティブライブラリの隣に入っています。

以降のコマンドは、ラボのフォルダー（`workshops/L300-03-wslc`）からの相対パスを使います。

## 手順

### 1. プログラムを読む

3 つのプログラムは [`node/linux-tools.ts`](node/linux-tools.ts)、[`dotnet/Program.cs`](dotnet/Program.cs)、[`rust/src/main.rs`](rust/src/main.rs) です。どれも、3 つのパートに分かれた 18 の手順を実行します。

| パート | 手順 | プログラムが行うこと |
|---|---|---|
| 1. ネットワークを切り離したコンテナーでのワンショットの実行 | 1–3 | このホストで WSLc のコンテナーを動かせるかを確かめる。ネットワークなしで、ワークスペースのフォルダーに対して Linux のツールを実行する。ストアにないイメージを実行する |
| 2. ポートマッピング | 4 | コンテナーのポート 8080 でサーバーを動かし、Windows の `127.0.0.1` の空いているポートをそこにマッピングして、プログラムから接続する |
| 3. 組み込みプロキシの後ろで状態を保つコンテナー | 5–18 | `1.1.1.1` への HTTPS だけを外に出し、ホストの `127.0.0.1` への接続を許可するポリシーで、コンテナーをプロビジョニングする。それを開始し、コマンドを実行するのは誰か、何が外に出るか、どのプロキシの変数が設定されるかを示す。停止してもう一度開始し、最後にプロビジョニングを解除する |

プログラムは 2 つのネットワークポリシーを使います。TypeScript では次のとおりです。

```typescript
// No network at all: every default is deny, and there are no rules.
const isolated: NetworkPolicy = { egress: { default: 'deny' }, ingress: { default: 'deny', hostLoopback: 'deny' } };

// Only HTTPS to 1.1.1.1 goes out, and the container may reach servers on the host's 127.0.0.1.
// Anything other than all-deny or all-allow puts the container behind the built-in proxy.
const proxied: NetworkPolicy = {
  egress: { default: 'deny', allow: [{ to: [{ cidr: '1.1.1.1/32' }], ports: [{ protocol: 'tcp', port: 443 }] }] },
  ingress: { default: 'deny', hostLoopback: 'allow' },
};
```

ネットワークのモードはポリシーで決まります。すべて拒否なら切り離し、すべて許可ならブリッジ、それ以外は組み込みプロキシです（[アーキテクチャ 06](../../docs/ja/architecture/06-wslc.md#ネットワーク)）。パート 1 と 2 は `isolated` を、パート 3 は `proxied` を使います。

ワンショットの実行では、`containment` の中でイメージを指定します。パート 1 はワークスペースのフォルダーをマウントし、パート 2 はポートマッピングを加えます。

```typescript
const oneShot = (command: string, image: string, more: Partial<ContainerRequest> = {}): ContainerRequest => ({
  command,
  containment: { type: 'wslc', config: { image } },
  network: isolated,
  timeoutMs: 120_000,
  ...more,
});

const linux = await run(oneShot(tools, 'alpine:latest', {
  filesystem: { readwritePaths: [workspace] },
  workingDirectory: workspace,
}));

const server = await spawn(oneShot(serve, 'alpine:latest', {
  containment: { type: 'wslc', config: { image: 'alpine:latest', portMappings: [{ windowsPort: port, containerPort: 8080 }] } },
}));
```

ライフサイクルは、イメージとネットワークを指定するプロビジョニングのリクエストから始まります。MXC はコンテナーの一覧を持たないので、L300-02 と同じく、プログラムはプロビジョニングが終わったらすぐに ID を保存します。

```typescript
const provisioned = await provisionContainer({ containment: 'wslc', image, network: proxied });
id = provisioned.containerId;
writeFileSync(idFile, `${id}\n`);
```

プログラムは起動時に `workspace\container-id.txt` を見つけると、まずそのコンテナーのプロビジョニングを解除します。エラーが起きたときは、`finally` ブロックがコンテナーのプロビジョニングを解除します。

3 つの SDK のコメントには、WSLc のライフサイクルが受け付けるネットワークは切り離しかブリッジだけだと書かれています（[lifecycle-types.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/lifecycle-types.ts#L131-L138)、[LifecycleTypes.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/LifecycleTypes.cs#L71-L76)、[wslc.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/configs/wslc.rs#L11-L16)）。一方、ライフサイクルのガイドには、ライフサイクルも組み込みプロキシの後ろで動くと書かれており（[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L175-L183)）、パート 3 は 3 つの SDK のどれでも動きます。

プログラムが使う SDK の名前は次のとおりです。

| 内容 | TypeScript（`@microsoft/mxc-sdk/v1`） | C#（`Microsoft.Mxc.Sdk.V1`） | Rust（`mxc_sdk::v1`） |
|---|---|---|---|
| このホストで WSLc のコンテナーを動かせるか | `getAvailableBackends()` の一覧に `wslc` がある（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L104-L113)） | `MxcPlatform.GetAvailableBackends()`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L353-L359)） | `available_backends()`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L63-L72)） |
| ワンショットの実行 | `run`、`spawn`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L189-L195)、[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L209-L217)） | `MxcContainer.RunAsync`、`SpawnAsync`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L126-L161)） | `run`、`spawn`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L233-L239)、[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L255-L263)） |
| ワンショットの実行のイメージとポートマッピング | `containment: { type: 'wslc', config: { image, portMappings } }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L169-L172)、[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L1065-L1082)） | `Image` と `PortMappings`（`WslcPortMapping` のリスト）を持つ `Containment.Wslc`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L287-L305)、[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L1595-L1607)） | `WslcConfig` を持つ `Containment::Wslc`。`port_mappings` は `Vec<(u16, u16)>`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L153-L162)、[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L1091-L1109)） |
| 何も作らずにプロビジョニングのリクエストを検査する | `validateProvision`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L300-L308)） | `MxcLifecycle.ValidateProvision`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L205-L213)） | `container::validate_provision`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L171-L180)） |
| プロビジョニングのリクエスト | `{ containment: 'wslc', image, network }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L727-L735)、[lifecycle-types.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/lifecycle-types.ts#L121-L151)） | `new WslcProvisionRequest { Image, Network }`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L1610-L1624)） | `ProvisionRequest::wslc(image, image_tar_path)` の後に `set_network`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L680-L696)） |
| 作成と削除 | `provisionContainer`、`deprovisionContainer`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L158-L166)、[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L60-L66)） | `MxcLifecycle.ProvisionContainer`、`DeprovisionContainer`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L194-L202)、[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L331-L339)） | `container::provision_container`、`deprovision_container`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L91-L112)） |
| 開始と停止 | `startContainer`、`stopContainer`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L264-L279)） | `MxcLifecycle.StartContainer`、`StopContainer`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L216-L222)、[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L313-L319)） | `container::start_container`、`stop_container`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L128-L143)） |
| コマンドを実行して終わるのを待つ | `runInContainer(id, request)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L198-L206)） | `MxcLifecycle.RunInContainer(id, request)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L301-L310)） | `container::run_in_container(&id, request, options)`（[API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L242-L252)） |

各手順は、番号、題名、結果を出力し、時間のかかる手順はかかった時間も出力します。詳細の行は字下げされます。MXC のエラーは、コード、メッセージの最初の部分の順に出力されます。

### 2. プログラムを実行する

ラボのフォルダーで PowerShell を開き、使う言語のプログラムを実行します。

TypeScript：

```powershell
cd node
npm ci
node linux-tools.ts
```

C#：

```powershell
cd dotnet
dotnet run
```

Rust：プログラムをビルドし、WSLc の 3 つのファイルを `wxc-exec` のフォルダーからプログラムの隣にコピーしてから、実行します。

```powershell
cd rust
cargo build --locked
$release = Split-Path (Get-Command wxc-exec.exe).Source
Copy-Item "$release\wslcsdk.dll", "$release\wxc-wslc-daemon.exe", "$release\mxc-wslc-gateway.tar" target\debug\
cargo run --locked
```

このガイドで使った PC では、各プログラムに約 40 秒かかりました。その大半は、パート 1 と 2 の 3 回のワンショットの実行と、手順 13 の停止の時間です。時間の内訳は[検証の記録](#検証の記録)にあります。

### 3. 出力を読む

検証の記録の実行で、TypeScript のプログラムは次のように出力しました。パート 1 の前の行（手順 4 で説明します）は省いてあります。

```text
Part 1. One-shot runs in an isolated container
1. Can this host run WSLc containers: yes
2. Run Linux tools on a Windows folder (alpine:latest): exit 0 (6.9 s)
   kernel: Linux 6.18.64.2-microsoft-standard-WSL2
   distribution: Alpine Linux v3.25
   user: root (uid 0)
   directory: /mnt/c/.../node/workspace (the workspace folder)
   network: blocked
   Windows reads workspace\from-linux.txt, which awk wrote from input.txt: "total: 405"
3. Run an image that you did not put in the store (python:3.12-alpine): policy_validation: WSLC image 'python:3.12-alpine' is not cached, and this sandbox's egress default is deny. (5.0 s)

Part 2. A port mapping
4. Serve on port 8080 in the container, mapped to 127.0.0.1:<port> on Windows: exit 0 (7.7 s)
   Windows asked http://127.0.0.1:<port>/ and got: 200 "hello from wslc" (after 6.2 s)
   the server in the container saw: GET / HTTP/1.1

Part 3. A container that keeps its state, behind the built-in proxy
5. Validate the provision request: passes, 0 warning(s)
6. Provision (curlimages/curl:latest): wslc:984cd45c2a25474991dcd731715677d7 (0.6 s)
   saved the container ID to .\workspace\container-id.txt
7. Start (0.2 s)
8. Who runs the commands, and leave a file in /tmp: exit 0
   uid=100(curl_user) gid=101(curl_group) groups=101(curl_group),101(curl_group)
   wrote /tmp/state.txt
9. Five requests: exit 0
   https://1.1.1.1/ -> CONNECT 200, HTTP 301, curl exit 0
   https://1.0.0.1/ -> CONNECT 403, HTTP 000, curl exit 7
   http://1.1.1.1/ -> CONNECT 000, HTTP 403, curl exit 0
   https://www.microsoft.com/ -> CONNECT 403, HTTP 000, curl exit 7
   https://1.1.1.1/ without the proxy -> CONNECT 000, HTTP 000, curl exit 7
10. Ask the host's server at host.wslc.internal: exit 0
   reply: host says <token> (this run's token)
11. The proxy variables of the commands: exit 0
   ALL_PROXY, FTP_PROXY, HTTPS_PROXY, HTTP_PROXY, all_proxy, ftp_proxy, http_proxy, https_proxy = http://10.231.1.254:3128
   NODE_USE_ENV_PROXY = 1
   NO_PROXY, no_proxy = host.wslc.internal
12. Read /tmp/state.txt in the next command: exit 0; kept
13. Stop (10.1 s)
14. Run a command while it is stopped: not_started: sandbox wslc:984cd45c2a25474991dcd731715677d7 is not started
15. Start again (0.2 s)
16. Read /tmp/state.txt after the stop: exit 0; kept
17. Deprovision (0.4 s)
18. Run a command after deprovision: not_provisioned: unknown sandbox wslc:984cd45c2a25474991dcd731715677d7
```

C# と Rust のプログラムも、時間、コンテナー ID、手順 2 の言語のフォルダーを除いて、同じ内容を出力します。

**パート 1. ネットワークを切り離したコンテナーでのワンショットの実行。** 手順 1 は、このホストで動かせるバックエンドを SDK に尋ねます。何も作りません。手順 2 は、`alpine:latest` から作った 1 つのコンテナーで、Linux のコマンドを 6 つ実行します。カーネルは WSL2 のカーネルで、コマンドはイメージの既定のユーザーである root で動きます。ポリシーで指定したワークスペースのフォルダーは、Windows のパスのドライブをフォルダーにしたパス（`/mnt/c/...`）にマウントされ、`workingDirectory` でそこが現在のフォルダーになります（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L736-L757)）。`awk` がそこにファイルを書き、Windows がそれを読みます。既定がすべて拒否なので、コンテナーにはネットワークがなく、`nc` は `1.1.1.1` に接続できません。手順 3 は、ストアにないイメージを指定します。MXC はそのイメージを、ポリシーの外にあるホストのネットワークで取得しなければならないので、コンテナーを作る前にリクエストを拒否します（[image.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/image.rs#L829-L840)）。メッセージの残りの部分には、イメージをストアに入れる方法が書かれています。ワンショットの実行は、それぞれ自分の WSL セッションを作り、終わるときにそれを終了させます（[アーキテクチャ 06](../../docs/ja/architecture/06-wslc.md#1-回の実行すべてを-1-つのプロセスの中で行う)）。このガイドで使った PC では、1 回に 4〜8 秒かかりました。

**パート 2. ポートマッピング。** コンテナーは BusyBox の `nc` を、ポート 8080 で 1 つのリクエストに答えるサーバーとして動かします。MXC へのリクエストは、Windows の `127.0.0.1` の空いているポートを、そのポートにマッピングします。マッピングはコンテナーが動いてから作られるので、プログラムはサーバーが答えるまで接続を繰り返します。ポートマッピングが運ぶのは TCP だけで、`network.ingress` の設定にかかわらず、Windows の `127.0.0.1` でしか待ち受けません。ブリッジでないコンテナーでは、ポートマッピングを指定すると組み込みプロキシも使われます。プロキシがマッピングを持ち、ワークロードに中継します（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L404-L423)、[policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/policy.rs#L25-L26)）。

`nc` はクライアントが接続を閉じると終了し、コンテナーもそれとともに終わります。答えの 0.7〜1.5 秒後です。再利用のために接続を開いたままにするクライアントは、コンテナーを動かし続けます。`HttpClient` の既定の設定では、C# のプログラムのコンテナーは約 15 秒長く動きました。そこでプログラムは、答えを読んだらすぐに接続を閉じます。

```csharp
// HttpClient keeps a connection open for reuse, so nc would run on until the pool closes it.
// PooledConnectionLifetime = 0 closes the connection as soon as the answer is read.
using var http = new HttpClient(new SocketsHttpHandler { UseProxy = false, PooledConnectionLifetime = TimeSpan.Zero }) { Timeout = TimeSpan.FromSeconds(3) };
```

ワンショットの実行は、終わるコマンドのためのものです。ガイドは、長時間動くサーバーを、対応しないワークロードとして挙げています。理由は "MXC expects the process to exit within the configured timeout"（設定したタイムアウトまでにプロセスが終了することを MXC は前提にしている）です（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L857)）。コンテナーのライフサイクルでは、ガイドはポートマッピングを JSON のリクエストの `wslc.provision.portMappings` に書いており、これにはスキーマ `1.1.0-alpha` が必要です（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L425-L426)）。3 つの SDK の型付きのプロビジョニングのリクエストには、ポートマッピングがありません。

**パート 3. 組み込みプロキシの後ろで状態を保つコンテナー。** 手順 5 は、何も作らずにプロビジョニングのリクエストを検査します。手順 6 では、デーモンがプロキシとコンテナーを作ります。コンテナーは、手順 7 で開始するまで動きません（[アーキテクチャ 06](../../docs/ja/architecture/06-wslc.md#ライフサイクルデーモンがコンテナーを動かし続ける)）。プロビジョニングにかかったのは 0.5〜0.7 秒でした。デーモンがすでに動いていたからです。先にデーモンを起動する必要があったときは、2〜9 秒かかりました。手順 8 では、コマンドは `curlimages/curl` の既定のユーザーである `curl_user`（uid 100）で動きます。パート 1 のコマンドは、`alpine` で root として動きました。

手順 9 は、`curl` で 5 つのリクエストを送ります。`%{http_connect}` は `CONNECT` に対するプロキシの答えのステータス、`%{http_code}` は HTTP の答えのステータスで、`000` は答えがなかったことを表します。

| リクエスト | `CONNECT` | HTTP | curl の終了コード | 起きたこと |
|---|---|---|---|---|
| `https://1.1.1.1/` | 200 | 301 | 0 | ルールが `1.1.1.1` への TCP 443 を許可している。プロキシが接続し、サーバーはリダイレクトで答えた |
| `https://1.0.0.1/` | 403 | 000 | 7 | `1.0.0.1` を許可するルールがないので、プロキシは `CONNECT` を拒否した |
| `http://1.1.1.1/` | 000 | 403 | 0 | `http://` では、curl は `CONNECT` を使わずにリクエストをプロキシに送る。プロキシは同じように確かめ、ポート 80 を拒否した |
| `https://www.microsoft.com/` | 403 | 000 | 7 | プロキシは自分で名前を解決し、そのアドレスを確かめる。許可するルールがない |
| `--noproxy '*'` を付けた `https://1.1.1.1/` | 000 | 000 | 7 | curl はプロキシを使わずに直接接続しようとするが、コンテナーの唯一のネットワークには外への経路がない |

プロキシは、TCP を IPv4 のアドレスとポートでフィルターします（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L564-L572)）。ソースコードによると、プロキシは次のように答えます（[proxy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wslc_gateway/src/proxy.rs#L47-L118)）。

| ステータス | 返すとき |
|---|---|
| 403 | ルールがそのアドレスとポートを拒否したとき、ポリシーが名前の解決を拒否しているとき、またはポリシーがホストのループバックを拒否しているとき |
| 502 | プロキシが接続できなかったとき、または名前を解決できなかったとき |
| 504 | 名前の解決と接続に 30 秒より長くかかったとき |
| 400 | プロキシがリクエストを使えなかったとき。リクエストが不正か不完全だったか、`CONNECT` でも、絶対形式の `http://` の URL へのリクエストでもなかった（[proxy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wslc_gateway/src/proxy.rs#L131-L178)） |

プロキシが名前を解決するのは、外向きの通信の既定が許可のときか、許可のルールがあるときだけです（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L574-L577)）。ここでは許可のルールがあるので、`www.microsoft.com` への 403 は、そのアドレスを許可するルールがないことを意味します。ただし、プロキシがログに残した拒否の理由は、この実行では記録していません。curl 8.24.0 は、プロキシが `CONNECT` を拒否したときも、経路がないときも、終了コード 7 で終わります。2 つを見分けるには `%{http_connect}` を使います。

手順 10 では、ポリシーがホストのループバックを許可しているので、コンテナーは `host.wslc.internal` で、Windows の `127.0.0.1` にあるプログラムのサーバーに接続します。外向きの通信のルールは、この接続には適用されません（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L604-L622)）。

手順 11 は、プロキシの変数を表示します。MXC は、`HTTP_PROXY`、`HTTPS_PROXY`、`ALL_PROXY`、`FTP_PROXY` の大文字と小文字の 8 つの変数に、プロキシのアドレスを設定します（[proxy_env.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/proxy_env.rs#L62-L76)）。さらに、Node.js がこれらを使うように `NODE_USE_ENV_PROXY=1` を加えます（[egress_gateway.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/egress_gateway.rs#L436-L444)）。`NO_PROXY` は、ホストのループバックが許可されているときは `host.wslc.internal` を除外し、それ以外のときは空です（[process_env.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/process_env.rs#L90-L106)、[proxy_env.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/proxy_env.rs#L21-L28)）。ガイドが挙げているのは、`HTTP_PROXY` と `HTTPS_PROXY` とその小文字の形だけです（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L557-L559)）。`10.231.1.254` は、コンテナーの内部ネットワーク上のプロキシです。ライフサイクルのコンテナーは、それぞれ `10.231.0.0/16` の中の空いている `/24` のネットワークを 2 つ使うので、アドレスは変わることがあります（[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L191-L194)）。

手順 12〜16 は、`/tmp` のファイルが、コマンドの間でも停止をまたいでも残ることを示します。停止してもコンテナーは残り、開始するとまた動きます。停止中のコンテナーでのコマンドは `not_started` で失敗します（手順 14）。停止には毎回 10.1 秒かかりました。MXC は `SIGTERM` と 10 秒のタイムアウトでコンテナーを停止し（[container_steps.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/container_steps.rs#L1983-L2000)）、コンテナーの最初のプロセスは、コンテナーを動かし続けるためのシェルのループ `while true; do sleep 86400; done` です（[container_steps.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/container_steps.rs#L968-L973)）。このループは `SIGTERM` で終わらないので、停止はタイムアウトまで待つことになる、とこのガイドでは解釈しています（これ以上は確かめていません）。プロビジョニングを解除すると、コンテナー、そのプロキシ、そのネットワークが削除され（[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L185-L189)）、古い ID では `not_provisioned` になります（手順 18）。

**デーモン。** ライフサイクルの手順は `wxc-wslc-daemon.exe` を通ります。WSL のセッションは、それを作ったプロセスのものだからです（[アーキテクチャ 06](../../docs/ja/architecture/06-wslc.md#ライフサイクルデーモンがコンテナーを動かし続ける)）。パート 1 と 2 はデーモンを使いません。デーモンを隣に置かずに実行した Rust のプログラムは、パート 1 と 2 を実行し、プロビジョニングで止まりました。デーモンが動いていないときは、最初のライフサイクルの呼び出しが、プログラムが読み込んだ MXC のネイティブモジュールのフォルダーからデーモンを起動します（[daemon_client.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_client.rs#L20-L25)、[daemon_client.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_client.rs#L726-L742)）。このガイドで使った PC では次のとおりでした。

| 起動したもの | デーモンのフォルダー |
|---|---|
| TypeScript のプログラム | `node\node_modules\@microsoft\mxc-sdk\bin\x64` |
| C# のプログラム | `dotnet\bin\Debug\net8.0\runtimes\win-x64\native` |
| Rust のプログラム | 実行ファイルのフォルダー |
| `wxc-exec` | `wxc-exec.exe` のフォルダー |

デーモンは自分の情報を `%TEMP%\mxc-wslc\state-aware\daemon.json` に記録します（[daemon_record.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_record.rs#L81-L104)）。動いているデーモンは、どのフォルダーから起動したものでも、すべてのクライアントの要求を処理します。クライアントとデーモンは同じプロトコルのバージョンを使う必要があり、MXC v1.3.0 では 13 です（[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L823-L826)、[daemon_protocol.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_protocol.rs#L58)）。デーモンは、ウィンドウを隠した専用のコンソールで動き（[daemon_client.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_client.rs#L652-L656)）、コンテナーを 1 つも持たず、要求も処理しない状態が 300 秒続くと終了します（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/wslc_daemon/main.rs#L19-L21)、[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/wslc_daemon/main.rs#L50-L56)）。

### 4. コンテナーを残して、もう一度実行する

プロビジョニングの後でプログラムが強制終了されると、そのコンテナーは残り、それを持つデーモンも残ります。`wxc-exec` でそうしたコンテナーを自分で作り、その ID を TypeScript のプログラムに渡してみます。`node` フォルダーで次を実行します。

```powershell
New-Item -ItemType Directory -Force workspace | Out-Null
$leftover = (wxc-exec.exe ..\configs\leftover.provision.json --operation provision | ConvertFrom-Json).result.sandboxId
Set-Content workspace\container-id.txt $leftover
node linux-tools.ts
wxc-exec.exe ..\configs\leftover.deprovision.json --operation deprovision --container-id $leftover
```

[`configs/leftover.provision.json`](configs/leftover.provision.json) は、ネットワークを切り離した `alpine:latest` のコンテナーをプロビジョニングします。プログラムの最初の行は次のとおりです。

```text
Found .\workspace\container-id.txt from an earlier run: deprovisioned that container
```

その後、プログラムはこれまでと同じように動きます。最後のコマンドは、コンテナーがもうないので失敗します。`wxc-exec` はエラーを標準出力に書き出し、終了コード 1 で終わります。

```text
{"error":{"code":"not_provisioned","message":"unknown sandbox wslc:19737896d25d4b0bbf6a9ff129b5b92e"}}
```

残したコンテナーのために `wxc-exec` が起動したデーモンが、プログラムのライフサイクルの手順も実行しました。C# と Rust のプログラムも、それぞれのフォルダーの `workspace` を使って同じように動きます。

## 期待する出力

| パート | Windows | Linux |
|---|---|---|
| 確認 | 手順 1：`yes` | 各プログラムが stderr に `This lab needs WSLc, a Windows backend; this host is not Windows.` と出力し、ワークスペースを作らずに終了コード 1 で終わる |
| 1 | Linux のツールが、ワークスペースのフォルダーで、ネットワークなしに Alpine の root として動き、`awk` が書いたファイルを Windows が読む。ストアにないイメージ：`policy_validation` | 実行しない |
| 2 | Windows は、コンテナーのサーバーから `200 "hello from wslc"` を受け取り、実行はその直後に終わる | 実行しない |
| 3 | コマンドは `curl_user` で動く。外に出るのは `1.1.1.1` への HTTPS だけで、プロキシはほかのリクエストを 403 で拒否し、直接の接続には経路がない。ホストのサーバーは `host.wslc.internal` で答える。`/tmp` のファイルは停止をまたいで残る。停止中のコンテナー：`not_started`。削除したコンテナー：`not_provisioned` | 実行しない |
| このラボの手順 4 | 最初の行が残ったコンテナーを報告し、その後の `wxc-exec` ではプロビジョニングを解除できない（`not_provisioned`） | 実行しない |

## チェックポイント

- 許可：Linux のツールは、ポリシーがマウントした Windows のフォルダーを読み書きする（手順 2）。
- 拒否：ネットワークを切り離したコンテナーからのネットワーク接続すべて（手順 2）と、ストアにないイメージ。後者は、コンテナーを作る前に拒否される（手順 3）。
- 許可：Windows は、`127.0.0.1` のポートマッピングを通して、それ以外の通信を切り離したコンテナーのサーバーに接続する（手順 4）。
- プロキシが許可：ルールが許可したもの、つまり `1.1.1.1` への HTTPS だけ（手順 9）。
- プロキシが 403 で拒否：別のアドレス、別のポート、どのルールもアドレスを許可していない名前（手順 9）。
- 拒否：プロキシを使わない接続。コンテナーのネットワークに外への経路がないため（手順 9）。
- 許可：ポリシーがホストのループバックを許可しているので、`host.wslc.internal` でホストの `127.0.0.1` に接続できる（手順 10）。
- 保持：`/tmp` のファイルは、コマンドの間でも、停止と開始をまたいでも残る（手順 12 と 16）。
- 拒否：停止中のコンテナーでのコマンド（`not_started`、手順 14）と、削除したコンテナーでのコマンド（`not_provisioned`、手順 18）。
- 回復：中断した実行が残したコンテナーは、次の実行が削除する（このラボの手順 4）。

手順 3 には、ワンショットの実行のストアにないイメージが必要です。たとえば WSLc のガイドに沿って試したときに `python:3.12-alpine` をストアに入れていると、手順 3 はそれを実行して `exit 0` と出力します。`wxc-exec` v1.3.0 にはストアからイメージを削除するオプションがないので、手順 3 のイメージを、取得したことのないイメージに変えてください。

### 自動で確かめる

[`verify.mjs`](verify.mjs) は、各言語のプログラムをビルドして実行し、出力からすべての手順を確かめます。各プログラムを実行する前に、`wxc-exec` と [`configs/leftover.provision.json`](configs/leftover.provision.json) でコンテナーを 1 つプロビジョニングし、その ID をプログラムの `workspace\container-id.txt` に入れます（手順 4 と同じです）。実行後は、両方のコンテナーがなくなったことを `wxc-exec` で確かめ、`workspace\container-id.txt` が削除されたことも確かめます。`wxc-exec` があれば、失敗した実行が残したコンテナーのプロビジョニングも解除します。10 分の制限時間でプログラムを止めた場合も同じです。何かを作る前には、前の実行が残した `workspace\container-id.txt` を探し、そのコンテナーのプロビジョニングを `wxc-exec` で解除します。プログラムが起動したときにするのと同じです。`wxc-exec` がなければ、スクリプトは止まり、先にそのコンテナーを片付けるよう求めます（[片付け](#片付け)）。パート 2 では、答えから 10 秒以内に実行が終わったことを確かめます。ライフサイクルの手順を実行したデーモンが、どこから起動したかも記録します。さらに、時間、コンテナー ID、フォルダーを除いて、3 つのプログラムの出力が同じであることも確かめます。

```powershell
node verify.mjs
```

| オプション | 内容 |
|---|---|
| `--lang node,dotnet,rust` | 実行する言語。既定は 3 つすべて。ツールがない言語は、理由を示して飛ばす |
| `--rust-exe <path>` | `cargo` でビルドせず、ビルド済みの Rust のプログラムを実行する |
| `--save <folder>` | 各プログラムの出力と、実行後に残っていたものを `<folder>\<language>.json` にも書き出す |
| `--replay <folder>` | プログラムを実行せず、`--save` が書いたファイルを確かめる。何も作らない |

スクリプトは、環境変数 `MXC_EXECUTOR`（フルパス）か `PATH` で `wxc-exec` を見つけます。見つからないと、プログラムは残ったコンテナーなしで実行され、スクリプトはコンテナーがなくなったことを確かめられません。Rust では、`wslcsdk.dll`、`wxc-wslc-daemon.exe`、`mxc-wslc-gateway.tar` がプログラムの隣になければ、`wxc-exec` のフォルダーからコピーします。

このガイドで使った PC での出力は次のとおりです。

```text
L300-03 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: leave a container behind for the program to find (wxc-exec provision) — wslc:f003435181b64708801dc2067bd12597, its ID in .\workspace\container-id.txt
PASS  TypeScript: the program runs, and this host can run WSLc containers — exit 0, 18 steps
PASS  TypeScript: the container that an earlier run left is deprovisioned first — wslc:f003435181b64708801dc2067bd12597 is gone (wxc-exec deprovision: not_provisioned)
PASS  TypeScript: part 1: Linux tools run on a Windows folder without a network, and an image that is not in the store is refused — kernel: Linux 6.18.64.2-microsoft-standard-WSL2; policy_validation: WSLC image 'python:3.12-alpine' is not cached, and this sandbox's egress default is deny.
PASS  TypeScript: part 2: a server in an otherwise isolated container answers on 127.0.0.1 through a port mapping — 200 "hello from wslc" after 6.2 s; the run ended 1.5 s later
PASS  TypeScript: part 3: provision and start a container behind the built-in proxy; commands run as the image's user — wslc:984cd45c2a25474991dcd731715677d7, uid=100(curl_user)
PASS  TypeScript: part 3: the proxy lets out only HTTPS to 1.1.1.1, and the host's 127.0.0.1 is reachable at host.wslc.internal — allowed: CONNECT 200, HTTP 301, curl exit 0; denied: CONNECT 403; the proxy is http://10.231.1.254:3128
PASS  TypeScript: part 3: /tmp survives commands and a stop; a stopped or removed container refuses commands — not_started, then not_provisioned; wslc:984cd45c2a25474991dcd731715677d7 is gone (wxc-exec deprovision: not_provisioned)
NOTE  TypeScript: where the WSLc daemon that ran the lifecycle steps was started from — the folder of wxc-exec
PASS  C#: install or build the program — dotnet.exe
PASS  C#: leave a container behind for the program to find (wxc-exec provision) — wslc:7521d25168524a8ebdb98c5c11302b51, its ID in .\workspace\container-id.txt
PASS  C#: the program runs, and this host can run WSLc containers — exit 0, 18 steps
PASS  C#: the container that an earlier run left is deprovisioned first — wslc:7521d25168524a8ebdb98c5c11302b51 is gone (wxc-exec deprovision: not_provisioned)
PASS  C#: part 1: Linux tools run on a Windows folder without a network, and an image that is not in the store is refused — kernel: Linux 6.18.64.2-microsoft-standard-WSL2; policy_validation: WSLC image 'python:3.12-alpine' is not cached, and this sandbox's egress default is deny.
PASS  C#: part 2: a server in an otherwise isolated container answers on 127.0.0.1 through a port mapping — 200 "hello from wslc" after 5.3 s; the run ended 0.7 s later
PASS  C#: part 3: provision and start a container behind the built-in proxy; commands run as the image's user — wslc:39806ea3914546e59280723a531a652f, uid=100(curl_user)
PASS  C#: part 3: the proxy lets out only HTTPS to 1.1.1.1, and the host's 127.0.0.1 is reachable at host.wslc.internal — allowed: CONNECT 200, HTTP 301, curl exit 0; denied: CONNECT 403; the proxy is http://10.231.1.254:3128
PASS  C#: part 3: /tmp survives commands and a stop; a stopped or removed container refuses commands — not_started, then not_provisioned; wslc:39806ea3914546e59280723a531a652f is gone (wxc-exec deprovision: not_provisioned)
NOTE  C#: where the WSLc daemon that ran the lifecycle steps was started from — the folder of wxc-exec
PASS  Rust: install or build the program — l300-03-wslc.exe; copied wslcsdk.dll, wxc-wslc-daemon.exe, mxc-wslc-gateway.tar from the folder of wxc-exec
PASS  Rust: leave a container behind for the program to find (wxc-exec provision) — wslc:142e77e633604209a3a783917421a726, its ID in .\workspace\container-id.txt
PASS  Rust: the program runs, and this host can run WSLc containers — exit 0, 18 steps
PASS  Rust: the container that an earlier run left is deprovisioned first — wslc:142e77e633604209a3a783917421a726 is gone (wxc-exec deprovision: not_provisioned)
PASS  Rust: part 1: Linux tools run on a Windows folder without a network, and an image that is not in the store is refused — kernel: Linux 6.18.64.2-microsoft-standard-WSL2; policy_validation: WSLC image 'python:3.12-alpine' is not cached, and this sandbox's egress default is deny.
PASS  Rust: part 2: a server in an otherwise isolated container answers on 127.0.0.1 through a port mapping — 200 "hello from wslc" after 4.9 s; the run ended 0.7 s later
PASS  Rust: part 3: provision and start a container behind the built-in proxy; commands run as the image's user — wslc:e4ed0cc308b44a08bed61e8e72589a2b, uid=100(curl_user)
PASS  Rust: part 3: the proxy lets out only HTTPS to 1.1.1.1, and the host's 127.0.0.1 is reachable at host.wslc.internal — allowed: CONNECT 200, HTTP 301, curl exit 0; denied: CONNECT 403; the proxy is http://10.231.1.254:3128
PASS  Rust: part 3: /tmp survives commands and a stop; a stopped or removed container refuses commands — not_started, then not_provisioned; wslc:e4ed0cc308b44a08bed61e8e72589a2b is gone (wxc-exec deprovision: not_provisioned)
NOTE  Rust: where the WSLc daemon that ran the lifecycle steps was started from — the folder of wxc-exec
PASS  All programs print the same output from part 1 on, apart from timings, container IDs and folders — TypeScript, C#, Rust (line endings aside)

28 passed, 0 failed, 0 skipped, 3 noted
```

スクリプトが `wxc-exec` でプロビジョニングする残りのコンテナーがデーモンを起動するので、3 つのプログラムはどれも `wxc-exec` のフォルダーのデーモンを使います。Linux では、各プログラムがメッセージを出して終了コード 1 で止まり、ワークスペースを作らないことを確かめます。

## 手順が失敗したとき

| 表示 | 理由 | 対処 |
|---|---|---|
| 手順 1 が `no` と出力し、続けて `This host cannot run WSLc containers. See the prerequisites of this lab.` と出力する | MXC は、このホストに足りないものを WSLC SDK に尋ねる（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L28-L32)）。たとえば、WSL が 3.0.5 より古い場合。`wslc` の機能なしでビルドした Rust のプログラムも `no` を報告する | `wsl --version` を確かめ、`wsl --update` を実行する（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L878)） |
| 手順 1 の後で、プログラムが `policy_validation: WSLC image 'alpine:latest' is not cached, and this sandbox's egress default is deny.` で止まる | イメージがワンショットの実行のストアにない | [前提条件](#前提条件)のコマンドを実行して、ストアにイメージを入れる |
| 手順 5 の後で、プログラムが `policy_validation: WSLC isolated provision refused: daemon image store slot 0 at '<folder>' is cold for image 'curlimages/curl:latest'.` で止まる | イメージがデーモンのストアのスロットにない。このメッセージは、組み込みプロキシを含むどのネットワークでも "isolated" と言う（[image.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/image.rs#L817-L828)） | デーモンが終了するのを待ってから、前提条件のコマンドを `--wslc-daemon-slots 1` 付きで実行する |
| 手順 5 の後で、プログラムが `backend_unavailable: failed to reach the WSLc daemon: spawn wslc daemon <folder>\wxc-wslc-daemon.exe: The system cannot find the file specified.` で止まる | Rust のプログラムの隣に `wxc-wslc-daemon.exe` がない | 手順 2 のように、WSLc の 3 つのファイルをコピーする |
| `WSLc store unavailable: the image store at <folder> is already held by another live session` | ほかのプロセスがストアを使っている。終わっていないワンショットの実行か、デーモン。デーモンは 300 秒アイドルになるまでスロットを保持する（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L881)） | ラボを 2 つ同時に実行したり、デーモンが動いているときにストアにイメージを入れたりしない。ほかの実行が終わるか、デーモンが終了するのを待つ |
| 手順 9 の最初の行が `CONNECT 502` を示す | プロキシが `1.1.1.1:443` に接続できなかった（[proxy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wslc_gateway/src/proxy.rs#L112-L118)）。たとえば、インターネットに接続できない場合。検証スクリプトは、この手順にはインターネットへの接続が必要だと伝える | Windows から `https://1.1.1.1/` に接続できるかを確かめる |

2 行目と 4 行目のメッセージは、このガイドで使った PC で実際に表示されたものです（2 行目は、手順 3 の `python:3.12-alpine` で表示されました）。ほかの行は、ソースコードとガイドによるものです。

## 片付け

コンテナーのプロビジョニングを解除する前に実行が止まった場合は、そのコンテナーの ID が `workspace\container-id.txt` に残っています。そのコンテナーにアクセスする手段は ID しかないので、ワークスペースを削除する前に、そのコンテナーのプロビジョニングを解除してください。プログラムをもう一度実行すれば、最初にそのコンテナーのプロビジョニングを解除します。自分で解除する場合は、その言語のフォルダーで次を実行します。

```powershell
wxc-exec.exe ..\configs\leftover.deprovision.json --operation deprovision --container-id (Get-Content workspace\container-id.txt)
Remove-Item workspace\container-id.txt
```

続いて、ワークスペース、インストールしたパッケージ、ビルドの出力を削除します。ラボのフォルダーで次を実行します。

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, dotnet\workspace, rust\workspace, node\node_modules, dotnet\bin, dotnet\obj, rust\target
```

デーモンは、コンテナーを 1 つも持たず、要求も処理しない状態が 300 秒続くと、自分で終了します。確かめるのは 15 秒ごとなので、終了するのは最後の要求から 300〜315 秒後に、終了処理の時間を足したころです。終了するときには `%TEMP%\mxc-wslc\state-aware\daemon.json` を削除します。プロビジョニングしたまま残したコンテナーがあると、デーモンは動き続けます（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/wslc_daemon/main.rs#L19-L21)、[アイドルの判定](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/wslc_daemon/main.rs#L208-L217)）。デーモンが動いているかは、次のように確かめます。

```powershell
Get-Process wxc-wslc-daemon -ErrorAction SilentlyContinue
```

MXC は、プロキシのコンテナーとネットワークを `%LOCALAPPDATA%\Microsoft\MXC\wslc\stores` に記録し、それらを削除するときに記録も削除します（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L657-L687)）。このガイドの実行の後には、記録も、`%TEMP%` の `mxc-wslc-gw-*` のファイルも残っていませんでした。

イメージはストアに残るので、次の実行では取得し直す必要がありません。このガイドで使った PC では、`%TEMP%\mxc-wslc-sessions` と `%LOCALAPPDATA%\mxc\wslc-store-slots\slot-0` にある 2 つの `storage.vhdx` は、検証の実行の直後に 203 MB と 145 MB、さらに何回か実行した後に 231 MB と 168 MB でした。ライフサイクルのガイドによると、スロットのディスクを取り戻すには、デーモンが動いていないときに `%LOCALAPPDATA%\mxc\wslc-store-slots` を削除します（[wslc-state-aware.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L525-L526)）。`%TEMP%\mxc-wslc-sessions` を空にする方法は書かれていません。このガイドでは、どちらも試していません。ストアを削除した場合は、ラボを実行する前にもう一度イメージを入れてください。

## 学んだこと

- WSLc のコンテナーは、WSL の VM の中で、イメージから作られる Linux のコンテナーです。ユーザーはイメージで決まります。`alpine` では root、`curlimages/curl` では `curl_user` です。
- 外向きの通信を拒否すると、コンテナーはすでにストアにあるイメージしか使えません。ワンショットの実行とライフサイクルは別のストアを使うので、実行する前に両方にイメージを入れてください。
- ネットワークはポリシーで決まります。すべて拒否ならネットワークなし、すべて許可ならセッションのネットワーク、その中間なら組み込みプロキシです。すべて拒否のコンテナーにポートマッピングを付けた場合も、中間に入ります。
- 組み込みプロキシは、IPv4 のアドレスとポートで判断して TCP を外に出し、それ以外を 403 で拒否します。プロキシの変数を無視するクライアントには、外への経路がありません。名前を指定した接続は、その名前のアドレスで確かめます。
- ポートマッピングは、Windows の `127.0.0.1` でしか待ち受けません。ポリシーがホストのループバックを許可していれば、`host.wslc.internal` でホストの `127.0.0.1` に接続できます。
- ライフサイクルは、ユーザーごとのデーモンを通して動きます。デーモンは MXC のネイティブモジュールのフォルダーから起動し、すべてのクライアントの要求を処理し、コンテナーを 1 つも持たず要求も処理しない状態が 300 秒続くと終了します。Rust のプログラムには、デーモンとプロキシのイメージを隣に置く必要があります。
- プロビジョニングが終わったらすぐにコンテナー ID を保存し、`finally` ブロックでプロビジョニングを解除してください。新しいコンテナーを作る前には、異常終了した実行が残したコンテナーを削除してください。

## 次のラボ

- [L300-04](../L300-04-linux-backends/README.ja.md)：Linux のバックエンド（Bubblewrap と LXC）。
- [L400-01](../L400-01-agent-tool-sandbox/README.ja.md)：AI エージェントのシェルコマンドを MXC で実行する。
- [L400-02](../L400-02-mcp-server-sandbox/README.ja.md)：ローカルの MCP サーバーをコンテナーで動かす。

## 検証の記録

| 項目 | 値 |
|---|---|
| 日付 | 2026-12-24 |
| Windows | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64。WSL 3.1.0.0、カーネル 6.18.64.2-1。Node.js 24.24.0。.NET SDK 10.0.405。プログラムの `RollForward` が `Major` なので、.NET 10.0.16 で動いた。`wxc-exec` はリリースの v1.3.0 x64 で、隣に `wslcsdk.dll`、`wxc-wslc-daemon.exe`、`mxc-wslc-gateway.tar` がある |
| イメージ | `alpine:latest` と `curlimages/curl:latest` を、前提条件のコマンドで両方のストアに入れた（37.5 秒）。`python:3.12-alpine` はどちらにもない |
| Windows の Rust | GitHub Actions（`windows-latest`、イメージ `windows-2025-vs2026` のバージョン 20261213.340.1、Rust 1.100.1、`x86_64-pc-windows-msvc`）でビルドし、上の PC で `verify.mjs --rust-exe` を使って実行した。その PC ではビルドしていない。ビルドは `target\debug\build` に `wslcsdk.dll` と `mxc-wslc-gateway.tar` を置き、その SHA-256 はリリースの zip のものと同じだった。`wxc-wslc-daemon.exe` はビルドされなかった。検証スクリプトが、3 つのファイルを `wxc-exec` のフォルダーからコピーした |
| Linux | WSL2 の Ubuntu 24.04.1、カーネル 6.18.64.2-microsoft-standard-WSL2。Node.js 24.13.1、.NET SDK 10.0.107、Rust 1.100.1 |
| SDK | `@microsoft/mxc-sdk` 1.3.0、`Microsoft.Mxc.Sdk` 1.3.0、`mxc-sdk` 1.3.0 |
| 検証スクリプト | Windows：28 件成功、注記 3 件（3 つの言語で 117 秒）。実行中の CPU 使用率（`\Processor(_Total)\% Processor Time`、5 秒ごと）は 14〜53% だった。Linux：6 件成功（65 秒） |
| 変更したプログラムと記録 | 実際の実行の記録を変更し、コンテナーを動かさずにスクリプトを確かめた。Windows の 18 件と Linux の 5 件の変更は、どれも、そのためのチェックが想定どおりの理由で検出した。Windows の記録のうち 2 件は、実際に失敗した実行のもの。`HttpClient` の既定の設定を使った C# のプログラム（コンテナーは答えの 15.6 秒後に終わった）と、`wxc-wslc-daemon.exe` のない Rust のプログラムである。通るべき変更（別の時間、コンテナー ID、プロキシのアドレス。CRLF で終わるメッセージ）は、それぞれのシステムで 1 件ずつ通った |
| 時間 | 手順 2、3、4、手順 4 の答え、続いてプロビジョニング、開始、停止、2 回目の開始、プロビジョニング解除の順の秒数。TypeScript：6.9、5.0、7.7、6.2、0.6、0.2、10.1、0.2、0.4。C#：5.5、4.5、6.0、5.3、0.7、0.3、10.1、0.2、0.4。Rust：5.4、4.1、5.6、4.9、0.5、0.2、10.1、0.2、0.4。デーモンはすでに動いていた。先にデーモンを起動する必要があったときは、プロビジョニングに 2〜9 秒かかった |
| デーモン | 4 つのクライアントのそれぞれから起動し、手順 3 の表のフォルダーから起動することを確かめた。検証の実行では、`wxc-exec` がプロビジョニングした残りのコンテナーがデーモンを起動し、3 つのプログラムはどれもそのデーモンを使った。このラボの手順 4 の後、デーモンは、手順が終わってから 314〜321 秒後に自分で終了し、`daemon.json` を削除した |
| 実施場所 | このガイドで使った PC と、その WSL2。CI では実行していない |
| 検証していないこと | ブリッジのネットワークと独自のプロキシ。コンテナーのライフサイクルでのポートマッピング。プロキシのイメージがないストア（MXC が `mxc-wslc-gateway.tar` を取り込む場合）。ストアの削除。インターネットに接続できない状態での手順 9。WSLc が使えないホストと、`wslc` の機能なしでビルドした Rust。ARM64 の Windows と、26300 以外のビルドの Windows。複数のデーモンのスロット |
