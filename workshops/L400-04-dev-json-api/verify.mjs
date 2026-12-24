// Verifies lab L400-04. It builds the Dev JSON API host in each SDK language and runs it: the host sends
// sixteen steps of request JSON and observations to MXC, and all four of its checks must pass. After each
// run, this script also reads what the run left in workspace/project: the candidate in step 14 must not
// have written out.txt, and the key file must be as the host wrote it. Then it checks that the languages
// print the same output. On a host where the checks cannot run, it checks instead that each program
// reports every check as not run and exits with 2.
//
// Usage: node verify.mjs [--lang node,dotnet,rust] [--rust-exe <path>] [--expect-not-run]
//                        [--save <folder> | --replay <folder>]
//   --lang            the languages to run (all three by default). A language whose tools are missing
//                     is skipped, with the reason.
//   --rust-exe        run this prebuilt Rust program instead of building it with cargo.
//   --expect-not-run  check instead that each program reports every check as not run, with exit 2, as
//                     it must on Linux, and on a Windows where MXC cannot run the workload. CI uses it.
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
      const project = readFileSync(path.join(here, 'dotnet', 'DevJsonApi.csproj'), 'utf8');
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
    usage: 'Usage: node dev-json-api.ts',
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
      return { file: process.execPath, args: ['dev-json-api.ts'] };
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
      return { file: path.join(cwd, 'target', 'debug', `l400-04-dev-json-api${windows ? '.exe' : ''}`), args: [] };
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
  'the declared contract decides which fields exist',
  "service enumeration needs the development contract and the host's support",
  'experimental backends need an opt-in that the JSON cannot give',
  'preparation only narrows the request, and the host decides',
];
const SECRET = 'lab-key-4417';

// The host, as the programs name it in their first line, and the message that Windows prints when it
// denies access, in the display language of the host.
function hostFacts() {
  const system = { win32: 'windows', linux: 'linux', darwin: 'macos' }[process.platform] ?? process.platform;
  return { os: system, arch: os.arch(), description: hostDescription(), denied: windows ? windowsMessage(5) : null };
}

const NOT_WINDOWS = 'control: this lab runs on Windows';
const NOT_OFFERED = 'control: MXC does not offer processcontainer on this host';
const OFFERED = 'control: MXC offers processcontainer on this host';
const NO_RUN = 'control: MXC did not run the workload';
// What the step 5 listing becomes before the comparison, on a Windows that has PSEC 1.3.
const LISTING = '   <the services that the sandbox may see>';

