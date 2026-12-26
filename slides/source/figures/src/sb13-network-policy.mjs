import { checkedWorkshops, footer, guide } from "./_shared.mjs";

// Deck B, slide 13: L200-02's steps as a matrix of Windows (ProcessContainer) and Linux (Bubblewrap). Marks for the
// results that match on both OSes, text where they differ. The Windows DNS cell is outlined, and the caution keeps the
// lab's observation in its own words: the rules did not limit DNS lookups on Windows.
export default [
  {
    id: "SB13", slug: "network-policy", archetype: "matrix", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "ネットワーク：ポリシーがなければ、何も外に出られない", en: "Network: without a policy, nothing gets out" }),
        subtitle: t({ ja: "L200-02 の手順を、Windows と Linux で実行した結果（2026-12-23）", en: "The steps of L200-02, run on Windows and on Linux (2026-12-23)" }),
        footer: footer(checkedWorkshops, t, guide.lab("L200-02", "network-policy")),
      });
      const text = (ja, en) => t({ ja, en });
      kit.matrix(f, {
        labelWidth: 480,
        marks: { yes: text("つながる", "Connects"), no: text("ブロック", "Blocked") },
        columns: [
          { title: "Windows", sub: "ProcessContainer" },
          { title: "Linux", sub: "Bubblewrap" },
        ],
        rows: [
          { label: text("network のセクションなし", "No network section"), cells: ["no", "no"] },
          { label: text("1.1.1.1 への TCP 443 を許可", "Allow TCP 443 to 1.1.1.1"), cells: ["yes", "yes"] },
          { label: text("同じ設定で、ほかのポートかアドレス", "The same, another port or address"), cells: [text("すぐに失敗（exit 7）", "Fails at once (exit 7)"), text("タイムアウト（exit 28）", "Times out (exit 28)")] },
          { label: text("DNS のルールなしで、ホスト名", "A host name, no DNS rule"), cells: [text("名前は解決された", "The name resolved"), text("解決できない（exit 6）", "Does not resolve (exit 6)")] },
          { label: "hostLoopback: allow", cells: ["yes", text("MXC が拒否（backend_error）", "MXC refuses (backend_error)")] },
          { label: text("一覧にあるホストへ、プロキシ経由", "A listed host, through your proxy"), cells: ["yes", "yes"] },
          { label: text("プロキシを通さず、直接", "Direct, past the proxy"), cells: ["no", "no"] },
        ],
        highlight: [{ rows: [3, 3], columns: [0, 0], tone: "stop" }],
        caution: {
          title: text("Windows では DNS のルールがなくても名前が解決され、ルールは DNS の問い合わせを制限しなかった", "On Windows, names resolved without a DNS rule: the rules did not limit DNS lookups"),
        },
      });
      f.desc(t({
        ja: "L200-02 の手順を Windows（ProcessContainer）と Linux（Bubblewrap）で実行した結果（2026-12-23）を、行に設定、列に OS を置いて並べた表。印は、チェックがつながる、赤い × がブロック。network のセクションがないと、どちらの OS でもブロックされる。1.1.1.1 への TCP 443 を許可すると、どちらでもつながる。同じ設定で、ほかのポートかアドレスに接続すると、Windows はすぐに失敗し（exit 7）、Linux はタイムアウトする（exit 28）。DNS のルールなしでホスト名を使うと、Windows では名前が解決され、このセルを赤い枠で囲んだ。Linux では解決できない（exit 6）。hostLoopback: allow は、Windows ではつながり、Linux では MXC が拒否する（backend_error）。一覧にあるホストへプロキシ経由で接続すると、どちらでもつながる。プロキシを通さず直接接続すると、どちらでもブロックされる。下の赤い帯は、Windows では DNS のルールがなくても名前が解決され、ルールは DNS の問い合わせを制限しなかったこと。",
        en: "A table of the steps of L200-02, run on Windows (ProcessContainer) and on Linux (Bubblewrap) on 2026-12-23, with the settings in rows and the OS in columns. A check means that it connects, a red cross that it is blocked. With no network section, both OSes block everything. Allowing TCP 443 to 1.1.1.1 connects on both. With the same setting, another port or address fails at once on Windows (exit 7) and times out on Linux (exit 28). A host name with no DNS rule resolved on Windows; this cell has a red outline. On Linux it does not resolve (exit 6). hostLoopback: allow connects on Windows, and MXC refuses it on Linux (backend_error). A listed host through your proxy connects on both, and a direct connection past the proxy is blocked on both. A red band at the bottom says that on Windows, names resolved without a DNS rule: the rules did not limit DNS lookups.",
      }));
      return f;
    },
  },
];
