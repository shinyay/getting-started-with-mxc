import { checked, footer, guide } from "./_shared.mjs";

// Deck A, slide 5: doc 01's figure F01 redrawn for a slide. An example command, without and with MXC: what changes is
// what the command can reach; the command, the repository, the results and who decides stay the same.
export default [
  {
    id: "SA05", slug: "what-mxc-changes", archetype: "beforeAfter", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "MXC なら、コマンドを変えずに、届く範囲を絞れる", en: "MXC narrows what a command can reach, without changing it" }),
        subtitle: t({ ja: "例：コーディングエージェントが npm test を実行する。ふつうのプロセスと MXC で比べる", en: "Example: a coding agent runs npm test, as an ordinary process and with MXC" }),
        footer: footer(checked, t, guide.doc01, guide.upstream("docs/schema.md")),
      });
      kit.beforeAfter(f, {
        change: {
          icon: "shield-lock", title: t({ ja: "変わること", en: "What changes" }),
          beforeLabel: t({ ja: "ふつうのプロセス", en: "Ordinary process" }),
          afterLabel: t({ ja: "MXC で実行", en: "Run with MXC" }),
          items: [
            { icon: "file", title: t({ ja: "ファイルを読む", en: "Reading files" }),
              before: t({ ja: "読めるファイルすべて", en: "Every file you can read" }),
              after: t({ ja: "許可したパスと既定の場所", en: "Granted paths and the backend's defaults" }) },
            { icon: "pencil", title: t({ ja: "ファイルに書く", en: "Writing files" }),
              before: t({ ja: "書ける場所すべて", en: "Anywhere you can write" }),
              after: t({ ja: "読み書きを許可したパス", en: "The read-write paths" }) },
            { icon: "globe", title: t({ ja: "ネットワーク", en: "Network" }),
              before: t({ ja: "インターネット上の\nどのホストにも", en: "Any host on the internet" }),
              after: t({ ja: "許可しない限り拒否", en: "Denied unless granted" }) },
            { icon: "browser", title: t({ ja: "UI", en: "User interface" }),
              before: t({ ja: "ウィンドウ、クリップボード、入力", en: "Windows, clipboard, input" }),
              after: t({ ja: "ui がなければ禁止", en: "Locked without a ui section" }) },
          ],
        },
        divider: t({ ja: "一時領域はバックエンド次第。UI の禁止は ProcessContainer と Seatbelt の場合", en: "Scratch space varies by backend; the UI lock-down applies on ProcessContainer and Seatbelt" }),
        keep: {
          icon: "check-circle", title: t({ ja: "変わらないこと", en: "What stays" }),
          items: [
            { icon: "terminal", title: t({ ja: "コマンド", en: "The command" }), text: t({ ja: "同じ npm test", en: "Same npm test" }) },
            { icon: "repo", title: t({ ja: "リポジトリ", en: "Repository" }), text: t({ ja: "そのまま使う", en: "Used in place" }) },
            { icon: "log", title: t({ ja: "出力と終了コード", en: "Output, exit code" }), text: t({ ja: "ホストに返る", en: "Back to the host" }) },
            { icon: "apps", title: t({ ja: "決める側", en: "Who decides" }), text: t({ ja: "ホストのアプリ", en: "The host app" }) },
          ],
        },
      });
      f.desc(t({
        ja: "例として、コーディングエージェントが npm test を実行する場合を、ふつうのプロセスと MXC で比べ、MXC ならコマンドを変えずに、届く範囲を絞れることを示すスライドの図。上の 4 枚のカードが変わることで、それぞれ上にふつうのプロセス、下に MXC で実行した場合を書いた。ファイルの読み取りは、読めるファイルすべてから、許可したパスと、バックエンドが既定で許可する場所になる。ファイルの書き込みは、書ける場所すべてから、読み書きを許可したパスになる。ネットワークは、インターネット上のどのホストにも接続できる状態から、許可しない限り拒否になる。UI は、ウィンドウ、クリップボード、入力に届く状態から、ポリシーに ui の指定がなければ禁止になる。中ほどの文は条件で、一時領域はバックエンド次第、UI の禁止は ProcessContainer と Seatbelt の場合である。下の強調した帯は変わらないことで、コマンドは同じ npm test、リポジトリはそのまま使い、出力と終了コードはホストに返り、決めるのはホストのアプリである。",
        en: "A slide figure that compares a coding agent running npm test as an ordinary process and with MXC, showing that MXC narrows what a command can reach without changing the command. Four cards at the top show what changes, each with the ordinary process first and the result with MXC below. Reading files goes from every file you can read to the granted paths and the backend's defaults. Writing files goes from anywhere you can write to the read-write paths. The network goes from any host on the internet to denied unless granted. The user interface goes from your windows, clipboard and input to locked when the policy has no ui section. A line in the middle gives the conditions: scratch space varies by backend, and the UI lock-down applies on ProcessContainer and Seatbelt. A highlighted band at the bottom lists what stays: the same npm test command, the repository used in place, the output and exit code returned to the host, and the host app as the one that decides.",
      }));
      return f;
    },
  },
];
