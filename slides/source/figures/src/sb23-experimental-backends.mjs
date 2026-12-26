import { checkedArchitecture, footer, guide } from "./_shared.mjs";

// Deck B, slide 23: architecture 09's comparison of the experimental backends, without Nanvix, which is now only a
// name. The Windows Sandbox network cell uses the wording of its guide's Security Model, as the reference's backend
// matrix does. The caution is the opt-in that all four need.
export default [
  {
    id: "SB23", slug: "experimental-backends", archetype: "matrix", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "実験的なバックエンドには、開発用の契約と明示的な許可が要る", en: "Experimental backends need the development contract and an opt-in" }),
        subtitle: t({ ja: "MXC v1.3.0 の 4 つの実験的なバックエンドと、それを扱うラボ", en: "The four experimental backends of MXC v1.3.0, and the labs that use them" }),
        footer: footer(checkedArchitecture, t,
          { ja: "本ガイドの docs/ja/architecture/09-experimental-backends.md と docs/ja/reference/backend-matrix.md", en: "This guide's docs/en/architecture/09-experimental-backends.md and docs/en/reference/backend-matrix.md" }),
      });
      const text = (ja, en) => t({ ja, en });
      kit.matrix(f, {
        labelWidth: 320,
        columns: [
          { title: text("境界", "Boundary") },
          { title: text("ホストの OS", "Host OS") },
          { title: text("ネットワーク", "Network") },
        ],
        rows: [
          { label: "MicroVM (NVX)", sub: "L400-08", cells: [text("Linux のゲスト VM", "Linux guest VM"), "Windows x64", text("ランタイムが宣言すればルール、プロキシ", "Rules if the runtime declares them; proxy")] },
          { label: "Windows Sandbox", sub: "L400-07", cells: [text("使い捨ての Windows VM", "Disposable Windows VM"), "Windows", text("確立したホストとの接続だけが許可される", "Only the established host connection is permitted")] },
          { label: "Hyperlight", sub: "L400-08", cells: [text("実行ツールのプロセス内のマイクロ VM", "Micro-VM in the executor's process"), text("Windows x64、Linux x86_64", "Windows x64, Linux x86_64"), text("なし。ポリシーは拒否される", "None; a policy is rejected")] },
          { label: "Windows 365 for Agents", sub: text("このガイドでは未実行", "Not run in this guide"), cells: [text("リモートの Cloud PC", "Remote Cloud PC"), text("呼び出し側は Windows、Linux、macOS", "Caller on Windows, Linux or macOS"), text("ローカルのポリシーは拒否される", "Local policy rejected")] },
        ],
        caution: {
          title: text("4 つとも、契約 1.1.0-alpha と明示的な許可が要る", "All four need the 1.1.0-alpha contract and an opt-in"),
          text: text("許可は wxc-exec の --experimental か V1.Dev の JSON API で。型付きの V1 API は許可しない", "Opt in with wxc-exec --experimental or the V1.Dev JSON APIs; the typed V1 APIs never authorize"),
        },
      });
      f.desc(t({
        ja: "MXC v1.3.0 の 4 つの実験的なバックエンドを、行にバックエンド、列に境界、ホストの OS、ネットワークを置いて並べた表。MicroVM（NVX、L400-08）は、Linux のゲスト VM で、ホストは Windows x64。ネットワークは、ランタイムが宣言すればルールとプロキシ。Windows Sandbox（L400-07）は、使い捨ての Windows VM で、ホストは Windows。ネットワークは、確立したホストとの接続だけが許可される。Hyperlight（L400-08）は、実行ツールのプロセス内のマイクロ VM で、ホストは Windows x64 と Linux x86_64。ネットワークはなく、ポリシーは拒否される。Windows 365 for Agents は、このガイドでは実行していない。リモートの Cloud PC で、呼び出し側は Windows、Linux、macOS。ローカルのポリシーは拒否される。列の見出しを強調した。下の赤い帯は、4 つとも契約 1.1.0-alpha と明示的な許可が要ること。許可は wxc-exec の --experimental か V1.Dev の JSON API で行い、型付きの V1 API は許可しない。",
        en: "A table of the four experimental backends of MXC v1.3.0, with the backends in rows and the boundary, the host OS and the network in columns. MicroVM (NVX, L400-08) is a Linux guest VM on Windows x64; its network has rules if the runtime declares them, and a proxy. Windows Sandbox (L400-07) is a disposable Windows VM on Windows; only the established host connection is permitted. Hyperlight (L400-08) is a micro-VM in the executor's process, on Windows x64 and Linux x86_64; it has no network, and a policy is rejected. Windows 365 for Agents, not run in this guide, is a remote Cloud PC, with the caller on Windows, Linux or macOS; a local policy is rejected. The column headers are highlighted. A red band at the bottom says that all four need the 1.1.0-alpha contract and an opt-in, with wxc-exec --experimental or the V1.Dev JSON APIs; the typed V1 APIs never authorize.",
      }));
      return f;
    },
  },
];
