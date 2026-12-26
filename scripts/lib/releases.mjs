// The versions of MXC and of the Copilot packages: the ones that this guide pins, and the latest
// ones that GitHub and the public registries publish. Used by scripts/release-watch.mjs,
// scripts/release-watch-issue.mjs and scripts/copilot-sdk-drift.mjs. It uses only Node's built-in
// modules.
//
// The functions that read the network take a fetch function in their options, so that the tests
// can answer instead of the registries.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

export const USER_AGENT = 'getting-started-with-mxc release watch';

/** What the release watch compares. `pin` says where this guide's version comes from. */
export const WATCHED = [
  { name: 'microsoft/mxc', registry: 'GitHub Releases', kind: 'github', pin: 'tag' },
  { name: '@microsoft/mxc-sdk', registry: 'npm', kind: 'npm' },
  { name: '@microsoft/mxc-sdk-nvx-runtime-win32-x64', registry: 'npm', kind: 'npm' },
  { name: 'Microsoft.Mxc.Sdk', registry: 'NuGet', kind: 'nuget' },
  { name: 'Microsoft.Mxc.Sdk.Nvx.Runtime', registry: 'NuGet', kind: 'nuget' },
  { name: 'mxc-sdk', registry: 'crates.io', kind: 'crate' },
  { name: '@microsoft/copilot-sdk', registry: 'npm', kind: 'npm' },
  { name: 'Microsoft.Copilot.SDK', registry: 'NuGet', kind: 'nuget' },
  { name: 'copilot-sdk', registry: 'crates.io', kind: 'crate' },
  { name: '@github/copilot', registry: 'npm', kind: 'npm' },
];

// Versions ----------------------------------------------------------------------------------------

/** Splits a version such as v1.3.0 or 2.0.17-preview.12 into its parts, or returns null. */
export function parseVersion(text) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(text).trim());
  if (!match) return null;
  return { core: [Number(match[1]), Number(match[2]), Number(match[3])], pre: match[4] ? match[4].split('.') : [] };
}

/** Compares two versions by SemVer precedence: below 0 when a is older, 0 when equal, above 0 when newer. */
export function compareVersions(a, b) {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) throw new Error(`Not a version: ${x ? b : a}`);
  for (let i = 0; i < 3; i++) {
    if (x.core[i] !== y.core[i]) return x.core[i] - y.core[i];
  }
  // A release ranks above its prereleases.
  if (x.pre.length === 0 || y.pre.length === 0) return y.pre.length - x.pre.length;
  for (let i = 0; i < Math.min(x.pre.length, y.pre.length); i++) {
    const [p, q] = [x.pre[i], y.pre[i]];
    const [pNumber, qNumber] = [/^\d+$/.test(p), /^\d+$/.test(q)];
    if (pNumber && qNumber && Number(p) !== Number(q)) return Number(p) - Number(q);
    if (pNumber !== qNumber) return pNumber ? -1 : 1;
    if (!pNumber && p !== q) return p < q ? -1 : 1;
  }
  return x.pre.length - y.pre.length;
}

/** A version without a prerelease part, such as 2.0.16 but not 2.0.17-preview.12. */
export const isStable = (version) => parseVersion(version)?.pre.length === 0;

/** The newest stable version in a list, or null. Text that is not a version is ignored. */
export function latestStable(versions) {
  return versions.filter(isStable).sort(compareVersions).at(-1) ?? null;
}

// Pins --------------------------------------------------------------------------------------------

/** The version of a dependency in the text of a package.json, or null. */
export function npmPin(text, name) {
  const json = JSON.parse(text);
  for (const field of ['dependencies', 'optionalDependencies', 'devDependencies']) {
    if (json[field]?.[name]) return json[field][name];
  }
  return null;
}

