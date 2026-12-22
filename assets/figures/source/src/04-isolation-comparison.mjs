import { footer } from "./_shared.mjs";

// Doc 04: MXC (the process intent) beside a Docker container and standalone Windows Sandbox. This is the guide's own
// comparison, marked as interpretation in the subtitle, and not a ranking: each answers a different question.
export default [
  {
    id: "F04", slug: "isolation-comparison", archetype: "columns", anchor: "none",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "MXC はコンテナーや VM の代わりではなく、ワークロードごとにポリシーを適用する", en: "MXC does not replace containers or VMs; it applies a policy to each workload" }),
        subtitle: t({ ja: "本ガイドによる比較（解釈）で、優劣ではない。何が動くか、何が見えるか、既定のネットワーク、規則を決める人で比べる", en: "This guide's comparison (interpretation), not a ranking: what runs, what it sees, the default network, who sets the rules" }),
        footer: footer(t,
          { ja: "Docker Docs「Networking overview」、Docker Learn「What is a container?」", en: "Docker Docs: Networking overview, Docker Learn: What is a container?" },
          { ja: "Microsoft Learn「Windows Sandbox」「Use and configure Windows Sandbox」「Author and validate an MXC policy」", en: "Microsoft Learn: Windows Sandbox, Use and configure Windows Sandbox, Author and validate an MXC policy" },
          { ja: "microsoft/mxc v1.3.0 の README.md と docs/backends/windows-sandbox/windows-sandbox.md", en: "microsoft/mxc v1.3.0 README.md and docs/backends/windows-sandbox/windows-sandbox.md" }),
      });
      const text = (ja, en) => t({ ja, en });
      kit.columns(f, {
        header: "quiet",
        labelWidth: 200,
        columns: [
          { title: text("Docker のコンテナー", "Docker container"), sub: text("イメージから動かす", "Runs from an image"), icon: "container" },
          { title: text("Windows Sandbox（単体）", "Windows Sandbox (standalone)"), sub: text("使い捨ての Windows の VM", "A disposable Windows VM"), icon: "device-desktop" },
          { title: text("MXC（process インテント）", "MXC (process intent)"), sub: text("各 OS のプロセスのバックエンド", "The process backend on each OS"), icon: "shield-lock" },
        ],
        rows: [
          { label: text("何が動くか", "What runs"), cells: [
            text("イメージにまとめたアプリ", "An app packaged as an image"),
            text("Windows のデスクトップ全体", "A whole Windows desktop"),
            text("ホストのアプリが起動するコマンドやツール", "One command or tool that a host app starts")] },
          { label: text("見えるファイル", "Files it sees"), cells: [
            text("イメージのファイルと、追加したマウント", "The image's filesystem, plus the mounts you add"),
            text("まっさらな Windows と、共有したフォルダー", "A clean Windows, plus folders that you share"),
            text("許可したホスト側のパスと、バックエンドが既定で許可するファイル", "Granted host paths, plus files the backend allows by default")] },
          { label: text("既定のネットワーク", "Network by default"), cells: [
            text("有効。外向きの接続もできる", "Enabled, including outgoing connections"),
            text("有効。.wsb ファイルで無効にできる", "Enabled; a .wsb file can turn it off"),
            text("ポリシーで許可しない限り拒否", "Denied unless the policy grants it")] },
          { label: text("規則を決める人", "Who sets the rules"), cells: [
            text("動かす人。イメージ、オプション、マウントで", "Whoever runs it: image, options and mounts"),
            text("利用者。.wsb の構成ファイルで", "The user, with a .wsb configuration file"),
            text("ホストのアプリが、ワークロードごとに", "The host app, for each workload")] },
          { label: text("MXC との関係", "Relation to MXC"), cells: [
            text("使わない。WSLc と LXC は Docker なしで動く", "Not used; WSLc and LXC run Linux containers without Docker"),
            text("実験的なバックエンド windows_sandbox が使う", "The experimental windows_sandbox backend runs workloads in it"),
            { blocks: [{ pointer: { ref: "F03", text: text("バックエンドごとの違いは図 F03", "How backends differ: Fig. F03") } }] }] },
        ],
      });
      f.desc(t({
        ja: "MXC はコンテナーや VM の代わりではなく、ワークロードごとにポリシーを適用することを示す、本ガイドによる比較（解釈）の表で、優劣ではない。Docker のコンテナー（イメージから動かす）、単体の Windows Sandbox（使い捨ての Windows の VM）、process インテントの MXC（各 OS のプロセスのバックエンド。Windows は ProcessContainer、Linux は Bubblewrap、macOS は Seatbelt）の 3 つを列に並べ、5 つの行で比べた。何が動くかは、Docker がイメージにまとめたアプリ、Windows Sandbox が Windows のデスクトップ全体、MXC がホストのアプリが起動するコマンドやツール。見えるファイルは、Docker がイメージのファイルと追加したマウント、Windows Sandbox がまっさらな Windows と共有したフォルダー、MXC が、許可したホスト側のパスと、バックエンドが既定で許可するファイル。既定のネットワークは、Docker が有効で外向きの接続もでき、Windows Sandbox が有効で .wsb ファイルで無効にでき、MXC はポリシーで許可しない限り拒否。規則を決める人は、Docker が動かす人（イメージ、オプション、マウントで）、Windows Sandbox が利用者（.wsb の構成ファイルで）、MXC がホストのアプリ（ワークロードごとに）。MXC との関係は、Docker は使わず、WSLc と LXC は Docker なしで動く。Windows Sandbox は、実験的なバックエンド windows_sandbox が使う。MXC の列には、バックエンドごとの違いは図 F03 という参照を置いた。",
        en: "A table with this guide's own comparison (interpretation), not a ranking, showing that MXC does not replace containers or VMs but applies a policy to each workload. The three columns are a Docker container (runs from an image), standalone Windows Sandbox (a disposable Windows VM) and MXC with the process intent (the process backend on each OS: ProcessContainer on Windows, Bubblewrap on Linux, Seatbelt on macOS), compared on five rows. What runs: an app packaged as an image, a whole Windows desktop, and one command or tool that a host app starts. Files it sees: the image's filesystem plus the mounts you add, a clean Windows plus folders that you share, and the granted host paths, plus the files that the backend allows by default. Network by default: enabled including outgoing connections, enabled but a .wsb file can turn it off, and denied unless the policy grants it. Who sets the rules: whoever runs it, with the image, options and mounts; the user, with a .wsb configuration file; and the host app, for each workload. Relation to MXC: Docker is not used, and WSLc and LXC run Linux containers without Docker; the experimental windows_sandbox backend runs workloads in Windows Sandbox; the MXC column points to Fig. F03 for how backends differ.",
      }));
      return f;
    },
  },
];
