// Figures in the docs: each figure is placed with a marker line, <!-- figure:F01 -->, and
// scripts/publish-figures.mjs replaces the marker with the image and its long description,
// taken from the figure's manifest. The generated block ends with <!-- /figure:F01 -->, so
// that it can be refreshed in place when a figure changes.

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const FIGURE_ROOT = 'assets/figures';

const START = /^<!-- figure:([A-Za-z0-9-]+) -->$/;
const end = (id) => `<!-- /figure:${id} -->`;
const FENCE = /^\s{0,3}(`{3,}|~{3,})/;

const LABELS = {
  en: { alt: (id, title) => `Figure ${id}: ${title}`, summary: (id) => `Description of Figure ${id}` },
  ja: { alt: (id, title) => `図 ${id}：${title}`, summary: (id) => `図 ${id} の説明` },
};

const pngOf = (figure) => figure.png ?? figure.file.replace(/\.svg$/, '.png');
const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/** The files that a figure manifest lists: each figure's SVG and PNG, then the license files. */
export function manifestFiles(manifest) {
  return [...manifest.figures.flatMap((figure) => [figure.file, pngOf(figure)]), ...(manifest.licenses ?? [])];
}

/**
 * The documents that can show figures in one language, as paths relative to root with
 * forward slashes: every Markdown file under docs/<lang>/, and the guides directly under
 * workshops/ that are named <name>.<lang>.md, such as workshops/facilitator-guide.en.md.
 * The README of workshops/ is named README.md and README.ja.md, so it is not one of them.
 */
export function figureDocuments(root, lang) {
  const walk = (dir) =>
    existsSync(dir)
      ? readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) return walk(full);
          return entry.name.endsWith('.md') ? [full] : [];
        })
      : [];
  const workshops = path.join(root, 'workshops');
  const guides = existsSync(workshops)
    ? readdirSync(workshops, { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith(`.${lang}.md`) && !entry.name.startsWith('README.'))
        .map((entry) => path.join(workshops, entry.name))
    : [];
  return [...walk(path.join(root, 'docs', lang)), ...guides].map((file) => path.relative(root, file).split(path.sep).join('/'));
}

/**
 * Compares the figure files in dir with the manifest that the figure build wrote. Each SVG
 * must match the size and hash in the manifest, each PNG must have been rendered from that
 * SVG and match the hash recorded then, and each license file must exist. With strict, SVG,
 * PNG and license files that the manifest does not list are reported too. Messages show
 * paths under label.
 */
export function checkFigureFiles(dir, manifest, { label = dir, strict = false } = {}) {
  const problems = [];
  const read = (file) => (existsSync(path.join(dir, file)) ? readFileSync(path.join(dir, file)) : null);
  for (const figure of manifest.figures) {
    const svg = read(figure.file);
    if (!svg) problems.push(`${label}/${figure.file} is missing`);
    else if (svg.length !== figure.bytes || sha256(svg) !== figure.svgSha256) problems.push(`${label}/${figure.file} differs from the manifest`);
    const png = read(pngOf(figure));
    if (!png) problems.push(`${label}/${pngOf(figure)} is missing`);
    else if (figure.render?.svgSha256 !== figure.svgSha256) problems.push(`${label}/${pngOf(figure)} was not rendered from the current ${figure.file}`);
    else if (sha256(png) !== figure.render.pngSha256) problems.push(`${label}/${pngOf(figure)} differs from the manifest`);
  }
  for (const file of manifest.licenses ?? []) {
    if (!existsSync(path.join(dir, file))) problems.push(`${label}/${file} is missing`);
  }
  if (strict) {
    const listed = new Set(manifestFiles(manifest));
    const licenses = path.join(dir, 'licenses');
    const present = [
      ...readdirSync(dir).filter((file) => /\.(?:svg|png)$/i.test(file)),
      ...(existsSync(licenses) ? readdirSync(licenses).map((file) => `licenses/${file}`) : []),
    ];
    for (const file of present) {
      if (!listed.has(file)) problems.push(`${label}/${file} is not in the manifest`);
    }
  }
  return problems;
}

/** Escapes characters that Markdown or HTML would otherwise interpret in plain text. */
export function escapeMarkdown(text) {
  const escaped = text.replace(/[\\`*_[\]<>]/g, (c) => `\\${c}`);
  return /^[#+=-]/.test(escaped) ? `\\${escaped}` : escaped;
}

/** Returns the Markdown block for one figure, as seen from the document at docPath. */
export function renderFigureBlock(figure, lang, docPath) {
  const labels = LABELS[lang];
  if (!labels) throw new Error(`no figure labels for language "${lang}"`);
  const target = path.posix.relative(path.posix.dirname(docPath), `${FIGURE_ROOT}/${lang}/${figure.file}`);
  return [
    `<!-- figure:${figure.id} -->`,
    `![${escapeMarkdown(labels.alt(figure.id, figure.title))}](${target})`,
    '',
    '<details>',
    `<summary>${labels.summary(figure.id)}</summary>`,
    '',
    escapeMarkdown(figure.desc),
    '',
    '</details>',
    end(figure.id),
  ].join('\n');
}

/**
 * Writes or refreshes every figure block in a document. A marker line on its own becomes a
 * block; an existing block, from its marker to its end line, is replaced. Markers inside
 * code blocks are left alone. Returns the new text, the ids placed, and unknown ids.
 */
export function updateFigureBlocks(text, lang, docPath, figures) {
  const crlf = text.includes('\r\n');
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  const placed = [];
  const unknown = [];
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = line.match(FENCE);
    if (fence) {
      if (fenceMatch && fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length && line.trim() === fenceMatch[1]) fence = null;
      out.push(line);
      continue;
    }
    if (fenceMatch) {
      fence = fenceMatch[1];
      out.push(line);
      continue;
    }
    const start = line.trim().match(START);
    if (!start) {
      out.push(line);
      continue;
    }
    const id = start[1];
    const figure = figures.get(id);
    let last = i;
    for (let j = i + 1; j < lines.length; j++) {
      if (lines[j].trim() === end(id)) {
        last = j;
        break;
      }
      if (START.test(lines[j].trim()) || /^#{1,6}\s/.test(lines[j])) break;
    }
    if (!figure) {
      unknown.push(id);
      out.push(...lines.slice(i, last + 1));
    } else {
      placed.push(id);
      out.push(...renderFigureBlock(figure, lang, docPath).split('\n'));
    }
    i = last;
  }
  const result = out.join('\n');
  return { text: crlf ? result.replace(/\n/g, '\r\n') : result, placed, unknown };
}
