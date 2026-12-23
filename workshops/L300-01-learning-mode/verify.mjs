// Verifies lab L300-01 on Windows: builds and runs the learning-mode program in each SDK language,
// checks each step's output and record, checks the request that the program saves for wxc-exec,
// and checks that the programs print the same output. Then, when wxc-exec is found, runs part 5:
// wxc-exec --audit, the policy that it suggests, and the tool under that policy.
// On other systems it checks only that each program stops with its message, because Learning Mode
// needs Windows ProcessContainer.
//
// Usage: node verify.mjs [--lang node,dotnet,rust] [--rust-exe <path>]
//   --lang      the languages to run (all three by default). A language whose tools are missing
//               is skipped, with the reason.
//   --rust-exe  run this prebuilt Rust program instead of building it with cargo.
// wxc-exec is found through the MXC_EXECUTOR environment variable (a full path) or PATH.

import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Checks, expect, findExecutor, findOnPath, hostDescription, run } from '../_shared/verify.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const windows = process.platform === 'win32';
const { values: options } = parseArgs({
  options: {
    lang: { type: 'string', default: 'node,dotnet,rust' },
    'rust-exe': { type: 'string' },
  },
});

// The SDK version that each program uses, read from its project files.
function sdkVersion(language) {
  try {
    if (language === 'node') {
      const lock = JSON.parse(readFileSync(path.join(here, 'node', 'package-lock.json'), 'utf8'));
      return lock.packages['node_modules/@microsoft/mxc-sdk'].version;
    }
    if (language === 'dotnet') {
      const project = readFileSync(path.join(here, 'dotnet', 'LearningMode.csproj'), 'utf8');
      return /Include="Microsoft\.Mxc\.Sdk" Version="([^"]+)"/.exec(project)[1];
    }
    const lock = readFileSync(path.join(here, 'rust', 'Cargo.lock'), 'utf8');
    return /name = "mxc-sdk"\r?\nversion = "([^"]+)"/.exec(lock)[1];
  } catch {
    return 'unknown';
  }
}

const tail = (text, count = 6) => text.trim().split(/\r?\n/).slice(-count).join(' | ');

// Each language: a label and a prepare step that installs or builds what the lab's README asks
// for. prepare returns the program to run, or a string that says why it is skipped.
const languages = {
  node: {
    label: 'TypeScript',
    prepare(cwd) {
      const major = Number(process.versions.node.split('.')[0]);
      if (major < 24) return `Node.js 24 or later is needed, and this is ${process.versions.node}`;
      if (!existsSync(path.join(cwd, 'node_modules', '@microsoft', 'mxc-sdk'))) {
        // npm is a .cmd file on Windows, which only a shell can start.
        const npm = 'npm ci --no-audit --no-fund';
        const installed = windows ? run('cmd.exe', ['/d', '/s', '/c', npm], { cwd, timeoutMs: 600_000 })
          : run('npm', npm.split(' ').slice(1), { cwd, timeoutMs: 600_000 });
        expect(installed.code === 0, `npm ci failed: ${tail(installed.stderr || installed.stdout)}`);
      }
      return { file: process.execPath, args: ['learning-mode.ts'] };
    },
  },
  dotnet: {
    label: 'C#',
    prepare(cwd) {
      const dotnet = findOnPath('dotnet');
      if (!dotnet) return 'dotnet was not found on PATH';
      const built = run(dotnet, ['build', '-nologo', '-v', 'q'], { cwd, timeoutMs: 900_000 });
      expect(built.code === 0, `dotnet build failed: ${tail(built.stdout || built.stderr)}`);
      return { file: dotnet, args: ['run', '--no-build'] };
    },
  },
  rust: {
    label: 'Rust',
    prepare(cwd) {
      const prebuilt = options['rust-exe'];
      if (prebuilt) {
        expect(existsSync(prebuilt), `--rust-exe ${prebuilt} does not exist`);
        return { file: path.resolve(prebuilt), args: [] };
      }
      const cargo = findOnPath('cargo');
      if (!cargo) return 'cargo was not found on PATH (or pass --rust-exe with a prebuilt program)';
      const built = run(cargo, ['build', '--locked', '--quiet'], { cwd, timeoutMs: 1_800_000 });
      expect(built.code === 0, `cargo build failed: ${tail(built.stderr || built.stdout)}`);
      const name = `l300-01-learning-mode${windows ? '.exe' : ''}`;
      return { file: path.join(cwd, 'target', 'debug', name), args: [] };
    },
  },
};

