import { checkedGuides06, footer } from "./_shared.mjs";

// Deck A, slide 13: the reference figure R02 for a slide. Each row is one request file of lab L200-05, step 4, given to
// wxc-exec on Windows with --probe, with --dry-run, and as a real run; each column is a separate call. A check mark
// means that the check stopped the request, a cross that it let a faulty request through.
export default [
  {
    id: "SA13", slug: "pre-run-checks", archetype: "rows", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "2 つの確認を通っても、実行すると失敗することがある", en: "A request can pass both checks and still fail when it runs" }),
        subtitle: t({ ja: "Windows の wxc-exec を、--probe、--dry-run、実際の実行の 3 通りで別々に呼んだ", en: "Three separate calls to wxc-exec on Windows: --probe, --dry-run and a real run" }),
        footer: footer(checkedGuides06, t, { ja: "本ガイドの workshops/L200-05-pre-run-checks の手順 4（2026-12-23、wxc-exec 1.3.0）", en: "This guide's workshops/L200-05-pre-run-checks, step 4 (2026-12-23, wxc-exec 1.3.0)" }),
      });
      const text = (ja, en) => t({ ja, en });
      const request = (ja, en) => [{ text: text(ja, en), weight: 700 }];
      const caught = [{ items: [{ mark: "check", text: text("止めた", "Stopped it") }] }];
      const missed = [{ items: [{ mark: "cross", text: text("通した", "Let it through") }] }];
      const notRun = [{ text: text("試していない", "Not tried"), fill: "sub" }];
      const outcome = (ja, en) => [{ text: text(ja, en), weight: 700 }];
      const code = value => [{ text: value, weight: 700 }];
      kit.rows(f, {
        arrows: false,
        columns: [
          { title: text("リクエスト", "Request"), weight: 1.5 },
          { title: "--probe", weight: 0.85 },
          { title: "--dry-run", weight: 0.85 },
          { title: text("実行", "Run"), weight: 1.05 },
          { title: text("終了コード", "Exit code"), weight: 0.62 },
        ],
        rows: [
          [request("ポリシーに相対パス", "A relative path in the policy"), caught, caught, outcome("MXC が拒否", "MXC refused it"), code("1")],
          [request("SYSTEMROOT のない環境変数", "process.env without SYSTEMROOT"), missed, caught, outcome("MXC が拒否", "MXC refused it"), code("1")],
          [request("存在しないプログラム", "A program that does not exist"), missed, missed, outcome("起動できない", "Failed to start"), code("-1")],
          [request("コマンドが 1 で終わる", "The command exits with 1"), notRun, notRun, outcome("コマンドが終了", "The command exited"), code("1")],
        ],
        takeaway: {
          icon: "alert",
          lead: text("確認にも終了コードにも限界がある", "Checks and exit codes have limits"),
          text: text("どちらの確認もプログラムを起動しない。終了コード 1 は、MXC の拒否でもコマンドの終了でも出る", "Neither check starts the program, and exit code 1 can mean MXC refused or the command exited"),
        },
      });
      f.desc(t({
        ja: "4 つのリクエストを、Windows の wxc-exec に --probe 付き、--dry-run 付き、実際の実行の 3 通りで別々に渡した結果の表（本ガイドの L200-05 の手順 4、2026-12-23）。確認の 2 列の印は、チェックの印が止めた、× の印が通した。1 行目、ポリシーに相対パスがあるリクエストは、--probe も --dry-run も止め、実行では MXC が拒否した（終了コード 1）。2 行目、SYSTEMROOT のない環境変数（process.env）は、--probe が通し、--dry-run が止め、実行では MXC が拒否した（終了コード 1）。3 行目、存在しないプログラムは、--probe も --dry-run も通し、実行では起動できなかった（終了コード -1）。4 行目、コマンドが 1 で終わるリクエストは、確認を試しておらず、実行ではコマンドが終わった（終了コード 1）。下の強調した帯は、確認にも終了コードにも限界があること。どちらの確認もプログラムを起動せず、終了コード 1 は MXC の拒否でもコマンドの終了でも出る。",
        en: "A table of four requests given to wxc-exec on Windows in three separate calls: with --probe, with --dry-run, and as a real run (this guide's L200-05, step 4, 2026-12-23). In the two check columns, a check mark means that the check stopped the request, and a cross that it let the request through. Row 1, a relative path in the policy: both --probe and --dry-run stopped it, and in the run MXC refused it (exit code 1). Row 2, process.env without SYSTEMROOT: --probe let it through, --dry-run stopped it, and in the run MXC refused it (exit code 1). Row 3, a program that does not exist: both checks let it through, and in the run it failed to start (exit code -1). Row 4, a command that exits with 1: the checks were not tried, and in the run the command exited (exit code 1). The highlighted band at the bottom says that checks and exit codes have limits: neither check starts the program, and exit code 1 can mean that MXC refused the request or that the command exited with 1.",
      }));
      return f;
    },
  },
];
