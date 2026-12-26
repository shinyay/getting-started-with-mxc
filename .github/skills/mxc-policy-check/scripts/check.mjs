#!/usr/bin/env node
// mxc-policy-check: checks MXC request files before you run them, and reports
// - whether each file matches the JSON schema of its contract version (MXC v1.3.0),
// - what lint.mjs finds: refusals that MXC v1.3.0 makes, and places where a request
//   does less than it seems.
// It reads the files, and, when a request is for the system it runs on, whether its paths
// exist. It runs nothing and writes nothing.
//
// Usage:
//   node check.mjs <file>... [--phase <phase>] [--os windows|linux|macos] [--backend <name>]
//                  [--lang en|ja] [--json] [--no-path-check]
// A file named <name>.<phase>.json is a request for `wxc-exec --operation <phase>`.

import { readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { lint, resolveContext, OS_NAMES, isWindowsFullyQualified } from './lint.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..', '..');
// The phases of `wxc-exec --operation` (scripts/lib/configs.mjs); the session phases are WSLc's.
export const FILE_PHASES = ['provision-session', 'provision', 'start', 'exec', 'stop', 'deprovision-session', 'deprovision'];
const PHASE_IN_NAME = new RegExp(`\\.(${FILE_PHASES.join('|')})\\.json$`, 'i');
const BACKENDS = ['process', 'processcontainer', 'appcontainer', 'isolation_session', 'wslc', 'bubblewrap', 'lxc',
  'seatbelt', 'macos_sandbox', 'windows_sandbox', 'microvm', 'hyperlight', 'w365_agents', 'vm'];
const OS_LABEL = { windows: 'Windows', linux: 'Linux', macos: 'macOS' };
const BACKEND_LABEL = {
  processcontainer: 'ProcessContainer', isolation_session: 'IsolationSession', wslc: 'WSLc', bubblewrap: 'Bubblewrap',
  lxc: 'LXC', seatbelt: 'Seatbelt', windows_sandbox: 'Windows Sandbox', microvm: 'MicroVM (NVX)', hyperlight: 'Hyperlight',
  w365_agents: 'Windows 365 for Agents', vm: '`vm`',
};

