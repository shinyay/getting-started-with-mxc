import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { auditDiff, formatAudit, needsChanges } from '../audit-diff.mjs';

const SCRIPT = path.resolve(import.meta.dirname, '..', 'audit-diff.mjs');
// In paths, the fake name is written as `${'alice'}` in strings and as `[a]lice` in regular expressions, so that the
// repository's check for personal paths (scripts/lib/hygiene.mjs) does not take it for a real one.
const HOME = `C:\\Users\\${'alice'}`;
const TOOL = `${HOME}\\.copilot\\labs\\L300-01\\node\\workspace\\tool`;

// The L300-01 case: the request, and what `wxc-exec --audit` suggested (keys in another order).
const request = () => ({ version: '1.0.0', containment: 'processcontainer', filesystem: { readonlyPaths: [TOOL] }, process: { commandLine: 'node tool.mjs', cwd: TOOL, timeout: 30000 } });
const adjusted = () => ({ containment: 'processcontainer', filesystem: { readonlyPaths: [TOOL, 'C:\\Users'], readwritePaths: ['C:\\WINDOWS', `${HOME}\\.copilot`] }, process: { commandLine: 'node tool.mjs', cwd: TOOL, timeout: 30000 }, version: '1.0.0' });

const ids = (report) => report.findings.map((f) => `${f.id}@${f.at}`).sort();

