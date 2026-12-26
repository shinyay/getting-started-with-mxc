import { checkedGuides06, footerGroups } from "./_shared.mjs";

// Reference, cheat sheet: what the executor's checks find before a run. Each row is one request file of lab L200-05,
// step 4, sent to wxc-exec on Windows with --probe, with --dry-run, and as a real run. Each column is a separate call
// (the lab ran --dry-run before --probe), so the columns have no arrows between them. A
// check mark means that the check stopped the request, a cross that it let a faulty request through. The last row is
// a valid request whose command exits with 1, which gives the same exit code as a refusal. The band names both limits
// and what to use instead.
export default [
  {
    id: "R02", slug: "pre-run-checks", archetype: "rows", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "2 つの確認を通ったリクエストでも、実行すると失敗することがある", en: "A request that passes both checks can still fail when it runs" }),
        subtitle: t({ ja: "列ごとに、Windows の wxc-exec を別々に呼んだ結果。--probe、--dry-run、実際の実行", en: "Each column is a separate call to wxc-exec on Windows: --probe, --dry-run, or a real run" }),
        footer: footerGroups(checkedGuides06, t,
          { ja: "本ガイドの workshops/L200-05-pre-run-checks の手順 4（2026-12-23 に wxc-exec 1.3.0+6ed7dd96 で実行。Windows 11 ビルド 26300.10191）", en: "This guide's workshops/L200-05-pre-run-checks, step 4 (run on 2026-12-23 with wxc-exec 1.3.0+6ed7dd96 on Windows 11 build 26300.10191)" },
          { ja: "microsoft/mxc v1.3.0 の src/tools/wxc/src/main.rs と docs/development/architecture/versioning.md", en: "microsoft/mxc v1.3.0 src/tools/wxc/src/main.rs; docs/development/architecture/versioning.md" }),
      });
      const text = (ja, en) => t({ ja, en });
      const request = (file, ja, en) => [{ text: file, weight: 700 }, { text: text(ja, en), role: "label", fill: "sub", tight: true }];
      const caught = [{ items: [{ mark: "check", text: text("止めた：終了コード 1", "Stopped it: exit code 1") }] }];
      const missed = [{ items: [{ mark: "cross", text: text("通した：終了コード 0", "Let it through: exit code 0") }] }];
      const notRun = [{ text: text("試していない", "Not tried"), role: "label", fill: "sub" }];
      const outcome = (ja, en, subJa, subEn) => [{ text: text(ja, en), weight: 700 }, { text: text(subJa, subEn), role: "label", fill: "sub", tight: true }];
      kit.rows(f, {
        arrows: false,
        columns: [
          { title: text("リクエスト", "Request"), weight: 1.35 },
          { title: "--probe", weight: 0.9 },
          { title: "--dry-run", weight: 0.9 },
          { title: text("実行", "Run"), weight: 1.5 },
        ],
        rows: [
          [request("relative-path.json", "ポリシーに相対パス", "A relative path in the policy"),
            caught,
            caught,
            outcome("MXC が拒否した：終了コード 1", "MXC refused it: exit code 1", "policy_validation", "policy_validation")],
          [request("env-without-systemroot.json", "SYSTEMROOT のない process.env", "process.env without SYSTEMROOT"),
            missed,
            caught,
            outcome("MXC が拒否した：終了コード 1", "MXC refused it: exit code 1", "policy_validation", "policy_validation")],
          [request("missing-program.json", "存在しないプログラム", "A program that does not exist"),
            missed,
            missed,
            outcome("起動できなかった：終了コード -1", "It failed to start: exit code -1", "backend_error", "backend_error")],
          [request("workload-exit-1.json", "コマンドが 1 で終わる", "The command exits with 1"),
            notRun,
            notRun,
            outcome("コマンドが終わった：終了コード 1", "The command exited: exit code 1", "エンベロープなし", "No envelope")],
        ],
        takeaway: {
          icon: "alert",
          lead: text("確認にも終了コードにも限界がある", "Checks and exit codes have limits"),
          text: text("どちらの確認もプログラムを起動しない。終了コード 1 は MXC の拒否でもコマンドの終了でも出る。確実に見分けるには SDK の型付きのエラーを使う", "Neither check starts the program. Exit code 1 can be MXC's refusal or the command's own exit; to tell them apart reliably, use an SDK's typed errors"),
        },
      });
      f.desc(t({
        ja: "4 つのリクエストファイルについて、Windows の wxc-exec を --probe 付き、--dry-run 付き、実際の実行の 3 通りで呼んだ結果の表。列は左から、リクエスト、--probe、--dry-run、実行で、結果の 3 列は、それぞれ wxc-exec を別々に呼んだもの。確認の 2 列の印は、チェックの印が止めた（終了コード 1）、× の印が通した（終了コード 0）。1 行目の relative-path.json（ポリシーに相対パス）は、--probe も --dry-run も止め、実行では MXC が拒否した（終了コード 1、policy_validation）。2 行目の env-without-systemroot.json（SYSTEMROOT のない process.env）は、--probe が通し、--dry-run が止め、実行では MXC が拒否した（終了コード 1、policy_validation）。3 行目の missing-program.json（存在しないプログラム）は、--probe も --dry-run も通し、実行では起動できなかった（終了コード -1、backend_error）。4 行目の workload-exit-1.json（コマンドが 1 で終わる）は、確認を試しておらず、実行ではコマンドが終わった（終了コード 1、エンベロープなし）。下の強調した帯は、確認にも終了コードにも限界があること。どちらの確認もプログラムを起動しない。終了コード 1 は MXC の拒否でもコマンドの終了でも出る。確実に見分けるには SDK の型付きのエラーを使う。",
        en: "A table of four request files given to wxc-exec on Windows with --probe, with --dry-run, and as a real run. The columns are, from left to right, the request, --probe, --dry-run and the run; each of the three result columns is a separate call to wxc-exec. In the two check columns, a check mark means that the check stopped the request (exit code 1), and a cross that it let the request through (exit code 0). Row 1, relative-path.json (a relative path in the policy): both --probe and --dry-run stopped it, and in the run MXC refused it (exit code 1, policy_validation). Row 2, env-without-systemroot.json (process.env without SYSTEMROOT): --probe let it through, --dry-run stopped it, and in the run MXC refused it (exit code 1, policy_validation). Row 3, missing-program.json (a program that does not exist): both --probe and --dry-run let it through, and in the run it failed to start (exit code -1, backend_error). Row 4, workload-exit-1.json (the command exits with 1): the checks were not tried, and in the run the command exited with 1 (exit code 1, no envelope). The highlighted band at the bottom says that checks and exit codes have limits: neither check starts the program. Exit code 1 can be MXC's refusal or the command's own exit; to tell them apart reliably, use an SDK's typed errors.",
      }));
      return f;
    },
  },
];
