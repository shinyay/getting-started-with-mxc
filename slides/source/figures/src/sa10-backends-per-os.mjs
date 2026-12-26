import { checked, footer, guide } from "./_shared.mjs";

// Deck A, slide 10: doc 03's table "Types of containment" as columns per OS. The process intent selects the first row
// on each host; the other rows are chosen by name. The caution keeps the condition of the experimental row.
export default [
  {
    id: "SA10", slug: "backends-per-os", archetype: "columns", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "OS ごとに既定のバックエンドがあり、ほかは選んで使う", en: "Each OS has a default backend; the others are a choice" }),
        subtitle: t({ ja: "MXC v1.3.0 のバックエンド。process を指定すると、OS ごとに 1 行目が選ばれる", en: "The backends of MXC v1.3.0. The process intent selects the first row on each OS" }),
        footer: footer(checked, t, guide.doc03),
      });
      const text = (ja, en) => t({ ja, en });
      const none = text("なし", "None");
      kit.columns(f, {
        labelWidth: 380,
        columns: [
          { title: "Windows", tone: "windows", icon: "device-desktop" },
          { title: "Linux", tone: "linux", icon: "terminal" },
          { title: "macOS", tone: "macos", icon: "device-desktop" },
        ],
        rows: [
          { label: text("プロセスの分離（既定）", "Process isolation (default)"),
            cells: [[{ text: "ProcessContainer", weight: 700 }], [{ text: "Bubblewrap", weight: 700 }], [{ text: "Seatbelt", weight: 700 }]] },
          { label: text("セッションの分離", "Session isolation"), cells: ["IsolationSession", none, none] },
          { label: text("独自のルートファイルシステム", "Own root filesystem"), cells: ["WSLc", "LXC", none] },
          { label: text("VM（実験的）", "VM (experimental)"), cells: [text("Windows Sandbox、\nMicroVM、Hyperlight", "Windows Sandbox,\nMicroVM, Hyperlight"), "Hyperlight", none] },
        ],
        caution: {
          title: text("実験的なバックエンドには、契約 1.1.0-alpha と明示的な許可が要る。本番には使わない", "Experimental backends need the 1.1.0-alpha contract and explicit authorization; not for production"),
        },
      });
      f.desc(t({
        ja: "MXC v1.3.0 のバックエンドを、列に OS（Windows、Linux、macOS）、行に封じ込めの種類を置いて並べたスライドの図。プロセスの分離（既定）は、Windows が ProcessContainer、Linux が Bubblewrap、macOS が Seatbelt。セッションの分離は Windows の IsolationSession だけ。独自のルートファイルシステムを持つものは、Windows が WSLc、Linux が LXC で、macOS にはない。VM（実験的）は、Windows が Windows Sandbox、MicroVM（NVX）、Hyperlight、Linux が Hyperlight で、macOS にはない。process を指定すると、OS ごとに 1 行目のバックエンドが選ばれる。下の赤い帯は、実験的なバックエンドには契約 1.1.0-alpha と明示的な許可が要り、本番には使わないという注意。",
        en: "A slide figure of the backends of MXC v1.3.0, with the OS in columns (Windows, Linux and macOS) and the type of containment in rows. Process isolation (the default): ProcessContainer on Windows, Bubblewrap on Linux and Seatbelt on macOS. Session isolation: IsolationSession on Windows only. Its own root filesystem: WSLc on Windows and LXC on Linux, none on macOS. VM (experimental): Windows Sandbox, MicroVM (NVX) and Hyperlight on Windows, Hyperlight on Linux, none on macOS. The process intent selects the first row's backend on each OS. A red band at the bottom says that the experimental backends need the 1.1.0-alpha contract and explicit authorization, and are not for production.",
      }));
      return f;
    },
  },
];
