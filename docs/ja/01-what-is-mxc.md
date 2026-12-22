# MXC とは

[English](../en/01-what-is-mxc.md) | 日本語

> **レベル：** L100、予備知識は不要 · **読む時間：** 約 15 分 · **対象：** MXC v1.3.0（2026-12-19 リリース）

このページでは、Microsoft eXecution Container（MXC）とは何か、どんな問題を解決し、何をしないのかを説明します。コンテナーや Windows のセキュリティについて知らなくても読めます。

## 課題：自分が書いていないコードが、自分の権限で動く

アプリ、AI エージェント、開発ツールは、自分では書いておらず、完全には制御できないコードを実行することがよくあります。モデルが生成したコマンド、サードパーティのツールやプラグイン、ユーザーが用意したスクリプトなどです。封じ込めがなければ、そうしたコードは、ファイル、資格情報、ネットワークのサービスなどのリソースへの広いアクセスを引き継ぐことがあります（[Microsoft Learn：MXC の概要](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/)）。

リポジトリで `npm test` を実行するコーディングエージェントを考えてみましょう。ふつうのプロセスとして実行すると、テストのコマンドはあなたのユーザーアカウントで動きます。SSH の鍵やクラウドの資格情報を含め、あなたが読めるファイルはすべて読め、リポジトリの外のファイルも変更でき、インターネット上のどのホストにも接続できます。たいていは何も起きません。しかし、モデルが依頼を読み違えることもあれば、ツールや依存パッケージが予想外のことをすることもあります。MXC を使うと、エージェントは、コマンドを変えずに、そのコマンドがアクセスできる範囲を絞れます。

<!-- figure:F01 -->
![図 F01：MXC なら、コマンドを変えずに、届く範囲を絞れる](../../assets/figures/ja/what-mxc-changes.svg)

<details>
<summary>図 F01 の説明</summary>

例として、コーディングエージェントが npm test を実行する場合を、ふつうのプロセスと、MXC のプロセスのバックエンドで比べ、MXC ならコマンドを変えずに、コマンドが届く範囲を絞れることを示す図。上の 4 枚のカードが変わること（ワークロードが届く範囲）で、それぞれ上にふつうのプロセス、下矢印の後に MXC で実行した場合を書いた。ファイルの読み取りは、読めるすべてのファイル（SSH の鍵やクラウドの資格情報も）から、許可したホスト側のパスと、バックエンドが既定で許可するファイルになる。ファイルの書き込みは、リポジトリの外も含めて書き込める場所ならどこでもから、読み書きを許可したパスになる。一時領域はバックエンド次第で、2026-12-21 の確認では、既定の環境の ProcessContainer と、Bubblewrap で、実行ごとの一時フォルダーに書けた。ネットワークは、インターネットのどのホストにも接続できる状態から、ポリシーで許可しない限り拒否になる。UI は、デスクトップのウィンドウ、クリップボード、合成した入力に届く状態から、ui の指定がなければすべて禁止になる（ProcessContainer と Seatbelt の場合）。中ほどの区切りの文は、拒否されたファイル操作が OS のエラー（Windows では Access is denied など）で失敗することを示す。下の強調した帯は変わらないことで、コマンドは同じ npm test、リポジトリはコピーせずにそのまま使い、出力と終了コードはホストに返り、ポリシーを決めるのはホストのアプリである。

</details>
<!-- /figure:F01 -->

## MXC をひとことで言うと

MXC のリポジトリでは、MXC を「信頼できないコード（モデルの出力、プラグイン、ツール）を Windows、Linux、macOS で実行するための、**サンドボックス化されたコード実行システム**」と説明しています（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L3-L6)）。Microsoft Learn では、「定められたリソースの権限でワークロードを実行するための、オープンソースでポリシー駆動の実行技術」と呼んでいます（[MXC の概要](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/)）。

実際には、次のように動きます。

1. **ホスト**であるあなたのアプリが、ひとまとまりの作業である**ワークロード**が何にアクセスしてよいかを決めます。たとえば、このフォルダーは読める、あのフォルダーには書ける、ネットワークは使えない、といった内容です。この記述が**ポリシー**です。
2. ホストは、ワークロードとポリシーを MXC に渡します。渡し方は、TypeScript、C#（.NET）、Rust の SDK か、`wxc-exec.exe` のような実行ツールです。
3. MXC はリクエストを検証し、ポリシーを強制する OS の仕組みである**バックエンド**を選び、できあがったコンテナーの中でワークロードを起動します（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L39-L46)）。
4. ホストは出力と終了状態を受け取り、それをどう扱うかを決めます。

