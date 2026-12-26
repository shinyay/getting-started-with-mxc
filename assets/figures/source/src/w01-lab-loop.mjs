import { checkedWorkshops, footerGroups } from "./_shared.mjs";

// Facilitator guide: the lab loop. Each step of a lab goes clockwise from the top left through four stages: predict,
// run, compare and explain. The hub is the rule that every lab follows, test both sides, with the guide's example of
// the expected reason. Compare points to figure F10 for telling who failed. The neutral band holds what closes each
// lab: node verify.mjs, which checks the allowed and the denied results again. The storyboard plans low density,
// because the material is short: the guide's lab loop and the rule before it.
export default [
  {
    id: "W01", slug: "lab-loop", archetype: "loop", anchor: "dark-hub",
    build({ figure, t, kit, lang }) {
      const f = figure({
        title: t({ ja: "実行する前に結果を予想し、どの結果もポリシーで説明する", en: "Predict each result before the run, then explain it with the policy" }),
        subtitle: t({ ja: "ラボの手順ごとに、左上から時計回りに 4 つの段階を回る。中央は、どのラボも守るルール", en: "For each step of a lab, go through the four stages clockwise from the top left. The middle is the rule that every lab follows" }),
        footer: footerGroups(checkedWorkshops, t,
          { ja: "本ガイドの workshops/facilitator-guide.ja.md（前日、ラボの進め方、ラボごとの注意点、うまくいかないとき）", en: "This guide's workshops/facilitator-guide.en.md (The\u00a0day\u00a0before, The\u00a0lab\u00a0loop, Notes\u00a0for\u00a0each\u00a0lab, When\u00a0something\u00a0fails)" },
          { ja: "docs/ja/03-choosing-containment.md（実行時に確かめ、両方の側をテストする）", en: "docs/en/03-choosing-containment.md (Check at run time, then test both sides)" }),
      });
      const text = (ja, en) => t({ ja, en });
      const sub = (ja, en) => ({ text: text(ja, en), role: "label", fill: "sub" });
      kit.loop(f, {
        width: 460,
        center: {
          icon: "shield-check", width: 460, title: text("両方の側を確かめる", "Test both sides"),
          blocks: [
            { text: text("ポリシーが許可すれば動き、\n拒否すれば想定どおりの理由で失敗すること", "What the policy allows must work, and what it denies must fail for the expected reason") },
            { text: text("読み取りは、ファイルがないからでなく、\nアクセスが拒否されたから失敗すること", "A read must fail because access is denied,\nnot because the file is missing"), fill: "onAnchorSub" },
          ],
        },
        steps: [
          { title: text("予想する", "Predict"), icon: "light-bulb",
            blocks: [
              { text: text("実行する前に、何が起きるかを参加者に尋ねる", "Before the run, ask participants what will happen") },
              sub("許可か拒否か、どのメッセージや終了コードか", "Allowed or denied, with which message or exit code"),
            ] },
          { title: text("実行する", "Run"), icon: "terminal",
            blocks: [
              { text: text("その手順のコマンドを、README のとおりに実行する", "Run the command of the step, as the README gives it") },
              sub("ワークショップの間は、重いプログラムを閉じ、PC のほかのジョブを止めておく", "During the workshop, close heavy programs\nand pause other jobs on the PCs"),
            ] },
          { title: text("比べる", "Compare"), icon: "git-compare", width: lang === "en" ? 472 : undefined, pointer: { ref: "F10", text: text("見分け方は図 F10", "Who failed: Fig. F10") },
            blocks: [
              { text: text("README にある、実際に実行したときの出力と比べる", "Compare with the README's output,\nwhich comes from a real run") },
              sub("時間、ID、パスの違いは想定どおりで、結果の違いは想定外", "Different times, IDs and paths are expected; different results are not"),
              { text: text("違ったら、まず何が失敗したかを見分ける", "If a result differs, first find out who failed") },
            ] },
          { title: text("説明する", "Explain"), icon: "comment",
            blocks: [
              { text: text("手順の後の説明で、結果をポリシーと結び付ける", "With the text after the step, link the result to the policy") },
              sub("リクエストのどの行が許可したか、拒否したか", "Which line of the request allowed or denied it"),
              sub("ラボごとに伝える要点は、「ラボごとの注意点」の表にある", "The point to make for each lab\nis in the table “Notes\u00a0for\u00a0each\u00a0lab”"),
            ] },
        ],
        caution: {
          tone: "neutral",
          icon: "checklist",
          text: text("ラボの最後に、node verify.mjs を実行し、許可された結果と拒否された結果を、もう一度確かめる", "At the end of the lab, run node verify.mjs, which checks the allowed and the denied results again"),
        },
      });
      f.desc(t({
        ja: "ラボの手順ごとの進め方を、中央の強調した箱と、その周りを時計回りに回る 4 つの段階で示した図。中央の箱は、どのラボも守るルール「両方の側を確かめる」で、ポリシーが許可すれば動き、拒否すれば想定どおりの理由で失敗することを確かめる。読み取りは、ファイルがないからでなく、アクセスが拒否されたから失敗しなければならない。左上の 1 つ目の段階は「予想する」で、実行する前に、何が起きるかを参加者に尋ねる。許可か拒否か、どのメッセージや終了コードかである。右上の 2 つ目の段階は「実行する」で、その手順のコマンドを README のとおりに実行する。ワークショップの間は、重いプログラムを閉じ、PC のほかのジョブを止めておく。右下の 3 つ目の段階は「比べる」で、README にある、実際に実行したときの出力と比べる。時間、ID、パスの違いは想定どおりで、結果の違いは想定外。違ったら、まず何が失敗したかを見分ける。見分け方は図 F10 にある。左下の 4 つ目の段階は「説明する」で、手順の後の説明で、結果をポリシーと結び付ける。リクエストのどの行が許可したか、拒否したかである。ラボごとに伝える要点は、ガイドの「ラボごとの注意点」の表にある。4 つ目の段階から 1 つ目の段階へ矢印が戻り、次の手順で同じ順に回る。下の帯は、ラボの最後にすることで、node verify.mjs を実行し、許可された結果と拒否された結果を、もう一度確かめる。",
        en: "How to take each step of a lab, as a highlighted box in the middle and four stages that go round it clockwise. The box in the middle is the rule that every lab follows, “Test both sides”: what the policy allows must work, and what it denies must fail for the expected reason. A read must fail because access is denied, not because the file is missing. The first stage, at the top left, is “Predict”: before the run, ask participants what will happen, allowed or denied, and with which message or exit code. The second stage, at the top right, is “Run”: run the command of the step as the README gives it; during the workshop, close heavy programs and pause other jobs on the PCs. The third stage, at the bottom right, is “Compare”: compare with the README's output, which comes from a real run. Different times, IDs and paths are expected; different results are not. If a result differs, first find out who failed; figure F10 shows how. The fourth stage, at the bottom left, is “Explain”: with the text after the step, link the result to the policy, by the line of the request that allowed or denied it. The point to make for each lab is in the guide's table “Notes for each lab”. An arrow leads from the fourth stage back to the first, for the next step of the lab. A band at the bottom says what to do at the end of the lab: run node verify.mjs, which checks the allowed and the denied results again.",
      }));
      return f;
    },
  },
];
