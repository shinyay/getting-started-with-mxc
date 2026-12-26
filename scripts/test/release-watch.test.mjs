import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { WATCH_ISSUE_TITLE, comparableBody, compareVersions, cratePin, latestStable, needsAttention, npmPin, nugetPin, renderReport, syncWatchIssue, watchVersions } from '../lib/releases.mjs';

test('versions are ordered by SemVer precedence, with a release above its prereleases', () => {
  const ordered = ['1.0.0-preview.2', '1.0.0-preview.10', '1.0.0-rc.1', '1.0.0', '1.0.129', '1.0.130-12', '1.0.130', '1.10.0', 'v2.0.0'];
  for (let i = 1; i < ordered.length; i++) {
    assert.ok(compareVersions(ordered[i - 1], ordered[i]) < 0, `${ordered[i - 1]} < ${ordered[i]}`);
    assert.ok(compareVersions(ordered[i], ordered[i - 1]) > 0, `${ordered[i]} > ${ordered[i - 1]}`);
  }
  assert.equal(compareVersions('v1.3.0', '1.3.0'), 0);
  assert.equal(latestStable(['2.0.17-preview.12', '2.0.16', '2.0.9', '1.0.0.1', 'nightly']), '2.0.16');
  assert.equal(latestStable(['2.0.17-preview.12']), null);
});

test('pins are read from package.json, .csproj and Cargo.toml in the forms that the labs use', () => {
  const pkg = JSON.stringify({ dependencies: { '@microsoft/mxc-sdk': '1.3.0' }, optionalDependencies: { '@microsoft/mxc-sdk-nvx-runtime-win32-x64': '1.3.0' } });
  assert.equal(npmPin(pkg, '@microsoft/mxc-sdk'), '1.3.0');
  assert.equal(npmPin(pkg, '@microsoft/mxc-sdk-nvx-runtime-win32-x64'), '1.3.0');
  assert.equal(npmPin(pkg, '@microsoft/copilot-sdk'), null);

  const csproj = '<ItemGroup>\n  <PackageReference Include="Microsoft.Mxc.Sdk" Version="1.3.0" />\n  <PackageReference Version="2.0.16" Include="Microsoft.Copilot.SDK" />\n</ItemGroup>';
  assert.equal(nugetPin(csproj, 'Microsoft.Mxc.Sdk'), '1.3.0');
  assert.equal(nugetPin(csproj, 'microsoft.copilot.sdk'), '2.0.16');
  assert.equal(nugetPin(csproj, 'Microsoft.Mxc.Sdk.Nvx.Runtime'), null);

  const cargo = '[package]\nname = "lab"\n\n[dependencies]\nmxc-sdk = { version = "=1.3.0", features = ["wslc"] }\ncopilot-sdk = "=2.0.16"\n';
  assert.equal(cratePin(cargo, 'mxc-sdk'), '1.3.0');
  assert.equal(cratePin(cargo, 'copilot-sdk'), '2.0.16');
  assert.equal(cratePin('[package]\nname = "mxc-sdk"\nversion = "1.3.0"\n', 'mxc-sdk'), null);
});