```mermaid
flowchart LR
    Host["ホストアプリ<br/>（信頼できる側）"] -- "ワークロード + ポリシー" --> MXC["MXC<br/>検証し、バックエンドを選ぶ"]
    MXC --> Backend["バックエンド<br/>（OS の仕組み）"]
    Backend --> Workload["ワークロード<br/>（封じ込められる側）"]
    Workload -. "出力、終了コード" .-> Host
```

主導権はホストにあります。Microsoft Learn には、ホストアプリは「ポリシーの決定に引き続き責任を負う」こと、コーディングエージェントは「信頼できるロジックか人の承認なしに、自分の権限を選んだり広げたりしてはならない」ことが書かれています（[MXC のアーキテクチャ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)）。

## 既定で拒否

MXC のサンドボックスは、既定で拒否します。ポリシーで許可していないファイル、レジストリキー、その他のリソースにワークロードが触れると、アクセスはブロックされ、OS はいつもの「Access is denied」（アクセスが拒否されました）のエラーを返します（[learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L5-L7)）。ただし、プロセスの起動に必要な OS のリソースはバックエンドが用意するので、既定で拒否といっても、システムの環境がない状態でプロセスが動くわけではありません（[MXC のポリシーを作成して検証する](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy)）。

ネットワークと UI にも、同じ考え方が当てはまります。

- ネットワークのポリシーを省略すると、外向きの通信、内向きの通信、ホストのループバックがすべて拒否されます（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L156-L160)）。
- UI のポリシーを強制するバックエンドでは、UI のポリシーを省略すると、すべてが禁止されます。ウィンドウも、クリップボードも、合成した入力も使えません（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L670-L675)）。

そのため、ポリシーは例外の短いリストになります。何かを許可し忘れると、ワークロードは黙ってアクセスを得るのではなく、アクセスのエラーで失敗します。ワークロードに何が必要かを調べるために、MXC は Windows の ProcessContainer と macOS の Seatbelt で Learning Mode を提供しています（[learning-mode.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L16-L20)）。

## ポリシーで制御できること

| 範囲 | 許可できるもの | 例 |
|---|---|---|
| ファイル | 読み取り専用、読み書き可能、拒否するパス | `C:\mxc-lab\input` の読み取りと `C:\mxc-lab\output` への書き込みだけを許可する |
| ネットワーク | IP の範囲（CIDR）、プロトコル、ポートによる許可と拒否のルールを付けた外向きの通信、内向きの通信、ホストのループバック、またはアプリが動かす HTTP(S) プロキシ | すべて拒否する。または、1 つのアドレス範囲への TCP の 443 番ポートだけを許可する |
| UI | ウィンドウとグラフィックス、クリップボード、合成したキーボードとマウスの入力 | ウィンドウ、クリップボード、入力の注入をどれも使わせない |
| プロセス | コマンドライン、作業ディレクトリ、環境変数、タイムアウト | `node build.js` を実行し、30 秒で止める |

出典：[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L543-L551) のファイルシステム、ネットワーク、UI の節と、[1.0.0 の封じ込めのポリシー](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md)。

すべてのバックエンドが、すべての範囲を強制するわけではありません。UI のポリシーを強制するのは Windows の ProcessContainer と macOS の Seatbelt で、ほかのバックエンドは UI の制限を実装していません（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L683-L691)）。IsolationSession は、ファイルシステムと UI のポリシーを拒否し、ネットワークの制限なしを求めます（[MXC のアーキテクチャ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)）。必要なことを強制できるバックエンドの選び方は、[封じ込め方式の選び方](03-choosing-containment.md)で説明します。

## MXC での「コンテナー」の意味

MXC でのコンテナーは、コマンドやプログラムが動く、隔離された環境のことです。プロセスのサンドボックス、Linux のコンテナー、別のユーザーセッション、仮想マシンのいずれかです（[glossary.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/glossary.md?plain=1#L9)）。仮想マシンやコンテナーイメージである必要はありません（[MXC の概要](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/)）。

OS ごとに、既定のバックエンドと、ほかに選べるバックエンドがあります（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L53-L59)）。

