# Figure sources

English | [日本語](README.ja.md)

The figures in this guide's docs and in the facilitator guide are built from this folder. Each figure exists in English and Japanese, as an SVG file for the docs and a PNG file at twice the size for other uses.

## Figures

| ID | Name | Shown in |
|---|---|---|
| F00 | learning-paths | [00 Learning paths](../../../docs/en/00-learning-paths.md) |
| F01 | what-mxc-changes | [01 What is MXC](../../../docs/en/01-what-is-mxc.md) |
| F02 | four-layers | [02 Core concepts](../../../docs/en/02-core-concepts.md) |
| F03 | backend-controls | [03 Choosing a containment type](../../../docs/en/03-choosing-containment.md) |
| F04 | isolation-comparison | [04 Comparison](../../../docs/en/04-comparison.md) |
| F05 | setup-steps | [05 Setup](../../../docs/en/05-setup.md) |
| F06 | copilot-and-mxc | [06 GitHub Copilot and MXC](../../../docs/en/06-github-copilot-and-mxc.md) |
| F07 | staged-rollout | [07 Enterprise governance](../../../docs/en/07-enterprise-governance.md) |
| F08 | defense-in-depth | [08 Security model](../../../docs/en/08-security-model.md) |
| F09 | denials-per-os | [09 Policy cookbook](../../../docs/en/09-policy-cookbook.md) |
| F10 | who-failed | [10 Troubleshooting](../../../docs/en/10-troubleshooting.md) |
| F13 | release-timeline | [13 Releases and migration](../../../docs/en/13-releases-and-migration.md) |
| F14 | roadmap-status | [14 Roadmap and future](../../../docs/en/14-roadmap-and-future.md) |
| A01 | clients-and-engine | [Architecture 01 Overview and layers](../../../docs/en/architecture/01-overview-and-layers.md) |
| A02 | request-checks | [Architecture 02 Contracts and schemas](../../../docs/en/architecture/02-contracts-and-schemas.md) |
| A03 | policy-rules | [Architecture 03 Policy model](../../../docs/en/architecture/03-policy-model.md) |
| A04 | processcontainer-launch | [Architecture 04 ProcessContainer](../../../docs/en/architecture/04-processcontainer.md) |
| A05 | isolationsession-lifecycle | [Architecture 05 IsolationSession](../../../docs/en/architecture/05-isolationsession.md) |
| A06 | wslc-proxy | [Architecture 06 WSLc](../../../docs/en/architecture/06-wslc.md) |
| A07 | bubblewrap-network-modes | [Architecture 07 Linux backends](../../../docs/en/architecture/07-linux-backends.md) |
| A08 | seatbelt-profile-order | [Architecture 08 macOS backend](../../../docs/en/architecture/08-macos-backend.md) |
| A09 | experimental-opt-in | [Architecture 09 Experimental backends](../../../docs/en/architecture/09-experimental-backends.md) |
| A10 | lifecycle-phases | [Architecture 10 Lifecycle and I/O](../../../docs/en/architecture/10-lifecycle-and-io.md) |
| A11 | capture-pipeline | [Architecture 11 Learning Mode internals](../../../docs/en/architecture/11-learning-mode-internals.md) |
| A12 | output-channels | [Architecture 12 Diagnostics and telemetry](../../../docs/en/architecture/12-diagnostics-and-telemetry.md) |
| A13 | first-walk | [Architecture 13 Walking through the source](../../../docs/en/architecture/13-walking-through-the-source.md) |
| R01 | backend-contracts | [Backend matrix](../../../docs/en/reference/backend-matrix.md) |
| R02 | pre-run-checks | [Cheat sheet](../../../docs/en/reference/cheat-sheet.md) |
| W01 | lab-loop | [Facilitator guide](../../../workshops/facilitator-guide.en.md) |

## Files

| Path | Contents |
|---|---|
| `figures.config.json` | Languages, the document profile, the colour categories (Windows and Linux), forbidden words, and font embedding |
| `storyboard.json` | One entry per figure: its message, archetype, anchor (the one element that draws the eye) and planned density |
| `registry.json` | Features with a status badge. Empty, because these figures use none |
| `src/*.mjs` | One file per figure, with the text in both languages and the sources in the footer: `<NN>-<name>.mjs` for the guides, `a<NN>-<name>.mjs` for the architecture docs, `r<NN>-<name>.mjs` for the reference pages and `w<NN>-<name>.mjs` for the facilitator guide. `_shared.mjs` holds helpers and the dates when the facts were checked: `checked` for the guides 00 to 05, `checkedGuides06` for the guides 06 to 10 and the reference pages, `checkedGuides13` for the guides 13 and 14, `checkedArchitecture` for the architecture docs and `checkedWorkshops` for the facilitator guide |
| `out/` | Build output. Ignored by git |
| `../en/`, `../ja/` | The published figures: the SVG and PNG files, `manifest.json` with each figure's title and long description, and `licenses/` |

## Changing a figure

The figures are made with the `github-brand-svg-figures` agent skill. It lays out the text, stops the build when text overflows, embeds the fonts in the SVG files and renders the PNG files. In the commands below, `<SKILL>` is the folder of that skill.

1. Edit the figure's file in `src/` in both languages. Keep every fact consistent with the doc that shows the figure, and keep each source and the status date in the footer. If the facts were checked again, update the matching date in `src/_shared.mjs`.
2. Build and render the figures, then look at every PNG file in `out/en/` and `out/ja/`:

   ```text
   node <SKILL>/scripts/figures.mjs build --dir assets/figures/source
   node <SKILL>/scripts/figures.mjs render --dir assets/figures/source
   node <SKILL>/scripts/figures.mjs sheet --dir assets/figures/source
   node <SKILL>/scripts/figures.mjs export-text --dir assets/figures/source
   ```

   `sheet` also compares each figure's measured density with the planned density in `storyboard.json`, and checks the order of the set: for example, no three dense figures in a row. The planned densities follow the Japanese figures. English text is measured on a larger character scale, so some English figures measure one or two levels lower than planned, and `sheet` reports `RHYTHM_PLAN` for them. That is expected. Do not add a `rhythmNote` for it: the note does not stop `RHYTHM_PLAN`, and it turns off the order checks (R1 to R5) for every run of figures that includes the figure.

3. Publish the figures:

   ```text
   node scripts/publish-figures.mjs
   ```

   The script copies the figures to `assets/figures/en/` and `assets/figures/ja/`, and refreshes the image and long description in every doc that shows them, between `<!-- figure:F01 -->` and `<!-- /figure:F01 -->`.

To show a figure in a doc, put its marker, such as `<!-- figure:F01 -->`, on its own line in both languages, then run step 3. The script looks for markers in `docs/en/` and `docs/ja/`, and in the guides named `workshops/<name>.en.md` and `workshops/<name>.ja.md`, such as the facilitator guide; not in README files. Do not edit the generated block by hand: `npm run check:figures` fails when it differs from the manifest.

Without the skill, you can still change the docs and run the checks, but you cannot rebuild the figures. In your pull request, say which figure needs to change and why.

## Licenses

The SVG files embed subsets of the Mona Sans font and, in the Japanese figures, of Noto Sans JP (both under the SIL Open Font License 1.1), and icons from Octicons (MIT License). The license texts are in `assets/figures/en/licenses/` and `assets/figures/ja/licenses/`.
