import { checkedArchitecture, footerGroups } from "./_shared.mjs";

// Architecture 08: the order in which profile_builder.rs writes a Seatbelt profile. Seatbelt applies the last
// matching rule within an operation, so the order is the point: deniedPaths are written last and win over every
// earlier allow. profileOverride sits outside the layers, because it replaces them. Nothing here was run on a Mac.
export default [
  {
    id: "A08", slug: "seatbelt-profile-order", archetype: "layers", anchor: "none",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "Seatbelt では最後に一致した規則が勝つので、MXC は deniedPaths を最後に書く", en: "Seatbelt applies the last matching rule, so MXC writes deniedPaths last" }),
        subtitle: t({ ja: "プロファイルは文字列で作り、fork() と exec() の間に sandbox_init() で適用する。プロセスツリー全体に効く", en: "MXC applies the profile string with sandbox_init() between fork() and exec(); it covers the whole process tree" }),
        footer: footerGroups(checkedArchitecture, t,
          { ja: "microsoft/mxc v1.3.0 の src/mxc-sdk/src/backends/seatbelt/common の profile_builder.rs、seatbelt_runner.rs", en: "microsoft/mxc v1.3.0 src/mxc-sdk/src/backends/seatbelt/common: profile_builder.rs, seatbelt_runner.rs" },
          { ja: "docs/backends/seatbelt/seatbelt-backend.md", en: "docs/backends/seatbelt/seatbelt-backend.md" },
          { ja: "本ガイドでは Mac で実行していない", en: "not run on a Mac for this guide" }),
      });
      const text = (ja, en) => t({ ja, en });
      kit.layers(f, {
        arrows: true, top: "quiet",
        layers: [
          { label: text("既定で拒否", "Deny by default"), sub: "(deny default)",
            title: text("許可しないものは、すべて拒否", "Anything not allowed is denied"),
            text: text("captureDenials の allow モードでは (allow default (with report) …)", "captureDenials allow mode: (allow default (with report) …)") },
          { label: text("ベースライン", "Baseline"), sub: text("常に入る", "Always present"),
            title: text("許可：どのプロセスにも要るもの", "Allow: what any process needs"),
            text: text("fork と exec、sysctl の読み取り、5 つの Mach サービス、/System などの読み取り、4 つのデバイス", "fork and exec, sysctl reads, five Mach services, reads of /System and more, four devices") },
          { label: text("ポリシーの許可", "Policy allows"), sub: text("設定を含む", "With settings"),
            title: text("許可：ファイル、ネットワーク、入れ子の PTY、UI、カスタムリスト", "Allow: files, network, nested PTY, UI, custom lists"),
            text: text("ファイルが先で、ポリシーのパス、keychainAccess などが開くフォルダー、その中のポリシーの項目の順", "Files first: policy paths, folders that settings such as keychainAccess open, then the policy entries inside them") },
          { label: text("設定の拒否", "Setting denies"),
            title: text("拒否：キーチェーン、UI、入れ子の PTY、カスタムリスト", "Deny: Keychain, UI, nested PTY, custom lists") },
          { label: "deniedPaths", sub: text("最後", "Last"),
            title: text("拒否：重なれば、ここが勝つ", "Deny: wins on any overlap"),
            text: text("同じ操作では最後に一致した規則が勝つので、前の許可より優先する", "Within an operation the last match wins, so these beat earlier allows") },
        ],
        aside: {
          title: "profileOverride", icon: "file-code", dashed: true,
          blocks: [
            { text: text("最後の手段。書くと、生成する層の代わりに、その内容をそのまま使う", "A last resort: when set, its text replaces every generated layer") },
            { bullets: [
              text("filesystem、network、ui はプロファイルの生成に使わない", "filesystem, network and ui are ignored for the profile"),
              text("MXC は後片付けの規則を 2 つ、後ろに足す", "MXC still appends its two cleanup rules"),
              text("接頭辞 com.microsoft.mxc.run. を\n使うプロファイルは拒否する", "Overrides that use the com.microsoft.mxc.run. prefix are rejected"),
              text("captureDenials や\nカスタムリストとは併用できない", "Cannot be combined with captureDenials or the custom lists"),
              text("--debug が出すプロファイルを出発点にできる", "The profile that --debug prints is a starting point"),
            ] },
          ],
        },
      });
      f.desc(t({
        ja: "MXC が Seatbelt のプロファイルを書く順を、上から下へ 5 つの層で示した図。名前の欄の間の矢印が、書く順を示す。最初は既定で拒否する層で、プロファイルは (version 1) と (deny default) で始まり、許可しないものはすべて拒否する。captureDenials の allow モードでは、(deny default) が (allow default (with report) …) に置き換わる。次は常に入るベースラインで、どのプロセスにも要るものを許可する。fork と exec、sysctl の読み取り、5 つの Mach サービス、/System などの読み取り、4 つのデバイス。3 つ目は、設定によるものを含むポリシーの許可で、ファイル、ネットワーク、入れ子の PTY、UI、カスタムリストを許可する。ファイルが先で、ポリシーのパス、keychainAccess などの設定が開くフォルダー、そのフォルダーの中にあるポリシーの項目の順に書く。4 つ目は設定の拒否で、キーチェーン、UI、入れ子の PTY、カスタムリスト。最後は deniedPaths の拒否で、同じ操作では最後に一致した規則が勝つため、それより前のどの許可よりも優先する。右の破線の枠は profileOverride で、最後の手段。書くと、生成する層の代わりにその内容をそのまま使い、filesystem、network、ui はプロファイルの生成に使わない。それでも MXC は後片付けの規則を 2 つ後ろに足し、接頭辞 com.microsoft.mxc.run. を使うプロファイルは拒否する。captureDenials やカスタムリストとは併用できず、--debug が出すプロファイルを出発点にできる。この図は v1.3.0 の文書とコードから描いたもので、本ガイドでは Mac で実行していない。",
        en: "The order in which MXC writes a Seatbelt profile, as five layers from top to bottom; arrows between the layer names show the order. The first layer denies by default: the profile opens with (version 1) and (deny default), so anything not allowed is denied; in captureDenials allow mode, (allow default (with report) …) takes the place of (deny default). Next is the baseline, which is always present and allows what any process needs: fork and exec, sysctl reads, five Mach services, reads of /System and other system locations, and four devices. The third layer holds the policy allows, including those that settings add: files, network, nested PTY, UI and the custom lists. Files come first: the policy paths, the folders that settings such as keychainAccess open, then the policy entries inside those folders. The fourth layer holds the setting denies: Keychain, UI, nested PTY and the custom lists. The last layer holds the deniedPaths denies; because the last matching rule wins within an operation, they beat every earlier allow. A dashed frame on the right is profileOverride, a last resort: when set, its text replaces every generated layer, and filesystem, network and ui are ignored for the profile. MXC still appends its two cleanup rules and rejects overrides that use the com.microsoft.mxc.run. prefix; the override cannot be combined with captureDenials or the custom lists, and the profile that --debug prints is a starting point. The figure is drawn from the v1.3.0 documents and code; this guide did not run it on a Mac.",
      }));
      return f;
    },
  },
];