const TEXT = {
  en: {
    sep: ': ',
    paren: (text) => ` (${text})`,
    comma: ', ',
    semicolon: '; ',
    title: 'MXC policy check',
    target: 'Target',
    unknownTarget: 'unknown: give --os and --backend',
    noBackend: 'no backend named: give --backend to run the backend checks',
    from: { request: 'from the request', option: 'from --backend', backend: 'from the backend', host: 'this host', null: '' },
    phase: 'Phase',
    oneShot: 'one-shot run',
    schema: 'Schema',
    schemaPass: (version) => `matches contract ${version}`,
    schemaFail: 'does not match',
    schemaSkipped: 'not checked: run `npm ci` in the repository first',
    paths: 'Paths on this host',
    pathsChecked: 'checked',
    pathsOff: 'not checked (--no-path-check)',
    pathsOther: (target, host) => `not checked: the request is for ${target}, and this host runs ${host}`,
    notJson: (message) => `The file is not valid JSON (${message}).`,
    notObject: 'The file does not hold a JSON object.',
    counts: (e, w, n) => `${e} error${e === 1 ? '' : 's'}, ${w} warning${w === 1 ? '' : 's'}, ${n} note${n === 1 ? '' : 's'}`,
    none: 'Nothing to report.',
    heading: { error: 'Errors', warning: 'Warnings', note: 'Notes' },
    evidence: { 'dry-run': 'seen in a dry run', run: 'seen in a run', docs: 'from the documentation', source: 'from the source code' },
    guide: 'Guide',
    source: 'Source',
    user: '`<user>` stands for your user name.',
    footer: 'Errors are refusals that MXC v1.3.0 makes. A request without errors can still fail when it runs, and later versions can differ. Run it with `wxc-exec --dry-run` or `lxc-exec --dry-run` as well.',
  },
  ja: {
    sep: '：',
    paren: (text) => `（${text}）`,
    comma: '、',
    semicolon: '。',
    title: 'MXC のポリシーの確認',
    target: '対象',
    unknownTarget: '不明（--os と --backend を指定してください）',
    noBackend: 'バックエンドの指定がありません。バックエンドごとの確認には --backend を指定してください',
    from: { request: 'リクエストから', option: '--backend から', backend: 'バックエンドから', host: 'このホスト', null: '' },
    phase: 'フェーズ',
    oneShot: 'ワンショットの実行',
    schema: 'スキーマ',
    schemaPass: (version) => `契約 ${version} に合っています`,
    schemaFail: '合っていません',
    schemaSkipped: '確認していません（先にリポジトリで `npm ci` を実行してください）',
    paths: 'このホストのパス',
    pathsChecked: '確認しました',
    pathsOff: '確認していません（--no-path-check）',
    pathsOther: (target, host) => `確認していません（リクエストは ${target} 向けで、このホストは ${host} です）`,
    notJson: (message) => `ファイルが正しい JSON ではありません（${message}）。`,
    notObject: 'ファイルに JSON のオブジェクトがありません。',
    counts: (e, w, n) => `エラー ${e} 件、警告 ${w} 件、注記 ${n} 件`,
    none: '報告することはありません。',
    heading: { error: 'エラー', warning: '警告', note: '注記' },
    evidence: { 'dry-run': 'ドライランで確認', run: '実行で確認', docs: '文書による', source: 'ソースコードによる' },
    guide: 'ガイド',
    source: '出典',
    user: '`<user>` は、あなたのユーザー名を表します。',
    footer: 'エラーは、MXC v1.3.0 が拒否するものです。エラーがなくても、実行すると失敗することがあり、今後のバージョンでは結果が変わることもあります。`wxc-exec --dry-run` か `lxc-exec --dry-run` でも確かめてください。',
  },
};

export function hostOs() {
  return { win32: 'windows', linux: 'linux', darwin: 'macos' }[process.platform] ?? null;
}

/** The phase that a file name gives, such as `exec` for `note.exec.json`, or null. */
export function phaseFromName(file) {
  return PHASE_IN_NAME.exec(path.basename(file))?.[1].toLowerCase() ?? null;
}

/** Replaces the user's profile folder with one that names `<user>` instead of the user. */
export function redactHome(text, home = os.homedir()) {
  if (!home || home.length < 3) return { text, changed: false };
  const user = path.basename(home.replaceAll('\\', '/'));
  const windows = /^[A-Za-z]:/.test(home);
  const variants = new Set([home, home.replaceAll('\\', '\\\\'), home.replaceAll('\\', '/')]);
  let out = text;
  for (const variant of [...variants].sort((a, b) => b.length - a.length)) {
    const escaped = variant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`${escaped}(?![\\w.-])`, windows ? 'gi' : 'g'), (match) => `${match.slice(0, match.length - user.length)}<user>`);
  }
  return { text: out, changed: out !== text };
}

/**
 * What a path is on this host: 'dir', 'file' or 'missing'; undefined when it cannot tell
 * without waiting on the network or without the right to look.
 */
