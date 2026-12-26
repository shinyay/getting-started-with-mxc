#!/usr/bin/env node
// mxc-policy-check: compares a request with the Adjusted_<name>.json that `wxc-exec --audit`
// wrote for it, and points out what to review before anyone uses the suggestion.
// `--audit` only appends what the workload touched to filesystem.readonlyPaths and
// filesystem.readwritePaths (config.rs L448-L641). This script reads the two files and runs nothing.
//
// Usage: node audit-diff.mjs <request.json> <Adjusted_request.json> [--lang en|ja] [--json]

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { lint, normalizePath, isBelow, isWindowsFullyQualified, docLink, code } from './lint.mjs';
import { formatFindings, redactHome, userNote } from './check.mjs';

const V = 'https://github.com/microsoft/mxc/blob/v1.3.0/';
const AUDIT = `${V}src/tools/wxc/src/audit/`;
const L300_01 = 'workshops/L300-01-learning-mode/README.md#5-let-wxc-exec-suggest-a-policy';
const DERIVED = 'docs/en/architecture/11-learning-mode-internals.md#how-adjusted_json-is-derived';
const DEPTH = 'docs/en/08-security-model.md#defense-in-depth';
const SEVERITY_ORDER = { error: 0, warning: 1, note: 2 };

// The lists that a request can hold; `--audit` appends to the first two.
export const LIST_PATHS = [
  ['filesystem', 'readonlyPaths'],
  ['filesystem', 'readwritePaths'],
  ['filesystem', 'deniedPaths'],
  ['processContainer', 'filesystem', 'enumeratePaths'],
];
const GRANT_LISTS = new Set(['filesystem.readonlyPaths', 'filesystem.readwritePaths']);

export const AUDIT_RULES = {
  'covers-original': {
    severity: 'warning', evidence: 'run', doc: [L300_01, DERIVED], source: null,
    en: (d) => `${code(d.value)} was added to ${code(d.list)}, and it contains ${code(d.original)}, which the request grants. It also grants every other folder under it${d.list.endsWith('readwritePaths') ? ', for reading and writing' : ''}. In this guide's audit runs, \`--audit\` added such grants: \`C:\\Users\`, which covered a token file that the request did not grant, and a read-write grant above the lab, which let the tool write anywhere in the lab. Grant the exact folders or files instead.`,
    ja: (d) => `${code(d.value)} が ${code(d.list)} に追加されました。この中には、リクエストが許可した ${code(d.original)} があります。この許可は、その下にあるほかのすべてのフォルダーにも${d.list.endsWith('readwritePaths') ? '、読み書きの権限で' : ''}及びます。このガイドの監査の実行でも、\`--audit\` はこうした許可を追加しました。\`C:\\Users\` はリクエストが許可していないトークンのファイルまで含み、ラボの上のフォルダーへの読み書きの許可では、ツールがラボのどこにでも書き込めました。必要なフォルダーやファイルだけを許可してください。`,
  },
  'removed-entry': {
    severity: 'note', evidence: 'source', doc: DERIVED, source: `${AUDIT}config.rs#L448-L641`,
    en: (d) => `${code(d.value)} is in the request's ${code(d.list)}, but not in the adjusted file. \`--audit\` only adds entries, so the two files may not be a pair, or one of them was edited.`,
    ja: (d) => `${code(d.value)} はリクエストの ${code(d.list)} にありますが、調整後のファイルにはありません。\`--audit\` はエントリを追加するだけなので、2 つのファイルが対になっていないか、どちらかが編集された可能性があります。`,
  },
  'other-change': {
    severity: 'note', evidence: 'source', doc: DERIVED, source: `${AUDIT}config.rs#L448-L641`,
    en: (d) => `${code(d.at)} ${{ added: 'is only in the adjusted file', removed: 'is only in the request', changed: 'differs between the two files' }[d.kind]}. \`--audit\` changes only \`filesystem.readonlyPaths\` and \`filesystem.readwritePaths\` (apart from the order of keys), so the two files may not be a pair, or one of them was edited.`,
    ja: (d) => `${code(d.at)} は${{ added: '調整後のファイルにだけあります', removed: 'リクエストにだけあります', changed: '、2 つのファイルで異なります' }[d.kind]}。\`--audit\` が変えるのは（キーの順序を除けば）\`filesystem.readonlyPaths\` と \`filesystem.readwritePaths\` だけなので、2 つのファイルが対になっていないか、どちらかが編集された可能性があります。`,
  },
  'nothing-added': {
    severity: 'note', evidence: 'source', doc: DERIVED, source: `${AUDIT}compatibility.rs#L158-L178`,
    en: () => 'The adjusted file adds nothing to the request. `wxc-exec` writes no adjusted file when there is nothing to merge, so check that these two files are a pair.',
    ja: () => '調整後のファイルは、リクエストに何も追加していません。`wxc-exec` は、マージするものがなければ調整後のファイルを書かないので、2 つのファイルが対になっているかを確かめてください。',
  },
};

