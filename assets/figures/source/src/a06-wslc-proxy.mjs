import { checkedArchitecture, footerGroups } from "./_shared.mjs";

// Architecture 06: the WSLc built-in proxy. The workload container sits on an internal network with no route out;
// the gateway container in the middle is its only way out and filters TCP by IPv4 CIDR and port; the egress network
// on the right reaches the Internet through NAT. The caution band is what failed on this PC.
export default [
  {
    id: "A06", slug: "wslc-proxy", archetype: "split", anchor: "dark-hub",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "プロキシのモードでは、ワークロードの出口はゲートウェイだけになる", en: "In proxy mode, the workload's only way out is the gateway" }),
        subtitle: t({ ja: "ゲートウェイは IPv4 のアドレスとポートで TCP を絞る。クライアントはプロキシの変数か CONNECT を使う", en: "The gateway filters TCP by IPv4 address and port; clients must use the proxy variables or CONNECT" }),
        footer: footerGroups(checkedArchitecture, t,
          { ja: "microsoft/mxc v1.3.0 の docs/backends/wslc/wsl-container-getting-started.md、docs/backends/wslc/wslc-state-aware.md、設計 1462", en: "microsoft/mxc v1.3.0 docs/backends/wslc/wsl-container-getting-started.md, docs/backends/wslc/wslc-state-aware.md, design 1462" },
          { ja: "本ガイドの実行：wxc-exec v1.3.0、WSL 3.1.0.0、Windows 11 26H2（ビルド 26300.10191）", en: "this guide's runs: wxc-exec v1.3.0, WSL 3.1.0.0, Windows 11 26H2 (build 26300.10191)" }),
      });
      const text = (ja, en) => t({ ja, en });
      kit.split(f, {
        left: {
          icon: "container", title: text("ワークロードのコンテナー", "Workload container"),
          sub: text("内部ネットワーク 10.231.1.0/24 だけ", "Internal network 10.231.1.0/24 only"),
          blocks: [
            { bullets: [
              text("外への経路がなく、NET_RAW を外してある", "No route out; NET_RAW is dropped"),
              text("HTTP_PROXY と HTTPS_PROXY は 10.231.1.254:3128", "HTTP_PROXY and HTTPS_PROXY point at 10.231.1.254:3128"),
              text("resolv.conf はゲートウェイを指し、読み取り専用", "A read-only resolv.conf names the gateway"),
              text("hostLoopback が allow なら、host.wslc.internal（10.231.1.3）でゲートウェイ経由で Windows の 127.0.0.1 に届く（文書による）", "With hostLoopback allow, host.wslc.internal (10.231.1.3) reaches Windows 127.0.0.1 through the gateway (documented)"),
            ] },
          ],
        },
        center: {
          icon: "shield-check", title: text("ゲートウェイのコンテナー", "Gateway container"),
          subtitle: text("10.231.1.254:3128。プロキシと DNS", "Proxy and DNS at 10.231.1.254:3128"),
          blocks: [
            { text: text("IPv4 の CIDR とポートで TCP を絞る。deny が allow に勝ち、ループバック、リンクローカル、マルチキャスト、10.231.0.0/16 は常に拒否", "Filters TCP by IPv4 CIDR and port; deny wins, and loopback, link-local, multicast and 10.231.0.0/16 are always denied") },
          ],
        },
        right: {
          icon: "globe", title: text("外向きのネットワーク", "Egress network"),
          sub: text("10.231.0.0/24 から NAT でインターネットへ", "10.231.0.0/24, NAT to the Internet"),
          blocks: [
            { bullets: [
              text("ゲートウェイだけがここにつながる", "Only the gateway is attached to it"),
              text("ゲートウェイは、何かを許可したときだけ DNS を転送する。DNS は外向きの規則の対象外", "The gateway forwards DNS only when something is allowed;\nthe egress rules do not cover DNS"),
              text("この PC では curl が、許可した先で 200、拒否した先で 000", "On this PC, curl got 200 from the allowed host and 000 from a denied one"),
              text("図のアドレスは 1 回の実行のもの。ライフサイクルでは、空いている /24 をサンドボックスごとに 2 つ使う", "All addresses shown are from a one-shot run; in a lifecycle, each sandbox takes two free /24s"),
            ] },
          ],
        },
        arrows: {
          left: { label: text("CONNECT で頼む", "Ask via CONNECT"), flow: "to-center" },
          right: { label: text("許可した先だけ", "Allowed only"), flow: "from-center" },
        },
        caution: {
          title: text("プロキシや CONNECT を使わないクライアントは失敗する", "Clients that skip the proxy or do not use CONNECT fail"),
          text: text("この PC では、許可したアドレスへの nc は止まり、BusyBox の wget は HTTP\u00a0400 を受け取った（原因は未確認。2026-12-22）。\nDNS の問い合わせからデータが漏れうることは、既知の問題", "On this PC, nc to the allowed address was blocked, and BusyBox wget got HTTP\u00a0400 (cause not confirmed; 2026-12-22).\nData leaking through DNS queries is a known issue"),
        },
      });
      f.desc(t({
        ja: "WSLc の組み込みプロキシを、左のワークロード、中央のゲートウェイ、右の外向きのネットワークの 3 つで示した図。左のワークロードのコンテナーは、内部ネットワーク 10.231.1.0/24 だけにつながる。外への経路がなく、NET_RAW を外してあり、HTTP_PROXY と HTTPS_PROXY は 10.231.1.254:3128、読み取り専用の resolv.conf はゲートウェイを指す。文書によれば、hostLoopback が allow なら、host.wslc.internal（10.231.1.3）でゲートウェイ経由で Windows の 127.0.0.1 に届く。左から中央へ「CONNECT で頼む」の矢印。中央の強調した箱はゲートウェイのコンテナーで、10.231.1.254:3128 のプロキシと DNS。IPv4 の CIDR とポートで TCP を絞り、deny が allow に勝ち、ループバック、リンクローカル、マルチキャスト、10.231.0.0/16 は常に拒否する。中央から右へ「許可した先だけ」の矢印。右の外向きのネットワークは 10.231.0.0/24 で、NAT でインターネットにつながる。ここにつながるのはゲートウェイだけ。ゲートウェイは、何かを許可したときだけ DNS を転送し、DNS は外向きの規則の対象外。この PC では curl が、許可した先で 200、拒否した先で 000 を返した。図のアドレスは 1 回の実行のもので、ライフサイクルでは、空いている /24 をサンドボックスごとに 2 つ使う。下の赤い帯は、プロキシや CONNECT を使わないクライアントは失敗すること。この PC では、許可したアドレスへの nc は止まり、BusyBox の wget は HTTP 400 を受け取った。wget の原因は確かめていない（2026-12-22）。DNS の問い合わせからデータが漏れうることは既知の問題。",
        en: "The WSLc built-in proxy in three parts: the workload on the left, the gateway in the middle and the egress network on the right. The workload container on the left is attached only to the internal network 10.231.1.0/24: it has no route out, NET_RAW is dropped, HTTP_PROXY and HTTPS_PROXY point at 10.231.1.254:3128, and a read-only resolv.conf names the gateway. According to the documentation, with hostLoopback allow, host.wslc.internal (10.231.1.3) reaches Windows 127.0.0.1 through the gateway. An arrow from the left to the middle is labelled ask via CONNECT. The highlighted box in the middle is the gateway container, the proxy and DNS at 10.231.1.254:3128: it filters TCP by IPv4 CIDR and port, deny wins, and loopback, link-local, multicast and 10.231.0.0/16 are always denied. An arrow from the middle to the right is labelled allowed only. The egress network on the right is 10.231.0.0/24, with NAT to the Internet, and only the gateway is attached to it. The gateway forwards DNS only when something is allowed; the egress rules do not cover DNS. On this PC, curl got 200 from the allowed host and 000 from a denied one. All the addresses in the figure are from a one-shot run; in a lifecycle, each sandbox takes two free /24s. A red band at the bottom says that clients that skip the proxy or do not use CONNECT fail: on this PC, nc to the allowed address was blocked, and BusyBox wget got HTTP 400; the cause of the wget result was not confirmed (2026-12-22). Data leaking through DNS queries is a known issue.",
      }));
      return f;
    },
  },
];
