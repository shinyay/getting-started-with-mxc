import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseMarkdown } from '../../../../../scripts/lib/markdown.mjs';
import {
  classify,
  codeSpans,
  decodeOutput,
  findEnvelope,
  formatReport,
  inlineCode,
  matchRows,
  normalizeOutput,
  readExitCode,
  readPage,
  rootLinks,
  spanPattern,
  splitRow,
  triage,
} from '../triage.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..', '..', '..');
const SCRIPT = path.resolve(import.meta.dirname, '..', 'triage.mjs');
const PAGE = { en: 'docs/en/10-troubleshooting.md', ja: 'docs/ja/10-troubleshooting.md' };
const page = Object.fromEntries(Object.entries(PAGE).map(([lang, file]) => [lang, readFileSync(path.join(ROOT, file), 'utf8')]));
const parsed = { en: readPage(page.en), ja: readPage(page.ja) };

const run = (text, exit, os, lang = 'en') => triage({ text, exit, os, lang, page: page[lang], pagePath: PAGE[lang] });

function fences(file) {
  return parseMarkdown(readFileSync(path.join(ROOT, file), 'utf8')).fences.filter((f) => f.lang === 'text');
}

// The page's first text block: "> command" or "$ command", the output, then "exit code N".
function quotedRuns() {
  const block = fences(PAGE.en).find((f) => f.content.includes('exit code'));
  return block.content.trim().split(/\n\s*\n/).map((group) => {
    const lines = group.split('\n');
    return {
      command: lines[0],
      os: lines[0].startsWith('$') ? 'linux' : 'windows',
      text: lines.slice(1, -1).join('\n'),
      exit: Number(/^exit code (-?\d+)$/.exec(lines.at(-1))[1]),
    };
  });
}

test('the page has the table of who failed, the 12 error codes and the same rows in both languages', () => {
  for (const lang of ['en', 'ja']) {
    const { who, codes, symptoms } = parsed[lang];
    assert.equal(who.rows.length, 6);
    assert.match(who.rows[1].cells[0], /`backend_unavailable`/);
    assert.match(who.rows[2].cells[0], /`backend_error`/);
    assert.match(who.rows[3].cells[0], /STATUS_DLL_INIT_FAILED/);
    assert.deepEqual([...codes.keys()].sort(), [
      'already_started', 'already_stopped', 'backend_error', 'backend_unavailable', 'malformed_id', 'malformed_request',
      'not_provisioned', 'not_started', 'policy_validation', 'stale_id', 'unsupported_containment', 'unsupported_phase',
    ]);
    assert.ok(symptoms.length > 60, `${lang}: ${symptoms.length} rows`);
  }
  const shape = (rows) => rows.map((r) => [r.line, r.patterns.length > 0 ? r.os : '-', r.fromSource, r.patterns.map((p) => p.span).sort()]);
  assert.deepEqual(shape(parsed.ja.symptoms), shape(parsed.en.symptoms));
  const both = parsed.en.symptoms.find((r) => r.see.includes('Bubblewrap: script timed out'));
  assert.equal(both.os, null);
});

test('every pattern matches the message that it comes from', () => {
  for (const row of parsed.en.symptoms) {
    for (const pattern of row.patterns) assert.match(pattern.span, pattern.regex, `L${row.line}`);
  }
});

test('placeholders, quoted values, variables and long numbers match other values', () => {
  const lines = (spans) => parsed.en.symptoms.filter((r) => r.patterns.some((p) => spans.test(p.span)));
  const cases = [
    [/script timed out/, 'script timed out after 5000ms: script timed out after 5000ms'],
    [/'\.\.' segment/, "Filesystem path '/srv/a/../b' (filesystem.readwritePaths) contains a '..' segment; specify a fully resolved path without '..'."],
    [/is not recognized/, "'git.exe' is not recognized as an internal or external command"],
    [/capture-denials/, String.raw`C:\Data\AppData\Local\Microsoft\MXC\capture-denials\run-1.etl`],
    [/shell_error_category/, '{"shell_error_category":"sandbox_denied","exit":1}'],
  ];
  for (const [spans, text] of cases) {
    const want = lines(spans).map((r) => r.line);
    assert.equal(want.length, 1, String(spans));
    assert.deepEqual(matchRows(text, parsed.en.symptoms, null).matches.map((m) => m.row.line), want, text);
  }
});

