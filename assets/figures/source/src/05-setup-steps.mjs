import { footer } from "./_shared.mjs";

// Doc 05: the four setup steps, left to right, with Windows and Linux in their category colours. The caution band
// is about where ProcessContainer can run: on a GitHub-hosted Windows runner the code built, but the SDK reported
// ProcessContainer unavailable.
export default [
  {
    id: "F05", slug: "setup-steps", archetype: "pipeline", anchor: "dark-hub",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "4 つの手順で、ラボを動かすホストを準備する", en: "Four steps prepare a host for the labs" }),
        subtitle: t({ ja: "ホストを確かめ、ラボで使う SDK や実行ツールを用意し、許可と拒否の両方を確かめる", en: "Check the host, get the SDK or executor your lab uses, then check what is allowed and what is denied" }),
        footer: footer(t,
          { ja: "本ガイドの docs/ja/05-setup.md の「検証した内容」", en: "This guide's docs/en/05-setup.md, \"What was verified\"" },
          { ja: "microsoft/mxc v1.3.0 の docs/backends/process-container/os-version-support.md、Bubblewrap と WSLc のガイド、Node、.NET、Rust の SDK の README", en: "microsoft/mxc v1.3.0 docs/backends/process-container/os-version-support.md, the Bubblewrap and WSLc guides, the Node, .NET and Rust SDK READMEs" }),
      });
      const text = (ja, en) => t({ ja, en });
      kit.pipeline(f, {
        outcomeWidth: 140, arrowGap: 30,
        stages: [
          { number: 1, title: text("主な前提を確かめる", "Check the main prerequisites"), weight: 1.2,
            blocks: [
              { inset: { heading: "Windows", tone: kit.tone("windows"), blocks: [{ bullets: [text("ProcessContainer：24H2 は 26100.9278 以上", "ProcessContainer on 24H2: 26100.9278 or later"), text("WSLc は WSL 3.0.5 以上", "WSLc: WSL 3.0.5 or later")] }] } },
              { inset: { heading: text("Linux（Bubblewrap）", "Linux (Bubblewrap)"), tone: kit.tone("linux"), blocks: [{ bullets: [text("bwrap 0.5.0 以上", "bwrap 0.5.0 or later"), text("通信モードによっては\nslirp4netns なども", "Some network modes:\nslirp4netns etc.")] }] } }] },
          { number: 2, title: text("必要なら\nSDK を入れる", "Install an SDK if needed"), weight: 1.05,
            blocks: [
              { bullets: [text("TypeScript：Node.js 24 以上", "TypeScript: Node.js 24 or later"), text("C#：.NET 8 以上", "C#: .NET 8 or later"), text("Rust：一部のバックエンドに\nfeature が必要", "Rust: some backends need crate features")] },
              { inset: { heading: "Linux", tone: kit.tone("linux"), blocks: [{ text: text("Rust は pkg-config と\nOpenSSL のヘッダーも", "Rust also needs pkg-config and OpenSSL headers") }] } }] },
          { number: 3, title: text("実行ツールは\n必要なら入手", "Get executors if needed"), weight: 0.95,
            blocks: [
              { bullets: [text("リリースの zip を取る", "Download the release zip"), text("公開の SHA-256 と照合する", "Check it against the published SHA-256"), text("SDK も使うなら同じリリースに", "With an SDK, use the same release")] },
              { inset: { heading: "Linux", tone: kit.tone("linux"), blocks: [{ text: text("zip の lxc-exec は chmod +x", "lxc-exec from the zip needs chmod +x") }] } }] },
          { number: 4, title: text("動くことを確かめる", "Check that MXC runs"), weight: 1.3,
            blocks: [
              { inset: { heading: "Windows", tone: kit.tone("windows"), blocks: [{ label: text("ProcessContainer の対応確認", "ProcessContainer probe") }, { text: "wxc-exec.exe --probe" }] } },
              { inset: { heading: "Linux", tone: kit.tone("linux"), blocks: [{ text: "lxc-exec --available-backends" }] } },
              { bullets: [text("または SDK で", "Or ask the SDK"), text("許可と拒否を 1 つずつ試す", "Try one allowed and one denied action")] }] },
        ],
        outcome: { icon: "rocket", title: text("最初のラボへ\n進める", "Ready for your first lab") },
        caution: {
          title: text("ProcessContainer が動く場所", "Where ProcessContainer runs"),
          cases: [
            { mark: "check", title: text("Windows 11：最低ビルド以上で、ネイティブ PSEC が有効", "Windows 11: minimum build or later, native PSEC enabled"), text: text("本ガイドの PC：26H2、ビルド 26300.10191", "This guide's PC: 26H2, build 26300.10191") },
            { mark: "cross", title: text("検証時の GitHub ホストの windows-latest", "Tested GitHub-hosted windows-latest"), text: text("2026-12-21：ビルドは成功したが、SDK は利用不可と判定", "2026-12-21: build passed, but the SDK reported it unavailable") },
          ],
        },
      });
      f.desc(t({
        ja: "4 つの手順を左から右へ進み、最後に最初のラボへ進める状態になる流れの図。Windows の項目と Linux の項目は、Windows か Linux の見出しを付けた、それぞれの区分の色の小箱に入れた。手順 1 は主な前提を確かめる。Windows では、ProcessContainer は 24H2 ならビルド 26100.9278 以上、WSLc は WSL 3.0.5 以上。Linux（Bubblewrap）では、bwrap 0.5.0 以上が要り、プロキシだけのモードとファイアウォールで強制するモードでは、slirp4netns などのツールも要る。規則もプロキシもなく、外向きの通信を拒否するだけのポリシーには、どれも要らない。手順 2 は、必要なら SDK を入れる。TypeScript は Node.js 24 以上、C# は .NET 8 以上、Rust は一部のバックエンドに feature が必要。Linux の小箱に、Rust は pkg-config と OpenSSL のヘッダーも要ると書いた。手順 3 では、実行ツールを必要なら入手する。リリースの zip を取り、公開の SHA-256 と照合し、SDK も使うなら同じリリースにそろえる。Linux の小箱に、zip の lxc-exec には chmod +x が必要と書いた。手順 4 は動くことを確かめる。Windows の小箱は ProcessContainer の対応確認の wxc-exec.exe --probe、Linux の小箱は lxc-exec --available-backends（使えるバックエンドの一覧）で、どちらもワークロードは起動しない。または SDK で確かめ、許可と拒否を 1 つずつ試す。下の赤い帯は ProcessContainer が動く場所で、最低ビルド以上で、ネイティブのプロセスのセキュリティ環境（PSEC）が有効な Windows 11 では動く（本ガイドの PC は 26H2、ビルド 26300.10191）。検証した GitHub ホストの windows-latest（イメージ windows-2025-vs2026）では、2026-12-21 に、ビルドは成功したが、SDK は ProcessContainer を利用できないと判定した。",
        en: "Four steps from left to right that end ready for your first lab. Windows and Linux items are in small boxes headed Windows or Linux, in their category colours. Step 1, check the main prerequisites: on Windows, ProcessContainer on 24H2 needs build 26100.9278 or later, and WSLc needs WSL 3.0.5 or later; on Linux, with Bubblewrap, bwrap 0.5.0 or later and, in the proxy-only and firewall-enforced network modes, slirp4netns and other tools; a policy that only denies outbound traffic, with no rules and no runtime proxy, needs none of them. Step 2, install an SDK if needed: Node.js 24 or later for TypeScript, .NET 8 or later for C#, and for Rust some backends need crate features; a Linux box says that Rust also needs pkg-config and the OpenSSL headers. Step 3, get executors if needed: download the release zip, check it against the published SHA-256 and, with an SDK, use the same release; a Linux box says that lxc-exec from the zip needs chmod +x. Step 4, check that MXC runs: a Windows box shows the ProcessContainer probe, wxc-exec.exe --probe, and a Linux box lxc-exec --available-backends, which lists the available backends; neither starts a workload. Or ask the SDK, and try one allowed and one denied action. A red band at the bottom shows where ProcessContainer runs: Windows 11 at or above the minimum build, with the native process security environment (PSEC) enabled (this guide's PC: 26H2, build 26300.10191). On the GitHub-hosted windows-latest runner that we tested (image windows-2025-vs2026), on 2026-12-21, the build passed, but the SDK reported that ProcessContainer was unavailable.",
      }));
      return f;
    },
  },
];