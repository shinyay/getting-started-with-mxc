#!/usr/bin/env node
// mxc-lab-readiness: which labs of this guide can run on this host, and what the others still need.
//
//   node readiness.mjs [--lab <ID>]... [--sdk typescript,csharp,rust] [--probe] [--lang en|ja] [--json]
//
// It only reads the host (host-facts.mjs). It changes nothing, needs no administrator rights,
// never runs wsb.exe, and never prints a user name, a computer name, a profile path or the value
// of a policy. `--probe` also asks MXC's executor, which starts no workload.
// Exit codes: 0 when every selected lab that runs on this OS is ready or needs only a check,
// 1 when one needs setup, 2 for a wrong argument.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectFacts, MXC_VERSION, redact } from './host-facts.mjs';
import { DOCS, LABELS, PROBE_COMMAND, message, runCheck, worst } from './checks.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..', '..', '..', '..');
export const LANGS = ['typescript', 'csharp', 'rust'];
export const LANG_NAMES = { typescript: 'TypeScript', csharp: 'C#', rust: 'Rust' };
const LANG_ALIASES = { typescript: 'typescript', ts: 'typescript', node: 'typescript', csharp: 'csharp', 'c#': 'csharp', cs: 'csharp', dotnet: 'csharp', rust: 'rust', rs: 'rust' };
const HOST_NAMES = { windows: 'Windows', linux: 'Linux' };
const LANGUAGE_STATE = { missing: 'setup', unknown: 'check' };

export class UsageError extends Error {}

export function loadCatalog(file = path.join(HERE, 'labs.json')) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

/** The checks of one language in a lab: the standard ones, then the lab's own for that language, then its `all`. */
export function languageSpecs(catalog, lab, lang) {
  const specs = catalog.standardSdk[lang].map((spec) => ({ ...spec, standard: true }));
  for (const spec of lab.sdk?.[lang] ?? []) {
    const index = specs.findIndex((s) => s.check === spec.check);
    if (index >= 0) specs[index] = { ...spec };
    else specs.push({ ...spec });
  }
  for (const spec of lab.sdk?.all ?? []) {
    if (!specs.some((s) => s.check === spec.check)) specs.push({ ...spec });
  }
  return specs;
}

function languageResult(specs, facts) {
  const checks = specs.map((spec) => ({ ...runCheck(spec, facts), standard: Boolean(spec.standard) })).filter((r) => r.state !== 'na');
  return { state: LANGUAGE_STATE[worst(checks.map((r) => r.state))] ?? 'ready', checks };
}

/** The result of one lab: setup, check, ready, or other-host when it does not run on this OS. */
export function evaluateLab(catalog, lab, facts, { sdks = LANGS } = {}) {
  const host = facts.os;
  const base = { id: lab.id, folder: lab.folder };
  if (!lab.hosts[host]) return { ...base, status: 'other-host', hosts: Object.keys(lab.hosts) };
  const checks = lab.hosts[host].map((spec) => runCheck(spec, facts)).filter((r) => r.state !== 'na');
  const optional = (lab.optional ?? []).filter((spec) => !spec.host || spec.host === host)
    .map((spec) => ({ ...runCheck(spec, facts), for: spec.for })).filter((r) => r.state !== 'na');
  const languages = lab.sdk
    ? Object.fromEntries(sdks.map((lang) => [lang, languageResult(languageSpecs(catalog, lab, lang), facts)]))
    : null;
  // Languages decide the result only when the lab is a program in three languages, not when one step uses them.
  const decisive = languages && !lab.sdkFor ? Object.values(languages).map((l) => l.state) : null;
  const hostState = worst(checks.map((r) => r.state));
  let status = 'ready';
  if (hostState === 'missing' || (decisive && !decisive.some((s) => s !== 'setup'))) status = 'setup';
  else if (hostState === 'unknown' || (decisive && !decisive.includes('ready'))) status = 'check';
  return {
    ...base,
    status,
    checks,
    optional,
    languages,
    languagesFor: lab.sdkFor ?? null,
    notes: (lab.notes ?? []).filter((note) => !note.host || note.host === host),
  };
}

