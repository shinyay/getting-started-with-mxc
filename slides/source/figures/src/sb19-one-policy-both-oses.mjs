import { checkedWorkshops, footer, guide } from "./_shared.mjs";

// Deck B, slide 19: L300-05 as a split. One request with containment: process runs on both OSes; the sides show how
// each backend refuses, and the centre what the checks assert. The caution is the facilitator guide's point for the lab.
export default [
  {
    id: "SB19", slug: "one-policy-both-oses", archetype: "split", anchor: "dark-hub",
    build({ figure, t, kit }) {
      const f = figure({
        title: t({ ja: "同じポリシーは同じ結果になるが、拒否の見え方は OS で違う", en: "One policy, the same results on both OSes, different denials" }),
        subtitle: t({ ja: "L300-05 の 12 のチェックを、Windows と Linux で実行した", en: "The twelve checks of L300-05, run on Windows and on Linux" }),
        footer: footer(checkedWorkshops, t, guide.lab("L300-05", "policy-tests")),
      });
      const text = (ja, en) => t({ ja, en });
      const denial = (ja, en) => ({ mark: "cross", text: text(ja, en) });
      kit.split(f, {
        left: {
          title: "Windows", sub: "ProcessContainer", tone: "windows", icon: "device-desktop", style: "outline",
          blocks: [{ items: [denial("ファイル：Access is denied.", "File: Access is denied."), denial("接続：すぐに拒否される", "Connection: refused at once")] }],
        },
        right: {
          title: "Linux", sub: "Bubblewrap", tone: "linux", icon: "terminal", style: "outline",
          blocks: [{ items: [denial("ファイル：ないか、読み取り専用", "File: missing or read-only"), denial("接続：タイムアウト", "Connection: a timeout")] }],
        },
        center: {
          title: text("1 つのリクエスト", "One request"), icon: "file-code", subtitle: "containment: process",
          blocks: [
            { text: text("同じ 12 のチェックが、同じ結果", "The same 12 checks, the same results") },
            { text: text("チェックは結果を確かめる：ホストにファイルがない、応答がない", "Each check asserts the outcome: no file on the host, no response"), fill: "onAnchorSub" },
          ],
        },
        arrows: { left: { label: text("実行", "Runs on"), flow: "from-center" }, right: { label: text("実行", "Runs on"), flow: "from-center" } },
        caution: {
          title: text("実行されなかったチェックは成功ではない：終了コード 2。MXC は別のバックエンドに切り替えない", "A check that did not run is not a pass: exit code 2. MXC does not fall back to another backend"),
        },
      });
      f.desc(t({
        ja: "L300-05 の 12 のチェックを Windows と Linux で実行した結果を、中央の 1 つのリクエストと、左右の 2 つの OS で示したスライドの図。中央の強調した箱は、containment: process の 1 つのリクエストで、同じ 12 のチェックが同じ結果になった。チェックは、ホストにファイルがない、応答がない、といった結果を確かめる。矢印が中央から左右へ向かい、左の Windows では ProcessContainer、右の Linux では Bubblewrap で実行される。左の Windows では、ファイルへのアクセスは Access is denied. になり、接続はすぐに拒否される。右の Linux では、ファイルはないか読み取り専用になり、接続はタイムアウトになる。下の赤い帯は、実行されなかったチェックは成功ではなく、終了コード 2 で終わること、MXC は別のバックエンドに切り替えないこと。",
        en: "A slide figure of the twelve checks of L300-05, run on Windows and on Linux, as one request in the centre and the two OSes on the sides. The highlighted box in the centre is one request with containment: process; the same 12 checks gave the same results. Each check asserts the outcome, such as no file on the host or no response. Arrows lead from the centre to both sides: on the left, Windows runs it with ProcessContainer, and on the right, Linux with Bubblewrap. On Windows, a file access gives Access is denied., and a connection is refused at once. On Linux, the file is missing or read-only, and a connection times out. A red band at the bottom says that a check that did not run is not a pass: it ends with exit code 2, and MXC does not fall back to another backend.",
      }));
      return f;
    },
  },
];
