import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { parseMarkdown } from '../lib/markdown.mjs';
import { isParityExempt } from '../lib/parity.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SKILLS = path.join(ROOT, '.github', 'skills');
const skills = readdirSync(SKILLS, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
const read = (file) => readFileSync(file, 'utf8');

// The fields of the Agent Skills specification: https://agentskills.io/specification
const FIELDS = new Set(['name', 'description', 'license', 'compatibility', 'metadata', 'allowed-tools']);

/**
 * Reads the front matter strictly: one `key: value` per line, where the value is a plain word or a single
 * double-quoted string without escapes or inner double quotes, so that it reads the same in YAML and JSON.
 */
function frontMatter(source) {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(source);
  assert.ok(match, 'starts with front matter between two --- lines');
  const fields = {};
  for (const line of match[1].split('\n')) {
    const field = /^([a-z-]+): (.+)$/.exec(line);
    assert.ok(field, `front matter line is "key: value": ${line}`);
    const [, key, raw] = field;
    assert.ok(!(key in fields), `${key} appears once`);
    assert.match(raw, /^(?:"[^"\\]*"|[A-Za-z0-9.+-]+)$/, `${key} is a plain word or one double-quoted string`);
    fields[key] = raw.startsWith('"') ? JSON.parse(raw) : raw;
  }
  return { fields, body: source.slice(match[0].length) };
}

/** The scripts that a SKILL.md runs, from the `node .github/skills/…` lines of its code blocks. */
function scriptsOf(doc) {
  const scripts = doc.fences.flatMap((fence) => [...fence.content.matchAll(/^node (\.github\/skills\/\S+\.mjs)/gm)].map((m) => m[1]));
  return [...new Set(scripts)];
}

/** The options in the first column of the tables whose first header cell is "Option". */
function documentedOptions(source) {
  const options = [];
  let inTable = false;
  for (const line of source.split('\n')) {
    const cells = line.trim().startsWith('|') ? line.trim().split(/(?<!\\)\|/).slice(1, -1).map((cell) => cell.trim()) : null;
    if (!cells) inTable = false;
    else if (cells[0] === 'Option') inTable = true;
    else if (inTable) options.push(...[...cells[0].matchAll(/--[a-z][a-z-]*/g)].map((m) => m[0]));
  }
  return options;
}

test('each skill follows the Agent Skills specification and pre-approves no tool', () => {
  assert.ok(skills.length > 0);
  for (const name of skills) {
    const source = read(path.join(SKILLS, name, 'SKILL.md'));
    const { fields, body } = frontMatter(source);
    for (const key of Object.keys(fields)) assert.ok(FIELDS.has(key), `${name}: ${key} is not a field of the specification`);
    assert.equal(fields.name, name, `${name}: the name matches the folder`);
    assert.match(fields.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(fields.name.length <= 64);
    assert.ok(fields.description.length >= 1 && fields.description.length <= 1024, `${name}: description has ${fields.description.length} characters`);
    // People ask in Japanese too, so the description also lists Japanese requests.
    assert.match(fields.description, /[\u3040-\u30ff\u4e00-\u9fff]/, `${name}: the description has Japanese triggers`);
    assert.equal(fields.license, 'MIT');
    assert.ok(fields.compatibility.length >= 1 && fields.compatibility.length <= 500);
    // .github/skills/README.md says that no skill pre-approves a tool, so Copilot asks before it runs a script.
    assert.equal(fields['allowed-tools'], undefined, `${name}: pre-approves tools`);
    assert.ok(body.split('\n').length < 500, `${name}: SKILL.md has 500 lines or more`);
    assert.ok(!read(path.join(SKILLS, name, 'SKILL.ja.md')).startsWith('---'), `${name}: SKILL.ja.md has front matter`);
  }
});

test('the parity check compares the skills with their Japanese translations', () => {
  for (const file of ['.github/skills/README.md', ...skills.flatMap((name) => [`.github/skills/${name}/SKILL.md`, `.github/skills/${name}/SKILL.ja.md`])]) {
    assert.equal(isParityExempt(file), false, file);
  }
  assert.equal(isParityExempt('.github/workflows/docs-check.yml'), true);
});

test('each SKILL.md runs scripts that exist and documents every option that they take', () => {
  for (const name of skills) {
    const source = read(path.join(SKILLS, name, 'SKILL.md'));
    const scripts = scriptsOf(parseMarkdown(source));
    assert.ok(scripts.length > 0, `${name}: no script in a code block`);
    const help = [];
    for (const script of scripts) {
      assert.ok(script.startsWith(`.github/skills/${name}/scripts/`), `${name}: runs ${script}, which belongs to another skill`);
      assert.ok(existsSync(path.join(ROOT, script)), `${name}: ${script} does not exist`);
      const usage = execFileSync(process.execPath, [path.join(ROOT, script), '--help'], { encoding: 'utf8' });
      const options = [...usage.matchAll(/--[a-z][a-z-]*/g)].map((m) => m[0]).filter((option) => option !== '--help');
      // The help of readiness.mjs also names an option of MXC's executor, `--available-backends`, which SKILL.md names too.
      for (const option of options) assert.ok(source.includes(option), `${name}: SKILL.md does not mention ${option} of ${path.basename(script)}`);
      help.push(...options);
    }
    for (const option of documentedOptions(source)) assert.ok(help.includes(option), `${name}: SKILL.md documents ${option}, which no script takes`);
  }
});
