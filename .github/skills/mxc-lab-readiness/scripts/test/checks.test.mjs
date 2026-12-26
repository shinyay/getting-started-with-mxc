import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { parseMarkdown } from '../../../../../scripts/lib/markdown.mjs';
import { CHECKS, DOCS, LABELS, MESSAGES, MIN_BUILDS, word } from '../checks.mjs';
import { docLink, loadCatalog } from '../readiness.mjs';
import { ROOT } from './fixtures/hosts.mjs';

const catalog = loadCatalog();
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8');
const escape = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const CHECKS_SOURCE = readFileSync(path.join(import.meta.dirname, '..', 'checks.mjs'), 'utf8');

/** Every check spec of the catalog, with where it comes from. */
function specs() {
  const out = Object.entries(catalog.standardSdk).flatMap(([lang, list]) => list.map((spec) => ({ spec, lab: null, where: `standardSdk.${lang}` })));
  for (const lab of catalog.labs) {
    for (const [host, list] of Object.entries(lab.hosts)) out.push(...list.map((spec) => ({ spec, lab, where: `${lab.id} hosts.${host}` })));
    out.push(...(lab.optional ?? []).map((spec) => ({ spec, lab, where: `${lab.id} optional` })));
    for (const [lang, list] of Object.entries(lab.sdk ?? {})) out.push(...list.map((spec) => ({ spec, lab, where: `${lab.id} sdk.${lang}` })));
  }
  return out;
}