const TEXT = {
  en: {
    sep: ': ',
    title: 'Review of a policy that wxc-exec --audit suggested',
    added: (list) => `Added to \`${list}\``,
    removed: 'Removed',
    other: 'Other changes',
    none: 'none',
    count: (n) => `${n}`,
    summary: (e, w, n) => `${e} error${e === 1 ? '' : 's'}, ${w} warning${w === 1 ? '' : 's'}, ${n} note${n === 1 ? '' : 's'}`,
    comma: ', ',
    before: 'Before you use it',
    advice: [
      'The suggestion shows where the workload went. It is not a policy: keep the grants that the workload needs, and replace broad ones with the exact folders or files.',
      '`--audit` leaves out every denial at or under the folder that it ran from, so the suggestion grants nothing there. If the workload writes there, the suggestion is missing that grant.',
      'Build the policy from `block` records, and check it with the policy enforced, without recording.',
      'The Windows developer blog says the same: "Treat the collected data as policy evidence, not as auto-approval."',
    ],
    guide: 'Guide',
  },
  ja: {
    sep: '：',
    title: 'wxc-exec --audit が提案したポリシーの確認',
    added: (list) => `\`${list}\` への追加`,
    removed: '削除',
    other: 'そのほかの変更',
    none: 'なし',
    count: (n) => `${n} 件`,
    summary: (e, w, n) => `エラー ${e} 件、警告 ${w} 件、注記 ${n} 件`,
    comma: '、',
    before: '使う前に',
    advice: [
      '提案は、ワークロードがアクセスした場所を示すものです。ポリシーではありません。ワークロードに必要な許可だけを残し、範囲の広い許可は、必要なフォルダーやファイルに置き換えてください。',
      '`--audit` は、実行したフォルダーとその下での拒否をすべて除外します。そのため、提案はそこに何も許可しません。ワークロードがそこに書き込むなら、提案にはその許可が欠けています。',
      'ポリシーは `block` モードの記録から組み立て、記録せずにポリシーを強制した状態で確かめてください。',
      'Windows の開発者ブログも、「集めたデータは、自動的な承認ではなく、ポリシーの根拠として扱う」としています。',
    ],
    guide: 'ガイド',
  },
};

function get(object, keys) {
  return keys.reduce((value, key) => (value && typeof value === 'object' && !Array.isArray(value) ? value[key] : undefined), object);
}

function stringsOf(value) {
  return Array.isArray(value) ? value.filter((v) => typeof v === 'string') : [];
}

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Differences outside the lists, by JSON path; the order of keys is ignored. */
function otherChanges(before, after, at = '', out = []) {
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  for (const key of keys) {
    const here = at ? `${at}.${key}` : key;
    if (LIST_PATHS.some((p) => p.join('.') === here)) continue;
    const a = before[key];
    const b = after[key];
    if (!Object.hasOwn(before, key)) out.push({ at: here, kind: 'added' });
    else if (!Object.hasOwn(after, key)) out.push({ at: here, kind: 'removed' });
    else if (isPlainObject(a) && isPlainObject(b)) otherChanges(a, b, here, out);
    else if (canonical(a) !== canonical(b)) out.push({ at: here, kind: 'changed' });
  }
  return out;
}

function finding(id, at, data, lang) {
  const rule = AUDIT_RULES[id];
  const docs = (Array.isArray(rule.doc) ? rule.doc : [rule.doc]).map((d) => docLink(d, lang));
  return { id, severity: rule.severity, evidence: rule.evidence, at, message: rule[lang](data), docs, source: rule.source };
}

