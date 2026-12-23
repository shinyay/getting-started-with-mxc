// Verifies lab L200-05 on Windows or Linux: runs the pre-run-checks program in each SDK language
// and checks every step, checks that the languages print the same output in the steps where the
// SDKs behave the same, and, when the MXC executor is found, checks what --dry-run, --probe and a
// launch catch from the command line.
//
// Usage: node verify.mjs [--lang node,dotnet,rust] [--rust-exe <path>]
//   --lang      the languages to run (all three by default). A language whose tools are missing
//               is skipped, with the reason.
//   --rust-exe  run this prebuilt Rust program instead of building it with cargo.
//   The command-line checks use wxc-exec on Windows and lxc-exec on Linux: set MXC_EXECUTOR to its
//   full path, or add its folder to PATH. Without it, those checks are skipped.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Checks, expect, expectRun, findExecutor, findOnPath, hostDescription, mxcError, run } from '../_shared/verify.mjs';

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
      const project = readFileSync(path.join(here, 'dotnet', 'PreRunChecks.csproj'), 'utf8');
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
      return { file: process.execPath, args: ['pre-run-checks.ts'] };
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
      const name = `l200-05-pre-run-checks${windows ? '.exe' : ''}`;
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

// The text that the programs print after the error code, to say who must act.
const whoActs = {
  malformed_request: 'fix the code that builds the request',
  policy_validation: 'change the policy',
  unsupported_containment: 'choose a backend that this host has',
  backend_unavailable: 'the host or this MXC build lacks something; no request change helps',
  backend_error: 'it failed while running; read the message',
};

// Splits the program's output into its numbered steps: "N. <label>: <result>" and the indented
// lines under it.
function parseSteps(text) {
  const steps = new Map();
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const header = /^(\d+)\. ([^:]+): (.*)$/.exec(line);
    if (header) {
      current = { label: header[2], result: header[3], lines: [] };
      steps.set(Number(header[1]), current);
    } else if (current && line.startsWith('   ')) {
      current.lines.push(line.trim());
    } else {
      current = null;
    }
  }
  return steps;
}

// The error code of a step that failed with an MXC error, or null for any other result.
function errorOf(step) {
  const match = /^([a-z_]+), (.+)$/.exec(step.result);
  if (!match) return null;
  const expected = whoActs[match[1]] ?? 'check the container ID and its state';
  return match[2] === expected ? match[1] : null;
}

function expectResult(number, step, pattern) {
  expect(pattern.test(step.result), `step ${number}: expected ${pattern}, got "${step.result}"`);
}

function expectError(number, step, code, pattern) {
  expect(errorOf(step) === code, `step ${number}: expected ${code}, got "${step.result}"`);
  if (pattern) {
    expect(step.lines.some((line) => pattern.test(line)), `step ${number}: the message does not match ${pattern}: ${step.lines.join(' | ')}`);
  }
}

// The SDKs word some errors differently, and the TypeScript SDK gives a different code for an ID
// with an unknown prefix (container-lifecycle.md §8.1).
const sdkErrors = {
  node: {
    noPrefix: /^sandboxId must carry a backend prefix: not-an-id$/,
    unknownPrefix: ['malformed_id', /^sandboxId prefix 'abc' does not match a known state-aware backend$/],
    emptyCommand: /^container request command must be a non-empty string$/,
  },
  dotnet: {
    noPrefix: /^container id 'not-an-id' is missing the '<prefix>:\.\.\.' form$/,
    unknownPrefix: ['unsupported_containment', /^no state-aware backend is registered for container id 'abc:123'$/],
    emptyCommand: /`process\.commandLine`: string must not be empty/,
  },
  rust: {
    noPrefix: /^sandbox_id "not-an-id" is missing the `<prefix>:\.\.\.` form$/,
    unknownPrefix: ['unsupported_containment', /^no state-aware backend registered for prefix "abc"$/],
    emptyCommand: /^script parameter is required$/,
  },
};

