#!/usr/bin/env node
// mxc-error-triage: reads what a failed MXC run printed and its exit code, and reports
// - MXC's error envelope, the one line of JSON that starts with {"error":,
// - which part failed: MXC refused the request, the backend failed, or the command failed,
// - the rows of the guide's troubleshooting page whose messages appear in the output.
// It reads docs/<lang>/10-troubleshooting.md at run time, so its answers follow that page.
// It only reads files and prints a report.
//
// Usage:
//   node triage.mjs [--output <file>]... [--exit-code <n>] [--os windows|linux|macos]
//                   [--lang en|ja] [--doc <page>] [--json]
// Without --output, it reads standard input. Pass stderr, and also stdout for lifecycle
// operations (--operation), whose envelope goes to stdout, except for exec.
// It reads UTF-8, and UTF-16 with a byte order mark, which Windows PowerShell 5.1 writes for
// `2>` and `>`. It also undoes what Windows PowerShell 5.1 does to the envelope: the program's
// name before it, and line breaks at the width of the console.

import { readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..', '..');
const WHO = ['refused', 'backend-unavailable', 'backend-error', 'ui-start', 'command', 'hang'];
const DLL_INIT_FAILED = [-1073741502, 3221225794];
const FROM_SOURCE = /\*[(（](?:from the source|ソースから)[)）]\*/;
// A row is marked for one system by "(Windows)" or "(Linux)", by Ubuntu, or, in Japanese,
// by a cell that starts with 「Windows で」「Linux の」 and the like.
const OS_MARK = { windows: /[(（]Windows[)）]|^Windows ?[での]/, linux: /[(（]Linux[)）]|Ubuntu|^Linux ?[での]/ };

const OS_NAME = { windows: 'Windows', linux: 'Linux', macos: 'macOS' };

const TEXT = {
  en: {
    sep: ': ',
    title: 'MXC error triage',
    envelope: 'Envelope',
    none: 'none',
    exitCode: 'Exit code',
    notGiven: 'not given',
    whatFailed: 'What failed',
    see: 'What you see',
    readNext: 'Read next',
    code: 'The error code',
    codeLine: (code, exit) => `\`${code}\`, exit code ${exit}`,
    meaning: 'What it means',
    todo: 'What to do',
    unknownCode: (code) => `\`${code}\` is not in the guide's table of error codes.`,
    rows: 'Rows of the troubleshooting page that match the output',
    noRows: 'No row of the troubleshooting page matches the output. Read the section above, and the lines before the envelope.',
    why: 'Why',
    matched: 'Matched',
    approximate: 'one word differs',
    fromSource: 'This row comes from the source code: the guide did not see the message in a run.',
    notes: 'Notes',
    success: 'Exit code 0 and no envelope: neither MXC nor the command reported a failure.',
    unknown: 'There is no envelope, and no exit code was given. Give the exit code, or read the row that fits:',
    mismatch: (exit, code) => `The exit code ${exit} does not fit the envelope \`${code}\`. The command shares stderr with MXC and can print a line that looks like an envelope; an SDK tells the two apart reliably.`,
    otherOs: (n, os) => (n === 1
      ? `One more row matches, but it is marked for another system; this report is for ${OS_NAME[os]}.`
      : `${n} more rows match, but they are marked for other systems; this report is for ${OS_NAME[os]}.`),
    source: (page) => `Source: ${page}`,
  },
  ja: {
    sep: '：',
    title: 'MXC のエラーの切り分け',
    envelope: 'エンベロープ',
    none: 'なし',
    exitCode: '終了コード',
    notGiven: '指定なし',
    whatFailed: '何が失敗したか',
    see: '現象',
    readNext: '次に読む',
    code: 'エラーコード',
    codeLine: (code, exit) => `\`${code}\`、終了コード ${exit}`,
    meaning: '意味',
    todo: '対処',
    unknownCode: (code) => `\`${code}\` は、ガイドのエラーコードの表にありません。`,
    rows: '出力に合うトラブルシューティングの行',
    noRows: 'トラブルシューティングのページに、出力に合う行はありません。上の節と、エンベロープの前の行を読んでください。',
    why: '原因',
    matched: '一致した文字列',
    approximate: '1 語だけ違う',
    fromSource: 'この行はソースコードから取ったもので、ガイドの実行ではこのメッセージを見ていません。',
    notes: '補足',
    success: '終了コードが 0 で、エンベロープもありません。MXC もコマンドも、失敗を報告していません。',
    unknown: 'エンベロープがなく、終了コードも指定されていません。終了コードを指定するか、合う行を読んでください。',
    mismatch: (exit, code) => `終了コード ${exit} は、エンベロープの \`${code}\` に合いません。コマンドは MXC と stderr を共有しているので、エンベロープに見える行を出力できます。確実に区別するには SDK を使います。`,
    otherOs: (n, os) => `ほかにも ${n} 行が合いましたが、ほかのシステムの印が付いているので除きました。このレポートは ${OS_NAME[os]} 向けです。`,
    source: (page) => `出典：${page}`,
  },
};

/** Splits a Markdown table row into cells, honouring `\|` escapes. */
export function splitRow(line) {
  const cells = [];
  let cell = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '\\' && line[i + 1] === '|') {
      cell += '|';
      i++;
    } else if (ch === '|') {
      cells.push(cell);
      cell = '';
    } else {
      cell += ch;
    }
  }
  cells.push(cell);
  if (cells[0].trim() === '') cells.shift();
  if (cells.length > 0 && cells[cells.length - 1].trim() === '') cells.pop();
  return cells.map((c) => c.trim());
}

