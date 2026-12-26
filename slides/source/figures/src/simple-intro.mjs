import { guide } from "./_shared.mjs";

// Deck A, the introduction: the simple figures, in the order of the slides.
// Each one is an illustration of a visual slide (794x446, the caption, description and points in the column beside it)
// or of an artwork slide (1216x288, the caption, one short description and the sources line below it).
// The host is always "apps" in the host colour, MXC "checklist", the policy "law", the backend "shield-lock"
// and the workload "terminal", as on the workshop deck.
const visual = { width: 794, height: 446 };
const artwork = { width: 1216, height: 288 };

export default [
  {
    id: "SA02", slug: "command-reach", style: "simple", archetype: "simple:hub", target: "slide-visual",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "コマンドは、あなたが届くものすべてに届く", en: "A command reaches everything you can" }),
        canvas: visual,
        caption: t({ ja: "ふつうのプロセスは、あなたのユーザーアカウントで動く", en: "An ordinary process runs with your user account" }),
        description: t({
          ja: "コーディングエージェントが、リポジトリで npm test を実行するとする。封じ込めがなければ、そのコマンドは次のことができる。",
          en: "Picture a coding agent that runs npm test in your repository. Without containment, the command can:",
        }),
        points: [
          t({ ja: "SSH の鍵やクラウドの資格情報を含め、あなたが読めるファイルをすべて読む", en: "Read every file you can read, including SSH keys and cloud credentials" }),
          t({ ja: "リポジトリの外のファイルを変更する", en: "Change files outside the repository" }),
          t({ ja: "インターネット上のどのホストにも接続する", en: "Connect to any host on the internet" }),
          t({ ja: "デスクトップのウィンドウ、クリップボード、合成した入力を使う", en: "Use your desktop's windows, clipboard and synthetic input" }),
        ],
        sources: [t(guide.doc01)],
      });
      kit.simple.hub(f, {
        center: { icon: "terminal", label: "npm test" },
        spokes: [
          { icon: "file-directory", label: t({ ja: "ファイル", en: "Files" }) },
          { icon: "key", label: t({ ja: "シークレット", en: "Secrets" }) },
          { icon: "globe", label: t({ ja: "ネットワーク", en: "Network" }) },
          { icon: "device-desktop", label: t({ ja: "デスクトップ", en: "Desktop" }) },
        ],
      });
      f.desc(t({
        ja: "中央に npm test と書いた端末のアイコンがあり、周りの 4 つのリソース、ファイル、シークレット、ネットワーク、デスクトップと線でつながる。ふつうのプロセスとして動くコマンドは、あなたのユーザーアカウントが届くものすべてに届くことを表す。",
        en: "A terminal labelled npm test sits in the middle, with lines to four resources around it: files, secrets, the network and the desktop. A command that runs as an ordinary process reaches everything that your user account can reach.",
      }));
      return f;
    },
  },
  {
    id: "SA03", slug: "untrusted-code-in-a-sandbox", style: "simple", archetype: "simple:compare", target: "slide-visual",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "信頼できないコードを、サンドボックスで動かす", en: "Run untrusted code in a sandbox" }),
        canvas: visual,
        caption: t({
          ja: "MXC のリポジトリの説明：信頼できないコードを実行するための、サンドボックス化されたコード実行システム",
          en: "In the words of the MXC repository: a sandboxed code execution system for running untrusted code",
        }),
        points: [
          t({ ja: "信頼できないコードとは、モデルの出力、プラグイン、ツール", en: "The untrusted code: model output, plugins and tools" }),
          t({ ja: "Windows、Linux、macOS で動く", en: "It runs on Windows, Linux and macOS" }),
          t({ ja: "Microsoft Learn の説明では、オープンソースで、ポリシー駆動の実行技術", en: "Microsoft Learn calls it an open-source, policy-driven execution technology" }),
        ],
        sources: [t(guide.doc01)],
      });
      kit.simple.compare(f, {
        mode: "before-after",
        left: { icons: ["ai-model", "plug", "tools"], label: t({ ja: "信頼できないコード", en: "Untrusted code" }) },
        right: { icons: ["container"], label: t({ ja: "サンドボックスの中で", en: "In a sandbox" }) },
      });
      f.desc(t({
        ja: "左の枠に、モデル、プラグイン、ツールのアイコンと「信頼できないコード」、右の枠にコンテナーのアイコンと「サンドボックスの中で」があり、左から右へ矢印が向かう。モデルの出力、プラグイン、ツールを、サンドボックスの中で実行することを表す。",
        en: "The left panel holds icons of a model, a plugin and tools, labelled untrusted code. An arrow points to the right panel, which holds a container, labelled in a sandbox. Model output, plugins and tools run inside a sandbox.",
      }));
      return f;
    },
  },
  {
    id: "SA04", slug: "host-mxc-backend", style: "simple", archetype: "simple:flow", target: "slide-artwork",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "ホストが決め、MXC が確かめ、バックエンドが強制", en: "The host decides, MXC checks, the backend enforces" }),
        canvas: artwork,
        caption: t({ ja: "出力と終了コードは、ホストに戻る", en: "The output and the exit code go back to the host" }),
        description: t({
          ja: "ホストは、SDK か wxc-exec.exe のような実行ツールで、ワークロードとポリシーを MXC に渡す。MXC はリクエストを検証し、ポリシーを強制する OS の仕組みであるバックエンドを選ぶ。",
          en: "The host passes the workload and the policy to MXC through an SDK or an executor such as wxc-exec.exe. MXC validates the request and selects the backend, the OS mechanism that enforces the policy.",
        }),
        sources: [t(guide.doc01)],
      });
      kit.simple.flow(f, {
        steps: [
          { icon: "apps", label: t({ ja: "ホストが決める", en: "Host decides" }), tone: "host" },
          { icon: "checklist", label: t({ ja: "MXC が確かめる", en: "MXC checks" }) },
          { icon: "shield-lock", label: t({ ja: "バックエンドが強制", en: "Backend enforces" }) },
          { icon: "terminal", label: t({ ja: "ワークロードが動く", en: "Workload runs" }) },
        ],
      });
      f.desc(t({
        ja: "左から右へ、ホストが決める、MXC が確かめる、バックエンドが強制、ワークロードが動くの 4 つの箱が矢印でつながる。最初の箱のホストだけを、ホストの色で強調した。ホストがポリシーを決め、MXC がリクエストを確かめ、バックエンドが強制する中で、ワークロードが動くことを表す。",
        en: "Four boxes joined by arrows from left to right: the host decides, MXC checks, the backend enforces, and the workload runs. Only the first box, the host, is highlighted in the host's colour. The host sets the policy, MXC checks the request, and the workload runs while the backend enforces the policy.",
      }));
      return f;
    },
  },
  {
    id: "SA06", slug: "deny-by-default", style: "simple", archetype: "simple:tiles", target: "slide-visual",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "許可したものだけが通り、ほかはすべて拒否される", en: "Only what you grant gets through" }),
        canvas: visual,
        caption: t({ ja: "ポリシーは、例外の短いリスト", en: "A policy is a short list of exceptions" }),
        points: [
          t({ ja: "拒否されたアクセスは、Windows の Access is denied. のような、いつもの OS のエラーで失敗する", en: "A denied access fails with the usual OS error, such as Access is denied. on Windows" }),
          t({ ja: "ネットワークのポリシーがなければ、外向き、内向き、ホストのループバックがすべて拒否される", en: "No network policy: outbound, inbound and host loopback are all denied" }),
          t({ ja: "UI のポリシーを強制するバックエンドでは、UI のポリシーがなければ、ウィンドウもクリップボードも入力も使えない", en: "No UI policy, on a backend that enforces one: no windows, no clipboard, no input" }),
        ],
        sources: [t(guide.doc01)],
      });
      kit.simple.tiles(f, {
        columns: 2,
        tiles: [
          { icon: "check-circle", label: t({ ja: "許可したパス", en: "Granted paths" }), tone: "works" },
          { icon: "circle-slash", label: t({ ja: "ほかのファイル", en: "Other files" }), tone: "stop" },
          { icon: "circle-slash", label: t({ ja: "ネットワーク", en: "Network" }), tone: "stop" },
          { icon: "circle-slash", label: t({ ja: "デスクトップの UI", en: "Desktop UI" }), tone: "stop" },
        ],
      });
      f.desc(t({
        ja: "2 行 2 列のタイル。左上の「許可したパス」だけがチェックの印で、ほかの 3 つ、「ほかのファイル」「ネットワーク」「デスクトップの UI」は、禁止の印。ポリシーが許可したものだけが通り、ほかはすべて既定で拒否されることを表す。",
        en: "Four tiles in two rows and two columns. Only the top left tile, granted paths, has a check mark; the other three, other files, the network and the desktop UI, have a no-entry mark. Only what the policy grants gets through, and everything else is denied by default.",
      }));
      return f;
    },
  },
  {
    id: "SA09", slug: "host-decides", style: "simple", archetype: "simple:compare", target: "slide-visual",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "ポリシーを決めるのはホストで、エージェントではない", en: "The host sets the policy, not the agent" }),
        canvas: visual,
        caption: t({ ja: "ポリシーの決定に責任を負うのは、ホストアプリ", en: "The host app remains responsible for policy decisions" }),
        points: [
          t({ ja: "エージェントは、信頼できるロジックか人の承認なしに、自分の権限を選んだり広げたりしてはならない", en: "An agent must not choose or expand its own authority without trusted logic or human approval" }),
          t({ ja: "GitHub Copilot も同じで、ポリシーを決めるのは Copilot、強制するのは MXC", en: "GitHub Copilot works the same way: Copilot decides the policy, and MXC enforces it" }),
          t({ ja: "封じ込めても、出力が信頼できるものになるわけではない。結果に基づいて動く前に検証する", en: "Containment does not make output trustworthy: validate results before you act on them" }),
        ],
        sources: [t(guide.doc01), t(guide.doc06)],
      });
      kit.simple.compare(f, {
        mode: "versus",
        left: { icons: ["apps", "law"], label: t({ ja: "ホストが決める", en: "Host decides" }), tone: "host" },
        right: { icons: ["copilot", "comment"], label: t({ ja: "エージェントは頼む", en: "Agent asks" }) },
      });
      f.desc(t({
        ja: "左右の枠を線で分ける。左はホストの色の枠で、アプリと法の天秤のアイコンに「ホストが決める」、右はエージェントと吹き出しのアイコンに「エージェントは頼む」。ポリシーを決めるのはホストで、エージェントは自分の権限を広げず、頼む側であることを表す。",
        en: "A line divides two panels. The left panel, in the host's colour, holds an app and a scale, labelled host decides. The right panel holds an agent and a speech bubble, labelled agent asks. The host sets the policy; the agent does not widen its own authority, it asks.",
      }));
      return f;
    },
  },
  {
    id: "SA12", slug: "one-shot-or-lifecycle", style: "simple", archetype: "simple:compare", target: "slide-visual",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "ワンショットか、ライフサイクルか", en: "One-shot or lifecycle" }),
        canvas: visual,
        caption: t({ ja: "ワンショットを優先し、ライフサイクルは、ワークロードが状態に依存するときだけ使う", en: "Prefer one-shot; use a lifecycle only when the workload depends on state" }),
        points: [
          t({ ja: "ワンショット：準備、実行、後片付けを 1 回の呼び出しで行う", en: "One-shot: set up, run and clean up in one call" }),
          t({ ja: "ライフサイクル：プロビジョニング、開始、実行、停止、プロビジョニング解除を、別々の呼び出しで行う", en: "Lifecycle: provision, start, exec, stop and deprovision as separate calls" }),
          t({ ja: "V1 の SDK でライフサイクルを使えるのは、IsolationSession と WSLc だけ", en: "In the V1 SDKs, only IsolationSession and WSLc have lifecycle operations" }),
          t({ ja: "コンテナー ID は呼び出し側が保持する。MXC は呼び出しをまたいで状態を持たない", en: "The caller keeps the container ID; MXC keeps no state between calls" }),
        ],
        sources: [t(guide.doc02)],
      });
      kit.simple.compare(f, {
        mode: "versus",
        left: { icons: ["zap", "trash"], label: t({ ja: "ワンショット", en: "One-shot" }) },
        right: { icons: ["container", "iterations"], label: t({ ja: "ライフサイクル", en: "Lifecycle" }) },
      });
      f.desc(t({
        ja: "左右の枠を線で分ける。左は稲妻とごみ箱のアイコンに「ワンショット」で、1 回の呼び出しで実行して片付ける使い方。右はコンテナーと繰り返しのアイコンに「ライフサイクル」で、1 つのコンテナーを残し、何度もコマンドを実行する使い方を表す。",
        en: "A line divides two panels. The left panel holds a lightning bolt and a bin, labelled one-shot: one call runs the workload and cleans up. The right panel holds a container and a loop, labelled lifecycle: one container stays and runs several commands.",
      }));
      return f;
    },
  },
  {
    id: "SA14", slug: "learning-mode", style: "simple", archetype: "simple:flow", target: "slide-visual",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "Learning Mode で、必要なアクセスを記録する", en: "Learning Mode records the access a workload needs" }),
        canvas: visual,
        caption: t({ ja: "ワークロードに必要な、最小のポリシーを見つける", en: "Find the smallest policy that a workload needs" }),
        points: [
          t({ ja: "Windows の ProcessContainer と macOS の Seatbelt で使える", en: "On Windows ProcessContainer and macOS Seatbelt" }),
          t({ ja: "記録が示すのは拒否で、広すぎる許可は示さない", en: "A record shows denials, never grants that are too broad" }),
          t({ ja: "許可はすべて自分で見直し、最後は記録せずに実行する", en: "Review every grant yourself, then run without recording" }),
        ],
        sources: [t(guide.doc01), t(guide.lab("L300-01", "learning-mode"))],
      });
      kit.simple.flow(f, {
        steps: [
          { icon: "log", label: t({ ja: "記録する", en: "Record" }) },
          { icon: "checklist", label: t({ ja: "見直す", en: "Review" }) },
          { icon: "shield-lock", label: t({ ja: "強制する", en: "Enforce" }) },
        ],
      });
      f.desc(t({
        ja: "左から右へ、記録する、見直す、強制するの 3 つの箱が矢印でつながる。Learning Mode でワークロードのアクセスを記録し、記録と許可を見直してから、ポリシーを強制して実行することを表す。",
        en: "Three boxes joined by arrows from left to right: record, review and enforce. Learning Mode records the access of a workload; you review the record and the grants, then run the workload with the policy enforced.",
      }));
      return f;
    },
  },
  {
    id: "SA15", slug: "who-uses-mxc", style: "simple", archetype: "simple:tiles", target: "slide-visual",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "Copilot、アプリの開発者、IT 管理者が使う", en: "Copilot, app developers and IT administrators use it" }),
        canvas: visual,
        caption: t({ ja: "2026 年 12 月の時点で、MXC を使っているもの", en: "Where MXC is in use, as of December 2026" }),
        points: [
          t({ ja: "Copilot CLI、GitHub Copilot app、Agent Host を使う VS Code のローカルサンドボックス", en: "Local sandboxing in Copilot CLI, the GitHub Copilot app and VS Code with Agent Host" }),
          t({ ja: "npm、NuGet、crates.io の SDK を、アプリやエージェントに組み込む", en: "The SDKs from npm, NuGet and crates.io, in apps and agents" }),
          t({ ja: "Windows 365 のクラウド PC が対応。Intune でのポリシーの構成は、2026-12-02 の時点でプライベートプレビュー", en: "Windows 365 Cloud PCs; Intune policies are in private preview as of December 2, 2026" }),
        ],
        sources: [t(guide.doc01)],
      });
      kit.simple.tiles(f, {
        columns: 3,
        tiles: [
          { icon: "copilot", label: "Copilot" },
          { icon: "code", label: t({ ja: "アプリの開発者", en: "App developers" }) },
          { icon: "organization", label: t({ ja: "IT 管理者", en: "IT administrators" }) },
        ],
      });
      f.desc(t({
        ja: "横に並ぶ 3 つのタイルに、Copilot、アプリの開発者、IT 管理者が、アイコンと名前で並ぶ。MXC を使っているのは、GitHub Copilot のローカルサンドボックス、SDK を組み込むアプリの開発者、エージェントを管理する IT 管理者であることを表す。",
        en: "Three tiles in a row show Copilot, app developers and IT administrators, each with an icon and a name. MXC is used by GitHub Copilot's local sandboxing, by developers who add the SDK to their apps, and by IT administrators who govern agents.",
      }));
      return f;
    },
  },
  {
    id: "SA17", slug: "status", style: "simple", archetype: "simple:tiles", target: "slide-visual",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "MIT ライセンスで、v1.0.0 から安定版", en: "MIT licensed, stable since v1.0.0" }),
        canvas: visual,
        caption: t({ ja: "オープンソースで、V1 の API は 1.x のリリースの間、互換性が保たれる", en: "Open source, with the V1 APIs as the compatibility boundary for the 1.x releases" }),
        points: [
          t({ ja: "v1.0.0（2026-10-07）：最初の安定版の SDK と、安定版のリクエストのスキーマ 1.0.0", en: "v1.0.0, October 7, 2026: the first stable SDKs and the stable 1.0.0 request schema" }),
          t({ ja: "v1.3.0（2026-12-19）：本ガイドが基づくバージョン", en: "v1.3.0, December 19, 2026: the version that this guide is based on" }),
          t({ ja: "実験的なバックエンドには、開発用の契約 1.1.0-alpha と、明示的な許可が要る", en: "The 1.1.0-alpha development contract and explicit authorization are needed for experimental backends" }),
        ],
        sources: [t(guide.doc01), t(guide.doc03)],
      });
      kit.simple.tiles(f, {
        columns: 3,
        tiles: [
          { icon: "law", label: t({ ja: "MIT ライセンス", en: "MIT License" }) },
          { icon: "milestone", label: t({ ja: "v1.0.0 から安定版", en: "Stable since v1.0.0" }) },
          { icon: "tag", label: t({ ja: "本ガイドは v1.3.0", en: "This guide: v1.3.0" }) },
        ],
      });
      f.desc(t({
        ja: "横に並ぶ 3 つのタイルに、MIT ライセンス、v1.0.0 から安定版、本ガイドは v1.3.0 が、アイコンと短い言葉で並ぶ。MXC は MIT ライセンスのオープンソースで、v1.0.0 から安定版になり、本ガイドは v1.3.0 に基づくことを表す。",
        en: "Three tiles in a row, each with an icon and a few words: MIT License, stable since v1.0.0, and this guide: v1.3.0. MXC is open source under the MIT License, has been stable since v1.0.0, and this guide is based on v1.3.0.",
      }));
      return f;
    },
  },
  {
    id: "SA18", slug: "four-levels", style: "simple", archetype: "simple:flow", target: "slide-artwork",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "4 つのレベルで、最初のコマンドからエージェントまで", en: "Four levels, from a first command to agents" }),
        canvas: artwork,
        caption: t({ ja: "各レベルは前のレベルを前提にする。知っていることは飛ばしてよい", en: "Each level builds on the one before; skip what you already know" }),
        description: t({
          ja: "次は 02 基本概念、03 封じ込め方式の選び方、05 MXC の環境の準備を読み、ラボを L100-01 から始める。L400 では、エージェントとソースコードまで扱う。",
          en: "Start the labs with L100-01 after reading 02 Core concepts, 03 Choosing a containment type and 05 Setting up MXC. L400 goes as far as agents and the source code.",
        }),
        sources: [t(guide.doc00), t(guide.doc01)],
      });
      kit.simple.flow(f, {
        steps: [
          { icon: "terminal", label: t({ ja: "L100 入門", en: "L100 Basics" }) },
          { icon: "law", label: t({ ja: "L200 実践", en: "L200 Practitioner" }) },
          { icon: "shield-lock", label: t({ ja: "L300 応用", en: "L300 Advanced" }) },
          { icon: "copilot", label: t({ ja: "L400 エキスパート", en: "L400 Expert" }) },
        ],
      });
      f.desc(t({
        ja: "左から右へ、L100 入門、L200 実践、L300 応用、L400 エキスパートの 4 つの箱が矢印でつながる。アイコンは、封じ込めて実行するコマンド、ポリシー、最小権限、エージェント。最初のコマンドからエージェントとソースコードまで、4 つのレベルで進むことを表す。",
        en: "Four boxes joined by arrows from left to right: L100 Basics, L200 Practitioner, L300 Advanced and L400 Expert. Their icons stand for a contained command, a policy, least privilege and an agent. The guide leads in four levels from a first command to agents and source code.",
      }));
      return f;
    },
  },
];
