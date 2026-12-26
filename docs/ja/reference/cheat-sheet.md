# チートシート

[English](../../en/reference/cheat-sheet.md) | 日本語

このページでは、MXC v1.3.0 の実行ツールのオプション、リクエストのフィールド、SDK の呼び出し、エラーコードを 1 か所にまとめます。作業しながら調べるためのページです。各行には、タグ `v1.3.0` の出典へのリンクを付けています。「使った場所」の列には、そのオプションや呼び出しを実行して結果を記録したラボやガイドのページを示します。「なし」は、このガイドで実行していないことを表します。その場合、内容の説明はヘルプの文や出典によります。各バックエンドが何に対応しているかは、[バックエンドの対応表](backend-matrix.md) を見てください。内容は 2026-12-26 時点のものです。

## 実行ツール

実行ツールは、リクエストのファイルを実行するコマンドラインのプログラムです。Windows では `wxc-exec`、Linux では `lxc-exec`、macOS では `mxc-exec-mac` を使います。入手する場所は [05 MXC の環境の準備](../05-setup.md#手順-3実行ツールを入手する) にあります。

### wxc-exec（Windows）

オプションは [main.rs L34-L236](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L34-L236) で宣言されています。v1.3.0 のリリースのヘルプは、使い方を `wxc-exec.exe [OPTIONS] [CONFIG_PATH] [-- <COMMAND>...]` と表示します（[01 全体像とレイヤー](../architecture/01-overview-and-layers.md#実行ツールで見えること)）。

| オプション | 内容 | 出典 | 使った場所 |
|---|---|---|---|
| `CONFIG_PATH` | リクエストのファイル。最初の引数として渡す | [L37-L39](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L37-L39) | [L100-01 の手順 5](../../../workshops/L100-01-run-with-wxc-exec/README.ja.md#5-リクエストを実行する) |
| `--config <path>` | リクエストのファイル。名前付きの引数として渡す | [L41-L43](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L41-L43) | [L300-01 の手順 5](../../../workshops/L300-01-learning-mode/README.ja.md#5-wxc-exec-にポリシーを提案させる) |
| `--config-base64 <text>` | base64 でエンコードした JSON のリクエスト | [L45-L47](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L45-L47) | なし |
| `--config-env` | base64 のリクエストを環境変数 `MXC_CONFIG_BASE64` から読む。リクエストがコマンドラインに出ない。`--config` や `--config-base64` とは併用できない | [L49-L52](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L49-L52) | なし |
| `--debug` | 診断のメモを出力する。ワンショットの実行では、SECTION の行が stdout に出る | [L54-L56](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L54-L56)、[L383-L393](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L383-L393) | [L100-01 の手順 7](../../../workshops/L100-01-run-with-wxc-exec/README.ja.md#7-実行の中身をのぞく) |
| `--experimental` | 実験的なバックエンドを許可する | [L58-L60](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L58-L60) | [L400-08 の手順 4](../../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順-4microvm-でプローブを実行する) |
| `--use-new-isosession` | IsolationSession の新しい実装を使う。`--experimental` と、Cargo の機能 `isosession-new` を有効にしたビルドが必要 | [L62-L66](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L62-L66) | なし |
| `--dry-run` | リクエストを解析して検証し、実行せずに終了する | [L68-L70](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L68-L70) | [L200-05 の手順 4](../../../workshops/L200-05-pre-run-checks/README.ja.md#4-コマンドラインで確かめる) |
| `--operation <phase>` | ライフサイクルのフェーズを 1 つ実行する。`provision-session`、`provision`、`start`、`exec`、`stop`、`deprovision`、`deprovision-session` のどれか。フェーズを選ぶのはこのオプションだけで、リクエストのファイルでは選ばない | [L72-L92](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L72-L92)、[L250-L259](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L250-L259) | [L300-02 の手順 4](../../../workshops/L300-02-isolation-session/README.ja.md#4-コンテナーを残してもう一度実行する)、[L300-03 の手順 4](../../../workshops/L300-03-wslc/README.ja.md#4-コンテナーを残してもう一度実行する) |
| `--container-id <id>` | `start`、`exec`、`stop`、`deprovision` の対象のコンテナー（JSON の `sandboxId`）。`--operation` が必要 | [L94-L96](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L94-L96) | [L300-02 の片付け](../../../workshops/L300-02-isolation-session/README.ja.md#片付け) |
| `--session-id <id>` | `provision-session` が返したセッション。`deprovision-session` で使う。`--container-id` とは併用できない | [L98-L104](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L98-L104) | なし |
| `--log-file <path>` | 診断のログをファイルに追記する。ファイルがなければ作る | [L106-L108](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L106-L108) | [L400-08 の手順 4](../../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順-4microvm-でプローブを実行する) |
| `--setup-hyperlight[=<runtimes>]` | ウォームアップした Hyperlight のスナップショットを入れて終了する。既定のランタイムは `agent`。ランタイムは `agent`、`python`、`python-shell`、`node`、`bash`、`dotnet-jit` | [L110-L127](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L110-L127) | [L400-08 の手順 9](../../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順-9hyperlight) |
| `--force` | Hyperlight のスナップショットを作り直す。`--setup-hyperlight` が必要 | [L129-L133](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L129-L133) | なし |
| `--setup-wslc` | WSLc のイメージをローカルのキャッシュに取得して終了する。`--image` が必要 | [L135-L141](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L135-L141) | [L300-03 の前提条件](../../../workshops/L300-03-wslc/README.ja.md#前提条件) |
| `--image <ref>` | 取得するイメージ。繰り返し指定できる。`--setup-wslc` が必要 | [L143-L148](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L143-L148) | [L300-03 の前提条件](../../../workshops/L300-03-wslc/README.ja.md#前提条件) |
| `--storage-path <path>` | WSLc のストア。既定は `%TEMP%\mxc-wslc-sessions`。`wslc.storagePath` と同じにする。`--setup-wslc` が必要 | [L150-L155](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L150-L155) | なし |
| `--wslc-daemon-slots <n>` | ライフサイクルのコンテナー用に、ストアのスロットも先頭から n 個準備する。0 から 64 まで（既定は 0）。`--setup-wslc` が必要 | [L157-L168](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L157-L168) | [L300-03 の前提条件](../../../workshops/L300-03-wslc/README.ja.md#前提条件) |
| `--probe` | このホストの ProcessContainer で何ができるかを、何も起動せずに JSON で出力する。リクエストを渡すと、ProcessContainer で強制できないときに 1 で終了する | [L170-L173](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L170-L173)、[L1003-L1046](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1003-L1046) | [L100-01 の手順 1](../../../workshops/L100-01-run-with-wxc-exec/README.ja.md#1-ホストを確かめる)、[手順 4](../../../workshops/L100-01-run-with-wxc-exec/README.ja.md#4-このホストでリクエストを強制できるかを確かめる) |
| `--telemetry-consent <action>` | 任意のテレメトリへの同意を、サンドボックスを起動せずに表示、要求、撤回する（`status`、`request`、`withdraw`） | [L175-L204](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L175-L204)、[consent_cli.rs L22-L29](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/telemetry/consent_cli.rs#L22-L29) | なし |
| `--telemetry-consent-locale <tag>` | 同意の要求に使う言語。BCP 47 のタグで指定する。`--telemetry-consent` が必要 | [L206-L208](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L206-L208) | なし |
| `--force-reclaim` | Windows Sandbox：MXC が起動したと証明できない、実行中のサンドボックスを破棄する。ほかの人が起動したサンドボックスも止めることがある | [L210-L215](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L210-L215) | 読むだけ（実行しない）：[L400-07 の手順 7](../../../workshops/L400-07-windows-sandbox/README.ja.md#手順-7mxc-の破棄と回復のしくみを読む) |
| `--audit` | コマンドラインから使う Learning Mode。拒否を許可して記録しながらコマンドを実行し、ETL のトレースを残して、ポリシーのファイルを書き出す。ProcessContainer だけ。コマンドは強制なしで実行される | [L217-L222](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L217-L222) | [L300-01 の手順 5](../../../workshops/L300-01-learning-mode/README.ja.md#5-wxc-exec-にポリシーを提案させる) |
| `--audit-verbose` | `--audit` が記録からポリシーを作る過程の詳細を出力する | [L224-L227](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L224-L227) | なし |
| `-- <command>...` | `--` の後のコマンドで `process.commandLine` を置き換える | [L229-L236](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L229-L236) | [L100-01 の手順 6](../../../workshops/L100-01-run-with-wxc-exec/README.ja.md#6-許可されることと拒否されることを試す) |

`--help` でヘルプを表示します。コマンドに `version` 属性がないため（[main.rs L35](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L35)）、`wxc-exec` には `--version` がありません。`--available-backends` もありません。バージョンはファイルから読みます。v1.3.0 のリリースでは、`(Get-Item wxc-exec.exe).VersionInfo.ProductVersion` の結果は `1.3.0+6ed7dd96` でした（[13 リリースと移行](../13-releases-and-migration.md#手元のバージョンを確かめる)）。

- コマンドが実行された場合、`wxc-exec` はそのコマンドの終了コードで終了します（[main.rs L1642-L1648](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L1642-L1648)）。
- ワンショットの実行では、エラーのエンベロープは stderr に出ます。ライフサイクルの操作では、応答と同じ stdout に出ます（[main.rs L784-L802](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L784-L802)、[12 診断とテレメトリ](../architecture/12-diagnostics-and-telemetry.md#エンベロープの出力先)）。
- 同意のオプションを使ったコマンドラインを解析できないとき、`wxc-exec` は 64 で終了します（[main.rs L285-L290](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L285-L290)）。
- ライフサイクルの 7 つのフェーズのコマンドラインは、[10 ライフサイクルと入出力](../architecture/10-lifecycle-and-io.md#実行ツールがフェーズを受け取る方法) にあります。

### lxc-exec（Linux）

オプションは [linux_executor_arguments.rs L11-L76](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L11-L76) で宣言されています。

| オプション | 内容 | 出典 | 使った場所 |
|---|---|---|---|
| `CONFIG_PATH` | リクエストのファイル。最初の引数として渡す | [L14-L16](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L14-L16) | [L200-05 の手順 4](../../../workshops/L200-05-pre-run-checks/README.ja.md#4-コマンドラインで確かめる) |
| `--config <path>` | リクエストのファイル。名前付きの引数として渡す | [L18-L20](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L18-L20) | なし |
| `--config-base64 <text>` | base64 でエンコードした JSON のリクエスト | [L22-L24](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L22-L24) | なし |
| `--debug` | 診断のメモを出力する | [L26-L28](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L26-L28) | [L400-06 の手順 5](../../../workshops/L400-06-build-from-source/README.ja.md#5---debug-の各行をコードに対応させる) |
| `--delete` | コンテナーを削除する。`--containername` が必要 | [L30-L32](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L30-L32)、[main.rs L57-L61](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/main.rs#L57-L61) | なし |
| `--containername <name>` | `--delete` の対象のコンテナー | [L34-L36](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L34-L36) | なし |
| `--experimental` | 実験的なバックエンドを許可する | [L38-L40](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L38-L40) | なし |
| `--available-backends` | このホストで実行できるバックエンドを JSON で出力して終了する | [L42-L44](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L42-L44)、[main.rs L37-L48](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/main.rs#L37-L48) | [05 MXC の環境の準備](../05-setup.md#実行ツールに聞く)、[L200-05 の手順 4](../../../workshops/L200-05-pre-run-checks/README.ja.md#4-コマンドラインで確かめる) |
| `--dry-run` | リクエストを解析して検証し、実行せずに終了する | [L46-L48](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L46-L48)、[main.rs L126-L129](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/main.rs#L126-L129) | [L200-05 の手順 4](../../../workshops/L200-05-pre-run-checks/README.ja.md#4-コマンドラインで確かめる) |
| `--log-file <path>` | 診断のログをファイルに追記する。ファイルがなければ作る | [L50-L52](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L50-L52) | なし |
| `--setup-hyperlight[=<runtimes>]` | ウォームアップした Hyperlight のスナップショットを入れて終了する。既定のランタイムは `agent`。ランタイムは `wxc-exec` と同じ | [L54-L71](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L54-L71) | なし |
| `--force` | Hyperlight のスナップショットを作り直す。`--setup-hyperlight` が必要 | [L73-L75](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/linux_executor_arguments.rs#L73-L75) | なし |

`lxc-exec` には `--probe`、`--operation`、`--container-id`、`--config-env`、`--audit`、`--version` がなく、`--` の後のコマンドも受け取りません。MXC が拒否したり失敗したりしたときは、MXC のエラーの終了コードで終了します（[main.rs L113-L115](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/main.rs#L113-L115)）。それ以外のときは、コマンドの終了コードで終了します（[main.rs L142-L147](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/lxc/src/main.rs#L142-L147)）。

### mxc-exec-mac（macOS）

このガイドでは `mxc-exec-mac` を実行していません。以下は出典から読み取ったものです（[main.rs L29-L65](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/mxc_darwin/src/main.rs#L29-L65)）。最初の引数にリクエストのファイルを取り、オプションは `--config`、`--config-base64`、`--debug`、`--experimental`、`--dry-run`、`--log-file`、`--audit` です。`--audit` は Seatbelt の `captureDenials` を `allow` のモードで実行し、リクエストの `seatbelt.captureDenials` とは併用できません（[main.rs L67-L68](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/mxc_darwin/src/main.rs#L67-L68)）。`--probe`、`--available-backends`、`--operation`、`--version` はありません。

## リクエスト

### 契約のバージョン

| `version` | 内容 | 出典 |
|---|---|---|
| `0.9.0-alpha` | 公開済み。MXC が今も受け付ける最も古いバージョン | [schema.md L891-L900](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L891-L900) |
| `1.0.0` | 公開済み。現在の安定版の契約 | [schema.md L891-L900](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L891-L900) |
| `1.1.0-alpha` | 開発用の契約。実験的な機能を含み、予告なく変わることがある | [schema.md L6-L10](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L6-L10)、[L891-L900](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L891-L900) |

バージョンは正確に書く必要があります。範囲や「最新」の指定はなく、省略したときの既定値もありません（[schema.md L882-L884](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L882-L884)、[02 契約とスキーマ](../architecture/02-contracts-and-schemas.md#厳密に指定する-3-つのバージョン)）。

### 最小限のリクエスト

これは [L100-01](../../../workshops/L100-01-run-with-wxc-exec/README.ja.md#3-リクエストを読む) のリクエストです。必須なのは `version` と `process.commandLine` だけで（[policy.md L37-L38](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L37-L38)、[L52](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L52)）、残りはポリシーです。`--` の後にコマンドを書くと、`process.commandLine` を省略できます（[main.rs L229-L236](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L229-L236)）。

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
  "network": { "egress": { "default": "deny" } }
}
```

実験的なバックエンドを使うリクエストは `1.1.0-alpha` を宣言し、呼び出し側が JSON の外で実験的なバックエンドを許可します。実行ツールでは `--experimental` を付け、V1.Dev の JSON API では実験的な機能のオプションを指定します（[02 基本概念](../02-core-concepts.md#実験的なバックエンドと許可)）。次のリクエストは、[09 実験的なバックエンド](../architecture/09-experimental-backends.md#hyperlight) で Hyperlight に実行させたものです。

```json
{
  "version": "1.1.0-alpha",
  "containment": "hyperlight",
  "process": {
    "commandLine": "import sys, platform; print('hello from hyperlight', sys.version.split()[0], platform.system())",
    "timeout": 60000
  },
  "hyperlight": { "runtime": "python" }
}
```

`--experimental` を付けないと、`wxc-exec` はこのリクエストを `backend_unavailable` で拒否し、-1 で終了しました。メッセージは「the 'hyperlight' backend is experimental; enable experimental features to use it」でした。`--experimental` を付けると `hello from hyperlight 3.12.15 Unikraft` を出力し、0 で終了しました（[09 実験的なバックエンド](../architecture/09-experimental-backends.md#この-pc-で観察したこと)）。[L400-08 の手順 9](../../../workshops/L400-08-microvm-hyperlight/README.ja.md#手順-9hyperlight) では、ホストのフォルダーを使う、もっと長いリクエストを Hyperlight で実行します。SDK は、同じ JSON を V1.Dev の API で受け取ります。TypeScript では `runJson(json, { experimental: true })`（[dev.md L10-L28](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/dev.md?plain=1#L10-L28)）、C# では `RunJson(json, new JsonOptions { Experimental = true })`（[dev.md L11-L32](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/dev.md?plain=1#L11-L32)）、Rust では `v1::dev::run_json` と `JsonOptions { experimental: true }`（[dev.md L10](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/dev.md?plain=1#L10)、[L265](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/dev.md?plain=1#L265)）です。

### ポリシーのフィールド

作成して実行するリクエストのフィールドと、その説明のコメントは、[schema.md L234-L398](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L234-L398) にあります。下の既定値は、schema.md かポリシーのリファレンスが示しているものです。「記載なし」は、どちらにも既定値がないことを表します。

| フィールド | 型 | 既定値 | 内容 | 出典 |
|---|---|---|---|---|
| `version` | 文字列 | 必須 | 契約のバージョン（正確に書く） | [schema.md L238](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L238) |
| `containerId` | 文字列 | バックエンドが名前を付ける | 呼び出し側が選ぶコンテナーの ID。NUL 文字は使えない | [schema.md L239-L242](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L239-L242) |
| `containment` | 文字列 | ホストのネイティブなプロセスのサンドボックス | インテント（`process`、`vm`、`microvm`）かバックエンド。`process` は、Windows では `processcontainer`、Linux では `bubblewrap`、macOS では `seatbelt` になる。選んだバックエンドのセクションだけを受け付ける | [policy.md L39](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L39)、[schema.md L708-L732](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L708-L732) |
| `lifecycle.destroyOnExit` | 真偽値 | `true` | コマンドが終わったらコンテナーを削除する | [policy.md L43](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L43)、[schema.md L245-L248](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L245-L248) |
| `lifecycle.preservePolicy` | 真偽値 | `false` | コマンドが終わった後も、コンテナーのポリシーを残す（バックエンドが対応している場合） | [policy.md L43](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L43)、[schema.md L245-L248](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L245-L248) |
| `process.commandLine` | 文字列 | 必須（`--` の後にコマンドを書く場合を除く） | 実行するコマンド | [schema.md L251](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L251) |
| `process.cwd` | 文字列 | 許可したフォルダーからバックエンドが選ぶ | 作業ディレクトリ | [schema.md L252-L255](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L252-L255)、[L468-L496](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L468-L496) |
| `process.env` | 文字列のリスト（`NAME=value`） | バックエンドの既定の環境 | `inheritDefaultEnv` が `true` でなければ、バックエンドの既定の環境を置き換える。ProcessContainer では `SYSTEMROOT` と `LOCALAPPDATA` を含める必要がある。IsolationSession、MicroVM、Windows 365 for Agents は、`inheritDefaultEnv: true` のときだけ受け付ける。Windows Sandbox と Hyperlight では、ゲストに届かなかった（[バックエンドの対応表](backend-matrix.md#各バックエンドが強制すること)） | [schema.md L256](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L256)、[L506-L529](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L506-L529) |
| `process.inheritDefaultEnv` | 真偽値 | `false` | バックエンドの既定の環境に `env` を重ねる | [schema.md L257](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L257)、[L511-L517](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L511-L517) |
| `process.timeout` | 整数（ミリ秒） | 記載なし | コマンドを待つ時間。ProcessContainer、WSLc、LXC では `0` で時間制限なし。W365 for Agents は `0` をサービスに送り、サービスが上限を決める | [schema.md L258](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L258)、[L498-L504](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L498-L504)、[policy.md L54](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L54) |
| `filesystem.readwritePaths` | 文字列のリスト | 空 | 読み書きできるパス | [schema.md L547-L551](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L547-L551) |
| `filesystem.readonlyPaths` | 文字列のリスト | 空 | 読めるが書けないパス | [schema.md L547-L551](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L547-L551) |
| `filesystem.deniedPaths` | 文字列のリスト | 空 | まったくアクセスできないパス | [schema.md L547-L551](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L547-L551) |
| `processContainer.filesystem.enumeratePaths` | 文字列のリスト | 空 | ファイルは読めないが、中の一覧は取れるフォルダー。ProcessContainer だけ | [schema.md L573](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L573) |
| `network.egress.default` | `allow` か `deny` | `deny` | 外向きの接続 | [schema.md L156-L157](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L156-L157) |
| `network.egress.allow`、`network.egress.deny` | ルール | なし | アドレス、プロトコル、ポートのルール。強制するバックエンドで使う | [schema.md L270-L277](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L270-L277) |
| `network.ingress.default` | `allow` か `deny` | `deny` | 内向きの接続 | [schema.md L158-L160](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L158-L160) |
| `network.ingress.hostLoopback` | `allow` か `deny` | `deny` | ホストのループバックからの接続。`ingress.default` とは別に決まる | [schema.md L158-L160](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L158-L160) |
| `runtimeConfig.networkProxy` | オブジェクト | なし | 呼び出し側が動かす HTTP と HTTPS のプロキシ。外向きの直接のルールとは併用できない | [schema.md L151-L157](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L151-L157) |
| `ui.disable` | 真偽値 | `true` | UI へのアクセスをすべて止める | [schema.md L677-L681](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L677-L681) |
| `ui.clipboard` | `none`、`read`、`write`、`all` | `none` | クリップボードへのアクセス | [schema.md L677-L681](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L677-L681) |
| `ui.injection` | 真偽値 | `false` | 合成したキーボードとマウスの入力 | [schema.md L677-L681](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L677-L681) |
| `processContainer.leastPrivilege` | 真偽値 | 記載なし | `true` は拒否される | [schema.md L292](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L292) |
| `processContainer.capabilities` | 文字列のリスト | なし | ケーパビリティの名前（`internetClient` など） | [schema.md L293](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L293) |
| `processContainer.captureDenials` | オブジェクト（`mode`、`outputPath`、`retainEtl`） | `mode` は `block`、`retainEtl` は `false` | Windows の Learning Mode。拒否して記録する（`block`）か、許可して記録する（`allow`） | [schema.md L297-L317](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L297-L317) |
| `telemetry.enabled` | 真偽値 | なし | 互換性のために受け付ける。必須のイベントのオンとオフは切り替えない | [schema.md L376-L379](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L376-L379) |

IsolationSession と WSLc は、`ui` セクションのあるリクエストを拒否します（[schema.md L683-L699](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L683-L699)）。バックエンドごとのセクション（`lxc`、`seatbelt`、`wslc`、`hyperlight`、`microvm` など）は [schema.md L320-L397](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L320-L397) にあります。`fallback.allowDaclMutation` は受け付けますが、無視されます（[schema.md L399-L403](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L399-L403)）。よくある作業のリクエストの全体は、[09 ポリシーのレシピ集](../09-policy-cookbook.md) にあります。

### ライフサイクルのリクエストファイル

- `wxc-exec --operation` に渡すファイルには、`phase`、`sandboxId`、`sessionId` を書きません。実行ツールが `--operation`、`--container-id`、`--session-id` から補います（[schema.md L48-L55](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L48-L55)）。どれかがすでに書かれているファイルは `malformed_request` で拒否され、終了コードは 1 です（[このページのための実行](#このページのための実行)）。`phase` と `sandboxId` については単体テストもあります（[config_parser.rs L5188-L5204](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L5188-L5204)）。[10 ライフサイクルと入出力](../architecture/10-lifecycle-and-io.md#実行ツールがフェーズを受け取る方法) も見てください。
- `provision` と `provision-session` は `containment` を指定します。`deprovision-session` も同じです。`start`、`exec`、`stop`、`deprovision` は ID からコンテナーを見つけるので `containment` を受け付けず、ファイルは `{"version":"1.0.0"}` だけで済みます（[schema.md L768-L784](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L768-L784)）。
- このリポジトリでは、そのようなファイルの名前を `<name>.<phase>.json` にするか、ページのブロックの前に `<!-- mxc-config: phase=<phase> -->` を置きます。こうすると、検査がそのフェーズのリクエストとして検証します（[CONTRIBUTING.ja.md](../../../CONTRIBUTING.ja.md)）。
- L300-02 は、`configs/leftover.provision.json`（`{"version":"1.0.0","containment":"isolation_session","network":{"egress":{"default":"allow"},"ingress":{"default":"allow","hostLoopback":"allow"}}}`）で IsolationSession のコンテナーをプロビジョニングし、`configs/leftover.deprovision.json`（`{"version":"1.0.0"}`）で削除します（[L300-02 の手順 4](../../../workshops/L300-02-isolation-session/README.ja.md#4-コンテナーを残してもう一度実行する)）。
- ライフサイクルの JSON は [schema.md L734-L823](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L734-L823) で説明されています。

## SDK の呼び出しの対照表

パッケージは、npm の `@microsoft/mxc-sdk`（`@microsoft/mxc-sdk/v1` から import する）、NuGet の `Microsoft.Mxc.Sdk`（`using Microsoft.Mxc.Sdk.V1;`）、crates.io の `mxc-sdk`（`use mxc_sdk::v1;`）で、どれも 1.3.0 です。API のリファレンスは [TypeScript](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1)、[C#](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1)、[Rust](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1) にあります。表には、呼び出しと、よく読むメンバーを示します。プログラムの全体はラボにあります。

| 作業 | TypeScript | C# | Rust | ラボ |
|---|---|---|---|---|
| このホストで MXC を使えるか | `getPlatformSupport()` → `.isSupported`、`.reason` | `MxcPlatform.GetPlatformSupport()` → `.IsSupported`、`.Reason` | `v1::platform_support()` → `.is_supported`、`.reason` | [L100-03](../../../workshops/L100-03-sdk-quickstart/README.ja.md) |
| どのバックエンドを実行できるか | `getAvailableBackends()` → `.backend`、`.capabilities` | `MxcPlatform.GetAvailableBackends()` → `.Backend`、`.Capabilities` | `v1::available_backends()` → `.backend`、`.capabilities` | [L300-01](../../../workshops/L300-01-learning-mode/README.ja.md)、[L200-05](../../../workshops/L200-05-pre-run-checks/README.ja.md) |
| ProcessContainer をプローブする（Windows） | `probe()`、`probe(request)` → `.tier`、`.warnings`、`.error` | `MxcContainer.Probe()` → `.Tier`、`.Probes` | `v1::probe(None)`、`v1::probe(Some(&request))`（Windows のビルドだけ） | [L200-05](../../../workshops/L200-05-pre-run-checks/README.ja.md)、[L300-02](../../../workshops/L300-02-isolation-session/README.ja.md) |
| 1 回実行して出力を集める | `await run(request)` → `.stdout`、`.stderr`、`.exitCode`、`.timedOut` | `await MxcContainer.RunAsync(request)` → `.Stdout`、`.Stderr`、`.ExitCode`、`.TimedOut` | `v1::run(request, Default::default())` → `.stdout`、`.stderr`、`.outcome` | [L100-03](../../../workshops/L100-03-sdk-quickstart/README.ja.md) |
| 起動してストリームで読む | `await spawn(request)` → `.standardOutput`、`.standardError`、`.wait()` | `await MxcContainer.SpawnAsync(request)` → `.StandardOutput`、`.StandardError`、`.WaitAsync()` | `v1::spawn(request, Default::default())` → `.take_stdout()`、`.take_stderr()`、`.wait()` | [L200-04](../../../workshops/L200-04-ways-to-run/README.ja.md) |
| stdin に書き込む | `.standardInput?.end(text)` | `.StandardInput.WriteAsync(...)` の後に `Dispose()` | `.take_stdin()`、`write_all` の後に `drop` | [L200-04](../../../workshops/L200-04-ways-to-run/README.ja.md) |
| 実行中のコマンドを止める | `.kill()` | `.Kill()` | `.kill()` | [L200-04](../../../workshops/L200-04-ways-to-run/README.ja.md) |
| 端末（PTY）で実行する | `await spawnWithPty(request, { size })` → `.output`、`.resize()` | `MxcContainer.SpawnWithPty(request, options)` → `.Output`、`.Resize()` | `v1::spawn_with_pty(request, options)` → `.try_clone_reader()`、`.resize()` | [L200-04](../../../workshops/L200-04-ways-to-run/README.ja.md) |
| 呼び出し側の stdio を共有する | `await spawnWithExtendedOptions(request, { stdio: 'inherit' })` | `SpawnStdio.Inherit` を付けた `MxcContainer.SpawnWithExtendedOptions(request, ...)` | `SpawnStdio::Inherit` を付けた `v1::spawn_with_extended_options(request, options)` | [L200-04](../../../workshops/L200-04-ways-to-run/README.ja.md) |
| stdout と stderr を 1 本のパイプにまとめる | なし | `SpawnStdio.MergedPipes` | `SpawnStdio::MergedPipes` | [L200-04](../../../workshops/L200-04-ways-to-run/README.ja.md) |
| コンテナーをプロビジョニングする | `await provisionContainer({ containment: 'isolation_session', ... })` → `.containerId`、`.metadata` | `MxcLifecycle.ProvisionContainer(new IsolationSessionProvisionRequest(...))` → `.ContainerId`、`.Metadata` | `v1::container::provision_container(ProvisionRequest::isolation_session(...), ...)` → `.container_id`、`.metadata` | [L300-02](../../../workshops/L300-02-isolation-session/README.ja.md) |
| 開始、実行、停止、削除 | `await startContainer(id)`、`await runInContainer(id, request)`、`await stopContainer(id)`、`await deprovisionContainer(id)` | `MxcLifecycle.StartContainer(id)`、`RunInContainer(id, request)`、`StopContainer(id)`、`DeprovisionContainer(id)` | `v1::container::start_container(&id, ...)`、`v1::container::run_in_container(&id, request, ...)`、`v1::container::stop_container(&id, ...)`、`v1::container::deprovision_container(&id, ...)` | [L300-02](../../../workshops/L300-02-isolation-session/README.ja.md) |
| ライフサイクルのリクエストを実行せずに確かめる | `await validateProvision(request)` | `MxcLifecycle.ValidateProvision(request)` | `v1::container::validate_provision(request, ...)` | [L200-05](../../../workshops/L200-05-pre-run-checks/README.ja.md)、[L300-02](../../../workshops/L300-02-isolation-session/README.ja.md) |
| 拒否を記録する（Learning Mode） | `containment: { type: 'processcontainer', config: { captureDenials: { mode: 'block', outputPath } } }` → `.outputMetadata?.captureDenials` | `Containment = new Containment.ProcessContainer { CaptureDenials = new CaptureDenialsPolicy { ... } }` → `.OutputMetadata?.CaptureDenials` | `capture_denials: Some(...)` を設定した `ProcessContainerConfig` → `.output_metadata` | [L300-01](../../../workshops/L300-01-learning-mode/README.ja.md) |
| MXC のエラーを読む | `MxcError` → `.code`、`.message`、`.remediation` | `MxcException` → `.Code`、`.Message`、`.Remediation` | `v1::Error` → `.code.as_str()`、`.message`、`.remediation` | [L100-03](../../../workshops/L100-03-sdk-quickstart/README.ja.md) |

TypeScript では、`run`、spawn の関数、ライフサイクルの関数が Promise を返すため、表では `await` を付けています。`getPlatformSupport`、`getAvailableBackends`、`probe` は結果をそのまま返します。C# で Task を返すのは `RunAsync` と `SpawnAsync` だけです。表の Rust の関数は、どれも同期的に結果を返します（[TypeScript](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L101-L305)、[C#](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L113-L375)）。

SDK には、ワンショットのリクエストのドライランがありません。検証の関数は、ライフサイクルのリクエスト用だけです（[L200-05 の手順 3](../../../workshops/L200-05-pre-run-checks/README.ja.md#3-出力を読む)）。

## エラーと終了コード

MXC のエラーのコードは 12 個です（[mxc_error.rs L16-L73](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L16-L73)）。意味は [container-lifecycle.md L922-L935](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L922-L935) によります。それぞれへの対処は [10 トラブルシューティング](../10-troubleshooting.md#エラーコード) にあります。

| コード | .NET の `ErrorCode` | 実行ツールの終了コード | 意味 |
|---|---|---|---|
| `malformed_request` | `MalformedRequest` | 1 | リクエストの形が正しくない。JSON の誤り、フィールドの不足や不明なフィールド、そのフェーズが受け付けないフィールドなど |
| `unsupported_containment` | `UnsupportedContainment` | 1 | このビルドがそのバックエンドを知らない。ワンショットの実行で Windows に Linux のリクエストを渡した場合や、どのライフサイクルのバックエンドにも属さない接頭辞のコンテナー ID を渡した場合 |
| `unsupported_phase` | `UnsupportedPhase` | 1 | バックエンドが、その呼び出し方（ライフサイクルかワンショットか）に対応していない |
| `backend_unavailable` | `BackendUnavailable` | -1 | バックエンドに必要なものがないか、届かない。または、実験的なバックエンドが許可されていない |
| `malformed_id` | `MalformedId` | 1 | コンテナー ID の形が正しくない |
| `stale_id` | `StaleId` | 1 | ID が指すコンテナーを、バックエンドがもう知らない |
| `not_provisioned` | `NotProvisioned` | 1 | そのフェーズには、プロビジョニング済みのコンテナーが必要 |
| `not_started` | `NotStarted` | 1 | コンテナーはプロビジョニング済みだが、開始していない |
| `already_started` | `AlreadyStarted` | 1 | 実行中のコンテナーに `start` を呼んだ |
| `already_stopped` | `AlreadyStopped` | 1 | 停止したコンテナーに `stop` を呼んだ |
| `policy_validation` | `PolicyValidation` | 1 | 形の正しいリクエストが、バックエンドの規則に反している |
| `backend_error` | `BackendError` | -1 | バックエンドでのその他の失敗。詳しくは `details` にある |

- .NET の SDK の `ErrorCode` には、ほかに 4 つの値があり、上の 12 個のコードには含まれません。`NullArgument`（100）、`InvalidUtf8`（101）、`Panic`（102）、`ConsentWriteFailed`（103）です。リファレンスは `ErrorCode` を、ネイティブの FFI の境界を越えて返されるコードと説明しています（[types.md L347-L372](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L347-L372)）。
- 終了コード -1 は、PowerShell では `-1`、Node.js では 4294967295、Linux では 255 と表示されます（[L200-05 の手順 4](../../../workshops/L200-05-pre-run-checks/README.ja.md#4-コマンドラインで確かめる)、[versioning.md L868-L891](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L868-L891)）。
- コマンドが実行された場合、実行ツールはコマンドの終了コードで終了します。そのため、コマンド自身も 1 や 255 で終了することがあります。実行ツールの出力からこの 2 つを見分けられるのは、エラーのエンベロープ `{"error":{"code":...,"message":...}}` だけです。MXC はこれを診断の情報として扱い、認証された結果としては扱いません（[versioning.md L896-L899](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L896-L899)）。確実に見分ける必要があるプログラムは、SDK を使えます。SDK は、MXC のエラーを型付きの値で返します。
- L200-05 が `missing-program.json` で記録した `backend_error` のエンベロープには、`extended_error` のフィールドもありました。そこには、失敗した Windows の呼び出しと、そのエラーコードが書かれていました（[L200-05 の手順 4](../../../workshops/L200-05-pre-run-checks/README.ja.md#4-コマンドラインで確かめる)）。
- エンベロープは [mxc_error.rs L254-L283](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L254-L283) で組み立てられ、その形は [L326-L394](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L326-L394) で定義されています（[12 診断とテレメトリ](../architecture/12-diagnostics-and-telemetry.md#エラーのエンベロープ)）。

## 実行の前後の確認

| 確認すること | コマンド | このガイドで記録した結果 | 出典 |
|---|---|---|---|
| 実行ツールのバージョン（Windows） | `(Get-Item wxc-exec.exe).VersionInfo.ProductVersion` | `1.3.0+6ed7dd96` | [L100-01](../../../workshops/L100-01-run-with-wxc-exec/README.ja.md#自動で確かめる) |
| ホスト（Windows） | `wxc-exec.exe --probe` | 終了コード 0。`"tier": "base-container"`、`"warnings": []`、`"isolationSessionAvailable": true` を含む | [05 MXC の環境の準備](../05-setup.md#実行ツールに聞く)、[L100-01 の手順 1](../../../workshops/L100-01-run-with-wxc-exec/README.ja.md#1-ホストを確かめる) |
| ホスト（Linux） | `lxc-exec --available-backends` | LXC のないホストで `[{"backend":"bubblewrap","capabilities":["proxyEnforcement"]}]` | [05 MXC の環境の準備](../05-setup.md#実行ツールに聞く) |
| ホスト（プログラムから） | SDK のプラットフォームの対応状況と、利用できるバックエンド | 対応している。バックエンドとそのケーパビリティ | [05 MXC の環境の準備](../05-setup.md#sdk-に聞く) |
| このホストでリクエストを強制できるか（Windows） | `wxc-exec.exe --probe request.json` | 終了コード 0 と同じ JSON。強制できないときは、終了コード 1 と `error` のフィールド | [L100-01 の手順 4](../../../workshops/L100-01-run-with-wxc-exec/README.ja.md#4-このホストでリクエストを強制できるかを確かめる) |
| リクエストが正しいか | `wxc-exec.exe --dry-run request.json`、`lxc-exec --dry-run request.json` | 終了コード 0 と `Dry run completed. Result: validation passed`（[script_runner.rs L119](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L119)） | [L200-05 の手順 4](../../../workshops/L200-05-pre-run-checks/README.ja.md#4-コマンドラインで確かめる) |
| ライフサイクルのリクエストが正しいか | `wxc-exec.exe --operation provision --dry-run x.provision.json` | L300-02 のプロビジョニングのファイルで、終了コード 0 と stdout の `{"result":{}}`。拒否されたときは 1 で終了し、エンベロープを stdout に書く | [このページのための実行](#このページのための実行)、[L200-05 の手順 4](../../../workshops/L200-05-pre-run-checks/README.ja.md#4-コマンドラインで確かめる) |
| このホストで拒否を記録できるか | `processcontainer` のケーパビリティに `captureDenials` があるかを見る | `This host can record denials: ProcessContainer has the captureDenials capability.` | [L300-01](../../../workshops/L300-01-learning-mode/README.ja.md#期待する出力) |
| 実行がどう終わったか | 終了コードと stderr | コマンドの終了コードで、`{"error":...}` の行はない。拒否されたときはエンベロープが 1 行出て、終了コードは 1。`backend_unavailable` と `backend_error` では -1 | [L100-01 の手順 8](../../../workshops/L100-01-run-with-wxc-exec/README.ja.md#8-mxc-が受け付けないリクエストを見る) |
| 実行の中で何が起きたか | `wxc-exec.exe --debug request.json` | SECTION の行、出力、最後に `Exit code: 0 (0x00000000)` | [L100-01 の手順 7](../../../workshops/L100-01-run-with-wxc-exec/README.ja.md#7-実行の中身をのぞく) |
| ライフサイクルの作業の後 | `wxc-exec.exe x.deprovision.json --operation deprovision --container-id <id>` | コンテナーとそのアカウントが消える | [L300-02 の片付け](../../../workshops/L300-02-isolation-session/README.ja.md#片付け) |

確認で何でも見つかるわけではありません。[L200-05 の手順 4](../../../workshops/L200-05-pre-run-checks/README.ja.md#4-コマンドラインで確かめる) では、Windows の `wxc-exec` に 6 つのリクエストを渡しました。そのうち 2 つは比較のためのものです。正しい `echo.json` はドライランもプローブも通り、Linux のリクエスト `configs\linux\echo.json` はドライランが `unsupported_containment` で拒否しました（終了コード 1）。図には、誤りや変わった点のある、残りの 4 つのリクエストを示します。

<!-- figure:R02 -->
![図 R02：2 つの確認を通ったリクエストでも、実行すると失敗することがある](../../../assets/figures/ja/pre-run-checks.svg)

<details>
<summary>図 R02 の説明</summary>

4 つのリクエストファイルについて、Windows の wxc-exec を --probe 付き、--dry-run 付き、実際の実行の 3 通りで呼んだ結果の表。列は左から、リクエスト、--probe、--dry-run、実行で、結果の 3 列は、それぞれ wxc-exec を別々に呼んだもの。確認の 2 列の印は、チェックの印が止めた（終了コード 1）、× の印が通した（終了コード 0）。1 行目の relative-path.json（ポリシーに相対パス）は、--probe も --dry-run も止め、実行では MXC が拒否した（終了コード 1、policy\_validation）。2 行目の env-without-systemroot.json（SYSTEMROOT のない process.env）は、--probe が通し、--dry-run が止め、実行では MXC が拒否した（終了コード 1、policy\_validation）。3 行目の missing-program.json（存在しないプログラム）は、--probe も --dry-run も通し、実行では起動できなかった（終了コード -1、backend\_error）。4 行目の workload-exit-1.json（コマンドが 1 で終わる）は、確認を試しておらず、実行ではコマンドが終わった（終了コード 1、エンベロープなし）。下の強調した帯は、確認にも終了コードにも限界があること。どちらの確認もプログラムを起動しない。終了コード 1 は MXC の拒否でもコマンドの終了でも出る。確実に見分けるには SDK の型付きのエラーを使う。

</details>
<!-- /figure:R02 -->

Linux の `lxc-exec` でも同じ傾向でしたが、次の点が違いました。

- `..` を含むパス（`dot-dot.json`）：ドライランも実行も `policy_validation` で拒否し、終了コードは 1。
- 存在しないプログラム：ドライランは 0 で終了し、実行はシェルの `not found` を出して 127 で終了した。エンベロープは出なかった。
- 255 で終了するコマンドは 255 になる。Linux では -1 もこう見える。
- 相対パスは `lxc-exec` を実行したフォルダーから解決され、ドライランは警告を出すだけ。絶対パスを使う。

## このページのための実行

次の結果は、このページのために 2026-12-26 に、Windows 11 Enterprise 26H2（ビルド 26300.10191、x64）と `wxc-exec` 1.3.0+6ed7dd96 で記録しました。どの実行もコンテナーを作りません。

- `wxc-exec.exe --operation start --container-id zz:test <file>`。接頭辞 `zz` は、どのバックエンドにも属しません。4 つとも 1 で終了しました。
  - `{"version":"1.0.0"}` は `unsupported_containment` になった。ファイル自体は正しいため。
  - ファイルに `"phase":"start"` か `"sandboxId":"zz:json"` があると、フィールドの重複で `malformed_request` になった。
  - `"sessionId":"zz:json"` があると、不明なフィールドとして `malformed_request` になった。`start` は `sessionId` を受け付けないため。
- `wxc-exec.exe --operation provision --dry-run workshops\L300-02-isolation-session\configs\leftover.provision.json` は 0 で終了し、stdout に `{"result":{}}` を書きました。ドライランはバックエンドの検証だけを呼び、`provision` を呼ぶ前に戻ります（[state_aware_dispatch.rs L185-L192](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/state_aware_dispatch.rs#L185-L192)）。そのため、アカウントもコンテナーも作られません。

最初の実行で出たエラーの行は次のとおりです。

```text
{"error":{"code":"unsupported_containment","message":"no state-aware backend registered for prefix \"zz\""}}
{"error":{"code":"malformed_request","message":"Invalid phase declaration: duplicate field `phase` at line 1 column 42"}}
{"error":{"code":"malformed_request","message":"Invalid start request: Invalid configuration: duplicate field `sandboxId` at line 1 column 68"}}
{"error":{"code":"malformed_request","message":"Invalid start request: Invalid configuration at `sessionId`: unknown field `sessionId`, expected one of `$schema`, `_comment`, `version`, `phase`, `sandboxId`, `telemetry` at line 1 column 30"}}
```

## このページで確かめていないこと

- `mxc-exec-mac` は出典から読み取っただけで、このガイドでは Mac で実行していません。
- 「なし」としたオプションは、このガイドで実行していません。意味はヘルプの文と出典によります。
- policy.md が述べているのは、`containment` の既定値がホストのネイティブなプロセスのサンドボックスだということだけです。それが OS ごとに `process` のインテントが指すバックエンドだというのは、このガイドが 2 つのページを読んで解釈したものです。
- SDK の表は、ラボで実行した呼び出しを扱っています。API のリファレンスには、テキストから解析したコンテナーの ID や、ほかの検証の関数など、さらに多くの項目があります。

## 次のステップ

- [バックエンドの対応表](backend-matrix.md)：どのバックエンドが何に対応しているか
- [10 トラブルシューティング](../10-troubleshooting.md)：確認や実行が失敗したときの対処
- [12 用語集](../12-glossary.md)：このページの用語
- [L200-05 実行する前の確認](../../../workshops/L200-05-pre-run-checks/README.ja.md)：確認を自分で実行する
