import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { parseMarkdown } from '../../../../../scripts/lib/markdown.mjs';
import {
  DOC_LINKS,
  EVIDENCE,
  RULES,
  SEVERITIES,
  classifyGrant,
  docLink,
  holdsGitHubToken,
  isBelow,
  lint,
  looksLikeSecretName,
  normalizePath,
  parseCidr,
  parseProxy,
  programStartedByCmd,
  programsIn,
  resolveContext,
} from '../lint.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..', '..', '..');
const SCRIPTS = path.resolve(import.meta.dirname, '..');
const ORACLE = JSON.parse(readFileSync(path.join(import.meta.dirname, 'fixtures', 'oracle.json'), 'utf8'));

// The refusals that each lab saw, by config file under workshops/. Every other config is accepted.
const LAB_ERRORS = {
  'L100-01-run-with-wxc-exec/configs/relative-path.json': ['pc-path-not-fully-qualified'],
  'L200-03-ui-policy/configs/wslc-ui.json': ['ui-refused'],
  'L200-05-pre-run-checks/configs/linux/dot-dot.json': ['dotdot-segment'],
  'L200-05-pre-run-checks/configs/windows/env-without-systemroot.json': ['pc-env-required'],
  'L200-05-pre-run-checks/configs/windows/relative-path.json': ['pc-path-not-fully-qualified'],
  'L200-05-pre-run-checks/configs/windows/wslc-nested-deny.provision.json': ['denied-overlaps-grant'],
  'L400-07-windows-sandbox/configs/file.provision.json': ['grant-is-file'],
  'L400-07-windows-sandbox/configs/network.exec.json': ['network-refused'],
  'L400-07-windows-sandbox/configs/refuse-both.json': ['same-path-ro-rw'],
  'L400-07-windows-sandbox/configs/refuse-denied-inside.json': ['denied-overlaps-grant'],
  'L400-07-windows-sandbox/configs/refuse-file.json': ['grant-is-file'],
  'L400-07-windows-sandbox/configs/refuse-missing.json': ['missing-path'],
  'L400-07-windows-sandbox/configs/refuse-nested.json': ['nested-grants'],
  'L400-07-windows-sandbox/configs/refuse-network.json': ['network-refused'],
  'L400-08-microvm-hyperlight/configs/hl-cwd.json': ['hyperlight-cwd'],
  'L400-08-microvm-hyperlight/configs/hl-denied-inside.json': ['denied-overlaps-grant'],
  'L400-08-microvm-hyperlight/configs/hl-network.json': ['network-refused'],
  'L400-08-microvm-hyperlight/configs/network.exec.json': ['network-after-provision'],
  'L400-08-microvm-hyperlight/configs/refuse-cwd.json': ['microvm-cwd-guest-path'],
  'L400-08-microvm-hyperlight/configs/refuse-env.json': ['env-needs-inherit'],
  'L400-08-microvm-hyperlight/configs/refuse-icmp.json': ['microvm-icmp'],
  'L400-08-microvm-hyperlight/configs/refuse-missing.json': ['missing-path'],
  'L400-08-microvm-hyperlight/configs/refuse-proxy-53.json': ['microvm-proxy'],
  'L400-08-microvm-hyperlight/configs/refuse-proxy-alone.json': ['microvm-proxy'],
  'L400-08-microvm-hyperlight/configs/refuse-proxy-env.json': ['microvm-proxy-env'],
  'L400-08-microvm-hyperlight/configs/refuse-relative.json': ['microvm-path-not-absolute'],
  'L400-08-microvm-hyperlight/configs/refuse-ro-in-rw.json': ['nested-grants'],
  'L400-08-microvm-hyperlight/configs/refuse-timeout.json': ['microvm-timeout-max'],
  'L400-08-microvm-hyperlight/configs/refuse-ui.json': ['ui-refused'],
};
// Lifecycle files without `containment` belong to the lab's backend.
const LAB_BACKEND = {
  'L300-02-isolation-session': 'isolation_session',
  'L300-03-wslc': 'wslc',
  'L400-07-windows-sandbox': 'windows_sandbox',
  'L400-08-microvm-hyperlight': 'microvm',
};
// The host as the labs set it up: their folders exist, except the ones that they leave out on purpose.
const HOST = {
  'C:\\mxc-lab-wsb\\inputs\\hello.txt': 'file',
  'C:\\mxc-lab-wsb\\missing': 'missing',
  'C:\\mxc-lab-nvx\\does-not-exist': 'missing',
};
const PHASE = /\.(provision|start|exec|stop|deprovision)\.json$/;

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const file = path.join(dir, name);
    return statSync(file).isDirectory() ? walk(file) : file.endsWith('.json') ? [file] : [];
  });
}

