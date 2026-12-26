import { checked, footer, guide } from "./_shared.mjs";

// Deck A, slide 8: doc 01's "A first look". One request grants read-only access to input, read-write access to output
// and denies outbound traffic; five commands run with it through wxc-exec. The two granted operations work, the three
// others fail with the command's own error.
export default [
  {
    id: "SA08", slug: "first-look", archetype: "rows", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "1 つのポリシーで 5 つのコマンドを試すと、許可したことだけが通る", en: "One policy, five commands: only what it grants works" }),
        subtitle: t({ ja: "ポリシー：input は読み取りだけ、output は読み書き、外向きの通信は拒否。wxc-exec で実行", en: "Policy: input read-only, output read-write, outbound traffic denied. Run with wxc-exec" }),
        footer: footer(checked, t, { ja: "本ガイドの docs/ja/01-what-is-mxc.md（Windows 11 26H2、ビルド 26300.10191、MXC v1.3.0）", en: "This guide's docs/en/01-what-is-mxc.md (Windows 11 26H2, build 26300.10191, MXC v1.3.0)" }),
      });
      const text = (ja, en) => t({ ja, en });
      const ok = value => [{ items: [{ mark: "check", text: value }] }];
      const denied = value => [{ items: [{ mark: "cross", text: value }] }];
      const code = value => [{ text: value, weight: 700 }];
      kit.rows(f, {
        arrows: false,
        columns: [
          { title: text("コマンド", "Command"), weight: 1.1 },
          { title: text("ポリシーでは", "Policy says"), weight: 1.0 },
          { title: text("出力", "Output"), weight: 1.78 },
          { title: text("終了コード", "Exit code"), weight: 0.62 },
        ],
        rows: [
          [{ icon: "file", heading: text("input を読む", "Read input") }, text("読み取りを許可", "Read-only grant"), ok("hello from the input folder"), code("0")],
          [{ icon: "pencil", heading: text("output に書く", "Write to output") }, text("読み書きを許可", "Read-write grant"), ok(text("（なし。ファイルができる）", "(none; the file is written)")), code("0")],
          [{ icon: "pencil", heading: text("input に書く", "Write input") }, text("読み取りだけ：拒否", "Read-only: denied"), denied("Access is denied."), code("1")],
          [{ icon: "lock", heading: text("secret.txt を読む", "Read secret.txt") }, text("許可なし：拒否", "Not granted: denied"), denied("Access is denied."), code("1")],
          [{ icon: "globe", heading: text("Web を取得", "Download a page") }, text("外向きは拒否", "Outbound denied"), denied("curl: (6) Could not resolve host: example.com"), code("6")],
        ],
      });
      f.desc(t({
        ja: "1 つのポリシーで 5 つのコマンドを wxc-exec で実行した結果の表（2026-12-21、Windows 11 26H2、ビルド 26300.10191、MXC v1.3.0）。ポリシーは、input フォルダーを読み取りだけ、output フォルダーを読み書きで許可し、外向きの通信を拒否する。列は、コマンド、ポリシーでは、出力、終了コード。1 行目、input の hello.txt を読むと、読み取りを許可しているので hello from the input folder と表示され、終了コードは 0。2 行目、output に書くと、読み書きを許可しているので出力はなく、ファイルができ、終了コードは 0。3 行目、input の hello.txt に書くと、読み取りだけなので拒否され、Access is denied. と表示され、終了コードは 1。4 行目、secret.txt を読むと、許可していないので拒否され、Access is denied. と表示され、終了コードは 1。5 行目、Web ページを取得すると、外向きの通信を拒否しているので curl: (6) Could not resolve host: example.com と表示され、終了コードは 6。許可した 2 つだけが動き、ほかの 3 つはコマンドのエラーで失敗した。",
        en: "A table of five commands run with one policy through wxc-exec (2026-12-21, Windows 11 26H2, build 26300.10191, MXC v1.3.0). The policy grants read-only access to the input folder and read-write access to the output folder, and denies outbound traffic. The columns are the command, what the policy says, the output and the exit code. Row 1: reading input\\hello.txt is a read-only grant; it prints hello from the input folder, exit code 0. Row 2: writing to output is a read-write grant; there is no output, the file is written, exit code 0. Row 3: writing input\\hello.txt is denied because the folder is read-only; it prints Access is denied., exit code 1. Row 4: reading secret.txt is denied because it is not granted; it prints Access is denied., exit code 1. Row 5: downloading a web page is denied because outbound traffic is denied; it prints curl: (6) Could not resolve host: example.com, exit code 6. Only the two granted actions work; the other three fail with the command's own error.",
      }));
      return f;
    },
  },
];
