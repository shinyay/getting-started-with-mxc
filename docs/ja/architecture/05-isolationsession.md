# IsolationSession

[English](../../en/architecture/05-isolationsession.md) | 日本語

> **レベル：** L300〜L400 · **読む時間：** 約 20 分 · **対象：** MXC v1.3.0

このページでは IsolationSession バックエンドを説明します。扱うのは次の 4 点です。サンドボックスごとに Windows が何を作るか。バックエンドがいつ使えるか、そして対応ビルドでも失敗することがあるのはなぜか。1 回で実行するリクエストとライフサイクルの各操作が、Windows のどの呼び出しになるか。どのポリシーを受け付けるか。Windows でリクエストを実行したことがあり、その内側で何が起きているかを知りたい読者を想定しています。ビルドの一覧とプローブは [05 MXC の環境の準備](../05-setup.md#手順-1ホストを確かめる) を、ポリシーのフィールドは [アーキテクチャ 03（ポリシーモデル）](03-policy-model.md) を、比較の基準になる Windows の既定バックエンドは [アーキテクチャ 04（ProcessContainer）](04-processcontainer.md) を参照してください。

## 分離セッションとは

ProcessContainer は、ワークロードを呼び出し元ユーザーの制限付きプロセスとして実行します。これに対して IsolationSession は、ワークロードを **新しく用意した Windows ユーザーアカウントとして、OS が管理する専用のセッションの中で** 実行します。そのため、ワークロードの操作は呼び出し元の NTFS、レジストリ、トークンの状態に届きません（[oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L7-L17)）。

- アカウントを作るのは MXC ではなく OS のサービスです。アカウント名は OS が割り当て、意味を持ちません（[oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L59-L62)）。
- MXC はこのサービスを、WinRT の名前空間 `Windows.AI.IsolationSession.Preview` とその `IsoSessionOps` クラスを通して呼び出します。サービスは `svchost.exe` の中で SYSTEM として動き、API は Windows 内部の機能フラグで制御されています（[oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L151-L164)）。
- ワークロードは通常の Windows プロセスです。イメージはなく、`cmd.exe` や `powershell.exe` など、エージェントのアカウントから使える実行ファイルならどれでも起点にできます。エージェントはシステム全体のリソースを読めますが、呼び出し元のユーザーごとのデータは読めません（[oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L422-L437)）。
- GUI アプリケーションや常駐するデーモンは、対象のワークロードではありません。取り込むのは stdout と stderr だけで、プロセスは `process.timeout` の時間内に終わる前提です（[oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L441-L444)）。

V1 の SDK でライフサイクル API が動くバックエンドは IsolationSession と WSLc だけです。既存のコンテナーの中で PTY を使えるのは IsolationSession だけです（[Learn：プラットフォームのサポート](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/platform-support#check-release-status-and-sdk-coverage)）。

## 使える条件

Windows のビルドだけでは、分離セッションは使えるようになりません。MXC が分離セッションを作れるのは、次の条件がすべてそろったときだけです（[availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L10-L27)）。

| 条件 | 意味 |
|---|---|
| Windows のビルド | そのリリースの Session Isolation のビルド以上であること。たとえば 26H2 では 26300.9550 です。一覧は [05 MXC の環境の準備](../05-setup.md#手順-1ホストを確かめる) と [os-version-support.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/os-version-support.md?plain=1#L7-L12) にあります |
| Windows で分離セッションが有効になっている | 同じビルドでもデバイスによって異なることがあります。MXC から有効にすることはできません |
| 対話型のサインイン | 作成するプロセスが対話型の Windows サインインのもとで、そのユーザーの Windows セッションの中で動いていること |
| バックエンドを含む MXC のビルド | 含まないビルドでは、どのホストでも分離セッションは使えないと報告されます。Rust では `isolation_session` feature を有効にします（[05 MXC の環境の準備](../05-setup.md#rustバックエンドはビルド時の-feature-で選ぶ)） |

サインインの条件があるため、よく使われる 2 つの自動化の環境では動きません。失敗の仕方はそれぞれ異なります（[availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L19-L25)、[availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L84-L87)）。

| 環境 | 検出の結果 | 失敗する呼び出し | Windows のエラーコード |
|---|---|---|---|
| ユーザーがサインインしているかどうかにかかわらず実行するスケジュールされたタスク | 使えない | `IsoSessionOps.ActivateInstance`（Windows がアクセスを拒否） | `0x80070005` |
| サービスが動く Session 0 で、SYSTEM として実行 | **使える** | `IsoSessionOps.StartSessionAsync` | `0x80040233` |

注意が必要なのは Session 0 の場合です。検出では使えると返るのに、作成で失敗します。Rust のライフサイクルの文書によると、この環境では先に `provision` が成功し、OS のアカウントが作られます。このアカウントは deprovision で削除する必要があります（[state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L50-L55)）。リモートのシェルでも失敗します。サービスはネットワークログオンのトークンを拒否するため、PSSession では `Access Denied` になります（[oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L335-L337)）。Windows の呼び出しが失敗すると、エラーには呼び出し名とコードが含まれ、`wxc-exec` は両方を表示します（[availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L71-L80)）。

### プローブの判定方法

検出、プラットフォームのサポート、`wxc-exec --probe` は、どれも同じ結果を返します。プローブの出力では `isolationSessionAvailable` です（[availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L41-L44)）。判定は [availability.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/availability.rs#L4-L8) が行います。

- `IsoSessionOps` をアクティブ化し、ライフサイクルに必要な `LocalAgentUser` の機能レベルを問い合わせます。0 より大きければ使える、呼び出しが失敗するか 0 なら使えないと判定します。**ビルド番号は見ません**（[availability.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/availability.rs#L49-L53)、[availability.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/availability.rs#L63-L77)）。
- 従来の実装と新しい実装はキャッシュが別々なので、それぞれの結果はプロセスごとに 1 回だけ計算されます（[availability.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/availability.rs#L17-L18)）。
- プローブ自体を実行できなかった場合、結果は `false` になり、キャッシュはされません（[availability.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/availability.rs#L41-L46)）。

プローブは呼び出し元のコンテキストで動くため、セッションを作るプロセスと同じサインインのもとで実行してください。このページで使った PC では、`wxc-exec.exe --probe` がこのフィールドを次のように出力しました（抜粋。全体は [05 MXC の環境の準備](../05-setup.md#手順-4mxc-が動くことを確かめる) にあります）。

```text
    "isolationSessionAvailable": true,
```

## 1 回の実行：1 つの呼び出しで 5 つの手順

`"containment": "isolation_session"` を指定した、作成して実行する（1 回の）リクエストは `IsolationSessionRunner` に渡ります。`IsolationSessionRunner` は手順ごとにマネージャーを 1 回ずつ呼び出します（[oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L40-L57)）。

```mermaid
sequenceDiagram
    participant W as wxc-exec
    participant S as Isolation Session サービス（SYSTEM）
    W->>S: add_user：エージェントのアカウントを作る
    W->>S: start_session：セッションを起動する
    W->>S: create_process：cmd.exe /c commandLine
    S-->>W: stdout、stderr、終了コード
    W->>S: stop_session
    W->>S: deprovision_agent_user
```

1 回の実行のたびに、アカウントを作って削除する分のコストがすべてかかります（[oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L32-L36)）。リクエストには、このバックエンドの実際のネットワークの状態を書く必要があります。外向き、内向き、ホストのループバックをすべて `allow` にします（[oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L137-L139)）。次のリクエストは、セッションの中で `whoami` を実行します。

```json
{"version":"1.0.0","containment":"isolation_session","network":{"egress":{"default":"allow"},"ingress":{"default":"allow","hostLoopback":"allow"}},"process":{"commandLine":"whoami & echo hello from IsolationSession & ver"}}
```

```powershell
wxc-exec.exe iso-oneshot.json
```

2026-12-22 の出力です（終了コード 0、約 65 秒。コンピューター名は置き換えています）。

```text
<COMPUTERNAME>\x9-u8
hello from IsolationSession

Microsoft Windows [Version 10.0.26300.10191]
```

`x9-u8` は、Windows がこの実行のために作ったエージェントのアカウントです。サインインしているユーザーではなく、設計どおりの結果です（[oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L417-L418)）。`quser` は、このページの実行の前、ライフサイクルのセッションが動いている間、最後の deprovision の後のいずれでも、同じコンソールセッションを 1 つだけ表示しました。変わったのはアイドル時間だけです。分離セッションは一覧に出ませんでした（ユーザー名は置き換えています）。

```text
 USERNAME              SESSIONNAME        ID  STATE   IDLE TIME  LOGON TIME
><user>                console             5  Active       5:14  12/22/2026 10:14 AM
```

## ライフサイクル：provision、start、exec、stop、deprovision

ライフサイクルでは、同じ手順を別々の呼び出しに分けます。そのため、1 つのアカウントと 1 つのセッションで `exec` を何度も実行できます。各フェーズは `wxc-exec --operation` の呼び出し、または Rust SDK の関数です（[state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L35-L41)）。バックエンドをまたいだライフサイクル、ストリーミング、PTY の仕組みは [10 ライフサイクルと入出力](10-lifecycle-and-io.md)で扱います。この節では、各フェーズがこのバックエンドで何をするかを説明します。

| フェーズ | IsolationSession が行うこと | 返す値 |
|---|---|---|
| provision | エージェントのアカウントを作る | `sandboxId` とメタデータ：`agentUserName`、`agentUserSid`、`ephemeralWorkspacePath` |
| start | そのアカウントのセッションを開始する | `{}` |
| exec | セッションでプロセスを 1 つ実行する。stdout はストリーミングされ、終了コードが `wxc-exec` の終了コードになる | ワークロードの出力 |
| stop | セッションを停止する。アカウントは残る | `{}` |
| deprovision | アカウントを削除する。動いているセッションも終わる。ID は `stale_id` になる | `{}` |

出典：[state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L115-L121)、[state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L173-L221)

実際に使ううえで、次の 3 点が重要です。

- **ID は呼び出し元が管理します。** provision のたびに新しいアカウントが作られ、MXC はその一覧を持ちません。`sandboxId` は呼び出し元が自分で管理します（[state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L396-L402)）。ID は `iso:` に base64url のペイロードが続く形です。中身に頼らず、そのまま扱ってください（[state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L126-L135)）。
- **start が失敗しても provision は成功していることがあります。** Session 0 では、`provision` がアカウントを作った後に `start` が `0x80040233` で失敗します。このアカウントは deprovision で削除してください（[state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L52-L55)）。
- **セッションとアカウントはプロセスより長く残ります。** バイナリを更新しても残り、新しいビルドで解釈できない ID には二度とアクセスできません。実行ファイルを置き換える前に stop と deprovision を済ませてください（[state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L173-L182)）。

### ライフサイクルの実行例

フェーズとコンテナー ID は実行ツールが自分で加えるため、ファイルには `phase` フィールドを書きません。provision ではネットワークの状態を指定します。

<!-- mxc-config: phase=provision -->
```json
{
  "version": "1.0.0",
  "containment": "isolation_session",
  "network": {
    "egress": {
      "default": "allow"
    },
    "ingress": {
      "default": "allow",
      "hostLoopback": "allow"
    }
  }
}
```

exec では `process` ブロックだけを指定します。

<!-- mxc-config: phase=exec -->
```json
{
  "version": "1.0.0",
  "process": {
    "commandLine": "whoami & echo hello from IsolationSession & ver"
  }
}
```

start、stop、deprovision では空のリクエストを渡します。

<!-- mxc-config: phase=start -->
```json
{ "version": "1.0.0" }
```

コマンドは次のとおりです。`$id` には provision が返した `sandboxId` を入れます。

```powershell
wxc-exec.exe iso-provision.json --operation provision
wxc-exec.exe iso-empty.json --operation start --container-id $id
wxc-exec.exe iso-exec.json --operation exec --container-id $id
wxc-exec.exe iso-empty.json --operation stop --container-id $id
wxc-exec.exe iso-empty.json --operation deprovision --container-id $id
```

2026-12-22 の出力です。かかった時間は、provision が約 11 秒、start が 42 秒、exec が 15 秒、stop が 22 秒、deprovision が 12 秒でした。SID のマシン部分、コンピューター名、エージェントのプロファイルのパスは置き換えています。

```text
{"result":{"metadata":{"agentUserName":"M2-H2","agentUserSid":"S-1-5-21-<machine>-1007","ephemeralWorkspacePath":"C:\\Users\\<agent-user>\\Shared"},"sandboxId":"iso:eyJ2ZXJzaW9uIjoxLCJhZ2VudFVzZXJOYW1lIjoiTTItSDIifQ"}}
{"result":{}}
<COMPUTERNAME>\m2-h2
hello from IsolationSession

Microsoft Windows [Version 10.0.26300.10191]
{"result":{}}
{"result":{}}
```

`sandboxId` のペイロードをデコードすると `{"version":1,"agentUserName":"M2-H2"}` になります。アカウント名を参照のキーにするという文書の説明と一致します（[state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L119)）。deprovision の後、エージェントのプロファイルのフォルダーはなくなり、`Get-LocalUser` にも `M2-H2` のアカウントは表示されませんでした。`ephemeralWorkspacePath` についての文書の説明どおりです（[state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L121)）。ただし、隠しフォルダー `C:\Users\<computername>_M2-H2_$` は残りました。コンピューター名は小文字で、このフォルダーを開くことも削除することも、管理者にしかできません。[L300-02](../../../workshops/L300-02-isolation-session/README.ja.md#前提条件) では、開始したコンテナーはどれもこのフォルダーを残し、プロビジョニングしただけのコンテナーは何も残しませんでした。

<!-- figure:A05 -->
![図 A05：IsolationSession は、サンドボックスごとに専用のアカウントとセッションを作る](../../../assets/figures/ja/isolationsession-lifecycle.svg)

<details>
<summary>図 A05 の説明</summary>

IsolationSession のライフサイクルの 5 つのフェーズを行にし、アカウント、OS のセッション、この PC での結果を列にした表の図。アカウントは Windows のアカウント。provision：アカウントを作り、名前は OS が決める。セッションはまだない。この PC では約 11 秒かかり、アカウントは M2-H2 だった。start：アカウントは変わらず、そのアカウントでセッションが始まる。約 42 秒。exec：アカウントは変わらず、そのアカウントで 1 つのプロセスを動かす。セッションは動いていて stdout を流す。約 15 秒で、whoami は m2-h2 と表示した。stop：アカウントは残り、セッションは止まる。約 22 秒。deprovision：アカウントはプロファイルごと消え、ID は stale\_id になる。セッションがまだ動いていれば終わる。約 12 秒かかり、M2-H2 は消えていた。下の赤い帯は作れない場所。どちらの場合も文書によるもので、このガイドでは実行していない。Session 0 では provision が通り、start が 0x80040233 で失敗するので、deprovision する。サインインなしで動くスケジュールタスクは ActivateInstance が 0x80070005 で失敗する。

</details>
<!-- /figure:A05 -->

## 従来の実装と新しい実装

v1.3.0 では、同じバックエンドの裏に 2 つの実装があります。既定は従来の実装で、新しい実装は実験的な扱いです（[v1.3.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.3.0)、[availability.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/isolation-session/availability.md?plain=1#L46-L62)）。

| | 従来の実装 | 新しい実装 |
|---|---|---|
| 選び方 | 既定 | Cargo の `isosession-new` feature を付けてビルドし、後片付けを含むすべてのコマンドに `--experimental --use-new-isosession` を付ける |
| Windows の API | IsoSession Preview API | IsoSession Preview API |
| `wxc-exec --probe` | 通常の `--probe` で確かめる | `--probe --experimental --use-new-isosession` で確かめる |
| ビルドに feature がない場合 | — | `--probe` や `--dry-run` でも `backend_error` で拒否され、ビルドし直す方法が示される。従来の実装には切り替わらない |

コードでは、`open_manager` と `add_user` が 1 つのスイッチ `use_new_implementation` を見て、`IsolationSessionManagerNew` と `IsolationSessionManagerLegacy` のどちらかを選びます（[manager.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/manager.rs#L208-L232)）。このスイッチの既定は従来の実装で、feature がない場合は新しい実装を拒否します（[mod.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/isolation_session/common/mod.rs#L59-L80)）。`--use-new-isosession` フラグは v1.2.0 で追加されました（[v1.2.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.2.0)）。リリース版のビルドにはこの feature が含まれていないため、このページでは新しい実装を実行していません。

## ポリシーの制限

IsolationSession には、ホストのフォルダーの共有、ネットワークのフィルター、UI の制限がありません。強制できない指定は、無視せずに拒否します（[oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L244-L257)、[state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L292-L309)）。

| フィールド | 1 回の実行 | ライフサイクル |
|---|---|---|
| `filesystem`（すべてのパスの一覧） | 拒否 | すべてのフェーズで拒否 |
| `network` | 必須。外向き、内向き、ホストのループバックをすべて `allow` にし、ルールは書かない | provision で必須。後のフェーズで指定すると拒否、省略すると引き継ぐ |
| `ui` | 指定すると拒否。省略すれば制限はかからない | すべてのフェーズで拒否 |
| `process.env` | `process.inheritDefaultEnv: true` のときだけ | exec で同じ |
| `process.commandLine`、`cwd`、`timeout` | 反映される | exec で反映される |
| `lifecycle.destroyOnExit` | `true` は受け付け、`false` は拒否 | 拒否 |
| `isolationSession.provision.appId` | 拒否 | provision で反映される |

それぞれの制限の理由は次のとおりです。

- **ネットワーク。** セッションのネットワークには制限がなく、MXC にはそれをフィルターする仕組みがありません。そのため、リクエストでそのことを明示する必要があります（[state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L229-L237)）。TypeScript の仕様でも、provision で必要な状態は同じで、後のフェーズの `network` は拒否されます（[state-aware-typescript.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-typescript.md?plain=1#L56)）。
- **環境変数。** どのプロセスもエージェントのアカウントの既定の環境変数から始まり、バックエンドはそれを置き換えられません。そのため、`env` は `inheritDefaultEnv` が `true` のときだけ、その上に重ねて適用されます（[oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L237-L239)、[oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L255-L257)）。
- **UI。** セッションは別の OS セッションなので、ワークロードは自分の UI の機能を持ちますが、ホストの UI には届きません。この状態を正しく表す `ui` の指定はありません（[oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L286-L298)）。
- **`appId`。** パッケージ化されたアプリケーションは `PFN:<packageFamilyName>` を指定します。この値は `sandboxId` の中に入り、形式だけが確認されます（[state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L93)）。v1.3.0 では、サンドボックス ID に含まれるアカウント名の制御文字も拒否するようになりました（[v1.3.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.3.0)）。

`cmd.exe` のラッパーには、知っておくとよい動作が 2 つあります。

- `process.commandLine` は、引用符を足さずに `cmd.exe /c <commandLine>` として実行されます。コマンドが `"` で始まると、`cmd` は通常、最初と最後の引用符を取り除きます。外側にもう 1 組の引用符を付ければ回避でき、将来のメジャーリリースでは自動で付ける予定です（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L415-L426)）。
- 既存の IsolationSession の中で MXC の `cmd.exe` ラッパーを強制終了したり、タイムアウトになったりすると、要求したコマンドとその子プロセスが動き続けることがあります（[v1.3.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.3.0)）。

1 回の実行での拒否は `backend_error` になり、理由はメッセージに入ります。ライフサイクルでは `policy_validation` になり、フェーズのスキーマにないフィールドは `malformed_request` になります（[oneshot.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L280-L284)）。`0x80070005` のようなアクティブ化の失敗は `backend_unavailable` に、存在しないアカウントは `stale_id` になります（[state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L452-L457)）。

呼び出し元が受け取るエラーは、SDK によっても違います。外向きの通信を遮断する provision のリクエストに対して、TypeScript の SDK は `malformed_request` を返し、.NET の SDK は `ArgumentException` を投げます。どちらも、リクエストが MXC に届く前のことです。一方、Rust の SDK はバックエンドの `policy_validation` を返します（[L300-02 の手順 3](../../../workshops/L300-02-isolation-session/README.ja.md#3-出力を読む)）。

## 検証した内容

| 内容 | 環境 | 結果 |
|---|---|---|
| `wxc-exec.exe --probe` の `isolationSessionAvailable` フィールド | Windows 11 Enterprise 26H2、ビルド 26300.10191、x64、wxc-exec v1.3.0 | 2026-12-22 に確認。結果は `true` |
| 1 回の実行のリクエストと、実行の前、途中、後の `quser` | 同上 | 2026-12-22 に確認。結果はこのページのとおり |
| ライフサイクルの provision、start、exec、stop、deprovision と、アカウントの削除 | 同上 | 2026-12-22 に確認。結果はこのページのとおり |
| TypeScript、C#、Rust の SDK からのライフサイクル：1 つのコンテナーでの 7 つのコマンド、停止と 2 回目の開始、deprovision の後の古い ID | 同上。Node.js 24.24.0、.NET SDK 10.0.405、GitHub Actions でビルドした Rust のプログラム | 2026-12-24 に [L300-02](../../../workshops/L300-02-isolation-session/README.ja.md#検証の記録) で確認 |
| start、stop、deprovision の繰り返し | 同上。TypeScript の SDK | 2026-12-24 に確認。3 つとも成功した。文書では、start や stop を繰り返すと `backend_error`、deprovision を繰り返すと `stale_id` になるとされている（[state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L398-L402)） |
| deprovision の後に `C:\Users` に残るもの | 同上 | 2026-12-21 から 2026-12-24 にかけて確認。開始したコンテナーは、どれも隠しフォルダー `<computername>_<agent>_$` を残した。provision だけのコンテナーは何も残さなかった |
| 新しい実装（`--use-new-isosession`） | — | 実行していない。`isosession-new` feature を含むビルドが必要 |
| スケジュールされたタスク、Session 0、PSSession での失敗 | — | 実行していない。文書の記述による |

## まとめ

| 項目 | 押さえること |
|---|---|
| 正体 | サンドボックスごとに、OS が割り当てる新しい Windows アカウントと、OS が管理する専用のセッション |
| 使える条件 | ビルド、Windows での機能の有効化、対話型のサインイン、バックエンドを含むビルド。プローブが見るのはビルドではなく `LocalAgentUser` の機能レベル |
| 失敗のコード | `ActivateInstance` での `0x80070005`（対話型のアクセスがない）、`StartSessionAsync` での `0x80040233`（Session 0） |
| ライフサイクル | provision でアカウントを作り、start と stop でセッションを操作し、deprovision でアカウントを削除する。ID は呼び出し元が管理する。開始したコンテナーは、どれも `C:\Users` に隠しフォルダーを残す |
| 実装 | 既定は従来の実装。新しい実装には `isosession-new` と `--experimental --use-new-isosession` が必要 |
| ポリシー | ネットワークはすべて allow が必須。filesystem と UI は拒否。`env` は `inheritDefaultEnv: true` のときだけ |

## 次のステップ

- [アーキテクチャ 04：ProcessContainer](04-processcontainer.md)：呼び出し元のアカウントで動く、Windows の既定のバックエンド
- [アーキテクチャ 06：WSLc](06-wslc.md)：Windows 上の Linux コンテナー。ライフサイクルを持つもう 1 つのバックエンド
- [03 封じ込め方式の選び方](../03-choosing-containment.md#バックエンドの一覧)：バックエンドを比べる
