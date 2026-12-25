# L400-07 実験的なバックエンドである Windows Sandbox

[English](README.md) | 日本語

> **レベル：** L400 · **所要時間：** 約 60 分。VM を起動する 2 つの手順（それぞれ数分）を含む · **実行環境：** オプション機能の Windows Sandbox を有効にした Windows 11 Pro、Enterprise、Education。x64 で検証 · **対象：** MXC v1.3.0（`6ed7dd9`）

## 目的

Windows Sandbox は Windows に含まれる機能です。「アプリケーションを安全に実行するための、軽量で分離されたデスクトップ環境を提供する」（offers a lightweight, isolated desktop environment for safely running applications）もので、「サンドボックスは一時的なものだ。閉じると、すべてのソフトウェア、ファイル、状態が削除される。起動するたびに新しいインスタンスになる」（The sandbox is temporary; closing it deletes all software, files, and state. Each launch provides a fresh instance.）と説明されています（[Windows Sandbox](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/)）。Windows をもう 1 つ用意する必要はありません。「サンドボックスの起動に Windows の別のコピーを必要とせず、Dynamic Base Image の技術が、ホストにすでにインストールされている Windows を使う」（Rather than requiring a separate copy of Windows to boot the sandbox, Dynamic Base Image technology uses the copy of Windows already installed on the host.）からです（[Windows Sandbox のアーキテクチャ](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-architecture)）。

MXC v1.3.0 は、ワークロードをこの中で実行できます。「Windows Sandbox バックエンドは、Windows Sandbox を使って VM レベルの分離を提供する。実験的な機能であり、`--experimental` が要る」（The Windows Sandbox backend provides VM-level isolation using Windows Sandbox. It is experimental and requires `--experimental`.）とされています（[windows-sandbox.md L7-L9](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L7-L9)）。このバックエンドには 2 つのモードがあります（[windows-sandbox.md L11-L18](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L11-L18)）。

- **作成して実行（create-and-run）**。このラボではワンショット実行と呼びます。`wxc-exec` を呼ぶたびに新しい VM を起動し、その中でコマンドを 1 つ実行してから、VM を破棄します。
- **ライフサイクル**：`provision`、`start`、必要なだけの `exec`、`stop`、`deprovision` が 1 つの VM を共有します。呼び出しの合間は、ホストのデーモンが VM を動かし続けます。

次の 5 つのルールが、このバックエンドと ProcessContainer の違いです。ラボでは、そのそれぞれを確かめます。

1. **実験的な機能である。** どの呼び出しにも `--experimental` が要り、リクエストは契約 `1.1.0-alpha` を使います。この契約は「実験的な機能を含み、予告なく変わることがある」（includes experimental features and may change without notice）ものです（[schema.md L8-L10](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L8-L10)）。
2. **フォルダーを、同じパスで。** ゲストから見えるのは、リクエストがマップしたホストのフォルダーだけです。読み取り専用か読み書きで、ホストと同じパスに現れます（[windows-sandbox.md L155-L156](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L155-L156)）。ファイル、入れ子のフォルダー、マップしたフォルダーの中の拒否パスは拒否されます。
3. **ネットワークのセクションは書けない。** `network` セクションのあるリクエストは、空でも、拒否だけでも拒否されます（[windows-sandbox.md L159](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L159)）。
4. **VM は一度に 1 つ。** MXC は VM を起動する前に名前付きミューテックスを取ります。また、自分が起動したと証明できないサンドボックスには手を出しません（[windows-sandbox.md L91-L94](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L91-L94)）。
5. **使い捨てか、保持か。** ワンショット実行は毎回新しい VM を使います。ライフサイクルのサンドボックスは、`start` から `stop` まで VM をディスクごと保ちます。

```mermaid
flowchart TB
    subgraph P1["パート 1：VM なし。スロットは押さえたまま"]
        direction LR
        S1["1. PC を確かめ、準備する"] --> S2["2. リクエストとプローブ"] --> S3["3. MXC が拒否するもの"] --> S4["4. 受け付けた後のビジー"]
    end
    subgraph P2["パート 2：使い捨ての VM"]
        direction LR
        S5["5. プローブのワンショット実行"]
    end
    subgraph P3["パート 3：保持する VM"]
        direction LR
        S6["6. ライフサイクルを段階ごとに"]
    end
    subgraph P4["パート 4：読むだけ（実行しない）"]
        direction LR
        S7["7. 破棄と回復"]
    end
    P1 --> P2 --> P3 --> P4
```

手順 1〜4 では VM を起動しません。ヘルパーがミューテックスを押さえているので、MXC が受け付けたリクエストも、VM を起動する代わりに 5 秒か 20 秒後にビジーで失敗します。MXC が VM を起動する前に行うチェックを、1 分ほどですべて確かめられます。手順 5 と 6 は、それぞれ VM を 1 つ起動します。手順 7 では、このガイドで実行しなかったケースについてコードを読みます。

## 対象者と観点