/** The version of a PackageReference in the text of a .csproj, or null. */
export function nugetPin(text, id) {
  for (const [element] of text.matchAll(/<PackageReference\b[^>]*>/g)) {
    const include = /\bInclude="([^"]+)"/.exec(element)?.[1];
    if (include?.toLowerCase() === id.toLowerCase()) return /\bVersion="([^"]+)"/.exec(element)?.[1] ?? null;
  }
  return null;
}

/** The version requirement of a dependency in the text of a Cargo.toml, without a leading `=`, or null. */
export function cratePin(text, name) {
  const value = new RegExp(`^${name.replace(/[-_]/g, '[-_]')}\\s*=\\s*(.+)$`, 'm').exec(text)?.[1];
  if (!value) return null;
  const version = value.startsWith('"') ? /^"([^"]+)"/.exec(value)?.[1] : /\bversion\s*=\s*"([^"]+)"/.exec(value)?.[1];
  return version ? version.replace(/^=\s*/, '') : null;
}

const PIN_READERS = {
  npm: { files: /(?:^|\/)package\.json$/, read: npmPin },
  nuget: { files: /\.csproj$/, read: nugetPin },
  crate: { files: /(?:^|\/)Cargo\.toml$/, read: cratePin },
};

/** The project files of the labs that git tracks, as paths relative to the repository root. */
export function labProjectFiles(root) {
  return execFileSync('git', ['ls-files', '-z', '--', 'workshops/*package.json', 'workshops/*.csproj', 'workshops/*Cargo.toml'], { cwd: root, encoding: 'utf8' })
    .split('\0')
    .filter((file) => file !== '')
    .sort();
}

/**
 * Where this guide pins a package: a map from each version to the files that pin it.
 * @param {{ kind: string, name: string }} item an entry of WATCHED that is not the GitHub release
 * @param {string[]} files project files, relative to root
 */
export function findPins(root, item, files) {
  const reader = PIN_READERS[item.kind];
  const pins = new Map();
  for (const file of files.filter((name) => reader.files.test(name))) {
    const version = reader.read(readFileSync(path.join(root, file), 'utf8'), item.name);
    if (version) pins.set(version, [...(pins.get(version) ?? []), file]);
  }
  return pins;
}

// The network -------------------------------------------------------------------------------------

/**
 * Fetches JSON. It tries again after a server error, a rate limit or a network error.
 * @param {{ fetch?: typeof fetch, headers?: object, attempts?: number, retryDelayMs?: number }} [options]
 */
export async function getJson(url, { fetch = globalThis.fetch, headers = {}, attempts = 3, retryDelayMs = 2000 } = {}) {
  let failure;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', ...headers },
        signal: AbortSignal.timeout(30_000),
      });
      if (response.ok) return await response.json();
      failure = Object.assign(new Error(`${url}: HTTP ${response.status}`), { status: response.status });
      if (response.status < 500 && response.status !== 429) break;
    } catch (error) {
      failure = new Error(`${url}: ${error.message}`);
    }
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, retryDelayMs * attempt));
  }
  throw failure;
}

/** The version that npm installs by default: the dist-tag `latest`. */
export async function npmLatest(name, options = {}) {
  const data = await getJson(`https://registry.npmjs.org/${name.replace('/', '%2F')}`, {
    ...options,
    headers: { Accept: 'application/vnd.npm.install-v1+json' },
  });
  return data['dist-tags']?.latest ?? null;
}

/** The newest listed stable version on NuGet, from the search service that the service index names. */
export async function nugetLatestStable(id, options = {}) {
  const index = await getJson('https://api.nuget.org/v3/index.json', options);
  const search = index.resources?.find((resource) => resource['@type'] === 'SearchQueryService')?.['@id'];
  if (!search) throw new Error('The NuGet service index has no SearchQueryService');
  const query = `${search}?q=packageid:${encodeURIComponent(id)}&prerelease=false&semVerLevel=2.0.0&take=1`;
  const data = await getJson(query, options);
  return data.data?.[0]?.version ?? null;
}