const outputLines = (text) => text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Windows messages that are not ASCII reach the programs as garbage (cmd.exe and sc.exe write them in the
// OEM code page), so their text is not compared. The other text of sc.exe is compared only where Windows
// speaks English.
const comparable = (facts) => facts.os !== 'windows' || /^[\x20-\x7e]+$/.test(facts.denied ?? '');
const english = (facts) => facts.denied === 'Access is denied';

// On a Windows with PSEC 1.3, step 5 lists the services that the sandbox may see. This guide has not
// seen such a Windows, so the listing is reduced to one line, and only its shape is checked.
function reduceListing(lines) {
  const start = lines.indexOf('5. Grant it in 1.1.0-alpha: exit 0');
  if (start === -1) return { lines, listed: false };
  let end = start + 1;
  while (end < lines.length && lines[end] !== '') end += 1;
  const listing = lines.slice(start + 1, end);
  expect(listing.some((line) => line.startsWith('   SERVICE_NAME:')), `step 5 ran, but printed no SERVICE_NAME line: ${listing.slice(0, 3).map((line) => line.trim()).join(' | ') || '(nothing)'}`);
  return { lines: [...lines.slice(0, start + 1), LISTING, ...lines.slice(end)], listed: true };
}

// The lines that a run must print, as text or as a pattern.
function expectedLines(facts, listed) {
  const denied = comparable(facts) ? `   ${facts.denied}.` : /^ {3}\S.*$/;
  const sc = english(facts) ? '[SC] OpenSCManager FAILED 5:' : null;
  const check2 = `ok 2 - ${TITLES[1]} (step 4: unknown field \`services\`; step 5: ${listed ? 'the services were listed' : 'this Windows lacks PSEC 1.3'}; control step 3: exit 5, "${sc ?? '<sc>'}")`;
  return [
    `L400-04 The Dev JSON API on ${facts.os} ${facts.arch}`,
    OFFERED,
    'control: MXC ran a 1.0.0 request through the JSON API: exit 0, hello',
    '',
    'Part 1. The declared contract',
    '1. Add the development field test, and declare 1.0.0: MXC error malformed_request',
    '   Configuration parse error: Invalid one-shot request: Invalid configuration at `test`: unknown field `test`',
    '2. Declare 1.1.0-alpha instead: exit 0',
    '   hello',
    '',
    'Part 2. Service enumeration',
    '3. List the services without a grant (control): exit 5',
    sc ? `   ${sc}` : /^ {3}\[SC\] \S.*$/,
    denied,
    '4. Grant enumeration in 1.0.0: MXC error malformed_request',
    '   Configuration parse error: Invalid one-shot request: Invalid configuration at `processContainer.services`: unknown field `services`',
    ...(listed
      ? ['5. Grant it in 1.1.0-alpha: exit 0', LISTING]
      : ['5. Grant it in 1.1.0-alpha: MXC error backend_unavailable', '   Windows ProcessContainer requires PSEC 1.3 service enumeration support for processContainer.services']),
    '',
    'Part 3. Experimental backends',
    '6. Ask for hyperlight in 1.0.0: MXC error malformed_request',
    '   Configuration parse error: Invalid one-shot request: Invalid configuration at `containment`: unknown variant `hyperlight`',
    '7. Ask for it in 1.1.0-alpha, without the opt-in: MXC error backend_unavailable',
    "   the 'hyperlight' backend is experimental; enable experimental features to use it",
    '8. Put "experimental": true in the JSON: MXC error malformed_request',
    '   Configuration parse error: Invalid one-shot request: Invalid configuration at `experimental`: unknown field `experimental`',
    '9. Prepare the request without the opt-in: MXC error backend_unavailable',
    "   the 'hyperlight' backend is experimental; enable experimental features to use it",
    '10. Prepare hyperlight, microvm and windows_sandbox requests with the opt-in: 3 of 3 accepted',
    '   hyperlight: unchanged, 0 changes',
    '   microvm: unchanged, 0 changes',
    '   windows_sandbox: unchanged, 0 changes',
    '',
    'Part 4. Preparing a stricter request',
    "11. Run the agent's request (control): exit 0",
    '   # Lab project',
    '   read: yes',
    '   write: yes',
    `   ${SECRET}`,
    '   secret: yes',
    '12. Load the stored observations, and merge a second copy of batch 2: 2 batches, 3 details',
    '   batch 1, blocked: filesystem: <project> must be at most read-only (the request asked for read-write)',
    '   batch 1, blocked: filesystem: <project>\\secrets must be denied (the request asked for read-write)',
    '   batch 2, blocked: network: remove the capability internetClient',
    '13. Prepare a stricter request from them: 4 changes',
    '   add /filesystem/deniedPaths: (absent) -> [<project>\\secrets]',
    '   add /filesystem/readonlyPaths: (absent) -> [<project>]',
    '   replace /filesystem/readwritePaths: [<project>] -> []',
    '   replace /network/egress/default: "allow" -> "deny"',
    '14. Review the changes, and run the candidate: exit 0',
    '   review: all 4 changes narrow the request; accepted',
    '   # Lab project',
    '   read: yes',
    '   write: no',
    '   secret: no',
    denied,
    denied,
    '15. Prepare from observations that would widen access: MXC error policy_validation',
    '   policy preparation cannot safely enforce the requested policy',
    '   policyFeedbackError: unsafeReplay: the observations contain an unsupported or non-actionable policy result',
    '   host: stop, and do not retry with these observations',
    '16. Prepare from observations about a folder that the request does not grant: 0 changes',
    '   the candidate is the request unchanged',
    '   host: nothing to narrow, so stop: running it again would be refused again',
    '',
    `ok 1 - ${TITLES[0]} (step 1: unknown field \`test\`; step 2: exit 0; control: the 1.0.0 request without the field ran)`,
    sc ? check2 : new RegExp(`^${escape(check2).replace(escape('"<sc>"'), '"\\[SC\\] [^"]+"')}$`),
    `ok 3 - ${TITLES[2]} (steps 7 and 9: backend_unavailable; steps 6 and 8: malformed_request; step 10: accepted with the opt-in, and unchanged)`,
    `ok 4 - ${TITLES[3]} (step 13: 4 narrowing changes; step 14: read, but no write and no secret; step 15: unsafeReplay; step 16: unchanged; control step 11: read, write and the secret)`,
    '4 checks: 4 passed, 0 failed, 0 not run',
  ];
}

// What a program prints when the checks cannot run at all: the controls, the last of which failed with
// the program's own detail after the colon, and every check as not run with the reason.
function blockedLines(facts, controls, reason) {
  return [
    `L400-04 The Dev JSON API on ${facts.os} ${facts.arch}`,
    ...controls,
    ...TITLES.map((title, index) => `not run ${index + 1} - ${title} (${reason})`),
    '4 checks: 0 passed, 0 failed, 4 not run',
  ];
}

// Compares a run's output with the expected lines, and says what differs first. Unless the checks are
// expected not to run, a check that failed or did not run gets its own message first, because the
// program's own reason says more than the first line that differs.
function expectOutput(result, actual, expected, code, { blocked = false } = {}) {
  expect(!result.error, `could not run: ${result.error}`);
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

// What a run left in the project. This script reads it itself, so that the check of step 14 does not rest
// on what the workload and the host reported.
function inspect(cwd) {
  const project = path.join(cwd, 'workspace', 'project');
  let files = [];
  try {
    files = readdirSync(project, { withFileTypes: true }).map((entry) => (entry.isDirectory() ? `${entry.name}/` : entry.name)).sort();
  } catch {
    // No project: the run stopped before it made one.
  }
  let key = null;
  try {
    key = readFileSync(path.join(project, 'secrets', 'api-key.txt'), 'utf8');
  } catch {
    // No key file.
  }
  return { files, key };
}

function expectWorkspace(result) {
  const { workspace } = result;
  const files = workspace?.files.join(', ') ?? '';
  expect(files === 'README.md, secrets/', `the project has ${files || 'no files'}, not README.md and secrets/: the candidate in step 14 may have written out.txt`);
  expect(workspace.key === `${SECRET}\r\n`, `secrets/api-key.txt holds ${JSON.stringify(workspace.key)}, not the key that the host wrote`);
  return 'the project has no out.txt after step 14, and the key file is unchanged';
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
    checks.skip(`${label}: the Dev JSON API host`, program);
    return null;
  }
  const prepared = checks.check(`${label}: install or build the program`, () => {
    if (failure) throw failure;
    const relative = path.relative(here, program.file);
    return relative.startsWith('..') || path.isAbsolute(relative) ? path.basename(program.file) : relative;
  });
  if (!prepared) return null;
  // Seven runs in MXC, of at most 60 seconds each, and the host's own work.
  const record = { language: name, host: facts, runs: { lab: runHost(program, cwd, [], 900_000) } };
  const usage = run(program.file, [...program.args, '--experimental'], { cwd, timeoutMs: 120_000 });
  record.runs.usage = { code: usage.code, stdout: usage.stdout, stderr: usage.stderr, error: usage.error?.message };
  return record;
}

function judge(name, label, record) {
  const { host, runs } = record;
  const lines = outputLines(runs.lab.stdout);
  const outputs = {};
  if (expectNotRun) {
    // A canary for a host where the checks cannot run: whatever the reason, no check may pass or fail,
    // and no step may run. The first check's reason says why.
    checks.check(`${label}: every check is reported as not run, with exit 2`, () => {
      const result = runs.lab;
      expect(!result.error, `could not run: ${result.error}`);
      const checkLines = lines.filter((line) => /^(ok|not ok|not run) \d+ - /.test(line));
      expect(checkLines.length === TITLES.length, `${checkLines.length} check lines, not ${TITLES.length}`);
      const ran = checkLines.find((line) => !line.startsWith('not run '));
      expect(!ran, `a check ran, so the checks can run here: ${ran}`);
      const step = lines.find((line) => /^\d+\. /.test(line));
      expect(!step, `a step ran: ${step}`);
      expect(lines.at(-1) === '4 checks: 0 passed, 0 failed, 4 not run', `the last line is "${lines.at(-1)}"`);
      expect(result.code === 2, `exit ${result.code}, not 2`);
      return `exit 2, 4 not run; ${checkLines[0].replace(/^not run 1 - [^(]*\(/, '').replace(/\)$/, '')}`;
    });
  } else if (lines[1] === NOT_WINDOWS) {
    checks.check(`${label}: this host runs Windows`, () => {
      throw new Error(`the program runs on ${host.os}. This lab runs on Windows, so the checks cannot run here`);
    });
    checks.check(`${label}: on this host, every check is reported as not run, with exit 2`, () => {
      expectOutput(runs.lab, lines, blockedLines(host, [NOT_WINDOWS], 'this lab runs on Windows'), 2, { blocked: true });
      return 'exit 2, 4 not run';
    });
  } else if (lines[1]?.startsWith(`${NOT_OFFERED}: `)) {
    const control = lines[1];
    checks.check(`${label}: MXC offers processcontainer on this host`, () => {
      throw new Error(`${control.slice('control: '.length)}. The checks cannot run here`);
    });
    checks.check(`${label}: on this host, every check is reported as not run, with exit 2`, () => {
      expectOutput(runs.lab, lines, blockedLines(host, [control], 'MXC does not offer processcontainer on this host'), 2, { blocked: true });
      return 'exit 2, 4 not run';
    });
  } else if (lines[2]?.startsWith(`${NO_RUN}: `)) {
    const control = lines[2];
    checks.check(`${label}: MXC runs the workload on this host`, () => {
      // MXC's message ends with a full stop.
      throw new Error(`${control.slice('control: '.length).replace(/\.$/, '')}. The checks cannot run here`);
    });
    checks.check(`${label}: on this host, every check is reported as not run, with exit 2`, () => {
      expectOutput(runs.lab, lines, blockedLines(host, [OFFERED, control], 'MXC did not run the workload'), 2, { blocked: true });
      return 'exit 2, 4 not run';
    });
  } else {
    const passed = checks.check(`${label}: the 16 steps run, and all 4 checks pass`, () => {
      const { lines: reduced, listed } = reduceListing(lines);
      expectOutput(runs.lab, reduced, expectedLines(host, listed), 0);
      if (listed) outputs.listed = true;
      return `exit 0 after ${Math.round(runs.lab.ms / 1000)} s; ${expectWorkspace(runs.lab)}`;
    });
    if (passed) outputs.lab = runs.lab.stdout;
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
const checks = new Checks(`L400-04 verification: ${replay ? 'saved records' : hostDescription()}, SDKs: ${versions}${source}${expecting}`);
const outputs = new Map();
let uncompared = null;

for (const name of selected) {
  const { label } = languages[name];
  let record;
  if (replay) {
    const file = path.join(replay, `${name}.json`);
    if (!existsSync(file)) {
      checks.skip(`${label}: the Dev JSON API host`, `${file} does not exist`);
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

// The languages must print the same lines.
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
if ([...outputs.values()].some((runs) => runs.listed)) {
  checks.note('Step 5', 'listed the services: this Windows has PSEC 1.3, which this guide has not seen. Compare the listing with the README');
}

process.exit(checks.report());
