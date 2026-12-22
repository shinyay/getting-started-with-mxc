import { checkedArchitecture, footerGroups } from "./_shared.mjs";

// Architecture 03: six rules for reading a policy, as cards. Each card states the contract's rule and, where this
// guide ran it on ProcessContainer, the result. The caution band is the run that did not match the contract.
export default [
  {
    id: "A03", slug: "policy-rules", archetype: "cards", anchor: "none",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "ポリシーは拒否から始まるが、何を強制するかはバックエンドが決める", en: "A policy starts from deny, but each backend decides what it enforces" }),
        subtitle: t({ ja: "ポリシーを読むための 6 つの決まりと、ProcessContainer で確かめた結果", en: "Six rules for reading a policy, with what this guide saw on ProcessContainer" }),
        footer: footerGroups(checkedArchitecture, t,
          { ja: "microsoft/mxc v1.3.0 の docs/containment-policy/1.0.0/policy.md、docs/schema.md、src/mxc-sdk/src/core/mxc_common/filesystem_object.rs", en: "microsoft/mxc v1.3.0 docs/containment-policy/1.0.0/policy.md, docs/schema.md, src/mxc-sdk/src/core/mxc_common/filesystem_object.rs" },
          { ja: "本ガイドの実行：wxc-exec v1.3.0、Windows 11 26H2（ビルド 26300.10191）", en: "this guide's runs: wxc-exec v1.3.0 on Windows 11 26H2 (build 26300.10191)" }),
      });
      const text = (ja, en) => t({ ja, en });
      const card = (icon, title, body, seen) => ({
        icon, title,
        blocks: seen ? [{ text: body }, { items: [{ mark: seen.mark, text: seen.text, sub: seen.sub }] }] : [{ text: body }],
      });
      kit.cards(f, {
        columns: 3, header: "inline",
        cards: [
          card("eye-closed", text("省略は、強制の証拠ではない", "Omitted proves nothing"),
            text("既定は拒否を求めるが、何を強制するかはバックエンドが決める。IsolationSession は ui を省くと UI を制限しない",
              "The defaults ask for deny; each backend decides what it enforces. IsolationSession sets no UI limit when ui is omitted")),
          card("file-directory", text("パスは最初に確かめる", "Paths are checked first"),
            text("ProcessContainer は完全修飾のパスを求め、Bubblewrap と LXC は .. を拒否する",
              "ProcessContainer needs fully qualified paths; Bubblewrap and LXC refuse '..'"),
            { mark: "cross", text: text("readwritePaths に \"work\"", "readwritePaths: \"work\""), sub: "policy_validation (1)" }),
          card("stack", text("重なりはバックエンドで違う", "Overlaps depend on the backend"),
            text("Bubblewrap、LXC、WSLc、Seatbelt は、同じものの別名を最も厳しい指定にそろえる",
              "Bubblewrap, LXC, WSLc and Seatbelt tighten aliases of one object to the strictest intent"),
            { mark: "warn", text: text("同じフォルダーを ro と rw に", "One folder in both ro and rw"), sub: text("ProcessContainer では読み取り専用", "Read-only on ProcessContainer") }),
          card("globe", text("3 つの向きは、どれも既定で拒否", "Three directions default to deny"),
            text("egress、ingress、hostLoopback は省くと deny。規則は CIDR とポートで、deny が勝つ",
              "egress, ingress and hostLoopback default to deny. Rules are numeric CIDRs and ports; deny beats allow"),
            { mark: "check", text: text("1.1.1.1:443 だけを許可", "Allow only 1.1.1.1:443"), sub: text("HTTP 301。deny にも書くと接続できなかった", "HTTP 301; also listing it in deny blocked it") }),
          card("arrow-switch", text("プロキシは協力に頼る", "A proxy is cooperative"),
            text("プロキシを使わないプログラムは、\nバックエンドの強制だけが止める。\nWSLc のほかでは、プロキシをループバックに置く",
              "A program that ignores the proxy meets only what the backend enforces. Outside WSLc, the proxy must be on loopback")),
          card("terminal", text("env は既定を置き換える", "env replaces the default"),
            text("既定に重ねるには inheritDefaultEnv: true。IsolationSession では必須",
              "Layer it over the default with inheritDefaultEnv:\u00a0true; IsolationSession requires it"),
            { mark: "cross", text: text("SYSTEMROOT と LOCALAPPDATA がない", "No SYSTEMROOT or LOCALAPPDATA"), sub: "policy_validation (1)" }),
        ],
        caution: {
          title: text("文書と違った：使えない cwd", "Not as documented: an unusable cwd"),
          text: text("契約では、使えない cwd は失敗するとされるが、ProcessContainer では、存在しない cwd も相対の cwd も失敗せず、C:\\WINDOWS\\System32 で始まった（2026-12-22）",
            "The contract says it fails, but on ProcessContainer a nonexistent or relative cwd did not; the child started in C:\\WINDOWS\\System32 (2026-12-22)"),
        },
      });
      f.desc(t({
        ja: "ポリシーを読むための 6 つの決まりを、3 列 2 段のカードに並べた図。各カードには、アイコン、見出し、決まりの説明がある。そのうち 4 枚（上の段の中央と右、下の段の左と右）には、このガイドが ProcessContainer で確かめた結果も示した。上の段の左、省略は強制の証拠ではない：既定は拒否を求めるが、何を強制するかはバックエンドが決める。IsolationSession は ui を省くと UI を制限しない。上の段の中央、パスは最初に確かめる：ProcessContainer は完全修飾のパスを求め、Bubblewrap と LXC は .. を拒否する。readwritePaths に \"work\" を書くと policy_validation（終了コード 1）になった。上の段の右、重なりはバックエンドで違う：Bubblewrap、LXC、WSLc、Seatbelt は、同じものの別名を最も厳しい指定にそろえる。同じフォルダーを ro と rw の両方に入れると、ProcessContainer では読み取り専用になった。下の段の左、3 つの向きはどれも既定で拒否：egress、ingress、hostLoopback は省くと deny で、規則は CIDR とポートで書き、deny が勝つ。1.1.1.1:443 だけを許可すると HTTP 301 が返り、同じ規則を deny にも書くと接続できなかった。下の段の中央、プロキシは協力に頼る：プロキシを使わないプログラムは、バックエンドの強制だけが止める。WSLc のほかでは、プロキシをループバックに置く。下の段の右、env は既定を置き換える：既定に重ねるには inheritDefaultEnv: true にし、IsolationSession ではこれが必須。SYSTEMROOT と LOCALAPPDATA がない env は policy_validation（1）になった。下の赤い帯は、文書と違った結果。契約では、使えない cwd は失敗するとされるが、ProcessContainer では、存在しない cwd も相対の cwd も失敗せず、C:\\WINDOWS\\System32 で始まった（2026-12-22）。",
        en: "Six rules for reading a policy, as cards in three columns and two rows. Each card has an icon, a heading and the rule; four of them (top middle, top right, bottom left and bottom right) also show what this guide saw on ProcessContainer. Top left, omitted proves nothing: the defaults ask for deny, each backend decides what it enforces, and IsolationSession sets no UI limit when ui is omitted. Top middle, paths are checked first: ProcessContainer needs fully qualified paths, and Bubblewrap and LXC refuse '..'; readwritePaths set to \"work\" got policy_validation (exit 1). Top right, overlaps depend on the backend: Bubblewrap, LXC, WSLc and Seatbelt tighten aliases of one object to the strictest intent; one folder in both ro and rw ended read-only on ProcessContainer. Bottom left, all three directions default to deny: egress, ingress and hostLoopback default to deny, rules are numeric CIDRs and ports, and deny beats allow; allowing only 1.1.1.1:443 returned HTTP 301, and also listing it in deny blocked it. Bottom middle, a proxy is cooperative: a program that ignores the proxy meets only what the backend enforces, and outside WSLc the proxy must be on loopback. Bottom right, env replaces the default: layer it over the default with inheritDefaultEnv: true, which IsolationSession requires; an env with no SYSTEMROOT or LOCALAPPDATA got policy_validation (1). A red band at the bottom is the result that did not match the documentation: the contract says an unusable cwd fails, but on ProcessContainer a nonexistent or relative cwd did not fail, and the child started in C:\\WINDOWS\\System32 (2026-12-22).",
      }));
      return f;
    },
  },
];
