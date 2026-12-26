import { checkedWorkshops, footer, guide } from "./_shared.mjs";

// Deck B, slide 12: L200-01's "What you learned" as rows: what the policy says about a path, the result, and the rule
// behind it. On Windows, the stricter rule for a folder in two lists is what the lab observed, not a documented rule.
export default [
  {
    id: "SB12", slug: "file-policy", archetype: "rows", anchor: "dark-band",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "ファイルのポリシー：より具体的なパスが優先される", en: "File policy: the more specific path decides" }),
        subtitle: t({ ja: "L200-01 で、Windows（ProcessContainer）と Linux（Bubblewrap）が同じ結果になった規則", en: "Rules that gave the same results on Windows (ProcessContainer) and Linux (Bubblewrap) in L200-01" }),
        footer: footer(checkedWorkshops, t, guide.lab("L200-01", "filesystem-policy")),
      });
      const text = (ja, en) => t({ ja, en });
      const policy = (ja, en) => [{ text: text(ja, en), weight: 700 }];
      const result = (mark, ja, en) => [{ items: [{ mark, text: text(ja, en) }] }];
      const rule = (ja, en) => [{ text: text(ja, en) }];
      kit.rows(f, {
        arrows: false,
        columns: [
          { title: text("ポリシーの設定", "In the policy"), weight: 1.5 },
          { title: text("結果", "Result"), weight: 1 },
          { title: text("規則", "Rule"), weight: 1.1 },
        ],
        rows: [
          [policy("拒否したフォルダーの中で許可したフォルダー", "A folder granted inside a denied one"), result("check", "許可のとおり", "Keeps its own access"), rule("より具体的なパスが優先", "The more specific path decides")],
          [policy("許可したフォルダーの中で拒否したフォルダー", "A folder denied inside a granted one"), result("cross", "拒否のまま", "Stays denied"), rule("より具体的なパスが優先", "The more specific path decides")],
          [policy("読み取り専用と読み書き可能の両方にあるフォルダー", "A folder both read-only and read-write"), result("warn", "読み取り専用", "Read-only"), rule("厳しいほうの規則", "The stricter rule")],
          [policy("どの一覧にもないパス", "A path in no list"), result("cross", "拒否", "Denied"), rule("既定で拒否", "Deny by default")],
        ],
        takeaway: {
          icon: "alert",
          lead: text("workingDirectory と environment は自分で設定する", "Set workingDirectory and environment yourself"),
          text: text("開始フォルダーは OS で変わる。environment は既定を置き換え、Windows では SystemRoot と LOCALAPPDATA が要る", "The start folder differs by OS. environment replaces the default; Windows needs SystemRoot and LOCALAPPDATA"),
        },
      });
      f.desc(t({
        ja: "L200-01 で、Windows（ProcessContainer）と Linux（Bubblewrap）が同じ結果になったファイルのポリシーの規則を、4 行の表にしたスライドの図。列は、ポリシーの設定、結果、規則。1 行目、拒否したフォルダーの中で許可したフォルダーは、許可のとおりで、より具体的なパスが優先される。2 行目、許可したフォルダーの中で拒否したフォルダーは、拒否のままで、これもより具体的なパスが優先される。3 行目、読み取り専用と読み書き可能の両方にあるフォルダーは、読み取り専用になり、厳しいほうの規則が適用される。4 行目、どの一覧にもないパスは拒否で、既定で拒否される。下の強調した帯は、workingDirectory と environment は自分で設定すること。開始フォルダーは OS で変わり、environment は既定の環境変数を置き換え、Windows では SystemRoot と LOCALAPPDATA が要る。",
        en: "A slide figure of the file policy rules that gave the same results on Windows (ProcessContainer) and Linux (Bubblewrap) in L200-01, as a table of four rows. The columns are what the policy says, the result and the rule. Row 1, a folder granted inside a denied one keeps its own access: the more specific path decides. Row 2, a folder denied inside a granted one stays denied: again, the more specific path decides. Row 3, a folder that is both read-only and read-write is read-only: the stricter rule applies. Row 4, a path in no list is denied: deny by default. The highlighted band at the bottom says to set workingDirectory and environment yourself: the start folder differs by OS, and environment replaces the default variables, so on Windows it needs SystemRoot and LOCALAPPDATA.",
      }));
      return f;
    },
  },
];
