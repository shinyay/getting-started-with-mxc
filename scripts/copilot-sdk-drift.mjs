#!/usr/bin/env node
// Points lab L400-01 at the latest stable Microsoft Copilot SDK on npm, NuGet and crates.io, so that the
// copilot-sdk-drift workflow can run the lab's checks with it. The lab pins one version in each
// language. This script prints those pins and the latest stable versions, and with --apply it changes
// the lab's project files to the latest versions. Run --apply only in a checkout that you throw away,
// such as a runner's: nothing here is meant to be committed.
//
// Usage: node scripts/copilot-sdk-drift.mjs [--apply] [--version <version>] [--summary <file>]
//   --apply    change the lab's files: npm install --save-exact in node/ (package.json and
//              package-lock.json), the PackageReference in dotnet/AgentHost.csproj, and the dependency
//              in rust/Cargo.toml, with cargo update --precise for rust/Cargo.lock
//   --version  use this version in every language instead of the latest stable ones, to try the change
//   --summary  append the table to this file (GITHUB_STEP_SUMMARY in a workflow)

import { spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { cratePin, isStable, latestOf, npmPin, nugetPin, parseVersion } from './lib/releases.mjs';

const root = path.resolve(import.meta.dirname, '..');
const lab = path.join(root, 'workshops', 'L400-01-agent-tool-sandbox');
const { values: options } = parseArgs({
  options: {
    apply: { type: 'boolean', default: false },
    version: { type: 'string' },
    summary: { type: 'string' },
  },
});
if (options.version !== undefined) options.version = options.version.trim().replace(/^v/, '');
if (options.version !== undefined && !parseVersion(options.version)) {
  console.error(`--version ${options.version} is not a version`);
  process.exit(1);
}

const windows = process.platform === 'win32';
function run(file, args, cwd) {
  // npm is a .cmd file on Windows, which only a shell can start.
  const result = windows && file === 'npm'
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', ['npm', ...args].join(' ')], { cwd, stdio: 'inherit' })
    : spawnSync(file, args, { cwd, stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`${file} ${args.join(' ')} failed with ${result.status ?? result.error}`);
}

// Replaces exactly one match in a file, and fails if there is not exactly one.
function replaceOnce(file, pattern, replacement) {
  const text = readFileSync(file, 'utf8');
  const matches = text.match(new RegExp(pattern.source, `${pattern.flags.replace('g', '')}g`)) ?? [];
  if (matches.length !== 1) throw new Error(`${path.relative(root, file)}: expected one match of ${pattern}, found ${matches.length}`);
  writeFileSync(file, text.replace(pattern, replacement));
}

const packages = [
  {
    language: 'TypeScript', registry: 'npm', kind: 'npm', name: '@microsoft/copilot-sdk', file: 'node/package.json',
    read: (text) => npmPin(text, '@microsoft/copilot-sdk'),
    apply: (version) => run('npm', ['install', '--save-exact', '--no-audit', '--no-fund', `@microsoft/copilot-sdk@${version}`], path.join(lab, 'node')),
  },
  {
    language: 'C#', registry: 'NuGet', kind: 'nuget', name: 'Microsoft.Copilot.SDK', file: 'dotnet/AgentHost.csproj',
    read: (text) => nugetPin(text, 'Microsoft.Copilot.SDK'),
    apply: (version) => replaceOnce(path.join(lab, 'dotnet', 'AgentHost.csproj'),
      /(<PackageReference\s+Include="Microsoft\.Copilot\.SDK"\s+Version=")[^"]+(")/, `$1${version}$2`),
  },
  {
    language: 'Rust', registry: 'crates.io', kind: 'crate', name: 'copilot-sdk', file: 'rust/Cargo.toml',
    read: (text) => cratePin(text, 'copilot-sdk'),
    apply: (version) => {
      replaceOnce(path.join(lab, 'rust', 'Cargo.toml'), /^(copilot-sdk\s*=\s*")=[^"]+(")/m, `$1=${version}$2`);
      run('cargo', ['update', '--manifest-path', path.join(lab, 'rust', 'Cargo.toml'), '-p', 'copilot-sdk', '--precise', version], lab);
    },
  },
];

const rows = [];
for (const item of packages) {
  const pin = item.read(readFileSync(path.join(lab, item.file), 'utf8'));
  if (!pin) throw new Error(`No pin of ${item.name} in ${item.file}`);
  const latest = await latestOf(item);
  if (!isStable(latest)) throw new Error(`${item.registry} gave ${latest} as the latest version of ${item.name}, which is not a stable version`);
  rows.push({ ...item, pin, latest, use: options.version ?? latest });
}

const lines = [
  '| Language | Package | Registry | Lab pin | Latest stable | This run uses |',
  '|---|---|---|---|---|---|',
  ...rows.map((row) => `| ${row.language} | \`${row.name}\` | ${row.registry} | ${row.pin} | ${row.latest} | ${row.use === row.pin ? row.use : `**${row.use}**`} |`),
];
const changes = rows.filter((row) => row.use !== row.pin);
lines.push('', changes.length === 0
  ? 'The lab already pins these versions, so the run checks the lab as it is.'
  : `The run changes ${changes.map((row) => `${row.language} to ${row.use}`).join(', ')}${options.apply ? '' : ' (not applied: no --apply)'}.`);
const table = lines.join('\n');
console.log(table);
if (options.summary) appendFileSync(options.summary, `## Microsoft Copilot SDK for lab L400-01\n\n${table}\n`);

if (options.apply) {
  for (const row of changes) {
    console.log(`\n== ${row.language}: ${row.name} ${row.pin} -> ${row.use}`);
    row.apply(row.use);
    const now = row.read(readFileSync(path.join(lab, row.file), 'utf8'));
    if (now !== row.use) throw new Error(`${row.file} pins ${now} after the change, not ${row.use}`);
  }
}
