# L400-08 実験的な VM バックエンドである MicroVM と Hyperlight

[English](README.md) | 日本語

> **レベル：** L400 · **所要時間：** 約 60 分。コマンド自体は約 5 分で終わる · **実行環境：** ハイパーバイザーが動いている x64 の Windows 11 · **対象：** MXC v1.3.0（`6ed7dd9`）

## 目的

MXC v1.3.0 には、ワークロードを専用の小さな VM で実行する、実験的なバックエンドが 2 つあります。MicroVM バックエンドは「署名済みの NVX エージェントバンドルを使って、Windows x64 ホスト上の Linux ゲストでコマンドを実行する」（uses the signed NVX agent bundle to run a command in a Linux guest on a Windows x64 host）ものです（[nvx.md L5-L8](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L5-L8)）。Hyperlight バックエンドは「Unikraft のユニカーネルを起動する Hyperlight のマイクロ VM の中で、ゲストのランタイム向けのソースを実行する」（Runs source for a guest runtime inside a Hyperlight micro-VM booting a Unikraft unikernel）ものです（[hyperlight-backend.md L5-L8](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L5-L8)）。どちらにも `--experimental` が要り、リクエストは契約 `1.1.0-alpha` を使います。この契約は「実験的な機能を含み、予告なく変わることがある」（includes experimental features and may change without notice）ものです（[schema.md L8-L10](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L8-L10)）。

ラボの大部分は MicroVM を扱います。次の 6 つのルールが、MicroVM と ProcessContainer の違いです。ラボでは、そのそれぞれを確かめます。

