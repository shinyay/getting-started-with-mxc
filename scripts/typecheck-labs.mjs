#!/usr/bin/env node
// Type-checks the TypeScript programs of the labs (workshops/<lab>/node/*.ts) with the TypeScript
// compiler in this repository's devDependencies. The labs run their .ts files directly with
// Node.js 24's type stripping, which removes the types without checking them, so nothing else
// checks them.
//
// Each lab's node folder is checked on its own, against the packages in its node_modules. Besides
// --strict, two options check what type stripping requires: --erasableSyntaxOnly rejects syntax
// that Node.js cannot strip, such as enum, and --verbatimModuleSyntax requires `import type` for
// imports that are only types.
//
// Usage: node scripts/typecheck-labs.mjs [--install] [--lab <ID>,...]
//   --install  run `npm ci --ignore-scripts` in a lab's node folder whose packages are missing.
//              The scripts of the packages are not needed to check types.
//   --lab      check only these labs, given by ID, for example L100-03,L200-01

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const root = path.resolve(import.meta.dirname, '..');
const { values: options } = parseArgs({
  options: {
    install: { type: 'boolean', default: false },
    lab: { type: 'string' },
  },
});

const tsc = path.join(root, 'node_modules', 'typescript', 'bin', 'tsc');
const typeRoots = path.join(root, 'node_modules', '@types');
if (!existsSync(tsc) || !existsSync(path.join(typeRoots, 'node'))) {
  console.error('TypeScript or @types/node is missing: run npm ci in the repository root first.');
  process.exit(1);
}

const wanted = options.lab ? options.lab.split(',').map((id) => id.trim()).filter(Boolean) : null;
const labs = readdirSync(path.join(root, 'workshops'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && /^L\d{3}-\d{2}-/.test(entry.name))
  .map((entry) => entry.name)
  .filter((name) => !wanted || wanted.some((id) => name.startsWith(`${id}-`)))
  .sort();
if (wanted) {
  const unknown = wanted.filter((id) => !labs.some((name) => name.startsWith(`${id}-`)));
  if (unknown.length > 0) {
    console.error(`Unknown lab: ${unknown.join(', ')}`);
    process.exit(1);
  }
}

const flags = [
  '--noEmit', '--strict', '--erasableSyntaxOnly', '--verbatimModuleSyntax',
  '--target', 'es2022', '--module', 'nodenext', '--moduleResolution', 'nodenext',
  '--skipLibCheck', '--typeRoots', typeRoots, '--types', 'node',
];

const results = [];
for (const lab of labs) {
  const folder = path.join(root, 'workshops', lab, 'node');
  const files = existsSync(folder) ? readdirSync(folder).filter((file) => file.endsWith('.ts')).sort() : [];
  if (files.length === 0) continue;
  const where = `${lab}/node`;
  if (!existsSync(path.join(folder, 'node_modules'))) {
    if (!options.install) {
      results.push({ status: 'FAIL', where, detail: `its packages are missing: run npm ci --ignore-scripts there, or pass --install` });
      continue;
    }
    // npm is a .cmd file on Windows, which only a shell can start.
    const npm = 'npm ci --ignore-scripts --no-audit --no-fund';
    const installed = process.platform === 'win32'
      ? spawnSync('cmd.exe', ['/d', '/s', '/c', npm], { cwd: folder, encoding: 'utf8' })
      : spawnSync('npm', npm.split(' ').slice(1), { cwd: folder, encoding: 'utf8' });
    if (installed.status !== 0) {
      results.push({ status: 'FAIL', where, detail: `npm ci failed:\n${(installed.stderr || installed.stdout || String(installed.error)).trim()}` });
      continue;
    }
  }
  const checked = spawnSync(process.execPath, [tsc, ...flags, ...files], { cwd: folder, encoding: 'utf8' });
  const output = `${checked.stdout ?? ''}${checked.stderr ?? ''}`.trim();
  results.push(checked.status === 0
    ? { status: 'PASS', where, detail: files.join(', ') }
    : { status: 'FAIL', where, detail: output || String(checked.error) });
}

if (results.length === 0) {
  console.error('No lab with TypeScript programs was found.');
  process.exit(1);
}
for (const { status, where, detail } of results) {
  console.log(`${status}  ${where} — ${detail}`);
}
const failed = results.filter((result) => result.status === 'FAIL').length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
