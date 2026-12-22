# MXC とほかの分離技術の比較

[English](../en/04-comparison.md) | 日本語

> **レベル：** L100–L200 · **読む時間：** 約 15 分 · **対象：** MXC v1.3.0（2026-12-19 リリース）。ほかの技術は、2026-12-21 にそれぞれの文書で確かめました。

MXC を初めて知った人からは、Docker や仮想マシン、Windows Sandbox とどう違うのかとよく聞かれます。このページでは、関連する問題を解決する技術と MXC を比べ、両者が交わるところを示します。MXC のバックエンドとして使われている技術もあれば、MXC と組み合わせて使える技術もあります。

MXC の文書は、MXC をこれらの技術と比べていません。このページの比較は、それぞれのプロジェクトの文書をもとに、このガイドがまとめたものです。順位付けではありません。技術ごとに答える問いが違うので、「どれがより安全か」という問いに 1 つの答えはありません。

## ひとことで言うと

MXC は、新しい種類のコンテナーや仮想マシンではありません。GitHub Docs は MXC を「各 OS で使える分離の仕組みに、共通のインターフェイスを提供するクロスプラットフォームの技術」と説明しています（[GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes)）。ホストアプリが封じ込めのルールとコマンドを指定し、MXC はリクエストを検証して、バックエンドを選び、ワークロードを起動します（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L39-L46)）。

この後の技術と比べるとき、特に大事な違いは 3 つです。

1. **何を封じ込めるか。** MXC が封じ込めるのは、ホストアプリが起動するコマンド、ツール、スクリプトなどのワークロードです。Docker と Dev Containers は環境をパッケージにして動かし、仮想マシンは OS 全体を動かします。
2. **既定で何が許されるか。** MXC のポリシーは既定で拒否から始まり、タスクに必要なものをホストが許可します（[MXC のポリシーを作成して検証する](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy)）。一方、Docker のコンテナーは、既定でネットワークが有効で、外向きの接続もできます（[Docker のネットワークの概要](https://docs.docker.com/engine/network/)）。Windows Sandbox も、既定でネットワーク接続が有効です（[Windows Sandbox](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/)）。
3. **どう使うか。** アプリは、Rust、.NET、Node の SDK から MXC を呼び出します。`wxc-exec.exe` などの実行ツールは、テストのときや SDK を組み込めないときに、JSON のリクエストを受け付けます（[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L61-L79)）。そのため、アプリはワークロードごとにポリシーを選べます。

また、MXC の境界は 1 種類ではありません。ワークロードがどこで動くかは、バックエンドによって違います。ホストの上の制限されたプロセス（ProcessContainer、Bubblewrap、Seatbelt）、新しくプロビジョニングされたユーザーアカウントとその専用のセッション（IsolationSession）、Linux のコンテナー（WSLc、LXC）、実験的なバックエンドでは仮想マシンです（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L716-L726)）。MXC と VM のどちらが合うかは、どの MXC のバックエンドを指すかで変わります。選び方は[封じ込め方式の選び方](03-choosing-containment.md)で説明しています。

<!-- figure:F04 -->
![図 F04：MXC はコンテナーや VM の代わりではなく、ワークロードごとにポリシーを適用する](../../assets/figures/ja/isolation-comparison.svg)

<details>
<summary>図 F04 の説明</summary>

MXC はコンテナーや VM の代わりではなく、ワークロードごとにポリシーを適用することを示す、本ガイドによる比較（解釈）の表で、優劣ではない。Docker のコンテナー（イメージから動かす）、単体の Windows Sandbox（使い捨ての Windows の VM）、process インテントの MXC（各 OS のプロセスのバックエンド。Windows は ProcessContainer、Linux は Bubblewrap、macOS は Seatbelt）の 3 つを列に並べ、5 つの行で比べた。何が動くかは、Docker がイメージにまとめたアプリ、Windows Sandbox が Windows のデスクトップ全体、MXC がホストのアプリが起動するコマンドやツール。見えるファイルは、Docker がイメージのファイルと追加したマウント、Windows Sandbox がまっさらな Windows と共有したフォルダー、MXC が、許可したホスト側のパスと、バックエンドが既定で許可するファイル。既定のネットワークは、Docker が有効で外向きの接続もでき、Windows Sandbox が有効で .wsb ファイルで無効にでき、MXC はポリシーで許可しない限り拒否。規則を決める人は、Docker が動かす人（イメージ、オプション、マウントで）、Windows Sandbox が利用者（.wsb の構成ファイルで）、MXC がホストのアプリ（ワークロードごとに）。MXC との関係は、Docker は使わず、WSLc と LXC は Docker なしで動く。Windows Sandbox は、実験的なバックエンド windows\_sandbox が使う。MXC の列には、バックエンドごとの違いは図 F03 という参照を置いた。