const selected = options.lang.split(',').map((name) => name.trim()).filter(Boolean);
for (const name of selected) {
  if (!(name in languages)) {
    console.error(`Unknown language "${name}". Use node, dotnet or rust.`);
    process.exit(1);
  }
}

// Splits the program's output into its numbered steps.
function parseSteps(text) {
  const steps = new Map();
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const header = /^(\d+)\. (.+): (exit \S+|exit timed out|MXC error \S+)$/.exec(line);
    if (header) {
      current = { title: header[2], status: header[3], lines: [] };
      steps.set(Number(header[1]), current);
    } else if (current && line.startsWith('   ')) {
      current.lines.push(line.trim());
    } else {
      current = null;
    }
  }
  return steps;
}

// The parts of a step: the tool's lines, the warnings, whether report.txt exists, and the record
// (its file and count, the denials inside the program's folder, and the count outside it).
function analyze(step) {
  const info = { status: step.status, tool: [], warnings: [], report: null, record: null, denials: [], outside: null, unknown: [] };
  let phase = 'tool';
  for (const line of step.lines) {
    let match;
    if (line.startsWith('warning: ')) {
      info.warnings.push(line.slice('warning: '.length));
      phase = 'after';
    } else if ((match = /^report\.txt exists: (yes|no)$/.exec(line))) {
      info.report = match[1];
      phase = 'after';
    } else if (line === 'record: none') {
      info.record = 'none';
      phase = 'record';
    } else if ((match = /^record: (.+), (\d+) denials$/.exec(line))) {
      info.record = { file: match[1], total: Number(match[2]) };
      phase = 'record';
    } else if (phase === 'record' && (match = /^and (\d+) more outside this folder$/.exec(line))) {
      info.outside = Number(match[1]);
    } else if (phase === 'record' && (match = /^(\S+) +(\.\\.*)$/.exec(line))) {
      info.denials.push(`${match[1]} ${match[2]}`);
    } else if (phase === 'tool') {
      info.tool.push(line);
    } else {
      info.unknown.push(line);
    }
  }
  return info;
}

const CANNOT = ['cannot read config.ini', 'cannot read data\\sales.csv', 'cannot write out\\report.txt', 'cannot read the token'];
const EVERYTHING = ['read config.ini', 'read data\\sales.csv', 'wrote out\\report.txt', 'read the token'];
const NEEDED = ['read config.ini', 'read data\\sales.csv', 'wrote out\\report.txt', 'cannot read the token'];
// What a block record names when the tool has only its own folder: the folders, not the files.
const FOLDERS = ['read .\\workspace\\project\\', 'read .\\workspace\\project\\data\\', 'write .\\workspace\\project\\out\\report.txt', 'read .\\workspace\\secrets\\'];
// What an allow record names: the files themselves.
const FILES = ['read .\\workspace\\project\\config.ini', 'read .\\workspace\\project\\data\\sales.csv', 'write .\\workspace\\project\\out\\report.txt', 'read .\\workspace\\secrets\\token.txt'];
const FILE_NAMES = /\\(config\.ini|sales\.csv|token\.txt)$/;

function expectStep(number, info, { status, tool, warning = false, report, record }) {
  expect(info.status === status, `step ${number}: expected "${status}", got "${info.status}"; the tool printed ${info.tool.join(' | ') || '(nothing)'}`);
  expect(info.tool.join('\n') === tool.join('\n'), `step ${number}: the tool printed ${info.tool.join(' | ') || '(nothing)'}; expected ${tool.join(' | ')}`);
  if (warning) {
    expect(info.warnings.length === 1 && info.warnings[0].includes('permissiveLearningMode is ENABLED'), `step ${number}: expected the permissive-mode warning, got ${info.warnings.join(' | ') || 'no warning'}`);
  } else {
    expect(info.warnings.length === 0, `step ${number}: unexpected warning: ${info.warnings.join(' | ')}`);
  }
  expect(info.report === report, `step ${number}: report.txt exists: expected ${report}, got ${info.report}`);
  expect(info.unknown.length === 0, `step ${number}: unexpected lines: ${info.unknown.join(' | ')}`);
  if (record === 'none') {
    expect(info.record === 'none' && info.denials.length === 0, `step ${number}: expected "record: none", got ${JSON.stringify(info.record)}`);
    return;
  }
  expect(info.record && info.record !== 'none', `step ${number}: no record line`);
  expect(info.record.file === `.\\workspace\\denials\\step${number}.<run-id>.json`, `step ${number}: record file ${info.record.file}`);
  expect(info.outside !== null && info.denials.length + info.outside === info.record.total, `step ${number}: ${info.denials.length} inside and ${info.outside} outside do not add up to ${info.record.total}`);
}

