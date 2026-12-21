import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseMarkdown } from '../lib/markdown.mjs';
import { compareDocuments, counterpartOf, normalizeTarget } from '../lib/parity.mjs';
import { checkLockfile, scanHygiene } from '../lib/hygiene.mjs';
import { checkUpstreamLink, parseUpstreamUrl } from '../lib/upstream.mjs';

test('bold next to Japanese punctuation that GitHub shows literally is reported', () => {
  assert.equal(parseMarkdown('これは**「重要」**です。\n').unrendered.length, 1);
  assert.equal(parseMarkdown('これは **「重要」** です。\n').unrendered.length, 0);
  assert.equal(parseMarkdown('これは「**重要**」です。\n').unrendered.length, 0);
});

test('heading anchors follow GitHub, including emoji and Japanese', () => {
  const slugs = parseMarkdown('# 📖 概要\n\n## Step 2: Run wxc-exec\n\n## Step 2: Run wxc-exec\n').headings.map((h) => h.slug);
  assert.deepEqual(slugs, ['-概要', 'step-2-run-wxc-exec', 'step-2-run-wxc-exec-1']);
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

test('personal folders, internal feeds and lockfiles from internal feeds are reported', () => {
  const sep = '\\';
  const personal = `C:${sep}Users${sep}alice${sep}repo`;
  const placeholders = [`C:${sep}Users${sep}<you>`, `C:${sep}Users${sep}C3-V4${sep}Shared`, '%USERPROFILE%', '/home/runner/work'];
  assert.equal(scanHygiene(personal).length, 1);
  assert.deepEqual(scanHygiene(placeholders.join('\n')), []);
  assert.equal(scanHygiene(`/home/${'alice'}/src`).length, 1);
  assert.equal(scanHygiene(`https://example.${'pkgs.visualstudio'}.com/npm`).length, 1);
  const lock = { packages: { '': {}, 'node_modules/a': { resolved: 'https://registry.npmjs.org/a/-/a-1.0.0.tgz', integrity: 'sha512-x' }, 'node_modules/b': { resolved: 'https://feed.example/b.tgz', integrity: 'sha1-y' } } };
  assert.deepEqual(checkLockfile(lock), ['node_modules/b: resolved is not on https://registry.npmjs.org/', 'node_modules/b: integrity is not sha512']);
});
