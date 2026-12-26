import { checked, footer, guide } from "./_shared.mjs";

// Deck A, slide 7: the four areas of a policy from doc 01's table "What a policy controls", each with what you can
// grant and the doc's example. The caution keeps the doc's two exceptions: the UI policy is enforced by ProcessContainer
// and Seatbelt only, and IsolationSession rejects file and UI policies.
export default [
  {
    id: "SA07", slug: "policy-areas", archetype: "cards", anchor: "none",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "ポリシーで決めるのは、ファイル、ネットワーク、UI、プロセス", en: "A policy covers files, network, UI and the process" }),
        subtitle: t({ ja: "範囲ごとに、許可できるものと例を示す", en: "What you can grant in each area, with an example" }),
        footer: footer(checked, t, guide.doc01,
          { ja: "microsoft/mxc v1.3.0 の docs/schema.md と 1.0.0 の封じ込めのポリシー", en: "microsoft/mxc v1.3.0 docs/schema.md and the 1.0.0 containment policy" }),
      });
      const text = (ja, en) => t({ ja, en });
      const example = (ja, en) => [{ label: text("例", "Example") }, { text: text(ja, en), fill: "sub" }];
      kit.cards(f, {
        columns: 4,
        header: "disc",
        cards: [
          { icon: "file-directory", title: text("ファイル", "Files"),
            blocks: [{ text: text("読み取り専用、読み書き、拒否するパス", "Read-only, read-write and denied paths") }, { space: 8 },
              ...example("input を読み、output にだけ書く", "Read input, write output, nothing else")] },
          { icon: "globe", title: text("ネットワーク", "Network"),
            blocks: [{ text: text("外向き（アドレス範囲、ポート）、内向き、ループバック、プロキシ", "Outbound by address range and port, inbound, loopback, a proxy") }, { space: 8 },
              ...example("すべて拒否するか、TCP 443 を 1 つの範囲にだけ許可", "Deny all, or allow TCP 443 to one range")] },
          { icon: "browser", title: "UI",
            blocks: [{ text: text("ウィンドウ、クリップボード、合成した入力", "Windows, clipboard, synthetic input") }, { space: 8 },
              ...example("どれも使わせない", "None of them")] },
          { icon: "terminal", title: text("プロセス", "Process"),
            blocks: [{ text: text("コマンドライン、作業ディレクトリ、環境変数、タイムアウト", "Command line, working directory, environment, timeout") }, { space: 8 },
              ...example("node build.js を 30 秒で止める", "Stop node build.js after 30 seconds")] },
        ],
        caution: {
          title: text("すべてのバックエンドが、すべての範囲を強制するわけではない", "Not every backend enforces every area"),
          text: text("UI を強制するのは ProcessContainer と Seatbelt だけ。IsolationSession はファイルと UI のポリシーを拒否し、ネットワークの制限なしを求める", "Only ProcessContainer and Seatbelt enforce the UI policy. IsolationSession rejects file and UI policies and requires unrestricted networking"),
        },
      });
      f.desc(t({
        ja: "ポリシーで決める 4 つの範囲を、4 枚のカードで示したスライドの図。ファイルでは、読み取り専用、読み書き、拒否するパスを許可でき、例は input を読み、output にだけ書くこと。ネットワークでは、アドレス範囲とポートによる外向きの通信、内向きの通信、ホストのループバック、プロキシを許可でき、例はすべて拒否するか、TCP の 443 番ポートを 1 つのアドレス範囲にだけ許可すること。UI では、ウィンドウ、クリップボード、合成した入力を許可でき、例はどれも使わせないこと。プロセスでは、コマンドライン、作業ディレクトリ、環境変数、タイムアウトを決め、例は node build.js を 30 秒で止めること。下の赤い帯は、すべてのバックエンドがすべての範囲を強制するわけではないという注意。UI を強制するのは ProcessContainer と Seatbelt だけで、IsolationSession はファイルと UI のポリシーを拒否し、ネットワークの制限なしを求める。",
        en: "A slide figure of the four areas of a policy, as four cards. Files: you can grant read-only, read-write and denied paths; for example, read input and write output, nothing else. Network: you can grant outbound traffic by address range and port, inbound traffic, host loopback and a proxy; for example, deny all, or allow TCP port 443 to one address range. UI: you can grant windows, the clipboard and synthetic input; for example, none of them. Process: you set the command line, the working directory, the environment and a timeout; for example, stop node build.js after 30 seconds. A red band at the bottom warns that not every backend enforces every area: only ProcessContainer and Seatbelt enforce the UI policy, and IsolationSession rejects file and UI policies and requires unrestricted networking.",
      }));
      return f;
    },
  },
];
