import { footer } from "./_shared.mjs";

// Doc 00: the four levels of the guide as stairs. The last step (L400) is the goal and has the dark header.
export default [
  {
    id: "F00", slug: "learning-paths", archetype: "stairs", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "4 つのレベルで、最初の 1 コマンドからエージェントとソースコードまで進む", en: "Four levels lead from a first contained command to agents and source code" }),
        subtitle: t({ ja: "レベルごとにラボがあり、SDK を使うラボは TypeScript、C#、Rust で同じことをする", en: "Each level has its labs, and every SDK lab does the same thing in TypeScript, C# and Rust" }),
        footer: footer(t,
          { ja: "本ガイドの docs/ja/00-learning-paths.md", en: "This guide's docs/en/00-learning-paths.md" },
          { ja: "Microsoft Learn「Containment options and platform support」", en: "Microsoft Learn: Containment options and platform support" }),
      });
      kit.stairs(f, {
        steps: [
          { label: "L100", level: t({ ja: "入門", en: "Basics" }), title: t({ ja: "封じ込めて実行する", en: "Run contained commands" }),
            blocks: [{ bullets: [
              t({ ja: "L100-01 wxc-exec で実行", en: "L100-01 Run with wxc-exec" }),
              t({ ja: "L100-02 GitHub Copilot のローカルサンドボックス", en: "L100-02 GitHub Copilot local sandboxing" }),
              t({ ja: "L100-03 SDK のクイックスタート", en: "L100-03 SDK quickstart" })] }] },
          { label: "L200", level: t({ ja: "実践", en: "Practitioner" }), title: t({ ja: "ポリシーを書く", en: "Write policies" }),
            blocks: [{ bullets: [
              t({ ja: "L200-01〜03 ファイル、ネットワーク、UI", en: "L200-01 to 03 Files, network, UI" }),
              t({ ja: "L200-04 実行のしかた", en: "L200-04 Ways to run" }),
              t({ ja: "L200-05 実行前の確認", en: "L200-05 Checks before you run" })] }] },
          { label: "L300", level: t({ ja: "応用", en: "Advanced" }), title: t({ ja: "最小権限とバックエンドの使い分け", en: "Least privilege and backend differences" }),
            blocks: [{ bullets: [
              t({ ja: "L300-01 Learning Mode", en: "L300-01 Learning Mode" }),
              t({ ja: "L300-02、03 状態の保持、WSLc", en: "L300-02, 03 Keep state, WSLc" }),
              t({ ja: "L300-04 Linux のバックエンド", en: "L300-04 Linux backends" }),
              t({ ja: "L300-05 同じポリシーを各 OS で", en: "L300-05 One policy, every OS" })] }] },
          { label: "L400", level: t({ ja: "エキスパート", en: "Expert" }), title: t({ ja: "エージェント、組織、内部", en: "Agents, organizations, internals" }),
            blocks: [{ bullets: [
              t({ ja: "L400-01〜03 エージェント、MCP、資格情報", en: "L400-01 to 03 Agents, MCP, secrets" }),
              t({ ja: "L400-04、06 開発用 API とソース", en: "L400-04, 06 Dev API and source" }),
              t({ ja: "L400-05 IT 管理者", en: "L400-05 IT administrators" }),
              t({ ja: "L400-07、08 実験的なバックエンド", en: "L400-07, 08 Experimental backends" })] }] },
        ],
        arrow: { label: t({ ja: "各レベルは前のレベルを前提にする。知っていることは飛ばしてよい", en: "Each level builds on the one before; skip what you already know" }) },
        grow: {
          title: t({ ja: "文書", en: "Read alongside" }),
          text: t({ ja: "L100: 01〜05／L200: 09、10／L300: 08、アーキテクチャ／L400: 06、07、13、14", en: "L100: 01 to 05 / L200: 09, 10 / L300: 08, Architecture / L400: 06, 07, 13, 14" }),
        },
        caution: {
          tone: "neutral",
          title: t({ ja: "どのレベルでも、両方を確かめる", en: "At every level, test both sides" }),
          text: t({ ja: "許可したことは成功し、拒否したことは正しい理由で失敗する", en: "What is granted works, and what is denied fails for the right reason" }),
        },
      });
      f.desc(t({
        ja: "本ガイドの 4 つのレベルを、左から右へ上がる階段で示した図。レベルごとにラボがあり、SDK を使うラボは TypeScript、C#、Rust で同じことをする。L100（入門）は封じ込めて実行する段で、L100-01 wxc-exec で実行、L100-02 GitHub Copilot のローカルサンドボックス、L100-03 SDK のクイックスタートのラボがある。L200（実践）はポリシーを書く段で、L200-01〜03 ファイル、ネットワーク、UI、L200-04 実行のしかた、L200-05 実行前の確認。L300（応用）は最小権限とバックエンドの使い分けの段で、L300-01 Learning Mode、L300-02 と 03 状態の保持と WSLc、L300-04 Linux のバックエンド、L300-05 同じポリシーを各 OS で。最後の L400（エキスパート）はゴールで、見出しを強調した。エージェント、組織、内部の段で、L400-01〜03 エージェント、MCP、資格情報、L400-04 と 06 開発用 API とソース、L400-05 IT 管理者、L400-07 と 08 実験的なバックエンド。階段の上の矢印は、各レベルが前のレベルを前提にし、知っていることは飛ばしてよいことを示す。階段の下の右へ広がる帯は、レベルごとに合わせて読む文書で、L100 は 01〜05、L200 は 09 と 10、L300 は 08 とアーキテクチャ、L400 は 06、07、13、14。いちばん下の帯に、どのレベルでも両方を確かめる、つまり許可したことは成功し、拒否したことは正しい理由で失敗することを確かめると書いた。",
        en: "The four levels of this guide as stairs that rise from left to right. Each level has its labs, and every SDK lab does the same thing in TypeScript, C# and Rust. L100, Basics, is about running contained commands, with the labs L100-01 Run with wxc-exec, L100-02 GitHub Copilot local sandboxing and L100-03 SDK quickstart. L200, Practitioner, is about writing policies: L200-01 to 03 on files, network and UI, L200-04 on ways to run and L200-05 on checks before you run. L300, Advanced, is about least privilege and backend differences: L300-01 Learning Mode, L300-02 and 03 on keeping state and WSLc, L300-04 on the Linux backends and L300-05 on one policy for every OS. The last step, L400, Expert, is the goal and has a highlighted header: agents, organizations and internals, with L400-01 to 03 on agents, MCP and secrets, L400-04 and 06 on the development API and the source, L400-05 for IT administrators and L400-07 and 08 on the experimental backends. An arrow above the stairs says that each level builds on the one before and that you can skip what you already know. A band under the stairs that widens to the right lists the documents to read alongside each level: 01 to 05 for L100, 09 and 10 for L200, 08 and the architecture series for L300, and 06, 07, 13 and 14 for L400. A band at the bottom says to test both sides at every level: what is granted works, and what is denied fails for the right reason.",
      }));
      return f;
    },
  },
];
