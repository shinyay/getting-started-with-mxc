#!/usr/bin/env node
// Repository checks for documentation: links and anchors, links into microsoft/mxc
// (pinned to the release this guide covers), English/Japanese parity, the format and
// answers of the knowledge checks, unrendered bold markers, list items that name a lab of
// the guide without linking it, publishing hygiene and npm lockfiles.
//
// Usage: node scripts/check-docs.mjs [--skip-upstream]
// MXC_SRC_DIR can point at an existing clone of microsoft/mxc; otherwise a shallow,
// blobless clone is created under .cache/.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { LINE_ANCHOR, parseMarkdown, showsPlainText, splitHref } from './lib/markdown.mjs';
import { compareDocuments, counterpartOf, isParityExempt } from './lib/parity.mjs';
import { compareQuizzes, parseQuiz } from './lib/quiz.mjs';
import { checkLockfile, scanHygiene } from './lib/hygiene.mjs';
import { checkUpstreamLink, parseUpstreamUrl, UpstreamIndex, MXC_TAG } from './lib/upstream.mjs';

const root = path.resolve(import.meta.dirname, '..');
const skipUpstream = process.argv.includes('--skip-upstream');
const BINARY = /\.(?:png|jpe?g|gif|ico|webp|woff2?|ttf|otf|zip|pdf|etl|mp4|webm)$/i;

const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
  .split('\0')
  .filter((file) => file !== '' && existsSync(path.join(root, file)));
const fileSet = new Set(files);
const errors = [];
const report = (file, line, rule, message) => errors.push({ file, line, rule, message });

const parsed = new Map();
function markdown(file) {
  if (!parsed.has(file)) parsed.set(file, parseMarkdown(readFileSync(path.join(root, file), 'utf8')));
  return parsed.get(file);
}

let upstream = null;
if (!skipUpstream) {
  try {
    upstream = UpstreamIndex.load(root);
  } catch (error) {
    report('(upstream)', 0, 'upstream', `cannot read microsoft/mxc ${MXC_TAG}: ${error.message}`);
  }
}

for (const file of files) {
  if (file.startsWith('.scratch/')) report(file, 0, 'scratch', '.scratch/ must never be committed');
}

const labFolders = new Map();
for (const file of files) {
  const match = /^workshops\/((L[1-4]00-\d\d)-[^/]+)\/README\.md$/.exec(file);
  if (match) labFolders.set(match[2], match[1]);
}

const markdownFiles = files.filter((file) => file.endsWith('.md'));
for (const file of markdownFiles) {
  const doc = markdown(file);
  for (const item of doc.unrendered) {
    report(file, item.line, 'emphasis', `"**" is shown literally: ${item.text.slice(0, 80)} (add a space or move the marker outside punctuation)`);
  }
  for (const item of doc.labItems) {
    if (labFolders.has(item.id)) report(file, item.line, 'lab-link', `${item.id} is a lab of this guide: link it to workshops/${labFolders.get(item.id)}/`);
  }
  for (const link of doc.links) checkLink(file, link);
}

