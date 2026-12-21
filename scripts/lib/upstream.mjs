import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { showsPlainText } from './markdown.mjs';

export const MXC_TAG = 'v1.3.0';
export const MXC_COMMIT = '6ed7dd96129b1acce9abcf612a353e5ef93cf20c';
const MXC_REPO = 'https://github.com/microsoft/mxc.git';

const GITHUB_URL = /^https:\/\/github\.com\/microsoft\/mxc\/(blob|tree|raw|blame)\/([^/#?]+)(?:\/([^#?]*))?(?:\?([^#]*))?(#.*)?$/;
const RAW_URL = /^https:\/\/raw\.githubusercontent\.com\/microsoft\/mxc\/(?:refs\/tags\/)?([^/#?]+)\/([^#?]*)/;
const RELEASE_TAG = /^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?$/;
const LINE_FRAGMENT = /^#L(\d+)(?:-L(\d+))?$/;

/**
 * Returns the view, ref, path, query and fragment of a link into microsoft/mxc that names
 * a ref, or null for links that don't (issues, releases, the repository home page).
 */
export function parseUpstreamUrl(href) {
  let match = href.match(GITHUB_URL);
  if (match) {
    return {
      view: match[1],
      ref: match[2],
      path: decodeURIComponent(match[3] ?? '').replace(/\/$/, ''),
      query: match[4] ?? '',
      fragment: match[5] ?? '',
    };
  }
  match = href.match(RAW_URL);
  if (match) {
    return { view: 'raw', ref: match[1], path: decodeURIComponent(match[2]), query: '', fragment: '' };
  }
  return null;
}

/**
 * Checks one upstream link. Returns an error message, or null when the link is fine.
 * Links to other release tags are allowed (release notes and migration guides need them)
 * but only links to the pinned tag are checked against its file list.
 */
export function checkUpstreamLink(link, index) {
  const { view, ref, path: target, query, fragment } = link;
  if (view === 'blob' && /\.md$/i.test(target) && LINE_FRAGMENT.test(fragment) && !showsPlainText(query)) {
    return `add ?plain=1 before ${fragment}, because GitHub shows Markdown files rendered, without line numbers`;
  }
  const pinned = ref === MXC_TAG || ref === MXC_COMMIT;
  if (!pinned) {
    return RELEASE_TAG.test(ref) ? null : `link uses "${ref}"; pin microsoft/mxc links to ${MXC_TAG}`;
  }
  if (!index) return null;
  if (target !== '' && !index.has(target)) {
    return `${target} does not exist in microsoft/mxc ${MXC_TAG}`;
  }
  const lines = fragment.match(LINE_FRAGMENT);
  if (lines) {
    const last = Number(lines[2] ?? lines[1]);
    const count = index.lineCount(target);
    if (Number(lines[1]) > last) return `line range ${fragment} is reversed`;
    if (last > count) return `${target} has ${count} lines at ${MXC_TAG}; ${fragment} is out of range`;
  }
  return null;
}

/** File list and line counts of microsoft/mxc at the pinned tag, read from a git clone. */
export class UpstreamIndex {
  #dir;
  #files = new Set();
  #dirs = new Set(['']);
  #lineCounts = new Map();

  constructor(dir) {
    this.#dir = dir;
    const commit = git(dir, ['rev-parse', '--verify', `${MXC_TAG}^{commit}`], true) || git(dir, ['rev-parse', 'HEAD']);
    if (commit !== MXC_COMMIT) {
      throw new Error(`${dir} has ${MXC_TAG} at ${commit}; expected ${MXC_COMMIT}`);
    }
    for (const file of git(dir, ['ls-tree', '-r', '--name-only', MXC_COMMIT]).split('\n')) {
      if (file === '') continue;
      this.#files.add(file);
      const parts = file.split('/');
      for (let i = 1; i < parts.length; i++) this.#dirs.add(parts.slice(0, i).join('/'));
    }
  }

  /**
   * Uses MXC_SRC_DIR when it is set (an existing clone), otherwise a shallow,
   * blobless clone under .cache/ that is created on first use.
   */
  static load(repoRoot) {
    let dir = process.env.MXC_SRC_DIR;
    if (!dir) {
      dir = path.join(repoRoot, '.cache', `mxc-${MXC_TAG}`);
      if (!existsSync(dir)) {
        mkdirSync(path.dirname(dir), { recursive: true });
        execFileSync('git', ['-c', 'credential.helper=', 'clone', '--quiet', '--filter=blob:none', '--no-checkout',
          '--depth', '1', '--branch', MXC_TAG, MXC_REPO, dir], { stdio: 'inherit', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
      }
    }
    return new UpstreamIndex(dir);
  }

  has(target) {
    return this.#files.has(target) || this.#dirs.has(target);
  }

  lineCount(target) {
    if (!this.#files.has(target)) return 0;
    if (!this.#lineCounts.has(target)) {
      const text = execFileSync('git', ['-C', this.#dir, 'cat-file', '-p', `${MXC_COMMIT}:${target}`],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
      const parts = text.split('\n');
      this.#lineCounts.set(target, text.endsWith('\n') ? parts.length - 1 : parts.length);
    }
    return this.#lineCounts.get(target);
  }
}

function git(dir, args, allowFailure = false) {
  try {
    return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 }).trimEnd();
  } catch (error) {
    if (allowFailure) return '';
    throw error;
  }
}
