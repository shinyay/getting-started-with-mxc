import { checkedGuides06, footerGroups } from "./_shared.mjs";

// Doc 08: defense in depth. The ten rows of the doc's layer table, grouped into five layers from the organization's
// limits down to the checks around each request, with the labs and pages that show each layer on the right (the subtitle
// names that column, so there are no column heads). The grouping and the order are this figure's; the footer says so.
// The band is the table's last row, updates, which sits outside this order.
export default [
  {
    id: "F08", slug: "defense-in-depth", archetype: "layers", anchor: "none",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "1 つの層では足りない。1 つが弱まっても、ほかの層が持ちこたえる", en: "No single layer is enough; when one is weakened, another still holds" }),
        subtitle: t({ ja: "組織の上限から、リクエストごとの確認まで。右は、その層を示すラボと文書", en: "From the organization's limits down to the checks around each request; on the right, the labs and pages that show each" }),
        footer: footerGroups(checkedGuides06, t,
          { ja: "本ガイドの docs/ja/08-security-model.md の表「多層防御」（10 行をこの図で 5 つの層にまとめた）とラボ", en: "This guide's docs/en/08-security-model.md (table in \"Defense in depth\", its ten rows grouped into five layers here) and labs" },
          { ja: "Windows Developer Blog「Enterprise Deployment of Governed Agents on Windows」（2026-11-17）", en: "Windows\u00a0Developer\u00a0Blog: Enterprise Deployment of Governed Agents on Windows (2026-11-17)" }),
      });
      const text = (ja, en) => t({ ja, en });
      kit.layers(f, {
        top: "quiet",
        labelWidth: 250,
        sideWidth: 260,
        layers: [
          { label: text("組織", "Organization"), sub: text("管理者", "Administrators"),
            blocks: [{ text: text("ユーザーが広げられない上限", "Limits that users cannot widen"), weight: 700 }, { text: text("Copilot の managed settings。Intune の MXC のポリシー（プライベートプレビュー）が上限になる", "Copilot's managed settings; Intune's MXC policy, in private preview, as the ceiling for access") }],
            side: text("L400-05、07 企業での管理", "L400-05, 07 Enterprise governance") },
          { label: text("ホストアプリ", "Host app"), sub: text("信頼される側", "The trusted side"),
            blocks: [{ text: text("既定で拒否するポリシー", "A policy that denies by default"), weight: 700 }, { text: text("記録した実行をもとに作り、失敗すべきことのテストで確かめる", "Based on a recorded run, proven by tests of what must fail") }],
            side: text("L400-01、09、L300-01、03、L300-05", "L400-01, 09, L300-01, 03, L300-05") },
          { label: text("サンドボックス", "Sandbox"), sub: text("MXC とバックエンド", "MXC and the backend"),
            blocks: [{ text: text("ツールサーバーも中で動かす", "Tool servers run inside it too"), weight: 700 }, { text: text("隠れた指示に従う MCP サーバーも、許可されたことしかできない", "An MCP server that follows a hidden instruction can do only what is granted") }],
            side: "L400-02" },
          { label: text("出口", "Exits"), sub: text("ネットワークと資格情報", "Network and credentials"),
            blocks: [{ text: text("ホストのプロキシだけが外への道", "The host's proxy is the only way out"), weight: 700 }, { text: text("ホスト名での許可、ログ、リクエストごとの判断。ワークロードはプレースホルダーだけを持つ", "Host names, a log, a decision per request; the workload gets a placeholder") }],
            side: text("L200-02、09、L400-03", "L200-02, 09, L400-03") },
          { label: text("人と確認", "People and checks"), sub: text("リクエストごと", "Around each request"),
            blocks: [{ text: text("広げる求めは人へ、結果はホストが確かめる", "A person approves more access; the host checks results"), weight: 700 }, { text: text("求めはモデルではなく人に回り、ホストは出力を信頼しない", "Requests go to a person, not the model; output is untrusted") }],
            side: text("L400-01、L400-02", "L400-01, L400-02") },
        ],
        caution: {
          tone: "neutral",
          icon: "sync",
          title: text("更新も層の 1 つ：修正は MXC の新しいリリースで届く", "Updates are a layer too: fixes arrive in new MXC releases"),
        },
      });
      f.desc(t({
        ja: "1 つの層では足りず、1 つが弱まってもほかの層が持ちこたえることを、上から下へ積んだ 5 つの層で示した図。本ガイドの文書 08 の表「多層防御」の 10 行を、この図で 5 つの層にまとめ、組織の上限から、リクエストごとの確認までの順に並べた。各層は、左に層の名前、中央にその層が加えるもの、右にその層を示すラボと文書がある。1 つ目の層は組織（管理者）で、ユーザーが広げられない上限を加える。ここには、Copilot の managed settings と、アクセスの上限となる Intune の MXC のポリシー（プライベートプレビュー）が入る。示しているのは L400-05 と 07 企業での管理。2 つ目はホストアプリ（信頼される側）で、既定で拒否するポリシーを加える。ポリシーは記録した実行をもとに作り、失敗すべきことのテストで確かめる。示しているのは L400-01、09、L300-01、03、L300-05。3 つ目はサンドボックス（MXC とバックエンド）で、ツールサーバーも中で動かす。隠れた指示に従う MCP サーバーも、許可されたことしかできない。示しているのは L400-02。4 つ目は出口（ネットワークと資格情報）で、ホストのプロキシだけが外への道になる。ホスト名での許可、ログ、リクエストごとの判断が加わり、ワークロードはプレースホルダーだけを持つ。示しているのは L200-02、09、L400-03。5 つ目は人と確認（リクエストごと）で、アクセスを広げる求めは人へ回り、結果はホストが確かめる。求めはモデルには回らず、ホストは出力を信頼しない。示しているのは L400-01 と L400-02。下の帯は表の最後の行で、更新も層の 1 つであり、修正は MXC の新しいリリースで届くこと。",
        en: "Five layers stacked from top to bottom show that no single layer is enough, and that when one is weakened, another still holds. The ten rows of the table in \"Defense in depth\" in this guide's doc 08 are grouped here into five layers, running from the organization's limits down to the checks around each request. Each layer has its name on the left, what it adds in the middle, and the labs and pages that show it on the right. The first layer is the organization (administrators), which adds limits that users cannot widen: Copilot's managed settings, and Intune's MXC policy, in private preview, as the ceiling for access. Shown in L400-05 and 07 Enterprise governance. The second is the host app (the trusted side), which adds a policy that denies by default, based on a recorded run and proven by tests of what must fail. Shown in L400-01, 09, L300-01, 03 and L300-05. The third is the sandbox (MXC and the backend), in which tool servers run too: an MCP server that follows a hidden instruction can do only what is granted. Shown in L400-02. The fourth is the exits (network and credentials): the host's proxy is the only way out, which adds host names, a log and a decision per request, and the workload gets a placeholder. Shown in L200-02, 09 and L400-03. The fifth is people and checks around each request: a person approves more access, and the host checks the results. Requests go to a person, not the model, and output is untrusted. Shown in L400-01 and L400-02. A band at the bottom, the table's last row, says that updates are a layer too: fixes arrive in new MXC releases.",
      }));
      return f;
    },
  },
];
