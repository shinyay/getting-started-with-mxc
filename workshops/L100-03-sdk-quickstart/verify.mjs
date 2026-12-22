// Verifies lab L100-03 on Windows or Linux: builds and runs the quickstart program in each SDK
// language, and checks that the allowed step succeeds, that the two denied steps fail for the
// expected reason, and that the three programs print the same result.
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
      const project = readFileSync(path.join(here, 'dotnet', 'Quickstart.csproj'), 'utf8');
      return /Include="Microsoft\.Mxc\.Sdk" Version="([^"]+)"/.exec(project)[1];
    }
    const lock = readFileSync(path.join(here, 'rust', 'Cargo.lock'), 'utf8');
    return /name = "mxc-sdk"\r?\nversion = "([^"]+)"/.exec(lock)[1];
  } catch {
    return 'unknown';
  }
}

const tail = (text, count = 6) => text.trim().split(/\r?\n/).slice(-count).join(' | ');

// Each language: a label, its folder, and a prepare step that installs or builds what the lab's
// README asks for. prepare returns the program to run, or a string that says why it is skipped.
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
      return { file: process.execPath, args: ['quickstart.ts'] };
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
      const name = `l100-03-sdk-quickstart${windows ? '.exe' : ''}`;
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
const denied = windows
  ? { write: { exit: '1', reason: new RegExp(escape(accessDenied)) }, read: { exit: '1', reason: new RegExp(escape(accessDenied)) } }
  : { write: { exit: 'non-zero', reason: /Read-only file system/ }, read: { exit: '1', reason: /No such file or directory/ } };

// Splits the program's output into its numbered steps.
function parseSteps(text) {
  const steps = new Map();
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const header = /^(\d)\. (.+): exit (.+)$/.exec(line);
    if (header) {
      current = { exit: header[3], lines: [] };
      steps.set(Number(header[1]), current);
    } else if (current && line.startsWith('   ')) {
      current.lines.push(line.trim());
    }
  }
  return steps;
}

function expectExit(step, expected) {
  const ok = expected === 'non-zero' ? step.exit !== '0' && step.exit !== 'timed out' : step.exit === expected;
  expect(ok, `expected exit ${expected}, got ${step.exit}`);
}

function expectReason(step, pattern) {
  if (!compareText) return;
  expect(step.lines.some((line) => pattern.test(line)), `no line matches ${pattern}: ${step.lines.join(' | ')}`);
}

const versions = selected.map((name) => `${name} ${sdkVersion(name)}`).join(', ');
const checks = new Checks(`L100-03 verification: ${hostDescription()}, MXC SDK (${versions})`);
const outputs = new Map();

for (const name of selected) {
  const { label, prepare } = languages[name];
  const cwd = path.join(here, name);
  const workspace = path.join(cwd, 'workspace');
  let program;
  let failure;
  try {
    program = prepare(cwd);
  } catch (error) {
    failure = error;
  }
  if (typeof program === 'string') {
    // Not a failure: the tools for this language are not installed here.
    checks.skip(`${label}: the quickstart`, program);
    continue;
  }
  const prepared = checks.check(`${label}: install or build the program`, () => {
    if (failure) throw failure;
    const relative = path.relative(here, program.file);
    return relative.startsWith('..') || path.isAbsolute(relative) ? path.basename(program.file) : relative;
  });
  if (!prepared) continue;

  rmSync(workspace, { recursive: true, force: true });
  const result = run(program.file, program.args, { cwd, timeoutMs: 300_000 });
  const steps = parseSteps(result.stdout);
  outputs.set(label, result.stdout.split(/\r?\n/).map((line) => line.trimEnd()).join('\n').trim());

  checks.check(`${label}: the program runs, and MXC supports this host`, () => {
    expect(!result.error, `could not run: ${result.error?.message}`);
    expect(result.code === 0, `exit ${result.code}: ${tail(result.stderr || result.stdout, 3)}`);
    expect(result.stdout.startsWith('MXC is supported on this host.'), `first line: ${result.stdout.split(/\r?\n/)[0]}`);
    expect(steps.size === 3, `found ${steps.size} of the 3 steps`);
    return 'exit 0';
  });
  if (steps.size !== 3) continue;

  checks.check(`${label}: allowed: read input.txt and write result.txt in the output folder`, () => {
    const step = steps.get(1);
    expectExit(step, '0');
    expect(step.lines.includes('result.txt: Hello from MXC!'), `the program printed: ${step.lines.join(' | ')}`);
    const written = readFileSync(path.join(workspace, 'output', 'result.txt'), 'utf8').trim();
    expect(written === 'Hello from MXC!', `result.txt contains "${written}"`);
    return 'exit 0; result.txt contains "Hello from MXC!"';
  });

  checks.check(`${label}: denied: write blocked.txt in the read-only input folder`, () => {
    const step = steps.get(2);
    expectExit(step, denied.write.exit);
    expectReason(step, denied.write.reason);
    expect(step.lines.includes('blocked.txt exists: no'), `the program printed: ${step.lines.join(' | ')}`);
    expect(!existsSync(path.join(workspace, 'input', 'blocked.txt')), 'blocked.txt exists in the input folder');
    return `exit ${step.exit}: ${step.lines[0]}; blocked.txt was not created${textNote}`;
  });

  checks.check(`${label}: denied: read secret.txt outside the granted folders`, () => {
    const step = steps.get(3);
    expectExit(step, denied.read.exit);
    expectReason(step, denied.read.reason);
    expect(!/top secret/.test(result.stdout + result.stderr), 'the secret appears in the output');
    // The file is there on the host, so the failure comes from the container, not a missing file.
    expect(existsSync(path.join(workspace, 'secret.txt')), 'secret.txt is missing on the host');
    return `exit ${step.exit}: ${step.lines[0]}; the secret did not leak${textNote}`;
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