/** Compares a request with its adjusted file. Both are parsed JSON objects. */
export function auditDiff(request, adjusted, { lang = 'en' } = {}) {
  const added = [];
  const removed = [];
  for (const keys of LIST_PATHS) {
    const list = keys.join('.');
    const before = stringsOf(get(request, keys));
    const after = get(adjusted, keys);
    (Array.isArray(after) ? after : []).forEach((value, index) => {
      if (typeof value !== 'string' || before.includes(value)) return;
      if (added.some((a) => a.list === list && a.value === value)) return;
      added.push({ list, value, at: `${list}[${index}]` });
    });
    for (const value of before) if (!stringsOf(after).includes(value)) removed.push({ list, value });
  }
  const changes = otherChanges(request, adjusted);

  // The rules of check.mjs, on the entries that --audit added.
  const addedAt = new Set(added.map((a) => a.at));
  const linted = lint(adjusted, { os: 'windows', hostOs: 'windows', lang }).findings.filter((f) => addedAt.has(f.at));
  const findings = [...linted];

  const originals = LIST_PATHS.slice(0, 2).flatMap((keys) => stringsOf(get(request, keys)).map((value) => ({ list: keys.join('.'), value })))
    .filter((o) => isWindowsFullyQualified(o.value));
  for (const a of added) {
    if (!GRANT_LISTS.has(a.list) || !isWindowsFullyQualified(a.value)) continue;
    if (linted.some((f) => f.at === a.at && f.id === 'broad-grant')) continue;
    const key = normalizePath(a.value, 'windows');
    const inside = originals.find((o) => isBelow(normalizePath(o.value, 'windows'), key, 'windows'));
    if (inside) findings.push(finding('covers-original', a.at, { value: a.value, list: a.list, original: inside.value }, lang));
  }
  for (const r of removed) findings.push(finding('removed-entry', r.list, r, lang));
  for (const c of changes) findings.push(finding('other-change', c.at, c, lang));
  if (added.filter((a) => GRANT_LISTS.has(a.list)).length === 0) findings.push(finding('nothing-added', 'filesystem', {}, lang));
  findings.sort((x, y) => SEVERITY_ORDER[x.severity] - SEVERITY_ORDER[y.severity]);
  return { added, removed, changes, findings };
}

export function needsChanges(report) {
  return report.findings.some((f) => f.severity !== 'note');
}

/** Formats an audit-diff report as Markdown. */
export function formatAudit(report, { request = 'request', adjusted = 'adjusted', lang = 'en' } = {}) {
  const t = TEXT[lang] ?? TEXT.en;
  const out = [`# ${t.title}`, '', `## ${request} → ${adjusted}`, ''];
  for (const keys of LIST_PATHS) {
    const list = keys.join('.');
    const items = report.added.filter((a) => a.list === list);
    if (items.length > 0) out.push(`- ${t.added(list)}${t.sep}${items.map((a) => code(a.value)).join(t.comma)}`);
  }
  out.push(`- ${t.removed}${t.sep}${report.removed.length === 0 ? t.none : t.count(report.removed.length)}`);
  out.push(`- ${t.other}${t.sep}${report.changes.length === 0 ? t.none : t.count(report.changes.length)}`);
  const count = (severity) => report.findings.filter((f) => f.severity === severity).length;
  out.push('', t.summary(count('error'), count('warning'), count('note')));
  out.push(...formatFindings(report.findings, lang));
  out.push('', `### ${t.before}`, '');
  for (const line of t.advice) out.push(`- ${line}`);
  out.push('', `${t.guide}${t.sep}${[L300_01, DERIVED, DEPTH].map((d) => docLink(d, lang)).join(t.comma)}`);
  return `${out.join('\n')}\n`;
}

function readObject(file) {
  let text;
  try {
    text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  } catch (error) {
    throw new Error(`cannot read ${file}: ${error.code ?? error.message}`);
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new Error(`${file} is not valid JSON: ${error.message}`);
  }
  if (!isPlainObject(value)) throw new Error(`${file} does not hold a JSON object`);
  return value;
}

function parseArgs(argv) {
  const args = { files: [], lang: 'en', json: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--lang') {
      if (i + 1 >= argv.length) throw new Error('--lang needs a value');
      args.lang = argv[++i];
    } else if (arg === '--json') args.json = true;
    else if (arg === '--help' || arg === '-h') args.help = true;
    else if (arg.startsWith('--')) throw new Error(`unknown argument: ${arg}`);
    else args.files.push(arg);
  }
  if (!['en', 'ja'].includes(args.lang)) throw new Error('--lang must be en or ja');
  if (!args.help && args.files.length !== 2) throw new Error('give the request and its adjusted file');
  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('Usage: node audit-diff.mjs <request.json> <Adjusted_request.json> [--lang en|ja] [--json]');
    return 0;
  }
  const [requestFile, adjustedFile] = args.files;
  const report = auditDiff(readObject(requestFile), readObject(adjustedFile), { lang: args.lang });
  const names = { request: path.basename(requestFile), adjusted: path.basename(adjustedFile), lang: args.lang };
  const rendered = args.json ? `${JSON.stringify({ ...names, ...report }, null, 2)}\n` : formatAudit(report, names);
  const { text, changed } = redactHome(rendered);
  process.stdout.write(changed && !args.json ? `${text}\n${userNote(args.lang)}\n` : text);
  return needsChanges(report) ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  try {
    process.exitCode = main();
  } catch (error) {
    console.error(`audit-diff: ${error.message}`);
    process.exitCode = 2;
  }
}
