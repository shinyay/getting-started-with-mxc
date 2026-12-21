#!/usr/bin/env node
// Validates MXC request JSON against the schemas published with microsoft/mxc v1.3.0.
//
// Checked:
// - every tracked .json file under a `configs/` directory;
// - other tracked .json files whose top level has `version` and one of `containment`,
//   `process` or `phase` (MXC requests);
// - ```json code blocks in Markdown that contain a complete request (a `version` and a
//   `containment` or `process`).
// Files named *.invalid.json, and code blocks preceded by <!-- mxc-config: invalid -->,
// must fail validation. Code blocks preceded by <!-- mxc-config: skip --> are ignored.
//
// Executor lifecycle files omit routing fields: `wxc-exec --operation <phase>
// --container-id <id>` inserts `phase` and the target ID before parsing
// (docs/schema.md in microsoft/mxc v1.3.0). Name such files `<name>.<phase>.json`
// (for example `session.provision.json`, `hello.exec.json`) and this script adds the
// same fields, with a placeholder ID, before validating them.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { parseMarkdown } from './lib/markdown.mjs';

const root = path.resolve(import.meta.dirname, '..');
const SCHEMAS = {
  '1.0.0': 'schemas/mxc/1.3.0/mxc-config.schema.1.0.0.json',
  '1.1.0-alpha': 'schemas/mxc/1.3.0/mxc-config.schema.1.1.0-alpha.json',
};
const NOT_REQUESTS = /(?:^|\/)(?:package(?:-lock)?\.json|tsconfig[^/]*\.json|global\.json|launchSettings\.json|appsettings[^/]*\.json|[^/]*\.schema\.json)$/;
const MARKER = /^<!--\s*mxc-config:\s*(invalid|skip)\s*-->$/;
const EXECUTOR_PHASE = /\.(provision-session|provision|start|exec|stop|deprovision-session|deprovision)(?:\.invalid)?\.json$/;
const PLACEHOLDER_ID = 'placeholder-id-from-provision';

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
const validators = Object.fromEntries(
  Object.entries(SCHEMAS).map(([version, file]) => [version, ajv.compile(JSON.parse(readFileSync(path.join(root, file), 'utf8')))]),
);

const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
  .split('\0')
  .filter((file) => file !== '' && existsSync(path.join(root, file)));

const problems = [];
let checked = 0;

for (const file of files.filter((f) => f.endsWith('.json') && !f.startsWith('schemas/') && !NOT_REQUESTS.test(f))) {
  let value;
  try {
    value = JSON.parse(readFileSync(path.join(root, file), 'utf8'));
  } catch (error) {
    if (file.split('/').includes('configs')) problems.push(`${file}: not valid JSON (${error.message})`);
    continue;
  }
  const inConfigs = file.split('/').includes('configs');
  const phase = file.match(EXECUTOR_PHASE)?.[1];
  if (!inConfigs && !phase && !looksLikeRequest(value)) continue;
  validate(file, phase ? withRouting(value, phase) : value, file.endsWith('.invalid.json'));
}

function withRouting(value, phase) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value;
  const routed = { ...value, phase };
  if (phase === 'deprovision-session') routed.sessionId = PLACEHOLDER_ID;
  else if (phase !== 'provision' && phase !== 'provision-session') routed.sandboxId = PLACEHOLDER_ID;
  return routed;
}

for (const file of files.filter((f) => f.endsWith('.md'))) {
  for (const fence of parseMarkdown(readFileSync(path.join(root, file), 'utf8')).fences) {
    if (fence.lang !== 'json') continue;
    const marker = fence.marker.match(MARKER)?.[1];
    if (marker === 'skip') continue;
    const where = `${file}:${fence.line}`;
    let value;
    try {
      value = JSON.parse(fence.content);
    } catch {
      if (/"version"\s*:\s*"\d/.test(fence.content) && /"(?:containment|process)"\s*:/.test(fence.content)) {
        problems.push(`${where}: looks like an MXC request but is not valid JSON (mark partial examples with <!-- mxc-config: skip -->)`);
      }
      continue;
    }
    if (looksLikeRequest(value) && ('containment' in value || 'process' in value)) validate(where, value, marker === 'invalid');
  }
}

function looksLikeRequest(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && typeof value.version === 'string'
    && ('containment' in value || 'process' in value || 'phase' in value);
}

function validate(where, value, expectInvalid) {
  checked++;
  const validator = validators[value?.version];
  if (!validator) {
    problems.push(`${where}: version "${value?.version}" is not one of ${Object.keys(SCHEMAS).join(', ')}`);
    return;
  }
  const valid = validator(value);
  if (expectInvalid && valid) problems.push(`${where}: expected to fail schema ${value.version}, but it is valid`);
  if (!expectInvalid && !valid) {
    const details = validator.errors.slice(0, 5).map((e) => `${e.instancePath || '/'} ${e.message}`).join('; ');
    problems.push(`${where}: does not match schema ${value.version}: ${details}`);
  }
}

for (const problem of problems) console.error(problem);
console.log(`validate-configs: ${checked} MXC request(s) checked, ${problems.length} problem(s)`);
process.exit(problems.length > 0 ? 1 : 0);