| ホスト | 既定のバックエンド | ほかのバックエンド |
|---|---|---|
| Windows 11（x64、ARM64） | ProcessContainer：プロセスの分離 | IsolationSession：別の Windows ユーザーとセッション<br>WSLc：WSL を使う Linux のコンテナー<br>Windows Sandbox\*、MicroVM\*（x64 のみ）、Hyperlight\* |
| Linux（x64、ARM64） | Bubblewrap：特権を使わないプロセスのサンドボックス | LXC：Linux のコンテナー<br>Hyperlight\* |
| macOS（ARM64、x64） | Seatbelt：macOS のサンドボックス | なし |

\* 実験的。実験的なバックエンドには、明示的なオプトインと開発用の契約が必要です。README で Hyperlight が実験的と示されているのは Windows だけですが、MXC のバックエンドのレジストリは、Hyperlight のバックエンドをすべてのプラットフォームで実験的に分類しています（[backend_registry.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/backend_registry.rs#L63-L67)）。

Windows の ProcessContainer は、ネイティブの PSEC API（`CreateProcessSecurityEnvironment`）を使って、ワークロードを BaseContainer の中で動かします（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L283-L286)、[filesystem.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L5)）。Linux の Bubblewrap は、ユーザー名前空間を使った特権の要らないサンドボックスです。macOS の Seatbelt には、macOS 15 以降が必要です（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L727-L728)）。

## 最初の例

