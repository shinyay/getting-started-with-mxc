import { checkedWorkshops, footer } from "./_shared.mjs";

// Deck B, slide 5: the facilitator guide's "Prepare" as three rounds. Each stage holds what to do and one measured
// number from the labs' verification records; the caution keeps the guide's warning about a busy CPU.
export default [
  {
    id: "SB05", slug: "prepare", archetype: "pipeline", anchor: "dark-hub",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "準備は 3 回：数週間前、1 週間前、前日", en: "Prepare in three rounds: weeks, a week and a day before" }),
        subtitle: t({ ja: "時間のかかることを、当日より前に済ませる。数字は、このガイドを作った PC での記録", en: "Do what takes long before the day. The numbers come from the PC used for this guide" }),
        footer: footer(checkedWorkshops, t, { ja: "本ガイドの workshops/facilitator-guide.ja.md の「準備する」と、各ラボの検証の記録", en: "This guide's workshops/facilitator-guide.en.md, \"Prepare\", and the labs' verification records" }),
      });
      const text = (ja, en) => t({ ja, en });
      kit.pipeline(f, {
        stages: [
          { title: text("数週間前", "Weeks before"), role: text("PC を確かめる", "Check the PCs"), icon: "checklist",
            blocks: [
              { items: [{ mark: "dot", text: text("readiness.mjs はホストを読むだけ", "readiness.mjs only reads the host") }] },
              { items: [{ mark: "dot", text: text("報告は <user> と <computer> で表示", "Reports show <user> and <computer>") }] },
              { items: [{ mark: "dot", text: text("VM の PC には入れ子の仮想化が要る", "VMs need nested virtualization") }] },
            ] },
          { title: text("1 週間前", "A week before"), role: text("入れて、ビルドする", "Install and build"), icon: "package",
            blocks: [
              { items: [{ mark: "dot", text: text("L400-01 の Rust の初回ビルド：WSL 2 で 24 分 38 秒", "First Rust build of L400-01: 24 min 38 s in WSL 2") }] },
              { items: [{ mark: "dot", text: text("L400-06 は約 6 GB の空きが要る", "L400-06 needs about 6 GB free") }] },
              { items: [{ mark: "dot", text: text("Windows は rust-labs-windows で代えられる", "On Windows, use rust-labs-windows") }] },
            ] },
          { title: text("前日", "The day before"), role: text("リハーサル", "Dry run"), icon: "beaker",
            blocks: [
              { items: [{ mark: "dot", text: text("PC の種類ごとに node verify.mjs", "node verify.mjs on each kind of PC") }] },
              { items: [{ mark: "dot", text: text("チェックごとに PASS、FAIL、SKIP", "PASS, FAIL or SKIP per check") }] },
              { items: [{ mark: "dot", text: text("L400-01 の verify は Windows で 601 秒", "L400-01's verify: 601 s on Windows") }] },
            ] },
        ],
        outcome: { icon: "check-circle", title: text("当日はラボに集中", "The day goes to the labs") },
        caution: {
          title: text("CPU が 95〜100% のときは、ふだん通るチェックも落ちた", "With the CPU at 95 to 100%, checks that pass at other times failed"),
          text: text("当日は重いプログラムを閉じ、ほかのジョブを止める", "On the day, close heavy programs and pause other jobs"),
        },
      });
      f.desc(t({
        ja: "ワークショップの準備を、左から右への 3 つの段で示したスライドの図。数字は、このガイドを作った PC での記録。数週間前は PC を確かめる段。readiness.mjs はホストを読むだけで、報告はユーザー名とコンピューター名の代わりに <user> と <computer> と表示する。VM の PC には入れ子の仮想化が要る。1 週間前は入れてビルドする段。L400-01 の Rust の初回ビルドは、WSL 2 で 24 分 38 秒かかった。L400-06 は約 6 GB の空きが要る。Windows では、Rust のビルドを CI の成果物 rust-labs-windows で代えられる。前日はリハーサルの段。PC の種類ごとに node verify.mjs を実行すると、チェックごとに PASS、FAIL、SKIP が出る。L400-01 の verify は、Windows で 601 秒かかった。右端の成果は、当日はラボに集中できること。下の赤い帯は、CPU が 95〜100% のときは、ふだん通るチェックも落ちたこと。当日は重いプログラムを閉じ、ほかのジョブを止める。",
        en: "A slide figure of the preparation for a workshop, as three stages from left to right. The numbers come from the PC used for this guide. Weeks before, check the PCs: readiness.mjs only reads the host; its reports show <user> and <computer> instead of the user and computer names; and PCs that are VMs need nested virtualization. A week before, install and build: the first Rust build of L400-01 took 24 minutes 38 seconds in WSL 2; L400-06 needs about 6 GB of free disk; and on Windows the CI artifact rust-labs-windows can replace the Rust builds. The day before, a dry run: run node verify.mjs on each kind of PC, which prints PASS, FAIL or SKIP for each check; L400-01's verify script took 601 seconds on Windows. The outcome on the right is that the day goes to the labs. A red band at the bottom says that with the CPU at 95 to 100%, checks that pass at other times failed, so on the day, close heavy programs and pause other jobs.",
      }));
      return f;
    },
  },
];
