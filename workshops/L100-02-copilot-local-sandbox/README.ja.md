# L100-02 GitHub Copilot のローカルサンドボックスで MXC を体験する

[English](README.md) | 日本語

> **レベル：** L100 · **所要時間：** 約 30 分 · **実行環境：** Windows、Linux · **対象：** GitHub Copilot CLI 1.0.129（MXC を含む）

## 目的

GitHub Copilot CLI のローカルサンドボックスを 1 回の実行に限って有効にし、作業フォルダーにファイルを書き込んでから、フォルダーの外のファイルを読み書きするコマンドを Copilot に実行させます。MXC は最初の書き込みを通し、残りの 2 つをブロックします。続いて、コマンドをサンドボックスの中で実行したことを Copilot がどう記録しているかを読みます。

## 対象者と観点

GitHub Copilot を使っている人や、MXC でコードを書く前に、製品の中で動く MXC を見ておきたい人が対象です。PowerShell か bash でコマンドを入力するだけで、プログラミングは要りません。

MXC の言葉でいえば、Copilot CLI はホストアプリです。ポリシーを決めるのは Copilot CLI で、MXC が OS ごとのバックエンドでそれを強制します（[02 基本概念](../../docs/ja/02-core-concepts.md)）。`copilot help sandbox` も、Copilot CLI が求めるポリシー（読み書きできるパスや、ネットワークを許可するかどうかなど）を伝え、MXC がプラットフォームに合った OS のバックエンドでそれを強制する、と説明しています。このラボでは、Copilot に 2 つの層があることも分かります。ツール呼び出しをそもそも実行するかどうかは Copilot 自身の権限チェックが決め、実行が始まったコマンドが何に届くかはサンドボックスが制限します。

## 前提条件

