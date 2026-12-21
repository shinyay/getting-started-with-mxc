# 図のプロジェクト

`figures.mjs init` で作った、説明図のプロジェクトです。架空の題材で 3 枚の見本（カード、工程、機能の図解）が入っています。
文言、機能、出典を自分の内容に置き換えて使います。

## ファイル

| ファイル | 内容 |
| --- | --- |
| `figures.config.json` | 言語、密度プロファイル（`document` か `slide`）、カテゴリ（色の意味）、発表の印、禁止語、フォントの埋め込み |
| `storyboard.json` | 絵コンテ。図ごとのメッセージ（題になる 1 文）、型、錨、密度 |
| `registry.json` | 機能の一覧。状況（GA、プレビューなど）、出典、確かめた日付 |
| `src/*.mjs` | 図の定義。`_` で始まるファイルは共通の部品で、図の定義ではない |
| `out/` | 生成物（SVG、PNG、`manifest.json`、検査の報告）。ツールが管理するので、手で置かない |

## 手順

`<SKILL>` は github-brand-svg-figures の Skill のフォルダーです。

```text
node <SKILL>/scripts/figures.mjs plan-check --dir .
node <SKILL>/scripts/figures.mjs build --dir .
node <SKILL>/scripts/figures.mjs render --dir .
node <SKILL>/scripts/figures.mjs sheet --dir .
node <SKILL>/scripts/figures.mjs export-text --dir .
node <SKILL>/scripts/figures.mjs review-bundle --dir . --out ../review-1
```

- `render` の後は、PNG を 1 枚ずつ見てください。`sheet` のコンタクトシートでは、セット全体のリズムと色の偏りを見ます。
- 見本の機能と数値は架空です。`registry.json` の出典と日付、`src/_shared.mjs` の出典と日付を、確かめた事実に置き換えてください。
- 書き方の約束、型、検査の意味は、Skill の `SKILL.md` と `references/` にあります。
