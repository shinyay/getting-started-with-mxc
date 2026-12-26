import { checked, footer, guide } from "./_shared.mjs";

// Deck A, slide 11: doc 03's table "What each backend can enforce" (figure F03) for the six stable backends. The notes
// keep the two surprises in a band, since numbered matrix notes do not fit the slide profile: IsolationSession only adds a
// boundary, and Bubblewrap and LXC do not restrict the UI. The
// column headers are the dark band; doc 03's advice to check at run time and test both sides goes to the slide's notes.
export default [
  {
    id: "SA11", slug: "backend-controls", archetype: "matrix", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "境界が強いほど、制御できることが多いわけではない", en: "A stronger boundary does not mean more control" }),
        subtitle: t({ ja: "安定版の 6 つのバックエンドが、ポリシーのどの部分を強制できるか", en: "Which parts of a policy the six stable backends can enforce" }),
        footer: footer(checked, t, { ja: "本ガイドの docs/ja/03-choosing-containment.md の表「各バックエンドが強制できること」", en: "This guide's docs/en/03-choosing-containment.md, table \"What each backend can enforce\"" }),
      });
      const text = (ja, en) => t({ ja, en });
      const notEnforced = text("強制しない", "Not enforced");
      kit.matrix(f, {
        labelWidth: 290,
        asideWidth: 300,
        marks: { yes: text("強制する", "Enforced"), maybe: text("一部か条件つき", "Partly or conditional"), no: text("指定すると拒否", "Rejected if set") },
        columns: [
          { title: text("境界", "Boundary") },
          { title: text("ファイル", "Files") },
          { title: text("ネットワーク", "Network") },
          { title: "UI" },
        ],
        rows: [
          { label: "ProcessContainer", cells: [text("Windows のプロセス", "Windows process"), "maybe", "yes", "yes"] },
          { label: "IsolationSession", cells: [text("別のユーザーとセッション", "Separate user, session"), "no", text("すべて許可が必須", "Must allow all"), "no"] },
          { label: "WSLc", cells: [text("WSL VM 内のコンテナー", "Container in WSL VM"), "maybe", "maybe", "no"] },
          { label: "Bubblewrap", cells: [text("Linux のプロセス", "Linux process"), "maybe", "maybe", notEnforced] },
          { label: "LXC", cells: [text("Linux のコンテナー", "Linux container"), "yes", "maybe", notEnforced] },
          { label: "Seatbelt", cells: [text("macOS のプロセス", "macOS process"), "yes", "maybe", "yes"] },
        ],
        highlight: [
          { rows: [1, 1], columns: [1, 3], tone: "stop" },
          { rows: [3, 4], columns: [3, 3] },
        ],
        caution: {
          tone: "neutral",
          title: text("IsolationSession は境界だけで、MXC は何も制限しない。Bubblewrap と LXC は UI を制限しない", "IsolationSession is a boundary only, and MXC filters nothing; Bubblewrap and LXC leave the UI open"),
        },
      });
      f.desc(t({
        ja: "境界が強いバックエンドほど、ポリシーで制御できることが多いわけではないことを示す表。安定版の 6 つのバックエンドを行に、境界と、強制できるポリシー（ファイル、ネットワーク、UI）を列に並べた。印は、チェックが強制する、? が一部か条件つき、赤い × が指定すると拒否。ProcessContainer（Windows のプロセス）は、ファイルが一部か条件つきで、ネットワークと UI を強制する。IsolationSession（別のユーザーとセッション）は、ファイルと UI の節を指定すると拒否し、ネットワークはすべて許可が必須。この行のセルを赤い枠で囲んだ。WSLc（WSL VM 内のコンテナー）は、ファイルとネットワークが一部か条件つきで、UI は指定すると拒否。Bubblewrap（Linux のプロセス）は、ファイルとネットワークが一部か条件つきで、UI は強制しない。LXC（Linux のコンテナー）は、ファイルを強制し、ネットワークは一部か条件つき、UI は強制しない。Bubblewrap と LXC の UI のセルを枠で囲んだ。Seatbelt（macOS のプロセス）は、ファイルと UI を強制し、ネットワークは一部か条件つき。列の見出しを強調した。下の帯は見落としやすいところで、IsolationSession は境界だけで、MXC はファイル、ネットワーク、UI を何も制限しないこと、Bubblewrap と LXC は UI を制限しないこと。",
        en: "A table showing that a backend with a stronger boundary does not necessarily give more control through policy. The rows are the six stable backends; the columns are the boundary and the parts of a policy the backend can enforce: files, network and UI. A check means enforced, a question mark enforced partly or with conditions, and a red cross that a request that sets it is rejected. ProcessContainer (a Windows process) enforces files partly or with conditions, and enforces the network and the UI. IsolationSession (a separate user and session) rejects a file or UI section and must allow all network traffic; its cells have a red outline. WSLc (a container in a WSL VM) enforces files and network partly or with conditions, and rejects UI if specified. Bubblewrap (a Linux process) enforces files and network partly or with conditions, and does not enforce the UI. LXC (a Linux container) enforces files, enforces the network partly or with conditions, and does not enforce the UI. The UI cells of Bubblewrap and LXC are outlined. Seatbelt (a macOS process) enforces files and UI, and the network partly or with conditions. The column headers are highlighted. A band at the bottom says what is easy to miss: IsolationSession is a boundary only, and MXC filters none of its files, network or UI; Bubblewrap and LXC leave the UI open.",
      }));
      return f;
    },
  },
];
