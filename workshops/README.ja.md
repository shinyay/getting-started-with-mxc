# ハンズオンラボ

[English](README.md) | 日本語

最初にコマンドを封じ込めて実行するところから、MXC のソースコードまでを 4 つのレベルで扱うラボです。どのラボにも検証スクリプトがあり、両方の側を確かめます。ポリシーが許可することは動き、拒否することは想定どおりの理由で失敗します。SDK を使うラボでは、同じことを TypeScript、C#、Rust で行います。

## レベルと観点で探す

レベルは[学習パス](../docs/ja/00-learning-paths.md)に合わせています。L100 ではコマンドを封じ込めて実行し、L200 ではポリシーを書きます。L300 では最小権限とバックエンドの違いを扱い、L400 では MXC をエージェント、組織、ソースコードに当てはめます。各ラボは、そのラボが対象にしている人の行にあります。役割ごとの順序は、学習パスを参照してください。

| 観点 | L100 入門 | L200 実践 | L300 応用 | L400 エキスパート |
|---|---|---|---|---|
| すべての人 | [L100-01](L100-01-run-with-wxc-exec/README.ja.md) | — | — | — |
| GitHub Copilot の利用者 | [L100-02](L100-02-copilot-local-sandbox/README.ja.md) | — | — | — |
| アプリ開発者 | [L100-03](L100-03-sdk-quickstart/README.ja.md) | [L200-01](L200-01-filesystem-policy/README.ja.md)、[L200-02](L200-02-network-policy/README.ja.md)、[L200-04](L200-04-ways-to-run/README.ja.md)、[L200-05](L200-05-pre-run-checks/README.ja.md) | [L300-01](L300-01-learning-mode/README.ja.md) | — |
| AI エージェントの開発者 | — | — | [L300-02](L300-02-isolation-session/README.ja.md)、[L300-03](L300-03-wslc/README.ja.md) | [L400-01](L400-01-agent-tool-sandbox/README.ja.md)、[L400-02](L400-02-mcp-server-sandbox/README.ja.md) |
| セキュリティエンジニア | — | [L200-02](L200-02-network-policy/README.ja.md)、[L200-03](L200-03-ui-policy/README.ja.md) | [L300-01](L300-01-learning-mode/README.ja.md) | [L400-03](L400-03-credential-proxy/README.ja.md) |
| プラットフォームと CI のエンジニア | — | [L200-05](L200-05-pre-run-checks/README.ja.md) | [L300-04](L300-04-linux-backends/README.ja.md)、[L300-05](L300-05-policy-tests/README.ja.md) | — |
| IT 管理者 | — | — | — | [L400-05](L400-05-copilot-managed-settings/README.ja.md) |
| エキスパートとコントリビューター | — | — | — | [L400-04](L400-04-dev-json-api/README.ja.md)、[L400-06](L400-06-build-from-source/README.ja.md)、[L400-07](L400-07-windows-sandbox/README.ja.md)、[L400-08](L400-08-microvm-hyperlight/README.ja.md) |

## ラボの一覧