// The steps where every SDK prints the same output. The others differ by language: the backends
// that each SDK build has (1-3, 8-11), the wording of some errors (12-14) and the count (19).
const sameInEverySdk = [4, 5, 6, 7, 15, 16, 17, 18];
function comparable(steps) {
  return sameInEverySdk.map((number) => {
    const step = steps.get(number);
    const text = [`${number}. ${step.label}: ${step.result}`, ...step.lines].join('\n');
    // The process ID in a Bubblewrap message changes on every run.
    return text.replace(/\/proc\/\d+\//g, '/proc/<pid>/');
  }).join('\n');
}

const versions = selected.map((name) => `${name} ${sdkVersion(name)}`).join(', ');
const checks = new Checks(`L200-05 verification: ${hostDescription()}, MXC SDK (${versions})`);
const outputs = new Map();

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
    checks.skip(`${label}: the pre-run-checks program`, program);
    continue;
  }
  const prepared = checks.check(`${label}: install or build the program`, () => {
    if (failure) throw failure;
    const relative = path.relative(here, program.file);
    return relative.startsWith('..') || path.isAbsolute(relative) ? path.basename(program.file) : relative;
  });
  if (!prepared) continue;

  const result = run(program.file, program.args, { cwd, timeoutMs: 300_000 });
  const steps = parseSteps(result.stdout);
  const step = (number) => steps.get(number);

  const ran = checks.check(`${label}: the program runs to the end`, () => {
    expect(!result.error, `could not run: ${result.error?.message}`);
    expect(result.code === 0, `exit ${result.code}: ${tail(result.stderr || result.stdout, 3)}`);
    expect(result.stdout.startsWith('Part 1. What this host can run'), `first line: ${result.stdout.split(/\r?\n/)[0]}`);
    expect(steps.size === 19 && [...steps.keys()].every((number, index) => number === index + 1), `found ${steps.size} of the 19 steps`);
    return 'exit 0, 19 steps';
  });
  if (!ran) continue;
  outputs.set(label, steps);

  // Part 1: the backends of this SDK build on this host.
  let methods = [];
  const backends = new Map();
  checks.check(`${label}: part 1: platform support and the available backends agree`, () => {
    const supported = /^supported; backends (.+)$/.exec(step(1).result);
    expect(supported, `step 1: expected "supported; backends …", got "${step(1).result}"`);
    methods = supported[1] === 'none' ? [] : supported[1].split(', ');
    for (const line of step(2).lines) {
      const backend = /^([a-z_]+): tier (\S+); capabilities (.+); (\d+) warning\(s\)$/.exec(line);
      if (backend) backends.set(backend[1], { tier: backend[2], capabilities: backend[3] });
    }
    expect(backends.size === Number(step(2).result), `step 2: says ${step(2).result}, lists ${backends.size}`);
    const own = windows ? 'processcontainer' : 'bubblewrap';
    expect(methods.includes(own) && backends.has(own), `${own} is not in both lists`);
    if (windows) expect(backends.get(own).tier === 'base-container', `processcontainer has tier ${backends.get(own).tier}`);
    // The two lists must agree on the backends that V1 requests can launch. The experimental ones
    // may be in one list only: the .NET and Rust SDKs take platform support from the native
    // engine, which leaves out Hyperlight and Windows Sandbox (platform.rs), while the available
    // backends report them when the host has them (probe.rs).
    const experimental = ['hyperlight', 'windows_sandbox', 'microvm', 'w365_agents'];
    const missing = methods.filter((backend) => !backends.has(backend) && !experimental.includes(backend));
    expect(missing.length === 0, `in platform support but not in the available backends: ${missing.join(', ')}`);
    const extra = [...backends.keys()].filter((backend) => !methods.includes(backend));
    const unexpected = extra.filter((backend) => !experimental.includes(backend));
    expect(unexpected.length === 0, `in the available backends only: ${unexpected.join(', ')}`);
    if (name === 'rust') {
      // The program builds the crate with its default features, which leave these backends out.
      const featured = ['wslc', 'isolation_session', 'hyperlight', 'microvm'].filter((backend) => backends.has(backend));
      expect(featured.length === 0, `the default features should leave out ${featured.join(', ')}`);
    }
    return `backends ${methods.join(', ')}${extra.length > 0 ? `; also in the available backends: ${extra.join(', ')}` : ''}`;
  });

  // Part 2: probe, for ProcessContainer on Windows.
  if (windows) {
    checks.check(`${label}: part 2: probe refuses a relative path, but not an environment without SystemRoot`, () => {
      const host = /^tier (\S+); deny paths (yes|no); enumerate paths (yes|no); IsolationSession (yes|no)$/.exec(step(3).result);
      expect(host, `step 3: got "${step(3).result}"`);
      const tier = host[1];
      expect(tier === backends.get('processcontainer')?.tier, `step 3: tier ${tier}, but the available backends say ${backends.get('processcontainer')?.tier}`);
      if (name === 'rust') {
        // A build without the IsolationSession backend reports isolation sessions unavailable.
        expect(host[4] === 'no', `step 3: IsolationSession ${host[4]} in a build without the isolation_session feature`);
      }
      const tierPattern = new RegExp(`^tier ${tier}, \\d+ warning\\(s\\)$`);
      if (host[2] === 'yes') expectResult(4, step(4), tierPattern);
      else checks.note(`${label}: step 4 on a host without deny paths`, step(4).result);
      expectResult(5, step(5), /^refused: filesystem\.readonlyPaths contains an invalid path "workspace": expected a fully qualified Windows filesystem path/);
      expectResult(6, step(6), tierPattern);
      expectError(7, step(7), 'policy_validation', /missing the required variable\(s\): SYSTEMROOT, LOCALAPPDATA/);
      return `host: ${step(3).result}; the request without SystemRoot passed probe (${step(6).result}) and was refused at launch: policy_validation`;
    });
  } else {
    checks.check(`${label}: part 2: probe is for Windows only`, () => {
      expectResult(3, step(3), /^not on this OS \(.+\)$/);
      for (const number of [4, 5, 6, 7]) expectResult(number, step(number), /^skipped, Windows only$/);
      return step(3).result;
    });
  }

  // Part 3: validate. Off Windows, and in a Rust build with the default features, the WSLc and
  // IsolationSession backends are not in the build.
  checks.check(`${label}: part 3: validate checks lifecycle requests without creating anything`, () => {
    const notBuilt = !windows || name === 'rust';
    const seen = [];
    if (backends.has('wslc')) {
      expectResult(8, step(8), /^passes, \d+ warning\(s\)$/);
      expectError(9, step(9), 'policy_validation', /deniedPaths entry '\.[\\/]workspace[\\/]secret' is nested under readwritePaths entry '\.[\\/]workspace'/);
      expectResult(11, step(11), /^passes, \d+ warning\(s\)$/);
      seen.push('WSLc: a nested deny is refused (policy_validation), an ID that was never provisioned passes');
    } else if (notBuilt) {
      for (const number of [8, 9, 11]) expectError(number, step(number), 'backend_unavailable', /^the WSLc backend is not available in this build/);
      seen.push('WSLc: backend_unavailable (not in this build)');
    } else {
      checks.note(`${label}: steps 8, 9 and 11 on a host without WSLc`, [8, 9, 11].map((number) => step(number).result).join(' | '));
    }
    if (backends.has('isolation_session')) {
      expectResult(10, step(10), /^passes, \d+ warning\(s\)$/);
      seen.push('IsolationSession passes');
    } else if (notBuilt) {
      expectError(10, step(10), 'backend_unavailable', /^the IsolationSession backend is not available in this build/);
      seen.push('IsolationSession: backend_unavailable (not in this build)');
    } else {
      checks.note(`${label}: step 10 on a host without IsolationSession`, step(10).result);
    }
    const sdk = sdkErrors[name];
    expectError(12, step(12), 'malformed_id', sdk.noPrefix);
    expectError(13, step(13), ...sdk.unknownPrefix);
    seen.push(`an ID with no prefix: malformed_id; an unknown prefix: ${sdk.unknownPrefix[0]}`);
    return seen.join('; ');
  });

  // Part 4: the errors that are left, and who acts on each.
  checks.check(`${label}: part 4: each error names who acts`, () => {
    expectError(14, step(14), 'malformed_request', sdkErrors[name].emptyCommand);
    if (windows) {
      expect(step(15).label === 'A relative path in the policy', `step 15: ${step(15).label}`);
      expectError(15, step(15), 'policy_validation', /^filesystem\.readonlyPaths contains an invalid path "workspace"/);
      expectError(16, step(16), 'unsupported_containment', /^Bubblewrap is only available on Linux$/);
      expectResult(17, step(17), /^ran, exit 0$/);
      expectError(18, step(18), 'backend_error', /^CreateProcessW failed with error code 2 \(0x00000002\)/);
    } else {
      expect(step(15).label === 'A path with ".." in the policy', `step 15: ${step(15).label}`);
      expectError(15, step(15), 'policy_validation', /contains a '\.\.' segment/);
      expectError(16, step(16), 'unsupported_containment', /^ProcessContainer \(PSEC\) is only available on Windows$/);
      expectError(17, step(17), 'backend_error', /bwrap: Can't find source path \.\/missing-folder/);
      expectResult(18, step(18), /^ran, exit 127; stderr: .*missing-program/);
    }
    const errors = [...steps.values()].filter((each) => errorOf(each) !== null).length;
    expectResult(19, step(19), new RegExp(`^0 of ${errors}$`));
    return `a missing folder: ${windows ? 'ran' : 'backend_error'}; a missing program: ${windows ? 'backend_error' : 'exit 127 from sh'}; `
      + `none of the ${errors} errors had operation, nativeCode or remediation`;
  });
}