export function pathKindOnHost(value, target) {
  if (target === 'windows') {
    const s = value.replace(/\//g, '\\');
    if (/^\\\\(?![?.]\\)/.test(s) || /^\\\\\?\\UNC\\/i.test(s)) return undefined;
    if (!isWindowsFullyQualified(value)) return undefined;
  } else if (!value.startsWith('/')) {
    return undefined;
  }
  try {
    return statSync(value).isDirectory() ? 'dir' : 'file';
  } catch (error) {
    return ['ENOENT', 'ENOTDIR'].includes(error.code) ? 'missing' : undefined;
  }
}

/** The JSON schema check of scripts/lib/configs.mjs, or null when its dependencies are not installed. */
export async function loadSchemaCheck() {
  try {
    const configs = await import(pathToFileURL(path.join(ROOT, 'scripts', 'lib', 'configs.mjs')).href);
    const validators = configs.loadValidators(ROOT);
    return (text, phase) => configs.requestFailures(text, validators, phase ?? undefined);
  } catch (error) {
    if (error.code === 'ERR_MODULE_NOT_FOUND') return null;
    throw error;
  }
}

/** Checks one request text. `schema` is the function from loadSchemaCheck, or null. */
export function checkText(text, { file = null, phase = null, os: target = null, backend = null, lang = 'en', pathCheck = true, host = hostOs(), schema = null, pathKind = pathKindOnHost } = {}) {
  const report = { file, phase, lang, json: null, schema: null, context: null, paths: null, findings: [] };
  let request;
  try {
    request = JSON.parse(text);
  } catch (error) {
    report.json = { ok: false, reason: 'parse', message: error.message };
    return report;
  }
  if (request === null || typeof request !== 'object' || Array.isArray(request)) {
    report.json = { ok: false, reason: 'object' };
    return report;
  }
  report.json = { ok: true };
  if (schema) {
    const failures = schema(text, phase);
    report.schema = { checked: true, version: request.version ?? null, failures };
  } else {
    report.schema = { checked: false, version: request.version ?? null, failures: [] };
  }
  const options = { os: target ?? undefined, backend: backend ?? undefined, phase, hostOs: host ?? undefined, lang };
  const context = resolveContext(request, options);
  if (!pathCheck) report.paths = { checked: false, reason: 'off' };
  else if (!context.os || context.os !== host) report.paths = { checked: false, reason: 'other', target: context.os, host };
  else report.paths = { checked: true };
  const result = lint(request, { ...options, ...(report.paths.checked ? { pathKind: (value) => pathKind(value, context.os) } : {}) });
  report.context = result.context;
  report.findings = result.findings;
  return report;
}

export function hasErrors(report) {
  return report.json?.ok === false || report.schema?.failures.length > 0 || report.findings.some((f) => f.severity === 'error');
}

function targetLine(report, t) {
  const c = report.context;
  if (!c?.os && !c?.backend) return t.unknownTarget;
  const osPart = c.os ? `${OS_LABEL[c.os]}${c.osFrom && c.osFrom !== 'option' ? t.paren(t.from[c.osFrom]) : ''}` : '?';
  if (!c.backend) return `${osPart}${t.semicolon}${t.noBackend}`;
  const from = c.backendFrom ? t.paren(t.from[c.backendFrom]) : '';
  return `${osPart}${t.comma}${BACKEND_LABEL[c.backend] ?? c.backend}${from}`;
}

/** The severity sections of a report, as Markdown lines. */
export function formatFindings(findings, lang = 'en') {
  const t = TEXT[lang] ?? TEXT.en;
  const out = [];
  for (const severity of ['error', 'warning', 'note']) {
    const items = findings.filter((f) => f.severity === severity);
    if (items.length === 0) continue;
    out.push('', `### ${t.heading[severity]}`, '');
    items.forEach((f, i) => {
      out.push(`${i + 1}. \`${f.id}\` — \`${f.at}\`${t.paren(t.evidence[f.evidence])}`);
      out.push(`   ${f.message}`);
      if (f.docs.length > 0) out.push(`   - ${t.guide}${t.sep}${f.docs.join(t.comma)}`);
      if (f.source) out.push(`   - ${t.source}${t.sep}${f.source}`);
    });
  }
  return out;
}

/** The note that explains `<user>`, added when redactHome changed a report. */
export function userNote(lang = 'en') {
  return (TEXT[lang] ?? TEXT.en).user;
}

/** Formats one or more reports as Markdown in their language. */
export function formatReports(reports, lang = 'en') {
  const t = TEXT[lang] ?? TEXT.en;
  const out = [`# ${t.title}`];
  for (const report of reports) {
    out.push('', `## ${report.file ?? '(stdin)'}`, '');
    if (report.json?.ok === false) {
      out.push(report.json.reason === 'parse' ? t.notJson(report.json.message) : t.notObject);
      continue;
    }
    out.push(`- ${t.target}${t.sep}${targetLine(report, t)}`);
    out.push(`- ${t.phase}${t.sep}${report.phase ?? t.oneShot}`);
    const s = report.schema;
    out.push(`- ${t.schema}${t.sep}${!s.checked ? t.schemaSkipped : s.failures.length === 0 ? t.schemaPass(s.version) : `${t.schemaFail}${t.sep}${s.failures.join('; ')}`}`);
    const p = report.paths;
    out.push(`- ${t.paths}${t.sep}${p.checked ? t.pathsChecked : p.reason === 'off' ? t.pathsOff : t.pathsOther(OS_LABEL[p.target] ?? '?', OS_LABEL[p.host] ?? '?')}`);
    const count = (severity) => report.findings.filter((f) => f.severity === severity).length;
    out.push('', t.counts(count('error') + (s.failures.length > 0 ? 1 : 0), count('warning'), count('note')));
    if (report.findings.length === 0) {
      out.push('', t.none);
      continue;
    }
    out.push(...formatFindings(report.findings, lang));
  }
  out.push('', t.footer);
  return `${out.join('\n')}\n`;
}

function parseArgs(argv) {
  const args = { files: [], phase: null, os: null, backend: null, lang: 'en', json: false, pathCheck: true, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      if (i + 1 >= argv.length) throw new Error(`${arg} needs a value`);
      return argv[++i];
    };
    if (arg === '--phase') args.phase = value();
    else if (arg === '--os') args.os = value();
    else if (arg === '--backend') args.backend = value();
    else if (arg === '--lang') args.lang = value();
    else if (arg === '--json') args.json = true;
    else if (arg === '--no-path-check') args.pathCheck = false;
    else if (arg === '--help' || arg === '-h') args.help = true;
    else if (arg.startsWith('--')) throw new Error(`unknown argument: ${arg}`);
    else args.files.push(arg);
  }
  if (!['en', 'ja'].includes(args.lang)) throw new Error('--lang must be en or ja');
  if (args.os && !OS_NAMES.includes(args.os)) throw new Error(`--os must be ${OS_NAMES.join(', ')}`);
  if (args.phase && !FILE_PHASES.includes(args.phase)) throw new Error(`--phase must be one of ${FILE_PHASES.join(', ')}`);
  if (args.backend && !BACKENDS.includes(args.backend)) throw new Error(`--backend must be one of ${BACKENDS.join(', ')}`);
  if (!args.help && args.files.length === 0) throw new Error('give at least one request file');
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('Usage: node check.mjs <file>... [--phase <phase>] [--os windows|linux|macos] [--backend <name>] [--lang en|ja] [--json] [--no-path-check]');
    return 0;
  }
  const schema = await loadSchemaCheck();
  const reports = args.files.map((file) => {
    let text;
    try {
      text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    } catch (error) {
      throw new Error(`cannot read ${file}: ${error.code ?? error.message}`);
    }
    return checkText(text, { ...args, file, phase: args.phase ?? phaseFromName(file), schema });
  });
  const rendered = args.json ? `${JSON.stringify({ reports, errors: reports.filter(hasErrors).length }, null, 2)}\n` : formatReports(reports, args.lang);
  const { text, changed } = redactHome(rendered);
  process.stdout.write(changed && !args.json ? `${text}\n${userNote(args.lang)}\n` : text);
  return reports.some(hasErrors) ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  main().then((code) => {
    process.exitCode = code;
  }, (error) => {
    console.error(`check: ${error.message}`);
    process.exitCode = 2;
  });
}