| ID | ラボ | 対象 | 環境 | 状況 |
|---|---|---|---|---|
| [L100-01](L100-01-run-with-wxc-exec/README.ja.md) | コードを書かずに MXC を試す：`wxc-exec` で JSON のリクエストを実行し、`--probe` と、許可と拒否を確かめる | すべての人 | Windows | 2026-12-23 に検証 |
| [L100-02](L100-02-copilot-local-sandbox/README.ja.md) | GitHub Copilot のローカルサンドボックスで MXC を体験する | Copilot の利用者 | Windows、Linux | 2026-12-23 に検証 |
| [L100-03](L100-03-sdk-quickstart/README.ja.md) | SDK のクイックスタート：入力を読み、出力フォルダーにだけ書き込み、拒否を確かめる | アプリ開発者 | Windows、Linux | 2026-12-23 に検証 |
| [L200-01](L200-01-filesystem-policy/README.ja.md) | ファイルシステムのポリシー | アプリ開発者 | Windows、Linux | 2026-12-23 に検証 |
| [L200-02](L200-02-network-policy/README.ja.md) | ネットワークのポリシーと、自作する許可リスト式の HTTP プロキシ | 開発者、セキュリティエンジニア | Windows、Linux | 2026-12-23 に検証 |
| [L200-03](L200-03-ui-policy/README.ja.md) | UI のポリシー：ウィンドウ、クリップボード、入力の注入 | セキュリティエンジニア | Windows | 2026-12-23 に検証 |
| [L200-04](L200-04-ways-to-run/README.ja.md) | ワークロードの実行方法：run、spawn、PTY、統合した出力、継承した stdio、タイムアウト | 開発者 | Windows、Linux | 2026-12-23 に検証 |
| [L200-05](L200-05-pre-run-checks/README.ja.md) | 実行前の確認：対応状況、利用できるバックエンド、プローブ、ドライラン、エラー | 開発者、プラットフォームエンジニア | Windows、Linux | 2026-12-23 に検証 |
| [L300-01](L300-01-learning-mode/README.ja.md) | Learning Mode で最小権限のポリシーを作る | セキュリティエンジニア、開発者 | Windows | 2026-12-23 に検証 |
| [L300-02](L300-02-isolation-session/README.ja.md) | 状態を保持するコンテナー：IsolationSession のライフサイクル | AI エージェントの開発者 | Windows（IsolationSession が使える環境） | 2026-12-24 に検証 |
| [L300-03](L300-03-wslc/README.ja.md) | WSLc で Linux のツールチェーンを使う | AI エージェントの開発者 | Windows（WSL 3.0.5 以降） | 2026-12-24 に検証 |
| [L300-04](L300-04-linux-backends/README.ja.md) | Linux のバックエンド：Bubblewrap と LXC | プラットフォームエンジニア | Linux | 2026-12-24 に検証 |
| [L300-05](L300-05-policy-tests/README.ja.md) | 同じポリシーをすべての OS で：ネガティブテストと CI のマトリクス | プラットフォームと CI のエンジニア | Windows、Linux | 2026-12-24 に検証 |
| [L400-01](L400-01-agent-tool-sandbox/README.ja.md) | Microsoft Copilot SDK で作った AI エージェントのツール呼び出しを封じ込める | AI エージェントの開発者 | Windows、Linux | 2026-12-24 に検証 |
| [L400-02](L400-02-mcp-server-sandbox/README.ja.md) | ローカルの MCP サーバーをサンドボックスの中で動かす | AI エージェントの開発者 | Windows、Linux | 2026-12-25 に検証 |
| [L400-03](L400-03-credential-proxy/README.ja.md) | プレースホルダーを本物のシークレットに差し替えるプロキシで、資格情報を守る | セキュリティエンジニア | Windows、Linux | 2026-12-25 に検証 |
| [L400-04](L400-04-dev-json-api/README.ja.md) | Dev JSON API と実験的な機能 | エキスパート | Windows | 2026-12-25 に検証 |
| [L400-05](L400-05-copilot-managed-settings/README.ja.md) | IT 管理者向け：Copilot の managed settings と段階的な展開 | IT 管理者 | Windows、Linux | 2026-12-25 に検証 |
| [L400-06](L400-06-build-from-source/README.ja.md) | MXC をソースからビルドし、内部を追う | コントリビューター | Windows、Linux | 2026-12-25 に検証 |
| [L400-07](L400-07-windows-sandbox/README.ja.md) | Windows Sandbox（実験的） | エキスパート | Windows（Windows Sandbox の機能が必要） | 2026-12-25 に検証 |
| [L400-08](L400-08-microvm-hyperlight/README.ja.md) | MicroVM（NVX）と Hyperlight（実験的） | エキスパート | Windows x64（ハイパーバイザーが動いている環境） | 2026-12-26 に検証 |

L100-02 には GitHub Copilot へのサインインが必要で、手順の 1 つで AI クレジットを使います。

## 始める前に

1. このリポジトリをクローンします。ラボはそれぞれのフォルダーにあるファイルを使い、検証スクリプトは [`_shared/verify.mjs`](_shared/verify.mjs) の共通の関数を使います。

   ```bash
   git clone https://github.com/shinyay/getting-started-with-mxc.git
   cd getting-started-with-mxc
   ```