1. **実験的な機能で、JSON だけ。** `wxc-exec` には `--experimental` が、SDK にはオプトインの引数が要ります。SDK から MicroVM を使えるのは開発用の JSON API だけで、「型付きの V1 のリクエストではない」（not typed V1 requests）とされています（[nvx.md L14-L17](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L14-L17)、[L145](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L145)）。
2. **レジストリのイメージ。** 「作成のリクエストには必ず、`microvm.image` にレジストリのイメージが要る。既定のイメージも、ローカルのイメージファイルを渡す方法もない」（Every creation request requires a registry image in `microvm.image`; there is no default or local image-file input.）とされています。NVX のランタイムはイメージをホストで 1 回だけプルし、「ホスト側でイメージを取得しても、ゲストにネットワークへのアクセスは与えない」（Host-side image acquisition does not grant the guest network access.）とされています（[nvx.md L106-L120](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L106-L120)）。
3. **ホストのフォルダーは `/mnt/c` の下に。** ゲストには、マップしたホストのフォルダーがそれぞれ Linux のパスで見えます。「`C:\nvx-work\input` は `/mnt/c/nvx-work/input` にマップされる」（`C:\nvx-work\input` maps to `/mnt/c/nvx-work/input`）とあります（[nvx-integration.md L859-L860](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/nvx-integration.md?plain=1#L859-L860)。この文書の状態は「統合の提案」（Integration proposal）です。[L3-L5](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/nvx-integration.md?plain=1#L3-L5)）。フォルダーは、読み取り専用、読み書き、拒否のいずれかにできます。
4. **ネットワークはポリシーに従う。** `network` セクションがなければ、ゲストにネットワークはありません。あれば、外向きの通信の既定とルール、ホストのプロキシ、ホストのループバックを使えます（[nvx.md L156-L157](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L156-L157)）。
5. **使い捨てか、保持か。** ワンショット実行は、コマンド 1 つのために VM を作り、終わると削除します。ライフサイクルのサンドボックスは、`start` から `stop` まで 1 つの VM を保ちます。フォルダー、ネットワーク、イメージのポリシーは「provision の時点で固定される」（fixed at provision）ものです（[nvx.md L148](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L148)）。また、「start のたびに別の VM が作られる」（Each start creates a separate VM）とされています（[nvx.md L306](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L306)）。
6. **Hyperlight は、コマンドラインではなくソースを実行する。** 「`commandLine` はゲストのランタイム向けのソースである」（`commandLine` is source for the guest runtime）とされていて（[hyperlight-backend.md L44-L46](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L44-L46)）、Python などのソースを書きます。ゲストにネットワークはありません（[hyperlight-backend.md L132](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L132)）。

```mermaid
flowchart TB
    subgraph P1["パート 1：ワークロードなし"]
        direction LR
        S1["1. PC を確かめ、準備する"] --> S2["2. リクエストとプローブ"] --> S3["3. MXC とエージェントが拒否するもの"]
    end
    subgraph P2["パート 2：ワンショットの MicroVM"]
        direction LR
        S4["4. プローブ"] --> S5["5. 終了コード、出力、時間、メモリ"] --> S6["6. ネットワーク"]
    end
    subgraph P3["パート 3：保持する MicroVM"]
        direction LR
        S7["7. ライフサイクルを段階ごとに"]
    end
    subgraph P4["パート 4：SDK"]
        direction LR
        S8["8. JSON API で同じことをする"]
    end
    subgraph P5["パート 5：Hyperlight"]
        direction LR
        S9["9. マイクロ VM の中の Python"]
    end
    P1 --> P2 --> P3 --> P4 --> P5
```

手順 1〜3 では、ワークロードを実行しません。ただし PC で初めて実行するときは、手順 3 でバックエンドの準備も行われます。詳しくは手順 3 で説明します。手順 4〜7 では MicroVM を起動します。どれも 1 秒未満から数秒で終わります。手順 8 では、同じことを TypeScript、C#、Rust のプログラムから行います。手順 9 では、Python 用の Hyperlight のランタイムをインストールして実行します。

## 対象者と観点

Windows で、Linux のワークロードを専用の VM で実行したいエキスパートとエージェント開発者、そして MXC の実験的なバックエンドを追うコントリビューター向けです。先に、`wxc-exec` とリクエストのファイルについては [L100-01](../L100-01-run-with-wxc-exec/README.ja.md) を、実行前のチェックについては [L200-05](../L200-05-pre-run-checks/README.ja.md) を、ライフサイクルの段階については [L300-02](../L300-02-isolation-session/README.ja.md) か [L300-03](../L300-03-wslc/README.ja.md) を済ませておいてください。開発用の契約と、実験的なバックエンドを使うためのオプトインは [L400-04](../L400-04-dev-json-api/README.ja.md) で、3 つ目の実験的な VM バックエンドである Windows Sandbox は [L400-07](../L400-07-windows-sandbox/README.ja.md) で扱います。[実験的なバックエンド](../../docs/ja/architecture/09-experimental-backends.md#microvmnvx) では、そのすべてを説明しています。

このラボでは、次の問いに答えます。MXC は VM を起動する前に何を確かめ、NVX エージェントは何を確かめるのか。MicroVM の中のワークロードには、ホストの何が見えるのか（どのフォルダー、どの環境変数、どれだけのメモリ）。ネットワークのポリシーの種類ごとに、ゲストはどこに届くのか。保持する MicroVM は、あるコマンドから次のコマンドへ何を保ち、`stop` は何を捨てるのか。2 つのバックエンドについて、SDK は何を提供するのか。Hyperlight は MicroVM とどう違うのか。

## 前提条件

- **x64 の Windows 11。** 「このバックエンドは Windows x64 だけに対応する。Windows ARM64 と Linux のホストには、MicroVM を実行できる有効な経路がない」（The backend supports Windows x64 only. Windows ARM64 and Linux hosts do not have an active MicroVM execution path）とされています（[nvx.md L10-L12](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L10-L12)）。
- **動いているハイパーバイザー。** 「ホストには、Windows ハイパーバイザー プラットフォーム、ハードウェアの仮想化、動いているハイパーバイザーが要る。ワークロードを実行する前に、Windows のオプション機能 `HypervisorPlatform` を有効にしてホストを再起動する。仮想化されたホストでは、入れ子の仮想化も使えなければならない」（The host needs Windows Hypervisor Platform, hardware virtualization, and a running hypervisor. Enable the `HypervisorPlatform` Windows optional feature and restart the host before running a workload. In a virtualized host, nested virtualization must also be available.）とされています（[nvx.md L21-L24](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L21-L24)）。Hyperlight は、Windows では Windows ハイパーバイザー プラットフォームを必要とします（[hyperlight-backend.md L17](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L17)）。管理者の権限なしで確かめるには、次を実行します。

  ```powershell
  (Get-CimInstance Win32_ComputerSystem).HypervisorPresent
  Get-CimInstance Win32_OptionalFeature -Filter "Name='HypervisorPlatform' or Name='Microsoft-Hyper-V-All'" | Select-Object Name, InstallState
  ```

  このガイドで使った PC では、次のとおりです。

  ```text
  True

  Name                  InstallState
  ----                  ------------
  HypervisorPlatform               2
  Microsoft-Hyper-V-All            1
  ```

  `InstallState` の 1 は有効、2 は無効を表します（[Win32_OptionalFeature](https://learn.microsoft.com/ja-jp/windows/win32/cimwin32prov/win32-optionalfeature)）。この PC では、Hyper-V が有効で、Windows ハイパーバイザー プラットフォームは無効でした。それでも両方のバックエンドが動き、手順 9 で `wxc-exec --setup-hyperlight` が行う Windows ハイパーバイザー プラットフォームのチェックも通りました（[main.rs L1072-L1079](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1072-L1079)）。Windows ハイパーバイザー プラットフォームが有効で Hyper-V のない PC は、このガイドでは試していません。機能を有効にすると PC の構成が変わり、管理者と再起動が必要です。ラボはこれを行いません。**Windows の機能の有効化または無効化**（英語の表示では **Turn Windows features on or off**）で **Windows ハイパーバイザー プラットフォーム**（英語の表示では **Windows Hypervisor Platform**）を選ぶか、管理者として開いた PowerShell で `Enable-WindowsOptionalFeature -Online -FeatureName HypervisorPlatform` を実行します（[Enable-WindowsOptionalFeature](https://learn.microsoft.com/ja-jp/powershell/module/dism/enable-windowsoptionalfeature)）。

- **隣に `aci-edge-sandboxes` フォルダーのある `wxc-exec.exe`。** このフォルダーが、署名済みの NVX エージェントバンドルです。「実行ファイルの隣に、`aci-edge-sandboxes` ディレクトリを丸ごと配布する。マニフェスト、ランタイムのバイナリ、ゲストのイメージ、来歴のファイルも含める。単体の OpenVMM の実行ファイルや、一部だけのバンドルで代用しない」（Distribute the complete `aci-edge-sandboxes` directory beside the executable, including its manifests, runtime binaries, guest images, and provenance files. Do not substitute a standalone OpenVMM executable or a partial bundle.）とされています（[nvx.md L38-L41](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L38-L41)）。[MXC の環境の準備](../../docs/ja/05-setup.md#手順-3実行ツールを入手する) のとおりに展開したリリースの zip には、`x64` フォルダーに両方があります（[nvx.md L43-L48](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L43-L48)）。TypeScript の SDK の npm パッケージは `bin\x64` に `wxc-exec.exe` を含みますが、バンドルは別のパッケージ `@microsoft/mxc-sdk-nvx-runtime-win32-x64` に入っているので、その `wxc-exec.exe` の隣にはありません。2026-12-25 には、バンドルの 148 個のファイルの SHA-256 ダイジェストは、リリースの zip、その npm パッケージ、NuGet パッケージ `Microsoft.Mxc.Sdk.Nvx.Runtime`、Rust のビルドのどれでも同じでした。ラボのスクリプトは、`MXC_EXECUTOR` に `wxc-exec.exe` のフルパスを設定していればそれを使い、そうでなければ `PATH` で最初に見つかる `wxc-exec.exe` を使います。
- **ディスクの空きとダウンロード。** このガイドで使った PC では、次のとおりでした。

  | 対象 | 置かれる場所 | サイズ |
  |---|---|---|
  | NVX エージェントがホストでプルするイメージ `mcr.microsoft.com/azurelinux/base/core:3.0` | NVX の状態フォルダー。ワンショット実行用に 1 回、ライフサイクルのサンドボックス用にもう 1 回（手順 7） | ワンショット実行用は 3 ファイルで 82,842,143 バイト |
  | ラボ全体を終えた後に NVX エージェントが保持しているもの：イメージ、テンプレート、記録 | `%LOCALAPPDATA%\Microsoft\MXC\nvx` | 84 ファイルで、ディスクの 1,182.2 MiB を使う |
  | `ghcr.io` からダウンロードする、Python 用の Hyperlight のランタイム（手順 9） | `%LOCALAPPDATA%\mxc-hyperlight` | 13 MiB のダウンロードで、ディスクの 118.6 MiB を使う |
  | Rust（手順 8）で、クレート `aci_edge_sandboxes` が Azure/aci-edge-sandbox のリリースからダウンロードするバンドルの zip | プログラムの `target` フォルダー | 26,668,412 バイト |
  | C#（手順 8）で、バンドルのコピーを含むビルドの出力 | `%TEMP%\l400-08-microvm-hyperlight` | 187 ファイル、128.1 MiB |

- **手順 8 には：** npm を含む Node.js 24 以降、.NET SDK 8 以降、Visual Studio の C++ ビルドツールと rustup で入れた Rust が要ります。[L100-03](../L100-03-sdk-quickstart/README.ja.md) と同じです。C# のプロジェクトは .NET 8 を対象にしていて、より新しいランタイムにロールフォワードします。Rust のフォルダーには `rust-toolchain.toml` があり、rustup に Rust 1.93 を使わせます。MXC 自身が固定しているバージョンです（[rust-toolchain.toml L28-L31](https://github.com/microsoft/mxc/blob/v1.3.0/src/rust-toolchain.toml#L28-L31)）。ラボのスクリプトにも Node.js が要ります。

ラボ自体には、管理者の権限は要りません。コマンドは PowerShell で、リポジトリのこのラボのフォルダー `workshops/L400-08-microvm-hyperlight` から実行します。手順 1 では、別のフォルダー `C:\mxc-lab-nvx` を作ります。このガイドでは、これをラボのフォルダーと呼びます。

## 手順

### 手順 1：PC を確かめ、ラボのフォルダーを用意する

```powershell
node lab.mjs check
```

リリースの zip の `wxc-exec.exe` を使った場合、このガイドで使った PC では次のとおりです。

```text
Windows x64: yes
Hypervisor running: yes
wxc-exec: C:\Users\<user>\mxc\v1.3.0\x64\wxc-exec.exe (1.3.0+6ed7dd96)
  aci-edge-sandboxes beside it: 148 files, 69.5 MiB
Hyperlight python runtime: not installed; run wxc-exec --setup-hyperlight=python
NVX state folder: C:\Users\<user>\AppData\Local\Microsoft\MXC\nvx (not created yet)
Lab folder: C:\mxc-lab-nvx does not exist; run node lab.mjs setup
```

- `Hypervisor running` は、前提条件と同じ `HypervisorPresent` を読みます。
- `aci-edge-sandboxes beside it` は、バンドルのファイルを数えます。バンドルの `bin` フォルダーにはエージェントのライブラリ `aci_edge_agent.dll`、VM モニターの `openvmm.exe`、イメージのツール `direct-images.exe` が、`guest` フォルダーにはゲストのカーネルと initramfs があります。MXC は、バックエンドをビルドするときに 3 つのプログラムの署名を確かめます。実行時には「MXC は、署名、証明書の失効、チェックサム、一覧、フィンガープリントのチェックを繰り返さない」（MXC does not repeat signature, certificate-revocation, checksum, inventory or fingerprint checks）とされています（[nvx.md L50-L63](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L50-L63)）。フォルダーは、届いたままにしておいてください。
- `NVX state folder` は、エージェントが記録、イメージ、テンプレートを置くフォルダーです（[nvx.md L272-L285](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L272-L285)）。最初のリクエストまでは存在しません。
- `Hyperlight python runtime` は手順 9 で使います。

次に、ラボのフォルダーを作ります。

```powershell
node lab.mjs setup
```

```text
Created C:\mxc-lab-nvx: inputs\hello.txt, inputs\probe.sh, secret\token.txt, out\private\p.txt and an empty loop folder.
```

| ホストのフォルダー | 中身 | `configs\run.json` での扱い |
|---|---|---|
| `C:\mxc-lab-nvx\inputs` | `hello from the host` という行の `hello.txt` と、プローブ `probe.sh` | 読み取り専用 |
| `C:\mxc-lab-nvx\out` | 空。プローブがここに `result.txt` を書く | 読み書き |
| `C:\mxc-lab-nvx\out\private` | `private to the host` という行の `p.txt` | 拒否 |
| `C:\mxc-lab-nvx\secret` | `lab-token-not-for-the-guest` という行の `token.txt` | マップしない |
| `C:\mxc-lab-nvx\loop` | 空。手順 6 で使う | マップしない |

`C:` のルートに決まったフォルダーを置くので、どの PC でもゲストのパスが同じになります。

### 手順 2：リクエストとプローブを読む

[`configs/run.json`](configs/run.json) は、プローブを実行します。

```json
{
  "version": "1.1.0-alpha",
  "containment": "microvm",
  "microvm": {
    "image": "mcr.microsoft.com/azurelinux/base/core:3.0"
  },
  "filesystem": {
    "readonlyPaths": [
      "C:\\mxc-lab-nvx\\inputs"
    ],
    "readwritePaths": [
      "C:\\mxc-lab-nvx\\out"
    ],
    "deniedPaths": [
      "C:\\mxc-lab-nvx\\out\\private"
    ]
  },
  "process": {
    "commandLine": "sh /mnt/c/mxc-lab-nvx/inputs/probe.sh",
    "timeout": 60000
  }
}
```

- `containment` でバックエンドを選びます。`version` は、実験的なバックエンドを含む契約 `1.1.0-alpha` です（[L400-04](../L400-04-dev-json-api/README.ja.md)）。
- `microvm.image` は、レジストリを含めてイメージを指定します。[nvx.md L70-L84](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L70-L84) の例と同じイメージです。エージェントはイメージを参照の文字列で保持するので、タグは最初にプルした内容を指し続けます。「サンドボックスが起動するものを管理するには、バージョンのタグかダイジェスト（`repository@sha256:…`）を使う」（Use a version tag or a digest (`repository@sha256:…`) to control what a sandbox boots）とされています（[nvx.md L116-L120](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L116-L120)）。
- `filesystem` は、`inputs` を読み取り専用で、`out` を読み書きでマップし、`out\private` を拒否します。ゲストには、`C:\mxc-lab-nvx\inputs` が `/mnt/c/mxc-lab-nvx/inputs` として見えます。
- 「コマンドは、ホストのシェルや Python のインタープリターではなく、ゲストの POSIX シェルで実行される」（Commands run in the guest's POSIX shell, not in a host shell or a Python interpreter）ので（[nvx.md L106-L107](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L106-L107)）、`commandLine` ではプローブのゲストのパスを使います。
- `network` セクションも `process.cwd` もありません。それが何を意味するかは、手順 4 と 6 で確かめます。

[`files/inputs/probe.sh`](files/inputs/probe.sh) は、問いごとに 1 行を出力します。行の先頭には、検証スクリプトが読むラベルが付きます。

| ラベル | プローブがすること |
|---|---|
| `kernel`、`user`、`pid`、`cwd` | `uname -s`、`id -u`、自分のプロセス ID、作業フォルダーを出力する |
| `environment` | 環境変数の名前を並べる |
| `cpus`、`memory` | `nproc` と、`/proc/meminfo` の `MemTotal` を出力する |
| `network interfaces` | `/sys/class/net` を並べる |
| `mapped from C:\mxc-lab-nvx` | `/mnt/c/mxc-lab-nvx` を並べる |
| `read inputs/hello.txt` | ファイルを出力する |
| `write inputs/new.txt` | 読み取り専用のフォルダーに書こうとし、`written` かエラーを出力する |
| `write out/result.txt` | 読み書きのフォルダーに `written by the guest` を書く |
| `list out` | 読み書きのフォルダーを並べる |
| `read out/private/p.txt` | 拒否したフォルダーのファイルを読もうとする |
| `read secret/token.txt` | リクエストがマップしないフォルダーのファイルを読もうとする |

### 手順 3：MXC と NVX エージェントが拒否するものを見る

`--experimental` を付けずにリクエストを実行します。

```powershell
wxc-exec.exe configs\run.json
```

```text
SECTION: Request simplified
Script code length: 37
Working directory:
Script timeout: 60000
Container name: (assigned by the backend)
{"error":{"code":"backend_unavailable","message":"the 'microvm' backend is experimental; enable experimental features to use it"}}
```

終了コードは -1 です。MXC は、契約のバージョンにかかわらず、オプトインのない実験的なバックエンドを拒否します（[experimental.rs L19-L33](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/experimental.rs#L19-L33)）。`SECTION` の行はリクエストの内容を表し、`wxc-exec` が最初に出力します。

リクエストを渡した `--probe` が答えるのは、ProcessContainer の場合だけです（[L200-05](../L200-05-pre-run-checks/README.ja.md)）。

```powershell
wxc-exec.exe --experimental --probe configs\run.json
```

```text
{"error":{"code":"unsupported_containment","message":"request-aware probe supports only ProcessContainer containment; got microvm"}}
```

レジストリのホストのないイメージは、MXC がリクエストを読む時点で、終了コード 1 で拒否されます。イメージ `python:3.12-alpine` は、[nvx.md L109-L112](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L109-L112) で書いてはいけない例として挙がっているもので、契約のスキーマも拒否します（[mxc-config.schema.1.1.0-alpha.json L541-L545](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/dev/mxc-config.schema.1.1.0-alpha.json#L541-L545)）。そのため、ファイルの名前は `.invalid.json` にしてあります。

```powershell
wxc-exec.exe --experimental configs\refuse-image.invalid.json
```

```text
Configuration parse error: Invalid one-shot request: Invalid configuration at `microvm.image`: microvm.image must include a registry host and image repository, such as docker.io/library/python:3.12-alpine at line 6 column 3
{"error":{"code":"malformed_request","message":"Configuration parse error: Invalid one-shot request: Invalid configuration at `microvm.image`: microvm.image must include a registry host and image repository, such as docker.io/library/python:3.12-alpine at line 6 column 3"}}
```

MXC は、プロセスの設定と UI のセクションを、「バンドルを探す前に」（before bundle discovery）自分で確かめます（[nvx.md L185-L188](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L185-L188)）。

```powershell
foreach ($name in 'refuse-cwd', 'refuse-env', 'refuse-proxy-env', 'refuse-timeout', 'refuse-ui') { wxc-exec.exe --experimental "configs\$name.json" }
```

どのリクエストも空の行と、コード `policy_validation` のエラーを出力し、終了コード 1 で終わります。

| リクエスト | 求めるもの | メッセージ | ドキュメントとコード |
|---|---|---|---|
| `refuse-cwd.json` | `process.cwd` にホストのフォルダー `C:\mxc-lab-nvx\out` | `NVX process.cwd must be an absolute POSIX guest path` | [nvx.md L173-L176](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L173-L176)、[policy.rs L221](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/nvx/policy.rs#L221) |
| `refuse-env.json` | `inheritDefaultEnv` のない `process.env` | `NVX process.env requires inheritDefaultEnv=true` | [nvx.md L178-L179](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L178-L179)、[policy.rs L232](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/nvx/policy.rs#L232) |
| `refuse-proxy-env.json` | `process.env` の `https_proxy` | `NVX rejects proxy environment variables; use runtimeConfig.networkProxy` | [nvx.md L185-L186](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L185-L186)、[policy.rs L261](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/nvx/policy.rs#L261) |
| `refuse-timeout.json` | 3,600,001 ミリ秒の `process.timeout` | `NVX process.timeout must not exceed 3600000 ms (one hour)` | [nvx.md L153](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L153)、[policy.rs L207](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/nvx/policy.rs#L207) |
| `refuse-ui.json` | `ui` セクション | `NVX does not support UI policy` | [nvx.md L158](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L158)、[policy.rs L187](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/nvx/policy.rs#L187) |

バンドルの NVX エージェントは、フォルダーとネットワークを確かめます。MXC は、エージェントのメッセージの前に `NVX signed bundled agent:` と空白を付けます（[crate_runtime.rs L157](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/nvx/crate_runtime.rs#L157)）。

```powershell
foreach ($name in 'refuse-relative', 'refuse-missing', 'refuse-ro-in-rw', 'refuse-icmp', 'refuse-proxy-53', 'refuse-proxy-alone') { wxc-exec.exe --experimental "configs\$name.json" }
```

どのリクエストも空の行と、コード `policy_validation` のエラーを出力し、終了コード 1 で終わります。メッセージは `NVX signed bundled agent:` と空白で始まり、次のように続きます。

| リクエスト | 求めるもの | エージェントのメッセージ |
|---|---|---|
| `refuse-relative.json` | ドライブのない読み取り専用のフォルダー `inputs` | `malformed_request: filesystem.readonlyPaths must be an absolute host path: inputs` |
| `refuse-missing.json` | 存在しない読み取り専用のフォルダー | `policy_validation: filesystem.readonlyPaths entry C:\\mxc-lab-nvx\\does-not-exist is not accessible` |
| `refuse-ro-in-rw.json` | 読み書きの `out` と、読み取り専用の `out\private` | `policy_validation: filesystem.readonlyPaths entry C:\\mxc-lab-nvx\\out\\private lies inside the filesystem.readwritePaths entry C:\\mxc-lab-nvx\\out, where the host cannot keep it read-only; instead, map that directory read-only and the paths in it that the guest writes read-write` |
| `refuse-icmp.json` | ICMP だけの外向きのルール | `policy_validation: OpenVMM cannot select ICMP by itself` |
| `refuse-proxy-53.json` | ポート 53 のプロキシ | `policy_validation: a network proxy needs a port other than 53, where OpenVMM answers DNS at the guest's gateway` |
| `refuse-proxy-alone.json` | `network` セクションのないプロキシ | `policy_validation: a network proxy needs a network section whose egress default is deny` |

PC で初めて実行したときは、`refuse-missing.json` を拒否する前に、エージェントが次の行も出力しました。このリクエストには数秒かかり、ほかの拒否されたリクエストは 0.1〜0.3 秒ほどでした。

```text
aci_edge_agent: template store C:\Users\<user>\AppData\Local\Microsoft\MXC\nvx\9baec7d3010350b3\templates: captured generation 1 of the noNic template in 1244 ms
aci_edge_agent: template store C:\Users\<user>\AppData\Local\Microsoft\MXC\nvx\9baec7d3010350b3\templates: captured generation 2 of the nic template in 1307 ms
```

テンプレートは起動したゲストのスナップショットで、後の MicroVM はそこから複製されます（[nvx.md L304-L310](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L304-L310)）。エージェントは、テンプレートのキャプチャを標準エラーに出力します（[nvx.md L348-L349](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L348-L349)）。2026-12-26 に、このガイドでは状態フォルダーのない状態で `refuse-missing.json` だけを実行しました。エージェントは 2 つのテンプレートをキャプチャし、イメージ（3 ファイルで 82,842,143 バイト）もプルしてから、存在しないフォルダーを拒否しました。開始から 5.63 秒後です。ドキュメントには「リクエストの検証とホストの調査は、キャプチャより前に行う」（Request validation and host probing precede capture）とありますが（[nvx.md L326-L327](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L326-L327)）、v1.3.0 では、エージェントのフォルダーのチェックはその両方の後でした。

ドライランは「プローブも VM の起動もせずに、署名済みのバンドルの機能と、ネイティブのリクエストの検証を確かめる」（checks the signed bundle's capabilities and native request validation without probing or starting a VM）ものです（[nvx.md L127-L130](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L127-L130)）。

```powershell
foreach ($name in 'run', 'refuse-cwd', 'refuse-icmp', 'refuse-missing', 'refuse-ro-in-rw') { wxc-exec.exe --experimental --dry-run "configs\$name.json" }
```

`run.json` の場合は、次のとおりです。

```text
SECTION: Request simplified
Script code length: 37
Working directory:
Script timeout: 60000
Container name: (assigned by the backend)
Runner completed in 45ms
Dry run completed. Result: validation passed
```

| リクエスト | ドライラン | 実行 |
|---|---|---|
| `run.json` | 通る。終了コード 0 | 実行される（手順 4） |
| `refuse-cwd.json` | MXC のメッセージで失敗する。終了コード 1 | 拒否される |
| `refuse-icmp.json` | エージェントのメッセージで失敗する。終了コード 1 | 拒否される |
| `refuse-missing.json` | `WARNING: filesystem path 'C:\mxc-lab-nvx\does-not-exist' (in 'readonlyPaths') does not exist on the host; the backend may fail at mount time` の後に通る | 拒否される |
| `refuse-ro-in-rw.json` | 通る | 拒否される |

つまりドライランは、設定とネットワークについては MXC とエージェントに確かめますが、フォルダーについては確かめません。エージェントがフォルダーを確かめるのは、リクエストを実行するときだけです。

### 手順 4：MicroVM でプローブを実行する

```powershell
wxc-exec.exe --experimental --log-file "$env:TEMP\l400-08.log" configs\run.json
```

```text
kernel: Linux
user: 0
pid: 1
cwd: /
environment: PATH PWD SHLVL _
cpus: 1
memory: 241492 kB
network interfaces: lo
mapped from C:\mxc-lab-nvx: inputs out
read inputs/hello.txt: hello from the host
write inputs/new.txt: /mnt/c/mxc-lab-nvx/inputs/probe.sh: line 17: /mnt/c/mxc-lab-nvx/inputs/new.txt: Read-only file system
write out/result.txt: written
list out: result.txt
read out/private/p.txt: cat: /mnt/c/mxc-lab-nvx/out/private/p.txt: Permission denied
read secret/token.txt: cat: /mnt/c/mxc-lab-nvx/secret/token.txt: No such file or directory
```

終了コードは 0 です。手順 3 の準備の後で、`wxc-exec` の開始から終了まで 0.68 秒かかりました。

| 行 | 分かること |
|---|---|
| `kernel`、`user`、`pid` | プローブは Linux で、ゲストのユーザー ID 0 として、ゲストのプロセス 1 として動く |
| `cwd` | `process.cwd` がないので、ゲストの既定の作業フォルダー（[nvx.md L173-L174](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L173-L174)） |
| `environment` | ゲストの既定の環境変数。ホストの変数は届かない |
| `cpus`、`memory` | 「1 つの仮想プロセッサと 256 MiB のメモリ」（one virtual processor and 256 MiB of memory）（[nvx.md L307-L308](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L307-L308)）。`MemTotal` は「使える RAM の合計（つまり、物理的な RAM から、予約された少しのビットとカーネルのバイナリコードを引いたもの）」（Total usable RAM (i.e., physical RAM minus a few reserved bits and the kernel binary code)）なので（[proc_meminfo(5)](https://man7.org/linux/man-pages/man5/proc_meminfo.5.html)）、256 MiB より少なく表示される |
| `network interfaces` | ループバックの `lo` だけ。`network` セクションがないので、ゲストにネットワークカードはない（手順 6） |
| `mapped from C:\mxc-lab-nvx` | マップした 2 つのフォルダーだけ。`secret` と `loop` はない |
| `read` と `write` の行 | `inputs` は読み取り専用。`out` には書け、その一覧には拒否した `private` フォルダーが出ない。「OpenVMM は、エクスポートしたホストのツリーで、拒否したエントリーを隠す」（OpenVMM hides denied entries in the exported host tree）とされている（[nvx-integration.md L841-L842](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/nvx-integration.md?plain=1#L841-L842)）。その中のファイルを読もうとしても拒否される。`secret` はゲストに存在しない |

ホストには、ゲストが書いたものが見えます。読み取り専用のフォルダーには、何も増えていません。

```powershell
Get-Content C:\mxc-lab-nvx\out\result.txt
Test-Path C:\mxc-lab-nvx\inputs\new.txt
```

```text
written by the guest
False
```

「読み書きのマッピングは生きている。ゲストが書くと、マップしたホストのファイルがすぐに変わる」（Read-write mappings are live. A guest write changes the mapped host file immediately.）とされています（[nvx-integration.md L841-L842](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/nvx-integration.md?plain=1#L841-L842)）。

`--log-file` は、各 VM がどう起動したかを記録します（[nvx.md L369-L371](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L369-L371)）。リクエストを、出力を捨ててもう一度実行し、ログを読みます。

```powershell
wxc-exec.exe --experimental --log-file "$env:TEMP\l400-08.log" configs\run.json | Out-Null
Select-String -Path "$env:TEMP\l400-08.log" -Pattern 'NVX sandbox started: ' | ForEach-Object { $_.Line }
```

ここでは、長い 16 進数の値を短くし、各段階の時間を省いています。

```text
[1798213427] NVX sandbox started: {"bootMilliseconds":257,"bootMode":"clone","guestBuildId":"2e4b0ba3…","phases":{…},"template":{"class":"noNic","generation":1,"key":"80f10c91…"}}
[1798213430] NVX sandbox started: {"bootMilliseconds":327,"bootMode":"clone","guestBuildId":"2e4b0ba3…","phases":{…},"template":{"class":"noNic","generation":1,"key":"80f10c91…"}}
```

- どちらの VM も、手順 3 でキャプチャしたテンプレート `noNic` から、257 ミリ秒と 327 ミリ秒で複製されました。2 回目の実行は、全体で 0.81 秒でした。
- 角かっこの中の数は、1970 年からの秒数です（[logger.rs L355-L368](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/logger.rs#L355-L368)）。`--log-file` はファイルに追記するので（[logger.rs L90](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/logger.rs#L90)）、ログには実行ごとに 1 行が残ります。ログについては [診断とテレメトリ](../../docs/ja/architecture/12-diagnostics-and-telemetry.md#--log-file) で説明しています。

### 手順 5：終了コード、出力、時間、メモリ

5 つの小さなリクエストで、ワンショット実行の終わり方を確かめます。

```powershell
wxc-exec.exe --experimental configs\exit.json
wxc-exec.exe --experimental configs\order.json
wxc-exec.exe --experimental configs\env.json
wxc-exec.exe --experimental configs\pid1.json
wxc-exec.exe --experimental configs\timeout.json
```

| リクエスト | コマンド | `wxc-exec` が出力したもの | 終了コード |
|---|---|---|---|
| `exit.json` | 1 行を出力し、`exit 42` を実行する | `the command ends with exit 42` | 42 |
| `order.json` | `out 1` を、続いて標準エラーに `err 1` を出力し、2 秒待って `out 2` を出力する | 2.63 秒後に、最後にまとめて `out 1`、`out 2`、`err 1` | 0 |
| `env.json` | `process.cwd` に `/tmp` を、`process.env` に `LAB=set by the request` を `inheritDefaultEnv` と一緒に指定する | `/tmp`、`LAB=set by the request`、`variables: LAB PATH PWD SHLVL _` | 0 |
| `pid1.json` | 自分のプロセス ID を出力し、自分に `kill -9` を送る | `pid 1` と `still running after kill -9` | 0 |
| `timeout.json` | 5 秒のタイムアウトで `sleep 120` を実行する | 5.49 秒後に、空の行と `{"error":{"code":"backend_error","message":"NVX workload timed out"}}` | -1 |

- コマンドの終了コードが、`wxc-exec` の終了コードになります。
- `wxc-exec` は、ワンショットの MicroVM の出力を集め、実行が終わったときに出力します。先に標準出力、次に標準エラーです（[main.rs L1623-L1630](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1623-L1630)）。手順 7 のライフサイクルの `exec` と、手順 8 の SDK の spawn は、コマンドが動いている間に 1 行ずつ渡します。
- `process.env` は、ゲストの既定の環境変数に変数を足します（[nvx.md L178-L183](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L178-L183)）。`process.cwd` はゲストのパスです。
- コマンドはプロセス 1 として動くので、`kill -9` では終わりません。Linux では、「プロセス ID 1 の init プロセスに送れるシグナルは、init が明示的にシグナルハンドラーを設定したものだけである」（The only signals that can be sent to process ID 1, the init process, are those for which init has explicitly installed signal handlers）とされています（[kill(2)](https://man7.org/linux/man-pages/man2/kill.2.html#NOTES)）。そのようなシグナルに頼るコマンドは、Linux の PC のシェルで実行したときとは違う動きをします。
- 「ワークロードのタイムアウトは、キャプチャした途中までの出力を残し、作成して実行するコンテナーを破棄する」（A workload timeout preserves captured partial output and tears down the create-and-run container）とされています（[nvx.md L247-L248](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L247-L248)）。

[`configs/memory.json`](configs/memory.json) は、`microvm.provision.memoryMib` で 512 MiB を求めます。

```powershell
wxc-exec.exe --experimental --log-file "$env:TEMP\l400-08-memory.log" configs\memory.json
Select-String -Path "$env:TEMP\l400-08-memory.log" -Pattern 'NVX sandbox started: ' | ForEach-Object { $_.Line }
```

同じように短くしています。

```text
499156 kB
1
[1798213457] NVX sandbox started: {"bootMilliseconds":436,"bootMode":"cold","coldReason":"memory-above-capacity","guestBuildId":"2e4b0ba3…","phases":{…}}
```

ゲストのメモリは増え、VM はテンプレートからではなく、コールドブートで起動しました。「`microvm.provision.memoryMib` の値が違うリクエストは、代わりに、求めたリソースでコールドブートする」（A request with another `microvm.provision.memoryMib` value cold boots with the requested resources instead）とされています（[nvx.md L308-L310](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L308-L310)）。

### 手順 6：ネットワーク

3 つのリクエストは、ゲストで同じコマンドを実行します。ネットワークインターフェイスとネームサーバーを並べ、`example.com` を名前解決し、`1.1.1.1` と `1.0.0.1` に、それぞれ 3 秒を上限に TCP で接続します。

```powershell
foreach ($name in 'net-none', 'net-allow', 'net-rule') { wxc-exec.exe --experimental "configs\$name.json" }
```

```text
interfaces: lo
name server:
look up example.com: not found
tcp 1.1.1.1/80: failed at once (exit 1)
tcp 1.1.1.1/443: failed at once (exit 1)
tcp 1.0.0.1/443: failed at once (exit 1)
interfaces: eth0 lo
name server: 10.0.0.1
look up example.com: found
tcp 1.1.1.1/80: connected
tcp 1.1.1.1/443: connected
tcp 1.0.0.1/443: connected
interfaces: eth0 lo
name server:
look up example.com: not found
tcp 1.1.1.1/80: no answer in 3 s
tcp 1.1.1.1/443: connected
tcp 1.0.0.1/443: no answer in 3 s
```

| リクエスト | `network` セクション | ゲストが得たもの | 時間 |
|---|---|---|---|
| `net-none.json` | なし | `lo` だけ。どの接続もすぐに失敗する | 0.55 秒 |
| `net-allow.json` | `egress.default` が `allow` | ネットワークカード `eth0` と、ネームサーバー `10.0.0.1`。どの接続も成功する | 1.02 秒 |
| `net-rule.json` | `egress.default` が `deny` で、`1.1.1.1/32` への TCP ポート 443 を許可するルールが 1 つ | ネットワークカードはあり、ネームサーバーはない。許可した接続だけが成功し、ほかは応答がない | 6.8 秒 |

終了コードは 0 です。失敗したものは、コマンドが報告します。外向きの既定と、CIDR、プロトコル、ポートのルールは [nvx.md L156](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L156) にあり、MXC のネットワークのポリシーは [L200-02](../L200-02-network-policy/README.ja.md) で説明しています。

**ホストのプロキシ。** `runtimeConfig.networkProxy` で、ゲストにプロキシを渡せます。リクエストに書く「プロキシの環境変数は、引き続き拒否される」（Proxy environment variables remain rejected）とされています（[nvx.md L157](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L157)）。ラボには、どのリクエストにも自分で答え、何も転送せず、何を求められたかを出力する小さなプロキシがあります。2 つ目の PowerShell のウィンドウで、ラボのフォルダーから次を実行します。

```powershell
node lab.mjs proxy
```

```text
The proxy listens on 127.0.0.1:47080. In another terminal, run wxc-exec --experimental configs\net-proxy.json. Press Ctrl+C to stop the proxy.
```

1 つ目のウィンドウで、次を実行します。

```powershell
wxc-exec.exe --experimental configs\net-proxy.json
```

```text
proxy variables: HTTPS_PROXY=http://10.0.0.1:47080 HTTP_PROXY=http://10.0.0.1:47080 NO_PROXY=localhost,127.0.0.1 http_proxy=http://10.0.0.1:47080 https_proxy=http://10.0.0.1:47080 no_proxy=localhost,127.0.0.1
answered by the proxy on the host, which forwards nothing: http://example.com/asked-by-the-guest
curl through the proxy: exit 0
tcp 1.1.1.1/80: blocked
```

プロキシのウィンドウには、リクエストが表示されます。

```text
proxy: GET http://example.com/asked-by-the-guest (Host: example.com)
```

- リクエストは、プロキシをホストの `http://127.0.0.1:47080` と指定しています。ゲストのプロキシの環境変数は `10.0.0.1:47080` を指していて、`curl` はそれを使いました。`10.0.0.1` は、`net-allow.json` でネームサーバーだったアドレスです。
- リクエストの `egress.default` は `deny` なので、`1.1.1.1` への直接の接続は遮断されます。`network` セクションがないと、エージェントはプロキシを拒否します（手順 3）。
- ラボのプロキシは `CONNECT` を拒否するので、ラボで確かめるのは HTTP のリクエストだけです。

プロキシのウィンドウで Ctrl+C を押して、プロキシを止めます。

**ホストのループバック。** 「ホストのループバックを allow にすると、ゲストで待ち受けているものに、ホストのループバックの同じポートで届くようになる」（Host-loopback allow makes guest listeners reachable on the same host loopback port）とされています（[nvx.md L156](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L156)）。[`configs/loopback-allow.json`](configs/loopback-allow.json) は、ゲストで `openssl s_server` と自分で作った証明書を使い、ポート 47443 で TLS の待ち受けを始めます。また、`loop` フォルダーを読み書きでマップし、ゲストが準備できたことを知らせ、ホストがゲストに停止を伝えられるようにします。`network` セクションでは、`ingress.hostLoopback` が `allow` です。[`configs/loopback-deny.json`](configs/loopback-deny.json) は、これを `deny` にしたものです。`lab.mjs` はどちらかを実行し、待ち受けの準備ができるまで待ってから、ホストの `127.0.0.1:47443` に、証明書を確かめずに 3 回接続します。

```powershell
node lab.mjs loopback allow
node lab.mjs loopback deny
```

```text
Running wxc-exec --experimental configs\loopback-allow.json …
The guest's listener is ready. Connecting to 127.0.0.1:47443 on this PC:
  attempt 1: answered by openssl s_server (4897 bytes)
  attempt 2: answered by openssl s_server (4897 bytes)
  attempt 3: answered by openssl s_server (4897 bytes)
wxc-exec exited with 0. What the guest printed:
  guest: listened on port 47443 until loop/stop appeared
Running wxc-exec --experimental configs\loopback-deny.json …
The guest's listener is ready. Connecting to 127.0.0.1:47443 on this PC:
  attempt 1: failed: ECONNREFUSED
  attempt 2: failed: ECONNREFUSED
  attempt 3: failed: ECONNREFUSED
wxc-exec exited with 0. What the guest printed:
  guest: listened on port 47443 until loop/stop appeared
```

`allow` では、ホストのプログラムが `127.0.0.1` の同じポートで、ゲストの待ち受けに届きます。`deny` では、ホストから見て、そこで待ち受けているものはありません。

### 手順 7：ライフサイクルを段階ごとに

ライフサイクルのサンドボックスは、1 つの MicroVM を複数のコマンドのために保ちます。[`configs/session.provision.json`](configs/session.provision.json) は、`run.json` と同じ 2 つのフォルダーをマップします。`process` はなく、段階と ID は `wxc-exec` が足します（[CONTRIBUTING](../../CONTRIBUTING.ja.md#mxc-のリクエストファイル)）。

<!-- mxc-config: phase=provision -->
```json
{
  "version": "1.1.0-alpha",
  "containment": "microvm",
  "microvm": {
    "image": "mcr.microsoft.com/azurelinux/base/core:3.0"
  },
  "filesystem": {
    "readonlyPaths": [
      "C:\\mxc-lab-nvx\\inputs"
    ],
    "readwritePaths": [
      "C:\\mxc-lab-nvx\\out"
    ]
  }
}
```

サンドボックスを準備（provision）して ID を取っておき、状態フォルダーを見ます。

```powershell
$id = (wxc-exec.exe --experimental --operation provision configs\session.provision.json | ConvertFrom-Json).result.sandboxId
$id
(Get-ChildItem "$env:LOCALAPPDATA\Microsoft\MXC\nvx" -Directory).Name
```

```text
microvm:<32 hexadecimal digits>
9baec7d3010350b3
aci
<the 32 digits of the ID>
images
seals
```

- ID は、`microvm:` と 32 桁の 16 進数です。自分だけのものとして扱ってください。ドキュメントは、コンテナーの ID を機密として扱い、ログとテレメトリに出さないよう求めています（[nvx.md L229-L245](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L229-L245)）。
- ID の 32 桁を名前にしたフォルダーが、このサンドボックスのものです。名前はアルファベット順に並ぶので、そのフォルダーが一覧のどこに出るかは、ID の数字によって変わります。
- `9baec7d3010350b3` は、ワンショット実行のフォルダーです。この名前は、バンドルのマニフェストの SHA-256 の、先頭 16 桁の 16 進数です（[nvx.md L272-L277](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L272-L277)）。ライフサイクルのサンドボックスは、その 1 つ上のフォルダー、つまり「別の、バージョンのないルート」（separate, unversioned root）を使い（[nvx.md L289-L292](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L289-L292)）、イメージとテンプレートも別に持ちます（[nvx.md L326-L328](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L326-L328)）。そのため `provision` はイメージをもう一度プルし、初回は数秒かかりました。

開始します。

```powershell
wxc-exec.exe --experimental --operation start --container-id $id configs\session.start.json
```

初回は、ライフサイクルのルートが自分のテンプレートをキャプチャします。

```text
aci_edge_agent: template store C:\Users\<user>\AppData\Local\Microsoft\MXC\nvx\templates: captured generation 1 of the noNic template in 1414 ms
aci_edge_agent: template store C:\Users\<user>\AppData\Local\Microsoft\MXC\nvx\templates: captured generation 2 of the nic template in 1489 ms
{"result":{}}
```

この `start` には 2.43 秒かかりました。テンプレートがあるときは、0.5 秒でした。

`exec` のリクエストには、`version` と `process` しかありません。[`configs/note.exec.json`](configs/note.exec.json) は、ゲストの `/root` にメモを書き、ゲストのブート ID、自分のプロセス ID、ホストのファイルを出力します。

<!-- mxc-config: phase=exec -->
```json
{
  "version": "1.1.0-alpha",
  "process": {
    "commandLine": "echo 'written by the first exec' > /root/note.txt; echo \"boot $(cat /proc/sys/kernel/random/boot_id)\"; echo \"pid $$\"; cat /mnt/c/mxc-lab-nvx/inputs/hello.txt",
    "timeout": 30000
  }
}
```

[`configs/read.exec.json`](configs/read.exec.json) は、ブート ID とメモを出力します。メモがなければ `no note` を出力します。

```powershell
wxc-exec.exe --experimental --operation exec --container-id $id configs\note.exec.json
wxc-exec.exe --experimental --operation exec --container-id $id configs\read.exec.json
```

```text
boot <boot ID 1>
pid 1
hello from the host
boot <boot ID 1>
written by the first exec
```

2 つのコマンドは、同じ VM で動きました。ブート ID が同じで、2 つ目のコマンドはメモを読めました。ここでは、GUID であるブート ID を `<boot ID 1>` と `<boot ID 2>` に置き換えています。

次に、両方の出力に書くコマンドと、3 秒のタイムアウトより長く動くコマンドを実行します。

```powershell
wxc-exec.exe --experimental --operation exec --container-id $id configs\stream.exec.json
wxc-exec.exe --experimental --operation exec --container-id $id configs\timeout.exec.json
wxc-exec.exe --experimental --operation exec --container-id $id configs\read.exec.json
```

```text
out 1
err 1
out 2

{"error":{"code":"backend_error","message":"NVX relayed exec timed out; workload deadline elapsed"}}
boot <boot ID 1>
written by the first exec
```

- `stream.exec.json` は、手順 5 の `order.json` と同じコマンドです。ここでは `out 1` と `err 1` がすぐに表示され、`out 2` は 2 秒後に表示されました。ライフサイクルの `exec` は、コマンドが動いている間に 1 行ずつ渡します。
- `timeout.exec.json` は、3.14 秒後に、空の行の後で、終了コード -1 で終わりました。次の `exec` は、メモのある同じ VM で動きました。タイムアウトで終わったのはコマンドで、VM ではありません。「ライブの実行では、VM が起動してネイティブの exec の操作が始まってから、ワークロードの期限を数え始める」（Live execution starts its workload deadline only after the VM has started and the native exec operation begins）とされています（[nvx.md L248-L249](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L248-L249)）。

`exec` ではポリシーを変えられず、`stop` の後の `exec` は失敗します。

```powershell
wxc-exec.exe --experimental --operation exec --container-id $id configs\network.exec.json
wxc-exec.exe --experimental --operation stop --container-id $id configs\session.stop.json
wxc-exec.exe --experimental --operation exec --container-id $id configs\read.exec.json
```

```text

{"error":{"code":"policy_validation","message":"MicroVM network policy is fixed at provision"}}
{"result":{}}

{"error":{"code":"not_started","message":"NVX exec failed; native error detail withheld to protect potentially sensitive proxy configuration"}}
```

- `network.exec.json` には `network` セクションがあります。ネットワークのポリシーは「provision の時点で固定される」（fixed at provision）ものです（[nvx.md L148](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L148)、[policy.rs L144-L152](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/nvx/policy.rs#L144-L152)）。終了コードは 1 です。
- `stop` の後の `exec` は、`not_started` と終了コード 1 で失敗します。既存のコンテナーに対する呼び出しでは、「前の provision のリクエストがプロキシの資格情報を含んでいたかどうかを、呼び出しの側では判断できないため、ネイティブのエラーの詳細を伏せる」（native error details are withheld because the call cannot determine whether the prior provision request included proxy credentials）とされています（[nvx.md L225-L227](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L225-L227)）。

サンドボックスをもう一度開始してメモを読み、サンドボックスを削除します。

```powershell
wxc-exec.exe --experimental --operation start --container-id $id configs\session.start.json
wxc-exec.exe --experimental --operation exec --container-id $id configs\read.exec.json
wxc-exec.exe --experimental --operation stop --container-id $id configs\session.stop.json
wxc-exec.exe --experimental --operation deprovision --container-id $id configs\session.deprovision.json
(Get-ChildItem "$env:LOCALAPPDATA\Microsoft\MXC\nvx" -Directory).Name
```

```text
{"result":{}}
boot <boot ID 2>
no note
{"result":{}}
{"result":{}}
9baec7d3010350b3
aci
images
seals
templates
templates-placeholder
```

2 回目の `start` では、ブート ID が違い、メモのない、新しい VM が起動しました。「start のたびに別の VM が作られる」（Each start creates a separate VM）とされています（[nvx.md L306](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L306)）。ゲストがマップしたフォルダーに書いたものは、ホストに残ります。`deprovision` の後には、サンドボックスのフォルダーはなくなっています。

段階ごとに、別の `wxc-exec` のプロセスでした。「そのため、別々の実行ツールの呼び出しで、前の呼び出しが終了するたびに、ライフサイクルの操作を順に行える」（Separate executor invocations can therefore perform lifecycle operations sequentially after each preceding invocation exits）とされています（[nvx.md L342-L343](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L342-L343)）。検証スクリプトは、ほかにも、`start` の前の `exec`（`not_started`）、2 回の `start`（`already_started`）、2 回の `stop`（`already_stopped`）、`deprovision` の後の `exec`（`stale_id`）、32 桁の 16 進数でない ID（`malformed_id`）を確かめます。

### 手順 8：SDK で同じことをする

ラボの TypeScript、C#、Rust のプログラムは、手順 4〜7 を短くまとめて行い、Hyperlight も求めます。型付きの V1 の API には MicroVM がないので、プログラムは完全なリクエストの JSON を開発用の JSON API `V1.Dev` に送り、オプトインを引数で渡します（[nvx.md L144-L145](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L144-L145)）。

| | TypeScript | C# | Rust |
|---|---|---|---|
| オプトイン | `{ experimental: true }` | `new Dev.JsonOptions { Experimental = true }` | `JsonOptions { experimental: true }` |
| 実行して結果を集める | `runJson` | `Dev.MxcContainer.RunJsonAsync` | `dev::run_json` |
| 実行しながら読む | `spawnJson` | `Dev.MxcContainer.SpawnJsonAsync` | `dev::spawn_json` |
| ライフサイクル | `provisionContainerJson`、`startContainerJson`、`runInContainerJson`、`stopContainerJson`、`deprovisionContainerJson` | `Dev.MxcLifecycle` の `ProvisionContainerJsonAsync`、`StartContainerJsonAsync`、`RunInContainerJsonAsync`、`StopContainerJsonAsync`、`DeprovisionContainerJsonAsync` | `dev::provision_container_json`、`start_container_json`、`run_in_container_json`、`stop_container_json`、`deprovision_container_json` |
| NVX のバンドル | 省略可能な依存関係 `@microsoft/mxc-sdk-nvx-runtime-win32-x64` | Windows x64 でのパッケージ `Microsoft.Mxc.Sdk.Nvx.Runtime` | `mxc-sdk` の機能 `microvm`。クレート `aci_edge_sandboxes` を取り込む |

SDK のライフサイクルのリクエストは、JSON に `phase` と `sandboxId` を含めます。手順 7 では、これを `wxc-exec` が引数から足しました。プログラムは、自分のフォルダーの `workspace\out` に書きます。

自分の言語のプログラムを、PowerShell から実行します。

TypeScript：

```powershell
cd node
npm ci
node microvm-sdk.ts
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

`npm ci` は、インストールスクリプトについての警告で終わります。これについては [L100-03](../L100-03-sdk-quickstart/README.ja.md#2-プログラムを実行する) で説明しています。C# のビルドは、出力をプロジェクトのフォルダーではなく `%TEMP%\l400-08-microvm-hyperlight` に置きます（「手順が失敗したとき」を参照）。Rust のビルドは、前提条件で説明したとおり、バンドルをダウンロードします。

このガイドで使った PC では、TypeScript のプログラムが次のように出力しました。C# と Rust のプログラムも同じ行を出力します。

```text
L400-08 MicroVM and Hyperlight through the SDK on windows x64

Part 1. The opt-in
1. Run a MicroVM request without the opt-in: MXC error backend_unavailable
   the 'microvm' backend is experimental; enable experimental features to use it

Part 2. Create and run
2. Capture a command that writes to stdout and stderr, then exits 3: exit 3
   from the guest
   Linux
   to stderr
3. Spawn a command that prints a line, sleeps 2 s and prints another: exit 0
   first
   second (1 s or more after first)
   to stderr

Part 3. One MicroVM for several commands
4. Provision, with workspace/out read-write: {"result":{"sandboxId":"microvm:<32 hexadecimal digits>"}}
5. Start: {"result":{}}
6. Exec: note the boot ID and a line in /root, write guest.txt to workspace/out, and exit 4: exit 4
7. Exec: compare the boot ID, and read the note: exit 0
   the same boot as exec 1
   written by the first exec
8. Stop: {"result":{}}
9. Deprovision: {"result":{}}
   the host reads workspace/out/guest.txt: from the guest

Part 4. Hyperlight
10. Run a Hyperlight request through the SDK: MXC error unsupported_containment
   the mxc engine does not yet support streaming for the 'hyperlight' backend

ok 1 - MicroVM needs an opt-in that the JSON cannot give (step 1: MXC error backend_unavailable: the 'microvm' backend is experimental; enable experimental features to use it)
ok 2 - a captured run returns the output and the exit code at the end (step 2: exit 3, from the guest, Linux, to stderr)
ok 3 - a spawned run hands over each line while the command runs (step 3: exit 0, first, second (1 s or more after first), to stderr)
ok 4 - a provisioned MicroVM keeps its state from one exec to the next, and its mapped folder reaches the host (step 7: the same boot, and the note from step 6; the host read guest.txt)
ok 5 - the SDK cannot run Hyperlight in MXC 1.3.0 (step 10: MXC error unsupported_containment: the mxc engine does not yet support streaming for the 'hyperlight' backend)
5 checks: 5 passed, 0 failed, 0 not run
```

- プログラムは、サンドボックスの ID を `<32 hexadecimal digits>` と出力します。
- プログラムのステップ 10：MXC 1.3.0 の SDK は、Hyperlight を実行できません。エンジンのストリーミングの振り分けに Hyperlight の場合がないため、そのエラーで答えます（[dispatch.rs L80-L97](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/dispatch.rs#L80-L97)）。`mxc-sdk` の機能 `hyperlight` を有効にしてビルドした Rust のプログラムでも、`dev::run_json` と `dev::spawn_json` は同じ答えでした。Hyperlight は、手順 9 で `wxc-exec` を使って実行します。

### 手順 9：Hyperlight

Hyperlight にはランタイムのイメージが要ります。`--setup-hyperlight` が、それを 1 回ダウンロードしてウォームアップします（[hyperlight-backend.md L77-L101](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L77-L101)）。ラボでは、ランタイム `python`、つまり「CPython 3.12」を使います（[hyperlight-backend.md L66](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L66)）。

```powershell
wxc-exec.exe --setup-hyperlight=python
```

ここでは、レイヤーのダイジェストを短くしています。

```text
hyperlight setup: pulling ghcr.io/hyperlight-dev/hyperlight-unikraft/python:initrd-v0.21.0
hyperlight setup: downloading ghcr.io/hyperlight-dev/hyperlight-unikraft/python:initrd-v0.21.0 layer sha256:79215ef4… (13 MiB)
hyperlight: booting "C:\\Users\\<user>\\AppData\\Local\\mxc-hyperlight\\python\\initrd.cpio" to warm a snapshot
hyperlight: warm-up took 2530.1ms; snapshot at "C:\\Users\\<user>\\AppData\\Local\\mxc-hyperlight\\python\\snapshot"
hyperlight setup: image home ready at "C:\\Users\\<user>\\AppData\\Local\\mxc-hyperlight"
```

6.06 秒かかりました。「カーネルはクレートに埋め込まれているので、ほかには何もダウンロードしない」（The kernel is embedded in the crate, so nothing else is downloaded）とされています（[hyperlight-backend.md L88-L89](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L88-L89)）。もう一度実行すると、`hyperlight: python snapshot already present at "…\\python\\snapshot"; nothing to do (pass --force to rebuild)` と出力します。ランタイムの名前の前には `=` を書いてください。空白にすると、`wxc-exec` はその名前をリクエストのファイルと解釈して拒否します（[main.rs L1061-L1069](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1061-L1069)）。

[`configs/hyperlight.json`](configs/hyperlight.json) は、`commandLine` に Python のソースを持ち、`run.json` と同じ 2 つのフォルダーをマップします。`--experimental` を付けないと、手順 3 と同じように、`Script code length: 708` と、`'hyperlight'` についての `backend_unavailable` で失敗します。付けると、次のようになります。

```powershell
wxc-exec.exe --experimental configs\hyperlight.json
Get-Content C:\mxc-lab-nvx\out\hyperlight.txt
```

```text
python 3.12.15 on Unikraft
mapped under /host: inputs out
read inputs/hello.txt: hello from the host
write inputs/new.txt: OSError 30
write out/hyperlight.txt: written
to stderr
two seconds later
written by the Hyperlight guest
```

- 実行には 2.16 秒かかり、終了コードは 0 でした。ゲストは、実行のたびに、セットアップで作ったスナップショットを復元します（[hyperlight-backend.md L112-L114](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L112-L114)）。
- マップしたフォルダーは「ゲストの `/host/<basename>` に」（in the guest at `/host/<basename>`）現れ、読み取り専用は「ゲストのカーネルとホストが」（the guest kernel and the host）強制します（[hyperlight-backend.md L129-L130](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L129-L130)）。`inputs` への書き込みは失敗しました。
- `to stderr` は標準エラーに出て、`two seconds later` はほかの行の 2 秒後に表示されました。ゲストの出力は、`wxc-exec` のコンソールにそのまま出ます（[hyperlight-backend.md L120](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L120)）。

さらに 5 つのリクエストで、Hyperlight が受け付けないものを確かめます。

```powershell
wxc-exec.exe --experimental configs\hl-env.json
wxc-exec.exe --experimental configs\hl-file.json
foreach ($name in 'hl-network', 'hl-cwd', 'hl-denied-inside') { wxc-exec.exe --experimental "configs\$name.json" }
```

| リクエスト | 求めるもの | 起きたこと | 終了コード |
|---|---|---|---|
| `hl-env.json` | `LAB=set by the request` の `process.env` と、`LAB` を出力する Python | `LAB = None`：変数は届かず、何も報告されなかった | 0 |
| `hl-file.json` | 読み取り専用のパスとしてのファイル `inputs\hello.txt` | `backend_error`：`hyperlight runtime error: restore hyperlight snapshot: cannot open the host directory \\\\?\\C:\\mxc-lab-nvx\\inputs\\hello.txt for the guest mount /host/hello.txt: The directory name is invalid. (os error 267)` | -1 |
| `hl-network.json` | `network` セクション | `policy_validation`：`network.egress.default is not supported by the selected backend` | 1 |
| `hl-cwd.json` | `process.cwd` | `policy_validation`：`hyperlight policy error: workingDirectory is not supported by the hyperlight backend -- guest has its own filesystem namespace` | 1 |
| `hl-denied-inside.json` | 読み書きの `out` と、拒否した `out\private` | `policy_validation`：`hyperlight policy error: deniedPaths entry \"C:\\\\mxc-lab-nvx\\\\out\\\\private\" overlaps allow list path \"C:\\\\mxc-lab-nvx\\\\out\"; Hyperlight cannot safely expose overlapping allowed and denied host paths` | 1 |

ドキュメントには、Hyperlight が受け付けるフィールドが挙がっています。`network` と `workingDirectory` は「事前の確認で拒否される」（Rejected at preflight）とされ、拒否パスは 2 つの一覧と照らして確かめると書かれています（[hyperlight-backend.md L122-L136](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L122-L136)）。無視された `process.env` には触れておらず、ディレクトリについて述べています。ファイルは実行前には拒否されず、スナップショットを復元するときに失敗しました。

## 期待する出力

| 手順 | 見えるもの |
|---|---|
| 1. 確認と準備 | Windows x64、動いているハイパーバイザー、隣に 148 個のファイルがある `wxc-exec`。Hyperlight のランタイムと NVX の状態はまだない。続いて、`inputs`、`out`、`secret`、`loop` のある `C:\mxc-lab-nvx` |
| 2. 読む | 2 つのフォルダーをマップして 1 つを拒否し、イメージがあってネットワークのセクションがないリクエストと、ラベル付きの行を出力するプローブ |
| 3. 拒否 | `--experimental` なしで `backend_unavailable`、プローブで `unsupported_containment`、イメージで `malformed_request`、MXC が確かめる 5 つの設定とエージェントが確かめる 6 つの設定で `policy_validation`。初回はテンプレートをキャプチャする。ドライランは、2 つのフォルダーのリクエストを通す |
| 4. プローブ | Linux、ユーザー 0、プロセス 1、1 つの CPU と 256 MiB 未満、`lo` だけ、マップした 2 つのフォルダー、強制される読み取り専用、隠れていて読めない拒否のフォルダー、マップしていないフォルダーはない。ログには、テンプレート `noNic` からの 2 つの複製 |
| 5. 終了コードなど | 終了コード 42、最後に出る出力、`/tmp` と `LAB`、プロセス 1 に効かない `kill -9`、-1 のタイムアウト、メモリを増やしたコールドブート |
| 6. ネットワーク | ネットワークなし、すべて許可、ルール 1 つ。変数が `10.0.0.1` を指すプロキシ。`allow` で応答し、`deny` で拒否されるホストのループバック |
| 7. ライフサイクル | ID、初回にテンプレートをキャプチャする start、どの `exec` も同じ VM、すぐに渡される行、VM を残すタイムアウト、provision で固定されるネットワーク、`stop` の後の `not_started`、2 回目の `start` での新しい VM |
| 8. SDK | どの言語でも、Hyperlight の拒否を含めて `5 checks: 5 passed, 0 failed, 0 not run` |
| 9. Hyperlight | `/host` の下に 2 つのフォルダーがある、Unikraft 上の Python 3.12.15。強制される読み取り専用と、出たそばから届く出力。無視される `process.env`、復元のときに拒否されるファイル、実行前に拒否される 3 つの設定 |

## チェックポイント

- 許可されるもの：絶対パスで指定した存在するホストのフォルダーを、読み取り専用か読み書きで、ゲストの `/mnt/c/…` に。読み書きのフォルダーの中の拒否のフォルダー。ゲストのパスで指定した `process.cwd`。`inheritDefaultEnv` を付けた `process.env`。1 時間までのタイムアウト。コールドブートになる、より多いメモリ。外向きの `allow`、または TCP のルールを付けた `deny`。外向きを `deny` にしたホストのプロキシ。ホストのループバック。開始したサンドボックスで、`exec` を 1 つずつ続けて実行すること。
- 拒否されるもの：`--experimental` のない実験的なバックエンド。レジストリのホストのないイメージ。`process.cwd` の Windows のパス。`inheritDefaultEnv` のない `process.env`。`process.env` のプロキシの変数。1 時間を超えるタイムアウト。`ui` セクション。相対パスや存在しないフォルダー。読み書きのフォルダーの中の読み取り専用のフォルダー。ICMP だけのルール。ポート 53 のプロキシや、`network` セクションのないプロキシ。`provision` の後のネットワークのポリシー。`stop` の後の `exec`。SDK からの Hyperlight と、`network` セクション、`process.cwd`、マップしたフォルダーの中の拒否パスのいずれかを含む Hyperlight。
- ゲストの中：読み取り専用のフォルダーは変更できず、拒否したフォルダーは隠れていて読めず、マップしていないフォルダーはなく、ホストの変数は届かず、`network` セクションがなければ `lo` しかない。
- ドキュメントの記述と違うか、ドキュメントに書かれていない 4 つの応答：初回、エージェントはフォルダーを確かめる前にテンプレートをキャプチャし、イメージをプルする。エージェントがプロキシを受け付けるのは、外向きの既定が `deny` の `network` セクションがある場合だけで、ドキュメントの「Runtime proxy」の行はこれに触れていない（[nvx.md L157](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L157)）。Hyperlight は `process.env` を黙って無視する。Hyperlight のパスに指定したファイルは、実行前には拒否されない。

### 自動で確かめる

[`verify.mjs`](verify.mjs) が、ラボのチェックを実行します。

```powershell
node verify.mjs
```

既定では、`refuse` のパート、つまり手順 3 を実行します。初回の後は VM を起動しません。必要なら `C:\mxc-lab-nvx` を作り、自分で作った場合は最後に削除します。

| オプション | 内容 |
|---|---|
| `--part <parts>` | 実行するパートをカンマ区切りで指定する：`refuse`（既定）、`run`（手順 4 と 5）、`network`（手順 6）、`lifecycle`（手順 7）、`hyperlight`（手順 9）、`sdk`（手順 8）、または 6 つすべてを表す `all` |
| `--lang <languages>` | `sdk` のパートで実行する言語。既定は `node`、`dotnet`、`rust`。ツールのない言語は、理由を示して飛ばす |
| `--rust-exe <path>` | `sdk` のパートで、`cargo` でビルドする代わりに、この Rust のプログラムを実行する。そのビルドの `aci-edge-sandboxes` フォルダーが隣に必要 |
| `--expect-not-run` | 代わりに、この PC で MicroVM が起動しないことを確かめる。MicroVM のパートでは、MXC が MicroVM を起動できないことを、プログラムでは、MicroVM が要るチェックを実行しなかったと報告することを確かめる |
| `--keep` | 検証スクリプトが作った `C:\mxc-lab-nvx` を残す |
| `--save <folder>` | 各ステップの出力も `<folder>\record.json` に書く。ユーザー名とコンピューター名（単語として現れるもの）、プロファイルのパスは `<user>`、`<host>`、`C:\Users\<user>` に置き換える。`User` や `Admin` のような一般的なアカウント名は、そのまま残す。ブート ID などの GUID は `<guid-1>`、`<guid-2>` などに、サンドボックスの ID は `<id-1>` などに置き換える |
| `--replay <folder>` | ステップを実行する代わりに、`--save` が書いた記録を確かめる |

ステップの間、検証スクリプトは `wxc-exec` を別のプロセスとして実行します。Ctrl+C を押すと検証スクリプトは止まりますが、`wxc-exec` はそのステップを最後まで行い、VM を削除します。このガイドでは、これを試していません。`network` のパートは空いているポートで自分のプロキシを動かし、`hyperlight` のパートには手順 9 のランタイムが要ります。

このガイドで使った PC での、`refuse` のパートの出力です。各ステップの進み具合を表す行の後の部分を示します。

```text
L400-08 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, wxc-exec 1.3.0+6ed7dd96, hypervisor running, Hyperlight python runtime installed
PASS  Refused without --experimental: MicroVM is experimental — exit -1, backend_unavailable: the 'microvm' backend is experimental; enable experimental features to use it
PASS  --probe with a request: only ProcessContainer requests can be probed — exit 1, unsupported_containment: request-aware probe supports only ProcessContainer containment; got microvm
PASS  Refused when MXC reads it: an image without a registry host (refuse-image.invalid.json) — exit 1, malformed_request: Configuration parse error: Invalid one-shot request: Invalid configuration at `microvm.image`: microvm.image …
PASS  Refused: a Windows path as process.cwd (refuse-cwd.json) — exit 1, policy_validation: NVX process.cwd must be an absolute POSIX guest path
PASS  Refused: process.env without inheritDefaultEnv (refuse-env.json) — exit 1, policy_validation: NVX process.env requires inheritDefaultEnv=true
PASS  Refused: a proxy variable in process.env (refuse-proxy-env.json) — exit 1, policy_validation: NVX rejects proxy environment variables; use runtimeConfig.networkProxy
PASS  Refused: a timeout of more than one hour (refuse-timeout.json) — exit 1, policy_validation: NVX process.timeout must not exceed 3600000 ms (one hour)
PASS  Refused: a ui section (refuse-ui.json) — exit 1, policy_validation: NVX does not support UI policy
PASS  Refused: a relative host path (refuse-relative.json) — exit 1, policy_validation: NVX signed bundled agent: malformed_request: filesystem.readonlyPaths must be an absolute host path: inputs
PASS  Refused: a host folder that does not exist (refuse-missing.json) — exit 1, policy_validation: NVX signed bundled agent: policy_validation: filesystem.readonlyPaths entry C:\mxc-lab-nvx\does-not-exist is …
PASS  Refused: a read-only folder inside a read-write one (refuse-ro-in-rw.json) — exit 1, policy_validation: NVX signed bundled agent: policy_validation: filesystem.readonlyPaths entry C:\mxc-lab-nvx\out\private lies i…
PASS  Refused: a rule for ICMP only (refuse-icmp.json) — exit 1, policy_validation: NVX signed bundled agent: policy_validation: OpenVMM cannot select ICMP by itself
PASS  Refused: a proxy on port 53 (refuse-proxy-53.json) — exit 1, policy_validation: NVX signed bundled agent: policy_validation: a network proxy needs a port other than 53, where OpenVMM answer…
PASS  Refused: a proxy without a network section (refuse-proxy-alone.json) — exit 1, policy_validation: NVX signed bundled agent: policy_validation: a network proxy needs a network section whose egress default is …
PASS  No refused request started a VM: their --log-file has no "NVX sandbox started" line — 13 logs, no VM
PASS  --dry-run checks run.json: run.json passes — exit 0, "validation passed"
PASS  --dry-run checks MXC's own rules: refuse-cwd.json fails — exit 1, "validation failed: NVX process.cwd must be an absolute POSIX guest path"
PASS  --dry-run asks the NVX agent about the network: refuse-icmp.json fails — exit 1, "validation failed: NVX signed bundled agent: policy_validation: OpenVMM cannot select ICMP by itself"
PASS  --dry-run only warns about a host folder that does not exist: refuse-missing.json passes — exit 0, "validation passed", after a WARNING that the folder does not exist
PASS  --dry-run does not see a read-only folder inside a read-write one: refuse-ro-in-rw.json passes — exit 0, "validation passed"

20 passed, 0 failed, 0 skipped
```

このガイドの実行の記録は、パートごとに 1 つずつ [`records`](records) にあります。記録を再生すれば、ハイパーバイザーがなくても、Node.js のあるどのシステムでも、検証スクリプトを確かめられます。

```powershell
node verify.mjs --replay records/refuse
node verify.mjs --replay records/run
node verify.mjs --replay records/network
node verify.mjs --replay records/lifecycle
node verify.mjs --replay records/hyperlight
node verify.mjs --replay records/sdk
```

それぞれ `20 passed, 0 failed, 0 skipped`、`18 passed, 0 failed, 0 skipped, 1 noted`、`6 passed, 0 failed, 0 skipped, 1 noted`、`17 passed, 0 failed, 0 skipped`、`10 passed, 0 failed, 0 skipped`、`10 passed, 0 failed, 0 skipped` で終わります。注記（noted）は、`--log-file` が記録した起動と、ゲストのプロキシの変数を示します。

GitHub のランナーでは、ワークフロー [`l400-08-microvm-hyperlight.yml`](../../.github/workflows/l400-08-microvm-hyperlight.yml) がこのラボを実行します。2026-12-26 の時点で、GitHub の Windows のランナーでは Hyper-V と Windows ハイパーバイザー プラットフォームが有効で、MicroVM と Hyperlight のゲストが起動しました。Windows のジョブは、TypeScript の SDK の npm パッケージにある `wxc-exec.exe` と、`@microsoft/mxc-sdk-nvx-runtime-win32-x64` にある NVX のバンドルを、リリースの zip と同じように 1 つのフォルダーにコピーします。そして、`refuse` のパート、Python のランタイムを入れる前の `hyperlight` のパート、`wxc-exec --setup-hyperlight=python`、`run`、`network`、`lifecycle`、`hyperlight`、`sdk` のパートを順に実行します。ランタイムを入れる前の `hyperlight` のパートでは、ランタイムがないときのメッセージを確かめます。ランナーで MicroVM が起動しなければ、このジョブは失敗します。2026-12-26 には、最初の 5 回の実行のうち 1 回が、OpenVMM が CPU を受け付けないランナーに当たりました（`E_CPU_UNLISTED`。[手順が失敗したとき](#手順が失敗したとき)を参照）。そのランナーでは、`refuse` のパートと Hyperlight のゲストは成功し、MicroVM は 1 つも起動しませんでした。このとき、ジョブのステップ `Why MicroVMs did not start` が原因を示します。ジョブを再実行すれば、別のランナーに当たります。ジョブは、ランナーの CPU も出力します。Ubuntu のジョブでは、ラボは Windows x64 でしか実行できないと検証スクリプトが出力すること、3 つのプログラムがビルドでき、すべてのチェックを実行しなかったと報告することを確かめます。どちらのジョブも、6 つの記録を再生します。

## 手順が失敗したとき

| 見えるもの | 理由 | 対処 |
|---|---|---|
| `node lab.mjs check` の `aci-edge-sandboxes beside it: missing (use the x64 folder of the release zip; MicroVM needs it)`、または終了コード -1 の `backend_unavailable` と `NVX signed bundled agent: backend_unavailable: no agent bundle is beside C:\\…: copy the aci-edge-sandboxes directory that the build staged next to the executable or its directory, or set ACI_EDGE_SANDBOXES_AGENT_ARTIFACTS_DIR`。ドライランでも同じ | バンドルが `wxc-exec.exe` の隣にない。たとえば TypeScript の SDK の `bin\x64` フォルダーの場合 | 前提条件のとおりに、リリースの zip の `x64` フォルダーを使う |
| `node lab.mjs check` の `Hypervisor running: no (MicroVM and Hyperlight need Hyper-V or Windows Hypervisor Platform)` | PC でハイパーバイザーが動いていない | 前提条件のとおりに、管理者に Windows ハイパーバイザー プラットフォームを有効にして再起動してもらう |
| 終了コード -1 の `backend_error` と `sandbox aci-edge-sandboxes:… failed to start: cannot attach to the guest: Unable to read beyond the end of the stream.`。同じメッセージの後のほうに `fatal error: [E_CPU_UNLISTED] failed to launch vm worker` と `CPUID 0xd.17 is outside the profile` がある。その前に、警告 `NVX platform snapshots are unavailable, so sandboxes cold boot: …` | NVX のバンドルにある仮想マシン モニターの OpenVMM（ログでは版 0.4.0）は、ホストから CPU のプロファイル（ここでは `intel.host.v1`）を作り、その外にある CPUID の項目を示す CPU を受け付けない。CPUID のリーフ 0xD のサブリーフ 17 と 18 は、Intel AMX のタイルの状態を表す（[Linux の fpu/types.h L126-L127](https://github.com/torvalds/linux/blob/v6.12/arch/x86/include/asm/fpu/types.h#L126-L127)）。MXC には「対応していないホストは、起動の時点で失敗する」（Unsupported hosts still fail at startup）としか書かれていない（[nvx.md L26-L27](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L26-L27)）。先にテンプレートの取得が失敗するが、MXC はそれを警告として出すだけなので（[runner.rs L306-L314](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/nvx/runner.rs#L306-L314)）、`refuse` のパートは成功する | MicroVM は別の PC で実行する。同じランナーでも、Hyperlight のゲストは起動した。CI では、ジョブを再実行する |
| `--setup-hyperlight requires Windows Hypervisor Platform (WHP). Enable the HypervisorPlatform optional feature and reboot.` | `wxc-exec` が Windows ハイパーバイザー プラットフォームを使えない（[main.rs L1072-L1079](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1072-L1079)） | 同上 |
| 終了コード -1 の `backend_unavailable` と `hyperlight is not available on this host: no hyperlight image found for the python runtime. searched …` | ランタイムがインストールされていない（[hyperlight-backend.md L166](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L166)） | `wxc-exec.exe --setup-hyperlight=python` を実行する（手順 9） |
| `malformed_request` と `--setup-hyperlight takes no config path; name runtimes with --setup-hyperlight=python` | `=` の代わりに空白を書いた | `--setup-hyperlight=python` と書く |
| `dotnet build` か `dotnet run` で、30 回の `error MSB3021: Unable to copy file "…\microsoft.mxc.sdk.nvx.runtime\1.3.0\runtimes\win-x64\aci-edge-sandboxes\provenance\…" to "bin\Debug\net8.0\aci-edge-sandboxes\provenance\…". … exceeds the OS max path limit. The fully qualified file name must be less than 260 characters.` | NVX のランタイムのパッケージはパスの長いファイルをコピーするので、深いフォルダーにあるプロジェクトでは、ビルドの出力が 260 文字を超える。[v1.3.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.3.0) は、このパッケージについて MSB3030 に触れている | ラボの [`Directory.Build.props`](dotnet/Directory.Build.props) は、ビルドの出力を `%TEMP%\l400-08-microvm-hyperlight` に移す。これを残すか、プロジェクトを短いフォルダーに置く |
| `cargo` 1.100 で、`failed to run custom build command for mxc-sdk v1.3.0` と `Error: Os { code: 2, kind: NotFound, message: "The system cannot find the file specified." }` | 機能 `microvm` では、ビルドスクリプトが自分の出力フォルダーから Cargo のプロファイルのフォルダーを探す。`mxc-sdk` は 3 つ上のフォルダーをたどり（[verify_nvx_runtime_signatures.rs L24-L33](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/build/verify_nvx_runtime_signatures.rs#L24-L33)）、`aci_edge_sandboxes` 0.1.2 は `build\<package>-<hash>\out` を前提にする（[agent_bundle.rs](https://docs.rs/crate/aci_edge_sandboxes/0.1.2/source/build/agent_bundle.rs)）。Cargo 1.100.1 は `build\<package>\<hash>\out` に書いたので、バンドルは `mxc-sdk` が探す場所になかった。2026-12-25 に、GitHub の Windows のランナーで起きた | Rust 1.93 でビルドする。ラボの [`rust-toolchain.toml`](rust/rust-toolchain.toml) が、それを選ぶ。`cargo +stable` で上書きしない |
| `node lab.mjs proxy` の `Something on this PC already listens on 127.0.0.1:47080. …`、または `node lab.mjs loopback` の 47443 についての同じメッセージ | ほかのプログラムがそのポートを使っている | それを止めるか、`lab.mjs` とリクエストのポートを変える |
| 終了コード -1 の `backend_error` と、メッセージ `backend_error: NVX workload did not complete normally: failed: the workload's working directory does not exist, …` | `process.cwd` が、ゲストに存在しないフォルダーを指している | `/tmp` など、イメージにあるフォルダーを使う |
| `not_started`、`already_started` などのライフサイクルのエラーと、`native error detail withheld to protect potentially sensitive proxy configuration` | サンドボックスが適切な段階にないか、「ほかの動いているプロセスが VM を制御している」（another live process controls the VM）（[nvx.md L344-L346](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L344-L346)） | 段階を確かめ、1 つのサンドボックスには、一度に 1 つの `wxc-exec` だけを実行する |

このガイドでは、次のメッセージを自分の PC で確かめました。バンドルの不足、ランタイムの不足（ランタイム `node` で確かめた）、`--setup-hyperlight` の後の空白、MSB3021、使用中のポート、存在しない作業フォルダー、ライフサイクルのエラーです。Cargo の失敗と、CPU を受け付けない失敗は CI で起きたもので、ハイパーバイザーについての 2 つのメッセージは、実行ではなくコードに基づきます。

## 片付け

```powershell
node lab.mjs clean
```

```text
removed C:\mxc-lab-nvx
```

手順 7 の途中でやめた場合は、先にサンドボックスを停止して削除します。サンドボックスが動いていなければ、`stop` は `already_stopped` と終了コード 1 で答えます。そのまま `deprovision` に進んでください。

```powershell
wxc-exec.exe --experimental --operation stop --container-id $id configs\session.stop.json
wxc-exec.exe --experimental --operation deprovision --container-id $id configs\session.deprovision.json
```

NVX エージェントはイメージとテンプレートを、`--setup-hyperlight` はランタイムを保持します。これらを削除するには、MicroVM が動いていないことを確かめてから、2 つのフォルダーを削除します。「参照をもう一度プルするか、ディスクの領域を空けるには、MicroVM のリクエストや、プラットフォームを持つ SDK のプロセスが使っていないときに、このディレクトリを削除する。次のリクエストが、ディレクトリをもう一度作り、新しいテンプレートをキャプチャする」（To pull a reference again or reclaim disk space, delete the directory while no MicroVM request or platform-owning SDK process is using it; the next request creates it again and captures new templates）とされています（[nvx.md L287-L289](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L287-L289)）。ほかの作業で MicroVM や Hyperlight を使う場合は、残しておいてください。

```powershell
Get-Process openvmm, wxc-exec -ErrorAction SilentlyContinue
foreach ($dir in "$env:LOCALAPPDATA\Microsoft\MXC\nvx", "$env:LOCALAPPDATA\mxc-hyperlight") { if (Test-Path $dir) { Remove-Item -Recurse -Force $dir } }
```

MicroVM が動いていなければ、`Get-Process` は何も出力しません。続いて、手順 8 でビルドしたものと、2 つのログを削除します。

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, node\node_modules, dotnet\workspace, rust\workspace, rust\target, (Join-Path ([IO.Path]::GetTempPath()) 'l400-08-microvm-hyperlight')
Remove-Item -ErrorAction SilentlyContinue "$env:TEMP\l400-08.log", "$env:TEMP\l400-08-memory.log"
```

## 学んだこと

- MicroVM は、レジストリのイメージにある Linux のコマンドを、ハイパーバイザーの動いている Windows x64 で、専用の VM の中で実行します。MXC v1.3.0 では実験的な機能で、SDK からは開発用の JSON API でしか使えません。
- MXC はプロセスの設定を自分で確かめ、NVX エージェントはフォルダーとネットワークを確かめます。ドライランは両方に確かめますが、フォルダーについては確かめません。初回、エージェントはフォルダーを確かめる前に、テンプレートをキャプチャしてイメージをプルします。
- ゲストに見えるのはマップしたフォルダーだけで、`/mnt/c` の下にあります。読み取り専用は強制され、拒否したエントリーは隠れます。ホストの変数は届かず、既定では 1 つの CPU と 256 MiB で、メモリを増やすとコールドブートになります。コマンドはプロセス 1 として動きます。
- `network` セクションがなければ、ネットワークはありません。外向きのルール、外向きを `deny` にしたホストのプロキシ、ホストのループバックは、それぞれ決まった出口か入口を開きます。
- ライフサイクルのサンドボックスは、`start` から `stop` まで VM を保ち、ポリシーは provision の時点で固定されます。タイムアウトで終わるのはコマンドで、VM ではありません。`start` のたびに、新しい VM が起動します。
- `wxc-exec` はワンショットの MicroVM の出力を集めて出力しますが、ライフサイクルの `exec`、SDK の spawn、Hyperlight は、出たそばから渡します。
- Hyperlight は、スナップショットから復元したマイクロ VM で Python のソースを実行します。フォルダーは `/host` の下にあり、ネットワークはありません。MXC v1.3.0 では SDK ではなく `wxc-exec` で実行し、`process.env` は無視されます。

## 次のラボ

L400-08 は、このガイドの最後のラボです。[ラボのカタログ](../README.ja.md) には、ラボがレベルと観点ごとに並んでいます。[アーキテクチャ 09：実験的なバックエンド](../../docs/ja/architecture/09-experimental-backends.md) では実験的なバックエンドを比べ、[アーキテクチャ 13：ソースコードの歩き方](../../docs/ja/architecture/13-walking-through-the-source.md) では MXC のコードをどこから読むかを示しています。

## 検証の記録

| 項目 | 値 |
|---|---|
| 日付 | 2026-12-25 と 2026-12-26（日本時間） |
| Windows | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64。Hyper-V は有効、Windows ハイパーバイザー プラットフォームは無効で、ハイパーバイザーは動いている。PowerShell 7.6.11 と Windows PowerShell 5.1.26100.10229、npm 11.21.3 を含む Node.js 24.24.0、.NET SDK 10.0.405 |
| MXC | リリースの zip の `wxc-exec.exe` 1.3.0+6ed7dd96 と、その `aci-edge-sandboxes` フォルダー（148 ファイル、69.5 MiB）。2026-12-25 には、この 148 個のファイルの SHA-256 ダイジェストが、npm パッケージ `@microsoft/mxc-sdk-nvx-runtime-win32-x64` 1.3.0、NuGet パッケージ `Microsoft.Mxc.Sdk.Nvx.Runtime` 1.3.0、`aci_edge_sandboxes` 0.1.2 を使った Rust のビルドの、それぞれのバンドルと同じだった。3 つの言語の SDK 1.3.0 |
| ゲスト | イメージ `mcr.microsoft.com/azurelinux/base/core:3.0`。Hyperlight のランタイム `python`、`initrd-v0.21.0`、Python 3.12.15 |
| CI | 2026-12-26 のラボのワークフローの実行 51820121753。`windows-latest`（イメージ `windows-2025-vs2026` 20261213.340.1、Windows Server 2025 Datacenter、ビルド 26100、Hyper-V と Windows ハイパーバイザー プラットフォームが有効でハイパーバイザーが動いている、Node.js 24.24.0、Rust 1.93.1）で、npm パッケージ 1.3.0 の `wxc-exec` 1.3.0+6ed7dd96 と NVX のバンドルを使った。`refuse` のパートは 20 passed、ランタイムを入れる前の `hyperlight` のパートは 5 passed。`--setup-hyperlight=python` は、1632.4 ms のウォームアップの後、終了コード 0 で終わった。残りの 5 つのパートは 3 分 6 秒で、61 passed と 3 noted。`ubuntu-24.04` では、ラボは Windows x64 でしか実行できないと検証スクリプトが出力し、3 つのプログラムはビルドでき、すべてのチェックを実行しなかったと報告した。どちらでも、6 つの記録の再生は上のとおり。それより前の実行 51819301881 は、ワークフローの最初の版で、ランナーでは MicroVM が起動しないことを確かめるはずだったが、起動することが分かった。同じイメージで実行した 2026-12-26 の実行 51828932228 は、OpenVMM が CPU を受け付けないランナー（`E_CPU_UNLISTED`、プロファイル `intel.host.v1`）に当たった。`refuse` のパートは 20 passed、ランタイムを入れる前の `hyperlight` のパートは 5 passed で、残りの 5 つのパートは、MicroVM が 1 つも起動しなかったので 21 passed、11 failed だった。そのランナーでも Hyperlight のゲストは動いた。次の実行 51830596225 は成功した |
| 手順 | 書いてあるとおりに、それぞれのシェルの 1 つのセッションで実行した。PowerShell 7 では、NVX の状態も Hyperlight のランタイムもない新しい PC から 290.0 秒で、開始前の CPU 使用率は 21〜91%。Windows PowerShell 5.1 では、1 回目の実行の状態のまま 232.5 秒で、PC のほかの作業のため、手順 4〜6 の前の CPU 使用率は 80〜100%。手順の中の時間は、PowerShell 7 での 1 回目の実行のもの。この README を書いた後に、PowerShell 7 で新しい PC から 2 回目を実行した。時間、ID、手順 7 の ID のフォルダーの位置を除いて同じものを出力し、239.8 秒かかった。開始前の CPU 使用率は 32〜78%。手順 3 の初回のテストは 2026-12-26 に実行し、CPU 使用率は 15〜36% |
| 手順 8 | TypeScript のプログラムは 7.13 秒、`dotnet run` はビルドを含めて 18.95 秒、含めずに 10.07 秒。Rust のプログラムは CI で Rust 1.93.1 を使ってビルドし（実行 51801618363）、このガイドで使った PC で 7.17 秒で動いた。その PC では、`cargo run` 自体は実行していない。機能 `hyperlight` を有効にしてビルドした Rust のプログラム（実行 51802992053）で、Hyperlight の拒否を確かめた。Cargo 1.100.1 の失敗は、実行 51800689683 のもの |
| 検証スクリプト | 2026-12-26 に、6 つのパートを `--save` で実行した。実行前の CPU 使用率は 14〜72%：`refuse` は 20 passed、`run` は 18 passed と 1 noted、`network` は 6 passed と 1 noted、`lifecycle` は 17 passed、`hyperlight` は 10 passed、`sdk` は 10 passed |
| 変更した記録 | 6 つの記録を変更した 131 個のコピーでも、スクリプトを確かめた。どれも何も実行せずに確かめ、それぞれが意図した形になっていることも確認した。内訳は、変更が 121 個、対照が 10 個。変更には次のものがある：オプトインが不要、フォルダーを確かめるドライラン、VM を起動する拒否されたリクエスト、書き込めた読み取り専用のフォルダー、読めた拒否のファイル、見える secret フォルダー、ゲストに届くホストの変数、複数の CPU、ネットワークのセクションなしのネットワーク、すべてを通すルール、使われないプロキシ、`deny` で応答するホストのループバック、失われたメモ、VM を終わらせるタイムアウト、同じ VM での 2 回目の `start`、provision の後に受け付けられたネットワークのポリシー、SDK からの Hyperlight、Hyperlight が受け付けたファイル、プログラムの失敗したチェック。どの変更も意図したチェックだけを失敗させ、対照は通った |
| 検証していないこと | MicroVM が動かない Windows on Arm と Linux、および Linux での Hyperlight。Windows ハイパーバイザー プラットフォームが有効で Hyper-V のない PC と、ハイパーバイザーが動いていない PC。表示言語が英語でない PC。`mcr.microsoft.com/azurelinux/base/core:3.0` 以外のイメージ。UDP の外向きのルールと、プロキシを通る HTTPS。プロキシのウィンドウ、検証スクリプトの実行中、`wxc-exec` の実行中での Ctrl+C。このガイドで使った PC での `cargo run`。`python` 以外の Hyperlight のランタイム（ないときのメッセージを除く） |
