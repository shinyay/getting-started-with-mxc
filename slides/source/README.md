# Slide sources

English | [日本語](README.ja.md)

The [slide decks](../README.md) are built from this folder. Each slide after the cover shows one figure. The figures, in English and Japanese, are made with the `github-brand-svg-figures` agent skill, and the decks with the `github-brand-html-artifacts` agent skill.

## Files

| Path | Contents |
|---|---|
| `figures/figures.config.json`, `figures/storyboard.json`, `figures/registry.json` | The figure project: its languages and profile, one storyboard entry per figure (its message, archetype, anchor and planned density), and the feature registry, which is empty |
| `figures/src/sa<NN>-<name>.mjs`, `figures/src/sb<NN>-<name>.mjs` | The detailed figures. Each becomes a figure slide that fills the slide |
| `figures/src/simple-intro.mjs`, `figures/src/simple-workshop.mjs` | The simple figures of each deck. Each becomes a picture with its caption, description, points and sources beside it or below it |
| `figures/src/_shared.mjs` | Helpers, the sources that several figures share, and the dates when the facts were checked |
| `figures/out/` | Build output. Ignored by git |
| `decks/intro.mjs`, `decks/workshop.mjs` | The slides of each deck in order, with each slide's sources and speaker notes in both languages |
| `decks/sources.mjs` | The sources that slides can cite, with their titles and URLs in each language |
| `build-decks.mjs` | The script that builds the decks from the figures and the deck definitions |

The figure IDs give the deck and the slide: SA02 to SA18 are slides 2 to 18 of the introduction, and SB02 to SB25 are slides 2 to 25 of the workshop deck. Slide 1 of each deck is the cover, which its deck file defines.

## Rules

- Every number and date on a slide or in a note comes from this guide or from the verification record of a lab. Each slide lists its sources. The notes of the workshop deck point to the sections of the [facilitator guide](../../workshops/facilitator-guide.en.md).
- The English decks stay ASCII. Write dates in words, such as "December 19, 2026", and do not use characters such as en dashes or curly quotes. The build stops on any other character, because a single one makes the English deck embed the Japanese font.
- In the Japanese decks, the build puts a word joiner (U+2060) on both sides of each hyphen between ASCII letters or digits, so that dates and lab IDs do not break across lines.
- A simple figure's picture is drawn at its designed size: 794 × 446 beside the text, or 1216 × 288 across the slide. Its caption, description, points and sources must fit beside or below it. If they do not, shorten them: the browser check fails rather than shrink the picture.

## Building the decks

You need the two agent skills, Node.js 24 or later, and Microsoft Edge. In the commands below, `<SKILLS>` is the folder that holds the skills. The build script looks for them in `~/.copilot/skills` unless you give `--skills`.

1. Edit the figures in `figures/src/` and the notes in `decks/`, in both languages.
2. Build and render the figures, then look at every PNG file in `figures/out/en/` and `figures/out/ja/`:

   ```text
   node <SKILLS>/github-brand-svg-figures/scripts/figures.mjs build --dir slides/source/figures
   node <SKILLS>/github-brand-svg-figures/scripts/figures.mjs render --dir slides/source/figures
   node <SKILLS>/github-brand-svg-figures/scripts/figures.mjs sheet --dir slides/source/figures
   node <SKILLS>/github-brand-svg-figures/scripts/figures.mjs export-text --dir slides/source/figures
   ```

   As with the [figures of the docs](../../assets/figures/source/README.md), `sheet` reports `RHYTHM_PLAN` for some English figures that measure lower than their planned density. That is expected.

3. Build the four decks into a new folder. The script validates each deck and stops if a deck does not pass:

   ```text
   node slides/source/build-decks.mjs --work <new folder> --skills <SKILLS>
   ```

4. Check each deck in the browser, for `intro-en`, `intro-ja`, `workshop-en` and `workshop-ja`, and look at the screenshots in the evidence folder:

   ```text
   node <SKILLS>/github-brand-html-artifacts/scripts/browser-check.mjs --input <new folder>/intro-en/input --output <new folder>/intro-en/out --report <new report file> --evidence <new evidence folder>
   ```

5. Build again into another new folder with `--publish`, which copies each deck to `slides/<deck>/<language>/presentation.html`:

   ```text
   node slides/source/build-decks.mjs --work <another new folder> --skills <SKILLS> --publish
   ```

The detailed figures are embedded as PNG files at 1.5 times their size. `--scale 2` makes them sharper, and the four decks about 9 MB larger in total.

Without the skills, you can still change the notes and the docs, but you cannot rebuild the decks. In your pull request, say which slide needs to change and why.
