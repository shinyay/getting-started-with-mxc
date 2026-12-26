import { guide } from "./_shared.mjs";

// Deck B, the workshop: the simple figures, in the order of the slides.
// Each one is an illustration of a visual slide (794x446, the caption and points in the column beside it)
// or of an artwork slide (1216x288, the caption, one short description and the sources line below it).
// The four level dividers (SB09, SB11, SB16, SB20) are one series: tiles in three columns, one tile for each lab
// or group of labs, with the labs listed beside them. The words host, workload, policy and backend use the same icons
// as on the introduction deck. The English captions start with the range of lab IDs: the English decks have no word
// joiner, and a lab ID at the end of a line breaks at its hyphen on narrow screens.
const visual = { width: 794, height: 446 };
const artwork = { width: 1216, height: 288 };

// A level divider: the tiles, and one point for each lab.
const divider = ({ id, slug, title, caption, description, tiles, labs, desc }) => ({
  id, slug, style: "simple", archetype: "simple:tiles", target: "slide-visual",
  build({ figure, t, kit }) {
    const f = figure({
      title: t(title),
      canvas: visual,
      caption: t(caption),
      ...(description ? { description: t(description) } : {}),
      points: labs.map(lab => t(lab)),
      sources: [t(guide.workshops)],
    });
    kit.simple.tiles(f, {
      columns: 3,
      tiles: tiles.map(({ icon, label }) => ({ icon, label: typeof label === "string" ? label : t(label) })),
    });
    f.desc(t(desc));
    return f;
  },
});