test('the watch reports newer versions and tags, mixed pins and registries that cannot be read', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'release-watch-'));
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  };
  const files = {
    'workshops/A/node/package.json': JSON.stringify({ dependencies: { '@microsoft/mxc-sdk': '1.3.0', '@microsoft/copilot-sdk': '2.0.16' }, optionalDependencies: { '@microsoft/mxc-sdk-nvx-runtime-win32-x64': '1.3.0' } }),
    'workshops/B/node/package.json': JSON.stringify({ dependencies: { '@microsoft/mxc-sdk': '1.2.0' } }),
    'workshops/A/dotnet/A.csproj': '<PackageReference Include="Microsoft.Mxc.Sdk" Version="1.3.0" /><PackageReference Include="Microsoft.Mxc.Sdk.Nvx.Runtime" Version="1.3.0" /><PackageReference Include="Microsoft.Copilot.SDK" Version="2.0.16" />',
    'workshops/A/rust/Cargo.toml': '[dependencies]\nmxc-sdk = "=1.3.0"\ncopilot-sdk = "=2.0.16"\n',
    'workshops/C/package.json': JSON.stringify({ dependencies: { '@github/copilot': '1.0.129' } }),
  };
  for (const [file, text] of Object.entries(files)) write(file, text);

  const npm = { '@microsoft%2Fmxc-sdk': '1.3.0', '@microsoft%2Fmxc-sdk-nvx-runtime-win32-x64': '1.3.0', '@microsoft%2Fcopilot-sdk': '2.0.17', '@github%2Fcopilot': '1.0.129' };
  const nuget = { 'Microsoft.Mxc.Sdk': '1.3.0', 'Microsoft.Mxc.Sdk.Nvx.Runtime': '1.3.0', 'Microsoft.Copilot.SDK': '2.0.16' };
  const seen = [];
  const reply = (status, body) => ({ ok: status === 200, status, json: async () => body });
  const fetch = async (url, init) => {
    seen.push({ url, headers: init.headers });
    const npmName = /^https:\/\/registry\.npmjs\.org\/(.+)$/.exec(url)?.[1];
    if (npmName) return reply(200, { 'dist-tags': { latest: npm[npmName], prerelease: '9.9.9-preview.1' } });
    if (url === 'https://api.nuget.org/v3/index.json') return reply(200, { resources: [{ '@type': 'SearchQueryService', '@id': 'https://search.example/query' }] });
    const nugetId = /^https:\/\/search\.example\/query\?q=packageid:([^&]+)&prerelease=false/.exec(url)?.[1];
    if (nugetId) return reply(200, { data: [{ version: nuget[decodeURIComponent(nugetId)] }] });
    if (url === 'https://crates.io/api/v1/crates/mxc-sdk') return reply(404, {});
    if (url === 'https://crates.io/api/v1/crates/copilot-sdk') return reply(200, { crate: { max_stable_version: '2.0.16', max_version: '2.0.17-preview.12' } });
    // The GitHub API refuses the token, and answers without it.
    if (url.startsWith('https://api.github.com/') && init.headers.Authorization) return reply(403, {});
    if (url.endsWith('/releases?per_page=30')) {
      return reply(200, [
        { tag_name: 'v1.5.0', draft: true, prerelease: false },
        { tag_name: 'v1.4.0-rc1', draft: false, prerelease: true },
        { tag_name: 'v1.3.0', draft: false, prerelease: false },
      ]);
    }
    if (url.endsWith('/tags?per_page=50')) return reply(200, [{ name: 'v1.4.0-rc2' }, { name: 'v1.4.0-rc1' }, { name: 'v1.3.0' }, { name: 'nightly' }]);
    throw new Error(`unexpected ${url}`);
  };

  try {
    const rows = await watchVersions({ root, files: Object.keys(files), mxcTag: 'v1.3.0', options: { fetch, token: 'test-token', retryDelayMs: 0 } });
    const byName = Object.fromEntries(rows.map((row) => [row.item.name, row]));
    assert.equal(byName['microsoft/mxc'].status, 'same');
    assert.deepEqual(byName['microsoft/mxc'].newerTags, ['v1.4.0-rc1', 'v1.4.0-rc2']);
    assert.equal(byName['@microsoft/mxc-sdk'].status, 'mixed');
    assert.equal(byName['@microsoft/mxc-sdk-nvx-runtime-win32-x64'].status, 'same');
    assert.equal(byName['Microsoft.Mxc.Sdk.Nvx.Runtime'].status, 'same');
    assert.equal(byName['mxc-sdk'].status, 'error');
    assert.match(byName['mxc-sdk'].detail, /HTTP 404/);
    assert.equal(byName['@microsoft/copilot-sdk'].status, 'newer');
    assert.equal(byName['@microsoft/copilot-sdk'].latest, '2.0.17');
    assert.equal(byName['copilot-sdk'].status, 'same');
    assert.equal(byName['@github/copilot'].status, 'same');
    assert.deepEqual(rows.filter(needsAttention).map((row) => row.item.name), ['microsoft/mxc', '@microsoft/mxc-sdk', '@microsoft/copilot-sdk']);
    assert.equal(seen.filter((request) => request.url === 'https://crates.io/api/v1/crates/mxc-sdk').length, 1, 'a 404 is not retried');
    assert.ok(seen.every((request) => request.headers['User-Agent']), 'every request names the client');

    const report = renderReport(rows, new Date('2026-12-26T00:00:00Z'));
    assert.match(report, /^\| `@microsoft\/copilot-sdk` \| npm \| 2\.0\.16 \(1 file\) \| 2\.0\.17 \| \*\*newer\*\* \|$/m);
    assert.match(report, /^\| `@microsoft\/mxc-sdk` \| npm \| 1\.3\.0 \(1 file\), 1\.2\.0 \(1 file\) \| 1\.3\.0 \| \*\*mixed\*\* \|$/m);
    assert.match(report, /\| error: https:\/\/crates\.io\/api\/v1\/crates\/mxc-sdk: HTTP 404 \|$/m);
    assert.match(report, /without a release:\*\* v1\.4\.0-rc1, v1\.4\.0-rc2$/m);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the release-watch issue is opened, rewritten, left alone or closed as the versions change', async () => {
  const table = (latest) => `| Package | Latest |\n|---|---|\n| \`@microsoft/copilot-sdk\` | ${latest} |`;
  const body = (latest, at, run) => `The release watch found versions that this guide does not use yet.\n\nChecked at ${at}.\n\n${table(latest)}\n\nThe release-watch workflow checks every day ([the run that wrote this](https://github.example/o/r/actions/runs/${run})). It rewrites this text when the versions change.\n`;
  assert.equal(comparableBody(body('2.0.17', '2026-12-26T00:37:00Z', 1)), comparableBody(body('2.0.17', '2026-12-27T00:41:12Z', 2).replaceAll('\n', '\r\n')));
  assert.notEqual(comparableBody(body('2.0.17', 'x', 1)), comparableBody(body('2.0.18', 'x', 1)));

  // A fake GitHub API: issues on two pages (a pull request with the same title must not count), and a log of every write.
  const sync = async (issues, attention, latest, { failWrites = false } = {}) => {
    const writes = [];
    const reply = (status, data) => ({ ok: status < 300, status, json: async () => data });
    const fetch = async (url, init = {}) => {
      assert.equal(init.headers.Authorization, 'Bearer test-token');
      const method = init.method ?? 'GET';
      if (method === 'GET') {
        const page = Number(/[?&]page=(\d+)/.exec(url)[1]);
        assert.match(url, /^https:\/\/api\.example\/repos\/o\/r\/issues\?state=all&per_page=100&page=\d+$/);
        const filler = Array.from({ length: 99 }, (_, i) => ({ number: 1000 + i, title: `Other ${i}`, state: 'open' }));
        return reply(200, page === 1 ? [{ number: 7, title: WATCH_ISSUE_TITLE, state: 'open', body: 'old', pull_request: {} }, ...filler] : issues);
      }
      writes.push({ method, url: url.replace('https://api.example/repos/o/r', ''), payload: JSON.parse(init.body) });
      return failWrites ? reply(500, {}) : reply(201, { number: 42 });
    };
    try {
      const result = await syncWatchIssue({ repo: 'o/r', token: 'test-token', api: 'https://api.example', attention, body: body(latest, '2026-12-27T00:37:00Z', 9), closeComment: 'closed by the watch', fetch, retryDelayMs: 0 });
      return { result, writes };
    } catch (error) {
      throw Object.assign(error, { writes });
    }
  };
  const open = (number, latest) => ({ number, title: WATCH_ISSUE_TITLE, state: 'open', body: body(latest, '2026-12-20T00:37:00Z', 3) });
  const closed = (number, latest) => ({ ...open(number, latest), state: 'closed' });

  let run = await sync([], 2, '2.0.17');
  assert.deepEqual(run.result, { action: 'created', number: 42 });
  assert.deepEqual(run.writes.map((write) => [write.method, write.url, write.payload.title]), [['POST', '/issues', WATCH_ISSUE_TITLE]]);
  assert.match(run.writes[0].payload.body, /2\.0\.17/);

  run = await sync([open(12, '2.0.17')], 2, '2.0.17');
  assert.deepEqual(run, { result: { action: 'unchanged', number: 12 }, writes: [] }, 'only the time and the run link changed');

  run = await sync([open(12, '2.0.17')], 2, '2.0.18');
  assert.deepEqual(run.result, { action: 'updated', number: 12 });
  assert.deepEqual(run.writes.map((write) => [write.method, write.url, Object.keys(write.payload)]), [['PATCH', '/issues/12', ['body']]]);

  run = await sync([open(5, '2.0.16'), closed(12, '2.0.17')], 2, '2.0.17');
  assert.deepEqual(run, { result: { action: 'unchanged', number: 12 }, writes: [] }, 'a maintainer closed the newest issue, and the versions are the same');

  run = await sync([closed(12, '2.0.17')], 2, '2.0.18');
  assert.deepEqual(run.result, { action: 'created', number: 42 });

  run = await sync([closed(5, '2.0.16'), open(12, '2.0.17')], 0, '2.0.17');
  assert.deepEqual(run.result, { action: 'closed', number: 12 });
  assert.deepEqual(run.writes, [
    { method: 'POST', url: '/issues/12/comments', payload: { body: 'closed by the watch' } },
    { method: 'PATCH', url: '/issues/12', payload: { state: 'closed', state_reason: 'completed' } },
  ]);

  run = await sync([closed(12, '2.0.17')], 0, '2.0.17');
  assert.deepEqual(run, { result: { action: 'none' }, writes: [] });

  await assert.rejects(sync([], 1, '2.0.17', { failWrites: true }), (error) => error.status === 500 && error.writes.length === 1 && /POST https:\/\/api\.example\/repos\/o\/r\/issues: HTTP 500/.test(error.message), 'a failed write is not repeated');
});