/** Returns the contents of the code spans in a piece of Markdown, as CommonMark reads them. */
export function codeSpans(text) {
  const spans = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] === '\\') {
      i += 2;
      continue;
    }
    if (text[i] !== '`') {
      i++;
      continue;
    }
    let n = 0;
    while (text[i + n] === '`') n++;
    let j = i + n;
    let close = -1;
    while (j < text.length) {
      if (text[j] !== '`') {
        j++;
        continue;
      }
      let m = 0;
      while (text[j + m] === '`') m++;
      if (m === n) {
        close = j;
        break;
      }
      j += m;
    }
    if (close < 0) {
      i += n;
      continue;
    }
    let content = text.slice(i + n, close);
    if (content.length > 2 && content.startsWith(' ') && content.endsWith(' ') && content.trim() !== '') {
      content = content.slice(1, -1);
    }
    spans.push(content);
    i = close + n;
  }
  return spans;
}

/** Reads the tables of the troubleshooting page, with the heading that each one is under. */
export function readTables(markdown) {
  const lines = markdown.split(/\r?\n/);
  const tables = [];
  let section = null;
  let fence = null;
  let current = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const marker = /^\s*(`{3,}|~{3,})/.exec(line);
    if (marker) {
      if (!fence) fence = marker[1][0];
      else if (marker[1][0] === fence) fence = null;
      current = null;
      continue;
    }
    if (fence) continue;
    const heading = /^(#{2,3})\s+(.+?)\s*$/.exec(line);
    if (heading) {
      section = { level: heading[1].length, text: heading[2], line: i + 1 };
      current = null;
      continue;
    }
    if (line.startsWith('|')) {
      const cells = splitRow(line);
      if (!current) {
        current = { section, header: cells, rows: [], line: i + 1 };
        tables.push(current);
      } else if (!cells.every((cell) => /^:?-{3,}:?$/.test(cell))) {
        current.rows.push({ cells, line: i + 1 });
      }
      continue;
    }
    current = null;
  }
  return tables;
}

const CODE_NAME = /^[a-z]+(?:_[a-z]+)+$/;

/**
 * Finds the three kinds of table on the page: the table of who failed (the first table),
 * the table of error codes (every first cell holds only error codes), and the tables of
 * symptoms (three columns: what you see, why, what to do).
 */
export function readPage(markdown) {
  const tables = readTables(markdown);
  if (tables.length === 0) throw new Error('the troubleshooting page has no tables');
  const who = tables[0];
  if (who.rows.length !== WHO.length) throw new Error(`the first table of the troubleshooting page has ${who.rows.length} rows, not ${WHO.length}`);
  const codeTable = tables.find((t) => t.rows.length > 0 && t.rows.every((r) => {
    const spans = codeSpans(r.cells[0]);
    return spans.length > 0 && spans.every((s) => CODE_NAME.test(s)) && r.cells[0].replace(/`[^`]*`/g, '').replace(/[,、\s]/g, '') === '';
  }));
  if (!codeTable) throw new Error('the troubleshooting page has no table of error codes');
  const codes = new Map();
  for (const row of codeTable.rows) {
    for (const code of codeSpans(row.cells[0])) {
      codes.set(code, { exit: row.cells[1], meaning: row.cells[2], todo: row.cells[3], line: row.line });
    }
  }
  const symptoms = [];
  for (const table of tables) {
    if (table === who || table === codeTable || table.header.length !== 3) continue;
    for (const row of table.rows) {
      symptoms.push({
        section: table.section?.text ?? '',
        see: row.cells[0],
        why: row.cells[1],
        todo: row.cells[2],
        line: row.line,
        fromSource: FROM_SOURCE.test(row.cells[0]),
        os: rowOs(row.cells[0], table.section?.text ?? ''),
        patterns: codeSpans(row.cells[0]).map((span) => spanPattern(span, codes)).filter(Boolean),
      });
    }
  }
  return { who, codes, symptoms };
}

