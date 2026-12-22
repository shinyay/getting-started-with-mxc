import { checkedArchitecture, footerGroups } from "./_shared.mjs";

// Architecture 09: which entry points can authorize an experimental backend. Rows are the entry points, columns the
// backends; a mark says whether the request passes the engine's opt-in check (require_experimental_optin). The notes
// tie the wxc-exec rows to this guide's runs: passing the check is not the same as running (Windows Sandbox stopped at
// the host check). The SDK rows come from the v1.3.0 documents and code; this page did not run them.
export default [
  {
    id: "A09", slug: "experimental-opt-in", archetype: "matrix", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "実験的なバックエンドを許可できる入口は、2 つだけ", en: "Only two entry points can authorize an experimental backend" }),
        subtitle: t({ ja: "許可がなければ、エンジンが処理の前に backend_unavailable を返す。本番のバックエンドに許可は要らない", en: "Without the opt-in, the engine returns backend_unavailable before any work; production backends need none" }),
        footer: footerGroups(checkedArchitecture, t,
          { ja: "microsoft/mxc v1.3.0 の src/mxc-sdk/src/core/mxc_engine の backend_registry.rs、experimental.rs", en: "microsoft/mxc v1.3.0 src/mxc-sdk/src/core/mxc_engine: backend_registry.rs, experimental.rs" },
          { ja: "docs/development/architecture/versioning.md、docs/backends/w365agents/w365agents-backend.md", en: "docs/development/architecture/versioning.md, docs/backends/w365agents/w365agents-backend.md" },
          { ja: "本ガイドの実行：wxc-exec v1.3.0、Windows 11 26H2（ビルド 26300.10191）", en: "this guide's runs: wxc-exec v1.3.0 on Windows 11 26H2 (build 26300.10191)" }),
      });
      const text = (ja, en) => t({ ja, en });
      const blocked = ["yes", "no", "no", "no", "no"];
      const allowed = ["yes", "yes", "yes", "yes", "maybe"];
      kit.matrix(f, {
        labelWidth: 244, asideWidth: 356,
        marks: {
          yes: text("許可の確認を通る", "Passes the opt-in check"),
          no: "backend_unavailable",
          maybe: text("承認されたテナントだけ", "Approved tenants only"),
        },
        groups: [{ title: text("本番", "Production"), span: 1 }, { title: text("実験的", "Experimental"), span: 4 }],
        columns: [
          { title: "ProcessContainer", sub: text("ほかの本番も同じ", "Like all production") },
          { title: "MicroVM", sub: "NVX" },
          { title: "Hyperlight" },
          { title: "Windows Sandbox" },
          { title: "W365 for Agents", sub: text("ライフサイクル\n専用", "Lifecycle only") },
        ],
        rows: [
          { section: "wxc-exec" },
          { label: text("--experimental なし", "Without --experimental"), cells: blocked },
          { label: text("--experimental あり", "With --experimental"), cells: allowed },
          { section: text("V1.Dev の JSON API", "V1.Dev JSON APIs") },
          { label: text("実験用オプションなし", "Experimental off"), cells: blocked },
          { label: text("実験用オプションあり", "Experimental on"), cells: allowed },
          { section: text("型付きの V1 API", "Typed V1 APIs") },
          { label: text("すべての操作", "Every operation"), cells: blocked },
        ],
        highlight: [
          { rows: [0, 1], columns: [1, 2], note: 1 },
          { rows: [1, 1], columns: [3, 3], note: 2 },
          { rows: [4, 4], columns: [1, 4], tone: "stop", note: 3 },
        ],
        notes: [
          { title: text("この PC で確かめた", "Checked on this PC"),
            text: text("なしは backend_unavailable。ありは両方とも動き、終了コード 0（2026-12-22）", "Without the flag: backend_unavailable; with it, both ran, exit code 0 (2026-12-22)") },
          { title: text("通っても、ホストで止まりうる", "Passing is not running"),
            text: text("機能が無効なので、\nホストの確認で\nbackend_unavailable\n（終了コード -1）", "The feature is disabled: the host check gave backend_unavailable, exit code -1") },
          { title: text("型付きの V1 は許可しない", "Typed V1 never authorizes"),
            text: text("experimental を常にオフで渡す", "They always pass experimental as off") },
        ],
        takeaway: {
          icon: "beaker", lead: text("4 つがそろって動く", "Four checks line up"),
          text: text("レジストリが実験的と分類し、設定は 1.1.0-alpha の契約にあり、呼び出し側が許可し、エンジンが処理の前に確かめる", "The registry marks it experimental, its settings are in the 1.1.0-alpha contract, the caller opts in, and the engine checks before any work"),
        },
      });
      f.desc(t({
        ja: "実験的なバックエンドを許可できる入口を、行に入口、列にバックエンドを置いた表で示した図。印は、エンジンの許可の確認を通るかどうか。列は、本番の ProcessContainer（ほかの本番のバックエンドも同じ）と、実験的な MicroVM（NVX）、Hyperlight、Windows Sandbox、W365 for Agents（ライフサイクル専用）。wxc-exec の --experimental なしの行は、ProcessContainer だけが通り、実験的な 4 つは backend_unavailable。--experimental ありの行は、MicroVM、Hyperlight、Windows Sandbox が通り、W365 for Agents は承認されたテナントだけ。V1.Dev の JSON API も同じで、実験用のオプションがなければ実験的な 4 つは backend_unavailable、あれば通る（W365 for Agents は承認されたテナントだけ）。型付きの V1 API の行（作成と実行もライフサイクルも含む、すべての操作）は、ProcessContainer だけが通り、実験的な 4 つは backend_unavailable。右の注は 3 つ。注 1 は wxc-exec の 2 行の MicroVM と Hyperlight の枠で、この PC で確かめた結果。--experimental なしでは backend_unavailable、ありではどちらも終了コード 0 で動いた（2026-12-22）。注 2 は --experimental ありの Windows Sandbox の枠で、確認を通っても、機能が無効なため、ホストの確認で backend_unavailable、終了コード -1 になった。注 3 は型付きの V1 API の実験的な 4 列を囲む赤い枠で、型付きの V1 API は experimental を常にオフで渡すので、許可を出さない。V1.Dev と型付きの V1 の行は v1.3.0 の文書とコードによるもので、このページでは実行していない。下の強調した帯は、4 つがそろって動くこと。レジストリが実験的と分類し、設定は 1.1.0-alpha の契約にあり、呼び出し側が許可し、エンジンが処理の前に確かめる。",
        en: "The entry points that can authorize an experimental backend, as a table with entry points in rows and backends in columns. A mark says whether a request passes the engine's opt-in check. The columns are the production ProcessContainer (like every production backend) and the experimental MicroVM (NVX), Hyperlight, Windows Sandbox and W365 for Agents (lifecycle only). In the wxc-exec row without --experimental, only ProcessContainer passes, and the four experimental backends get backend_unavailable. In the row with --experimental, MicroVM, Hyperlight and Windows Sandbox pass, and W365 for Agents passes for approved tenants only. The V1.Dev JSON APIs behave the same way: without the experimental option the four experimental backends get backend_unavailable, and with it they pass (W365 for Agents for approved tenants only). In the typed V1 APIs row (every operation, create-and-run and lifecycle alike), only ProcessContainer passes, and the four experimental backends get backend_unavailable. Three notes are on the right. Note 1 frames MicroVM and Hyperlight in the two wxc-exec rows and gives this PC's results: without --experimental they got backend_unavailable, and with it both ran with exit code 0 (2026-12-22). Note 2 frames Windows Sandbox with --experimental: it passed the check, but because the feature is disabled, the host check returned backend_unavailable with exit code -1. Note 3 is a red frame around the four experimental columns of the typed V1 row: the typed V1 APIs always pass experimental as off, so they never authorize. The V1.Dev and typed V1 rows come from the v1.3.0 documents and code; this page did not run them. The highlighted band at the bottom says that four checks line up: the registry marks the backend experimental, its settings are in the 1.1.0-alpha contract, the caller opts in, and the engine checks before any work.",
      }));
      return f;
    },
  },
];
