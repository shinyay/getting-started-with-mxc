import { checkedWorkshops, footer, guide } from "./_shared.mjs";

// Deck B, slide 21: L400-01's agent as a pipeline from the model's choice to the tool result. The outcome is the lab's
// rule for checking a run; the caution keeps the point that only the file policy keeps a secret from the model.
export default [
  {
    id: "SB21", slug: "agent-tool-calls", archetype: "pipeline", anchor: "dark-hub",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "モデルがコマンドを選び、ホストがポリシーを選ぶ", en: "The model chooses each command; the host chooses the policy" }),
        subtitle: t({ ja: "L400-01：Microsoft Copilot SDK で作ったエージェントのシェルのツールを、MXC で封じ込める", en: "L400-01: MXC contains the shell tool of an agent built with the Microsoft Copilot SDK" }),
        footer: footer(checkedWorkshops, t, guide.lab("L400-01", "agent-tool-sandbox")),
      });
      const text = (ja, en) => t({ ja, en });
      const dot = (ja, en) => ({ mark: "dot", text: text(ja, en) });
      kit.pipeline(f, {
        stages: [
          { title: text("モデル", "The model"), role: text("コマンドを選ぶ", "Chooses each command"), icon: "copilot",
            blocks: [{ items: [dot("モード empty：ホストが与えたツールだけ", "Mode empty: only the host's tools")] }] },
          { title: text("ホスト", "The host"), role: text("ポリシーを選ぶ", "Chooses the policy"), icon: "shield-lock",
            blocks: [{ items: [dot("決して許可しないものは断る", "Refuses what it never grants"), dot("残りは人が決める", "A person decides the rest")] }] },
          { title: "MXC", role: text("各コマンドを封じ込める", "Contains each command"), icon: "container",
            blocks: [{ items: [dot("プロセス内のホストは境界ではない", "In-process hosting is no boundary")] }] },
          { title: text("ツールの結果", "Tool result"), role: text("テキストでモデルへ", "Back to the model as text"), icon: "comment",
            blocks: [{ items: [dot("失敗は failure で返す", "Return a failure as failure"), dot("rejected はターンを終えた", "rejected ended the turn")] }] },
        ],
        outcome: { icon: "check-circle", title: text("結果とファイルで\n確かめる", "Check the results and files"), text: text("エージェントの返答ではなく", "Not the agent's reply") },
        caution: {
          title: text("シークレットを守れるのはファイルのポリシーだけ。ツールの結果に入ると、ネットワークでは取り戻せない", "Only the file policy keeps a secret from the model; the network policy cannot take it back"),
        },
      });
      f.desc(t({
        ja: "L400-01 のエージェントで、コマンドが選ばれてから結果がモデルに戻るまでを、左から右への 4 つの段と、右端の成果で示したスライドの図。1 つ目の段はモデルで、コマンドを選ぶ。モード empty では、ホストが与えたツールだけを持つ。2 つ目の段はホストで、ポリシーを選ぶ。決して許可しないものは断り、残りは人が決める。3 つ目の段は MXC で、各コマンドを封じ込める。プロセス内のホストは境界ではない。4 つ目の段はツールの結果で、テキストとしてモデルに戻る。失敗は結果の種類 failure で返し、rejected はエージェントのターンを終わらせた。右端の強調した箱は成果で、エージェントの返答ではなく、ツールの結果とファイルで確かめること。下の赤い帯は、シークレットをモデルから守れるのはファイルのポリシーだけで、ツールの結果に入ると、ネットワークのポリシーでは取り戻せないこと。",
        en: "A slide figure of L400-01's agent, from the choice of a command to the result that goes back to the model, as four stages from left to right and an outcome on the right. Stage 1 is the model, which chooses each command; with the mode empty, it has only the tools that the host gives it. Stage 2 is the host, which chooses the policy: it refuses what it never grants, and a person decides the rest. Stage 3 is MXC, which contains each command: in-process hosting is no boundary. Stage 4 is the tool result, which goes back to the model as text: a failure is returned with the result type failure, and rejected ended the agent's turn. The highlighted box on the right is the outcome: check the tool results and the files, not the agent's reply. A red band at the bottom says that only the file policy keeps a secret from the model: once a secret is in a tool result, the network policy cannot take it back.",
      }));
      return f;
    },
  },
];