test('every message has both languages with the same literal tokens', () => {
  assert.deepEqual(Object.keys(MESSAGES.ja).sort(), Object.keys(MESSAGES.en).sort());
  const lists = new Set(['names', 'tools', 'files']);
  const sample = new Proxy({}, { get: (_, key) => (lists.has(key) ? ['a', 'b'] : `<${String(key)}>`) });
  for (const key of Object.keys(MESSAGES.en)) {
    const spans = (lang) => (MESSAGES[lang][key](sample, (value) => word(lang, value)).match(/`[^`]+`/g) ?? []).sort();
    assert.deepEqual(spans('ja'), spans('en'), key);
  }
  assert.deepEqual(Object.keys(LABELS.ja).sort(), Object.keys(LABELS.en).sort());
  for (const id of Object.keys(CHECKS)) assert.ok(LABELS.en[id], `no label for ${id}`);
});

test('every message key that a check can return has its text', () => {
  const block = CHECKS_SOURCE.slice(CHECKS_SOURCE.indexOf('export const CHECKS'));
  const keys = [...new Set([...block.matchAll(/'([a-z][a-z0-9]*(?:\.[a-z0-9]+)+)'/g)].map((m) => m[1]))];
  assert.ok(keys.length > 60, `only ${keys.length} keys found`);
  for (const key of keys) assert.ok(MESSAGES.en[key], `no message for ${key}`);
});

test('every link of the report leads to a file and a heading that exist', () => {
  const slugs = new Map();
  const headingOf = (link) => {
    const [file, anchor] = link.split('#');
    assert.ok(existsSync(path.join(ROOT, file)), `${link}: no such file`);
    if (!slugs.has(file)) slugs.set(file, new Set(parseMarkdown(read(file)).headings.map((h) => h.slug)));
    assert.ok(slugs.get(file).has(anchor), `${link}: no such heading`);
  };
  for (const [key, [en, ja]] of Object.entries(DOCS)) {
    for (const link of [en, ja]) {
      if (link.startsWith('https://')) assert.match(link, /^https:\/\/docs\.github\.com\/en\/copilot\//, key);
      else headingOf(link);
    }
  }
  for (const lab of catalog.labs) for (const lang of ['en', 'ja']) headingOf(docLink(`lab:${lab.id}`, lang, catalog));
  const block = CHECKS_SOURCE.slice(CHECKS_SOURCE.indexOf('export const CHECKS'));
  for (const m of block.matchAll(/'lab:(L\d{3}-\d{2})'/g)) assert.ok(catalog.labs.some((lab) => lab.id === m[1]), m[0]);
  for (const m of block.matchAll(/'((?:setup|arch|troubleshooting|copilot|l400)-[\w-]+)'/g)) assert.ok(DOCS[m[1]] || CHECKS[m[1]], `unknown doc key ${m[1]}`);
});

test('MIN_BUILDS is the table of 05 Setup', () => {
  const rows = [...read('docs/en/05-setup.md').matchAll(/^\| (2\dH\d) \| (\d+)\.(\d+) \| (\d+)\.(\d+) \|$/gm)];
  assert.equal(rows.length, 4);
  for (const m of rows) assert.equal(m[2], m[4], m[0]);
  assert.deepEqual(rows.map((m) => ({ release: m[1], build: Number(m[2]), processcontainer: Number(m[3]), isolationsession: Number(m[5]) })), MIN_BUILDS);
});

test('the catalog lists every lab once, with known checks and texts in both languages', () => {
  const folders = readdirSync(path.join(ROOT, 'workshops'), { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^L\d{3}-\d{2}-/.test(d.name)).map((d) => d.name).sort();
  assert.deepEqual(catalog.labs.map((lab) => lab.folder).sort(), folders);
  for (const lab of catalog.labs) {
    assert.equal(lab.folder.slice(0, 7), lab.id);
    for (const id of lab.sources ?? []) assert.ok(catalog.labs.some((l) => l.id === id), `${lab.id}: unknown source ${id}`);
    for (const host of Object.keys(lab.hosts)) assert.ok(['windows', 'linux'].includes(host), `${lab.id}: ${host}`);
    for (const note of lab.notes ?? []) assert.ok(note.en && note.ja && (!note.host || lab.hosts[note.host]), `${lab.id}: note`);
    if (lab.sdkFor) assert.ok(lab.sdkFor.en && lab.sdkFor.ja && lab.sdk);
  }
  for (const { spec, where } of specs()) {
    assert.ok(CHECKS[spec.check], `${where}: unknown check ${spec.check}`);
    if (spec.for) assert.ok(spec.for.en && spec.for.ja, `${where}: for`);
  }
});

// How each prerequisite states a minimum. A new check with a minimum needs its phrase here.
const NUMBER_WORDS = { 2: 'two', 4: 'four' };
const PHRASES = {
  node: (s) => s.min && [`Node\\.js ${escape(s.min)}(?![\\d.])`],
  dotnet: (s) => s.min && [`\\.NET(?: SDK)? ${escape(s.min)}(?![\\d.])`],
  rust: (s) => s.min && [`Rust ${escape(s.min)}(?![\\d.])`],
  bwrap: (s) => s.min && [`(?:bwrap\`?|Bubblewrap) ${escape(s.min)}(?![\\d.])`],
  curl: (s) => s.min && [`curl ${escape(s.min)}(?![\\d.])`],
  wsl: (s) => s.min && [`WSL ${escape(s.min)}(?![\\d.])`],
  lxc: (s) => s.min && [`LXC ${escape(s.min)}(?![\\d.])`],
  pwsh: (s) => s.min && [`PowerShell ${escape(s.min)}(?![\\d.])`],
  'linux-network': (s) => s.utilLinux && [`util-linux ${escape(s.utilLinux)}(?![\\d.])`],
  hardware: (s) => [`(?<![\\d.])${s.memoryGB} GB`, `(?:${s.cores}|${NUMBER_WORDS[s.cores]}) CPU cores`],
  disk: (s) => [`(?<![\\d.])${s.gib} GB`],
  distro: (s) => [`${s.id[0].toUpperCase()}${s.id.slice(1)} ${escape(s.version)}`],
};

function prerequisites(folder) {
  const lines = read(`workshops/${folder}/README.md`).split(/\r?\n/);
  const start = lines.indexOf('## Prerequisites');
  assert.ok(start >= 0, `${folder}: no Prerequisites`);
  let end = start + 1;
  while (end < lines.length && !lines[end].startsWith('## ')) end++;
  return lines.slice(start, end).join('\n');
}

test('each minimum in the catalog is stated where it comes from', () => {
  const setup = read('docs/en/05-setup.md');
  let checked = 0;
  for (const { spec, lab, where } of specs()) {
    const numeric = ['min', 'utilLinux', 'memoryGB', 'cores', 'gib', 'version'].filter((key) => spec[key] !== undefined);
    if (!numeric.length) continue;
    assert.ok(PHRASES[spec.check], `${where}: no phrase for ${spec.check}`);
    const text = lab
      ? [lab, ...(lab.sources ?? []).map((id) => catalog.labs.find((l) => l.id === id))].map((l) => prerequisites(l.folder)).join('\n')
      : setup;
    for (const phrase of PHRASES[spec.check](spec) || []) {
      assert.match(text, new RegExp(phrase), `${where}: ${spec.check} ${JSON.stringify(spec)}`);
      checked++;
    }
  }
  assert.ok(checked >= 40, `only ${checked} minimums checked`);
});
