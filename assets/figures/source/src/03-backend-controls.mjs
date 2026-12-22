import { footer } from "./_shared.mjs";

// Doc 03: what each backend can enforce, following the guide's table in doc 03. The first column says what isolates
// the workload; the other three say which parts of a policy the backend enforces. A red cross means that the backend
// rejects a request that specifies that part; short text marks the cells that are neither a mark nor a rejection, such as
// a policy that is not enforced or a fixed network posture. IsolationSession is a strong boundary without MXC filtering.
export default [
  {
    id: "F03", slug: "backend-controls", archetype: "matrix", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "境界が強いほど、制御できることが多いわけではない", en: "A stronger boundary does not mean more control" }),
        subtitle: t({ ja: "MXC v1.3.0 のバックエンドのうち 9 つについて、ポリシーのどの部分を強制できるかを示す", en: "Which parts of a policy nine of the backends in MXC v1.3.0 can enforce" }),
        footer: footer(t,
          { ja: "本ガイドの docs/ja/03-choosing-containment.md の表「各バックエンドが強制できること」と、その出典（microsoft/mxc v1.3.0 の docs/schema.md と docs/backends の各ガイド）", en: "This guide's docs/en/03-choosing-containment.md, table \"What each backend can enforce\", and its sources (microsoft/mxc v1.3.0 docs/schema.md and the guides in docs/backends)" },
          { ja: "UI は 2026-12-21 に Bubblewrap と Hyperlight で確認", en: "UI checked on Bubblewrap and Hyperlight on 2026-12-21" }),
      });
      const text = (ja, en) => t({ ja, en });
      const notEnforced = text("強制しない", "Not enforced");
      kit.matrix(f, {
        labelWidth: 210,
        asideWidth: 350,
        marks: { yes: text("強制する", "Enforced"), maybe: text("一部か条件つき", "Partly or conditional"), no: text("指定すると拒否", "Rejected if specified") },
        columns: [
          { title: text("境界", "Boundary") },
          { title: text("ファイル", "Files") },
          { title: text("ネットワーク", "Network") },
          { title: text("UI", "UI") },
        ],
        rows: [
          { label: "ProcessContainer", cells: [text("Windows のプロセス", "Process on Windows"), "maybe", "yes", "yes"] },
          { label: "IsolationSession", cells: [text("別ユーザーのセッション", "Separate Windows user and session"), "no", text("すべて許可が必須", "Must allow all"), "no"] },
          { label: "WSLc", cells: [text("WSL VM 内のコンテナー", "Container in a WSL VM"), "maybe", "maybe", "no"] },
          { label: "Bubblewrap", cells: [text("Linux のプロセス", "Process on Linux"), "maybe", "maybe", notEnforced] },
          { label: "LXC", cells: [text("Linux のコンテナー", "Container on Linux"), "yes", "maybe", notEnforced] },
          { label: "Seatbelt", cells: [text("macOS のプロセス", "Process on macOS"), "yes", "maybe", "yes"] },
          { label: "Windows Sandbox", cells: [text("Windows の VM", "Windows VM"), "maybe", text("外部との通信を遮断\n（指定すると拒否）", "External traffic blocked\n(rejected if specified)"), text("ライフサイクルで拒否\n（ほかは記載なし）", "Rejected in lifecycle\n(else undocumented)")] },
          { label: "MicroVM (NVX)", cells: [text("Windows x64 上の\nLinux のマイクロ VM", "Linux micro-VM on a\nWindows x64 host"), "maybe", "maybe", "no"] },
          { label: "Hyperlight", cells: [text("マイクロ VM\n（Windows、Linux）", "Micro-VM (Windows, Linux)"), "maybe", text("ネットワークなし\n（指定すると拒否）", "No network\n(rejected if specified)"), notEnforced] },
        ],
        highlight: [
          { rows: [1, 1], columns: [1, 3], tone: "stop", note: 1 },
          { rows: [3, 4], columns: [3, 3], note: 2 },
          { rows: [6, 8], columns: [0, 3], note: 3 },
        ],
        notes: [
          { title: text("IsolationSession は境界だけを作る", "IsolationSession only adds a boundary"),
            text: text("ファイル、ネットワーク、UI は MXC で制限できない", "MXC cannot restrict its files, network or UI") },
          { title: text("Bubblewrap と LXC は UI を制限しない", "Bubblewrap and LXC do not restrict the UI"),
            text: text("Bubblewrap は ui の有無に\nかかわらずエラーなく動いた\n（2026-12-21 に確認）", "On 2026-12-21, Bubblewrap ran without an error with or without a ui section") },
          { title: text("実験的なバックエンド（表の 3 つ）", "Experimental backends in this table"),
            text: text("契約 1.1.0-alpha と明示的な許可が必要。本番には使わない", "Need the 1.1.0-alpha contract and explicit authorization; not for production use") },
        ],
      });
      f.desc(t({
        ja: "境界が強いバックエンドほど、ポリシーで制御できることが多いわけではないことを示す表。MXC v1.3.0 のバックエンドのうち 9 つを行に、境界（何がワークロードを分けるか）と、強制できるポリシー（ファイル、ネットワーク、UI）を列に並べた。印は、チェックが強制する、? が一部か条件つき、赤い × が指定すると拒否。印で表せないセルは文で書いた。ProcessContainer（Windows のプロセス）は、ファイルが一部か条件つきで、ネットワークと UI を強制する。IsolationSession（専用のセッションを持つ、別の Windows のユーザーアカウント）は、ファイルや UI の節を指定すると拒否し、ネットワークはすべて許可が必須。この行を赤い枠と注 1 で囲み、IsolationSession は境界だけを作り、ファイル、ネットワーク、UI は MXC で制限できないと書いた。WSLc（WSL VM 内のコンテナー）は、ファイルとネットワークが一部か条件つきで、UI は指定すると拒否。Bubblewrap（Linux のプロセス）は、ファイルが一部か条件つきで、読み取り専用でバインドした場所の下にある、存在しないパスを拒否するには、bwrap 0.11.0 以降と、特権なしで使える OverlayFS が要る。ネットワークも一部か条件つきで、UI は強制しない。LXC（Linux のコンテナー）は、ファイルを強制し、ネットワークは一部か条件つき、UI は強制しない。Bubblewrap と LXC の UI を囲む枠と注 2 に、この 2 つは UI を制限せず、Bubblewrap は ui の有無にかかわらずエラーなく動いた（2026-12-21 に確認）と書いた。Seatbelt（macOS のプロセス）は、ファイルと UI を強制し、ネットワークは一部か条件つき。表に載せた実験的な 3 つのバックエンドを、枠と注 3 で囲んだ。Windows Sandbox（Windows の VM）は、ファイルが一部か条件つきで、外部との通信を遮断し、ネットワークの節を指定すると拒否する。UI は、ライフサイクルの操作では ui の節を拒否し、作成して実行する場合については記載がない。MicroVM (NVX)（Windows x64 上の Linux のマイクロ VM）は、ファイルとネットワークが一部か条件つきで、UI は指定すると拒否。Hyperlight（Windows と Linux のマイクロ VM）は、ファイルが一部か条件つき、ネットワークはなく指定すると拒否、UI は強制しない。注 3 には、契約 1.1.0-alpha と明示的な許可が必要で、本番には使わないと書いた。列の見出しを強調した。",
        en: "A table showing that a backend with a stronger boundary does not necessarily give more control through policy. The rows are nine of the backends in MXC v1.3.0. The columns are the boundary, which is what isolates the workload, and the parts of a policy the backend can enforce: files, network and UI. A check means enforced, a question mark means partly or conditional, and a red cross means that a request that specifies it is rejected. Cells that no mark describes are written as text. ProcessContainer (a process on Windows) enforces files partly or with conditions, and enforces the network and the UI. IsolationSession (a separate Windows user and session) rejects a filesystem or UI section and must allow all network traffic; a red outline and note 1 say that IsolationSession only adds a boundary, and that MXC cannot restrict its files, network or UI. WSLc (a container in a WSL VM) enforces files and network partly or with conditions, and rejects UI if specified. Bubblewrap (a process on Linux) enforces files partly or with conditions: denying a path that does not exist beneath a read-only bind needs bwrap 0.11.0 or later and unprivileged OverlayFS. It also enforces the network partly or with conditions, and does not enforce the UI. LXC (a container on Linux) enforces files, enforces the network partly or with conditions, and does not enforce the UI. An outline around the UI cells of Bubblewrap and LXC and note 2 say that these two do not restrict the UI, and that on 2026-12-21 Bubblewrap ran without an error with or without a ui section. Seatbelt (a process on macOS) enforces files and UI, and the network partly or with conditions. The three experimental backends in this table are outlined together with note 3. Windows Sandbox (a Windows VM) enforces files partly or with conditions; external traffic is blocked and a network section is rejected; lifecycle calls reject a ui section, and the guide does not say what create-and-run does with one. MicroVM (NVX) (a Linux micro-VM on a Windows x64 host) enforces files and network partly or with conditions, and rejects UI if specified. Hyperlight (a micro-VM on Windows and Linux) enforces files partly or with conditions, has no network and rejects a network section, and does not enforce the UI. Note 3 says they need the 1.1.0-alpha contract and explicit authorization, and are not for production use. The column headers are highlighted.",
      }));
      return f;
    },
  },
];