function checkLink(file, link) {
  const href = link.href.trim();
  if (href === '') {
    report(file, link.line, 'link', 'empty link target');
    return;
  }
  if (/^https?:\/\//i.test(href)) {
    const target = parseUpstreamUrl(href);
    if (target) {
      const problem = checkUpstreamLink(target, upstream);
      if (problem) report(file, link.line, 'upstream', `${problem}: ${href}`);
    }
    return;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return;
  if (href.startsWith('/')) {
    report(file, link.line, 'link', `use a relative path instead of ${href}`);
    return;
  }
  const { path: rawTarget, query, anchor } = splitHref(href);
  const target = rawTarget === '' ? file : path.posix.normalize(path.posix.join(path.posix.dirname(file), decode(rawTarget)));
  if (target.startsWith('..')) {
    report(file, link.line, 'link', `${href} points outside the repository`);
    return;
  }
  const absolute = path.join(root, target);
  if (!existsSync(absolute)) {
    report(file, link.line, 'link', `${href} does not exist`);
    return;
  }
  const isFile = statSync(absolute).isFile();
  if (!fileSet.has(target) && isFile) {
    report(file, link.line, 'link', `${href} is ignored by git and will not be published`);
    return;
  }
  if (!anchor) return;
  const lines = anchor.match(LINE_ANCHOR);
  if (lines && isFile) {
    if (target.endsWith('.md') && !showsPlainText(query)) {
      report(file, link.line, 'anchor', `${href}: add ?plain=1 before #${anchor}, because GitHub shows Markdown files rendered, without line numbers`);
      return;
    }
    const first = Number(lines[1]);
    const last = Number(lines[2] ?? lines[1]);
    const count = lineCount(target);
    if (first > last || last > count) report(file, link.line, 'anchor', `#${anchor} is out of range: ${target} has ${count} lines`);
    return;
  }
  if (target.endsWith('.md')) {
    const doc = markdown(target);
    const slug = decode(anchor);
    if (!doc.headings.some((h) => h.slug === slug) && !doc.ids.has(slug)) {
      report(file, link.line, 'anchor', `#${anchor} is not a heading in ${target}`);
    }
  }
}

function lineCount(file) {
  const text = readFileSync(path.join(root, file), 'utf8');
  const parts = text.split('\n');
  return text.endsWith('\n') ? parts.length - 1 : parts.length;
}

for (const file of files) {
  if (isParityExempt(file)) continue;
  const pair = counterpartOf(file, (candidate) => fileSet.has(candidate));
  if (!pair) continue;
  if (!fileSet.has(pair.other)) {
    report(file, 0, 'parity', `missing ${pair.lang === 'en' ? 'Japanese' : 'English'} counterpart ${pair.other}`);
    continue;
  }
  if (pair.lang !== 'en' || !file.endsWith('.md')) continue;
  for (const message of compareDocuments(file, markdown(file), pair.other, markdown(pair.other))) {
    report(file, 0, 'parity', `${message} (vs ${pair.other})`);
  }
}

const QUIZ = /^workshops\/quizzes\/(?:en|ja)\/(?!README\.md$)[^/]+\.md$/;
const quizzes = new Map();
const quizOf = (file) => {
  if (!quizzes.has(file)) quizzes.set(file, parseQuiz(readFileSync(path.join(root, file), 'utf8')));
  return quizzes.get(file);
};
for (const file of files.filter((f) => QUIZ.test(f))) {
  const quiz = quizOf(file);
  for (const problem of quiz.problems) report(file, problem.line, 'quiz', problem.message);
  if (quiz.questions.length === 0) report(file, 0, 'quiz', 'no questions: each question starts with a heading such as "## Q1. …"');
  const other = file.replace('/quizzes/en/', '/quizzes/ja/');
  if (other === file || !fileSet.has(other)) continue;
  for (const message of compareQuizzes(quiz, quizOf(other))) report(file, 0, 'quiz', `${message} (vs ${other})`);
}

for (const file of files) {
  if (BINARY.test(file)) continue;
  const text = readFileSync(path.join(root, file), 'utf8');
  for (const finding of scanHygiene(text)) {
    report(file, finding.line, finding.rule, `remove or replace with a placeholder: ${finding.text}`);
  }
  if (path.posix.basename(file) === 'package-lock.json') {
    for (const problem of checkLockfile(JSON.parse(text))) report(file, 0, 'lockfile', problem);
  }
}

function decode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

errors.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
for (const error of errors) {
  console.error(`${error.file}${error.line ? `:${error.line}` : ''}: [${error.rule}] ${error.message}`);
}
const upstreamNote = skipUpstream ? ' (microsoft/mxc links not checked)' : '';
console.log(`check-docs: ${markdownFiles.length} Markdown files, ${files.length} files, ${errors.length} problem(s)${upstreamNote}`);
process.exit(errors.length > 0 ? 1 : 0);
