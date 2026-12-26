import { checkedGuides06, footerGroups } from "./_shared.mjs";

// Doc 06: GitHub Copilot as a host app of MXC. The hub is MXC, which powers Copilot's local sandboxing; on the left is
// the host app that decides the policy and the workload that runs in the sandbox, on the right the backend on each OS
// with what Copilot CLI needs there. macOS, the shortest frame, is in the middle, and the frames above and below it have
// the same number of lines, so that its line meets the hub's line at one point. Each frame keeps its heading and text
// together and centres them, so a frame that the column stretches shows no gap under its heading. The caution band is
// part of what the sandbox does not cover, as the doc's summary lists it.
export default [
  {
    id: "F06", slug: "copilot-and-mxc", archetype: "hub", anchor: "dark-hub",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "Copilot がポリシーを決め、MXC が OS ごとのバックエンドで強制する", en: "Copilot decides the policy, and MXC enforces it with each OS's backend" }),
        subtitle: t({ ja: "左はホストアプリとしての Copilot と、サンドボックスで動くもの。右は OS ごとのバックエンドと、その要件", en: "Left: Copilot as the host app, and what runs in the sandbox. Right: the backend on each OS, and what it needs" }),
        footer: footerGroups(checkedGuides06, t,
          { ja: "GitHub Docs「About local sandboxing for GitHub Copilot」「Understanding filesystem policies」「Using local sandboxing」", en: "GitHub Docs: About local sandboxing for GitHub Copilot, Understanding filesystem policies, Using local sandboxing" },
          { ja: "Copilot CLI 1.0.129 の copilot help sandbox", en: "copilot help sandbox in Copilot CLI 1.0.129" },
          { ja: "本ガイドの docs/ja/06-github-copilot-and-mxc.md", en: "this guide's docs/en/06-github-copilot-and-mxc.md" }),
      });
      const text = (ja, en) => t({ ja, en });
      const together = { valign: "middle", bodyAlign: "top" };
      kit.hub(f, {
        hubWidth: 370,
        frameGap: 12,
        center: {
          icon: "shield-lock", title: "MXC", subtitle: text("Copilot のローカルサンドボックスを支える", "Powers Copilot's local sandboxing"),
          blocks: [
            { text: text("既定で拒否する。許可していないパスは、コマンドから使えない", "Deny by default: a command cannot use a path that is not granted") },
            { text: text("別の VM もコンテナーも使わない。分離の方式の中では軽量な側", "No separate VM or container: the lighter-weight end of isolation") },
          ],
        },
        left: [
          { ...together, icon: "copilot", title: text("ホストアプリ：Copilot", "Host app: Copilot"),
            blocks: [
              { text: text("Copilot CLI、Copilot app、VS Code", "Copilot CLI, the Copilot app or VS Code"), weight: 700 },
              { text: text("サンドボックスのプロセスを始める前に、作業ディレクトリ、利用者の設定、組織の managed settings、Copilot 自身による許可からポリシーを決める", "Before each sandboxed process, resolves the policy from the working directory, your settings, managed settings and its own grants") },
              { text: text("/sandbox policy で、実際のポリシーを表示できる", "/sandbox policy shows the effective policy"), role: "label", fill: "sub" },
            ] },
          { ...together, icon: "terminal", title: text("ワークロード", "Workload"),
            blocks: [{ bullets: [
              text("シェルのコマンドとそれが起動するプログラム", "A shell command and the programs it starts"),
              text("ファイルの検索", "File searches"),
              text("既定では、ローカルの MCP\u00a0サーバーと LSP サーバーも", "By default, also local MCP and LSP servers"),
            ] }] },
        ],
        right: [
          { ...together, icon: "device-desktop", tone: "windows", title: text("Windows：ProcessContainer", "Windows: ProcessContainer"),
            blocks: [{ text: text("BaseContainer を使う。Windows 11 25H2 なら KB5124010 以降、26H1 なら KB5124006 以降。GitHub Docs は 26H2 を挙げていない", "With BaseContainer: Windows\u00a011 25H2 with KB5124010 or later, or 26H1 with KB5124006 or later. GitHub Docs do not list 26H2") }] },
          { ...together, icon: "device-desktop", title: text("macOS：Seatbelt", "macOS: Seatbelt"),
            blocks: [{ text: text("macOS 15（Sequoia）以降。古い macOS でも止めないが、テストされていない", "macOS 15 (Sequoia) or later. An older macOS is not blocked, but not tested") }] },
          { ...together, icon: "terminal", tone: "linux", title: text("Linux：Bubblewrap", "Linux: Bubblewrap"),
            blocks: [{ text: text("PATH 上の bwrap 0.5.0 以降。既定のネットワークには slirp4netns なども要る。musl ベースは対象外", "bwrap 0.5.0 or later on PATH, plus slirp4netns and more for the default network. Not on musl-based systems") }] },
        ],
        caution: {
          text: text("サンドボックスの対象外のもの（一部）：Copilot の組み込みのファイルツール、リモートの MCP サーバー、マスクしていない環境変数、Windows での直接の接続。Copilot クラウドエージェントとクラウドのセッションは MXC を使わない", "Some of what the sandbox does not cover: Copilot's built-in file tools, remote MCP servers, environment variables you have not masked, and direct connections on Windows. Copilot cloud agent and cloud sessions do not use MXC"),
        },
      });
      f.desc(t({
        ja: "GitHub Copilot のローカルサンドボックスで、Copilot と MXC がどう役割を分けるかを、中央の MXC と左右の 5 つの枠で示した図。中央の強調した箱は MXC で、Copilot のローカルサンドボックスを支える。既定で拒否し、許可していないパスはコマンドから使えない。別の VM もコンテナーも使わず、分離の方式の中では軽量な側にある。左の 1 つ目の枠はホストアプリとしての Copilot で、Copilot CLI、Copilot app、VS Code が当たる。サンドボックスのプロセスを始める前に、作業ディレクトリ、利用者の設定、組織の managed settings、Copilot 自身による許可からポリシーを決める。/sandbox policy で、実際に適用されるポリシーを表示できる。左の 2 つ目の枠はワークロードで、シェルのコマンドとそれが起動するプログラム、ファイルの検索、既定ではローカルの MCP サーバーと LSP サーバーも、サンドボックスで動く。右の 3 つの枠は、上から Windows、macOS、Linux のバックエンドと、Copilot CLI がそこで必要とするもの。Windows は ProcessContainer で、BaseContainer を使い、Windows 11 25H2 なら KB5124010 以降、26H1 なら KB5124006 以降が要る。GitHub Docs は 26H2 を挙げていない。macOS は Seatbelt で、macOS 15（Sequoia）以降。古い macOS でも止めないが、テストされていない。Linux は Bubblewrap で、PATH 上の bwrap 0.5.0 以降と、既定のネットワークのための slirp4netns などが要り、musl ベースのシステムは対象外。下の帯は、サンドボックスの対象外のものの一部で、Copilot の組み込みのファイルツール、リモートの MCP サーバー、マスクしていない環境変数、Windows での直接の接続を挙げている。Copilot クラウドエージェントとクラウドのセッションは MXC を使わない。",
        en: "How Copilot and MXC share the work in GitHub Copilot's local sandboxing, as MXC in the middle and five frames on the left and right. The highlighted box in the middle is MXC, which powers Copilot's local sandboxing. It denies by default, so a command cannot use a path that is not granted, and it uses no separate VM or container: it is at the lighter-weight end of isolation. The first frame on the left is Copilot as the host app: Copilot CLI, the Copilot app or VS Code. Before each sandboxed process, it resolves the policy from the working directory, your settings, your organization's managed settings and its own grants, and /sandbox policy shows the effective policy. The second frame on the left is the workload that runs in the sandbox: a shell command and the programs it starts, file searches and, by default, also local MCP and LSP servers. The three frames on the right are, from top to bottom, the backends on Windows, macOS and Linux, and what Copilot CLI needs there. Windows uses ProcessContainer with BaseContainer, on Windows 11 25H2 with KB5124010 or later, or 26H1 with KB5124006 or later; GitHub Docs do not list 26H2. macOS uses Seatbelt on macOS 15 (Sequoia) or later; an older macOS is not blocked, but not tested. Linux uses Bubblewrap and needs bwrap 0.5.0 or later on PATH, plus slirp4netns and more for the default network; musl-based systems are not supported. A band at the bottom lists some of what the sandbox does not cover: Copilot's built-in file tools, remote MCP servers, environment variables you have not masked, and direct connections on Windows. Copilot cloud agent and cloud sessions do not use MXC.",
      }));
      return f;
    },
  },
];