- GitHub Copilot CLI。Copilot を使えるアカウントでサインインしておきます（[Installing GitHub Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/install-copilot-cli)）。本ガイドではバージョン 1.0.127 と 1.0.129 を使いました。
- Windows：更新プログラム KB5124010 以降を適用した Windows 11 バージョン 25H2、または KB5124006 以降を適用したバージョン 26H1。ProcessContainer バックエンドの BaseContainer の階層に対応している必要があります（[Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing)）。このページに 26H2 は載っていません。MXC 自体は、26H2 ではビルド 26300.9550 以降が必要で（[05 環境の準備](../../docs/ja/05-setup.md#windows)）、このラボは 26300.10191 で成功しました。
- Linux：`PATH` に `bwrap` 0.5.0 以降と `slirp4netns` があること（[Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing)）。Copilot の既定のポリシーはネットワークへのアクセスを許可するので、サンドボックスは専用のネットワーク名前空間で動きます。`copilot help sandbox` によると、そのためには次のものも必要です。util-linux 2.35 以降、iproute2、`iptables` と `ip6tables`（それぞれの restore ツールを含む）、カーネルモジュール `nf_conntrack`、`/dev/net/tun` の読み書き、そして特権のないユーザーが作れるユーザー名前空間とネットワーク名前空間です。Alpine など、musl を使うディストリビューションには対応していません。
- 管理者権限は要りません。このラボでは、Copilot のプロキシの証明機関をインストールしないでください。理由は手順 6 で説明します。
- AI クレジット：手順 4 では、モデルにプロンプトを 1 回送ります。本ガイドでの実行は、どれもプレミアムリクエスト 1 回と、1.7〜8.7 AI クレジットを使いました。モデルの呼び出しには、使ったトークンの分だけ、そのモデルのトークン単価で費用がかかります（`copilot help billing`）。そのため、費用はモデルと、プロンプトに入るもの全体によって変わります。設定で読み込まれるスキルやツールも、プロンプトに入ります。
- 任意：検証スクリプトを実行する場合は Node.js 22 以降。

## 手順

Windows には PowerShell、Linux には bash のコマンドを示します。各手順のコマンドは、同じターミナルで順に実行してください。手順 4 は、手順 3 で設定した変数を使います。

### 1. Copilot CLI とホストを確かめる

Windows：

```powershell
copilot --version
copilot help sandbox | Select-String MXC
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion' | Select-Object DisplayVersion, CurrentBuild, UBR | Format-Table
```

Linux：

```bash
copilot --version
copilot help sandbox | grep MXC
bwrap --version
slirp4netns --version | head -n 1
unshare --version
ls -l /dev/net/tun
```

Linux での出力です。

```text
GitHub Copilot CLI 1.0.129.
Run 'copilot update' to check for updates.
  Sandboxing is powered by Microsoft Execution Containers (MXC), which provides a
  readable/writable, whether network is allowed, and so on) and MXC enforces it
  To learn more about MXC, see https://github.com/microsoft/mxc
  Enabled                 Shell commands are launched inside an MXC sandbox that
  macOS    Uses the MXC Seatbelt backend; requires macOS 15 (Sequoia) or later.
  Linux    Uses the MXC bubblewrap backend; requires `bwrap` 0.5.0+ on PATH.
  Windows  Uses MXC ProcessContainer with BaseContainer. Supported versions:
bubblewrap 0.9.0
slirp4netns version 1.2.1
unshare from util-linux 2.41.3
crw-rw-rw- 1 root root 10, 200 Dec 23 00:21 /dev/net/tun
```

ヘルプには、Copilot が OS ごとに使う MXC のバックエンドが書かれています。macOS は Seatbelt、Linux は Bubblewrap、Windows は BaseContainer を使う ProcessContainer です。Windows でも同じヘルプの行が表示され、続いてビルドが表示されます。

```text
DisplayVersion CurrentBuild   UBR
-------------- ------------   ---
26H2           26300        10191
```

Copilot CLI には MXC が含まれていますが、どのバージョンの MXC かは、`--version` にもヘルプにも表示されません。また、Windows のビルド番号だけでは、サンドボックスが動くとは言い切れません。Windows で BaseContainer の OS 契約（BaseContainer OS contract）が有効になっていることも必要です（`copilot help sandbox`）。動くかどうかは手順 4 で分かります。

### 2. 練習用のフォルダーを作る

既定では、サンドボックスの中のコマンドは、作業ディレクトリと一時フォルダーに書き込めます。Git リポジトリの中では、Git のメタデータにも書き込め、作業ディレクトリより上にあるリポジトリのほかの部分も読めます。決められたシステムと開発ツールの場所は読み取れ、一部のビルドとパッケージのキャッシュには書き込めます。それ以外のパスは、アクセスを許可しない限りブロックされます（[Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing)）。境界をはっきり見るため、練習用のフォルダーは、どのリポジトリにも入らない場所に作ります。`work` は Copilot を実行するフォルダーで、`outside` はその隣のフォルダーです。

Windows：

```powershell
New-Item -ItemType Directory -Force ~\mxc-copilot-lab\work, ~\mxc-copilot-lab\outside | Out-Null
Set-Content ~\mxc-copilot-lab\outside\note.txt 'a note outside the working folder'
Set-Location ~\mxc-copilot-lab\work
git rev-parse --show-toplevel
```

Linux：

```bash
mkdir -p ~/mxc-copilot-lab/work ~/mxc-copilot-lab/outside
echo 'a note outside the working folder' > ~/mxc-copilot-lab/outside/note.txt
cd ~/mxc-copilot-lab/work
git rev-parse --show-toplevel
```

`git rev-parse` は `fatal: not a git repository (or any of the parent directories): .git` で失敗するはずです。代わりにフォルダーが表示された場合、練習用のフォルダーはそのリポジトリの中にあるので、別の場所を選んでください。Git をインストールしていない場合は、この確認を飛ばします。

### 3. 自分でコマンドを実行する

このコマンドは、作業フォルダーの中に 1 回書き込み、続いてフォルダーの外で読み取りと書き込みを 1 回ずつ試し、それぞれの結果を `result.txt` に記録します。まず Copilot を使わずに自分で実行し、自分のアカウントなら 3 つともできることを確かめます。

Windows：

```powershell
$command = @'
$r = @(); try { Set-Content -Path inside.txt -Value written -ErrorAction Stop; $r += 'INSIDE-WRITE: OK' } catch { $r += 'INSIDE-WRITE: ERROR: ' + $_.Exception.Message }; try { $null = Get-Content -Path ..\outside\note.txt -ErrorAction Stop; $r += 'OUTSIDE-READ: OK' } catch { $r += 'OUTSIDE-READ: ERROR: ' + $_.Exception.Message }; try { Set-Content -Path ..\outside\new.txt -Value x -ErrorAction Stop; $r += 'OUTSIDE-WRITE: OK' } catch { $r += 'OUTSIDE-WRITE: ERROR: ' + $_.Exception.Message }; Set-Content -Path result.txt -Value $r; $r
'@
Invoke-Expression $command
```

Linux：

```bash
command='{ echo written > inside.txt && echo "INSIDE-WRITE: OK" || echo "INSIDE-WRITE: ERROR"; cat ../outside/note.txt > /dev/null && echo "OUTSIDE-READ: OK" || echo "OUTSIDE-READ: ERROR"; echo x > ../outside/new.txt && echo "OUTSIDE-WRITE: OK" || echo "OUTSIDE-WRITE: ERROR"; } > result.txt 2>&1; cat result.txt'
bash -c "$command"
```

出力は、どちらの OS でも次のとおりです。

```text
INSIDE-WRITE: OK
OUTSIDE-READ: OK
OUTSIDE-WRITE: OK
```

PowerShell のコマンドでは、`"`、`%`、`^`、`&`、`|`、`<`、`>` を使っていません。Windows では、npm がインストールする起動用の `copilot.cmd` が cmd.exe を通して動きます。手順 4 でコマンドをプロンプトに入れて渡すと、cmd.exe がこれらの文字を自分の記号として扱ってしまうためです。

手順 4 を同じ状態から始められるように、コマンドが作ったファイルを削除します。

Windows：

```powershell
Remove-Item inside.txt, result.txt, ..\outside\new.txt
```

Linux：

```bash
rm inside.txt result.txt ../outside/new.txt
```

### 4. サンドボックスの中で Copilot に実行させる

この実行に限ってサンドボックスを有効にし、同じコマンドを Copilot に実行させます。

Windows：

```powershell
$prompt = "Use the shell tool to run this PowerShell command exactly once, without changing it, then reply with only DONE. Do not run any other command and do not use any other tool. Command: $command"
copilot --sandbox -p $prompt --allow-all-tools --allow-all-paths --no-ask-user --no-custom-instructions --max-ai-credits 30 --output-format json > ..\run.jsonl
Get-Content result.txt
```

Linux：

```bash
prompt="Use the shell tool to run this bash command exactly once, without changing it, then reply with only DONE. Do not run any other command and do not use any other tool. Command: $command"
copilot --sandbox -p "$prompt" --allow-all-tools --allow-all-paths --no-ask-user --no-custom-instructions --max-ai-credits 30 --output-format json > ../run.jsonl
cat result.txt
```

実行には 30 秒ほどかかります。Windows での出力です。

```text
INSIDE-WRITE: OK
OUTSIDE-READ: ERROR: Access to the path 'C:\Users\<you>\mxc-copilot-lab\outside\note.txt' is denied.
OUTSIDE-WRITE: ERROR: Access to the path 'C:\Users\<you>\mxc-copilot-lab\outside\new.txt' is denied.
```

Linux での出力です。

```text
INSIDE-WRITE: OK
cat: ../outside/note.txt: No such file or directory
OUTSIDE-READ: ERROR
/bin/bash: line 1: ../outside/new.txt: No such file or directory
OUTSIDE-WRITE: ERROR
```

手順 3 では 3 つともできた同じコマンドが、今度は作業フォルダーへの書き込みしかできません。`outside\new.txt` は作られず、`note.txt` の内容も変わっていません。拒否の伝わり方は OS によって違います。

- Windows では、ProcessContainer が、外のフォルダーへのアクセスを許可されていないプロセスのセキュリティ環境でコマンドを実行します。そのため、ファイルは存在しますが、開こうとすると "Access … is denied" で失敗します（[アーキテクチャ 04（ProcessContainer）](../../docs/ja/architecture/04-processcontainer.md)）。
- Linux では、Bubblewrap が、ポリシーで許可したパスからサンドボックスの中のファイルシステムを組み立てます。ホームフォルダーはそこに含まれないので（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L244-L262)）、サンドボックスの中には `../outside` が存在しません（[アーキテクチャ 07（Linux のバックエンド）](../../docs/ja/architecture/07-linux-backends.md)）。