function rowOs(cell, sectionText) {
  const marked = Object.entries(OS_MARK).filter(([, mark]) => mark.test(cell)).map(([os]) => os);
  if (marked.length === 1) return marked[0];
  if (marked.length > 1) return null;
  if (/^Windows\b/.test(sectionText)) return 'windows';
  if (/^Linux\b/.test(sectionText)) return 'linux';
  return null;
}

const QUOTES = String.raw`|(?<![\p{L}\p{N}])'[^'\n]*'(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])"[^"\n]*"(?![\p{L}\p{N}])`;
const TOKEN_BODY = String.raw`<[^<>\s][^<>]*>|…|\.\.\.(?=\s|$)|%[A-Za-z_][A-Za-z0-9_]*%|` + '`[^`\\n]*`' + '%Q%' + String.raw`|0x[0-9A-Fa-f]+|\d{4,}`;
const TOKEN = new RegExp(TOKEN_BODY.replace('%Q%', QUOTES), 'gu');
const TOKEN_JSON = new RegExp(TOKEN_BODY.replace('%Q%', ''), 'gu');
const JSON_SPAN = /^\{?"[^"\n]+":/;
const WEAK = /^(?:[a-z]+[A-Z]\w*|[a-z]+(?:\.[a-zA-Z]+)+|[a-z]+)$/;

/**
 * Turns the text of a code span into a regular expression that matches the message with
 * other values: placeholders (<pid>, …, %VAR%) match anything, and quoted or backticked parts
 * and numbers of four or more digits match other values. In a span that is JSON, the quotes
 * stay literal. Error-code names are left out: the envelope's code is read directly. Returns
 * null for spans that are too short to match. A weak pattern (one lowercase word such as
 * `bubblewrap`, or a name such as `deniedPaths` or `build.bat`) counts only next to a strong one.
 */