function labConfigs() {
  const out = [];
  const workshops = path.join(ROOT, 'workshops');
  for (const lab of readdirSync(workshops)) {
    const dir = path.join(workshops, lab, 'configs');
    if (!existsSync(dir)) continue;
    for (const file of walk(dir)) {
      const name = path.relative(workshops, file).replaceAll('\\', '/');
      if (name.endsWith('.invalid.json')) continue;
      const phase = PHASE.exec(name)?.[1] ?? null;
      const request = JSON.parse(readFileSync(file, 'utf8'));
      const os = name.includes('/configs/linux/') ? 'linux' : 'windows';
      const options = { phase, os, hostOs: os, pathKind: (p) => HOST[p] ?? 'dir' };
      if (phase && phase !== 'provision' && request.containment === undefined) options.backend = LAB_BACKEND[lab];
      out.push({ name, request, options });
    }
  }
  return out;
}

function recipes(lang) {
  const doc = parseMarkdown(readFileSync(path.join(ROOT, `docs/${lang}/09-policy-cookbook.md`), 'utf8'));
  return doc.fences.filter((f) => f.lang === 'json').flatMap((f) => {
    let request;
    try {
      request = JSON.parse(f.content);
    } catch {
      return [];
    }
    if (!request.version) return [];
    const phase = /phase=(\w+)/.exec(f.marker ?? '')?.[1] ?? null;
    const os = ['bubblewrap', 'lxc'].includes(request.containment) ? 'linux' : 'windows';
    return [{ name: `09-policy-cookbook (${lang}) L${f.line}`, request, options: { phase, hostOs: os } }];
  });
}

const LABS = labConfigs();
const ORACLE_CASES = ORACLE.cases.map((c) => ({ name: `oracle ${c.os}/${c.name}`, request: c.request, options: { os: c.os, hostOs: c.os } }));
const RECIPES = [...recipes('en'), ...recipes('ja')];