if (outputs.size >= 2) {
  checks.check(`All programs print the same output in steps ${sameInEverySdk.join(', ')}`, () => {
    const [first, ...others] = [...outputs.entries()].map(([label, steps]) => [label, comparable(steps)]);
    const firstLines = first[1].split('\n');
    for (const [label, text] of others) {
      const lines = text.split('\n');
      const index = lines.findIndex((line, i) => line !== firstLines[i]);
      const at = index === -1 ? firstLines.length : index;
      expect(text === first[1], `${label} differs from ${first[0]}: "${lines[at] ?? ''}" and "${firstLines[at] ?? ''}"`);
    }
    return [...outputs.keys()].join(', ');
  });
}

// Part 5: the same checks from the command line.
const executorName = windows ? 'wxc-exec' : 'lxc-exec';
const executor = findExecutor(executorName);
if (!executor) {
  checks.skip(`${executorName}: the checks from the command line`,
    `${executorName} was not found. Set MXC_EXECUTOR to its full path, or add its folder to PATH`);
} else {
  const exec = (cwd, ...args) => run(executor, args, { cwd, timeoutMs: 120_000 });
  const inLab = (...args) => exec(here, ...args);
  // An executor exits with -1 for backend_unavailable and backend_error: 4294967295 on Windows
  // and 255 on Linux, as Node.js reads it.
  const minusOne = windows ? 4294967295 : 255;
  const envelope = (result, code, pattern) => {
    const error = mxcError(result.stderr) ?? mxcError(result.stdout);
    expect(error?.code === code, `expected ${code}, got ${error?.code ?? 'no error envelope'} (exit ${result.code})`);
    if (pattern) expect(pattern.test(error.message), `the message does not match ${pattern}: ${error.message}`);
  };
  const noEnvelope = (result) => expect(!mxcError(result.stderr) && !mxcError(result.stdout), 'an error envelope was printed');
  const passed = /Dry run completed\. Result: validation passed/;

  if (windows) {
    const config = (name) => path.join('configs', 'windows', name);
    checks.check('wxc-exec: --dry-run and --probe pass a request that can run', () => {
      expectRun(inLab('--dry-run', config('echo.json')), { code: 0, stdout: passed });
      const probe = inLab('--probe', config('echo.json'));
      expectRun(probe, { code: 0 });
      const json = JSON.parse(probe.stdout);
      expect(!json.error, `probe error: ${json.error}`);
      return `--dry-run: exit 0; --probe: exit 0, tier ${json.tier}`;
    });
    checks.check('wxc-exec: a relative path is refused by --dry-run, --probe and the launch', () => {
      const pattern = /invalid path "workspace": expected a fully qualified Windows filesystem path/;
      const dryRun = inLab('--dry-run', config('relative-path.json'));
      expectRun(dryRun, { code: 1 });
      envelope(dryRun, 'policy_validation', pattern);
      const probe = inLab('--probe', config('relative-path.json'));
      expectRun(probe, { code: 1 });
      expect(pattern.test(JSON.parse(probe.stdout).error ?? ''), `probe error: ${JSON.parse(probe.stdout).error}`);
      const launch = inLab(config('relative-path.json'));
      expectRun(launch, { code: 1 });
      envelope(launch, 'policy_validation', pattern);
      return 'exit 1 each time: policy_validation, and an "error" field from --probe';
    });
    checks.check('wxc-exec: an environment without SystemRoot passes --probe, but not --dry-run or the launch', () => {
      const pattern = /missing the required variable\(s\): SYSTEMROOT, LOCALAPPDATA/;
      const dryRun = inLab('--dry-run', config('env-without-systemroot.json'));
      expectRun(dryRun, { code: 1, stdout: /Result: validation failed/ });
      envelope(dryRun, 'policy_validation', pattern);
      const probe = inLab('--probe', config('env-without-systemroot.json'));
      expectRun(probe, { code: 0 });
      expect(!JSON.parse(probe.stdout).error, `probe error: ${JSON.parse(probe.stdout).error}`);
      const launch = inLab(config('env-without-systemroot.json'));
      expectRun(launch, { code: 1 });
      envelope(launch, 'policy_validation', pattern);
      return '--probe: exit 0; --dry-run and the launch: exit 1, policy_validation';
    });
    checks.check('wxc-exec: a missing program passes every check and fails at launch with exit -1', () => {
      expectRun(inLab('--dry-run', config('missing-program.json')), { code: 0, stdout: passed });
      expectRun(inLab('--probe', config('missing-program.json')), { code: 0 });
      const launch = inLab(config('missing-program.json'));
      expectRun(launch, { code: minusOne });
      envelope(launch, 'backend_error', /^CreateProcessW failed with error code 2 \(0x00000002\)/);
      return `--dry-run and --probe: exit 0; the launch: exit ${minusOne} (-1), backend_error`;
    });
    checks.check('wxc-exec: a workload that exits 1 gives the same exit code as policy_validation', () => {
      const launch = inLab(config('workload-exit-1.json'));
      expectRun(launch, { code: 1 });
      noEnvelope(launch);
      return 'exit 1 and no error envelope: only the envelope tells the two apart';
    });
    checks.check('wxc-exec: --dry-run refuses a backend from another OS', () => {
      const dryRun = inLab('--dry-run', path.join('configs', 'linux', 'echo.json'));
      expectRun(dryRun, { code: 1 });
      envelope(dryRun, 'unsupported_containment', /Bubblewrap backend not available on Windows/);
      return 'exit 1, unsupported_containment';
    });
    checks.check('wxc-exec: --operation provision --dry-run checks a lifecycle request', () => {
      const dryRun = inLab('--operation', 'provision', '--dry-run', config('wslc-nested-deny.provision.json'));
      expectRun(dryRun, { code: 1 });
      const error = mxcError(dryRun.stdout);
      expect(error?.code === 'policy_validation', `stdout: ${tail(dryRun.stdout, 2)}`);
      expect(/is nested under readwritePaths entry 'C:\\mxc-lab\\workspace'/.test(error.message), `message: ${error.message}`);
      return 'exit 1, {"error":{"code":"policy_validation",…}} on stdout';
    });
  } else {
    const config = (name) => path.join('configs', 'linux', name);
    checks.check('lxc-exec: --available-backends lists Bubblewrap', () => {
      const listed = inLab('--available-backends');
      expectRun(listed, { code: 0 });
      const names = JSON.parse(listed.stdout).map((entry) => entry.backend);
      expect(names.includes('bubblewrap'), `listed: ${names.join(', ')}`);
      return `exit 0: ${names.join(', ')}`;
    });
    checks.check('lxc-exec: --dry-run passes a request that can run', () => {
      expectRun(inLab('--dry-run', config('echo.json')), { code: 0, stdout: passed });
      return 'exit 0, "validation passed"';
    });
    checks.check('lxc-exec: a path with ".." is refused by --dry-run and the launch', () => {
      const pattern = /contains a '\.\.' segment/;
      const dryRun = inLab('--dry-run', config('dot-dot.json'));
      expectRun(dryRun, { code: 1, stdout: /Result: validation failed/ });
      envelope(dryRun, 'policy_validation', pattern);
      const launch = inLab(config('dot-dot.json'));
      expectRun(launch, { code: 1 });
      envelope(launch, 'policy_validation', pattern);
      return 'exit 1 each time: policy_validation';
    });
    checks.check('lxc-exec: a relative path is read from the current folder', () => {
      expectRun(inLab('--dry-run', config('relative-path.json')), { code: 0, stdout: passed });
      expectRun(inLab(config('relative-path.json')), { code: 0, stdout: /^hi$/m });
      const configs = path.join(here, 'configs');
      const dryRun = exec(configs, '--dry-run', path.join('linux', 'relative-path.json'));
      expectRun(dryRun, { code: 0, stdout: passed, output: /WARNING: filesystem path 'configs' \(in 'readonlyPaths'\) does not exist on the host/ });
      const launch = exec(configs, path.join('linux', 'relative-path.json'));
      expectRun(launch, { code: minusOne, stderr: /Can't find source path .*configs\/configs/ });
      envelope(launch, 'backend_error');
      return 'from the lab folder: it ran; from configs: --dry-run passed with a WARNING, and the launch failed with exit 255, backend_error';
    });
    checks.check('lxc-exec: a missing program passes --dry-run, and the shell exits 127', () => {
      expectRun(inLab('--dry-run', config('missing-program.json')), { code: 0, stdout: passed });
      const launch = inLab(config('missing-program.json'));
      expectRun(launch, { code: 127, stderr: /mxc-lab-missing-program: not found/ });
      noEnvelope(launch);
      return '--dry-run: exit 0; the launch: exit 127, no error envelope';
    });
    checks.check('lxc-exec: a workload that exits 255 gives the same exit code as backend_error', () => {
      const launch = inLab(config('workload-exit-255.json'));
      expectRun(launch, { code: 255 });
      noEnvelope(launch);
      return 'exit 255 and no error envelope: only the envelope tells the two apart';
    });
    checks.check('lxc-exec: --dry-run refuses a backend from another OS', () => {
      const dryRun = inLab('--dry-run', path.join('configs', 'windows', 'echo.json'));
      expectRun(dryRun, { code: 1 });
      envelope(dryRun, 'unsupported_containment', /the 'processcontainer' backend is not available on Linux/);
      return 'exit 1, unsupported_containment';
    });
  }
}

process.exit(checks.report());
