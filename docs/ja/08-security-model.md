# セキュリティモデル

[English](../en/08-security-model.md) | 日本語

> **レベル：** L200–L400 · **読む時間：** 約 20 分 · **対象：** MXC v1.3.0（2026-12-19 リリース）。このページは、上流のドキュメント、Microsoft Learn、本ガイドのラボがセキュリティについて述べていることをまとめたものです。このページのための実行はしていません。実行で分かったことを書いた箇所は、その実行をしたページにリンクしており、日付と PC はリンク先に書いてあります。

MXC は、ワークロードにできることを制限します。このページでは、MXC が誰を信頼するか、ワークロードとコンピューターを何が隔てるか、MXC が守らないものは何か、アプリにほかにどんな防御が要るかを説明します。ホストアプリ、ワークロード、ポリシー、バックエンドという言葉になじみがなければ、先に [02 基本概念](02-core-concepts.md)を読んでください。

MXC 自体の脆弱性を見つけたと思ったら、Issue は作らないでください。上流のリポジトリには「公開の GitHub Issue でセキュリティの脆弱性を報告しないでください」とあり、報告のしかたは [https://aka.ms/SECURITY.md](https://aka.ms/SECURITY.md) で確かめるよう案内しています（[SECURITY.md](https://github.com/microsoft/mxc/blob/v1.3.0/SECURITY.md?plain=1#L10-L14)）。

## 脅威モデル

本ガイドでは、どのワークロードも信頼できないものとして扱います。コマンドは、プロンプトインジェクションに従ったモデルから来るかもしれません。侵害されたパッケージやツール、あるいは単なるミスから来ることもあります。封じ込めにできることとできないことを、Learn は次のように書いています。「封じ込めはワークロードにできることを制限するが、生成された指示、出力、許可された操作を信頼できるものにするわけではない。ポリシーの判断は信頼できるホストのコードに置き、アプリが結果に基づいて動く前に、結果を検証する」（[Learn：MXC を使う理由](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/#why-use-mxc)）。

### 誰を信頼するか

| 当事者 | 信頼 | 役割 |
|---|---|---|
| ホストアプリ | する | ポリシーを選び、MXC でワークロードを起動し、結果をどう扱うかを決める |
| 人 | する | ワークロードがポリシーを超えるものを求めたとき、どうするかを決める |
| OS とバックエンド | する | ポリシーを強制する |
| モデル | しない | コマンドや許可を提案する。決めはしない |
| ワークロード | しない | ポリシーが許可したものだけを使って動く |
| ワークロードが返すもの | しない | 出力、ファイル、メッセージは確かめるべきデータで、従うべき指示ではない |

Learn は、エージェントについての原則を 1 文で示しています。「コーディングエージェントは、モデルやリソースの許可を提案できる。しかし、信頼できるロジックか人の承認なしに、自分の権限を選んだり広げたりしてはならない」（[Learn：アーキテクチャの層](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture#architecture-layers)）。ここから次の 3 つのルールが導かれます。[L400-01](../../workshops/L400-01-agent-tool-sandbox/README.ja.md#目的) のホストは、3 つとも守っています。

- **ポリシーはホストが選ぶ。** モデルはコマンドを求め、ホストは自分のポリシーでそれを実行します。
- **既定で拒否する。** 「既定で拒否する権限から始め、特定のタスクに必要なリソースだけを加える」とされています（[Learn：MXC のポリシー](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy)）。ただし、セクションを省いても、すべてが拒否されるとは限りません。それでもバックエンドが用意するものは [02 基本概念](02-core-concepts.md#既定で拒否とバックエンドが用意するもの)で説明しています。そのほかの思わぬ動作は、[見た目どおりに働かないリクエスト](#見た目どおりに働かないリクエスト)にまとめました。
- **ワークロードの言い分ではなく、起きたことに基づいて動く。** MXC の状態を伝える行は、ワークロード自身の出力と同じ stderr に出ます。そのため、ワークロードはそれに似た行を出力できます。「stderr のエンベロープは診断として扱い、認証された結果としては扱わない。終了コードと、保持した `ScriptResponse` が正式な結果である」とされています（[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L896-L899)）。

### ワークロードが試みそうなこと

| ワークロードが試みること | 制限するもの | 詳しくは |
|---|---|---|
| ファイルの中の秘密を読む | ファイルのポリシー。タスクに必要なフォルダーだけを許可し、その中の秘密は拒否する | [L200-01](../../workshops/L200-01-filesystem-policy/README.ja.md)、[09 ポリシーのレシピ集](09-policy-cookbook.md#書き込めるプロジェクトの中の秘密を守る) |
| 環境変数の中の秘密を読む | `process.env`。Windows では、既定の環境変数に、自分のユーザーに保存した変数が入る | [L400-03](../../workshops/L400-03-credential-proxy/README.ja.md#4-出力を読む) |
| データを外へ送る | ネットワークのポリシーと、ホストが管理するプロキシ。直接の通信は拒否する | [L200-02](../../workshops/L200-02-network-policy/README.ja.md)、[09 ポリシーのレシピ集](09-policy-cookbook.md#すべての通信を自分のプロキシに通す) |
| タスクと関係のないファイルを変える | 読み取り専用のパスと拒否するパス。書き込みは出力フォルダーにだけ許可する | [L100-03](../../workshops/L100-03-sdk-quickstart/README.ja.md) |
| PC やネットワークのサービスにつながる | 内向き、ホストのループバック、プライベートネットワークの設定 | [L200-02](../../workshops/L200-02-network-policy/README.ja.md) |
| デスクトップを使う（ウィンドウ、クリップボード、合成した入力） | UI のポリシー（強制できるバックエンドで） | [L200-03](../../workshops/L200-03-ui-policy/README.ja.md) |
| いつまでも動き続ける、マシンを使い切る | `process.timeout` | [時間とリソース](#時間とリソース) |
| コンテナーの外へ抜け出す | バックエンドの境界と、更新 | [ワークロードとコンピューターを隔てるもの](#ワークロードとコンピューターを隔てるもの) |

## ワークロードとコンピューターを隔てるもの

ポリシーは、ワークロードが何を使えるかを決めます。それを強制するのはバックエンドです。ワークロードがそれ以上のものを得るには、バックエンドの境界を破らなければなりません。その境界をどこに引くかは、バックエンドによって違います（[03 封じ込め方式の選び方](03-choosing-containment.md#各バックエンドが動く場所)）。

| バックエンド | ワークロードを隔てるもの | ワークロードが呼ぶカーネル |
|---|---|---|
| ProcessContainer | BaseContainer のプロセス環境 | ホストの Windows のカーネル |
| IsolationSession | 専用のセッションで動く、別の Windows ユーザー | ホストの Windows のカーネル |
| Bubblewrap | Linux のユーザー名前空間 | ホストの Linux のカーネル |
| LXC | LXC のコンテナー | ホストの Linux のカーネル |
| Seatbelt | macOS のカーネルのサンドボックス | ホストの macOS のカーネル |
| WSLc | WSL の仮想マシンの中の Linux のコンテナー | その VM の Linux のカーネル |
| Windows Sandbox\* | 使い捨ての Windows の VM。「ワークロードのコードは、別の Windows インスタンスで動く」（[Windows Sandbox のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L175)） | その Windows インスタンスのカーネル |
| MicroVM (NVX)\* | Windows x64 のホストで動く Linux のゲスト（[NVX のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L5-L6)） | ゲストの Linux のカーネル |
| Hyperlight\* | ユニカーネルを起動するマイクロ VM（[Hyperlight のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L5-L8)） | そのユニカーネル |

\* 実験的なバックエンドです。開発用の契約 `1.1.0-alpha` と、明示的な許可が必要です（[アーキテクチャ 09](architecture/09-experimental-backends.md)）。

最初の 5 つのバックエンドでは、ワークロードのシステムコールは、ホストのほかのプログラムと同じカーネルに届きます。そのため、そのカーネルのバグが抜け道になりえます。IsolationSession の設計文書は、Windows のカーネルのうちウィンドウとグラフィックスを扱う Win32k について、こう書いています。「Win32k のカーネルの脆弱性を突く攻撃は、ジョブから抜け出すのとまったく同じようにセッションから抜け出す。セッションの分離は、それに対して何もしない」（[state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L266-L269)）。この攻撃面を小さくする設定が 2 つあります。ProcessContainer では、既定で有効な `ui.disable` が「Win32k のシステムコールを無効にする緩和策に対応する」とされています（[スキーマ](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L679)）。Bubblewrap では、seccomp のフィルターが一部のシステムコールを止め、ワークロードは Linux のケーパビリティを持ちません（[アーキテクチャ 07](architecture/07-linux-backends.md#seccomp-とケーパビリティ)）。VM を使うバックエンドは、ワークロードとホストのカーネルの間に、もう 1 つカーネルを置きます。そのうち安定版の契約 `1.0.0` にあるのは、WSLc だけです。

### バックエンドが要求に応えられないとき

ポリシーが扱うのは、ファイル、ネットワーク、UI、プロセス（コマンド、作業フォルダー、環境変数、タイムアウト）です。各バックエンドが強制できることは違います（[03 封じ込め方式の選び方](03-choosing-containment.md#各バックエンドが強制できること)、[アーキテクチャ 03](architecture/03-policy-model.md)）。バックエンドが強制できないことをリクエストが求めると、MXC はたいてい、ワークロードを起動する前にそのリクエストを拒否します。たとえば ProcessContainer は、より弱い方法に切り替えません。v1.1.0 以降、AppContainer、ファイルの仲介、ホストのアクセス許可の変更へのフォールバックはありません（[アーキテクチャ 04](architecture/04-processcontainer.md#フォールバックはない)）。それでも受け付けられ、見た目どおりに働かないリクエストもあります。[見た目どおりに働かないリクエスト](#見た目どおりに働かないリクエスト)にまとめました。

## MXC が守らないもの

### 許可したもの

許可したものは、ワークロードが自由に使えます。読めるファイルなら、ワークロードはそれを読んで出力し、ネットワークのポリシーが許す接続先へ送れます。[L400-01](../../workshops/L400-01-agent-tool-sandbox/README.ja.md#6-層を-1-つずつ弱める) でファイルのポリシーを弱めると、エージェントは秘密を読みました。送信はネットワークのポリシーが止めましたが、秘密はそれでもモデルに届きました。ツールの結果は、すべてモデルに渡るからです。秘密をモデルから守れるのは、ファイルのポリシーだけです。

書き込みは、実行が終わっても残ります。「サンドボックスを片付けても、許可したホストのディレクトリへの書き込みや、許可したネットワークサービスを通じて行った操作は、一般には元に戻らない」とされています（[Learn：ホストの責任](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/architecture#host-responsibilities)）。書き込みは、中身を確かめるフォルダーか、捨ててもよいフォルダーにだけ許可してください。

### 環境変数

環境変数も、ワークロードに渡すものの 1 つです。

- Windows では、`env` のないリクエストは「クリーンな既定のユーザープロファイルのブロック（`wxc-exec` のプロセス自身の変数は決して使わない）」を受け取ります（[base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L98-L111)）。`setx` などで自分のユーザーに保存した変数はワークロードに届き、ホストのプログラムが設定しただけの変数は届きません（[L400-03](../../workshops/L400-03-credential-proxy/README.ja.md#4-出力を読む)）。
- Linux では、Bubblewrap がワークロードを `--clearenv` で起動します。「ホストの環境変数は決して引き継がれない」とされています（[Bubblewrap のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L427-L430)）。

Learn の助言は、どちらにも当てはまります。「秘密は、プロセスの環境変数からも、読めるファイルのパスからも外しておく」、そして「環境変数を省けば空になるとは考えない。バックエンドの既定値と、SDK の引き継ぎのオプションは異なる」とあります（[Learn：実行の範囲を限る](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy#bound-execution)）。

### ワークロードが持つ資格情報

ワークロードがトークンを持ってしまうと、許可するサイトの一覧ではトークンを守れません。ワークロードは一覧のどのサイトにもトークンを送れますし、ヘッダーしか見ないプロキシには、漏えいとリクエストの区別がつきません。[L400-03](../../workshops/L400-03-credential-proxy/README.ja.md) では、トークンはホストに置き、ワークロードにはプレースホルダーを渡して、プロキシがそれをトークンに差し替えます。それでもプレースホルダーは、API に対しては、プロキシが動いている間、トークンと同じ力を持ちます。トークンには、タスクに必要な権限だけを与えてください（[L400-03](../../workshops/L400-03-credential-proxy/README.ja.md#4-出力を読む)）。

### 見た目より広いネットワークのアクセス

- **ルールは名前ではなく数値。** ホスト名でフィルターするバックエンドはありません。ホスト名で許可したいときは、ホストが管理するプロキシを動かします（[03 封じ込め方式の選び方](03-choosing-containment.md#見落としやすい点)）。
- **直接の通信を拒否しない限り、プロキシはワークロードの協力に頼るだけ。** MXC はワークロードにプロキシのアドレスを渡しますが、クライアントはそれを無視できます。Learn には「協調的なプロキシの設定だけでは、その制限は成り立たない」とあります（[Learn：独自のネットワークプロキシを使う](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy#use-a-custom-network-proxy)）。ProcessContainer については「封じ込めの境界は、インターネットに直接つながる能力がないことである」とされています（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L29-L33)）。WSLc でブリッジのネットワークを使うときは「何も強制されない」とされ、「プロキシを強制するには、外向きの通信を拒否し、組み込みのプロキシがそこへ中継するようにする」とあります（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L697-L700)）。
- **Windows では、プライベートネットワークのアクセスは双方向。** ProcessContainer がプライベートアドレスにつながるには `ingress.default: "allow"` が必要です。同じ設定で、プライベートネットワークのクライアントもワークロードに接続できるようになります（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L37-L48)）。
- **ID のないプロキシでは、Windows の確認が弱まる。** パッケージや AppContainer の ID を持たないプロキシには、`hostLoopback: "allow"` が必要です。上流はこの構成を「最も強制力の弱い展開の選択肢」と呼び、「主に開発とデバッグのためのもの」としています。「そのエンドポイントをどのホストのプロセスが持っているかを、Windows は確かめられない」からです（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L177-L182)）。本ガイドのラボのプロキシは、この種類です。本番で使うプロキシには ID を持たせ、`allowedProxyPeer` で指定します（[L200-02](../../workshops/L200-02-network-policy/README.ja.md#パート-6-自作の許可リスト式プロキシ)）。
- **macOS では、ホストのループバックがすべてのポートを開く。** Seatbelt の `hostLoopback: "allow"` は「外向きの通信を、このホストのすべてのポートに広げる」とされ、内向きの許可は「相手やアドレスで範囲を絞れない」とされています（[Seatbelt のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L321-L331)）。
- **WSLc で対応付けたポートは共有される。** `windowsPort` に対応付けたコンテナーのポートには、Windows の `127.0.0.1` で接続できます。ブリッジのサンドボックスも、`hostLoopback: "allow"` を指定したプロキシ経由のサンドボックスも、セッションを問わず接続できます（[WSLc の状態を保持するガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wslc-state-aware.md?plain=1#L165-L173)）。

### 自分のアカウント

MXC が閉じ込めるのは、MXC が起動したワークロードです。自分のアカウントで動くほかのプログラムは閉じ込めません。ホストアプリ、プロキシ、リクエストのファイル、許可するサイトの一覧は、自分のアカウントで動くか、自分のアカウントのファイルとして置かれています。Windows Sandbox のガイドは、このバックエンドについてこう書いています。「同じユーザーのプロセスは、バックエンドの信頼境界の内側にとどまる」（[Windows Sandbox のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L188)）。リクエストのファイル、プロキシの許可するサイトの一覧、ホストアプリの設定など、次のポリシーを決めるものには、ワークロードが書き込めないようにしてください。書き込めると、ワークロードは自分の権限を広げられます。これは、上で見たエージェントの原則が禁じていることです。

### 結果と記録

- **出力は指示を運びうる。** [L400-02](../../workshops/L400-02-mcp-server-sandbox/README.ja.md#5-mxc-なしで) では、メモの中にモデルへの指示が隠れており、MXC なしでは、MCP サーバーはその指示の 3 つすべてを実行しました。ワークロードやサーバーが送ってくるものは、名前も含めて、すべて信頼しないでください（[L400-02](../../workshops/L400-02-mcp-server-sandbox/README.ja.md#学んだこと)）。
- **ログとトレースは機密情報。** MXC は診断の出力で環境変数の値を伏せますが、「それでもストリームは機密として扱う。パス、ケーパビリティ、ポリシーの形が分かるからだ」としています（[diagnostics.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/guides/diagnostics.md?plain=1#L325-L329)、[アーキテクチャ 12](architecture/12-diagnostics-and-telemetry.md#--log-file)）。保持した Learning Mode のトレースは「機密のリソースのパスや識別子を含むことがある」とされています（[Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L605-L606)、[アーキテクチャ 11](architecture/11-learning-mode-internals.md#etl-とその削除)）。

### 時間とリソース

ポリシーが制限するのは時間で、リソースではありません。

- `process.timeout` は、指定したミリ秒が経つと実行を終わらせます。`0` はタイムアウトなしです（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L54)）。
- WSLc のリクエストでは、`cpuCount` と `memoryMb` を指定できます（[ポリシー 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L139)）。*（ソースから）* この 2 つは、コンテナーを動かす WSL のユーティリティ VM の大きさを決めます（[container_steps.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/container_steps.rs#L72-L83)）。`memoryMb` は「必要に応じてホストが確保する上限」です（[container_steps.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/wslc/common/container_steps.rs#L121-L124)）。ライフサイクルのセッションでは、すべてのサンドボックスがその VM を共有するため、値はサンドボックスごとではなくセッション全体の大きさです（[wsl-container-getting-started.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L474-L475)）。

*（ソースから）* 本ガイドは、v1.3.0 のソースで、CPU、メモリ、プロセス数を制限するほかの仕組みを探しましたが、見つかりませんでした。ProcessContainer のジョブオブジェクトに設定する制限は、kill-on-close（ジョブを閉じるとプロセスを終わらせる）だけです（[job_object.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/job_object.rs#L240-L241)）。`setrlimit` の呼び出しは 1 か所だけで、WSLc のゲートウェイ自身が開けるファイル数の上限を引き上げるものです（[main.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wslc_gateway/src/main.rs#L166-L177)）。タイムアウトまでは、ワークロードはホストが与えるだけの CPU とメモリを使え、書き込めるフォルダーをいっぱいにすることもできます。Learn には「決まった時間内に終わるべきエージェントの操作、ツールの呼び出し、スクリプトには、すべてタイムアウトを設定する」とあります（[Learn：実行の範囲を限る](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy#bound-execution)）。

## 見た目どおりに働かないリクエスト

次のリクエストはエラーにならずに実行されますが、読み手が期待するほどのことはしません。

| リクエスト | 実際の動作 | 出典 |
|---|---|---|
| Bubblewrap、LXC、Hyperlight での `ui` セクション | 何もしない。これらのバックエンドは UI を制限しない。2026-12-21 には、Bubblewrap と Hyperlight が、このセクションのあるリクエストを、ないときと同じように実行した | [03 封じ込め方式の選び方](03-choosing-containment.md#各バックエンドが強制できること) |
| IsolationSession で `ui` セクションを省く | 「`ui` を省いたリクエストは受け付けられ、何も制限しない」 | [state-aware-rust.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L271) |
| 直接の通信を拒否しないプロキシ | プロキシの変数を無視するクライアントは、直接つながる | [03 封じ込め方式の選び方](03-choosing-containment.md#見落としやすい点) |
| Seatbelt での `hostLoopback: "allow"` | プロキシのポートだけでなく、ホストのすべてのポートを開く | [Seatbelt のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L321-L325) |
| Bubblewrap での相対パスのポリシー | 拒否されず、実行ツールを動かしたフォルダーを基準に解決される | [10 トラブルシューティング](10-troubleshooting.md#mxc-がリクエストを拒否したとき) |
| ProcessContainer で、存在しないか、相対か、変数を含む `cwd` | 失敗せず、コマンドは `C:\WINDOWS\System32` で始まる（2026-12-22） | [アーキテクチャ 03](architecture/03-policy-model.md#封じ込めに影響するプロセスの設定) |
| ポリシーが許可していない `cwd` | 何も許可しない。「作業ディレクトリを設定しても、そのディレクトリへのアクセスは許可されない」 | [Learn：ファイルアクセスの範囲を決める](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy#scope-file-access) |
| Windows Sandbox での `deniedPaths` | 「プロビジョニングの時点でのベストエフォートの拒否としてだけ扱い（`.wsb` で対応付けた共有は Deny ACE を表せない）、堅牢なセキュリティ境界としては扱わない」 | [container-lifecycle.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/container-lifecycle.md?plain=1#L1756-L1758) |
| `allow` モードの Learning Mode（`wxc-exec --audit` を含む） | 実行の間ずっと既定で拒否を無効にし、セキュリティ警告を出す。「allow-and-record の Learning Mode を、エージェントが呼べる本番用のツールとして公開しない」 | [Learn：Learning Mode](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/learning-mode#allow-and-record-evaluate-existing-workloads-before-you-create-a-policy)、[アーキテクチャ 11](architecture/11-learning-mode-internals.md#2-つのケーパビリティと-2-つのモード) |

## 多層防御

1 つの層だけでは足りません。Microsoft のブログ（2026-11-17）は、MXC を「多層防御のアーキテクチャの重要な層として扱うべきだ」としています（[Enterprise Deployment of Governed Agents on Windows](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)）。その理由はラボで確かめられます。ラボでは層を 1 つずつ弱め、ほかのどの層が持ちこたえるかを示します。

<!-- figure:F08 -->
![図 F08：1 つの層では足りない。1 つが弱まっても、ほかの層が持ちこたえる](../../assets/figures/ja/defense-in-depth.svg)

<details>
<summary>図 F08 の説明</summary>

1 つの層では足りず、1 つが弱まってもほかの層が持ちこたえることを、上から下へ積んだ 5 つの層で示した図。本ガイドの文書 08 の表「多層防御」の 10 行を、この図で 5 つの層にまとめ、組織の上限から、リクエストごとの確認までの順に並べた。各層は、左に層の名前、中央にその層が加えるもの、右にその層を示すラボと文書がある。1 つ目の層は組織（管理者）で、ユーザーが広げられない上限を加える。ここには、Copilot の managed settings と、アクセスの上限となる Intune の MXC のポリシー（プライベートプレビュー）が入る。示しているのは L400-05 と 07 企業での管理。2 つ目はホストアプリ（信頼される側）で、既定で拒否するポリシーを加える。ポリシーは記録した実行をもとに作り、失敗すべきことのテストで確かめる。示しているのは L400-01、09、L300-01、03、L300-05。3 つ目はサンドボックス（MXC とバックエンド）で、ツールサーバーも中で動かす。隠れた指示に従う MCP サーバーも、許可されたことしかできない。示しているのは L400-02。4 つ目は出口（ネットワークと資格情報）で、ホストのプロキシだけが外への道になる。ホスト名での許可、ログ、リクエストごとの判断が加わり、ワークロードはプレースホルダーだけを持つ。示しているのは L200-02、09、L400-03。5 つ目は人と確認（リクエストごと）で、アクセスを広げる求めは人へ回り、結果はホストが確かめる。求めはモデルには回らず、ホストは出力を信頼しない。示しているのは L400-01 と L400-02。下の帯は表の最後の行で、更新も層の 1 つであり、修正は MXC の新しいリリースで届くこと。

</details>
<!-- /figure:F08 -->

| 層 | 加わるもの | 示しているページ |
|---|---|---|
| ホストが選び、既定で拒否するポリシー | ワークロードは、タスクに必要なものだけを得る | [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.ja.md#目的)、[09 ポリシーのレシピ集](09-policy-cookbook.md) |
| 記録した実行 | ワークロードが試みたことを Learning Mode が示すので、許可を減らせる | [L300-01](../../workshops/L300-01-learning-mode/README.ja.md) |
| ネガティブテスト | MXC がリクエストを受け付けたことだけでなく、制限がホストごとに効いていることを示す | [03 封じ込め方式の選び方](03-choosing-containment.md#実行時に確かめ両方の側をテストする)、[L300-05](../../workshops/L300-05-policy-tests/README.ja.md) |
| 人の承認 | より広いアクセスの求めは、モデルではなく人に回る | [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.ja.md#5-人が承認する) |
| 唯一の出口としての、ホストが管理するプロキシ | ホスト名での許可、ログ、リクエストごとの判断 | [L200-02](../../workshops/L200-02-network-policy/README.ja.md#パート-6-自作の許可リスト式プロキシ)、[09 ポリシーのレシピ集](09-policy-cookbook.md#すべての通信を自分のプロキシに通す) |
| ホストに置く資格情報 | ワークロードが持つのは、プロキシを通したときだけ働くプレースホルダー | [L400-03](../../workshops/L400-03-credential-proxy/README.ja.md) |
| サンドボックスの中のツールサーバー | 隠れた指示に従う MCP サーバーも、ポリシーが許可したことしかできない | [L400-02](../../workshops/L400-02-mcp-server-sandbox/README.ja.md) |
| 起きたことの確認 | ホストはファイルと結果を確かめ、出力を信頼しない | [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.ja.md#7-ホストの確かめ方)、[L400-02](../../workshops/L400-02-mcp-server-sandbox/README.ja.md#6-ホストの確かめ方) |
| managed settings | ユーザーが広げられない上限を、管理者が決める | [L400-05](../../workshops/L400-05-copilot-managed-settings/README.ja.md)、[07 企業での管理](07-enterprise-governance.md) |
| 更新 | 修正は新しいリリースで届く | [MXC のリリース](https://github.com/microsoft/mxc/releases) |

同じブログは、ルールを 2 つ加えています。1 つは記録した実行についてで、「集めたデータは、自動的な承認ではなく、ポリシーの根拠として扱う」というものです。もう 1 つは Intune についてで、「Intune の MXC のポリシーを、企業としてのアクセスの上限として扱う」というものです（[Enterprise Deployment of Governed Agents on Windows](https://blogs.windows.com/windowsdeveloper/2026/11/17/enterprise-deployment-of-governed-agents-on-windows/)）。Learn には「Intune による MXC のポリシーの構成はプライベートプレビューで、対応はエージェントとシナリオによって異なる」とあります（[Learn：MXC を使い始める](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/#get-started-with-mxc)）。GitHub Copilot では、managed settings の `sandbox` は「異なる配布方法の間で、最も制限の強い方向に合成される」とされています（[GitHub Docs：配布方法の優先順位](https://docs.github.com/en/copilot/how-tos/administer-copilot/manage-for-enterprise/use-managed-settings/deploy-managed-settings#precedence-of-deployment-methods)）。リリースごとの変更は、[13 リリースと移行](13-releases-and-migration.md#リリースごとの変更)にまとめています。

## 検証した内容

| 項目 | 値 |
|---|---|
| 日付 | 2026-12-26 |
| 上流 | 上流のリポジトリからの引用は、すべて v1.3.0 のタグと照らし合わせた |
| Web ページ | Microsoft Learn（概要、Architecture、Policy、Learning Mode のページ）、GitHub Docs、Windows Developer Blog からの引用は、2026-12-26 に公開中のページと照らし合わせた |
| ソースから | リソースの制限の検索。v1.3.0 の `src` の下のすべてのファイルで、Windows のジョブオブジェクトの制限、`setrlimit`、`ulimit`、cgroup の設定を探した |
| 実行 | このページのための実行はない。このページが取り上げた実行は、その実行をしたページにリンクしており、日付と PC はリンク先にある |
| 確かめていないこと | 境界への攻撃（本ガイドは、どのコンテナーからも抜け出そうとしていない）。macOS。ラボの範囲を超えた、実験的なバックエンドの動作 |

## まとめ

- MXC が信頼するのは、ホストアプリ、人、OS です。モデル、ワークロード、ワークロードが返すものは信頼しません。
- ProcessContainer、IsolationSession、Bubblewrap、LXC、Seatbelt では、ワークロードはホストのカーネルを呼びます。VM を使うバックエンドはカーネルを 1 つ加え、そのうち安定版の契約にあるのは WSLc だけです。
- ポリシーが制限するのは、ワークロードが何を使えるかで、それで何をするかではありません。許可したファイル、書き込み、資格情報、許可した接続先は、ワークロードが自由に使えます。
- プロキシが唯一の出口になるのは、直接の通信を拒否したときだけです。
- 制限されるのは時間だけで、WSLc ではこれに CPU とメモリが加わります。どの実行にもタイムアウトを設定してください。
- 層を重ねてください。既定で拒否し、記録し、テストし、人に尋ね、プロキシを使い、資格情報をホストに置き、結果を確かめます。

## 次のステップ

- [09 ポリシーのレシピ集](09-policy-cookbook.md)：よくある作業のためのポリシー。どれも Windows と Linux で実行した
- ラボ [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.ja.md)：エージェントのツールを MXC で実行し、層を 1 つずつ弱める
- ラボ [L400-03](../../workshops/L400-03-credential-proxy/README.ja.md)：資格情報をサンドボックスの外に置く
- [07 企業での管理](07-enterprise-governance.md)：managed settings、Intune、そのほかの企業向けの管理
