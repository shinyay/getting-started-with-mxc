---
name: mxc-policy-check
description: "Checks MXC request files (containment policies, JSON for wxc-exec, lxc-exec or an MXC SDK, MXC v1.3.0) before they run: the JSON schema of their contract version, the refusals that MXC makes, and the places where a request does less than it seems, such as a proxy that is not enforced, an environment variable that does not arrive, or a grant broader than the work needs. Also reviews the Adjusted_<name>.json that wxc-exec --audit suggests in Learning Mode, before anyone uses it. Reads files only; runs nothing. Use it when someone writes or edits an MXC policy, asks whether a request will be accepted or is least privilege, or got a suggestion from Learning Mode. Triggers: 'check this MXC policy', 'is this request valid', 'review the policy that --audit suggested', 'least privilege', 「MXC のポリシーを確認して」「このリクエストは通るか」「--audit の提案を確認して」「最小権限になっているか」."
license: MIT
compatibility: "Runs in a clone of this repository. Needs Node.js 22 or later. The schema check also needs npm ci in the clone; without it, the other checks still run and the report says that the schema was not checked."
---

# MXC policy check

English | [日本語](SKILL.ja.md)

Checks MXC requests before they run, and reviews what Learning Mode suggests. The scripts read files and print a report; they run nothing, and change nothing.

## When to use it

- Someone wrote or changed a request for `wxc-exec`, `lxc-exec` or an SDK, and wants to know whether MXC will accept it and whether it does what they mean.
- Someone asks whether a policy is least privilege, or why a rule seems to have no effect.
- `wxc-exec --audit` wrote an `Adjusted_<name>.json`, and someone wants to use it.

## Check requests

From the root of the clone:

```sh
node .github/skills/mxc-policy-check/scripts/check.mjs workshops/L100-01-run-with-wxc-exec/configs/relative-path.json
```

This example from L100-01 gets one error: a relative path, which ProcessContainer refuses.

| Option | Use |
|---|---|
| `<file>...` | One or more request files. A file named `<name>.<phase>.json` is a request for `wxc-exec --operation <phase>` |
| `--phase <phase>` | The lifecycle phase, when the file name does not tell it |
| `--os windows\|linux\|macos` | The system that the request is for, when the request does not tell it |
| `--backend <name>` | The backend, when `containment` does not tell it |
| `--no-path-check` | Do not check whether the paths exist. Without this option, the script checks them only when the request is for this system |
| `--lang ja`, `--json` | The report in Japanese, or as JSON |

The exit code is 0 when no file has an error, 1 when one has, and 2 when a file cannot be read or an argument is wrong.

## Review a suggestion of Learning Mode

```sh
node .github/skills/mxc-policy-check/scripts/audit-diff.mjs report-tool.json Adjusted_report-tool.json
```

`--audit` only appends what the workload touched to `filesystem.readonlyPaths` and `filesystem.readwritePaths`. The review lists what was added, and what was removed or changed by hand. It runs the rules of `check.mjs` on the added entries, which flag broad folders such as `C:\Users`, and warns about an added folder that contains one that the request already granted, because it also grants everything else under it. The exit code is 0 when there are only notes, 1 when something needs a change, and 2 for a wrong argument. Read [L300-01, step 5](../../../workshops/L300-01-learning-mode/README.md#5-let-wxc-exec-suggest-a-policy) for how the suggestion is made.

## Read the findings

- Each finding has a severity: **error** (MXC refuses the request, or the request cannot do what it says), **warning** (it runs, but does less or more than it seems), or **note**.
- Each finding says how it is known: `dry-run` and `run` were seen on this guide's PCs; `docs` and `source` were read in MXC v1.3.0, not run. Say which when you explain a finding.
- Each finding links to the page of this guide that explains it, and to the line of MXC's documentation or source that it comes from.
- Fix errors before running the request. For warnings, explain the trade-off and let the user decide. Then let MXC itself check the request: `wxc-exec --dry-run` or `lxc-exec --dry-run` validates it without running it ([L200-05](../../../workshops/L200-05-pre-run-checks/README.md)).
- The report replaces the home folder with `<user>`. Keep it that way when you quote it.

A clean report does not prove that a policy is safe. It means that the guide knows no refusal or gap for it; test the policy as [L300-05](../../../workshops/L300-05-policy-tests/README.md) does, with what must work and what must fail.

## What was verified

- 32 tests with `node --test`, on Windows 11 and on Ubuntu 24.04 in WSL 2. They compare the rules with 96 dry runs of MXC v1.3.0 recorded on 2026-12-26: 63 with `wxc-exec.exe` (31 refused) and 33 with `lxc-exec` (17 refused), both from the npm package `@microsoft/mxc-sdk` 1.3.0. Every config of the labs gets the refusals that its lab saw, and no others; the recipes of [09 Policy cookbook](../../../docs/en/09-policy-cookbook.md) have no errors; and every rule is exercised.
- 70 rules: 21 seen in dry runs, 17 in real runs, 30 from MXC's documentation and 2 from its source. `audit-diff.mjs` adds 4 of its own.
- 3 mutations, such as an IsolationSession rule that accepts an unset network field, or a review that reports a value added twice as two additions, each made a test fail; the files were restored and their SHA-256 compared.
