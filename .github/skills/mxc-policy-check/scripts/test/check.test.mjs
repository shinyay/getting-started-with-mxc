import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  checkText,
  formatReports,
  hasErrors,
  hostOs,
  loadSchemaCheck,
  pathKindOnHost,
  phaseFromName,
  redactHome,
} from '../check.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..', '..', '..');
const SCRIPT = path.resolve(import.meta.dirname, '..', 'check.mjs');
const ORACLE = JSON.parse(readFileSync(path.join(import.meta.dirname, 'fixtures', 'oracle.json'), 'utf8'));
const schema = await loadSchemaCheck();
const HOST = hostOs();

function cli(args, env = {}) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, ...env } });
}

test('the phase comes from the file name', () => {
  assert.equal(phaseFromName('configs/note.exec.json'), 'exec');
  assert.equal(phaseFromName('session.provision-session.json'), 'provision-session');
  assert.equal(phaseFromName('SESSION.DEPROVISION.JSON'), 'deprovision');
  assert.equal(phaseFromName('run.json'), null);
  assert.equal(phaseFromName('exec.json'), null);
});

test('pathKindOnHost tells folders, files and missing paths apart, and skips shares', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'mxc-policy-check-'));
  try {
    writeFileSync(path.join(dir, 'file.txt'), 'x');
    assert.equal(pathKindOnHost(dir, HOST), 'dir');
    assert.equal(pathKindOnHost(path.join(dir, 'file.txt'), HOST), 'file');
    assert.equal(pathKindOnHost(path.join(dir, 'missing'), HOST), 'missing');
    assert.equal(pathKindOnHost(path.join(dir, 'file.txt', 'below'), HOST), 'missing');
    assert.equal(pathKindOnHost('relative', HOST), undefined);
    assert.equal(pathKindOnHost('\\\\server\\share\\x', 'windows'), undefined);
    assert.equal(pathKindOnHost('\\\\?\\UNC\\server\\share', 'windows'), undefined);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('redactHome names <user> instead of the user, in every spelling of the profile folder', () => {
  // In paths, the fake names are written as `${'alice'}`, so that the repository's check for personal paths
  // (scripts/lib/hygiene.mjs) does not take them for real ones, as scripts/test/checks.test.mjs does.
  const windows = redactHome(`C:\\Users\\${'alice'}\\a, c:\\users\\ALICE\\b, C:\\\\Users\\\\alice\\\\c, C:/Users/${'alice'}/d, C:\\Users\\${'alicex'}`, `C:\\Users\\${'alice'}`);
  assert.equal(windows.text, `C:\\Users\\<user>\\a, c:\\users\\<user>\\b, C:\\\\Users\\\\<user>\\\\c, C:/Users/<user>/d, C:\\Users\\${'alicex'}`);
  assert.equal(windows.changed, true);
  const linux = redactHome(`/home/${'alice'}/a /home/${'Alice'}/b /home/${'alicex'}`, `/home/${'alice'}`);
  assert.equal(linux.text, `/home/<user>/a /home/${'Alice'}/b /home/${'alicex'}`);
  assert.deepEqual(redactHome('nothing here', `/home/${'alice'}`), { text: 'nothing here', changed: false });
});

test('checkText reports bad JSON, and says when it did not check the schema or the paths', () => {
  const bad = checkText('{"version":', { schema });
  assert.equal(bad.json.ok, false);
  assert.ok(hasErrors(bad));
  assert.equal(checkText('[1]', { schema }).json.reason, 'object');
  const request = JSON.stringify({ version: '1.0.0', containment: 'bubblewrap', filesystem: { readwritePaths: ['/srv/work'] }, process: { commandLine: '/bin/true', cwd: '/srv/work', timeout: 1000 } });
  assert.deepEqual(checkText(request, { host: 'windows' }).schema, { checked: false, version: '1.0.0', failures: [] });
  assert.deepEqual(checkText(request, { host: 'windows', schema }).paths, { checked: false, reason: 'other', target: 'linux', host: 'windows' });
  assert.deepEqual(checkText(request, { host: 'linux', pathCheck: false }).paths, { checked: false, reason: 'off' });
  const checked = checkText(request, { host: 'linux', pathKind: () => 'missing' });
  assert.deepEqual(checked.paths, { checked: true });
  assert.ok(checked.findings.some((f) => f.id === 'missing-path') && checked.findings.some((f) => f.id === 'cwd-missing'));
});

test('with the schema, check refuses what the dry runs refused', () => {
  assert.ok(schema, 'run npm ci first');
  for (const c of ORACLE.cases) {
    const report = checkText(JSON.stringify(c.request), { os: c.os, host: c.os, schema, pathCheck: false });
    if (c.os === 'windows' && c.name === 'unc') {
      assert.ok(report.findings.some((f) => f.id === 'unc-path'));
      continue;
    }
    assert.equal(hasErrors(report), c.exit !== 0, `${c.os}/${c.name}`);
  }
  for (const name of ['port-zero', 'to-empty']) {
    const c = ORACLE.cases.find((x) => x.os === 'windows' && x.name === name);
    assert.ok(checkText(JSON.stringify(c.request), { os: 'windows', host: 'windows', schema, pathCheck: false }).schema.failures.length > 0, name);
  }
});

test('the report is written in the language asked for', () => {
  const text = JSON.stringify({ version: '1.0.0', containment: 'processcontainer', filesystem: { readonlyPaths: ['work'] }, process: { commandLine: 'cmd.exe /c echo hi', cwd: 'C:\\work', timeout: 1000 } });
  const en = formatReports([checkText(text, { file: 'x.json', host: 'linux', schema, lang: 'en' })], 'en');
  const ja = formatReports([checkText(text, { file: 'x.json', host: 'linux', schema, lang: 'ja' })], 'ja');
  assert.match(en, /^# MXC policy check\n\n## x\.json\n\n- Target: Windows \(from the backend\), ProcessContainer \(from the request\)/);
  assert.match(ja, /^# MXC のポリシーの確認\n\n## x\.json\n\n- 対象：Windows（バックエンドから）、ProcessContainer（リクエストから）/);
  assert.match(en, /1\. `pc-path-not-fully-qualified` — `filesystem\.readonlyPaths\[0\]` \(seen in a dry run\)\n {3}`work` is not a fully qualified Windows path\./);
  assert.match(ja, /1\. `pc-path-not-fully-qualified` — `filesystem\.readonlyPaths\[0\]`（ドライランで確認）\n {3}`work` は完全修飾の Windows パスではありません。/);
  assert.match(en, /docs\/en\/architecture\/03-policy-model\.md#filesystem/);
  assert.match(ja, /docs\/ja\/architecture\/03-policy-model\.md#ファイルシステム/);
  assert.doesNotMatch(ja, /docs\/en\//);
});

test('the command line: exit codes, --json and --lang', () => {
  const refused = cli(['workshops/L100-01-run-with-wxc-exec/configs/relative-path.json']);
  assert.equal(refused.status, 1, refused.stderr);
  assert.match(refused.stdout, /pc-path-not-fully-qualified/);
  const clean = cli(['--no-path-check', 'workshops/L200-05-pre-run-checks/configs/linux/echo.json']);
  assert.equal(clean.status, 0, clean.stdout + clean.stderr);
  const json = cli(['--json', '--no-path-check', 'workshops/L100-01-run-with-wxc-exec/configs/relative-path.json', 'workshops/L200-05-pre-run-checks/configs/linux/echo.json']);
  assert.equal(json.status, 1);
  const parsed = JSON.parse(json.stdout);
  assert.equal(parsed.reports.length, 2);
  assert.equal(parsed.errors, 1);
  assert.match(cli(['--lang', 'ja', '--no-path-check', 'workshops/L200-05-pre-run-checks/configs/linux/echo.json']).stdout, /^# MXC のポリシーの確認/);
  for (const args of [['--bogus', 'x.json'], ['--lang', 'fr', 'x.json'], ['--os', 'bsd', 'x.json'], ['--phase', 'run', 'x.json'], [], ['does-not-exist.json']]) {
    const result = cli(args);
    assert.equal(result.status, 2, args.join(' '));
    assert.match(result.stderr, /^check: /);
  }
});

test('the command line names <user> instead of the user', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'mxc-policy-check-'));
  try {
    const home = HOST === 'windows' ? `C:\\Users\\${'alice'}` : `/home/${'alice'}`;
    const folder = HOST === 'windows' ? `${home}\\work` : `${home}/work`;
    mkdirSync(path.join(dir, 'configs'));
    const file = path.join(dir, 'configs', 'grant.json');
    const request = HOST === 'windows'
      ? { version: '1.0.0', containment: 'processcontainer', filesystem: { readwritePaths: [home] }, process: { commandLine: 'cmd.exe /c echo hi', cwd: folder, timeout: 1000 } }
      : { version: '1.0.0', containment: 'bubblewrap', filesystem: { readwritePaths: [home] }, process: { commandLine: '/bin/true', cwd: folder, timeout: 1000 } };
    writeFileSync(file, JSON.stringify(request));
    const result = cli(['--no-path-check', file], { USERPROFILE: home, HOME: home });
    assert.ok(!result.stdout.includes(home), result.stdout);
    assert.match(result.stdout, /<user>/);
    assert.match(result.stdout, /`<user>` stands for your user name\./);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('invalid JSON is an error, not a crash', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'mxc-policy-check-'));
  try {
    const file = path.join(dir, 'broken.json');
    writeFileSync(file, '{"version": "1.0.0",');
    const result = cli([file]);
    assert.equal(result.status, 1);
    assert.match(result.stdout, /The file is not valid JSON/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
