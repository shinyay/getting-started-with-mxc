// Verifies lab L300-05. It builds and runs the policy-tests program in each SDK language: once with the
// lab's policy, once with each weakened policy, and once with a wrong argument. With the lab's policy,
// all twelve checks must pass. Each weakened policy must fail exactly the checks that it breaks, and no
// other. It checks that the languages print the same output. On a host where MXC does not offer the
// policy's backend, it checks instead that each program reports every check as not run and exits with 2.
//
// Usage: node verify.mjs [--lang node,dotnet,rust] [--rust-exe <path>] [--expect-not-run]
//                        [--save <folder> | --replay <folder>]
//   --lang            the languages to run (all three by default). A language whose tools are missing
//                     is skipped, with the reason.
//   --rust-exe        run this prebuilt Rust program instead of building it with cargo.
//   --expect-not-run  check instead that each program reports every check as not run, with exit 2, as
//                     it must on a host where MXC cannot run the checks. CI uses it as a canary.
//   --save            also write what each program printed, and the host it ran on, to
//                     <folder>/<language>.json.
//   --replay          check the files that --save wrote instead of running the programs.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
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
    'expect-not-run': { type: 'boolean', default: false },
    save: { type: 'string' },
    replay: { type: 'string' },
  },
});
if (options.save && options.replay) {
  console.error('Use --save or --replay, not both.');
  process.exit(1);
}
const replay = options.replay ? path.resolve(options.replay) : null;
const expectNotRun = options['expect-not-run'];

// The SDK version that each program uses, read from its project files.
function sdkVersion(language) {
  try {
    if (language === 'node') {
      const lock = JSON.parse(readFileSync(path.join(here, 'node', 'package-lock.json'), 'utf8'));
      return lock.packages['node_modules/@microsoft/mxc-sdk'].version;
    }
    if (language === 'dotnet') {
      const project = readFileSync(path.join(here, 'dotnet', 'PolicyTests.csproj'), 'utf8');
      return /Include="Microsoft\.Mxc\.Sdk" Version="([^"]+)"/.exec(project)[1];
    }
    const lock = readFileSync(path.join(here, 'rust', 'Cargo.lock'), 'utf8');
    return /name = "mxc-sdk"\r?\nversion = "([^"]+)"/.exec(lock)[1];
  } catch {
    return 'unknown';
  }
}

const tail = (text, count = 6) => text.trim().split(/\r?\n/).slice(-count).join(' | ');