test('a long message that differs in one word still finds its row, marked as approximate', () => {
  const text = "Filesystem path '/srv/a/../b' (filesystem.readonlyPaths) contains a '..' segment; specify a fully resolved path without '..'.";
  const { matches } = matchRows(text, parsed.en.symptoms, 'linux');
  assert.equal(matches.length, 1);
  assert.match(matches[0].row.see, /contains a '\.\.' segment/);
  assert.equal(matches[0].approximate, true);
  assert.match(formatReport(run(text, 1, 'linux')), /- Matched \(one word differs\): `Filesystem path/);
  assert.match(formatReport(run(text, 1, 'linux', 'ja')), /- 一致した文字列（1 語だけ違う）：`Filesystem path/);
  const twoWords = text.replace('specify', 'give');
  assert.deepEqual(matchRows(twoWords, parsed.en.symptoms, 'linux').matches, []);
  assert.deepEqual(matchRows('Read-write file system', parsed.en.symptoms, 'linux').matches, []);
});

test('a JSON span keeps its quotes, and a lone lowercase word or name matches only next to a message', () => {
  assert.equal(spanPattern('"shell_error_category":"sandbox_denied"').regex.test('"other":"value"'), false);
  assert.equal(spanPattern('bubblewrap').weak, true);
  assert.equal(spanPattern('deniedPaths').weak, true);
  assert.equal(spanPattern('build.bat').weak, true);
  assert.equal(spanPattern('EPERM').weak, false);
  assert.equal(spanPattern('dir'), null);
  assert.equal(spanPattern('backend_error'), null);
  assert.deepEqual(matchRows('Bubblewrap: something new', parsed.en.symptoms, 'linux').matches, []);
});

test('the outputs that the page quotes lead to the rows that explain them', () => {
  const runs = quotedRuns();
  assert.equal(runs.length, 4);
  const top = (report) => report.matches[0]?.see ?? '';
  for (const quoted of runs) {
    const report = run(quoted.text, quoted.exit, quoted.os);
    assert.deepEqual(report.notes, [], quoted.command);
    if (quoted.command.includes('bad-version')) {
      assert.equal(report.who, 'refused');
      assert.equal(report.code.code, 'malformed_request');
      assert.match(top(report), /Unsupported contract version/);
    } else if (quoted.command.includes('exit-3')) {
      assert.equal(report.who, 'command');
      assert.equal(report.code, null);
    } else {
      assert.equal(report.who, 'backend-error', quoted.command);
      assert.match(top(report), /script timed out after/);
    }
  }
});

