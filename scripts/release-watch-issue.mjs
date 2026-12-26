#!/usr/bin/env node
// Opens, updates or closes the release-watch issue with the result of scripts/release-watch.mjs. It uses
// only Node's built-in modules, so the workflow job that may write issues runs no npm package.
//
// Usage: node scripts/release-watch-issue.mjs --body <file> --attention <count>
//   --body       the issue body that release-watch.mjs --issue wrote
//   --attention  the count that release-watch.mjs --github-output wrote; 0 closes an open issue
// It reads GITHUB_REPOSITORY and GITHUB_TOKEN (a token that may write issues), and GITHUB_API_URL,
// GITHUB_SERVER_URL and GITHUB_RUN_ID when they are set, as they are in a workflow.

import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { syncWatchIssue } from './lib/releases.mjs';

const { values: options } = parseArgs({ options: { body: { type: 'string' }, attention: { type: 'string' } } });
const { GITHUB_REPOSITORY: repo, GITHUB_TOKEN: token, GITHUB_API_URL: api = 'https://api.github.com', GITHUB_SERVER_URL: server, GITHUB_RUN_ID: run } = process.env;
if (!options.body || !/^\d+$/.test(options.attention ?? '') || !repo || !token) {
  console.error('Usage: GITHUB_REPOSITORY=<owner/repo> GITHUB_TOKEN=<token> node scripts/release-watch-issue.mjs --body <file> --attention <count>');
  process.exit(2);
}

const runLink = server && run ? ` ([run](${server}/${repo}/actions/runs/${run}))` : '';
const result = await syncWatchIssue({
  repo,
  token,
  api,
  attention: Number(options.attention),
  body: readFileSync(options.body, 'utf8'),
  closeComment: `This guide uses the latest versions again, so the release watch closes this issue${runLink}.`,
});
const done = { created: 'Opened issue', updated: 'Updated issue', unchanged: 'The versions are the same as in issue', closed: 'Closed issue' }[result.action];
console.log(done ? `${done} #${result.number}.` : 'There is no issue to open or close.');
