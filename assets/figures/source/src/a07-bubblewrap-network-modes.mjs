import { checkedArchitecture, footerGroups } from "./_shared.mjs";

// Architecture 07: the three Bubblewrap network modes side by side. Every mode is a private network namespace; the
// rows answer the same questions for each mode, and the last row is what this guide saw in WSL2. The caution band
// lists what Bubblewrap refuses in every mode.
export default [
  {
    id: "A07", slug: "bubblewrap-network-modes", archetype: "columns", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "Bubblewrap はホストのネットワークを共有せず、中に作るものをモードで決める", en: "Bubblewrap never shares the host network; the mode decides what MXC builds" }),
        subtitle: t({ ja: "モードは egress とプロキシの指定で決まる。slirp4netns と iptables は root なしで動く", en: "Egress and the proxy setting pick the mode; slirp4netns and iptables run without root" }),
        footer: footerGroups(checkedArchitecture, t,
          { ja: "microsoft/mxc v1.3.0 の src/mxc-sdk/src/backends/bubblewrap/common の bwrap_command.rs と proxy_network.rs", en: "microsoft/mxc v1.3.0 src/mxc-sdk/src/backends/bubblewrap/common: bwrap_command.rs, proxy_network.rs" },
          { ja: "docs/backends/bwrap/bubblewrap-backend.md", en: "docs/backends/bwrap/bubblewrap-backend.md" },
          { ja: "本ガイドの実行：lxc-exec v1.3.0、bwrap 0.9.0、slirp4netns 1.2.1、Ubuntu 24.04.1（WSL2）", en: "this guide's runs: lxc-exec v1.3.0, bwrap 0.9.0, slirp4netns 1.2.1, Ubuntu 24.04.1 on WSL2" }),
      });
      const text = (ja, en) => t({ ja, en });
      const seen = (mark, ja, en) => [{ items: [{ mark, text: t({ ja, en }) }] }];
      const tools = text("bwrap 0.5.0 以上、slirp4netns、iptables、unshare、nsenter", "bwrap 0.5.0 or later, slirp4netns, iptables, unshare, nsenter");
      kit.columns(f, {
        labelWidth: 180,
        columns: [
          { title: text("隔離", "Isolated") },
          { title: text("プロキシだけ", "Proxy-only") },
          { title: text("ファイアウォールで強制", "Firewall-enforced") },
        ],
        rows: [
          { label: text("選ばれる条件", "Chosen when"), cells: [
            text("egress がないか、規則のない deny。プロキシもない", "No egress, or deny with no rules, and no proxy"),
            text("実行時のプロキシと、規則のない egress の deny", "A runtime proxy with a ruleless egress deny"),
            text("allow か deny の規則がある、または egress が allow", "Any allow or deny rule, or egress allow"),
          ] },
          { label: text("MXC が作るもの", "What MXC\nbuilds"), cells: [
            text("ループバックだけ。ほかのインターフェイスはない", "Loopback only, no other interface"),
            text("tap0 の slirp4netns と、プロキシだけを開ける既定 DROP のチェーン", "slirp4netns on tap0 and a default-DROP chain that opens only the proxy"),
            text("slirp4netns と、ポリシーから作る外向きと内向きのチェーン", "slirp4netns and outbound and inbound chains from the policy"),
          ] },
          { label: text("ホストに要るもの", "Host tools"), cells: [
            text("bwrap 0.5.0 以上", "bwrap 0.5.0 or later"),
            tools,
            tools,
          ] },
          { label: text("この PC で", "On this PC"), cells: [
            seen("check", "lo だけ。1.1.1.1 への curl は失敗（終了コード 7）", "Only lo; curl to 1.1.1.1 failed (exit 7)"),
            seen("dot", "未実行。ホストのループバックにプロキシが要る", "Not run: it needs a proxy on the host's loopback"),
            seen("check", "許可した 1.1.1.1:443 は 301、8.8.8.8 はタイムアウト（終了コード 28）", "1.1.1.1:443 allowed (301); 8.8.8.8 timed out (exit 28)"),
          ] },
        ],
        caution: {
          title: text("どのモードでも拒否される", "Refused in every mode"),
          text: text("ingress.default か ingress.hostLoopback を allow にしたもの。egress の allow や規則と組み合わせたプロキシ", "ingress.default or ingress.hostLoopback set to allow, and a proxy combined with egress allow or egress rules"),
        },
      });
      f.desc(t({
        ja: "Bubblewrap の 3 つのネットワークモードを列に並べ、同じ問いに答える行で比べた表の図。どのモードも専用のネットワーク名前空間を使い、ホストのネットワークは共有しない。モードは egress とプロキシの指定で決まる。列は、隔離、プロキシだけ、ファイアウォールで強制。選ばれる条件：隔離は egress がないか規則のない deny で、プロキシもないとき。プロキシだけは、実行時のプロキシと規則のない egress の deny があるとき。ファイアウォールで強制は、allow か deny の規則があるか、egress が allow のとき。MXC が作るもの：隔離はループバックだけで、ほかのインターフェイスはない。プロキシだけは tap0 の slirp4netns と、プロキシだけを開ける既定 DROP のチェーン。ファイアウォールで強制は slirp4netns と、ポリシーから作る外向きと内向きのチェーン。ホストに要るもの：隔離は bwrap 0.5.0 以上、ほかの 2 つは bwrap 0.5.0 以上、slirp4netns、iptables、unshare、nsenter。この PC での結果：隔離では lo だけがあり、1.1.1.1 への curl は失敗した（終了コード 7）。プロキシだけは、ホストのループバックにプロキシが要るため実行していない。ファイアウォールで強制では、1.1.1.1:443 は許可されて 301 を返し、8.8.8.8 はタイムアウトした（終了コード 28）。下の赤い帯は、どのモードでも拒否されるもの。ingress.default か ingress.hostLoopback を allow にしたものと、egress の allow や規則と組み合わせたプロキシ。",
        en: "A table that compares the three Bubblewrap network modes in columns, with rows that ask each mode the same questions. Every mode uses a private network namespace, and none shares the host network; egress and the proxy setting pick the mode. The columns are isolated, proxy-only and firewall-enforced. Chosen when: isolated, when there is no egress or a deny with no rules, and no proxy; proxy-only, with a runtime proxy and a ruleless egress deny; firewall-enforced, with any allow or deny rule, or egress allow. What MXC builds: isolated, loopback only with no other interface; proxy-only, slirp4netns on tap0 and a default-DROP chain that opens only the proxy; firewall-enforced, slirp4netns and outbound and inbound chains from the policy. Host tools: bwrap 0.5.0 or later for isolated, and bwrap 0.5.0 or later, slirp4netns, iptables, unshare and nsenter for the other two. On this PC: isolated showed only lo, and curl to 1.1.1.1 failed (exit 7); proxy-only was not run, because it needs a proxy on the host's loopback; firewall-enforced allowed 1.1.1.1:443, which answered 301, and 8.8.8.8 timed out (exit 28). A red band at the bottom lists what is refused in every mode: ingress.default or ingress.hostLoopback set to allow, and a proxy combined with egress allow or egress rules.",
      }));
      return f;
    },
  },
];
