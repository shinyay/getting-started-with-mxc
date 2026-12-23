// Verifies lab L200-04 on Windows or Linux: builds and runs the ways-to-run program in each SDK
// language, checks each part of its output, checks that no workload is left running, and checks
// that the programs print the same output apart from the steps where the SDKs differ.
//
// Usage: node verify.mjs [--lang node,dotnet,rust] [--rust-exe <path>]
//   --lang      the languages to run (all three by default). A language whose tools are missing
//               is skipped, with the reason.
//   --rust-exe  run this prebuilt Rust program instead of building it with cargo.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Checks, expect, findOnPath, hostDescription, run } from '../_shared/verify.mjs';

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
      const project = readFileSync(path.join(here, 'dotnet', 'WaysToRun.csproj'), 'utf8');
      return /Include="Microsoft\.Mxc\.Sdk" Version="([^"]+)"/.exec(project)[1];
    }
    const lock = readFileSync(path.join(here, 'rust', 'Cargo.lock'), 'utf8');
    return /name = "mxc-sdk"\r?\nversion = "([^"]+)"/.exec(lock)[1];
  } catch {
    return 'unknown';
  }
}

const tail = (text, count = 6) => text.trim().split(/\r?\n/).slice(-count).join(' | ');

// The C# and Rust programs run the workload with the first Node.js on PATH. Put the Node.js that
// runs this script first, so every language uses the same one.
function environmentWithNode() {
  const key = Object.keys(process.env).find((name) => name.toUpperCase() === 'PATH') ?? 'PATH';
  return { ...process.env, [key]: `${path.dirname(process.execPath)}${path.delimiter}${process.env[key] ?? ''}` };
}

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
      return { file: process.execPath, args: ['ways-to-run.ts'] };
    },
  },
  dotnet: {
    label: 'C#',
    prepare(cwd) {
      const dotnet = findOnPath('dotnet');
      if (!dotnet) return 'dotnet was not found on PATH';
      const built = run(dotnet, ['build', '-nologo', '-v', 'q'], { cwd, timeoutMs: 900_000 });
      expect(built.code === 0, `dotnet build failed: ${tail(built.stdout || built.stderr)}`);
      return { file: dotnet, args: ['run', '--no-build'], env: environmentWithNode() };
    },
  },
  rust: {
    label: 'Rust',
    prepare(cwd) {
      const prebuilt = options['rust-exe'];
      if (prebuilt) {
        expect(existsSync(prebuilt), `--rust-exe ${prebuilt} does not exist`);
        return { file: path.resolve(prebuilt), args: [], env: environmentWithNode() };
      }
      const cargo = findOnPath('cargo');
      if (!cargo) return 'cargo was not found on PATH (or pass --rust-exe with a prebuilt program)';
      const built = run(cargo, ['build', '--locked', '--quiet'], { cwd, timeoutMs: 1_800_000 });
      expect(built.code === 0, `cargo build failed: ${tail(built.stderr || built.stdout)}`);
      const name = `l200-04-ways-to-run${windows ? '.exe' : ''}`;
      return { file: path.join(cwd, 'target', 'debug', name), args: [], env: environmentWithNode() };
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

// The workload processes that are running now, as "<process id> <command line>". Throws when the
// listing itself fails, so that an empty list always means that no workload is running.
function workloads() {
  if (windows) {
    const script = "$ErrorActionPreference = 'Stop'; Get-CimInstance Win32_Process -Filter \"CommandLine LIKE '%workload.cjs%'\" | "
      + "Where-Object { $_.Name -ne 'powershell.exe' } | ForEach-Object { \"$($_.ProcessId) $($_.CommandLine)\" }";
    const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script],
      { encoding: 'utf8', timeout: 60_000, windowsHide: true });
    if (result.error || result.status !== 0) {
      throw new Error(`could not list the processes: ${result.error?.message ?? `exit ${result.status}: ${tail(result.stderr, 2)}`}`);
    }
    return result.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  }
  const result = spawnSync('pgrep', ['-af', 'workload\\.cjs'], { encoding: 'utf8', timeout: 30_000 });
  // pgrep exits with 1 when no process matches.
  if (result.error || (result.status !== 0 && result.status !== 1)) {
    throw new Error(`could not list the processes: ${result.error?.message ?? `pgrep exit ${result.status}: ${tail(result.stderr, 2)}`}`);
  }
  return result.stdout.split('\n').map((line) => line.trim()).filter(Boolean);
}