プロセスのコンテナーより強い境界が要るエキスパートとエージェント開発者向けです。ワークロードを専用の Windows で実行し、後に何も残したくない場合を想定しています。先に、`wxc-exec` とリクエストのファイルについては [L100-01](../L100-01-run-with-wxc-exec/README.ja.md) を、実行前のチェックについては [L200-05](../L200-05-pre-run-checks/README.ja.md) を、ライフサイクルの段階については [L300-02](../L300-02-isolation-session/README.ja.md) か [L300-03](../L300-03-wslc/README.ja.md) を済ませておいてください。開発用の契約と、実験的なバックエンドを使うためのオプトインは [L400-04](../L400-04-dev-json-api/README.ja.md) で、このバックエンドの概要は [実験的なバックエンド](../../docs/ja/architecture/09-experimental-backends.md#windows-sandbox) で説明しています。

このラボでは、次の問いに答えます。MXC は VM を起動する前に何を確かめ、どのリクエストを拒否するのか。サンドボックスの中のワークロードには、ホストの何が見えるのか（どのフォルダー、どの環境変数、どのネットワーク）。MXC はどうやって VM を 1 つに保つのか。別のサンドボックスが動いているとどうなるのか。ライフサイクルのサンドボックスは、2 つの `exec` の間に何を保つのか。`wxc-exec` を起動するプログラムは、VM を残さないために何をしなければならないのか。

## 前提条件

- Windows Sandbox を実行できる PC。Microsoft Learn に載っているエディションは Windows Pro、Enterprise、Pro Education/SE、Education で、Home は含まれません（[Windows Sandbox](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/)）。また、「Arm64（Windows 11 バージョン 22H2 以降）か AMD64 のアーキテクチャ」（Arm64 (for Windows 11, version 22H2 and later) or AMD64 architecture）、BIOS で有効にした仮想化、4 GB 以上の RAM（8 GB を推奨）、1 GB 以上の空きディスク、2 つ以上の CPU コア（ハイパースレッディングのある 4 コアを推奨）が必要です（[Windows Sandbox のインストール](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-install)）。このガイドでは、x64 の Windows 11 Enterprise で検証しました。
- Windows Sandbox が有効になっていること。有効にすると PC の構成が変わり、管理者と再起動が必要です。ラボはこれを行いません。**Windows の機能の有効化または無効化**（英語の表示では **Turn Windows Features on or off**）で **Windows Sandbox** を選ぶか、管理者として開いた PowerShell で次を実行します（[Windows Sandbox のインストール](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-install)）。

  ```powershell
  Enable-WindowsOptionalFeature -FeatureName "Containers-DisposableClientVM" -All -Online
  ```

  管理者権限なしで確かめるには、次を実行します（[windows-sandbox.md L195](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L195)）。

  ```powershell
  Test-Path "$env:WINDIR\System32\WindowsSandbox.exe"
  ```

  MXC も同じファイルを探します（[availability.rs L14-L18](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/availability.rs#L14-L18)）。

- `wxc-exec.exe` と、このバックエンド用の 2 つのプログラム `wxc-windows-sandbox-daemon.exe` と `wxc-windows-sandbox-guest.exe` が、同じフォルダーにあること。[MXC の環境の準備](../../docs/ja/05-setup.md#手順-3実行ツールを入手する) のとおりに展開したリリースの zip には、`x64` と `arm64` のそれぞれに 3 つのファイルがあります。TypeScript の SDK の `bin\x64` フォルダーにもあり、v1.3.0 では zip のものと SHA-256 が一致しました（2026-12-25 に確認）。ラボのスクリプトは、`MXC_EXECUTOR` に `wxc-exec.exe` のフルパスを設定していればそれを使い、なければ `PATH` で最初に見つかる `wxc-exec.exe` を使います。
- **ゲストは `wxc-exec.exe` のフォルダーを読める。** ゲストエージェントがそのフォルダーから実行されるため、MXC はこのフォルダーを、ゲストに `C:\Sandbox-Guest` として読み取り専用でマップします（[windows-sandbox-reference.md L129-L134](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L129-L134)、[vm.rs L84-L90](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/vm.rs#L84-L90)、[one_shot.rs L54](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L54)）。ワークロードは、そこにあるファイルをすべて読めます。このフォルダーには MXC のファイルだけを置き、メモや鍵などの自分のファイルは置かないでください。ゲストに何が見えるかは、手順 1 の `node lab.mjs check` で分かります。
- **ほかの Windows Sandbox が動いていない。** Windows が一度に実行できるサンドボックスは 1 つです。ワンショット実行は VM を起動する前に、誰が起動したかにかかわらず、名前が `WindowsSandbox` で始まるプロセスを探します。自分が起動したと証明できないものが動いていれば、起動を拒否します（[teardown.rs L22](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/teardown.rs#L22)、[L118-L158](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/teardown.rs#L118-L158)、[L526-L532](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/teardown.rs#L526-L532)）。PC のほかのツールが Windows Sandbox を使っていることもあります。VM を起動する手順の前には、毎回確かめてください（[windows-sandbox-reference.md L304](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L304)）。

  ```powershell
  Get-Process | Where-Object { $_.ProcessName -like "WindowsSandbox*" }
  ```

  サンドボックスが動いていなければ、何も表示されません。閉じてよいのは、自分が起動したサンドボックスだけです。MXC のために、ほかのツールのサンドボックスを閉じないでください。

- ラボのスクリプト用の Node.js 22 以降と、PowerShell 7 か Windows PowerShell 5.1。手順は両方のシェルで検証しました。

ラボ自体には管理者権限は要りません。コマンドは PowerShell で、リポジトリにあるこのラボのフォルダー `workshops/L400-07-windows-sandbox` で実行します。手順 1 では、別のフォルダー `C:\mxc-lab-wsb` を作ります。

## 手順

### 手順 1：PC を確かめ、`C:\mxc-lab-wsb` を用意する

```powershell
node lab.mjs check
```

このガイドで使った PC で、リリースの zip の `wxc-exec.exe` を使ったときの出力です。

```text
Windows Sandbox installed: yes
Windows Sandbox running: no
wxc-exec: C:\Users\<user>\mxc\v1.3.0\x64\wxc-exec.exe (1.3.0+6ed7dd96)
  wxc-windows-sandbox-daemon.exe: present
  wxc-windows-sandbox-guest.exe: present
  the guest sees this folder, read-only, as C:\Sandbox-Guest: 15 entries (aci-edge-sandboxes, dotnet, libmxc_ffi.so, lxc-exec, mxc-diagnostic-console.exe, mxc-wslc-gateway.tar, mxc_ffi.dll, unix-test-proxy, …)
Lab folder: C:\mxc-lab-wsb does not exist; run node lab.mjs setup
```

- `installed` は、MXC が確かめるのと同じファイルを確かめます。
- `running` は、名前が `WindowsSandbox` で始まるプロセスと、Windows Sandbox のコマンドラインツール `wsb.exe` を一覧します。動いているものがあれば、前提条件のとおり、終わるまで待ちます。
- `wxc-exec` は、ラボが使う実行ツールと、そのファイルのバージョンです。その下の 2 行で、2 つのプログラムを確かめます。
- `the guest sees this folder` の行は、ゲストに `C:\Sandbox-Guest` として見えるフォルダーの中身です。ここでは、リリースの zip の `x64` フォルダーにある 15 個の項目です。

次に、`C:\mxc-lab-wsb` を作ります。

```powershell
node lab.mjs setup
```

```text
Created C:\mxc-lab-wsb: inputs\hello.txt, inputs\probe.cmd, secret\token.txt and an empty out folder.
```

| ホストのフォルダー | 中身 | リクエストでの扱い |
|---|---|---|
| `C:\mxc-lab-wsb\inputs` | `hello from the host` という行のある `hello.txt` と、プローブの `probe.cmd` | 読み取り専用 |
| `C:\mxc-lab-wsb\out` | 空。プローブがここに `result.txt` を書く | 読み書き |
| `C:\mxc-lab-wsb\secret` | `lab-token-that-stays-on-the-host` という行のある `token.txt` | マップしない |

このバックエンドはフォルダーをゲストの同じパスにマップするので、リクエストに書いたパスは、ホストでもゲストでも同じフォルダーを指します。`C:` のルートにある決まったフォルダーを使えば、どの PC でも同じリクエストを使えます。

### 手順 2：リクエストとプローブを読む

[`configs/run.json`](configs/run.json) がプローブを実行します。

```json
{
  "version": "1.1.0-alpha",
  "containment": "windows_sandbox",
  "filesystem": {
    "readonlyPaths": [
      "C:\\mxc-lab-wsb\\inputs"
    ],
    "readwritePaths": [
      "C:\\mxc-lab-wsb\\out"
    ]
  },
  "process": {
    "commandLine": "C:\\mxc-lab-wsb\\inputs\\probe.cmd",
    "cwd": "C:\\mxc-lab-wsb\\out",
    "timeout": 180000,
    "env": [
      "MXC_LAB=set-by-the-request"
    ]
  }
}
```

- `containment` でバックエンドを選びます。`version` は `1.1.0-alpha` で、実験的なバックエンドを含む契約です（[L400-04](../L400-04-dev-json-api/README.ja.md)）。
- `readonlyPaths` と `readwritePaths` は、既存のフォルダーを同じパスにマップします（[windows-sandbox.md L155-L156](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L155-L156)）。
- `network` セクションはありません。その理由は手順 3 で分かります。
- ゲストは、`process.cwd` を作業フォルダーにして、`process.commandLine` を `cmd.exe /C` で実行します（[windows-sandbox.md L114](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L114)）。
- `process.env` は `MXC_LAB` を設定します。これが届くかどうかは、手順 5 で分かります。

[`files/inputs/probe.cmd`](files/inputs/probe.cmd) は、問いごとに 1 行を出力します。各行は、検証スクリプトが読むラベルで始まります。

| ラベル | プローブがすること |
|---|---|
| `user` | `%USERNAME%` を出力する |
| `computer` | `hostname` の結果を出力する |
| `windows` | `ver` の結果を出力する |
| `cwd` | 作業フォルダーを出力する |
| `env MXC_LAB` | リクエストの変数を、角かっこで囲んで出力する |
| `lab folder` | `C:\mxc-lab-wsb` の中身を、1 項目を 1 行で出力する |
| `read inputs\hello.txt` | ファイルの中身を出力する |
| `write out\result.txt` | 読み書きのフォルダーに `written in the sandbox` を書き、`ok` か `failed` を出力する |
| `write inputs\hello.txt` | 読み取り専用のファイルを書き換えようとし、`ok` か `denied` を出力する |
| `secret folder` | `C:\mxc-lab-wsb\secret` があるかどうかを、`present` か `absent` で出力する |
| `guest agent in C:\Sandbox-Guest` | ゲストエージェントがそこにあるかどうかを、`present` か `absent` で出力する |
| `download https://example.com` と `download http://1.1.1.1` | 10 秒の制限で `curl.exe` を実行し、その終了コードを出力する |

### 手順 3：VM を起動する前に MXC が拒否するものを見る

ホストの Windows Sandbox のスロットを押さえて、手順 3 と 4 のコマンドが VM を起動できないようにします。2 つ目の PowerShell のウィンドウを開き、ラボのフォルダーで実行します。

```powershell
node lab.mjs hold-slot
```

```text
Holding Local\wxc-wsb-vm: MXC runs that would start a Windows Sandbox VM now fail Busy. Press Enter to release it.
```

手順 4 が終わるまで、このウィンドウは開いたままにします。`Local\wxc-wsb-vm` は、ワンショット実行とライフサイクルのデーモンが VM を起動する前に取るミューテックスです（[windows-sandbox-reference.md L242-L243](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L242-L243)、[os.rs L21](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/control_plane/os.rs#L21)）。ヘルパーは、これを PowerShell のプロセスで押さえます。そのプロセスが解放せずに終わると、Windows はこのミューテックスを放棄されたものとして扱い、次の MXC の実行がそれを引き継ぎます（[os.rs L322-L326](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/control_plane/os.rs#L322-L326)）。そのため、間違ってスロットがふさがったままになることはありません。このミューテックスを使うのは MXC だけです。ヘルパーが止めるのは MXC の実行で、ほかの方法で起動した Windows Sandbox は止めません。

1 つ目のウィンドウで、`--experimental` を付けずにリクエストを実行します。

```powershell
wxc-exec.exe configs\run.json
```

```text
SECTION: Request simplified
Script code length: 31
Working directory: C:\mxc-lab-wsb\out
Script timeout: 180000
Container name: (assigned by the backend)
{"error":{"code":"backend_unavailable","message":"the 'windows_sandbox' backend is experimental; enable experimental features to use it"}}
```

終了コードは -1 です。オプトインがなければ、エンジンは実験的なバックエンドを拒否します（[experimental.rs L19-L33](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/experimental.rs#L19-L33)）。ここから先のコマンドには、すべて `--experimental` を付けます。

リクエストを付けたプローブも使えません。

```powershell
wxc-exec.exe --experimental --probe configs\run.json
```

```text
{"error":{"code":"unsupported_containment","message":"request-aware probe supports only ProcessContainer containment; got windows_sandbox"}}
```

終了コードは 1 です（[request_probe.rs L34-L42](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/request_probe.rs#L34-L42)）。リクエストなしの `wxc-exec --probe` が報告するのは ProcessContainer だけです。一方、SDK はこのバックエンドを報告します。このガイドで使った PC では、TypeScript の SDK の `getAvailableBackends()` が `windows_sandbox` を挙げました。`WindowsSandbox.exe` があれば、エンジンがこれを加えるためです（[probe.rs L342-L346](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/probe.rs#L342-L346)）。

ネットワークのセクションは、拒否だけのものでも通りません。

```powershell
wxc-exec.exe --experimental configs\refuse-network.json
```

```text

{"error":{"code":"policy_validation","message":"network.egress.default is not supported by the selected backend"}}
```

終了コードは 1 です。MXC は、何かを起動する前にネットワークのセクションを確かめます（[one_shot.rs L131-L134](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L131-L134)）。このバックエンドは、「`network.egress` か `network.ingress` があれば（空でも、拒否だけでも）」（`network.egress` or `network.ingress` supplied (even empty or deny-only)）拒否します（[windows-sandbox.md L159](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L159)）。ネットワークのセクションがないとき、ワークロードのネットワークがどうなるかは、手順 5 で分かります。

次は、フォルダーの代わりにファイルを指定します。

```powershell
wxc-exec.exe --experimental configs\refuse-file.json
```

```text
The request's policy cannot be enforced by the Windows Sandbox backend.
{"error":{"code":"policy_validation","extended_error":"mapped path \"C:\\\\mxc-lab-wsb\\\\inputs\\\\hello.txt\" is a file; Windows Sandbox can only map directories. Map its parent directory instead.","message":"The request's policy cannot be enforced by the Windows Sandbox backend."}}
```

終了コードは 1 です。`message` は、バックエンドが強制できないリクエストならどれでも同じで（[error.rs L53-L56](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/error.rs#L53-L56)）、何が問題かは `extended_error` が示します。残りの 4 つも実行します。

```powershell
foreach ($name in 'refuse-nested', 'refuse-missing', 'refuse-denied-inside', 'refuse-both') { wxc-exec.exe --experimental "configs\$name.json" }
```

どれも同じ 1 行目を出力し、終了コード 1 で終わります。表の `extended_error` は、JSON をデコードした後の形です。MXC はパスを Rust の文字列として書くので、バックスラッシュが 2 つ重なっています。

| リクエスト | 求めるもの | `extended_error` | ソースコード |
|---|---|---|---|
| `refuse-file.json` | ファイル `inputs\hello.txt` を読み取り専用で | `mapped path "C:\\mxc-lab-wsb\\inputs\\hello.txt" is a file; Windows Sandbox can only map directories. Map its parent directory instead.` | [policy.rs L119-L123](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/policy.rs#L119-L123) |
| `refuse-nested.json` | `C:\mxc-lab-wsb` を読み取り専用で、その中の `out` フォルダーを読み書きで | `mapped path "C:\\mxc-lab-wsb" overlaps another mapped path "C:\\mxc-lab-wsb\\out"; Windows Sandbox rejects nested mapped folders` | [policy.rs L138-L146](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/policy.rs#L138-L146) |
| `refuse-missing.json` | 存在しないフォルダー | `mapped path "C:\\mxc-lab-wsb\\missing" does not exist or is inaccessible (Windows Sandbox cannot map a missing host folder): The system cannot find the file specified. (os error 2)` | [policy.rs L110-L115](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/policy.rs#L110-L115) |
| `refuse-denied-inside.json` | `out` を読み書きで、`out\private` を拒否 | `denied path "C:\\mxc-lab-wsb\\out\\private" lies inside mapped share "C:\\mxc-lab-wsb\\out"; the Windows Sandbox backend cannot carve a denied subtree out of a mapped folder` | [policy.rs L185-L191](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/policy.rs#L185-L191) |
| `refuse-both.json` | `C:\mxc-lab-wsb\out` を読み書きで、`C:\MXC-LAB-WSB\OUT` を読み取り専用で | `path "C:\\mxc-lab-wsb\\out" is listed as both read-write and read-only` | [policy.rs L128-L134](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/policy.rs#L128-L134) |

3 つ目のメッセージの最後の部分は Windows が出すもので、PC の表示言語で表示されます。`refuse-both.json` は、2 つ目のパスを大文字で書いています。バックエンドは文字列ではなくフォルダーを比べるので、これを拒否します。両方の一覧に同じ文字列があるとどうなるかは、手順 4 で見ます。

ドライランは、フォルダーを確かめません。

```powershell
wxc-exec.exe --experimental --dry-run configs\refuse-file.json
```

```text
SECTION: Request simplified
Script code length: 31
Working directory: C:\mxc-lab-wsb\out
Script timeout: 180000
Container name: (assigned by the backend)
Runner completed in 0ms
Dry run completed. Result: validation passed
```

終了コードは 0 です。ドライランは、どのリクエストにも行うチェックを終えたところで止まります（[script_runner.rs L86-L102](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L86-L102)）。フォルダーは、その後、ワンショット実行が VM を計画するときにバックエンドが確かめます（[one_shot.rs L51-L62](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L51-L62)）。ネットワークのチェックは、最初の方のチェックに含まれます。`--dry-run configs\refuse-network.json` は `Dry run completed. Result: validation failed: network.egress.default is not supported by the selected backend` と出力し、終了コード 1 で終わります。つまり、ドライランが通っても、バックエンドがフォルダーを受け付けるとは限りません。

### 手順 4：MXC が受け付けた後にビジーになるものを見る

スロットを押さえたままにしておくと、MXC が受け付けたリクエストは、スロットを 5 秒待った後、VM を起動せずに失敗します（[one_shot.rs L28](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L28)、[L58-L62](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L58-L62)）。

```powershell
wxc-exec.exe --experimental configs\accept-denied-outside.json
```

```text
Windows Sandbox is already running and was not started by a disposable MXC run. Refusing to start a one-shot sandbox (the host allows only one running instance). Close the existing sandbox and retry.
{"error":{"code":"backend_error","extended_error":"another Windows Sandbox VM owner holds the host slot: timed out acquiring named mutex \"Local\\\\wxc-wsb-vm\" after 5s","message":"Windows Sandbox is already running and was not started by a disposable MXC run. Refusing to start a one-shot sandbox (the host allows only one running instance). Close the existing sandbox and retry."}}
```

終了コードは -1 です。このビジーの応答は、リクエストがすべてのチェックを通ったことを表します。ヘルパーがなければ、MXC は VM を起動していました。メッセージは、誰がスロットを持っていても同じです（[error.rs L38-L44](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/error.rs#L38-L44)）。ここではサンドボックスはまったく動いておらず、`extended_error` がミューテックスの名前を挙げています。

`accept-denied-outside.json` は、どのマップしたフォルダーにも含まれない `C:\mxc-lab-wsb\secret` を拒否します。バックエンドはこれを受け付けますが、何も変わりません。「すべての共有の外にある拒否パスは、もともとアクセスできない。Windows Sandbox は既定で何も共有しないからだ」（A denied path outside all shares is already inaccessible because Windows Sandbox shares nothing by default.）とされています（[windows-sandbox-reference.md L226-L227](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L226-L227)、[policy.rs L157-L161](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/policy.rs#L157-L161)）。

両方の一覧に同じ文字列を書き、`--debug` を付けて実行します。

```powershell
wxc-exec.exe --experimental --debug configs\accept-duplicate.json
```

ビジーの応答の前に出る、出力の 1 行目です。

```text
Filesystem path 'C:\mxc-lab-wsb\out' appears in 'readwritePaths' and 'readonlyPaths'; applying most-restrictive intent (readonly)
```

リクエストのパーサーが、バックエンドに渡す前にフォルダーを読み取り専用にします（[config_parser.rs L1166-L1172](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1166-L1172)）。そのことを示すのは `--debug` だけです。バックエンドのドキュメントには「読み取り専用と読み書きの矛盾する指定は拒否される」（conflicting read-only/read-write entries are rejected）とあります（[windows-sandbox.md L163-L164](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L163-L164)）。これが当てはまるのは、`refuse-both.json` のように 2 つの文字列が違う場合だけです。そのため、読み書きを求めたリクエストが、エラーなしに読み取り専用になることがあります。

相対パスのリクエストを、2 つのフォルダーから実行します。

```powershell
$lab = (Get-Location).Path
Push-Location C:\mxc-lab-wsb
wxc-exec.exe --experimental "$lab\configs\accept-relative.json"
Pop-Location
wxc-exec.exe --experimental configs\accept-relative.json
```

`inputs` がある `C:\mxc-lab-wsb` から実行すると、リクエストは受け付けられ、スロットがビジーで失敗します。ラボのフォルダーから実行すると、拒否されます。

```text
The request's policy cannot be enforced by the Windows Sandbox backend.
{"error":{"code":"policy_validation","extended_error":"mapped path \"inputs\" does not exist or is inaccessible (Windows Sandbox cannot map a missing host folder): The system cannot find the file specified. (os error 2)","message":"The request's policy cannot be enforced by the Windows Sandbox backend."}}
```

ドキュメントには「マップするパスは、存在するディレクトリの絶対パスでなければならない」（Mapped paths must be absolute existing directories）とあります（[windows-sandbox.md L163](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L163)）。しかし v1.3.0 は、相対パスを現在のフォルダーから解決し、そのフルパスをマップします（[policy.rs L110-L115](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/policy.rs#L110-L115)）。パスは絶対パスで書いてください。

次は、スロットを押さえたままで、ライフサイクルの段階を試します。[`configs/session.provision.json`](configs/session.provision.json) は、`run.json` と同じ 2 つのフォルダーをマップします。

```powershell
$id = (wxc-exec.exe --experimental --operation provision configs\session.provision.json | ConvertFrom-Json).result.sandboxId
$id
wxc-exec.exe --experimental --operation exec --container-id $id configs\probe.exec.json
wxc-exec.exe --experimental --operation exec --container-id $id configs\network.exec.json
wxc-exec.exe --experimental --operation start --container-id $id configs\session.start.json
wxc-exec.exe --experimental --operation stop --container-id $id configs\session.stop.json
wxc-exec.exe --experimental --operation deprovision --container-id $id configs\session.deprovision.json
```

| コマンド | 出力 | 終了コード |
|---|---|---|
| `provision` | サンドボックスの ID の `wsb:d663280d`。ID は実行ごとに異なる | 0 |
| `start` の前の `exec` | 空行に続けて `{"error":{"code":"not_started","message":"sandbox wsb:d663280d is not started"}}` | 1 |
| ネットワークのセクションのある `exec` | 空行に続けて `{"error":{"code":"policy_validation","message":"Windows Sandbox filesystem/network policy is fixed at provision; it cannot be supplied or changed on a later phase"}}` | 1 |
| `start` | 約 21 秒後に `{"error":{"code":"backend_unavailable","message":"another Windows Sandbox VM is active on this host; only one is supported. The daemon could not acquire the VM slot; retry once the other run finishes."}}` | -1 |
| `stop` | `{"error":{"code":"already_stopped","message":"sandbox wsb:d663280d is not started"}}` | 1 |
| `deprovision` | `{"result":{}}` | 0 |

- `provision` は、フォルダーを含む記録を書くだけで、「VM は起動しない」（does not launch a VM）とされています（[windows-sandbox-reference.md L159-L161](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L159-L161)）。
- `exec` には、開始済みのサンドボックスが必要です（[state_aware.rs L791-L793](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L791-L793)）。
- 「ファイルシステムのポリシーは `provision` のときだけ受け付け、その後は変えられない。後の段階は、ファイルシステムのポリシーを拒否する」（Filesystem policy is accepted only during `provision` and is immutable afterward. Later phases reject filesystem policy.）とされています（[windows-sandbox.md L168-L169](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L168-L169)）。後の段階でネットワークのセクションを渡しても、同じ応答が返ります（[state_aware.rs L230-L239](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L230-L239)）。
- `start` はデーモンを起動します。デーモンはスロットを 20 秒待ち、ビジーを表す終了コードで終わります（[main.rs L34](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/windows_sandbox_daemon/main.rs#L34)、[L108-L124](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/windows_sandbox_daemon/main.rs#L108-L124)）。`start` は、それを `backend_unavailable` として報告します（[windows-sandbox-reference.md L178-L182](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L178-L182)、[state_aware.rs L720-L725](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L720-L725)）。
- 一度も開始していないサンドボックスの `stop` は、`already_stopped` を「is not started」というメッセージ付きで返します（[state_aware.rs L904-L919](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L904-L919)）。

ここでスロットを解放します。2 つ目のウィンドウで Enter キーを押すと、`Released.` と出力して終わります。

### 手順 5：使い捨ての VM でプローブを実行する

前提条件のとおりにサンドボックスが動いていないこと、スロットを解放したことを確かめます。そのうえで、検証スクリプトのワンショットのパートを実行します。

```powershell
node verify.mjs --part run
```

検証スクリプトは `wxc-exec.exe --experimental configs\run.json` を実行し、プローブの出力を確かめます。`wxc-exec` は、標準入力のない、切り離した（detached）プロセスとして起動し、終了するまで待ちます。その理由は、この手順の最後の注で説明します。このガイドで使った PC では、実行に 77.7 秒かかりました。

```mermaid
sequenceDiagram
    participant W as ホストの wxc-exec
    participant S as WindowsSandbox.exe
    participant G as VM の中のゲストエージェント
    W->>W: リクエストとフォルダーを確かめ、スロットを取る
    W->>S: フォルダーと C:\Sandbox-Guest をマップする .wsb ファイルで起動する
    S->>G: 起動してログオンし、エージェントを起動するログオンコマンドを実行する
    G-->>W: ゲストのアドレスを書いたランデブーファイル
    W->>G: 起動ごとのノンスを付けた 4 つの接続、続いてコマンド
    G-->>W: 出力と終了コード
    W->>S: VM を破棄し、スロットを解放する
```

この図は、[windows-sandbox.md L56-L68](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L56-L68) の create-and-run の手順に、[vm.rs L97-L99](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/vm.rs#L97-L99) のログオンコマンドを加えたものです。プローブは、標準出力に次を出力しました。

```text
user: WDAGUtilityAccount
computer: <guid-1>
windows: Microsoft Windows [Version 10.0.26100.10191]
cwd: C:\mxc-lab-wsb\out
env MXC_LAB: []
lab folder: inputs
lab folder: out
read inputs\hello.txt: hello from the host
write out\result.txt: ok
write inputs\hello.txt: denied
secret folder: absent
guest agent in C:\Sandbox-Guest: present
download https://example.com: exit 28
download http://1.1.1.1: exit 7
```

標準エラー出力には、次を出力しました。

```text
[daemon] launching "C:\\WINDOWS\\system32\\WindowsSandbox.exe" with "C:\\Users\\<user>\\AppData\\Local\\Temp\\wxc-wsb\\oneshot\\<guid-2>\\config\\wxc-windows-sandbox.wsb"
[daemon] rendezvous: guest at 172.27.231.51:49702
[daemon] 4 TCP connections established to 172.27.231.51:49702
[daemon] guest protocol handshake ok (version 1)
[daemon] received Ready from guest agent
curl: (28) Resolving timed out after 10014 milliseconds
curl: (7) Failed to connect to 1.1.1.1:80 after 2 ms: Could not connect to server
```

ホストの `C:\mxc-lab-wsb\out\result.txt` には、`written in the sandbox` が書かれています。出力から分かることは次のとおりです。

- **別の Windows。** ワークロードは `WDAGUtilityAccount` として、名前が GUID のコンピューターで動きます。このガイドの記録では、この GUID を `<guid-1>` に置き換えています。このガイドで使った PC では、2 つの VM でこの名前は同じでした。`ver` が報告するのはビルド 26100 で、更新リビジョンはホストと同じ 10191 です。一方、ホストのビルドは 26300.10191 です。サンドボックスはホストにインストールされている Windows から起動しますが（目的を参照）、ビルド番号が違う理由は、このガイドでは分かりませんでした。
- **マップしたとおりのフォルダー。** ワークロードは、読み取り専用のファイルを読めますが、書き換えられません。読み書きのフォルダーには書け、書いたファイルはホストから見えます。ゲストの `C:\mxc-lab-wsb` には `inputs` と `out` しかなく、リクエストがマップしない `secret` はありません。
- **`C:\Sandbox-Guest`。** 前提条件で注意したとおり、`wxc-exec.exe` のフォルダーが、ゲストエージェントとともにあります。
- **`process.env` は届かない。** `MXC_LAB` は空です。バックエンドがゲストに渡すのは、コマンド、作業フォルダー、タイムアウトだけで、環境変数は渡しません（[ipc_exec.rs L41-L49](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/ipc_exec.rs#L41-L49)、[bridge.rs L203-L208](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/bridge.rs#L203-L208)）。ドキュメントは `process.env` に触れていません。値は、コマンドラインか、マップしたフォルダーのファイルで渡してください。
- **2 つのダウンロードはどちらも失敗する。** 名前解決はタイムアウトし、curl の終了コードは 28 でした。IP アドレスへの接続はすぐに失敗し、終了コードは 7 でした。バックエンドは、ネットワークの分離を「**ネットワークの分離：** 確立したホストとの接続だけが許可される」（**Network isolation:** only the established host connection is permitted.）と説明し、「同じユーザーのプロセスは、バックエンドの信頼境界の内側にとどまる」（Same-user processes remain within the backend's trust boundary.）と補っています（[windows-sandbox.md L173-L188](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L173-L188)）。2 つの終了コードは、このガイドで観察したものです。このバックエンドは実験的な機能で、動作が変わることがあります。
- **デーモンなしの `[daemon]` の行。** ワンショット実行はデーモンを起動しません。`wxc-exec` が自分のプロセスの中で VM を起動し、ゲストと通信します（[one_shot.rs L167-L177](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L167-L177)、[L190-L197](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L190-L197)）。この接頭辞は、ライフサイクルのデーモンと共有しているコードが出力しています（[vm.rs L140](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/vm.rs#L140)、[rendezvous.rs L42](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/rendezvous.rs#L42)、[bridge.rs L99](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/bridge.rs#L99)）。探すべきデーモンのプロセスや `daemon.log` はありません。

実行の後、検証スクリプトは `WindowsSandbox*` のプロセスが残っていないことを確かめます。`wxc-exec` の終了から 8.0 秒後には、1 つもありませんでした。また、VM のメモリである `vmmemWindowsSandbox` がまだ一覧にあることを注記します。このガイドで使った PC では、手順 5 と 6 の実行の約 6 分後に消えました。「SYSTEM が所有する `vmmem*` のプロセスが残っていても、所有権の対象ではなく、`WindowsSandbox*` のホストのプロセスが終わった後の新しい起動を妨げない」（Lingering SYSTEM-owned `vmmem*` processes are not ownership targets and do not block a new launch after the `WindowsSandbox*` host processes exit.）とされています（[windows-sandbox-reference.md L256-L257](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L256-L257)）。

**自分のプログラムから `wxc-exec` を起動する場合。** ワンショット実行は、コマンドを実行する前に、標準入力を最大 64 MiB まで最後まで読みます。入力がコンソールなら読みません（[one_shot.rs L230-L264](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L230-L264)、[windows-sandbox.md L205](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L205)）。`wxc-exec` の標準入力にパイプを渡し、それを閉じないプログラムは、いつまでも待つことになります。このガイドで使った PC では、Node.js のスクリプトがそうなりました。ゲストエージェントは準備できていたのに、スクリプトが 660 秒で諦めるまで、実行は待ち続けました。スクリプトが終了すると、Node.js は、切り離さずに起動していた `wxc-exec` も終了させ、VM はウィンドウが開いたまま残りました。そこで、`wxc-exec` には標準入力を渡さないか、閉じてください。プログラムと一緒に終わらないように起動し（Node.js では `detached: true`）、`wxc-exec` より先に終了しないでください。ラボの検証スクリプトは、この 3 つをすべて行っています。残った VM を MXC がどう回復するかは、手順 7 で見ます。

**最初の起動が失敗した場合。** このガイドで使った PC では、Windows Sandbox を有効にした後の最初の起動が失敗しました。ゲストエージェントを起動するログオンの前にサンドボックスのウィンドウが切断され、`wxc-exec` は 592.7 秒後に、終了コード -1 と `backend_error` `rendezvous failed: timed out waiting for rendezvous file … after 360s` で終わりました（[rendezvous.rs L13](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/rendezvous.rs#L13)、[L31-L35](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/rendezvous.rs#L31-L35)）。次の起動ではゲストエージェントまで届き、43.8 秒後にランデブーファイルが現れました。3 回目は同じように失敗し、このガイドでは原因が分かりませんでした。その後の起動は成功しました。ドキュメントには、360 秒の制限も、それを過ぎたときにどうすればよいかも書かれていません。

### 手順 6：ライフサイクルの段階を通して 1 つの VM を保つ

検証スクリプトのライフサイクルのパートは、[`configs/session.provision.json`](configs/session.provision.json) でサンドボックスを `provision` し、`start` で開始し、`exec` のリクエストを送り、`stop` で停止して、`deprovision` で削除します。

<!-- mxc-config: phase=provision -->
```json
{
  "version": "1.1.0-alpha",
  "containment": "windows_sandbox",
  "filesystem": {
    "readonlyPaths": [
      "C:\\mxc-lab-wsb\\inputs"
    ],
    "readwritePaths": [
      "C:\\mxc-lab-wsb\\out"
    ]
  }
}
```

サンドボックスが動いていないことを確かめてから、実行します。

```powershell
node verify.mjs --part lifecycle
```

```mermaid
flowchart LR
    P["provision：記録だけ。VM なし"] --> S["start：デーモンが VM を起動する"] --> E["exec、exec、…：同じ VM で 1 つずつ"] --> T["stop：VM がシャットダウンする"] --> D["deprovision：記録を削除する"]
```

このガイドの実行で、各ステップが返したものです。

| リクエスト | 結果 |
|---|---|
| もう一度 `start` | `already_started`、終了コード 1 |
| プローブの `exec`（`probe.exec.json`） | 11.3 秒後に終了コード 0。手順 5 と同じ行 |
| ゲストのディスクの `C:\Users\Public` にメモを書く `exec`（`note.exec.json`） | 終了コード 0 |
| その間に実行した `run.json` のワンショット実行 | 5.1 秒後にビジー。デーモンがスロットを持っている |
| 2 つ目のサンドボックスの `provision` と `start` | `start` がすぐに失敗する：`another Windows Sandbox (wsb:7d41ba26) is already active; only one is supported`、終了コード -1。その後 `deprovision` |
| メモを読む `exec`（`note-read.exec.json`） | ゲストのコンピューター名と `written by the first exec` |
| `exit 7` の `exec`（`exit7.exec.json`） | 終了コード 7 |
| `process.timeout` の 5 秒を超える `exec`（`timeout.exec.json`） | `backend_error` `execution failed: process timed out after 5000ms`。5.2 秒後に終了コード -1 |
| メモをもう一度読む `exec` | 終了コード 0。サンドボックスはまだ使える |
| ネットワークのセクションのある `exec` | `policy_validation`。provision で固定されている |
| `stop` | `{"result":{}}`。7.4 秒後に終了コード 0 |
| `stop` の後の `exec` | `not_started` |
| もう一度 `stop` | `already_stopped`：`sandbox wsb:7d41ba26 is already stopped` |
| `deprovision` | `{"result":{}}`、終了コード 0。4.4 秒後に `WindowsSandbox*` のプロセスはない |

- **VM は一度に 1 つ。** 動いているデーモンがすでにサンドボックスを持っているため、2 つ目のサンドボックスの `start` はすぐに失敗します（[state_aware.rs L688-L698](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L688-L698)）。ワンショット実行は、スロットを 5 秒待って諦めます。そのメッセージは、動いているサンドボックスが「使い捨ての MXC の実行が起動したものではない」（was not started by a disposable MXC run）と述べており、ここではそのとおりです。スロットを空けるには、ライフサイクルのサンドボックスを `stop` します。閉じるべき自分のウィンドウはありません。
- **同じ VM を、ディスクごと。** ある `exec` がゲスト自身のディスクに書いたメモは、次の `exec` からも読めます。ワンショット実行が VM を再利用することはありません（[windows-sandbox.md L67-L68](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L67-L68)）。
- **タイムアウト。** ゲストは、`process.timeout` でコマンドを終わらせ、それを報告します（[executor.rs L277-L290](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/windows_sandbox_guest/executor.rs#L277-L290)）。デーモンはそれを通常の終了として扱い、サンドボックスを使える状態に保ちます（[control_server.rs L411-L418](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/windows_sandbox_daemon/control_server.rs#L411-L418)）。`wxc-exec` は、それを `execution failed: …` として報告します（[state_aware.rs L437-L443](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L437-L443)）。リファレンスには、`exec` が失敗した後は「その後の exec はすべてすぐに失敗する」（Every subsequent exec fails fast）とあります（[windows-sandbox-reference.md L195-L201](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L195-L201)）。コードを読むと、そうなるのは、ゲストとの接続が切れたときと、タイムアウトの 30 秒後にホストのウォッチドッグが働いたときです（[bridge.rs L38](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/bridge.rs#L38)、[control_server.rs L389-L401](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/windows_sandbox_daemon/control_server.rs#L389-L401)）。ゲストがコマンドをタイムアウトで終わらせただけでは、そうなりません。
- **`stop` の後、サンドボックスは `Stopped` になる。** コードは `Stopped` を書き（[state_aware.rs L923](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L923)）、2 回目の `stop` は「is already stopped」と答えます（[L896-L902](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L896-L902)）。リファレンスには、stop は「記録を `Provisioned` に戻す」（returns the record to `Provisioned`）とあります（[windows-sandbox-reference.md L211-L212](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L211-L212)）。
- **時間。** プローブの `exec` は 11.3 秒かかり、その大半は最初のダウンロードの 10 秒の制限でした。手順 5 のワンショット実行は、VM を起動するので 77.7 秒かかりました。

このガイドでのライフサイクルのパートの実行は、2 回に分かれました。1 回目の検証スクリプトはサンドボックスを準備して開始し、約 100 秒後に記録が `started` になりました。ところが、`wxc-exec` が終了した後も `start` の出力が開いたままになるため（後述）、検証スクリプトは待ち続けました。そこで、この検証スクリプトを止め（サンドボックスは動いたまま残りました）、`wxc-exec` が終了した時点で各ステップを終えるように検証スクリプトを変更し、自分で開始したサンドボックスを使う `--sandbox` で、パートの残りを実行しました。表は 2 回目の実行の結果です。2026-12-26 には、変更後の検証スクリプトで、`provision` から `deprovision` までのパート全体を VM で実行しました。結果は 29 passed、5 noted で、101.9 秒かかり、そのうち `start` は 29.3 秒でした。表にない 2 つの注記は、`start` の出力が開いたままだったことと、`deprovision` の後もラボのフォルダーが使用中のまま残ったことです（[片付け](#片付け)を参照）。

停止の前に自分のリクエストをサンドボックスに送りたいときは、`--pause-before-stop` を付けます。検証スクリプトは `stop` の前に、サンドボックスの ID とコマンドの例を出力し、Enter キーを待ちます。その間に、別のウィンドウで次のように実行します。

```powershell
wxc-exec.exe --experimental --operation exec --container-id <id> configs\note-read.exec.json
```

コンソールで入力した `exec` は、最初に `WARNING: stdin is a TTY but the state-aware Windows Sandbox exec path does not currently forward interactive PTY input to the guest.` で始まる警告を出力します（[state_aware.rs L335-L346](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L335-L346)）。ゲストのコマンドには、すぐに入力の終わりが届きます。このガイドでは、コンソールから `exec` を実行していません。

#### 段階を自分で実行する

`start` を実行するプログラムは、その出力を最後まで読まないでください。`start` が残すデーモンが出力を継承するので、出力はサンドボックスが停止するまで開いたままになります。`wxc-exec` は Rust の `Command` でデーモンを起動します（[state_aware.rs L515-L521](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L515-L521)）。`Command` は、継承できるハンドルをすべて新しいプロセスに継承させます（[Rust 1.93.0 の windows.rs L191](https://github.com/rust-lang/rust/blob/1.93.0/library/std/src/sys/process/windows.rs#L191)、[L410-L415](https://github.com/rust-lang/rust/blob/1.93.0/library/std/src/sys/process/windows.rs#L410-L415)）。出力を読む代わりに、`wxc-exec` の終了を待ってください。MXC 自身のテストスクリプトも、出力をファイルにリダイレクトし、プロセスの終了を待っています（[run_windows_sandbox_state_aware_tests.ps1 L170-L179](https://github.com/microsoft/mxc/blob/v1.3.0/tests/scripts/run_windows_sandbox_state_aware_tests.ps1#L170-L179)）。PowerShell では次のようにします。

```powershell
$id = (wxc-exec.exe --experimental --operation provision configs\session.provision.json | ConvertFrom-Json).result.sandboxId
$wxc = if ($env:MXC_EXECUTOR) { $env:MXC_EXECUTOR } else { (Get-Command wxc-exec.exe).Source }
$out = Join-Path $env:TEMP 'l400-07-start.out'
$err = Join-Path $env:TEMP 'l400-07-start.err'
$start = Start-Process -FilePath $wxc -ArgumentList '--experimental', '--operation', 'start', '--container-id', $id, 'configs\session.start.json' -RedirectStandardOutput $out -RedirectStandardError $err -NoNewWindow -PassThru
$null = $start.Handle
$start.WaitForExit()
$start.ExitCode
Get-Content $out
```

`$null = $start.Handle` は、Windows PowerShell 5.1 で終了コードを読めるようにするための行です。`cmd /c exit 3` で試したところ、5.1 では、この行がないと `ExitCode` は空で、あると 3 でした。PowerShell 7 では、どちらも 3 でした。続けて `exec` のリクエストを送り、最後に `stop` と `deprovision` を実行します。

```powershell
wxc-exec.exe --experimental --operation exec --container-id $id configs\note.exec.json
wxc-exec.exe --experimental --operation exec --container-id $id configs\note-read.exec.json
wxc-exec.exe --experimental --operation stop --container-id $id configs\session.stop.json
wxc-exec.exe --experimental --operation deprovision --container-id $id configs\session.deprovision.json
Remove-Item $out, $err
```

`exec` のリクエストを送る代わりに、サンドボックスを検証スクリプトに渡すこともできます。`node verify.mjs --part lifecycle --sandbox $id` は、`start` が `already_started` と答えることを確かめてからパートの残りを実行し、`stop` と `deprovision` で終わります。`start` が `already_started` と答えるのは、そのサンドボックスをデーモンが動かしている間だけで、それ以外のときはサンドボックスを開始します（[state_aware.rs L688-L707](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L688-L707)）。そのため検証スクリプトは、PC で Windows Sandbox が動いているときだけ `start` を送ります。動いていなければ、パートを失敗にして、サンドボックスには触れません。それでも `start` がサンドボックスを開始した場合は、すぐに停止して削除し、そのチェックを失敗にします。このガイドでは、1 つ目の場合を、サンドボックスを準備し、スロットを押さえて何も開始できない状態で試しました。検証スクリプトは `start` を送りませんでした。また、スロットを押さえた状態で、`Start-Process` の行を PowerShell 7 と 5.1 で実行しました。`start` は約 21 秒後に -1 で終了し、出力のファイルには手順 4 の `backend_unavailable` の応答があり、エラーのファイルは空でした。VM を起動する状態では実行していません。

### 手順 7：MXC の破棄と回復のしくみを読む

この手順では、コードとドキュメントを読みます。PC のほかのサンドボックスに触れないように、最初の項目の回収を除き、これらのケースはこのガイドでは実行していません。

- **所有権の証明。** MXC は、起動した VM ごとに、そのプロセスを、PID とプロセスの作成時刻の組で記録します。「これにより、再利用された PID が、別のプロセスの破棄を許可することを防ぐ」（This prevents a recycled PID from authorising teardown of another process.）とされています（[windows-sandbox-reference.md L124-L125](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L124-L125)）。残された VM を回収するのは、この証明が動いているプロセスと一致するときだけです（[windows-sandbox-reference.md L245-L254](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L245-L254)）。このガイドのテストでは、スクリプトが VM を残した後（手順 5）の実行が、`[one-shot] warning: reclaiming an orphaned disposable Windows Sandbox VM (found 1 stale marker dir(s), 1 recorded host process identity/identities from intersecting markers)` と出力し、古いサンドボックスのプロセスが終わりました。
- **証明のないサンドボックスには手を出さない。** 自分が起動したと証明できないサンドボックスが動いていると、ワンショット実行は「この実行が所有していると証明できない Windows Sandbox の VM が動いている」（a Windows Sandbox VM is running that this run cannot prove it owns）という理由で拒否します（[teardown.rs L85-L87](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/teardown.rs#L85-L87)、[L118-L158](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/teardown.rs#L118-L158)）。読むだけで、実行していません。
- **`--force-reclaim` は最後の手段。** 強制終了されたランチャーは、証明のない VM を残すことがあり、そうなると、その後の起動はすべて拒否されます。「残ったサンドボックスのウィンドウを閉じるか、`--force-reclaim` を付けて実行し直して回復する」（Recover by closing the leftover sandbox window, or re-running with `--force-reclaim`）とされています。ただし、「証明がないので、ほかのツールのサンドボックスや手動で起動したサンドボックスを終了させることもある」（Being proofless, it may also kill a foreign or manual sandbox）とも書かれています（[windows-sandbox-reference.md L259-L272](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L259-L272)）。サンドボックスが自分のものだと分かっているときだけ使ってください。読むだけで、実行していません。
- **名前でプロセスを終了させない。** 「通常の後片付けでは、プロセスを名前で終了させない。記録した PID と作成時刻による所有権の証明を使う」（Do not terminate processes by name during normal cleanup; use the recorded PID-plus-creation-time ownership proof.）とされています（[windows-sandbox-reference.md L307-L308](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L307-L308)）。ところが MXC 自身のテストスクリプトは、最後の「Final reap」で、誰が起動したかにかかわらず、`wxc-windows-sandbox-daemon` と `WindowsSandbox*` のプロセスをすべて名前で終了させます（[run_windows_sandbox_state_aware_tests.ps1 L415-L420](https://github.com/microsoft/mxc/blob/v1.3.0/tests/scripts/run_windows_sandbox_state_aware_tests.ps1#L415-L420)）。ほかに Windows Sandbox を使うものがある PC では、このスクリプトを実行しないでください。読むだけで、実行していません。
- **ベストエフォート。** 「破棄はベストエフォートであり、カーネルが保証するものではない」（Teardown is best-effort, not kernel-guaranteed）とされています（[windows-sandbox.md L13-L16](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L13-L16)）。
- **アイドルのタイムアウトはない。** ライフサイクルのサンドボックスは、`stop` か `deprovision` まで動き続けます（[windows-sandbox.md L96-L97](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L96-L97)）。それらを実行せずにプログラムが終わると、VM は動いたままになります。

## 期待する出力

| 手順 | 見えるもの |
|---|---|
| 1. 確認と準備 | Windows Sandbox がインストール済みで動いていない、`wxc-exec` と 2 つのプログラムがある、ゲストに見えるフォルダー。続いて、`inputs`、`out`、`secret` のある `C:\mxc-lab-wsb` |
| 2. 読む | 2 つのフォルダーをマップし、ネットワークのセクションのないリクエストと、ラベル付きの行を出力するプローブ |
| 3. 拒否 | `--experimental` なしで `backend_unavailable`、プローブで `unsupported_containment`、ネットワークのセクションと 5 つのフォルダーのリクエストで `policy_validation`（理由は `extended_error`）。ファイルのリクエストのドライランは通る |
| 4. ビジー | 受け付けたリクエストは、約 5 秒後にビジーで失敗する。`--debug` で、重複したフォルダーが読み取り専用になったことが分かる。相対パスのフォルダーは、ラボのフォルダーから実行すると拒否される。ライフサイクルの段階は、ID、`not_started`、provision で固定、約 21 秒で諦める `start`、`already_stopped`、サンドボックスの削除 |
| 5. ワンショット | 1 分から数分で終了コード 0。プローブは `WDAGUtilityAccount` として別のコンピューターで動き、マップしたとおりのフォルダーが見え、`MXC_LAB` は届かず、2 つのダウンロードはどちらも失敗する |
| 6. ライフサイクル | どの `exec` も 1 つの VM で動く。メモは残り、2 つ目のサンドボックスは開始できず、タイムアウトの後もサンドボックスは使え、`stop` の後は `Stopped` になる |
| 7. 読む | 破棄と回復のルール |

## チェックポイント

- 許可されるもの：存在するフォルダーを、読み取り専用か読み書きで、同じパスにマップすること。その外にある拒否パス。ワンショットかライフサイクルかを問わず、一度に 1 つの VM。開始したサンドボックスで、`exec` を 1 つずつ続けて実行すること。
- 拒否されるもの：`--experimental` のない実験的なバックエンド。拒否だけのものも含むネットワークのセクション。ファイル、存在しないフォルダー、入れ子のフォルダー、マップしたフォルダーの中の拒否パス、同じフォルダーを表記を変えて両方の一覧に書くこと。VM が動いている間の 2 つ目の VM。`provision` の後のフォルダーやネットワークのポリシー。`start` の前と `stop` の後の `exec`。
- ゲストの中：読み取り専用のフォルダーは変更できず、リクエストがマップしないフォルダーはなく、2 つのダウンロードはどちらも失敗する。
- ドキュメントの記述と違うか、ドキュメントに書かれていない 5 つの応答：両方の一覧にある同じ文字列は読み取り専用になる、相対パスのフォルダーは現在のフォルダーから解決される、`process.env` は届かない、タイムアウトの後もサンドボックスは使える、`stop` の後は `Stopped` になる。

### 自動で確かめる

[`verify.mjs`](verify.mjs) が、ラボのチェックを実行します。検証スクリプトは自分でスロットを押さえるので、先に `hold-slot` のウィンドウを閉じてください。

```powershell
node verify.mjs
```

既定では、VM を起動しない `refuse` のパート（手順 3 と 4）を実行します。ヘルパーのプロセスでスロットを押さえ、MXC が受け付けるはずの各コマンドの前に、ヘルパーがまだスロットを押さえていることを確かめます。最後に、チェックが失敗した場合も含めて、スロットを解放します。必要なら `C:\mxc-lab-wsb` を作り、自分で作った場合は最後に削除します。

| オプション | 内容 |
|---|---|
| `--part <parts>` | 実行するパートをカンマ区切りで指定する：`refuse`（既定）、`run`、`lifecycle`、または 3 つすべてを表す `all`。`run` と `lifecycle` は、それぞれ VM を 1 つ起動する。Windows Sandbox が 1 つでも動いていると始まらない |
| `--pause-before-stop` | `lifecycle` のパートで、`stop` の前に Enter キーを待つ（手順 6） |
| `--sandbox <id>` | `lifecycle` のパートで、サンドボックスを準備して開始する代わりに、`configs\session.provision.json` で自分で準備して開始したサンドボックスを使う。その場合も、停止と削除は検証スクリプトが行う。Windows Sandbox が動いていないときは、そのサンドボックスに `start` を送らない（手順 6） |
| `--keep` | 検証スクリプトが作った `C:\mxc-lab-wsb` を残す。中のフォルダーがまだ使用中のときも、検証スクリプトはフォルダーを残し、そのことを表示する（[片付け](#片付け)を参照） |
| `--save <folder>` | 各ステップの出力も `<folder>\record.json` に書く。ユーザー名とコンピューター名（単語として現れるもの）、プロファイルのパスは `<user>`、`<host>`、`C:\Users\<user>` に置き換える。`User` や `Admin` のような一般的なアカウント名は、そのまま残す。GUID は `<guid-1>`、`<guid-2>` などに置き換える |
| `--replay <folder>` | ステップを実行する代わりに、`--save` が書いた記録を確かめる |

検証スクリプトは、VM のステップの `wxc-exec` を、標準入力のない、切り離したプロセスとして起動し、`wxc-exec` が終了した時点でそのステップを終えます。Ctrl+C を押すと、検証スクリプトはすぐに終了しますが、実行中の VM のステップの `wxc-exec` は、そのステップを続けます。`run` のパートでは、実行を最後まで行い、VM を破棄します。ライフサイクルのサンドボックスは `stop` か `deprovision` まで動き続けるので（[windows-sandbox.md L96-L97](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L96-L97)）、検証スクリプトは、準備したまま削除していないサンドボックスごとに、`deprovision` のコマンドを表示します。このコマンドは、実行中の `start` があれば、その終わりを待ちます。どちらも同じロックを取るためです（[state_aware.rs L47](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L47)、[L676-L677](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L676-L677)、[L937-L938](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L937-L938)）。そのうえで、サンドボックスが動いていれば停止し、削除します（[L959-L1003](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/state_aware.rs#L959-L1003)）。`refuse` のパートでは、スロットを押さえるヘルパーが、Ctrl+C の後も 25 秒間スロットを押さえ続けます。スロットを待つ `start` は 20 秒で諦めるので（[main.rs L34](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/windows_sandbox_daemon/main.rs#L34)、[L108](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/bin/windows_sandbox_daemon/main.rs#L108)）、VM は起動しません。このガイドでは、2026-12-26 に、`start` のデーモンがスロットを待っている間に、`refuse` のパートで Ctrl+C を押しました。検証スクリプトはすぐに終了し、デーモンは 19 秒後に諦め、スロットは 26.7 秒後に空き、VM は起動せず、表示された `deprovision` のコマンドは 0 で終了しました。VM のステップの途中で Ctrl+C を押したことはありません。

このガイドで使った PC での出力です。各ステップの進み具合を表す行の後の部分を示します。時間は、マシンとその負荷によって変わります。

```text
L400-07 verification: Windows_NT 10.0.26300, x64, Node.js 22.24.0, wxc-exec 1.3.0+6ed7dd96, Windows Sandbox installed
PASS  Holds the host's Windows Sandbox slot (Local\wxc-wsb-vm), so that no step can start a VM — held by a helper process until the last step
PASS  Refused without --experimental: the backend is experimental — exit -1, backend_unavailable: the 'windows_sandbox' backend is experimental; enable experimental features to use it
PASS  --probe with a request: only ProcessContainer requests can be probed — exit 1, unsupported_containment: request-aware probe supports only ProcessContainer containment; got windows_sandbox
PASS  --dry-run: run.json passes — exit 0, "validation passed"
PASS  --dry-run does not check the folders: refuse-file.json passes too — exit 0, "validation passed"
PASS  A network section is refused before anything starts — exit 1, policy_validation: network.egress.default is not supported by the selected backend
PASS  --dry-run refuses the network section too — exit 1, "validation failed: network.egress.default is not supported by the selected backend"
PASS  Refused: a file instead of a folder (refuse-file.json) — exit 1, policy_validation: mapped path "C:\\mxc-lab-wsb\\inputs\\hello.txt" is a file; Windows Sandbox can only map directories. Map its…
PASS  Refused: a mapped folder inside another one (refuse-nested.json) — exit 1, policy_validation: mapped path "C:\\mxc-lab-wsb" overlaps another mapped path "C:\\mxc-lab-wsb\\out"; Windows Sandbox rejects ne…
PASS  Refused: a folder that does not exist (refuse-missing.json) — exit 1, policy_validation: mapped path "C:\\mxc-lab-wsb\\missing" does not exist or is inaccessible (Windows Sandbox cannot map a missin…
PASS  Refused: a denied path inside a mapped folder (refuse-denied-inside.json) — exit 1, policy_validation: denied path "C:\\mxc-lab-wsb\\out\\private" lies inside mapped share "C:\\mxc-lab-wsb\\out"; the Windows Sand…
PASS  Refused: one folder both read-write and read-only, spelled differently (refuse-both.json) — exit 1, policy_validation: path "C:\\mxc-lab-wsb\\out" is listed as both read-write and read-only
PASS  Accepted, then busy: a denied path outside every mapped folder (accept-denied-outside.json) — exit -1, backend_error: another Windows Sandbox VM owner holds the host slot: timed out acquiring named mutex "Local\\wxc-wsb-vm" aft… (after 5.3 s)
PASS  Accepted, then busy: the same folder read-write and read-only; --debug shows that it becomes read-only — exit -1, backend_error: another Windows Sandbox VM owner holds the host slot: timed out acquiring named mutex "Local\\wxc-wsb-vm" aft… (after 5.2 s); --debug: "Filesystem path 'C:\mxc-lab-wsb\out' appears in 'readwritePaths' and 'readonlyPaths'; applying most-restrictive intent …"
PASS  Accepted, then busy: a relative folder, run from C:\mxc-lab-wsb (accept-relative.json) — exit -1, backend_error: another Windows Sandbox VM owner holds the host slot: timed out acquiring named mutex "Local\\wxc-wsb-vm" aft… (after 5.1 s)
PASS  Refused: the same relative folder, run from another folder — exit 1, policy_validation: mapped path "inputs" does not exist or is inaccessible (Windows Sandbox cannot map a missing host folder): Th…
PASS  Busy: run.json waits 5 s for the slot, then fails without a VM — exit -1, backend_error: another Windows Sandbox VM owner holds the host slot: timed out acquiring named mutex "Local\\wxc-wsb-vm" aft… (after 5.2 s)
NOTE  The busy message names a sandbox that MXC did not start — here, the slot is held by a helper process and no sandbox runs; the message is the same whoever holds the slot (error.rs L38-L44)
PASS  provision checks the folders: a file is refused — exit 1, policy_validation: mapped path "C:\\mxc-lab-wsb\\inputs\\hello.txt" is a file; Windows Sandbox can only map directories. Map its…
PASS  provision returns a sandbox ID and starts nothing — exit 0, {"result":{"sandboxId":"wsb:e636b79c"}}
PASS  exec before start: not_started — exit 1, not_started: sandbox wsb:e636b79c is not started
PASS  exec with a network section: refused, the policy is fixed at provision — exit 1, policy_validation: Windows Sandbox filesystem/network policy is fixed at provision; it cannot be supplied or changed on a later …
PASS  start while the slot is held: the daemon waits 20 s, then gives up — exit -1, backend_unavailable: another Windows Sandbox VM is active on this host; only one is supported. The daemon could not acquire the VM… (after 20.9 s)
PASS  stop before start: already_stopped — exit 1, already_stopped: sandbox wsb:e636b79c is not started
PASS  deprovision: exit 0 — exit 0, {"result":{}}
PASS  deprovision again: not_provisioned — exit 1, not_provisioned: sandbox wsb:e636b79c is not provisioned
PASS  start after deprovision: not_provisioned — exit 1, not_provisioned: sandbox wsb:e636b79c is not provisioned

26 passed, 0 failed, 0 skipped, 1 noted
```

このガイドの実行の記録は、[`records`](records) にあります。`refuse` のパート、手順 5 のワンショット実行、手順 6 のライフサイクルのパートの 3 つです。記録を再生すれば、Windows Sandbox がなくても、Node.js のあるどのシステムでも、検証スクリプトを確かめられます。

```powershell
node verify.mjs --replay records/refuse
node verify.mjs --replay records/run
node verify.mjs --replay records/lifecycle
```

それぞれ `26 passed, 0 failed, 0 skipped, 1 noted`、`14 passed, 0 failed, 0 skipped, 1 noted`、`27 passed, 0 failed, 0 skipped, 4 noted` で終わります。

ラボのワークフローは、Windows Sandbox のない GitHub のランナーで動きます。`windows-latest` では、TypeScript の SDK の npm パッケージの `bin\x64` フォルダーから `wxc-exec` と 2 つのプログラムを使い、`node lab.mjs check` と `node verify.mjs` を実行します。`node lab.mjs check` の 1 行目は `Windows Sandbox installed: no (enable the optional feature Containers-DisposableClientVM and restart; an administrator has to do it)` です。ワンショット実行は、フォルダーを計画する前に Windows Sandbox があるかを確かめます（[one_shot.rs L51-L56](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L51-L56)）。そのためランナーでは、どのワンショットのリクエストも [手順が失敗したとき](#手順が失敗したとき) の 1 つ目のエラーで失敗します。検証スクリプトは、`refuse-file.json` と `run.json` でそれを確かめ、Windows Sandbox が必要な 10 個のチェックを飛ばします。結果は `18 passed, 0 failed, 10 skipped` です。ライフサイクルの段階は、手順 4 と同じように答えました。`provision` はファイルを拒否して ID を返し、スロットを押さえた状態の `start` は 20.0 秒待ってビジーと答えました。`ubuntu-24.04` では、`node verify.mjs` は `L400-07 runs on Windows only; there is nothing to verify on this host.` と出力します。どちらのランナーでも、3 つの記録を再生します。

## 手順が失敗したとき

| 見えるもの | 理由 | 対処 |
|---|---|---|
| `Windows Sandbox is not available on this host. Enable the 'Containers-DisposableClientVM' optional feature and reboot.` と、`extended_error` の `WindowsSandbox.exe not found; enable the Windows Sandbox optional feature`。終了コード -1。`node lab.mjs check` では `Windows Sandbox installed: no (…)` | Windows Sandbox が有効になっていない（[error.rs L33-L37](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/error.rs#L33-L37)、[one_shot.rs L301-L311](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/one_shot.rs#L301-L311)） | 前提条件のとおりに、管理者に有効にしてもらう |
| `node lab.mjs check` の `wxc-windows-sandbox-daemon.exe: missing (copy it from the same release as wxc-exec)`、または検証スクリプトの `wxc-exec needs wxc-windows-sandbox-daemon.exe and wxc-windows-sandbox-guest.exe in its folder (…)` | 2 つのプログラムが `wxc-exec.exe` の隣にない | 同じリリースからコピーする |
| `node lab.mjs check` の `Windows Sandbox running: yes: …` | 自分かほかのツールが起動したサンドボックスが動いている | 終わるまで待つ。閉じてよいのは、自分が起動したサンドボックスだけ |
| サンドボックスのウィンドウがないのに、`Windows Sandbox running: yes: WindowsSandboxServer.exe (…)` | Windows Sandbox のサーバーが、VM なしで動いている。このガイドで使った PC では、ほかのツールが `wsb list` を実行した後、数分間残った | 終わるまで待つか、起動したツールで止める。名前で終了させない |
| 手順 3 のヘルパーがないのに、手順 4 のビジーの応答 | ほかの MXC の実行か、開始済みのライフサイクルのサンドボックスがスロットを持っている | 実行が終わるのを待つか、自分のライフサイクルのサンドボックスを `stop` する |
| `start` の `another Windows Sandbox (wsb:…) is already active; only one is supported` | 自分のほかのライフサイクルのサンドボックスが開始している | 先にそれを `stop` する |
| 6〜10 分後に、終了コード -1 で `rendezvous failed: timed out waiting for rendezvous file … after 360s` | 手順 5 のように、VM の中でゲストエージェントが起動しなかった | もう一度実行する |
| `execution failed: process timed out after 5000ms` | コマンドが `process.timeout` より長くかかった | リクエストの `process.timeout` を大きくする |
| `wxc-exec` は終了したのに、`start` の後でプログラムが待ち続ける | プログラムが `start` の出力を最後まで読もうとしている | 代わりに、プロセスの終了を待つ（手順 6） |
| 自分のプログラムが起動したワンショット実行が、`received Ready from guest agent` の後で待ち続ける | `wxc-exec` は、コマンドを実行する前に標準入力を最後まで読む | 標準入力を渡さないか、閉じる（手順 5） |
| `node lab.mjs clean` か検証スクリプトが `kept C:\mxc-lab-wsb: C:\mxc-lab-wsb\inputs is in use (EBUSY). …` と出力する | ライフサイクルのサンドボックスがマップしたフォルダーは、`deprovision` の後も、VM のプロセスが動いている間は使用中のまま | `node lab.mjs check` に `vmmemWindowsSandbox` が出なくなってから、`node lab.mjs clean` を実行する（[片付け](#片付け)） |

このガイドでは、次のメッセージを確かめました。Windows Sandbox がないときのエラーは、自分の PC で機能を有効にする前（2026-12-22）と、GitHub の Windows のランナーで確かめました。ほかは自分の PC で確かめたもので、プログラムの不足、動いているサンドボックス、ビジーの応答、2 つ目のサンドボックス、ランデブーの失敗、タイムアウト、2 種類の待ち続け、使用中のフォルダーです。`WindowsSandboxServer.exe` の行は、MXC ではなく、同じ PC のほかのツールで観察したことに基づきます。

## 片付け

```powershell
node lab.mjs clean
```

```text
removed C:\mxc-lab-wsb
```

ライフサイクルのサンドボックスを使った後は、そのサンドボックスがマップしたフォルダーが、`deprovision` の後も VM のプロセスが終わるまで使用中のまま残ることがあります。そのとき、検証スクリプトはラボのフォルダーを残してそのことを表示し、`clean` は `kept C:\mxc-lab-wsb: C:\mxc-lab-wsb\inputs is in use (EBUSY). …` と出力して、終了コード 1 で終わります。`node lab.mjs check` に `vmmemWindowsSandbox` が出なくなってから、もう一度実行してください。このガイドで使った PC では、2026-12-26 の 2 回のライフサイクルの実行の後、`inputs` と `out` は使用中で、サンドボックスがマップしていない `secret` は使用中ではありませんでした。VM の `vmwp.exe` と `vmmemWindowsSandbox` は、1 回目は `deprovision` の約 11 分後、2 回目は約 5.5 分後に終わり、フォルダーもそのころに使用中でなくなりました（5 秒ごとに確認）。MXC のドキュメントには、このように残った `vmmem*` のプロセスは新しい起動を妨げない、とだけ書かれています（[windows-sandbox-reference.md L256-L257](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L256-L257)）。

MXC は、記録を `%TEMP%\wxc-wsb` に置きます。ワンショット実行のものは `oneshot` に、ライフサイクルのサンドボックスのものは `state-aware` にあります（[windows-sandbox-reference.md L284-L299](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L284-L299)）。`deprovision` は、サンドボックスのフォルダーを削除します（[windows-sandbox-reference.md L211-L213](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox-reference.md?plain=1#L211-L213)）。ワンショット実行のフォルダーは、実行の後も残ることがあります。このガイドで使った PC では、ゲストのランデブーのファイルが入っていました。次のワンショット実行は、そのようなフォルダーのうち 120 秒より古いものを削除します（[teardown.rs L38](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/teardown.rs#L38)、[L341-L355](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/windows_sandbox/lifecycle/teardown.rs#L341-L355)）。自分で削除するには、サンドボックスが動いていないことを確かめてから、次を実行します。

```powershell
Get-Process | Where-Object { $_.ProcessName -like "WindowsSandbox*" }
Remove-Item -Recurse -Force "$env:TEMP\wxc-wsb\oneshot\*"
```

最後の VM の `vmmemWindowsSandbox` のプロセスは、そのうちに自然に消えます。

## 学んだこと

- Windows Sandbox は、ホストにインストールされている Windows から起動する専用の Windows を、ワークロードに与えます。ワンショット実行は、使い終わったそれを破棄します。MXC v1.3.0 は、これを `--experimental` と契約 `1.1.0-alpha` で使う、実験的なバックエンドとして扱います。
- このバックエンドは、存在するフォルダーを同じパスにマップし、ホストのそれ以外のものは見せません。ただし、`wxc-exec.exe` のフォルダーも、`C:\Sandbox-Guest` として読み取り専用でゲストにあります。
- ネットワークのセクション、ファイル、存在しないフォルダーと入れ子のフォルダー、マップしたフォルダーの中の拒否パスは拒否されます。ドライランは、フォルダーを確かめません。
- ドキュメントと違う応答があります。両方の一覧にある同じ文字列はエラーなしに読み取り専用になり、相対パスのフォルダーは現在のフォルダーから解決され、`process.env` は届かず、タイムアウトの後もライフサイクルのサンドボックスは使え、`stop` の後は `Stopped` になります。
- 一度に動く VM は 1 つです。MXC はスロットを待ち（ワンショット実行では 5 秒、`start` のデーモンでは 20 秒）、自分が起動したと証明できないサンドボックスには手を出さず、名前でプロセスを終了させることもありません。
- `wxc-exec` を起動するプログラムは、標準入力を開いたままにしない、`start` の出力を最後まで読まない、`wxc-exec` より先に終了しない、の 3 つを守る必要があります。

## 次のラボ

- [L400-08](../L400-08-microvm-hyperlight/README.ja.md)：MicroVM。Hyperlight の短い節を含む。

## 検証の記録

| 項目 | 値 |
|---|---|
| 日付 | 2026-12-24〜2026-12-26 |
| Windows | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64。Windows Sandbox を有効化（パッケージ 0.8.114.0）。PowerShell 7.6.11、Windows PowerShell 5.1.26100.10229、Node.js 22.24.0 |
| MXC | リリースの zip の `wxc-exec.exe` 1.3.0+6ed7dd96 と、その 2 つのプログラム。手順 3 の `getAvailableBackends()` には TypeScript の SDK 1.3.0 |
| CI | 2026-12-25 のラボのワークフローの実行 51755854012。`windows-latest`（イメージ `windows-2025-vs2026` 20261213.340.1、Windows Server 2025 Datacenter、ビルド 26100.34034、Windows Sandbox なし、Node.js 24.24.0）で、npm パッケージ `@microsoft/mxc-sdk` 1.3.0 の `wxc-exec` 1.3.0+6ed7dd96 を使って、`node lab.mjs check` と `refuse` のパートを実行した：18 passed、0 failed、10 skipped。`start` は 20.0 秒で諦めた。`ubuntu-24.04` では、検証スクリプトが、ラボは Windows でしか実行できないと出力した。どちらでも、3 つの記録の再生は 26、14、27 passed |
| 手順 1〜4 | 書いてあるとおりに、それぞれのシェルの 1 つのセッションで実行した。スロットは `node lab.mjs hold-slot` で押さえた。PowerShell 7 で 67.4 秒、Windows PowerShell 5.1 で 71.4 秒で、開始前の CPU 使用率は 42〜55%。ビジーの応答は 5.0 秒、スロットを押さえた状態の `start` は 20.9 秒と 21.1 秒、スロットを押さえて実行した手順 6 の `Start-Process` の行は 20.7 秒と 21.1 秒かかった。`lab.mjs` のチェックは、MXC の環境の準備のとおりに展開したリリースの zip と、`wxc-exec.exe` だけを置いたフォルダーで実行した |
| 手順 5 | 2026-12-25 に `node verify.mjs --part run` を実行：77.7 秒後に終了コード 0、14 passed、1 noted。実行前の CPU 使用率は 44〜63%、実行中の中央値は 83.2% |
| 手順 6 | 2026-12-25 に、手順 6 で説明したとおり 2 回に分けて実行した。検証スクリプトを変更した後の `node verify.mjs --part lifecycle --sandbox <id>`：27 passed、4 noted。実行前の CPU 使用率は 46〜66%。2026-12-26 には、レビューで見つかった問題を直した後に `node verify.mjs --part lifecycle --save <folder>` を実行した：101.9 秒で 29 passed、5 noted。実行前の CPU 使用率は 0〜38%、実行中の中央値は 42%。同じ日の最初の試行では、すべてのステップが同じ終了コードで終わったが、ラボのフォルダーを削除できずにエラーで止まり、記録の保存もチェックも行われなかった。現在の検証スクリプトは、そのようなフォルダーを残し、そのことを表示する。VM の `vmwp.exe` と `vmmemWindowsSandbox` は、`deprovision` の後も、最初の試行では約 11 分、この実行では約 5.5 分動き続け、`inputs` と `out` は、それらが終わるころまで使用中だった |
| それ以前の実行 | 2026-12-24 に、以前のスクリプトでワンショット実行を 4 回行った。1 回目と 3 回目は 360 秒のランデブーで失敗し、2 回目は、手順 5 で説明したとおり標準入力を待ち続けた。4 回目は、ゲストエージェントの準備までに 134.3 秒、実行全体で 163.5 秒かかった。この実行中の `vmmemWindowsSandbox` のプライベートワーキングセットは、中央値 1,356 MiB、最大 2,354 MiB で、CPU 使用率の中央値は 99.4%（PC では RabbitMQ と Microsoft Defender も動いていた）。手順 5 の実行では 1,240 MiB と 2,179 MiB。VM は、オペレーティングシステムのバイナリのメモリページを「ダイレクトマップ」（direct map）でホストと共有するので（[Windows Sandbox のアーキテクチャ](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-architecture)）、これらの数値で Windows Sandbox とほかの VM を比べることはできない |
| 検証スクリプト | `refuse` のパート：26 passed、1 noted、60.9 秒。開始前の CPU 使用率は 75〜83%。3 つの記録の再生は 26、14、27 passed。2026-12-26 には、レビューで見つかった問題を直した後に、次を確かめた。`refuse` のパートをもう一度実行：47.2 秒で 26 passed、1 noted。同じパートを、検証スクリプトが `C:\mxc-lab-wsb\inputs` を作った直後から別のプロセスがそのフォルダーを開いたままにした状態で実行：26 passed、2 noted（2 つ目は、検証スクリプトが残したフォルダーについての注記）。その記録の再生も同じ結果だった。[自動で確かめる](#自動で確かめる)で説明した、`refuse` のパートでの Ctrl+C。スロットを押さえた状態で、準備したサンドボックスを `--sandbox` で渡すと、`start` を送らずに `the sandbox given with --sandbox runs` のチェックが失敗した |
| 変更した記録 | 3 つの記録を変更した 36 個のコピーでもスクリプトを確かめた。どれも何も実行せずに確かめ、それぞれが意図した形になっていることも確認した。内訳は、変更が 33 個、対照が 3 個。`refuse` のパートの変更：オプトインが不要、フォルダーを確かめるドライラン、別の理由で拒否される入れ子のフォルダー、5 秒待たないビジー、重複についての `--debug` の行がない、どこから実行しても受け付けられる相対パスのフォルダー、すぐに諦めるデーモン、開始前の停止が「already stopped」と答える、押さえられていないスロット。ワンショット実行の変更：届く `process.env`、読み取り専用のフォルダーへの書き込みやホストのファイルの変更、見える secret フォルダー、成功するダウンロード、書いたファイルがホストから見えない、残ったサンドボックスのプロセス、別の更新リビジョン、余分なフォルダー、ホストの名前を持つゲスト、失敗した実行。ライフサイクルのパートの変更：別の VM を起動する 2 回目の start、消えたメモ、失われた終了コード、効かないタイムアウト、タイムアウトで止まるサンドボックス、`Provisioned` に戻す `stop`、別のサンドボックスを挙げる拒否、その間に始まるワンショット実行、失敗する `stop`、開始していないサンドボックス、`start` が失敗する一連の流れ、Windows Sandbox が動いていないときに `--sandbox` で渡したサンドボックス、`start` が開始してしまったサンドボックス。どの変更も、意図したチェックだけを失敗させた。3 個の対照（ゲストのビルド番号がホストと同じ場合、`start` の出力が開いたままの一連の流れ、最後に使用中のまま残ったラボのフォルダー）は、意図どおり通った。最後の対照では注記も出た |
| 検証していないこと | Windows on Arm。表示言語が英語でない PC。ゲストのビルド番号が違う理由と、最初の 3 回のうち 2 回の起動が失敗した理由。VM を起動する状態での `Start-Process` の行と、コンソールからの `exec`。停止したサンドボックスの再開始。Windows Sandbox のない PC で、スロットが空いているときの `start`。MXC が拒否している間に、ほかのツールが起動したサンドボックス。`--force-reclaim`。VM のステップ中の Ctrl+C。C# と Rust の `getAvailableBackends()` |