function cli(files, args = [], env = {}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'mxc-audit-diff-'));
  try {
    const paths = files.map(([name, value]) => {
      const file = path.join(dir, name);
      writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value, null, 2));
      return file;
    });
    return spawnSync(process.execPath, [SCRIPT, ...paths, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('the L300-01 suggestion: broad grants, and a grant that covers the original one', () => {
  const report = auditDiff(request(), adjusted());
  assert.deepEqual(report.added, [
    { list: 'filesystem.readonlyPaths', value: 'C:\\Users', at: 'filesystem.readonlyPaths[1]' },
    { list: 'filesystem.readwritePaths', value: 'C:\\WINDOWS', at: 'filesystem.readwritePaths[0]' },
    { list: 'filesystem.readwritePaths', value: `${HOME}\\.copilot`, at: 'filesystem.readwritePaths[1]' },
  ]);
  assert.deepEqual(report.removed, []);
  assert.deepEqual(report.changes, []);
  assert.deepEqual(ids(report), [
    'broad-grant@filesystem.readonlyPaths[1]',
    'broad-grant@filesystem.readwritePaths[0]',
    'covers-original@filesystem.readwritePaths[1]',
  ]);
  const covers = report.findings.find((f) => f.id === 'covers-original');
  assert.equal(covers.severity, 'warning');
  assert.match(covers.message, /contains `C:\\Users\\[a]lice\\\.copilot\\labs\\L300-01\\node\\workspace\\tool`, which the request grants\. It also grants every other folder under it, for reading and writing\./);
  assert.ok(needsChanges(report));
});

test('a read-only grant above the original one is reported without "for reading and writing"', () => {
  const after = request();
  after.filesystem.readonlyPaths.push(`${HOME}\\.copilot\\labs`);
  const report = auditDiff(request(), after);
  assert.deepEqual(ids(report), ['covers-original@filesystem.readonlyPaths[1]']);
  assert.doesNotMatch(report.findings[0].message, /reading and writing/);
});

test('entries that --audit does not touch are reported as edits', () => {
  const edited = adjusted();
  edited.process.timeout = 60000;
  edited.filesystem.readonlyPaths = ['C:\\Users'];
  edited.ui = { allowWindows: true };
  const report = auditDiff(request(), edited);
  assert.deepEqual(report.removed, [{ list: 'filesystem.readonlyPaths', value: TOOL }]);
  assert.deepEqual(report.changes, [{ at: 'process.timeout', kind: 'changed' }, { at: 'ui', kind: 'added' }]);
  assert.ok(ids(report).includes('removed-entry@filesystem.readonlyPaths'));
  assert.ok(ids(report).includes('other-change@process.timeout'));
  assert.ok(ids(report).includes('other-change@ui'));
  const removedRequest = request();
  removedRequest.network = { defaultEgressPolicy: 'block' };
  assert.deepEqual(auditDiff(removedRequest, request()).changes, [{ at: 'network', kind: 'removed' }]);
});

test('the same file twice adds nothing, which is only a note', () => {
  const report = auditDiff(request(), request());
  assert.deepEqual(ids(report), ['nothing-added@filesystem']);
  assert.equal(needsChanges(report), false);
});

test('a value added twice is reported once, at its first position', () => {
  const after = request();
  after.filesystem.readonlyPaths.push(42, 'C:\\mxc-lab\\data', 'C:\\mxc-lab\\data');
  const report = auditDiff(request(), after);
  assert.deepEqual(report.added, [{ list: 'filesystem.readonlyPaths', value: 'C:\\mxc-lab\\data', at: 'filesystem.readonlyPaths[2]' }]);
});

test('the review is written in English or Japanese', () => {
  const en = formatAudit(auditDiff(request(), adjusted()), { request: 'report-tool.json', adjusted: 'Adjusted_report-tool.json' });
  const ja = formatAudit(auditDiff(request(), adjusted(), { lang: 'ja' }), { request: 'report-tool.json', adjusted: 'Adjusted_report-tool.json', lang: 'ja' });
  assert.match(en, /^# Review of a policy that wxc-exec --audit suggested\n\n## report-tool\.json → Adjusted_report-tool\.json\n\n- Added to `filesystem\.readonlyPaths`: `C:\\Users`\n- Added to `filesystem\.readwritePaths`: `C:\\WINDOWS`, `C:\\Users\\[a]lice\\\.copilot`\n- Removed: none\n- Other changes: none\n\n0 errors, 3 warnings, 0 notes\n/);
  assert.match(ja, /^# wxc-exec --audit が提案したポリシーの確認\n\n## report-tool\.json → Adjusted_report-tool\.json\n\n- `filesystem\.readonlyPaths` への追加：`C:\\Users`\n- `filesystem\.readwritePaths` への追加：`C:\\WINDOWS`、`C:\\Users\\[a]lice\\\.copilot`\n- 削除：なし\n- そのほかの変更：なし\n\nエラー 0 件、警告 3 件、注記 0 件\n/);
  assert.match(en, /### Before you use it\n\n- The suggestion shows where the workload went\./);
  assert.match(ja, /### 使う前に\n\n- 提案は、ワークロードがアクセスした場所を示すものです。/);
  assert.match(ja, /「集めたデータは、自動的な承認ではなく、ポリシーの根拠として扱う」/);
  assert.match(ja, /ガイド：workshops\/L300-01-learning-mode\/README\.ja\.md#5-wxc-exec-にポリシーを提案させる、docs\/ja\/architecture\/11-learning-mode-internals\.md#adjusted_json-の作り方、docs\/ja\/08-security-model\.md#多層防御\n$/);
  assert.doesNotMatch(ja, /docs\/en\/|README\.md#/);
});

test('the command line: exit codes, --json, and <user> instead of the user', () => {
  const env = { USERPROFILE: HOME, HOME };
  const flagged = cli([['report-tool.json', request()], ['Adjusted_report-tool.json', adjusted()]], [], env);
  assert.equal(flagged.status, 1, flagged.stderr);
  assert.ok(!flagged.stdout.includes('alice'), flagged.stdout);
  assert.match(flagged.stdout, /`C:\\Users\\<user>\\\.copilot`/);
  assert.match(flagged.stdout, /\n`<user>` stands for your user name\.\n$/);
  const ja = cli([['a.json', request()], ['b.json', adjusted()]], ['--lang', 'ja'], env);
  assert.match(ja.stdout, /\n`<user>` は、あなたのユーザー名を表します。\n$/);
  const json = cli([['a.json', request()], ['b.json', request()]], ['--json'], env);
  assert.equal(json.status, 0, json.stderr);
  const parsed = JSON.parse(json.stdout);
  assert.equal(parsed.request, 'a.json');
  assert.deepEqual(parsed.findings.map((f) => f.id), ['nothing-added']);
  for (const [files, args] of [
    [[['a.json', request()]], []],
    [[['a.json', request()], ['b.json', '{"version":']], []],
    [[['a.json', request()], ['b.json', '[]']], []],
    [[['a.json', request()], ['b.json', request()]], ['--lang', 'fr']],
    [[['a.json', request()], ['b.json', request()]], ['--bogus']],
  ]) {
    const result = cli(files, args, env);
    assert.equal(result.status, 2, `${files.map(([n]) => n).join(' ')} ${args.join(' ')}`);
    assert.match(result.stderr, /^audit-diff: /);
  }
});
