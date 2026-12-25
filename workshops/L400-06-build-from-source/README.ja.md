# L400-06 MXC をソースからビルドし、内部をたどる

[English](README.md) | 日本語

> **レベル：** L400 · **所要時間：** 約 90 分。そのうちビルドとテストに、Linux で約 10 分、Windows で約 6 分 · **実行環境：** パート 1〜3 は Linux（Ubuntu 24.04。ネイティブでも WSL 2 でもよい。x86-64 と Arm で検証）、パート 4 は ProcessContainer を使える Windows 11 x64 · **言語：** TypeScript、C#、Rust · **対象：** MXC v1.3.0（`6ed7dd9`）

## 目的

これまでのラボでは、リリースされたままの MXC を使いました。npm、NuGet、crates.io のパッケージと、その中の実行ツールです。このラボでは、MXC v1.3.0 をプロジェクト自身のスクリプトでソースからビルドし、そのビルドを使って次の 3 つの問いに答えます。

1. `lxc-exec --debug` が出力する各行と、MXC が `bwrap` に渡す各引数は、コードのどの行が書いたのか。
2. エンジンを変えるには何が要るのか。先に失敗するテスト、それを成功させる変更、そしてサンドボックスの中で変更を確かめる実行である。
3. 3 つの SDK は、リリース版の代わりに自分のビルドをどう使うのか。

変更は小さく、サンドボックスの中から確かめられます。リクエストが環境変数を指定しないとき、Bubblewrap のバックエンドは、サンドボックスに既定の環境変数を渡します。`default_env` が、`PATH`、`TERM`、そして解決できたときは `HOME` から作るものです（[bwrap_command.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L742-L759)）。ラボのパッチは、ここに `MXC_BUILT_FROM_SOURCE=1` を加えます。すると、`marker=${MXC_BUILT_FROM_SOURCE:-unset}` を出力するワークロードは、自分のビルドでは `marker=1`、リリース版では `marker=unset` を出力します。

ラボは 4 つのパートからなります。パート 1〜3 は、Linux で順に進めます。パート 4 は同じことを Windows で行い、ほかのパートとは別に進められます。

```mermaid
flowchart TB
    subgraph P1["パート 1：ビルド（Linux）"]
        direction LR
        S1["1. v1.3.0 をクローン"] --> S2["2. 固定された Rust"] --> S3["3. bash build.sh --debug"]
    end
    subgraph P2["パート 2：読む（Linux）"]
        direction LR
        S4["4. 自分のビルドとリリース版"] --> S5["5. --debug をたどる"] --> S6["6. bwrap の引数"] --> S7["7. 各 SDK のエンジン"]
    end
    subgraph P3["パート 3：変える（Linux）"]
        direction LR
        S8["8. 失敗するテスト"] --> S9["9. 成功させる"] --> S10["10. 再ビルド：marker=1"] --> S11["11〜13. TypeScript、C#、Rust で自分のビルド"] --> S14["14〜15. 厳格モード、fmt、clippy"] --> S16["16. 元に戻す"]
    end
    subgraph P4["パート 4：Windows"]
        direction LR
        S17["17. build.bat --debug --x64"] --> S18["18. wxc-exec --debug をたどる"] --> S19["19. --probe を比べる"]
    end
    P1 --> P2 --> P3
```

## 対象者と観点

MXC の文書に書かれていない動きまで知る必要がある、コントリビューターとエキスパートが対象です。思いどおりに動かないサンドボックスをデバッグする開発者、MXC への変更を提案したい開発者、MXC のビルドがリリース版と同じように動くことを確かめなければならない開発者です。先に、3 つの SDK は [L100-03](../L100-03-sdk-quickstart/README.ja.md)、Bubblewrap のバックエンドは [L300-04](../L300-04-linux-backends/README.ja.md) で学んでください。このラボがたどるコードの地図は、[アーキテクチャ 13：ソースコードの歩き方](../../docs/ja/architecture/13-walking-through-the-source.md)です。

このラボは、次の疑問に答えます。MXC のビルドには何が要り、そのスクリプトは何をするのか。各デバッグ行と各 `bwrap` の引数は、どのコードが書いたのか。エンジンへの変更をどうテストし、サンドボックスが自分のビルドで動いていることをどう確かめるのか。何も実行せずに成功するテストはどれか。`build.bat` のビルドには、リリース版の実行ツールと比べて何が欠けているのか。

## 前提条件

### Linux（パート 1〜3）