export function spanPattern(span, codes = new Map()) {
  const text = span.trim();
  if (codes.has(text) || CODE_NAME.test(text)) return null;
  const parts = [];
  let last = 0;
  for (const match of text.matchAll(JSON_SPAN.test(text) ? TOKEN_JSON : TOKEN)) {
    if (match.index > last) parts.push(literalPart(text.slice(last, match.index)));
    const token = match[0];
    if (token.startsWith('<') || token === '…' || token === '...' || token.startsWith('%')) parts.push({ wild: '[\\s\\S]*?' });
    else if (token.startsWith('`')) parts.push({ wild: '`[^`\\n]*`' });
    else if (token.startsWith("'")) parts.push({ wild: "'[^'\\n]*'" });
    else if (token.startsWith('"')) parts.push({ wild: '"[^"\\n]*"' });
    else if (token.startsWith('0x')) parts.push(literalPart(token));
    else parts.push({ wild: '\\d+' });
    last = match.index + token.length;
  }
  if (last < text.length) parts.push(literalPart(text.slice(last)));
  while (parts.length > 0 && parts[0].wild) parts.shift();
  while (parts.length > 0 && parts[parts.length - 1].wild) parts.pop();
  const literal = parts.reduce((sum, part) => sum + (part.wild ? 0 : part.length), 0);
  if (literal < 5 || !/\p{L}/u.test(text)) return null;
  const words = parts.flatMap((part) => part.words ?? []).filter((word) => word.length > 0);
  return { span: text, regex: buildRegex(parts), literal, weak: WEAK.test(text), parts, wordCount: words.length };
}

// Messages of at least this many words also match with one word that differs, such as the
// field name in "Filesystem path '…' (filesystem.readwritePaths) contains a '..' segment".
const APPROXIMATE_WORDS = 6;

function buildRegex(parts, skip = null) {
  let index = 0;
  const source = parts.map((part) => {
    if (part.wild) return part.wild;
    return part.words.map((word) => {
      const current = word.length > 0 ? index++ : null;
      return current !== null && current === skip ? '\\S+' : word.source;
    }).join('\\s+');
  }).join('');
  return new RegExp(source, 'iu');
}

function literalPart(text) {
  const words = text.split(/\s+/).map((word) => ({ source: word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), length: word.length }));
  return { words, length: words.reduce((sum, word) => sum + word.length, 0) };
}

/**
 * Tests one pattern against the output. Returns null, or the number of literal characters
 * that matched and whether one word had to differ.
 */
export function testPattern(pattern, text) {
  if (pattern.regex.test(text)) return { literal: pattern.literal, approximate: false };
  if (pattern.weak || pattern.wordCount < APPROXIMATE_WORDS) return null;
  const words = pattern.parts.flatMap((part) => part.words ?? []).filter((word) => word.length > 0);
  for (let i = 0; i < words.length; i++) {
    if (buildRegex(pattern.parts, i).test(text)) return { literal: pattern.literal - words[i].length, approximate: true };
  }
  return null;
}

/**
 * Decodes an output file or standard input: UTF-16 when it starts with a byte order mark,
 * as Windows PowerShell 5.1 saves `2>` and `>`, and UTF-8 otherwise.
 */
export function decodeOutput(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.subarray(2).toString('utf16le');
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return Buffer.from(bytes.subarray(2, bytes.length - (bytes.length % 2))).swap16().toString('utf16le');
  }
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return bytes.subarray(3).toString('utf8');
  return bytes.toString('utf8');
}