function expectDenials(number, info, required, forbidden = []) {
  const missing = required.filter((entry) => !info.denials.includes(entry));
  expect(missing.length === 0, `step ${number}: the record does not list ${missing.join(', ')}; it lists ${info.denials.join(', ') || 'nothing inside this folder'}`);
  const present = info.denials.filter((entry) => forbidden.some((rule) => (typeof rule === 'string' ? entry === rule : rule.test(entry))));
  expect(present.length === 0, `step ${number}: the record should not list ${present.join(', ')}`);
}

// The record files that MXC wrote for a step, in the program's workspace.
function recordFiles(cwd, number) {
  const folder = path.join(cwd, 'workspace', 'denials');
  if (!existsSync(folder)) return [];
  return readdirSync(folder).filter((name) => new RegExp(`^step${number}\\.\\d+_[0-9a-f]+\\.json$`, 'i').test(name));
}

const versions = selected.map((name) => `${name} ${sdkVersion(name)}`).join(', ');
const checks = new Checks(`L300-01 verification: ${hostDescription()}, MXC SDK (${versions})`);
const outputs = new Map();
// The folder of the first program whose saved request passed, for part 5.
let auditFolder = null;
const NOT_CAPABLE = 'This lab needs Windows ProcessContainer with the captureDenials capability, which this host does not have.';

