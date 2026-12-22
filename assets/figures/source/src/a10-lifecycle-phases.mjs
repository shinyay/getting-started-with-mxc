import { checkedArchitecture, footerGroups } from "./_shared.mjs";

// Architecture 10: the five lifecycle phases as a state chart. The lanes are the states, the columns the calls in
// order, and each call's circle sits in the lane of the state after the call (exec stays in Running). The takeaway is the
// design's rule that MXC keeps no state between calls; the caution is which backends have a lifecycle at all, with
// this guide's ProcessContainer run.
export default [
  {
    id: "A10", slug: "lifecycle-phases", archetype: "lanes", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "ライフサイクルは実行を 5 つのフェーズに分け、その間の ID は呼び出し側が持つ", en: "A lifecycle splits a run into five phases; the caller holds the ID between them" }),
        subtitle: t({ ja: "丸は、その呼び出しの後の状態のレーンに置いた。exec は、実行中のまま何度でも呼べる", en: "Each circle sits in the state after its call; exec can be called again and again in Running" }),
        footer: footerGroups(checkedArchitecture, t,
          { ja: "microsoft/mxc v1.3.0 の docs/development/architecture/container-lifecycle.md（設計の提案）、docs/container-lifecycle.md、docs/schema.md", en: "microsoft/mxc v1.3.0 docs/development/architecture/container-lifecycle.md (design proposal), docs/container-lifecycle.md, docs/schema.md" },
          { ja: "本ガイドの実行：wxc-exec v1.3.0、Windows 11 26H2（ビルド 26300.10191）", en: "this guide's runs: wxc-exec v1.3.0 on Windows 11 26H2 (build 26300.10191)" }),
      });
      const text = (ja, en) => t({ ja, en });
      kit.lanes(f, {
        laneWidth: 300,
        lanes: [
          { icon: "zap", title: text("実行中", "Running"), sub: text("ワークロードを受け入れる", "Can host workloads") },
          { icon: "container", title: text("プロビジョニング済み", "Provisioned"), sub: text("リソースがある", "The resource exists") },
          { icon: "circle-slash", title: text("未プロビジョニング", "Not provisioned"), sub: text("ID はどこにも届かない", "The ID routes nowhere") },
        ],
        steps: [
          { lane: 1, label: text("provision\nID を返す", "provision\nreturns the ID") },
          { lane: 0, label: "start" },
          { lane: 0, label: "exec" },
          { lane: 0, label: text("exec\nもう一度", "exec\nonce more") },
          { lane: 1, label: text("stop\nリソースは残る", "stop\nresource stays") },
          { lane: 2, label: text("deprovision\nID は無効に", "deprovision\nID now invalid") },
        ],
        takeaway: {
          icon: "key", lead: text("状態は呼び出し側が持つ", "The caller keeps the state"),
          text: text("MXC は呼び出しの間に何も持たない。コンテナー ID を保存して毎回渡し、失敗した後も必ず deprovision する", "MXC keeps nothing between calls: store the container ID, pass it every time, and always deprovision, even after a failure"),
        },
        caution: {
          title: text("ライフサイクルを持つのは、一部のバックエンドだけ", "Only some backends have a lifecycle"),
          text: text("V1 の SDK では IsolationSession と WSLc。この PC では、ProcessContainer の provision が malformed_request、終了コード 1 になった（2026-12-22）", "In the V1 SDKs: IsolationSession and WSLc. On this PC, provision on ProcessContainer got malformed_request, exit code 1 (2026-12-22)"),
        },
      });
      f.desc(t({
        ja: "ライフサイクルの 5 つのフェーズを、状態のレーンと、順に並べた呼び出しで示した図。レーンは上から、実行中（ワークロードを受け入れる）、プロビジョニング済み（リソースがある）、未プロビジョニング（ID はどこにも届かない）。各呼び出しの丸は、その呼び出しの後の状態のレーンに置き、矢印が順につなぐ。（1）provision で、プロビジョニング済みになり、ID が返る。（2）start で実行中になる。（3）exec と（4）もう一度の exec は、実行中のまま。exec は何度でも呼べる。（5）stop でプロビジョニング済みに戻り、リソースは残る。（6）deprovision で未プロビジョニングになり、ID は無効になる。下の赤い帯は、ライフサイクルを持つのが一部のバックエンドだけであること。V1 の SDK では IsolationSession と WSLc。この PC では、ProcessContainer の provision が malformed_request、終了コード 1 になった（2026-12-22）。いちばん下の強調した帯は、状態を呼び出し側が持つこと。MXC は呼び出しの間に何も持たないので、コンテナー ID を保存して毎回渡し、失敗した後も必ず deprovision する。",
        en: "The five lifecycle phases, shown as lanes for the states and calls in order. The lanes are, from the top, Running (can host workloads), Provisioned (the resource exists) and Not provisioned (the ID routes nowhere). Each call's circle sits in the lane of the state after the call, and arrows join them in order. Call 1, provision, leaves the container provisioned and returns the ID. Call 2, start, makes it running. Calls 3 and 4, exec and exec once more, keep it running; exec can be called any number of times. Call 5, stop, returns it to provisioned, and the resource stays. Call 6, deprovision, leaves it not provisioned, and the ID becomes invalid. A red band says that only some backends have a lifecycle: in the V1 SDKs, IsolationSession and WSLc. On this PC, provision on ProcessContainer got malformed_request with exit code 1 (2026-12-22). The highlighted band at the bottom says that the caller keeps the state: MXC keeps nothing between calls, so store the container ID, pass it every time, and always deprovision, even after a failure.",
      }));
      return f;
    },
  },
];