/** The newest stable version on crates.io. */
export async function crateLatestStable(name, options = {}) {
  const data = await getJson(`https://crates.io/api/v1/crates/${encodeURIComponent(name)}`, options);
  return data.crate?.max_stable_version ?? null;
}

/** Reads the GitHub REST API, with the token when there is one, and without it if the token is refused. */
async function githubJson(url, { token, ...options } = {}) {
  const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (token) {
    try {
      return await getJson(url, { ...options, headers: { ...headers, Authorization: `Bearer ${token}` } });
    } catch (error) {
      if (error.status !== 401 && error.status !== 403) throw error;
    }
  }
  return getJson(url, { ...options, headers });
}

/**
 * The releases of a repository: the newest stable one, and the tags newer than `than` that are
 * prereleases or have no release yet, such as release candidates.
 */
export async function githubReleases(repo, than, options = {}) {
  const releases = (await githubJson(`https://api.github.com/repos/${repo}/releases?per_page=30`, options))
    .filter((release) => !release.draft && parseVersion(release.tag_name));
  const released = new Set(releases.filter((release) => !release.prerelease).map((release) => release.tag_name));
  const tags = (await githubJson(`https://api.github.com/repos/${repo}/tags?per_page=50`, options))
    .map((tag) => tag.name)
    .filter((name) => parseVersion(name) && compareVersions(name, than) > 0 && !released.has(name));
  return { latest: latestStable([...released]), newerTags: tags.sort(compareVersions) };
}

/** The latest version of an entry of WATCHED, as its registry publishes it. */
export async function latestOf(item, options = {}) {
  switch (item.kind) {
    case 'npm': return npmLatest(item.name, options);
    case 'nuget': return nugetLatestStable(item.name, options);
    case 'crate': return crateLatestStable(item.name, options);
    default: throw new Error(`Unknown kind ${item.kind}`);
  }
}

// The comparison ----------------------------------------------------------------------------------

/** newer, older or same when every file pins one version; mixed or not pinned otherwise. */
export function statusOf(pins, latest) {
  if (pins.size === 0) return 'not pinned';
  if (pins.size > 1) return 'mixed';
  const order = compareVersions(latest, [...pins.keys()][0]);
  return order > 0 ? 'newer' : order < 0 ? 'older' : 'same';
}

/**
 * Compares this guide's versions with the latest ones, for every entry of WATCHED. A registry that
 * cannot be read gives the status `error` with the reason in `detail`.
 * @param {{ root: string, files: string[], mxcTag: string, options?: object }} input
 */
export async function watchVersions({ root, files, mxcTag, options = {} }) {
  const rows = [];
  for (const item of WATCHED) {
    const pins = item.pin === 'tag' ? new Map([[mxcTag, ['scripts/lib/upstream.mjs']]]) : findPins(root, item, files);
    const row = { item, pins, latest: null, newerTags: [] };
    try {
      if (item.kind === 'github') Object.assign(row, await githubReleases(item.name, mxcTag, options));
      else row.latest = await latestOf(item, options);
      if (!row.latest) throw new Error(`${item.registry} returned no version`);
      row.status = statusOf(pins, row.latest);
    } catch (error) {
      Object.assign(row, { status: 'error', detail: error.message });
    }
    rows.push(row);
  }
  return rows;
}

/** A row that a maintainer should look at: a newer version or tag, or a pin that is not one version. */
export const needsAttention = (row) => ['newer', 'older', 'mixed', 'not pinned'].includes(row.status) || row.newerTags.length > 0;

const cell = (text) => String(text).replaceAll('|', '\\|').replaceAll('\n', ' ');

