import { checkedGuides06, footerGroups } from "./_shared.mjs";

// Reference: the backend matrix at a glance. Rows are the ten backends of MXC v1.3.0, stable first; the columns say
// where each one runs, which contracts accept it, whether it has lifecycle operations, and whether this guide ran it.
// A mark in a contract column says whether that contract accepts the backend in any request; the lifecycle column
// marks the backends whose provision requests the contracts accept, and says "one-shot only" or "lifecycle only" for
// the rest. The guide's own runs come from the labs' verification records.
export default [
  {
    id: "R01", slug: "backend-contracts", archetype: "matrix", anchor: "none",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "安定版の契約で使えるのは 6 つのバックエンドで、残りの 4 つには 1.1.0-alpha が要る", en: "The stable contract reaches six backends; the other four need 1.1.0-alpha" }),
        subtitle: t({ ja: "MXC v1.3.0 の 10 のバックエンドについて、動く場所、受け付ける契約、ライフサイクル、このガイドでの実行を示す", en: "The ten backends of MXC v1.3.0: where they run, which contracts accept them, lifecycles, and this guide's runs" }),
        footer: footerGroups(checkedGuides06, t,
          { ja: "microsoft/mxc v1.3.0 の src/mxc-sdk/src/core の mxc_engine/backend_registry.rs と mxc_contract（one_shot.rs、state_aware/provision/containment.rs）", en: "microsoft/mxc v1.3.0 src/mxc-sdk/src/core: mxc_engine/backend_registry.rs, mxc_contract (one_shot.rs, state_aware/provision/containment.rs)" },
          { ja: "docs/schema.md と、docs/backends の各バックエンドのページ", en: "docs/schema.md; the backend pages under docs/backends" },
          { ja: "本ガイドのラボの検証の記録（2026-12-23 から 2026-12-26）", en: "this guide's lab verification records (2026-12-23 to 2026-12-26)" }),
      });
      const text = (ja, en) => t({ ja, en });
      const oneShot = text("ワンショットだけ", "One-shot only");
      const ran = text("実行した", "Ran");
      const notRun = text("実行していない", "Not run");
      kit.matrix(f, {
        labelWidth: 212,
        asideWidth: 320,
        header: "quiet",
        marks: { yes: text("受け付ける", "Accepted"), no: text("受け付けない", "Not accepted") },
        columns: [
          { title: text("動く場所", "Runs on") },
          { title: text("安定版 1.0.0", "Stable 1.0.0"), sub: text("0.9.0-alpha も同じ", "Same in 0.9.0-alpha") },
          { title: text("開発用", "Development"), sub: "1.1.0-alpha" },
          { title: text("ライフサイクル", "Lifecycle") },
          { title: text("このガイドでの実行", "Run by this guide") },
        ],
        rows: [
          { label: "ProcessContainer", cells: ["Windows 11", "yes", "yes", oneShot, ran] },
          { label: "IsolationSession", cells: ["Windows 11", "yes", "yes", "yes", ran] },
          { label: "WSLc", cells: [text("Windows（WSL）", "Windows, with WSL"), "yes", "yes", "yes", ran] },
          { label: "Bubblewrap", cells: ["Linux", "yes", "yes", oneShot, ran] },
          { label: "LXC", cells: ["Linux", "yes", "yes", oneShot, text("CI だけ、sudo で", "CI only, with sudo")] },
          { label: "Seatbelt", cells: [text("macOS 15 以降", "macOS 15 or later"), "yes", "yes", oneShot, notRun] },
          { label: "Windows Sandbox", cells: ["Windows", "no", "yes", "yes", ran] },
          { label: "MicroVM (NVX)", cells: ["Windows x64", "no", "yes", "yes", ran] },
          { label: "Hyperlight", cells: [text("Windows、Linux（x64）", "Windows, Linux (x64)"), "no", "yes", oneShot, text("Windows だけ", "Windows only")] },
          { label: "W365 for Agents", cells: [text("クラウド PC", "Cloud PC"), "no", "yes", text("ライフサイクルだけ", "Lifecycle only"), notRun] },
        ],
        highlight: [
          { rows: [6, 9], columns: [1, 1], tone: "stop", note: 1 },
          { rows: [1, 2], columns: [3, 3], note: 2 },
        ],
        notes: [
          { title: text("使えるのは 1.1.0-alpha だけ", "Only in 1.1.0-alpha"),
            text: text("実験的な 4 つには、変わる可能性がある 1.1.0-alpha と、\n実行時の明示的な\n許可が要る。\n本番の設定には\n安定版を使う", "The experimental four need 1.1.0-alpha, which may change, and explicit authorization when they run.\nUse the stable contract for production configs") },
          { title: text("安定版でライフサイクルを持つのは 2 つ", "Two stable backends have a lifecycle"),
            text: text("IsolationSession と WSLc。ほかの 4 つが受け付けるのは、ワンショットのリクエストだけ", "IsolationSession and WSLc; the other four take one-shot requests only") },
        ],
      });
      f.desc(t({
        ja: "MXC v1.3.0 の 10 のバックエンドを行に、動く場所、受け付ける契約、ライフサイクル、このガイドでの実行を列に並べた表。バックエンドのレジストリにはもう 1 つ vm があるが、これはインテントなので行に入れていない。契約の列とライフサイクルの列では、チェックの印が受け付ける、× の印が受け付けないを表す。最初の 6 行は安定版のバックエンドで、ProcessContainer（Windows 11）、IsolationSession（Windows 11）、WSLc（Windows、WSL を使う）、Bubblewrap（Linux）、LXC（Linux）、Seatbelt（macOS 15 以降）。6 つとも、安定版の契約 1.0.0（0.9.0-alpha も同じ）と開発用の契約 1.1.0-alpha の両方が受け付ける。ライフサイクルの列で受け付けるのは IsolationSession と WSLc だけで、ほかの 4 つは「ワンショットだけ」。この 2 つのセルを囲んだ枠の注 2 は、安定版でライフサイクルを持つのは IsolationSession と WSLc の 2 つで、ほかの 4 つが受け付けるのはワンショットのリクエストだけと書く。最後の 4 行は実験的なバックエンドで、Windows Sandbox（Windows）、MicroVM (NVX)（Windows x64）、Hyperlight（Windows と Linux、x64）、W365 for Agents（クラウド PC）。4 つとも安定版の契約は受け付けず、受け付けるのは 1.1.0-alpha だけ。ライフサイクルの列は、Windows Sandbox と MicroVM が受け付ける、Hyperlight が「ワンショットだけ」、W365 for Agents が「ライフサイクルだけ」。この 4 行の安定版の列を囲んだ、止めることを表す枠の注 1 は、使えるのは 1.1.0-alpha だけで、実験的な 4 つには変わる可能性がある 1.1.0-alpha と、実行時の明示的な許可が要り、本番の設定には安定版を使うと書く。このガイドでの実行の列は、ProcessContainer、IsolationSession、WSLc、Bubblewrap、Windows Sandbox、MicroVM が「実行した」、LXC が「CI だけ、sudo で」、Hyperlight が「Windows だけ」、Seatbelt と W365 for Agents が「実行していない」。",
        en: "A table with the ten backends of MXC v1.3.0 in rows, and where they run, which contracts accept them, their lifecycle and this guide's runs in columns. The backend registry has one more entry, vm, which is an intent and so has no row. In the contract and lifecycle columns, a check means accepted and a cross means not accepted. The first six rows are the stable backends: ProcessContainer (Windows 11), IsolationSession (Windows 11), WSLc (Windows, with WSL), Bubblewrap (Linux), LXC (Linux) and Seatbelt (macOS 15 or later). The stable contract 1.0.0, like 0.9.0-alpha, and the development contract 1.1.0-alpha both accept all six. In the lifecycle column, only IsolationSession and WSLc are accepted, and the other four are one-shot only; an outline and note 2 around these two cells say that two stable backends have a lifecycle, IsolationSession and WSLc, and that the other four take one-shot requests only. The last four rows are the experimental backends: Windows Sandbox (Windows), MicroVM (NVX) (Windows x64), Hyperlight (Windows and Linux, x64) and W365 for Agents (a Cloud PC). The stable contract accepts none of them; only 1.1.0-alpha does. For the lifecycle, Windows Sandbox and MicroVM are accepted, Hyperlight is one-shot only and W365 for Agents is lifecycle only. An outline marked as a stop, with note 1, surrounds the stable column of these four rows: they are only in 1.1.0-alpha; the experimental four need 1.1.0-alpha, which may change, and explicit authorization when they run, and production configs should use the stable contract. In the column for this guide's runs, ProcessContainer, IsolationSession, WSLc, Bubblewrap, Windows Sandbox and MicroVM were run; LXC was run in CI only, with sudo; Hyperlight on Windows only; Seatbelt and W365 for Agents were not run.",
      }));
      return f;
    },
  },
];
