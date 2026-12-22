#!/usr/bin/env node
// Publishes the figures built in assets/figures/source and places them in the docs.
//
// Usage: node scripts/publish-figures.mjs [--from <dir>] [--check]
//
// Without --check: copies each figure's SVG and PNG, manifest.json and licenses/ from
// <dir>/<lang>/ (default: assets/figures/source/out) to assets/figures/<lang>/, removes
// SVG and PNG files that the manifest no longer lists, and writes each figure's image and
// long description where its <!-- figure:<id> --> marker is in docs/<lang>/.
// With --check: changes nothing. Reports figure blocks that differ from
// assets/figures/<lang>/manifest.json, unknown figure ids, figures that no document shows,
// and figure files that are missing.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { FIGURE_ROOT, updateFigureBlocks } from './lib/figures.mjs';

const root = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const check = args.includes('--check');
const fromIndex = args.indexOf('--from');
const from = path.resolve(root, fromIndex >= 0 ? args[fromIndex + 1] : 'assets/figures/source/out');
const LANGS = ['en', 'ja'];
const problems = [];

for (const lang of LANGS) {
  const published = path.join(root, FIGURE_ROOT, lang);
  if (!check) publish(path.join(from, lang), published);
  const manifestFile = path.join(published, 'manifest.json');
  if (!existsSync(manifestFile)) {
    problems.push(`${FIGURE_ROOT}/${lang}/manifest.json is missing`);
    continue;
  }
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  const figures = new Map(manifest.figures.map((figure) => [figure.id, figure]));
  for (const figure of manifest.figures) {
    for (const file of [figure.file, figure.file.replace(/\.svg$/, '.png')]) {
      if (!existsSync(path.join(published, file))) problems.push(`${FIGURE_ROOT}/${lang}/${file} is missing`);
    }
  }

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

function publish(source, target) {
  const manifest = JSON.parse(readFileSync(path.join(source, 'manifest.json'), 'utf8'));
  mkdirSync(path.join(target, 'licenses'), { recursive: true });
  const keep = new Set();
  for (const figure of manifest.figures) {
    for (const file of [figure.file, figure.file.replace(/\.svg$/, '.png')]) {
      copyFileSync(path.join(source, file), path.join(target, file));
      keep.add(file);
    }
  }
  for (const file of readdirSync(target)) {
    if (/\.(?:svg|png)$/.test(file) && !keep.has(file)) rmSync(path.join(target, file));
  }
  copyFileSync(path.join(source, 'manifest.json'), path.join(target, 'manifest.json'));
  for (const file of readdirSync(path.join(source, 'licenses'))) {
    copyFileSync(path.join(source, 'licenses', file), path.join(target, 'licenses', file));
  }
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
