// Figures in the docs: each figure is placed with a marker line, <!-- figure:F01 -->, and
// scripts/publish-figures.mjs replaces the marker with the image and its long description,
// taken from the figure's manifest. The generated block ends with <!-- /figure:F01 -->, so
// that it can be refreshed in place when a figure changes.

import path from 'node:path';

export const FIGURE_ROOT = 'assets/figures';

const START = /^<!-- figure:([A-Za-z0-9-]+) -->$/;
const end = (id) => `<!-- /figure:${id} -->`;
const FENCE = /^\s{0,3}(`{3,}|~{3,})/;

const LABELS = {
  en: { alt: (id, title) => `Figure ${id}: ${title}`, summary: (id) => `Description of Figure ${id}` },
  ja: { alt: (id, title) => `図 ${id}：${title}`, summary: (id) => `図 ${id} の説明` },
};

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
