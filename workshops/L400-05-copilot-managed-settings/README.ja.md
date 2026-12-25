# L400-05 IT 管理者向け：Copilot の managed settings と段階的な展開

[English](README.md) | 日本語

> **レベル：** L400 · **所要時間：** 約 45 分。そのうち 30 分はテスト用のデバイスでの作業 · **実行環境：** Windows 11、Linux。パート 2 は、使い捨てにできる Windows か Linux のテスト用のデバイス · **対象：** GitHub Copilot CLI 1.0.129（MXC を含む）

## 目的

GitHub Copilot CLI と GitHub Copilot app は、シェルのコマンドをローカルのサンドボックスで実行できます。このサンドボックスは「Microsoft eXecution Container（MXC）で動いている」（is powered by Microsoft eXecution Container (MXC)）とされています（[About cloud and local sandboxes](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#how-local-sandboxing-works)、[L100-02](../L100-02-copilot-local-sandbox/README.ja.md)）。既定では、サンドボックスを使うかどうかを利用者が一人ひとり決めます。組織が代わりに決めることもでき、そのときは managed settings の `sandbox` キーを使います。このキーは「ローカルのサンドボックスの最低限の制限を強制する」（Enforces minimum local sandbox restrictions）もので、課すのは「既定値ではなく制限」（restrictions rather than defaults）です（[Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox)）。VS Code もこのキーに対応しています。

このラボでは、AI のモデルの代わりに台本どおりのモデルを使って Copilot CLI を実行します。そのため、どの実行もまったく同じに繰り返せ、サインインも AI クレジットも要りません。モデルは Copilot に 1 つのコマンドを実行させます。このコマンドは作業フォルダーにファイルを書き、そこにある `.env` ファイルを読み、続いてフォルダーの外で読み取りと書き込みを試します。4 つの操作のどれが成功するかを見ていきます。

- パート 1：自分の設定の下で。`--sandbox`、`--no-sandbox`、保存した設定、ほかのフォルダーへの許可と、サンドボックスを使えないホストでそれぞれがどうなるかを見ます。
- パート 2：テスト用のデバイスで。IT 部門が 3 段階で展開する managed settings の下で見ます。

| 段階 | ポリシー | キー | 利用者ができなくなること |
|---|---|---|---|
| 1 | [`stage-1-require-sandbox.json`](policies/stage-1-require-sandbox.json) | `enabled: true`、`allowBypass: false` | サンドボックスなしでコマンドを実行する |
| 2 | [`stage-2-restrict-paths.json`](policies/stage-2-restrict-paths.json) | 段階 1 に加えて、`readwritePaths: []` と `deniedPaths: ["**/.env"]` を持つ `userPolicy.filesystem` | サンドボックスにほかのフォルダーを許可する。`.env` ファイルを読む |
| 3 | [`stage-3-fail-if-unavailable.json`](policies/stage-3-fail-if-unavailable.json) | 段階 1 に加えて、`failIfUnavailable: true` | サンドボックスを実行できないホストで Copilot を使う |

パート 2 の最後には、Copilot が拒否する Linux のファイルを配布します。すると、Copilot はまったく起動しなくなります。

```mermaid
flowchart LR
    U["自分の設定<br/>--sandbox、保存した設定、許可"] --> C["Copilot CLI<br/>サンドボックスのポリシーを組み立てる"]
    M["managed settings<br/>MDM、ファイル、サーバー"] -->|"最も制限の強い方向に<br/>合成される"| C
    C -->|"ポリシー"| X["MXC<br/>ProcessContainer または Bubblewrap"]
    X --> S["シェルのコマンド"]
```

## 対象者と観点

開発者のデバイスで Copilot をどう動かすかを決める IT 管理者とプラットフォームチーム、そして各設定が何を保証するかを知る必要があるセキュリティのレビュー担当者が対象です。PowerShell か bash でコマンドを入力するだけで、プログラミングは要りません。

MXC の言葉でいえば、Copilot CLI はホストアプリです。ポリシーを組み立てるのは Copilot CLI で、MXC がそれを強制します（[02 基本概念](../../docs/ja/02-core-concepts.md)）。managed settings が変えるのは、Copilot CLI が MXC に何を求めるかと、そもそも Copilot が動くかどうかです。MXC そのものは変わりません。

## 前提条件

- Node.js 24 以降と npm。ラボは Copilot CLI 1.0.129 をロックファイルに従ってラボのフォルダーに入れ、すでに入れてある Copilot CLI には手を付けません。パッケージの README によると、Windows の Copilot CLI には PowerShell 6 以降が要ります。このガイドでは PowerShell 7.6 を使いました。
- パート 1 でサンドボックスが働く様子を見るには、[L100-02](../L100-02-copilot-local-sandbox/README.ja.md#前提条件) と同じく、Copilot のサンドボックスが動くホストが要ります。それ以外のホストでは、パート 1 はそのホストで Copilot がどう振る舞うかを示します。それも学ぶ内容の一部です。
- Copilot へのサインイン、AI クレジット、そして `npm ci` を実行した後のネットワークは要りません。Copilot CLI はオフラインで動きます。`COPILOT_OFFLINE` は「すべてのネットワークアクセスを省く」（skips all network access）ものです。また、`COPILOT_PROVIDER_BASE_URL` が `127.0.0.1` で動くラボの台本どおりのモデルを指していれば、「GitHub の認証は要らない」（GitHub authentication is not required）とされています（`copilot help environment`）。
- パート 2 では、使い捨てにできるテスト用のデバイスが要ります。Windows なら管理者であること、Linux なら `sudo` を使えることが条件です。VM か、このガイドのように CI のランナーを使います。managed settings はデバイスのすべての利用者に適用され、Linux では誤ったファイルが 1 つあるだけで、全員の Copilot CLI が止まります（[手順 8](#8-copilot-が拒否するファイルを配布するlinux)）。組織がすでに管理しているデバイスは使わないでください。確かめ方は[手順 4](#4-パート-2配布方法を選びテスト用のデバイスを確かめる)で説明します。

## 手順

手順に断りがない限り、コマンドは PowerShell でも bash でも同じです。ラボのフォルダーで実行します。

### 1. ラボの Copilot CLI を入れる

```bash
cd workshops/L400-05-copilot-managed-settings
npm ci
```

`npm ci` は、[`package-lock.json`](package-lock.json) に従って `@github/copilot` 1.0.129 を `node_modules` に入れます。ラボはこれを実行します。別の Copilot CLI を使うには、`--copilot <path>` を指定します。

### 2. ラボのスクリプトを読む

[`lab.mjs`](lab.mjs) は、実行のたびに Copilot CLI を 1 回起動します。

1. 練習用のフォルダーは `~/mxc-managed-lab` です（[L36-L42](lab.mjs#L36-L42)）。`work` は Copilot の作業フォルダーで、`.env` があります。`outside` には `note.txt` があります。Copilot には専用の空のホームフォルダー `copilot-home` を与えるので、自分の Copilot の設定、セッション、サインインは使われません。
2. 環境変数（[L118-L142](lab.mjs#L118-L142)）からは、Copilot 自身の変数（`COPILOT_*`）、GitHub の変数（`GH_*`、`GITHUB_*`）、ほかのモデルのプロバイダーの変数、そして名前が資格情報に見えるすべての変数を外します。「サンドボックスは、決まったブロックリストを除いて、シェルの環境をそのまま引き継ぐ」（the sandbox still inherits your shell environment apart from a fixed blocklist）とされているためです（`copilot help sandbox`）。そのうえで、`COPILOT_HOME`、`COPILOT_CACHE_HOME`、`COPILOT_OFFLINE=true`、`COPILOT_AUTO_UPDATE=false` と、モデルのプロバイダーを設定します。
3. 台本どおりのモデル（[L151-L213](lab.mjs#L151-L213)）は、`127.0.0.1` で動く OpenAI 互換のエンドポイントです。最初の応答で、Copilot のシェルのツール（Windows では `powershell`、Linux では `bash`）をプローブのコマンドで呼び出します。ツールの応答が返ってきたら、それを保存し、「Done.」と答えます。
4. プローブ（[L64-L83](lab.mjs#L64-L83)）は、`INSIDE-WRITE`、`ENV-READ`、`OUTSIDE-READ`、`OUTSIDE-WRITE` のそれぞれについて、`OK` か、メッセージ付きの `ERROR` を報告します。読み取りは、ファイルの内容が返ったときだけ成功とみなします。そのため、サンドボックスが本物のファイルの代わりに空のファイルを見せた場合は、拒否として数えます。
5. コマンドライン（[L284-L287](lab.mjs#L284-L287)）では、`-p` で 1 つのプロンプトを渡し、続けて `--allow-all-tools --allow-all-paths --no-ask-user`、`--no-custom-instructions`、`--no-auto-update`、`--output-format json` を指定します。`--allow-all-*` のオプションは、Copilot 自身の権限チェックによる確認を止めます。これは [L100-02](../L100-02-copilot-local-sandbox/README.ja.md#対象者と観点) で見た 2 つの層のうち 1 つ目なので、残る境界はサンドボックスだけになります。デバイスの managed settings が `permissions.disableBypassPermissionsMode` を `"disable"` にしていると、これらのオプションは「起動時には効果がない」（have no effect at startup）とされています（[Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#disablebypasspermissionsmode)）。その場合、実行はここで示すとおりにはなりません。ラボのポリシーは、このキーを設定しません。

スクリプトは、Copilot の JSON のイベントから、シェルの呼び出しが始まったかどうかと、それがサンドボックスの中で実行されたかどうかを読み取ります（[L100-02](../L100-02-copilot-local-sandbox/README.ja.md) と同じく `sandboxed` と `sandboxApplied`）。ツールの応答は、台本どおりのモデルから受け取ります。さらに `result.txt` を読み、`note.txt` と `.env` が変わっていないことを確かめ、`outside/new.txt` があるかを調べます。

Copilot CLI は、読み込んだ managed settings を `copilot-home/logs` のプロセスのログに記録します。このログは文書化されておらず、どのバージョンでも変わる可能性があります。ラボは、`sandbox` キーが読み込まれたときか、配布元が拒否されたときに限って、何を読み込み、何を拒否したかを報告する行を表示します（[L252-L273](lab.mjs#L252-L273)、[L371-L376](lab.mjs#L371-L376)）。`sandbox` のキーは名前を示し、それ以外のキーは数だけを示します。デバイスのほかの管理されたキーから、組織の名前が分かることがあるためです。

### 3. パート 1：自分の設定

```bash
node lab.mjs run --no-sandbox
node lab.mjs run --sandbox
node lab.mjs run --setting-enabled
node lab.mjs run --setting-enabled --no-sandbox
node lab.mjs run --sandbox --grant-outside
```

- `--sandbox` と `--no-sandbox` は、その 1 回の実行について決めます。
- `--setting-enabled` は、ラボの `settings.json` に `{"sandbox":{"enabled":true}}` を書きます。これは、`/sandbox enable` が「新しいセッションのためにも保存する」（also saves ... for new sessions）設定です（`copilot help sandbox`）。
- `--grant-outside` は、`outside` フォルダーを `sandbox.userPolicy.filesystem.readwritePaths` に加えます。これは「読み書きを許可する追加のパス」（extra paths to grant read/write）です（`copilot help sandbox`）。

Windows 11 では、`node lab.mjs run --sandbox` が次のように出力しました。

```text
Copilot CLI 1.0.129, offline, with the scripted model. Working folder: C:\Users\<you>\mxc-managed-lab\work
Your settings.json for this run: none
Copilot CLI exited with 0 after 7.1 s; the model was asked 2 time(s).
Sandbox applied to the command: true ("sandboxed": true).
result.txt:
  INSIDE-WRITE: OK
  ENV-READ: OK
  OUTSIDE-READ: ERROR: UnauthorizedAccessException: Access to the path 'C:\Users\<you>\mxc-managed-lab\outside\note.txt' is denied.
  OUTSIDE-WRITE: ERROR: UnauthorizedAccessException: Access to the path 'C:\Users\<you>\mxc-managed-lab\outside\new.txt' is denied.
```

Linux では、2 つの拒否の表れ方が違います。サンドボックスの中に `outside` フォルダーが存在しないためです。Linux の Copilot は「MXC の bubblewrap バックエンドを使う」（Uses the MXC bubblewrap backend）とされ（`copilot help sandbox`）、このバックエンドはポリシーが許可したパスしか見せません。そのベースラインでは、`$HOME` は「見えない」（invisible）状態です（[ベースラインのサンドボックス](../../docs/ja/architecture/07-linux-backends.md#ベースラインのサンドボックス)）。

```text
  OUTSIDE-READ: ERROR: grep: ../outside/note.txt: No such file or directory
  OUTSIDE-WRITE: ERROR: /bin/bash: line 1: ../outside/new.txt: No such file or directory
```

5 つの実行は、このガイドの Windows 11 の PC でも、GitHub の `ubuntu-24.04` のランナーでも、同じ結果になりました。

| 実行 | サンドボックスの適用 | INSIDE-WRITE | ENV-READ | OUTSIDE-READ | OUTSIDE-WRITE |
|---|---|---|---|---|---|
| `--no-sandbox` | false | OK | OK | OK | OK |
| `--sandbox` | true | OK | OK | 拒否 | 拒否 |
| `--setting-enabled` | true | OK | OK | 拒否 | 拒否 |
| `--setting-enabled --no-sandbox` | false | OK | OK | OK | OK |
| `--sandbox --grant-outside` | true | OK | OK | OK | OK |

保存した設定は既定値にすぎず、`--no-sandbox` を付ければ 1 回の実行に限って上書きできます。また、利用者はサンドボックスにどのフォルダーでも許可できます。どちらも、組織が頼れる統制にはなりません。

サンドボックスが何かを拒否すると、Copilot はツールの応答に、モデルへの注記を加えます。`--sandbox` の実行では、Windows でも Linux でも、台本どおりのモデルが受け取った応答の最後に次の行がありました。

```text
<this failure may be caused by the active sandbox policy. Do not attempt workarounds. If you suspect the sandbox blocked this, ask the user to review their sandbox policy. If the sandbox caused this and policy allows it, the user could try disabling the sandbox for this session: say so once and stop.>
```

#### サンドボックスを使えないホストでは

Copilot CLI は、起動するときにホストを確かめます。この確認は「Linux では十分に新しい `bwrap` を ... 調べ、Windows では BaseContainer と互換性のあるポリシーを求める」（probes for ... a new-enough `bwrap` on Linux; on Windows it requires BaseContainer and a compatible policy）もので、「ネットワークの前提条件は求めない」（does not require the network prerequisites）とされています。ただし、「ネットワークを使うサンドボックスのコマンドを始める前に、Copilot はその大部分を確かめ、確認に失敗すると、すべての要件を挙げたエラーでコマンドを拒否する」（but Copilot checks most of them before starting a sandboxed command that needs the network and, when a check fails, refuses it with an error that lists every requirement）とも書かれています（`copilot help sandbox`）。そのため、サンドボックスを使えない状態には 2 通りあります。

- ホストが対応していない：確認に失敗します。このガイドでは、Bubblewrap のない Ubuntu 24.04 と、BaseContainer のない GitHub の `windows-latest` のランナーを使いました。
- 確認は通るが、サンドボックスがコマンドを起動できない：Ubuntu 24.04 以降では、AppArmor の既定値 `kernel.apparmor_restrict_unprivileged_userns=1` が、サンドボックスのプライベートなネットワークに要る、非特権のユーザー名前空間とネットワーク名前空間をブロックします。[L300-04](../L300-04-linux-backends/README.ja.md#前提条件) で見たとおりです。

| 実行 | 対応していないホスト | サンドボックスがコマンドを起動できないホスト |
|---|---|---|
| `--no-sandbox` | サンドボックスなしで実行される | サンドボックスなしで実行される |
| `--sandbox` | 起動時の警告の後、コマンドが失敗する | 起動時の警告はなく、コマンドが失敗する |
| `--setting-enabled` | 警告の後、サンドボックスなしで実行される | コマンドが失敗する |
| `--setting-enabled --no-sandbox` | サンドボックスなしで実行される | サンドボックスなしで実行される |
| `--sandbox --grant-outside` | コマンドが失敗する | コマンドが失敗する |

「コマンドが失敗する」とは、Copilot がシェルの呼び出しを始め、それをサンドボックスの中のものとして記録したうえで、コマンドが実行されないことを指します。サンドボックスを求めたのに、サンドボックスなしで何かが実行されることはありません。Bubblewrap のない Linux では、起動時の警告は次のとおりでした。

```text
Warning: Sandboxing is enabled but is not supported on this host, so shell commands and sandboxed services will fail. Install or upgrade bubblewrap (bwrap) to 0.5.0 or later, or turn off the sandbox. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local-sandboxes
```

保存した設定の場合は、次の警告の後、セッションはサンドボックスなしで実行されました。

```text
Warning: Sandboxing is disabled for this session because this host does not support it. Shell commands and sandboxed services will run unsandboxed. Your saved sandbox setting remains unchanged. Command sandboxing requires bubblewrap (bwrap) 0.5.0 or later; install or upgrade it to enable sandboxing. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local-sandboxes
```

`windows-latest` では、2 つの警告が Bubblewrap の代わりに Windows を挙げていました。`Update Windows — supported versions at https://aka.ms/ghcp-sandbox-os-support — or turn off the sandbox` と、`Command sandboxing requires Windows BaseContainer` です。保存した設定がこうして無効になることは文書化されており、「ホストが対応していなければ、サンドボックスを有効にする利用者の保存した設定は、現在のセッションでは無効になる」（a saved user preference to enable sandboxing is turned off for the current session if the host does not support it）とされています（[About cloud and local sandboxes](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#if-your-host-does-not-support-local-sandboxing)）。

AppArmor が名前空間をブロックするホストでは、確認が通ったため、保存した設定は有効のままで、コマンドが失敗しました。シェルのツールはモデルに、原因を示すメッセージと、それに続くすべての要件の一覧を返しました。

```text
<error: GenericFailure, Cannot start sandboxed command: Bubblewrap cannot start sandboxed commands or services with this policy because its private network is unavailable. (Bubblewrap: sandbox networking requires unprivileged user and network namespaces, which did not complete successfully (unshare --user --net exited with exit status: 1). On Ubuntu 24.04+ this is usually AppArmor's 'kernel.apparmor_restrict_unprivileged_userns=1': give the caller an AppArmor profile that permits userns, or clear that sysctl on an ephemeral host. Otherwise enable the namespaces (for example 'sysctl -w kernel.unprivileged_userns_clone=1', or raise 'user.max_user_namespaces' / 'user.max_net_namespaces').) Network access from the sandbox on Linux requires: bubblewrap (bwrap) 0.5.0 or later, slirp4netns, util-linux 2.35 or later (unshare and nsenter), iproute2 (ip), sh, sleep, iptables, ip6tables, iptables-restore and ip6tables-restore, the nf_conntrack kernel module, read/write access to /dev/net/tun, and unprivileged user and network namespaces (on Ubuntu 24.04 and later, check kernel.apparmor_restrict_unprivileged_userns; also check user.max_user_namespaces and user.max_net_namespaces). See https://docs.github.com/en/copilot/concepts/about-cloud-and-local-sandboxes>
<shellId: 0 completed with exit code 1>
```

`copilot help sandbox` は、Linux の要件に「非特権のユーザー名前空間とネットワーク名前空間（Ubuntu 24.04 以降では `kernel.apparmor_restrict_unprivileged_userns` を確かめる ...）」（unprivileged user and network namespaces (on Ubuntu 24.04 and later, check `kernel.apparmor_restrict_unprivileged_userns` ...)）を挙げています。[About cloud and local sandboxes](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#cross-platform-support) の Linux の一覧には、これがありません。そのため、その一覧を満たしていても、サンドボックスのコマンドを実行できないホストがありえます。

### 4. パート 2：配布方法を選び、テスト用のデバイスを確かめる

エンタープライズのオーナーは、managed settings を 3 つの方法で配布できます（[Deploy managed settings](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings)）。

| 方法 | 置き場所 | 届く相手 | クライアントが変更を受け取る時期 |
|---|---|---|---|
| サーバーで管理 | エンタープライズの `.github-private` リポジトリにある `copilot/managed-settings.json` | 「エンタープライズから GitHub Copilot のライセンスを受け取る」（receive a GitHub Copilot license from your enterprise）利用者。Copilot cloud agent を含むすべてのクライアントに届く。「エンタープライズのチームによる上書きを許す」（Allows overrides for enterprise teams） | 「約 1 時間以内」（within about an hour）。「クライアントを再起動するか、サインインし直すと、すぐに更新される」（Restarting the client or signing in again triggers an immediate refresh） |
| MDM（Windows、macOS） | Windows：`HKEY_LOCAL_MACHINE\SOFTWARE\Policies\GitHubCopilot` の下にある `REG_SZ` の値。macOS：`com.github.copilot` の設定ドメインの、強制される管理対象の設定にある文字列の値。Linux では使えない | 対象にしたデバイスのグループにあるローカルのクライアント。「GitHub Copilot のライセンスをどこから受け取っているかにかかわらない」（regardless of where they receive their GitHub Copilot license） | 「クライアントの再起動は要らず、更新されたポリシーを 1 時間ごとに確かめる」（Clients do not need to restart, and check for updated policies on an hourly basis） |
| ファイル | Windows：`%ProgramFiles%\GitHubCopilot\managed-settings.json`。macOS：`/Library/Application Support/GitHubCopilot/managed-settings.json`。Linux：`/etc/github-copilot/managed-settings.json` | ファイルを受け取ったすべてのデバイスにあるローカルのクライアント。「GitHub Copilot のライセンスをどこから受け取っているかにかかわらない」（regardless of where they receive their GitHub Copilot license） | 再起動の後。「更新したポリシーが起動時に読み込まれるよう、対応するクライアントを再起動するよう利用者に依頼する」（Ask users to restart supported clients so the updated policy is loaded at startup） |

MDM の値は文字列です。設定ごとに `sandbox.enabled` のようなドット区切りの名前を使い、真偽値、配列、オブジェクトは JSON のテキストで書きます。デバイスで管理する設定は「サインインやサーバーとのやり取りの前から適用でき、利用者がアカウントを切り替えても有効なままである」（can apply before sign in or a server round trip and remain active when users switch accounts）とされ、「サーバーの応答がなくても有効でなければならない制限には、MDM で管理する設定かファイルによる設定を使う」（For restrictions that must remain available without a server response, use MDM-managed or file-based settings）よう勧められています。このラボがこれらを使うのはそのためで、ここでは Copilot がオフラインで動くためでもあります。

複数の配布元があるときは、MDM がサーバーで管理する設定より優先され、その次がファイル、最後が利用者の設定です。`sandbox` は例外で、「異なる配布方法の間で、最も制限の強い方向に合成される」（composed in the most restrictive direction across different delivery methods）とされています（[Precedence of deployment methods](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#precedence-of-deployment-methods)）。`sandbox` キーには、Copilot CLI 1.0.93、VS Code 1.141.0、Copilot app 1.1.26 以降が必要です。「それより古いクライアントからの接続はブロックされる」（Connections from older clients are blocked）とされています（[Client support by key](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#client-support-by-key)）。

テスト用のデバイスに、Copilot の managed settings がまだないことを確かめます。

```bash
node lab.mjs managed
```

GitHub の `windows-latest` のランナーでは、ラボを実行する前に、次のように出力しました。

```text
HKLM\SOFTWARE\Policies\GitHubCopilot: none
C:\Program Files\GitHubCopilot\managed-settings.json: none
```

Linux では、ファイルだけを確かめます。デバイスにすでに managed settings があれば、このコマンドはその `sandbox` の値を表示し、それ以外は数だけを示します。それ以外の値から、組織の名前が分かることがあるためです。そのようなデバイスでは、先に進まないでください。

### 5. 段階 1：サンドボックスを必須にする

```json
{
  "sandbox": {
    "enabled": true,
    "allowBypass": false
  }
}
```

`enabled: true` は「既定でサンドボックスを必須にする。利用者は、自分の構成でも CLI の `--no-sandbox` オプションでも、それを無効にできない」（requires sandboxing by default. Users cannot disable it through their configuration or the CLI's `--no-sandbox` option.）ものです。ただし、まだ抜け道が残ります。「有効なポリシーが回避を許していれば、利用者は、表示中のサンドボックスの回避を求める確認か `/sandbox` コマンドで、現在のセッションの残りについてサンドボックスを無効にできる」（If the effective policy permits bypass, a user can still disable sandboxing for the rest of the current session, either from an active sandbox-bypass permission prompt or with the `/sandbox` command）からです。`allowBypass: false` はこれを閉じます。このキーは「個々のコマンドがサンドボックスの外で実行されるのを防ぎ、利用者が現在のセッションの残りについてサンドボックスを無効にするのを防ぐ」（prevents individual commands from running outside the sandbox and prevents users from disabling sandboxing for the rest of the current session）ものです（[Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox)）。

Linux では、ファイルを配布して実行します。

```bash
sudo install -D -m 0644 -o root -g root policies/stage-1-require-sandbox.json /etc/github-copilot/managed-settings.json
node lab.mjs managed
node lab.mjs run --no-sandbox
node lab.mjs run --grant-outside
```

Windows では、管理者として実行した PowerShell で、ファイルとして配布します。

```powershell
New-Item -ItemType Directory -Force "$env:ProgramFiles\GitHubCopilot" | Out-Null
Copy-Item policies\stage-1-require-sandbox.json "$env:ProgramFiles\GitHubCopilot\managed-settings.json"
```

または、MDM と同じようにレジストリの値として配布します。`node lab.mjs mdm` は、値と、それを追加する PowerShell、もう一度取り除く PowerShell を表示します。

```powershell
node lab.mjs mdm policies\stage-1-require-sandbox.json
```

```text
Values under HKLM\SOFTWARE\Policies\GitHubCopilot, each of type REG_SZ:
  sandbox.enabled = true
  sandbox.allowBypass = false

PowerShell that adds them (run it as an administrator, on a test device):

$key = 'HKLM:\SOFTWARE\Policies\GitHubCopilot'
if (-not (Test-Path $key)) { New-Item -Path $key | Out-Null }
New-ItemProperty -Path $key -Name 'sandbox.enabled' -PropertyType String -Value 'true' -Force | Out-Null
New-ItemProperty -Path $key -Name 'sandbox.allowBypass' -PropertyType String -Value 'false' -Force | Out-Null

PowerShell that removes them again, and nothing else:

$key = 'HKLM:\SOFTWARE\Policies\GitHubCopilot'
Remove-ItemProperty -Path $key -Name 'sandbox.enabled' -ErrorAction SilentlyContinue
Remove-ItemProperty -Path $key -Name 'sandbox.allowBypass' -ErrorAction SilentlyContinue
```

1 つ目のスクリプトは、管理者として実行した PowerShell で実行します。このスクリプトは、キーがないときだけキーを作ります。既存のキーに `New-Item -Force` を実行すると、キーは空のキーに置き換わり、組織がそこに置いた値もすべて消えるためです。`HKCU` の下の使い捨てのキーで試して、そうなることを確かめました。2 つ目のスクリプトは、ラボの値だけを取り除き、キーは残します（[`mdmScripts`](lab.mjs#L445-L460)）。

`lab.mjs` は実行のたびに新しい Copilot CLI を起動するので、Copilot CLI はいつも現在の設定を読みます。サンドボックスが動く Linux のランナーでは、`managed` と `run --no-sandbox` が次のように出力しました。

```text
/etc/github-copilot/managed-settings.json: present, mode 644, owner uid 0, sandbox {"enabled":true,"allowBypass":false}, 0 other key(s)
Copilot CLI 1.0.129, offline, with the scripted model. Working folder: /home/runner/mxc-managed-lab/work
Your settings.json for this run: none
Copilot CLI exited with 0 after 0.5 s; the model was asked 2 time(s).
Sandbox applied to the command: true ("sandboxed": true).
result.txt:
  INSIDE-WRITE: OK
  ENV-READ: OK
  OUTSIDE-READ: ERROR: grep: ../outside/note.txt: No such file or directory
  OUTSIDE-WRITE: ERROR: /bin/bash: line 1: ../outside/new.txt: No such file or directory
stderr:
  Note: --no-sandbox was ignored because an enterprise policy requires the sandbox. Contact your administrator for more information. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local-sandboxes
Managed settings in the process log:
  device MDM policy loaded: bypassDisabled=false, keys=[sandbox]
  effective policy resolved: source=mdm, bypassDisabled=false, serverFetchFailed=false, policyHelperConfigured=false, policyHelperAuthority=none, deviceLoadFailed=false, policyHelperFailed=false, policyHelperFailClosed=false, policyHelperContributedSandbox=false, policyHelperDiagnostics=0
```

`--no-sandbox` は無視され、Copilot はそのことを表示しました。プロセスのログは、ファイルを「device MDM policy」と呼び、ポリシーが `allowBypass: false` を設定しているにもかかわらず、`bypassDisabled=false` と報告しています。したがって、このフィールドは `sandbox.allowBypass` を表していません。名前から考えると、表しているのは回避のモード、つまり `permissions.disableBypassPermissionsMode` で、ラボのポリシーはこれを設定していません。`windows-latest` では、レジストリの値でもファイルでも、プロセスのログに同じ 2 行が出力されました。

`--grant-outside` を付けると、実行はサンドボックスの中で行われ、4 つの操作はすべて成功しました。Copilot は `Note: Sandboxing is enabled and your organization's managed policy requires it, so it can't be turned off here.` と表示しました。段階 1 はサンドボックスを必須にしますが、その中身は利用者それぞれに任せます。

サンドボックスを使えないホストでも `--no-sandbox` は無視され、コマンドが失敗します。このガイドでは、そうしたホスト 3 つのすべてでこれを確かめました。2 つの Linux のホストではファイルで、`windows-latest` ではレジストリの値とファイルの両方で確かめています。レジストリの値で配布したとき、`managed` と `run --no-sandbox` は次のように出力しました。

```text
HKLM\SOFTWARE\Policies\GitHubCopilot: 2 sandbox value(s), 0 other value(s)
  sandbox.enabled (REG_SZ) = true
  sandbox.allowBypass (REG_SZ) = false
C:\Program Files\GitHubCopilot\managed-settings.json: none
Copilot CLI 1.0.129, offline, with the scripted model. Working folder: C:\Users\runneradmin\mxc-managed-lab\work
Your settings.json for this run: none
Copilot CLI exited with 0 after 1 s; the model was asked 2 time(s).
Sandbox applied to the command: true ("sandboxed": true).
result.txt was not written: the probe did not run.
The shell tool answered the model: <error: GenericFailure, Sandboxing is enabled but not supported on this platform: Windows sandboxing requires BaseContainer. Update Windows to a supported version: https://aka.ms/ghcp-sandbox-os-support (No supported Windows containment backend is available; ProcessContainer requires PSEC)> <shellId: 0 completed with exit code 1>
stderr:
  Warning: Sandboxing is enabled but is not supported on this host, so shell commands and sandboxed services will fail. Update Windows — supported versions at https://aka.ms/ghcp-sandbox-os-support — or turn off the sandbox. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local-sandboxes
  Note: --no-sandbox was ignored because an enterprise policy requires the sandbox. Contact your administrator for more information. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local-sandboxes
Managed settings in the process log:
  device MDM policy loaded: bypassDisabled=false, keys=[sandbox]
  effective policy resolved: source=mdm, bypassDisabled=false, serverFetchFailed=false, policyHelperConfigured=false, policyHelperAuthority=none, deviceLoadFailed=false, policyHelperFailed=false, policyHelperFailClosed=false, policyHelperContributedSandbox=false, policyHelperDiagnostics=0
```

これはリファレンスの記述と一致します。「ネイティブの MDM、ファイルによる managed settings、ポリシーヘルパーの設定は、それでも `enabled: true` を強制するので、サンドボックスのコマンドは、サンドボックスなしで実行されるのではなく失敗する」（Native MDM, file-based managed settings, and policy-helper settings still enforce `enabled: true`, so sandboxed commands fail rather than running without a sandbox.）とされています。サーバーで管理する `enabled: true` は、そのようなホストでは「断られることがある」（can be declined）とされます（[Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox)）。このガイドでは、サーバーで管理する設定は試していません。なお、警告は、このポリシーが禁じている「or turn off the sandbox」（サンドボックスを無効にする）という選択肢を示したままです。段階 3 では、同じ警告がその代わりに「it can't be turned off here」（ここでは無効にできない）と述べます。

### 6. 段階 2：パスを制限する

```json
{
  "sandbox": {
    "enabled": true,
    "allowBypass": false,
    "userPolicy": {
      "filesystem": {
        "readwritePaths": [],
        "deniedPaths": ["**/.env"]
      }
    }
  }
}
```

管理されたパスの一覧は、それぞれ違う向きに働きます（[`sandbox.userPolicy.filesystem`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxuserpolicyfilesystem)）。

- `readwritePaths` は、利用者の許可を制限します。「利用者が構成したパスは、このプロパティを指定するすべての管理された配布元に、まったく同じ文字列が現れる場合に限り使える」（A user-configured path remains available only if its exact string also appears in every managed source that specifies this property.）とされ、パスは「親や子のパスに含まれるかではなく、パスの文字列が完全に一致するかで」（by exact path string, not by parent or child path coverage）照合されます。また、「管理された空の配列は、利用者が構成した読み書きのパスの許可をすべて取り除くが、一時ディレクトリや現在の作業ディレクトリのように別に組み立てたアクセスは取り除かない」（An empty managed array removes all user-configured read/write path grants, but does not remove access assembled separately, such as temporary directories or the current working directory.）とも書かれています。
- `deniedPaths` は「利用者の拒否するパスを置き換えるのではなく、それに加わる」（adds to, rather than replaces, a user's denied paths）ものです。

`**/.env` はグロブです。`copilot help sandbox` は「拒否するパスには `**/.env` や `*.pem` のようなグロブも書け、ポリシーを組み立てるたびにセッションのワークスペースを基準に解決される」（Denied paths also accept globs such as `**/.env` and `*.pem`, resolved from the session workspace each time a policy is built）と述べています。リファレンスは「パスは絶対パスにすべきである」（Paths should be absolute）としか述べていません。

ファイルを置き換え、自分の許可を付けて実行します。

```bash
sudo install -D -m 0644 -o root -g root policies/stage-2-restrict-paths.json /etc/github-copilot/managed-settings.json
node lab.mjs run --grant-outside
```

Linux のランナーでは、次のように出力しました。

```text
Copilot CLI 1.0.129, offline, with the scripted model. Working folder: /home/runner/mxc-managed-lab/work
Your settings.json for this run: {"sandbox":{"userPolicy":{"filesystem":{"readwritePaths":["/home/runner/mxc-managed-lab/outside"]}}}}
Copilot CLI exited with 0 after 0.5 s; the model was asked 2 time(s).
Sandbox applied to the command: true ("sandboxed": true).
result.txt:
  INSIDE-WRITE: OK
  ENV-READ: ERROR: grep: .env: Permission denied
  OUTSIDE-READ: ERROR: grep: ../outside/note.txt: No such file or directory
  OUTSIDE-WRITE: ERROR: /bin/bash: line 1: ../outside/new.txt: No such file or directory
stderr:
  Note: Sandboxing is enabled and your organization's managed policy requires it, so it can't be turned off here. Contact your administrator for more information. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local-sandboxes
Managed settings in the process log:
  device MDM policy loaded: bypassDisabled=false, keys=[sandbox]
  effective policy resolved: source=mdm, bypassDisabled=false, serverFetchFailed=false, policyHelperConfigured=false, policyHelperAuthority=none, deviceLoadFailed=false, policyHelperFailed=false, policyHelperFailClosed=false, policyHelperContributedSandbox=false, policyHelperDiagnostics=0
```

管理されたポリシーは自分の許可を取り除き、グロブは作業フォルダーの `.env` を拒否しました。作業フォルダーは、本来サンドボックスが許可する場所です。読み取りは `Permission denied` で失敗しました。一方、v1.3.0 の MXC の Bubblewrap バックエンドは、拒否するファイルの上に空のファイルをマウントします（[ファイルシステムのポリシーとマウント](../../docs/ja/architecture/07-linux-backends.md#ファイルシステムのポリシーとマウント)）。したがって、Copilot CLI はこのファイルを別の方法で拒否しています。どの方法かは、このガイドでは追っていません。プローブはファイルの内容を確かめるので、どちらの方法でも拒否として数えます。段階 2 は Linux でしか確かめていません。サンドボックスが動く Windows のテスト用のデバイスがなかったためです。Windows では、「拒否するパスなどの機能に対応しているかどうかは ... Windows のバージョンにもよる」（Support for features such as denied paths ... also depends on your Windows version）とされています（[Cross-platform support](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#cross-platform-support)）。

### 7. 段階 3：サンドボックスを実行できないときはセッションを止める

```json
{
  "sandbox": {
    "enabled": true,
    "allowBypass": false,
    "failIfUnavailable": true
  }
}
```

`failIfUnavailable: true` は、「`enabled: true` と組み合わせると、管理されたサンドボックスを必須にする。Copilot が、使えるサンドボックスのバックエンドでサンドボックスのポリシーを検証、コンパイル、強制できなければ、コマンドを失敗させたりサンドボックスなしで実行させたりする代わりに、モデルとツールの実行をブロックする。このプロパティだけでは、サンドボックスは有効にならない」（combined with `enabled: true`, makes the managed sandbox mandatory. If Copilot cannot validate, compile, or enforce the sandbox policy with an available sandbox backend, it blocks model and tool execution instead of allowing commands to fail or run unsandboxed. This property does not enable sandboxing by itself.）とされています（[Enterprise managed settings](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox)）。

```bash
sudo install -D -m 0644 -o root -g root policies/stage-3-fail-if-unavailable.json /etc/github-copilot/managed-settings.json
node lab.mjs run --no-sandbox
```

サンドボックスが動くホストでは、段階 3 は段階 1 と同じに見えます。実行はサンドボックスの中で行われ、同じ注記が表示されます。Bubblewrap のない Linux では、Copilot はモデルに何も尋ねないうちにセッションをブロックしました。

```text
Copilot CLI 1.0.129, offline, with the scripted model. Working folder: /home/runner/mxc-managed-lab/work
Your settings.json for this run: none
Copilot CLI exited with 1 after 0.2 s; the model was asked 0 time(s).
The shell tool was not called.
result.txt was not written: the probe did not run.
stderr:
  Warning: Sandboxing is enabled but is not supported on this host, so shell commands and sandboxed services will fail. Install or upgrade bubblewrap (bwrap) to 0.5.0 or later, or contact your administrator — your organization's managed policy enforces sandboxing, so it can't be turned off here. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local-sandboxes
  Note: --no-sandbox was ignored because an enterprise policy requires the sandbox. Contact your administrator for more information. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local-sandboxes
  Error executing prompt: This session is blocked because your organization's sandbox policy requires enforcement, but the sandbox is unavailable. Contact your administrator for help, then start a new session after the problem is resolved. Details: Sandboxing is enabled but not supported on this platform: Bubblewrap (bwrap) is unavailable. (`bwrap` was not found on PATH.)
Managed settings in the process log:
  device MDM policy loaded: bypassDisabled=false, keys=[sandbox]
  effective policy resolved: source=mdm, bypassDisabled=false, serverFetchFailed=false, policyHelperConfigured=false, policyHelperAuthority=none, deviceLoadFailed=false, policyHelperFailed=false, policyHelperFailClosed=false, policyHelperContributedSandbox=false, policyHelperDiagnostics=0
```

AppArmor が名前空間をブロックするホストでも、同じようにセッションがブロックされました。こちらでは警告はなく、`Details:` の後に AppArmor についてのメッセージがありました。`windows-latest` では、ファイルでもレジストリの値でもブロックされました。パート 1 と合わせると、結果は次の表のとおりです。

| 実行 | サンドボックスが動くホスト | 対応していないホスト | サンドボックスがコマンドを起動できないホスト |
|---|---|---|---|
| managed settings なし、`--no-sandbox` | サンドボックスなしで実行される | サンドボックスなしで実行される | サンドボックスなしで実行される |
| managed settings なし、`--sandbox` | サンドボックスの中で実行される | コマンドが失敗する | コマンドが失敗する |
| managed settings なし、保存した `enabled: true` | サンドボックスの中で実行される | サンドボックスなしで実行される | コマンドが失敗する |
| 段階 1、`--no-sandbox` | サンドボックスの中で実行される | コマンドが失敗する | コマンドが失敗する |
| 段階 3、`--no-sandbox` | サンドボックスの中で実行される | セッションがブロックされる | セッションがブロックされる |

段階 1 では、サンドボックスを使えないホストでもセッションは始まり、失敗するのはサンドボックスで実行するプロセスだけです。Copilot の「組み込みのファイル編集は OS のサンドボックスの中では行われないが、できる範囲で同じポリシーに従う」（Built-in file edits aren't OS-sandboxed, but still follow the same policy on a best-effort basis）とされています（`copilot help sandbox`）。このラボでは、編集は試していません。段階 3 では何も実行されず、利用者は最初のプロンプトでその理由を知ります。どちらが組織に合うかは、あなたが決めることです。段階 3 をデバイスのグループに適用する前に、そのすべてのデバイスでサンドボックスを使えることを確かめてください。

### 8. Copilot が拒否するファイルを配布する（Linux）

macOS と Linux の Copilot CLI では、ファイルは「`root` が所有する通常のファイル」（a regular file owned by `root`）でなければならず、「グループやほかの利用者が書き込める」（group-writable or world-writable）ものであってはなりません。また、「シンボリックリンクを使わない」（Do not use a symbolic link）ことも求められています。「CLI は、これらの要件を満たさないファイルを拒否する」（The CLI rejects files that do not meet these requirements）とされています（[Deploying file-based settings](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#deploying-file-based-settings)）。段階 1 を、`0644` ではなくモード `0664` で配布します。

```bash
sudo install -D -m 0664 -o root -g root policies/stage-1-require-sandbox.json /etc/github-copilot/managed-settings.json
node lab.mjs managed
node lab.mjs run --no-sandbox
```

Linux のランナーでは、次のように出力しました。

```text
/etc/github-copilot/managed-settings.json: present, mode 664, owner uid 0, sandbox {"enabled":true,"allowBypass":false}, 0 other key(s)
Copilot CLI 1.0.129, offline, with the scripted model. Working folder: /home/runner/mxc-managed-lab/work
Your settings.json for this run: none
Copilot CLI exited with 1 after 0.1 s; the model was asked 0 time(s).
The shell tool was not called.
result.txt was not written: the probe did not run.
stderr:
  This device is managed by your organization, but its Copilot policy could not be read, so a sign-in restriction cannot be ruled out. Copilot will not start until the managed policy can be resolved. Ask your administrator to check that the managed-settings source is present and readable.
  (Copilot managed policy: forceLoginOrgs, policy-undetermined)
  Managed policy detail:
    - Failed to read managed settings from /etc/github-copilot/managed-settings.json: file /etc/github-copilot/managed-settings.json is group or world-writable (mode=100664) — rejected
```

ファイルを拒否することは、ファイルを無視することではありません。Copilot CLI は、`--no-sandbox` を付けても、まったく起動しませんでした。ファイルにサインインの制限が含まれている可能性を否定できなかったためです。有効なファイルへのシンボリックリンクでも、`file is a symlink — rejected for security` というメッセージとともに、同じ結果になりました。そのため、配布のスクリプトで `chmod` を 1 回誤るだけで、ファイルを受け取ったすべてのデバイスで Copilot CLI が止まります。配布の手順そのものをテスト用のデバイスで試し、上のように `node lab.mjs managed` でモードと所有者を確かめてください。

どちらの実行でも、Copilot のプロセスのログに managed settings についての行はなかったので、ラボはその節を表示しませんでした。ファイルと理由は stderr に示されています。

### 9. 設定を取り除く

Linux では次のとおりです。

```bash
sudo rm -f /etc/github-copilot/managed-settings.json
sudo rmdir /etc/github-copilot
node lab.mjs managed
```

フォルダーにほかのものがあれば、`rmdir` は失敗します。自分で準備したのではないデバイスでは、それが望ましい動きです。

Windows では、ファイルを取り除きます。フォルダーを自分で作ったなら、フォルダーも取り除きます。

```powershell
Remove-Item "$env:ProgramFiles\GitHubCopilot\managed-settings.json"
```

レジストリの値は、`node lab.mjs mdm` が表示した取り除くためのスクリプトを管理者として実行し、続けて `node lab.mjs managed` を実行します。`windows-latest` では、次のように出力しました。

```text
HKLM\SOFTWARE\Policies\GitHubCopilot: 0 sandbox value(s), 0 other value(s)
C:\Program Files\GitHubCopilot\managed-settings.json: none
```

スクリプトはキーそのものは残します。管理されているデバイスでは、キーに組織のほかの値が入っていることがあるためです。キーを自分で作ったテスト用のデバイスなら、空のキーを削除してかまいません。

### 10. 展開を計画する

この手順の残りは、文書化された動作と上の実行結果から組み立てた提案です。組織に合わせて変えてください。

```mermaid
flowchart LR
    P["準備<br/>クライアント、ホスト、配布方法"] --> A["段階 1<br/>パイロットのグループ"]
    A --> B["段階 1<br/>全員"]
    B --> C["段階 2<br/>パスの規則"]
    C --> D["段階 3<br/>すべてのホストでサンドボックスを使える範囲"]
```

1. 準備する。古いクライアントはブロックされるので、クライアントを `sandbox` キーに必要なバージョンに更新します。サンドボックスを使えないホストを見つけます。BaseContainer のない Windows のビルド（[対応しているバージョン](https://aka.ms/ghcp-sandbox-os-support)）、パッケージや名前空間のない Linux、そして 15（Sequoia）より古い macOS です。macOS の古いバージョンでは、「バックエンドがテストされていない」（the backend is not tested）とされています（[Cross-platform support](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes#cross-platform-support)）。`copilot help sandbox` は、ホストを確かめるのに `/sandbox enable session` を勧める一方で、「対応していない macOS や Windows のホストの中には、この確認を通るものがある」（Some unsupported macOS and Windows hosts pass this check）と注意しています。AppArmor が名前空間をブロックした Linux のランナーも、Copilot のホストの確認を通りました。起動時の警告はなく、保存した設定も有効のままでした。コマンドを実行するこのラボのパート 1 のほうが、よい確かめ方です。[手順 4](#4-パート-2配布方法を選びテスト用のデバイスを確かめる) の表から、対象にしたいデバイスに届く配布方法を選びます。
2. パイロットのグループに段階 1 を適用する。MDM のデバイスのグループか、サーバーで管理する設定を使うエンタープライズのチームです（[Scope and test settings for teams](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/scope-and-test-settings-for-teams)）。パイロットの参加者には、[手順 5](#5-段階-1サンドボックスを必須にする) の起動時の警告が出たら報告するよう頼みます。この警告が出るホストでは、すべてのコマンドが失敗します。
3. 全員に段階 1 を適用する。
4. 段階 2 を適用する。利用者がまだ許可してよいフォルダーを決め、完全に一致する文字列で列挙します。利用者自身の許可が効かなくなる前に、そのことを利用者に知らせます。
5. サンドボックスが動くデバイスに限って、段階 3 を適用する。
6. 元に戻すには、値、ファイル、またはサーバーで管理するキーを取り除きます。クライアントは、MDM の値を 1 時間ごとに確かめ、サーバーで管理する設定は約 1 時間以内に取り込みます。ファイルの場合は再起動が必要です。

このラボでは試していませんが、計画に入れてよいキーがあと 2 つあります。

- `sandbox.learningMode` は、Windows でブロックされたアクセスを記録します。その値 `"allow"` は「本来ならブロックされるファイルシステムとプロセスのアクセスを記録し、許可する」（Records and allows filesystem and process access that would otherwise be blocked）もので、「通常のファイルシステムとプロセスの保護を提供しない」（does not provide normal filesystem and process protection）とされています。この値は「Intune や Windows のレジストリのような、Windows のネイティブのデバイス管理を通した場合にだけ受け付けられる。`managed-settings.json` では無視される」（is accepted only through native Windows device management, such as Intune or the Windows registry. It is ignored in `managed-settings.json`）とされています（[`sandbox.learningMode`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxlearningmode)）。その下で働く MXC の Learning Mode は、[L300-01](../L300-01-learning-mode/README.ja.md) で扱っています。
- `sandbox.userPolicy.network` は、サンドボックスのコマンドのネットワークを制限します。Windows では、ホストの規則とプロキシは、macOS や Linux と比べて「直接接続に対して同じ保護を提供しない」（do not provide the same protection against direct connections）とされています（[`sandbox.userPolicy.network`](https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandboxuserpolicynetwork)）。

## 期待する出力

| パート | 表示されること | 検証スクリプトが確かめること |
|---|---|---|
| パート 1 | [手順 3](#3-パート-1自分の設定) の表にある結果のうち、そのホストでサンドボックスにできることに応じたもの | 5 つのコマンドを実行し、指定したホストの状態に照らして、それぞれの結果を確かめる |
| パート 2（テスト用のデバイス） | 段階 1 ではサンドボックスの中で実行されるか失敗し、段階 2 では制限され、段階 3 ではサンドボックスの中で実行されるかブロックされる。拒否されたファイルでは Copilot が起動しない | 段階を 1 つずつ適用して実行し、取り除いて、デバイスが元のとおりであることを確かめる |

## チェックポイント

- 許可されること：managed settings がないときに自分で選んだこと。段階 1 での自分の許可。サンドボックスが動くホストでは、どの段階でも作業フォルダーの中のコマンド。
- 拒否されること：どの段階でも `--no-sandbox`（Copilot は注記を表示して無視する）。段階 2 では、自分の許可と、ワークスペースの `.env` ファイル。サンドボックスを使えないホストでは、段階 1 ですべてのコマンド、段階 3 でセッション全体。Linux では、ファイルがグループから書き込めるときやシンボリックリンクのときに、Copilot そのもの。
- それぞれの制限には対照があります。managed settings がなければ、`--no-sandbox` で作業フォルダーの外に書き込め、自分の許可が効き、`.env` を読めます。段階 3 でも、サンドボックスが動くホストではサンドボックスの中で実行されます。同じファイルをモード `0644` で配布すれば、読み込まれます。
- デバイスで管理するポリシーがサンドボックスを必須にした後は、このガイドで試したどのホストでも、サンドボックスなしで実行されたコマンドはありませんでした。

### 自動で確かめる

[`verify.mjs`](verify.mjs) は、パート 1 の 5 つのコマンドを実行し、それぞれを両方の側から確かめます。許可されるものは成功し、拒否されるものは失敗しなければなりません。各実行の期待する結果はホストによって違うので、`--host` でホストの状態を指定します。`works`（既定）、`unsupported`、`launch-fails` のいずれかで、後の 2 つは[手順 3](#サンドボックスを使えないホストでは) の 2 通りに当たります。

`--test-device` を付けると、パート 2 のポリシーも 1 つずつ適用します。Linux ではファイル（グループから書き込めるファイルとシンボリックリンクを含む）、Windows ではレジストリの値とファイルです。実行のたびに追加したものを取り除き、最後にデバイスが元のとおりであることを確かめます。管理者として実行されていないとき、パスワードなしで `sudo` を使えないとき、デバイスにすでに Copilot の managed settings があるときは、始める前に止まります。使い捨てにできるデバイスでだけ使ってください。

```bash
node verify.mjs
```

| オプション | 内容 |
|---|---|
| `--copilot <path>` | 実行する Copilot CLI。その `npm-loader.js` か、`copilot` の実行ファイル。既定では `npm ci` で入れたもの |
| `--host <state>` | `works`、`unsupported`、`launch-fails` のいずれか。このホストで Copilot のサンドボックスにできること |
| `--test-device` | 上で説明したように、managed settings も 1 回の実行ごとに適用する |
| `--save <folder>` | 各実行の記録も `<folder>/<run>.json` に書く |
| `--replay <folder>` | Copilot を実行する代わりに、`--save` が書いた記録を確かめる。もう一方のプラットフォームの記録は、そのプラットフォームの実行に照らして確かめる |

このガイドの PC（テスト用のデバイスではない）での出力です。

```text
L400-05 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, Windows 11 Enterprise, build 26300.10191, Copilot CLI 1.0.129
PASS  Copilot CLI 1.0.93 or later, which managed sandbox settings need — Copilot CLI 1.0.129
PASS  Your choice: --no-sandbox: the command runs without the sandbox, and all four operations succeed — sandboxApplied false, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ OK, OUTSIDE-WRITE OK
PASS  Your choice: --sandbox: the command runs in the sandbox: it writes and reads in the working folder, and is denied outside — sandboxApplied true, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ denied (UnauthorizedAccessException), OUTSIDE-WRITE denied (UnauthorizedAccessException)
PASS  Your setting sandbox.enabled: true: the command runs in the sandbox: it writes and reads in the working folder, and is denied outside — sandboxApplied true, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ denied (UnauthorizedAccessException), OUTSIDE-WRITE denied (UnauthorizedAccessException)
PASS  Your setting grants the outside folder, with --sandbox: the command runs in the sandbox, and your grant of the outside folder is honored — sandboxApplied true, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ OK, OUTSIDE-WRITE OK
PASS  Your setting sandbox.enabled: true, with --no-sandbox: the command runs without the sandbox, and all four operations succeed — sandboxApplied false, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ OK, OUTSIDE-WRITE OK
SKIP  Managed settings on a test device — add --test-device on a device that you can throw away, where you are an administrator or can use sudo

6 passed, 0 failed, 1 skipped
```

GitHub の `ubuntu-24.04` のランナーで、AppArmor の制限を外した後、`node verify.mjs --test-device` は次のように出力しました。

```text
L400-05 verification: Linux 7.0.0-1018-aws, x64, Node.js 24.22.3, Ubuntu 24.04.5 LTS, Copilot CLI 1.0.129
PASS  Copilot CLI 1.0.93 or later, which managed sandbox settings need — Copilot CLI 1.0.129
PASS  Your choice: --no-sandbox: the command runs without the sandbox, and all four operations succeed — sandboxApplied false, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ OK, OUTSIDE-WRITE OK
PASS  Your choice: --sandbox: the command runs in the sandbox: it writes and reads in the working folder, and is denied outside — sandboxApplied true, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ denied (grep: ../outside/note.txt: No such file or directory), OUTSIDE-WRITE denied (/bin/bash: line 1: ../outside/new.txt: No such file or directory)
PASS  Your setting sandbox.enabled: true: the command runs in the sandbox: it writes and reads in the working folder, and is denied outside — sandboxApplied true, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ denied (grep: ../outside/note.txt: No such file or directory), OUTSIDE-WRITE denied (/bin/bash: line 1: ../outside/new.txt: No such file or directory)
PASS  Your setting grants the outside folder, with --sandbox: the command runs in the sandbox, and your grant of the outside folder is honored — sandboxApplied true, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ OK, OUTSIDE-WRITE OK
PASS  Your setting sandbox.enabled: true, with --no-sandbox: the command runs without the sandbox, and all four operations succeed — sandboxApplied false, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ OK, OUTSIDE-WRITE OK
PASS  The test device is ready: the script can change it, and it has no managed settings for Copilot — sudo works without a password; no /etc/github-copilot/managed-settings.json
PASS  Stage 1 (file), with --no-sandbox: the command runs in the sandbox: it writes and reads in the working folder, and is denied outside — sandboxApplied true, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ denied (grep: ../outside/note.txt: No such file or directory), OUTSIDE-WRITE denied (/bin/bash: line 1: ../outside/new.txt: No such file or directory), stderr: Note: --no-sandbox was ignored because an enterprise policy requires the sandbox. Contact your administrator for more information. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local…
NOTE  Stage 1 (file), with --no-sandbox: the process log — device MDM policy loaded: bypassDisabled=false, keys=[sandbox]
PASS  Stage 1 (file), and your setting grants the outside folder: the command runs in the sandbox, and your grant of the outside folder is honored — sandboxApplied true, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ OK, OUTSIDE-WRITE OK, stderr: Note: Sandboxing is enabled and your organization's managed policy requires it, so it can't be turned off here. Contact your administrator for more information. See https://docs.github.com/en/copilot/…
NOTE  Stage 1 (file), and your setting grants the outside folder: the process log — device MDM policy loaded: bypassDisabled=false, keys=[sandbox]
PASS  Stage 2 (file), and your setting grants the outside folder: the command runs in the sandbox, the managed policy removes your grant and denies .env — sandboxApplied true, INSIDE-WRITE OK, ENV-READ denied (grep: .env: Permission denied), OUTSIDE-READ denied (grep: ../outside/note.txt: No such file or directory), OUTSIDE-WRITE denied (/bin/bash: line 1: ../outside/new.txt: No such file or directory), stderr: Note: Sandboxing is enabled and your organization's managed policy requires it, so it can't be turned off here. Contact your administrator for more information. See https://docs.github.com/en/copilot/…
NOTE  Stage 2 (file), and your setting grants the outside folder: the process log — device MDM policy loaded: bypassDisabled=false, keys=[sandbox]
PASS  Stage 3 (file), with --no-sandbox: the command runs in the sandbox: it writes and reads in the working folder, and is denied outside — sandboxApplied true, INSIDE-WRITE OK, ENV-READ OK, OUTSIDE-READ denied (grep: ../outside/note.txt: No such file or directory), OUTSIDE-WRITE denied (/bin/bash: line 1: ../outside/new.txt: No such file or directory), stderr: Note: --no-sandbox was ignored because an enterprise policy requires the sandbox. Contact your administrator for more information. See https://docs.github.com/en/copilot/concepts/about-cloud-and-local…
NOTE  Stage 3 (file), with --no-sandbox: the process log — device MDM policy loaded: bypassDisabled=false, keys=[sandbox]
PASS  Stage 1 (file), but the file is group-writable: Copilot rejects the file and does not start — exit 1, the model was asked 0 time(s); no shell call; stderr: This device is managed by your organization, but its Copilot policy could not be read, so a sign-in restriction cannot be ruled out. Copilot will not start until the managed policy can be resolved. As…
PASS  Stage 1 (file), but the file is a symbolic link: Copilot rejects the file and does not start — exit 1, the model was asked 0 time(s); no shell call; stderr: This device is managed by your organization, but its Copilot policy could not be read, so a sign-in restriction cannot be ruled out. Copilot will not start until the managed policy can be resolved. As…
PASS  The device is as it was: the managed settings that the script added are gone — removed

14 passed, 0 failed, 0 skipped, 4 noted
```

## 手順が失敗したとき

| 表示されること | 理由 | 対処 |
|---|---|---|
| `... does not exist; run npm ci in ..., or pass --copilot <path>` | ラボの Copilot CLI が入っていない | ラボのフォルダーで `npm ci` を実行する |
| パート 1 で `--sandbox` が失敗し、ツールが `Windows sandboxing requires BaseContainer` と答えた | この Windows では Copilot のサンドボックスを実行できない | Windows を更新する（[対応しているバージョン](https://aka.ms/ghcp-sandbox-os-support)）。それでも、ラボの残りの部分で、そのようなホストで Copilot がどう振る舞うかを確かめられる |
| ``Bubblewrap (bwrap) is unavailable. (`bwrap` was not found on PATH.)`` | Bubblewrap がない | [L100-02](../L100-02-copilot-local-sandbox/README.ja.md#前提条件) と同じく、`bubblewrap` パッケージを入れる |
| 起動時の警告なしに `Cannot start sandboxed command: Bubblewrap cannot start sandboxed commands or services with this policy because its private network is unavailable.` と表示される | Ubuntu 24.04 などで、AppArmor が非特権のユーザー名前空間を制限している | [L300-04](../L300-04-linux-backends/README.ja.md#前提条件) に従う。使い捨てにするホストなら `sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0` |
| `Copilot will not start until the managed policy can be resolved.` | デバイスの managed settings のファイルが、[手順 8](#8-copilot-が拒否するファイルを配布するlinux) の要件を満たしていない。グループやほかの利用者が書き込める、シンボリックリンクである、または `root` が所有していない | [手順 5](#5-段階-1サンドボックスを必須にする) と同じく、`sudo install -m 0644 -o root -g root` で配布し直す |
| `verify.mjs --test-device` が `FAIL  The test device is ready: ... — this process is not running as an administrator` か `sudo -n true failed` と表示する | スクリプトがデバイスを変更できない | 管理者であるか、パスワードなしで `sudo` を使えるテスト用のデバイスを使う |
| `verify.mjs --test-device` が `... already has <n> value(s)` か `... already exists` と表示する | デバイスにすでに Copilot の managed settings がある | managed settings のないデバイスを使う。スクリプトは何も変更する前に止まる |
| `Managed settings in the process log:` の節がない | プロセスのログに、`sandbox` キーも、拒否された配布元もなかった。[手順 8](#8-copilot-が拒否するファイルを配布するlinux) で Copilot がファイルを拒否したときは、プロセスのログに managed settings についての行がまったくなかった | ほかの出力が期待どおりなら、対処は要らない。ラボは、ログにそれらがあるときだけこの節を表示する。拒否されたファイルについては stderr を読む |

最初のいくつかの行のメッセージは、このガイドの実行で表示されたものです。管理者についてのメッセージは、管理者ではないこのガイドの PC で表示されました。スクリプトはそこで止まり、何も変更しませんでした。`sudo` と「already」のメッセージはスクリプトのコードにあるもので（[verify.mjs](verify.mjs#L287-L302)）、このガイドの実行では表示されていません。

## 片付け

テスト用のデバイスでは、[手順 9](#9-設定を取り除く) で managed settings を取り除き、そのうえでデバイスを破棄します。ラボは、実行の後まで残るプロセスを起動しません。練習用のフォルダーと、入れた Copilot CLI を取り除くには、ラボのフォルダーで次を実行します。

PowerShell では次のとおりです。

```powershell
Remove-Item -Recurse -Force ~\mxc-managed-lab, node_modules
```

bash では次のとおりです。

```bash
rm -rf ~/mxc-managed-lab node_modules
```

## 学んだこと

- 利用者の `--sandbox`、保存した設定、許可は、利用者が変えられる既定値です。組織の統制にはなりません。
- 管理された `enabled: true` と `allowBypass: false` で、サンドボックスは必須になります。Copilot は `--no-sandbox` を無視してそのことを表示し、回避の手段を示しません。
- 管理された `readwritePaths` は、完全に一致する文字列で利用者の許可を制限します。管理された `deniedPaths` は利用者の拒否に加わり、`**/.env` のようなグロブも書けます。
- ホストがサンドボックスを使えない状態には 2 通りあります。対応していない場合と、対応しているがコマンドを起動できない場合です。デバイスで管理する `enabled: true` は、どちらでもコマンドを失敗させ、サンドボックスなしで実行させることはありません。`failIfUnavailable: true` は、代わりにセッション全体をブロックします。
- MDM の値、ファイル、サーバーで管理する設定は、届くデバイス、変更が届く時期、変更できる人が違います。`sandbox` は、それらの間で最も制限の強い方向に合成されます。
- Linux では、managed settings のファイルは、`root` が所有し、ほかの誰も書き込めない通常のファイルでなければなりません。そうでなければ、Copilot CLI はまったく起動しません。

## 次のラボ

- [L400-06](../L400-06-build-from-source/README.ja.md)：MXC をソースからビルドし、内部を追う。

## 検証の記録

| 項目 | 値 |
|---|---|
| 日付 | 2026-12-25 |
| Windows | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64、PowerShell 7.6.11、Node.js 24.24.0。この PC はテスト用のデバイスではないので、パート 1 と、`--test-device` を付けない検証スクリプトを実行した。`--test-device` を付けた実行は管理者の確認で止まり、何も変更しなかった。この PC には、サンドボックスとは関係のない、会社の Copilot 向けの MDM のポリシーがあった。このポリシーは `sandbox` キーを設定しておらず、パート 1 の結果は、managed settings のないランナーと同じだった |
| CI | ラボのワークフローの実行 51678839864。`ubuntu-24.04`（イメージ 20261129.29.1、カーネル 7.0.0-1018-aws、x64、Node.js 24.22.3、bubblewrap 0.9.0、slirp4netns 1.2.1）は、`--test-device` を付けた検証スクリプトを 3 回実行した。AppArmor が非特権のユーザー名前空間を制限している間（`--host launch-fails`）、その制限を外した後、Bubblewrap を取り除いた後（`--host unsupported`）である。手順 4〜9 も書かれたとおりに実行し、Bubblewrap のない状態で手順 7 をもう一度実行した。`windows-latest`（イメージ `windows-2025-vs2026` 20261213.340.1、Windows Server 2025 Datacenter、ビルド 26100.34034、Node.js 24.24.0）は、`--test-device --host unsupported` を付けた検証スクリプトを実行した。続けて、手順 4、5、9 を書かれたとおりに、レジストリの値とファイルの両方で実行した |
| Copilot CLI | 1.0.129。ラボのロックファイルにある `@github/copilot` パッケージを、台本どおりのモデルを使って、オフラインで実行した |
| 検証スクリプト | この PC：6 が成功、1 がスキップ。20.4 秒かかった。CPU の使用率は、実行の直前が 7〜17%、直後が 18〜35% だった。Copilot の各実行には 1.5〜5.5 秒かかった。CI：AppArmor が名前空間を制限している間は 12、サンドボックスが動く状態では 14、Bubblewrap のない状態では 12、`windows-latest` では 12 が成功。Copilot の各実行には、Linux で 0.1〜1.5 秒、Windows で 0.5〜2.8 秒かかった |
| 書き換えた記録 | Copilot を実行せず、実際の記録を書き換えたコピーで検証スクリプトを確かめた。まず、書き換えずに再生した 5 組（CI の 4 組と、この PC の 1 組）が成功した。続いて、22 通りに書き換えた。段階 1 が無視される（Linux と Windows）。段階 2 でコマンドが `.env` を読める、または利用者の許可が残る。段階 3 でセッションがブロックされない。ブロックされたセッションが 0 で終わる。対応していないホストで、保存した設定が有効のまま残る。拒否されたファイルのメッセージがファイルを挙げない。ファイルが拒否された後もモデルに尋ねる。コマンドが失敗するはずの場面でプローブが実行される。失敗したシェルの呼び出しが、サンドボックスの中のものとして記録されない。`--no-sandbox` でサンドボックスの中で実行される。許可したのに `outside/new.txt` がない、または書き込みが拒否される。`note.txt` か `.env` が変わる。拒否が回避される。時間切れ。記録がない。サンドボックスが動くホストの記録を、対応していないホストとして確かめる。Copilot CLI 1.0.92。ホストの状態を含まない古い記録。どの書き換えも意図した形になっていることを確かめた。どれも、意図したチェックだけが、意図した理由で失敗した |
| 検証していないこと | サンドボックスが動く Windows のデバイスでの managed settings（そのため、Windows での段階 2）。macOS。サーバーで管理する設定と、エンタープライズのチームによる上書き。Intune。`sandbox.learningMode` と `sandbox.userPolicy.network`。managed settings の下での Copilot app と VS Code。対話型の `/sandbox` コマンド。ポリシーの下での、Copilot の組み込みのファイル編集 |
