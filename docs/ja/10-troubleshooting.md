# トラブルシューティング

[English](../en/10-troubleshooting.md) | 日本語

> **レベル：** L100–L400 · **読む時間：** 約 25 分 · **対象：** MXC v1.3.0（2026-12-19 リリース）。各行は、セットアップのページ、ラボ、アーキテクチャのページから集めました。メッセージをどこで見たかは、それぞれのページに書いてあります。*（ソースから）* と付けた行は、実行では見ていません。このページで引用した出力は、2026-12-26 に、Windows では `wxc-exec`（ProcessContainer）で、WSL2 では `lxc-exec`（Bubblewrap）で実行し直しました。

このページは、目にした現象から、原因と対処へたどれるようにまとめたものです。本ガイドで出会った失敗を集め、それぞれを詳しく説明しているページにリンクしています。当てはまるものがなければ、[詳しい情報を得る](#詳しい情報を得る)で、MXC にもっと詳しく出力させる方法を説明しています。

## まず、何が失敗したかを見分ける

実行がうまくいかなかったとき、失敗したのは次の 3 つのどれかです。

1. **MXC がリクエストを拒否した。** 何も起動していません。stderr の最後に、エラーのエンベロープという 1 行の JSON があり、実行ツールは 1 で終了します。
2. **バックエンドがサンドボックスを用意できなかった、または実行できなかった。** エンベロープは `backend_unavailable` か `backend_error` で、実行ツールは -1 で終了します。
3. **コマンドがサンドボックスの中で動き、失敗した。** エンベロープはありません。終了コードとメッセージは、コマンド自身のものです。

エンベロープは `{"error":{"code":…,"message":…}}` という 1 行です（[アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#エラーのエンベロープ)）。MXC がこれを書くのは、MXC 自身のエラーのときだけです。ソースのコメントにも、「単に自分で 0 以外の終了コードを返した」コマンドには書かないとあります（[script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L144-L173)）。その前の行は、コマンドの stderr のことも、MXC の説明文のこともあります。stderr を全部読むのではなく、`{"error":` で始まる行を探してください。ライフサイクルの操作（`--operation`）では、`exec` を除いて、エンベロープは stdout に出ます（[アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#エンベロープの出力先)）。

<!-- figure:F10 -->
![図 F10：まず、何が失敗したかを見分ける：MXC、バックエンド、コマンド](../../assets/figures/ja/who-failed.svg)

<details>
<summary>図 F10 の説明</summary>

実行がうまくいかなかったときに、何が失敗したかを見分けるための表。行は失敗しうる 3 つ、列は失敗したもの、見えるもの、終了コード、次に読む節。1 行目は MXC がリクエストを拒否した場合で、何も起動していない。stderr の最後に {"error":{"code":…}} の 1 行があり、コードは malformed\_request や policy\_validation など。終了コードは 1 で、次に読むのは「MXC がリクエストを拒否したとき」。2 行目は、バックエンドがサンドボックスを用意または実行できなかった場合。backend\_unavailable はバックエンドに必要なものがホストにないこと、backend\_error はサンドボックスが起動しなかったか、実行が失敗したかタイムアウトしたことを表す。終了コードは -1 で、Linux のシェルでは 255 と表示される。次に読むのは「実行の前に：ホストに必要なもの」と「遅い実行、タイムアウト、終わらない実行」。3 行目は、コマンドがサンドボックスの中で動き、失敗した場合で、エンベロープはなく、終了コードとメッセージはコマンド自身のもの。その終了コードが 1 や 255 のこともある。次に読むのは「サンドボックスの中でコマンドが失敗したとき」。下の帯は見分けにくい場合で、Windows で UI のポリシーにより起動できないプログラム（0xC0000142）は、backend\_error でも終了コードはプログラムのものになる。また、コマンドもエンベロープに似た行を出せるので、確実に分けるには SDK の型付きのエラーを使う。

</details>
<!-- /figure:F10 -->

次のリクエストは名前で示しています。`bad-version.json` は契約のバージョンに 9.9.9 を指定し、`exit-3.json` は許可したフォルダーで `cmd.exe /d /c exit 3` を実行し、`loop.json` は[タイムアウトのレシピ](09-policy-cookbook.md#長く動きすぎるコマンドを止める)と同じく、`process.timeout` を 3000 ms にして終わらないループを実行します。出力は stderr から空の行を除いたもので、最後の行（`exit code N`）は、読みやすいように加えた実行ツールの終了コードです。

```text
> wxc-exec.exe bad-version.json
Configuration parse error: Unsupported contract version. Registered versions are: 0.9.0-alpha, 1.0.0, 1.1.0-alpha
{"error":{"code":"malformed_request","message":"Configuration parse error: Unsupported contract version. Registered versions are: 0.9.0-alpha, 1.0.0, 1.1.0-alpha"}}
exit code 1

> wxc-exec.exe exit-3.json
exit code 3

> wxc-exec.exe loop.json
{"error":{"code":"backend_error","message":"script timed out after 3000ms: script timed out after 3000ms"}}
exit code -1

$ lxc-exec loop.json
{"error":{"code":"backend_error","message":"script timed out after 3000ms: Bubblewrap: script timed out"}}
exit code 255
```

終了コード -1 の見え方は、場所によって違います。PowerShell では `-1`、Linux のシェルでは `255`、Windows の Node.js では `4294967295` になります（[L200-05 の手順 4](../../workshops/L200-05-pre-run-checks/README.ja.md#4-コマンドラインで確かめる)）。コマンドも 1 や、Linux では 255 で終了することがあります。stderr も共有しているので、エンベロープに見える行をコマンドが出力することもできます。MXC の文書は、エンベロープを認証された結果ではなく、診断のための情報と位置づけています。2 つを確実に区別したいプログラムは、SDK を使ってください。SDK は MXC のエラーを、コマンドの出力とは別に、型のある値として返します（同じ手順）。

| 現象 | 失敗したもの | 次に読む |
|---|---|---|
| エンベロープと、終了コード 1 | MXC がリクエストを拒否した。何も起動していない | [MXC がリクエストを拒否したとき](#mxc-がリクエストを拒否したとき) |
| `backend_unavailable` と、終了コード -1 | バックエンドに必要なものが、ホストにない | [実行の前に：ホストに必要なもの](#実行の前にホストに必要なもの) |
| `backend_error` と、終了コード -1 | サンドボックスが起動しなかった、または実行が失敗したかタイムアウトした | メッセージを読み、[実行の前に](#実行の前にホストに必要なもの)か[遅い実行、タイムアウト、終わらない実行](#遅い実行タイムアウト終わらない実行)へ |
| `STATUS_DLL_INIT_FAILED (0xC0000142)` を含む `backend_error` と、Windows での終了コード -1073741502 | UI のポリシーのもとで、プログラムが起動できなかった。このエンベロープは例外で、終了コードはプログラム自身のもの | [サンドボックスの中でコマンドが失敗したとき](#サンドボックスの中でコマンドが失敗したとき) |
| エンベロープがなく、終了コードが 0 以外 | コマンドが動き、失敗した | [サンドボックスの中でコマンドが失敗したとき](#サンドボックスの中でコマンドが失敗したとき) |
| タイムアウトまで何も起きない | コマンドが待っていた。入力かエラーのダイアログを待っていたか、PC の負荷が高かった | [遅い実行、タイムアウト、終わらない実行](#遅い実行タイムアウト終わらない実行) |

SDK は、エンベロープをそれぞれのエラーに変えます。TypeScript では `code` を持つ `MxcError`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L418-L440)）、.NET では `MxcException`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L585-L609)）、Rust では `Error`（[型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L177-L211)）です。SDK の確認には、MXC がリクエストを見る前に行われるものがあるので、同じ間違いでもエラーが変わることがあります。外向きの通信を遮断する IsolationSession の provision では、TypeScript の SDK は `malformed_request` を返し、.NET の SDK は `ArgumentException` を投げ、Rust の SDK は `policy_validation` を返します（[アーキテクチャ 05](architecture/05-isolationsession.md#ポリシーの制限)）。

### エラーコード

| コード | 終了コード | 意味 | 対処 |
|---|---|---|---|
| `malformed_request` | 1 | JSON を解析できない。またはフィールドが欠けている、未知である、型が違う、このフェーズのものではない | メッセージが示すフィールドを直す |
| `unsupported_containment` | 1 | このビルドには、`containment` が示すバックエンドか、コンテナー ID の接頭辞が示すバックエンドがない | バックエンドの一覧を確かめる（[05 MXC の環境の準備の手順 4](05-setup.md#手順-4mxc-が動くことを確かめる)）。Rust では、そのバックエンドの feature を有効にする |
| `unsupported_phase` | 1 | ワンショットの実行しかないバックエンドへのライフサイクルの呼び出し、またはその逆。そうしたバックエンドへの `provision` は、`wxc-exec` がもっと前に `malformed_request` で拒否する | バックエンドが対応する呼び出し方を使う（[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#ライフサイクルに対応するバックエンド)） |
| `backend_unavailable` | -1 | バックエンドのランタイムがないか止まっている、または実験的なバックエンドが許可されていない | [実行の前に](#実行の前にホストに必要なもの)を参照 |
| `malformed_id` | 1 | コンテナー ID を解析できない | `provision` が返した ID を、そのまま渡す |
| `stale_id` | 1 | ID が、もう存在しないコンテナーを指している | 新しいコンテナーをプロビジョニングする |
| `not_provisioned`、`not_started`、`already_started`、`already_stopped` | 1 | 呼び出しが、コンテナーの状態に合っていない | provision、start、exec、stop、deprovision の順に呼ぶ |
| `policy_validation` | 1 | リクエストの形は正しいが、バックエンドの規則に反している | メッセージを読む。何を変えればよいかが書いてある |
| `backend_error` | -1 | それ以外のすべて。サンドボックスが起動しなかった、または実行が失敗したかタイムアウトした | メッセージと、エンベロープの前の行を読む |

コードとその終了コードは [mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L17-L32) と [mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L53-L73) に、意味は[コンテナーのライフサイクルの設計](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L922-L935)にあります。バックエンドは、いつも最も具体的なコードを使うとは限りません。

- IsolationSession は、強制できないワンショットのリクエストを `backend_error` で拒否します。そのため終了コードは -1 になり、理由はメッセージに書かれます（[アーキテクチャ 05](architecture/05-isolationsession.md#ポリシーの制限)）。
- IsolationSession では、最初の `start` の前と `stop` の後のコマンドが、`not_started` ではなく `backend_error (0x80070520)` で失敗しました。TypeScript の SDK では、設計ではエラーになるはずの 2 回目の `start` が成功しました（[L300-02](../../workshops/L300-02-isolation-session/README.ja.md#検証の記録)）。
- `wslc` か `isolation_session` の feature なしでビルドすると、そのバックエンドへのライフサイクルの呼び出しは `backend_unavailable` に、ワンショットのリクエストは `unsupported_containment` になります（[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#エラー)）。

ですから、処理の分岐はコードで行い、メッセージは人に見せてください。

## MXC がリクエストを拒否したとき

ここに挙げる実行は、何も起動しないうちに終了コード 1 で終わります。Windows では、`wxc-exec --dry-run` で、リクエストを実行せずに確かめられます。[L200-05](../../workshops/L200-05-pre-run-checks/README.ja.md#4-コマンドラインで確かめる) では、`--dry-run` は相対パスを `--probe` と同じく見つけたうえ、`--probe` が通した、`SYSTEMROOT` のない `env` も見つけました。存在しないプログラムは、どちらも見つけられませんでした。

| 現象 | 原因 | 対処 |
|---|---|---|
| `malformed_request`：`Unsupported contract version. Registered versions are: 0.9.0-alpha, 1.0.0, 1.1.0-alpha` | `version` が、このビルドにない契約を指している | 現在の安定版の契約である `1.0.0` を使う。`1.1.0-alpha` は、実験的な機能を含む開発中の契約（[02 基本概念](02-core-concepts.md#契約のバージョン)） |
| `malformed_request`：``Invalid configuration at `test`: unknown field `test`, expected one of `$schema`, `_comment`, `version`, …`` | フィールドのつづりか置き場所が間違っているか、この契約にない。メッセージには、その場所で使えるフィールドが並ぶ | そのパスのフィールドを直す。ProcessContainer にしかない UI のフィールドは、`processContainer.ui` に書く（[L200-03 の手順 9](../../workshops/L200-03-ui-policy/README.ja.md#9-mxc-が拒否するリクエストを見る)） |
| `malformed_request`：``Invalid configuration at `filesystem.readwritePaths`: invalid type: string "notalist", expected a sequence`` | 値の型が違う | `["C:\\work"]` のようにリストで書く |
| `malformed_request`：`Unsupported containment for provision phase` | ライフサイクルのないバックエンド（ProcessContainer など）への、ライフサイクルの呼び出し（`--operation provision`） | ワンショットのリクエストを送るか、ライフサイクルのあるバックエンドを使う（[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#processcontainer-に対するライフサイクルのフェーズ)） |
| `policy_validation`：`… expected a fully qualified Windows filesystem path; ProcessContainer does not resolve policy paths against process.cwd` | Windows のポリシーのパスが相対パスか、`%USERPROFILE%` のような変数を含んでいる。MXC は変数を展開しない | 完全なパスを書く（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L579-L585)、[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#processcontainer-に対するライフサイクルのフェーズ)） |
| `policy_validation`：`Filesystem path '/tmp/../etc' (filesystem.readwritePaths) contains a '..' segment; specify a fully resolved path without '..'.` | Bubblewrap と LXC は、ポリシーのパスにある `..` を拒否する | 解決済みのパスを書く |
| `policy_validation`：``The supplied `process.env` cannot launch a Windows process container because it is missing the required variable(s): SYSTEMROOT, LOCALAPPDATA.`` | 自分で渡した `env` は、既定の環境を置き換える。Windows には両方の変数が要る | 両方を渡すか、`inheritDefaultEnv` を設定する（[アーキテクチャ 03](architecture/03-policy-model.md#封じ込めに影響するプロセスの設定)） |
| `policy_validation`：`WSLc: the ui section is not supported. …` | IsolationSession と WSLc は UI のポリシーを強制しないので、`ui` セクションを拒否する | `ui` を省く。そのときは UI の制限が何もかからないことを承知しておく（[L200-03 の手順 9](../../workshops/L200-03-ui-policy/README.ja.md#9-mxc-が拒否するリクエストを見る)） |
| `policy_validation`：`WSLC image '<name>' is not cached, and this sandbox's egress default is deny.` | イメージがストアになく、ポリシーがダウンロードを遮断している | 先にストアを満たす（[L300-03](../../workshops/L300-03-wslc/README.ja.md#手順が失敗したとき)） |
| プロキシの設定に対して、Windows では `malformed_request`、Linux では `backend_error` | リクエストに、もう一方の OS のプロキシのポリシーが入っている | OS ごとにポリシーを分ける（[09 ポリシーのレシピ集](09-policy-cookbook.md#よくある落とし穴)） |
| `malformed_request`：`Configuration parse error: Filesystem path '\\server\share\x' could not be checked: filesystem probe timed out after 5000ms. Refusing sandbox startup; check for an unreachable mount or blocked filesystem.` | MXC は何かを起動する前に、`readonlyPaths`、`readwritePaths`、`deniedPaths` の各パスをホスト上で確かめ（[config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1211-L1226)）、5 秒で打ち切る（[filesystem_probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/filesystem_probe.rs#L11)）。ホストから到達できないサーバーの共有では、それより時間がかかる | ホストから共有に到達できることを確かめるか、コマンドに必要なものをローカルのフォルダーにコピーする |

最初の 6 行は、2026-12-26 にこのページのために実行し直しました。`..` の行は WSL2 で、バージョンの行は両方の OS で、ほかの 4 行は Windows で実行しています。最後の行は、同じ日に Windows で行ったドライランによるもので、PC から到達できないサーバーの共有を指定しました。残りの行は、リンク先のページでの実行によるものです。

**Linux では、相対パスは拒否されません。** Bubblewrap は `..` を拒否しますが、相対パスは拒否しません（[filesystem_resolve.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/filesystem_resolve.rs#L20-L38)）。Bubblewrap のガイドには「相対パスのエントリは MXC の作業ディレクトリから解決される」とあり（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L514-L519)）、基準になるのは `process.cwd` ではなく、実行ツールを動かしたフォルダーです。2026-12-26 に WSL2 で、`"readonlyPaths": ["mxc-ts-rel/work"]` のポリシーを使い、ホームフォルダーで `lxc-exec` を動かすと、コマンドは `~/mxc-ts-rel/work/note.txt` を読めました。同じリクエストを `/tmp` で動かすと、終了コード 255 で失敗しました。

```text
bwrap: Can't find source path /tmp/mxc-ts-rel/work: No such file or directory
{"error":{"code":"backend_error","message":"Bubblewrap: could not read the sandbox's capabilities from /proc/<pid>/status: No such file or directory (os error 2)"}}
```

エンベロープにはパスが出てきません。パスを示すのは、その前にある Bubblewrap の行だけです。`process.cwd` を許可した別のフォルダーにしても、パスは実行ツールのフォルダーを基準に解決されました。`"readonlyPaths": ["work"]` は `Can't find source path /tmp/work` で失敗しています。存在しない完全なパスでも、同じように失敗します。同じ日に、`/tmp/gs-no-such-folder-xyz` を `readonlyPaths` か `readwritePaths` に書くと、同じ 2 行が出て、終了コード 255 で失敗しました。同じパスを `deniedPaths` に書いたときは、上に読み取り専用の許可がなければ、実行は止まりませんでした。`--dry-run` は、このリクエストを通します。フォルダーが存在しないときに警告を出すだけです（[L200-05 の手順 4](../../workshops/L200-05-pre-run-checks/README.ja.md#4-コマンドラインで確かめる)）。Linux でも、完全なパスを書いてください。

## 実行の前に：ホストに必要なもの

Windows では、`wxc-exec --probe <request>` で、このホストが ProcessContainer でリクエストを強制できるかが分かります。Linux では、`lxc-exec --available-backends` で、ホストが提供するバックエンドの一覧が分かります。SDK にも、同じ確認のための関数があります（[L200-05](../../workshops/L200-05-pre-run-checks/README.ja.md)）。Node.js や .NET の SDK がホストを対応していると報告しても、それは何らかのバックエンドが使えるという意味でしかなく、MXC はそのバックエンドに切り替えません。使うバックエンドが一覧にあるかを確かめてください（[05 MXC の環境の準備](05-setup.md#うまくいかないとき)）。

### Windows のホスト

| 現象 | 原因 | 対処 |
|---|---|---|
| `supported: false` と `ProcessContainer requires PSEC`、または `backend_unavailable` と `Windows ProcessContainer is unavailable: PSEC is not enabled` | この Windows に PSEC がないか、無効になっている。Windows Server や、GitHub の `windows-latest` のランナーがそう | [05 MXC の環境の準備](05-setup.md#windows)のビルドの Windows 11 を使い、[L300-05](../../workshops/L300-05-policy-tests/README.ja.md#7-チェックを実行できないとき)のように一覧を確かめる |
| 一覧に `isolation_session` がない | ビルドが古い、Windows が分離セッションを有効にしていない、プロセスが対話的なサインインなしで動いている、または Rust でその feature が無効 | [05 MXC の環境の準備](05-setup.md#うまくいかないとき)の条件を 1 つずつ確かめる |
| `WSLC runtime unavailable` | WSL がないか 3.0.5 より古い、または Windows のオプションのコンポーネント「仮想マシン プラットフォーム」が無効 | `wsl --update` を実行し、`wsl --version` を確かめる（[05 MXC の環境の準備](05-setup.md#うまくいかないとき)） |
| Rust のプログラムの一覧に `wslc` がない、または `backend_unavailable: failed to reach the WSLc daemon: spawn wslc daemon <folder>\wxc-wslc-daemon.exe: The system cannot find the file specified.` | `wslc` の feature が無効か、`wslcsdk.dll` かデーモンがプログラムの隣にない | feature を有効にし、WSLc の 3 つのファイルをコピーする（[05 MXC の環境の準備](05-setup.md#rustバックエンドはビルド時の-feature-で選ぶ)、[L300-03](../../workshops/L300-03-wslc/README.ja.md#手順が失敗したとき)） |
| `WSLc store unavailable: the image store at <folder> is already held by another live session` *（ソースから）* | 別の実行かデーモンがストアを使っている。デーモンは、300 秒使われないままになるまでスロットを持ち続ける | ほかの実行が終わるか、デーモンが終了するのを待つ（[L300-03](../../workshops/L300-03-wslc/README.ja.md#手順が失敗したとき)） |
| `backend_unavailable`：`the 'microvm' backend is experimental; enable experimental features to use it` | 実験的なバックエンドには、`--experimental` か、V1.Dev の JSON API の実験的なオプションが要る。型付きの V1 API は許可しない | [アーキテクチャ 09](architecture/09-experimental-backends.md#v130-での実験的の意味)を参照 |
| `Windows Sandbox is not available on this host. Enable the 'Containers-DisposableClientVM' optional feature and reboot.` | Windows Sandbox が有効になっていない | 管理者に有効にしてもらう。Windows Sandbox のほかの失敗は [L400-07](../../workshops/L400-07-windows-sandbox/README.ja.md#手順が失敗したとき) にある |
| `NVX signed bundled agent: backend_unavailable: no agent bundle is beside …` | MicroVM のバンドル `aci-edge-sandboxes` が、`wxc-exec.exe` の隣にない | リリースの zip の `x64` フォルダーを使う（[L400-08](../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順が失敗したとき)） |
| `hyperlight is not available on this host: no hyperlight image found for the python runtime` | Hyperlight のランタイムが入っていない | `wxc-exec.exe --setup-hyperlight=python` を実行する（[L400-08](../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順が失敗したとき)） |

### Linux のホスト

| 現象 | 原因 | 対処 |
|---|---|---|
| 一覧に `bubblewrap` がない | `bwrap` がないか、0.5.0 より古い | Bubblewrap 0.5.0 以降を入れる。Node.js の SDK は結果をプロセスが終わるまでキャッシュするので、その後で Node.js を起動し直す（[05 MXC の環境の準備](05-setup.md#うまくいかないとき)） |
| Ubuntu 24.04 以降で `Bubblewrap: could not read the sandbox's capabilities from /proc/<pid>/status: No such file or directory (os error 2): bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted` | AppArmor が、特権なしのユーザー名前空間を制限している。外向きの通信をすべて遮断すると Bubblewrap は隔離モードになり、サンドボックスのネットワークのループバック インターフェイスを設定できない（[L400-01](../../workshops/L400-01-agent-tool-sandbox/README.ja.md#手順が失敗したとき)） | AppArmor のプロファイルでユーザー名前空間を許すか、使い捨てにできるホストで `kernel.apparmor_restrict_unprivileged_userns` を解除する（[L300-04](../../workshops/L300-04-linux-backends/README.ja.md#前提条件)） |
| Ubuntu 24.04 以降で `Bubblewrap: user namespace startup exited during startup (exit status: 1): stderr: unshare: write failed /proc/self/uid_map: Operation not permitted.` | 同じ制限に、もっと早い段階で当たった。ネットワークのルールかプロキシがあると、MXC は Bubblewrap を起動する前に `unshare` でユーザー名前空間を作る（[L400-03](../../workshops/L400-03-credential-proxy/README.ja.md#手順が失敗したとき)） | 同じ |
| `runtimeConfig.networkProxy requires 'slirp4netns'` または `requires a working slirp4netns installation` という警告か `backend_error` *（ソースから）* | `slirp4netns` がないか、MXC が最初に見つけたものが動かない | `slirp4netns` を入れる（[L300-04](../../workshops/L300-04-linux-backends/README.ja.md#手順が失敗したとき)） |
| `Bubblewrap: root requires a reserved allocation of at least 65536 IDs in /etc/subuid` | Bubblewrap を root で動かした。root から動かすと、ワークロードは予約された下位 ID で動く | 自分のユーザーで動かす（[L300-04](../../workshops/L300-04-linux-backends/README.ja.md#手順が失敗したとき)） |
| `bwrap: Can't find source path <path>: No such file or directory` の後に、サンドボックスのケーパビリティを読めなかったという `backend_error` | `readonlyPaths` か `readwritePaths` のパスが存在しない。相対パスは、`process.cwd` ではなく、実行ツールを動かしたフォルダーを基準に解決される | 存在するパスを、完全なパスで許可する（[MXC がリクエストを拒否したとき](#mxc-がリクエストを拒否したとき)） |
| `Bubblewrap: missing deniedPaths entry '<path>' beneath read-only '<path>' requires bwrap 0.11.0 or newer for private read-only overlays; found <version>.` | 存在しない拒否のパスが読み取り専用の許可の下にあり、`bwrap` が 0.11.0 より古い | 先にパスを作るか、特権なしの OverlayFS が使える環境で `bwrap` 0.11.0 以降を使う（[アーキテクチャ 07](architecture/07-linux-backends.md#ファイルシステムのポリシーとマウント)） |
| ``LXC: the LXC runtime is not available on this host — `lxc-ls --version` did not run.`` | LXC が入っていない | `sudo apt install lxc`（[L300-04](../../workshops/L300-04-linux-backends/README.ja.md#手順が失敗したとき)） |
| `Invalid /proc/<pid>/uid_map: row 1: maps to outside ID 0.` | root に ID のマップがなく、コンテナーの root がホストの root になってしまう。MXC はコマンドを実行する前に止める | ID の範囲とマップを加える（[L300-04](../../workshops/L300-04-linux-backends/README.ja.md#前提条件)） |
| `Received container state "ABORTING" instead of "RUNNING"` | LXC が、許可したフォルダーをマウントできない。たとえば、モード 750 のホームフォルダーの下にある場合 | フォルダーを移すか、`namei -l` が示すフォルダーに `chmod o+x` を実行する。`lxc-exec` なら `lxc-start` 自身のエラーが見える（[L300-04](../../workshops/L300-04-linux-backends/README.ja.md#手順が失敗したとき)） |
| LXC のコンテナーで、許可したアドレスが遮断される | ホストの `FORWARD` チェーンが通信を破棄している。たとえば、Docker がそのポリシーを `DROP` にしている | [L300-04](../../workshops/L300-04-linux-backends/README.ja.md#前提条件)を参照 |

MXC は、`bwrap`、`slirp4netns` など Bubblewrap に必要なツールを、まず `PATH` で探し、次に `/usr/local/sbin`、`/usr/local/bin`、`/usr/sbin`、`/usr/bin`、`/sbin`、`/bin` で探します（[host_tools.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/host_tools.rs#L10-L17)、[host_tools.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/host_tools.rs#L40-L74)）。そのため、ツールを `PATH` から外しても隠せません。2026-12-26 に、`PATH=/nonexistent` での実行と、ネットワークのルールを書き、`slirp4netns` を除く `/usr/bin` のすべてのプログラムを含む `PATH` での実行は、どちらも普通に動きました。Bubblewrap のガイドの表自体には、「not on PATH」（PATH にない）とあります（[bubblewrap-backend.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1257-L1269)）。

## サンドボックスの中でコマンドが失敗したとき

ここでは、エンベロープはありません。終了コードとメッセージは、コマンド自身のものです。拒否の見え方は OS によって違います。Windows では ProcessContainer がアクセスを拒否し、Linux では許可していないものがサンドボックスの中に存在しません。

| 現象 | 原因 | 対処 |
|---|---|---|
| `Access is denied.`、終了コード 1（Windows） | パスを許可していないか、`deniedPaths` にある | パスを許可する。意図して拒否しているなら、そのままにする（[L200-01](../../workshops/L200-01-filesystem-policy/README.ja.md#3-出力を読む)） |
| ホストにあるファイルで `No such file or directory`（Linux） | Bubblewrap は、許可したパスしかマウントしない | パスを許可する（[L200-01](../../workshops/L200-01-filesystem-policy/README.ja.md#3-出力を読む)） |
| `Read-only file system`（Linux） | パスを読み取り専用で許可している | `readwritePaths` で許可する |
| `deniedPaths` にあるファイルで `Permission denied`（Linux） | Bubblewrap は拒否したファイルを覆い隠し、そのファイルは開けない | 何もしない。拒否が効いている（[L400-03](../../workshops/L400-03-credential-proxy/README.ja.md#4-出力を読む)） |
| `The current directory is invalid.`（Windows） | `cwd` も、許可したフォルダーもないので、コマンドは `C:\` で始まった。コンテナーは `C:\` を読めない。`cmd.exe` はそこで組み込みのコマンドを動かせるが、ほかのプログラムは起動できない | `cwd` に許可したフォルダーを指定する（[09 ポリシーのレシピ集](09-policy-cookbook.md#すべてのレシピに共通の決まり)） |
| コマンドが `C:\WINDOWS\System32` で動く（Windows） | `cwd` が存在しない、相対パスである、または変数を含んでいる。MXC はそのまま渡し、拒否しない | 存在し、許可されている完全なパスを使う（[アーキテクチャ 03](architecture/03-policy-model.md#封じ込めに影響するプロセスの設定)、[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#processcontainer-に対するライフサイクルのフェーズ)） |
| 許可したフォルダーで、`dir` が `Access is denied.` と表示する（Windows） | 本ガイドで使った PC では、`dir` は `C:\` も読む必要があった。`readonlyPaths` に `C:\` を加えると、一覧を表示した。ドライブのルートへの許可は、ルートそのものにしか及ばず、その下のフォルダーには及ばない | 一覧は `for` で取るか、`C:\` を読み取り専用で許可する（[L200-01](../../workshops/L200-01-filesystem-policy/README.ja.md#パート-3-一覧は見られるが中身は読めないフォルダー)） |
| `'curl.exe' is not recognized as an internal or external command`（Windows） | 自分で渡した `env` に `PATH` がない | `PATH` を加えるか、`inheritDefaultEnv` を使う（[09 ポリシーのレシピ集](09-policy-cookbook.md#よくある落とし穴)） |
| `\|\| echo blocked` のような代わりの処理が「blocked」と表示したが、何も遮断されていない | 上のどれかの理由で、プログラムが起動しなかった | プログラム自身のエラーを出力に残す（[09 ポリシーのレシピ集](09-policy-cookbook.md#よくある落とし穴)） |
| `STATUS_DLL_INIT_FAILED (0xC0000142)` と `backend_error` のエンベロープ、終了コード -1073741502（Windows） | 既定の UI のポリシーでは、`user32.dll` をインポートするプログラム（Node.js、Git、PowerShell、`where.exe`）が起動できない | そのプログラムには `"ui": { "disable": false }` を設定する（[L200-03 の手順 3](../../workshops/L200-03-ui-policy/README.ja.md#3-ui-セクションなしで-uiprobe-を実行する)）。ヒントには `ui.allowWindows` も出てくるが、v1.3.0 の SDK にはない |
| Node.js が、読めない最初のフォルダーで `EPERM` を出す（Windows） | Node.js は、スクリプトの実際のパスを、`C:\` からフォルダーごとにたどる | スクリプトを `--preserve-symlinks-main` 付きで起動する（[L200-04](../../workshops/L200-04-ways-to-run/README.ja.md#1-プログラムを読む)） |
| `curl: (6) Could not resolve host` | 外向きの通信が拒否され、名前解決が失敗した | 接続先を許可するか、通信をプロキシに通す（[09 ポリシーのレシピ集](09-policy-cookbook.md#1-つの宛先だけを許可する)） |
| `curl: (7) Failed to connect` が、すぐに出る | Windows は、拒否した接続をすぐに断る。Linux も、ポリシーにネットワークのルールがなければ同じ | 同じ |
| クライアント自身のタイムアウトの後で `curl: (28)`（Linux） | ネットワークのルールがあると、Bubblewrap は拒否した接続のパケットを破棄する | どのクライアントにもタイムアウトを付ける（[L200-02](../../workshops/L200-02-network-policy/README.ja.md#パート-2-アドレスとポートを許可する)） |
| `CONNECT tunnel failed, response 403` | 自分のプロキシが、接続先を拒否した。終了コードは curl の版で変わり、curl 8.21.0 では 7、curl 8.5.0 では 56 | 接続先が許可リストにないなら、何もしない（[L200-02](../../workshops/L200-02-network-policy/README.ja.md#パート-6-自作の許可リスト式プロキシ)） |
| `timeout.exe` や `waitfor.exe` が、何も出力せずにすぐ終わる（Windows） | 本ガイドでは、理由を突き止めていない | タイムアウトを試すには、[タイムアウトのレシピ](09-policy-cookbook.md#長く動きすぎるコマンドを止める)のようにループを使う |
| 英語でないメッセージや、読めない文字（Windows） | Windows は、メッセージを表示言語で、コンソールのコードページで書き出す | テキストではなく、終了コードとエラーコードを比べる（[L400-04](../../workshops/L400-04-dev-json-api/README.ja.md#手順が失敗したとき)） |

2026-12-26 に、このページのために次を実行し直しました。`Access is denied.`、`No such file or directory`、`Read-only file system`、`The current directory is invalid.`、存在しない `cwd` での `System32` からの開始、`dir` の 2 つの実行、0xC0000142 の失敗、終了コード 6、7、28 の `curl` です。Windows の curl 8.21.0 は `Failed to connect to 1.1.1.1:443 after 14 ms: Could not connect to server`、Linux の curl 8.5.0 は `Failed to connect to 1.1.1.1 port 443 after 0 ms: Couldn't connect to server` と表示しました。照合には、文言ではなく終了コードを使ってください。

## 遅い実行、タイムアウト、終わらない実行

| 現象 | 原因 | 対処 |
|---|---|---|
| `backend_error`：`script timed out after 3000ms: script timed out after 3000ms`（Windows）または `script timed out after 3000ms: Bubblewrap: script timed out`（Linux）、終了コード -1 | コマンドが `process.timeout` を超えて動いた。2026-12-26 には、3000 ms の制限で、実行は Windows では 3.3 秒、Linux では 3.0 秒で終わった | 制限を上げるか、コマンドが終わらない理由を調べる。制限の前に書いた出力は残る（[09 ポリシーのレシピ集](09-policy-cookbook.md#長く動きすぎるコマンドを止める)） |
| Windows で、実行がタイムアウトまで待ち、「The application was unable to start correctly (0xc0000142)」のダイアログが出る。システムのログに Application Popup のイベント（ID 26）がある | 上の 0xC0000142 の行と同じくプログラムが起動できず、呼び出し側のプロセスでエラーのダイアログが有効になっている（PowerShell 7 のウィンドウなど）。ワークロードはこの設定を受け継ぎ、ダイアログが閉じられるのを待つ | 実行の前に `SetErrorMode(0x8003)` でダイアログを無効にするか、ダイアログを無効にする Node.js からリクエストを送る。Windows PowerShell 5.1 は自分で無効にする（[L200-03](../../workshops/L200-03-ui-policy/README.ja.md#seterrormode-を呼ばなかった場合)、[アーキテクチャ 04](architecture/04-processcontainer.md#ワークロードとしての-powershell)） |
| 標準入力を読むコマンドが待ち続ける | `wxc-exec` は、自分の標準入力をコマンドに渡す。ターミナルでは、それはキーボード | `nul` からリダイレクトするか、パイプで入力を渡す（[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#wxc-exec-を通した-stdin)） |
| Windows Sandbox：プログラムから起動した実行が、`received Ready from guest agent` の後で待つ | `wxc-exec` は、コマンドを実行する前に標準入力を最後まで読む | 標準入力を渡さないか、閉じる（[L400-07](../../workshops/L400-07-windows-sandbox/README.ja.md#手順が失敗したとき)） |
| Windows Sandbox：6〜10 分後に `rendezvous failed: timed out waiting for rendezvous file … after 360s` | ゲストのエージェントが、VM の中で起動しなかった | もう一度実行する（[L400-07](../../workshops/L400-07-windows-sandbox/README.ja.md#手順が失敗したとき)） |
| ふだんは通るチェックが失敗する。最大 24 秒かかった名前解決、5 分以内に終わらなかったエージェントのターン、MXC による終了の報告が最大 81 秒遅れたサーバー | 本ガイドで使った PC では、ほかのプログラムが CPU を 100% 使い続けていたときに起きた。終了の報告が遅れた原因は分かっていない | `Get-Counter '\Processor(_Total)\% Processor Time'` などで負荷を測り、PC の負荷が下がってから実行し直す（[L400-01](../../workshops/L400-01-agent-tool-sandbox/README.ja.md#手順が失敗したとき)、[L400-02](../../workshops/L400-02-mcp-server-sandbox/README.ja.md#手順が失敗したとき)） |
| SDK のプログラムの実行に何分もかかる | 手順ごとに新しいサンドボックスを起動する。L400-03 では、CPU が 80〜100% のとき、Windows での実行に 27〜98 秒かかり、あるプログラムの最初の実行は 546 秒かかった。WSL2 では 8〜26 秒 | 待つ。手順ごとに制限時間を設ける（[L400-03](../../workshops/L400-03-credential-proxy/README.ja.md#手順が失敗したとき)） |

## ビルドとインストール

| 現象 | 原因 | 対処 |
|---|---|---|
| Linux で `cargo build` が `openssl-sys` で失敗する | `pkg-config` か OpenSSL のヘッダーがない | `sudo apt install pkg-config libssl-dev`（[05 MXC の環境の準備](05-setup.md#linux-の-rust先に-openssl-を入れる)） |
| Linux の `npm ci` で ``gyp ERR! stack Error: `make` failed`` | npm が `node-pty` をソースからビルドしており、それには C++ のコンパイラー、`make`、Python 3 が要る | `sudo apt install build-essential python3` を実行するか、`npm ci --ignore-scripts` を使う（[05 MXC の環境の準備](05-setup.md#linux-の-typescript先に-c-のビルドツールを入れる)） |
| `lxc-exec: Permission denied`、終了コード 126 | zip に実行権限が記録されていない | `lxc-exec` に `chmod +x` を実行する（[05 MXC の環境の準備](05-setup.md#うまくいかないとき)） |
| `ParameterBindingOptions.set_ExcludeFromSchema` の `MissingMethodException`（Copilot SDK を使う C#） | `Microsoft.Copilot.SDK` 2.0.16 には `net10.0` と `netstandard2.0` のビルドしかなく、.NET 8 は後者を使う | `net10.0` を対象にする（[L400-01](../../workshops/L400-01-agent-tool-sandbox/README.ja.md#前提条件)） |
| `error MSB3021: Unable to copy file … exceeds the OS max path limit`（MicroVM のランタイムのパッケージを使う C#） | パッケージがパスの長いファイルをコピーし、深いフォルダーにあるプロジェクトでは 260 文字を超える。v1.3.0 のリリースノートは、このパッケージについて MSB3030 に触れている | 短いフォルダーでビルドするか、ラボのようにビルドの出力先を移す（[L400-08](../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順が失敗したとき)） |
| `microvm` の feature と Cargo 1.100 で `failed to run custom build command for mxc-sdk v1.3.0` | Cargo 1.100.1 は、ビルドスクリプトの出力フォルダーを、`mxc-sdk` が探さない場所に置いた | Rust 1.93 でビルドする（[L400-08](../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順が失敗したとき)） |
| `MXC_FFI_DIR must be an absolute path`（TypeScript） | SDK は相対パスを受け付けない | 絶対パスを使う（[L400-06](../../workshops/L400-06-build-from-source/README.ja.md#手順が失敗したとき)） |
| `bash: ./build.sh: Permission denied`、または `Unknown option: --all` | Git は `build.sh` を実行権限なしで保存しており、スクリプトに `--all` はない | `bash build.sh --debug`（[L400-06](../../workshops/L400-06-build-from-source/README.ja.md#手順が失敗したとき)） |
| `build.bat` が、間違ったオプションに使い方を表示して 0 で終了する。また、コードによれば、npm のエラーの後でも `Build complete.` で終わる | `build.bat` は使い方を表示した後に 0 を返し、npm のエラーでは止まらない | 出力を読み、必要なファイルがあることを確かめる（[L400-06](../../workshops/L400-06-build-from-source/README.ja.md#手順が失敗したとき)） |
| TypeScript のプログラムの stderr に `whoami: extra operand ‘/user’`（Git Bash） | TypeScript の SDK は、Windows で読み込まれるときに `whoami /user` を実行し、Git Bash は GNU の `whoami` を先に見つける | PowerShell かコマンドプロンプトから実行する（[L300-05](../../workshops/L300-05-policy-tests/README.ja.md#手順が失敗したとき)） |

## Copilot のローカルサンドボックス

ポリシーは Copilot が決め、MXC が強制します（[06 GitHub Copilot と MXC](06-github-copilot-and-mxc.md#copilot-が-mxc-を使う仕組み)）。ここにあるメッセージは Copilot のものです。サンドボックスの働きは [L100-02](../../workshops/L100-02-copilot-local-sandbox/README.ja.md) で、その managed settings は [L400-05](../../workshops/L400-05-copilot-managed-settings/README.ja.md) で示しています。

| 現象 | 原因 | 対処 |
|---|---|---|
| `Windows sandboxing requires BaseContainer` | この Windows では、Copilot のサンドボックスを動かせない | Windows を更新する（[対応しているバージョン](https://aka.ms/ghcp-sandbox-os-support)、[L400-05](../../workshops/L400-05-copilot-managed-settings/README.ja.md#手順が失敗したとき)） |
| ``Bubblewrap (bwrap) is unavailable. (`bwrap` was not found on PATH.)`` | Bubblewrap がない | `bubblewrap` のパッケージを入れる（[L400-05](../../workshops/L400-05-copilot-managed-settings/README.ja.md#手順が失敗したとき)、[L100-02](../../workshops/L100-02-copilot-local-sandbox/README.ja.md#前提条件)） |
| `Cannot start sandboxed command: Bubblewrap cannot start sandboxed commands or services with this policy because its private network is unavailable.` | Ubuntu 24.04 のように、AppArmor が特権なしのユーザー名前空間を制限している | [L400-05](../../workshops/L400-05-copilot-managed-settings/README.ja.md#手順が失敗したとき)と [L300-04](../../workshops/L300-04-linux-backends/README.ja.md#前提条件)を参照 |
| `Copilot will not start until the managed policy can be resolved.`（Linux） | managed settings のファイルが、グループかすべてのユーザーから書き込める、シンボリックリンクである、または `root` の所有でない | `sudo install -m 0644 -o root -g root` で配布し直す（[L400-05](../../workshops/L400-05-copilot-managed-settings/README.ja.md#8-copilot-が拒否するファイルを配布するlinux)） |
| `-p` の実行で `Permission denied because no interactive user response was available` | Copilot 自身のパスの確認がパスについて尋ねる必要があったが、`-p` の実行では尋ねられない。コマンドは MXC まで届いていない | 手順 4 のように、その実行に `--allow-all-paths` を付ける（[L100-02 の手順 4](../../workshops/L100-02-copilot-local-sandbox/README.ja.md#4-サンドボックスの中で-copilot-に実行させる)） |
| セッションのログに `"shell_error_category":"sandbox_denied"` | Copilot 自身による結果の読み取りで、サンドボックスが何かを拒否したらしいという意味 | コマンドが何を必要としたかを確かめる（[L100-02 の手順 5](../../workshops/L100-02-copilot-local-sandbox/README.ja.md#5-copilot-の記録を読む)） |

## 残るものと片付け

| 現象 | 原因 | 対処 |
|---|---|---|
| 開始した IsolationSession のコンテナーごとに、隠しフォルダー `C:\Users\<computername>_<agent>_$` が残る | プロビジョニング解除はコンテナーのアカウントとプロファイルを消すが、このフォルダーは消さない。開いたり消したりできるのは管理者だけ | [L300-02](../../workshops/L300-02-isolation-session/README.ja.md#片付け)のコマンドでフォルダーを一覧し、管理者に消してもらう |
| プログラムが見失ったライフサイクルのコンテナー | MXC は呼び出しの間で状態を持たないので、コンテナーにたどり着く手段はコンテナー ID だけ | ID を保存し、失敗した後もプロビジョニング解除する（[アーキテクチャ 10](architecture/10-lifecycle-and-io.md#id-は呼び出し側が持つ)） |
| Windows Sandbox のコンテナーに対応付けたフォルダーが、プロビジョニング解除の後も使用中のまま | VM のプロセスが、しばらく動き続ける | プロセスが終わってから消す（[L400-07](../../workshops/L400-07-windows-sandbox/README.ja.md#片付け)） |
| `%LOCALAPPDATA%\Microsoft\MXC\capture-denials` にある Learning Mode のファイル | `retainEtl` を付けた実行や、失敗した実行は、ETL ファイルを残す | MXC は、次のキャプチャを始めるときに、7 日以上たった保存済みのファイルを消す（[アーキテクチャ 11](architecture/11-learning-mode-internals.md#etl-とその削除)） |

## 詳しい情報を得る

- **`--debug`** は、リクエストを実行しながら MXC の手順を表示します。ワンショットの実行では、手順は stdout に出て、コマンドの出力と混ざります。手で使うためのもので、出力を読むツールの中では使わないでください（[アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#デバッグ出力)）。
- **`--log-file <path>`** は、MXC の説明文と監査レコードをファイルに追記します。ファイルにはパス、ケーパビリティ、ポリシーの形が出るので、機密情報として扱ってください（[アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#--log-file)）。
- **`MXC_DIAG_CONSOLE=1`** は、`MXC_DIAG_PIPE_TOKEN` と合わせて使い、MXC の説明文を診断コンソールに送ります。Windows では、拒否されたアクセスのチェックも記録します。コンソールがそれを読むには、昇格が必要です（[アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#mxc_diag_console-と診断コンソール)）。
- **`lxc-exec`** は `lxc-start` をフォアグラウンドで起動し、SDK では見えない `lxc-start` のエラーを残します（[L300-04](../../workshops/L300-04-linux-backends/README.ja.md#手順が失敗したとき)）。
- **Learning Mode** は、コマンドが何にアクセスしようとしたかを記録します。何を許可すればよいか分からないときに役立ちます（[L300-01](../../workshops/L300-01-learning-mode/README.ja.md)、[09 ポリシーのレシピ集](09-policy-cookbook.md#実行の記録からポリシーを作る)）。
- **上流のトラブルシューティングの表**には、ほかのメッセージも載っています。[Bubblewrap](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1257-L1269)、[LXC](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L431-L441)、[WSLc](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L870-L888)、[Hyperlight](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L156-L173)、[Seatbelt](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L836-L892) の表です。IsolationSession には、[ワンショットの実行](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L349-L361)と[ライフサイクル](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L594-L601)の既知の問題が挙がっています。
- 上流の文書と、観察した動作が違っていた箇所は、それぞれのページに書いてあります。そうした違いは、[13 リリースと移行](13-releases-and-migration.md#文書と動作の違い)にまとめて示しています。

## 検証した内容

| 項目 | 値 |
|---|---|
| 日付 | 2026-12-26 |
| Windows | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64。リリースの `wxc-exec` v1.3.0 x64。Windows の curl 8.21.0。CPU の負荷は 12〜53% |
| Linux | 同じ PC の WSL2：Ubuntu 24.04.1 LTS、カーネル 6.18.64.2-microsoft-standard-WSL2。Bubblewrap 0.9.0。リリースの `lxc-exec` v1.3.0 x64。curl 8.5.0。ロードアベレージは 0.34〜0.43 |
| 方法 | Node.js のスクリプトで、`wxc-exec` で 16 件、`lxc-exec` で 11 件のリクエストを実行し、それぞれの出力と終了コードを、このページの記述と照らし合わせた。対象は、拒否されるリクエスト、失敗するコマンド、拒否されるファイル、作業フォルダーの各ケース、`dir`、タイムアウト、0xC0000142 の失敗、遮断されるネットワークの接続、`PATH` にツールがないときの Bubblewrap。Node.js は Windows のエラーのダイアログを無効にするので、0xC0000142 の実行はすぐに終わった。ほかに WSL2 で 2 回実行し、相対パスの基準になるフォルダーを確かめた。同じ日の後ほど、CPU の負荷が 38〜61% のときに Windows でドライランを行い、拒否の表の最後の行を得た |
| ほかのページから引いたもの（実行し直していない） | それ以外の行すべて。各行のリンク先のページに、メッセージをいつどこで見たかが書いてある |
| 確かめていないこと | このページのための、LXC、WSLc、IsolationSession、Windows Sandbox、MicroVM、Hyperlight の失敗。macOS。ARM64 の Windows。26300 以外の Windows のビルド。英語以外の表示言語 |

## まとめ

- まず `{"error":…}` の行を探します。あれば MXC が失敗し、なければコマンドが失敗しています。
- 終了コード 1 は MXC が拒否したリクエスト、-1（Linux では 255）はホストか実行の失敗を表します。それ以外の終了コードは、0xC0000142 を除いてコマンド自身のものです。また、コマンド自身が 1 や 255 で終了することもあります。
- Windows では、多くの失敗の原因は作業フォルダーか UI のポリシーです。`cwd` には許可したフォルダーを指定し、`user32.dll` をインポートするプログラムには UI を許可します。
- 完全なパスを書きます。Windows は相対パスを拒否し、Linux は実行ツールを動かしたフォルダーを基準にします。
- Linux のホストでの失敗の多くは、ユーザー名前空間が原因です。まず AppArmor を確かめます。
- タイムアウトまで待つ実行は、入力かエラーのダイアログを待っているか、PC の負荷のせいかもしれません。

## 次のステップ

- [アーキテクチャ 12（診断とテレメトリ）](architecture/12-diagnostics-and-telemetry.md)：エンベロープ、ログ、診断コンソールの詳細
- [09 ポリシーのレシピ集](09-policy-cookbook.md)：よくある間違いを避けるポリシー
- [08 セキュリティモデル](08-security-model.md)：MXC が守るものと守らないもの
- ラボ [L200-05](../../workshops/L200-05-pre-run-checks/README.ja.md)：実行する前に、リクエストとホストを確かめる
