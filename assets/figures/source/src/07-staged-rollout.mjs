import { checkedGuides06, footerGroups } from "./_shared.mjs";

// Doc 07: the five steps of the playbook of 2026-11-17 as stairs. Each step gives what the playbook asks (bullets) and
// then what this guide offers for it (the label line). The last step has the dark header (counted as a dark band, as in
// F00). The band under the stairs is the playbook's Defender guidance, which grows from audit to block as the rings
// mature.
export default [
  {
    id: "F07", slug: "staged-rollout", archetype: "stairs", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "観察から始めて、5 つの段階で展開する", en: "Roll out in five steps, starting by observing" }),
        subtitle: t({ ja: "Microsoft のプレイブック（2026-11-17）の 5 段階と、段階ごとに本ガイドで使えるもの", en: "The five steps of Microsoft's playbook of 2026-11-17, each with what this guide offers for it" }),
        footer: footerGroups(checkedGuides06, t,
          { ja: "Windows Developer Blog「Enterprise Deployment of Governed Agents on Windows」（2026-11-17）", en: "Windows\u00a0Developer\u00a0Blog: Enterprise Deployment of Governed Agents on Windows (2026-11-17)" },
          { ja: "GitHub Docs「Enterprise managed settings」", en: "GitHub\u00a0Docs: Enterprise managed settings" },
          { ja: "本ガイドの docs/ja/07-enterprise-governance.md", en: "this guide's docs/en/07-enterprise-governance.md" }),
      });
      const text = (ja, en) => t({ ja, en });
      const guide = (ja, en) => ({ text: text(`本ガイド：${ja}`, `This guide: ${en}`), role: "label", fill: "sub" });
      kit.stairs(f, {
        steps: [
          { label: text("段階 1", "Step 1"), title: text("強制する前に観察する", "Observe before you enforce"),
            blocks: [
              { bullets: [text("ワークロードの実際の動きを記録する", "Record what the workload really does"), text("記録は承認ではなく根拠", "Evidence, not approval")] },
              guide("L300-01", "L300-01")] },
          { label: text("段階 2", "Step 2"), title: text("最小限のポリシーを書く", "Write the minimum policy"),
            blocks: [
              { bullets: [text("ワークロードに必要なフォルダー、ドメイン、ツールだけ", "Only the folders, domains and tools the workload needs"), text("例外ごとに理由、担当者、見直しの日付、ロールバック", "Per exception: rationale, owner, review date, rollback")] },
              guide("09、L400-05", "09, L400-05")] },
          { label: text("段階 3", "Step 3"), title: text("リングで検証する", "Validate in rings"),
            blocks: [
              { bullets: [text("リング\u00a00 の技術的な検証から、リング\u00a03 の広い展開へ", "Ring\u00a00, technical validation, to ring\u00a03, broad deployment"), text("次へ進める基準を先に決める", "Promotion criteria before each ring")] },
              guide("L300-05、L400-05", "L300-05, L400-05")] },
          { label: text("段階 4", "Step 4"), title: text("強制の度合いを確信に合わせる", "Match enforcement to confidence"),
            blocks: [
              { bullets: [text("ミッション\nクリティカルなワークロード\u2060では、緊急時の代替手段\u2060に期間の限定、承認、記録、見直し、担当者", "For mission-critical workloads, break-glass with a time limit, approval, logging, review and an owner"), text("代替手段で手放すものを知る", "Know what a fallback gives up")] },
              guide("06 の learningMode", "learningMode in 06")] },
          { label: text("段階 5", "Step 5"), title: text("オプトアウトと元に戻す方法を残す", "Keep an opt-out and a way back"),
            blocks: [
              { bullets: [text("除外を、展開の正式な機能として試す", "Test exclusion as a deployment feature"), text("Copilot では、設定を取り除けば段階を戻せる", "For Copilot, removing a setting undoes a stage")] },
              guide("L400-05 の手順 10", "L400-05, step 10")] },
        ],
        grow: {
          title: text("監視と対応", "Monitor and respond"),
          text: text("Defender は早いリングで監査モード、成熟したリングでブロックモード", "Defender: Audit mode in early rings, Block mode in mature ones"),
        },
      });
      f.desc(t({
        ja: "MXC を組織に展開する 5 つの段階を、観察から始めて左から右へ上がる階段で示した図。Microsoft のプレイブック（2026-11-17）の段階で、各段に、プレイブックが求めることと、本ガイドで使えるものを書いた。段階 1 は強制する前に観察する段で、ワークロードの実際の動きを記録し、記録は承認ではなく根拠として扱う。本ガイドでは L300-01。段階 2 は最小限のポリシーを書く段で、ワークロードに必要なフォルダー、ドメイン、ツールだけを許可し、例外ごとに理由、担当者、見直しの日付、ロールバックを記録する。本ガイドでは 09 と L400-05。段階 3 はリングで検証する段で、リング 0 の技術的な検証からリング 3 の広い展開へ進み、次へ進める基準を先に決める。本ガイドでは L300-05 と L400-05。段階 4 は強制の度合いを確信に合わせる段で、ミッションクリティカルなワークロードでは、緊急時の代替手段に期間の限定、承認、記録、見直し、担当者を伴わせ、代替手段で手放すものを知る。本ガイドでは 06 の learningMode。最後の段階 5 は見出しを強調した段で、オプトアウトと元に戻す方法を残す。除外を展開の正式な機能として試し、Copilot では設定を取り除けばその段階を戻せる。本ガイドでは L400-05 の手順 10。階段の下の、右へ広がる帯は監視と対応で、Defender は早いリングで監査モード、成熟したリングでブロックモードにする。",
        en: "The five steps of rolling out MXC in an organization, starting by observing, as stairs that rise from left to right. They are the steps of Microsoft's playbook of 2026-11-17, and each step gives what the playbook asks and what this guide offers for it. Step 1 is to observe before you enforce: record what the workload really does, and treat the records as evidence, not approval. This guide offers L300-01. Step 2 is to write the minimum policy: grant only the folders, domains and tools the workload needs, and record the rationale, owner, review date and rollback for each exception. This guide offers 09 and L400-05. Step 3 is to validate in rings, from ring 0, technical validation, to ring 3, broad deployment, with promotion criteria set before each ring. This guide offers L300-05 and L400-05. Step 4 is to match enforcement to confidence: for mission-critical workloads, a break-glass fallback comes with a time limit, approval, logging, review and an owner, and you should know what a fallback gives up. This guide offers learningMode in doc 06. The last step, step 5, has a highlighted header: keep an opt-out and a way back. Test exclusion as a deployment feature; for Copilot, removing a setting undoes a stage. This guide offers step 10 of L400-05. A band under the stairs that widens to the right is monitoring and response: Defender in Audit mode for early rings, and Block mode for mature rings.",
      }));
      return f;
    },
  },
];
