# Agent Skills for MXC

English | [日本語](README.ja.md)

Three Agent Skills that help an AI agent, such as GitHub Copilot, work with MXC v1.3.0 and the labs of this guide. A skill is a folder with instructions in `SKILL.md` and the scripts that they use. Copilot loads a skill when a task needs it, and finds the skills of a repository in `.github/skills` ([GitHub Docs](https://docs.github.com/en/copilot/concepts/customizations/agent-skills#finding-and-storing-skills)). The format follows the [Agent Skills specification](https://agentskills.io/specification).

| Skill | What it does | Ask, for example |
|---|---|---|
| [mxc-lab-readiness](mxc-lab-readiness/SKILL.md) | Tells which labs this PC can run, and what the others still need | "Which MXC labs can I run on this PC?" |
| [mxc-error-triage](mxc-error-triage/SKILL.md) | Reads the output of a failed run, tells which part failed, and finds the rows of [10 Troubleshooting](../../docs/en/10-troubleshooting.md) that explain it | "wxc-exec printed this error. Why?" |
| [mxc-policy-check](mxc-policy-check/SKILL.md) | Checks request files before they run, and reviews the policy that Learning Mode suggests | "Will MXC accept this request, and is it least privilege?" |

## Use them

- **With Copilot:** open a clone of this repository in GitHub Copilot CLI, the GitHub Copilot app or agent mode in your editor, and ask. Copilot decides when to use a skill from your prompt and the skill's description; to ask for one by name, put a slash before it, as in `/mxc-lab-readiness`. In Copilot CLI, `/skills list` lists the skills that it found ([GitHub Docs](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-skills#using-agent-skills)).
- **Without an agent:** run the scripts yourself. Each `SKILL.md` shows the command and its options, and each script prints its options with `--help`.

The scripts need Node.js 22 or later and no packages, except the schema check of `mxc-policy-check`, which needs `npm ci` in the clone. They read files and the host, and print a report. They run no MXC workload, need no administrator rights, and change nothing. None of the skills pre-approves a tool with `allowed-tools`, so Copilot asks before it runs a script, unless your permission settings or earlier approvals already allow it ([GitHub Docs](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-skills#enabling-a-skill-to-run-a-script)).

## How they are kept honest

- Each script reads this guide at run time or is tested against it: the troubleshooting page, the lab READMEs and the recorded dry runs. When the guide changes, the tests show where a skill no longer agrees.
- Each `SKILL.md` ends with what was verified, with dates and versions.
- `npm test` runs the tests of the skills with those of the repository's checks.

`SKILL.md` is in English, because it is what the agent reads; `SKILL.ja.md` is its Japanese translation, for people.