2. [05 環境の準備](../docs/ja/05-setup.md)に従って、コンピューターを準備します。全体の概要は [README の前提条件](../README.ja.md#-前提条件)にあり、各ラボには、そのラボに必要なものが記載されています。
3. 検証スクリプトを実行するために、Node.js 22 以降をインストールします。検証スクリプトは Node.js に組み込まれたモジュールだけを使うので、`npm install` は要りません。

## ラボの構成

各ラボは、`L100-01-run-with-wxc-exec` のように `<ID>-<slug>` という名前のフォルダーで、次のものを含みます。

- `README.md` と `README.ja.md`：英語と日本語の同じ手順。コマンドと出力も同じです
- `configs/`：MXC のリクエストファイル（使うラボのみ）
- `node/`、`dotnet/`、`rust/`：TypeScript、C#、Rust で書いた同じプログラム（SDK を使うラボのみ）
- `verify.mjs`：検証スクリプト

どの README にも、同じ節があります。

| 節 | 内容 |
|---|---|
| 目的 | ラボで何をし、何が起きるのを見るか |
| 対象者と観点 | ラボの対象者と、ラボで分かる MXC の側面 |
| 前提条件 | 必要なものとそのバージョン |
| 手順 | コマンドと、実際に実行したときの出力 |
| 期待する出力 | すべての手順の結果をまとめた表 |
| チェックポイント | 何が許可され、何がなぜ拒否されるか。検証スクリプトでの確かめ方 |
| 片付け | ラボで作ったものの削除方法 |
| 学んだこと | 要点 |
| 次のラボ | 次に進むラボ |
| 検証の記録 | いつ、どこで、どのバージョンで検証したか。検証していないこと |

ラボを書くときの決まりは [CONTRIBUTING.ja.md](../CONTRIBUTING.ja.md#ラボ) にあります。

## ラボの検証方法

- **両方の側：** 検証スクリプトは、許可される操作が成功すること、拒否される操作が想定どおりの理由で失敗することを確かめます。たとえば読み取りは、ファイルがないからではなく、アクセスが拒否されたから失敗する必要があります。
- **出力：** ラボのフォルダーで `node verify.mjs` を実行します。確認ごとに `PASS`、`FAIL`、`SKIP` のいずれかを表示し、最後に集計を表示します。失敗した確認が 1 つでもあれば、終了コード 1 で終わります。スキップした確認には、ホストに当てはまらないなどの理由が表示されます。
- **確認自体の確認：** 各検証スクリプトは、失敗するはずの設定でも実行し、確認が失敗することを確かめました。たとえば、ポリシーを広げた設定や、サンドボックスを使わずにコマンドを実行する、Copilot の代役です。
- **検証の記録：** 各ラボの最後に、日付、OS とそのビルド、使ったバージョン、ラボを実行した場所、検証していないことを記録しています。
- **場所：** これまでのところ、ラボは本ガイドで使った PC（Windows 11 26H2）と、その PC の WSL2 上の Ubuntu 24.04 で実行しています。詳しくは各ラボの検証の記録を参照してください。L300-04、L300-05、L400-01〜L400-03 は、GitHub の Ubuntu のランナーの CI でも実行します。後の 4 つは、ProcessContainer を使えない `windows-latest` でも実行し、そこでチェックを `not run` と報告することを確かめます。L400-04 は Windows でしか実行できないため、CI では両方のランナーで、チェックを `not run` と報告することを確かめます。L400-05 は、台本どおりのモデルを使うのでサインインが要らず、両方のランナーの CI で実行します。managed settings はランナーそのものに適用し、ランナーはジョブのたびに破棄されます。L400-06 は、CI で MXC をソースからビルドします。x64 と Arm の Ubuntu のランナーでは、検証スクリプトが Linux のすべてのチェックを実行します。`windows-latest` では、ワークフローが `build.bat` を 2 回実行してビルドをアップロードし、そのチェックは ProcessContainer を使える PC で実行します。L400-07 には Windows Sandbox が必要ですが、GitHub のランナーにはありません。そこで CI では、`windows-latest` で VM を起動しないチェックを実行して、Windows Sandbox がないときに何が失敗するかを確かめ、両方のランナーで、本ガイドの実行の記録を再生します。L400-08 は `windows-latest` ですべてを実行します。2026-12-26 には、そこで MicroVM と Hyperlight のゲストが起動しました。Ubuntu の CI では、ラボが Windows x64 でしか実行できないと報告することを確かめ、両方のランナーで記録を再生します。ほかのラボを実行する CI は予定しています。L100-02 は、Copilot へのサインインが必要で AI クレジットも使うため、CI では実行しません。