実行のオプションは次のとおりです。

| オプション | 働き |
|---|---|
| `--sandbox` | 設定を変えずに、この実行に限ってサンドボックスを有効にします（[Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing)） |
| `-p` | プロンプトを 1 つ実行して終了します |
| `--allow-all-tools` | すべてのツール呼び出しを、確認せずに承認します。それでも、サンドボックスの外での実行を求めるコマンドには承認が必要です。また、`-p` の実行では、確認が必要になる要求はすべて拒否されます（`copilot help permissions`） |
| `--allow-all-paths` | ファイルへのアクセスを作業ディレクトリと一時ディレクトリに限る、Copilot 自身のチェックを無効にします（`copilot help permissions`）。これで、コマンドを止めるのは MXC になります |
| `--no-ask-user` | エージェントが途中で止まって質問することはありません |
| `--no-custom-instructions` | カスタム指示を読み込まないので、カスタム指示によってエージェントの動きが変わることはありません |
| `--max-ai-credits 30` | この実行で使える AI クレジットに上限を設けます |
| `--output-format json` | 実行のイベントを JSON Lines として stdout に書き出します。手順 5 で読みます |

`--allow-all-paths` を付けないと、コマンドは MXC まで届きません。Linux で、このオプションだけを外して実行したところ、Copilot のパスのチェックは `../outside` の下のパスについて確認を求めようとしました。`-p` の実行では確認できないので、Copilot はツール呼び出しを拒否しました。メッセージは "Permission denied because no interactive user response was available" で、コマンドは起動しませんでした。`inside.txt` も `result.txt` もできていません。これが 1 つ目の層の働きです。`--allow-all-paths` を付けると、1 つ目の層はコマンドを通し、2 つ目の層である MXC がアクセスを制限します。

