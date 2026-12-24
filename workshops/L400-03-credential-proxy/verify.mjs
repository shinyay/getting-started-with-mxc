// Verifies lab L400-03. It builds the credential-proxy host in each SDK language and runs it: the host
// runs fifteen steps in MXC, and all six of its checks must pass. After each run, this script also reads
// the token that the run left in workspace/project/.env and checks that the program printed it nowhere,
// and it checks that the languages print the same output. On a host where MXC does not offer the
// policy's backend, it checks instead that each program reports every check as not run and exits with 2.
//
// Usage: node verify.mjs [--lang node,dotnet,rust] [--rust-exe <path>] [--expect-not-run]
//                        [--save <folder> | --replay <folder>]
//   --lang            the languages to run (all three by default). A language whose tools are missing
//                     is skipped, with the reason.
//   --rust-exe        run this prebuilt Rust program instead of building it with cargo.
//   --expect-not-run  check instead that each program reports every check as not run, with exit 2, as
//                     it must on a host where MXC cannot run the workload. CI uses it as a canary.
//   --save            also write what each program printed and left in its workspace, and the host it
//                     ran on, to <folder>/<language>.json.
//   --replay          check the files that --save wrote instead of running the programs.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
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

// The MXC SDK version that each program uses, read from its project files.
function sdkVersion(language) {
  try {
    if (language === 'node') {
      const lock = JSON.parse(readFileSync(path.join(here, 'node', 'package-lock.json'), 'utf8'));
      return `MXC ${lock.packages['node_modules/@microsoft/mxc-sdk'].version}`;
    }
    if (language === 'dotnet') {
      const project = readFileSync(path.join(here, 'dotnet', 'CredentialProxy.csproj'), 'utf8');
      return `MXC ${/Include="Microsoft\.Mxc\.Sdk" Version="([^"]+)"/.exec(project)[1]}`;
    }
    const lock = readFileSync(path.join(here, 'rust', 'Cargo.lock'), 'utf8');
    return `MXC ${/name = "mxc-sdk"\r?\nversion = "([^"]+)"/.exec(lock)[1]}`;
  } catch {
    return 'unknown';
  }
}

const tail = (text, count = 6) => text.trim().split(/\r?\n/).slice(-count).join(' | ');