/** The rows as a Markdown table, with the tags that have no release yet. */
export function renderReport(rows, checkedAt) {
  const lines = [
    `Checked at ${checkedAt.toISOString().replace(/\.\d+Z$/, 'Z')}.`,
    '',
    '| Package | Registry | This guide | Latest | Status |',
    '|---|---|---|---|---|',
  ];
  for (const row of rows) {
    const pinned = [...row.pins].map(([version, where]) => (row.item.pin === 'tag' ? version : `${version} (${where.length} ${where.length === 1 ? 'file' : 'files'})`));
    const status = row.status === 'error' ? `error: ${row.detail}` : needsAttention(row) && row.status !== 'same' ? `**${row.status}**` : row.status;
    lines.push(`| \`${row.item.name}\` | ${row.item.registry} | ${cell(pinned.join(', ') || '—')} | ${cell(row.latest ?? '—')} | ${cell(status)} |`);
  }
  for (const row of rows.filter((item) => item.newerTags.length > 0)) {
    lines.push('', `**Tags in ${row.item.name} newer than ${[...row.pins.keys()][0]} without a release:** ${row.newerTags.join(', ')}`);
  }
  return lines.join('\n');
}

// The release-watch issue -------------------------------------------------------------------------

export const WATCH_ISSUE_TITLE = 'Release watch: newer versions than this guide uses';

/** An issue body without the lines that change on every run: the time of the check and the run link. */
export function comparableBody(body) {
  return String(body ?? '').replaceAll('\r\n', '\n').split('\n')
    .filter((line) => !line.startsWith('Checked at ') && !line.includes('/actions/runs/'))
    .join('\n')
    .trim();
}

/** Sends one change to the GitHub REST API. A change is never repeated: a failure ends the run. */
async function githubSend(method, url, payload, { token, fetch = globalThis.fetch }) {
  const response = await fetch(url, {
    method,
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw Object.assign(new Error(`${method} ${url}: HTTP ${response.status}`), { status: response.status });
  return response.json();
}

/**
 * Keeps the release-watch issue in step with the check. It looks at the newest issue with the title,
 * open or closed. When rows need attention, it changes nothing if that issue already shows the same
 * versions (so an issue that a maintainer closed stays closed until the versions change), rewrites
 * the body of an open issue, and opens a new issue otherwise. When no row needs attention, it closes
 * an open issue with a comment.
 * @returns {Promise<{ action: 'created' | 'updated' | 'unchanged' | 'closed' | 'none', number?: number }>}
 */
export async function syncWatchIssue({ repo, token, body, attention, closeComment, title = WATCH_ISSUE_TITLE, api = 'https://api.github.com', fetch = globalThis.fetch, retryDelayMs }) {
  const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', Authorization: `Bearer ${token}` };
  const issues = [];
  for (let page = 1; page <= 10; page++) {
    const items = await getJson(`${api}/repos/${repo}/issues?state=all&per_page=100&page=${page}`, { fetch, headers, retryDelayMs });
    issues.push(...items.filter((item) => !item.pull_request && item.title === title));
    if (items.length < 100) break;
  }
  const newest = issues.sort((a, b) => b.number - a.number)[0];
  const issueUrl = (number) => `${api}/repos/${repo}/issues/${number}`;
  if (attention > 0) {
    if (newest && comparableBody(newest.body) === comparableBody(body)) return { action: 'unchanged', number: newest.number };
    if (newest?.state === 'open') {
      await githubSend('PATCH', issueUrl(newest.number), { body }, { token, fetch });
      return { action: 'updated', number: newest.number };
    }
    const created = await githubSend('POST', `${api}/repos/${repo}/issues`, { title, body }, { token, fetch });
    return { action: 'created', number: created.number };
  }
  if (newest?.state !== 'open') return { action: 'none' };
  await githubSend('POST', `${issueUrl(newest.number)}/comments`, { body: closeComment }, { token, fetch });
  await githubSend('PATCH', issueUrl(newest.number), { state: 'closed', state_reason: 'completed' }, { token, fetch });
  return { action: 'closed', number: newest.number };
}