export default [
  {
    id: "SB04", slug: "ground-rules", style: "simple", archetype: "simple:tiles", target: "slide-visual",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "共用の PC での約束", en: "Ground rules on shared PCs" }),
        canvas: visual,
        caption: t({ ja: "最初のラボの前に、これを決めておく", en: "Agree on these before the first lab" }),
        points: [
          t({ ja: "念のためという理由で、管理者の権限を与えない", en: "Give no one administrator rights just in case" }),
          t({ ja: "L100-02：Copilot のプロキシの証明機関をインストールしない", en: "L100-02: do not install Copilot's proxy certificate authority" }),
          t({ ja: "L200-03 は、クリップボードのテキストを置き換える", en: "L200-03 replaces the text on the clipboard" }),
          t({ ja: "L300-02 は C:\\Users に隠しフォルダーを残す。誰が削除するかを決める", en: "L300-02 leaves hidden folders in C:\\Users: decide who removes them" }),
          t({ ja: "L400-07：サンドボックスは PC ごとに 1 つ。ほかのツールのサンドボックスは閉じない", en: "L400-07: one sandbox per PC; never close another tool's sandbox" }),
          t({ ja: "Copilot のサンドボックスを動かすシェルの環境変数に、トークンを置かない", en: "Keep tokens out of the shells that run Copilot's sandbox" }),
        ],
        sources: [t(guide.facilitator)],
      });
      kit.simple.tiles(f, {
        columns: 3,
        tiles: [
          { icon: "shield-lock", label: t({ ja: "管理者の権限", en: "Admin rights" }) },
          { icon: "verified", label: t({ ja: "プロキシの証明機関", en: "Proxy certificate" }) },
          { icon: "paste", label: t({ ja: "クリップボード", en: "Clipboard" }) },
          { icon: "file-directory", label: t({ ja: "隠しフォルダー", en: "Hidden folders" }) },
          { icon: "container", label: t({ ja: "サンドボックス", en: "Sandbox" }) },
          { icon: "key", label: t({ ja: "トークン", en: "Tokens" }) },
        ],
      });
      f.desc(t({
        ja: "3 列 2 行の 6 つのタイルに、管理者の権限、プロキシの証明機関、クリップボード、隠しフォルダー、サンドボックス、トークンが、アイコンと短い言葉で並ぶ。共用の PC でワークショップを開く前に決めておく、6 つの約束の項目を表す。",
        en: "Six tiles in three columns and two rows, each with an icon and a few words: admin rights, proxy certificate, clipboard, hidden folders, sandbox and tokens. They are the six ground rules to agree on before a workshop on shared PCs.",
      }));
      return f;
    },
  },
  {
    id: "SB06", slug: "four-words", style: "simple", archetype: "simple:tiles", target: "slide-visual",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "すべてのラボが使う 4 つの言葉", en: "Four words that every lab uses" }),
        canvas: visual,
        caption: t({ ja: "どのラボも守るルールは 1 つ：両方の側を確かめる", en: "One rule for every lab: test both sides" }),
        points: [
          t({ ja: "ホストアプリ：MXC に実行を頼む、信頼できるアプリ", en: "Host: the trusted app that asks MXC to run something" }),
          t({ ja: "ワークロード：コンテナーの中で動くコマンド", en: "Workload: the command that runs in the container" }),
          t({ ja: "ポリシー：ワークロードが使ってよいもの。それ以外はすべて拒否される", en: "Policy: what the workload may use; everything else is denied" }),
          t({ ja: "バックエンド：OS が提供するしくみで、ポリシーを強制する", en: "Backend: enforces the policy with what the OS provides" }),
        ],
        sources: [t(guide.facilitator)],
      });
      kit.simple.tiles(f, {
        columns: 2,
        tiles: [
          { icon: "apps", label: t({ ja: "ホストアプリ", en: "Host" }), tone: "host" },
          { icon: "terminal", label: t({ ja: "ワークロード", en: "Workload" }) },
          { icon: "law", label: t({ ja: "ポリシー", en: "Policy" }) },
          { icon: "shield-lock", label: t({ ja: "バックエンド", en: "Backend" }) },
        ],
      });
      f.desc(t({
        ja: "2 行 2 列のタイルに、ホストアプリ、ワークロード、ポリシー、バックエンドが、アイコンと名前で並ぶ。ホストアプリだけをホストの色で強調した。どのラボも使う 4 つの言葉を表す。",
        en: "Four tiles in two rows and two columns, each with an icon and a name: host, workload, policy and backend. Only the host is highlighted, in the host's colour. They are the four words that every lab uses.",
      }));
      return f;
    },
  },
  {
    id: "SB08", slug: "lab-loop", style: "simple", archetype: "simple:flow", target: "slide-artwork",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "予想し、実行し、比べ、説明する", en: "Predict, run, compare, explain" }),
        canvas: artwork,
        caption: t({ ja: "ラボの最後に node verify.mjs を実行し、両方の側をもう一度確かめる", en: "At the end of the lab, node verify.mjs checks both sides again" }),
        description: t({
          ja: "手順ごとに、実行する前に、許可か拒否か、どのメッセージや終了コードかを予想してもらう。時間、ID、パスの違いは想定どおりで、結果の違いは想定外。",
          en: "Before each step, ask for a prediction: allowed or denied, and with which message or exit code. Differences in times, IDs and paths are expected; differences in results are not.",
        }),
        sources: [t(guide.facilitator)],
      });
      kit.simple.flow(f, {
        steps: [
          { icon: "light-bulb", label: t({ ja: "予想する", en: "Predict" }) },
          { icon: "terminal", label: t({ ja: "実行する", en: "Run" }) },
          { icon: "git-compare", label: t({ ja: "比べる", en: "Compare" }) },
          { icon: "comment-discussion", label: t({ ja: "説明する", en: "Explain" }) },
        ],
      });
      f.desc(t({
        ja: "左から右へ、予想する、実行する、比べる、説明するの 4 つの箱が矢印でつながる。ラボの手順ごとに、結果を予想してから実行し、README の出力と比べ、ポリシーで説明することを表す。",
        en: "Four boxes joined by arrows from left to right: predict, run, compare and explain. For each step of a lab, participants predict the result, run the command, compare with the README's output and explain the result with the policy.",
      }));
      return f;
    },
  },
  divider({
    id: "SB09", slug: "l100-divider",
    title: { ja: "L100：はじめの一歩", en: "L100: a first look" },
    caption: { ja: "3 つのラボ：L100-01〜L100-03", en: "L100-01 to L100-03: three labs" },
    tiles: [
      { icon: "terminal", label: "wxc-exec" },
      { icon: "copilot", label: "Copilot" },
      { icon: "code", label: "SDK" },
    ],
    labs: [
      { ja: "L100-01 コードを書かずに MXC を試す（Windows）", en: "L100-01 MXC without code (Windows)" },
      { ja: "L100-02 GitHub Copilot のローカルサンドボックス（Windows、Linux）", en: "L100-02 GitHub Copilot's local sandboxing (Windows, Linux)" },
      { ja: "L100-03 SDK のクイックスタート（Windows、Linux）", en: "L100-03 SDK quickstart (Windows, Linux)" },
    ],
    desc: {
      ja: "横に並ぶ 3 つのタイルに、wxc-exec、Copilot、SDK が、アイコンと名前で並ぶ。L100 の 3 つのラボで、コードを書かずに wxc-exec で、GitHub Copilot のサンドボックスで、SDK で、MXC を初めて動かすことを表す。",
      en: "Three tiles in a row, each with an icon and a name: wxc-exec, Copilot and SDK. The three labs of L100 run MXC for the first time: with wxc-exec and no code, through GitHub Copilot's sandbox, and with an SDK.",
    },
  }),
  divider({
    id: "SB11", slug: "l200-divider",
    title: { ja: "L200：ポリシーと実行のしかた", en: "L200: policies and ways to run" },
    caption: { ja: "5 つのラボ：L200-01〜L200-05", en: "L200-01 to L200-05: five labs" },
    tiles: [
      { icon: "file-directory", label: { ja: "ファイル", en: "Files" } },
      { icon: "globe", label: { ja: "ネットワーク", en: "Network" } },
      { icon: "browser", label: "UI" },
      { icon: "zap", label: { ja: "実行のしかた", en: "Ways to run" } },
      { icon: "checklist", label: { ja: "実行前の確認", en: "Pre-run checks" } },
    ],
    labs: [
      { ja: "L200-01 ファイルシステムのポリシー（Windows、Linux）", en: "L200-01 Filesystem policy (Windows, Linux)" },
      { ja: "L200-02 ネットワークのポリシーとプロキシ（Windows、Linux）", en: "L200-02 Network policy and a proxy (Windows, Linux)" },
      { ja: "L200-03 UI のポリシー（Windows）", en: "L200-03 UI policy (Windows)" },
      { ja: "L200-04 ワークロードの実行方法（Windows、Linux）", en: "L200-04 Ways to run a workload (Windows, Linux)" },
      { ja: "L200-05 実行前の確認（Windows、Linux）", en: "L200-05 Before you run (Windows, Linux)" },
    ],
    desc: {
      ja: "3 列のタイルに、ファイル、ネットワーク、UI、実行のしかた、実行前の確認の 5 つが、アイコンと名前で並ぶ。L200 の 5 つのラボで、ポリシーの 3 つの領域と、ワークロードの実行のしかた、実行前の確認を学ぶことを表す。",
      en: "Five tiles in three columns, each with an icon and a name: files, network, UI, ways to run and pre-run checks. The five labs of L200 cover the three areas of a policy, the ways to run a workload and the checks before a run.",
    },
  }),
  {
    id: "SB14", slug: "ui-policy", style: "simple", archetype: "simple:tiles", target: "slide-visual",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "UI のポリシーが扱う 3 つの操作", en: "UI policy: windows, clipboard and input injection" }),
        canvas: visual,
        caption: t({ ja: "ProcessContainer では、ポリシーで許可するまで、どれも拒否されたまま", en: "On ProcessContainer, each part stays denied until the policy allows it" }),
        points: [
          t({ ja: "ui のセクションがないと Win32k が禁止され、Node.js、Git、PowerShell は 0xC0000142 で失敗する。cmd.exe は動く", en: "With no ui section, Win32k is blocked: Node.js, Git and PowerShell fail with 0xC0000142, and cmd.exe runs" }),
          t({ ja: "ui.disable: false が解くのは Win32k の禁止だけ。クリップボードと入力の注入は、許可するまで拒否されたまま", en: "ui.disable: false lifts only the Win32k block; the clipboard and injection stay denied until you allow them" }),
          t({ ja: "ブロックされた入力の注入は黙って消え、SendInput は成功を報告する", en: "A blocked injection is silent: SendInput reports success" }),
          t({ ja: "ポリシーで許可しても、Windows が拒否することがある", en: "Windows can still deny what the policy allows" }),
        ],
        sources: [t(guide.lab("L200-03", "ui-policy"))],
      });
      kit.simple.tiles(f, {
        columns: 3,
        tiles: [
          { icon: "browser", label: t({ ja: "ウィンドウ", en: "Windows" }) },
          { icon: "paste", label: t({ ja: "クリップボード", en: "Clipboard" }) },
          { icon: "cursor", label: t({ ja: "入力の注入", en: "Input injection" }) },
        ],
      });
      f.desc(t({
        ja: "横に並ぶ 3 つのタイルに、ウィンドウ、クリップボード、入力の注入が、アイコンと名前で並ぶ。ProcessContainer の UI のポリシーが扱う、3 つの操作を表す。",
        en: "Three tiles in a row, each with an icon and a name: windows, clipboard and input injection. They are the three kinds of operation that the UI policy of ProcessContainer controls.",
      }));
      return f;
    },
  },
  divider({
    id: "SB16", slug: "l300-divider",
    title: { ja: "L300：ライフサイクル、Linux、テスト", en: "L300: lifecycles, Linux and tests" },
    caption: { ja: "5 つのラボ：L300-01〜L300-05", en: "L300-01 to L300-05: five labs" },
    tiles: [
      { icon: "log", label: "Learning Mode" },
      { icon: "iterations", label: { ja: "状態の保持", en: "Keep state" } },
      { icon: "container", label: "WSLc" },
      { icon: "server", label: "Linux" },
      { icon: "beaker", label: { ja: "ポリシーのテスト", en: "Policy tests" } },
    ],
    labs: [
      { ja: "L300-01 Learning Mode で最小権限（Windows）", en: "L300-01 Least privilege with Learning Mode (Windows)" },
      { ja: "L300-02 IsolationSession のライフサイクル（Windows）", en: "L300-02 The IsolationSession lifecycle (Windows)" },
      { ja: "L300-03 WSLc で Linux のツールチェーン（WSL 3.0.5 以降の Windows）", en: "L300-03 Linux toolchains with WSLc (Windows, WSL 3.0.5 or later)" },
      { ja: "L300-04 Bubblewrap と LXC（Linux）", en: "L300-04 Bubblewrap and LXC (Linux)" },
      { ja: "L300-05 同じポリシーをすべての OS で（Windows、Linux）", en: "L300-05 One policy on every OS (Windows, Linux)" },
    ],
    desc: {
      ja: "3 列のタイルに、Learning Mode、状態の保持、WSLc、Linux、ポリシーのテストの 5 つが、アイコンと名前で並ぶ。L300 の 5 つのラボで、最小権限、状態を保つコンテナー、Linux のバックエンド、ポリシーのテストを学ぶことを表す。",
      en: "Five tiles in three columns, each with an icon and a name: Learning Mode, keep state, WSLc, Linux and policy tests. The five labs of L300 cover least privilege, containers that keep their state, the Linux backends and tests of a policy.",
    },
  }),
  {
    id: "SB17", slug: "learning-mode-loop", style: "simple", archetype: "simple:flow", target: "slide-artwork",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "記録して読み、許可してから強制する", en: "Record, read, grant, then enforce" }),
        canvas: artwork,
        caption: t({ ja: "変更のたびに block で記録し直し、最後に記録せずに実行する", en: "After each change, record again with block; at the end, run without recording" }),
        description: t({
          ja: "記録が示すのは拒否で、広すぎる許可は示さない。wxc-exec --audit が提案するポリシーは、C:\\Users のようなフォルダーまで許可する。ツールがどこにアクセスするかを見るために使い、ポリシーとしては使わない。",
          en: "A record shows denials, never grants that are too broad. The policy that wxc-exec --audit suggests grants folders such as C:\\Users: use it to see where a tool goes, not as the policy.",
        }),
        sources: [t(guide.lab("L300-01", "learning-mode"))],
      });
      kit.simple.flow(f, {
        steps: [
          { icon: "log", label: t({ ja: "記録する", en: "Record" }) },
          { icon: "file-code", label: t({ ja: "読む", en: "Read" }) },
          { icon: "pencil", label: t({ ja: "許可する", en: "Grant" }) },
          { icon: "shield-lock", label: t({ ja: "強制する", en: "Enforce" }) },
        ],
      });
      f.desc(t({
        ja: "左から右へ、記録する、読む、許可する、強制するの 4 つの箱が矢印でつながる。Learning Mode で拒否を記録し、記録を読んで必要な許可を足し、最後にポリシーを強制して実行することを表す。",
        en: "Four boxes joined by arrows from left to right: record, read, grant and enforce. Learning Mode records the denials; you read the record, add the grants that the tool needs, and finally run it with the policy enforced.",
      }));
      return f;
    },
  },
  divider({
    id: "SB20", slug: "l400-divider",
    title: { ja: "L400：エージェント、資格情報、内部", en: "L400: agents, credentials and internals" },
    caption: { ja: "8 つのラボ：L400-01〜L400-08", en: "L400-01 to L400-08: eight labs" },
    // Eight labs do not fit beside the picture with their hosts after each one, so one sentence gives the hosts.
    // In English it names the labs by number: a lab ID in running text can break at its hyphen at some widths.
    description: {
      ja: "L400-04、L400-07、L400-08 は Windows でしか実行できず、L400-08 には Windows x64 が必要。ほかの 5 つは Windows と Linux で実行できる。",
      en: "Labs 04, 07 and 08 run on Windows only, and lab 08 needs Windows x64. The other five run on Windows and Linux.",
    },
    tiles: [
      { icon: "copilot", label: { ja: "エージェント", en: "Agents" } },
      { icon: "plug", label: { ja: "MCP サーバー", en: "MCP server" } },
      { icon: "key", label: { ja: "資格情報", en: "Credentials" } },
      { icon: "code", label: { ja: "Dev API とソース", en: "Dev API, source" } },
      { icon: "organization", label: { ja: "IT 管理者", en: "IT administrators" } },
      { icon: "cpu", label: { ja: "VM のバックエンド", en: "VM backends" } },
    ],
    labs: [
      { ja: "L400-01 エージェントのツール呼び出し", en: "L400-01 An agent's tool calls" },
      { ja: "L400-02 ローカルの MCP サーバー", en: "L400-02 A local MCP server" },
      { ja: "L400-03 資格情報を守るプロキシ", en: "L400-03 A credential proxy" },
      { ja: "L400-04 Dev JSON API", en: "L400-04 The Dev JSON API" },
      { ja: "L400-05 Copilot の managed settings", en: "L400-05 Copilot managed settings" },
      { ja: "L400-06 ソースからのビルド", en: "L400-06 Build from source" },
      { ja: "L400-07 Windows Sandbox", en: "L400-07 Windows Sandbox" },
      { ja: "L400-08 MicroVM と Hyperlight", en: "L400-08 MicroVM and Hyperlight" },
    ],
    desc: {
      ja: "3 列 2 行の 6 つのタイルに、エージェント、MCP サーバー、資格情報、Dev API とソース、IT 管理者、VM のバックエンドが、アイコンと名前で並ぶ。L400 の 8 つのラボで、エージェントと資格情報を守り、MXC の内部と実験的なバックエンドまで進むことを表す。",
      en: "Six tiles in three columns and two rows, each with an icon and a name: agents, MCP server, credentials, Dev API and source, IT administrators, and VM backends. The eight labs of L400 protect agents and credentials, and go on to the internals of MXC and its experimental backends.",
    },
  }),
  {
    id: "SB25", slug: "wrap-up", style: "simple", archetype: "simple:flow", target: "slide-artwork",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "理解度チェック、片付け、フィードバック", en: "Knowledge checks, clean-up and feedback" }),
        canvas: artwork,
        caption: t({ ja: "理解度チェックには、概念のセットと、レベルごとのセットがある", en: "The knowledge checks have one set for the concepts and one for each level" }),
        description: t({
          ja: "片付けのコマンドは、各ラボの「片付け」の節にある。L300-02 の隠しフォルダーは、管理者が削除する。うまくいかなかったことは、ラボ、手順、ホストとともに集める。",
          en: "Each lab's Clean up section has the commands; an administrator removes the hidden folders of L300-02. Collect what went wrong, with the lab, the step and the host.",
        }),
        sources: [t(guide.facilitator)],
      });
      kit.simple.flow(f, {
        steps: [
          { icon: "checklist", label: t({ ja: "理解度チェック", en: "Knowledge checks" }) },
          { icon: "trash", label: t({ ja: "片付け", en: "Clean up" }) },
          { icon: "comment-discussion", label: t({ ja: "フィードバック", en: "Feedback" }) },
        ],
      });
      f.desc(t({
        ja: "左から右へ、理解度チェック、片付け、フィードバックの 3 つの箱が矢印でつながる。ワークショップを、理解度チェック、ラボが残したものの片付け、フィードバックの順に締めくくることを表す。",
        en: "Three boxes joined by arrows from left to right: knowledge checks, clean up and feedback. The workshop closes with the knowledge checks, then cleans up what the labs left behind, and then collects feedback.",
      }));
      return f;
    },
  },
];
