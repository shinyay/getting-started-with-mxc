// Verifies lab L200-01 on Windows or Linux: builds and runs the filesystem-policy program in each
// SDK language, checks each part of its output, and checks that the programs print the same output.
//
// Usage: node verify.mjs [--lang node,dotnet,rust] [--rust-exe <path>] [--keep]
//   --lang      the languages to run (all three by default). A language whose tools are missing
//               is skipped, with the reason.
//   --rust-exe  run this prebuilt Rust program instead of building it with cargo.
//   --keep      keep the workspace folders that the programs create.

import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Checks, expect, findOnPath, hostDescription, run, windowsMessage } from '../_shared/verify.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const windows = process.platform === 'win32';
const { values: options } = parseArgs({
  options: {
    lang: { type: 'string', default: 'node,dotnet,rust' },
    'rust-exe': { type: 'string' },
    keep: { type: 'boolean', default: false },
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
      const project = readFileSync(path.join(here, 'dotnet', 'FilesystemPolicy.csproj'), 'utf8');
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
      return { file: process.execPath, args: ['filesystem-policy.ts'] };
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
      const name = `l200-01-filesystem-policy${windows ? '.exe' : ''}`;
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

// The reason that each denied step must fail with. On Windows, cmd.exe prints the message in the
// display language and in the OEM code page, and the SDKs decode the output as UTF-8 (bytes that are
// not UTF-8 become U+FFFD), so the text can only be compared when the message is ASCII. On Linux,
// Bubblewrap never passes the host environment to the command, so sh and cat print English
// messages whatever the host's locale.
const accessDenied = windows ? windowsMessage(5) : '';
const compareText = !windows || /^[\x20-\x7e]*$/.test(accessDenied);
const textNote = compareText ? '' : ' (message text not compared: the Windows messages here are not ASCII)';
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const reasons = windows
  ? { notFound: { exit: '1', reason: new RegExp(escape(accessDenied)) }, readOnly: { exit: '1', reason: new RegExp(escape(accessDenied)) } }
  : { notFound: { exit: '1', reason: /No such file or directory/ }, readOnly: { exit: 'non-zero', reason: /Read-only file system/ } };

// Splits the program's output into its numbered steps.
function parseSteps(text) {
  const steps = new Map();
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const header = /^(\d+)\. (.+): (exit \S+|MXC error \S+|skipped \(.+\))$/.exec(line);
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

function expectExit(number, step, expected) {
  const exit = step.status.startsWith('exit ') ? step.status.slice(5) : null;
  const ok = expected === 'non-zero' ? exit !== null && exit !== '0' && exit !== 'timed out' : exit === expected;
  expect(ok, `step ${number}: expected exit ${expected}, got "${step.status}"`);
  return exit;
}

function expectLine(number, step, pattern) {
  const matches = typeof pattern === 'string' ? (line) => line === pattern : (line) => pattern.test(line);
  expect(step.lines.some(matches), `step ${number}: no line matches ${pattern}: ${step.lines.join(' | ')}`);
}

function expectReason(number, step, pattern) {
  if (compareText) expectLine(number, step, pattern);
}

// A summary line of part 4: variables: N; LAB_GREETING: …; LAB_HOST_ONLY: …
function environmentSummary(number, step) {
  const match = /^variables: (\d+); LAB_GREETING: (.+); LAB_HOST_ONLY: (.+)$/.exec(step.lines[0] ?? '');
  expect(match, `step ${number}: no summary line: ${step.lines.join(' | ')}`);
  const names = step.lines.find((line) => line.startsWith('names: '))?.slice(7).split(', ') ?? null;
  return { count: Number(match[1]), greeting: match[2], hostOnly: match[3], names };
}

const versions = selected.map((name) => `${name} ${sdkVersion(name)}`).join(', ');
const checks = new Checks(`L200-01 verification: ${hostDescription()}, MXC SDK (${versions})`);
const outputs = new Map();
const separator = path.sep;

for (const name of selected) {
  const { label, prepare } = languages[name];
  const cwd = path.join(here, name);
  const workspace = path.join(cwd, 'workspace');
  const file = (...parts) => path.join(workspace, ...parts);
  let program;
  let failure;
  try {
    program = prepare(cwd);
  } catch (error) {
    failure = error;
  }
  if (typeof program === 'string') {
    // Not a failure: the tools for this language are not installed here.
    checks.skip(`${label}: the filesystem-policy program`, program);
    continue;
  }
  const prepared = checks.check(`${label}: install or build the program`, () => {
    if (failure) throw failure;
    const relative = path.relative(here, program.file);
    return relative.startsWith('..') || path.isAbsolute(relative) ? path.basename(program.file) : relative;
  });
  if (!prepared) continue;

  rmSync(workspace, { recursive: true, force: true });
  const result = run(program.file, program.args, { cwd, timeoutMs: 600_000 });
  const steps = parseSteps(result.stdout);
  outputs.set(label, result.stdout.split(/\r?\n/).map((line) => line.trimEnd()).join('\n').trim());

  const ran = checks.check(`${label}: the program runs, and MXC supports this host`, () => {
    expect(!result.error, `could not run: ${result.error?.message}`);
    expect(result.code === 0, `exit ${result.code}: ${tail(result.stderr || result.stdout, 3)}`);
    expect(result.stdout.startsWith('MXC is supported on this host.'), `first line: ${result.stdout.split(/\r?\n/)[0]}`);
    expect(steps.size === 19, `found ${steps.size} of the 19 steps`);
    return 'exit 0, 19 steps';
  });
  if (!ran) continue;
  const step = (number) => steps.get(number);

  checks.check(`${label}: part 1: grants that overlap`, () => {
    // Allowed: write the read-write folder, read the read-only one, and write the read-write
    // folders inside a read-only and a denied folder.
    for (const [number, parts] of [[1, ['project', 'notes.txt']], [5, ['docs', 'drafts', 'draft.txt']], [7, ['project', 'vault', 'inbox', 'message.txt']]]) {
      expectExit(number, step(number), '0');
      expectLine(number, step(number), `${parts.at(-1)} exists: yes`);
      expect(existsSync(file(...parts)), `step ${number}: ${parts.join('/')} is missing on the host`);
    }
    expectExit(3, step(3), '0');
    expectLine(3, step(3), 'Read me first.');
    // Denied: a read-only folder, and a folder that is in both lists.
    for (const [number, parts] of [[4, ['docs', 'new.txt']], [6, ['shared', 'shared.txt']]]) {
      expectExit(number, step(number), reasons.readOnly.exit);
      expectReason(number, step(number), reasons.readOnly.reason);
      expectLine(number, step(number), `${parts.at(-1)} exists: no`);
      expect(!existsSync(file(...parts)), `step ${number}: ${parts.join('/')} was created`);
    }
    // Denied: files in denied folders and outside every grant. The files exist on the host.
    for (const [number, parts] of [[2, ['project', 'secrets', 'token.txt']], [8, ['project', 'vault', 'other.txt']], [9, ['outside.txt']]]) {
      expectExit(number, step(number), reasons.notFound.exit);
      expectReason(number, step(number), reasons.notFound.reason);
      expect(existsSync(file(...parts)), `step ${number}: ${parts.join('/')} is missing on the host`);
    }
    for (const secret of ['secret token', 'vault note', 'outside note']) {
      expect(!result.stdout.includes(secret), `"${secret}" appears in the output`);
    }
    const shown = (number) => `exit ${step(number).status.slice(5)}: ${step(number).lines[0]}`;
    return windows
      ? `allowed 1, 3, 5, 7; denied 2, 4, 6, 8, 9 (${shown(2)}); no file content leaked${textNote}`
      : `allowed 1, 3, 5, 7; denied 2, 8, 9 (${shown(2)}) and 4, 6 (${shown(4)}); no file content leaked`;
  });

  checks.check(`${label}: part 2: the working directory of a request that names none`, () => {
    expectExit(10, step(10), '0');
    // Windows starts in the first read-write folder. Bubblewrap starts in the caller's folder when the
    // sandbox can see it: here the program's folder, which holds the workspace.
    const expected = windows ? `.${separator}workspace${separator}project` : '.';
    expectLine(10, step(10), expected);
    return expected;
  });

  if (windows) {
    checks.check(`${label}: part 3: enumeratePaths lists a folder but does not let the command read it`, () => {
      expectExit(11, step(11), '0');
      expectLine(11, step(11), '(no output)');
      expectExit(12, step(12), '0');
      expectLine(12, step(12), 'item.txt');
      expectExit(13, step(13), '1');
      expectReason(13, step(13), new RegExp(escape(accessDenied)));
      expect(!result.stdout.includes('catalog item'), 'the content of item.txt appears in the output');
      return `without it, nothing listed; with it, item.txt listed, and reading it gives exit 1: ${step(13).lines[0]}${textNote}`;
    });
  } else {
    const skipped = [11, 12, 13].every((number) => step(number).status === 'skipped (Windows only)');
    if (skipped) checks.skip(`${label}: part 3: enumeratePaths`, 'Windows only: enumeratePaths is a ProcessContainer setting');
    else checks.check(`${label}: part 3: enumeratePaths`, () => expect(false, 'steps 11 to 13 should say "skipped (Windows only)" on Linux'));
  }

  checks.check(`${label}: part 4: the environment`, () => {
    expectExit(14, step(14), '0');
    const base = environmentSummary(14, step(14));
    expect(base.greeting === 'not set' && base.hostOnly === 'not set', `step 14: ${step(14).lines[0]}`);
    let explicit;
    if (windows) {
      expect(step(15).status === 'MXC error policy_validation', `step 15: expected MXC error policy_validation, got "${step(15).status}"`);
      expectLine(15, step(15), /SYSTEMROOT, LOCALAPPDATA/);
      expectExit(16, step(16), '0');
      explicit = environmentSummary(16, step(16));
      for (const name of ['LAB_GREETING', 'LOCALAPPDATA', 'SystemRoot']) {
        expect(explicit.names?.includes(name), `step 16: ${name} is not in the names: ${step(16).lines.join(' | ')}`);
      }
    } else {
      expectExit(15, step(15), '0');
      explicit = environmentSummary(15, step(15));
      expect(explicit.names?.join(', ') === 'LAB_GREETING, PWD', `step 15: ${step(15).lines.join(' | ')}`);
      expect(base.names?.join(', ') === 'HOME, PATH, PWD, TERM', `step 14: ${step(14).lines.join(' | ')}`);
      expect(step(16).status === 'skipped (Windows only)', `step 16: ${step(16).status}`);
    }
    expect(explicit.greeting === 'hello' && explicit.hostOnly === 'not set', `explicit: greeting ${explicit.greeting}, host only ${explicit.hostOnly}`);
    expectExit(17, step(17), '0');
    const layered = environmentSummary(17, step(17));
    expect(layered.greeting === 'hello' && layered.hostOnly === 'not set', `step 17: ${step(17).lines[0]}`);
    expect(layered.count === base.count + 1, `step 17: ${layered.count} variables, expected ${base.count} + 1`);
    const refused = windows ? 'only LAB_GREETING refused (policy_validation); ' : '';
    return `default ${base.count} variables; ${refused}explicit ${explicit.count}; added to the default ${layered.count}; LAB_HOST_ONLY never seen`;
  });

  checks.check(`${label}: part 5: the tools policy grants the folder on PATH`, () => {
    if (windows) {
      expectExit(18, step(18), '1');
      expectReason(18, step(18), new RegExp(escape(accessDenied)));
    } else {
      expectExit(18, step(18), 'non-zero');
      expectLine(18, step(18), /cannot open \.\.\/tools\/hello\.sh: No such file/);
    }
    expectExit(19, step(19), '0');
    expectLine(19, step(19), `read-only from the helper: .${separator}workspace${separator}tools`);
    expectLine(19, step(19), 'hello from a tool');
    return `without it, exit ${step(18).status.slice(5)}: ${step(18).lines[0]}; with it, exit 0: hello from a tool${windows ? textNote : ''}`;
  });

  if (!options.keep) rmSync(workspace, { recursive: true, force: true });
}

if (outputs.size >= 2) {
  const [first, ...others] = [...outputs.entries()];
  if (compareText) {
    checks.check('All programs print the same output', () => {
      const firstLines = first[1].split('\n');
      for (const [label, text] of others) {
        const lines = text.split('\n');
        const index = lines.findIndex((line, i) => line !== firstLines[i]);
        const at = index === -1 ? firstLines.length : index;
        expect(text === first[1], `${label} differs from ${first[0]} at line ${at + 1}: "${lines[at] ?? ''}" and "${firstLines[at] ?? ''}"`);
      }
      return `${[...outputs.keys()].join(', ')} (line endings aside)`;
    });
  } else {
    checks.skip('All programs print the same output', 'the Windows messages here are not ASCII, and this guide compared the programs only with ASCII messages');
  }
}

process.exit(checks.report());