// Requests for the rules and kinds that no lab, oracle case or recipe triggers.
const W = 'C:\\work';
const onWindows = { os: 'windows', hostOs: 'windows' };
const pc = (extra = {}) => ({
  version: '1.0.0', containment: 'processcontainer', filesystem: { readwritePaths: [W] },
  process: { commandLine: 'cmd.exe /c echo hi', cwd: W, timeout: 30000 }, network: { egress: { default: 'deny' } }, ...extra,
});
const bwrap = (extra = {}) => ({
  version: '1.0.0', containment: 'bubblewrap', filesystem: { readwritePaths: ['/work'] },
  process: { commandLine: '/bin/echo hi', cwd: '/work', timeout: 30000 }, network: { egress: { default: 'deny' } }, ...extra,
});
const wslc = (extra = {}) => ({
  version: '1.0.0', containment: 'wslc', process: { commandLine: '/bin/echo hi', timeout: 30000 },
  network: { egress: { default: 'deny' } }, ...extra,
});
const isolation = (extra = {}) => ({
  version: '1.0.0', containment: 'isolation_session', process: { commandLine: 'cmd.exe /c echo hi', timeout: 30000 }, ...extra,
});
// Shaped like a GitHub token, built at run time so that no token-shaped text is in the source.
const fakeToken = () => ['ghp', 'A1b2C3d4'.repeat(5)].join('_');
const INLINE = [
  { name: 'fallback', request: pc({ fallback: { allowDaclMutation: true } }), options: onWindows, expect: ['fallback-ignored'] },
  { name: 'enumerate and grant', request: pc({ processContainer: { filesystem: { enumeratePaths: [W] } } }), options: onWindows, expect: ['same-path-enumerate'] },
  { name: 'denied and enumerate', request: pc({ filesystem: { deniedPaths: ['C:\\idx'] }, processContainer: { filesystem: { enumeratePaths: ['C:\\idx'] } } }), options: onWindows, expect: ['same-path-denied-and-granted'] },
  { name: 'denied, other spelling', request: pc({ filesystem: { readwritePaths: [W], deniedPaths: ['c:\\WORK'] } }), options: onWindows, expect: ['same-path-denied-and-granted'] },
  { name: 'cwd missing', request: bwrap(), options: { os: 'linux', hostOs: 'linux', pathKind: () => 'missing' }, expect: ['cwd-missing', 'missing-path'] },
  { name: 'ro and rw, other spelling', request: bwrap({ filesystem: { readonlyPaths: ['/work'], readwritePaths: ['/work/'] } }), options: { os: 'linux', hostOs: 'linux' }, expect: ['same-path-ro-rw'] },
  { name: 'denied, other spelling (bwrap)', request: bwrap({ filesystem: { readwritePaths: ['/work'], deniedPaths: ['/work/'] } }), options: { os: 'linux', hostOs: 'linux' }, expect: ['same-path-denied-and-granted'] },
  {
    name: 'secrets', options: onWindows, expect: ['env-secret-name', 'token-in-request'],
    request: pc({ process: { commandLine: `cmd.exe /c echo ${fakeToken()}`, cwd: W, timeout: 30000, env: ['SYSTEMROOT=C:\\WINDOWS', 'LOCALAPPDATA=C:\\AppData', `GITHUB_TOKEN=${fakeToken()}`] } }),
  },
  { name: 'ui blocks git', request: pc({ process: { commandLine: 'cmd.exe /c git status', cwd: W, timeout: 30000 } }), options: onWindows, expect: ['pc-ui-blocks-program'] },
  { name: 'wslc proxy, other loopback', request: wslc({ runtimeConfig: { networkProxy: 'http://127.0.0.2:8080' } }), options: onWindows, expect: ['wslc-proxy-address'] },
  { name: 'wslc proxy, ipv6', request: wslc({ runtimeConfig: { networkProxy: 'http://[::1]:8080' } }), options: onWindows, expect: ['wslc-proxy-address'] },
  { name: 'wslc proxy, https', request: wslc({ runtimeConfig: { networkProxy: 'https://127.0.0.1:8443' } }), options: onWindows, expect: ['wslc-proxy-address'] },
  { name: 'wslc proxy, port 53', request: wslc({ runtimeConfig: { networkProxy: 'http://127.0.0.1:53' } }), options: onWindows, expect: ['wslc-proxy-address'] },
  {
    name: 'wslc proxy, bridged', options: onWindows, expect: ['proxy-not-enforced'],
    request: wslc({ network: { egress: { default: 'allow' }, ingress: { default: 'allow', hostLoopback: 'allow' } }, runtimeConfig: { networkProxy: 'http://127.0.0.1:8080' } }),
  },
  { name: 'wslc target', request: wslc({ wslc: { targetOs: 'windows' } }), options: onWindows, expect: ['wslc-target-os'] },
  {
    name: 'seatbelt', options: { os: 'macos', hostOs: 'macos' }, expect: ['seatbelt-host-loopback', 'seatbelt-profile-override'],
    request: {
      version: '1.0.0', containment: 'seatbelt', filesystem: { readwritePaths: [`/Users/${'alice'}/work`] },
      process: { commandLine: '/bin/echo hi', cwd: `/Users/${'alice'}/work`, timeout: 30000 },
      network: { egress: { default: 'deny' }, ingress: { hostLoopback: 'allow' } }, seatbelt: { profileOverride: '(version 1)' },
    },
  },
  {
    name: 'isolation session', options: onWindows, expect: ['is-filesystem', 'is-network', 'lifecycle-refused'],
    request: isolation({ filesystem: { readwritePaths: [W] }, lifecycle: { destroyOnExit: false, preservePolicy: true } }),
  },
  { name: 'isolation session, deny', request: isolation({ network: { egress: { default: 'deny' } } }), options: onWindows, expect: ['is-network'] },
  { name: 'isolation session, egress only', request: isolation({ network: { egress: { default: 'allow' } } }), options: onWindows, expect: ['is-network'] },
  {
    name: 'isolation session, rules', options: onWindows, expect: ['is-network'],
    request: isolation({ network: { egress: { default: 'allow', allow: [{ to: [{ cidr: '10.0.0.0/8' }], ports: [{ protocol: 'tcp', port: 443 }] }] }, ingress: { default: 'allow', hostLoopback: 'allow' } } }),
  },
];