// Windows PowerShell 5.1 shows the first line that a program writes to stderr as
// "<program> : <line>", breaks long lines at the width of the console, and adds an error
// record whose last line names NativeCommandError. Rejoining the lines without a separator
// gives back the original line: a break after a space keeps the space.
const PS51_PREFIX = /^[^\s:]+ : (?=\{"error":)/;
const PS51_RECORD = /FullyQualifiedErrorId\s*:\s*NativeCommandError/;
const MAX_ENVELOPE = 65536;

const startsEnvelope = (line) => line.trimStart().replace(PS51_PREFIX, '').startsWith('{"error":');

/**
 * Advances a scan of JSON text over one line. Returns where the outermost object or array
 * closes in the line, or -1 when it is still open at the end of the line.
 */
function closesAt(line, scan) {
  for (let k = 0; k < line.length; k++) {
    const c = line[k];
    if (scan.inString) {
      if (scan.escaped) scan.escaped = false;
      else if (c === '\\') scan.escaped = true;
      else if (c === '"') scan.inString = false;
    } else if (c === '"') {
      scan.inString = true;
    } else if (c === '{' || c === '[') {
      scan.depth++;
    } else if ((c === '}' || c === ']') && --scan.depth === 0) {
      return k;
    }
  }
  return -1;
}

/**
 * Reads the envelope that starts at lines[i]. When the output comes from Windows PowerShell
 * 5.1, the next lines are added back until the object closes. Each character is read once, and
 * the joining stops at a line that starts another envelope, so crafted output cannot make it
 * slow. Returns null, or the envelope, its JSON on one line and the number of lines that it took.
 */
function envelopeAt(lines, i, ps51) {
  const first = lines[i].trimStart();
  const prefixed = PS51_PREFIX.test(first);
  const head = first.replace(PS51_PREFIX, '');
  if (!head.startsWith('{"error":')) return null;
  const scan = { depth: 0, inString: false, escaped: false };
  let size = 0;
  for (let j = i; j < lines.length; j++) {
    if (j > i && (!(ps51 || prefixed) || size > MAX_ENVELOPE || startsEnvelope(lines[j]))) return null;
    const line = j === i ? head : lines[j];
    const end = closesAt(line, scan);
    size += line.length;
    if (end < 0) continue;
    if (line.slice(end + 1).trim() !== '') return null;
    const json = (j === i ? head : head + lines.slice(i + 1, j + 1).join('')).trimEnd();
    try {
      const value = JSON.parse(json);
      if (typeof value?.error?.code !== 'string') return null;
      return { code: value.error.code, message: String(value.error.message ?? ''), json, lines: j - i + 1 };
    } catch {
      return null;
    }
  }
  return null;
}

/** Finds MXC's error envelope: the last line that starts with {"error": and parses. */
export function findEnvelope(text) {
  const lines = text.split(/\r?\n/);
  const ps51 = PS51_RECORD.test(text);
  for (let i = lines.length - 1; i >= 0; i--) {
    const found = envelopeAt(lines, i, ps51);
    if (found) return { code: found.code, message: found.message, line: i + 1 };
  }
  return null;
}

/**
 * Puts each envelope that Windows PowerShell 5.1 prefixed or broke back on one line, so that
 * the rows' patterns, which do not cross a line break inside quotes, can match its message.
 * Any other output is returned as it is.
 */
export function normalizeOutput(text) {
  const lines = text.split(/\r?\n/);
  const ps51 = PS51_RECORD.test(text);
  const out = [];
  let changed = false;
  for (let i = 0; i < lines.length; i++) {
    const found = envelopeAt(lines, i, ps51);
    if (found && (found.lines > 1 || found.json !== lines[i].trim())) {
      out.push(found.json);
      i += found.lines - 1;
      changed = true;
    } else {
      out.push(lines[i]);
    }
  }
  return changed ? out.join('\n') : text;
}

/** Reads an exit code as a number. Accepts decimal and 0x hexadecimal. */
export function readExitCode(value) {
  if (value === undefined || value === null || value === '') return null;
  const text = String(value).trim();
  const number = /^0x[0-9a-f]+$/i.test(text) ? Number.parseInt(text, 16) : Number(text);
  if (!Number.isInteger(number)) throw new Error(`not an exit code: ${value}`);
  return number;
}

// -1 appears as 255 in Linux shells and as 4294967295 in Node.js on Windows.
function isMinusOne(exit) {
  return exit === -1 || exit === 255 || exit === 4294967295;
}

/** Decides which part failed, from the envelope, the exit code and the output. */
export function classify({ text, exit }) {
  const envelope = findEnvelope(text);
  const notes = [];
  let who;
  if (DLL_INIT_FAILED.includes(exit) || /STATUS_DLL_INIT_FAILED|0xC0000142/i.test(text)) {
    who = 'ui-start';
  } else if (envelope) {
    if (envelope.code === 'backend_unavailable') who = 'backend-unavailable';
    else if (envelope.code === 'backend_error') who = 'backend-error';
    else who = 'refused';
    const expected = who === 'refused' ? exit === 1 : isMinusOne(exit);
    if (exit !== null && !expected) notes.push({ key: 'mismatch', exit, code: envelope.code });
  } else if (exit === 0) {
    who = 'success';
  } else if (exit === null) {
    who = 'unknown';
  } else {
    who = 'command';
  }
  return { who, envelope, notes };
}

/**
 * Lists the rows of symptoms whose messages appear in the output, best match first, and
 * counts the matching rows that were left out because they are marked for another system.
 */
export function matchRows(text, symptoms, os) {
  const matches = [];
  let otherOs = 0;
  for (const row of symptoms) {
    const matched = row.patterns.map((pattern) => ({ pattern, result: testPattern(pattern, text) })).filter((m) => m.result);
    const strong = matched.filter((m) => !m.pattern.weak);
    if (strong.length === 0) continue;
    if (os && row.os && row.os !== os) {
      otherOs++;
      continue;
    }
    const score = matched.reduce((sum, m) => sum + m.result.literal, 0) + (os && row.os === os ? 1 : 0);
    const approximate = strong.every((m) => m.result.approximate);
    matches.push({ row, matched: matched.map((m) => m.pattern.span), approximate, score });
  }
  matches.sort((a, b) => b.score - a.score || a.row.line - b.row.line);
  return { matches, otherOs };
}

/** Rewrites the page's relative links so that they work from the root of the repository. */
export function rootLinks(cell, pagePath) {
  const dir = path.posix.dirname(pagePath);
  return cell.replace(/\]\(([^)\s]+)\)/g, (whole, href) => {
    if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return whole;
    if (href.startsWith('#')) return `](${pagePath}${href})`;
    const [file, anchor] = href.split('#');
    const target = path.posix.normalize(path.posix.join(dir, file));
    return `](${target}${anchor === undefined ? '' : `#${anchor}`})`;
  });
}

