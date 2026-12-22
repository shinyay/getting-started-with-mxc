import { checkedArchitecture, footerGroups } from "./_shared.mjs";

// Architecture 13: a first walk through the code, as a table. Each row is one stop of a one-shot ProcessContainer
// request on its way from wxc-exec to CreateProcessW: the file and line at v1.3.0, what happens there, and which
// architecture document of this guide explains it. The rows are the flow, so the columns have no arrows.
export default [
  {
    id: "A13", slug: "first-walk", archetype: "rows", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "1 つのリクエストは、コードの 6 つの段を通って CreateProcessW に届く", en: "One request passes six steps in the code on its way to CreateProcessW" }),
        subtitle: t({ ja: "ProcessContainer のワンショットのリクエストを wxc-exec から追う。右端の番号は、本ガイドのアーキテクチャ文書", en: "A one-shot ProcessContainer request, followed from wxc-exec; the numbers on the right are this guide's architecture documents" }),
        footer: footerGroups(checkedArchitecture, t,
          { ja: "microsoft/mxc v1.3.0 の src/tools/wxc/src/main.rs、src/mxc-sdk/src/core（mxc_common、mxc_engine）、src/mxc-sdk/src/backends/process_container/common", en: "microsoft/mxc v1.3.0 src/tools/wxc/src/main.rs; src/mxc-sdk/src/core (mxc_common, mxc_engine); src/mxc-sdk/src/backends/process_container/common" },
          { ja: "docs/development/architecture/repository-architecture.md", en: "docs/development/architecture/repository-architecture.md" }),
      });
      const text = (ja, en) => t({ ja, en });
      const step = (ja, en) => t({ ja, en });
      kit.rows(f, {
        arrows: false,
        columns: [
          { title: text("段", "Step"), weight: 0.95 },
          { title: text("コード（v1.3.0）", "Code (v1.3.0)"), weight: 1.1 },
          { title: text("すること", "What happens"), weight: 1.95 },
          { title: text("文書", "Doc"), weight: 0.45 },
        ],
        rows: [
          [step("1 受け取る", "1 Receive"), "wxc/src/main.rs L1262",
            text("wxc-exec が JSON をパーサーに渡す", "wxc-exec hands the JSON to the parser"), "01"],
          [step("2 契約を選ぶ", "2 Pick the contract"), "config_parser.rs L727",
            text("版で契約を選び、アダプターが共通のリクエストにする", "The version picks a contract; its adapter builds the common request"), text("02、03", "02, 03")],
          [step("3 バックエンドを選ぶ", "3 Pick a backend"), "wxc/src/main.rs L1497\nmxc_engine/run.rs L59",
            text("resolve_runner が選び、実験的な機能の関門を通す", "resolve_runner picks a backend and applies the experimental gate"), "09"],
          [step("4 ランナーを組む", "4 Build the runner"), "base_container_runner.rs L342",
            text("for_request が ProcessContainer のランナーを作る", "for_request builds the ProcessContainer runner"), "04"],
          [step("5 環境を作る", "5 Create the environment"), "base_container_runner.rs L981\nsecenv.rs L759",
            text("secenv が processmodel.dll の CreateProcessSecurityEnvironment を呼び、セキュリティ環境を作る", "secenv calls CreateProcessSecurityEnvironment, an export of processmodel.dll, to create the security environment"), "04"],
          [step("6 起動する", "6 Launch"), "base_container_runner.rs L1301",
            text("CreateProcessW がワークロードを起動する", "CreateProcessW starts the workload"), "04"],
        ],
      });
      f.desc(t({
        ja: "ProcessContainer のワンショットのリクエストが、wxc-exec から CreateProcessW に届くまでの 6 つの段を、上から順に表にした図。列は、段、v1.3.0 のコードのファイルと行、そこですること、詳しく説明している本ガイドのアーキテクチャ文書の番号。1 は受け取る段で、wxc/src/main.rs の 1262 行で、wxc-exec が JSON をパーサーに渡す（01）。2 は契約を選ぶ段で、config_parser.rs の 727 行で、版で契約が決まり、そのアダプターが共通のリクエストを作る（02、03）。3 はバックエンドを選ぶ段で、wxc/src/main.rs の 1497 行と mxc_engine/run.rs の 59 行で、resolve_runner がバックエンドを選び、実験的な機能の関門を通す（09）。4 はランナーを組む段で、base_container_runner.rs の 342 行で、for_request がリクエストから ProcessContainer のランナーを作る（04）。5 は環境を作る段で、base_container_runner.rs の 981 行と secenv.rs の 759 行で、secenv が processmodel.dll の CreateProcessSecurityEnvironment を呼び、セキュリティ環境を作る（04）。6 は起動する段で、base_container_runner.rs の 1301 行で、CreateProcessW がワークロードを起動する（04）。",
        en: "The six steps of a one-shot ProcessContainer request from wxc-exec to CreateProcessW, as a table read from top to bottom. The columns are the step, the file and line of the code at v1.3.0, what happens there, and the number of this guide's architecture document that explains it. Step 1, receive: at line 1262 of wxc/src/main.rs, wxc-exec hands the JSON to the parser (01). Step 2, pick the contract: at line 727 of config_parser.rs, the version picks a contract, and its adapter builds the common request (02, 03). Step 3, pick a backend: at line 1497 of wxc/src/main.rs and line 59 of mxc_engine/run.rs, resolve_runner picks a backend and applies the experimental gate (09). Step 4, build the runner: at line 342 of base_container_runner.rs, for_request builds the ProcessContainer runner from the request (04). Step 5, create the environment: at line 981 of base_container_runner.rs and line 759 of secenv.rs, secenv calls CreateProcessSecurityEnvironment, an export of processmodel.dll, to create the security environment (04). Step 6, launch: at line 1301 of base_container_runner.rs, CreateProcessW starts the workload (04).",
      }));
      return f;
    },
  },
];