</details>
<!-- /figure:F04 -->

## 一覧

| 技術 | 何か | 境界のある場所 | 既定のネットワーク | MXC との関係 |
|---|---|---|---|---|
| MXC | ホストアプリが呼び出して、ワークロードを封じ込めるポリシーの層 | バックエンドによる。制限されたプロセス、別のユーザーセッション、Linux のコンテナー、実験的には VM | ポリシーで許可しない限り拒否 | — |
| Docker のコンテナー | イメージにパッケージしたアプリを、隔離して動かす | 隔離されたプロセス。コンテナーは、動いているマシンのカーネルを共有する | 有効。外向きの接続もできる | 使わない。MXC の WSLc と LXC のバックエンドは、Docker なしで Linux のコンテナーを動かす |
| Dev Containers | コンテナーの中に開発環境を作るための仕様とツール | コンテナーのランタイムの境界。多くは Docker | コンテナーのランタイムの設定による | 使わない。VS Code は、Copilot のエージェントのサンドボックスを Docker の開発コンテナーの中で動かせる。そのときの Docker のオプションは、コンテナーの分離を緩める |
| Windows Sandbox | 軽量の VM で動く、使い捨ての Windows のデスクトップ | ハイパーバイザー。サンドボックスは自分のカーネルで動く | 有効。`.wsb` 構成ファイルで無効にできる | 実験的な `windows_sandbox` バックエンドが、ワークロードをその中で動かす |
| Hyper-V の仮想マシン | 自分の OS を持つ、完全な仮想マシン | ハイパーバイザー | VM の構成による | 直接は使わない。実験的な `microvm` バックエンドは、Windows Hypervisor Platform を使う |
| AppContainer | ケーパビリティとアクセス制御にもとづく、アプリのための Windows の分離モデル | プロセス。ファイル、ネットワーク、デバイス、ウィンドウへのアクセスが制限される | アプリのケーパビリティが許可するものだけ | ProcessContainer はネイティブの PSEC（BaseContainer）を使い、AppContainer のケーパビリティも引き続き扱う。AppContainer へのフォールバックは v1.1.0 で廃止された |
| gVisor | OCI ランタイム（`runsc`）を持つアプリケーションカーネル | ワークロードとホストのカーネルの間にある、サンドボックスごとのユーザー空間のカーネル | コンテナーのランタイムの設定による | 使わない |
| Firecracker | KVM でマイクロ VM を作る仮想マシンモニター | ハードウェアの仮想化と、`jailer` | ホストが API で設定する | 使わない。MXC の実験的なマイクロ VM のバックエンドは、`microvm`（NVX）と `hyperlight` |
| Copilot のクラウドサンドボックス | Copilot のセッション全体を動かす、GitHub がホストする Linux 環境 | 別のマシン。セッションは自分のコンピューターでは動かない | Copilot cloud agent のファイアウォールの設定に従う | MXC ではない。MXC を使うのは、Copilot のローカルサンドボックス |

各行の出典は、この後の節にあります。

## MXC と Docker

