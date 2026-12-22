import { checkedArchitecture, footerGroups } from "./_shared.mjs";

// Architecture 11: the native capture pipeline of a request with captureDenials, from left to right. The order is the
// point: the trace starts before the workload can make its first access, and the denial files are written after the
// child is reaped. The two modes sit in stage 3 with their capabilities; the caution is the security warning of allow
// mode, with this guide's runs.
export default [
  {
    id: "A11", slug: "capture-pipeline", archetype: "pipeline", anchor: "dark-hub",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "キャプチャは、ワークロードより前にトレースを始め、終わった後に拒否を書き出す", en: "Capture starts the trace before the workload and writes the denials after it exits" }),
        subtitle: t({ ja: "captureDenials を含むリクエストの流れ。ネイティブの PSEC キャプチャがなければ、コンテナーを作る前に止まる", en: "The flow of a request with captureDenials; without native PSEC capture it stops before any container exists" }),
        footer: footerGroups(checkedArchitecture, t,
          { ja: "microsoft/mxc v1.3.0 の src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs、docs/learning-mode.md", en: "microsoft/mxc v1.3.0 src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs, docs/learning-mode.md" },
          { ja: "本ガイドの実行：wxc-exec v1.3.0、Windows 11 26H2（ビルド 26300.10191）", en: "this guide's runs: wxc-exec v1.3.0 on Windows 11 26H2 (build 26300.10191)" }),
      });
      const text = (ja, en) => t({ ja, en });
      kit.pipeline(f, {
        weights: [1, 0.9, 1.15, 1.12], outcomeWidth: 290, arrowGap: 36,
        stages: [
          { number: 1, title: text("使えるか確かめる", "Check native capture"),
            blocks: [
              { text: text("PSEC のライフサイクルと、Learning Mode のトレース API が要る", "Needs the PSEC lifecycle and the Learning Mode trace API") },
              { items: [{ mark: "cross", text: text("使えない、またはポリシー全体を守れない", "Unavailable, or cannot honor the whole policy"), sub: "backend_unavailable" }] },
              { text: text("コンテナーは作らず、代わりの手段もない", "No container is created, and there is no fallback") }] },
          { number: 2, title: text("トレースを始める", "Start the trace"),
            blocks: [
              { text: text("セキュリティ環境と一緒に始まる", "Begins with the security environment") },
              { items: [
                { mark: "check", text: text("ACCESS と NETWORK", "ACCESS and NETWORK"), sub: text("対応するホスト", "If the host supports it") },
                { mark: "check", text: text("ACCESS だけ", "ACCESS only"), sub: text("それ以外のホスト", "Otherwise") }] },
              { text: text("ワークロードの最初のアクセスより前に始まる", "Starts before the workload's first access") }] },
          { number: 3, title: text("ワークロードを動かす", "Run the workload"),
            blocks: [
              { items: [
                { mark: "cross", text: text("block：拒否して記録", "block: deny and record"), sub: "learningModeLogging" },
                { mark: "warn", text: text("allow：許可して記録", "allow: allow and record"), sub: "permissiveLearningMode" }] },
              { text: text("ワークロードが終了するまで記録する", "Recording lasts until the workload exits") }] },
          { number: 4, title: text("ETL を閉じて読み解く", "Seal and decode the ETL"),
            blocks: [
              { text: text("子プロセスの回収の後に、拒否を書き出す。一意の拒否は 10,000 件まで", "After the child is reaped, the denials are written, up to 10,000 unique ones") },
              { text: text("ETL は既定で削除。retainEtl なら retained に移し、7 日以上前のものは後のキャプチャで消す", "The ETL is deleted by default; retainEtl moves it to retained, and ones 7 or more days old are deleted at a later capture") }] },
        ],
        outcome: {
          icon: "file", title: "denials.<run-id>.json",
          text: text("と .verbose.json。stderr にポインターの行を 1 行書く", "plus .verbose.json, and one pointer line on stderr"),
        },
        caution: {
          title: text("allow は、実行の間ずっと既定の拒否を止める", "allow turns off deny-by-default for the whole run"),
          text: text("セキュリティ警告は、wxc-exec が stderr に出し、Rust と C# は結果と一緒に返す。この PC では block が終了コード 1、allow が 0 で、拒否はどちらも 18 件（2026-12-22）", "wxc-exec prints a security warning on stderr; Rust and C# return it with the result. On this PC, block exited 1 and allow exited 0, with 18 denials each (2026-12-22)"),
        },
      });
      f.desc(t({
        ja: "captureDenials を含むリクエストのネイティブのキャプチャを、左から右へ 4 つの段と成果で示した図。1 は使えるかを確かめる段で、PSEC のライフサイクルと Learning Mode のトレース API が要る。使えないとき、またはポリシー全体を守れないときは backend_unavailable で、コンテナーは作らず、代わりの手段もない。2 はトレースを始める段で、トレースはセキュリティ環境と一緒に、ワークロードの最初のアクセスより前に始まる。ホストが扱えれば ACCESS と NETWORK、なければ ACCESS だけを記録する。3 はワークロードを動かす段で、block は拒否して記録する learningModeLogging、allow は許可して記録する permissiveLearningMode。ワークロードが終了するまで記録する。4 は ETL を閉じて読み解く段で、子プロセスの回収の後に拒否を書き出し、一意の拒否は 10,000 件まで。ETL は既定で削除し、retainEtl なら retained に移し、7 日以上前のものは後のキャプチャで消す。右端の強調した箱は成果で、denials.<run-id>.json と .verbose.json、stderr にポインターの行を 1 行書く。下の赤い帯は、allow は実行の間ずっと既定の拒否を止めること。セキュリティ警告は、wxc-exec が stderr に出し、Rust と C# は結果と一緒に返す。この PC では、block が終了コード 1、allow が 0 で、拒否はどちらも 18 件だった（2026-12-22）。",
        en: "The native capture of a request with captureDenials, as four stages and an outcome from left to right. Stage 1 checks native capture, which needs the PSEC lifecycle and the Learning Mode trace API. If it is unavailable, or cannot honor the whole policy, the request gets backend_unavailable: no container is created, and there is no fallback. Stage 2 starts the trace: it begins with the security environment, before the workload's first access, and records ACCESS and NETWORK when the host supports it, otherwise ACCESS only. Stage 3 runs the workload: block denies and records (learningModeLogging), allow allows and records (permissiveLearningMode). Recording lasts until the workload exits. Stage 4 seals and decodes the ETL: after the child is reaped, the denials are written, up to 10,000 unique ones. The ETL is deleted by default; retainEtl moves it to retained, and ones 7 or more days old are deleted at a later capture. The highlighted box on the right is the outcome: denials.<run-id>.json plus .verbose.json, and one pointer line on stderr. A red band at the bottom says that allow turns off deny-by-default for the whole run: wxc-exec prints a security warning on stderr, and Rust and C# return it with the result. On this PC, block exited 1 and allow exited 0, with 18 denials each (2026-12-22).",
      }));
      return f;
    },
  },
];
