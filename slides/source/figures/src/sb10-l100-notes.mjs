import { checkedWorkshops, footer, guide } from "./_shared.mjs";

// Deck B, slide 10: the facilitator guide's "Notes for each lab" for L100, one card per lab with the point to make and
// where people get stuck. The caution keeps the guide's note that L100-01 runs on Windows only.
export default [
  {
    id: "SB10", slug: "l100-notes", archetype: "cards", anchor: "none",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "L100：ラボごとの要点と、つまずきやすいところ", en: "L100: the point of each lab, and where people get stuck" }),
        subtitle: t({ ja: "ファシリテーターのガイドの「ラボごとの注意点」から", en: "From the facilitator guide's \"Notes for each lab\"" }),
        footer: footer(checkedWorkshops, t, guide.facilitator),
      });
      const text = (ja, en) => t({ ja, en });
      const card = (icon, title, point, stuck) => ({
        icon, title,
        blocks: [
          { label: text("伝える要点", "The point") },
          { text: point },
          { inset: { heading: text("つまずきやすいところ", "Where people get stuck"), blocks: [{ text: stuck }] } },
        ],
      });
      kit.cards(f, {
        columns: 3,
        header: "disc",
        cards: [
          card("terminal", text("L100-01 コードなしで MXC", "L100-01 MXC without code"),
            text("リクエストは JSON のファイル。許可していないものはすべて拒否される", "A request is a JSON file; what it does not grant is denied"),
            text("拒否とファイルがないことが、同じ終了コードになることがある。理由を尋ねる", "A denial and a missing file can give the same exit code: ask for the reason")),
          card("copilot", text("L100-02 Copilot のサンドボックス", "L100-02 Copilot's sandbox"),
            text("ポリシーを決めるのは Copilot で、強制するのは MXC", "Copilot decides the policy, and MXC enforces it"),
            text("プロキシの証明機関のインストールを尋ねられたら、Continue without installing を選ぶ", "Asked to install the proxy certificate authority: choose Continue without installing")),
          card("code", text("L100-03 SDK のクイックスタート", "L100-03 SDK quickstart"),
            text("process のインテントは、Windows と Linux で同じ結果になる", "The process intent gives the same results on Windows and Linux"),
            text("Linux では npm ci が node-pty をビルドし、Python 3、make、C++ のコンパイラーが要る", "On Linux, npm ci builds node-pty, which needs Python 3, make and a C++ compiler")),
        ],
        caution: {
          tone: "neutral",
          title: text("L100-01 は Windows だけ。Linux では L100-03 から始める", "L100-01 runs on Windows only; on Linux, start with L100-03"),
        },
      });
      f.desc(t({
        ja: "L100 の 3 つのラボについて、伝える要点とつまずきやすいところを、3 枚のカードに並べたスライドの図。L100-01 はコードなしで MXC を動かすラボで、要点は、リクエストは JSON のファイルで、許可していないものはすべて拒否されること。つまずきやすいのは、拒否とファイルがないことが同じ終了コードになることがある点で、理由を尋ねる。L100-02 は Copilot のサンドボックスのラボで、要点は、ポリシーを決めるのは Copilot で、強制するのは MXC であること。つまずきやすいのは、プロキシの証明機関のインストールを尋ねられる点で、Continue without installing を選ぶ。L100-03 は SDK のクイックスタートで、要点は、process のインテントが Windows と Linux で同じ結果になること。つまずきやすいのは、Linux では npm ci が node-pty をビルドし、Python 3、make、C++ のコンパイラーが要る点。下の帯は、L100-01 は Windows だけで、Linux では L100-03 から始めること。",
        en: "A slide figure of the three L100 labs as three cards, each with the point to make and where people get stuck. L100-01 runs MXC without code. The point: a request is a JSON file, and what it does not grant is denied. People get stuck because a denial and a missing file can give the same exit code, so ask for the reason. L100-02 uses Copilot's sandbox. The point: Copilot decides the policy, and MXC enforces it. People get stuck when Copilot asks to install the proxy certificate authority; choose Continue without installing. L100-03 is the SDK quickstart. The point: the process intent gives the same results on Windows and Linux. People get stuck because on Linux, npm ci builds node-pty, which needs Python 3, make and a C++ compiler. A band at the bottom says that L100-01 runs on Windows only, so on Linux, start with L100-03.",
      }));
      return f;
    },
  },
];
