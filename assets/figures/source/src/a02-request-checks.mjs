import { checkedArchitecture, footerAt } from "./_shared.mjs";

// Architecture 02: the checks between the request JSON and a running process, left to right. Each stage names the
// code that refuses there, from versioning.md and this guide's runs. The caution band is the run where a
// schema-valid request reached the backend and was refused there.
export default [
  {
    id: "A02", slug: "request-checks", archetype: "pipeline", anchor: "none",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "リクエストがどこで止まるかで、返るエラーが決まる", en: "Where a request stops decides which error it gets" }),
        subtitle: t({ ja: "解析はリクエストの形を断り、エンジンとバックエンドはこのホストで動かせないものを断る", en: "Parsing refuses the shape of a request; the engine and the backend refuse what this host cannot run" }),
        footer: footerAt(checkedArchitecture, t,
          { ja: "microsoft/mxc v1.3.0 の src/mxc-sdk/src/core の mxc_contract/version.rs、mxc_common/config_parser.rs、mxc_engine/run.rs、docs/development/architecture/versioning.md", en: "microsoft/mxc v1.3.0 src/mxc-sdk/src/core: mxc_contract/version.rs, mxc_common/config_parser.rs, mxc_engine/run.rs; docs/development/architecture/versioning.md" },
          { ja: "本ガイドの実行：wxc-exec v1.3.0、Windows 11 26H2（ビルド 26300.10191）", en: "this guide's runs: wxc-exec v1.3.0 on Windows 11 26H2 (build 26300.10191)" }),
      });
      const text = (ja, en) => t({ ja, en });
      const refuse = (what, code) => ({ mark: "cross", text: t(what), sub: code });
      kit.pipeline(f, {
        arrowGap: 30, weights: [0.95, 0.95, 0.99, 1.08, 1.03],
        stages: [
          { number: 1, title: text("版を読む", "Read the version"),
            blocks: [
              { text: text("probe_version は version だけを読む", "probe_version reads only version") },
              { items: [refuse({ ja: "ない、または登録されていない", en: "Missing or not registered" }, "malformed_request (1)")] }] },
          { number: 2, title: text("版どおりに解析する", "Parse exactly"),
            blocks: [
              { text: text("版ごとの閉じた型で解析する", "One closed parser per version") },
              { items: [refuse({ ja: "未知のフィールド（1.0.0 の services など）", en: "Unknown field, such as services in 1.0.0" }, "malformed_request (1)")] }] },
          { number: 3, title: text("正規化する", "Normalize"),
            blocks: [
              { text: text("CommonRequestIR から\nExecutionRequest へ", "CommonRequestIR becomes ExecutionRequest") },
              { items: [refuse({ ja: "ワンショットに phase がある", en: "A one-shot with a phase" }, "malformed_request (1)")] }] },
          { number: 4, title: text("バックエンドを選ぶ", "Choose a backend"),
            blocks: [
              { text: text("resolve_runner が containment を解決する", "resolve_runner resolves containment") },
              { items: [
                refuse({ ja: "実験的で、許可がない", en: "Experimental, no opt-in" }, "backend_unavailable (-1)"),
                refuse({ ja: "ビルドにない、ほかの OS のもの", en: "Not built in, or another OS" }, "unsupported_containment (1)")] }] },
          { number: 5, title: text("このホストで強制する", "Enforce on this host"),
            blocks: [
              { text: text("ランナーがサンドボックスを作る", "The runner builds the sandbox") },
              { items: [
                refuse({ ja: "ホストが強制できない", en: "The host cannot enforce it" }, "backend_unavailable (-1)"),
                refuse({ ja: "実行中に失敗する", en: "Fails during the run" }, "backend_error (-1)"),
                { mark: "check", text: text("通れば、封じ込めたプロセスが動く", "Otherwise the contained process runs"), sub: text("終了コードはワークロードのもの", "The workload's exit code") }] }] },
        ],
        caution: {
          title: text("スキーマに合っていても、強制できるとは限らない", "Schema-valid is not the same as enforceable"),
          text: text("この PC では、1.1.0-alpha で processContainer.services を指定したリクエストが 1〜4 を通り、5 で backend_unavailable になった。PSEC 1.3 がないため（2026-12-22）", "On this PC, a 1.1.0-alpha request with processContainer.services passed checks 1 to 4 and got backend_unavailable at 5, because PSEC 1.3 is missing (2026-12-22)"),
        },
      });
      f.desc(t({
        ja: "リクエストの JSON がプロセスとして動くまでの 5 つの確認を、左から右へ並べた図。各段の下に、そこで止まったときに返るエラーのコードと終了コードを書いた。1 は版を読む段で、probe_version は version だけを読み、version がない、または登録されていなければ malformed_request（終了コード 1）。2 は版どおりに解析する段で、版ごとの閉じた型で解析し、1.0.0 の services のような未知のフィールドは malformed_request（1）。3 は正規化の段で、CommonRequestIR を ExecutionRequest にする。ワンショットのリクエストに phase があると malformed_request（1）。4 はバックエンドを選ぶ段で、resolve_runner が containment を解決する。実験的なバックエンドを許可なしで使うと backend_unavailable（-1）、ビルドに含まれないものやほかの OS のものは unsupported_containment（1）。5 はこのホストで強制する段で、ランナーがサンドボックスを作る。ホストが強制できなければ backend_unavailable（-1）、実行中に失敗すれば backend_error（-1）。通れば封じ込めたプロセスが動き、終了コードはワークロードのものになる。下の赤い帯は、スキーマに合っていても強制できるとは限らないこと。この PC では、1.1.0-alpha で processContainer.services を指定したリクエストが 1〜4 を通り、5 で backend_unavailable になった。PSEC 1.3 がないためで、2026-12-22 に確かめた。",
        en: "The five checks between a request JSON and a running process, from left to right. Under each stage is the error code, with the exit code, that a request gets when it stops there. Stage 1 reads the version: probe_version reads only version, and a missing or unregistered version gets malformed_request (exit 1). Stage 2 parses exactly, with one closed parser per version; an unknown field, such as services in 1.0.0, gets malformed_request (1). Stage 3 normalizes CommonRequestIR into ExecutionRequest; a one-shot request with a phase gets malformed_request (1). Stage 4 chooses a backend: resolve_runner resolves containment; an experimental backend without the opt-in gets backend_unavailable (-1), and a backend that is not built in or belongs to another OS gets unsupported_containment (1). Stage 5 enforces on this host: the runner builds the sandbox; if the host cannot enforce the request, it gets backend_unavailable (-1), and a failure during the run gets backend_error (-1). Otherwise the contained process runs, and the exit code is the workload's. A red band at the bottom says that schema-valid is not the same as enforceable: on this PC, on 2026-12-22, a 1.1.0-alpha request with processContainer.services passed checks 1 to 4 and got backend_unavailable at 5, because PSEC 1.3 is missing.",
      }));
      return f;
    },
  },
];