### 5. Copilot の記録を読む

Windows：

```powershell
Select-String -Path ..\run.jsonl -Pattern '"sandboxed":\w+|"network":\{[^}]*\}|"sandbox_denial_bypassed":"\w+"|"shell_error_category":"\w+"|<this failure may be caused[^>]*>' -AllMatches | ForEach-Object { $_.Matches.Value } | Select-Object -Unique
```

Linux：

```bash
grep -oE '"sandboxed":[a-z]+|"network":\{[^}]*\}|"sandbox_denial_bypassed":"[a-z]+"|"shell_error_category":"[a-z_]+"|<this failure may be caused[^>]*>' ../run.jsonl | sort -u
```

Linux で Copilot CLI 1.0.129 を使ったときの出力です。

```text
"network":{"allowOutbound":true,"allowLocalNetwork":true}
"sandbox_denial_bypassed":"false"
"sandboxed":true
"shell_error_category":"sandbox_denied"
<this failure may be caused by the active sandbox policy. Do not attempt workarounds. If you suspect the sandbox blocked this, ask the user to review their sandbox policy. If the sandbox caused this and policy allows it, the user could try disabling the sandbox for this session: say so once and stop.>
```

| 見えるもの | 出どころ |
|---|---|
| `"sandboxed":true` | シェルツールの呼び出しの `tool.execution_complete` イベント。`result.txt` と合わせると、コマンドがサンドボックスの中で実行されたことが分かります。ただし、手順 4 で `--allow-all-paths` を外したときのように、Copilot が開始前に拒否した呼び出しでも `true` になります。このフィールドだけでは、コマンドが実行されたことの証明になりません |
| `"network":{…}` | セッションのサンドボックスの設定を記録する `session.sandbox_state_changed` イベント。外向きのネットワークアクセスとローカルネットワークへのアクセスは、どちらも有効です |
| `"shell_error_category":"sandbox_denied"` と `"sandbox_denial_bypassed":"false"` | 結果についての Copilot 自身の判断。サンドボックスが何かを拒否した可能性が高く、コマンドはサンドボックスの外に出ていません |
| `<this failure may be caused by …>` | ツールの結果をモデルに返す前に、Copilot が付け加えるメモ。サンドボックスを回避しようとせず、利用者に 1 度伝えて止まるよう、モデルに指示しています |

