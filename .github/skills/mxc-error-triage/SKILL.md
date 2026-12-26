---
name: mxc-error-triage
description: "Explains why an MXC run failed. Reads what wxc-exec, lxc-exec or an MXC SDK printed, and the exit code; finds MXC's error envelope, a single line of JSON; says whether MXC refused the request, the backend was unavailable or failed, the UI policy stopped the program, the contained command failed, or the run hung; and lists the rows of this guide's troubleshooting page that match the messages, with their causes and fixes. Use it when a contained command, a lab of this guide or a request to MXC v1.3.0 fails, hangs or is denied, or when someone pastes MXC output with an error code such as malformed_request, policy_validation or backend_error, or an exit code such as -1 or 255. Triggers: 'MXC error', 'wxc-exec failed', 'lxc-exec failed', 'why was this denied', 'the sandbox refused my request', 「MXC のエラーを調べて」「wxc-exec が失敗した」「なぜ拒否されたのか」「終了コードの意味は」."
license: MIT
compatibility: "Runs in a clone of this repository: it reads docs/en/10-troubleshooting.md or docs/ja/10-troubleshooting.md at run time. Needs Node.js 22 or later, and no packages."
---

# MXC error triage

English | [日本語](SKILL.ja.md)

Reads the output of a failed MXC run, tells which part failed, and lists the rows of [10 Troubleshooting](../../../docs/en/10-troubleshooting.md) whose messages appear in the output. The script reads the page at run time, so its answers follow the page. It reads files and prints a report; it runs nothing.

## When to use it

- A command run through `wxc-exec`, `lxc-exec` or an MXC SDK failed, hung or was denied.
- Someone pasted MXC output: a line that starts with `{"error":`, an error code such as `policy_validation`, an HRESULT, or an exit code.
- A lab's verify script failed in a way that the lab's own "When a step fails" table does not cover.

## Steps

1. Get the output and the exit code. MXC writes its envelope to stderr, except for lifecycle operations (`--operation`), which write it to stdout, apart from `exec`. So keep stderr, and for a lifecycle operation also stdout ([Architecture 12](../../../docs/en/architecture/12-diagnostics-and-telemetry.md#where-the-envelope-goes)).
2. From the root of the clone, give the output as files or on standard input:

   ```sh
   node .github/skills/mxc-error-triage/scripts/triage.mjs --output stderr.txt --exit-code -1
   ```

   | Option | Use |
   |---|---|
   | `--output <file>` | A file with the output; repeat it for stdout and stderr. Without it, the script reads standard input |
   | `--exit-code <n>` | The executor's exit code, in decimal or as `0x` hexadecimal. -1 also appears as 255 in Linux shells and as 4294967295 in Node.js on Windows |
   | `--os windows\|linux\|macos` | The system that the run was on (default: this one). Rows marked for another system are left out |
   | `--lang ja` | The report in Japanese, from the Japanese page |
   | `--doc <page>` | Read another copy of the troubleshooting page, such as a draft that you are editing. The report still links to the page in the clone |
   | `--json` | JSON instead of Markdown |

   The script reads UTF-8, and UTF-16 with a byte order mark, which Windows PowerShell 5.1 writes for `2>` and `>`. It also undoes what Windows PowerShell 5.1 does to the envelope: it removes the program's name before it, and joins the lines that PowerShell broke at the width of the console.

3. Read the report:
   - **Envelope**: the last line that starts with `{"error":` and parses, and its code.
   - **What failed**: MXC refused the request, the backend could not provide the sandbox or failed, the UI policy stopped the program, the command failed, or the run hung; with the section to read next.
   - **The error code**: what it means and what to do, from the page's table of codes.
   - **Rows that match**: each row whose message is in the output, with its cause and fix. "One word differs" marks an approximate match of a long message.
4. Answer with the cause and the fix of the best row, and link it. When no row matches, say so, and read the lines before the envelope with the user; do not invent a cause.

## What it cannot tell

- The contained command shares stderr with MXC, so it can print a line that looks like an envelope. When the exit code does not fit the envelope, the report says so. A program that must tell the two apart reliably uses an SDK, which returns MXC's errors as typed values.
- Rows marked *(from the source)* were read in MXC's source code, not seen in a run; the report says so.
- It reads only the output that it is given. It does not run MXC, read logs or check the host; for the host, use the skill [mxc-lab-readiness](../mxc-lab-readiness/SKILL.md).

## What was verified

- 16 tests with `node --test`, on Windows 11 and on Ubuntu 24.04 in WSL 2: the table of who failed, the 12 error codes and the same rows are on the page in both languages; every pattern matches the message that it comes from; the outputs that the page quotes lead to the rows that explain them; exit codes decide who failed when the envelope does not fit; every link that a report can print points at a file and a heading that exist; output that Windows PowerShell 5.1.26100 saved with `2>` on 2026-12-26 gives the same envelope and rows as the original, both for a message that PowerShell broke between words and for one that it broke inside a quoted path; and crafted output, with thousands of envelopes that never close, is read in less than 20 seconds (the test took 0.4 seconds on the PC used for this guide).
- The outputs that the page quotes were run again on 2026-12-26 with `wxc-exec` (ProcessContainer) and `lxc-exec` (Bubblewrap) of MXC v1.3.0.
