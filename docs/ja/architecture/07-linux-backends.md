# Linux のバックエンド

[English](../../en/architecture/07-linux-backends.md) | 日本語

> **レベル：** L300〜L400 · **読む時間：** 約 25 分 · **対象：** MXC v1.3.0

このページでは、MXC が Linux でワークロードを封じ込める仕組みを説明します。扱うのは次の 3 点です。`lxc-exec` が Bubblewrap と LXC のどちらを選ぶか。Bubblewrap の実行を、マウント、名前空間、seccomp フィルター、ネットワークの補助プロセスからどう組み立てるか。LXC が同じポリシーをどうコンテナーに変えるか。Linux でリクエストを実行したことがある読者を想定しています。インストールと Bubblewrap の 3 つのネットワークモードは [05 MXC の環境の準備](../05-setup.md#linux) を、バックエンドの比較は [03 封じ込め方式の選び方](../03-choosing-containment.md#バックエンドの一覧) を参照してください。ここで使うポリシーのフィールドは、[アーキテクチャ 03（ポリシーモデル）](03-policy-model.md)で説明しています。

## `lxc-exec` がバックエンドを選ぶ仕組み

`lxc-exec` は、両方のバックエンドに共通する Linux の実行ツールです。リクエストはエンジンに渡され、エンジンが `containment` の値を具体的なバックエンドに変換し（[models.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/models.rs#L99-L137)）、ホストに合ったランナーを選びます（[run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L290-L320)）。

| `containment` | Linux でのバックエンド | ランナー |
|---|---|---|
| `process` | Bubblewrap（抽象的な指定の既定） | `BubblewrapScriptRunner` |
| `bubblewrap` | Bubblewrap | `BubblewrapScriptRunner` |
| `lxc` | LXC | `LxcScriptRunner`（`lxc` セクション、`containerId`、`lifecycle` から作る） |
| `hyperlight`、`w365_agents` | Hyperlight、Windows 365 for Agents（どちらも実験的） | `HyperlightScriptRunner`（最初に `/dev/kvm` を読み書きできるかを確かめる）、`W365AgentsRunner` |
| `microvm` | — | 拒否：「the NVX MicroVM backend is available only on Windows x64」 |
| `vm`、`wslc`、`processcontainer`、`isolation_session`、`windows_sandbox`、`seatbelt` | — | 拒否：「the '…' backend is not available on Linux」 |

拒否は安全側に倒れます。MXC がほかのバックエンドに切り替えて実行することはありません。Linux のランナーを持つ 2 つの実験的なバックエンドは、[09 実験的なバックエンド](09-experimental-backends.md)で扱います（[run.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_engine/run.rs#L415-L451)）。LXC のガイドも SDK の利用者向けに同じ規則を書いています。`process` は Bubblewrap になるので、LXC は明示的に選んでください（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L356-L357)）。

## Bubblewrap

### 必要なもの

- `bwrap` 0.5.0 以上。サンドボックスが使う `--clearenv` によって、この下限が決まっています（[bwrap_version.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_version.rs#L40-L45)）。
- 存在しない拒否パスが読み取り専用の許可の下にある場合だけ、`bwrap` 0.11.0 以上、特権のない OverlayFS、setuid でない `bwrap` が必要です（[missing_denials.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/missing_denials.rs#L147-L162)、[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L44-L53)）。
- x86-64 または AArch64。MXC が seccomp のプログラムを生成できるのは、この 2 つだけです（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L28-L31)）。
- プロキシだけのモードとファイアウォールで強制するモードでは、[05 MXC の環境の準備](../05-setup.md#linux)に挙げたネットワークのツール。

### 実行の組み立て

`BubblewrapScriptRunner` は、まずリクエストを確かめます。`..` を含むパス、プロキシの規則、`bwrap` のバージョン、slirp を使う 2 つのモードではネットワークのツールです（[bwrap_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_runner.rs#L256-L408)）。次に `spawn_bwrap` が、存在しないパスの拒否を準備し、モードが必要とすればネットワークのスーパーバイザーを起動し、seccomp のプログラムを書き出し、`bwrap` の引数を組み立て、空の環境で `bwrap` を起動します（[bwrap_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_runner.rs#L584-L754)）。

```mermaid
flowchart TD
    A[リクエスト] --> B[検証：'..' なし、プロキシの規則、bwrap のバージョン、ネットワークのツール]
    B --> C{ネットワークモード}
    C -->|隔離| D[bwrap が自分のユーザー名前空間を作る]
    C -->|プロキシだけ、またはファイアウォールで強制| E[同じ UID のユーザー名前空間でスーパーバイザーを起動]
    E --> F[bwrap が --userns FD で参加する]
    D --> G[引数：--cap-drop ALL、専用の PID・IPC・UTS・ネットワーク名前空間、ベースライン、/dev、/proc、/tmp、ポリシーのマウント、--clearenv、--seccomp FD]
    F --> G
    G --> H[起動時の関門：ケーパビリティが空で no-new-privileges が有効]
    E -.->|slirp4netns と iptables の規則の準備完了| H
    H --> I[sh -c commandLine]
```

引数のリストは `build_args_classified_with_mode` という 1 つの関数で、次の順に組み立てます（[bwrap_command.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L823-L1008)）。

1. 名前空間：スーパーバイザーがユーザー名前空間を用意しない場合は `--unshare-user`。続けて `--cap-drop ALL`、`--unshare-pid`、`--unshare-ipc`、`--unshare-uts`、`--die-with-parent`、そして常に `--unshare-net`（L836〜L858）。
2. ベースライン、`/var/run` → `/run` のシンボリックリンク、`--dev /dev`、`--proc /proc`、専用の `--tmpfs /tmp`、リゾルバーのファイル（L860〜L899）。
3. ポリシーのマウントを、より深いパスが後になる順に置き、拒否するディレクトリに `--remount-ro`（L901〜L963）。
4. `--chdir`、要求された変数だけを渡す `--clearenv`、`NO_PROXY` を含まないプロキシの変数（L965〜L997）。
5. `--seccomp FD`、続けて `-- sh -c` とコマンドライン（L999〜L1007）。

`bwrap` は常に `--info-fd`/`--block-fd` の関門の後ろで起動します（[proxy_network.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L607-L640)）。MXC がワークロードを先に進めるのは、サンドボックスのプロセスのケーパビリティの集合が空になり、no-new-privileges が有効になってからです。5 秒以内にそうならなければ、起動を止めます（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L272-L279)）。

### ベースラインのサンドボックス

サンドボックスは、既定で拒否するベースラインから始まります。`/bin`、`/sbin`、`/lib*`、`/usr/bin`、`/usr/sbin`、`/usr/lib*`、`/usr/libexec`、`/usr/share`、`/etc` を `--ro-bind-try` で読み取り専用にバインドします。ホストにないフォルダーは飛ばします（[bwrap_command.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L44-L60)）。`$HOME`、`/root`、`/opt`、`/var`、`/sys`、`/run/user/<uid>` は見えません（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L244-L262)）。`filesystem` セクションのないリクエストで、コマンドライン `ls /; grep -E 'Cap|NoNewPrivs|Seccomp' /proc/self/status; id; ls /tmp /home 2>&1` を実行した出力です。

```text
bin
dev
etc
lib
lib64
mnt
proc
sbin
tmp
usr
var
CapInh: 0000000000000000
CapPrm: 0000000000000000
CapEff: 0000000000000000
CapBnd: 0000000000000000
CapAmb: 0000000000000000
NoNewPrivs:     1
Seccomp:        2
Seccomp_filters:        1
uid=1000(<user>) gid=1000(<user>) groups=1000(<user>),65534(nogroup)
ls: cannot access '/home': No such file or directory
/tmp:
```

- 5 つのケーパビリティの集合はすべて空で、no-new-privileges が有効、seccomp フィルターが 1 つ動いています（`Seccomp: 2` はフィルターモード）。
- 呼び出し元の UID と GID はそのままです。root の呼び出し元は、予約された下位 ID で実行されます（[v1.2.0](https://github.com/microsoft/mxc/releases/tag/v1.2.0)）。
- `/tmp` は空で、このサンドボックス専用です。`/home` はありません。
- `/mnt` が見えるのは、WSL の `/etc/resolv.conf` が `/mnt/wsl/resolv.conf` を指し、MXC がそれを読み取り専用でマウントするからです（[bwrap_command.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L480)）。`/var` には `run` → `/run` のシンボリックリンクしかありません。
- `lxc-exec` は、最後の `ls` の終了コードである 2 を返しました。

### ファイルシステムのポリシーとマウント

ポリシーの各パスは、実際のパスと同じ場所への `bwrap` のマウントになります（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L469-L474)、[bwrap_command.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L911-L951)）。

| ポリシー | `bwrap` の引数 | 結果 |
|---|---|---|
| `readwritePaths` | `--bind` | 読み取り専用のベースラインの上で読み書き可能 |
| `readonlyPaths` | `--ro-bind`。下に存在しない拒否パスがあれば `--overlay-src` と `--ro-overlay` | 読み取り専用 |
| `deniedPaths`（ディレクトリ、または存在しないパス） | `--tmpfs` のあと `--remount-ro` | 空の読み取り専用ディレクトリ |
| `deniedPaths`（ファイル） | `--ro-bind /dev/null` | デバイスへのアクセスを許さないマウントの `/dev/null`。キャラクター型のデバイスで、開けない（`Permission denied`） |

マウントは親から子の順に並ぶので、どのリストに書いたかに関係なく、より深いパスの指定が勝ちます。次のリクエストは `/tmp/gs-arch07/work` を読み書き可能にし、その中の `secret` フォルダーを拒否します。ホストでは、このフォルダーに `token.txt` があります。

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "process": {
    "commandLine": "cat /tmp/gs-arch07/work/notes.txt; ls -la /tmp/gs-arch07/work; cat /tmp/gs-arch07/work/secret/token.txt; echo x > /tmp/gs-arch07/work/secret/new.txt",
    "timeout": 30000
  },
  "filesystem": {
    "readwritePaths": ["/tmp/gs-arch07/work"],
    "deniedPaths": ["/tmp/gs-arch07/work/secret"]
  }
}
```

```text
notes in the grant
total 8
drwxr-xr-x 3 <user> <user> 4096 Dec 22 14:23 .
drwx------ 3 <user> <user>   60 Dec 22 14:23 ..
-rw-r--r-- 1 <user> <user>   19 Dec 22 14:23 notes.txt
drwxr-xr-x 2 <user> <user>   40 Dec 22 14:23 secret
cat: /tmp/gs-arch07/work/secret/token.txt: No such file or directory
sh: 1: cannot create /tmp/gs-arch07/work/secret/new.txt: Read-only file system
```

拒否したフォルダーは、空の読み取り専用の tmpfs になります。中のファイルは存在せず、何も書き込めません。ホストでは `token.txt` は残っており、`new.txt` は作られていませんでした。

拒否したファイルは、空のファイルとしても読めません。2026-12-26 に、WSL2 の bwrap 0.9.0 で、フォルダーを読み書き可能にし、その中の `.env` ファイルを拒否するリクエストを実行し、サンドボックスの中からこのファイルを調べました。`stat` は `character special file 1:3`、つまりデバイスの `/dev/null` と表示しました。`/proc/self/mountinfo` では、このファイルの上のマウントのオプションは `ro,nosuid,nodev` でした。`nodev` は、デバイス（特殊ファイル）へのアクセスを許しません（"not allow access to devices (special files)"、[mount(2)](https://man7.org/linux/man-pages/man2/mount.2.html)）。そのため、`cat .env` は `Permission denied` で失敗し、終了コードは 1 でした。[L400-03](../../../workshops/L400-03-credential-proxy/README.ja.md) でも、WSL2 と GitHub の Ubuntu のランナーで同じ失敗が起きています。

マウントの前に 2 つの検査があります。1 つ目は `..` を含むパスの拒否です。LXC と共通の `validate_mount_paths` が拒否します。シンボリックリンクを解決せずに `..` をたたむと、親の許可が子の制限より後に置かれるおそれがあるからです（[filesystem_resolve.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/filesystem_resolve.rs#L20-L36)、[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L476-L481)）。この規則は [v1.2.0](https://github.com/microsoft/mxc/releases/tag/v1.2.0) で入りました。`"readonlyPaths": ["/tmp/gs-arch07/work/../secret"]` を指定すると、`lxc-exec` は終了コード 1 で終わり、次のように出力しました。

```text
{"error":{"code":"policy_validation","message":"Filesystem path '/tmp/gs-arch07/work/../secret' (filesystem.readonlyPaths) contains a '..' segment; specify a fully resolved path without '..'."}}
```

2 つ目は、存在しない拒否パスに必要なバージョンの検査です。`bwrap` 0.9.0 で、`/tmp/gs-arch07/work` を読み取り専用で許可し、`/tmp/gs-arch07/work/not-there` を拒否すると、`lxc-exec` は終了コード 255 で終わり、次のように出力しました。

```text
Bubblewrap: missing deniedPaths entry '/tmp/gs-arch07/work/not-there' beneath read-only '/tmp/gs-arch07/work' requires bwrap 0.11.0 or newer for private read-only overlays; found 0.9.0.
{"error":{"code":"backend_error","message":"Bubblewrap: missing deniedPaths entry '/tmp/gs-arch07/work/not-there' beneath read-only '/tmp/gs-arch07/work' requires bwrap 0.11.0 or newer for private read-only overlays; found 0.9.0."}}
```

### seccomp とケーパビリティ

seccomp フィルターは [v1.1.0](https://github.com/microsoft/mxc/releases/tag/v1.1.0) から常に有効です。フィルターを作れない、または渡せない場合は起動を中止します（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L287-L306)）。MXC は従来型の BPF プログラムを 1 つ生成し、`--seccomp FD` で渡します（[seccomp_filter.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/seccomp_filter.rs#L142-L157)）。

- `socket` と `socketpair` は、`AF_UNIX`、`AF_INET`、`AF_INET6`、`AF_NETLINK` だけを許可します。ほかのファミリーは `EPERM` で失敗します（[L389〜L415](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/seccomp_filter.rs#L389-L415)）。
- io_uring の 3 つの呼び出しは `ENOSYS` で失敗します。io_uring は、seccomp が検査できない方法でソケットを作れるからです（[L324〜L343](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/seccomp_filter.rs#L324-L343)）。
- `CLONE_NEWUSER` を付けた `unshare` と `clone` は `EPERM` で失敗します。`clone3` はすべて `ENOSYS` で失敗するので、glibc は `clone` に切り替えます（[L345〜L387](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/seccomp_filter.rs#L345-L387)）。

`--cap-drop ALL` と合わせたものが、[v1.2.0](https://github.com/microsoft/mxc/releases/tag/v1.2.0) の変更です。ワークロードはすべてのケーパビリティを失い、ユーザー名前空間を作れません。新しいユーザー名前空間を作ると、作成者はその中ですべてのケーパビリティを持つからです。そのため、入れ子の `bwrap`、rootless の Podman、Chromium 自身のサンドボックスは動きません。コマンドライン `unshare -U true; echo exit=$?` の出力です。

```text
unshare: unshare failed: Operation not permitted
exit=1
```

### ネットワークモードの中身

どのモードでも、サンドボックスは専用のネットワーク名前空間を持ちます。モードは `ResolvedNetworkMode::from_request` が選びます（[bwrap_command.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L555-L591)）。

| リクエスト | モード | 作られるもの |
|---|---|---|
| `runtimeConfig.networkProxy` と、規則のない `egress.default: "deny"` | プロキシだけ | スーパーバイザー、`slirp4netns`、プロキシの接続先だけを開ける既定 DROP の `MXC_EGRESS` チェーン |
| プロキシなしで、`egress` がないか、`allow` と `deny` の規則がない `"deny"` | 隔離 | `--unshare-net` だけ。ループバックのほかには何もない |
| それ以外（規則がある、または `"allow"`） | ファイアウォールで強制 | スーパーバイザー、`slirp4netns`、ポリシーから作る `MXC_EGRESS` と `MXC_INGRESS` のチェーン |

`deny` の規則が 1 つあるだけでも、リクエストは隔離からファイアウォールで強制するモードに移ります。制限のない `"allow"` も、すべてを受け入れるチェーンになりますが、使うのは専用の名前空間で、ホストの名前空間ではありません（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L837-L853)）。内向きの通信は許されません。slirp4netns は名前空間の中へポートを転送しないため、Bubblewrap は `ingress.default: "allow"` と `ingress.hostLoopback: "allow"` を拒否します。プロキシと、制限のない外向きの既定や外向きの規則を組み合わせたリクエストも拒否します（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L859-L870)）。そのため、モードは `egress` とプロキシの指定だけで決まります。

隔離モードで、`"egress": { "default": "deny" }` を指定して `ip -brief addr; curl -sS -m 5 -o /dev/null http://1.1.1.1; echo exit=$?` を実行した出力です。

```text
lo               UNKNOWN        127.0.0.1/8 ::1/128 
curl: (7) Failed to connect to 1.1.1.1 port 80 after 35 ms: Couldn't connect to server
exit=7
```

残りの 2 つのモードには、root なしでサンドボックスのネットワーク名前空間を設定できる補助プロセスが必要です。`ProxyNetworkNamespace::start` は `unshare --user --map-current-user --keep-caps` の下でスーパーバイザーのシェルを起動し、`configure_bwrap` は `--userns FD` で `bwrap` をそのユーザー名前空間に参加させます。これでスーパーバイザーは、`bwrap` が作るネットワーク名前空間に対するケーパビリティを持ちます（[proxy_network.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L786-L944)、[L952〜L996](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L952-L996)）。スーパーバイザーのスクリプトは、次の順に動きます（[proxy_network.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L149-L236)）。

1. `nsenter` と `ip` で、`bwrap` が `lo` に `127.0.0.1/8` を設定するまで待ちます。
2. `tap0` デバイスに `slirp4netns --configure --mtu=65520` を起動します。呼び出し元が root の場合、slirp は専用のマウント名前空間で、自分のサンドボックスと seccomp を有効にして動きます。
3. `nsenter` で名前空間に入り、`iptables-restore -w -n` で IPv4、続けて IPv6 の規則を適用します。フックは最後のトランザクションで入るので、作りかけのチェーンが有効になることはありません。
4. `slirp.ready` を書きます。ここで初めて、ワークロードが関門を通過します。

slirp の下では、`10.0.2.2` がホストへのゲートウェイ、`10.0.2.3` が DNS の転送先です。`ingress.hostLoopback: "deny"` は、呼び出し元のどの規則よりも先に `10.0.2.2` を捨てます。プロキシだけのモードでは、ループバックのプロキシが `10.0.2.2:<port>` として見え、ホストのループバックへの経路はこの 1 か所だけが開きます（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L872-L889)）。ゲートウェイは IPv4 しか通さないので、プロキシには `[::1]` ではなく `127.0.0.1` か `localhost` を使ってください。

次のファイアウォールで強制するリクエストは、`1.1.1.1` への TCP 443 だけを許可します。

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "process": {
    "commandLine": "curl -sS -m 5 -o /dev/null -w 'allowed: %{http_code}\\n' https://1.1.1.1; curl -sS -m 5 -o /dev/null https://8.8.8.8; echo denied exit=$?",
    "timeout": 60000
  },
  "network": {
    "egress": {
      "default": "deny",
      "allow": [
        {
          "to": [{ "cidr": "1.1.1.1/32" }],
          "ports": [{ "protocol": "tcp", "port": 443 }]
        }
      ]
    }
  }
}
```

```text
allowed: 301
curl: (28) Connection timed out after 5002 milliseconds
denied exit=28
```

許可したアドレスは HTTP のリダイレクトを返しました。もう一方のアドレスはチェーンが黙って捨てたので、`curl` はタイムアウトしました。規則に DNS の名前を書くと拒否されるので、規則には数値のアドレスを使っています（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L614-L618)）。コマンドでホスト名を使うには DNS が必要です。サンドボックスはホスト自身のネームサーバーを使います。この WSL2 のディストリビューションでは、それは Windows のホストです。ホストのネームサーバーがすべて systemd-resolved の `127.0.0.53` のようなループバックのアドレスだと、サンドボックスからは届きません。そのため MXC は、代わりに slirp の DNS の転送先 `10.0.2.3` をサンドボックスに使わせます（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L620-L643)）。どちらの場合も、そのアドレスへのポート 53 を規則で許可しない限り、問い合わせは捨てられます。`10.0.2.3` の場合は、MXC が起動時に警告します（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L669-L676)）。ラボ [L300-04](../../../workshops/L300-04-linux-backends/README.ja.md#3-bubblewrap-の出力を読む) で、両方の場合を見られます。

<!-- figure:A07 -->
![図 A07：Bubblewrap はホストのネットワークを共有せず、中に作るものをモードで決める](../../../assets/figures/ja/bubblewrap-network-modes.svg)

<details>
<summary>図 A07 の説明</summary>

Bubblewrap の 3 つのネットワークモードを列に並べ、同じ問いに答える行で比べた表の図。どのモードも専用のネットワーク名前空間を使い、ホストのネットワークは共有しない。モードは egress とプロキシの指定で決まる。列は、隔離、プロキシだけ、ファイアウォールで強制。選ばれる条件：隔離は egress がないか規則のない deny で、プロキシもないとき。プロキシだけは、実行時のプロキシと規則のない egress の deny があるとき。ファイアウォールで強制は、allow か deny の規則があるか、egress が allow のとき。MXC が作るもの：隔離はループバックだけで、ほかのインターフェイスはない。プロキシだけは tap0 の slirp4netns と、プロキシだけを開ける既定 DROP のチェーン。ファイアウォールで強制は slirp4netns と、ポリシーから作る外向きと内向きのチェーン。ホストに要るもの：隔離は bwrap 0.5.0 以上、ほかの 2 つは bwrap 0.5.0 以上、slirp4netns、iptables、unshare、nsenter。この PC での結果：隔離では lo だけがあり、1.1.1.1 への curl は失敗した（終了コード 7）。プロキシだけは、ホストのループバックにプロキシが要るため実行していない。ファイアウォールで強制では、1.1.1.1:443 は許可されて 301 を返し、8.8.8.8 はタイムアウトした（終了コード 28）。下の赤い帯は、どのモードでも拒否されるもの。ingress.default か ingress.hostLoopback を allow にしたものと、egress の allow や規則と組み合わせたプロキシ。

</details>
<!-- /figure:A07 -->

## LXC

### 必要なものと権限

LXC には LXC 5.0 以上が必要で、特権なしで動かすにはカーネル 3.12 以上も必要です（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L37-L45)）。コンテナーはそれぞれ `lxc-create` で作る専用のルートファイルシステムを持つので、リクエストの `lxc` セクションに `distribution` と `release` を書く必要があります（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L196-L201)）。コンテナーは PID、マウント、ネットワーク、ユーザーの名前空間を使います（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L17-L21)）。

ポリシーがネットワークの通信をフィルターする場合は、root が必要です。MXC がコンテナーのネットワーク名前空間に iptables の規則を入れるからです。root なしで動くのは、ホストを特権なしの LXC 向けに設定したうえで、`network` セクションのないリクエストだけです（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L66-L74)）。

### 特権なしのコンテナー

[v1.2.0](https://github.com/microsoft/mxc/releases/tag/v1.2.0) から、LXC のコンテナーは特権付きでは動きません。`lxc-start` のあと、`prepare_and_start` が `validate_unprivileged` を呼び、コンテナーの UID と GID の対応を読みます。対応が空、読めない、またはどこかをホストの ID 0 に対応させている場合は、コマンドを実行する前にコンテナーを止めます（[lxc_container.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_container.rs#L519-L591)）。同じ関数は、ホストのネットワークを共有することになる `lxc.net.0.type=none` も拒否します。`sudo` で `lxc-exec` を実行しても、この検査は省かれません。root には、`/etc/subuid` と `/etc/subgid` の 0 でない範囲と、それに合う `lxc.idmap` の設定が必要です（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L76-L96)）。

### ファイルシステムのポリシーとマウントの設定

`configure_filesystem_mounts` は、Bubblewrap と同じ親から子の順で LXC のマウントの設定を書きます（[filesystem_mounts.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/filesystem_mounts.rs#L120-L199)）。読み書き可能なパスと読み取り専用のパスは、コンテナーの中の同じパスにバインドします。拒否するファイルは `/dev/null` で、拒否するディレクトリは tmpfs で覆います。拒否するディレクトリの下に許可したパスがある場合は、マウントポイントを置けるように tmpfs を `size=1m` にします。拒否するパスがシンボリックリンクなら、それを解決して実際の対象を覆います。空白を含むパスは拒否し（[L16〜L28](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/filesystem_mounts.rs#L16-L28)）、`..` は Bubblewrap と共通の検査で拒否します（[lxc_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_runner.rs#L1090-L1105)）。

コンテナーの root ユーザーは、ホストでは使われていない ID で、ラボ L300-04 の ID の対応では 100000 です。呼び出し元でも、呼び出し元のグループでもないので、許可したパスまでの途中のフォルダーには、ほかのユーザーへの権限だけが効きます。ホームフォルダーのモードが 750 の GitHub の Ubuntu のランナーでは、ホームフォルダーの中のパスを許可すると失敗しました（[L300-04](../../../workshops/L300-04-linux-backends/README.ja.md#手順が失敗したとき)）。LXC のガイドが `chmod o+x ~` を挙げているのは、root なしで LXC を動かす場合だけです（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L66-L74)）。

MXC の 2 つの使い方は、この失敗を違う形で伝えました。`lxc-exec` は、`lxc-start` 自身のエラー `safe_mount: 1220 Permission denied - Failed to mount …` を伝えました。SDK は、コンテナーが `RUNNING` ではなく `ABORTING` になったことだけを伝えました。MXC のシグナルの監視役を組み込むのは、実行用のバイナリーだけです（[signal_cleanup.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/signal_cleanup.rs#L10-L12)）。監視役があると、`lxc-start` はフォアグラウンドで動き、そのエラー出力が残ります（[signal_cleanup.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/signal_cleanup.rs#L330-L336)）。監視役がなければ、`lxc-start` を既定のモードで実行します。このモードはコンテナーをバックグラウンドで起動し、その状態しか伝えません（[lxc_container.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_container.rs#L574-L582)）。

### ネットワークのフィルター

コンテナーにインターフェイスを付けるかどうかは、`plan_network` が決めます。外向きが `deny` で `allow` の規則がなく、内向きとホストのループバックがどちらも `deny` なら、インターフェイスなしで起動します。それ以外はフィルターします（[network_iptables.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/network_iptables.rs#L32-L50)）。`egress` や `ingress` のセクションを省くと、その方向は `deny` として扱われます（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L301-L303)）。Bubblewrap と違い、`deny` の規則だけではインターフェイスは付かず、内向きの `allow` があれば付きます。

`network_startup::configure` は、起動のたびにコンテナーのケーパビリティから `net_admin` と `net_raw` を外し、ワークロードが自分のファイアウォールを変えられないようにします。フィルターする実行では、LXC が起動時に適用する規則も書きます（[network_startup.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/network_startup.rs#L19-L27)、[lxc_container.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_container.rs#L313-L335)）。そのあとランナーが、後片付けのために内向きと外向きのチェーンを記録します（[lxc_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_runner.rs#L705-L728)）。

アドレスを設定していないコンテナーは、ホストの `lxc-net` のブリッジから、dnsmasq の DHCP でアドレスを得ます。MXC はそのプールで IPv4 のアドレスを予約します。予約を有効にするために `lxc-net` を再起動することがあり、この経路には BusyBox の `udhcpc` が必要です（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L98-L143)）。30 秒以内に IPv4 のアドレスが届かなければ、`lxc-net` と dnsmasq を確かめるよう促すメッセージで起動が失敗します（[lxc_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/lxc/common/lxc_runner.rs#L390-L420)）。[v1.3.0](https://github.com/microsoft/mxc/releases/tag/v1.3.0) では、この予約を失敗させることがあった MAC アドレスの競合が直りました。

ブリッジの通信はホストが転送するので、ホストの `FORWARD` チェーンがそれを受け入れる必要があります。GitHub のランナーでは、Docker がこのチェーンのポリシーを `DROP` にしていたため、許可したアドレスもブロックされました（[Docker のドキュメント](https://docs.docker.com/engine/network/packet-filtering-firewalls/#docker-on-a-router)）。WSL2 でも Docker が同じポリシーにしていましたが、Docker の `DOCKER-USER` チェーンに 2 つのルールを加えるだけで、ブリッジの通信は通りました（[L300-04](../../../workshops/L300-04-linux-backends/README.ja.md#前提条件)）。予約を有効にすると `lxc-net` が再起動し、ブリッジにつながったほかのコンテナーのネットワークが少しの間切れます（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L121-L123)、[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L142-L143)）。実行の後、ホストで `iptables -S` を実行しても、MXC の規則はありませんでした。一方、MXC の予約用のフォルダー `/var/lib/mxc-lxc-network` と、MXC が `lxc-net` の設定に足した行はホストに残りました。`lxc-create` のイメージのキャッシュと、LXC の AppArmor のキャッシュも残りました。ラボ [L300-04](../../../workshops/L300-04-linux-backends/README.ja.md#片付け) に、その一覧と元に戻す方法があります。AppArmor を有効にしていない WSL2 のカーネルでは、実行しても AppArmor のキャッシュはできませんでした。

ループバックのプロキシの扱いも Bubblewrap と違います。MXC は実行中、コンテナー自身のループバックで待ち受け、各接続をホストのプロキシに中継します。プロキシのホストには `localhost`、`127.0.0.1`、`::1` を使えます（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L266-L290)）。

## Bubblewrap と LXC の比較

| 観点 | Bubblewrap | LXC |
|---|---|---|
| 権限 | どのネットワークモードでも不要 | ネットワークをフィルターするなら root。特権なしの LXC は `network` セクションがない場合だけ |
| ルートファイルシステム | ホストのシステムのフォルダーを読み取り専用で使う | `lxc-create` で作るディストリビューションのイメージ |
| 寿命 | 実行ごとに 1 つの `bwrap` プロセス | 実行の後も残せるコンテナー（`lifecycle`） |
| MXC によるワークロードの強化 | `--cap-drop ALL`、常に有効な seccomp、新しいユーザー名前空間の禁止、起動時の関門 | 特権なしの ID 対応の検査、`net_admin` と `net_raw` の削除 |
| ネットワークなしになる条件 | `egress` がないか、外向きが `deny` で規則が一切ない | `egress` がないか、外向きが `deny` で `allow` の規則がない。さらに `ingress` がないか、内向きとホストのループバックがどちらも `deny` |
| 内向きの `allow` | 拒否 | フィルターしたインターフェイスが付く |
| ネットワークの経路 | 専用の名前空間の slirp4netns と iptables | ブリッジ、DHCP の予約、コンテナーの名前空間の iptables |
| プロキシのホスト | `127.0.0.1` か `localhost`。ゲートウェイは IPv4 にしか届かないため、`[::1]` は拒否される（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L981-L983)） | `localhost`、`127.0.0.1`、`::1`（[LXC のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L284)） |

Bubblewrap のガイドの比較表は、今も LXC には root が必要と書いています（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1210-L1217)）。LXC のガイドには、上に書いたより狭い条件が書かれています。ストリーミング、PTY、コンテナーのライフサイクルは、[10 ライフサイクルと入出力](10-lifecycle-and-io.md)で扱います。

## 最初の計画

`docs/development/plans/bubblewrap-backend.md` の題名は「Feasibility Evaluation」（実現可能性の評価）で、状態を示す行はありません。約束ではなく、経緯の記録として読んでください（[計画](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/bubblewrap-backend.md?plain=1#L1-L3)）。そのうち 2 つの案は、計画とは違う形で実装されました。

- 計画は、`lxc-exec` に Bubblewrap の分岐を足す案でした（[計画](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/bubblewrap-backend.md?plain=1#L209-L222)）。v1.3.0 の `lxc-exec` は実際に Bubblewrap を実行しますが、選択は最初の節で見たとおり、共通のエンジンで行います。
- 計画は、ホストのネットワーク名前空間を共有し、LXC の root 専用の iptables 管理を使ってフィルターする案でした（[計画](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/plans/bubblewrap-backend.md?plain=1#L266-L295)）。v1.3.0 では常に専用の名前空間を使い、その中を slirp4netns と名前空間内の iptables で、root なしでフィルターします。

## 検証した内容

| 内容 | 環境 | 結果 |
|---|---|---|
| ベースラインのサンドボックス、読み書き可能な許可の中の拒否フォルダー、`..` の拒否、`unshare -U`、存在しない拒否パスのバージョンのエラー | WSL2 上の Ubuntu 24.04.1（WSL 3.1.0.0、カーネル 6.18.64.2-microsoft-standard-WSL2）、bwrap 0.9.0、`lxc-exec` v1.3.0 | 2026-12-22 に確認。結果はこのページのとおり |
| 隔離モードとファイアウォールで強制するモード | 同じ環境に slirp4netns 1.2.1 と iptables 1.8.10（nf_tables）、root なし | 2026-12-22 に確認。結果はこのページのとおり |
| ファイアウォールで強制するモードでのサンドボックスのリゾルバー | 同じ環境と、GitHub の `ubuntu-24.04` と `ubuntu-22.04` のランナー | 2026-12-24 にラボ L300-04 で確認。WSL2 ではホストのネームサーバー。リゾルバーが `127.0.0.53` のランナーでは `10.0.2.3` と DNS についての警告 |
| プロキシだけのモード | — | このページでは実行していません。ホストのループバックにプロキシが必要です |
| CI の LXC：ID の対応がないときの拒否、ファイルシステムの許可、許可したアドレスが 1 つのブリッジ、モード 750 のホームフォルダー、Docker の `FORWARD DROP`、ホストに残るもの | GitHub の `ubuntu-24.04` のランナー（カーネル 7.0.0-1020-azure）、LXC 5.0.3、`sudo` による root | 2026-12-24 にラボ [L300-04](../../../workshops/L300-04-linux-backends/README.ja.md#検証の記録) の CI で確認 |
| WSL2 の LXC：ファイルシステムの許可、許可したアドレスが 1 つのブリッジ、`lxcbr0` のための 2 つの `DOCKER-USER` のルールがあるときとないときの Docker の `FORWARD DROP`、ホストに残るもの | WSL2 上の Ubuntu 24.04.1（WSL 3.1.0.0、カーネル 6.18.64.2-microsoft-standard-WSL2）、LXC 5.0.3、`wsl.exe -d Ubuntu-24.04 -u root` による root | 2026-12-27 にラボ [L300-04](../../../workshops/L300-04-linux-backends/README.ja.md#検証の記録) で確認。LXC は実行のために入れ、後で外した |

## まとめ

| 項目 | 押さえること |
|---|---|
| 選択 | `process` と `bubblewrap` は Bubblewrap、`lxc` は LXC で実行。Linux にないバックエンドは安全側に倒れて拒否 |
| Bubblewrap のベースライン | システムのフォルダーを読み取り専用、専用の `/tmp`、`/dev`、`/proc`。それ以外は見えない |
| ファイルシステムのポリシー | `--bind`、`--ro-bind`、読み取り専用の tmpfs か `/dev/null`。深いパスが勝ち、`..` は拒否 |
| 強化 | `--cap-drop ALL`、常に有効な seccomp、新しいユーザー名前空間の禁止、起動時の関門 |
| ネットワーク | 常に専用の名前空間。プロキシだけのモードとファイアウォールで強制するモードでは、slirp4netns と名前空間内の iptables を root なしで使う。内向きの `allow` は拒否 |
| LXC | 専用のルートファイルシステム、特権なしの ID 対応、ネットワークのフィルターには root、DHCP には `lxc-net`。許可したフォルダーにほかのユーザーが入れること、ホストの `FORWARD` チェーンがブリッジの通信を通すことも必要 |

## 次のステップ

- [05 MXC の環境の準備](../05-setup.md#封じ込めたコマンドを実行する)：Bubblewrap のリクエストを自分で実行する
- [アーキテクチャ 03：ポリシーモデル](03-policy-model.md)：ポリシーのフィールドの定義と検査
- [アーキテクチャ 06：WSLc](06-wslc.md)：Windows から Linux のコンテナーを実行する
