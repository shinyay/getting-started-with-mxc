# 講師用ガイド

[English](facilitator-guide.en.md) | 日本語

> **読者：** 本ガイドのラボをグループで実施する人 · **読む時間：** 約 25 分 · **根拠：** MXC v1.3.0（2026-12-19 リリース）と、2026-12-23 から 2026-12-27 までの各ラボの検証の記録

このページは、[ハンズオンラボ](README.ja.md)をワークショップとして実施するためのガイドです。グループに合ったラボを選び、PC を準備し、当日を進め、最後に[理解度チェック](quizzes/ja/README.md)で締めくくるまでを扱います。手順は、実際に実行したときの出力とともに、各ラボの README にあります。このページでは、その周りで講師に必要なことを補います。[ワークショップのスライド](../slides/README.ja.md)はこのページの流れに沿っており、スピーカーノートでこのページの該当する節を示します。スライドは、2026-12-23 から 2026-12-26 までの検証の記録に基づいています。

このページのコースと時間は、まだグループで試していません。[学習パス](../docs/ja/00-learning-paths.md)と各ラボの README をもとにしており、それぞれの時間をどこで測ったかは、README の検証の記録にあります。当てにする前に、リハーサルをしてください。

## コースを選ぶ

### 役割別のコース

どのコースも、[役割別のパス](../docs/ja/00-learning-paths.md#役割別のパス)の 1 つに沿っています。2 列目の文書はワークショップの前に読んでもらい、集まった時間はラボに充てましょう。

| コース | 事前に読む文書 | ラボ（この順に） | ラボの時間 |
|---|---|---|---|
| 入門（MXC が初めてのすべての人向け） | [01](../docs/ja/01-what-is-mxc.md)、[02](../docs/ja/02-core-concepts.md)、[05](../docs/ja/05-setup.md) | Windows で [L100-01](L100-01-run-with-wxc-exec/README.ja.md)、続いて [L100-02](L100-02-copilot-local-sandbox/README.ja.md) か [L100-03](L100-03-sdk-quickstart/README.ja.md) | 60〜75 分 |
| GitHub Copilot の利用者 | [01](../docs/ja/01-what-is-mxc.md)、[06](../docs/ja/06-github-copilot-and-mxc.md) | [L100-02](L100-02-copilot-local-sandbox/README.ja.md)、続いて [08](../docs/ja/08-security-model.md) についてのディスカッション | 30 分 |
| アプリ開発者 | [02](../docs/ja/02-core-concepts.md)、[05](../docs/ja/05-setup.md) | [L100-03](L100-03-sdk-quickstart/README.ja.md)、[L200-01](L200-01-filesystem-policy/README.ja.md)、[L200-02](L200-02-network-policy/README.ja.md)、[L200-04](L200-04-ways-to-run/README.ja.md)、[L200-05](L200-05-pre-run-checks/README.ja.md) | 250 分 |
| AI エージェントの開発者 | [02](../docs/ja/02-core-concepts.md)、[05](../docs/ja/05-setup.md) | [L100-03](L100-03-sdk-quickstart/README.ja.md)、[L200-04](L200-04-ways-to-run/README.ja.md)、[L300-02](L300-02-isolation-session/README.ja.md)、[L300-03](L300-03-wslc/README.ja.md)、[L400-01](L400-01-agent-tool-sandbox/README.ja.md)、[L400-02](L400-02-mcp-server-sandbox/README.ja.md)、[L400-03](L400-03-credential-proxy/README.ja.md) | 325 分 |
| セキュリティエンジニア | [08](../docs/ja/08-security-model.md) | [L200-02](L200-02-network-policy/README.ja.md)、[L200-03](L200-03-ui-policy/README.ja.md)、[L300-01](L300-01-learning-mode/README.ja.md)、[L400-03](L400-03-credential-proxy/README.ja.md) | 205 分 |
| プラットフォームと CI のエンジニア | [03](../docs/ja/03-choosing-containment.md)、[05](../docs/ja/05-setup.md) | [L300-04](L300-04-linux-backends/README.ja.md)、[L300-05](L300-05-policy-tests/README.ja.md)、[L400-06](L400-06-build-from-source/README.ja.md) | 180 分 |
| IT 管理者 | [01](../docs/ja/01-what-is-mxc.md)、[07](../docs/ja/07-enterprise-governance.md) | [L400-05](L400-05-copilot-managed-settings/README.ja.md)、続いて [08](../docs/ja/08-security-model.md) と [14](../docs/ja/14-roadmap-and-future.md) についてのディスカッション | 45 分 |
| エキスパートとコントリビューター | [アーキテクチャ 01〜13](../docs/ja/architecture/01-overview-and-layers.md) | [L400-04](L400-04-dev-json-api/README.ja.md)、[L400-06](L400-06-build-from-source/README.ja.md)、[L400-07](L400-07-windows-sandbox/README.ja.md)、[L400-08](L400-08-microvm-hyperlight/README.ja.md) | 240 分 |

ラボの時間は、各ラボの README にある所要時間を合計したものです。README の所要時間は、準備ができたホストで 1 人が進める場合の目安なので、導入、休憩、質疑の時間を加えてください。4 つのラボでは、Rust の最初のビルドにも時間がかかります。L400-01 で約 25 分、L400-02、L400-03、L400-04 でそれぞれ約 5 分です。L100-01 は Windows でしか実行できないので、Linux では入門のコースを L100-03 から始めてください。

SDK を使うラボは、どれも TypeScript、C#、Rust で同じことをするので、参加者は言語を 1 つ選べます。TypeScript にはビルドの手順がなく、Node.js が `.ts` ファイルを直接実行します（[L100-03](L100-03-sdk-quickstart/README.ja.md#前提条件)）。初回にいちばん時間がかかるのは Rust です。

Windows と Linux の両方で実行するラボでは、Windows の参加者と Linux の参加者を組にして、出力を比べてもらいましょう。同じポリシーからは同じ結果が出ますが、メッセージは異なります。Windows では `Access is denied.` になり、Linux では、ファイルがない、または読み取り専用だというメッセージになります（[L300-05](L300-05-policy-tests/README.ja.md#学んだこと)）。

### ラボごとに必要なもの

どのラボでも、検証スクリプトに Node.js 22 以降が必要です（[始める前に](README.ja.md#始める前に)）。ラボの「前提条件」がそれより新しい版を求めていれば、その版を使います。SDK を使うラボには、どれも npm、NuGet、crates.io のパッケージと、各言語のツールも必要です（[L100-03 の前提条件](L100-03-sdk-quickstart/README.ja.md#前提条件)を参照）。詳しくは、各ラボの「前提条件」の節にあります。

| ラボ | 所要時間 | ホスト | ほかに必要なもの | 管理者か root の権限 |
|---|---|---|---|---|
| [L100-01](L100-01-run-with-wxc-exec/README.ja.md) | 約 30 分 | ProcessContainer を使える Windows 11 | リリースの `wxc-exec.exe` | 不要 |
| [L100-02](L100-02-copilot-local-sandbox/README.ja.md) | 約 30 分 | Copilot のサンドボックスが動く Windows か Linux | Copilot を使えるアカウントでサインインした GitHub Copilot CLI。Linux では、`bwrap` 0.5.0 以降、`slirp4netns`、ネットワークのツール。手順 4 でプレミアムリクエスト 1 回と AI クレジットを使う（本ガイドでは 1 回の実行につき 1.7〜8.7） | 不要 |
| [L100-03](L100-03-sdk-quickstart/README.ja.md) | 約 45 分 | ProcessContainer を使える Windows 11、または Bubblewrap 0.5.0 以降のある Linux | なし | 不要 |
| [L200-01](L200-01-filesystem-policy/README.ja.md) | 約 60 分 | L100-03 と同じ。パート 3 は Windows のみ | なし | 不要 |
| [L200-02](L200-02-network-policy/README.ja.md) | 約 60 分 | L100-03 と同じ。ステップ 9 は Linux のみ。Linux では `slirp4netns` とネットワークのツール | `1.1.1.1` のポート 443 と 80、`1.0.0.1`、`one.one.one.one`、`example.com`、`github.com` のポート 443 への直接の接続 | 不要 |
| [L200-03](L200-03-ui-policy/README.ja.md) | 約 45 分 | ProcessContainer を使える Windows 11。デスクトップにサインインした状態 | `wxc-exec.exe` と .NET 8 SDK 以降。ラボはクリップボードのテキストを置き換える | 不要 |
| [L200-04](L200-04-ways-to-run/README.ja.md) | 約 45 分 | L100-03 と同じ。ステップ 7 と 12 は Windows のみ | `PATH` の通った Node.js（C# と Rust でも必要） | 不要 |
| [L200-05](L200-05-pre-run-checks/README.ja.md) | 約 40 分 | L100-03 と同じ。パート 2 は Windows のみ | 手順 4 には `wxc-exec.exe` か `lxc-exec` | 不要 |
| [L300-01](L300-01-learning-mode/README.ja.md) | 約 60 分 | ProcessContainer とネイティブの拒否のキャプチャを使える Windows | 手順 5 には `wxc-exec.exe` | 不要 |
| [L300-02](L300-02-isolation-session/README.ja.md) | 約 45 分 | IsolationSession を使える Windows。デスクトップにサインインした状態 | 手順 4 には `wxc-exec.exe` | ラボが残す隠しフォルダーを削除するときだけ |
| [L300-03](L300-03-wslc/README.ja.md) | 約 45 分 | WSL 3.0.5 以降のある Windows | WSLc のファイルがそろった `wxc-exec.exe`、そのセットアップのコマンドが取得する 2 つのイメージ、手順 9 のための `1.1.1.1` のポート 443 | 不要 |
| [L300-04](L300-04-linux-backends/README.ja.md) | 約 45 分 | Bubblewrap 0.5.0 以降がある Linux。パート 3 には `slirp4netns` とネットワークのツール | LXC には、使い捨てにできるホストで、LXC 5.0 以降（`lxc-net` を含む）、`udhcpc` のある BusyBox、コンテナーの root に割り当てるホストの ID の範囲、ほかのユーザーが入って読めるラボのフォルダー、初回の実行時のインターネットへの接続 | パッケージと AppArmor の設定に `sudo`。LXC は root で、使い捨てにできるホストでだけ実行する |
| [L300-05](L300-05-policy-tests/README.ja.md) | 約 45 分 | ProcessContainer を使える Windows 11、または Bubblewrap のある Linux | `1.1.1.1` のポート 443 と 80、`1.0.0.1` のポート 443 への直接の接続 | パッケージか AppArmor の設定のときだけ |
| [L400-01](L400-01-agent-tool-sandbox/README.ja.md) | 約 60 分。Rust の最初のビルドに、さらに約 25 分 | L300-05 と同じ | `example.com` のポート 443。C# と Rust のビルドが Copilot のランタイムをダウンロードする GitHub。C# には .NET 10 SDK。任意の手順 8 では、実際の Copilot のモデルを使う | パッケージか AppArmor の設定のときだけ |
| [L400-02](L400-02-mcp-server-sandbox/README.ja.md) | 約 45 分。Rust の最初のビルドに、さらに約 5 分 | L300-05 と同じ | `example.com` のポート 443 | パッケージか AppArmor の設定のときだけ |
| [L400-03](L400-03-credential-proxy/README.ja.md) | 約 40 分。Rust の最初のビルドに、さらに約 5 分 | L300-05 と同じ。加えて curl 8.3.0 以降 | ホスト自身のループバックのみ | パッケージか AppArmor の設定のときだけ |
| [L400-04](L400-04-dev-json-api/README.ja.md) | 約 30 分。Rust の最初のビルドに、さらに約 5 分 | ProcessContainer を使える Windows 11 | なし | 不要 |
| [L400-05](L400-05-copilot-managed-settings/README.ja.md) | 約 45 分。そのうち 30 分はテスト用のデバイスでの作業 | Windows 11 か Linux。パート 2 は、使い捨てにできるテスト用のデバイスで | Node.js 24 以降と npm。npm が、ラボのフォルダーに Copilot CLI 1.0.129 を入れる。Windows では、Copilot CLI に必要な PowerShell 6 以降。サインインも AI クレジットも不要。Copilot CLI はラボの台本どおりのモデルで動く | パート 2：テスト用のデバイスでの管理者か `sudo` |
| [L400-06](L400-06-build-from-source/README.ja.md) | 約 90 分 | パート 1〜3 は Ubuntu 24.04、パート 4 は Windows 11 x64 | Ubuntu では、ラボの `apt` のパッケージ、rustup で入れた Rust、.NET 8 SDK 以降。Windows では Git と、MSVC のビルドツールを含む Rust と .NET 10 SDK。Windows でビルドする代わりに、Actions を有効にしたこのリポジトリのフォークでビルドしてもよい。MXC をクローンするための GitHub と、約 6 GB の空きディスク | `apt` に `sudo` |
| [L400-07](L400-07-windows-sandbox/README.ja.md) | 約 60 分 | Windows Sandbox を使える Windows 11 Pro、Enterprise、Education | リリースと同じく、`wxc-windows-sandbox-daemon.exe` と `wxc-windows-sandbox-guest.exe` が同じフォルダーにある `wxc-exec.exe`。ほかの Windows Sandbox が動いていないこと | Windows Sandbox を有効にするとき。再起動も必要 |
| [L400-08](L400-08-microvm-hyperlight/README.ja.md) | 約 60 分 | ハイパーバイザーが動いている x64 の Windows 11 | 同じフォルダーに `aci-edge-sandboxes` がある `wxc-exec.exe`、`mcr.microsoft.com` と `ghcr.io` からのダウンロード | ハイパーバイザーが動いていない場合に、Windows ハイパーバイザー プラットフォームを有効にするとき |

## 準備する

### 数週間前：PC を確かめる

参加者には、ワークショップで使うラボと自分が使う言語を指定して、このリポジトリのクローンで準備状況の確認を実行し、そのレポートを送ってもらいます。

```sh
node .github/skills/mxc-lab-readiness/scripts/readiness.mjs --lab L100-01,L100-03 --sdk typescript
```

この確認はホストを読み取るだけで、サンドボックスを起動せず、何も変更しません。レポートには、ユーザー名とコンピューター名の代わりに `<user>` と `<computer>` が表示され、プロファイルのパスも表示されないので、参加者はそのまま共有できます。選んだラボのどれにも準備が要らなければ終了コード 0 で、準備が要るラボがあれば 1 で終わります。MXC の実行ツールをインストールした後は `--probe` を、日本語のレポートには `--lang ja` を、スクリプトでレポートを集めるには `--json` を加えます（[mxc-lab-readiness](../.github/skills/mxc-lab-readiness/SKILL.ja.md)）。この確認は Agent Skill でもあるので、PC の準備ができているかを参加者が尋ねると、GitHub Copilot などの AI エージェントが実行できます。

そのうえで、レポートだけでは決まらないことを決めておきます。

- **VM の PC。** 3 つのラボが VM を起動します。[L300-03](L300-03-wslc/README.ja.md) はコンテナーを WSL のユーティリティ VM で実行します（[アーキテクチャ 06](../docs/ja/architecture/06-wslc.md#1-回の実行すべてを-1-つのプロセスの中で行う)）。[L400-07](L400-07-windows-sandbox/README.ja.md) は Windows Sandbox を、[L400-08](L400-08-microvm-hyperlight/README.ja.md) は MicroVM と Hyperlight のマイクロ VM を起動します。本ガイドが Linux のラボを実行した WSL2 の Ubuntu も VM です。クラウド PC のように、参加者の PC そのものが VM の場合は、入れ子の仮想化が必要です。それぞれの文書は、次のように書いています。「仮想マシンを使っている場合は、入れ子の仮想化を有効にする必要がある」（[Windows Sandbox のインストール](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-install)）。「仮想マシンで入れ子の仮想化が有効になっていることを確かめる必要がある」（[WSL の FAQ](https://learn.microsoft.com/en-us/windows/wsl/faq#can-i-run-wsl-2-in-a-virtual-machine-)）。「仮想化されたホストでは、入れ子の仮想化も使えなければならない」（[nvx.md L21-L24](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L21-L24)）。
- **管理者が必要な変更。** 許されている範囲で、PC を管理する人に当日より前に済ませてもらいます。ツールとパッケージのインストールと、L400-07 のための Windows Sandbox、L400-08 のための Windows ハイパーバイザー プラットフォームの有効化です。どちらの有効化にも再起動が要ります。Ubuntu 24.04 以降では、Bubblewrap に必要な非特権ユーザー名前空間を AppArmor が制限しています。MXC のメッセージは、そのプログラムにユーザー名前空間を許す AppArmor のプロファイルを用意するか、使い捨てにできるホストでこの設定を解除するかを提案します。本ガイドが試したのは後者だけで、GitHub のランナーで試しました。なお、WSL2 の Ubuntu 24.04 には、この設定がありません（[L300-04](L300-04-linux-backends/README.ja.md#前提条件)）。グループで行うなら、WSL2 の Ubuntu か使い捨ての VM を使えば、この問題は起きません。
- **使い捨てにできるホスト。** L300-04 の LXC のパートと L400-05 のパート 2 は、root か管理者としてホストを変更します。終わったら破棄する VM を割り当てるか、CI の実行結果で見せてください。本ガイドでは、L400-05 のパート 2 は GitHub のランナーでだけ実行しました（[CI](README.ja.md#ci)）。LXC は CI のほかに WSL2 でも 1 回実行し、そのときは root で LXC を入れて、終わった後に外しました（[L300-04](L300-04-linux-backends/README.ja.md#検証の記録)）。組織がすでに管理しているデバイスは、L400-05 に決して使わないでください（[L400-05](L400-05-copilot-managed-settings/README.ja.md#前提条件)）。
- **ネットワーク。** 各ラボに必要な接続先は、上の表にあります。SDK を使うラボはパッケージもダウンロードし、イメージやランタイムをダウンロードするラボもあります。本ガイドでは、プロキシの内側にあるホストは試していません。これらの接続先を遮断するプロキシやファイアウォールの内側では、成功するはずの手順が、MXC とは関係のない理由で失敗します（[L200-02](L200-02-network-policy/README.ja.md#前提条件)）。ネットワークの担当者に早めに相談するか、それらの手順を省いてください。
- **GitHub Copilot。** L100-02 では、手順 4 を実行する参加者ごとに、Copilot へのサインインと AI クレジットが必要です。それが難しい場合は、手順 4 をプロジェクターで 1 回だけ実行して見せ、ほかの手順を参加者に進めてもらいます。

### 1 週間前：インストールとビルド

当日より前に、すべての PC でパッケージをインストールし、プログラムをビルドしておきます。最初のビルドには時間がかかり、ダウンロードも大きいためです。

| ラボ | 時間や容量がかかるもの | 本ガイドで使った PC では |
|---|---|---|
| [L100-03](L100-03-sdk-quickstart/README.ja.md) と、SDK を使うほかのラボ | `npm ci`、.NET の最初のビルド、Rust の最初のビルド | `@microsoft/mxc-sdk` は、インストールすると約 120 MB。Rust の最初のビルドでは、約 160 のクレートをダウンロードしてコンパイルする |
| [L300-03](L300-03-wslc/README.ja.md) | 前提条件にあるとおり、`wxc-exec.exe --setup-wslc` で 2 つのイメージのストアにイメージを入れる | 37.5 秒 |
| [L400-01](L400-01-agent-tool-sandbox/README.ja.md) | どの SDK も Copilot のランタイムを持ち込む | `node_modules` が Windows で 430 MB、Linux で 720 MB。C# のビルド出力が Windows で 797 MB、Linux で 860 MB。WSL2 の `rust/target` が 3.5 GB。WSL2 での Rust の最初のビルドは 24 分 38 秒 |
| [L400-06](L400-06-build-from-source/README.ja.md) | MXC のクローンとそのビルド | 約 6 GB の空きディスク。クローンは 45 MB で、ラボの終わりには 5.3 GB になる。WSL2 での `build.sh` は 183 秒 |
| [L400-08](L400-08-microvm-hyperlight/README.ja.md) | イメージ、テンプレート、ランタイム | ラボをすべて終えた後で、NVX のエージェントの状態のフォルダーが 1,182.2 MiB、Hyperlight のランタイムが 118.6 MiB |

Windows では、Rust のビルドを省けます。ワークフロー [Labs Windows build](../.github/workflows/labs-windows-build.yml) は、すべてのラボの Rust のプログラムを GitHub のランナーでビルドし、アーティファクト `rust-labs-windows` としてアップロードします。GitHub はこれを 14 日間保存し、サイズと SHA-256 は実行の概要に書かれます。SDK を使うラボの検証スクリプトは、`--rust-exe <path>` で、そうしたプログラムを実行します。本ガイドも Windows では、この方法で実行しました。

### 前日：リハーサル

参加者が使う PC の種類ごとに 1 台で、ワークショップで使う各ラボの検証スクリプトを、ラボのフォルダーで実行します。

```sh
node verify.mjs
```

確認ごとに `PASS`、`FAIL`、`SKIP` のいずれかを表示し、最後に集計を表示します。失敗した確認が 1 つでもあれば、終了コード 1 で終わります（[ラボの検証方法](README.ja.md#ラボの検証方法)）。検証スクリプトには Node.js 22 以降が必要で、`npm install` は要りません（[始める前に](README.ja.md#始める前に)）。各ラボの検証の記録にある、本ガイドで使った PC で測った時間は次のとおりです。WSL2 と書いた行のほかは、Windows での時間です。

| ラボ | 測ったもの | 時間 | CPU の負荷 |
|---|---|---|---|
| [L300-02](L300-02-isolation-session/README.ja.md#検証の記録) | 3 つの言語での検証スクリプト | 243 秒 | 記録なし |
| [L300-03](L300-03-wslc/README.ja.md#検証の記録) | 3 つの言語での検証スクリプト | 117 秒 | 実行中に 14〜53% |
| [L300-04](L300-04-linux-backends/README.ja.md#検証の記録) | WSL2 での、3 つの言語の検証スクリプト。プログラムは事前にビルド | 29 秒 | 記録なし |
| [L300-05](L300-05-policy-tests/README.ja.md#検証の記録) | 3 つの言語での検証スクリプト。パッケージはインストール済みで、C# のプログラムは事前にビルドし、Rust のプログラムは CI でビルドしたもの | 75 秒。WSL2 で、ビルドを含めて 124 秒 | 記録なし |
| [L400-01](L400-01-agent-tool-sandbox/README.ja.md#検証の記録) | 検証スクリプト。パッケージはインストール済みで、プログラムは事前にビルド | 601 秒。WSL2 では 953 秒 | Windows で中央値 100% |
| [L400-02](L400-02-mcp-server-sandbox/README.ja.md#検証の記録) | 検証スクリプト。パッケージはインストール済みで、ホストは事前にビルド | 95 秒。WSL2 では 89 秒 | Windows で中央値 100% |
| [L400-03](L400-03-credential-proxy/README.ja.md#検証の記録) | 検証スクリプト | 125 秒 | 92.5〜100% |
| [L400-04](L400-04-dev-json-api/README.ja.md#検証の記録) | 検証スクリプト | 19 秒 | 実行前に 0〜33% |
| [L400-05](L400-05-copilot-managed-settings/README.ja.md#検証の記録) | 検証スクリプト | 20.4 秒 | 実行前に 7〜17% |
| [L400-06](L400-06-build-from-source/README.ja.md#検証の記録) | WSL2 での検証スクリプト | 410 秒。それより前の実行では 102 秒 | 55〜96%。前の実行では 16〜55% |
| [L400-07](L400-07-windows-sandbox/README.ja.md#検証の記録) | PowerShell 7 での手順 1〜4。VM が起動しないよう、スロットを押さえたまま | 67.4 秒 | 手順の前に 42〜55% |
| [L400-07](L400-07-windows-sandbox/README.ja.md#検証の記録) | 手順 5。VM での 1 回の実行と、検証スクリプト | 77.7 秒 | 実行前に 44〜63% |
| [L400-08](L400-08-microvm-hyperlight/README.ja.md#検証の記録) | PowerShell 7 でのすべての手順。NVX の状態も Hyperlight のランタイムもない PC で | 290.0 秒。同じ条件の 2 回目は 239.8 秒 | 手順の前に 21〜91%。2 回目の前は 32〜78% |

時間に左右される手順の前には、負荷を測ります。Windows では `Get-Counter '\Processor(_Total)\% Processor Time'` を、Linux では `vmstat 5` を使います。`vmstat` の `id` の列が、アイドルの割合です。本ガイドで使った PC では、ほかのプログラムが CPU を 95〜100% に保っていた間に、ふだんは成功する確認が失敗しました。

- L200-01 を Linux で実行したとき、TypeScript の SDK が 5 秒の制限で行う `bwrap --version` の確認が、タイムアウトしました（[L200-01](L200-01-filesystem-policy/README.ja.md#検証の記録)）。
- L200-02 のステップ 16 と L200-04 のステップ 10 が、時間内に終わりませんでした（[L200-02](L200-02-network-policy/README.ja.md#検証の記録)、[L200-04](L200-04-ways-to-run/README.ja.md#検証の記録)）。
- L400-01 のエージェントのターンが 5 分以内に終わらず、L400-02 では、サーバーの終了を MXC が最大 81 秒遅れて報告しました（[10 トラブルシューティング](../docs/ja/10-troubleshooting.md#遅い実行タイムアウト終わらない実行)）。

ワークショップの間は、重いプログラムを閉じ、PC のほかのジョブを止めておきましょう。

## ワークショップを進める

### 用語から始める

最初の数分は、どのラボでも使う用語の説明に充てます（[02 基本概念](../docs/ja/02-core-concepts.md)）。

- **ホストアプリ**は、MXC に実行を頼む、信頼できるアプリです。**ワークロード**は、コンテナーの中で動くコマンドです。
- **ポリシー**は、ワークロードが使ってよいものを定めます。それ以外はすべて拒否されます。これが既定で拒否です。
- **バックエンド**は、OS が提供するしくみでポリシーを強制します。`process` のインテントでは、Windows で ProcessContainer、Linux で Bubblewrap、macOS で Seatbelt です。バックエンドは、強制できないリクエストを、何も起動しないうちに拒否できます。

続いて、どのラボも守るルールを 1 つ伝えます。両方の側を確かめる、というルールです。ポリシーが許可することは動き、拒否することは想定どおりの理由で失敗しなければなりません。読み取りは、ファイルがないからではなく、アクセスが拒否されたから失敗する必要があります（[03 封じ込め方式の選び方](../docs/ja/03-choosing-containment.md#実行時に確かめ両方の側をテストする)）。

### ラボの進め方：予想し、実行し、比べる

ラボの手順ごとに、次のように進めます。

1. **予想する。** 参加者がコマンドを実行する前に、何が起きるかを尋ねます。許可されるか拒否されるか、どのメッセージや終了コードになるかです。
2. **実行する。** コマンドを実行します。
3. **比べる。** README の出力と比べます。README の出力は、実際に実行したときのものです。時間、ID、パスの違いは想定どおりですが、結果の違いは想定外です。
4. **説明する。** 手順の後にある説明を使って結果を説明し、ポリシーと結び付けます。リクエストのどの行がそれを許可したか、拒否したかです。

ラボの最後には `node verify.mjs` を実行し、許可された結果と拒否された結果を、もう一度確かめます。

<!-- figure:W01 -->
![図 W01：実行する前に結果を予想し、どの結果もポリシーで説明する](../assets/figures/ja/lab-loop.svg)

<details>
<summary>図 W01 の説明</summary>

ラボの手順ごとの進め方を、中央の強調した箱と、その周りを時計回りに回る 4 つの段階で示した図。中央の箱は、どのラボも守るルール「両方の側を確かめる」で、ポリシーが許可すれば動き、拒否すれば想定どおりの理由で失敗することを確かめる。読み取りは、ファイルがないからでなく、アクセスが拒否されたから失敗しなければならない。左上の 1 つ目の段階は「予想する」で、実行する前に、何が起きるかを参加者に尋ねる。許可か拒否か、どのメッセージや終了コードかである。右上の 2 つ目の段階は「実行する」で、その手順のコマンドを README のとおりに実行する。ワークショップの間は、重いプログラムを閉じ、PC のほかのジョブを止めておく。右下の 3 つ目の段階は「比べる」で、README にある、実際に実行したときの出力と比べる。時間、ID、パスの違いは想定どおりで、結果の違いは想定外。違ったら、まず何が失敗したかを見分ける。見分け方は図 F10 にある。左下の 4 つ目の段階は「説明する」で、手順の後の説明で、結果をポリシーと結び付ける。リクエストのどの行が許可したか、拒否したかである。ラボごとに伝える要点は、ガイドの「ラボごとの注意点」の表にある。4 つ目の段階から 1 つ目の段階へ矢印が戻り、次の手順で同じ順に回る。下の帯は、ラボの最後にすることで、node verify.mjs を実行し、許可された結果と拒否された結果を、もう一度確かめる。

</details>
<!-- /figure:W01 -->

### ラボごとの注意点

| ラボ | 伝える要点 | つまずきやすいところ |
|---|---|---|
| [L100-01](L100-01-run-with-wxc-exec/README.ja.md) | リクエストは JSON のファイルで、許可していないものはすべて拒否される。MXC は、強制できないリクエストを、何かを起動する前に拒否する | `wxc-exec.exe` が `PATH` にない。拒否とファイルがないこととが、同じ終了コードになることがある。コードだけでなく理由を尋ねる |
| [L100-02](L100-02-copilot-local-sandbox/README.ja.md) | ポリシーを決めるのは Copilot で、強制するのは MXC。コマンドを実行するかどうかは Copilot の権限チェックが決め、コマンドが届く範囲はサンドボックスが制限する | Windows では、Copilot が **Install the proxy certificate authority?** と尋ねることがある。**2. Continue without installing (Esc)** を選ぶ（[手順 6](L100-02-copilot-local-sandbox/README.ja.md#6-任意対話型のセッションで試す)）。`--allow-all-paths` を付けない `-p` の実行は、MXC に届く前に、Copilot のパスのチェックで止まる |
| [L100-03](L100-03-sdk-quickstart/README.ja.md) | ホストのプログラムがリクエストで実行の内容を記述し、それ以外はすべて拒否される。`process` のインテントは Windows と Linux で同じ結果になり、許可を 1 つ変えると、ちょうど 1 つの結果が変わる | Linux では、`npm ci` が `node-pty` をビルドし、それには Python 3、`make`、C++ のコンパイラーが要る。`npm ci --ignore-scripts` ならビルドしない |
| [L200-01](L200-01-filesystem-policy/README.ja.md) | より具体的なパスの規則が優先され、2 つの一覧に入っているフォルダーには厳しいほうの規則が適用される。Windows では、`enumeratePaths` を使うと、ファイルは読めないまま、フォルダーの一覧を取得できる | Windows で、`SystemRoot` か `LOCALAPPDATA` が抜けた `environment`。`workingDirectory` がない場合、Windows は最初に許可したフォルダーでコマンドを起動し、Linux はプログラムを実行した場所で決まるフォルダーで起動する |
| [L200-02](L200-02-network-policy/README.ja.md) | ネットワークのポリシーがなければ、何も外に出られない。ルールはホスト名ではなくアドレスを指定し、拒否が優先される。ホストが管理するプロキシなら、ホスト名で許可できる | Linux では、ホスト名を使うには DNS のルールが必要で、ブロックされた接続はすぐに失敗せず、タイムアウトまで待つ。Bubblewrap は、ホストのループバックを許可するリクエストを受け付けない |
| [L200-03](L200-03-ui-policy/README.ja.md) | `ui` のセクションがないと、Node.js や PowerShell のように `user32.dll` をインポートするプログラムは `0xC0000142` で失敗するが、`cmd.exe` は動く。`ui.disable: false` が外すのは、このブロックだけ | PowerShell 7 では、この失敗がダイアログとして表示され、実行はタイムアウトまで待つ。先に `SetErrorMode(0x8003)` を呼ぶか、Node.js から実行する。`SendInput` は、ブロックされても成功を報告する |
| [L200-04](L200-04-ways-to-run/README.ja.md) | `run` は最後にすべてを返し、`spawn` はコマンドの実行中にストリームを渡す。タイムアウトしても、それまでの出力は残る。強制終了すると、終了コードは -1 になる | 待った後で出力のストリームを受け取ること。TypeScript と .NET の SDK は例外を投げ、Rust は出力を返さない |
| [L200-05](L200-05-pre-run-checks/README.ja.md) | 実行の前に確かめ、エラーコードを読む。どのエラーコードも、誰が対処すべきかを示す | `probe` は成功したのに、起動時にリクエストが拒否される。`probe` は環境変数を確かめないため。実行ツールの終了コードは、ワークロードの終了コードと重なる |
| [L300-01](L300-01-learning-mode/README.ja.md) | `block` の記録には、失敗した確認が載る。多くの場合、ツールが欲しかったファイルではなく、ツールが一覧を取得したフォルダーが載る。記録が示すのは拒否で、広すぎる許可は決して示さない | `wxc-exec --audit` が提案するポリシーを使うこと。`C:\Users` や `C:\WINDOWS` のようなフォルダーまで許可してしまう。ツールがどこにアクセスするかを見るために使い、ポリシーとしては使わない |
| [L300-02](L300-02-isolation-session/README.ja.md) | コンテナーは、専用のセッションを持つ新しいローカルアカウントで、ネットワークは開いている。MXC はコンテナーの一覧を持たないので、ID は呼び出し側が保持する | リモートの PowerShell やスケジュールされたタスクで実行すること。デスクトップにサインインした状態で実行する。起動したコンテナーごとに、管理者しか削除できない隠しフォルダーが残る |
| [L300-03](L300-03-wslc/README.ja.md) | 外向きの通信を拒否すると、コンテナーは、すでにストアにあるイメージしか使えない。組み込みプロキシは、ポリシーが許可しない通信を 403 で拒否する | イメージを入れていないストアや、ほかの動いているセッションが使っているストア。デーモンは 300 秒アイドルになるまでスロットを保持し、最後のリクエストの 300〜315 秒後に終了する |
| [L300-04](L300-04-linux-backends/README.ja.md) | バックエンドごとに、ワークロードの実行方法が違う。Bubblewrap は自分のユーザーで、LXC は専用のコンテナーの中で root として実行する | Ubuntu 24.04 以降の AppArmor の制限、モードが 750 のホームフォルダー、Docker の `FORWARD DROP` のポリシー |
| [L300-05](L300-05-policy-tests/README.ja.md) | 実行されなかった確認は成功ではなく、終了コード 2 で終わる。MXC は、ほかのバックエンドにフォールバックしない | `1.1.1.1` や `1.0.0.1` に届かないホストでは、それらの確認が実行されなかったと報告される。Git Bash では `whoami: extra operand ‘/user’` になるので、PowerShell を使う |
| [L400-01](L400-01-agent-tool-sandbox/README.ja.md) | コマンドを選ぶのはモデルで、ポリシーを選ぶのはホスト。モデルからシークレットを守れるのは、ファイルのポリシーだけ | 負荷の高い PC。C# のエージェントのターンが 5 分でタイムアウトした。Linux では、Rust のビルドに `pkg-config` と OpenSSL のヘッダーが要る |
| [L400-02](L400-02-mcp-server-sandbox/README.ja.md) | ツールが届く範囲を決めるのは、サーバーのコードではなくポリシー。タイムアウトは、リクエストがブロックされた証拠にならない | サーバーを早く終わらせすぎること。負荷の高い PC では MXC が終了を遅れて報告することがあるので、stdin を閉じて待つ |
| [L400-03](L400-03-credential-proxy/README.ja.md) | ワークロードが受け取るのはプレースホルダーで、ホストのプロキシが、正しい接続先に対してだけ本物のトークンに差し替える。それでも API に対しては、プレースホルダーでトークンのすべての権限を使える | Windows では、既定の環境変数がユーザープロファイルから作られ、そこに保存したトークンも含まれる。ワークロードには専用の `environment` を渡す。サンドボックスの中の curl が 8.3.0 より古い。負荷の高い PC では、1 回の実行に数分かかることがある |
| [L400-04](L400-04-dev-json-api/README.ja.md) | 実験的なバックエンドには、契約 `1.1.0-alpha` と、JSON の外でのオプトインが必要。準備はポリシーを狭めるだけ | オプトインを JSON に書くこと。JSON では不明なフィールドになる。このラボは VM を起動しない |
| [L400-05](L400-05-copilot-managed-settings/README.ja.md) | ユーザーの `--sandbox` は、ユーザーが変えられる既定値。managed settings で `enabled: true` と `allowBypass: false` にすると、サンドボックスが必須になる | 組織が管理するデバイスでパート 2 を実行すること。Linux では、managed settings のファイルが、`root` が所有し、ほかの誰も書き込めない通常のファイルでないと、そのデバイスのすべてのユーザーで Copilot CLI が止まる |
| [L400-06](L400-06-build-from-source/README.ja.md) | デバッグの出力の 1 行はコードの 1 行に対応するが、候補はそれぞれ確かめる。成功したテストが、何も実行していないこともある | 実行ビットのない `./build.sh`。`bash build.sh` を使う。`build.bat` は、オプションのつづりを間違えても 0 を返す |
| [L400-07](L400-07-windows-sandbox/README.ja.md) | MXC は、ネットワークのセクションのように、バックエンドが強制できないものを拒否する。一度に動かせる VM は 1 つだけ。文書と食い違う結果もあり、たとえば `process.env` は届かない | ほかのツールのサンドボックスや、VM のない Windows Sandbox のサーバーが、スロットを使っている。VM を起動する手順の前に毎回確かめ、ほかのツールのサンドボックスは決して閉じない。VM のプロセスが終わるまで、`node lab.mjs clean` は `EBUSY` を報告する |
| [L400-08](L400-08-microvm-hyperlight/README.ja.md) | ゲストに見えるのはマップしたフォルダーだけで、ホストの環境変数は届かない。Hyperlight は SDK ではなく `wxc-exec` で実行し、`process.env` を無視する | `wxc-exec.exe` と同じフォルダーに `aci-edge-sandboxes` フォルダーがない。OpenVMM が受け付けない CPU では、MicroVM は起動しない。2026-12-26 に、GitHub のランナーの 1 台でそうなった |

### うまくいかないとき

1. **どこが失敗したかを見分ける。** リクエストを拒否して、エラーのエンベロープと呼ばれる JSON を 1 行表示した MXC か、`backend_unavailable` や `backend_error` を返したバックエンドか、エンベロープを出さない、コマンドそのものかです（[10 トラブルシューティング](../docs/ja/10-troubleshooting.md#まず何が失敗したかを見分ける)）。
2. **ラボの表を読む。** L300-03〜L400-08 のラボには、本ガイドを書く間に見たメッセージをまとめた「**手順が失敗したとき**」の節があります。
3. **切り分けのスクリプトを実行する。** 保存した出力と終了コードを渡すと、失敗した部分を示し、当てはまる 10 トラブルシューティングの行を一覧にします（[mxc-error-triage](../.github/skills/mxc-error-triage/SKILL.ja.md)）。

   ```sh
   node .github/skills/mxc-error-triage/scripts/triage.mjs --output stderr.txt --exit-code -1
   ```

4. **負荷を確かめる。** リハーサルで成功した確認が失敗したら、負荷を確かめ、PC が空いてからもう一度実行します。
5. **グループの進行を止めない。** PC でラボを実行できない参加者は、ほかの参加者と組むか、README の出力を読んで進めます。確認を GitHub のランナーで実行しているラボなら、最近の CI の実行の出力も使えます。L400-07 の Ubuntu のジョブを除き、各ジョブは検証スクリプトの出力をアーティファクトとしてアップロードし、14 日間保存します。各ワークフローが確かめることは [CI](README.ja.md#ci) にあります。ランナーにない Windows の機能を必要とするラボでは、確認が実行されなかったと報告されます。また、L100-01、L100-02、L200-03 は CI では実行しません。

### 共用の PC での安全対策

- 念のためという理由で、誰かに管理者の権限を与えることはしないでください。ほとんどのラボには不要で、例外は上の表にあります。
- [L100-02](L100-02-copilot-local-sandbox/README.ja.md#6-任意対話型のセッションで試す)：Copilot のプロキシの証明機関をインストールしないでください。Windows では、コンピューター全体のストアに入り、その PC のすべてのユーザーが信頼するようになります。
- [L200-03](L200-03-ui-policy/README.ja.md#前提条件) は、クリップボードのテキストを置き換えます。
- [L300-02](L300-02-isolation-session/README.ja.md#片付け) は、起動したコンテナーごとに、`C:\Users` に隠しフォルダーを残します。誰が削除するかを、事前に決めておいてください。
- [L400-07](L400-07-windows-sandbox/README.ja.md#前提条件)：ゲストは、`wxc-exec.exe` のフォルダーにあるすべてのファイルを読めます。そこには MXC のファイルだけを置いてください。サンドボックスは PC ごとに 1 つだけ実行し、ほかのツールが起動したサンドボックスは決して閉じないでください。ワンショットの実行が VM を起動する前に、MXC は、名前が `WindowsSandbox` で始まるプロセスのうち、自分が起動したと証明できないものが動いていると、起動を拒否します。本ガイドで使った PC では、ほかのツールが `wsb list` を実行した後、Windows Sandbox のサーバーが VM のないまま数分間残りました（[手順が失敗したとき](L400-07-windows-sandbox/README.ja.md#手順が失敗したとき)）。そのため、ラボの間は `wsb` のコマンドを実行しないでください。
- 参加者が Copilot のサンドボックスを実行するシェルの環境変数に、トークンを置かないでください。サンドボックスは、決まったブロックリストにあるものを除いて、シェルの環境変数を引き継ぎます（[L100-02](L100-02-copilot-local-sandbox/README.ja.md#学んだこと)）。MXC 自体は、プログラムの環境変数をワークロードに渡しません。ただし Windows では、既定の環境変数がユーザープロファイルから作られ、そこに保存したトークンも含まれます（[L400-03](L400-03-credential-proxy/README.ja.md#学んだこと)）。

## 締めくくる

### 理解度チェック

[理解度チェック](quizzes/ja/README.md)には、概念のセットと、レベルごとのセットがあります。どの問題も選択肢は 4 つで、どの答えにも、それを説明しているページへのリンクがあります。各レベルの終わりにそのレベルのセットを、短いワークショップの終わりには概念のセットを使います。答えを見せる前に、答えが分かれた問題をペアで話し合ってもらいましょう。

### 片付け

コマンドは、各ラボの「**片付け**」の節にあります。SDK を使うラボは、どれもインストールしたパッケージとビルドの出力を残します。さらに次のものを残すラボもあります。

| ラボ | 残るもの | すること |
|---|---|---|
| [L100-01](L100-01-run-with-wxc-exec/README.ja.md#片付け)、[L200-03](L200-03-ui-policy/README.ja.md#片付け) | `C:\mxc-lab` と `C:\mxc-ui` | 削除する |
| [L100-02](L100-02-copilot-local-sandbox/README.ja.md#片付け) | 練習用のフォルダーと、Copilot のセッションの履歴に残る実行 | フォルダーを削除する |
| [L300-01](L300-01-learning-mode/README.ja.md#片付け) | `--audit` が表示したフォルダーと、その中のトレース | 削除する |
| [L300-02](L300-02-isolation-session/README.ja.md#片付け)、[L300-03](L300-03-wslc/README.ja.md#片付け) | 途中で止めた実行が削除しなかったコンテナー。ID は `workspace\container-id.txt` にある | ワークスペースを削除する前に、プロビジョニングを解除する。コンテナーに届く手段は ID しかないため |
| [L300-02](L300-02-isolation-session/README.ja.md#片付け) | `C:\Users` の隠しフォルダー | 管理者が、一覧を確かめてから削除する |
| [L300-03](L300-03-wslc/README.ja.md#片付け) | 2 つのストアのイメージ。本ガイドで使った PC では、何回か実行した後、ストアのディスクが 231 MB と 168 MB になった | 残しておく。そうすれば、次からの実行でイメージを取得せずに済む |
| [L300-04](L300-04-linux-backends/README.ja.md#片付け) と、ほかの Linux のラボ | 解除した場合は AppArmor の設定。LXC のホストでは、ラボの表にあるファイル | 設定を戻すか、再起動する。LXC のホストは破棄する |
| [L400-01](L400-01-agent-tool-sandbox/README.ja.md#片付け) | 一時フォルダーの中の `l400-01-agent-tool-sandbox` フォルダーにある C# のビルド出力。プログラムを止めた後は、同じ場所に `l400-01-copilot-…` フォルダーも残る。Rust のプログラムが展開した Copilot のランタイムも、バージョンごとのフォルダーに残る | ビルド出力はラボのコマンドで、`l400-01-copilot-…` フォルダーは手で削除する。ランタイムのバージョンは、ほかに使うものがないときだけ削除する |
| [L400-05](L400-05-copilot-managed-settings/README.ja.md#片付け) | テスト用のデバイスの managed settings | 手順 9 で取り除き、そのうえでデバイスを破棄する |
| [L400-06](L400-06-build-from-source/README.ja.md#片付け) | MXC のクローン（5.3 GB） | 削除する |
| [L400-07](L400-07-windows-sandbox/README.ja.md#片付け) | `deprovision` の後も数分間、使用中のままになるラボのフォルダー | VM のプロセスが終わってから、`node lab.mjs clean` をもう一度実行する |
| [L400-08](L400-08-microvm-hyperlight/README.ja.md#片付け) | NVX のエージェントのイメージとテンプレート、Hyperlight のランタイム | ほかの作業で使わないなら、MicroVM が動いていないときに削除する |

### フィードバック

うまくいかなかったことや、予定より時間がかかったことを、ラボ、手順、ホストとともに集めます。ラボの修正は、Issue やプルリクエストで歓迎します。決まりと確認の方法は [CONTRIBUTING.ja.md](../CONTRIBUTING.ja.md) にあります。

## このページの根拠

- ラボごとの所要時間は、各ラボの README にある目安です。測った時間は各ラボの検証の記録から取りました。検証の記録には、OS、バージョン、負荷も記載されています。
- コースは学習パスに沿っています。本ガイドでは、まだグループで実施していません。
- 準備状況の確認と切り分けのスクリプトは、[.github/skills](../.github/skills/README.ja.md) にある Agent Skills です。どのようにテストしたかは、それぞれのページにあります。
- 入れ子の仮想化についての引用は、Microsoft Learn と MXC v1.3.0 の英語の文を訳したもので、引用した箇所に出典へのリンクがあります。
