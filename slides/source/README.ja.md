# スライドのソース

[English](README.md) | 日本語

[スライドのデッキ](../README.ja.md)は、このフォルダーからビルドします。表紙の後のスライドには、それぞれ 1 つの図を載せます。英語と日本語の図は `github-brand-svg-figures` の Agent Skill で作り、デッキは `github-brand-html-artifacts` の Agent Skill で作ります。

## ファイル

| パス | 内容 |
|---|---|
| `figures/figures.config.json`、`figures/storyboard.json`、`figures/registry.json` | 図のプロジェクト。言語とプロファイル、図ごとの絵コンテ（メッセージ、型、錨、予定する密度）、機能のレジストリ（空） |
| `figures/src/sa<NN>-<name>.mjs`、`figures/src/sb<NN>-<name>.mjs` | 詳しい図。それぞれが、スライドいっぱいに図を置く図のスライドになります |
| `figures/src/simple-intro.mjs`、`figures/src/simple-workshop.mjs` | 各デッキのシンプルな図。それぞれが絵になり、その横か下にキャプション、説明、要点、出典が並びます |
| `figures/src/_shared.mjs` | 補助の関数、複数の図に共通の出典、事実を確認した日付 |
| `figures/out/` | ビルドの出力。git の対象外です |
| `decks/intro.mjs`、`decks/workshop.mjs` | 各デッキのスライドの順序と、スライドごとの出典とスピーカーノート（2 言語） |
| `decks/sources.mjs` | スライドが引用できる出典と、言語ごとのタイトルと URL |
| `build-decks.mjs` | 図とデッキの定義からデッキをビルドするスクリプト |

図の ID は、デッキとスライドを表します。SA02〜SA18 は入門のデッキの 2〜18 枚目、SB02〜SB25 はワークショップのデッキの 2〜25 枚目です。各デッキの 1 枚目は表紙で、デッキのファイルで定義します。

## 決まり

- スライドとノートの数値と日付は、すべてこのガイドかラボの検証記録から取ります。各スライドには出典を示します。ワークショップのデッキのノートでは、[講師用ガイド](../../workshops/facilitator-guide.ja.md)の該当する節を示します。
- 英語のデッキは ASCII の文字だけで書きます。日付は「December 19, 2026」のように英語の語で書き、エンダッシュや曲がった引用符などの文字は使いません。ほかの文字が 1 つでもあると英語のデッキに日本語のフォントが埋め込まれるため、ビルドはそこで止まります。
- 日本語のデッキでは、ASCII の文字か数字に挟まれたハイフンの両側に、ビルドがワードジョイナー（U+2060）を入れます。これで、日付やラボの ID が行の途中で折り返されません。
- シンプルな図の絵は、設計した大きさで描かれます。文の横に置く絵は 794 × 446、スライドの幅いっぱいに置く絵は 1216 × 288 です。キャプション、説明、要点、出典は、絵の横か下に収める必要があります。収まらないときは文を短くしてください。ブラウザーでの確認は、絵を縮めずに失敗として報告します。

## デッキをビルドする

2 つの Agent Skill、Node.js 24 以降、Microsoft Edge が必要です。次のコマンドの `<SKILLS>` は、Skill を置いたフォルダーです。ビルドのスクリプトは、`--skills` を指定しなければ `~/.copilot/skills` で Skill を探します。

1. `figures/src/` の図と `decks/` のノートを、2 つの言語で編集します。
2. 図をビルドして描画し、`figures/out/en/` と `figures/out/ja/` の PNG ファイルをすべて目で確かめます。

   ```text
   node <SKILLS>/github-brand-svg-figures/scripts/figures.mjs build --dir slides/source/figures
   node <SKILLS>/github-brand-svg-figures/scripts/figures.mjs render --dir slides/source/figures
   node <SKILLS>/github-brand-svg-figures/scripts/figures.mjs sheet --dir slides/source/figures
   node <SKILLS>/github-brand-svg-figures/scripts/figures.mjs export-text --dir slides/source/figures
   ```

   [文書の図](../../assets/figures/source/README.ja.md)と同じく、`sheet` は、予定より低い密度と測られた一部の英語の図について `RHYTHM_PLAN` を報告します。これは想定どおりです。

3. 4 つのデッキを新しいフォルダーにビルドします。スクリプトは各デッキを検証し、通らないデッキがあれば止まります。

   ```text
   node slides/source/build-decks.mjs --work <new folder> --skills <SKILLS>
   ```

4. `intro-en`、`intro-ja`、`workshop-en`、`workshop-ja` のそれぞれをブラウザーで確かめ、証跡のフォルダーのスクリーンショットを目で見ます。

   ```text
   node <SKILLS>/github-brand-html-artifacts/scripts/browser-check.mjs --input <new folder>/intro-en/input --output <new folder>/intro-en/out --report <new report file> --evidence <new evidence folder>
   ```

5. 別の新しいフォルダーに `--publish` を付けてビルドし直します。各デッキが `slides/<deck>/<language>/presentation.html` にコピーされます。

   ```text
   node slides/source/build-decks.mjs --work <another new folder> --skills <SKILLS> --publish
   ```

詳しい図は、元の 1.5 倍の大きさの PNG ファイルとして埋め込みます。`--scale 2` にすると図は鮮明になりますが、4 つのデッキが合わせて約 9 MB 大きくなります。

Skill がなくても、ノートや文書は変更できますが、デッキはビルドし直せません。プルリクエストでは、どのスライドをなぜ変える必要があるのかを書いてください。
