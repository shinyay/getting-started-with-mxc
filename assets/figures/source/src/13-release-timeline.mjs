import { checkedGuides13, footerGroups } from "./_shared.mjs";

// Doc 13: the nine releases on a timeline. The periods follow how a request's version field was checked: a range
// until v0.8.0, exact values from v0.9.0, and the stable contract 1.0.0 from v1.0.0 on. The current period (v1.1.0 to
// v1.3.0, which holds the date the guide checked) is the anchor. The subtitle says that the values are contract
// versions, not release numbers. v0.6.1 to v0.8.0 all take an optional version: each config_parser.rs returns Ok for an
// empty one (v0.6.1 L538-L541, v0.7.0-rc1 L555-L558, v0.8.0 L343-L346), so the note sits on the period, not on a card.
export default [
  {
    id: "F13", slug: "release-timeline", archetype: "timeline", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "リリースは v1.3.0 まで進んだが、安定版の契約は 1.0.0 のまま", en: "Releases reached v1.3.0, but the stable contract is still 1.0.0" }),
        subtitle: t({ ja: "各リリースの公開日と、version に書ける値（前と同じなら主な変更）。書くのは、リリースの番号ではなく契約のバージョン", en: "Each release's date and the version values it accepts (or its main change, if unchanged): contract versions, not release numbers" }),
        footer: footerGroups(checkedGuides13, t,
          { ja: "microsoft/mxc の v0.6.1〜v1.3.0 のリリースノート（公開日は UTC で、GitHub の REST API による）", en: "microsoft/mxc release notes v0.6.1 to v1.3.0 (publication dates in UTC, from the GitHub REST API)" },
          { ja: "各タグの config_parser.rs（v0.6.1、v0.7.0-rc1、v0.8.0）と version.rs（v0.9.0〜v1.3.0）", en: "config_parser.rs at v0.6.1, v0.7.0-rc1 and v0.8.0, and version.rs at v0.9.0 to v1.3.0" },
          { ja: "Microsoft Learn「MXC releases」", en: "Microsoft Learn: MXC releases" }),
      });
      const text = (ja, en) => t({ ja, en });
      kit.timeline(f, {
        periods: [
          { title: text("v0.6.1〜v0.8.0", "v0.6.1 to v0.8.0"), sub: text("バージョンの範囲。version は省略できる", "A range of versions; version optional"), weight: 1.1 },
          { title: "v0.9.0", sub: text("完全一致。version は必須", "Exact values; version required"), weight: 0.9 },
          { title: text("v1.0.0、v1.0.1", "v1.0.0, v1.0.1"), sub: text("安定版の契約 1.0.0", "Stable contract 1.0.0"), weight: 0.75 },
          { title: text("v1.1.0〜v1.3.0", "v1.1.0 to v1.3.0"), sub: text("v1.0.0 と同じ値", "The same values as v1.0.0"), weight: 1.4 },
        ],
        now: 3,
        events: [
          { period: 0, date: "2026-06-02", title: "v0.6.1", text: text("0.4〜0.7", "0.4 to 0.7") },
          { period: 0, date: "2026-06-13", title: "v0.7.0-rc1", text: text("0.4〜0.8", "0.4 to 0.8") },
          { period: 0, date: "2026-08-22", title: "v0.8.0", text: text("0.6〜0.9。0.4 と 0.5 は使えなくなる", "0.6 to 0.9; 0.4 and 0.5 stop working") },
          { period: 1, date: "2026-09-29", title: "v0.9.0", text: text("0.6.0-alpha〜0.9.0-alpha。開発用は 0.10.0-alpha", "0.6.0-alpha to 0.9.0-alpha, and 0.10.0-alpha for development") },
          { period: 2, date: "2026-10-07", title: "v1.0.0", text: text("0.9.0-alpha と 1.0.0。開発用は 1.1.0-alpha", "0.9.0-alpha\u00A0and\u00A01.0.0, and 1.1.0-alpha for development") },
          { period: 2, date: "2026-10-17", title: "v1.0.1", text: text("最初のパッチリリース", "The first patch release") },
          { period: 3, date: "2026-11-15", title: "v1.1.0", text: text("実験的な MicroVM と Windows\u00A0365 for Agents のバックエンド", "Experimental MicroVM and Windows\u00A0365 for Agents backends") },
          { period: 3, date: "2026-12-05", title: "v1.2.0", text: text("ライフサイクルのコンテナーでの WSLc の組み込みのプロキシ", "WSLc built-in proxy for lifecycle containers") },
          { period: 3, date: "2026-12-19", title: "v1.3.0", text: text("開発用の機能：サービスの列挙など", "Development features: service\u00A0enumeration and more") },
        ],
      });
      f.desc(t({
        ja: "MXC のリリースは v1.3.0 まで進んだが、リクエストの安定版の契約は 1.0.0 のままであることを示す、時系列の図。2026-06-02 から 2026-12-19 までの 9 回のリリースを、公開日（UTC）の順に、リクエストの version の扱いで分けた 4 つの期間に並べた。カードには、リクエストの version に書ける値を、値が前と同じリリースには主な変更を書いた。値は契約のバージョンで、リリースの番号ではない。v0.6.1〜v0.8.0 はバージョンの範囲で受け付け、version は省略できる。v0.6.1（2026-06-02）は 0.4〜0.7。v0.7.0-rc1（2026-06-13）は 0.4〜0.8。v0.8.0（2026-08-22）は 0.6〜0.9 で、0.4 と 0.5 は使えなくなる。v0.9.0（2026-09-29）からは完全に一致する値だけで、version は必須。v0.9.0 の値は 0.6.0-alpha〜0.9.0-alpha で、開発用は 0.10.0-alpha。v1.0.0（2026-10-07）からは安定版の契約が 1.0.0 になり、値は 0.9.0-alpha と 1.0.0 で、開発用は 1.1.0-alpha。v1.0.1（2026-10-17）は最初のパッチリリース。今の期間として強調した v1.1.0〜v1.3.0 は、v1.0.0 と同じ値を受け付ける。v1.1.0（2026-11-15）は実験的な MicroVM と Windows 365 for Agents のバックエンド、v1.2.0（2026-12-05）はライフサイクルのコンテナーでの WSLc の組み込みのプロキシ、v1.3.0（2026-12-19）はサービスの列挙と Windows 365 のプールの検出という開発用の機能を加えた。",
        en: "A timeline showing that MXC releases reached v1.3.0 while the stable request contract is still 1.0.0. The nine releases from 2026-06-02 to 2026-12-19 appear in order of publication date (UTC), in four periods that follow how a request's version field is checked. Each card gives the contract versions that a request may name, which are not release numbers, or, where they stay the same as before, the release's main change. v0.6.1 to v0.8.0 accept a range of versions, and version is optional: v0.6.1 (2026-06-02) accepts 0.4 to 0.7; v0.7.0-rc1 (2026-06-13) accepts 0.4 to 0.8; v0.8.0 (2026-08-22) accepts 0.6 to 0.9, so 0.4 and 0.5 stop working. From v0.9.0 (2026-09-29), only exact values are accepted and version is required; v0.9.0 accepts 0.6.0-alpha to 0.9.0-alpha, and 0.10.0-alpha for development. From v1.0.0 (2026-10-07), the stable contract is 1.0.0, and the accepted values are 0.9.0-alpha and 1.0.0, and 1.1.0-alpha for development; v1.0.1 (2026-10-17) is the first patch release. The current period, v1.1.0 to v1.3.0, is highlighted and accepts the same values as v1.0.0: v1.1.0 (2026-11-15) adds the experimental MicroVM and Windows 365 for Agents backends, v1.2.0 (2026-12-05) the WSLc built-in proxy for lifecycle containers, and v1.3.0 (2026-12-19) development features: service enumeration and Windows 365 pool discovery.",
      }));
      return f;
    },
  },
];
