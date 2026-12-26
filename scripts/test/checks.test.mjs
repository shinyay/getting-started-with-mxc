import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { parseMarkdown, splitHref, stripFrontMatter } from '../lib/markdown.mjs';
import { compareDocuments, counterpartOf, normalizeTarget } from '../lib/parity.mjs';
import { checkLockfile, scanHygiene } from '../lib/hygiene.mjs';
import { checkUpstreamLink, parseUpstreamUrl } from '../lib/upstream.mjs';
import { loadValidators, parseMarker, requestFailures, unexpectedOutcome } from '../lib/configs.mjs';
import { checkFigureFiles, updateFigureBlocks } from '../lib/figures.mjs';

const validators = loadValidators(path.resolve(import.meta.dirname, '..', '..'));

test('bold next to Japanese punctuation that GitHub shows literally is reported', () => {
  assert.equal(parseMarkdown('これは**「重要」**です。\n').unrendered.length, 1);
  assert.equal(parseMarkdown('これは **「重要」** です。\n').unrendered.length, 0);
  assert.equal(parseMarkdown('これは「**重要**」です。\n').unrendered.length, 0);
});

test('heading anchors follow GitHub, including emoji and Japanese', () => {
  const slugs = parseMarkdown('# 📖 概要\n\n## Step 2: Run wxc-exec\n\n## Step 2: Run wxc-exec\n').headings.map((h) => h.slug);
  assert.deepEqual(slugs, ['-概要', 'step-2-run-wxc-exec', 'step-2-run-wxc-exec-1']);
});

test('front matter at the start adds no heading, and line numbers stay right', () => {
  const doc = parseMarkdown('---\nname: mxc-lab-readiness\ndescription: "Checks the labs."\n---\n\n# MXC lab readiness\n\n[Setup](../05-setup.md)\n');
  assert.deepEqual(doc.headings.map((h) => [h.level, h.text, h.line]), [[1, 'MXC lab readiness', 6]]);
  assert.deepEqual(doc.links.map((l) => [l.href, l.line]), [['../05-setup.md', 8]]);
  assert.equal(stripFrontMatter('---\r\nname: x\r\n---\r\n# A\r\n'), '\r\n\r\n\r\n# A\r\n');
  // Later in a document, the same lines are a thematic break and a setext heading, as on GitHub.
  assert.deepEqual(parseMarkdown('# A\n\n---\ntext\n---\n').headings.map((h) => h.level), [1, 2]);
});

test('list items that start with a lab ID as plain text are found, but not links, code or prose', () => {
  const doc = parseMarkdown([
    '- L400-05: for IT administrators.',
    '- [L400-04](../L400-04-dev-json-api/README.md): the Dev JSON API.',
    '- L300-01：Learning Mode。',
    '',
    '```text',
    '- L200-01: inside a code block',
    '```',
    '',
    'L100-01: a paragraph, not a list item.',
    '',
  ].join('\n'));
  assert.deepEqual(doc.labItems, [{ id: 'L400-05', line: 1 }, { id: 'L300-01', line: 3 }]);
});

