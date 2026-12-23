# L200-03 UI のポリシー

[English](README.md) | 日本語

> **レベル：** L200 · **所要時間：** 約 45 分 · **実行環境：** Windows · **対象：** MXC v1.3.0

## 目的

ProcessContainer の UI のポリシーの設定を、小さなプログラム UiProbe で 1 つずつ試します。UiProbe は、クリップボードを読む、ほかのプログラムのウィンドウを探すといった UI の操作を 1 つ実行し、結果を 1 行の JSON で出力します。これをホストと、`wxc-exec.exe` で起動した ProcessContainer の中で実行し、それぞれの設定が何を許可して何を拒否するか、拒否したときにどのエラーが返るかを確かめます。さらに、既定のポリシーでは多くのプログラムがそもそも起動しない理由と、ポリシーですべてを許可しても Windows が拒否し続けるものも確かめます。

## 対象者と観点

UI を持つプログラムのポリシーを確認するセキュリティの担当者と、コンテナーの中でプログラムが終了コード `0xC0000142` で失敗して困っている開発者が対象です。先に [L100-01](../L100-01-run-with-wxc-exec/README.ja.md) を終えてください。

このラボは、SDK を使わずに `wxc-exec.exe` で JSON のリクエストを送ります。SDK にも同じ設定があり（1 つは名前が違います）、ステップ 10 でその対応を示します。このラボで確かめるのは、それぞれの設定に対して Windows が何をするかで、それはリクエストの送り方によって変わりません。

このラボは、次の疑問に答えます。既定のポリシーのコンテナーでは、Node.js、Git、PowerShell は失敗するのに、`cmd.exe` が動くのはなぜか。`ui.disable: false` で何が開き、何が閉じたままなのか。分離のレベルが隠すのは、グローバルアトムテーブルか、ほかのプログラムのウィンドウか、その両方か。コンテナーの中のプログラムは、キーボードやマウスの入力を注入できるのか。そして、ポリシーですべてを許可すれば、プログラムはすべてを使えるのか。

## 前提条件