const errorsOf = (findings) => findings.filter((f) => f.severity === 'error').map((f) => f.id).sort();
const spans = (text) => (text.match(/`+[^`]+`+/g) ?? []).map((s) => s.replace(/^`+ ?| ?`+$/g, '')).sort();

test('every lab config gets the refusals that its lab saw, and no others', () => {
  const names = new Set(LABS.map((c) => c.name));
  for (const name of Object.keys(LAB_ERRORS)) assert.ok(names.has(name), `${name} is missing`);
  for (const c of LABS) {
    assert.deepEqual(errorsOf(lint(c.request, c.options).findings), [...(LAB_ERRORS[c.name] ?? [])].sort(), c.name);
  }
  const hlEnv = LABS.find((c) => c.name === 'L400-08-microvm-hyperlight/configs/hl-env.json');
  assert.ok(lint(hlEnv.request, hlEnv.options).findings.some((f) => f.id === 'env-not-delivered'));
});

test('lint refuses what the dry runs refused, apart from what only the schema or the host can tell', () => {
  // Refused by the JSON schema, which check.mjs also runs.
  const schemaOnly = new Set(['windows/port-zero', 'windows/to-empty']);
  // Refused because the host could not reach the share; a note, since another host can.
  const asNote = { 'windows/unc': 'unc-path' };
  assert.equal(ORACLE.cases.length, 96);
  for (const c of ORACLE.cases) {
    const key = `${c.os}/${c.name}`;
    const { findings } = lint(c.request, { os: c.os, hostOs: c.os });
    const errors = errorsOf(findings);
    if (schemaOnly.has(key)) {
      assert.notEqual(c.exit, 0, key);
      assert.deepEqual(errors, [], key);
    } else if (asNote[key]) {
      assert.notEqual(c.exit, 0, key);
      assert.ok(findings.some((f) => f.id === asNote[key] && f.severity === 'note'), key);
    } else {
      assert.equal(errors.length > 0, c.exit !== 0, `${key}: MXC ${c.exit === 0 ? 'accepted it' : `refused it (${c.code})`}; lint found ${errors.join(', ') || 'no error'}`);
    }
  }
});

test('the cookbook recipes have no errors, in English and Japanese', () => {
  assert.ok(RECIPES.length >= 20);
  for (const c of RECIPES) assert.deepEqual(errorsOf(lint(c.request, c.options).findings), [], c.name);
});

test('the inline requests trigger their rules', () => {
  for (const c of INLINE) {
    const ids = lint(c.request, c.options).findings.map((f) => f.id);
    for (const id of c.expect) assert.ok(ids.includes(id), `${c.name}: ${id} not in ${ids.join(', ')}`);
  }
});

test('IsolationSession takes only allow for all three network fields, and an unset field is not allow', () => {
  // state-aware-rust.md L232-L235: the three fields "must all be `allow`", and mixed postures are rejected.
  const isNetwork = (network) => lint(isolation({ network }), onWindows).findings.find((f) => f.id === 'is-network');
  assert.match(isNetwork({ egress: { default: 'allow' } }).message, /for `network\.ingress\.default`, `network\.ingress\.hostLoopback`, because/);
  assert.match(isNetwork({ egress: { default: 'allow' }, ingress: { default: 'deny', hostLoopback: 'allow' } }).message, /for `network\.ingress\.default`, because/);
  assert.equal(isNetwork({ egress: { default: 'allow' }, ingress: { default: 'allow', hostLoopback: 'allow' } }), undefined);
});

test('every rule is exercised by the labs, the oracle, the recipes or an inline request', () => {
  const seen = new Set();
  for (const c of [...LABS, ...ORACLE_CASES, ...RECIPES, ...INLINE]) for (const f of lint(c.request, c.options).findings) seen.add(f.id);
  assert.deepEqual(Object.keys(RULES).filter((id) => !seen.has(id)), []);
});

test('the English and Japanese findings say the same things', () => {
  for (const c of [...LABS, ...ORACLE_CASES, ...RECIPES, ...INLINE]) {
    const en = lint(c.request, { ...c.options, lang: 'en' }).findings;
    const ja = lint(c.request, { ...c.options, lang: 'ja' }).findings;
    assert.equal(ja.length, en.length, c.name);
    en.forEach((f, i) => {
      const g = ja[i];
      const where = `${c.name}: ${f.id}`;
      for (const key of ['id', 'severity', 'evidence', 'at', 'source']) assert.equal(g[key], f[key], where);
      assert.ok(SEVERITIES.includes(f.severity) && EVIDENCE.includes(f.evidence), where);
      assert.deepEqual(spans(g.message), spans(f.message), where);
      assert.match(g.message, /[\u3040-\u30ff\u4e00-\u9fff]/, where);
      assert.doesNotMatch(f.message + g.message, /undefined|\[object |NaN/, where);
      assert.deepEqual(g.docs, f.docs.map((d) => docLink(d, 'ja')), where);
      for (const doc of g.docs) assert.ok(!doc.startsWith('docs/en/') && !doc.includes('README.md#'), `${where}: ${doc} has no Japanese page`);
    });
  }
});

test('no finding repeats a token', () => {
  const secrets = INLINE.find((c) => c.name === 'secrets');
  const text = JSON.stringify(lint(secrets.request, secrets.options).findings);
  assert.ok(!text.includes(fakeToken()));
});

test('every guide link resolves, in English and Japanese', () => {
  const sources = ['lint.mjs', 'audit-diff.mjs'].map((f) => readFileSync(path.join(SCRIPTS, f), 'utf8')).join('\n');
  const used = [...sources.matchAll(/(?:docs\/en\/[\w./-]+\.md|workshops\/[\w.-]+\/README\.md)#[^'`"\s,)]+/g)].map((m) => m[0]);
  const links = new Set([...used, ...Object.keys(DOC_LINKS)]);
  const slugs = new Map();
  const anchorsOf = (file) => {
    if (!slugs.has(file)) slugs.set(file, new Set(parseMarkdown(readFileSync(path.join(ROOT, file), 'utf8')).headings.map((h) => h.slug)));
    return slugs.get(file);
  };
  assert.ok(links.size >= 40);
  for (const en of links) {
    for (const link of [en, DOC_LINKS[en]]) {
      assert.ok(link, `${en} has no Japanese counterpart`);
      const [file, anchor] = link.split('#');
      assert.ok(existsSync(path.join(ROOT, file)), `${file} does not exist`);
      assert.ok(anchorsOf(file).has(anchor), `${link}: no such heading`);
    }
  }
});