// Splits the program's output into its numbered steps.
function parseSteps(text) {
  const steps = new Map();
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const header = /^(\d+)\. (.+): (exit \S+|timed out|MXC error \S+|skipped \(.+\))$/.exec(line);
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

function expectStatus(number, step, ...expected) {
  const allowed = expected.map((status) => (/^(MXC error|skipped|timed out)/.test(status) ? status : `exit ${status}`));
  expect(allowed.includes(step.status), `step ${number}: expected ${allowed.join(' or ')}, got "${step.status}"`);
}

function expectLines(number, step, expected) {
  expect(step.lines.join('\n') === expected.join('\n'), `step ${number}: expected ${expected.join(' | ')}, got ${step.lines.join(' | ')}`);
}

function expectLine(number, step, pattern) {
  const matches = typeof pattern === 'string' ? (line) => line === pattern : (line) => pattern.test(line);
  expect(step.lines.some(matches), `step ${number}: no line matches ${pattern}: ${step.lines.join(' | ')}`);
}

const terminalLines = ['terminal: stdin is a terminal, stdout is a terminal, 100x30', 'terminal: waiting for a resize', 'terminal: resized to 120x40'];
const ptyRefused = /^the mxc engine does not yet support PTY spawning for the 'processcontainer' backend/;
const sent = 'caf\\u00E9 \\u65E5\\u672C\\u8A9E';

// The steps where the SDKs differ: 5 (one pipe for both streams) and 7 (a terminal with
// ProcessContainer named). The rest of the output must be the same in every language.
function comparable(text) {
  const kept = [];
  let skipping = false;
  for (const line of text.split('\n')) {
    if (/^\d+\. /.test(line)) skipping = /^[57]\. /.test(line);
    else if (!line.startsWith('   ')) skipping = false;
    if (!skipping) kept.push(line);
  }
  return kept.join('\n');
}

const versions = selected.map((name) => `${name} ${sdkVersion(name)}`).join(', ');
const checks = new Checks(`L200-04 verification: ${hostDescription()}, MXC SDK (${versions})`);
const outputs = new Map();

let before;
try {
  before = workloads();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
if (before.length > 0) checks.note('Workloads that were already running', before.join(' | '));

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
    checks.skip(`${label}: the ways-to-run program`, program);
    continue;
  }
  const prepared = checks.check(`${label}: install or build the program`, () => {
    if (failure) throw failure;
    const relative = path.relative(here, program.file);
    return relative.startsWith('..') || path.isAbsolute(relative) ? path.basename(program.file) : relative;
  });
  if (!prepared) continue;

  // A program normally ends within a minute. One that hangs, for example a TypeScript program without
  // its final process.exit() on Windows, is stopped after five minutes.
  const result = run(program.file, program.args, { cwd, env: program.env, timeoutMs: 300_000 });
  const steps = parseSteps(result.stdout);
  const text = result.stdout.split(/\r?\n/).map((line) => line.trimEnd()).join('\n').trim();
  outputs.set(label, text);

  const ran = checks.check(`${label}: the program runs, and MXC supports this host`, () => {
    expect(!result.error, `could not run: ${result.error?.message}`);
    expect(result.code === 0, `exit ${result.code}: ${tail(result.stderr || result.stdout, 3)}`);
    expect(result.stdout.startsWith('MXC is supported on this host.'), `first line: ${result.stdout.split(/\r?\n/)[0]}`);
    expect(steps.size === 12, `found ${steps.size} of the 12 steps`);
    return 'exit 0, 12 steps';
  });
  if (!ran) continue;
  const step = (number) => steps.get(number);

  checks.check(`${label}: part 1: run waits for the end and returns all the output`, () => {
    expectStatus(1, step(1), '3');
    expectLines(1, step(1), ['stdout: out 1', 'stdout: out 2', 'stderr: err 1', 'stderr: err 2']);
    expectStatus(2, step(2), '0');
    expectLines(2, step(2), ['stdout: read 0 bytes']);
    return 'exit 3 with both streams; a command that reads stdin gets end-of-file';
  });

  checks.check(`${label}: part 2: spawn streams the output and takes input while the command runs`, () => {
    expectStatus(3, step(3), '0');
    expectLines(3, step(3), ['stdout: first', 'stdout: second', '"second" came 1 s or more after "first"']);
    expectStatus(4, step(4), '0');
    expectLines(4, step(4), ['wrote: hello from the host', 'stdout: read 20 bytes: hello from the host']);
    return 'each line arrived when it was written; the command read what the program wrote';
  });

  checks.check(`${label}: part 3: one pipe for stdout and stderr`, () => {
    if (name === 'node') {
      expectStatus(5, step(5), 'skipped (the TypeScript SDK has no such mode)');
      return 'skipped: the TypeScript SDK has no such mode';
    }
    if (windows) {
      expectStatus(5, step(5), '3');
      expectLines(5, step(5), ['stdout: out 1', 'stdout: err 1', 'stdout: out 2', 'stdout: err 2', 'stderr stream: none']);
      return 'both streams on stdout, in the order written';
    }
    expectStatus(5, step(5), 'MXC error unsupported_containment');
    expectLine(5, step(5), /^the mxc engine does not support merged-stdio spawning for the 'bubblewrap' backend/);
    return 'Bubblewrap does not support it: unsupported_containment';
  });

  checks.check(`${label}: part 4: a terminal`, () => {
    if (!windows) {
      expectStatus(6, step(6), '0');
      expectLines(6, step(6), terminalLines);
      expectStatus(7, step(7), 'skipped (Windows only)');
      return 'the workload sees a terminal and its resize';
    }
    expectStatus(6, step(6), 'MXC error unsupported_containment');
    expectLine(6, step(6), ptyRefused);
    if (name === 'node') {
      expectStatus(7, step(7), '0');
      for (const line of terminalLines) expectLine(7, step(7), line);
      return 'the default containment is refused; with ProcessContainer named, the workload sees a terminal and its resize';
    }
    expectStatus(7, step(7), 'MXC error unsupported_containment');
    expectLine(7, step(7), ptyRefused);
    return 'refused, with the default containment and with ProcessContainer named';
  });

  checks.check(`${label}: part 5: the workload writes to this program's own streams`, () => {
    expectStatus(8, step(8), '0');
    expectLines(8, step(8), ['streams to read: none']);
    const lines = text.split('\n');
    const start = lines.indexOf('Part 5. Share this program\'s streams');
    const header = lines.findIndex((line) => line.startsWith('8. '));
    const between = lines.slice(start + 1, header);
    expect(start >= 0 && between.join('\n') === 'the workload writes this to stdout', `between part 5 and step 8: ${between.join(' | ')}`);
    expect(/^the workload writes this to stderr$/m.test(result.stderr), `stderr: ${tail(result.stderr, 3)}`);
    return 'its stdout line came before step 8, and its stderr line went to stderr';
  });

  checks.check(`${label}: part 6: timeouts end the command, and so does kill`, () => {
    for (const number of [9, 10]) {
      expectStatus(number, step(number), 'timed out');
      // Fewer than two ticks means the workload was slow to start, which happens on a very busy PC.
      const slow = ['stdout: (none)', 'stdout: tick 1'].includes(step(number).lines.join('\n'));
      expect(!slow, `step ${number}: got ${step(number).lines.join(' | ')}; the workload printed fewer than two ticks before the timeout, which happens when it is slow to start, for example on a very busy PC. Run the lab again`);
      expectLines(number, step(number), ['stdout: tick 1 ... tick <n>']);
    }
    expectStatus(11, step(11), '-1');
    expectLines(11, step(11), ['killed after: tick 2', 'timed out: no']);
    return 'run and spawn timed out and kept the output so far; kill gave exit -1';
  });

  if (windows) {
    checks.check(`${label}: part 7: cmd.exe writes UTF-8 after chcp 65001`, () => {
      expectStatus(12, step(12), '0');
      expectLine(12, step(12), `sent: ${sent}`);
      expectLine(12, step(12), `after chcp 65001 in an outer cmd.exe: ${sent}`);
      // What cmd.exe writes without chcp depends on the code page of the PC, so it is only shown.
      return `as is: ${step(12).lines.find((line) => line.startsWith('as is: '))?.slice(7) ?? '(none)'}; after chcp 65001: as sent`;
    });
  } else {
    checks.check(`${label}: part 7: skipped on Linux`, () => {
      expectStatus(12, step(12), 'skipped (Windows only)');
      return 'Windows only';
    });
  }

  checks.check(`${label}: no workload is left running`, () => {
    const left = workloads().filter((line) => !before.includes(line));
    expect(left.length === 0, `still running: ${left.join(' | ')}`);
    return 'none';
  });
}

if (outputs.size >= 2) {
  checks.check('All programs print the same output, apart from steps 5 and 7', () => {
    const normalized = [...outputs.entries()].map(([label, text]) => [label, comparable(text)]);
    const [first, ...others] = normalized;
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

process.exit(checks.report());
