import { checkedWorkshops, footer } from "./_shared.mjs";

// Deck B, slide 7: the three ways in which a step of a lab ends, from doc 10 "First, find out who failed" (the first
// and third cases) and the denials of L200-01 and L200-02. The backend's own failures are on slide 24.
export default [
  {
    id: "SB07", slug: "three-endings", archetype: "columns", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "手順の終わり方は 3 つ：動く、OS が拒否する、MXC が拒否する", en: "A step ends three ways: it works, the OS denies it, or MXC refuses it" }),
        subtitle: t({ ja: "OS の拒否は OS ごとに見え方が違い、MXC の拒否はどちらの OS でも同じ", en: "A denial by the OS looks different on each OS; a refusal by MXC looks the same" }),
        footer: footer(checkedWorkshops, t, {
          ja: "本ガイドの docs/ja/10-troubleshooting.md、workshops/L200-01-filesystem-policy/README.ja.md、workshops/L200-02-network-policy/README.ja.md",
          en: "This guide's docs/en/10-troubleshooting.md, workshops/L200-01-filesystem-policy/README.md and workshops/L200-02-network-policy/README.md",
        }),
      });
      const text = (ja, en) => t({ ja, en });
      const own = text("コマンド自身の出力", "The command's own output");
      const envelope = text("JSON 1 行、終了コード 1", "One JSON line, exit code 1");
      kit.columns(f, {
        labelWidth: 220,
        columns: [
          { title: text("動く", "It works"), tone: "works", icon: "check-circle" },
          { title: text("OS が拒否する", "The OS denies it"), tone: "stop", icon: "circle-slash" },
          { title: text("MXC が拒否する", "MXC refuses it"), tone: "host", icon: "stop" },
        ],
        rows: [
          { label: text("いつ", "When"), cells: [text("コマンドが終わったとき", "When the command exits"), text("実行中", "During the run"), text("何かが始まる前", "Before anything starts")] },
          { label: "Windows", cells: [own, [{ text: "Access is denied.", weight: 700 }], envelope] },
          { label: "Linux", cells: [own, [{ text: "No such file or directory", weight: 700 }], envelope] },
          { label: text("例", "Example"), cells: [text("許可したファイルを読む", "Read a granted file"), text("許可していないファイルを読む", "Read a file not granted"), text("プロキシと直接のルールを併用", "A proxy plus a direct rule")] },
        ],
        takeaway: {
          icon: "checklist", lead: text("両方の側を確かめる", "Test both sides"),
          text: text("許可したものは動き、拒否したものは想定どおりの理由で失敗する", "What is allowed must work, and what is denied must fail for the expected reason"),
        },
      });
      f.desc(t({
        ja: "ラボの手順の 3 つの終わり方を、3 つの列に並べたスライドの図。行は、いつ終わるか、Windows と Linux での見え方、例。1 つ目の列は「動く」で、コマンドが終わったときに終わり、どちらの OS でもコマンド自身の出力が見える。例は、許可したファイルを読むこと。2 つ目の列は「OS が拒否する」で、実行中、アクセスした時点で拒否される。Windows では Access is denied.、Linux では No such file or directory と表示される。例は、許可していないファイルを読むこと。3 つ目の列は「MXC が拒否する」で、何かが始まる前に終わり、どちらの OS でも JSON 1 行と終了コード 1 になる。例は、プロキシと直接のルールの併用。下の帯は、両方の側を確かめること。許可したものは動き、拒否したものは想定どおりの理由で失敗しなければならない。",
        en: "A slide figure of the three ways in which a step of a lab ends, as three columns. The rows are when it ends, what you see on Windows and on Linux, and an example. The first column is It works: it ends when the command exits, and on both OSes you see the command's own output. The example is reading a granted file. The second column is The OS denies it: the denial comes during the run. Windows prints Access is denied., and Linux No such file or directory. The example is reading a file that is not granted. The third column is MXC refuses it: it ends before anything starts, with one JSON line and exit code 1 on both OSes. The example is a proxy plus a direct rule. A band at the bottom says to test both sides: what is allowed must work, and what is denied must fail for the expected reason.",
      }));
      return f;
    },
  },
];
