import { checkedWorkshops, footer } from "./_shared.mjs";

// Deck B, slide 3: the 21 labs as four steps, with the number of labs and the sum of the labs' own times in each level.
// The L400 time leaves out the first Rust builds, which the caution names.
export default [
  {
    id: "SB03", slug: "levels", archetype: "stairs", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "21 のラボを、4 つのレベルで上がる", en: "21 labs in four levels" }),
        subtitle: t({ ja: "レベルごとのラボの数と、ラボの README にある時間の合計", en: "The number of labs in each level, and the sum of the times in their READMEs" }),
        footer: footer(checkedWorkshops, t, { ja: "本ガイドの workshops/README.ja.md と各ラボの README.ja.md", en: "This guide's workshops/README.md and each lab's README.md" }),
      });
      const text = (ja, en) => t({ ja, en });
      kit.stairs(f, {
        steps: [
          { label: "L100", level: text("3 ラボ、105 分", "3 labs, 105 min"), title: text("はじめの一歩", "A first look"),
            blocks: [{ text: text("wxc-exec、Copilot のサンドボックス、SDK", "wxc-exec, Copilot's sandbox, an SDK") }] },
          { label: "L200", level: text("5 ラボ、250 分", "5 labs, 250 min"), title: text("ポリシーと実行", "Policies, runs"),
            blocks: [{ text: text("ファイル、ネットワーク、UI、実行のしかた、実行前の確認", "Files, network, UI, ways to run, pre-run checks") }] },
          { label: "L300", level: text("5 ラボ、240 分", "5 labs, 240 min"), title: text("状態、Linux、テスト", "State, Linux, tests"),
            blocks: [{ text: text("Learning Mode、IsolationSession、WSLc、Linux のバックエンド、ポリシーのテスト", "Learning Mode, IsolationSession, WSLc, Linux backends, policy tests") }] },
          { label: "L400", level: text("8 ラボ、430 分", "8 labs, 430 min"), title: text("エージェントと内部", "Agents, internals"),
            blocks: [{ text: text("エージェント、MCP、資格情報、Dev API、管理された設定、ソース、VM のバックエンド", "Agents, MCP, credentials, Dev API, managed settings, source, VM backends") }] },
        ],
        caution: {
          tone: "neutral",
          title: text("L400 の時間には、Rust の最初のビルドを含めていない", "The L400 time leaves out the first Rust builds"),
          text: text("SDK のラボは、TypeScript、C#、Rust のどれか 1 つで進められる", "Each SDK lab works in TypeScript, C# or Rust; pick one language"),
        },
      });
      f.desc(t({
        ja: "21 のラボを、左から右へ上がる 4 つの段で示したスライドの図。各段に、レベル、ラボの数、ラボの README にある時間の合計、内容を書いた。L100 ははじめの一歩で、3 ラボ、105 分。wxc-exec、Copilot のサンドボックス、SDK。L200 はポリシーと実行で、5 ラボ、250 分。ファイル、ネットワーク、UI、実行のしかた、実行前の確認。L300 は状態、Linux、テストで、5 ラボ、240 分。Learning Mode、IsolationSession、WSLc、Linux のバックエンド、ポリシーのテスト。いちばん上の L400 はエージェントと内部で、8 ラボ、430 分。エージェント、MCP、資格情報、Dev API、管理された設定、ソース、VM のバックエンド。下の帯は、L400 の時間には Rust の最初のビルドを含めていないこと、SDK のラボは TypeScript、C#、Rust のどれか 1 つで進められること。",
        en: "A slide figure of the 21 labs as four steps that rise from left to right. Each step gives the level, the number of labs, the sum of the times in their READMEs, and the topics. L100, a first look: 3 labs, 105 minutes; wxc-exec, Copilot's sandbox and an SDK. L200, policies and runs: 5 labs, 250 minutes; files, network, UI, ways to run and pre-run checks. L300, state, Linux and tests: 5 labs, 240 minutes; Learning Mode, IsolationSession, WSLc, the Linux backends and policy tests. The top step, L400, agents and internals: 8 labs, 430 minutes; agents, MCP, credentials, the Dev API, managed settings, the source and the VM backends. A band at the bottom says that the L400 time leaves out the first Rust builds, and that each SDK lab works in TypeScript, C# or Rust, so participants pick one language.",
      }));
      return f;
    },
  },
];
