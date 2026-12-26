import { checkedWorkshops, footer, guide } from "./_shared.mjs";

// Deck B, slide 15: L200-04's ways to run as five columns: when the program gets the output, and which SDKs could use
// each way on Windows (ProcessContainer) and Linux (Bubblewrap) in the lab's runs. The caution keeps the two points
// that the facilitator guide makes: take the streams before you wait, and what a timeout and a kill return.
export default [
  {
    id: "SB15", slug: "ways-to-run", archetype: "columns", anchor: "none",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "実行のしかたで、出力を受け取る時と方法が変わる", en: "How you run a command decides when and how you get its output" }),
        subtitle: t({ ja: "L200-04 の 5 つの実行のしかたと、使えた SDK（TypeScript、C#、Rust）", en: "The five ways to run in L200-04, and the SDKs (TypeScript, C#, Rust) that could use them" }),
        footer: footer(checkedWorkshops, t, guide.lab("L200-04", "ways-to-run")),
      });
      const text = (ja, en) => t({ ja, en });
      const all = [{ items: [{ mark: "check", text: text("3 つの SDK", "All SDKs") }] }];
      const some = (ja, en) => [{ items: [{ mark: "check", text: text(ja, en) }] }];
      const refused = [{ items: [{ mark: "cross", text: text("拒否", "Refused") }] }];
      // On Windows, only the TypeScript SDK opened a terminal, and only when the request named processcontainer.
      const ptyWindows = [{ items: [{ mark: "check", text: "TypeScript" }] },
        { text: text("ProcessContainer を指定したときだけ", "Only with ProcessContainer named"), fill: "sub" }];
      kit.columns(f, {
        labelWidth: 170,
        columns: [
          { title: "run", weight: 0.85 },
          { title: "spawn", weight: 0.85 },
          { title: text("1 本のパイプ", "One pipe"), weight: 0.95 },
          { title: text("端末（PTY）", "Terminal (PTY)"), weight: 1.4 },
          { title: text("継承した stdio", "Inherited stdio"), weight: 0.95 },
        ],
        rows: [
          { label: text("出力", "Output"), cells: [text("終わった後", "At the end"), text("実行中", "While it runs"), text("実行中、書いた順", "While it runs, in order"), text("実行中", "While it runs"), text("読むものはない", "None to read")] },
          { label: "Windows", cells: [all, all, some("C#、Rust", "C# and Rust"), ptyWindows, all] },
          { label: "Linux", cells: [all, all, refused, all, all] },
        ],
        caution: {
          title: text("待つ前にストリームを受け取る。タイムアウトでもそれまでの出力は残り、強制終了は終了コード -1", "Take the streams before you wait. A timeout keeps the output so far; a kill gives exit code -1"),
        },
      });
      f.desc(t({
        ja: "L200-04 の 5 つの実行のしかたを列に並べ、出力を受け取る時と、Windows（ProcessContainer）と Linux（Bubblewrap）で使えた SDK を行にしたスライドの図。run は、コマンドが終わった後に出力を受け取り、どちらの OS でも 3 つの SDK で使えた。spawn は実行中に受け取り、どちらの OS でも 3 つの SDK で使えた。1 本のパイプは、実行中に書いた順で受け取り、Windows では C# と Rust で使え、Linux では拒否された。端末（PTY）は実行中に受け取り、Windows ではリクエストで ProcessContainer を指定した TypeScript だけ、Linux では 3 つの SDK で使えた。継承した stdio は、コマンドがプログラム自身の stdout と stderr に書くので読むものはなく、どちらの OS でも 3 つの SDK で使えた。下の赤い帯は、待つ前にストリームを受け取ること、タイムアウトしてもそれまでの出力は残ること、強制終了すると終了コードが -1 になること。",
        en: "A slide figure of the five ways to run in L200-04, as columns, with rows for when the program gets the output and which SDKs could use each way on Windows (ProcessContainer) and on Linux (Bubblewrap). run gives the output at the end, and all three SDKs could use it on both OSes. spawn gives it while the command runs, again with all SDKs on both OSes. One pipe for both outputs gives it while the command runs, in the order of the writes; on Windows C# and Rust could use it, and on Linux MXC refused it. A terminal (PTY) gives it while the command runs; on Windows only TypeScript could open one, and only when the request named ProcessContainer; on Linux all three SDKs could. With inherited stdio, the command writes to the program's own stdout and stderr, so there is nothing to read; all SDKs could use it on both OSes. A red band at the bottom says to take the streams before you wait, that a timeout keeps the output so far, and that a kill gives exit code -1.",
      }));
      return f;
    },
  },
];