test('translated documents must keep code blocks identical unless marked', () => {
  const en = parseMarkdown('# A\n\n```powershell\nwxc-exec.exe hello.json\n```\n\n```mermaid\nflowchart LR\n  A[Host] --> B[Workload]\n```\n');
  const jaSame = parseMarkdown('# あ\n\n```powershell\nwxc-exec.exe hello.json\n```\n\n```mermaid\nflowchart LR\n  A[ホスト] --> B[ワークロード]\n```\n');
  const jaDrift = parseMarkdown('# あ\n\n```powershell\nwxc-exec.exe --debug hello.json\n```\n\n```mermaid\nflowchart LR\n```\n');
  const jaMarked = parseMarkdown('# あ\n\n<!-- localized -->\n\n```powershell\nwxc-exec.exe --debug hello.json\n```\n\n```mermaid\nflowchart LR\n```\n');
  assert.deepEqual(compareDocuments('docs/en/x.md', en, 'docs/ja/x.md', jaSame), []);
  assert.match(compareDocuments('docs/en/x.md', en, 'docs/ja/x.md', jaDrift).join('\n'), /code block #1 content differs/);
  assert.deepEqual(compareDocuments('docs/en/x.md', en, 'docs/ja/x.md', jaMarked), []);
});

test('translated tables must keep the same number of rows', () => {
  const en = parseMarkdown('# A\n\n| Item | Value |\n|---|---|\n| Date | 2026-12-23 |\n| Where | This PC |\n');
  const jaSame = parseMarkdown('# あ\n\n| 項目 | 内容 |\n|---|---|\n| 日付 | 2026-12-23 |\n| 場所 | この PC |\n');
  const jaMissingRow = parseMarkdown('# あ\n\n| 項目 | 内容 |\n|---|---|\n| 日付 | 2026-12-23 |\n');
  assert.deepEqual(compareDocuments('docs/en/x.md', en, 'docs/ja/x.md', jaSame), []);
  assert.match(compareDocuments('docs/en/x.md', en, 'docs/ja/x.md', jaMissingRow).join('\n'), /table #1 row count differs: en 3 \(line 3\) \/ ja 2 \(line 3\)/);
});

test('links compare across languages after mapping paths and locales', () => {
  assert.equal(normalizeTarget('../01-what-is-mxc.md#用語', 'docs/ja/reference/sources.md'), 'docs/en/01-what-is-mxc.md');
  assert.equal(normalizeTarget('README.ja.md', 'README.md'), 'README.md');
  assert.equal(
    normalizeTarget('https://learn.microsoft.com/ja-jp/windows/apps/develop/mxc/#概念', 'docs/ja/x.md'),
    normalizeTarget('https://learn.microsoft.com/en-us/windows/apps/develop/mxc/#concepts', 'docs/en/x.md'),
  );
  assert.deepEqual(counterpartOf('docs/en/02-core-concepts.md', () => false), { lang: 'en', other: 'docs/ja/02-core-concepts.md' });
  assert.deepEqual(counterpartOf('workshops/README.ja.md', () => false), { lang: 'ja', other: 'workshops/README.md' });
});

test('links into microsoft/mxc must use the pinned tag', () => {
  assert.match(checkUpstreamLink(parseUpstreamUrl('https://github.com/microsoft/mxc/blob/main/README.md'), null), /pin microsoft\/mxc links to v1\.3\.0/);
  assert.equal(checkUpstreamLink(parseUpstreamUrl('https://github.com/microsoft/mxc/blob/v1.0.1/docs/host-prep.md'), null), null);
  assert.equal(parseUpstreamUrl('https://github.com/microsoft/mxc/releases/tag/v1.3.0'), null);
});

test('line anchors on Markdown files need ?plain=1, because GitHub renders them', () => {
  const doc = 'https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md';
  assert.match(checkUpstreamLink(parseUpstreamUrl(`${doc}#L5-L7`), null), /add \?plain=1 before #L5-L7/);
  assert.equal(checkUpstreamLink(parseUpstreamUrl(`${doc}?plain=1#L5-L7`), null), null);
  assert.equal(checkUpstreamLink(parseUpstreamUrl('https://github.com/microsoft/mxc/blob/v1.3.0/src/tools/wxc/src/main.rs#L68-L70'), null), null);
});

test('relative links keep their query out of the path', () => {
  assert.deepEqual(splitHref('CONTRIBUTING.md?plain=1#L34'), { path: 'CONTRIBUTING.md', query: 'plain=1', anchor: 'L34' });
  assert.deepEqual(splitHref('figure.png?raw=true'), { path: 'figure.png', query: 'raw=true', anchor: '' });
  assert.equal(normalizeTarget('CONTRIBUTING.ja.md?plain=1#L40', 'README.ja.md'), normalizeTarget('CONTRIBUTING.md?plain=1#L34', 'README.md'));
});

test('requests in every contract that MXC v1.3.0 accepts are validated', () => {
  const bubblewrapQuickStart = '{"version":"0.9.0-alpha","containment":"bubblewrap","process":{"commandLine":"echo hi"}}';
  assert.deepEqual(requestFailures(bubblewrapQuickStart, validators), []);
});

test('executor lifecycle files must leave the routing fields to the executor', () => {
  const provision = '{"version":"1.0.0","containment":"wslc"}';
  assert.deepEqual(requestFailures(provision, validators, 'provision'), []);
  assert.notDeepEqual(requestFailures(provision, validators), []);
  assert.match(requestFailures('{"version":"1.0.0","phase":"start"}', validators, 'start').join(), /remove phase/);
  assert.match(requestFailures('{"version":"1.0.0","sandboxId":"iso:json"}', validators, 'start').join(), /remove sandboxId/);
});

test('markers choose how a code block is checked', () => {
  assert.equal(parseMarker('Run this request:'), null);
  assert.deepEqual(parseMarker('<!-- mxc-config: phase=provision -->'), { skip: false, invalid: false, phase: 'provision' });
  assert.deepEqual(parseMarker('<!-- mxc-config: invalid phase=exec -->'), { skip: false, invalid: true, phase: 'exec' });
  assert.match(parseMarker('<!-- mxc-config: phase=run -->').error, /unknown mxc-config marker "phase=run"/);
});

test('an example that must fail passes the check when it fails for any reason', () => {
  for (const text of ['{ "version": ', '{"version":"2.0.0","process":{"commandLine":"x"}}', '{"version":"1.0.0","proces":{}}']) {
    assert.equal(unexpectedOutcome(requestFailures(text, validators), true), null, text);
  }
  assert.match(unexpectedOutcome(requestFailures('{"version":"1.0.0","process":{"commandLine":"x"}}', validators), true), /expected to fail/);
});

test('personal folders, internal feeds and lockfiles from internal feeds are reported', () => {
  const sep = '\\';
  const personal = `C:${sep}Users${sep}alice${sep}repo`;
  const placeholders = [`C:${sep}Users${sep}<you>`, `C:${sep}Users${sep}C3-V4${sep}Shared`, '%USERPROFILE%', '/home/runner/work'];
  assert.equal(scanHygiene(personal).length, 1);
  assert.deepEqual(scanHygiene(placeholders.join('\n')), []);
  // Accounts that IsolationSession creates, and a path followed by a comma, which no user name contains.
  assert.deepEqual(scanHygiene(`C:${sep}Users${sep}M5-N6${sep}Shared\nWrite in C:${sep}Users${sep}Public, which every user can write to`), []);
  assert.equal(scanHygiene(`C:${sep}Users${sep}alice, then`).length, 1);
  assert.equal(scanHygiene(`/home/${'alice'}/src`).length, 1);
  assert.equal(scanHygiene(`https://example.${'pkgs.visualstudio'}.com/npm`).length, 1);
  const lock = { packages: { '': {}, 'node_modules/a': { resolved: 'https://registry.npmjs.org/a/-/a-1.0.0.tgz', integrity: 'sha512-x' }, 'node_modules/b': { resolved: 'https://feed.example/b.tgz', integrity: 'sha1-y' } } };
  assert.deepEqual(checkLockfile(lock), ['node_modules/b: resolved is not on https://registry.npmjs.org/', 'node_modules/b: integrity is not sha512']);
});

test('figure markers become blocks that are refreshed in place, outside code blocks only', () => {
  const figures = new Map([['F01', { id: 'F01', file: 'one.svg', title: 'One', desc: 'Files appear at /host/<name> in mxc_ffi.' }]]);
  const doc = 'Intro.\r\n\r\n<!-- figure:F01 -->\r\n\r\n```text\r\n<!-- figure:F01 -->\r\n```\r\n\r\n<!-- figure:F09 -->\r\n';
  const first = updateFigureBlocks(doc, 'ja', 'docs/ja/arch/x.md', figures);
  assert.deepEqual([first.placed, first.unknown], [['F01'], ['F09']]);
  assert.match(first.text, /!\[図 F01：One\]\(\.\.\/\.\.\/\.\.\/assets\/figures\/ja\/one\.svg\)\r\n/);
  assert.match(first.text, /\/host\/\\<name\\> in mxc\\_ffi\./);
  assert.match(first.text, /```text\r\n<!-- figure:F01 -->\r\n```/);
  const stale = first.text.replace('One', 'Old');
  assert.notEqual(stale, first.text);
  assert.equal(updateFigureBlocks(stale, 'ja', 'docs/ja/arch/x.md', figures).text, first.text);
  assert.equal(updateFigureBlocks(first.text, 'ja', 'docs/ja/arch/x.md', figures).text, first.text);
});

test('published figure files must match the sizes and hashes in their manifest', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'figures-'));
  try {
    const hash = (data) => createHash('sha256').update(data).digest('hex');
    const svg = Buffer.from('<svg/>');
    const png = Buffer.from('png');
    mkdirSync(path.join(dir, 'licenses'));
    writeFileSync(path.join(dir, 'one.svg'), svg);
    writeFileSync(path.join(dir, 'one.png'), png);
    writeFileSync(path.join(dir, 'licenses', 'font.txt'), 'OFL');
    const figure = { id: 'F01', file: 'one.svg', png: 'one.png', bytes: svg.length, svgSha256: hash(svg), render: { svgSha256: hash(svg), pngSha256: hash(png) } };
    const manifest = { figures: [figure], licenses: ['licenses/font.txt'] };
    assert.deepEqual(checkFigureFiles(dir, manifest, { label: 'f', strict: true }), []);

    writeFileSync(path.join(dir, 'one.png'), 'edited');
    writeFileSync(path.join(dir, 'two.svg'), svg);
    writeFileSync(path.join(dir, 'licenses', 'old.txt'), 'OFL');
    rmSync(path.join(dir, 'licenses', 'font.txt'));
    assert.deepEqual(checkFigureFiles(dir, manifest, { label: 'f', strict: true }), [
      'f/one.png differs from the manifest',
      'f/licenses/font.txt is missing',
      'f/two.svg is not in the manifest',
      'f/licenses/old.txt is not in the manifest',
    ]);
    assert.deepEqual(checkFigureFiles(dir, manifest, { label: 'f' }), ['f/one.png differs from the manifest', 'f/licenses/font.txt is missing']);
    const rerendered = { ...manifest, figures: [{ ...figure, render: { ...figure.render, svgSha256: hash('<svg>old</svg>') } }] };
    assert.deepEqual(checkFigureFiles(dir, rerendered, { label: 'f' }), ['f/one.png was not rendered from the current one.svg', 'f/licenses/font.txt is missing']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
