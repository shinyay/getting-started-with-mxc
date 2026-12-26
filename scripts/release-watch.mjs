#!/usr/bin/env node
// Compares the versions that this guide uses with the latest ones: the MXC release on GitHub, and the
// MXC SDK, Microsoft Copilot SDK and GitHub Copilot CLI packages on npm, NuGet and crates.io. The
// guide's versions come from MXC_TAG in scripts/lib/upstream.mjs and from the lab project files that
// git tracks. Only stable versions count as the latest; tags newer than MXC_TAG without a release,
// such as release candidates, are listed too.
//
// Usage: node scripts/release-watch.mjs [--summary <file>] [--issue <file>] [--github-output <file>]
//   --summary        append the table to this file (GITHUB_STEP_SUMMARY in a workflow)
//   --issue          write the body of the release-watch issue to this file
//   --github-output  append attention=<count> to this file (GITHUB_OUTPUT in a workflow): the number
//                    of rows with a newer version or tag, or with a pin that is not one version
// GITHUB_TOKEN, when it is set, is sent to the GitHub API. The exit code is 1 when a version could
// not be read, and 0 otherwise, whether or not a newer version is out.

import { appendFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { labProjectFiles, needsAttention, renderReport, watchVersions } from './lib/releases.mjs';
import { MXC_TAG } from './lib/upstream.mjs';

const root = path.resolve(import.meta.dirname, '..');
const { values: options } = parseArgs({
  options: {
    summary: { type: 'string' },
    issue: { type: 'string' },
    'github-output': { type: 'string' },
  },
});

const rows = await watchVersions({
  root,
  files: labProjectFiles(root),
  mxcTag: MXC_TAG,
  options: { token: process.env.GITHUB_TOKEN },
});
const report = renderReport(rows, new Date());
const attention = rows.filter(needsAttention).length;
console.log(report);

if (options.summary) appendFileSync(options.summary, `## Release watch\n\n${report}\n`);
if (options.issue) {
  const { GITHUB_SERVER_URL: server, GITHUB_REPOSITORY: repository, GITHUB_RUN_ID: run } = process.env;
  const repo = server && repository ? `${server}/${repository}` : null;
  const lines = [
    'The release watch found versions that this guide does not use yet.',
    '',
    report,
    '',
    `The release-watch workflow checks every day${repo && run ? ` ([the run that wrote this](${repo}/actions/runs/${run}))` : ''}. ` +
      'It rewrites this text when the versions change, and closes the issue when the guide uses the latest versions again. ' +
      'If you close the issue, it stays closed until the versions change.',
  ];
  if (repo) {
    lines.push('', `Before you change a version, read the release notes, and see [Following new releases](${repo}/blob/main/docs/en/13-releases-and-migration.md#following-new-releases).`);
  }
  writeFileSync(options.issue, `${lines.join('\n')}\n`);
}
if (options['github-output']) appendFileSync(options['github-output'], `attention=${attention}\n`);

const errors = rows.filter((row) => row.status === 'error');
if (errors.length > 0) {
  console.error(`\nCould not read ${errors.length} of ${rows.length} versions.`);
  process.exit(1);
}
console.log(`\n${attention === 0 ? 'This guide uses the latest versions.' : `${attention} of ${rows.length} rows need attention.`}`);
