#!/usr/bin/env node
// Validates MXC request JSON against the schemas published with microsoft/mxc v1.3.0
// (contracts 0.9.0-alpha, 1.0.0 and 1.1.0-alpha).
//
// Checked:
// - every tracked .json file under a `configs/` directory;
// - other tracked .json files whose top level has `version` and one of `containment`,
//   `process` or `phase` (MXC requests), and every *.invalid.json file;
// - ```json code blocks in Markdown that contain a request (a `version` and one of
//   `containment`, `process` or `phase`), and blocks with a marker that asks for a check.
//
// Markers on the line before a code block: <!-- mxc-config: skip --> ignores the block,
// <!-- mxc-config: invalid --> means it must fail, and <!-- mxc-config: phase=<phase> -->
// checks it as a file for `wxc-exec --operation <phase>` (tokens can be combined).
// Files named *.invalid.json must fail. An example that must fail passes the check when it
// fails for any reason: invalid JSON, an unknown version or a schema error.
//
// Executor lifecycle files omit routing fields: `wxc-exec --operation <phase>
// --container-id <id>` inserts `phase` and the target ID before parsing, and rejects a file
// that already has them (docs/schema.md in microsoft/mxc v1.3.0). Name such files
// `<name>.<phase>.json` (for example `session.provision.json`, `hello.exec.json`). This
// script reports routing fields in them and adds the fields, with a placeholder ID, before
// validating them.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseMarkdown } from './lib/markdown.mjs';
import { loadValidators, looksLikeRequest, parseMarker, PHASES, requestFailures, tryParse, unexpectedOutcome } from './lib/configs.mjs';

const root = path.resolve(import.meta.dirname, '..');
const NOT_REQUESTS = /(?:^|\/)(?:package(?:-lock)?\.json|tsconfig[^/]*\.json|global\.json|launchSettings\.json|appsettings[^/]*\.json|[^/]*\.schema\.json)$/;
const EXECUTOR_PHASE = new RegExp(`\\.(${PHASES.join('|')})(?:\\.invalid)?\\.json$`);
const REQUEST_TEXT = (text) => /"version"\s*:\s*"\d/.test(text) && /"(?:containment|process|phase)"\s*:/.test(text);

const validators = loadValidators(root);
const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
  .split('\0')
  .filter((file) => file !== '' && existsSync(path.join(root, file)));

const problems = [];
let checked = 0;

function check(where, failures, expectInvalid) {
  checked++;
  const problem = unexpectedOutcome(failures, expectInvalid);
  if (problem) problems.push(`${where}: ${problem}`);
}

for (const file of files.filter((f) => f.endsWith('.json') && !f.startsWith('schemas/') && !NOT_REQUESTS.test(f))) {
  const text = readFileSync(path.join(root, file), 'utf8');
  const expectInvalid = file.endsWith('.invalid.json');
  const phase = file.match(EXECUTOR_PHASE)?.[1];
  const inConfigs = file.split('/').includes('configs');
  if (!inConfigs && !phase && !expectInvalid && !looksLikeRequest(tryParse(text))) continue;
  check(file, requestFailures(text, validators, phase), expectInvalid);
}

for (const file of files.filter((f) => f.endsWith('.md'))) {
  for (const fence of parseMarkdown(readFileSync(path.join(root, file), 'utf8')).fences) {
    if (fence.lang !== 'json') continue;
    const where = `${file}:${fence.line}`;
    const marker = parseMarker(fence.marker);
    if (marker?.error) {
      problems.push(`${where}: ${marker.error}`);
      continue;
    }
    if (marker?.skip) continue;
    const expectInvalid = marker?.invalid ?? false;
    const phase = marker?.phase;
    const value = tryParse(fence.content);
    const isRequest = value === undefined ? REQUEST_TEXT(fence.content) : looksLikeRequest(value);
    if (!expectInvalid && !phase && !isRequest) continue;
    const failures = requestFailures(fence.content, validators, phase);
    if (value === undefined && !expectInvalid) failures.push('mark partial examples with <!-- mxc-config: skip -->');
    check(where, failures, expectInvalid);
  }
}

for (const problem of problems) console.error(problem);
console.log(`validate-configs: ${checked} MXC request(s) checked, ${problems.length} problem(s)`);
process.exit(problems.length > 0 ? 1 : 0);