次のリクエストは、Windows の ProcessContainer でコマンドを実行します。1 つのフォルダーに読み取り専用のアクセスを、もう 1 つのフォルダーに書き込みのアクセスを許可し、外向きのネットワーク通信をすべて拒否します。

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "cmd.exe /c type C:\\mxc-lab\\input\\hello.txt",
    "cwd": "C:\\mxc-lab\\output",
    "timeout": 30000
  },
  "filesystem": {
    "readonlyPaths": ["C:\\mxc-lab\\input"],
    "readwritePaths": ["C:\\mxc-lab\\output"]
  },
  "network": {
    "egress": { "default": "deny" }
  }
}
```

これを `policy.json` として保存し、MXC のリリースに含まれる実行ツール `wxc-exec.exe` で実行します。`--` の後ろに書いたコマンドは `process.commandLine` を置き換えるので、同じポリシーでいくつものコマンドを試せます。

```powershell
wxc-exec.exe policy.json
wxc-exec.exe policy.json -- cmd.exe /c "echo done> C:\mxc-lab\output\result.txt"
wxc-exec.exe policy.json -- cmd.exe /c "echo changed> C:\mxc-lab\input\hello.txt"
wxc-exec.exe policy.json -- cmd.exe /c type C:\mxc-lab\secret.txt
wxc-exec.exe policy.json -- curl.exe -sS -m 8 https://example.com -o NUL
```

2026-12-21 に、Windows 11 26H2（ビルド 26300.10191）と MXC v1.3.0 で実行した結果です。出力は、表示言語が英語の Windows のものです。

| コマンド | ポリシーの指定 | 出力 | 終了コード |
|---|---|---|---|
| `input\hello.txt` を読む | 読み取り専用で許可 | `hello from the input folder` | 0 |
| `output\result.txt` に書く | 読み書きを許可 | （なし。ファイルが書き込まれる） | 0 |
| `input\hello.txt` に書く | 読み取り専用なので、書き込みは拒否 | `Access is denied.` | 1 |
| `C:\mxc-lab\secret.txt` を読む | 許可していないので拒否 | `Access is denied.` | 1 |
| Web ページをダウンロードする | 外向きの通信を拒否 | `curl: (6) Could not resolve host: example.com` | 6 |

ラボ [L100-01](../../workshops/L100-01-run-with-wxc-exec/README.ja.md) では、この手順を詳しくたどります。

## MXC を使っているもの

- **GitHub Copilot：** GitHub Copilot CLI、GitHub Copilot app、Agent Host を使う VS Code のセッションのローカルサンドボックスは、MXC で実現されています（[GitHub Changelog、2026-10-07](https://blog.github.com/changelog/2026-10-07-local-sandboxing-for-github-copilot-now-generally-available/)）。Windows では BaseContainer、macOS では Seatbelt、Linux では Bubblewrap を使います（[Windows Command Line ブログ、2026-10-07](https://commandline.microsoft.com/local-models-sandboxed-tools-github-windows/)）。
- **アプリやエージェントの開発者：** npm、NuGet、crates.io から、SDK を自分のアプリに追加します（[MXC の概要](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/)）。
- **IT 管理者：** Microsoft は、管理されたエージェントを組織に展開するためのガイダンスを公開しています。また、Windows 365 のクラウド PC は MXC のプロセスの分離に対応しています（[Enterprise Deployment of Governed Agents on Windows](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)、[Windows 365 support for MXC](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs)）。Intune で MXC のポリシーを構成する機能は、2026-12-02 の時点でプライベートプレビューです（[MXC の概要](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/)）。

## MXC がしないこと

- **出力を信頼できるものにはしません。** 封じ込めは、ワークロードにできることを制限します。生成された指示や出力、許可した操作が信頼できるものになるわけではないので、アプリが結果に基づいて動く前に、結果を検証してください（[MXC の概要](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/)）。
- **ホストは封じ込めません。** ホストが MXC の外で実行するコードは、封じ込められません（[MXC のアーキテクチャ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)）。
- **許可した操作を取り消しません。** サンドボックスを片付けても、許可したホストのフォルダーへの書き込みや、許可したネットワークのサービスを通じて行われた操作は元に戻りません（[MXC のアーキテクチャ](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture)）。
- **どのバックエンドでも同じ強さになるわけではありません。** バックエンドごとに、セキュリティの性質が違います。起動に成功したことは、MXC が構成を受け付けたことを示すだけです。許可した操作と拒否した操作の両方をテストしてください（[プラットフォームの対応](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support)）。
- **ほかの対策の代わりにはなりません。** エージェントの ID、デバイスの管理、データの保護は、それぞれ別の層です。MXC の封じ込めは、その層の 1 つです（[エージェントのガバナンス](https://learn.microsoft.com/en-us/windows/security/application-security/agent-governance)）。
- **コンテナーの状態は管理しません。** ライフサイクルの操作では、サンドボックスを持つのはバックエンドで、その ID を保持するのは呼び出し側です。MXC は呼び出しをまたいで状態を持たず、サンドボックスのオーケストレーターではありません（[container-lifecycle.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L1-L66)）。

## 現在の状況

- MXC は、MIT ライセンスのオープンソースです（[LICENSE.md](https://github.com/microsoft/mxc/blob/v1.3.0/LICENSE.md)）。
- 2026-10-07 にリリースされたバージョン 1.0.0 は、SDK の最初の安定版です。V1 の API が、1.x のリリースの間、互換性が保たれる範囲になりました（[v1.0.0 のリリース](https://github.com/microsoft/mxc/releases/tag/v1.0.0)）。安定版のリクエストのスキーマ `1.0.0` を含む、最初のリリースでもあります（[v1.0.0 の schemas/stable](https://github.com/microsoft/mxc/tree/v1.0.0/schemas/stable)）。
- このガイドは、2026-12-19 にリリースされた v1.3.0 に基づいています（[v1.3.0 のリリース](https://github.com/microsoft/mxc/releases/tag/v1.3.0)）。

## このページの用語

| 用語 | 意味 |
|---|---|
| ホスト | 信頼できる自分のアプリやエージェントのランタイム。ポリシーを選び、ワークロードを起動し、結果を扱います。 |
| ワークロード | コンテナーの中で動くコマンドやプログラム。 |
| ポリシー | ワークロードが何にアクセスしてよいかのルール。 |
| バックエンド | 封じ込めの技術を MXC で実装したもの。Linux の Bubblewrap など。 |
| 実行ツール | `wxc-exec.exe` のように、SDK を使わずに MXC のリクエスト JSON のファイルを実行するコマンドラインのプログラム。 |

ほかの用語と英語との対応は、[用語の対応表](reference/terminology.md)を見てください。

## 次のステップ

- [基本概念](02-core-concepts.md)：MXC を構成する要素を、さらに詳しく
- [封じ込め方式の選び方](03-choosing-containment.md)：ワークロードに合うバックエンド
- [MXC の環境の準備](05-setup.md)：SDK か実行ツールをインストールし、ホストを確認する