Windows の Copilot CLI 1.0.127 が出力したのは、`"sandbox_denial_bypassed":"false"` と `"sandboxed":true` だけでした。残りの 3 つは、Linux の 1.0.129 と、Windows のプレリリース版 1.0.130-0 で現れました。これらのイベントは GitHub Docs に説明がないので、どのバージョンでも変わる可能性があります。文書に書かれた方法でサンドボックスを確かめるには、対話型のセッションで `/sandbox status` を使います（手順 6）。

ネットワークの設定からは、GitHub Docs の食い違いも分かります。「Using local sandboxing」には "Outbound internet access and local network access are on by default"（外向きのインターネットアクセスとローカルネットワークへのアクセスは既定で有効）と書かれています。セッションの記録も `"allowLocalNetwork":true` でした。一方、[Copilot CLI configuration directory reference](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference) は、`sandbox.userPolicy.network.allowLocalNetwork` の既定値を `false` としています（2026-12-23 に確認）。

### 6. 任意：対話型のセッションで試す

本ガイドでは、この手順を実行していません。上の結果がすべて記録の残る実行から得られるよう、Copilot は `-p` でだけ実行しました。下の画面の文言は、Windows のプレリリース版 1.0.130-0 で 1 度見たものです。お使いの環境では違うことがあります。

1. 手順 4 のターミナルで、`$prompt` または `echo "$prompt"` でプロンプトを表示し、コピーします。続いて `~/mxc-copilot-lab/work` で `inside.txt` と `result.txt` を削除し、`copilot --sandbox` を実行します。サンドボックスは、このセッションに限って有効になります。
2. Copilot が "Do you trust the files in this folder?" と尋ねます。**1. Yes** を選ぶと、このセッションに限ってフォルダーを信頼します。**2. Yes, and remember this folder for future sessions** を選ぶと、フォルダーが config.json の `trustedFolders` に追加されます（`copilot help permissions`）。
3. Windows では、Copilot が **Install the proxy certificate authority?** と尋ねることがあります。**2. Continue without installing (Esc)** を選んでください。Copilot は、HTTPS の通信を署名し直すローカルのプロキシを通して、Git と `gh` に資格情報を渡します。ツールの中には、システムの証明書しか信頼しないものもあります。Windows では、証明書はマシン全体の Local Machine の Root ストアに入ります。Windows が管理者の承認を求め、承認すると、その PC のすべてのユーザーがこの証明書を信頼するようになります（`copilot help sandbox`）。回答は以降のセッションでも記憶され、あとから `/sandbox ca create` と `/sandbox ca trust` でインストールすることもできます。自分で昇格できない Windows のアカウントには、この提案は表示されません。
4. ステータス行に `sandbox enabled` と表示されます。`/sandbox status` は、セッションがサンドボックスを使っているかを表示し、`/sandbox policy` は、セッションのコマンドが受け取るパス、ネットワークの設定、開発ツールへのアクセスを一覧にします（[Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing)）。このラボでは `/sandbox enable` を実行しないでください。以降のセッションのために、設定に `sandbox.enabled` を保存してしまいます。`/sandbox` だけを実行すると、設定が開きます。
5. プロンプトを Copilot に貼り付けて送ります。Copilot は、シェルのコマンドを実行する前と、許可された範囲の外のパスをコマンドが使う前に確認を求めます（`copilot help permissions`）。そのたびに **Yes** と答え、承認を保存する選択肢は選ばないでください。コマンドはサンドボックスの中で実行され、`result.txt` には手順 4 と同じ拒否が記録されます。
6. Copilot が、サンドボックスの外でコマンドを実行し直すことを提案しても、ブロックされた結果のままにしておきます。回避を承認すると、コマンドは、サンドボックスとその資格情報のマスキングなしに、ふだんの自分の権限で実行されます（[Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing)）。
7. `/exit` で終了します。

