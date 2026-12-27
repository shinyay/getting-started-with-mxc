# MXC の環境の準備

[English](../en/05-setup.md) | 日本語

> **レベル：** L100 · **読む時間：** 約 25 分 · **対象：** MXC v1.3.0（2026-12-19 リリース）

このページでは、Windows か Linux のコンピューターを、このガイドのラボのために準備します。ホストで MXC を動かせるかを確かめ、SDK か実行ツールを入れ、MXC が封じ込めたコマンドを実行できることを確かめます。このガイドには macOS のラボがないので、macOS は短い注記にだけ出てきます。

<!-- figure:F05 -->
![図 F05：4 つの手順で、ラボを動かすホストを準備する](../../assets/figures/ja/setup-steps.svg)

<details>
<summary>図 F05 の説明</summary>

4 つの手順を左から右へ進み、最後に最初のラボへ進める状態になる流れの図。Windows の項目と Linux の項目は、Windows か Linux の見出しを付けた、それぞれの区分の色の小箱に入れた。手順 1 は主な前提を確かめる。Windows では、ProcessContainer は 24H2 ならビルド 26100.9278 以上、WSLc は WSL 3.0.5 以上。Linux（Bubblewrap）では、bwrap 0.5.0 以上が要り、プロキシだけのモードとファイアウォールで強制するモードでは、slirp4netns などのツールも要る。規則もプロキシもなく、外向きの通信を拒否するだけのポリシーには、どれも要らない。手順 2 は、必要なら SDK を入れる。TypeScript は Node.js 24 以上、C# は .NET 8 以上、Rust は一部のバックエンドに feature が必要。Linux の小箱に、Rust は pkg-config と OpenSSL のヘッダーも要ると書いた。手順 3 では、実行ツールを必要なら入手する。リリースの zip を取り、公開の SHA-256 と照合し、SDK も使うなら同じリリースにそろえる。Linux の小箱に、zip の lxc-exec には chmod +x が必要と書いた。手順 4 は動くことを確かめる。Windows の小箱は ProcessContainer の対応確認の wxc-exec.exe --probe、Linux の小箱は lxc-exec --available-backends（使えるバックエンドの一覧）で、どちらもワークロードは起動しない。または SDK で確かめ、許可と拒否を 1 つずつ試す。下の赤い帯は ProcessContainer が動く場所で、最低ビルド以上で、ネイティブのプロセスのセキュリティ環境（PSEC）が有効な Windows 11 では動く（本ガイドの PC は 26H2、ビルド 26300.10191）。検証した GitHub ホストの windows-latest（イメージ windows-2025-vs2026）では、2026-12-21 に、ビルドは成功したが、SDK は ProcessContainer を利用できないと判定した。

</details>
<!-- /figure:F05 -->

## MXC の 2 つの使い方

MXC は、SDK からも実行ツールからも使えます（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L61-L79)）。

| | SDK | 実行ツール |
|---|---|---|
| 何か | アプリが呼び出すライブラリ | リクエストの JSON ファイルを実行する、コマンドラインのプログラム |
| 入手先 | npm、NuGet、crates.io | 各 GitHub リリースのアセット `mxc-release-binaries.zip` |
| 名前 | `@microsoft/mxc-sdk`、`Microsoft.Mxc.Sdk`、`mxc-sdk` | `wxc-exec.exe`（Windows）、`lxc-exec`（Linux）、`mxc-exec-mac`（macOS） |
| 用途 | ワークロードを実行するアプリやエージェント | リクエストのテストや、SDK をアプリに組み込めない場合 |
| このガイドのラボ | [L100-03](../../workshops/L100-03-sdk-quickstart/README.ja.md) と、L200〜L400 のほとんどのラボ | [L100-01](../../workshops/L100-01-run-with-wxc-exec/README.ja.md) と、ほかのラボでの手早い実験 |

どちらも、MXC のリポジトリのクローンは要りません。Node.js と .NET のパッケージにはネイティブのランタイムのアセットが含まれ、Rust のクレートは SDK、エンジン、選んだバックエンドをアプリに組み込んでビルドします（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L63-L74)）。両方を使うときは、SDK のパッケージと同じリリースの実行ツールを使ってください（[MXC のリリース](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/releases)）。

GitHub Copilot から MXC を使うなら、どちらも要りません。GitHub Copilot のローカルサンドボックスは、MXC を基盤にしています（[GitHub Changelog、2026-10-07](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/)）。これは [06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md) と、ラボ [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.ja.md) で扱います。

## 手順 1：ホストを確かめる

### Windows

Windows の既定のバックエンドである ProcessContainer と、IsolationSession には、Windows 11 の最低ビルドがあります（[os-version-support.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L7-L12)）。

| Windows 11 のリリース | ProcessContainer（プロセスの分離） | IsolationSession（セッションの分離） |
|---|---|---|
| 24H2 | 26100.9278 | 26100.9550 |
| 25H2 | 26200.9278 | 26200.9550 |
| 26H2 | 26300.9550 | 26300.9550 |
| 26H1 | 28000.2804 | 28000.3086 |

ビルドは、次のどちらかのコマンドで確かめます。

```powershell
cmd /c ver
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion' | Select-Object DisplayVersion, CurrentBuild, UBR
```

このガイドで使った PC での出力：

```text
Microsoft Windows [Version 10.0.26300.10191]

DisplayVersion CurrentBuild   UBR
-------------- ------------   ---
26H2           26300        10191
```

ビルドは、`CurrentBuild` と `UBR` をドットでつないだもので、この PC では 26300.10191 です。26300.9550 以上なので、この PC はどちらの列も満たしています。