for (const name of selected) {
  const { label, prepare } = languages[name];
  const cwd = path.join(here, name);
  let program;
  let failure;
  try {
    program = prepare(cwd);
  } catch (error) {
    failure = error;
  }
  if (typeof program === 'string') {
    // Not a failure: the tools for this language are not installed here.
    checks.skip(`${label}: the learning-mode program`, program);
    continue;
  }
  const prepared = checks.check(`${label}: install or build the program`, () => {
    if (failure) throw failure;
    const relative = path.relative(here, program.file);
    return relative.startsWith('..') || path.isAbsolute(relative) ? path.basename(program.file) : relative;
  });
  if (!prepared) continue;

  // Start without a workspace, so the checks see only what this run wrote.
  rmSync(path.join(cwd, 'workspace'), { recursive: true, force: true });
  const result = run(program.file, program.args, { cwd, timeoutMs: 600_000 });

  if (!windows) {
    checks.check(`${label}: the program stops on a host that cannot record denials`, () => {
      expect(!result.error, `could not run: ${result.error?.message}`);
      expect(result.code === 1, `expected exit 1, got exit ${result.code}: ${tail(result.stdout || result.stderr, 3)}`);
      expect(result.stderr.trim() === NOT_CAPABLE, `stderr: ${tail(result.stderr, 3) || '(nothing)'}`);
      expect(!existsSync(path.join(cwd, 'workspace')), 'it created the workspace');
      return `exit 1: ${NOT_CAPABLE}`;
    });
    continue;
  }

  const steps = parseSteps(result.stdout);
  const text = result.stdout.split(/\r?\n/).map((line) => line.trimEnd()).join('\n').trim();
  outputs.set(label, text);
  const ran = checks.check(`${label}: the program runs, and this host can record denials`, () => {
    expect(!result.error, `could not run: ${result.error?.message}`);
    expect(result.code === 0, `exit ${result.code}: ${tail(result.stderr || result.stdout, 3)}`);
    const first = 'This host can record denials: ProcessContainer has the captureDenials capability.';
    expect(result.stdout.startsWith(first), `first line: ${result.stdout.split(/\r?\n/)[0]}`);
    expect(steps.size === 5, `found ${steps.size} of the 5 steps`);
    expect(text.endsWith('Saved the request of step 1 for wxc-exec: .\\workspace\\report-tool.json'), `last line: ${text.split('\n').at(-1)}`);
    return 'exit 0, 5 steps';
  });
  if (!ran) continue;
  const info = (number) => analyze(steps.get(number));

  checks.check(`${label}: part 1: block denies the tool and records the folders it could not list`, () => {
    const step = info(1);
    expectStep(1, step, { status: 'exit 1', tool: CANNOT, report: 'no' });
    expectDenials(1, step, FOLDERS, [FILE_NAMES]);
    expect(recordFiles(cwd, 1).length === 1, `step 1: record files: ${recordFiles(cwd, 1).join(', ') || 'none'}`);
    return `exit 1; ${step.record.total} denials, ${step.denials.length} in this folder: project\\, data\\, secrets\\ and out\\report.txt, no file names`;
  });

  checks.check(`${label}: part 2: allow lets the tool do everything, warns, and records the files`, () => {
    const step = info(2);
    expectStep(2, step, { status: 'exit 0', tool: EVERYTHING, warning: true, report: 'yes' });
    expectDenials(2, step, FILES);
    expect(recordFiles(cwd, 2).length === 1, `step 2: record files: ${recordFiles(cwd, 2).join(', ') || 'none'}`);
    // Some PCs also record write on the folders above the tool: cmd.exe asks for all access there,
    // which the tool does not need (step 4 works without it).
    const folders = step.denials.filter((entry) => entry.startsWith('write ') && !FILES.includes(entry));
    const extra = folders.length > 0 ? `; also write on ${folders.map((entry) => entry.slice(6)).join(', ')}` : '';
    return `exit 0 with the warning; ${step.record.total} denials, including the four files${extra}`;
  });

  checks.check(`${label}: part 3: grants for the exact files are not enough`, () => {
    const step = info(3);
    expectStep(3, step, { status: 'exit 1', tool: CANNOT, report: 'no' });
    expectDenials(3, step, FOLDERS, [FILE_NAMES]);
    return 'exit 1; the same folders are denied, and the missing report.txt cannot be created';
  });

  checks.check(`${label}: part 3: the final policy works, and keeps the token out`, () => {
    const step = info(4);
    expectStep(4, step, { status: 'exit 0', tool: NEEDED, report: 'yes' });
    expectDenials(4, step, ['read .\\workspace\\secrets\\'], [...FOLDERS.slice(0, 3), FILE_NAMES]);
    return `exit 0; ${step.record.total} denials, and the only one the tool notices is secrets\\`;
  });

  checks.check(`${label}: part 4: the final policy works without recording`, () => {
    const step = info(5);
    expectStep(5, step, { status: 'exit 0', tool: NEEDED, report: 'yes', record: 'none' });
    expect(recordFiles(cwd, 5).length === 0, `step 5: record files: ${recordFiles(cwd, 5).join(', ')}`);
    return 'exit 0, the same tool output, no record';
  });

  const saved = checks.check(`${label}: the request of step 1 is saved for wxc-exec`, () => {
    const file = path.join(cwd, 'workspace', 'report-tool.json');
    expect(existsSync(file), 'workspace\\report-tool.json was not written');
    const expected = {
      version: '1.0.0',
      containment: 'processcontainer',
      process: { commandLine: 'cmd.exe /d /c ..\\tool\\report.cmd', cwd: path.join(cwd, 'workspace', 'project'), timeout: 60_000 },
      filesystem: { readonlyPaths: [path.join(cwd, 'workspace', 'tool')] },
    };
    const written = readFileSync(file, 'utf8');
    const shown = written.replace(/\s+/g, ' ').replaceAll(JSON.stringify(cwd).slice(1, -1), '.');
    expect(written === `${JSON.stringify(expected, null, 2)}\n`, `it differs from the expected request: ${shown}`);
    return 'the same request without captureDenials, in the JSON that wxc-exec reads';
  });
  if (saved && !auditFolder) auditFolder = cwd;
}

if (outputs.size >= 2) {
  checks.check('All programs print the same output', () => {
    const [first, ...others] = [...outputs.entries()];
    const firstLines = first[1].split('\n');
    for (const [label, text] of others) {
      const lines = text.split('\n');
      const index = lines.findIndex((line, i) => line !== firstLines[i]);
      const at = index === -1 ? firstLines.length : index;
      expect(text === first[1], `${label} differs from ${first[0]} at line ${at + 1}: "${lines[at] ?? ''}" and "${firstLines[at] ?? ''}"`);
    }
    return `${[...outputs.keys()].join(', ')} (line endings aside)`;
  });
}