/** Everything that the report shows, without text. */
export function evaluate(catalog, facts, { labs = null, sdks = LANGS } = {}) {
  const selected = labs ? catalog.labs.filter((lab) => labs.includes(lab.id)) : catalog.labs;
  const languages = Object.fromEntries(sdks.map((lang) => [lang, languageResult(catalog.standardSdk[lang], facts)]));
  return { languages, labs: selected.map((lab) => evaluateLab(catalog, lab, facts, { sdks })) };
}

export const exitCode = (result) => (result.labs.some((lab) => lab.status === 'setup') ? 1 : 0);

const TEXT = {
  en: {
    title: `MXC lab readiness (MXC v${MXC_VERSION})`,
    host: 'Host',
    probe: 'Probe',
    probeNotRun: (command) => `not run. Add \`--probe\` to ask \`${command}\`, which starts no workload.`,
    probeRan: (command) => `\`${command}\` answered.`,
    probeFailed: (command) => `\`${command}\` gave no answer; see the items below.`,
    windowsHost: (h) => `Windows ${h.edition ?? ''} ${h.release ?? ''}, build ${h.build}, ${h.arch}`.replace(/\s+/g, ' '),
    linuxHost: (h) => `${h.name} ${h.version}${h.wsl ? ' (WSL)' : ''}, kernel ${h.kernel}, ${h.arch}`,
    otherHost: (h) => `${h.os}, ${h.arch}`,
    macos: "This guide's labs run on Windows and Linux. On macOS, read the guides: docs/en/architecture/08-macos-seatbelt.md.",
    languages: 'Languages',
    languagesIntro: 'The labs that run a program in TypeScript, C# and Rust need these tools, besides their own prerequisites.',
    labs: 'Labs',
    table: ['Lab', 'Result', 'Ready languages'],
    none: '-',
    details: 'Details',
    detailsNone: 'Every lab that runs on this host is ready.',
    otherOs: (hosts) => `Other OS (${hosts})`,
    optional: (text) => `Optional, ${text}:`,
    languagesOf: 'Languages:',
    languagesFor: (text) => `Languages, ${text}:`,
    seeAbove: ' (see Languages above)',
    note: 'Note',
    see: 'See',
    prerequisites: 'Prerequisites',
    sep: ': ',
    list: ', ',
  },
  ja: {
    title: `MXC のラボの準備状況（MXC v${MXC_VERSION}）`,
    host: 'ホスト',
    probe: 'プローブ',
    probeNotRun: (command) => `実行していません。\`--probe\` を付けると、\`${command}\` に確かめます（ワークロードは起動しません）。`,
    probeRan: (command) => `\`${command}\` から結果を得ました。`,
    probeFailed: (command) => `\`${command}\` から結果を得られませんでした。下の項目を見てください。`,
    windowsHost: (h) => `Windows ${h.edition ?? ''} ${h.release ?? ''}、ビルド ${h.build}、${h.arch}`.replace(/ +/g, ' ').replace(/ 、/g, '、'),
    linuxHost: (h) => `${h.name} ${h.version}${h.wsl ? '（WSL）' : ''}、カーネル ${h.kernel}、${h.arch}`,
    otherHost: (h) => `${h.os}、${h.arch}`,
    macos: 'このガイドのラボは Windows と Linux で動きます。macOS では解説を読んでください：docs/ja/architecture/08-macos-seatbelt.md',
    languages: '言語',
    languagesIntro: 'TypeScript、C#、Rust でプログラムを動かすラボには、それぞれの前提条件に加えて、次のツールが必要です。',
    labs: 'ラボ',
    table: ['ラボ', '結果', '準備ができた言語'],
    none: '-',
    details: '詳細',
    detailsNone: 'このホストで動くラボは、すべて準備ができています。',
    otherOs: (hosts) => `ほかの OS 向け（${hosts}）`,
    optional: (text) => `任意（${text}）：`,
    languagesOf: '言語：',
    languagesFor: (text) => `言語（${text}）：`,
    seeAbove: '（上の「言語」を参照）',
    note: '注記',
    see: '参照',
    prerequisites: '前提条件',
    sep: '：',
    list: '、',
  },
};
const STATUS = {
  en: { ready: 'Ready', check: 'Check', setup: 'Needs setup' },
  ja: { ready: '準備完了', check: '要確認', setup: '準備が必要' },
};
const MARKS = {
  en: { ok: 'OK', warn: 'Warning', unknown: 'Check', missing: 'Missing' },
  ja: { ok: 'OK', warn: '注意', unknown: '要確認', missing: '不足' },
};

