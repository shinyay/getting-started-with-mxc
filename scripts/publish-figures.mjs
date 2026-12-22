#!/usr/bin/env node
// Publishes the figures built in assets/figures/source and places them in the docs.
//
// Usage: node scripts/publish-figures.mjs [--from <dir>] [--check]
//
// Without --check: first checks that the build output in <dir>/<lang>/ (default:
// assets/figures/source/out) is complete and matches its manifest.json; if it is not, it
// publishes nothing. Then it copies each figure's SVG and PNG, the license files and
// manifest.json to assets/figures/<lang>/, removes SVG, PNG and license files that the
// manifest no longer lists, and writes each figure's image and long description where its
// <!-- figure:<id> --> marker is in docs/<lang>/.
// With --check: changes nothing. Reports figure blocks that differ from
// assets/figures/<lang>/manifest.json, unknown figure ids, figures that no document shows,
// and published files that are missing, differ from the sizes and hashes in the manifest,
// or are not listed in it.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { FIGURE_ROOT, checkFigureFiles, manifestFiles, updateFigureBlocks } from './lib/figures.mjs';

const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const check = args.includes('--check');
const fromIndex = args.indexOf('--from');
const from = path.resolve(root, fromIndex >= 0 ? args[fromIndex + 1] : 'assets/figures/source/out');
const LANGS = ['en', 'ja'];
const problems = [];

if (!check) {
  const invalid = LANGS.flatMap((lang) => buildOutputProblems(path.join(from, lang)));
  if (invalid.length > 0) {
    for (const problem of invalid) console.error(problem);
    console.error('publish-figures: nothing was published; build and render the figures again');
    process.exit(1);
  }
  for (const lang of LANGS) publish(path.join(from, lang), path.join(root, FIGURE_ROOT, lang));
}

for (const lang of LANGS) {
  const published = path.join(root, FIGURE_ROOT, lang);
  const manifestFile = path.join(published, 'manifest.json');
  if (!existsSync(manifestFile)) {
    problems.push(`${FIGURE_ROOT}/${lang}/manifest.json is missing`);
    continue;
  }
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  const figures = new Map(manifest.figures.map((figure) => [figure.id, figure]));
  problems.push(...checkFigureFiles(published, manifest, { label: `${FIGURE_ROOT}/${lang}`, strict: true }));

  const shown = new Set();
  for (const doc of markdownFiles(path.join(root, 'docs', lang))) {
    const relative = path.relative(root, doc).split(path.sep).join('/');
    const text = readFileSync(doc, 'utf8');
    const result = updateFigureBlocks(text, lang, relative, figures);
    result.placed.forEach((id) => shown.add(id));
    for (const id of result.unknown) problems.push(`${relative}: figure ${id} is not in ${FIGURE_ROOT}/${lang}/manifest.json`);
    if (result.text === text) continue;
    if (check) problems.push(`${relative}: a figure block is out of date (run node scripts/publish-figures.mjs)`);
    else writeFileSync(doc, result.text, 'utf8');
  }
  for (const id of figures.keys()) {
    if (!shown.has(id)) problems.push(`figure ${id} (${lang}) is not shown in any document under docs/${lang}`);
  }
}

function buildOutputProblems(source) {
  const relative = path.relative(root, source);
  const label = (relative.startsWith('..') || path.isAbsolute(relative) ? source : relative).split(path.sep).join('/');
  const manifestFile = path.join(source, 'manifest.json');
  if (!existsSync(manifestFile)) return [`${label}/manifest.json is missing`];
  return checkFigureFiles(source, JSON.parse(readFileSync(manifestFile, 'utf8')), { label });
}

function publish(source, target) {
  const manifest = JSON.parse(readFileSync(path.join(source, 'manifest.json'), 'utf8'));
  const files = manifestFiles(manifest);
  mkdirSync(path.join(target, 'licenses'), { recursive: true });
  for (const file of files) copyFileSync(path.join(source, file), path.join(target, file));
  const keep = new Set(files);
  for (const file of readdirSync(target)) {
    if (/\.(?:svg|png)$/i.test(file) && !keep.has(file)) rmSync(path.join(target, file));
  }
  for (const file of readdirSync(path.join(target, 'licenses'))) {
    if (!keep.has(`licenses/${file}`)) rmSync(path.join(target, 'licenses', file));
  }
  copyFileSync(path.join(source, 'manifest.json'), path.join(target, 'manifest.json'));
}

function markdownFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return markdownFiles(full);
    return name.endsWith('.md') ? [full] : [];
  });
}

for (const problem of problems) console.error(problem);
console.log(`publish-figures${check ? ' --check' : ''}: ${problems.length} problem(s)`);
process.exit(problems.length > 0 ? 1 : 0);