/** Runs the whole triage and returns a report object. */
export function triage({ text, exit = null, os = null, lang = 'en', page, pagePath }) {
  const parsed = readPage(page);
  const { who, envelope, notes } = classify({ text, exit });
  const whoRow = WHO.includes(who) ? parsed.who.rows[WHO.indexOf(who)] : null;
  const codeInfo = envelope ? parsed.codes.get(envelope.code) ?? null : null;
  const found = who === 'success' ? { matches: [], otherOs: 0 } : matchRows(normalizeOutput(text), parsed.symptoms, os);
  const matches = found.matches.slice(0, 5);
  const fix = (cell) => rootLinks(cell, pagePath);
  let code = null;
  if (envelope) {
    code = codeInfo
      ? { code: envelope.code, exit: codeInfo.exit, meaning: fix(codeInfo.meaning), todo: fix(codeInfo.todo) }
      : { code: envelope.code, unknown: true };
  }
  return {
    who,
    lang,
    page: pagePath,
    os,
    exit,
    envelope,
    whatFailed: whoRow ? { see: fix(whoRow.cells[0]), failed: fix(whoRow.cells[1]), readNext: fix(whoRow.cells[2]) } : null,
    code,
    matches: matches.map((m) => ({
      section: m.row.section,
      line: m.row.line,
      see: fix(m.row.see),
      why: fix(m.row.why),
      todo: fix(m.row.todo),
      fromSource: m.row.fromSource,
      matched: m.matched,
      approximate: m.approximate,
    })),
    notes,
    otherOs: found.otherOs,
    unknownRows: who === 'unknown'
      ? [4, 5].map((i) => ({ see: fix(parsed.who.rows[i].cells[0]), readNext: fix(parsed.who.rows[i].cells[2]) }))
      : [],
  };
}

