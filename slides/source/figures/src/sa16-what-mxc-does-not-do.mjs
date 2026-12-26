import { checked, footer, guide } from "./_shared.mjs";

// Deck A, slide 16: doc 01's list "What MXC does not do", one card per item, with doc 01's reason and what follows from it.
export default [
  {
    id: "SA16", slug: "what-mxc-does-not-do", archetype: "cards", anchor: "none",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "MXC がしないこと：封じ込めの外は、ほかの手段で守る", en: "What MXC does not do: other controls cover the rest" }),
        subtitle: t({ ja: "封じ込めの 6 つの限界と、それぞれが意味すること", en: "Six limits of containment, and what each one means" }),
        footer: footer(checked, t, guide.doc01),
      });
      const text = (ja, en) => t({ ja, en });
      // Each card: the limit, doc 01's reason for it, and what follows from it (the shaded block).
      const card = (icon, [ja, en], [whyJa, whyEn], [soJa, soEn]) => ({ icon, title: text(ja, en),
        blocks: [{ text: text(whyJa, whyEn) }, { text: text(soJa, soEn), fill: "sub" }] });
      kit.cards(f, {
        columns: 3,
        header: "inline",
        cards: [
          card("unverified", ["出力を信頼できるものにはしない", "Output is not made trustworthy"],
            ["封じ込めが限るのは、ワークロードにできることだけ", "Containment only limits what a workload can do"],
            ["ホストが動く前に、結果を確かめる", "Validate results before the host acts"]),
          card("device-desktop", ["ホストは封じ込めない", "The host is not contained"],
            ["ホストが MXC の外で動かすコードは、封じ込められない", "Code that the host runs outside MXC is not contained"],
            ["ポリシーの決定に責任を負うのは、ホストアプリ", "The host app remains responsible for policy decisions"]),
          card("undo", ["許可した操作は取り消さない", "Permitted actions stay done"],
            ["片付けても、許可したフォルダーへの書き込みは残る", "Teardown does not undo writes to granted folders"],
            ["許可したネットワークのサービスでの操作も残る", "Actions through permitted network services stay too"]),
          card("stack", ["バックエンドの強さは同じではない", "Backends differ in strength"],
            ["起動の成功が示すのは、MXC が構成を受け付けたことだけ", "A successful launch only shows that MXC accepted the configuration"],
            ["許可と拒否の両方をテストする", "Test both what works and what fails"]),
          card("shield", ["ほかの対策の代わりではない", "Other controls still matter"],
            ["エージェントの ID、デバイスの管理、データの保護は別の層", "Agent identity, device management and data protection are separate layers"],
            ["MXC の封じ込めは、その層の 1 つ", "MXC containment is one of them"]),
          card("database", ["コンテナーの状態は管理しない", "No state is kept for you"],
            ["サンドボックスはバックエンドが、ID は呼び出し側が持つ", "The backend owns the sandbox; the caller keeps its ID"],
            ["MXC は呼び出しをまたいで\n状態を持たない", "MXC keeps no state between calls"]),
        ],
      });
      f.desc(t({
        ja: "MXC がしないことを 6 枚のカードで示したスライドの図。各カードに、限界、その理由、そこから言えることを書いた。1 枚目、出力を信頼できるものにはしない。封じ込めが限るのはワークロードにできることだけなので、ホストが動く前に結果を確かめる。2 枚目、ホストは封じ込めない。ホストが MXC の外で動かすコードは封じ込められず、ポリシーの決定に責任を負うのはホストアプリである。3 枚目、許可した操作は取り消さない。片付けても、許可したフォルダーへの書き込みは残り、許可したネットワークのサービスでの操作も残る。4 枚目、バックエンドの強さは同じではない。起動の成功が示すのは MXC が構成を受け付けたことだけなので、許可と拒否の両方をテストする。5 枚目、ほかの対策の代わりではない。エージェントの ID、デバイスの管理、データの保護は別の層で、MXC の封じ込めはその層の 1 つである。6 枚目、コンテナーの状態は管理しない。サンドボックスはバックエンドが、ID は呼び出し側が持ち、MXC は呼び出しをまたいで状態を持たない。",
        en: "A slide figure of what MXC does not do, as six cards; each card gives the limit, the reason for it and what follows from it. First, output is not made trustworthy: containment only limits what a workload can do, so validate results before the host acts. Second, the host is not contained: code that the host runs outside MXC is not contained, and the host app remains responsible for policy decisions. Third, permitted actions stay done: teardown does not undo writes to granted folders, and actions through permitted network services stay too. Fourth, backends differ in strength: a successful launch only shows that MXC accepted the configuration, so test both what works and what fails. Fifth, other controls still matter: agent identity, device management and data protection are separate layers, and MXC containment is one of them. Sixth, no state is kept for you: the backend owns the sandbox, the caller keeps its ID, and MXC keeps no state between calls.",
      }));
      return f;
    },
  },
];
