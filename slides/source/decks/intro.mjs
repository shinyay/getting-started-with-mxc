// Deck A: an introduction to MXC for people who have never used it. 18 slides, in the order approved at G2.
// A slide is either the cover or one figure of slides/source/figures: a detailed figure becomes an infographic slide,
// and a simple figure becomes an illustration on a visual or artwork slide. The figure gives the slide its title and
// its words; this file adds the sources and the speaker notes. Notes give facts from this guide only. English text
// stays ASCII, with dates in words, so that the English deck needs no Japanese font.
export default {
  id: "mxc-intro",
  folder: "intro",
  title: { en: "Getting started with MXC", ja: "MXC 入門" },
  audience: { en: "People new to MXC", ja: "MXC を初めて知る人" },
  slides: [
    {
      cover: true,
      sourceIds: ["doc-01", "mxc-release"],
      paragraphs: {
        en: ["Run code you did not write, with only the access it needs.", "Based on MXC v1.3.0, released on December 19, 2026. No prior knowledge needed."],
        ja: ["自分で書いていないコードを、必要なアクセスだけで動かす。", "2026-12-19 にリリースされた MXC v1.3.0 に基づく。予備知識は要らない。"],
      },
      link: { url: "https://github.com/shinyay/getting-started-with-mxc", en: "The guide on GitHub: shinyay/getting-started-with-mxc", ja: "GitHub のガイド：shinyay/getting-started-with-mxc" },
      notes: {
        en: "This deck introduces Microsoft eXecution Container (MXC) to people who have never used it. It follows the first pages of this guide and is based on MXC v1.3.0, released on December 19, 2026. You do not need to know about containers or Windows security.",
        ja: "このデッキでは、MXC（Microsoft eXecution Container）を初めて知る人に向けて、その概要を紹介します。このガイドの最初のページに沿っており、2026-12-19 にリリースされた MXC v1.3.0 に基づいています。コンテナーや Windows のセキュリティの知識は要りません。",
      },
    },
    {
      figure: "SA02", sourceIds: ["doc-01"],
      notes: {
        en: "Apps, AI agents and developer tools often run code that they did not write: commands that a model generates, third-party tools and plugins, and scripts that users supply. As an ordinary process, such a command runs with your user account. Usually nothing bad happens, but a model can misread a request, and a tool or a dependency can do something you did not expect.",
        ja: "アプリ、AI エージェント、開発ツールは、自分では書いていないコードをよく実行します。モデルが生成したコマンド、サードパーティのツールやプラグイン、ユーザーが用意したスクリプトなどです。ふつうのプロセスとして実行すると、そうしたコマンドはあなたのユーザーアカウントで動きます。たいていは何も起きませんが、モデルが依頼を読み違えることも、ツールや依存パッケージが予想外のことをすることもあります。",
      },
    },
    {
      figure: "SA03", sourceIds: ["doc-01"],
      notes: {
        en: "The MXC repository calls MXC \"a sandboxed code execution system for running untrusted code (model output, plugins, and tools) on Windows, Linux, and macOS\". Microsoft Learn calls it \"an open-source, policy-driven execution technology for running workloads with defined resource permissions\". In short, untrusted code runs in a sandbox, with only the access that a policy grants.",
        ja: "MXC のリポジトリは、MXC を「信頼できないコード（モデルの出力、プラグイン、ツール）を Windows、Linux、macOS で実行するための、サンドボックス化されたコード実行システム」と説明しています。Microsoft Learn は、「定められたリソースの権限でワークロードを実行するための、オープンソースでポリシー駆動の実行技術」と呼んでいます。つまり、信頼できないコードを、ポリシーが許可したアクセスだけで、サンドボックスの中で動かします。",
      },
    },
    {
      figure: "SA04", sourceIds: ["doc-01"],
      notes: {
        en: "It works in four steps. The host app decides what the workload may access; that description is the policy. The host passes the workload and the policy to MXC, through an SDK for TypeScript, C# or Rust, or through an executor such as wxc-exec.exe. MXC validates the request, selects a backend and starts the workload, and the host receives the output and the exit status.",
        ja: "流れは 4 つの段階です。ホストのアプリが、ワークロードが何にアクセスしてよいかを決めます。この記述がポリシーです。ホストは、TypeScript、C#、Rust の SDK か、wxc-exec.exe のような実行ツールで、ワークロードとポリシーを MXC に渡します。MXC はリクエストを検証し、バックエンドを選んでワークロードを起動し、ホストは出力と終了状態を受け取ります。",
      },
    },
    {
      figure: "SA05", sourceIds: ["doc-01", "mxc-schema"],
      notes: {
        en: "Take a coding agent that runs npm test in your repository. With MXC, the agent narrows what the command can reach, without changing the command: reads are limited to the granted paths, writes to the read-write paths, and the network is denied unless the policy grants it. On ProcessContainer and Seatbelt, the UI is locked down too. The repository is used in place, and the output and the exit code go back to the host.",
        ja: "リポジトリで npm test を実行するコーディングエージェントを例にします。MXC を使うと、エージェントはコマンドを変えずに、そのコマンドが届く範囲を絞れます。読み取りは許可したパスに、書き込みは読み書きを許可したパスに限られ、ネットワークはポリシーで許可しない限り拒否されます。ProcessContainer と Seatbelt では、UI も禁止されます。リポジトリはそのまま使い、出力と終了コードはホストに返ります。",
      },
    },
    {
      figure: "SA06", sourceIds: ["doc-01"],
      notes: {
        en: "MXC sandboxes are deny-by-default. An access that the policy does not grant is blocked, and the OS returns its usual error, such as \"Access is denied.\" on Windows. Without a network policy, outbound, inbound and host loopback traffic are all denied. The backend still provides what a process needs to start, so a policy is a short list of exceptions.",
        ja: "MXC のサンドボックスは、既定で拒否します。ポリシーで許可していないアクセスはブロックされ、OS はいつものエラーを返します。Windows なら「Access is denied.」です。ネットワークのポリシーがなければ、外向き、内向き、ホストのループバックの通信がすべて拒否されます。プロセスの起動に必要なものはバックエンドが用意するので、ポリシーは例外の短いリストになります。",
      },
    },
    {
      figure: "SA07", sourceIds: ["doc-01", "mxc-schema", "mxc-policy-1-0-0"],
      notes: {
        en: "A policy has four areas: files, network, UI and the process. Not every backend enforces every area: only ProcessContainer and Seatbelt enforce the UI policy, and IsolationSession rejects file and UI policies and requires unrestricted networking. The next slides show which backend can enforce what.",
        ja: "ポリシーには、ファイル、ネットワーク、UI、プロセスの 4 つの範囲があります。すべてのバックエンドが、すべての範囲を強制するわけではありません。UI のポリシーを強制するのは ProcessContainer と Seatbelt だけで、IsolationSession はファイルと UI のポリシーを拒否し、ネットワークの制限なしを求めます。どのバックエンドが何を強制できるかは、この後のスライドで見ます。",
      },
    },
    {
      figure: "SA08", sourceIds: ["doc-01"],
      notes: {
        en: "One request, run with wxc-exec on Windows 11 26H2 (build 26300.10191) with MXC v1.3.0, on December 21, 2026. It grants read-only access to the input folder and read-write access to the output folder, and it denies outbound traffic. Two commands succeed, and the other three fail with exit codes 1, 1 and 6. The lab L100-01 walks through these steps.",
        ja: "2026-12-21 に、Windows 11 26H2（ビルド 26300.10191）と MXC v1.3.0 で、1 つのリクエストを wxc-exec で実行した結果です。入力のフォルダーは読み取りだけ、出力のフォルダーは読み書きを許可し、外向きの通信は拒否しています。2 つのコマンドは成功し、残りの 3 つは終了コード 1、1、6 で失敗します。ラボ L100-01 で、この手順を詳しくたどれます。",
      },
    },
    {
      figure: "SA09", sourceIds: ["doc-01", "doc-06"],
      notes: {
        en: "The host stays in charge. Microsoft Learn says that the host app remains responsible for policy decisions, and that a coding agent must not choose or expand its own authority without trusted logic or human approval. In GitHub Copilot's local sandbox, for example, Copilot decides the policy and MXC enforces it.",
        ja: "主導権はホストにあります。Microsoft Learn には、ホストアプリはポリシーの決定に引き続き責任を負うこと、コーディングエージェントは、信頼できるロジックか人の承認なしに自分の権限を選んだり広げたりしてはならないことが書かれています。たとえば GitHub Copilot のローカルサンドボックスでは、ポリシーを決めるのは Copilot で、強制するのは MXC です。",
      },
    },
    {
      figure: "SA10", sourceIds: ["doc-03"],
      notes: {
        en: "Each OS has a default backend for the process intent: ProcessContainer on Windows, Bubblewrap on Linux and Seatbelt on macOS. The others are a choice: IsolationSession and WSLc on Windows, and LXC on Linux. Windows Sandbox, MicroVM (NVX) and Hyperlight are experimental: they need the 1.1.0-alpha contract and explicit authorization, and are not for production.",
        ja: "process のインテントでは、OS ごとに既定のバックエンドがあります。Windows は ProcessContainer、Linux は Bubblewrap、macOS は Seatbelt です。ほかは選択肢で、Windows には IsolationSession と WSLc、Linux には LXC があります。Windows Sandbox、MicroVM（NVX）、Hyperlight は実験的で、契約 1.1.0-alpha と明示的な許可が必要です。本番での利用には向きません。",
      },
    },
    {
      figure: "SA11", sourceIds: ["doc-03"],
      notes: {
        en: "A stronger boundary does not mean more control. IsolationSession runs the workload as a separate user in its own session, but MXC cannot restrict its files, network or UI. Bubblewrap and LXC do not enforce the UI policy. Choose a backend by what it can enforce, and test both what works and what fails.",
        ja: "境界が強いからといって、ポリシーで制御できることが増えるわけではありません。IsolationSession はワークロードを別のユーザーとセッションで動かしますが、MXC はそのファイル、ネットワーク、UI を制限できません。Bubblewrap と LXC は UI のポリシーを強制しません。強制できることでバックエンドを選び、動くことと失敗することの両方をテストしてください。",
      },
    },
    {
      figure: "SA12", sourceIds: ["doc-02"],
      notes: {
        en: "Create-and-run sets up the container, runs the workload and cleans up, all in one call. A lifecycle splits that into provision, start, exec, stop and deprovision, so that several commands can share one environment. Prefer one-shot runs, and use a lifecycle only when the workload depends on state. In the V1 SDKs, lifecycles work only with IsolationSession and WSLc, and the caller keeps the container ID.",
        ja: "ワンショット（create-and-run）は、コンテナーの準備、ワークロードの実行、片付けを 1 回の呼び出しで行います。ライフサイクルはそれを provision、start、exec、stop、deprovision に分け、複数のコマンドで 1 つの環境を共有できるようにします。ワンショットを優先し、ワークロードが状態に依存するときだけライフサイクルを使います。V1 の SDK では、ライフサイクルを使えるのは IsolationSession と WSLc だけで、コンテナーの ID は呼び出し側が保持します。",
      },
    },
    {
      figure: "SA13", sourceIds: ["l200-05", "doc-02"],
      notes: {
        en: "Each SDK can check a host before you launch anything, and wxc-exec has --probe and --dry-run. In the lab L200-05, a request passed both checks and still failed when it ran, because neither check starts the program. Discovery is a first check, not proof, so handle launch errors too.",
        ja: "各 SDK は、何かを起動する前にホストを確かめられます。wxc-exec には --probe と --dry-run があります。ラボ L200-05 では、どちらの確認も通ったリクエストが、実行すると失敗しました。どちらの確認も、プログラムを起動しないからです。検出は最初の確認であって、証明ではないので、起動時のエラーも扱ってください。",
      },
    },
    {
      figure: "SA14", sourceIds: ["doc-01", "doc-02", "l300-01"],
      notes: {
        en: "Writing a deny-by-default policy for a real tool is hard, because you have to know every path that it touches. Learning Mode, on Windows ProcessContainer and macOS Seatbelt, makes denied accesses visible. wxc-exec --audit proposes a policy, but it turns off all sandbox security for the workload: review every grant, then run a final enforcing test. The lab L300-01 does this.",
        ja: "実際のツールに既定で拒否のポリシーを書くのは、ツールが触れるパスをすべて知る必要があるので難しいことです。Windows の ProcessContainer と macOS の Seatbelt では、Learning Mode で、拒否されたアクセスを確認できます。wxc-exec --audit はポリシーを提案しますが、そのワークロードのサンドボックスのセキュリティをすべて無効にします。提案された許可をひとつずつ確かめ、最後に強制するテストを実行してください。ラボ L300-01 でこれを行います。",
      },
    },
    {
      figure: "SA15", sourceIds: ["doc-01"],
      notes: {
        en: "Local sandboxing in GitHub Copilot CLI, the GitHub Copilot app and VS Code sessions that use Agent Host is powered by MXC. App and agent developers add the SDK from npm, NuGet or crates.io. For IT administrators, Windows 365 Cloud PCs support MXC process isolation, and configuring MXC policies through Intune is in private preview as of December 2, 2026.",
        ja: "GitHub Copilot CLI、GitHub Copilot app、Agent Host を使う VS Code のセッションのローカルサンドボックスは、MXC で実現されています。アプリやエージェントの開発者は、npm、NuGet、crates.io から SDK を追加します。IT 管理者向けには、Windows 365 のクラウド PC が MXC のプロセスの分離に対応しており、Intune で MXC のポリシーを構成する機能は、2026-12-02 の時点でプライベートプレビューです。",
      },
    },
    {
      figure: "SA16", sourceIds: ["doc-01"],
      notes: {
        en: "Six limits. MXC does not make output trustworthy, does not contain the host, does not undo permitted actions, does not give every backend the same strength, does not replace other controls, and does not manage container state for you. Validate results before the host acts on them, and treat MXC as one layer among others.",
        ja: "MXC がしないことは 6 つです。出力を信頼できるものにはせず、ホストは封じ込めず、許可した操作は取り消さず、どのバックエンドでも同じ強さになるわけではなく、ほかの対策の代わりにはならず、コンテナーの状態は管理しません。ホストが結果に基づいて動く前に結果を検証し、MXC を層の 1 つとして扱ってください。",
      },
    },
    {
      figure: "SA17", sourceIds: ["doc-01", "doc-03"],
      notes: {
        en: "MXC is open source under the MIT License. Version 1.0.0, released on October 7, 2026, was the first stable release of the SDKs, with the V1 APIs as the compatibility boundary for the 1.x releases. This guide is based on v1.3.0, released on December 19, 2026.",
        ja: "MXC は、MIT ライセンスのオープンソースです。2026-10-07 にリリースされたバージョン 1.0.0 が SDK の最初の安定版で、V1 の API が、1.x のリリースの間、互換性が保たれる範囲になりました。このガイドは、2026-12-19 にリリースされた v1.3.0 に基づいています。",
      },
    },
    {
      figure: "SA18", sourceIds: ["doc-00", "doc-01"],
      notes: {
        en: "The guide has documents and hands-on labs at four levels, from L100 to L400. If you are new to MXC, read 01 What is MXC and 02 Core concepts, prepare a computer with 05 Setup, and run your first requests in the lab L100-01. You do not need to write code until L100-03. 00 Learning paths has a path for each role.",
        ja: "このガイドには、L100 から L400 までの 4 つのレベルの文書とハンズオンラボがあります。MXC が初めてなら、「01 MXC とは」と「02 基本概念」を読み、「05 MXC の環境の準備」で PC を準備し、ラボ L100-01 で最初のリクエストを実行します。L100-03 までは、コードを書く必要はありません。役割別のパスは「00 学習パス」にあります。",
      },
    },
  ],
};
