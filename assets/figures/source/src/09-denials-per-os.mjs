import { checkedGuides06, footerGroups } from "./_shared.mjs";

// Doc 09: what was printed when a recipe's command was blocked or stopped, on Windows (ProcessContainer, wxc-exec) and on
// Linux (Bubblewrap, lxc-exec), as run on 2026-12-26. The cells are short forms of the programs' own words, so they stay in
// English in both languages; the full messages are in the doc's recipe tables. Note 1 covers the three Linux cells that
// show how a path is hidden. The number of a highlight sits on its top-left corner, so the rows are ordered to keep every
// number off the outline of the highlight above it: in the network rows, the two that timed out on Linux come first, and
// the last two rows, whose exit codes differ for the same result, share one outline and note. The outlines and notes
// explain the differences; the takeaway is the doc's rule for testing. The row with all traffic denied is left out:
// there both systems failed at once with curl: (7).
export default [
  {
    id: "F09", slug: "denials-per-os", archetype: "matrix", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "同じ拒否でも、Windows と Linux では表示が違う", en: "The same denial reads differently on Windows and Linux" }),
        subtitle: t({ ja: "コマンドが止められたときに表示されたメッセージの要点。2026-12-26 に wxc-exec と lxc-exec で実行", en: "Short forms of what was printed when a command was blocked or stopped, run on 2026-12-26 with wxc-exec and lxc-exec" }),
        footer: footerGroups(checkedGuides06, t,
          { ja: "本ガイドの docs/ja/09-policy-cookbook.md のレシピの表（Windows 11 26H2 と WSL2 の Ubuntu 24.04.1、MXC v1.3.0）", en: "The recipe tables in this guide's docs/en/09-policy-cookbook.md (Windows 11 26H2 and WSL2 Ubuntu 24.04.1, MXC v1.3.0)" },
          { ja: "本ガイドの docs/ja/architecture/07-linux-backends.md", en: "this guide's docs/en/architecture/07-linux-backends.md" }),
      });
      const text = (ja, en) => t({ ja, en });
      const denied = "Access is denied.";
      kit.matrix(f, {
        labelWidth: 360,
        asideWidth: 520,
        columns: [
          { title: "Windows", sub: "ProcessContainer" },
          { title: "Linux", sub: "Bubblewrap" },
        ],
        rows: [
          { label: text("許可のないファイルを読む", "Reading a file with no grant"), cells: [denied, "No such file or directory"] },
          { label: text("拒否したフォルダー内を読む", "Reading in a denied folder"), cells: [denied, "No such file or directory"] },
          { label: text("拒否したファイルを読む", "Reading a denied file"), cells: [denied, "Permission denied"] },
          { label: text("読み取り専用の場所に書く", "Writing to a read-only path"), cells: [denied, "Read-only file system"] },
          { label: text("ルールにないアドレスに接続する", "Reaching an address no rule allows"), cells: [text("curl: (7)、5 ms で失敗", "curl: (7), after 5 ms"), text("curl: (28)、5 秒でタイムアウト", "curl: (28), timed out after 5 s")] },
          { label: text("プロキシを通らずに接続する", "Going around the proxy"), cells: [text("curl: (7)、4 ms で失敗", "curl: (7), after 4 ms"), text("curl: (28)、5 秒でタイムアウト", "curl: (28), timed out after 5 s")] },
          { label: text("プロキシが断るホストに接続する", "Reaching a host the proxy refuses"), cells: [text("curl: (7)、応答 403", "curl: (7), response 403"), text("curl: (56)、応答 403", "curl: (56), response 403")] },
          { label: text("process.timeout を超える", "Running past process.timeout"), cells: [text("backend_error、終了コード -1", "backend_error, exit code -1"), text("backend_error、終了コード 255", "backend_error, exit code 255")] },
        ],
        highlight: [
          { rows: [0, 2], columns: [1, 1], note: 1 },
          { rows: [4, 5], columns: [1, 1], note: 2 },
          { rows: [6, 7], columns: [0, 1], note: 3 },
        ],
        notes: [
          { title: text("Linux では、隠し方が表示に出る", "Linux shows how a path is hidden"),
            text: text("許可のないパスは存在しない。拒否すると、フォルダーは空、ファイルは開けない /dev/null", "No grant: no such path. A denied folder is empty; a denied file is a /dev/null that cannot be opened") },
          { title: text("Linux はタイムアウト、Windows はすぐ失敗", "Linux timed out; Windows failed at once"),
            text: text("ルールかプロキシがあると、Linux の curl は自分のタイムアウトまで待った", "With rules or a proxy, curl on Linux waited for its own timeout") },
          { title: text("終了コードは OS ごとに違って見える", "Exit codes look different on each system"),
            text: text("同じ 403 でも、2 つの版の curl は 7\u00a0と\u00a056 を返した。Linux のシェルは -1\u00a0を\u00a0255 と表示する。終了コードではなく、403 や backend_error を確かめる", "On the same 403, the two curl versions exited with 7 and 56, and Linux shells show -1 as 255.\nCheck for the 403 or backend_error, not the exit code") },
        ],
        takeaway: {
          icon: "checklist",
          lead: text("特定のメッセージではなく、アクセスが失敗することを確かめる", "Test that access fails, not for one message"),
          text: text("成功すべきことと一緒に失敗すべきことを OS ごとに試し、どのクライアントにもタイムアウトを付ける", "Run what must fail next to what must work, on each system, and give every client a timeout"),
        },
      });
      f.desc(t({
        ja: "同じ拒否でも、Windows と Linux では表示が違うことを示す表。行は、コマンドが止められた 8 つの場面。列は Windows（ProcessContainer）と Linux（Bubblewrap）。セルは、2026-12-26 に wxc-exec と lxc-exec で実行したときに表示されたメッセージの要点。ファイルの 4 行では、Windows はどれも「Access is denied.」と表示した。Linux は、許可のないファイルと拒否したフォルダー内を読むと No such file or directory、拒否したファイルを読むと Permission denied、読み取り専用の場所に書くと Read-only file system と表示した。Linux の最初の 3 つのセルは枠で囲み、注 1 を付けた。注 1 によると、Linux では隠し方が表示に出る。許可のないパスは存在せず、拒否したフォルダーは空で、拒否したファイルは開けない /dev/null になる。ルールにないアドレスに接続する場面と、プロキシを通らずに接続する場面では、Windows は curl: (7) で、それぞれ 5 ms と 4 ms で失敗し、Linux は curl: (28) で、5 秒でタイムアウトした。Linux のこの 2 つのセルは枠で囲み、注 2 を付けた。Linux はタイムアウトし、Windows はすぐ失敗した。ルールかプロキシがあると、Linux の curl は自分のタイムアウトまで待った。プロキシが断るホストに接続すると、どちらも応答 403 だが、curl の終了コードは Windows が 7、Linux が 56。process.timeout を超えると、どちらも backend_error で、終了コードは Windows が -1、Linux が 255。この 2 行は 1 つの枠で囲み、注 3 を付けた。終了コードは OS ごとに違って見える。同じ 403 でも、2 つの版の curl は 7 と 56 を返し、Linux のシェルは -1 を 255 と表示する。終了コードではなく、403 や backend_error を確かめる。下の強調した帯は結論で、特定のメッセージではなく、アクセスが失敗することを確かめる。成功すべきことと一緒に失敗すべきことを OS ごとに試し、どのクライアントにもタイムアウトを付ける。",
        en: "A table showing that the same denial reads differently on Windows and Linux. The rows are eight moments when a command was blocked or stopped, the columns are Windows (ProcessContainer) and Linux (Bubblewrap), and each cell is a short form of what was printed when the recipes ran on 2026-12-26 with wxc-exec and lxc-exec. In the four file rows, Windows printed \"Access is denied.\" every time. Linux printed No such file or directory for reading a file with no grant and for reading in a denied folder, Permission denied for reading a denied file, and Read-only file system for writing to a read-only path. An outline and note 1 around the first three Linux cells say that Linux shows how a path is hidden: a path with no grant does not exist, a denied folder is empty, and a denied file is a /dev/null that cannot be opened. For reaching an address that no rule allows and for going around the proxy, Windows failed with curl: (7) after 5 ms and 4 ms, and Linux timed out after 5 seconds with curl: (28); note 2 on these two Linux cells says that Linux timed out while Windows failed at once; with rules or a proxy, curl on Linux waited for its own timeout. For reaching a host that the proxy refuses, both systems got response 403, but curl exited with 7 on Windows and 56 on Linux. For running past process.timeout, both systems gave backend_error, with exit code -1 on Windows and 255 on Linux. One outline and note 3 around these two rows say that exit codes look different on each system: on the same 403, the two curl versions exited with 7 and 56, and Linux shells show -1 as 255, so check for the 403 or backend_error, not the exit code. A highlighted band at the bottom gives the conclusion: test that access fails, not for one message; run what must fail next to what must work, on each system, and give every client a timeout.",
      }));
      return f;
    },
  },
];
