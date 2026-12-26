# Contributing

English | [日本語](CONTRIBUTING.ja.md)

Thank you for helping improve this guide. This page explains the rules that keep the guide accurate in both English and Japanese, and the checks to run before you open a pull request.

## What this guide covers

- MXC **v1.3.0**: what it is, how to set it up, hands-on labs from beginner to expert level, and how it works inside.
- Hands-on labs for Windows and Linux. macOS (Seatbelt) is explained without hands-on labs. The experimental backends are explained in the architecture documents, and some labs let you try them on Windows as experimental features.
- This is a community guide. It is not an official Microsoft or GitHub publication.

## Two languages, one structure

Every document has an English and a Japanese version with the same structure.

| English | Japanese |
|---|---|
| `docs/en/<path>.md` | `docs/ja/<path>.md` |
| `README.md` | `README.ja.md` |
| `<name>.en.md` | `<name>.ja.md` |
| `.github/skills/<name>/SKILL.md` | `.github/skills/<name>/SKILL.ja.md` |

- Put a language switcher at the top of each document.
- Update both versions in the same pull request.
- Translate the prose, headings, table text and link text. Keep code, commands, output, JSON and link targets the same in both versions.
- If a code block has to differ between the versions, for example because it contains Japanese sample text, put `<!-- localized -->` on the line before it.
- Link to the same external page from both versions. For Microsoft Learn and GitHub Docs, this guide links to the English pages, which are the versions we checked.

CI compares each pair: the sequence of heading levels, the number and languages of code blocks and their contents (except Mermaid diagrams and blocks marked `<!-- localized -->`), the number of tables and the number of rows in each, and the link targets.

## Sources and accuracy