test('a missing granted path, a missing denied path and a dot-dot path lead to their rows', () => {
  const relative = fences(PAGE.en).find((f) => f.content.includes("Can't find source path")).content;
  const arch07 = fences('docs/en/architecture/07-linux-backends.md');
  const denied = arch07.find((f) => f.content.includes('missing deniedPaths entry')).content;
  const dotdot = arch07.find((f) => f.content.includes("contains a '..' segment")).content;
  const cases = [
    [relative, 255, 'backend-error', /Can't find source path/],
    [denied, 255, 'backend-error', /missing deniedPaths entry/],
    [dotdot, 1, 'refused', /contains a '\.\.' segment/],
  ];
  for (const [text, exit, who, row] of cases) {
    for (const lang of ['en', 'ja']) {
      const report = run(text, exit, 'linux', lang);
      assert.equal(report.who, who);
      assert.deepEqual(report.notes, []);
      assert.match(report.matches[0].see, row, lang);
    }
  }
});

test('exit codes decide who failed when the envelope does not fit', () => {
  const envelope = (code) => `{"error":{"code":"${code}","message":"m"}}`;
  assert.deepEqual(classify({ text: 'boom', exit: 3 }).who, 'command');
  assert.deepEqual(classify({ text: '', exit: 0 }).who, 'success');
  assert.deepEqual(classify({ text: '', exit: null }).who, 'unknown');
  for (const exit of [-1, 255, 4294967295]) {
    assert.deepEqual(classify({ text: envelope('backend_error'), exit }), { who: 'backend-error', envelope: { code: 'backend_error', message: 'm', line: 1 }, notes: [] });
  }
  const forged = classify({ text: envelope('malformed_request'), exit: 3 });
  assert.equal(forged.who, 'refused');
  assert.deepEqual(forged.notes, [{ key: 'mismatch', exit: 3, code: 'malformed_request' }]);
  assert.equal(classify({ text: envelope('backend_unavailable'), exit: 1 }).notes.length, 1);
  assert.equal(classify({ text: 'x', exit: readExitCode('0xC0000142') }).who, 'ui-start');
  assert.equal(classify({ text: envelope('backend_error'), exit: -1073741502 }).who, 'ui-start');
});

test('the envelope is the last line that starts with {"error": and parses', () => {
  const text = ['{"error":{"code":"malformed_request","message":"first"}}', 'noise', '{"error": not json', '  {"error":{"code":"backend_error","message":"last"}}', 'done'].join('\n');
  assert.deepEqual(findEnvelope(text), { code: 'backend_error', message: 'last', line: 4 });
  assert.equal(findEnvelope('{"error":"text"}'), null);
  // Lines are put together only when Windows PowerShell 5.1 left its marks, and the summary in
  // its error record is not an envelope.
  assert.equal(findEnvelope('{"error":{"code":"backend_error",\n"message":"x"}}'), null);
  assert.equal(findEnvelope('    + CategoryInfo          : NotSpecified: ({"error":{"code...x"}}:String) [], RemoteException\n    + FullyQualifiedErrorId : NativeCommandError'), null);
  assert.equal(normalizeOutput(text), text);
  assert.equal(readExitCode(undefined), null);
  assert.equal(readExitCode('-1'), -1);
  assert.throws(() => readExitCode('one'));
});

// What Windows PowerShell 5.1.26100.10229 saved on 2026-12-26 for `& node emit.js 2> out.txt`,
// node standing in for wxc-exec.exe: UTF-16LE with a byte order mark and CRLF, "<program> : "
// before the first line, lines broken at the console's 120 columns, and PowerShell's error
// record. The first envelope is the refusal of an empty environment by v1.3.0; the second is the
// refusal of an unreachable share quoted in 10 Troubleshooting, with a longer path that has
// spaces, so that PowerShell broke the line inside the quotes. The hashes are those of the files.
const PS51_REFUSAL = [
  "node.exe : {\"error\":{\"code\":\"policy_validation\",\"message\":\"The supplied `process.env` cannot launch a Windows process ",
  "container because it is missing the required variable(s): SYSTEMROOT, LOCALAPPDATA. MXC uses your `process.env` (an ",
  "empty environment) verbatim when `process.inheritDefaultEnv` is false. Set `process.inheritDefaultEnv` to true to ",
  "layer these entries on the default user environment. Alternatively, add the missing variable(s) to `process.env` — any ",
  "value will do because the Windows requirement is presence-only — or omit `process.env` entirely to use the default ",
  "user environment.\"}}",
  "At line:1 char:1",
  "+ & node emit.js 2> out.txt",
  "+ ~~~~~~~~~~~~~~~~~~~~~~~~~",
  "    + CategoryInfo          : NotSpecified: ({\"error\":{\"code...environment.\"}}:String) [], RemoteException",
  "    + FullyQualifiedErrorId : NativeCommandError",
  " ",
  "",
];
const PS51_SHARE = [
  "node.exe : {\"error\":{\"code\":\"malformed_request\",\"message\":\"Configuration parse error: Filesystem path ",
  "'\\\\\\\\files.example.com\\\\Engineering Share\\\\Project Plans\\\\Quarterly Reports\\\\2026 Q4 Review\\\\Architecture Decision ",
  "Records\\\\x' could not be checked: filesystem probe timed out after 5000ms. Refusing sandbox startup; check for an ",
  "unreachable mount or blocked filesystem.\"}}",
  "At line:1 char:1",
  "+ & node emit-unc.js 2> unc.txt",
  "+ ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~",
  "    + CategoryInfo          : NotSpecified: ({\"error\":{\"code... filesystem.\"}}:String) [], RemoteException",
  "    + FullyQualifiedErrorId : NativeCommandError",
  " ",
  "",
];
const ps51File = (lines) => Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(lines.join('\r\n'), 'utf16le')]);
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

