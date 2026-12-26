import { checkedWorkshops, footer, guide } from "./_shared.mjs";

// Deck B, slide 22: L400-03 as a split. The workload holds only a placeholder, the proxy in the host swaps it for the
// token, and the destinations show what the proxy lets through. The caution keeps what the swap does not do.
export default [
  {
    id: "SB22", slug: "credential-proxy", archetype: "split", anchor: "dark-hub",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "ワークロードはトークンを持たず、プロキシが正しい宛先にだけ渡す", en: "The workload never holds the token; the proxy adds it for the right host" }),
        subtitle: t({ ja: "L400-03：プレースホルダーを本物のトークンに差し替えるプロキシ", en: "L400-03: a proxy that swaps a placeholder for the real token" }),
        footer: footer(checkedWorkshops, t, guide.lab("L400-03", "credential-proxy")),
      });
      const text = (ja, en) => t({ ja, en });
      const item = (mark, ja, en) => ({ mark, text: text(ja, en) });
      kit.split(f, {
        left: {
          title: text("ワークロード", "The workload"), sub: text("サンドボックスの中", "In the sandbox"), icon: "container", style: "outline",
          blocks: [{ items: [
            item("dot", "プレースホルダーだけを持つ", "Holds a placeholder only"),
            item("dot", "シークレットのファイルは deniedPaths", "Secret files in deniedPaths"),
            item("dot", "外向きは拒否、networkProxy を設定", "Outbound denied, networkProxy set"),
          ] }],
        },
        right: {
          title: text("宛先", "Destinations"), sub: text("プロキシの先", "Past the proxy"), icon: "globe", style: "outline",
          blocks: [{ items: [
            item("check", "リストの API のホスト：トークンが届く", "The listed API host: gets the token"),
            item("cross", "リストにないサイト：拒否", "Unlisted sites: refused"),
            item("cross", "中を見られないトンネル：拒否", "Tunnels it cannot see into: refused"),
          ] }],
        },
        center: {
          title: text("ホストのプロキシ", "Proxy in the host"), icon: "key", subtitle: text("外に出る唯一の道", "The only way out"),
          blocks: [
            { text: text("プレースホルダーを、\nヘッダーの中でだけ\n本物のトークンに差し替える", "Swaps the placeholder for the token, only in the header") },
            { text: text("応答からトークンを取り除く", "Takes the token out of the answers"), fill: "onAnchorSub" },
          ],
        },
        arrows: { left: { label: text("リクエスト", "Requests"), flow: "to-center" }, right: { label: text("リストの宛先だけ", "Listed hosts only"), flow: "from-center" } },
        caution: {
          title: text("差し替えではできないこと：API では、プレースホルダーはトークンの権限をすべて持って働く", "What the swap does not do: the placeholder works at the API with all of the token's rights"),
        },
      });
      f.desc(t({
        ja: "L400-03 の資格情報の守り方を、左のワークロード、中央のホストのプロキシ、右の宛先で示したスライドの図。左のワークロードはサンドボックスの中にあり、プレースホルダーだけを持つ。シークレットのファイルは deniedPaths で拒否し、外向きの通信は拒否して networkProxy を設定する。ワークロードのリクエストは、矢印で中央のプロキシに向かう。中央の強調した箱はホストのプロキシで、外に出る唯一の道。プレースホルダーを、ヘッダーの中でだけ本物のトークンに差し替え、応答からはトークンを取り除く。プロキシから右の宛先へ矢印が向かい、通すのはリストの宛先だけ。リストの API のホストにはトークンが届き、リストにないサイトと、中を見られないトンネルは拒否される。下の赤い帯は、差し替えではできないこと。API では、プレースホルダーはトークンの権限をすべて持って働く。",
        en: "A slide figure of how L400-03 protects a credential, with the workload on the left, the proxy in the host in the centre and the destinations on the right. The workload runs in the sandbox and holds a placeholder only. Its secret files are denied with deniedPaths, and outbound traffic is denied with networkProxy set. The workload's requests go to the proxy in the centre. The highlighted box in the centre is the proxy in the host, the only way out: it swaps the placeholder for the real token, only in the header, and takes the token out of the answers. An arrow leads from the proxy to the destinations on the right, for listed hosts only: the listed API host gets the token, while unlisted sites and tunnels that the proxy cannot see into are refused. A red band at the bottom says what the swap does not do: the placeholder works at the API with all of the token's rights.",
      }));
      return f;
    },
  },
];
