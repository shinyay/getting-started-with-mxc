import { checkedGuides13, footerGroups } from "./_shared.mjs";

// Doc 14: the main announcements sorted by their status on 2026-12-26. Each column is one status, and each item names
// the feature and gives its status in a few words; the sources are in the footnote. The columns carry no colour: their
// titles name the status, and a check marks what can be used today. The neutral band says that none of it is a
// promise, and points to the release history (F13).
export default [
  {
    id: "F14", slug: "roadmap-status", archetype: "columns", anchor: "none",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "安定版か一般提供になっているのは、1 列目だけ", en: "Only the first column is stable or generally available today" }),
        subtitle: t({ ja: "Microsoft、GitHub、MXC のメンテナーによる主な発表を、2026-12-26 の状況で 3 つに分けた", en: "Main announcements by Microsoft, GitHub and the MXC maintainers, sorted by their status on 2026-12-26" }),
        footer: footerGroups(checkedGuides13, t,
          { ja: "本ガイドの docs/ja/14-roadmap-and-future.md（発言ごとの出典と日付）", en: "This guide's docs/en/14-roadmap-and-future.md (the source and date of each statement)" },
          { ja: "Windows Developer Blog（2026-06-02、2026-10-07）", en: "Windows Developer Blog (2026-06-02, 2026-10-07)" },
          { ja: "GitHub Changelog（2026-10-07）", en: "GitHub Changelog (2026-10-07)" },
          { ja: "VS\u00A0Code の文書（2026-12-15）", en: "VS\u00A0Code docs (2026-12-15)" },
          { ja: "Microsoft Learn の MXC の概要と AgentGovernance CSP", en: "Microsoft Learn: MXC overview, AgentGovernance CSP" },
          { ja: "microsoft/mxc のリリースノートと v1.3.0 の文書", en: "microsoft/mxc release notes and v1.3.0 docs" }),
      });
      const text = (ja, en) => t({ ja, en });
      const item = (mark, name, status) => ({ mark, text: t(name), sub: t(status) });
      kit.columns(f, {
        header: "quiet",
        columns: [
          { title: text("使える", "Available"), sub: text("安定版か一般提供", "Stable or generally available"), icon: "check-circle", blocks: [{ items: [
            item("check", { ja: "MXC と V1 SDK", en: "MXC and its V1 SDKs" }, { ja: "一般提供（2026-10-07、v1.0.0）で、SDK は Rust、.NET、Node.js", en: "Generally available (2026-10-07, v1.0.0); SDKs for Rust, .NET and Node.js" }),
            item("check", { ja: "WSLc", en: "WSLc" }, { ja: "v0.9.0 から安定版で、WSL で Linux コンテナーを動かす", en: "Stable since v0.9.0: Linux containers through WSL" }),
            item("check", { ja: "Copilot のローカルサンドボックス", en: "Copilot's local sandboxing" }, { ja: "CLI、app、VS\u00A0Code（Agent\u00A0Host のセッション）で一般提供（2026-10-07）", en: "Generally available (2026-10-07) in the CLI, the app, and VS\u00A0Code sessions using Agent\u00A0Host" }),
            item("check", { ja: "Windows\u00A0365 の MXC への対応", en: "Windows\u00A0365 support for MXC" }, { ja: "クラウド PC 上の MXC で一般提供（2026-10-07）", en: "Generally available (2026-10-07): MXC on Cloud PCs" }),
          ] }] },
          { title: text("実験的、またはプレビュー", "Experimental or in preview"), sub: text("オプトイン、承認、Insider ビルドのどれかが要る", "Needs an opt-in, approval or Insider builds"), icon: "beaker", blocks: [{ items: [
            item("dot", { ja: "MicroVM バックエンド（NVX）", en: "MicroVM backend (NVX)" }, { ja: "v1.1.0 から実験的。Windows\u00A0x64 だけで、ARM64 と Linux のホストは今後の作業", en: "Experimental since v1.1.0; Windows\u00A0x64 only, with ARM64 and Linux hosts as future work" }),
            item("dot", { ja: "Windows\u00A0365 for Agents バックエンド", en: "Windows\u00A0365 for Agents backend" }, { ja: "v1.1.0 から実験的。承認されたテナントだけ", en: "Experimental since v1.1.0; approved tenants only" }),
            item("dot", { ja: "Intune の MXC のポリシー", en: "Intune's MXC policy" }, { ja: "プライベートプレビュー", en: "Private preview" }),
            item("dot", { ja: "AgentGovernance CSP", en: "AgentGovernance CSP" }, { ja: "Windows Insider Preview ビルドだけ", en: "Windows Insider Preview builds only" }),
            item("dot", { ja: "Windows での VS\u00A0Code のサンドボックス", en: "VS\u00A0Code sandboxing on Windows" }, { ja: "2026-12-15 の文書でも実験的。BaseContainer と OS の更新を適用した Windows\u00A011", en: "Still experimental in the 2026-12-15 docs; Windows\u00A011 with BaseContainer and OS updates" }),
          ] }] },
          { title: text("発表・提案の段階", "Announced or proposed"), sub: text("まだ提供されていない", "Not available yet"), icon: "megaphone", blocks: [{ items: [
            item("dot", { ja: "Entra でのエージェントの ID と Agent\u00A0365 の制御", en: "Agent identity in Entra, Agent\u00A0365 controls" }, { ja: "発表済みで、日付は示されていない", en: "Announced, with no date" }),
            item("dot", { ja: "LAN のアドレスでの WSLc のポートマッピング", en: "WSLc port mappings on LAN addresses" }, { ja: "設計 1763。実装は未着手", en: "Design 1763; implementation not started" }),
            item("dot", { ja: "フック、フォアグラウンド、生の入力の UI のポリシー", en: "UI policy for hooks, foreground, raw input" }, { ja: "スキーマの文書で、今後の変更", en: "Upcoming changes in the schema document" }),
            item("dot", { ja: "SDK での型付きのキャプチャ診断", en: "Typed capture diagnostics in the SDKs" }, { ja: "設計 1874。実装は未着手", en: "Design 1874; implementation not started" }),
            item("dot", { ja: "SDK v2 のエラーコード", en: "SDK v2 error codes" }, { ja: "次のメジャーバージョンの SDK で予定", en: "Planned for the next major SDK version" }),
          ] }] },
        ],
        caution: {
          tone: "neutral",
          title: text("約束ではない", "Not a promise"),
          text: text("MXC が計画するのは 1 か月先まで。発言をもとに計画する前に、出典を読み直す", "MXC plans only one month ahead. Read the source again before you plan around a statement"),
          pointer: { ref: "F13", text: text("これまでのリリースは図 F13", "Releases so far: Fig. F13") },
        },
      });
      f.desc(t({
        ja: "Microsoft、GitHub、MXC のメンテナーによる主な発表を、2026-12-26 の状況で 3 つの列に分け、安定版か一般提供になっているのは 1 列目だけであることを示す図。1 列目は使えるもの（安定版か一般提供）。MXC と V1 SDK は一般提供（2026-10-07、v1.0.0）で、SDK は Rust、.NET、Node.js。WSLc は v0.9.0 から安定版で、WSL で Linux コンテナーを動かす。Copilot のローカルサンドボックスは、CLI、app、VS Code（Agent Host のセッション）で一般提供（2026-10-07）。Windows 365 の MXC への対応は、クラウド PC 上の MXC で一般提供（2026-10-07）。2 列目は実験的またはプレビューのもので、オプトイン、承認、Insider ビルドのどれかが要る。MicroVM バックエンド（NVX）は v1.1.0 から実験的で Windows x64 だけ（ARM64 と Linux のホストは今後の作業）、Windows 365 for Agents バックエンドは v1.1.0 から実験的で承認されたテナントだけ。Intune の MXC のポリシーはプライベートプレビュー、AgentGovernance CSP は Windows Insider Preview ビルドだけ。Windows での VS Code のサンドボックスは、2026-12-15 の文書でも実験的で、BaseContainer と OS の更新を適用した Windows 11 が要る。3 列目は発表・提案の段階のもので、まだ提供されていない。Entra でのエージェントの ID と Agent 365 の制御は発表済みで、日付は示されていない。LAN のアドレスでの WSLc のポートマッピングは設計 1763 で、実装は未着手。フック、フォアグラウンド、生の入力の UI のポリシーは、スキーマの文書で今後の変更とされている。SDK での型付きのキャプチャ診断は設計 1874 で、実装は未着手。SDK v2 のエラーコードは、次のメジャーバージョンの SDK で予定されている。下の帯は、どれも約束ではないこと。MXC が計画するのは 1 か月先までなので、発言をもとに計画する前に出典を読み直す。帯には、これまでのリリースは図 F13 という参照を置いた。",
        en: "A figure that sorts the main announcements by Microsoft, GitHub and the MXC maintainers into three columns by their status on 2026-12-26, showing that only the first column is stable or generally available today. The first column is stable or generally available: MXC and its V1 SDKs, generally available (2026-10-07, v1.0.0), with SDKs for Rust, .NET and Node.js; WSLc, stable since v0.9.0, which runs Linux containers through WSL; Copilot's local sandboxing, generally available (2026-10-07) in the CLI, the app, and VS Code sessions using Agent Host; and Windows 365 support for MXC, generally available (2026-10-07), which is MXC on Cloud PCs. The second column is experimental or in preview, and needs an opt-in, approval or Insider builds: the MicroVM backend (NVX), experimental since v1.1.0 and on Windows x64 only, with ARM64 and Linux hosts as future work; the Windows 365 for Agents backend, experimental since v1.1.0 and for approved tenants only; Intune's MXC policy, in private preview; the AgentGovernance CSP, on Windows Insider Preview builds only; and VS Code sandboxing on Windows, still experimental in the 2026-12-15 docs, which needs Windows 11 with BaseContainer and OS updates. The third column is announced or proposed, and not available yet: agent identity in Entra and Agent 365 controls, announced with no date; WSLc port mappings on LAN addresses, design 1763, with implementation not started; UI policy for hooks, foreground and raw input, listed as upcoming changes in the schema document; typed capture diagnostics in the SDKs, design 1874, with implementation not started; and SDK v2 error codes, planned for the next major SDK version. A band at the bottom says that none of it is a promise: MXC plans only one month ahead, so read the source again before you plan around a statement. The band points to Fig. F13 for the releases so far.",
      }));
      return f;
    },
  },
];
