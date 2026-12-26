// The sources that the slides cite. Each deck has one language, so a source gets the title and the URL of that
// language: this guide's pages on GitHub, and microsoft/mxc at the tag v1.3.0.
const guideBase = "https://github.com/shinyay/getting-started-with-mxc/blob/main/";
const mxcBase = "https://github.com/microsoft/mxc/";

const guide = (paths, en, ja) => ({
  url: { en: guideBase + paths.en, ja: guideBase + paths.ja },
  title: { en: `This guide: ${en}`, ja: `本ガイド：${ja}` },
  // The fragments of the simple figures name their sources by path ("This guide's docs/en/01-what-is-mxc.md").
  paths,
});
const doc = (file, en, ja) => guide({ en: `docs/en/${file}`, ja: `docs/ja/${file}` }, en, ja);
const lab = (folder, en, ja) => guide({ en: `workshops/${folder}/README.md`, ja: `workshops/${folder}/README.ja.md` }, en, ja);
const upstream = (path, en, ja) => ({ url: { en: mxcBase + path, ja: mxcBase + path }, title: { en, ja } });

export const sources = {
  "doc-00": doc("00-learning-paths.md", "00 Learning paths", "00 学習パス"),
  "doc-01": doc("01-what-is-mxc.md", "01 What is MXC?", "01 MXC とは"),
  "doc-02": doc("02-core-concepts.md", "02 Core concepts", "02 基本概念"),
  "doc-03": doc("03-choosing-containment.md", "03 Choosing a containment type", "03 封じ込め方式の選び方"),
  "doc-06": doc("06-github-copilot-and-mxc.md", "06 GitHub Copilot and MXC", "06 GitHub Copilot と MXC"),
  "doc-10": doc("10-troubleshooting.md", "10 Troubleshooting", "10 トラブルシューティング"),
  "arch-09": doc("architecture/09-experimental-backends.md", "Architecture 09 Experimental backends", "アーキテクチャ 09 実験的なバックエンド"),
  "arch-10": doc("architecture/10-lifecycle-and-io.md", "Architecture 10 Lifecycle and I/O", "アーキテクチャ 10 ライフサイクルと入出力"),
  "backend-matrix": doc("reference/backend-matrix.md", "Backend matrix", "バックエンドの対応表"),
  workshops: guide({ en: "workshops/README.md", ja: "workshops/README.ja.md" }, "Hands-on labs", "ハンズオンラボ"),
  "facilitator-guide": guide({ en: "workshops/facilitator-guide.en.md", ja: "workshops/facilitator-guide.ja.md" }, "Facilitator guide", "講師用ガイド"),
  "l200-01": lab("L200-01-filesystem-policy", "L200-01 Filesystem policy", "L200-01 ファイルシステムのポリシー"),
  "l200-02": lab("L200-02-network-policy", "L200-02 Network policy", "L200-02 ネットワークのポリシー"),
  "l200-03": lab("L200-03-ui-policy", "L200-03 UI policy", "L200-03 UI のポリシー"),
  "l200-04": lab("L200-04-ways-to-run", "L200-04 Ways to run a workload", "L200-04 ワークロードの実行方法"),
  "l200-05": lab("L200-05-pre-run-checks", "L200-05 Checks before you run", "L200-05 実行する前の確認"),
  "l300-01": lab("L300-01-learning-mode", "L300-01 Least privilege with Learning Mode", "L300-01 Learning Mode で最小権限のポリシーを作る"),
  "l300-05": lab("L300-05-policy-tests", "L300-05 One policy on every OS: negative tests and a CI matrix",
    "L300-05 同じポリシーをすべての OS で：ネガティブテストと CI のマトリクス"),
  "l400-01": lab("L400-01-agent-tool-sandbox", "L400-01 Contain the tool calls of an AI agent built with the Microsoft Copilot SDK",
    "L400-01 Microsoft Copilot SDK で作った AI エージェントのツール呼び出しを封じ込める"),
  "l400-03": lab("L400-03-credential-proxy", "L400-03 Protect credentials with a proxy that swaps placeholders for real secrets",
    "L400-03 プレースホルダーを本物のシークレットに差し替えるプロキシで、資格情報を守る"),
  "mxc-schema": upstream("blob/v1.3.0/docs/schema.md", "microsoft/mxc v1.3.0: docs/schema.md", "microsoft/mxc v1.3.0：docs/schema.md"),
  "mxc-policy-1-0-0": upstream("blob/v1.3.0/docs/containment-policy/1.0.0/policy.md",
    "microsoft/mxc v1.3.0: the 1.0.0 containment policy", "microsoft/mxc v1.3.0：1.0.0 の封じ込めのポリシー"),
  "mxc-container-lifecycle": upstream("blob/v1.3.0/docs/container-lifecycle.md",
    "microsoft/mxc v1.3.0: docs/container-lifecycle.md", "microsoft/mxc v1.3.0：docs/container-lifecycle.md"),
  "mxc-release": upstream("releases/tag/v1.3.0", "microsoft/mxc: release v1.3.0", "microsoft/mxc：v1.3.0 のリリース"),
};

// The deck's source entry for one language.
export function sourceEntry(id, lang) {
  const source = sources[id];
  if (!source) throw new Error(`Unknown source ${id}.`);
  return { id, title: { [lang]: source.title[lang] }, url: source.url[lang], visibility: "public", verification: "confirmed" };
}

// The source id for a name in a simple figure's fragment: "This guide's <path>", "本ガイドの <path>", or the upstream
// names that the figures use.
export function sourceIdForName(name) {
  const guidePath = name.match(/^(?:This guide's |本ガイドの )(\S+)$/u)?.[1];
  if (guidePath) {
    const found = Object.entries(sources).find(([, source]) => source.paths && Object.values(source.paths).includes(guidePath));
    if (found) return found[0];
  }
  throw new Error(`No source id for the fragment's source "${name}". Add it to slides/source/decks/sources.mjs.`);
}