// Part 5: wxc-exec --audit.
const within = (child, parent) => {
  const folder = parent.toLowerCase().replace(/\\+$/, '');
  const item = child.toLowerCase();
  return item === folder || item.startsWith(`${folder}\\`);
};
const executor = windows ? findExecutor('wxc-exec') : null;
if (!windows) {
  checks.skip('Part 5: wxc-exec --audit', 'Windows only');
} else if (!executor) {
  checks.skip('Part 5: wxc-exec --audit', 'wxc-exec was not found: set MXC_EXECUTOR to its full path, or add its folder to PATH');
} else if (!auditFolder) {
  checks.skip('Part 5: wxc-exec --audit', 'no program saved its request, so there is nothing to audit');
} else {
  const cwd = auditFolder;
  const logs = path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'MXC', 'PLM', 'logs');
  const show = (item) => {
    const shortened = within(item, cwd) ? `.${item.slice(cwd.length)}` : item;
    const profile = process.env.USERPROFILE;
    return profile && within(shortened, profile) ? `%USERPROFILE%${shortened.slice(profile.length)}` : shortened;
  };
  let artifacts = null;
  let adjusted = null;
  const audited = checks.check(`Part 5: wxc-exec --audit runs the tool and writes a suggested policy (from ${path.basename(cwd)})`, () => {
    const result = run(executor, ['--audit', '--config', path.join('workspace', 'report-tool.json')], { cwd, timeoutMs: 180_000 });
    expect(!result.error, `could not run: ${result.error?.message}`);
    const output = `${result.stdout}\n${result.stderr}`;
    const line = /\[audit\] artifacts written to (.+)$/m.exec(output);
    if (line) artifacts = line[1].trim();
    expect(result.code === 0, `exit ${result.code}: ${tail(output, 3)}`);
    expect(/^read the token$/m.test(result.stdout), `the tool did not read the token while audited: ${tail(result.stdout, 4)}`);
    expect(artifacts, `no "[audit] artifacts written to" line: ${tail(output, 4)}`);
    const file = path.join(artifacts, 'Adjusted_report-tool.json');
    expect(existsSync(file), `${show(file)} does not exist`);
    adjusted = JSON.parse(readFileSync(file, 'utf8'));
    const list = (key) => (adjusted.filesystem?.[key] ?? []).map(show).join(', ') || 'none';
    return `read-only: ${list('readonlyPaths')}; read-write: ${list('readwritePaths')}`;
  });
  if (audited) {
    const grants = [...(adjusted.filesystem?.readonlyPaths ?? []), ...(adjusted.filesystem?.readwritePaths ?? [])];
    checks.check('Part 5: the suggestion is too broad: a grant covers the token', () => {
      const token = path.join(cwd, 'workspace', 'secrets', 'token.txt');
      const covering = grants.filter((grant) => within(token, grant));
      expect(covering.length > 0, `no grant covers ${show(token)}: ${grants.map(show).join(', ')}`);
      return `${covering.map(show).join(', ')} covers secrets\\token.txt`;
    });
    checks.check('Part 5: the suggestion adds nothing inside the folder wxc-exec ran from', () => {
      const own = path.join(cwd, 'workspace', 'tool');
      const added = grants.filter((grant) => within(grant, cwd) && grant.toLowerCase() !== own.toLowerCase());
      expect(added.length === 0, `it grants ${added.map(show).join(', ')}`);
      return 'only the request\'s own grant for workspace\\tool is inside it';
    });
    checks.check('Part 5: under the suggested policy the tool reads the token', () => {
      const file = path.join(artifacts, 'Adjusted_report-tool.json');
      const result = run(executor, ['--config', file], { cwd, timeoutMs: 180_000 });
      expect(!result.error, `could not run: ${result.error?.message}`);
      expect(/^read the token$/m.test(result.stdout), `the tool printed ${result.stdout.trim().split(/\r?\n/).join(' | ')}`);
      const report = /^(wrote|cannot write) out\\report\.txt$/m.exec(result.stdout);
      expect(report, `no line about out\\report.txt: ${result.stdout.trim().split(/\r?\n/).join(' | ')}`);
      // Whether the tool can write the report depends on the suggested grants (see the README).
      return `exit ${result.code}: read the token; ${report[0]}`;
    });
  }
  if (artifacts) {
    checks.check('Part 5: remove the audit artifacts', () => {
      expect(within(artifacts, logs), `${show(artifacts)} is not under %LOCALAPPDATA%\\Microsoft\\MXC\\PLM\\logs, so it was left in place`);
      rmSync(artifacts, { recursive: true, force: true });
      expect(!existsSync(artifacts), `${show(artifacts)} is still there`);
      return 'removed the folder that this run created';
    });
  }
}

process.exit(checks.report());