ビルドを満たすだけでは、IsolationSession は使えません。Windows がそのデバイスで分離セッションを有効にしている必要があり、これは MXC にはできません。また、分離セッションを作るプロセスは、Windows に対話的にサインインした状態で動いている必要があります。ユーザーがサインインしているかどうかにかかわらず動くスケジュールされたタスクや、Windows がサービスを動かす Session 0 では、この条件を満たしません（[availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L10-L27)）。実行時に確かめる方法は、[手順 4](#手順-4mxc-が動くことを確かめる) で説明します。

WSL を通して Linux のコンテナーを動かす WSLc には、WSL 3.0.5 以降が必要です（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L57-L72)）。

```powershell
wsl --update
wsl --version
```

このガイドで使った PC では、出力の 1 行目は `WSL version: 3.1.0.0` でした。

> [!NOTE]
> ProcessContainer を使うには、Windows がプロセスのセキュリティ環境（PSEC）にネイティブで対応している必要があります（[Rust の API リファレンス](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L207-L214)）。PSEC が使えないと、MXC は ProcessContainer のリクエストを、コンテナーを作る前に拒否します（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L283-L286)）。GitHub Actions の `windows-latest` ランナー（Windows Server 2025、イメージは `windows-2025-vs2026`）では、Rust の SDK の `platform_support()` が、`supported: false` と、理由 `No supported Windows containment backend is available; ProcessContainer requires PSEC` を返しました（2026-12-21）。Rust の API リファレンスは、この対応状況を参考の情報としています。同じイメージで、Node.js の SDK は `hyperlight` と `wslc` を、.NET の SDK は `wslc` を挙げたので、どちらもホストが対応していると報告しました。その後、ProcessContainer のワークロードは、`backend_unavailable` とメッセージ `Windows ProcessContainer is unavailable: PSEC is not enabled` で失敗しました（2026-12-24、ラボ [L300-05](../../workshops/L300-05-policy-tests/README.ja.md#7-チェックを実行できないとき)）。ProcessContainer のワークロードを実行する前に、ホストが対応しているかだけでなく、一覧に `processcontainer` があるかを確かめてください。こうしたランナーは Windows のコードのビルドに使い、ProcessContainer のワークロードは、上の条件を満たす Windows 11 の PC で実行してください。

### Linux

Linux の既定のバックエンドである Bubblewrap は、Linux のユーザー名前空間を使い、root 権限もコンテナーのランタイムも必要としません（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L5-L10)）。必要なものは次のとおりです（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L24-L47)）。

- x86-64 か AArch64 の、Linux カーネル 3.8 以降。呼び出し元が root なら 5.3 以降
- Bubblewrap（`bwrap`）0.5.0 以降。読み取り専用で許可したパスの下にある、まだ存在しないパスを拒否するには、0.11.0 以降と、特権なしで使える OverlayFS が必要です。

Bubblewrap は、ポリシーを次の 3 つの通信モードのどれかで動かします（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L837-L843)）。

- **隔離：** `egress.default` が `"deny"` で、規則がなく、実行時のネットワークプロキシも使わない場合。`network` セクションがなく、実行時のネットワークプロキシも指定しないリクエストも、このモードで動きます（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L855-L857)）。Bubblewrap は `--unshare-net` を付けるだけなので、ほかに何も要りません。
- **プロキシだけ：** 規則のない同じ `"deny"` に、実行時のネットワークプロキシ（`runtimeConfig.networkProxy`）を組み合わせた場合。実行時のプロキシは、この組み合わせでだけ受け付けられます（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L910-L913)）。プロキシのホストには `127.0.0.1` か `localhost` を指定してください。Bubblewrap は `[::1]` を受け付けません（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L980-L983)）。
- **ファイアウォールで強制：** 実行時のプロキシを使わず、外向きの規則があるか、`egress.default` が `"allow"` の場合。

プロキシだけのモードと、ファイアウォールで強制するモードには、さらに `slirp4netns`、iproute2、util-linux、iptables が必要です。また、`nf_conntrack` が実行中のカーネルに組み込まれているか、モジュールとして読み込まれている必要があります（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L65-L97)）。Debian と Ubuntu では、次のコマンドで入れます。1 行目が Bubblewrap、2 行目がこれらのツールです。

```bash
sudo apt install bubblewrap
sudo apt install slirp4netns util-linux iptables iproute2
```

この 2 つのモードでは、`iptables` と `ip6tables` の両方で、`nf_tables` バックエンドを使うことが推奨されています。Debian 10 以降と Ubuntu 20.10 以降では、これが既定です。`iptables-legacy` を使うホストでは、root で実行するときなど、ロックファイル `/run/xtables.lock` に書き込める場合を除き、MXC はこれらのモードの実行を拒否します（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L98-L110)）。`nf_conntrack` がカーネルのモジュールとして提供されている場合は、ワークロードを動かす前に読み込んでおいてください。特権のない Bubblewrap は、必要になった時点では読み込めません（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L65-L71)）。

バージョンを確かめます。

```bash
uname -r
bwrap --version
slirp4netns --version | head -n 1
iptables --version
```

このガイドで使った PC の、WSL2 の Ubuntu 24.04.1 での出力：

```text
6.18.64.2-microsoft-standard-WSL2
bubblewrap 0.9.0
slirp4netns version 1.2.1
iptables v1.8.10 (nf_tables)
```

この WSL2 のカーネルでは、`nf_conntrack` はモジュールではなく、カーネルに組み込まれています（`/lib/modules/$(uname -r)/modules.builtin` に載っています）。