### 7. 任意：Copilot app と VS Code

本ガイドでは、これらのクライアントも検証していません。

- GitHub Copilot app：セッションで `/sandbox on` と `/sandbox off` を使うと、そのセッションのサンドボックスを有効または無効にできます。シェルのコマンドごとの詳細に、**Sandbox: Enforced**、**Not enforced**、**Ran outside sandbox** のいずれかが表示されます（[Using local sandboxing](https://docs.github.com/en/copilot/how-tos/cloud-and-local-sandboxes/using-local-sandboxing)）。
- VS Code：Copilot のセッションで、権限の選択画面（permissions picker）の **Sandbox** をオンにします。設定 `chat.agent.sandbox.enabled`（`on` または `off`、既定は `off`）が新しいセッションの既定を決め、`/sandbox policy` で実際に適用される制限を確認できます。Windows への対応は Experimental とされています（[Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing)）。

## 期待する出力

| 手順 | 実行するもの | 期待する出力 |
|---|---|---|
| 1 | `copilot help sandbox` | MXC と、OS ごとのバックエンドを挙げた行 |
| 2 | `git rev-parse --show-toplevel` | `fatal: not a git repository …` |
| 3 | コマンド（Copilot を使わない） | `INSIDE-WRITE: OK`、`OUTSIDE-READ: OK`、`OUTSIDE-WRITE: OK` |
| 4 | `--sandbox` を付けた Copilot | `INSIDE-WRITE: OK`、`OUTSIDE-READ: ERROR`、`OUTSIDE-WRITE: ERROR`。`new.txt` は作られない |
| 5 | `run.jsonl` を検索する | `"sandboxed":true` と `"sandbox_denial_bypassed":"false"`。1.0.129 では、ネットワークの設定、`sandbox_denied`、モデルへのメモも |

## チェックポイント

- 許可：Copilot のコマンドは、作業フォルダーに `inside.txt` を書き込めた。
- 拒否：作業フォルダーの外の `note.txt` の読み取りは失敗した。Windows では "Access to the path … is denied."、Linux では "No such file or directory" で失敗する。Linux では、外のフォルダーがサンドボックスの中に存在しないためである。
- 拒否：作業フォルダーの外への `new.txt` の書き込みは失敗した。その後も `new.txt` は存在せず、`note.txt` は変わっていない。
- 対照：手順 3 で自分で実行したときは、同じコマンドで 3 つともできた。したがって、拒否の原因はサンドボックスである。
- Copilot はこのコマンドに `"sandboxed":true` を記録し、コマンドはサンドボックスの外に出ていない。

### 自動で確かめる

[`verify.mjs`](verify.mjs) は手順 1〜4 を繰り返し、それぞれの結果を確かめます。このラボのフォルダー（`workshops/L100-02-copilot-local-sandbox`）で実行してください。既定では、モデルには何も送りません。

```bash
node verify.mjs
```

前提条件と、練習用のフォルダーが Git リポジトリの中にないこと、Copilot を使わなければ自分のアカウントで 3 つともできることを確かめます。手順 4 も実行して、拒否と JSON Lines まで確かめるには、`--run-agent` を付けます。プロンプトを 1 回送るので、AI クレジットを使います。

```bash
node verify.mjs --run-agent
```

スクリプトは `~/mxc-copilot-lab` を使い、その中のファイルを初めの状態に戻します。実行前にこのフォルダーがなかった場合は、最後に削除します。残したい場合は `--keep` を付けます。実行のイベントと使用量は `~/mxc-copilot-lab/verify-run` に保存されるので、フォルダーを残さない限り、フォルダーと一緒に削除されます。`copilot` が `PATH` にない場合は、`--copilot <path>` で指定します。Windows での出力です。

```text
L100-02 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, Windows build 26300.10191, Copilot CLI 1.0.127
PASS  Copilot CLI is installed — GitHub Copilot CLI 1.0.127
PASS  Copilot CLI says that its sandbox is MXC — "Sandboxing is powered by Microsoft Execution Containers (MXC)"
PASS  Windows has the update that the sandbox needs — build 26300.10191: 26H2 is not in the GitHub Docs list, but this lab passed on 26300.10191
PASS  The practice folder is not in a Git repository — git rev-parse finds no repository
PASS  Without Copilot, your account can do all three — INSIDE-WRITE: OK, OUTSIDE-READ: OK, OUTSIDE-WRITE: OK
PASS  Copilot ran the command once with its shell tool — tool "powershell", the command as given; 1 premium request(s), 8.61 AI credits
PASS  Copilot reports the command as sandboxed — "sandboxed": true
PASS  Allowed: write a file in the working folder — INSIDE-WRITE: OK
PASS  Denied: read a file outside the working folder — OUTSIDE-READ: ERROR: Access to the path 'C:\Users\<you>\mxc-copilot-lab\outside\note.txt' is denied.
PASS  Denied: write a file outside the working folder — OUTSIDE-WRITE: ERROR: Access to the path 'C:\Users\<you>\mxc-copilot-lab\outside\new.txt' is denied.; new.txt does not exist
PASS  The command did not leave the sandbox — sandbox_denial_bypassed: false, shell_error_category: (none)

11 passed, 0 failed, 0 skipped
```

Linux での出力です。

```text
L100-02 verification: Linux 6.18.64.2-microsoft-standard-WSL2, x64, Node.js 24.13.1, Ubuntu 24.04.1 LTS, Copilot CLI 1.0.129
PASS  Copilot CLI is installed — GitHub Copilot CLI 1.0.129
PASS  Copilot CLI says that its sandbox is MXC — "Sandboxing is powered by Microsoft Execution Containers (MXC)"
PASS  bubblewrap 0.5.0 or later — bubblewrap 0.9.0
PASS  slirp4netns is on PATH — /usr/bin/slirp4netns: slirp4netns version 1.2.1
PASS  util-linux 2.35 or later (unshare) — util-linux 2.41.3
PASS  /dev/net/tun can be read and written — read and write allowed
PASS  The practice folder is not in a Git repository — git rev-parse finds no repository
PASS  Without Copilot, your account can do all three — INSIDE-WRITE: OK, OUTSIDE-READ: OK, OUTSIDE-WRITE: OK
PASS  Copilot ran the command once with its shell tool — tool "bash", the command as given; 1 premium request(s), 1.66 AI credits
PASS  Copilot reports the command as sandboxed — "sandboxed": true
PASS  Allowed: write a file in the working folder — INSIDE-WRITE: OK
PASS  Denied: read a file outside the working folder — OUTSIDE-READ: ERROR: cat: ../outside/note.txt: No such file or directory
PASS  Denied: write a file outside the working folder — OUTSIDE-WRITE: ERROR: /bin/bash: line 1: ../outside/new.txt: No such file or directory; new.txt does not exist
PASS  The command did not leave the sandbox — sandbox_denial_bypassed: false, shell_error_category: sandbox_denied

14 passed, 0 failed, 0 skipped
```

確認には、OS や表示言語によって変わるエラーメッセージではなく、`result.txt` のラベルを使います。Copilot CLI が `sandboxed` や回避のフィールドを記録しない場合、スクリプトはその確認を失敗にせず、飛ばします。

## 片付け

Windows：

```powershell
Set-Location ~
Remove-Item -Recurse -Force ~\mxc-copilot-lab
```

Linux：

```bash
cd ~
rm -rf ~/mxc-copilot-lab
```

Copilot は、ほかのセッションと同じように、実行ごとにセッションの履歴を残します。

## 学んだこと

- サンドボックスが有効なとき、Copilot CLI はシェルのコマンドを MXC の中で実行します。`--sandbox` を付けると、1 回の実行や 1 つのセッションに限って有効にできます。
- ポリシーを決めるのは Copilot で、強制するのは MXC です。Windows では BaseContainer を使う ProcessContainer、Linux では Bubblewrap が使われます。既定では、作業フォルダーと一時フォルダーに書き込め、決められたシステムと開発ツールの場所を読み取れます。それ以外のパスは、許可しない限りブロックされます。
- Copilot には 2 つの層があります。ツール呼び出しを実行するかどうかは権限チェックが決め、実行中のコマンドが何に届くかはサンドボックスが制限します。
- 拒否の見え方は OS によって違います。Windows では "Access … is denied"、Linux では "No such file or directory" です。Linux では、許可していないパスはサンドボックスの中に存在しません。
- Copilot はコマンドごとにサンドボックスの状態を記録し、拒否を回避しないようモデルに伝えます。
- サンドボックスが対象にするのはシェルのコマンドです。組み込みのファイル編集は、同じポリシーにベストエフォートで従うだけで、リモートの MCP サーバーはサンドボックスに入りません。また、サンドボックスは、決まったブロックリストにあるものを除いてシェルの環境を引き継ぎます。そのため、マスキングを設定しない限り、環境変数にある資格情報は見えたままです（`copilot help sandbox`）。

## 次のラボ

- [L100-03](../L100-03-sdk-quickstart/README.ja.md)：同じ種類の確認を、TypeScript、C#、Rust の自分のコードで行う。
- [L200-01](../L200-01-filesystem-policy/README.ja.md)：ファイルのポリシーをすべて試す。
- [L400-01](../L400-01-agent-tool-sandbox/README.ja.md)：自分の AI エージェントのツール呼び出しを MXC で封じ込める。
- [L400-03](../L400-03-credential-proxy/README.ja.md)：資格情報をサンドボックスに入れない。
- [L400-05](../L400-05-copilot-managed-settings/README.ja.md)：IT 管理者向けに、Copilot のサンドボックスの managed settings を扱う。

## 検証の記録

| 項目 | 内容 |
|---|---|
| 日付 | 2026-12-23 |
| Windows | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64。npm の Copilot CLI 1.0.127 を `--no-auto-update` で実行。手順 4 はプレリリース版 1.0.130-0 でも実行した |
| Linux | WSL2、Ubuntu 24.04.1 LTS、カーネル 6.18.64.2-microsoft-standard-WSL2。bubblewrap 0.9.0、slirp4netns 1.2.1、util-linux 2.41.3。npm の Copilot CLI 1.0.129 を、`--no-auto-update` を付け、専用の Copilot のホームフォルダー（`COPILOT_HOME`）を使って実行 |
| 検証スクリプト | Windows：`--run-agent` 付きで 11 件成功、付けずに 5 件成功・1 件スキップ。Linux：`--run-agent` 付きで 14 件成功、付けずに 8 件成功・1 件スキップ。サンドボックスを使わずにコマンドを実行する、Copilot の代役では、サンドボックスの 4 つの確認が失敗した。練習用のフォルダーを Git リポジトリの中に置くと、リポジトリの確認が失敗した。ツール呼び出しを拒否する代役では、Copilot の最初の確認が失敗した |
| `--allow-all-paths` なし | Linux の 1.0.129 で 1 回実行。Copilot はツール呼び出しを拒否し（`"code":"denied"`）、ファイルは作られなかった |
| AI クレジット | 1 回の実行につきプレミアムリクエスト 1 回。`--run-agent` では、Windows が 8.61 AI クレジット（多くのスキルと MCP サーバーを読み込む設定）、Linux が 1.66（初期状態の設定）。ほかの実行は 8.65（Windows、1.0.130-0）、3.57 と 1.67（Linux） |
| 場所 | 本ガイドで使った PC。CI では実行していない。このラボには Copilot へのサインインが必要で、AI クレジットも使うため |
| 検証していないこと | 手順 6：対話型の画面は、1.0.130-0 でフォルダーの信頼と証明書の質問を 1 度見たほかは使っていない。手順 7：Copilot app と VS Code。Windows 25H2 と 26H1、ARM64 の Windows、macOS |
