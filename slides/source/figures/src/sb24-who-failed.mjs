import { checkedGuides06, footer } from "./_shared.mjs";

// Deck B, slide 24: doc 10's "First, find out who failed" (figure F10) for a slide, without the column of sections to
// read next; the speaker notes point to doc 10 and the triage script. The caution keeps the exception and the reason to
// prefer an SDK's typed errors.
export default [
  {
    id: "SB24", slug: "who-failed", archetype: "rows", anchor: "none",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "まず、何が失敗したかを見分ける：MXC、バックエンド、コマンド", en: "First find out who failed: MXC, the backend or the command" }),
        subtitle: t({ ja: "stderr のエラーのエンベロープと、実行ツールの終了コードで、3 つを見分ける", en: "The error envelope on stderr and the executor's exit code tell the three apart" }),
        footer: footer(checkedGuides06, t, { ja: "本ガイドの docs/ja/10-troubleshooting.md（2026-12-26 に wxc-exec と lxc-exec で実行）", en: "This guide's docs/en/10-troubleshooting.md (runs of 2026-12-26 with wxc-exec and lxc-exec)" }),
      });
      const text = (ja, en) => t({ ja, en });
      const code = value => ({ text: value, weight: 700 });
      const sub = (ja, en) => ({ text: text(ja, en), role: "label", fill: "sub" });
      kit.rows(f, {
        arrows: false,
        columns: [
          { title: text("失敗したもの", "What failed"), weight: 1.25 },
          { title: text("見えるもの", "What you see"), weight: 1.45 },
          { title: text("終了コード", "Exit code"), weight: 0.8 },
        ],
        rows: [
          [{ blocks: [{ text: text("MXC がリクエストを拒否した", "MXC refused the request"), weight: 700 }, sub("何も起動していない", "Nothing started")] },
            [{ text: text("stderr の最後に {\"error\":…} の 1 行", "Stderr ends with one line, {\"error\":...}") }, sub("malformed_request、policy_validation", "malformed_request, policy_validation")],
            [code("1")]],
          [{ blocks: [{ text: text("バックエンドが失敗した", "The backend failed"), weight: 700 }, sub("サンドボックスを用意または実行できない", "Could not provide or run the sandbox")] },
            [{ text: text("エンベロープの backend_unavailable", "backend_unavailable in the envelope") }, { text: text("または backend_error", "or backend_error") }],
            [code("-1"), sub("Linux のシェルでは 255", "255 in Linux shells")]],
          [{ blocks: [{ text: text("コマンドが失敗した", "The command failed"), weight: 700 }, sub("サンドボックスの中で動いた", "It ran in the sandbox")] },
            [{ text: text("エンベロープはない", "No envelope") }, sub("メッセージはコマンド自身のもの", "The messages are the command's own")],
            [code(text("コマンドのもの", "The command's own")), sub("1 や 255 のこともある", "It can also be 1 or 255")]],
        ],
        caution: {
          tone: "neutral",
          title: text("確実に分けるには、SDK の型付きのエラーを使う", "To tell them apart reliably, use an SDK's typed errors"),
          text: text("コマンドもエンベロープに似た行を出せる。0xC0000142 は backend_error でも、終了コードはプログラムのもの", "A command can print a look-alike line, and 0xC0000142 gives backend_error with the program's own exit code"),
        },
      });
      f.desc(t({
        ja: "実行がうまくいかなかったときに、何が失敗したかを見分けるための表。行は失敗しうる 3 つのもの、列は失敗したもの、見えるもの、終了コード。1 行目は、MXC がリクエストを拒否した場合で、何も起動していない。stderr の最後に {\"error\":…} の 1 行があり、コードは malformed_request や policy_validation など。終了コードは 1。2 行目は、バックエンドが失敗した場合で、サンドボックスを用意または実行できない。エンベロープは backend_unavailable か backend_error で、終了コードは -1、Linux のシェルでは 255。3 行目は、コマンドがサンドボックスの中で動いて失敗した場合で、エンベロープはなく、メッセージはコマンド自身のもの。終了コードもコマンドのもので、1 や 255 のこともある。下の帯は、確実に分けるには SDK の型付きのエラーを使うこと。コマンドもエンベロープに似た行を出せ、0xC0000142 は backend_error でも、終了コードはプログラムのもの。",
        en: "A table for telling what failed when a run goes wrong. The rows are the three things that can fail, and the columns are what failed, what you see and the exit code. In the first row, MXC refused the request and nothing started: stderr ends with one line, {\"error\":...}, with a code such as malformed_request or policy_validation, and the exit code is 1. In the second row, the backend failed: it could not provide or run the sandbox. The envelope says backend_unavailable or backend_error, and the exit code is -1, shown as 255 in Linux shells. In the third row, the command ran in the sandbox and failed: there is no envelope, the messages are the command's own, and so is the exit code, which can also be 1 or 255. A band at the bottom says to use an SDK's typed errors to tell them apart reliably: a command can print a look-alike line, and 0xC0000142 gives backend_error with the program's own exit code.",
      }));
      return f;
    },
  },
];
