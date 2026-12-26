import { checkedArchitecture, footer, guide } from "./_shared.mjs";

// Deck B, slide 18: architecture 10's lifecycle (figure A10) for a slide. The lanes are the states, the steps the calls
// in order, each in the lane of the state after the call. The takeaway is the rule that MXC keeps no state between
// calls; the subtitle names the two labs whose backends have a lifecycle in the V1 SDKs.
export default [
  {
    id: "SB18", slug: "lifecycle", archetype: "lanes", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "ライフサイクルは 5 つのフェーズ。ID は呼び出し側が持つ", en: "A lifecycle has five phases; the caller holds the ID" }),
        subtitle: t({ ja: "V1 の SDK では IsolationSession（L300-02）と WSLc（L300-03）にある。丸は呼び出しの後の状態", en: "In the V1 SDKs, IsolationSession (L300-02) and WSLc (L300-03) have one; circles show the state after each call" }),
        footer: footer(checkedArchitecture, t,
          { ja: "本ガイドの docs/ja/architecture/10-lifecycle-and-io.md", en: "This guide's docs/en/architecture/10-lifecycle-and-io.md" },
          guide.upstream("docs/container-lifecycle.md")),
      });
      const text = (ja, en) => t({ ja, en });
      kit.lanes(f, {
        laneWidth: 330,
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
          text: text("ID を保存して毎回渡し、失敗した後も必ず deprovision する", "Store the ID, pass it every time, and always deprovision, even after a failure"),
        },
      });
      f.desc(t({
        ja: "ライフサイクルの 5 つのフェーズを、状態のレーンと、順に並べた呼び出しで示したスライドの図。レーンは上から、実行中（ワークロードを受け入れる）、プロビジョニング済み（リソースがある）、未プロビジョニング（ID はどこにも届かない）。各呼び出しの丸は、その呼び出しの後の状態のレーンに置き、矢印が順につなぐ。（1）provision で、プロビジョニング済みになり、ID が返る。（2）start で実行中になる。（3）exec と（4）もう一度の exec は、実行中のまま。exec は何度でも呼べる。（5）stop でプロビジョニング済みに戻り、リソースは残る。（6）deprovision で未プロビジョニングになり、ID は無効になる。副題のとおり、V1 の SDK でライフサイクルを持つのは IsolationSession（L300-02）と WSLc（L300-03）。下の強調した帯は、状態を呼び出し側が持つこと。ID を保存して毎回渡し、失敗した後も必ず deprovision する。",
        en: "A slide figure of the five lifecycle phases, as lanes for the states and calls in order. The lanes are, from the top, Running (can host workloads), Provisioned (the resource exists) and Not provisioned (the ID routes nowhere). Each call's circle sits in the lane of the state after the call, and arrows join them in order. Call 1, provision, leaves the container provisioned and returns the ID. Call 2, start, makes it running. Calls 3 and 4, exec and exec once more, keep it running; exec can be called any number of times. Call 5, stop, returns it to provisioned, and the resource stays. Call 6, deprovision, leaves it not provisioned, and the ID becomes invalid. As the subtitle says, in the V1 SDKs, IsolationSession (L300-02) and WSLc (L300-03) have a lifecycle. The highlighted band at the bottom says that the caller keeps the state: store the ID, pass it every time, and always deprovision, even after a failure.",
      }));
      return f;
    },
  },
];
