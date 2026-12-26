import { checkedGuides06, footerGroups } from "./_shared.mjs";

// Doc 10: who failed. Each row is one of the three things that can fail, with what the caller sees, the executor's
// exit code and the section of the doc to read next. The caution band holds the exception (a backend_error with the
// program's exit code) and the reason to prefer an SDK's typed errors.
export default [
  {
    id: "F10", slug: "who-failed", archetype: "rows", anchor: "none",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "まず、何が失敗したかを見分ける：MXC、バックエンド、コマンド", en: "First find out who failed: MXC, the backend or the command" }),
        subtitle: t({ ja: "stderr のエラーのエンベロープと、実行ツールの終了コードで、3 つを見分ける", en: "The error envelope on stderr and the executor's exit code tell the three apart" }),
        footer: footerGroups(checkedGuides06, t,
          { ja: "本ガイドの docs/ja/10-troubleshooting.md（2026-12-26 に wxc-exec と lxc-exec で実行）", en: "This guide's docs/en/10-troubleshooting.md (runs of 2026-12-26 with wxc-exec and lxc-exec)" },
          { ja: "microsoft/mxc v1.3.0 の src/mxc-sdk/src/core/mxc_common の mxc_error.rs と script_runner.rs", en: "microsoft/mxc v1.3.0 src/mxc-sdk/src/core/mxc_common: mxc_error.rs, script_runner.rs" }),
      });
      const text = (ja, en) => t({ ja, en });
      const code = value => ({ text: value, weight: 700 });
      kit.rows(f, {
        arrows: false,
        columns: [
          { title: text("失敗したもの", "What failed"), weight: 1.3 },
          { title: text("見えるもの", "What you see"), weight: 1.8 },
          { title: text("終了コード", "Exit code"), weight: 0.9 },
          { title: text("次に読む節", "Read next"), weight: 1.0 },
        ],
        rows: [
          [{ blocks: [{ text: text("MXC がリクエストを拒否した", "MXC refused the request"), weight: 700 }, { text: text("何も起動していない", "Nothing started"), role: "label", fill: "sub" }] },
            [{ text: text("stderr の最後に {\"error\":{\"code\":…}} の 1 行", "Stderr ends with one line, {\"error\":{\"code\":…}}") },
              { text: text("malformed_request、policy_validation など", "malformed_request, policy_validation and others"), role: "label", fill: "sub" }],
            [code("1")],
            text("MXC がリクエストを拒否したとき", "When MXC refuses the request")],
          [{ blocks: [{ text: text("バックエンドがサンドボックスを用意または実行できなかった", "The backend could not provide or run the sandbox"), weight: 700 }] },
            [{ text: text("backend_unavailable：バックエンドに必要なものが、ホストにない", "backend_unavailable: the host lacks what the backend needs") },
              { text: text("backend_error：サンドボックスが起動しなかった、\nまたは実行が失敗したかタイムアウトした", "backend_error: the sandbox did not start, or the run failed or timed out") }],
            [code("-1"), { text: text("Linux のシェルでは 255", "255 in Linux shells"), role: "label", fill: "sub" }],
            [{ text: text("実行の前に：ホストに必要なもの", "Before the run: what the host needs") }, { text: text("遅い実行、タイムアウト、終わらない実行", "Slow runs, timeouts and hangs") }]],
          [{ blocks: [{ text: text("コマンドがサンドボックスの中で動き、失敗した", "The command ran in the sandbox and failed"), weight: 700 }] },
            [{ text: text("エンベロープはない", "No envelope") },
              { text: text("終了コードとメッセージは、コマンド自身のもの", "The exit code and the messages are the command's own") }],
            [code(text("コマンドのもの", "The command's own")), { text: text("1 や 255 のこともある", "It can also be 1 or 255"), role: "label", fill: "sub" }],
            text("サンドボックスの中でコマンドが失敗したとき", "When the command fails inside the sandbox")],
        ],
        caution: {
          tone: "neutral",
          title: text("見分けにくい場合", "When the signs are not enough"),
          text: text("Windows で UI のポリシーにより起動できないプログラム（0xC0000142）は、backend_error でも終了コードはプログラムのもの。コマンドもエンベロープに似た行を出せるので、確実に分けるには SDK の型付きのエラーを使う", "On Windows, a program that the UI policy stops (0xC0000142) gives backend_error, but with its own exit code. A command can print a look-alike line, so use an SDK's typed errors to tell them apart"),
        },
      });
      f.desc(t({
        ja: "実行がうまくいかなかったときに、何が失敗したかを見分けるための表。行は失敗しうる 3 つ、列は失敗したもの、見えるもの、終了コード、次に読む節。1 行目は MXC がリクエストを拒否した場合で、何も起動していない。stderr の最後に {\"error\":{\"code\":…}} の 1 行があり、コードは malformed_request や policy_validation など。終了コードは 1 で、次に読むのは「MXC がリクエストを拒否したとき」。2 行目は、バックエンドがサンドボックスを用意または実行できなかった場合。backend_unavailable はバックエンドに必要なものがホストにないこと、backend_error はサンドボックスが起動しなかったか、実行が失敗したかタイムアウトしたことを表す。終了コードは -1 で、Linux のシェルでは 255 と表示される。次に読むのは「実行の前に：ホストに必要なもの」と「遅い実行、タイムアウト、終わらない実行」。3 行目は、コマンドがサンドボックスの中で動き、失敗した場合で、エンベロープはなく、終了コードとメッセージはコマンド自身のもの。その終了コードが 1 や 255 のこともある。次に読むのは「サンドボックスの中でコマンドが失敗したとき」。下の帯は見分けにくい場合で、Windows で UI のポリシーにより起動できないプログラム（0xC0000142）は、backend_error でも終了コードはプログラムのものになる。また、コマンドもエンベロープに似た行を出せるので、確実に分けるには SDK の型付きのエラーを使う。",
        en: "A table for telling what failed when a run goes wrong. The rows are the three things that can fail, and the columns are what failed, what you see, the exit code and the section to read next. In the first row, MXC refused the request and nothing started: stderr ends with one line, {\"error\":{\"code\":…}}, with a code such as malformed_request or policy_validation. The exit code is 1, and the section to read next is When MXC refuses the request. In the second row, the backend could not provide or run the sandbox: backend_unavailable means that the host lacks what the backend needs, and backend_error that the sandbox did not start, or the run failed or timed out. The exit code is -1, shown as 255 in Linux shells, and the sections to read next are Before the run: what the host needs, and Slow runs, timeouts and hangs. In the third row, the command ran in the sandbox and failed: there is no envelope, and the exit code and the messages are the command's own, which can also be 1 or 255. The section to read next is When the command fails inside the sandbox. A band at the bottom covers the cases where these signs are not enough: on Windows, a program that the UI policy stops (0xC0000142) gives backend_error, but with its own exit code, and a command can print a line that looks like an envelope, so use an SDK's typed errors to tell them apart reliably.",
      }));
      return f;
    },
  },
];