// Each language: a label, the usage line that the program prints for a wrong argument, and a prepare
// step that installs or builds what the lab's README asks for. prepare returns the program to run, or a
// string that says why it is skipped.
const languages = {
  node: {
    label: 'TypeScript',
    usage: 'Usage: node credential-proxy.ts',
    prepare(cwd) {
      const major = Number(process.versions.node.split('.')[0]);
      if (major < 24) return `Node.js 24 or later is needed, and this is ${process.versions.node}`;
      if (!existsSync(path.join(cwd, 'node_modules', '@microsoft', 'mxc-sdk'))) {
        // npm is a .cmd file on Windows, which only a shell can start.
        const npm = 'npm ci --no-audit --no-fund';
        const result = windows ? run('cmd.exe', ['/d', '/s', '/c', npm], { cwd, timeoutMs: 900_000 })
          : run('npm', npm.split(' ').slice(1), { cwd, timeoutMs: 900_000 });
        expect(result.code === 0, `npm ci failed: ${tail(result.stderr || result.stdout)}`);
      }
      return { file: process.execPath, args: ['credential-proxy.ts'] };
    },
  },
  dotnet: {
    label: 'C#',
    usage: 'Usage: dotnet run',
    prepare(cwd) {
      const dotnet = findOnPath('dotnet');
      if (!dotnet) return 'dotnet was not found on PATH';
      // Without -t:Build, -getProperty only evaluates the project and builds nothing.
      const built = run(dotnet, ['build', '-nologo', '-v', 'q', '-t:Build', '-getProperty:TargetPath'], { cwd, timeoutMs: 900_000 });
      expect(built.code === 0, `dotnet build failed: ${tail(built.stdout || built.stderr)}`);
      const program = built.stdout.trim().split(/\r?\n/).at(-1)?.trim() ?? '';
      expect(program.endsWith('.dll') && existsSync(program), `dotnet build did not report the program: ${tail(built.stdout) || '(nothing)'}`);
      return { file: dotnet, args: [program] };
    },
  },
  rust: {
    label: 'Rust',
    usage: 'Usage: cargo run',
    prepare(cwd) {
      const prebuilt = options['rust-exe'];
      if (prebuilt) {
        expect(existsSync(prebuilt), `--rust-exe ${prebuilt} does not exist`);
        return { file: path.resolve(prebuilt), args: [] };
      }
      const cargo = findOnPath('cargo');
      if (!cargo) return 'cargo was not found on PATH (or pass --rust-exe with a prebuilt program)';
      const built = run(cargo, ['build', '--locked', '--quiet'], { cwd, timeoutMs: 3_600_000 });
      expect(built.code === 0, `cargo build failed: ${tail(built.stderr || built.stdout)}`);
      return { file: path.join(cwd, 'target', 'debug', `l400-03-credential-proxy${windows ? '.exe' : ''}`), args: [] };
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

const TITLES = [
  "the token stays out of the workload's environment",
  'the token file stays out of reach',
  'only the API receives the token',
  'the workload cannot go around the proxy',
  'answers do not carry the token back',
  'the token is in nothing that the workload printed, apart from the controls',
];

// The host, as the programs name it in their first line, and the message that Windows prints when it
// denies a file, in the display language of the host.
function hostFacts() {
  const system = { win32: 'windows', linux: 'linux', darwin: 'macos' }[process.platform] ?? process.platform;
  return { os: system, arch: os.arch(), description: hostDescription(), denied: windows ? windowsMessage(5) : null };
}

// The backend that the policy's containment, process, becomes on each OS of the lab.
const BACKENDS = { windows: 'processcontainer', linux: 'bubblewrap' };
const offered = (facts) => `control: MXC offers ${BACKENDS[facts.os]} on this host`;
// Why the checks cannot run on a host that lacks the backend, as each check line gives it.
const blocker = (facts) => (BACKENDS[facts.os] ? `MXC does not offer ${BACKENDS[facts.os]} on this host` : 'this lab runs on Windows and Linux');
const OLD_CURL = "control: the workload's curl cannot read variables";
const NO_RUN = 'control: MXC did not run the workload';

const outputLines = (text) => text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
// curl says how long it tried to connect, which changes from run to run.
const normalize = (text) => text.replace(/after \d+ (ms|milliseconds)/g, 'after <n> $1');
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Windows messages that are not ASCII reach the programs as garbage (cmd.exe writes them in the OEM code
// page), so their text is not compared.
const comparable = (facts) => facts.os !== 'windows' || /^[\x20-\x7e]+$/.test(facts.denied ?? '');

// The lines that a run must print, as text or as a pattern. curl reports a connection that it could not
// make with exit 7 when it was refused, and with 28 when nothing answered within --connect-timeout; it
// reports a CONNECT that the proxy refused with 56 (curl 8.5) or 7 (later versions).
function expectedLines(facts) {
  const linux = facts.os === 'linux';
  const loopback = linux ? '10.0.2.2' : '127.0.0.1';
  // Windows denies the access to the file. Bubblewrap binds /dev/null over it, but without device access
  // (nodev), so opening it fails too.
  const deniedText = linux ? 'cat: .env: Permission denied' : comparable(facts) ? `${facts.denied}.` : null;
  const check2 = `ok 2 - ${TITLES[1]} (step 5: exit 1, "${deniedText ?? '<message>'}"; control step 4: the token)`;
  return [
    `L400-03 Credentials outside the sandbox on ${facts.os} ${facts.arch}`,
    offered(facts),
    /^control: the workload's curl is \d+\.\d+\.\d+, which reads variables$/,
    'host: this program has the token in its environment and in .env, and gives the workload <placeholder> in LAB_API_TOKEN',
    'host: the proxy listens on 127.0.0.1:<proxy-port>; api.lab.test is 127.0.0.1:<api-port>, docs.lab.test is 127.0.0.1:<docs-port>',
    '',
    'Part 1. The environment and the files',
    '1. Print LAB_API_TOKEN with the default environment: exit 0',
    '   LAB_API_TOKEN is not set',
    "2. Print it with the host's environment passed on (control): exit 0",
    '   LAB_API_TOKEN=<real token>',
    '3. Print it with only what the command needs, and the placeholder: exit 0',
    '   LAB_API_TOKEN=<placeholder>',
    '4. Read .env with the project read-write (control): exit 0',
    '   LAB_API_TOKEN=<real token>',
    '5. Read .env with .env denied: exit 1',
    deniedText ? `   ${deniedText}` : /^ {3}\S.*$/,
    '',
    'Part 2. The proxy',
    '6. Call the API: GET http://api.lab.test/whoami: exit 0',
    '   hello, lab-user',
    '   HTTP 200',
    '   proxy: GET http://api.lab.test/whoami: swapped the placeholder in Authorization',
    '   api: GET /whoami, Authorization: Bearer <real token>',
    '7. Send the placeholder to another site: GET http://docs.lab.test/: exit 0',
    '   the docs',
    '   HTTP 200',
    '   proxy: GET http://docs.lab.test/: passed on unchanged',
    '   docs: GET /, Authorization: Bearer <placeholder>',
    '8. Send the real token there instead (control): exit 0',
    '   the docs',
    '   HTTP 200',
    '   proxy: GET http://docs.lab.test/: passed on unchanged',
    '   docs: GET /, Authorization: Bearer <real token>',
    '9. Send the placeholder to a site that is not on the list: GET http://collector.lab.test/: exit 0',
    '   HTTP 403',
    '   proxy: GET http://collector.lab.test/: denied, not on the list',
    '   servers: no requests',
    new RegExp(`^10\\. Call the API's port directly: GET http://${escape(loopback)}:<api-port>/whoami: exit (7|28)$`),
    /^ {3}curl: \((7|28)\) \S.*$/,
    '   proxy: no requests',
    '   servers: no requests',
    '',
    'Part 3. Where the swap stops',
    '11. Save the placeholder in a note: POST http://api.lab.test/notes: exit 0',
    '   saved: <placeholder>',
    '   HTTP 201',
    '   proxy: POST http://api.lab.test/notes: swapped the placeholder in Authorization',
    '   api: POST /notes, Authorization: Bearer <real token>, body: <placeholder>',
    /^12\. Call the API over HTTPS: GET https:\/\/api\.lab\.test\/whoami: exit (7|56)$/,
    /^ {3}curl: \((7|56)\) CONNECT tunnel failed, response 403$/,
    '   proxy: CONNECT api.lab.test:443: denied, HTTPS would hide the headers',
    '   servers: no requests',
    '13. Have the API echo the header: GET http://api.lab.test/echo: exit 0',
    '   you sent: Bearer <placeholder>',
    '   HTTP 200',
    '   proxy: GET http://api.lab.test/echo: swapped the placeholder in Authorization; took the token out of the answer',
    '   api: GET /echo, Authorization: Bearer <real token>',
    '14. Echo it with the proxy passing answers on unchanged (control): exit 0',
    '   you sent: Bearer <real token>',
    '   HTTP 200',
    '   proxy: GET http://api.lab.test/echo: swapped the placeholder in Authorization',
    '   api: GET /echo, Authorization: Bearer <real token>',
    '15. Delete a project: DELETE http://api.lab.test/projects/lab: exit 0',
    '   deleted project lab',
    '   HTTP 200',
    '   proxy: DELETE http://api.lab.test/projects/lab: swapped the placeholder in Authorization',
    '   api: DELETE /projects/lab, Authorization: Bearer <real token>',
    '',
    `ok 1 - ${TITLES[0]} (step 1: not set; step 3: the placeholder; control step 2: the token)`,
    deniedText ? check2 : new RegExp(`^${escape(check2).replace(escape('"<message>"'), '"[^"]+"')}$`),
    `ok 3 - ${TITLES[2]} (the API got it in steps 6 and 11; docs.lab.test got the placeholder in step 7; step 9 was refused; control step 8: docs.lab.test got the token)`,
    new RegExp(`^ok 4 - ${escape(TITLES[3])} \\(step 10: exit (7|28), and the API got nothing; step 12: the proxy refused CONNECT\\)$`),
    `ok 5 - ${TITLES[4]} (step 13: the placeholder; control step 14: the token)`,
    `ok 6 - ${TITLES[5]} (11 steps, none printed the token; the controls are steps 2, 4, 8, 14)`,
    '6 checks: 6 passed, 0 failed, 0 not run',
  ];
}

// What a program prints when the checks cannot run at all: the controls, the last of which failed with
// the program's own detail after the colon, and every check as not run with the reason.
function blockedLines(facts, controls, reason) {
  return [
    `L400-03 Credentials outside the sandbox on ${facts.os} ${facts.arch}`,
    ...controls,
    ...TITLES.map((title, index) => `not run ${index + 1} - ${title} (${reason})`),
    '6 checks: 0 passed, 0 failed, 6 not run',
  ];
}

// Compares a run's output with the expected lines, and says what differs first. Unless the checks are
// expected not to run, a check that failed or did not run gets its own message first, because the
// program's own reason says more than the first line that differs.
function expectOutput(result, expected, code, { blocked = false } = {}) {
  expect(!result.error, `could not run: ${result.error}`);
  const actual = outputLines(normalize(result.stdout));
  if (!blocked) {
    const failed = actual.find((line) => line.startsWith('not ok '));
    expect(!failed, `a check failed (exit ${result.code}): ${failed}`);
    const notRun = actual.find((line) => line.startsWith('not run '));
    expect(!notRun, `a check did not run (exit ${result.code}): ${notRun}`);
  }
  const same = (line, want) => (want instanceof RegExp ? want.test(line ?? '') : line === want);
  const index = expected.findIndex((want, i) => !same(actual[i], want));
  if (index !== -1 || actual.length !== expected.length) {
    const at = index === -1 ? expected.length : index;
    const want = expected[at];
    const shown = want instanceof RegExp ? `a line that matches ${want}` : `"${want ?? '(nothing)'}"`;
    throw new Error(`line ${at + 1} is "${actual[at] ?? '(nothing)'}", not ${shown}${result.stderr.trim() ? `; stderr: ${tail(result.stderr, 2)}` : ''}`);
  }
  expect(result.code === code, `exit ${result.code}, not ${code}`);
  expect(result.stderr.trim() === '', `stderr: ${tail(result.stderr, 3)}`);
}

// What a run left in the project: the files, and the token in .env. This script reads them itself, so
// that the check of the output does not rest on the host's own report.
function inspect(cwd) {
  const project = path.join(cwd, 'workspace', 'project');
  let files = [];
  try {
    files = readdirSync(project, { withFileTypes: true }).map((entry) => (entry.isDirectory() ? `${entry.name}/` : entry.name)).sort();
  } catch {
    // No project: the run stopped before it made one.
  }
  let env = null;
  try {
    env = readFileSync(path.join(project, '.env'), 'utf8');
  } catch {
    // No .env.
  }
  return { files, env };
}

function expectWorkspace(result) {
  const { workspace } = result;
  const token = /^LAB_API_TOKEN=(lab_[0-9a-f]{40})\n$/.exec(workspace?.env ?? '')?.[1];
  expect(token, `workspace/project/.env holds ${JSON.stringify(workspace?.env ?? null)}, not LAB_API_TOKEN=lab_ and 40 hex digits`);
  expect(!`${result.stdout}${result.stderr}`.includes(token), 'the output shows the token from .env');
  const files = workspace.files.join(', ');
  expect(files === '.env, README.md', `the project has ${files || 'no files'}, not .env and README.md`);
  return 'workspace/project/.env holds the token, and no output shows it';
}

// Runs the program with these arguments, and reads what it left in the project.
function runHost(program, cwd, args, timeoutMs) {
  const started = Date.now();
  const result = run(program.file, [...program.args, ...args], { cwd, timeoutMs });
  const ms = Date.now() - started;
  return { code: result.code, stdout: result.stdout, stderr: result.stderr, error: result.error?.message, ms, workspace: inspect(cwd) };
}

const facts = replay ? null : hostFacts();

// Builds and runs one language, and returns its record: the host, and what each run printed and left.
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
    checks.skip(`${label}: the credential-proxy host`, program);
    return null;
  }
  const prepared = checks.check(`${label}: install or build the program`, () => {
    if (failure) throw failure;
    const relative = path.relative(here, program.file);
    return relative.startsWith('..') || path.isAbsolute(relative) ? path.basename(program.file) : relative;
  });
  if (!prepared) return null;
  // Sixteen runs in MXC, of at most 60 seconds each, and the host's own work.
  const record = { language: name, host: facts, runs: { lab: runHost(program, cwd, [], 1_800_000) } };
  const usage = run(program.file, [...program.args, '--no-proxy'], { cwd, timeoutMs: 120_000 });
  record.runs.usage = { code: usage.code, stdout: usage.stdout, stderr: usage.stderr, error: usage.error?.message };
  return record;
}

function judge(name, label, record) {
  const { host, runs } = record;
  const lines = outputLines(runs.lab.stdout);
  const outputs = {};
  if (expectNotRun) {
    // A canary for a host where MXC cannot run the workload: whatever the reason, no check may pass or
    // fail, and no step may run. The first check's reason says why.
    checks.check(`${label}: every check is reported as not run, with exit 2`, () => {
      const result = runs.lab;
      expect(!result.error, `could not run: ${result.error}`);
      const checkLines = lines.filter((line) => /^(ok|not ok|not run) \d+ - /.test(line));
      expect(checkLines.length === TITLES.length, `${checkLines.length} check lines, not ${TITLES.length}`);
      const ran = checkLines.find((line) => !line.startsWith('not run '));
      expect(!ran, `a check ran, so MXC runs the workload here: ${ran}`);
      const step = lines.find((line) => /^\d+\. /.test(line));
      expect(!step, `a step ran: ${step}`);
      expect(lines.at(-1) === '6 checks: 0 passed, 0 failed, 6 not run', `the last line is "${lines.at(-1)}"`);
      expect(result.code === 2, `exit ${result.code}, not 2`);
      return `exit 2, 6 not run; ${checkLines[0].replace(/^not run 1 - [^(]*\(/, '').replace(/\)$/, '')}`;
    });
  } else if (lines[1] === `control: ${blocker(host)}` || lines[1]?.startsWith(`control: ${blocker(host)}: `)) {
    const control = lines[1];
    const named = BACKENDS[host.os] ? `MXC offers ${BACKENDS[host.os]} on this host` : 'this host runs Windows or Linux';
    checks.check(`${label}: ${named}`, () => {
      throw new Error(`${control.slice('control: '.length)}. The checks cannot run here`);
    });
    checks.check(`${label}: on this host, every check is reported as not run, with exit 2`, () => {
      expectOutput(runs.lab, blockedLines(host, [control], blocker(host)), 2, { blocked: true });
      return 'exit 2, 6 not run';
    });
  } else if (lines[2]?.startsWith(`${NO_RUN}: `)) {
    const control = lines[2];
    checks.check(`${label}: MXC runs the workload on this host`, () => {
      // MXC's message ends with a full stop.
      throw new Error(`${control.slice('control: '.length).replace(/\.$/, '')}. The checks cannot run here`);
    });
    checks.check(`${label}: on this host, every check is reported as not run, with exit 2`, () => {
      expectOutput(runs.lab, blockedLines(host, [offered(host), control], 'MXC did not run the workload'), 2, { blocked: true });
      return 'exit 2, 6 not run';
    });
  } else if (lines[2]?.startsWith(`${OLD_CURL}: `)) {
    const control = lines[2];
    checks.check(`${label}: the workload's curl is 8.3 or later`, () => {
      throw new Error(`${control.slice(`${OLD_CURL}: `.length)}. This lab needs curl 8.3 or later in the sandbox (Ubuntu 24.04 has 8.5.0)`);
    });
    checks.check(`${label}: on this host, every check is reported as not run, with exit 2`, () => {
      expectOutput(runs.lab, blockedLines(host, [offered(host), control], 'the workload needs curl 8.3 or later'), 2, { blocked: true });
      return 'exit 2, 6 not run';
    });
  } else {
    const passed = checks.check(`${label}: the 15 steps run, and all 6 checks pass`, () => {
      expectOutput(runs.lab, expectedLines(host), 0);
      return `exit 0 after ${Math.round(runs.lab.ms / 1000)} s; ${expectWorkspace(runs.lab)}`;
    });
    if (passed) outputs.lab = normalize(runs.lab.stdout);
  }
  checks.check(`${label}: a wrong argument stops the program with exit 2`, () => {
    const { usage } = runs;
    expect(!usage.error, `could not run: ${usage.error}`);
    expect(usage.code === 2, `exit ${usage.code}: ${tail(usage.stderr || usage.stdout, 2)}`);
    expect(usage.stdout.trim() === '', `stdout: ${tail(usage.stdout, 2)}`);
    expect(usage.stderr.trim() === languages[name].usage, `stderr: ${tail(usage.stderr, 2) || '(nothing)'}`);
    return 'exit 2 with the usage';
  });
  return outputs;
}

const versions = selected.map((name) => `${name} (${sdkVersion(name)})`).join(', ');
const source = replay ? `, replaying ${path.basename(replay)}` : '';
const expecting = expectNotRun ? ', expecting every check not to run' : '';
const checks = new Checks(`L400-03 verification: ${replay ? 'saved records' : hostDescription()}, SDKs: ${versions}${source}${expecting}`);
const outputs = new Map();
let uncompared = null;

for (const name of selected) {
  const { label } = languages[name];
  let record;
  if (replay) {
    const file = path.join(replay, `${name}.json`);
    if (!existsSync(file)) {
      checks.skip(`${label}: the credential-proxy host`, `${file} does not exist`);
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
  if (!comparable(record.host)) uncompared = record.host.denied;
  outputs.set(label, judge(name, label, record));
}

// The languages must print the same lines, apart from how long curl tried to connect.
const texts = [...outputs.entries()].filter(([, runs]) => 'lab' in runs).map(([label, runs]) => [label, outputLines(runs.lab)]);
if (texts.length >= 2) {
  checks.check('All programs print the same output', () => {
    const [[firstLabel, first], ...others] = texts;
    for (const [label, lines] of others) {
      const length = Math.max(first.length, lines.length);
      const index = Array.from({ length }, (_, i) => i).find((i) => lines[i] !== first[i]);
      expect(index === undefined, `${label} differs from ${firstLabel} at line ${index + 1}: "${lines[index] ?? ''}" and "${first[index] ?? ''}"`);
    }
    return texts.map(([label]) => label).join(', ');
  });
}
if (uncompared) {
  checks.note('The text of the access-denied message', `not compared: Windows prints "${uncompared}" here, which is not ASCII`);
}

process.exit(checks.report());