/** The link for a doc key or `lab:<ID>`, relative to the root of this repository. */
export function docLink(key, lang, catalog) {
  if (key.startsWith('lab:')) {
    const lab = catalog.labs.find((l) => l.id === key.slice(4));
    return lab ? labLink(lab, lang) : null;
  }
  return DOCS[key]?.[lang === 'ja' ? 1 : 0] ?? null;
}
const labLink = (lab, lang) => (lang === 'ja'
  ? `workshops/${lab.folder}/README.ja.md#前提条件`
  : `workshops/${lab.folder}/README.md#prerequisites`);

/** The title of a lab from the first line of its README, such as `L100-01 Run MXC without code`. */
export function labTitle(lab, lang, root = ROOT) {
  try {
    const first = readFileSync(path.join(root, 'workshops', lab.folder, lang === 'ja' ? 'README.ja.md' : 'README.md'), 'utf8').split(/\r?\n/, 1)[0];
    return first.replace(/^#\s+/, '').trim() || lab.id;
  } catch {
    return lab.id;
  }
}

export function hostLine(facts, lang) {
  const t = TEXT[lang];
  if (facts.os === 'windows' && facts.windows?.build) {
    const b = facts.windows.build;
    return t.windowsHost({ edition: b.edition, release: b.release, build: b.ubr == null ? b.current : `${b.current}.${b.ubr}`, arch: facts.arch });
  }
  if (facts.os === 'linux' && facts.linux) {
    const l = facts.linux;
    return t.linuxHost({ name: l.distro.name ?? l.distro.id ?? 'Linux', version: l.distro.version ?? '', wsl: l.wsl, kernel: l.kernel, arch: facts.arch });
  }
  return t.otherHost({ os: facts.os, arch: facts.arch });
}

const itemLine = (it, lang, indent) => `${indent}[${MARKS[lang][it.state]}] ${LABELS[lang][it.check]}${TEXT[lang].sep}${message(it, lang)}`;
const notOk = (result) => result.items.filter((it) => it.state !== 'ok' && it.state !== 'na');

function seeLines(items, lang, catalog, indent, exclude = null) {
  const links = [...new Set(items.flatMap((it) => it.docs.map((key) => docLink(key, lang, catalog))).filter(Boolean))]
    .filter((link) => link !== exclude);
  return links.length ? [`${indent}${TEXT[lang].see}${TEXT[lang].sep}${links.join(TEXT[lang].list)}`] : [];
}

function languagesBlock(result, lang, catalog) {
  const t = TEXT[lang];
  const lines = [t.languages, t.languagesIntro];
  for (const [name, value] of Object.entries(result.languages)) {
    lines.push(`- ${LANG_NAMES[name]}${t.sep}${STATUS[lang][value.state]}`);
    const items = value.checks.flatMap((r) => r.items).filter((it) => it.state !== 'na');
    lines.push(...items.map((it) => itemLine(it, lang, '  ')));
    lines.push(...seeLines(items.filter((it) => it.state !== 'ok'), lang, catalog, '  '));
  }
  return lines;
}

function labTable(result, lang, titles) {
  const t = TEXT[lang];
  const rows = result.labs.map((lab) => {
    const outcome = lab.status === 'other-host' ? t.otherOs(lab.hosts.map((h) => HOST_NAMES[h] ?? h).join(', ')) : STATUS[lang][lab.status];
    const ready = lab.languages ? Object.entries(lab.languages).filter(([, l]) => l.state === 'ready').map(([name]) => LANG_NAMES[name]) : [];
    const languages = lab.status === 'other-host' || !lab.languages ? t.none : ready.join(', ') || t.none;
    return `| ${titles[lab.id]} | ${outcome} | ${languages} |`;
  });
  return [t.labs, `| ${t.table.join(' | ')} |`, '|---|---|---|', ...rows];
}

function labDetails(lab, lang, catalog, title) {
  const t = TEXT[lang];
  const lines = [`${title}${t.sep}${STATUS[lang][lab.status]}`];
  const shown = [];
  for (const result of lab.checks) {
    lines.push(...result.items.map((it) => itemLine(it, lang, '  ')));
    shown.push(...notOk(result));
  }
  const byFor = new Map();
  for (const result of lab.optional) {
    const key = result.for?.[lang] ?? '';
    byFor.set(key, [...(byFor.get(key) ?? []), result]);
  }
  for (const [forText, results] of byFor) {
    lines.push(`  ${t.optional(forText)}`);
    for (const result of results) lines.push(...result.items.map((it) => itemLine(it, lang, '    ')));
    shown.push(...results.flatMap(notOk));
  }
  if (lab.languages) {
    lines.push(`  ${lab.languagesFor ? t.languagesFor(lab.languagesFor[lang]) : t.languagesOf}`);
    for (const [name, value] of Object.entries(lab.languages)) {
      const standardProblem = value.checks.some((r) => r.standard && r.state !== 'ok');
      lines.push(`  - ${LANG_NAMES[name]}${t.sep}${STATUS[lang][value.state]}${standardProblem ? t.seeAbove : ''}`);
      const own = value.checks.filter((r) => !r.standard).flatMap(notOk);
      lines.push(...own.map((it) => itemLine(it, lang, '    ')));
      shown.push(...own);
    }
  }
  for (const note of lab.notes) lines.push(`  ${t.note}${t.sep}${note[lang]}`);
  const own = labLink(lab, lang);
  lines.push(...seeLines(shown, lang, catalog, '  ', own));
  lines.push(`  ${t.prerequisites}${t.sep}${own}`);
  return lines;
}

const needsDetails = (lab, all) => lab.status !== 'other-host'
  && (all || lab.status !== 'ready' || lab.checks.some((r) => r.state === 'warn'));

/** The report as text, in English or Japanese. */
export function formatText(facts, result, { lang = 'en', catalog, all = false, root = ROOT } = {}) {
  const t = TEXT[lang];
  const titles = Object.fromEntries(result.labs.map((lab) => [lab.id, labTitle(catalog.labs.find((l) => l.id === lab.id), lang, root)]));
  const probe = facts.mxc?.probe;
  const command = PROBE_COMMAND[facts.os];
  const lines = [t.title, '', `${t.host}${t.sep}${hostLine(facts, lang)}`];
  if (command) lines.push(`${t.probe}${t.sep}${!probe ? t.probeNotRun(command) : probe.ok ? t.probeRan(command) : t.probeFailed(command)}`);
  if (facts.os !== 'windows' && facts.os !== 'linux') {
    lines.push('', t.macos, '', ...labTable(result, lang, titles));
    return redact(lines.join('\n'), { names: false });
  }
  lines.push('', ...languagesBlock(result, lang, catalog), '', ...labTable(result, lang, titles), '', t.details);
  const detailed = result.labs.filter((lab) => needsDetails(lab, all));
  if (!detailed.length) lines.push(t.detailsNone);
  for (const lab of detailed) lines.push('', ...labDetails(lab, lang, catalog, titles[lab.id]));
  return redact(lines.join('\n'), { names: false });
}

/** The report as JSON: the facts, and each item with its text and links. */
export function formatJson(facts, result, { lang = 'en', catalog }) {
  const items = (r) => r.items.filter((it) => it.state !== 'na').map((it) => ({
    check: it.check, state: it.state, key: it.key, text: message(it, lang), docs: it.docs.map((key) => docLink(key, lang, catalog)).filter(Boolean),
  }));
  const checks = (list) => list.map((r) => ({ check: r.check, state: r.state, items: items(r), ...(r.for ? { for: r.for[lang] } : {}) }));
  const languages = (map) => (map ? Object.fromEntries(Object.entries(map).map(([name, value]) => [name, { state: value.state, checks: checks(value.checks) }])) : null);
  const out = {
    mxcVersion: MXC_VERSION,
    lang,
    host: hostLine(facts, lang),
    facts,
    languages: languages(result.languages),
    labs: result.labs.map((lab) => (lab.status === 'other-host'
      ? { id: lab.id, status: lab.status, hosts: lab.hosts }
      : {
        id: lab.id,
        status: lab.status,
        prerequisites: labLink(lab, lang),
        checks: checks(lab.checks),
        optional: checks(lab.optional),
        languages: languages(lab.languages),
        ...(lab.languagesFor ? { languagesFor: lab.languagesFor[lang] } : {}),
        notes: lab.notes.map((note) => note[lang]),
      })),
  };
  return redact(JSON.stringify(out, null, 2), { names: false });
}

export function parseArgs(argv, catalog) {
  const opts = { labs: [], sdks: [...LANGS], probe: false, lang: 'en', json: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const [flag, inline] = argv[i].startsWith('--') && argv[i].includes('=') ? argv[i].split(/=(.*)/s, 2) : [argv[i], undefined];
    const value = () => {
      const v = inline ?? argv[++i];
      if (v === undefined || v === '') throw new UsageError(`${flag} needs a value.`);
      return v;
    };
    if (flag === '--lab') opts.labs.push(...value().split(',').map((s) => s.trim()).filter(Boolean));
    else if (flag === '--sdk') opts.sdks = value().split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    else if (flag === '--lang') opts.lang = value().toLowerCase();
    else if (flag === '--probe' && inline === undefined) opts.probe = true;
    else if (flag === '--json' && inline === undefined) opts.json = true;
    else if ((flag === '--help' || flag === '-h') && inline === undefined) opts.help = true;
    else throw new UsageError(`Unknown argument: ${argv[i]}`);
  }
  if (!['en', 'ja'].includes(opts.lang)) throw new UsageError(`--lang takes en or ja, not ${opts.lang}.`);
  const sdks = opts.sdks.map((s) => LANG_ALIASES[s]);
  const wrong = opts.sdks.filter((s, i) => !sdks[i]);
  if (wrong.length || !sdks.length) throw new UsageError(`--sdk takes typescript, csharp and rust, not ${wrong.join(', ') || 'nothing'}.`);
  opts.sdks = LANGS.filter((lang) => sdks.includes(lang));
  const ids = catalog.labs.map((lab) => lab.id);
  const labs = opts.labs.map((wanted) => ids.find((id) => id.toLowerCase() === wanted.toLowerCase()) ?? catalog.labs.find((lab) => lab.folder.toLowerCase() === wanted.toLowerCase())?.id);
  const unknown = opts.labs.filter((wanted, i) => !labs[i]);
  if (unknown.length) throw new UsageError(`Unknown lab: ${unknown.join(', ')}. The labs are ${ids.join(', ')}.`);
  opts.labs = labs.length ? [...new Set(labs)] : null;
  return opts;
}

const HELP = `Usage: node readiness.mjs [--lab <ID>]... [--sdk typescript,csharp,rust] [--probe] [--lang en|ja] [--json]

Checks which labs of this guide can run on this host, and what the others still need.
It only reads the host and changes nothing.

  --lab <ID>    Only this lab, with all its details (repeat, or separate with commas)
  --sdk <list>  The languages that you will use (default: all three)
  --probe       Also ask MXC's executor (wxc-exec.exe --probe, lxc-exec --available-backends),
                which starts no workload
  --lang en|ja  The language of the report (default: en)
  --json        JSON instead of text

Exit codes: 0 ready or check, 1 a selected lab needs setup, 2 a wrong argument.`;

export function main(argv = process.argv.slice(2), { collect = collectFacts, write = (s) => process.stdout.write(s), writeError = (s) => process.stderr.write(s), root = ROOT } = {}) {
  const catalog = loadCatalog();
  let opts;
  try {
    opts = parseArgs(argv, catalog);
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    writeError(`${error.message}\n\n${HELP}\n`);
    return 2;
  }
  if (opts.help) {
    write(`${HELP}\n`);
    return 0;
  }
  const facts = collect({ probe: opts.probe });
  const result = evaluate(catalog, facts, { labs: opts.labs, sdks: opts.sdks });
  write(`${opts.json
    ? formatJson(facts, result, { lang: opts.lang, catalog })
    : formatText(facts, result, { lang: opts.lang, catalog, all: Boolean(opts.labs), root })}\n`);
  return exitCode(result);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
