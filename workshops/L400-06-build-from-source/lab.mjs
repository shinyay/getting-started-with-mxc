#!/usr/bin/env node
// Helpers for lab L400-06.
//
//   node lab.mjs trace --mxc <clone> --tool lxc|wxc [--file <output>] [--all]
//
// Reads what `lxc-exec --debug` or `wxc-exec --debug` printed (from --file, or from standard input), or
// the bwrap arguments that a sandbox read from /proc/1/cmdline, and prints for each line the source line
// in your clone that wrote it. It searches the Rust code of the executor (src/tools/<tool>/src) first,
// then the engine (src/mxc-sdk/src), and skips test code: files under tests/ and the `#[cfg(test)] mod`
// block at the end of a file.
// - A line of text is found when its longest leading run of two or more words appears in the code. The
//   rest of the line is usually a value that the code formats in, such as the 91 in "with 91 args". A
//   leading symbol such as ▶ is left out, because the code writes it as a constant ({EMOJI_SECTION}).
//   A line that starts with a label of one word, such as "launching:", is found where a string starts
//   with that label.
// - A bwrap option, such as --clearenv, is searched with its quotes, as the code writes it. A place
//   where the option is only a pattern of a `match` arm comes after the others: that code reads the
//   arguments back, and the code that wrote the option is elsewhere.
// - A line that is not found is output of the workload, or a value on a line of its own.
// The first place found is printed, with the number of other places; --all prints every place.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const OPTION = /^--[a-z][a-z0-9-]*$/;
const TEST_FILE = /(?:^|\/)tests?(?:\/|\.rs$)|_tests?\.rs$/;
// A line of a `match` arm whose patterns are strings: `"--tmpfs" => …` or `"--bind" | "--ro-bind" => {`.
const MATCH_ARM = /^\s*\|?\s*"[^"]*"(?:\s*\|\s*"[^"]*")*\s*(?:\||=>)/;

/**
 * Reads the non-test Rust code of an executor and of the engine from a clone of microsoft/mxc.
 * @param {string} mxc the clone
 * @param {'lxc' | 'wxc'} tool the executor
 * @returns {{ file: string, lines: string[] }[]} the files, the executor's first
 */
export function loadSource(mxc, tool) {
  const roots = [`src/tools/${tool}/src`, 'src/mxc-sdk/src'];
  const listed = execFileSync('git', ['-C', mxc, 'ls-files', '-z', '--', ...roots], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const files = [];
  for (const file of listed.split('\0')) {
    if (!file.endsWith('.rs') || TEST_FILE.test(file)) continue;
    const lines = readFileSync(path.join(mxc, file), 'utf8').split(/\r?\n/);
    // Unit tests sit in a `#[cfg(test)] mod name {` block at the end of the file. A declaration that
    // ends with `;` keeps them in another file, which TEST_FILE skips.
    const tests = lines.findIndex((line, index) => line.trim() === '#[cfg(test)]' && /^\s*(?:pub(?:\([^)]*\))?\s+)?mod\s+\w+\s*\{/.test(lines[index + 1] ?? ''));
    files.push({ file, root: roots.findIndex((root) => file.startsWith(`${root}/`)), lines: tests === -1 ? lines : lines.slice(0, tests) });
  }
  files.sort((a, b) => a.root - b.root || (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  return files.map(({ file, lines }) => ({ file, lines }));
}

function places(needle, files) {
  return findings(needle, files).map(({ place }) => place);
}

function findings(needle, files) {
  const found = [];
  for (const { file, lines } of files) {
    lines.forEach((line, index) => {
      if (line.includes(needle)) found.push({ place: `${file}:${index + 1}`, code: line });
    });
  }
  return found;
}

/**
 * Finds the code that wrote one line of output.
 * @returns {{ text: string, searched: string | null, places: string[] }}
 */
export function traceLine(text, files) {
  const line = text.trim();
  if (OPTION.test(line)) {
    const quoted = `"${line}"`;
    const found = findings(quoted, files);
    const writes = found.filter(({ code }) => !MATCH_ARM.test(code));
    const reads = found.filter(({ code }) => MATCH_ARM.test(code));
    return { text: line, searched: found.length ? quoted : null, places: [...writes, ...reads].map(({ place }) => place) };
  }
  const words = line.replace(/^[^\x00-\x7f]+\s*/u, '').split(/\s+/);
  for (let count = words.length; count >= 2; count -= 1) {
    const prefix = words.slice(0, count).join(' ');
    const found = places(prefix, files);
    if (found.length) return { text: line, searched: prefix, places: found };
  }
  // A label of one word is searched at the start of a string: Rust code is full of `name:` in fields
  // and parameters (identity: &str), but a log line is written as "identity: {identity}".
  if (/^[^\s"]+:$/.test(words[0])) {
    const quoted = `"${words[0]}`;
    const found = places(quoted, files);
    if (found.length) return { text: line, searched: quoted, places: found };
  }
  return { text: line, searched: null, places: [] };
}

/** Traces every non-empty line of the text. */
export function trace(text, files) {
  return text.split(/\r?\n/).filter((line) => line.trim()).map((line) => traceLine(line, files));
}

/** Formats the result of trace as two columns: the line, and where the code wrote it. */
export function formatTrace(results, { all = false } = {}) {
  const shown = (text) => (text.length > 44 ? `${text.slice(0, 43)}…` : text);
  const width = Math.max(...results.map(({ text }) => shown(text).length));
  return results.map(({ text, places: found }) => {
    let where = '-';
    if (found.length) where = all || found.length === 1 ? found.join(', ') : `${found[0]} (+${found.length - 1} more)`;
    return `${shown(text).padEnd(width)}  ${where}`;
  }).join('\n');
}

const main = path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url);
if (main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { mxc: { type: 'string' }, tool: { type: 'string' }, file: { type: 'string' }, all: { type: 'boolean', default: false } },
  });
  if (positionals[0] !== 'trace' || !values.mxc || !['lxc', 'wxc'].includes(values.tool ?? '')) {
    console.error('Usage: node lab.mjs trace --mxc <clone> --tool lxc|wxc [--file <output>] [--all]');
    process.exit(2);
  }
  const text = readFileSync(values.file ?? 0, 'utf8');
  console.log(formatTrace(trace(text, loadSource(path.resolve(values.mxc), values.tool)), { all: values.all }));
}