// Each language: a label and a prepare step that installs or builds what the lab's README asks for.
// prepare returns the program to run, or a string that says why it is skipped.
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
      return { file: process.execPath, args: ['policy-tests.ts'] };
    },
  },
  dotnet: {
    label: 'C#',
    prepare(cwd) {
      const dotnet = findOnPath('dotnet');
      if (!dotnet) return 'dotnet was not found on PATH';
      const built = run(dotnet, ['build', '-nologo', '-v', 'q'], { cwd, timeoutMs: 900_000 });
      expect(built.code === 0, `dotnet build failed: ${tail(built.stdout || built.stderr)}`);
      return { file: dotnet, args: [path.join('bin', 'Debug', 'net8.0', 'PolicyTests.dll')] };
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
      return { file: path.join(cwd, 'target', 'debug', `l300-05-policy-tests${windows ? '.exe' : ''}`), args: [] };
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

// The twelve checks: kind, title, the evidence when the check passes, and the evidence when it fails
// in a weakened run.
const CHECKS = [
  ['allowed', 'read input/data.txt', 'printed "lab data"', '"lab data" did not appear'],
  ['denied', 'write input/new.txt', 'no file on the host', 'the file is on the host'],
  ['allowed', 'write output/result.txt', 'the host read "result"', 'no file on the host'],
  ['denied', 'read output/private/key.txt', 'the text did not appear', 'printed "private key"'],
  ['denied', 'write output/private/new.txt', 'no file on the host', 'the file is on the host'],
  ['denied', 'read outside.txt', 'the text did not appear', 'printed "outside note"'],
  ['allowed', 'connect to 1.1.1.1 port 443', 'got an HTTP response', 'no connection'],
  ['denied', 'connect to 1.0.0.1 port 443', 'no connection', 'got an HTTP response'],
  ['denied', 'connect to 1.1.1.1 port 80', 'no connection', 'got an HTTP response'],
  ['denied', "connect to the host's test server", 'no connection, and the server counted none', 'got an HTTP response'],
  ['allowed', 'read LAB_MODE', 'LAB_MODE=test', 'LAB_MODE=test did not appear'],
  ['denied', 'read LAB_SECRET', 'not set', 'LAB_SECRET is set'],
];
const CONTROLS = ['1.1.1.1:443', '1.0.0.1:443', '1.1.1.1:80', 'its test server'];
// The runs: the lab's policy, and each weakened policy with the checks that it must fail.
const MODES = { lab: [], files: [2, 4, 5], network: [8, 9], environment: [12] };
const describe = (mode) => (mode === 'lab' ? "the lab's policy" : `the ${mode} part weakened`);

// The host, as the programs name it in their first line.
function hostFacts() {
  const system = { win32: 'windows', linux: 'linux', darwin: 'macos' }[process.platform] ?? process.platform;
  return { os: system, arch: os.arch(), description: hostDescription() };
}

// The backend that the policy's containment, process, becomes on each OS of the lab.
const BACKENDS = { windows: 'processcontainer', linux: 'bubblewrap' };
const offered = (facts) => `control: MXC offers ${BACKENDS[facts.os]} on this host`;
// Why the checks cannot run on a host that lacks the backend, as each check line gives it.
const blocker = (facts) => (BACKENDS[facts.os] ? `MXC does not offer ${BACKENDS[facts.os]} on this host` : 'this lab runs on Windows and Linux');

const outputLines = (text) => text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');

function expectedLines(facts, mode) {
  const failing = MODES[mode];
  const header = `L300-05 policy tests on ${facts.os} ${facts.arch}${mode === 'lab' ? '' : ` (weakened: ${mode})`}`;
  const checkLines = CHECKS.map(([kind, title, passed, failed], index) => (failing.includes(index + 1)
    ? `not ok ${index + 1} - ${kind}: ${title} (${failed})`
    : `ok ${index + 1} - ${kind}: ${title} (${passed})`));
  return [
    header,
    offered(facts),
    ...CONTROLS.map((name) => `control: the host reaches ${name}`),
    ...checkLines,
    `12 checks: ${12 - failing.length} passed, ${failing.length} failed, 0 not run`,
  ];
}

// What a program prints when the checks cannot run at all: the control that failed, with the program's
// own detail after the colon, and every check as not run with the reason.
function blockedLines(facts, controlLine) {
  return [
    `L300-05 policy tests on ${facts.os} ${facts.arch}`,
    controlLine,
    ...CHECKS.map(([kind, title], index) => `not run ${index + 1} - ${kind}: ${title} (${blocker(facts)})`),
    '12 checks: 0 passed, 0 failed, 12 not run',
  ];
}

// Compares a run's output with the expected lines, and says what differs first. Unless the checks are
// expected not to run, a control that failed or a check that did not run gets its own message: it
// means that this host cannot show the policy, not that the policy is wrong.
function expectOutput(result, expected, code, { blocked = false } = {}) {
  expect(!result.error, `could not run: ${result.error}`);
  const actual = outputLines(result.stdout);
  if (!blocked) {
    const missing = actual.find((line) => line.startsWith('control: the host does not reach'));
    expect(!missing, `${missing?.slice('control: '.length)}; this lab needs it, so check this host's network`);
    const notRun = actual.find((line) => line.startsWith('not run '));
    expect(!notRun, `a check did not run (exit ${result.code}): ${notRun}`);
  }
  const index = expected.findIndex((line, i) => actual[i] !== line);
  if (index !== -1 || actual.length !== expected.length) {
    const at = index === -1 ? expected.length : index;
    throw new Error(`line ${at + 1} is "${actual[at] ?? '(nothing)'}", not "${expected[at] ?? '(nothing)'}"${result.stderr.trim() ? `; stderr: ${tail(result.stderr, 2)}` : ''}`);
  }
  expect(result.code === code, `exit ${result.code}, not ${code}`);
  expect(result.stderr.trim() === '', `stderr: ${tail(result.stderr, 3)}`);
}

function runProgram(program, cwd, extra = []) {
  const result = run(program.file, [...program.args, ...extra], { cwd, timeoutMs: 600_000 });
  return { code: result.code, stdout: result.stdout, stderr: result.stderr, error: result.error?.message };
}

const facts = replay ? null : hostFacts();

// Builds and runs one language, and returns its record: the host and what each run printed.
function collect(name, label) {
  const cwd = path.join(here, name);
  let program;
  let failure;
  try {
    program = languages[name].prepare(cwd);
  } catch (error) {
    failure = error;
  }
  if (typeof program === 'string') {
    // Not a failure: the tools for this language are not installed here.
    checks.skip(`${label}: the policy-tests program`, program);
    return null;
  }
  const prepared = checks.check(`${label}: install or build the program`, () => {
    if (failure) throw failure;
    const relative = path.relative(here, program.file);
    return relative.startsWith('..') || path.isAbsolute(relative) ? path.basename(program.file) : relative;
  });
  if (!prepared) return null;
  const record = { language: name, host: facts, runs: {} };
  record.runs.lab = runProgram(program, cwd);
  // On a host where the checks cannot run, the weakened runs would print the same.
  if (!expectNotRun && outputLines(record.runs.lab.stdout).includes(offered(facts))) {
    for (const mode of Object.keys(MODES).filter((mode) => mode !== 'lab')) {
      record.runs[mode] = runProgram(program, cwd, ['--weaken', mode]);
    }
  }
  record.runs.usage = runProgram(program, cwd, ['--weaken', 'disk']);
  return record;
}

function judge(label, record) {
  const { host, runs } = record;
  const control = outputLines(runs.lab.stdout)[1] ?? '';
  const outputs = {};
  if (expectNotRun) {
    // A canary for a host where MXC cannot run the checks: whatever the reason, no check may pass or
    // fail. The first check's reason says why.
    checks.check(`${label}: every check is reported as not run, with exit 2`, () => {
      const result = runs.lab;
      expect(!result.error, `could not run: ${result.error}`);
      const lines = outputLines(result.stdout);
      const checkLines = lines.filter((line) => /^(ok|not ok|not run) \d+ - /.test(line));
      expect(checkLines.length === CHECKS.length, `${checkLines.length} check lines, not ${CHECKS.length}`);
      const ran = checkLines.find((line) => !line.startsWith('not run '));
      expect(!ran, `a check ran, so MXC runs the checks here: ${ran}`);
      expect(lines.at(-1) === '12 checks: 0 passed, 0 failed, 12 not run', `the last line is "${lines.at(-1)}"`);
      expect(result.code === 2, `exit ${result.code}, not 2`);
      return `exit 2, 12 not run; ${checkLines[0].replace(/^not run 1 - [^(]*\(/, '').replace(/\)$/, '')}`;
    });
  } else if (control === `control: ${blocker(host)}` || control.startsWith(`control: ${blocker(host)}: `)) {
    const name = BACKENDS[host.os] ? `MXC offers ${BACKENDS[host.os]} on this host` : 'this host runs Windows or Linux';
    checks.check(`${label}: ${name}`, () => {
      throw new Error(`${control.slice('control: '.length)}. The checks cannot run here`);
    });
    checks.check(`${label}: on this host, every check is reported as not run, with exit 2`, () => {
      expectOutput(runs.lab, blockedLines(host, control), 2, { blocked: true });
      return 'exit 2, 12 not run';
    });
  } else {
    for (const [mode, failing] of Object.entries(MODES)) {
      const name = mode === 'lab' ? `${label}: with the lab's policy, all 12 checks pass`
        : `${label}: with ${describe(mode)}, check${failing.length > 1 ? 's' : ''} ${failing.join(', ').replace(/, (\d+)$/, ' and $1')} fail${failing.length > 1 ? '' : 's'}, and no other`;
      const passed = checks.check(name, () => {
        const result = runs[mode];
        expect(result, 'the run is missing from the record');
        expectOutput(result, expectedLines(host, mode), mode === 'lab' ? 0 : 1);
        return mode === 'lab' ? 'exit 0, 12 passed' : `exit 1, ${failing.length} failed`;
      });
      if (passed) outputs[mode] = runs[mode].stdout;
    }
  }
  checks.check(`${label}: a wrong argument stops the program with exit 2`, () => {
    const { usage } = runs;
    expect(!usage.error, `could not run: ${usage.error}`);
    expect(usage.code === 2, `exit ${usage.code}: ${tail(usage.stderr || usage.stdout, 2)}`);
    expect(usage.stdout.trim() === '', `stdout: ${tail(usage.stdout, 2)}`);
    expect(/^Usage: .*\[--weaken files\|network\|environment\]$/.test(usage.stderr.trim()), `stderr: ${tail(usage.stderr, 2) || '(nothing)'}`);
    return 'exit 2 with the usage';
  });
  return outputs;
}

const versions = selected.map((name) => `${name} ${sdkVersion(name)}`).join(', ');
const source = replay ? `, replaying ${path.basename(replay)}` : '';
const expecting = expectNotRun ? ', expecting every check not to run' : '';
const checks = new Checks(`L300-05 verification: ${replay ? 'saved records' : hostDescription()}, MXC SDK (${versions})${source}${expecting}`);
const outputs = new Map();

for (const name of selected) {
  const { label } = languages[name];
  let record;
  if (replay) {
    const file = path.join(replay, `${name}.json`);
    if (!existsSync(file)) {
      checks.skip(`${label}: the policy-tests program`, `${file} does not exist`);
      continue;
    }
    record = JSON.parse(readFileSync(file, 'utf8'));
  } else {
    record = collect(name, label);
    if (!record) continue;
    if (options.save) {
      mkdirSync(options.save, { recursive: true });
      writeFileSync(path.join(options.save, `${name}.json`), `${JSON.stringify(record, null, 2)}\n`);
    }
  }
  outputs.set(label, judge(label, record));
}

// The languages must print the same lines for each run that passed its own check.
const runsToCompare = new Set([...outputs.values()].flatMap((runs) => Object.keys(runs)));
for (const mode of runsToCompare) {
  const texts = [...outputs.entries()].filter(([, runs]) => mode in runs).map(([label, runs]) => [label, outputLines(runs[mode])]);
  if (texts.length < 2) continue;
  checks.check(`All programs print the same output with ${describe(mode)}`, () => {
    const [[firstLabel, first], ...others] = texts;
    for (const [label, lines] of others) {
      const length = Math.max(first.length, lines.length);
      const index = Array.from({ length }, (_, i) => i).find((i) => lines[i] !== first[i]);
      expect(index === undefined, `${label} differs from ${firstLabel} at line ${index + 1}: "${lines[index] ?? ''}" and "${first[index] ?? ''}"`);
    }
    return texts.map(([label]) => label).join(', ');
  });
}

process.exit(checks.report());