Linux のもう 1 つのバックエンドである LXC には、LXC 5.0 以降が必要です。ネットワークを使わないポリシーでなければ、root 権限も必要です（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L37-L45)）。LXC はラボ [L300-04](../../workshops/L300-04-linux-backends/README.ja.md) で扱います。

### macOS

macOS のバックエンドである Seatbelt には、macOS 15（Sequoia）以降が必要です。「root も、デーモンも、インストールも不要」とされています（[Seatbelt のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L15)）。v1.3.0 のリリースの zip では、macOS の実行ツール `mxc-exec-mac` は `arm64` フォルダーにだけあります。このガイドでは、macOS で何も検証していません。

## 手順 2：SDK を入れる

使う言語の SDK を入れます。SDK を使うラボは、どれも 3 つの言語で同じことをします。

| SDK | コマンド | 要件 |
|---|---|---|
| TypeScript | `npm install @microsoft/mxc-sdk` | Node.js 24 以降。Windows でネイティブの stdio の受け渡しを使うには、24 系なら 24.21.0 以降、または 26.8.0 以降が必要です（[Node SDK の README](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/README.md?plain=1#L18-L24)）。Linux では C++ のビルドツールも必要です（下を参照）。 |
| C# | `dotnet add package Microsoft.Mxc.Sdk` | パッケージの対象は `net8.0` と `net10.0` です。.NET 8 か .NET 9 を対象にするアプリは、.NET 8 のアセンブリを使います（[.NET SDK の README](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/README.md?plain=1#L17-L22)）。Microsoft Learn のクイックスタートは、.NET 8 SDK 以降を求めています。 |
| Rust | `cargo add mxc-sdk` | 安定版の Rust のツールチェーン。Windows では MSVC のビルドツールも必要です（[クイックスタート](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/quickstart)）。Linux では `pkg-config` と OpenSSL のヘッダーも必要です（下を参照）。 |

このガイドでは、3 つのパッケージともバージョン 1.3.0 を使い、このページの出力もこのバージョンのものです。同じバージョンを入れるには、コマンドにバージョンを加えます：`npm install @microsoft/mxc-sdk@1.3.0`、`dotnet add package Microsoft.Mxc.Sdk --version 1.3.0`、`cargo add mxc-sdk@1.3.0`。

### Linux の TypeScript：先に C++ のビルドツールを入れる

`@microsoft/mxc-sdk` 1.3.0 は `node-pty` 1.1.0 に依存しています（[package.json](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/package.json#L69-L72)）。`node-pty` の npm パッケージには Windows と macOS 向けのビルド済みのバイナリしかないため、Linux ではインストールスクリプトが `node-gyp` でビルドします（[node-pty の package.json](https://github.com/microsoft/node-pty/blob/v1.1.0/package.json#L41)）。このビルドには、Python 3、`make`、C++ のコンパイラーが必要です（[node-pty の README](https://github.com/microsoft/node-pty/blob/v1.1.0/README.md?plain=1#L83-L91)）。C++ のコンパイラーがないと、インストールは ``gyp ERR! stack Error: `make` failed with exit code: 2`` で止まります。Debian と Ubuntu では、SDK を入れる前にツールを入れておきます。

```bash
sudo apt install build-essential python3
```

SDK が `node-pty` を読み込むのは、Windows の ProcessContainer で端末を開くときだけです（[container.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/container.ts#L463-L467)、[process-container-pty.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/bindings/process-container-pty.ts#L21-L29)）。そのため Linux では、`npm install --ignore-scripts`（または `npm ci --ignore-scripts`）でビルドを省くこともできます。ただし、この場合はほかのパッケージのインストールスクリプトもすべて実行されません。MXC の文書には、`node-pty` についての記述がありません。2026-12-23 に Ubuntu 24.04 で見つけました。詳しくはラボ [L200-04](../../workshops/L200-04-ways-to-run/README.ja.md#前提条件) にあります。

### Rust：バックエンドはビルド時の feature で選ぶ

Rust のクレートは、バックエンドをアプリに組み込んでコンパイルします。WSLc と IsolationSession には `wslc` と `isolation_session` の feature が必要で（[クレートの README](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/README.md?plain=1#L204-L210)）、既定の feature は空です（[Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L43-L57)）。IsolationSession のバックエンドを含めずにビルドすると、どのホストでも分離セッションは使えないと報告されます（[availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L26-L27)）。両方のバックエンドを含めるには、次のようにします。

```bash
cargo add mxc-sdk@1.3.0 --features wslc,isolation_session
```

`wslc` の feature は、アプリのビルド中に WSLC SDK のパッケージを取得し、`wslcsdk.dll` を Cargo の出力フォルダーにコピーします。環境変数 `WSLC_SDK_PATH` がコピーを指していなければパッケージをダウンロードし、ダウンロードに失敗すると、クレートに含まれるコピーを使います（[build_wslc_common.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/build/build_wslc_common.rs#L4-L16)）。WSLc は、実行ファイルのフォルダーから DLL を読み込みます。そのため、実行ファイルを別の場所にコピーするときは、DLL もその隣に置く必要があります（[lib.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/lib.rs#L57-L61)、[wslc_bindings.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/wslc_bindings.rs#L124-L129)）。

Rust 1.100.1 では、DLL が実行ファイルの隣に置かれません。ビルドスクリプトは、`OUT_DIR` から 3 階層上がって出力フォルダーを見つけます（[build_wslc_common.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/build/build_wslc_common.rs#L112-L118)）。これは、MXC のリポジトリが自身の開発と CI のために固定している Rust 1.93 では正しく動きます（[rust-toolchain.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/rust-toolchain.toml#L28-L29)）。Rust 1.100.1 では `OUT_DIR` が 1 階層深くなるため、DLL は `target\debug\build`（または `target\release\build`）に置かれ、プログラムの一覧に `wslc` が出ません。ビルドした後に、DLL を実行ファイルの隣にコピーしてください。

```powershell
Copy-Item target\debug\build\wslcsdk.dll target\debug\
```

2026-12-21 に GitHub Actions で確かめました。Rust 1.93.1 では、DLL は `target\release` にありました。Rust 1.100.1 では、`target\release\build` と `target\debug\build` にありました。どの場合も、リリースの zip の `x64\wslcsdk.dll` と同じファイルでした。

実行ファイルの隣には、さらに 2 つのファイルが必要です。MXC は組み込みプロキシを起動するとき、ワンショットの実行でもライフサイクルでも、プロキシのイメージがストアになければ、このフォルダーの `mxc-wslc-gateway.tar` から取り込みます（[egress_gateway.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/egress_gateway.rs#L577-L614)）。コンテナーのライフサイクルには、`wxc-wslc-daemon.exe` も必要です。デーモンが動いていなければ、SDK は実行ファイルのフォルダーからデーモンを起動します（daemon_client.rs の [`DaemonClient::connect`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_client.rs#L290-L336) と [`daemon_exe_path`](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_client.rs#L726-L742)）。ビルドスクリプトは tar を DLL と同じ方法でコピーし（[build_wslc_gateway_image.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/build/build_wslc_gateway_image.rs#L42-L49)）、Rust 1.100.1 では tar も `target\debug\build` にありました。デーモンは `mxc-sdk` パッケージのバイナリで（[Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L38-L41)）、アプリがこのクレートに依存していても、Cargo はデーモンをビルドしません。2 つのファイルを、`wxc-exec.exe` のフォルダー（[手順 3](#手順-3実行ツールを入手する)）からコピーしてください。クレートと同じリリースのファイルを使います。動いているデーモンと制御プロトコルのバージョンが違うと、クライアントはそのデーモンを使わずにエラーにするからです（[daemon_client.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/daemon_client.rs#L308-L315)）。

```powershell
$release = Split-Path (Get-Command wxc-exec.exe).Source
Copy-Item "$release\wxc-wslc-daemon.exe", "$release\mxc-wslc-gateway.tar" target\debug\
```

デーモンのファイルがなく、デーモンも動いていなければ、ワンショットの実行は動きますが、プロビジョニングは `backend_unavailable` で失敗します。2026-12-24 に、GitHub Actions でビルドした Rust のプログラムで確かめました。メッセージはラボ [L300-03](../../workshops/L300-03-wslc/README.ja.md#手順が失敗したとき) にあります。npm と NuGet のパッケージでは、3 つのファイルがすべてネイティブライブラリの隣に入っています。

### Linux の Rust：先に OpenSSL を入れる

`mxc-sdk` 1.3.0 は、どの feature を選んでも、`native-tls` と、`native-tls` の feature を有効にした `ureq` に依存します（[Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L70)、[Cargo.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/Cargo.toml#L83)）。Linux の `native-tls` は OpenSSL を使うので、ビルドには `pkg-config` と OpenSSL のヘッダーが必要です。これらがないと、`cargo build` は次のエラーで止まります（抜粋）。

```text
error: failed to run custom build command for `openssl-sys v0.9.119`
...
  Could not find directory of OpenSSL installation, and this `-sys` crate cannot
  proceed without this knowledge. If OpenSSL is installed and this crate had
  trouble finding it,  you can set the `OPENSSL_DIR` environment variable for the
  compilation process.
...
  It looks like you're compiling on Linux and also targeting Linux. Currently this
  requires the `pkg-config` utility to find OpenSSL but unfortunately `pkg-config`
  could not be found. If you have OpenSSL installed you can likely fix this by
  installing `pkg-config`.
```

Debian と Ubuntu では、ビルドの前に入れておきます。

```bash
sudo apt install pkg-config libssl-dev
```

クレートの README には、このことが書かれていません。MXC の文書では、同じパッケージが Windows 365 for Agents のバックエンドと Hyperlight のガイドに出てきます（[W365 のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/w365agents/w365agents-backend.md?plain=1#L226-L229)、[Hyperlight のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L17)）。2026-12-21 に Ubuntu 24.04 で見つけました。

## 手順 3：実行ツールを入手する

各リリースには、`mxc-release-binaries.zip` というアセットが 1 つあります。v1.3.0 では、ファイルは 552,713,152 バイトで、SHA-256 ダイジェストは `229db137ec54987938974f287680d406e8e0e76633141b220847ee4e1961c596` です（[v1.3.0 のリリース](https://github.com/microsoft/mxc/releases/tag/v1.3.0)）。zip には `x64` と `arm64` のフォルダーがあります。このガイドで使うファイルは次のとおりです。

| ファイル | フォルダー | 何か |
|---|---|---|
| `wxc-exec.exe` | `x64`、`arm64` | Windows の実行ツール |
| `lxc-exec` | `x64`、`arm64` | Linux の実行ツール |
| `mxc-exec-mac` | `arm64` | macOS の実行ツール |
| `wslcsdk.dll`、`wxc-wslc-daemon.exe`、`mxc-wslc-gateway.tar` | `x64`、`arm64` | `wxc-exec.exe` が WSLc で使うファイル |
| `mxc-diagnostic-console.exe` | `x64`、`arm64` | MXC の診断をリアルタイムで表示するコンソール（[診断のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L14)） |

`symbols` フォルダーにはデバッグシンボルがあり、サイズの大半を占めます。展開すると `x64` は 1.5 GB で、`symbols` を除くと 137 MB です。SDK を入れても、実行ツールは `PATH` に追加されません。フルパスで実行するか、フォルダーを自分で `PATH` に追加してください（[MXC のリリース](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/releases)）。

TypeScript の SDK を入れたなら、実行ツールはすでに手元にあります。npm のパッケージの `node_modules/@microsoft/mxc-sdk/bin/x64` と `bin/arm64` に実行ツールが入っていて、Node の SDK は自分でそれを実行します。たとえば Windows の `getPlatformSupport()` は、`wxc-exec --probe` を実行します（[platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L152-L161)、[platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L1094-L1100)）。バージョン 1.3.0 では、npm のパッケージの `wxc-exec.exe` と `lxc-exec` は、リリースの zip のものと SHA-256 ダイジェストが同じで、`lxc-exec` にはすでに実行権限が付いていました（2026-12-21 に確認）。.NET のパッケージにはネイティブのライブラリと WSLc のためのファイルが入っていますが、実行ツールは入っていません。Rust のクレートには、どれも入っていません。以下の手順は、どの言語でも同じになるように、リリースの zip を使います。

Windows では、PowerShell で次のように実行します。ARM64 の PC では、`x64` の代わりに `arm64` を使ってください。

```powershell
curl.exe -fLO https://github.com/microsoft/mxc/releases/download/v1.3.0/mxc-release-binaries.zip
(Get-FileHash mxc-release-binaries.zip -Algorithm SHA256).Hash
New-Item -ItemType Directory -Force "$HOME\mxc\v1.3.0" | Out-Null
tar -xf mxc-release-binaries.zip -C "$HOME\mxc\v1.3.0" --exclude 'x64/symbols' x64
$env:Path = "$HOME\mxc\v1.3.0\x64;$env:Path"
```

ハッシュを、上のダイジェストと比べてください。最後の行は、今の PowerShell のセッションでだけ、フォルダーを `PATH` に追加します。

Linux では、次のように実行します。ARM64 のホストでは `x64` の代わりに `arm64` を使い、`unzip` がなければ先に入れてください。

```bash
curl -fLO https://github.com/microsoft/mxc/releases/download/v1.3.0/mxc-release-binaries.zip
sha256sum mxc-release-binaries.zip
mkdir -p ~/mxc/v1.3.0
unzip -q mxc-release-binaries.zip 'x64/lxc-exec' -d ~/mxc/v1.3.0
chmod +x ~/mxc/v1.3.0/x64/lxc-exec
export PATH="$HOME/mxc/v1.3.0/x64:$PATH"
```

`chmod` を省かないでください。zip には `lxc-exec` が実行可能であることが記録されていないので、`unzip` の後のモードは `-rw-rw-r--` になり、実行すると `Permission denied` と終了コード 126 で失敗します（2026-12-21 に確認）。

## 手順 4：MXC が動くことを確かめる

### 実行ツールに聞く

Windows では、`wxc-exec.exe --probe` が、このホストがネイティブの ProcessContainer に対応しているかを確かめ、ワークロードを起動せずに JSON を出力します。リクエストのファイルも渡すと、ProcessContainer がそのリクエストを強制できない場合に、終了コード 1 で終わります（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L170-L171)）。

```powershell
wxc-exec.exe --probe
```

このガイドで使った PC での出力：

```json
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

まず、次の 3 つのフィールドを見ます。

- `tier` は `base-container` です。v1.1.0 以降、現在の実行が報告する階層はこれだけです（[v1.1.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.1.0)、[Node SDK の型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L381-L392)）。
- `warnings` は空なので、MXC はこのホストに問題を見つけていません。
- `isolationSessionAvailable` は `true` なので、このホストでは IsolationSession を実行できます（[availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L41-L44)）。

Linux では、`lxc-exec --available-backends` が、使えるバックエンドを JSON で出力し、ワークロードを実行せずに終わります。ホストがプロキシだけを通す外向きの通信を強制できるとき、Bubblewrap は `proxyEnforcement` のケーパビリティを報告します（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1106-L1114)）。

```bash
lxc-exec --available-backends
```

このガイドで使った PC の WSL2 での出力です。LXC は入れていません。

```json
[
  {
    "backend": "bubblewrap",
    "capabilities": [
      "proxyEnforcement"
    ]
  }
]
```

### SDK に聞く

コードから同じことを確かめるには、各 SDK の 2 つの呼び出しを使います。MXC がこのホストに対応しているかを返すプラットフォームの対応と、このホストで使えるバックエンドを一覧にするバックエンドの検出です（[availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L35-L39)）。各バックエンドには、その階層とケーパビリティ（このホストで対応しているオプションの機能）が付いています（[Node SDK の型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L9-L41)）。次のプログラムは、その両方を出力します。`mxc-check` という名前のフォルダーを作り、その中で、使う言語のコマンドを実行してください。コマンドは、PowerShell と bash のどちらでも動きます。

#### TypeScript

```bash
mkdir node
cd node
npm init -y
npm pkg set type=module
npm install @microsoft/mxc-sdk@1.3.0
```

次の内容を `check-host.ts` として保存します。

```typescript
import { getAvailableBackends, getPlatformSupport } from '@microsoft/mxc-sdk/v1';

const support = getPlatformSupport();
console.log(`supported: ${support.isSupported}`);
if (support.reason) console.log(`reason: ${support.reason}`);
for (const backend of getAvailableBackends()) {
  const capabilities = backend.capabilities.join(', ') || '-';
  console.log(`${backend.backend} (tier: ${backend.tier ?? '-'}) capabilities: ${capabilities}`);
}
```

`node check-host.ts` で実行します。Node.js 24 は、型を取り除くだけで動く構文（erasable syntax）だけを使った TypeScript のファイルなら、型検査をせずに、型を取り除いて実行します（[Node.js: TypeScript](https://nodejs.org/docs/latest-v24.x/api/typescript.html)）。Microsoft Learn のクイックスタートは代わりに `npx tsx` を使っていて、それでも動きます。

Windows の場合：

```text
supported: true
processcontainer (tier: base-container) capabilities: captureDenials, filesystemDeniedPaths, filesystemEnumeratePaths, ingressHostLoopbackAllow, identitylessLoopbackProxy
wslc (tier: -) capabilities: -
isolation_session (tier: -) capabilities: -
hyperlight (tier: -) capabilities: -
```

Linux の場合：

```text
supported: true
bubblewrap (tier: -) capabilities: proxyEnforcement
```

#### C#（.NET）

```bash
dotnet new console -n CheckHost -o dotnet
cd dotnet
dotnet add package Microsoft.Mxc.Sdk --version 1.3.0
```

`Program.cs` を次の内容に置き換えます。

```csharp
using Microsoft.Mxc.Sdk.V1;

var support = MxcPlatform.GetPlatformSupport();
Console.WriteLine($"supported: {support.IsSupported}");
if (support.Reason is not null) Console.WriteLine($"reason: {support.Reason}");
foreach (var backend in MxcPlatform.GetAvailableBackends())
{
    var capabilities = backend.Capabilities.Count > 0 ? string.Join(", ", backend.Capabilities) : "-";
    Console.WriteLine($"{backend.Backend} (tier: {backend.Tier?.ToString() ?? "-"}) capabilities: {capabilities}");
}
```

`dotnet run` で実行します。C# は列挙値の名前を出力するので、TypeScript とは文字列が違いますが、内容は同じです。

Windows の場合：

```text
supported: True
ProcessContainer (tier: BaseContainer) capabilities: CaptureDenials, FilesystemDeniedPaths, FilesystemEnumeratePaths, IngressHostLoopbackAllow, IdentitylessLoopbackProxy
Wslc (tier: -) capabilities: -
IsolationSession (tier: -) capabilities: -
Hyperlight (tier: -) capabilities: -
```

Linux の場合：

```text
supported: True
Bubblewrap (tier: -) capabilities: ProxyEnforcement
```

#### Rust

```bash
cargo new rust --name check-host
cd rust
cargo add mxc-sdk@1.3.0
```

`src/main.rs` を次の内容に置き換えます。

```rust
use mxc_sdk::v1;

fn main() {
    let support = v1::platform_support();
    println!("supported: {}", support.is_supported);
    if let Some(reason) = &support.reason {
        println!("reason: {reason}");
    }
    for backend in v1::available_backends() {
        let capabilities: Vec<String> = backend.capabilities.iter().map(|c| format!("{c:?}")).collect();
        let capabilities = if capabilities.is_empty() { "-".to_string() } else { capabilities.join(", ") };
        let tier = backend.tier.as_deref().unwrap_or("-");
        println!("{} (tier: {tier}) capabilities: {capabilities}", backend.backend);
    }
}
```

`cargo run` で実行します。

Windows で、既定の feature の場合：

```text
supported: true
processcontainer (tier: base-container) capabilities: CaptureDenials, FilesystemDeniedPaths, FilesystemEnumeratePaths, IngressHostLoopbackAllow, IdentitylessLoopbackProxy
```

Windows で、`wslc` と `isolation_session` の feature を有効にし、`wslcsdk.dll` を実行ファイルの隣にコピーした後：

```text
supported: true
processcontainer (tier: base-container) capabilities: CaptureDenials, FilesystemDeniedPaths, FilesystemEnumeratePaths, IngressHostLoopbackAllow, IdentitylessLoopbackProxy
wslc (tier: -) capabilities: -
isolation_session (tier: -) capabilities: -
```

Linux の場合：

```text
supported: true
bubblewrap (tier: -) capabilities: ProxyEnforcement
```

#### 結果の読み方

- `supported: true` は、MXC がこのホストに対応していることを示します。`false` のときは、`reason` の行に理由が出ます。
- TypeScript と C# の Windows の一覧には、4 つのバックエンドがあります。`isolation_session` があるのは、この PC が[手順 1](#手順-1ホストを確かめる) の条件を満たしているからで、`wslc` があるのは WSL が十分に新しいからです。`hyperlight` も出ていますが、これは開発用の契約と明示的な許可が必要な、実験的なバックエンドです（[03 封じ込め方式の選び方](03-choosing-containment.md#実験的なバックエンド)）。
- Rust の一覧が短いのは、Rust のクレートには feature を有効にしたバックエンドしか含まれず、`wslc` には実行ファイルの隣の `wslcsdk.dll` も必要だからです。[Rust：バックエンドはビルド時の feature で選ぶ](#rustバックエンドはビルド時の-feature-で選ぶ)を参照してください。
- Linux では、この WSL2 のディストリビューションに LXC を入れていないので、Bubblewrap だけが出ています。

ほかの確認の方法は [02 基本概念](02-core-concepts.md#実行する前の確認) で説明していて、ラボ [L200-05](../../workshops/L200-05-pre-run-checks/README.ja.md) で詳しく使います。

### 封じ込めたコマンドを実行する

Windows では、「MXC とは」のページの[最初の例](01-what-is-mxc.md#最初の例)のリクエストを実行します。許可したフォルダーを読み、別のフォルダーに書き、読み取り専用のフォルダーへの書き込み、許可していないファイルの読み取り、インターネットへの接続が拒否されることを示します。

Linux では、Bubblewrap で同じことをします。フォルダーを準備します。

```bash
mkdir -p /tmp/mxc-lab/input /tmp/mxc-lab/output
echo "hello from the input folder" > /tmp/mxc-lab/input/hello.txt
echo "top secret" > /tmp/mxc-lab/secret.txt
cd /tmp/mxc-lab
```

次のリクエストを `policy.json` として保存します。

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "process": {
    "commandLine": "cat /tmp/mxc-lab/input/hello.txt",
    "cwd": "/tmp/mxc-lab/output",
    "timeout": 30000
  },
  "filesystem": {
    "readonlyPaths": ["/tmp/mxc-lab/input"],
    "readwritePaths": ["/tmp/mxc-lab/output"]
  },
  "network": {
    "egress": { "default": "deny" }
  }
}
```

実行します。

```bash
lxc-exec policy.json
```

`lxc-exec` には、コマンドラインを置き換えるオプションがありません。下の表のほかの行を試すには、`policy.json` の `commandLine` を変えて、もう一度実行してください。2026-12-21 に、WSL2（Ubuntu 24.04.1）で MXC v1.3.0 を使った結果は次のとおりです。

| `commandLine` | ポリシーの内容 | 出力 | 終了コード |
|---|---|---|---|
| `cat /tmp/mxc-lab/input/hello.txt` | 読み取り専用で許可 | `hello from the input folder` | 0 |
| `touch /tmp/mxc-lab/output/result.txt` | 読み書き可能で許可 | （なし。ファイルが作られる） | 0 |
| `touch /tmp/mxc-lab/input/hello.txt` | 読み取り専用なので、書き込みは拒否 | `touch: cannot touch '/tmp/mxc-lab/input/hello.txt': Read-only file system` | 1 |
| `cat /tmp/mxc-lab/secret.txt` | 許可していないので拒否 | `cat: /tmp/mxc-lab/secret.txt: No such file or directory` | 1 |
| `curl -sS -m 8 -o /dev/null https://example.com` | 外向きの通信を拒否 | `curl: (6) Could not resolve host: example.com` | 6 |

拒否の見え方は、OS ごとに違います。Windows では、許可していないファイルの読み取りは `Access is denied.` で失敗します。Bubblewrap では、同じファイルがそもそも存在しません。サンドボックスにあるのは、読み取り専用の最小限のシステムのフォルダーと、ポリシーが許可したパスだけです。ホストのそれ以外のものは見えず、`/tmp` はサンドボックス専用のものです（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L244-L256)）。

## うまくいかないとき

| 現象 | 考えられる原因 | 対処 |
|---|---|---|
| `lxc-exec: Permission denied`、終了コード 126 | zip に実行権限が記録されていない | `lxc-exec` に `chmod +x` を実行する |
| Linux の `cargo build` が `openssl-sys` で失敗する | `pkg-config` か OpenSSL のヘッダーがない | `sudo apt install pkg-config libssl-dev` |
| Linux の `npm install` や `npm ci` が、``gyp ERR! stack Error: `make` failed`` を出して `node-pty` で失敗する | C++ のコンパイラー、`make`、Python 3 のどれかがない。Linux では `node-pty` をソースからビルドする | `sudo apt install build-essential python3` を実行するか、[Linux の TypeScript](#linux-の-typescript先に-c-のビルドツールを入れる)のとおりに `--ignore-scripts` を付けてインストールする |
| `supported: false` と `ProcessContainer requires PSEC` | ホストが、PSEC のある Windows 11 のビルドではない（Windows Server など） | [手順 1](#windows) のビルド以上の Windows 11 を使う |
| Node.js か .NET の SDK がホストを対応していると報告したのに、`backend_unavailable` と `Windows ProcessContainer is unavailable: PSEC is not enabled` で失敗する | `supported` が意味するのは、`wslc` や `hyperlight` など、何らかのバックエンドが使えることだけ。MXC はそのバックエンドに切り替えない | ラボ [L300-05](../../workshops/L300-05-policy-tests/README.ja.md#7-チェックを実行できないとき) のように、一覧に `processcontainer` があるかを確かめる。[手順 1](#windows) のビルド以上の Windows 11 を使う |
| 一覧に `isolation_session` がない | ビルドがセッションの分離の列より古い、Windows が分離セッションを有効にしていない、プロセスが対話的なサインインなしで動いている、または Rust で `isolation_session` の feature が無効 | [手順 1](#windows) と[手順 2](#rustバックエンドはビルド時の-feature-で選ぶ) の条件を 1 つずつ確かめる |
| Rust のプログラムの一覧に `wslc` がない | `wslc` の feature が無効か、`wslcsdk.dll` が実行ファイルの隣にない。Rust 1.100.1 では、ビルドが DLL を `target\debug\build` に置く | feature を有効にし、[Rust：バックエンドはビルド時の feature で選ぶ](#rustバックエンドはビルド時の-feature-で選ぶ)のとおりに DLL をコピーする |
| 一覧に `bubblewrap` がない | `bwrap` がないか、0.5.0 より古い。検出は `bwrap --version` を実行し、0.5.0 より古いとバックエンドを使えないと報告する | Bubblewrap を入れるか更新する。Node.js の SDK は結果をプロセスが終わるまでキャッシュするので、その後で Node.js を起動し直す（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L53-L64)） |
| `WSLC runtime unavailable` | WSL がないか 3.0.5 より古い、または Windows のオプションのコンポーネント「仮想マシン プラットフォーム」が無効 | `wsl --update` を実行し、`wsl --version` を確かめる（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L878)） |

## 検証した内容

| 内容 | 環境 | 結果 |
|---|---|---|
| Windows のビルドの確認、`wxc-exec.exe --probe`、TypeScript と C# のプログラム、「MXC とは」のリクエスト | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64。Node.js 24.24.0、.NET SDK 10.0.405 | 2026-12-21 に検証 |
| `net8.0` を対象にした C# のプログラム | 同じ PC、.NET SDK 9.0.321 | 2026-12-21 に検証 |
| Windows の Rust のプログラム | GitHub Actions（`windows-latest`、イメージ `windows-2025-vs2026`）で Rust 1.100.1 を使い、`wslc` と `isolation_session` の feature の有無の両方でビルドして、上の PC で実行。`wslcsdk.dll` の場所は Rust 1.93.1 と比べた | 2026-12-21 に検証 |
| GitHub ホストのランナーでの、SDK の対応状況と ProcessContainer のワークロード | GitHub Actions の `windows-latest`（Windows Server 2025、イメージ `windows-2025-vs2026` のバージョン 20261213.340.1）、Rust 1.100.1、クレート `mxc-sdk` 1.3.0。2026-12-24 には、Node.js 24.24.0 と `@microsoft/mxc-sdk` 1.3.0、`Microsoft.Mxc.Sdk` 1.3.0 も | 2026-12-21 に確認。`supported: false` と、理由 `No supported Windows containment backend is available; ProcessContainer requires PSEC` が返った。2026-12-24 にラボ [L300-05](../../workshops/L300-05-policy-tests/README.ja.md#検証の記録) で確認。Node.js の SDK は `hyperlight` と `wslc` を、.NET の SDK は `wslc` を挙げてホストが対応していると報告し、どちらの ProcessContainer のワークロードも `backend_unavailable` と `Windows ProcessContainer is unavailable: PSEC is not enabled` で失敗した |
| ProcessContainer のワークロードが書き込める一時フォルダー（「基本概念」と図 F01） | 上の Windows の PC、`wxc-exec.exe` v1.3.0、既定の環境（`process.env` なし） | 2026-12-21 に検証 |
| Hyperlight での、`ui` セクションのあるリクエスト（「封じ込め方式の選び方」） | 上の Windows の PC、`wxc-exec.exe --experimental` v1.3.0 | 2026-12-21 に検証し、2026-12-22 にも確認。セクションのない同じリクエストと同じく、エラーなしで動いた |
| Windows Sandbox のバックエンドを動かせるか（「MXC とほかの分離技術の比較」） | 上の Windows の PC | 2026-12-21 と 2026-12-22 に確認。オプション機能 `Containers-DisposableClientVM` が有効になっていなかった（`Win32_OptionalFeature` のインストール状態が 2）ので、このバックエンドは動かしていない |
| バージョンの確認、`lxc-exec`、3 つのプログラム、Bubblewrap のリクエスト | WSL2 の Ubuntu 24.04.1（カーネル 6.18.64.2-microsoft-standard-WSL2、WSL 3.1.0.0）、bwrap 0.9.0、slirp4netns 1.2.1、iptables 1.8.10（nf_tables）。Node.js 24.13.1、.NET SDK 10.0.107、Rust 1.100.1 | 2026-12-21 に検証。`iptables --version` と `nf_conntrack` の確認は 2026-12-22。`sudo` が使えなかったので、`sudo apt install pkg-config libssl-dev` の代わりに、`libssl-dev` のパッケージをインストールせずに展開し、そのヘッダーを `OPENSSL_INCLUDE_DIR` と `OPENSSL_LIB_DIR` でビルドに渡した |
| Bubblewrap のサンドボックスの `/tmp` と `/dev/shm`（「基本概念」と図 F01）、Bubblewrap での `ui` セクションのあるリクエスト（「封じ込め方式の選び方」） | 上の WSL2 の環境、`lxc-exec` v1.3.0 | 2026-12-21 に検証 |
| Linux での `node-pty` のビルド（「Linux の TypeScript」） | 上の WSL2 の環境。g++ 13.3.0、GNU Make 4.3、Python 3.12.3 | 2026-12-23 に検証。`npm ci` は `node-pty` をビルドできた。コンパイラーがない状態を `CXX=false` で再現すると、上のとおりに失敗した。`npm ci --ignore-scripts` の後では、ラボ L200-04 のプログラムがすべてのステップを実行した。ビルドツールのない Linux では試していない |
| WSLc のライフサイクルに Rust のプログラムが必要とするファイル（「Rust：バックエンドはビルド時の feature で選ぶ」） | GitHub Actions（`windows-latest`、イメージ `windows-2025-vs2026` のバージョン 20261213.340.1、Rust 1.100.1）でビルドし、上の Windows の PC で実行した Rust のプログラム | 2026-12-24 に [L300-03](../../workshops/L300-03-wslc/README.ja.md#検証の記録) で検証。ビルドは `target\debug\build` に `wslcsdk.dll` と `mxc-wslc-gateway.tar` を置き（リリースの zip と同じファイル）、デーモンはビルドしなかった。`wxc-wslc-daemon.exe` がないとプロビジョニングは `backend_unavailable` で失敗し、3 つのファイルをコピーするとラボは通った |
| LXC | — | このページでは検証していない。ラボ [L300-04](../../workshops/L300-04-linux-backends/README.ja.md#検証の記録) が CI で実行する。2026-12-27 には WSL2 でも 1 回実行した。LXC は、その実行のために入れ、後で外した |
| macOS | — | 検証していない |

## 次のステップ

- [00 学習パス](00-learning-paths.md)：自分の役割に合うラボを選ぶ
- ラボ [L100-01](../../workshops/L100-01-run-with-wxc-exec/README.ja.md)：`wxc-exec.exe` で最初のリクエストを実行する
- [03 封じ込め方式の選び方](03-choosing-containment.md)：ワークロードに合うバックエンドを選ぶ