- x86-64 か Arm の Ubuntu 24.04。ネイティブでも WSL 2 でもよく、約 6 GB の空き容量が要ります。クローンは 45 MB で、ラボの終わりには 5.3 GB になります。そのほとんどは `src/target` です。
- 次のパッケージ：

  ```bash
  sudo apt update
  sudo apt install git build-essential python3 pkg-config libssl-dev bubblewrap
  ```

  `build-essential` は、Cargo に C のコンパイラーとリンカーを提供します。`python3` と合わせて、手順 4 で npm が TypeScript の SDK を入れるときの `node-pty` のビルドにも使われます（[05 MXC の環境の準備](../../docs/ja/05-setup.md#linux-の-typescript先に-c-のビルドツールを入れる)）。`pkg-config` と `libssl-dev` があれば、Cargo がエンジンの OpenSSL のバインディングをビルドできます（[05 MXC の環境の準備](../../docs/ja/05-setup.md#linux-の-rust先に-openssl-を入れる)）。これらのパッケージは、`build.sh` にも、[CONTRIBUTING.md](https://github.com/microsoft/mxc/blob/v1.3.0/CONTRIBUTING.md?plain=1#L206-L226) のビルドの節にも書かれていません。GitHub の Ubuntu 24.04 のランナーでは、ラボのワークフローが `bubblewrap libssl-dev pkg-config` を入れ、ほかはもともと入っていました。
- rustup で入れた Rust（<https://rustup.rs/>）。理由は手順 2 で分かります。クローンは独自に Rust のバージョンを固定しており、rustup がそのバージョンを入れます。
- MXC の README が求める Node.js 24 以降と npm（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L166-L171)）。そして、C# のプログラムのために .NET 8 SDK 以降。
- ネイティブの Ubuntu 24.04 以降では、Bubblewrap に要るユーザー名前空間を AppArmor がブロックします。[L300-04 の前提条件](../L300-04-linux-backends/README.ja.md#前提条件)に書いたとおりです。WSL 2 には、この設定がありません。
- `liblxc-dev` は要りません。これがないと `build.sh` は警告を出しますが（[build.sh](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L60-L63)）、WSL 2 でも GitHub のランナーでも、なしでビルドは成功しました。

### Windows（パート 4）

- MXC が ProcessContainer を提供する Windows 11 x64。[L100-01 の前提条件](../L100-01-run-with-wxc-exec/README.ja.md#前提条件)と同じです。Git と Node.js 24 以降も要ります。
- `build.bat` でビルドするには、MSVC のビルドツールと rustup で入れた Rust（[L100-03 の前提条件](../L100-03-sdk-quickstart/README.ja.md#前提条件)と同じ）、.NET 10 SDK、npm が要ります。.NET 10 SDK が要るのは、[global.json](https://github.com/microsoft/mxc/blob/v1.3.0/global.json#L2-L6) が、プレビューを除く 10.0.100 かそれ以降の機能バンドを求めるためです。
- または、GitHub にビルドさせます。このガイドのリポジトリをフォークし、フォークで Actions を有効にして、ワークフロー **L400-06 Build from source** を **Run workflow** で開始します。その Windows のジョブは `build.bat` を 2 回実行し、成果物 `l400-06-windows-builds` をアップロードします。GitHub はこれを 14 日間保持します。中身は、`build.bat --debug --x64` でビルドした `default\wxc-exec.exe` と、同じコマンドに `--with-isolation-session --with-hyperlight` を加えてビルドした `features\wxc-exec.exe` です。この場合も、MXC のクローンは要ります。手順 18 がそのソースを読むためです。ダウンロードしたビルドは、コマンドと検証スクリプトに渡します。

Windows では、管理者権限は要りません。Linux で `sudo` が要るのは、`apt` だけです。

Linux のコマンドは bash 用です。新しいターミナルを開くたびに、ラボのフォルダー `workshops/L400-06-build-from-source` で次を 1 回実行します。

```bash
export LAB="$PWD" MXC="$HOME/mxc"
```

出力の `<you>` はユーザー名を、`<lab>` はラボのフォルダーを表します。

## 手順

### パート 1：ビルド

#### 1. v1.3.0 をクローンする

```bash
git clone --depth 1 --branch v1.3.0 https://github.com/microsoft/mxc "$MXC"
git -C "$MXC" rev-parse HEAD
```

```text
Cloning into '/home/<you>/mxc'...
Note: switching to '6ed7dd96129b1acce9abcf612a353e5ef93cf20c'.

You are in 'detached HEAD' state. You can look around, make experimental
changes and commit them, and you can discard any commits you make in this
state without impacting any branches by switching back to a branch.

If you want to create a new branch to retain commits you create, you may
do so (now or later) by using -c with the switch command. Example:

  git switch -c <new-branch-name>

Or undo this operation with:

  git switch -

Turn off this advice by setting config variable advice.detachedHead to false

6ed7dd96129b1acce9abcf612a353e5ef93cf20c
```

GitHub のランナーでは、Git 2.56.1 が最初の行の後に `warning: refs/tags/v1.3.0 a11aa50acc78fb03c727be945058a42c6df2ec6f is not a commit!` も出力しました。WSL 2 の Git 2.43.0 は出力しませんでした。`a11aa50` は v1.3.0 の注釈付きタグのオブジェクトで、コミット `6ed7dd9` を指しています。クローンは正しくできています。

#### 2. 固定された Rust を rustup に選ばせる

```bash
cd "$MXC/src"
rustc --version
```

```text
rustc 1.93.1 (01f6ddf75 2026-02-11)
```

[src/rust-toolchain.toml](https://github.com/microsoft/mxc/blob/v1.3.0/src/rust-toolchain.toml#L28-L31) は、チャネル `1.93` を `clippy` と `rustfmt` 付きで固定しています。`src` より下では、既定の Rust が何であっても、rustup はこのバージョンを使います。理由はこのファイルに書かれています。「clippy のリントは、Rust のリリースの間に現れたり、格下げされたり、文言や既定が変わったりすることがある」（clippy lints can appear, be downgraded, be reworded, or change defaults between Rust releases）。そのため、新しいツールチェーンでは手元で成功しても、MXC の CI では失敗することがあります（[L9-L15](https://github.com/microsoft/mxc/blob/v1.3.0/src/rust-toolchain.toml#L9-L15)）。一度だけ別のバージョンを使うには、`cargo +<channel>` を実行します（[L25](https://github.com/microsoft/mxc/blob/v1.3.0/src/rust-toolchain.toml#L25)）。

初回は、rustup が 1.93 のダウンロードもします。GitHub のランナーでは、`build.sh` が Cargo を実行したときにダウンロードが起き、rustup は最初に次の行を出力しました。

```text
info: syncing channel updates for 1.93-x86_64-unknown-linux-gnu
info: latest update on 2026-02-12 for version 1.93.1 (01f6ddf75 2026-02-11)
info: downloading 5 components
warn: the missing active toolchain `1.93-x86_64-unknown-linux-gnu` has been auto-installed
warn: this might cause rustup commands to take longer time to finish than expected
info: you may opt out with `RUSTUP_AUTO_INSTALL=0` or `rustup set auto-install disable`
```

ラボ自体の `rust` フォルダーは `src` の外にあるので、そのプログラムは既定の Rust でビルドされます。

#### 3. build.sh でビルドする

MXC の README と CONTRIBUTING.md は、`./build.sh` を実行します（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L181-L185)、[CONTRIBUTING.md](https://github.com/microsoft/mxc/blob/v1.3.0/CONTRIBUTING.md?plain=1#L219-L226)）。v1.3.0 では、これが終了コード 126 で失敗します。

```bash
cd "$MXC"
./build.sh --debug
```

```text
bash: ./build.sh: Permission denied
```

Git は、`build-mac.sh` と違って、このスクリプトを実行ビットなしで保存しています。次の出力で、Git はファイル名の前をタブで区切っています。このページでは、タブを 2 つの空白で示しています。

```bash
git ls-files -s build.sh build-mac.sh
```

```text
100755 933fb5849757e5b6a2d7d3d6066171f7527e231e 0  build-mac.sh
100644 747cc6dba2a8714ef299cea5f43f44b2787b97d0 0  build.sh
```

bash で実行します。`--debug` はデバッグのプロファイルでビルドし、後の手順はそのシンボルを使います。

```bash
bash build.sh --debug
```

Cargo がクレートをダウンロード、コンパイル、チェックする行を除いた出力です。

```text
=== Checking prerequisites ===
Warning: liblxc-dev (or lxc-devel) not found. LXC bindings may fail to compile.
Install with: sudo apt install liblxc-dev (Debian/Ubuntu) or sudo dnf install lxc-devel (Fedora)

=== Building Rust binaries (debug) ===
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 1m 10s
  Check formatting
  Check linting
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 1m 38s
Rust build complete.

=== Building TypeScript SDK ===

added 19 packages, and audited 20 packages in 4s

6 packages are looking for funding
  run `npm fund` for details

found 0 vulnerabilities

> @microsoft/mxc-sdk@1.3.0 build
> tsc


=== Build complete ===
Binary location: /home/<you>/mxc/src/target/debug/lxc-exec
```

ビルドには、WSL 2 で 183 秒、GitHub のランナーで 83〜84 秒かかりました。`build.sh` がすることは次のとおりです。

| 行 | すること |
|---|---|
| [L52-L63](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L52-L63) | Cargo が入っていることを確かめ、`liblxc-dev` がなければ警告する |
| [L70-L88](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L70-L88) | `cargo build -p mxc-sdk -p lxc -p unix_test_proxy -p mxc_ffi`。`--debug` ではデバッグのプロファイル。feature は `--with-hyperlight` のときだけ（[L77-L82](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L77-L82)） |
| [L90-L91](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L90-L91) | `cargo fmt --all -- --check` |
| [L93-L96](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L93-L96) | 同じパッケージの `cargo clippy`。`--all-targets`、同じ feature、`-D warnings` 付き |
| [L100-L141](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L100-L141) | `lxc-exec`、`unix-test-proxy`、`libmxc_ffi.so` を `sdk/node/bin/<arch>` にコピーする |
| [L143-L150](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L143-L150) | `sdk/node` で `npm install --ignore-scripts`（失敗は無視される）と `npm run build` |

デバッグビルドは大きく、`src/target/debug/lxc-exec` は 95,719,680 バイト、`libmxc_ffi.so` は 92,516,256 バイトあります。npm のパッケージでは、それぞれ 12,862,304 バイトと 8,561,096 バイトです。`sdk/node/bin/` は MXC の `.gitignore` のパターン `[Bb]in/` に当てはまるので、`git status` に変更は出ません。

### パート 2：読む

#### 4. 自分の lxc-exec をリリース版と比べる

手順 7 の TypeScript のプログラムはリリース版の SDK を入れるので、リリース版の `lxc-exec` も入ります。

```bash
cd "$LAB/node"
npm ci
export ARCH=$(uname -m | sed 's/x86_64/x64/; s/aarch64/arm64/')
export REL="$LAB/node/node_modules/@microsoft/mxc-sdk/bin/$ARCH/lxc-exec" SELF="$MXC/src/target/debug/lxc-exec"
"$REL" --available-backends
"$SELF" --available-backends
```

どちらも次を出力します。

```json
[
  {
    "backend": "bubblewrap",
    "capabilities": [
      "proxyEnforcement"
    ]
  }
]
```

リリース版の `lxc-exec` は、Hyperlight の feature 付きでビルドされています（[1ES.Build.Stages.yml](https://github.com/microsoft/mxc/blob/v1.3.0/.azure-pipelines/templates/1ES.Build.Stages.yml#L34-L47)）。`build.sh` がこの feature を加えるのは、`--with-hyperlight` のときだけです。MXC が Hyperlight を提供するのは、KVM のある x86-64 だけです（[probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/probe.rs#L291-L308)）。このガイドのどのホストも Hyperlight を提供しなかったので、2 つの一覧は同じでした。

次に、リクエスト [env-linux.json](requests/env-linux.json) を、実行せずに両方に検証させます。

```bash
"$REL" --dry-run "$LAB/requests/env-linux.json"
"$SELF" --dry-run "$LAB/requests/env-linux.json"
```

```text
Script code length: 68
Working directory:
Script timeout: 30000
Container name:
Runner completed in 2ms
Dry run completed. Result: validation passed
```

`Working directory:` と `Container name:` の行は空白で終わりますが、このページではその空白を省いています。自分のビルドは `4ms` と出力し、ほかは同じ行を出力しました。では、リクエストを実行します。

```bash
"$REL" "$LAB/requests/env-linux.json"
"$SELF" "$LAB/requests/env-linux.json"
```

どちらも次を出力します。

```text
marker=unset
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
PWD=/
TERM=xterm-256color
```

リクエストは `echo marker=${MXC_BUILT_FROM_SOURCE:-unset}; env | sort` を実行し、`env` フィールドを持たないので、サンドボックスには既定の環境変数が渡ります。`HOME` がないのは、リクエストが作業ディレクトリを指定していないためです。開始ディレクトリがないとき、MXC は `HOME` を設定しません（[bwrap_command.rs L744-L749](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L744-L749)）。

#### 5. --debug の各行をコードに対応させる

リクエスト [argv-linux.json](requests/argv-linux.json) は、サンドボックスのプロセス 1 のコマンドラインを、`argv-begin` と `argv-end` の行の間に出力します。`--as-pid-1` がなければ、`bwrap` は自分のプロセスをサンドボックスのプロセス 1 として残すので（`man bwrap` を参照）、`/proc/1/cmdline` には MXC が `bwrap` に渡した引数が入っています。続いて [lab.mjs](lab.mjs) が、各行について、それを書いたソースの行をクローンの中から探します。

```bash
cd "$LAB"
"$SELF" --debug requests/argv-linux.json > debug.txt
node lab.mjs trace --mxc "$MXC" --tool lxc --file debug.txt
```

ヘルパーは、実行ツールの Rust のコード `src/tools/lxc/src` を探し、次にエンジンの `src/mxc-sdk/src` を探します。テストのコードは除きます。テキストの行については、行の先頭から続く 2 語以上の並びのうち、最も長いものを探します。`bwrap` のオプションについては、コードの書き方どおり、引用符で囲まれたオプションを探します。見つからない行は `-` と示します。規則は [lab.mjs](lab.mjs#L3-L19) の先頭にあります。結果の最初の行です。

```text
Script code length: 77                        src/tools/lxc/src/main.rs:151
Working directory:                            src/tools/lxc/src/main.rs:152
Script timeout: 30000                         src/tools/lxc/src/main.rs:153
Container name:                               src/tools/lxc/src/main.rs:154 (+1 more)
Bubblewrap: spawning bwrap with 91 args       src/mxc-sdk/src/backends/bubblewrap/common/bwrap_runner.rs:745
argv-begin                                    -
/usr/bin/bwrap                                -
--info-fd                                     src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs:625
3                                             -
--block-fd                                    src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs:627
10                                            -
--new-session                                 src/mxc-sdk/src/backends/bubblewrap/common/bwrap_runner.rs:730
--unshare-user                                src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs:838 (+2 more)
```

最後の行です。

```text
--clearenv                                    src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs:973
--setenv                                      src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs:982 (+1 more)
PATH                                          -
/usr/local/sbin:/usr/local/bin:/usr/sbin:/u…  -
--setenv                                      src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs:982 (+1 more)
TERM                                          -
xterm-256color                                -
--seccomp                                     src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs:1000
4                                             -
--                                            -
sh                                            -
-c                                            -
/bin/sh -c 'echo argv-begin; tr "\\0" "\\n"…  src/mxc-sdk/src/backends/isolation_session/common/process_options.rs:51 (+7 more)
argv-end                                      -
Runner completed in 35ms                      src/tools/lxc/src/main.rs:120
Exit code: 0 (0x00000000)                     src/tools/lxc/src/main.rs:163
```

結果を読むときは、次の 3 点に注意してください。

- **場所は候補で、証拠ではありません。** ワークロードのコマンドラインは [process_options.rs L49-L51](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/process_options.rs#L49-L51) に対応付けられますが、これは IsolationSession のバックエンドのコメントで、たまたま `/bin/sh -c` を含んでいるだけです。その場所を開き、本当にその行を書いているかを確かめてください。
- **最初の場所が、その行を書いたとは限りません。** `--symlink` の最初の場所は `bwrap_command.rs` の L281 で、ポリシーが許可したリンクを作るコードです。ベースラインのリンクは [L866-L877](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L866-L877) から、`/var/run` は [L886-L890](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L886-L890) から来ています。同じように、2 つ目の `--tmpfs`、両方の `--dir`、`--remount-ro` は、最初の場所（`bwrap_command.rs` の L897、L321、L962）ではなく、`resolver_file.rs`（L133、L358、L171）から来ています。すべての場所を見るには、`--all` を加えます。
- **値は何にも対応しません。** パス、数値、名前はデータで、コードの中のテキストではありません。

#### 6. bwrap の引数を読む

場所が分かると、91 の引数は、MXC が加える順にいくつかのグループに分かれます。

| WSL 2 での引数 | 書いた場所 | 役割 |
|---|---|---|
| `--info-fd 3 --block-fd 10` | [proxy_network.rs L618-L630](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L618-L630) | バリア。MXC は、サンドボックスを確かめてから、ワークロードの開始を許す。[アーキテクチャ 07：Linux のバックエンド](../../docs/ja/architecture/07-linux-backends.md#実行の組み立て)を参照 |
| `--new-session` | [bwrap_runner.rs L729-L731](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_runner.rs#L729-L731) | サンドボックスが `lxc-exec` の標準ストリームを継承するときだけ加わる。新しいセッションでは、サンドボックスは端末に入力を送り込めない（`man bwrap` を参照） |
| `--unshare-user --cap-drop ALL --unshare-pid --unshare-ipc --unshare-uts --die-with-parent --unshare-net` | [bwrap_command.rs L836-L858](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L836-L858) | 新しい名前空間。ケーパビリティはなく、サンドボックスは MXC とともに終わる |
| `--symlink usr/bin /bin` から `--ro-bind-try /etc /etc` まで | [L866-L877](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L866-L877) | [アーキテクチャ 07](../../docs/ja/architecture/07-linux-backends.md#ベースラインのサンドボックス)の、読み取り専用のベースライン |
| `--symlink /run /var/run` | [L879-L890](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L879-L890) | `/var/run` から `/run` への通常のリンク |
| `--dev /dev --proc /proc --tmpfs /tmp` | [L892-L898](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L892-L898) | 新しい `/dev` と `/proc`、そして専用の `/tmp` |
| `--tmpfs /mnt/wsl --dir /mnt --dir /mnt/wsl --file 5 /mnt/wsl/resolv.conf --remount-ro /mnt/wsl` | [resolver_file.rs L118-L172](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/resolver_file.rs#L118-L172) | ホストのリゾルバーのファイル。WSL 2 では、`/etc/resolv.conf` は `/mnt/wsl/resolv.conf` へのリンクになっている。MXC はリンクをたどり、そのフォルダーを作る（[L344-L386](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/resolver_file.rs#L344-L386)）。ファイルのコピーは memfd に作り（[L11-L12](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/resolver_file.rs#L11-L12)）、ディスクリプター 5 で渡す（[L136-L141](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/resolver_file.rs#L136-L141)）。最後に、そのフォルダーを読み取り専用にする（[L171](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/resolver_file.rs#L171)） |
| `--clearenv --setenv PATH … --setenv TERM xterm-256color` | [bwrap_command.rs L970-L984](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L970-L984) | 指定された変数だけを渡す。ここでは既定の環境変数 |
| `--seccomp 4` | [L999-L1001](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L999-L1001) | ディスクリプター 4 で渡す seccomp のフィルター |
| `-- sh -c <commandLine>` | [L1003-L1005](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L1003-L1005) | コマンド |

引数はホストによって変わります。GitHub の Ubuntu 24.04 のランナーでは、`/etc/resolv.conf` が 1 階層深い `/run/systemd/resolve/stub-resolv.conf` を指しているため、`bwrap` は 93 の引数を受け取りました。

```text
--tmpfs /run/systemd/resolve --dir /run --dir /run/systemd --dir /run/systemd/resolve --file 5 /run/systemd/resolve/stub-resolv.conf --remount-ro /run/systemd/resolve
```

そこでは、バリアに `--block-fd 9` が使われました。ベースラインもホストに合わせて変わります。WSL 2 では `--ro-bind-try /lib32 /lib32` と `--symlink usr/lib64 /lib64`、x86-64 のランナーでは `--symlink usr/lib32 /lib32` と `--symlink usr/lib64 /lib64`、Arm のランナーでは両方とも `--ro-bind-try` でした。

#### 7. 各 SDK が読み込むエンジンを見る

ラボの各プログラムは、Bubblewrap のサンドボックスで `sh -c 'echo marker=${MXC_BUILT_FROM_SOURCE:-unset}'` を実行し、自分のプロセスが読み込んだ MXC のライブラリを `/proc/self/maps` から出力します（[which-build.ts](node/which-build.ts)、[Program.cs](dotnet/Program.cs)、[main.rs](rust/src/main.rs)）。

```bash
cd "$LAB/node" && node which-build.ts
cd "$LAB/dotnet" && dotnet run
cd "$LAB/rust" && cargo run -q
```

最初の `cargo run` は、MXC のエンジンとその依存関係をコンパイルするので、数分かかります。出力は次のとおりです。

```text
native library: <lab>/node/node_modules/@microsoft/mxc-sdk/bin/x64/libmxc_ffi.so (8,561,096 bytes)
sandbox output: marker=unset
exit: 0
```

```text
native library: <lab>/dotnet/bin/Debug/net8.0/runtimes/linux-x64/native/libmxc_ffi.so (8,561,096 bytes)
sandbox output: marker=unset
exit: 0
```

```text
native library: none, the engine is compiled into this program
sandbox output: marker=unset
exit: 0
```

TypeScript と C# の SDK は、パッケージの中の `libmxc_ffi.so` を読み込みます。Rust の SDK はエンジンそのもので、プログラムにコンパイルされます。そのため、自分のビルドを使う方法は言語ごとに違います。手順 11〜13 で、それぞれの方法を示します。

### パート 3：変える

#### 8. 失敗するテストを加える

[patches/01-test.patch](patches/01-test.patch) は、`bwrap_command.rs` の、環境変数をテストするモジュールにテストを 1 つ加えます。このモジュールは [L1361](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L1361) から始まります。

```diff
+        /// Lab L400-06: a build from this checkout marks its sandboxes.
+        #[test]
+        fn the_default_block_marks_a_build_from_source() {
+            let mut r = request();
+            r.env = None;
+            assert_eq!(value(&resolved_env(&r), "MXC_BUILT_FROM_SOURCE"), Some("1"));
+        }
```

パッチを当て、そのモジュールのテストを実行します。

```bash
cd "$MXC"
git apply "$LAB/patches/01-test.patch"
cd src
cargo test -q -p mxc-sdk --lib -- bwrap_command::tests::env
```

```text

running 14 tests
......... 9/14
backend_modules::bubblewrap::common::bwrap_command::tests::env::the_default_block_marks_a_build_from_source --- FAILED
....
failures:

---- backend_modules::bubblewrap::common::bwrap_command::tests::env::the_default_block_marks_a_build_from_source stdout ----

thread 'backend_modules::bubblewrap::common::bwrap_command::tests::env::the_default_block_marks_a_build_from_source' (87294) panicked at mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs:1387:13:
assertion `left == right` failed
  left: None
 right: Some("1")
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace


failures:
    backend_modules::bubblewrap::common::bwrap_command::tests::env::the_default_block_marks_a_build_from_source

test result: FAILED. 13 passed; 1 failed; 0 ignored; 0 measured; 2346 filtered out; finished in 0.00s

error: test failed, to rerun pass `-p mxc-sdk --lib`
```

このコマンドには 67 秒かかりました。ほとんどは、テストのコンパイルの時間です。スレッド名の後の数値は、実行するたびに変わります。テストは正しい理由で失敗しています。既定の環境変数に `MXC_BUILT_FROM_SOURCE` がないのです（`left: None`）。

#### 9. 成功させる

[patches/02-marker.patch](patches/02-marker.patch) は、`default_env` で、`TERM` の後にこの変数を加えます。

```diff
     entries.push(("TERM".to_string(), DEFAULT_TERM.to_string()));
+    // Lab L400-06: mark sandboxes started by a build from this checkout.
+    entries.push(("MXC_BUILT_FROM_SOURCE".to_string(), "1".to_string()));
     entries
 }
```

```bash
cd "$MXC"
git apply "$LAB/patches/02-marker.patch"
cd src
cargo test -q -p mxc-sdk --lib -- bwrap_command::tests::env
```

```text

running 14 tests
..............
test result: ok. 14 passed; 0 failed; 0 ignored; 0 measured; 2346 filtered out; finished in 0.00s

```

このコマンドには 13 秒かかりました。

#### 10. 再ビルドし、変更をサンドボックスで確かめる

テストは、テストのためだけにエンジンをコンパイルしました。`lxc-exec` は、手順 3 のときのままです。

```bash
"$SELF" "$LAB/requests/env-linux.json"
```

```text
marker=unset
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
PWD=/
TERM=xterm-256color
```

`src` で実行ツールとライブラリを再ビルドし、もう一度実行します。

```bash
cargo build -q -p lxc -p mxc_ffi
"$SELF" "$LAB/requests/env-linux.json"
```

```text
marker=1
MXC_BUILT_FROM_SOURCE=1
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
PWD=/
TERM=xterm-256color
```

ビルドには 40 秒かかりました。変更は、`bwrap` の引数にも表れます。

```bash
"$SELF" --debug "$LAB/requests/argv-linux.json" > "$LAB/debug2.txt"
grep 'spawning bwrap' "$LAB/debug2.txt"
grep -n -A2 -- '^--setenv$' "$LAB/debug2.txt"
```

```text
Bubblewrap: spawning bwrap with 94 args
87:--setenv
88-PATH
89-/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
90:--setenv
91-TERM
92-xterm-256color
93:--setenv
94-MXC_BUILT_FROM_SOURCE
95-1
```

手順 5 より、引数が 3 つ多くなりました。`--setenv MXC_BUILT_FROM_SOURCE 1` です。

#### 11. TypeScript：MXC_FFI_DIR で自分のビルドを指す

```bash
cd "$LAB/node"
MXC_FFI_DIR="$MXC/src/target/debug" node which-build.ts
MXC_FFI_DIR=target/debug node which-build.ts
```

```text
native library: /home/<you>/mxc/src/target/debug/libmxc_ffi.so (92,514,824 bytes)
sandbox output: marker=1
exit: 0
```

```text
MXC error [backend_error]: MXC_FFI_DIR must be an absolute path, but was 'target/debug'.
```

2 つ目のコマンドは、終了コード 1 で終わります。TypeScript の SDK は、`MXC_FFI_DIR` のフォルダーを自分の `bin/<arch>` より先に探し、絶対パスでないパスは拒否します（[native-library.ts L83-L89](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/native-library.ts#L83-L89)、[CHANGELOG.md](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/CHANGELOG.md?plain=1#L76-L78)）。パッケージから見た `../../src/target/…` という残りの候補（[L74-L81](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/native-library.ts#L74-L81)）がクローンの中を指すのは、そのクローンの `sdk/node` にある SDK を使うときだけです。サイズが手順 3 と違うのは、手順 10 でライブラリを再ビルドしたためです。

#### 12. C#：自分のビルドをプログラムの隣に置く

```bash
cd "$LAB/dotnet"
MXC_FFI_DIR="$MXC/src/target/debug" dotnet run
```

```text
native library: <lab>/dotnet/bin/Debug/net8.0/runtimes/linux-x64/native/libmxc_ffi.so (8,561,096 bytes)
sandbox output: marker=unset
exit: 0
```

C# の SDK が `MXC_FFI_DIR` を読むのは、SDK 自体が Debug ビルドのときだけです（[NativeLibraryResolver.cs L64-L68](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/Native/NativeLibraryResolver.cs#L64-L68)、[L15-L21](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/Native/NativeLibraryResolver.cs#L15-L21)、[CHANGELOG.md](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/CHANGELOG.md?plain=1#L74-L77)）。NuGet のパッケージは、この変数を無視しました。SDK は `runtimes/<rid>/native` より先にプログラムのフォルダーを探すので（[CandidatePaths](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/Native/NativeLibraryResolver.cs#L81-L116)）、そこにコピーを置き、終わったら取り除きます。

```bash
cp "$MXC/src/target/debug/libmxc_ffi.so" bin/Debug/net8.0/
dotnet run
rm bin/Debug/net8.0/libmxc_ffi.so
dotnet run
```

```text
native library: <lab>/dotnet/bin/Debug/net8.0/libmxc_ffi.so (92,514,824 bytes)
sandbox output: marker=1
exit: 0
```

```text
native library: <lab>/dotnet/bin/Debug/net8.0/runtimes/linux-x64/native/libmxc_ffi.so (8,561,096 bytes)
sandbox output: marker=unset
exit: 0
```

#### 13. Rust：クローンからエンジンをビルドする

Cargo は、crates.io のクレートをローカルのコピーに置き換えられます。それをするのが `[patch]` セクションで、`--config` を使えば、`Cargo.toml` を変えずにこのセクションをコマンドラインで渡せます（[Cargo のリファレンス](https://doc.rust-lang.org/cargo/reference/config.html#patch)）。後で比べるために、先に `Cargo.lock` を保存します。

```bash
cd "$LAB/rust"
cp Cargo.lock /tmp/l400-06-Cargo.lock
grep -A4 '^name = "mxc-sdk"' Cargo.lock
cargo build --config "patch.crates-io.mxc-sdk.path=\"$MXC/src/mxc-sdk\""
./target/debug/l400-06-which-build
```

```text
name = "mxc-sdk"
version = "1.3.0"
source = "registry+https://github.com/rust-lang/crates.io-index"
checksum = "1b9508c18a318faae087d16f71a58136308078dd9ea6a381236958b72fd5fba4"
dependencies = [
     Locking 1 package to highest compatible version
      Adding mxc-sdk v1.3.0 (/home/<you>/mxc/src/mxc-sdk)
   Compiling mxc-sdk v1.3.0 (/home/<you>/mxc/src/mxc-sdk)
warning: use of deprecated method `std::sync::atomic::Atomic::<u8>::fetch_update`: renamed to `try_update` for consistency
  --> /home/<you>/mxc/src/mxc-sdk/src/core/mxc_common/script_runner.rs:35:24
   |
35 |         let _ = self.0.fetch_update(
   |                        ^^^^^^^^^^^^
   |
   = note: `#[warn(deprecated)]` on by default
help: replace the use of the deprecated method
   |
35 -         let _ = self.0.fetch_update(
35 +         let _ = self.0.try_update(
   |

warning: `mxc-sdk` (lib) generated 1 warning (run `cargo fix --lib -p mxc-sdk` to apply 1 suggestion)
   Compiling l400-06-which-build v0.1.0 (<lab>/rust)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 34.74s
native library: none, the engine is compiled into this program
sandbox output: marker=1
exit: 0
```

この警告は無害です。ラボのフォルダーはクローンの外にあるので、Cargo はクローンのコードを、クローンが固定する 1.93 ではなく、既定の Rust（ここでは 1.100.1）でコンパイルしました。Cargo は、パッチを `Cargo.lock` にも書き込みました。

```bash
grep -A4 '^name = "mxc-sdk"' Cargo.lock
```

```text
name = "mxc-sdk"
version = "1.3.0"
dependencies = [
 "anyhow",
 "base64 0.22.1",
```

このエントリーからは、`source` と `checksum` が消えています。パッチなしでビルドすると、crates.io のパッケージに戻ります。

```bash
cargo build -q
./target/debug/l400-06-which-build
cmp Cargo.lock /tmp/l400-06-Cargo.lock && echo "Cargo.lock restored"
```

```text
native library: none, the engine is compiled into this program
sandbox output: marker=unset
exit: 0
Cargo.lock restored
```

このビルドには 1.2 秒かかりました。ローカルのパッチで変わった `Cargo.lock` は、決してコミットしないでください。

#### 14. テストの厳格モード：見逃すもの

MXC の Bubblewrap の仕様化テスト（characterization test）は、実際のリクエストで `lxc-exec` を実行します。`bwrap` がなければスキップしますが、`MXC_BWRAP_TESTS_REQUIRE_EXECUTION` を設定すると、スキップせずに失敗します。また、`lxc-exec` がビルドされていなければ、各テストはスキップします（[テストの冒頭](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/tests/wxc_e2e_tests_e2e_bubblewrap_characterization.rs#L14-L17)）。自分のビルドで実行します。

```bash
cd "$MXC/src"
MXC_BWRAP_TESTS_REQUIRE_EXECUTION=1 cargo test -q -p mxc-sdk --test wxc_e2e_tests_e2e_bubblewrap_characterization -- --nocapture 2>&1 | grep -E 'Using lxc-exec|test result|SKIPPED|^running' | sort | uniq -c
```

```text
      2 .Using lxc-exec at /home/<you>/mxc/src/target/debug/lxc-exec
     12 Using lxc-exec at /home/<you>/mxc/src/target/debug/lxc-exec
      1 running 16 tests
      1 test result: ok. 16 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 1.65s
```

16 のテストのうち 14 が、自分の `lxc-exec` を使いました。テストランナーの進捗のドットが行の先頭に付くことがあるので、数の分かれ方は変わることがあります。このコマンドには 57 秒かかりました。次に、実行ツールを隠して、もう一度テストを実行します。

```bash
mv target/debug/lxc-exec target/debug/lxc-exec.hidden
MXC_BWRAP_TESTS_REQUIRE_EXECUTION=1 cargo test -q -p mxc-sdk --test wxc_e2e_tests_e2e_bubblewrap_characterization
```

```text

running 16 tests
................
test result: ok. 16 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.01s

```

16 のテストがすべて 0.01 秒で成功しますが、そのうち 14 は何も実行していません。それが分かるのは、`--nocapture` を付けたときだけです。

```bash
MXC_BWRAP_TESTS_REQUIRE_EXECUTION=1 cargo test -q -p mxc-sdk --test wxc_e2e_tests_e2e_bubblewrap_characterization -- --nocapture 2>&1 | grep -E 'SKIPPED|test result' | sort | uniq -c
mv target/debug/lxc-exec.hidden target/debug/lxc-exec
```

```text
      1 ..SKIPPED: lxc-exec not found — build the native executor first
      2 .SKIPPED: lxc-exec not found — build the native executor first
     11 SKIPPED: lxc-exec not found — build the native executor first
      1 test result: ok. 16 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s
```

理由はコードにあります。`has_platform_exec` は、`Using` か `SKIPPED` の行を出力して戻ります（[wxc_e2e_tests.rs L708-L723](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/tests/support/wxc_e2e_tests.rs#L708-L723)）。そのため、`lxc-exec` がなくても、厳格モードで panic する `skip_bwrap_test`（[L749-L756](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/tests/support/wxc_e2e_tests.rs#L749-L756)）は通りません。これを通るのは、`bwrap` がない、実行できない、または古すぎるとき（[has_bwrap、L725-L747](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/tests/support/wxc_e2e_tests.rs#L725-L747)）と、4 つの seccomp のテストで `python3` がないとき（[wxc_e2e_tests_e2e_bubblewrap_characterization.rs L46-L52](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/tests/wxc_e2e_tests_e2e_bubblewrap_characterization.rs#L46-L52)）です。テストは、まずテストのプログラムの隣で `lxc-exec` を探します。なければ、`src/target` にあるビルドのうち、最も新しいものを使います。デバッグかリリースか、ターゲットトリプルがあるかないかは問いません（[find_binary](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/tests/support/wxc_e2e_tests.rs#L86-L119)）。そのため、`src/target/release` にもっと新しいリリースビルドがあれば、デバッグビルドの代わりにそれがテストされます。`Using` の行を数え、そのパスを確かめてください。

#### 15. build.sh と同じように fmt と clippy を実行する

```bash
cargo fmt --all -- --check
cargo clippy -p mxc-sdk -p lxc -p unix_test_proxy -p mxc_ffi --all-targets -- -D warnings
```

`cargo fmt` は何も出力せず、clippy は次の行で終わります。

```text
    Checking mxc_ffi v1.3.0 (/home/<you>/mxc/src/ffi/mxc_ffi)
    Checking lxc v1.3.0 (/home/<you>/mxc/src/tools/lxc)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 23.26s
```

これらは [build.sh L90-L96](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L90-L96) のチェックで、変更があっても、どちらも成功します。MXC 自身のプルリクエストがどのチェックに合格しなければならないかは、このガイドでは調べていません。

#### 16. 変更を元に戻す

```bash
cd "$MXC"
git apply -R "$LAB/patches/02-marker.patch"
git apply -R "$LAB/patches/01-test.patch"
git status --porcelain
cd src && cargo build -q -p lxc -p mxc_ffi
"$SELF" "$LAB/requests/env-linux.json"
rm -f "$LAB/debug.txt" "$LAB/debug2.txt"
```

`git status --porcelain` は何も出力しません。ビルドには 16 秒かかり、その後の `lxc-exec` は、`marker=unset` と、手順 4 と同じ 4 行を出力します。

### パート 4：Windows

#### 17. build.bat でビルドする

PowerShell で実行します。

```powershell
git clone --depth 1 --branch v1.3.0 https://github.com/microsoft/mxc "$env:USERPROFILE\mxc"
cd "$env:USERPROFILE\mxc"
cmd /c build.bat --debug --x64
```

GitHub の `windows-latest` のランナーでの出力です。ビルドには 339 秒かかりました。Cargo がインデックスを更新し、クレートをダウンロード、コンパイル、チェックする行は除いています。

```text
Building WXC (Rust) [debug]...
  Target: x86_64-pc-windows-msvc
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 2m 21s
  Check formatting
  Check linting
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 1m 40s

Copying binaries into SDK package...
  Copied x64\wxc-exec.exe
  Copied x64\wxc-windows-sandbox-guest.exe
  Copied x64\wxc-windows-sandbox-daemon.exe
  Copied x64\wxc-test-proxy.exe
  Copied x64\mxc_ffi.dll
The system cannot find the file specified.
  Copied win-x64\native\mxc_ffi.dll
The system cannot find the file specified.

Building .NET SDK...
```

続いて `build.bat` は、C# の SDK をビルドし（`Build succeeded.`）、`output\packages\Microsoft.Mxc.Sdk.1.3.0-local-win-x64.nupkg` を作り、npm のパッケージと SDK の統合テストをビルドして、次の行で終わります。

```text
Build complete.

=== Checking E2E test prerequisites ===
  All E2E test prerequisites met.
```

スクリプトには、注意の要る行があります。

- **2 行の `The system cannot find the file specified.` は無害です。** スクリプトは、2 つのターゲットを回すループの中に、`::` で始まる 2 行のコメントを持っています（[build.bat L144-L145](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L144-L145)）。かっこで囲まれたブロックの中では、`cmd` は 2 行目をコマンドとして実行し、その中の `<rid>` はリダイレクトになります。そのため `cmd` は、ターゲットごとに 1 回、`rid` という名前のファイルを探します。スクリプトのその部分をコピーし、空のファイルを使ってこのガイドの PC で実行すると、同じ 2 行が出力されました。コメントを除くと、どちらの行も出力されませんでした。
- **つづりを間違えたオプションでも、終了コードは 0 です。** `cmd /c "build.bat --dbug"` は `Unknown argument: --dbug` と使い方を出力し、何もビルドせずに 0 を返しました（[L27-L28](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L27-L28)、[L273-L290](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L273-L290)）。終了コードだけでなく、出力を読んでください。
- **npm が失敗しても、ビルドは失敗しません。** スクリプトは `npm install & npm run build` を実行し（[L204](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L204)、[L215](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L215)）、`exit /b 0` で終わります（[L264](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L264)）。そのため、ラボのワークフローは、代わりに必要なファイルがあることを確かめます。
- **clippy は feature なしで実行されます。** `build.bat` は `cargo build` に `--features` を渡しますが、`cargo clippy --workspace --all-targets` は feature なしで実行します（[L83](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L83)）。一方、`build.sh` は clippy にも feature を渡します（[L96](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L96)）。`--with-isolation-session --with-hyperlight` を付けたワークフローの 2 回目のビルドでは、clippy は 2.34 秒で終わりました。1 回目は 1 分 40 秒でした。feature で有効になるコードは、MXC 自身のプルリクエストのワークフローが、別のジョブで `--all-features` を付けてリントします（[Build.yml L37-L39](https://github.com/microsoft/mxc/blob/v1.3.0/.github/workflows/Build.yml#L37-L39) から呼ばれる [Lint.Job.yml L13-L18](https://github.com/microsoft/mxc/blob/v1.3.0/.github/workflows/Lint.Job.yml#L13-L18)）。
- **`--all` の意味が 2 通りあります。** MXC の README は、`build.bat --all` を「現在のアーキテクチャのリリースビルド」（Release build for current architecture）としています（[README.md L176-L179](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L176-L179)）。スクリプトの使い方の表示は「Windows の両方のアーキテクチャ」（both Windows architectures）をビルドするとしており（[L282](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L282)）、[CONTRIBUTING.md](https://github.com/microsoft/mxc/blob/v1.3.0/CONTRIBUTING.md?plain=1#L213-L215) も同じです。README にある `./build.sh --all`（[L184](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L184)）は、`Unknown option: --all` を出力し、終了コード 1 で止まります。

`python.exe` がないか、Microsoft Store のアプリ実行エイリアスである場合や、PowerShell 7 が `C:\Program Files\PowerShell\7` にない場合は、最後のチェックが警告を出します。そして、管理者として開いたプロンプトから `scripts\setup-test-prereqs.ps1` を実行するよう勧めます（[L221-L260](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L221-L260)）。これは MXC のエンドツーエンドテストのためのもので、このラボでは実行しません。

#### 18. wxc-exec --debug をコードに対応させる

ラボのフォルダーで、自分のビルドを使って実行します。ワークフローのビルドをダウンロードした場合は、代わりに `default\wxc-exec.exe` のパスを使います。

```powershell
$MXC = "$env:USERPROFILE\mxc"
cmd /c "`"$MXC\src\target\x86_64-pc-windows-msvc\debug\wxc-exec.exe`" --debug requests\hello-windows.json > debug.txt"
node lab.mjs trace --mxc $MXC --tool wxc --file debug.txt
```

`cmd /c` は、PowerShell のバージョンにかかわらず、`wxc-exec` が出力したバイトのままファイルに書きます。リクエスト [hello-windows.json](requests/hello-windows.json) は、`cmd.exe /d /c echo hello` を実行します。結果は次のとおりです。

```text
telemetry: Required diagnostics are not col…  src/mxc-sdk/src/core/mxc_common/telemetry/mod.rs:266
SECTION: Request simplified                   src/tools/wxc/src/main.rs:1470
Script code length: 24                        src/tools/wxc/src/main.rs:300
Working directory:                            src/tools/wxc/src/main.rs:301
Script timeout: 30000                         src/tools/wxc/src/main.rs:302
Container name: (assigned by the backend)     src/tools/wxc/src/main.rs:305 (+1 more)
▶ SECTION: Backend runner 'BaseContainer'     src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:681
▶ SECTION: Build sandbox spec                 src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:702
process security environment spec built (PS…  src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:712
▶ SECTION: Load API                           src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:734
▶ SECTION: Launch process                     src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:736
working directory: C:\ (from drive-root fal…  src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:746 (+4 more)
STDIO mode: passthrough (forwarding parent …  src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:773
launching: cmd.exe /d /c echo hello           src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:947
identity: <process-security-environment>      src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:948
process security environment created (proce…  src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:989
process created (PID: 24424)                  src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs:1137
hello                                         -
Runner completed in 547ms                     src/tools/wxc/src/main.rs:1532
Exit code: 0 (0x00000000)                     src/tools/wxc/src/main.rs:316
```

プロセス番号と時間は、実行するたびに変わります。最初の行 `telemetry: Required diagnostics are not collected by this build` は、デバッグビルドだけが出力します。サポートされた契約のリクエストが必須イベントを送るはずなのに、ビルドがそれを送れないとき、MXC はこの行を出力します（[telemetry/mod.rs L264-L268](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/telemetry/mod.rs#L264-L268)）。「デバッグビルドはルーティングされないままにし、テストやローカルの開発がルーティンググループの下で送信しないようにする」（Debug builds stay unrouted so tests and local development never emit under the routing group）とされています（[build_mxc_telemetry.rs L33-L37](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/build/build_mxc_telemetry.rs#L33-L37)）。リリース版の `wxc-exec` は、この行を出力しません。必須イベントについては、[アーキテクチャ 12：診断とテレメトリ](../../docs/ja/architecture/12-diagnostics-and-telemetry.md#windows-の必須イベント)で説明しています。

#### 19. プローブを比べる

```powershell
npm ci --prefix node
& .\node\node_modules\@microsoft\mxc-sdk\bin\x64\wxc-exec.exe --probe
& "$MXC\src\target\x86_64-pc-windows-msvc\debug\wxc-exec.exe" --probe
```

このガイドで使った PC では、リリース版の `wxc-exec` が次を出力しました。

```json
{
  "tier": "base-container",
  "needsDaclAugmentation": false,
  "warnings": [],
  "probes": {
    "baseContainerApiPresent": true,
    "nativeCaptureAvailable": true,
    "guardedCaptureAvailable": false,
    "bfscfgPresent": false,
    "bfsCompiledIn": false,
    "baseContainerSupportsDenyPaths": true,
    "baseContainerSupportsEnumeratePaths": true,
    "baseContainerSupportsIngressHostLoopbackAllow": true,
    "baseContainerSupportsIdentitylessLoopbackProxy": true,
    "isolationSessionAvailable": true,
    "hyperlightAvailable": true,
    "uiCapabilities": {
      "canBlockClipboardRead": true,
      "canBlockClipboardWrite": true,
      "canBlockInputInjection": true,
      "canBlockInputMethodChanges": true,
      "canBlockExternalUiObjects": true,
      "canBlockGlobalUiNamespace": true,
      "canBlockDesktopSwitching": true,
      "canBlockLogoffOrShutdown": true,
      "canBlockSystemParameterChanges": true,
      "canBlockDisplaySettingsChanges": true
    }
  }
}
```

`build.bat --debug --x64` のビルドは、2 つの値を除いて同じものを出力しました。

| フィールド | リリース版 | `build.bat --debug --x64` | `--with-isolation-session --with-hyperlight` 付き |
|---|---|---|---|
| `isolationSessionAvailable` | `true` | `false` | `true` |
| `hyperlightAvailable` | `true` | `false` | `true` |

Windows x64 のリリース版の実行ツールは、feature `hyperlight isolation_session microvm wslc dotnetsdk` 付きでビルドされています（[1ES.Build.Stages.yml L17-L33](https://github.com/microsoft/mxc/blob/v1.3.0/.azure-pipelines/templates/1ES.Build.Stages.yml#L17-L33)）。プローブがこの 2 つのフィールドを設定するのは、その feature がコンパイルされているときだけです（[request_probe.rs L46-L61](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/request_probe.rs#L46-L61)）。`build.bat` は、既定ではこれらの feature をどれもコンパイルしません。`--with-isolation-session --with-hyperlight` を付けたビルド（ランナーで 301 秒）では、プローブはリリース版と同じでした。値はホストにもよります。GitHub のランナーでは、そのビルドは `hyperlightAvailable` を `true`、`isolationSessionAvailable` を `false` と出力しました。

GitHub の `windows-latest` のランナーでは、どちらのビルドも `"error": "Windows ProcessContainer is unavailable: PSEC is not enabled"` を出力して 0 を返しました。そのため、手順 18 と 19 には PC が要ります。

## 期待する出力

| パート | 見えるもの |
|---|---|
| 1. ビルド | `./build.sh` は終了コード 126 で拒否される。`bash build.sh --debug` は `src/target/debug` に `lxc-exec` と `libmxc_ffi.so` をビルドし、`git status` に変更は出ない |
| 2. 読む | 自分の `lxc-exec` は、リリース版と同じように報告し、検証し、実行する。MXC が出力する各行と、`bwrap` の各オプションは、コードの行に対応する。3 つのプログラムは `marker=unset` を出力する |
| 3. 変える | 新しいテストは失敗し、その後成功する。再ビルドの後、サンドボックスは `marker=1` を出力し、`bwrap` の引数は 91 から 94 になる。各プログラムは、それぞれの方法で自分のビルドを使う。厳格モードは `lxc-exec` がなくても成功する。fmt と clippy は成功する。最後に、クローンには変更が残らない |
| 4. Windows | `build.bat` が `wxc-exec.exe` をビルドする。`--debug` の各行はコードに対応し、デバッグビルドだけが出力する行が 1 つある。プローブがリリース版と違うのは、`isolationSessionAvailable` と `hyperlightAvailable` だけ |

## チェックポイント

- 変更するまでは、自分のビルドはリリース版と同じように動く。バックエンド、検証、出力が同じ（手順 4）。
- MXC が自分で出力する各行はコードの行に対応し、ワークロードの行は何にも対応しない。どの場所も確かめる。最初の場所は候補にすぎない（手順 5 と 18）。
- 変更がサンドボックスに届くのは、`cargo build -p lxc -p mxc_ffi` の後だけ。テストを実行しても、実行ツールは再ビルドされない（手順 10）。
- 各 SDK は、それぞれの方法で自分のビルドを使う。TypeScript は絶対パスの `MXC_FFI_DIR`、C# はプログラムの隣のコピー、Rust は Cargo のパッチで、これは `Cargo.lock` を変える（手順 11〜13）。
- 厳格モードは、`bwrap` がないことは失敗にするが、`lxc-exec` がないことは失敗にしない。実行されたものを数える（手順 14）。
- `build.bat` のビルドには、リリース版の `wxc-exec.exe` にある 2 つの feature がない（手順 19）。

### 自動で確かめる

[`verify.mjs`](verify.mjs) は、ラボのチェックを実行します。

Linux では、`bash build.sh --debug` の後に、変更のないクローンで、ラボのフォルダーから実行します。手順 8 の前か、手順 16 の後です。

```bash
node verify.mjs --mxc "$MXC"
```

スクリプトは、まずクローンを変えないものを確かめます。クローンとその Rust、自分の `lxc-exec` とリリース版の比較、`--debug` の追跡と `bwrap` の引数、そしてリリース版の SDK での 3 つのプログラムです。プログラムに要るものは、スクリプトがビルドしてインストールします。続いて 2 つのパッチを当て、パート 3 を確かめます。失敗するテストと成功するテスト、再ビルドと 3 つ増えた引数、各プログラムでの自分のビルド、厳格モード、fmt と clippy です。最後に、パッチを取り除いて再ビルドし、Rust のプログラムの `Cargo.lock` を元に戻し、隠した `lxc-exec` を戻します。チェックが失敗したときや、Ctrl+C を押したときも同じです。`--no-change` を付けると、最初のグループのチェックだけを実行します。

Windows では、PowerShell で、ラボのフォルダーから実行します。

```powershell
npm ci --prefix node
node verify.mjs --mxc $env:USERPROFILE\mxc
```

スクリプトは、自分の `wxc-exec.exe` を `--debug` 付きで実行し、各行をコードに対応させ、その `--probe` をリリース版のものと比べます。ほかのシステムでは、チェック「This host runs Linux or Windows」が失敗します。

| オプション | 内容 |
|---|---|
| `--mxc <clone>` | v1.3.0 の microsoft/mxc のクローン。`--replay` のとき以外は必須 |
| `--lang node,dotnet,rust` | Linux で実行するプログラム。既定では 3 つすべて。ツールのない言語は、理由を添えて飛ばす |
| `--no-change` | Linux で、クローンを変えないチェックだけを実行する |
| `--exec <wxc-exec.exe>` | Windows で、自分のビルド。既定では、`build.bat --debug` が置く `<clone>\src\target\x86_64-pc-windows-msvc\debug\wxc-exec.exe` |
| `--release <wxc-exec.exe>` | Windows で、比べる相手のリリース版の実行ツール。既定では、`npm ci --prefix node` が入れたもの、次に `MXC_EXECUTOR`、次に `PATH` |
| `--save <folder>` | 各手順が出力したものと、実行したホストを、`<folder>/record.json` にも書く |
| `--replay <folder>` | 手順を実行する代わりに、`--save` が書いた記録を確かめる |

上の手順の後に、このガイドで使った PC の WSL 2 で実行したときの出力です。時間は、マシンとその負荷によって変わります。

```text
L400-06 verification: Linux 6.18.64.2-microsoft-standard-WSL2, x64, Node.js 24.13.1
PASS  The clone is microsoft/mxc v1.3.0, without local changes — HEAD 6ed7dd9, no local changes
PASS  git stores build.sh without the executable bit, so the lab runs bash build.sh — mode 100644
PASS  In src/, rustup selects the Rust version that rust-toolchain.toml pins — rustc 1.93.1, channel 1.93
PASS  The debug build left lxc-exec and libmxc_ffi.so in src/target/debug — lxc-exec 91 MiB, libmxc_ffi.so 88 MiB
PASS  Your lxc-exec reports the same backends as the released one — bubblewrap
PASS  Your lxc-exec validates the request like the released one (--dry-run) — Dry run completed. Result: validation passed
PASS  Your lxc-exec runs the request with the same output as the released one — 4 lines, the first "marker=unset"; released one from the npm package
PASS  Each line that lxc-exec --debug prints maps to the code that wrote it — 7 lines; the workload's lines map to nothing
PASS  The bwrap arguments add up to the count in the debug line, and map to the builder — 91 arguments, ending -- sh -c <commandLine>; 8 options map to build_args_classified_with_mode
PASS  TypeScript: with the released SDK, the sandbox has no marker — <lab>/node/node_modules/@microsoft/mxc-sdk/bin/x64/libmxc_ffi.so
PASS  C#: with the released SDK, the sandbox has no marker — <lab>/dotnet/bin/Debug/net8.0/runtimes/linux-x64/native/libmxc_ffi.so
PASS  Rust: with the released SDK, the sandbox has no marker — no native library
PASS  Patch 01 adds a test, and the test fails (red) — 13 passed, 1 failed: left None, right Some("1"), after 68.9 s
PASS  Patch 02 adds the variable, and the test passes (green) — 14 passed, after 98.5 s
PASS  lxc-exec has the marker only after cargo build -p lxc -p mxc_ffi — unset, then 1 after a 52.8 s build
PASS  bwrap gets three more arguments: --setenv MXC_BUILT_FROM_SOURCE 1 — 91 → 94
PASS  TypeScript: MXC_FFI_DIR loads your libmxc_ffi.so, and must be an absolute path — <clone>/src/target/debug/libmxc_ffi.so; a relative path is refused
PASS  C#: MXC_FFI_DIR is ignored, and a copy beside the program is loaded — the package's library, the copy, then the package's again
PASS  Rust: a Cargo patch builds the engine from your clone, and changes only mxc-sdk in Cargo.lock — marker=1 after 16.9 s; mxc-sdk lost source and checksum; a plain build restored Cargo.lock
NOTE  Rust: building your clone with this toolchain — warning: use of deprecated method `std::sync::atomic::Atomic::<u8>::fetch_update` (the clone pins its own Rust version; your program's build does not)
PASS  Strict mode still passes without lxc-exec, and only --nocapture shows that the tests skipped — 16 passed in 1.85s, 14 with your lxc-exec; without it also 16 passed, in 0.01s, and --nocapture shows 14 SKIPPED lines
PASS  cargo fmt and the clippy of build.sh pass with the change — clippy took 84.4 s
PASS  Afterwards, the clone has no local changes, and lxc-exec has no marker — patches taken out, rebuilt in 31.8 s

22 passed, 0 failed, 0 skipped, 1 noted
```

Windows で、ラボのワークフローのビルドを `--exec` で渡したときの出力です。既定の場所にある自分のビルドでは、2 行目が `from <clone>\src\target\x86_64-pc-windows-msvc\debug)` で終わります。

```text
L400-06 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0
PASS  The clone is microsoft/mxc v1.3.0, without local changes — HEAD 6ed7dd9, no local changes
PASS  wxc-exec.exe --debug runs the request — exit 0 after 412 ms (15 MiB, from --exec)
PASS  Each line that wxc-exec --debug prints maps to the code that wrote it — 18 lines, and the telemetry line of a debug build; the workload's "hello" maps to nothing
PASS  Your wxc-exec probes like the released one, except for the features that build.bat leaves out — probes.isolationSessionAvailable and probes.hyperlightAvailable: false in yours, true in the released one. build.bat adds them with --with-isolation-session --with-hyperlight

4 passed, 0 failed, 0 skipped
```

## 手順が失敗したとき

| 表示 | 理由 | 対処 |
|---|---|---|
| `bash: ./build.sh: Permission denied`、終了コード 126 | Git が `build.sh` を実行ビットなしで保存している（手順 3） | `bash build.sh --debug` を実行する |
| `Unknown option: --all`、終了コード 1 | MXC の README は `./build.sh --all` を勧めているが、`build.sh` にそのオプションはない（[build.sh L45-L48](https://github.com/microsoft/mxc/blob/v1.3.0/build.sh#L45-L48)） | リリースビルドには `bash build.sh` を、デバッグビルドには `bash build.sh --debug` を実行する |
| `failed to run custom build command for openssl-sys` | `pkg-config` か OpenSSL のヘッダーがない。[05 MXC の環境の準備](../../docs/ja/05-setup.md#linux-の-rust先に-openssl-を入れる)と同じ | `pkg-config` と `libssl-dev` を入れる |
| `Warning: liblxc-dev (or lxc-devel) not found. LXC bindings may fail to compile.` | `build.sh` は LXC を確かめるが、このラボは LXC を使わない | 何もしなくてよい。これがなくても、ビルドは成功した |
| `npm ci` の途中で ``gyp ERR! stack Error: `make` failed with exit code: 2`` | Linux では、npm が `node-pty` をビルドする。[05 MXC の環境の準備](../../docs/ja/05-setup.md#linux-の-typescript先に-c-のビルドツールを入れる)と同じ | `build-essential` と `python3` を入れるか、`npm ci --ignore-scripts` を実行する |
| ネイティブの Ubuntu 24.04 以降で、自分の `lxc-exec` がどのサンドボックスも起動できない | AppArmor が Bubblewrap のユーザー名前空間をブロックしている | [L300-04 の前提条件](../L300-04-linux-backends/README.ja.md#前提条件)に従う |
| クローンの途中で `warning: refs/tags/v1.3.0 a11aa50acc78fb03c727be945058a42c6df2ec6f is not a commit!` | 新しいバージョンの Git が、注釈付きタグについて警告する | 何もしなくてよい。`git rev-parse HEAD` が `6ed7dd96129b1acce9abcf612a353e5ef93cf20c` を出力することを確かめる |
| `error: patch failed: src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs:1379` と `error: src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs: patch does not apply`、終了コード 1 | パッチがすでに当たっているか、ファイルにほかの変更がある。パッチ 01 を 2 回当てると、これらの行が出力された | `git status` を実行する。`git apply -R` でパッチを逆の順に取り除くか、`git checkout -- src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs` でファイルを元に戻す |
| 手順 9 の後も `marker=unset` | テストは、テストのためだけにエンジンをコンパイルした | `src` で `cargo build -q -p lxc -p mxc_ffi` を実行する（手順 10） |
| `MXC error [backend_error]: MXC_FFI_DIR must be an absolute path, but was 'target/debug'.` | TypeScript の SDK は相対パスを拒否する | `"$MXC/src/target/debug"` のような絶対パスを使う |
| `MXC_FFI_DIR` を設定しても、C# のプログラムがパッケージのライブラリを出力する | NuGet の SDK は、この変数を無視する | `libmxc_ffi.so` をプログラムの隣にコピーする（手順 12） |
| Rust のプログラムのために Cargo がクローンをビルドするとき、`warning: use of deprecated method` … `fetch_update` | 既定の Rust が、クローンの固定する 1.93 より新しい | 何もしなくてよい。または `cargo +1.93 build …` でビルドする |
| 厳格モードが 0.01 秒で成功する | `lxc-exec` がなく、テストがすぐに戻っている | `lxc-exec` をビルドし、`--nocapture` を付けて `Using lxc-exec` の行を数える（手順 14） |
| `Unknown argument: --dbug` と使い方が出るが、終了コードは 0 | `build.bat` は、使い方を表示した後に 0 を返す | オプションを直す。終了コードだけを信用しない |
| npm のエラーの後でも、`build.bat` が `Build complete.` で終わる | npm は `&` で実行され、スクリプトは `exit /b 0` で終わる | 出力から `npm ERR!` を探し、必要なファイルがあることを確かめる |
| `mxc_ffi.dll` のコピーの後に、`The system cannot find the file specified.` が 2 回 | `cmd` は、ループの中のコメントの 2 行目を実行し、その `<rid>` をリダイレクトとして扱う（手順 17） | 何もしなくてよい。ビルドは続く |
| `WARNING: python.exe first resolves to an App Execution Alias.` または `WARNING: PowerShell 7 not found` と、`scripts\setup-test-prereqs.ps1` の案内 | MXC のエンドツーエンドテストのためのチェック | このラボでは何もしなくてよい。案内は管理者として開いたプロンプトのためのもので、ここでは要らない |
| 自分のビルドのプローブが、`isolationSessionAvailable` と `hyperlightAvailable` で違う | `build.bat` は、既定ではどちらの feature もコンパイルしない | 想定どおり。リリース版と比べるには、`--with-isolation-session --with-hyperlight` を加える |
| `--probe` が `"error": "Windows ProcessContainer is unavailable: PSEC is not enabled"` を出力する | この Windows は、GitHub のランナーと同じく ProcessContainer を提供しない | [前提条件](#windowsパート-4)のとおり、ProcessContainer を使える Windows 11 でパート 4 を実行する |

このガイドでは、次のメッセージを WSL 2 か GitHub のランナーで見ました。拒否された `./build.sh`、`--all`、LXC についての警告、クローンの警告、失敗したパッチ、`marker=unset`、相対パスの `MXC_FFI_DIR`、C# のプログラム、Cargo の警告、厳格モードです。Windows では、PC で `build.bat --dbug` を実行しました。`cmd` の 2 行はランナーで見たうえで PC で再現し、プローブの 2 つの値は PC で、PSEC についてのエラーはランナーで見ました。`openssl-sys` と `node-pty` の行は [05 MXC の環境の準備](../../docs/ja/05-setup.md) に、AppArmor の行は L300-04 に、npm とエンドツーエンドのチェックの行は `build.bat` のコードに基づきます。

## 片付け

Linux では、5.3 GB あるクローンと、ラボが入れたもの、ビルドしたものを削除します。

```bash
rm -rf "$MXC"
cd "$LAB" && rm -rf node/node_modules dotnet/bin dotnet/obj rust/target debug.txt debug2.txt
```

Cargo、npm、NuGet のキャッシュは残ります。クローンが固定した Rust を削除するには、`rustup toolchain uninstall 1.93` を実行します。

Windows では、ラボのフォルダーで次を実行します。

```powershell
Remove-Item -Recurse -Force "$env:USERPROFILE\mxc"
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\node_modules, debug.txt
```

## 学んだこと

- MXC は、Linux では `bash build.sh --debug`、Windows では `build.bat --debug --x64` でビルドできます。どちらのスクリプトも、書式のチェックとリントも行います。`build.sh` は bash で起動する必要があります。`build.bat` は、オプションのつづりを間違えても、npm がエラーになっても 0 を返します。
- ソースは Rust 1.93 を固定しており、rustup がそれを入れます。クローンの外のプログラムは、既定の Rust でビルドされます。
- `--debug` の出力と `bwrap` の引数は、コードの行に対応します。検索で見つかるのは候補です。最初の場所がその行を書いたとは限らないので、どの場所も確かめます。
- エンジンへの変更には、テスト、実行ツールとライブラリの再ビルド、そして変更を確かめる実行が要ります。テストを実行するだけでは、`lxc-exec` は変わりません。
- 自分のビルドの使い方は、SDK ごとに違います。TypeScript は絶対パスの `MXC_FFI_DIR`、C# はプログラムの隣のコピー、Rust は Cargo のパッチを使います。
- 成功したテストが、何も実行していないことがあります。厳格モードは、`lxc-exec` がない場合を対象にしていません。
- `build.bat` のビルドには、リリース版の `wxc-exec.exe` にある IsolationSession と Hyperlight がありません。また、リリース版が出力しないテレメトリの行を出力します。

## 次のラボ

- [L400-07](../L400-07-windows-sandbox/README.ja.md)：実験的なバックエンドである Windows Sandbox。

## 検証の記録

| 項目 | 値 |
|---|---|
| 日付 | 2026-12-25 |
| Linux | WSL 3.1.0.0 の Ubuntu 24.04.1 LTS、カーネル 6.18.64.2-microsoft-standard-WSL2、x64。Git 2.43.0、bwrap 0.9.0、Node.js 24.13.1、.NET SDK 10.0.107。Rust は既定が 1.100.1 で、`rust-toolchain.toml` によって 1.93.1 も使った。`sudo` が使えなかったので、OpenSSL のヘッダーは、展開した `libssl-dev` のパッケージから、`OPENSSL_INCLUDE_DIR` と `OPENSSL_LIB_DIR` で与えた。[L100-03](../L100-03-sdk-quickstart/README.ja.md#検証の記録) と同じ。`pkg-config` は入っておらず、WSL 2 には AppArmor の設定がない。手順 1〜16 は、新しいクローンで、書いたとおりに実行した |
| WSL 2 での時間 | クローン 2.6 秒。`build.sh` 183 秒（開始前の CPU の使用率は 1〜33%。以前のビルドは、98〜99% のときに 255.5 秒かかった）。`npm ci` 7.6 秒。失敗するテスト 67 秒。成功するテスト 13 秒。再ビルド 40 秒。パッチを当てた Rust のプログラム 34.7 秒。厳格モード 57 秒。clippy 23 秒。元に戻した後の再ビルド 16 秒 |
| CI | ラボのワークフローの実行 51709985659。Linux は `ubuntu-24.04`（カーネル 7.0.0-1020-azure、Node.js 24.22.3）と `ubuntu-24.04-arm`（Node.js 24.24.0）で、Git 2.56.1。`build.sh` は 83 秒と 84 秒、検証スクリプトは、すべてのチェックを 174 秒と 194 秒で実行した。Windows は `windows-latest`（イメージ win25-vs2026 20261213.340.1、Windows Server 2025 Datacenter、ビルド 26100、4 プロセッサ）で、Node.js 24.24.0、rustup 1.29.3、cargo 1.100.1。`build.bat --debug --x64` は 339 秒、2 つの feature 付きでは 301 秒かかった。そこでは `--probe` が PSEC についてのエラーを出力した |
| Windows | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64。PowerShell 7.6.11、Node.js 24.24.0。手順 18 と 19 は、ワークフローの 2 つのビルドで実行した。手順 18 の出力は feature 付きのビルドのもので、検証スクリプトは、どちらのビルドでも同じ行を対応付けた。`build.bat` は `--dbug` でだけ実行した。`cmd` の 2 行は、[build.bat L86-L172](https://github.com/microsoft/mxc/blob/v1.3.0/build.bat#L86-L172) のコピーを空のファイルで実行して再現した。`<rid>` を置き換えるとメッセージは `The system cannot find the drive specified.` になり、コメントを除くと 2 行とも消えた |
| 検証スクリプト | WSL 2：22 が成功し、注記が 1 つ。410 秒かかり、CPU の使用率は 55〜96% だった。以前の実行は、16〜55% のときに 102 秒だった。GitHub の Linux のランナー：それぞれ 22 が成功し、注記が 1 つ。Windows では、ワークフローの 2 つのビルドで、それぞれ 4 が成功。`wxc-exec --debug` は、実行前の CPU の使用率が 13〜30% のときに 412 ミリ秒と 426 ミリ秒、後に 83% のときに実行すると 5.9 秒と 7.5 秒かかった |
| 書き換えた記録 | 何も実行せずに、実際の記録を書き換えたコピーでも、スクリプトを確かめた。まず、10 の記録が想定どおりに再生されることを確かめた。WSL 2 での、すべてを実行した記録、`--no-change` を付けた記録、手順を通して実行した記録。2 つの Linux のランナーの記録。そして PC での 5 つの記録。リリース版の `wxc-exec` をそれ自体のコピーと比べたものと、ワークフローの 2 つのビルドを、`--release` で渡したリリース版、または npm が入れたリリース版と比べたものである。続いて 74 の書き換えを試し、どれも意図した形になっていることを確かめた。Linux では、別のコミットのクローンや変更のあるクローン、MXC が直したかのように実行可能として保存された `build.sh`、別の Rust、欠けたライブラリ、別のバックエンド、検証、出力、別の場所に対応するデバッグ行や `bwrap` のオプション、欠けた引数、別のシェル、共有されたネットワーク、設定されたままの `MXC_FFI_DIR`、成功してしまう失敗のテストや、別の理由で失敗するテスト、失敗する成功のテスト、古いままの再ビルドや間違った再ビルド、受け付けられる相対パスの `MXC_FFI_DIR`、`MXC_FFI_DIR` を読む C# の SDK、ほかのパッケージも変える Cargo のパッチや、元に戻らないパッチ、より新しい `lxc-exec` を使う厳格モードや、`lxc-exec` がないと失敗する厳格モード、fmt や clippy の指摘、変更、マーカー、隠した `lxc-exec`、変わった `Cargo.lock` のどれかを残す後片付け、Ctrl+C、一方のビルドにだけある Hyperlight。Windows では、失敗した実行、欠けたワークロードの行、別の場所に対応する行、欠けたビルド、プローブの別の値、失敗するプローブや JSON を出力しないプローブ、欠けたリリース版の実行ツール、デバッグビルドのテレメトリの行。どの書き換えでも、意図したチェックだけが意図したメッセージで失敗し、8 つの対照は意図したとおりの結果になった |
| 検証していないこと | macOS と `build-mac.sh`。リリースビルド。`--with-microvm` と `--with-wslc`。`--arm64` と Arm の Windows。PC での `build.bat` の最後までの実行。LXC とそのテスト（`liblxc-dev` は入れていない）。Hyperlight を提供するホストでの Hyperlight。テスト一式とファジング。クローンの `sdk/node` にある TypeScript の SDK |
