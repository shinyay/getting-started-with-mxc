import { footer } from "./_shared.mjs";

// Doc 01: an example command, without and with MXC. What changes is the access, which the host grants (plus the OS
// files a process needs to start, and on two backends a temp folder for each run); what stays is the command, the files
// it works on, the results and who decides.
export default [
  {
    id: "F01", slug: "what-mxc-changes", archetype: "beforeAfter", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "MXC は、同じコマンドを、ホストが許可したアクセスだけで実行する", en: "MXC runs the same command with only the access the host grants" }),
        subtitle: t({ ja: "例：コーディングエージェントが npm test を実行する場合を、ふつうのプロセスと MXC のプロセスのバックエンドで比べる", en: "Example: a coding agent runs npm test, as an ordinary process and in one of MXC's process backends" }),
        footer: footer(t,
          { ja: "Microsoft Learn「Microsoft Execution Containers overview」「Author and validate an MXC policy」", en: "Microsoft Learn: Microsoft Execution Containers overview, Author and validate an MXC policy" },
          { ja: "microsoft/mxc v1.3.0 の docs/schema.md、docs/learning-mode.md、Bubblewrap のガイド", en: "microsoft/mxc v1.3.0 docs/schema.md, docs/learning-mode.md and the Bubblewrap guide" },
          { ja: "一時フォルダーは 2026-12-21 に ProcessContainer と Bubblewrap で確認", en: "temp folders checked on ProcessContainer and Bubblewrap on 2026-12-21" }),
      });
      kit.beforeAfter(f, {
        change: {
          icon: "shield-lock", title: t({ ja: "変わること", en: "What changes" }),
          note: t({ ja: "ワークロードが届く範囲", en: "What the workload can reach" }),
          beforeLabel: t({ ja: "ふつうのプロセス", en: "Ordinary process" }),
          afterLabel: t({ ja: "MXC で実行", en: "Run with MXC" }),
          items: [
            { icon: "file", title: t({ ja: "ファイルの読み取り", en: "Reading files" }),
              before: t({ ja: "読めるすべてのファイル。SSH の鍵やクラウドの資格情報も", en: "Every file you can read, including SSH keys and cloud credentials" }),
              after: t({ ja: "許可したパスと、プロセスの起動に要る OS のファイル", en: "Granted paths, plus the OS files a process needs to start" }) },
            { icon: "pencil", title: t({ ja: "ファイルの書き込み", en: "Writing files" }),
              before: t({ ja: "書き込める場所ならどこでも。リポジトリの外も", en: "Anywhere you can write, even outside the repository" }),
              after: t({ ja: "読み書きを許可したパス（ProcessContainer と Bubblewrap では、実行ごとの一時フォルダーも）", en: "The read-write paths, plus a temp folder for each run on ProcessContainer and Bubblewrap" }) },
            { icon: "globe", title: t({ ja: "ネットワーク", en: "Network" }),
              before: t({ ja: "インターネットのどのホストにも", en: "Any host on the internet" }),
              after: t({ ja: "ポリシーで許可しない限り拒否", en: "Denied unless the policy grants it" }) },
            { icon: "browser", title: t({ ja: "UI", en: "User interface" }),
              before: t({ ja: "デスクトップのウィンドウ、クリップボード、合成した入力", en: "Your desktop: windows, clipboard and synthetic input" }),
              after: t({ ja: "ui の指定がなければすべて禁止", en: "All locked down when the policy has no ui" }),
              blocks: [{ text: t({ ja: "ProcessContainer と Seatbelt の場合", en: "On ProcessContainer and Seatbelt" }), fill: "sub" }] },
          ],
        },
        divider: t({ ja: "拒否されたファイル操作は、OS のエラーで失敗する（Windows では Access is denied など）", en: "A denied file operation fails with an OS error, such as Access is denied on Windows" }),
        keep: {
          icon: "check-circle", title: t({ ja: "変わらないこと", en: "What stays" }),
          items: [
            { icon: "terminal", title: t({ ja: "コマンド", en: "The command" }), text: t({ ja: "同じ npm test", en: "The same npm test" }) },
            { icon: "repo", title: t({ ja: "使うファイル", en: "The files" }), text: t({ ja: "ホストのファイルそのもの", en: "The host's files, not a copy" }) },
            { icon: "log", title: t({ ja: "出力と終了コード", en: "Output and exit code" }), text: t({ ja: "ホストに返る", en: "Returned to the host" }) },
            { icon: "person", title: t({ ja: "ポリシーを決める人", en: "Who sets the policy" }), text: t({ ja: "ホストのアプリ", en: "The host app" }) },
          ],
        },
      });
      f.desc(t({
        ja: "例として、コーディングエージェントが npm test を実行する場合を、ふつうのプロセスと、MXC のプロセスのバックエンドで比べ、MXC は同じコマンドを、ホストが許可したアクセスだけで実行することを示す図。上の 4 枚のカードが変わること（ワークロードが届く範囲）で、それぞれ上にふつうのプロセス、下矢印の後に MXC で実行した場合を書いた。ファイルの読み取りは、読めるすべてのファイル（SSH の鍵やクラウドの資格情報も）から、許可したパスと、プロセスの起動に要る OS のファイルになる。ファイルの書き込みは、リポジトリの外も含めて書き込める場所ならどこでもから、読み書きを許可したパスになる。ProcessContainer と Bubblewrap では、実行ごとの専用の一時フォルダーにも書ける。ネットワークは、インターネットのどのホストにも接続できる状態から、ポリシーで許可しない限り拒否になる。UI は、デスクトップのウィンドウ、クリップボード、合成した入力に届く状態から、ui の指定がなければすべて禁止になる（ProcessContainer と Seatbelt の場合）。中ほどの区切りの文は、拒否されたファイル操作が OS のエラー（Windows では Access is denied など）で失敗することを示す。下の強調した帯は変わらないことで、コマンドは同じ npm test、使うのはコピーではなくホストのファイルそのもので、出力と終了コードはホストに返り、ポリシーを決めるのはホストのアプリである。",
        en: "An example showing that MXC runs the same command with only the access the host grants: a coding agent runs npm test, compared as an ordinary process and in one of MXC's process backends. Four cards at the top show what changes, namely what the workload can reach: each gives the ordinary process first and, after a down arrow, the result with MXC. Reading files goes from every file you can read, including SSH keys and cloud credentials, to the granted paths plus the OS files a process needs to start. Writing files goes from anywhere you can write, even outside the repository, to the read-write paths; on ProcessContainer and Bubblewrap, the workload can also write to a temporary folder of its own for each run. The network goes from any host on the internet to denied unless the policy grants it. The user interface goes from your desktop's windows, clipboard and synthetic input to all locked down when the policy has no ui section, on ProcessContainer and Seatbelt. A divider says that a denied file operation fails with an OS error, such as Access is denied on Windows. A highlighted band at the bottom lists what stays: the same npm test command, the host's files rather than a copy, the output and exit code returned to the host, and the host app as the one that sets the policy.",
      }));
      return f;
    },
  },
];