/** Writes text as a Markdown code span that survives the backticks inside it. */
export function inlineCode(text) {
  const runs = text.match(/`+/g) ?? [];
  const fence = '`'.repeat(Math.max(0, ...runs.map((r) => r.length)) + 1);
  const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
  return `${fence}${pad}${text}${pad}${fence}`;
}

/** Formats a report as Markdown in the report's language. */
export function formatReport(report) {
  const t = TEXT[report.lang] ?? TEXT.en;
  const out = [`# ${t.title}`, ''];
  out.push(`- ${t.envelope}${t.sep}${report.envelope ? `\`${report.envelope.code}\`` : t.none}`);
  out.push(`- ${t.exitCode}${t.sep}${report.exit === null ? t.notGiven : report.exit}`);
  out.push('', `## ${t.whatFailed}`, '');
  if (report.who === 'success') {
    out.push(t.success);
  } else if (report.who === 'unknown') {
    out.push(t.unknown, '');
    for (const row of report.unknownRows) out.push(`- ${row.see}${t.sep}${row.readNext}`);
  } else if (report.whatFailed) {
    out.push(report.whatFailed.failed, '');
    out.push(`- ${t.see}${t.sep}${report.whatFailed.see}`);
    out.push(`- ${t.readNext}${t.sep}${report.whatFailed.readNext}`);
  }
  if (report.code) {
    out.push('', `## ${t.code}`, '');
    if (report.code.unknown) {
      out.push(t.unknownCode(report.code.code));
    } else {
      out.push(`- ${t.codeLine(report.code.code, report.code.exit)}`);
      out.push(`- ${t.meaning}${t.sep}${report.code.meaning}`);
      out.push(`- ${t.todo}${t.sep}${report.code.todo}`);
    }
  }
  if (report.who !== 'success') {
    out.push('', `## ${t.rows}`, '');
    if (report.matches.length === 0) out.push(t.noRows);
    report.matches.forEach((m, index) => {
      out.push(`${index + 1}. **${m.section}** (${report.page}, L${m.line})${t.sep}${m.see}`);
      out.push(`   - ${t.why}${t.sep}${m.why}`);
      out.push(`   - ${t.todo}${t.sep}${m.todo}`);
      const approximate = m.approximate ? (report.lang === 'ja' ? `（${t.approximate}）` : ` (${t.approximate})`) : '';
      out.push(`   - ${t.matched}${approximate}${t.sep}${m.matched.map(inlineCode).join(', ')}`);
      if (m.fromSource) out.push(`   - ${t.fromSource}`);
    });
  }
  const notes = report.notes.map((n) => t.mismatch(n.exit, n.code));
  if (report.otherOs > 0) notes.push(t.otherOs(report.otherOs, report.os));
  if (notes.length > 0) {
    out.push('', `## ${t.notes}`, '');
    for (const note of notes) out.push(`- ${note}`);
  }
  out.push('', t.source(report.page));
  return `${out.join('\n')}\n`;
}

function parseArgs(argv) {
  const args = { outputs: [], exit: undefined, os: undefined, lang: 'en', doc: undefined, json: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      if (i + 1 >= argv.length) throw new Error(`${arg} needs a value`);
      return argv[++i];
    };
    if (arg === '--output') args.outputs.push(value());
    else if (arg === '--exit-code') args.exit = value();
    else if (arg === '--os') args.os = value();
    else if (arg === '--lang') args.lang = value();
    else if (arg === '--doc') args.doc = value();
    else if (arg === '--json') args.json = true;
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`unknown argument: ${arg}`);
  }
  if (!['en', 'ja'].includes(args.lang)) throw new Error('--lang must be en or ja');
  if (args.os && !['windows', 'linux', 'macos'].includes(args.os)) throw new Error('--os must be windows, linux or macos');
  return args;
}

function hostOs() {
  return { win32: 'windows', linux: 'linux', darwin: 'macos' }[process.platform] ?? null;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('Usage: node triage.mjs [--output <file>]... [--exit-code <n>] [--os windows|linux|macos] [--lang en|ja] [--doc <page>] [--json]');
    return;
  }
  const text = args.outputs.length > 0
    ? args.outputs.map((file) => decodeOutput(readFileSync(file))).join('\n')
    : decodeOutput(readFileSync(0));
  const pagePath = `docs/${args.lang}/10-troubleshooting.md`;
  const page = readFileSync(args.doc ?? path.join(ROOT, pagePath), 'utf8');
  const report = triage({ text, exit: readExitCode(args.exit), os: args.os ?? hostOs(), lang: args.lang, page, pagePath });
  process.stdout.write(args.json ? `${JSON.stringify(report, null, 2)}\n` : formatReport(report));
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  try {
    main();
  } catch (error) {
    console.error(`triage: ${error.message}`);
    process.exit(2);
  }
}