test('output that Windows PowerShell 5.1 saved is read as the program printed it', () => {
  const refusal = ps51File(PS51_REFUSAL);
  const share = ps51File(PS51_SHARE);
  assert.equal(sha256(refusal), 'b91373430b18408cdbb84704f4f87a99133c60c867783cee0c25d5117af2701e');
  assert.equal(sha256(share), '9308627692309d98ccacd9336c02f24a82951bc524f659b3de32b6d13b01c34a');
  const text = PS51_REFUSAL.join('\r\n');
  assert.equal(decodeOutput(refusal), text);
  assert.equal(decodeOutput(Buffer.from(refusal).swap16()), text);
  assert.equal(decodeOutput(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(text)])), text);
  assert.equal(decodeOutput(Buffer.from(text)), text);

  const envelope = findEnvelope(text);
  assert.deepEqual([envelope.code, envelope.line, envelope.message.length], ['policy_validation', 1, 540]);
  assert.match(envelope.message, /^The supplied `process\.env` cannot launch a Windows process container because .* presence-only — or omit `process\.env` entirely to use the default user environment\.$/);

  const shareText = decodeOutput(share);
  const unreachable = (matches) => matches.filter((m) => m.matched.some((s) => s.includes('could not be checked')));
  assert.deepEqual(unreachable(matchRows(shareText, parsed.en.symptoms, 'windows').matches), []);
  assert.equal(unreachable(run(shareText, 1, 'windows').matches).length, 1);
  const lines = normalizeOutput(shareText).split('\n');
  assert.match(lines[0], /^\{"error":\{"code":"malformed_request".*Decision Records\\\\x' could not be checked: .* blocked filesystem\."\}\}$/);
  assert.deepEqual(lines.slice(1), PS51_SHARE.slice(4));

  const dir = mkdtempSync(path.join(os.tmpdir(), 'mxc-triage-'));
  try {
    const file = path.join(dir, 'stderr.txt');
    writeFileSync(file, refusal);
    const report = JSON.parse(execFileSync(process.execPath, [SCRIPT, '--output', file, '--exit-code', '1', '--os', 'windows', '--json'], { encoding: 'utf8' }));
    assert.equal(report.who, 'refused');
    assert.equal(report.envelope.code, 'policy_validation');
    assert.match(report.matches[0].matched.join('\n'), /^The supplied `process\.env` cannot launch/m);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('crafted output cannot make the reading of envelopes slow', () => {
  // The reading runs in a child process that is stopped after 20 seconds: a test's own timeout
  // cannot interrupt synchronous code. Parsing again after each joined line, as the first
  // version did, took 30 seconds for 1,000 lines like those of `opened`.
  const code = `
    import { findEnvelope, normalizeOutput } from ${JSON.stringify(pathToFileURL(SCRIPT).href)};
    const record = '    + FullyQualifiedErrorId : NativeCommandError';
    // Each line opens an envelope that never closes, and PowerShell's mark allows joining.
    const opened = '{"error":{"error":\\n'.repeat(5000) + record;
    // One envelope whose message never ends, followed by many short lines.
    const endless = '{"error":{"code":"x","message":"' + '\\na'.repeat(200000) + '\\n' + record;
    const closed = opened + '\\n{"error":{"code":"backend_error",\\n"message":"m"}}\\n' + record;
    const results = [opened, endless].map((text) => [findEnvelope(text), normalizeOutput(text) === text]);
    console.log(JSON.stringify({ results, closed: findEnvelope(closed) }));
  `;
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', timeout: 20_000 });
  assert.equal(run.error?.code, undefined, 'the reading took more than 20 seconds');
  assert.equal(run.status, 0, run.stderr);
  const out = JSON.parse(run.stdout);
  assert.deepEqual(out.results, [[null, true], [null, true]]);
  assert.deepEqual(out.closed, { code: 'backend_error', message: 'm', line: 5002 });
});

test('table cells and code spans are read as GitHub reads them', () => {
  assert.deepEqual(splitRow('| a `\\|\\|` b | c |'), ['a `||` b', 'c']);
  assert.deepEqual(codeSpans('``a `b` c`` and `d` and \\`e` and ```f'), ['a `b` c', 'd']);
  assert.deepEqual(codeSpans('`` `x` ``'), ['`x`']);
  assert.equal(inlineCode('The `env` value'), '``The `env` value``');
  assert.equal(inlineCode('`x`'), '`` `x` ``');
});

test('rows marked for another system are left out, and the report says so', () => {
  const linux = run('Access is denied.', 1, 'linux');
  assert.deepEqual(linux.matches, []);
  assert.equal(linux.otherOs, 2);
  assert.match(formatReport(linux), /2 more rows match, but they are marked for other systems; this report is for Linux/);
  const windows = run('Access is denied.', 1, 'windows', 'ja');
  assert.equal(windows.matches.length, 2);
  assert.equal(windows.otherOs, 0);
  assert.doesNotMatch(formatReport(windows), /除きました/);
});

test('every link that a report can print points at a file and a heading that exist', () => {
  const cells = [];
  for (const [lang, { who, codes, symptoms }] of Object.entries(parsed)) {
    for (const row of who.rows) cells.push([lang, ...row.cells]);
    for (const info of codes.values()) cells.push([lang, info.meaning, info.todo]);
    for (const row of symptoms) cells.push([lang, row.see, row.why, row.todo]);
  }
  const slugs = new Map();
  let checked = 0;
  for (const [lang, ...texts] of cells) {
    for (const text of texts) {
      for (const [, href] of rootLinks(text, PAGE[lang]).matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^https?:/.test(href)) continue;
        const [file, anchor] = href.split('#');
        assert.ok(existsSync(path.join(ROOT, file)), href);
        if (anchor) {
          if (!slugs.has(file)) slugs.set(file, new Set(parseMarkdown(readFileSync(path.join(ROOT, file), 'utf8')).headings.map((h) => h.slug)));
          assert.ok(slugs.get(file).has(decodeURIComponent(anchor)), href);
        }
        checked++;
      }
    }
  }
  assert.ok(checked > 100, `${checked} links`);
});

test('the report is complete in both languages', () => {
  const text = '{"error":{"code":"policy_validation","message":"The supplied `process.env` cannot launch a Windows process container because it is missing the required variable(s): SYSTEMROOT, LOCALAPPDATA."}}';
  const en = formatReport(run(text, 1, 'windows', 'en'));
  const ja = formatReport(run(text, 1, 'windows', 'ja'));
  assert.match(en, /^# MXC error triage\n\n- Envelope: `policy_validation`\n- Exit code: 1\n/);
  assert.match(en, /\n## The error code\n\n- `policy_validation`, exit code 1\n/);
  assert.match(en, /- Matched: ``The supplied `process.env` cannot/);
  assert.match(ja, /^# MXC のエラーの切り分け\n\n- エンベロープ：`policy_validation`\n- 終了コード：1\n/);
  assert.match(ja, /\n- 次に読む：\[MXC がリクエストを拒否したとき\]\(docs\/ja\/10-troubleshooting\.md#mxc-がリクエストを拒否したとき\)\n/);
  for (const report of [en, ja]) assert.doesNotMatch(report, /undefined|null|\[object/);
});

test('the command line reads standard input and files, and refuses bad arguments', () => {
  const output = execFileSync(process.execPath, [SCRIPT, '--exit-code', '-1', '--os', 'linux', '--json'], {
    input: '{"error":{"code":"backend_error","message":"script timed out after 3000ms: Bubblewrap: script timed out"}}\n',
    encoding: 'utf8',
  });
  const report = JSON.parse(output);
  assert.equal(report.who, 'backend-error');
  assert.match(report.matches[0].see, /script timed out/);
  const markdown = execFileSync(process.execPath, [SCRIPT, '--output', path.join(ROOT, PAGE.en), '--lang', 'ja', '--os', 'windows'], { encoding: 'utf8' });
  assert.match(markdown, /^# MXC のエラーの切り分け/);
  const bad = spawnSync(process.execPath, [SCRIPT, '--lang', 'fr'], { input: '', encoding: 'utf8' });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /--lang must be en or ja/);
});