test('normalizePath resolves . and .. as Windows does, except after \\\\?\\', () => {
  assert.equal(normalizePath('C:/Work/./a/../b/', 'windows'), 'c:\\work\\b');
  assert.equal(normalizePath('C:\\a\\..\\..\\b', 'windows'), 'c:\\b');
  assert.equal(normalizePath('\\\\?\\C:\\a\\..\\b', 'windows'), 'c:\\a\\..\\b');
  assert.equal(normalizePath('C:', 'windows'), 'c:\\');
  assert.equal(normalizePath('/srv/work/', 'linux'), '/srv/work');
  assert.equal(normalizePath('/', 'linux'), '/');
  assert.ok(isBelow('c:\\a\\b', 'c:\\a', 'windows'));
  assert.ok(!isBelow('c:\\ab', 'c:\\a', 'windows'));
  assert.ok(!isBelow('c:\\a', 'c:\\a', 'windows'));
});

test('classifyGrant names the broad folders', () => {
  const cases = [
    ['C:\\', 'windows', 'root'], ['C:\\Users', 'windows', 'profiles'], [`C:\\Users\\${'alice'}`, 'windows', 'profile'],
    ['C:\\Users\\Public', 'windows', null], ['C:\\WINDOWS\\System32', 'windows', 'os'], ['C:\\tools', 'windows', 'top'],
    ['C:\\tools\\bin', 'windows', null], ['/', 'linux', 'root'], ['/home', 'linux', 'profiles'], [`/home/${'alice'}`, 'linux', 'profile'],
    ['/root', 'linux', 'profile'], ['/etc/ssl', 'linux', 'os'], ['/srv', 'linux', 'top'], ['/srv/work', 'linux', null],
  ];
  for (const [value, os, kind] of cases) assert.equal(classifyGrant(value, os), kind, value);
});