- ProcessContainer に対応したビルドの Windows 11。最低限のビルドは [05 MXC の環境の準備](../../docs/ja/05-setup.md#windows) にあります。Windows で使えるバックエンドのうち、UI のポリシーを強制するのは ProcessContainer だけです（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L683-L695)）。
- MXC v1.3.0 のリリースに含まれる `wxc-exec.exe`。[05 MXC の環境の準備の手順 3](../../docs/ja/05-setup.md#手順-3実行ツールを入手する) のように、そのフォルダーを `PATH` に加えておきます。
- UiProbe をビルドするための .NET SDK 8 以降。UiProbe は .NET 8 向けで、.NET 8 がない場合は新しいランタイムで動きます。
- PowerShell：Windows PowerShell 5.1 または PowerShell 7。
- サインインしたデスクトップのセッション。UiProbe は、そのセッションのクリップボード、ウィンドウ、入力を使います。
- 管理者権限は要りません。
- 任意：検証スクリプトを実行するための Node.js 22 以降。

このラボは、クリップボードのテキストを置き換え、デスクトップを作って切り替えずに閉じ、マウスホバーの時間を今と同じ値に設定し、今の表示モードを適用せずにテストし、マウスを 0 ピクセル動かします。ほかには何も変えず、ファイルは `C:\mxc-ui` にだけ書きます。

PowerShell を開き、ラボのフォルダー（`workshops/L200-03-ui-policy`）に移動します。以降のコマンドは、このフォルダーからの相対パスを使います。

## 手順

### 1. ホストが UI のポリシーを強制できるかを確かめる

```powershell
(wxc-exec.exe --probe | ConvertFrom-Json).probes.uiCapabilities
```

```text
canBlockClipboardRead          : True
canBlockClipboardWrite         : True
canBlockInputInjection         : True
canBlockInputMethodChanges     : True
canBlockExternalUiObjects      : True
canBlockGlobalUiNamespace      : True
canBlockDesktopSwitching       : True
canBlockLogoffOrShutdown       : True
canBlockSystemParameterChanges : True
canBlockDisplaySettingsChanges : True
```

各フィールドは、このホストが UI の制限を 1 つ強制できるかどうかを示します（[probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/probe.rs#L62-L80)）。MXC は、これを Windows のビルド番号から判断します。IME の制限にはビルド 22621 以降、入力の注入の制限にはビルド 26100 以降が必要で、ほかの制限はどのビルドでも使えます（[job_object.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/job_object.rs#L98-L112)、[L133-L187](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/job_object.rs#L133-L187)）。05 で ProcessContainer の最低限として挙げたビルドは、どれも両方の条件を満たすので、10 個とも `True` になるはずです。

### 2. UiProbe をビルドしてホストで実行する

```powershell
dotnet publish uiprobe -c Release -o C:\mxc-ui\bin --nologo
C:\mxc-ui\bin\UiProbe.exe info
```

```text
{"op":"info","pid":43936,"windowStation":"WinSta0","desktop":"Default","appContainer":false,"integrity":"Medium","ok":true}
```

リクエストは `C:\mxc-ui\bin` の読み取りだけを許可し、ほかには何も許可しません。ProcessContainer には完全修飾のパスが必要で、ラボのフォルダーのパスは PC ごとに違うので、UiProbe は決まったフォルダーに置きます。

[`uiprobe/Program.cs`](uiprobe/Program.cs) は 1 つのファイルです。各操作は、UI を持つプログラムなら普通に呼ぶ Win32 の関数を呼びます。成功すると `"ok":true` を出力し、失敗すると、失敗した段階と、`GetLastError` が返した Win32 のエラーコードとその名前を出力します。

| 操作 | 内容 | Win32 の関数 |
|---|---|---|
| `info` | 自分のプロセスのウィンドウステーション、デスクトップ、整合性レベル、AppContainer かどうかを出力する | `GetProcessWindowStation`、`GetThreadDesktop`、`GetTokenInformation` |
| `window` | 非表示のウィンドウを作り、破棄する | `CreateWindowEx` |
| `clipboard-write <text>` | `mxc-l200-03-` で始まるテキストをクリップボードに置く | `OpenClipboard`、`SetClipboardData` |
| `clipboard-read` | クリップボードのテキストを読み、ラボのテキストの場合だけ出力する | `IsClipboardFormatAvailable`、`OpenClipboard`、`GetClipboardData` |
| `atom-find <name>` | グローバルアトムを探す | `GlobalFindAtom` |
| `window-find <name>` | `hold` のウィンドウを探し、メッセージをポストする | `FindWindow`、`GetWindowThreadProcessId`、`PostMessage` |
| `hold <name>` | Enter キーを押すまで、この名前のグローバルアトムと非表示のウィンドウを保持する。セッションに届いたタグ付きのマウス入力ごとに、そのタグを出力する | `GlobalAddAtom`、`RegisterRawInputDevices` |
| `inject <tag>` | 1〜65535 の番号のタグを付けた、0 ピクセルのマウス移動を注入する | `SendInput` |
| `desktop` | デスクトップを作り、切り替えずに閉じる | `CreateDesktop` |
| `sysparam` | マウスホバーの時間を、今と同じ値に設定する | `SystemParametersInfo` |
| `display` | 今の表示モードを、適用せずにテストする | `CDS_TEST` を付けた `ChangeDisplaySettingsEx` |
| `ime` | 非表示のウィンドウの IME の入力コンテキストを取得する | `ImmGetContext` |

ホストでは、どの操作も成功します。`info` は、自分で起動したプログラムの通常の状態を示します。ウィンドウステーションとデスクトップは自分のもの（`WinSta0\Default`）で、整合性レベルは Medium、AppContainer ではありません。

### 3. `ui` セクションなしで UiProbe を実行する

[`configs/no-ui.json`](configs/no-ui.json) は、UiProbe のフォルダーの読み取りだけを許可して `UiProbe.exe info` を実行します。`ui` セクションはありません。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "C:\\mxc-ui\\bin\\UiProbe.exe info",
    "timeout": 30000
  },
  "filesystem": {
    "readonlyPaths": ["C:\\mxc-ui\\bin"]
  }
}
```

この場合、UI の設定はすべて既定値になります。その最初が `disable: true` です。UIPolicy_Schema.md によると、この設定は「`DisallowWin32kSystemCalls` によって GUI のサブシステムへのアクセスを完全に無効にする。プロセスはウィンドウを作ることも、GDI を使うことも、`NtUser*` や `NtGdi*` のシステムコールを呼ぶこともできない」ものです（[UIPolicy_Schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L68-L75)）。

実行する前に、この PowerShell のウィンドウでエラーダイアログを止めます。PowerShell 7 のウィンドウでは、プログラムが起動に失敗したときに Windows がダイアログを表示することがあり、そのプログラムは誰かがダイアログを閉じるまで待ちます。次の呼び出しは、PowerShell のプロセスのエラーモードを、Node.js が起動時に設定するのと同じ値にします（[Node.js v24.24.0 の core.c](https://github.com/nodejs/node/blob/v24.24.0/deps/uv/src/win/core.c#L179-L182)）。

```powershell
Add-Type -Namespace Lab -Name ErrorMode -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetErrorMode(uint mode);'
[Lab.ErrorMode]::SetErrorMode(0x8003) | Out-Null
```

`0x8003` は、`SEM_FAILCRITICALERRORS`（0x0001）、`SEM_NOGPFAULTERRORBOX`（0x0002）、`SEM_NOOPENFILEERRORBOX`（0x8000）を組み合わせた値です。また、「子プロセスは、親プロセスのエラーモードを継承します」（[SetErrorMode](https://learn.microsoft.com/en-us/windows/win32/api/errhandlingapi/nf-errhandlingapi-seterrormode)）。本ガイドで使った PC では、継承したモードはコンテナーの中のワークロードにも届きました。PowerShell 7、`wxc-exec.exe`、ワークロードでエラーモードを読むと、呼び出しの前は 3 つとも 0x1（ダイアログが有効）、呼び出しの後は 3 つとも 0x8002（ダイアログが無効）でした。これは `NtQueryInformationProcess` が `ProcessDefaultHardErrorMode` として返す NT の生の値で、ビット 0 の意味が `SEM_FAILCRITICALERRORS` と逆になっています。同じ PowerShell のプロセスで `GetErrorMode` を呼ぶと、0x0 と 0x8003 が返りました。Windows PowerShell 5.1 では、ダイアログは最初から無効でした。5.1 は起動時に自分で `SEM_FAILCRITICALERRORS` を設定します。親のモードを 4 通り変えても、5.1 の `GetErrorMode` は 0x8001 か 0x1 で、呼び出しをしなくても、`wxc-exec.exe` とワークロードには 0x8000（ダイアログが無効）が届きました。5.1 で呼び出しをしても害はありません。この設定は、ウィンドウを閉じると消えます。

リクエストを実行します。

```powershell
wxc-exec.exe configs\no-ui.json
$LASTEXITCODE
```

```text
The target executable exited with STATUS_DLL_INIT_FAILED (0xC0000142). This often means the sandbox is blocking Win32k system calls (UI subsystem access), which is often required to initialize. Enable UI access in your sandbox policy: set `ui.disable: false` in the JSON config, or `ui.allowWindows: true` if you are using the SDK's SandboxPolicy.
{"error":{"code":"backend_error","message":"The target executable exited with STATUS_DLL_INIT_FAILED (0xC0000142). This often means the sandbox is blocking Win32k system calls (UI subsystem access), which is often required to initialize. Enable UI access in your sandbox policy: set `ui.disable: false` in the JSON config, or `ui.allowWindows: true` if you are using the SDK's SandboxPolicy."}}
-1073741502
```

UiProbe は起動しませんでした。`-1073741502` は `0xC0000142`、つまり `STATUS_DLL_INIT_FAILED` です。プログラムが起動時に読み込む DLL の初期化に失敗し、Windows がプロセスを終了させました。`wxc-exec.exe` は、この終了コードを見るとヒントを表示し（[launch_diagnostics.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/launch_diagnostics.rs#L234-L245)）、L100-01 と同じく、プログラムの終了コードで終了します。実行は約 0.3 秒で終わりました。ヒントの 2 つ目の提案にある `ui.allowWindows` は、v1.3.0 の SDK にはありません。SDK での名前は `disable` です（ステップ 10）。

同じポリシーでも、コンソールのコマンドは動きます。

```powershell
wxc-exec.exe configs\no-ui.json -- cmd.exe /c echo console only
```

```text
console only
```

では、既定のポリシーで起動するのは、どのプログラムでしょうか。本ガイドで使った PC では、`0xC0000142` で失敗したプログラムはどれも `user32.dll`（ウィンドウとメッセージのための DLL）をインポートしていて、動いた 2 つのプログラムはインポートしていませんでした。これは、各ファイルのインポートテーブル（プログラムと一緒に Windows が読み込む DLL の一覧）から読み取りました。

| プログラム | `user32.dll` のインポート | 既定のポリシーでは | 確認した場所 |
|---|---|---|---|
| `cmd.exe` | なし | 動く | このステップ |
| `curl.exe` | なし | 動く | [L100-01](../L100-01-run-with-wxc-exec/README.ja.md) |
| `where.exe`、`git.exe` | あり | `0xC0000142` | [L200-01](../L200-01-filesystem-policy/README.ja.md) |
| `node.exe` | あり | `0xC0000142` | [L200-02](../L200-02-network-policy/README.ja.md) |
| `powershell.exe`、`pwsh.exe` | あり | `0xC0000142` | [アーキテクチャ 04](../../docs/ja/architecture/04-processcontainer.md#ワークロードとしての-powershell) |
| `UiProbe.exe` | あり | `0xC0000142` | このステップ |

`user32.dll` をインポートするからといって、ウィンドウを使うプログラムとは限りません。Node.js、Git、PowerShell はコンソールで動きます。この傾向はヒントの説明や Win32k の禁止と合いますが、どの DLL の初期化が失敗したのかまでは追っていません。こうしたプログラムを動かすには、ステップ 4 のように `ui.disable: false` を指定します。

#### `SetErrorMode` を呼ばなかった場合

呼び出しをしていない PowerShell 7 のウィンドウで同じリクエストを実行すると、デスクトップにエラーダイアログが表示されることがあります。UiProbe は誰かがダイアログを閉じるまで待ち、`wxc-exec.exe` は UiProbe を待ちます。本ガイドで使った PC では、このダイアログが出るたびに、システムログに Application Popup のイベント（イベント ID 26）が記録されました。次のコマンドは、最新のイベントがあれば、その内容を表示します。

```powershell
(Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Application Popup' } -MaxEvents 1).Message
```

```text
Application popup: UiProbe.exe - Application Error : The application was unable to start correctly (0xc0000142). Click OK to close the application.
```

コンテナーの中で PowerShell を実行してこのダイアログが出た場合は、リクエストのタイムアウトまで終わらず、0xC0000142 に触れないエラーで終わりました（[アーキテクチャ 04](../../docs/ja/architecture/04-processcontainer.md#ワークロードとしての-powershell)）。

```text
{"error":{"code":"backend_error","message":"script timed out after 30000ms: script timed out after 30000ms"}}
```

つまり、ダイアログが有効なウィンドウでは、起動できないプログラムが、応答しなくなったプログラムのように見えることがあります。検証スクリプトは、ダイアログを止める Node.js からリクエストを送るので、実行はすぐに終わります。

### 4. `ui.disable: false` で GUI のサブシステムを許可する

[`configs/gui.json`](configs/gui.json) は、`no-ui.json` に次の設定を加えたものです。

<!-- mxc-config: skip -->
```json
"ui": {
  "disable": false
}
```

`disable: false` にすると、MXC は Win32k の禁止を設定しなくなります（[base_container_helpers.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_helpers.rs#L59)）。ほかの UI の設定は既定値のままで、既定値はそれぞれ、ジョブオブジェクトの UI の制限を設定します（[ui_policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/ui_policy.rs#L66-L133)、[UIPolicy_Schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L208-L220)）。

```powershell
wxc-exec.exe configs\gui.json
```

```text
{"op":"info","pid":37596,"windowStation":"WinSta0","desktop":"Default","appContainer":true,"integrity":"Low","ok":true}
```

今度は UiProbe が起動します。自分のデスクトップ（`WinSta0\Default`）で、AppContainer の中で、整合性レベル Low で動いています。PID は実行するたびに変わります。

次に、コンテナーの中で各操作を試します。`--` の後のコマンドは、`UiProbe.exe info` の代わりに実行されます。`wxc-exec.exe` のない 2 つのコマンドはホストで実行します。1 つ目はクリップボードにラボのテキストを置き、2 つ目は、コンテナーが試した後に、それを読み戻します。

```powershell
wxc-exec.exe configs\gui.json -- C:\mxc-ui\bin\UiProbe.exe window
C:\mxc-ui\bin\UiProbe.exe clipboard-write mxc-l200-03-host
wxc-exec.exe configs\gui.json -- C:\mxc-ui\bin\UiProbe.exe clipboard-read
wxc-exec.exe configs\gui.json -- C:\mxc-ui\bin\UiProbe.exe clipboard-write mxc-l200-03-box
C:\mxc-ui\bin\UiProbe.exe clipboard-read
wxc-exec.exe configs\gui.json -- C:\mxc-ui\bin\UiProbe.exe desktop
wxc-exec.exe configs\gui.json -- C:\mxc-ui\bin\UiProbe.exe sysparam
wxc-exec.exe configs\gui.json -- C:\mxc-ui\bin\UiProbe.exe display
wxc-exec.exe configs\gui.json -- C:\mxc-ui\bin\UiProbe.exe ime
```

```text
{"op":"window","ok":true}
{"op":"clipboard-write","written":"mxc-l200-03-host","ok":true}
{"op":"clipboard-read","textAvailable":true,"step":"OpenClipboard","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
{"op":"clipboard-write","step":"OpenClipboard","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
{"op":"clipboard-read","textAvailable":true,"text":"mxc-l200-03-host","ok":true}
{"op":"desktop","step":"CreateDesktop","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
{"op":"sysparam","mouseHoverTimeMs":400,"step":"SystemParametersInfo(SPI_SETMOUSEHOVERTIME)","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
{"op":"display","result":-1,"step":"ChangeDisplaySettingsEx(CDS_TEST)","detail":"DISP_CHANGE_FAILED","ok":false}
{"op":"ime","inputContext":false,"step":"ImmGetContext","detail":"the window has no IME input context","ok":false}
```

| 操作 | 設定 | ジョブオブジェクトの UI の制限 | コンテナーの中では |
|---|---|---|---|
| `window` | `disable: false` | なし | 許可 |
| `clipboard-read`、`clipboard-write` | `clipboard: "none"` | `READCLIPBOARD`、`WRITECLIPBOARD` | `OpenClipboard` がエラー 5（`ERROR_ACCESS_DENIED`）で失敗する。ホストは自分のテキストを読める |
| `desktop` | `desktopSystemControl: false` | `DESKTOP`、`EXITWINDOWS` | `CreateDesktop` がエラー 5 で失敗する |
| `sysparam` | `systemSettings: "none"` | `SYSTEMPARAMETERS`、`DISPLAYSETTINGS` | `SystemParametersInfo` がエラー 5 で失敗する |
| `display` | `systemSettings: "none"` | 同上 | `ChangeDisplaySettingsEx` が `DISP_CHANGE_FAILED` を返す |
| `ime` | `ime: false` | `IME` | ウィンドウに IME の入力コンテキストがない |

比べるために、同じ操作を `wxc-exec.exe` なしで実行してみてください。ホストでは、どれも成功します。制限との対応は、[UIPolicy_Schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L85-L204) のフィールドの説明によります。そこには、デスクトップの制限によって `CreateDesktop` が `ERROR_ACCESS_DENIED` を返すことも書かれています（[L148](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L148)）。

クリップボードについて、1 つ補足します。`OpenClipboard` は失敗しましたが、`IsClipboardFormatAvailable` は、クリップボードにテキストがあると答えました（`"textAvailable":true`）。コンテナーの中のプログラムは、クリップボードのテキストを読めなくても、テキストがあることは分かります。MXC の文書は、この点に触れていません。

### 5. アトムとウィンドウを分離する

`isolation` は、リクエストのうち ProcessContainer だけが読む部分である `processContainer.ui` にあります（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L696-L699)）。4 つの値は、ジョブオブジェクトの 2 つの UI の制限の組み合わせです（[UIPolicy_Schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L106-L130)）。

| `isolation` | ハンドルの制限（`UILIMIT_HANDLES`） | アトムの制限（`UILIMIT_GLOBALATOMS`） | リクエスト |
|---|---|---|---|
| `container`（既定） | あり | あり | [`gui.json`](configs/gui.json) |
| `handles` | あり | なし | [`isolation-handles.json`](configs/isolation-handles.json) |
| `atoms` | なし | あり | [`isolation-atoms.json`](configs/isolation-atoms.json) |
| `desktop` | なし | なし | [`isolation-desktop.json`](configs/isolation-desktop.json) |

`isolation-handles.json` は次のとおりです。ほかの 2 つは、値だけが違います。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "C:\\mxc-ui\\bin\\UiProbe.exe info",
    "timeout": 30000
  },
  "filesystem": {
    "readonlyPaths": ["C:\\mxc-ui\\bin"]
  },
  "ui": {
    "disable": false
  },
  "processContainer": {
    "ui": {
      "isolation": "handles"
    }
  }
}
```

2 つ目の PowerShell のウィンドウを開いて、`hold` を起動します。`hold` は Enter キーを押すまで、どちらも `mxc-l200-03-demo` という名前のグローバルアトムと非表示のウィンドウを保持します。

```powershell
C:\mxc-ui\bin\UiProbe.exe hold mxc-l200-03-demo
```

```text
{"op":"hold","ready":true,"pid":13396,"atom":49361}
```

ステップ 8 まで、このまま動かしておきます。1 つ目のウィンドウで、まずホストから、次に各リクエストで、アトムとウィンドウを探します。

```powershell
C:\mxc-ui\bin\UiProbe.exe atom-find mxc-l200-03-demo
C:\mxc-ui\bin\UiProbe.exe window-find mxc-l200-03-demo
foreach ($request in 'gui', 'isolation-handles', 'isolation-atoms', 'isolation-desktop') {
  wxc-exec.exe configs\$request.json -- C:\mxc-ui\bin\UiProbe.exe atom-find mxc-l200-03-demo
  wxc-exec.exe configs\$request.json -- C:\mxc-ui\bin\UiProbe.exe window-find mxc-l200-03-demo
}
```

```text
{"op":"atom-find","atom":49361,"ok":true}
{"op":"window-find","ownerPid":13396,"ok":true}
{"op":"atom-find","step":"GlobalFindAtom","error":2,"errorName":"ERROR_FILE_NOT_FOUND","ok":false}
{"op":"window-find","ownerPid":0,"step":"PostMessage","error":1400,"errorName":"ERROR_INVALID_WINDOW_HANDLE","ok":false}
{"op":"atom-find","atom":49361,"ok":true}
{"op":"window-find","ownerPid":0,"step":"PostMessage","error":1400,"errorName":"ERROR_INVALID_WINDOW_HANDLE","ok":false}
{"op":"atom-find","step":"GlobalFindAtom","error":2,"errorName":"ERROR_FILE_NOT_FOUND","ok":false}
{"op":"window-find","ownerPid":13396,"step":"PostMessage","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
{"op":"atom-find","atom":49361,"ok":true}
{"op":"window-find","ownerPid":13396,"step":"PostMessage","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
```

| `isolation` | ホストのアトム | ホストのウィンドウ |
|---|---|---|
| `container` | 見つからない（エラー 2） | 見つかるが、所有者の PID は 0 になり、`PostMessage` はエラー 1400 で失敗する |
| `handles` | 見つかる | 見つかるが、所有者の PID は 0 になり、`PostMessage` はエラー 1400 で失敗する |
| `atoms` | 見つからない（エラー 2） | 所有者の PID とともに見つかる。`PostMessage` はエラー 5 で失敗する |
| `desktop` | 見つかる | 所有者の PID とともに見つかる。`PostMessage` はエラー 5 で失敗する |

- **アトムの制限**は、ジョブに専用のアトムテーブルを与えます（[UIPolicy_Schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L129-L130)）。そのため、`GlobalFindAtom` は何も見つけられず、`ERROR_FILE_NOT_FOUND` になります。
- **ハンドルの制限**があっても、`FindWindow` はハンドルを返しました。しかし、そのハンドルは役に立ちませんでした。所有者の PID は 0 になり、`PostMessage` は `ERROR_INVALID_WINDOW_HANDLE` で失敗しました。UIPolicy_Schema.md は、この制限について、プロセスが USER ハンドルを「見ることも、操作することもできないように制限する」と書いています（[L113](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L113)）。実際の動きに合うのは、Learn の書き方です。Learn は、この制限が「ジョブに関連付けられたプロセスが、同じジョブに関連付けられていないプロセスの所有する USER ハンドルを使うことを防ぐ」と説明しています（[JOBOBJECT_BASIC_UI_RESTRICTIONS](https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-jobobject_basic_ui_restrictions)）。プログラムはウィンドウを見つけられても、使うことはできませんでした。
- **ハンドルの制限がない**場合、ウィンドウもその所有者も見えましたが、`PostMessage` はやはり `ERROR_ACCESS_DENIED` で失敗しました。ここではポリシーが制限を設定していないので、拒否しているのは別の仕組みです。PostMessage のページによると、「プロセスのスレッドがメッセージをポストできるのは、整合性レベルが同じか低いプロセスのスレッドのメッセージキューだけ」です。また、「メッセージが UIPI にブロックされると、GetLastError で取得する最後のエラーは 5（アクセス拒否）になる」とも書かれています（[PostMessage](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-postmessagew)）。コンテナーは整合性レベル Low で、`hold` は Medium で動いています。User Interface Privilege Isolation（UIPI）の働きと考えれば辻褄は合いますが、UIPI が理由だとは確かめていません。

`hold` は、自分のウィンドウに届いたメッセージを数えています。その数は、ステップ 8 で分かります。

### 6. IME を許可する

`processContainer.ui.ime` の既定値は `false` で、IME のモジュールをプロセスに読み込ませません。この制限は、システムをプロセスから守るのではなく、信頼できない IME のモジュールからコンテナーの中のプロセスを守るためのものです。また、一度設定すると外せません（[UIPolicy_Schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L176-L190)）。[`configs/ime.json`](configs/ime.json) は、これを `true` にします。

```powershell
wxc-exec.exe configs\ime.json -- C:\mxc-ui\bin\UiProbe.exe ime
```

```text
{"op":"ime","inputContext":true,"ok":true}
```

ホストと同じく、ウィンドウに IME の入力コンテキストができました。MXC は、`disable` が `true` のときも、この設定を評価します（[ui_policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/ui_policy.rs#L129-L133)）。

### 7. 入力を注入する

`ui.injection` の既定値は `false` で、`JOB_OBJECT_UILIMIT_INJECTION` を設定します。これは、「`SendInput` などの API による合成入力の注入をブロックする」制限です（[UIPolicy_Schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L194-L204)）。では、ブロックされた注入は、どのように見えるのでしょうか。

`inject` は、0 ピクセルのマウス移動にタグを付けて、`SendInput` で送ります。2 つ目のウィンドウで動いたままの `hold` のウィンドウは、セッション全体のマウスの生の入力（Raw Input）を受け取るように登録しています。`RIDEV_INPUTSINK` を付けているので、「呼び出し元がフォアグラウンドにないときも」入力を受け取ります（[RAWINPUTDEVICE](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-rawinputdevice)）。`hold` は、セッションに届いたタグ付きの入力ごとに、そのタグを出力します。自分で動かしたマウスの入力にはタグがないので、`hold` は何も出力しません。1 つ目のウィンドウで、次を実行します。

```powershell
C:\mxc-ui\bin\UiProbe.exe inject 1
wxc-exec.exe configs\gui.json -- C:\mxc-ui\bin\UiProbe.exe inject 2
C:\mxc-ui\bin\UiProbe.exe inject 3
```

```text
{"op":"inject","tag":1,"sent":1,"ok":true}
{"op":"inject","tag":2,"sent":1,"ok":true}
{"op":"inject","tag":3,"sent":1,"ok":true}
```

2 つ目のウィンドウには、次のように表示されます。

```text
{"op":"hold","input":1}
{"op":"hold","input":3}
```

3 回の呼び出しは、どれも 1 を返しました。戻り値は「キーボードやマウスの入力ストリームに挿入できたイベントの数」です（[SendInput](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendinput)）。しかし、`hold` が出力したのはタグ 1 と 3 で、コンテナーからのタグ 2 は一度も出力しませんでした。ホストがタグ 3 を注入したのは、タグ 2 の後です。

コンテナーの中のプログラムは、入力が破棄されたことを `SendInput` からは知ることができません。ブロックされた注入がどう見えるかは、MXC の文書には書かれていません。SendInput のページは、UIPI について「この関数は、UIPI にブロックされると失敗する。ただし、失敗の原因が UIPI のブロックであることは、GetLastError からも戻り値からも分からない」と書いています。また、「アプリケーションが入力を注入できるのは、整合性レベルが同じか低いアプリケーションだけ」とも書いています。入力は、そのときフォアグラウンドにあったウィンドウに送られました。そのウィンドウの整合性レベルは記録していないので、入力を破棄したのがジョブの制限か UIPI かは確かめていません。

### 8. すべてを許可する

[`configs/relaxed.json`](configs/relaxed.json) は、UI の設定をすべて、最も緩い値にします。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "C:\\mxc-ui\\bin\\UiProbe.exe info",
    "timeout": 30000
  },
  "filesystem": {
    "readonlyPaths": ["C:\\mxc-ui\\bin"]
  },
  "ui": {
    "disable": false,
    "clipboard": "all",
    "injection": true
  },
  "processContainer": {
    "ui": {
      "isolation": "desktop",
      "desktopSystemControl": true,
      "systemSettings": "all",
      "ime": true
    }
  }
}
```

```powershell
wxc-exec.exe configs\relaxed.json
wxc-exec.exe configs\relaxed.json -- C:\mxc-ui\bin\UiProbe.exe clipboard-read
wxc-exec.exe configs\relaxed.json -- C:\mxc-ui\bin\UiProbe.exe clipboard-write mxc-l200-03-box
wxc-exec.exe configs\relaxed.json -- C:\mxc-ui\bin\UiProbe.exe desktop
wxc-exec.exe configs\relaxed.json -- C:\mxc-ui\bin\UiProbe.exe sysparam
wxc-exec.exe configs\relaxed.json -- C:\mxc-ui\bin\UiProbe.exe display
wxc-exec.exe configs\relaxed.json -- C:\mxc-ui\bin\UiProbe.exe inject 4
C:\mxc-ui\bin\UiProbe.exe inject 5
```

```text
{"op":"info","pid":38280,"windowStation":"WinSta0","desktop":"Default","appContainer":true,"integrity":"Low","ok":true}
{"op":"clipboard-read","textAvailable":true,"step":"OpenClipboard","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
{"op":"clipboard-write","step":"OpenClipboard","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
{"op":"desktop","step":"CreateDesktop","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
{"op":"sysparam","mouseHoverTimeMs":400,"step":"SystemParametersInfo(SPI_SETMOUSEHOVERTIME)","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
{"op":"display","result":-1,"step":"ChangeDisplaySettingsEx(CDS_TEST)","detail":"DISP_CHANGE_FAILED","ok":false}
{"op":"inject","tag":4,"sent":1,"ok":true}
{"op":"inject","tag":5,"sent":1,"ok":true}
```

2 つ目のウィンドウには `{"op":"hold","input":5}` が表示され、タグ 4 は表示されません。

ステップ 4 で拒否された操作は、同じエラーで拒否されたままで、注入した入力も届きません。UiProbe も、相変わらず AppContainer の中で、整合性レベル Low で動いています。許可する値の意味について、UIPolicy_Schema.md は、MXC は「対応する UI の制限を設定しない。クリップボードへのアクセスを明示的に有効にするわけではなく、プロセスコンテナーのセキュリティ環境のほかの部分が、なお拒否することがある」と書いています（[L102](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L102)。デスクトップの制御については [L145](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L145)、システム設定については [L172](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L172) に同じ説明があります）。[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L677-L681) のフィールドの表には、この説明がありません。それぞれの操作を環境のどの部分が拒否しているのかは、確かめていません。

ここで、2 つ目のウィンドウで Enter キーを押します。`hold` は、自分のウィンドウに届いたメッセージの数を出力して終了します。

```text
{"op":"hold","received":1,"ok":true}
```

この 1 つは、ステップ 5 でホストから実行した `window-find` のメッセージです。コンテナーの中からの実行は、どれもメッセージを届けられませんでした。

### 9. MXC が拒否するリクエストを見る

リクエストの契約では、`ui` セクションのフィールドは 3 つで、ProcessContainer だけのフィールドは `processContainer.ui` に書きます（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L677-L699)）。一方、状態が「Draft — for review」の UIPolicy_Schema.md は、7 つのフィールドをすべて 1 つの平らな `ui` ブロックに書いています（[L42-L60](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L42-L60)）。[`configs/flat-ui.invalid.json`](configs/flat-ui.invalid.json) は、その形に従ったリクエストです。

<!-- mxc-config: invalid -->
```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "C:\\mxc-ui\\bin\\UiProbe.exe info",
    "timeout": 30000
  },
  "filesystem": {
    "readonlyPaths": ["C:\\mxc-ui\\bin"]
  },
  "ui": {
    "disable": false,
    "clipboard": "all",
    "isolation": "desktop"
  }
}
```

```powershell
wxc-exec.exe configs\flat-ui.invalid.json
$LASTEXITCODE
```

```text
Configuration parse error: Invalid one-shot request: Invalid configuration at `ui.isolation`: unknown field `isolation`, expected one of `disable`, `clipboard`, `injection` at line 14 column 15
{"error":{"code":"malformed_request","message":"Configuration parse error: Invalid one-shot request: Invalid configuration at `ui.isolation`: unknown field `isolation`, expected one of `disable`, `clipboard`, `injection` at line 14 column 15"}}
1
```

スキーマは `ui` にほかのフィールドを認めていないので（[安定版のスキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/stable/mxc-config.schema.1.0.0.json#L1227-L1245)）、MXC は何も起動しないうちにリクエストを拒否します。

Windows のほかのバックエンドは、UI のポリシーを強制しません。[`configs/wslc-ui.json`](configs/wslc-ui.json) は、WSLc に UI のポリシーを求めるリクエストです。

```powershell
wxc-exec.exe configs\wslc-ui.json
$LASTEXITCODE
```

最後の 2 行です。

```text
{"error":{"code":"policy_validation","message":"WSLc: the ui section is not supported. The backend has no mechanism to enforce UI restrictions on a container, so no ui posture is truthful here. Omitting the ui section is accepted but applies no restriction — it is not the lockdown the schema's default implies. Use a backend that enforces UI policy if you need one"}}
1
```

IsolationSession と WSLc は、`ui` セクションがあればどれも拒否します。`ui` セクションのないリクエストは受け付けますが、その場合は UI の制限を何も適用しません（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L683-L695)）。これらのバックエンドでは、`ui` を省略しても、ProcessContainer で省略したときのような全面的な禁止にはなりません。

### 10. SDK での設定を探す

SDK にも同じ設定があります。名前が違うのは `injection` だけです。

| JSON のリクエスト | TypeScript（`@microsoft/mxc-sdk/v1`） | C#（`Microsoft.Mxc.Sdk.V1`） | Rust（`mxc_sdk::v1`） |
|---|---|---|---|
| `ui` | `ContainerRequest.ui`：[`UiPolicy`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L205-L215) | `ContainerRequest.Ui`：[`UiPolicy`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L1566-L1579) | `ContainerRequest.ui`：[`UiPolicy`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L897-L911) |
| `ui.disable` | `disable`（必須） | `Disable`（既定値は `true`） | `disable` |
| `ui.clipboard` | `clipboard` | `Clipboard` | `clipboard` |
| `ui.injection` | `allowInputInjection` | `AllowInputInjection` | `allow_input_injection` |
| `processContainer.ui` | `Containment.ProcessContainer` の `config.ui`：[`BaseProcessUiConfig`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L43-L54) | `Containment.ProcessContainer` の `Ui`：[`ProcessContainerUiPolicy`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L1095-L1111) | `ProcessContainerConfig` の `ui`：[`ProcessContainerUi`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L1039-L1054) |
| `processContainer.ui.isolation` | `isolation` | `Isolation` | `isolation` |
| `processContainer.ui.desktopSystemControl` | `desktopSystemControl` | `DesktopSystemControl` | `desktop_system_control` |
| `processContainer.ui.systemSettings` | `systemSettings` | `SystemSettings` | `system_settings` |
| `processContainer.ui.ime` | `ime` | `Ime` | `ime` |

TypeScript では、`BaseProcessUiConfig` の 4 つのフィールドはすべて必須です。この表は API リファレンスによるもので、このラボでは SDK を実行していません。

## 期待する出力

| ステップ | 実行するもの | 期待する出力 | 終了コード |
|---|---|---|---|
| 1 | `--probe` の `uiCapabilities` | 10 個のフィールドがすべて `True` | — |
| 2 | ホストで `UiProbe.exe info` | `"appContainer":false,"integrity":"Medium"` | 0 |
| 3 | `configs\no-ui.json` | `STATUS_DLL_INIT_FAILED (0xC0000142)` のヒントと `{"error":{"code":"backend_error",…}}` | -1073741502 |
| 3 | `configs\no-ui.json -- cmd.exe /c echo console only` | `console only` | 0 |
| 4 | `configs\gui.json` | `"appContainer":true,"integrity":"Low"` | 0 |
| 4 | コンテナーの中で `window` | `{"op":"window","ok":true}` | 0 |
| 4 | コンテナーの中で `clipboard-read`、`clipboard-write`、`desktop`、`sysparam` | `"error":5,"errorName":"ERROR_ACCESS_DENIED"` | 1 |
| 4 | コンテナーの中で `display` | `"detail":"DISP_CHANGE_FAILED"` | 1 |
| 4 | コンテナーの中で `ime` | `"detail":"the window has no IME input context"` | 1 |
| 5 | `container` と `atoms` で `atom-find` | `"error":2,"errorName":"ERROR_FILE_NOT_FOUND"` | 1 |
| 5 | `handles` と `desktop` で `atom-find` | ホストのアトム | 0 |
| 5 | `container` と `handles` で `window-find` | `"ownerPid":0` と `"error":1400` | 1 |
| 5 | `atoms` と `desktop` で `window-find` | `hold` の PID と `"error":5` | 1 |
| 6 | `ime.json` で `ime` | `"inputContext":true` | 0 |
| 7 | `inject 1`、コンテナーの中で `inject 2`、`inject 3` | `"sent":1` が 3 回。2 つ目のウィンドウには、タグ 1 と 3 だけが表示される | 0 |
| 8 | `relaxed.json` での各操作 | ステップ 4 と同じ拒否。2 つ目のウィンドウには、タグ 5 が表示され、タグ 4 は表示されない | 1（`info` と `inject` は 0） |
| 8 | 2 つ目のウィンドウで Enter キー | `{"op":"hold","received":1,"ok":true}` | 0 |
| 9 | `configs\flat-ui.invalid.json` | `{"error":{"code":"malformed_request",…}}` | 1 |
| 9 | `configs\wslc-ui.json` | `{"error":{"code":"policy_validation",…}}` | 1 |

## チェックポイント

- `ui` セクションなしでは拒否：`user32.dll` をインポートするプログラムは起動せず（`0xC0000142`）、`cmd.exe` のようなコンソールのコマンドは動く。
- `ui.disable: false` で許可：UiProbe が AppContainer の中で、整合性レベル Low で起動し、自分のウィンドウを作れる。
- 既定で、正しい理由で拒否：クリップボード、デスクトップ、システムパラメーターの操作は `ERROR_ACCESS_DENIED` で、表示モードのテストは `DISP_CHANGE_FAILED` で失敗し、ウィンドウには IME の入力コンテキストがない。ホストでは、同じ操作が成功する。
- 分離：アトムの制限はホストのアトムを隠し（エラー 2）、ハンドルの制限はホストのウィンドウを使えなくする（所有者の PID は 0、エラー 1400）。ハンドルの制限がなければウィンドウは見えるが、そのウィンドウへのメッセージはやはりブロックされる（エラー 5）。
- 入力の注入：コンテナーの中の `SendInput` は 1 を返すが、その入力はセッションに届かない。ホストの入力は届く。
- すべてを許可：ポリシーですべてを許可しても、それらの操作はできるようにならない。
- 拒否されるリクエスト：平らな `ui` の形（`malformed_request`）と、WSLc に対する `ui` セクション（`policy_validation`）。

### 自動で確かめる

[`verify.mjs`](verify.mjs) は、UiProbe をビルドし、ステップ 1〜9 を、操作ごとにホストでの結果を基準にしながら繰り返し、拒否の理由を含めて、それぞれの結果を確かめます。

```powershell
node verify.mjs
```

| オプション | 内容 |
|---|---|
| `--no-build` | UiProbe をビルドせず、`C:\mxc-ui\bin` にあるものを使います |
| `--keep` | スクリプトが `C:\mxc-ui` を作った場合も、最後に削除せずに残します |

スクリプトは Node.js からリクエストを送るので、起動できないプログラムがダイアログを出すことはありません。自分のプロセス ID から作った名前とタグで、専用の `hold` をバックグラウンドで動かすので、2 つ目のウィンドウは要りません。入力の注入の確認には対照があります。まずホストの入力がセッションに届くことを確かめ、コンテナーが注入した後は、ホストの次のタグが届き、コンテナーのタグは届かないことを確かめます。すべてを許可した場合の結果は、ポリシーが約束するものではないので、確認ではなく注記（`NOTE`）として出します。スクリプトは、クリップボードのテキストを置き換えます。`wxc-exec.exe` が `PATH` にない場合は、先に `MXC_EXECUTOR` にそのフルパスを設定してください。本ガイドで使った PC での出力です。

```text
This script replaces the text on your clipboard.

L200-03 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, wxc-exec 1.3.0+6ed7dd96
PASS  --probe: this host can enforce every UI restriction — all 10 uiCapabilities are true
PASS  On the host: UiProbe runs outside an AppContainer — WinSta0\Default, Medium integrity, appContainer false
PASS  Denied: with no ui section, UiProbe cannot start (0xC0000142) — exit 3221225794 (0xC0000142), {"error":{"code":"backend_error",…}} on stderr
PASS  Allowed: with no ui section, a console command runs — exit 0: console only
PASS  Allowed: with ui.disable false, UiProbe starts, in an AppContainer at Low integrity — WinSta0\Default, Low integrity, appContainer true
PASS  Allowed: create a window of its own — ok
PASS  Denied by default: read the clipboard — OpenClipboard: error 5 ERROR_ACCESS_DENIED; on the host: ok
PASS  Denied by default: write the clipboard — OpenClipboard: error 5 ERROR_ACCESS_DENIED; the clipboard still holds the host's text
PASS  Denied by default: create a desktop — CreateDesktop: error 5 ERROR_ACCESS_DENIED; on the host: ok
PASS  Denied by default: change a system parameter — SystemParametersInfo(SPI_SETMOUSEHOVERTIME): error 5 ERROR_ACCESS_DENIED; on the host: ok
PASS  Denied by default: test a display mode — ChangeDisplaySettingsEx(CDS_TEST): DISP_CHANGE_FAILED; on the host: ok
PASS  Denied by default: use the IME — ImmGetContext: the window has no IME input context; on the host: ok
PASS  Allowed: the IME with processContainer.ui.ime true — input context present
PASS  isolation "container": the global atom table is private — GlobalFindAtom: error 2 ERROR_FILE_NOT_FOUND; on the host: found
PASS  isolation "container": the host's window is hidden — owner PID 0; PostMessage: error 1400 ERROR_INVALID_WINDOW_HANDLE
PASS  isolation "handles": the global atom table is shared — found the host's atom 49379
PASS  isolation "handles": the host's window is hidden — owner PID 0; PostMessage: error 1400 ERROR_INVALID_WINDOW_HANDLE
PASS  isolation "atoms": the global atom table is private — GlobalFindAtom: error 2 ERROR_FILE_NOT_FOUND; on the host: found
PASS  isolation "atoms": the host's window is visible, but its messages are blocked — owner PID 42300; PostMessage: error 5 ERROR_ACCESS_DENIED
PASS  isolation "desktop": the global atom table is shared — found the host's atom 49379
PASS  isolation "desktop": the host's window is visible, but its messages are blocked — owner PID 42300; PostMessage: error 5 ERROR_ACCESS_DENIED
PASS  Control: input that the host injects reaches the session — SendInput returned 1; the hold window got tag 11481
PASS  Denied by default: inject input (SendInput returns 1, nothing arrives) — SendInput returned 1; the host's next tag 11483 arrived, the container's tag 11482 did not
PASS  Relaxed: with every UI setting allowed, UiProbe still runs in an AppContainer at Low integrity — appContainer true, Low integrity
NOTE  Relaxed: read the clipboard — still denied: OpenClipboard: error 5 ERROR_ACCESS_DENIED
NOTE  Relaxed: write the clipboard — still denied: OpenClipboard: error 5 ERROR_ACCESS_DENIED
NOTE  Relaxed: inject input — still dropped: SendInput returned 1, but tag 11484 did not arrive
NOTE  Relaxed: create a desktop — still denied: CreateDesktop: error 5 ERROR_ACCESS_DENIED
NOTE  Relaxed: change a system parameter — still denied: SystemParametersInfo(SPI_SETMOUSEHOVERTIME): error 5 ERROR_ACCESS_DENIED
NOTE  Relaxed: test a display mode — still denied: ChangeDisplaySettingsEx(CDS_TEST): DISP_CHANGE_FAILED
PASS  No message from the container reached the host window — received 1, from the host
PASS  Refused: the flat ui layout of UIPolicy_Schema.md (malformed_request) — exit 1, unknown field `isolation`, expected one of `disable`, `clipboard`, `injection`
PASS  Refused: a ui section on WSLc (policy_validation) — exit 1, "WSLc: the ui section is not supported…"

27 passed, 0 failed, 0 skipped, 6 noted
```

Node.js は終了コード `0xC0000142` を符号なしの 3221225794 と表示し、PowerShell は符号付きの -1073741502 と表示します。ほかのプログラムがクリップボードを使っているなどの理由で、ある操作がホスト自体で失敗した場合、スクリプトはその操作の確認を失敗とせず、飛ばします。WSLc がほかのエラーコードでリクエストを拒否した場合も、最後の確認を失敗とせず、飛ばします。

## 片付け

2 つ目のウィンドウで `hold` がまだ動いていれば、そこで Enter キーを押します。そのあと、次を実行します。

```powershell
Remove-Item -Recurse -Force C:\mxc-ui
```

クリップボードには、ラボのテキスト（`mxc-l200-03-host` か、検証スクリプトが置いたもの）が残っています。別のものをコピーして置き換えてください。ステップ 3 で設定したエラーモードは、その PowerShell のウィンドウを閉じるまで続きます。`SetErrorMode` を呼ばずにステップ 3 を実行して、エラーダイアログが残っている場合は、それを閉じてください。

## 学んだこと

- `ui` セクションがないと Win32k の禁止が有効になり、`user32.dll` をインポートするプログラムは、Node.js、Git、PowerShell のようなコンソールのプログラムも含めて、起動する前に `0xC0000142` で失敗します。インポートしない `cmd.exe` や `curl.exe` は動きます。
- エラーダイアログが有効な環境では、この失敗はダイアログとして表れ、そのあとタイムアウトになります。子プロセスはエラーモードを継承し、コンテナーの中のワークロードも継承します。
- `ui.disable: false` が解くのは、Win32k の禁止だけです。クリップボード、入力の注入、デスクトップ、システム設定、IME は、それぞれを許可するまで拒否されたままで、プログラムは AppContainer の中で、整合性レベル Low で動きます。
- `isolation` は、2 つの制限の組み合わせです。1 つは専用のアトムテーブル、もう 1 つは、ほかのプログラムのウィンドウのハンドルを使えなくする制限です。どちらもなくても、整合性レベル Low のプログラムは、ホストで動くプログラムのウィンドウにメッセージをポストできませんでした。
- ブロックされた入力の注入は、黙って消えます。`SendInput` は成功を報告します。
- UI のポリシーで操作を許可しても、MXC がその制限を設定しなくなるだけです。Windows は、なお拒否することがあります。
- ProcessContainer だけのフィールドは、`ui` ではなく `processContainer.ui` に書きます。WSLc と IsolationSession は `ui` セクションを拒否します。

## 次のラボ

- [L200-04](../L200-04-ways-to-run/README.ja.md)：ワークロードの実行方法。run、spawn、PTY、統合した出力、継承した stdio、タイムアウト。
- [L200-05](../L200-05-pre-run-checks/README.ja.md)：ステップ 1 のプローブを含む、実行する前にできる確認。
- [L300-01](../L300-01-learning-mode/README.ja.md)：Learning Mode で、ワークロードに必要な最小限の権限を見つける。

## 検証の記録

| 項目 | 内容 |
|---|---|
| 日付 | 2026-12-23 |
| OS | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64、表示言語は英語 |
| MXC | v1.3.0。リリースの zip の `wxc-exec.exe` 1.3.0+6ed7dd96 |
| UiProbe | .NET SDK 9.0.321 で .NET 8 向けにビルドし、.NET 8.0.34 で実行した |
| シェル | すべてのステップを PowerShell 7.6.11 で実行した。ステップ 1 と 3 は Windows PowerShell 5.1 でも実行し、同じ出力になった |
| 検証スクリプト | Node.js 24.24.0 で 27 件成功、注記 6 件。PC のマウスとキーボードを人が使っている間に実行した。Node.js 22.24.0 でも同じ結果になった |
| ポリシーを変えた確認 | 検証スクリプトを使い、7 つの変更がどれも検出されることを確かめた。`gui.json` を `disable: true` に（11 件の確認が失敗）、`ime.json` を `ime: false` に（1 件）、`isolation-handles.json` と `isolation-atoms.json` の値を入れ替え（4 件）、`isolation-desktop.json` を `container` に（2 件）、`no-ui.json` に `disable: false` を追加（1 件）、`flat-ui.invalid.json` から `isolation` を削除（1 件）、コンテナーで行う入力の注入をホストで実行するようにスクリプトを変更（1 件） |
| エラーモード | PowerShell 7.6.11、`wxc-exec.exe`、コンテナーの中のワークロード（`cmd.exe`）で、`NtQueryInformationProcess` を使って読んだ（`ProcessDefaultHardErrorMode`。NT の生の値で、ビット 0 の意味が `SEM_FAILCRITICALERRORS` と逆）。`SetErrorMode` なしでは 3 つとも 0x1、ありでは 3 つとも 0x8002。同じ PowerShell の `GetErrorMode` は 0x0 と 0x8003 だった。Windows PowerShell 5.1 では、呼び出しなしで 3 つとも 0x8000、`GetErrorMode` は 0x8001。5.1 は、親のモードが 0x0、0x2、0x8000、0x8003 のどれでも、`GetErrorMode` が 0x8001 か 0x1 の状態で起動した。呼び出しありの場合、ステップ 3 で Application Popup のイベントは記録されなかった |
| インポート | `cmd.exe`、`curl.exe`、`where.exe`、`powershell.exe`、`pwsh.exe` 7.6.11、`git.exe` 2.56.1、`node.exe` 24.24.0、`UiProbe.exe` のインポートテーブルを、ファイルから読んだ |
| 場所 | 本ガイドで使った PC。CI では実行していない |
| 検証していないこと | エラーダイアログの OK を押した場合、Windows PowerShell 5.1 で `SetErrorMode` を呼ばずに実行するステップ 3、Windows Terminal やスタートメニューから開いた PowerShell のウィンドウのエラーモード、SDK でリクエストを送る C# と Rust のプログラムのエラーモード、Win32k の禁止のもとで初期化に失敗する DLL、`relaxed.json` で許可した操作を環境のどの部分が拒否しているか、注入した入力を破棄しているのがジョブの制限か UIPI か（フォアグラウンドのウィンドウの整合性レベルは記録していない）、ARM64 の Windows、ほかのビルドの Windows 11、ほかの表示言語、SSH やリモートデスクトップのセッション、WSL のない PC での WSLc の拒否、SDK |
