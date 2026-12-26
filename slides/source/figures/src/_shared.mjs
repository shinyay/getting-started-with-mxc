// Helpers shared by the slide figures. Files whose names start with "_" are helpers, not definitions.
// The English text of every figure stays ASCII: an English deck that carries one non-ASCII character in its text,
// including a figure's transcript and alternative text, embeds the Japanese font as well (about 12.8 MB).

// The dates on which the facts behind the figures were checked, the same as in assets/figures/source/src/_shared.mjs.
export const checked = "2026-12-21";
export const checkedArchitecture = "2026-12-22";
export const checkedGuides06 = "2026-12-26";
export const checkedWorkshops = "2026-12-27";

// A footer: the sources, each given in both languages, and the date on which the facts were checked.
export const footer = (asOf, t, ...sources) => ({ sources: sources.map(source => t(source)), asOf });

// Sources used by several figures.
export const guide = {
  doc00: { ja: "本ガイドの docs/ja/00-learning-paths.md", en: "This guide's docs/en/00-learning-paths.md" },
  doc01: { ja: "本ガイドの docs/ja/01-what-is-mxc.md", en: "This guide's docs/en/01-what-is-mxc.md" },
  doc02: { ja: "本ガイドの docs/ja/02-core-concepts.md", en: "This guide's docs/en/02-core-concepts.md" },
  doc03: { ja: "本ガイドの docs/ja/03-choosing-containment.md", en: "This guide's docs/en/03-choosing-containment.md" },
  doc06: { ja: "本ガイドの docs/ja/06-github-copilot-and-mxc.md", en: "This guide's docs/en/06-github-copilot-and-mxc.md" },
  workshops: { ja: "本ガイドの workshops/README.ja.md", en: "This guide's workshops/README.md" },
  facilitator: { ja: "本ガイドの workshops/facilitator-guide.ja.md", en: "This guide's workshops/facilitator-guide.en.md" },
  lab: (id, slug) => ({ ja: `本ガイドの workshops/${id}-${slug}/README.ja.md`, en: `This guide's workshops/${id}-${slug}/README.md` }),
  upstream: files => ({ ja: `microsoft/mxc v1.3.0 の ${files}`, en: `microsoft/mxc v1.3.0 ${files}` }),
};
