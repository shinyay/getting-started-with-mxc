import MarkdownIt from 'markdown-it';
import GithubSlugger from 'github-slugger';

const md = new MarkdownIt({ html: true, linkify: false });

const HTML_URL_ATTR = /\b(?:href|src)\s*=\s*(["'])(.*?)\1/gi;
const HTML_ID_ATTR = /\b(?:id|name)\s*=\s*(["'])(.*?)\1/gi;

/**
 * Parses a Markdown document into the parts the repository checks need.
 * Line numbers are 1-based. Links inside a paragraph report the paragraph's first line.
 */
export function parseMarkdown(source) {
  const tokens = md.parse(source, {});
  const lines = source.split(/\r?\n/);
  const slugger = new GithubSlugger();
  const result = { headings: [], links: [], fences: [], unrendered: [], ids: new Set(), tables: 0 };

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
        break;
      case 'html_block':
        collectHtml(token.content, line, result);
        break;
      case 'inline':
        walkInline(token.children ?? [], line, result);
        break;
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