- Every statement of fact needs a source. The main sources are listed in [docs/en/reference/sources.md](docs/en/reference/sources.md).
- Pin links into microsoft/mxc to the tag `v1.3.0`, with line anchors where they help, for example `https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L53-L55`. CI rejects links to branches such as `main`, and links to files or lines that do not exist at `v1.3.0`. Links to older release tags are allowed when you describe history, but CI does not check their files.
- To link to lines of a Markdown file, put `?plain=1` before the line anchor, as in the example above. Without it, GitHub shows the rendered page, which has no line numbers, so the anchor does nothing ([GitHub Docs](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-a-permanent-link-to-a-code-snippet#linking-to-markdown)). CI rejects Markdown line anchors without `?plain=1`, in links to microsoft/mxc and in links to files in this repository. Other files, such as `.rs` and `.json`, need no `?plain=1`.
- If the documentation and the behavior you observe differ, write both, and say where each comes from and when you observed the behavior.
- Plans and future work are statements made on a particular date. Give the date, and do not present them as commitments.
- Label anything you could not verify as unverified.
- Use the terms in the [terminology table](docs/en/reference/terminology.md).

## Labs

Each lab lives in `workshops/<ID>-<slug>/` and contains:

- `README.md` and `README.ja.md`: the instructions
- `configs/`: MXC request files
- `node/`, `dotnet/` and `rust/`: the same steps in TypeScript, C# and Rust, for labs that use an SDK
- a verify script

The README has these sections: goal, audience and perspective, prerequisites, steps, expected output, checkpoints (what is allowed and what is denied), clean up, what you learned, next lab, and verification record.

- The verify script checks both sides: allowed operations succeed, and denied operations fail for the expected reason. For example, a read must fail because access is denied, not because the file is missing.
- The verification record lists the date, the OS and its build, the WSL version, the MXC and SDK versions, and how the lab was verified (on a local machine or in CI). It also lists what was not verified.
- To run a lab on GitHub's Ubuntu runners, add a workflow that calls [`lab-linux.yml`](.github/workflows/lab-linux.yml), as [`l200-01-filesystem-policy.yml`](.github/workflows/l200-01-filesystem-policy.yml) does. In `expected-skips`, give the `SKIP` lines that the verify script prints on Linux, exactly as printed. The job fails when a check fails and when the `SKIP` lines differ, so a language whose tools are missing cannot pass by being skipped. Give the workflow a weekly `schedule` at a time that no other workflow uses. [CI](workshops/README.md#ci) lists the labs and their runners.

## Knowledge checks

The knowledge checks are in `workshops/quizzes/en/` and `workshops/quizzes/ja/`: one file per set, with the same name in both languages, and a `README.md` that lists the sets. In each set:

- Each question starts with a level-2 heading, such as `## Q1. What does …?`, and the questions are numbered from 1, in order. End a Japanese question without 「。」: markdownlint rejects a heading that ends with a period.
- Its four options follow as list items, `- **A.** …` to `- **D.** …`, in this order.
- Its answer is in a `<details>` block after the options. The answer starts with the letter in bold, such as `**B.**`, then says why, and links to the step, lab or page that explains it.

`npm run check:docs` checks this format in every set, and that each question has the same answer in English and Japanese. Base each answer on this guide or on a lab's verification record, so that readers can check it.

## MXC request files

`npm run check:configs` validates MXC request JSON against the v1.3.0 schemas copied into [`schemas/mxc/`](schemas/mxc/README.md): the three contracts that MXC v1.3.0 accepts, `0.9.0-alpha`, `1.0.0` and `1.1.0-alpha`. It checks:

- every `.json` file in a `configs/` directory, and every file named `<name>.invalid.json`
- other `.json` files that contain `version` and one of `containment`, `process` or `phase`
- `json` code blocks in Markdown that contain `version` and one of `containment`, `process` or `phase`, and code blocks with a marker that asks for a check

Follow these rules:

- When an executor runs a lifecycle operation (`wxc-exec <file> --operation <phase> --container-id <id>`), leave `phase` and the IDs out of the file. The executor inserts them ([schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L53-L55)) and rejects a request that already has them with `malformed_request` ([config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L5188-L5204)). Name such a file `<name>.<phase>.json`, for example `session.exec.json`. The validator reports `phase`, `sandboxId` and `sessionId` at the top level of such a file, and adds the phase and a placeholder ID before it checks the rest.
- To show such a file in a code block, put `<!-- mxc-config: phase=<phase> -->` on the line before it, for example `<!-- mxc-config: phase=provision -->`. The block is then checked in the same way as a `<name>.<phase>.json` file.
- Name a file that must fail validation `<name>.invalid.json`, or put `<!-- mxc-config: invalid -->` on the line before the code block. It passes the check when it fails for any reason: invalid JSON, an unknown `version` or a schema error. You can combine markers, for example `<!-- mxc-config: invalid phase=exec -->`.
- Put `<!-- mxc-config: skip -->` on the line before a code block that shows only part of a request.

## Writing style

### English

- Write short, direct sentences in the present tense, and address the reader as "you".
- Use sentence case for headings.

### Japanese

- Write the body text in the です・ます style. Headings, table cells and list items can be noun phrases.
- Put a half-width space between Japanese text and alphanumeric characters, as in `MXC の SDK`.
- Write コンテナー, サーバー, ユーザー and フォルダー with a long vowel mark, and ディレクトリ, メモリ and リポジトリ without one.
- Keep loanwords that are established in Japanese, such as サンドボックス, ポリシー and ボトルネック, in katakana, and keep terms usually written in Latin script, such as API and PR, as they are. Do not replace them with native Japanese words.
- Translate for meaning, not word by word.

## Figures

The figures in the docs and in the facilitator guide are built from [assets/figures/source](assets/figures/source/README.md), which explains how to change one. To place a figure, put a marker such as `<!-- figure:F01 -->` on its own line in both languages and run `node scripts/publish-figures.mjs`. Markers work in the docs under `docs/en/` and `docs/ja/`, and in the guides named `workshops/<name>.en.md` and `workshops/<name>.ja.md`. The script writes the image and its long description from the figure's manifest. Do not edit that block by hand; `npm run check:figures` fails when it differs from the manifest.

## Agent Skills

Each skill in [`.github/skills`](.github/skills/README.md) has a `SKILL.md` for the agent, its Japanese translation `SKILL.ja.md`, and its scripts in `scripts/`, with their tests in `scripts/test/`.

- Follow the [Agent Skills specification](https://agentskills.io/specification). Write each field of the front matter on one line, as a plain word such as `MIT`, or as one double-quoted string without inner double quotes or backslashes, so that it reads the same in YAML and in JSON. In the `description`, list requests in Japanese as well as in English.
- Give `SKILL.ja.md` no front matter: only `SKILL.md` is a skill. CI compares the two like any other pair.
- Do not pre-approve tools with `allowed-tools`, so that Copilot asks before it runs a script.
- The scripts only read: they read files and the host and print a report. They start no workload, need no administrator rights, write nothing outside a temporary folder, and print no user name, computer name or profile path.
- When a script repeats what a page of this guide says, test it against that page, so that a change to the page shows where the skill no longer agrees.

`npm test` checks the front matter, that each script that a `SKILL.md` runs exists, and that `SKILL.md` and the script's `--help` name the same options.

## Publishing hygiene

This repository is public. Do not commit:

- personal paths, such as `C:\Users\<name>` or `/home/<name>`. Use placeholders such as `%USERPROFILE%` or `C:\mxc-lab` instead.
- internal package feeds, internal URLs or internal information
- tokens, keys or other credentials
- the `.scratch/` directory, which is for local notes and experiments

`npm run check:docs` looks for these. It also checks that `package-lock.json` resolves every package from registry.npmjs.org with sha512 integrity.

## Running the checks

```bash
npm ci
npm test
npm run check
```

- `npm test` runs the tests of the check scripts and of the [Agent Skills](.github/skills/README.md).
- `npm run check` runs markdownlint, the documentation check, the request validation and the figure check.
- `npm run typecheck:labs` type-checks the TypeScript programs of the labs, which Node.js runs without checking their types. It needs the packages of each lab: `npm run typecheck:labs -- --install` first runs `npm ci --ignore-scripts` where they are missing, and `-- --lab L100-03,L200-01` checks only those labs.
- `node scripts/release-watch.mjs` compares the versions that the guide uses with the latest ones ([13 Releases and migration](docs/en/13-releases-and-migration.md#how-this-guide-watches-for-new-versions)).
- The first time it runs, the documentation check makes a shallow clone of microsoft/mxc at `v1.3.0` in `.cache/` to check links. To use a clone you already have at `v1.3.0`, set `MXC_SRC_DIR` to its path. When you are offline, `node scripts/check-docs.mjs --skip-upstream` skips the checks of links into microsoft/mxc.

The checks need Node.js 24 or later.

## Pull requests

- Keep each pull request to one topic, and update both languages in it.
- Run the checks before you open it.
- In the description, say what you verified and what you could not verify.

## License

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