test('parseCidr reads rules as MXC does', () => {
  assert.deepEqual({ ...parseCidr('10.0.0.0/8'), value: undefined }, { ok: true, family: 4, prefix: 8, value: undefined });
  assert.deepEqual(parseCidr('10.0.0.1/8'), { ok: false, reason: 'host-bits', network: '10.0.0.0/8' });
  assert.deepEqual(parseCidr('10.0.0.0/33'), { ok: false, reason: 'prefix' });
  assert.deepEqual(parseCidr('fe80::1%eth0'), { ok: false, reason: 'address' });
  assert.equal(parseCidr('2001:db8::/32').ok, true);
  assert.deepEqual(parseCidr('2001:db8::1/32'), { ok: false, reason: 'host-bits', network: '2001:db8::/32' });
  assert.equal(parseCidr('192.0.2.7').prefix, 32);
});

test('parseProxy needs http or https, a host and a port other than the default', () => {
  assert.deepEqual(parseProxy('http://127.0.0.1:8080'), { ok: true, scheme: 'http', host: '127.0.0.1', port: 8080, credentials: false });
  assert.deepEqual(parseProxy('http://127.0.0.1'), { ok: false, reason: 'port' });
  assert.deepEqual(parseProxy('http://127.0.0.1:80'), { ok: false, reason: 'port' });
  assert.deepEqual(parseProxy('socks5://127.0.0.1:1080'), { ok: false, reason: 'scheme', scheme: 'socks5' });
  assert.deepEqual(parseProxy('not a url'), { ok: false, reason: 'syntax' });
  assert.equal(parseProxy('http://user:pass@127.0.0.1:8080').credentials, true);
});

test('command lines: the programs that cmd.exe starts', () => {
  assert.deepEqual(programsIn('cmd.exe /c git status & node x.js'), ['git', 'node']);
  assert.deepEqual(programsIn('cmd.exe /c echo git'), []);
  assert.equal(programStartedByCmd('cmd.exe /c echo hi & type x.txt'), null);
  assert.equal(programStartedByCmd('cmd.exe /c @echo off & dir'), null);
  assert.equal(programStartedByCmd('cmd.exe /c python x.py'), 'python');
  assert.equal(programStartedByCmd('cmd.exe /c "C:\\Program Files\\Git\\bin\\git.exe" status'), 'git.exe');
  assert.equal(programStartedByCmd('cmd.exe /c "echo a & python b.py"'), 'python');
  assert.equal(programStartedByCmd('node x.js'), null);
});

test('secret names and tokens', () => {
  for (const name of ['GITHUB_TOKEN', 'OPENAI_API_KEY', 'DB_PASSWORD', 'PAT']) assert.ok(looksLikeSecretName(name), name);
  for (const name of ['PATH', 'TOKENIZER_MODE', 'KEYBOARD']) assert.ok(!looksLikeSecretName(name), name);
  assert.ok(holdsGitHubToken(`token=${fakeToken()}`));
  assert.ok(!holdsGitHubToken('ghp_short'));
});

test('the target OS and backend, and where they come from', () => {
  assert.deepEqual(resolveContext({ containment: 'bubblewrap' }, { hostOs: 'windows' }), { os: 'linux', osFrom: 'backend', backend: 'bubblewrap', named: 'bubblewrap', backendFrom: 'request', phase: null });
  assert.equal(resolveContext({}, { hostOs: 'linux' }).backend, 'bubblewrap');
  assert.equal(resolveContext({ containment: 'appcontainer' }, {}).backend, 'processcontainer');
  assert.equal(resolveContext({}, { phase: 'exec', hostOs: 'windows' }).backend, null);
  const { findings } = lint({ version: '1.0.0', containment: 'bubblewrap', process: { commandLine: 'x' } }, { os: 'windows' });
  assert.deepEqual(findings.map((f) => f.id), ['backend-not-on-os']);
});
