import path from 'node:path';
import { splitHref } from './markdown.mjs';

const EXEMPT = [/^\.github\/(?!skills\/)/, /^schemas\//, /^scripts\/fixtures\//, /^node_modules\//];
const LOCALIZED_MARKER = /^<!--\s*localized\s*-->$/;
const LOCALE_SEGMENT = {
  'learn.microsoft.com': /^\/[a-z]{2}-[a-z]{2}(?=\/|$)/i,
  'support.microsoft.com': /^\/[a-z]{2}-[a-z]{2}(?=\/|$)/i,
  'techcommunity.microsoft.com': /^\/[a-z]{2}-[a-z]{2}(?=\/|$)/i,
  'www.microsoft.com': /^\/[a-z]{2}-[a-z]{2}(?=\/|$)/i,
  'docs.github.com': /^\/(?:en|ja|es|pt|zh|ru|fr|ko|de)(?=\/|$)/,
};

export function isParityExempt(file) {
  return EXEMPT.some((pattern) => pattern.test(file));
}

/**
 * Returns the language of a file and the path of its counterpart, or null when the file
 * has no counterpart rule (for example, a script outside docs/en and docs/ja).
 * Files under an `en` or `ja` directory pair by directory; other Markdown files pair
 * `name.md` (or `name.en.md`) with `name.ja.md`.
 */
export function counterpartOf(file, exists) {
  const parts = file.split('/');
  const en = parts.indexOf('en');
  const ja = parts.indexOf('ja');
  if (en >= 0 && (ja < 0 || en < ja)) return { lang: 'en', other: replaceAt(parts, en, 'ja') };
  if (ja >= 0) return { lang: 'ja', other: replaceAt(parts, ja, 'en') };
  if (!file.endsWith('.md')) return null;
  if (file.endsWith('.ja.md')) {
    const base = file.slice(0, -'.ja.md'.length);
    return { lang: 'ja', other: exists(`${base}.en.md`) ? `${base}.en.md` : `${base}.md` };
  }
  if (file.endsWith('.en.md')) return { lang: 'en', other: `${file.slice(0, -'.en.md'.length)}.ja.md` };
  return { lang: 'en', other: `${file.slice(0, -'.md'.length)}.ja.md` };
}

function replaceAt(parts, index, value) {
  const copy = [...parts];
  copy[index] = value;
  return copy.join('/');
}

/**
 * Normalizes a link target so that the English and Japanese versions of a document
 * produce the same value: Japanese paths map to their English counterparts, locale
 * segments are removed from documentation URLs, and heading anchors are dropped
 * because they differ by language. Line anchors (#L10) are kept on URLs. Links within
 * this repository keep only the path, because both their anchors and line numbers
 * differ by language.
 */
export function normalizeTarget(href, fromFile) {
  if (/^https?:\/\//i.test(href)) {
    let url;
    try {
      url = new URL(href);
    } catch {
      return href;
    }
    const host = url.hostname.toLowerCase();
    const pathname = LOCALE_SEGMENT[host] ? url.pathname.replace(LOCALE_SEGMENT[host], '') : url.pathname;
    const fragment = /^#L\d+/.test(url.hash) ? url.hash : '';
    return `${url.protocol}//${host}${pathname}${url.search}${fragment}`;
  }
  if (href.startsWith('#')) return '#';
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return href;
  const target = splitHref(href).path;
  if (target === '') return '#';
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), safeDecode(target)));
  return toEnglishPath(resolved);
}

function toEnglishPath(file) {
  const parts = file.split('/');
  const ja = parts.indexOf('ja');
  if (ja >= 0) parts[ja] = 'en';
  return parts.join('/').replace(/\.(?:ja|en)\.md$/, '.md');
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Compares the parsed English and Japanese versions of a document. Returns error messages. */
export function compareDocuments(enFile, en, jaFile, ja) {
  const errors = [];
  const enLevels = en.headings.map((h) => h.level).join(',');
  const jaLevels = ja.headings.map((h) => h.level).join(',');
  if (enLevels !== jaLevels) {
    const index = firstDifference(en.headings.map((h) => h.level), ja.headings.map((h) => h.level));
    const enHeading = en.headings[index];
    const jaHeading = ja.headings[index];
    errors.push(`headings differ at #${index + 1}: en ${describeHeading(enHeading)} / ja ${describeHeading(jaHeading)}`);
  }

  if (en.fences.length !== ja.fences.length) {
    errors.push(`code block count differs: en ${en.fences.length} / ja ${ja.fences.length}`);
  } else {
    en.fences.forEach((enFence, i) => {
      const jaFence = ja.fences[i];
      if (enFence.lang !== jaFence.lang) {
        errors.push(`code block #${i + 1} language differs: en "${enFence.lang}" (line ${enFence.line}) / ja "${jaFence.lang}" (line ${jaFence.line})`);
        return;
      }
      const localized = enFence.lang === 'mermaid' || LOCALIZED_MARKER.test(enFence.marker) || LOCALIZED_MARKER.test(jaFence.marker);
      if (!localized && enFence.content !== jaFence.content) {
        errors.push(`code block #${i + 1} content differs: en line ${enFence.line} / ja line ${jaFence.line} (mark intentionally translated blocks with <!-- localized -->)`);
      }
    });
  }

  if (en.tables !== ja.tables) {
    errors.push(`table count differs: en ${en.tables} / ja ${ja.tables}`);
  } else {
    en.tableRows.forEach((enTable, i) => {
      const jaTable = ja.tableRows[i];
      if (enTable.rows !== jaTable.rows) {
        errors.push(`table #${i + 1} row count differs: en ${enTable.rows} (line ${enTable.line}) / ja ${jaTable.rows} (line ${jaTable.line})`);
      }
    });
  }

  const enTargets = count(en.links.map((l) => normalizeTarget(l.href, enFile)));
  const jaTargets = count(ja.links.map((l) => normalizeTarget(l.href, jaFile)));
  const missing = difference(enTargets, jaTargets);
  const extra = difference(jaTargets, enTargets);
  if (missing.length > 0) errors.push(`links only in en: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ` (+${missing.length - 5} more)` : ''}`);
  if (extra.length > 0) errors.push(`links only in ja: ${extra.slice(0, 5).join(', ')}${extra.length > 5 ? ` (+${extra.length - 5} more)` : ''}`);
  return errors;
}

function describeHeading(heading) {
  return heading ? `h${heading.level} "${heading.text}" (line ${heading.line})` : '(none)';
}

function firstDifference(a, b) {
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) if (a[i] !== b[i]) return i;
  return length;
}

function count(values) {
  const map = new Map();
  for (const value of values) map.set(value, (map.get(value) ?? 0) + 1);
  return map;
}

function difference(a, b) {
  const result = [];
  for (const [value, n] of a) {
    const missing = n - (b.get(value) ?? 0);
    for (let i = 0; i < missing; i++) result.push(value);
  }
  return result;
}