Docker Engine は、常駐するデーモン（`dockerd`）、API、`docker` CLI からなる「クライアントとサーバーのアプリケーション」です（[Docker Engine](https://docs.docker.com/engine/)）。Docker のコンテナーは、「コンピューターの上の普通のプロセスで、隔離されて動く」ものです。コンテナーは、イメージから自分のファイルシステムを受け取ります。プロセス、ネットワークインターフェイス、ホスト名もコンテナーごとに分かれて見え、メモリと CPU の上限も設定できます。マシンの上のコンテナーはどれも、「そのマシンのカーネルを共有」します（[What is a container?](https://docs.docker.com/learn/content/what-is-a-container/)）。

次の表で、Docker のコンテナーと、ホストの上のプロセスを封じ込める MXC のバックエンドを比べます。

| | Docker のコンテナー | ProcessContainer、Bubblewrap、Seatbelt の MXC |
|---|---|---|
| ワークロードが見るファイル | イメージから得たファイルシステムと、追加したボリュームとマウント | ポリシーが許可したホスト側のパスと、プロセスが起動できるようにバックエンドが既定で許可するファイル |
| ネットワーク | 既定で有効 | ポリシーで許可しない限り拒否 |
| リソースの設定 | メモリと CPU の上限 | どのバックエンドにも `process.timeout` がある。CPU とメモリの設定は WSLc だけ |
| 実行するもの | Docker デーモン。CLI か API で操作する | ホストアプリ（SDK を使う）、または実行ツール |

MXC の列の出典：[MXC のポリシーを作成して検証する](https://learn.microsoft.com/en-us/windows/apps/develop/mxc/policy)、安定版の契約 1.0.0 の[ポリシーのフィールド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L48-L59)と[バックエンドの設定](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L133-L139)、[README.md](https://github.com/microsoft/mxc/blob/v1.3.0/README.md?plain=1#L61-L79)。バックエンドが既定で許可するファイルは、[ProcessContainer](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L5-L9)、[Bubblewrap](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L248-L254)、[Seatbelt](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/seatbelt/seatbelt-backend.md?plain=1#L165-L182) の各ガイド。

エージェントにとって一番大事なのは、最初の行です。`npm test` を実行するエージェントに必要なのは、リポジトリのコピーではなく、リポジトリそのものです。ProcessContainer、Bubblewrap、Seatbelt では、ワークロードはホストのファイルを直接使います。ポリシーでは、たとえばリポジトリへの読み取りと、出力フォルダー 1 つへの書き込みを許可できます。Docker では、リポジトリをコンテナーにマウントし、そのマウントの設定で、コンテナーが何を変えられるかが決まります。

MXC の WSLc と LXC のバックエンドは、Docker に近いものです。どちらも自分のルートファイルシステムを持つ Linux のコンテナーを動かし、Docker は必要ありません。WSLc は WSLC SDK を使い、「レジストリから取得できる、キャッシュ済みの、またはローカルの tar として渡された」イメージを使います（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L12-L19)）。LXC は LXC のツールを使い、リクエストで指定したディストリビューションとリリースから、ルートファイルシステムを作ります（[LXC の前提条件](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L37-L45)、[LXC のオプション](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/lxc/lxc-backend.md?plain=1#L196-L201)）。

## MXC と Dev Containers

Development Container Specification は、「開発に固有の内容と設定でコンテナーを充実させるための、オープンな仕様」です（[containers.dev](https://containers.dev/)）。VS Code の Dev Containers 拡張機能は、コンテナーを機能のそろった開発環境として使えるようにします。ワークスペースのファイルは、コンテナーにマウント、コピー、またはクローンされます。拡張機能はコンテナーの中で動き、そこでツール、プラットフォーム、ファイルシステムに完全にアクセスできます（[Developing inside a Container](https://code.visualstudio.com/docs/devcontainers/containers)）。

開発コンテナーは、コンテナーのランタイムが分離する範囲で、開発環境をホストから分けます。コンテナーの中では、エージェントが実行するコマンドも、コンテナーの中で何かが制限しない限り、そこにあるほかのプロセスと同じアクセスを持ちます。MXC はもっと細かい単位で働きます。ホストアプリが、コマンドごとにポリシーを選びます。

この 2 つは組み合わせられます。VS Code の文書によると、Copilot のセッションのエージェントのサンドボックスは、Docker を使う Dev Container の中でも動きます。サンドボックスが有効なとき、VS Code は `--security-opt seccomp=unconfined` や `--security-opt apparmor=unconfined` などの Docker のオプションを追加し、「これらの Docker のオプションは、ホストからのコンテナーの分離を緩める」と警告しています。エージェントのコマンドは引き続きサンドボックスの中で動きますが、「コンテナーの中のほかのプロセスが、その保護を自動的に受けるわけではない」とも書かれています。WSL のコンテナーと Apple のコンテナーの中では、ターミナルのサンドボックスに対応していません（[Sandbox Copilot agent sessions](https://code.visualstudio.com/docs/agents/run/agent-sandboxing)）。

## MXC と Windows Sandbox

Windows Sandbox は、「アプリケーションを安全に実行するための、軽量で隔離されたデスクトップ環境」です。使い捨ての VM で、閉じるとソフトウェア、ファイル、状態がすべて削除され、起動するたびにきれいな状態から始まります。Microsoft のハイパーバイザーを使って「Windows Sandbox をホストから隔離する、別のカーネルを動かし」、ネットワークは既定で有効です（[Windows Sandbox](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/)）。ネットワークを無効にして起動するには、`<Networking>Disable</Networking>` を設定した `.wsb` 構成ファイルを使います（[Windows Sandbox の使い方と構成](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-configure-using-wsb-file)）。多くの場合、ソフトウェアを試したり、信頼できないファイルを開いたりするために、人が手で使います。

MXC の `windows_sandbox` バックエンドは、Windows Sandbox を使って、ワークロードに VM のレベルの分離を与えます。実験的なバックエンドで、`--experimental` が必要です（[Windows Sandbox のバックエンド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L5-L18)）。対話的に使う製品とは、次の点で動きが違います（[ポリシーの対応](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L149-L164)、[前提条件と制限](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L190-L209)）。

- 作成して実行の方式では、実行のたびに新しい使い捨ての VM を起動し、そのたびに起動の時間がすべてかかります。
- 共有できるのは既存のディレクトリだけで、読み取り専用か読み書き可能で、同じパスに共有します。
- ゲストのファイアウォールが外部へのネットワークをブロックします。ネットワークの節を含むリクエストは拒否されます。
- 同時に動かせる Windows Sandbox の VM は、ログオンセッションごとに 1 つだけです。
- Windows Sandbox のオプション機能を有効にする必要があり、それには再起動が必要です。

このガイドでは、このバックエンドを実行していません。検証に使った Windows 11 の PC では、Windows Sandbox の機能が有効になっていませんでした（2026-12-21 に確認）。

## MXC と仮想マシン

仮想マシンは、自分のカーネルを持つ完全な OS を動かします。Hyper-V は、コンピューターのハードウェアの上で直接動く「タイプ 1 のハイパーバイザー」で、ゲストには多くのバージョンの Windows、Linux、FreeBSD があります（[Hyper-V の概要](https://learn.microsoft.com/en-us/windows-server/virtualization/hyper-v/overview)）。Firecracker は、ユーザー空間で動き、Linux の Kernel-based Virtual Machine（KVM）を使ってマイクロ VM を作ります。付属のプログラム jailer は、仮想化の壁が破られた場合の「第 2 の防衛線」として、Linux のユーザー空間のセキュリティの壁を加えます（[Firecracker](https://firecracker-microvm.github.io/)）。

MXC は、次の場所で仮想化を使います。

- **WSLc** は、WSLC のセッションが用意する VM の中で Linux のコンテナーを動かします。セッションの CPU の数は、そのセッションのすべてのサンドボックスで共有されます（[schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L864-L876)）。また、「マイクロ VM は、ファイルシステムとネットワーク以外のホストのハードウェアを公開しない」とされています（[WSLc のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/wslc/wsl-container-getting-started.md?plain=1#L858)）。
- **`microvm`**（実験的）は、NVX と Windows Hypervisor Platform を通して、Windows x64 のホストの上の Linux のゲストでコマンドを実行します（[NVX のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/nvx/nvx.md?plain=1#L5-L24)）。
- **`hyperlight`**（実験的）は、Unikraft のユニカーネルを起動する Hyperlight のマイクロ VM の中で、ゲストのランタイム向けのソースコードを実行します。Linux では KVM、Windows では WHP を使います（[Hyperlight のガイド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/hyperlight/hyperlight-backend.md?plain=1#L5-L19)）。
- **`windows_sandbox`**（実験的）。前の節で説明しました。

既定のバックエンドは VM を使いません。GitHub Docs は、MXC を使う Copilot のローカルサンドボックスを、分離の強さの幅の中で「軽量な側」に置いています。「プロセスが読み書きできるものと、ネットワークで届く先を制限するが、コマンドを別の仮想マシンやコンテナーの中で実行するわけではない」という説明です（[GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes)）。

VM による分離には、それ自体の要件があります。たとえば Windows 365 の文書によると、クラウド PC の上で MXC のプロセスの分離を使うのに、入れ子の仮想化は要りません。一方、「セッションや仮想化された環境など、プロセスの分離より上の」バックエンドには必要です（[Windows 365 support for MXC](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs)）。

## MXC と AppContainer

AppContainer は、アプリのための Windows の分離モデルです。Microsoft は、資格情報、デバイス、ファイル、ネットワーク、プロセス、ウィンドウの分離として説明しています。AppContainer の中のアプリは、「AppContainer に許可されたもの以外のリソースにアクセスできません」（[AppContainer の分離](https://learn.microsoft.com/en-us/windows/win32/secauthz/appcontainer-isolation)）。

MXC の Windows の既定のバックエンドである ProcessContainer は、AppContainer と関係がありますが、同じものではありません。

- ProcessContainer はネイティブの PSEC を使います。BaseContainer を使って、ワークロードのためのプロセスのセキュリティ環境（`CreateProcessSecurityEnvironment`）を作ります。PSEC が使えないとき、またはリクエストを強制できないときは、MXC はコンテナーを作る前にリクエストを拒否します（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L281-L286)、[versioning.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/development/architecture/versioning.md?plain=1#L820-L830)）。
- AppContainer の考え方も引き続き使います。ネットワークのポリシーは、AppContainer のケーパビリティ `internetClient` と `privateNetworkClientServer` に対応します（[networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L37-L48)）。`ALL_APPLICATION_PACKAGES` のアクセス制御エントリーにより、ワークロードはポリシーとは別に、基本的なディレクトリへのアクセスを持ちます（[filesystem.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L5-L10)）。
- v1.0.1 までの ProcessContainer は、ネイティブの対応がないホストで、AppContainer にもとづく方法にフォールバックできました。v1.1.0 は、「信頼性が低く、管理者権限や、ホストのシステムドライブのアクセス許可の変更を必要とすることがあった」ため、これらのフォールバックを削除しました（[v1.1.0 のリリースノート](https://github.com/microsoft/mxc/releases/tag/v1.1.0)）。V1 の SDK の型は、互換性のために古い階層の名前を残していますが、現在の実行が報告するのは `base-container` だけです（[Node SDK の型](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L381-L392)）。
- `containment` の値 `appcontainer` は、0.9 の契約では別名でした。1.0.0 の契約は、この値を受け付けません（[1.0.0 のポリシー](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L123-L131)）。

AppContainer の API を直接使うアプリは、Windows に固有のプロファイル、ケーパビリティ、アクセス制御リストを扱います。MXC では、アプリがポリシーを書き、MXC がそれを各 OS のバックエンドで適用します。適用できるのは、[各バックエンドが強制できること](03-choosing-containment.md#各バックエンドが強制できること)の範囲です。

## MXC と gVisor

gVisor は、「Linux に似たインターフェイスを実装するアプリケーションカーネル」で、Go で書かれ、ユーザー空間で動きます。その OCI ランタイム `runsc` は、Docker や Kubernetes と一緒に使えます。gVisor は、ふつうはホストのカーネルが実装するシステムのインターフェイスを、「コンテナーからの脱出を狙う攻撃のリスクを最小にするため、サンドボックスごとの別のアプリケーションカーネルに」移します。gVisor の文書は、gVisor が `seccomp-bpf` のようなシステムコールのフィルターではなく、Linux の分離の仕組みを包んだものでもないとも説明しています（[What is gVisor?](https://gvisor.dev/docs/)）。

MXC には gVisor のバックエンドはありません。Linux の既定のバックエンドである Bubblewrap は、別の方法をとります。「Linux のユーザー名前空間を使い、root 権限もコンテナーのランタイムも必要とせずに、隔離されたサンドボックスの環境を作り」、seccomp のフィルターを適用します（[Bubblewrap のバックエンド](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L5-L10)、[前提条件](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L44-L47)）。

## Copilot のクラウドサンドボックスとローカルサンドボックス

GitHub Copilot には、名前の似た 2 つの別々の技術があります（[GitHub Copilot のクラウドサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-sandboxes)）。

- **クラウドサンドボックス**は、「GitHub が Copilot のセッションのために作る、隔離された Linux 環境」です。Copilot はリポジトリをそこにクローンしてコマンドを実行するので、それらのコマンドは「自分のコンピューターのファイルを読むことも変えることもできません」。ネットワークへのアクセスは、Copilot cloud agent のファイアウォールの設定に従います。
- **ローカルサンドボックス**は、セッションを自分のマシンに置いたまま、Copilot のコマンドが届くリソースを制限します。Copilot CLI と GitHub Copilot app で使え、Microsoft eXecution Container（MXC）を基盤にしています（[GitHub Copilot のローカルサンドボックスについて](https://docs.github.com/en/copilot/concepts/security-governance-and-network-settings/about-cloud-and-local-sandboxes)）。

GitHub Docs は、「一方の設定、ポリシー、コマンドは、もう一方には適用されない」と注意しています。クラウドサンドボックスは作業を自分のマシンの外に移し、ローカルサンドボックスは作業を自分のマシンに置いたまま、アクセスを制限します。

## 選び方

| 必要なこと | 検討するもの |
|---|---|
| アプリやエージェントが生成したコマンドを、ユーザーのマシンのファイルに対して、パスごとにアクセスを許可して実行する | ProcessContainer、Bubblewrap、Seatbelt の MXC |
| Windows のアプリから Linux のツールチェーンを実行し、実行の間で状態を保つ | WSLc の MXC |
| チームに同じツールとランタイムを配る | Dev Containers または Docker |
| サービスをパッケージにして動かす | Docker |
| 知らないファイルやアプリを、使い捨ての Windows で手で開く | Windows Sandbox |
| 別の OS を動かす、または長く続く作業をハードウェアの境界で囲む | 仮想マシン |
| 信頼できない多数のコンテナーのワークロードを、Linux のサーバーでホストする | gVisor または Firecracker |
| Copilot のセッション全体を、自分のマシンの外に移す | Copilot のクラウドサンドボックス |

これらは組み合わせられます。MXC は、仮想マシンや Windows 365 のクラウド PC の中でも動きます。クラウド PC の上の MXC のプロセスの分離は、「物理的なデバイスの上と同じように動き」ます（[Windows 365 support for MXC](https://learn.microsoft.com/en-us/windows-365/process-isolation-on-cloud-pcs)）。また、[MXC と Dev Containers](#mxc-と-dev-containers) で説明したトレードオフを受け入れれば、開発コンテナーの中でエージェントのサンドボックスを動かすこともできます。

## まとめ

- MXC は、各 OS の分離の仕組みの上にあるポリシーの層です。Docker、Dev Containers、仮想マシンを置き換えるものではありません。
- MXC のポリシーは既定で拒否から始まります。Docker のコンテナーと Windows Sandbox は、既定でネットワークが有効です。
- MXC の境界はバックエンドで決まります。制限されたプロセス、別のユーザーセッション、Linux のコンテナー、実験的なバックエンドでは仮想マシンです。
- このページの技術のいくつかは MXC のバックエンドの下で使われ（Windows Sandbox、WSL のコンテナー、LXC、マイクロ VM）、ほかは MXC と組み合わせられます。

## 次のステップ

- Windows か Linux で [MXC の環境を準備](05-setup.md)します。
- [封じ込め方式の選び方](03-choosing-containment.md)に戻って、バックエンドを選びます。
