import MarkdownIt from 'markdown-it';
import GithubSlugger from 'github-slugger';

const md = new MarkdownIt({ html: true, linkify: false });

const HTML_URL_ATTR = /\b(?:href|src)\s*=\s*(["'])(.*?)\1/gi;
const HTML_ID_ATTR = /\b(?:id|name)\s*=\s*(["'])(.*?)\1/gi;
const LAB_ID_AT_START = /^(L[1-4]00-\d\d)\s*[:：]/;

/** A line anchor such as `L10` or `L10-L20`, without the `#`. */
export const LINE_ANCHOR = /^L(\d+)(?:-L(\d+))?$/;

/** Splits a link target into its path, its query without `?` and its fragment without `#`. */
export function splitHref(href) {
  const hash = href.indexOf('#');
  const beforeHash = hash < 0 ? href : href.slice(0, hash);
  const question = beforeHash.indexOf('?');
  return {
    path: question < 0 ? beforeHash : beforeHash.slice(0, question),
    query: question < 0 ? '' : beforeHash.slice(question + 1),
    anchor: hash < 0 ? '' : href.slice(hash + 1),
  };
}

/** GitHub shows a Markdown file rendered, without line numbers, unless the URL has `?plain=1`. */
export function showsPlainText(query) {
  return new URLSearchParams(query).get('plain') === '1';
}

/**
 * Blanks out the YAML front matter at the start of a document, such as the one that starts an Agent
 * Skill's SKILL.md. GitHub shows front matter as a table, not as Markdown: parsed as Markdown, its
 * closing `---` would turn the last line of YAML into a heading. The line count is kept, so that line
 * numbers stay right.
 */
export function stripFrontMatter(source) {
  const match = /^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/.exec(source);
  return match ? match[0].replace(/[^\r\n]/g, '') + source.slice(match[0].length) : source;
}

/**
 * Parses a Markdown document into the parts the repository checks need.
 * Line numbers are 1-based. Links inside a paragraph report the paragraph's first line.
 * `labItems` lists the list items that start with a lab ID as plain text ("- L400-05: …").
 */
export function parseMarkdown(source) {
  const text = stripFrontMatter(source);
  const tokens = md.parse(text, {});
  const lines = text.split(/\r?\n/);
  const slugger = new GithubSlugger();
  const result = { headings: [], links: [], fences: [], unrendered: [], ids: new Set(), tables: 0, tableRows: [], labItems: [] };

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const line = token.map ? token.map[0] + 1 : 0;
    switch (token.type) {
      case 'heading_open': {
        const text = inlineText(tokens[i + 1].children ?? []);
        result.headings.push({ level: Number(token.tag.slice(1)), text, slug: slugger.slug(text), line });
        break;
      }
      case 'fence': {
        const info = token.info.trim();
        result.fences.push({
          info,
          lang: info.split(/\s+/)[0] ?? '',
          content: token.content.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, ''),
          line,
          marker: previousNonEmptyLine(lines, token.map[0]),
        });
        break;
      }
      case 'table_open':
        result.tables++;
        result.tableRows.push({ rows: 0, line });
        break;
      case 'tr_open':
        if (result.tableRows.length > 0) result.tableRows[result.tableRows.length - 1].rows++;
        break;
      case 'html_block':
        collectHtml(token.content, line, result);
        break;
      case 'inline': {
        const first = token.children?.[0];
        if (tokens[i - 1]?.type === 'paragraph_open' && tokens[i - 2]?.type === 'list_item_open' && first?.type === 'text') {
          const id = LAB_ID_AT_START.exec(first.content)?.[1];
          if (id) result.labItems.push({ id, line });
        }
        walkInline(token.children ?? [], line, result);
        break;
      }
      default:
        break;
    }
  }
  return result;
}

function inlineText(children) {
  return children
    .filter((child) => child.type === 'text' || child.type === 'code_inline')
    .map((child) => child.content)
    .join('');
}

function walkInline(children, line, result) {
  for (const child of children) {
    if (child.type === 'link_open') {
      result.links.push({ href: child.attrGet('href') ?? '', line, kind: 'link' });
    } else if (child.type === 'image') {
      result.links.push({ href: child.attrGet('src') ?? '', line, kind: 'image' });
    } else if (child.type === 'html_inline') {
      collectHtml(child.content, line, result);
    } else if (child.type === 'text' && child.content.includes('**')) {
      result.unrendered.push({ line, text: child.content.trim() });
    }
  }
}

function collectHtml(html, line, result) {
  for (const match of html.matchAll(HTML_URL_ATTR)) {
    result.links.push({ href: match[2], line, kind: 'html' });
  }
  for (const match of html.matchAll(HTML_ID_ATTR)) {
    result.ids.add(match[2]);
  }
}

function previousNonEmptyLine(lines, index) {
  for (let i = index - 1; i >= 0; i--) {
    const text = lines[i].trim();
    if (text !== '') return text;
  }
  return '';
}
