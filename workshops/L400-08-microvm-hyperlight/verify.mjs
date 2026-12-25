// Verifies lab L400-08 on Windows x64: the MicroVM backend (NVX) and the Hyperlight backend of MXC v1.3.0,
// which are both experimental.
//
// The default part, refuse, starts no VM: it checks the requests that MXC or the NVX agent refuses before a
// VM starts, and what --dry-run says of them. The other parts start MicroVMs, Hyperlight guests, or the lab's
// programs:
//   run         one-shot MicroVMs: what the workload sees (files\inputs\probe.sh), the process, the memory,
//               and the boot that --log-file records
//   network     no network, all egress, one rule, a proxy on this PC, and this PC's loopback
//   lifecycle   one MicroVM through provision, start, exec, stop, a second start, and deprovision
//   hyperlight  the Hyperlight backend with its python runtime (wxc-exec --setup-hyperlight=python)
//   sdk         the lab's programs in TypeScript, C# and Rust, which use the V1.Dev JSON API of the SDKs
// The parts run, network, lifecycle and hyperlight take about a minute together; the part sdk takes longer
// the first time, when it installs and builds the programs. During a step, wxc-exec runs as a detached
// process: if you press Ctrl+C, verify stops, and wxc-exec still finishes its step and removes its VM.
//
// Usage: node verify.mjs [--part refuse|run|network|lifecycle|hyperlight|sdk|all] [--lang node,dotnet,rust]
//                        [--rust-exe <path>] [--expect-not-run] [--keep] [--save <folder> | --replay <folder>]
//   --part            the parts to run, separated by commas, or all for the six.
//   --lang            in the part sdk, the languages to run (all three by default). A language whose tools
//                     are missing is skipped, with the reason.
//   --rust-exe        in the part sdk, run this prebuilt Rust program instead of building it with cargo. The
//                     aci-edge-sandboxes folder that its build made must be beside it.
//   --expect-not-run  check instead that no MicroVM starts here: the MicroVM parts must find that MXC cannot
//                     start one, and the programs must report the checks that need one as not run. CI uses it
//                     on GitHub's Windows runner.
//   --keep            keep C:\mxc-lab-nvx if verify created it.
//   --save            also write what every step printed to <folder>\record.json. Your user name, this
//                     computer's name and profile paths are replaced with <user>, <host> and C:\Users\<user>;
//                     GUIDs, such as the guest's boot ID, with <guid-1>, <guid-2> and so on; and the 32-digit
//                     IDs of sandboxes with <id-1>, <id-2> and so on (the same value gets the same number).
//   --replay          check the record that --save wrote instead of running the steps.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Checks, decodeOutput, expect, findExecutor, findOnPath, hostDescription, mxcError, run } from '../_shared/verify.mjs';
import {
  BUNDLE, HYPERLIGHT_HOME, LAB_DIR, NVX_STATE, cleanWorkspace, fileVersion, freePort, hypervisorPresent, knock,
  setupWorkspace, startProxy, stopListener, waitForReady,
} from './lab.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const windows = process.platform === 'win32';
const { values: options } = parseArgs({
  options: {
    part: { type: 'string', default: 'refuse' },
    lang: { type: 'string', default: 'node,dotnet,rust' },
    'rust-exe': { type: 'string' },
    'expect-not-run': { type: 'boolean', default: false },
    keep: { type: 'boolean', default: false },
    save: { type: 'string' },
    replay: { type: 'string' },
  },
});
const usage = 'Usage: node verify.mjs [--part refuse|run|network|lifecycle|hyperlight|sdk|all] [--lang node,dotnet,rust] [--rust-exe <path>] [--expect-not-run] [--keep] [--save <folder> | --replay <folder>]';
const PART_NAMES = ['refuse', 'run', 'network', 'lifecycle', 'hyperlight', 'sdk'];
const parts = options.part === 'all' ? PART_NAMES : options.part.split(',').map((name) => name.trim()).filter(Boolean);
if (options.save && options.replay) {
  console.error('Use --save or --replay, not both.');
  process.exit(1);
}
if (parts.length === 0 || parts.some((name) => !PART_NAMES.includes(name))) {
  console.error(usage);
  process.exit(1);
}

// What MXC v1.3.0 prints, and where: the places are in microsoft/mxc at v1.3.0, and NVX is
// src/mxc-sdk/src/backends/nvx. A message that starts with "NVX signed bundled agent: " comes from the NVX
// agent in the aci-edge-sandboxes bundle: MXC adds that prefix to the agent's own message
// (nvx/crate_runtime.rs L157).
const MESSAGES = {
  // core/mxc_engine/experimental.rs L28
  experimental: (backend) => `the '${backend}' backend is experimental; enable experimental features to use it`,
  // core/mxc_engine/request_probe.rs L38
  probeOnly: 'request-aware probe supports only ProcessContainer containment; got microvm',
  // core/mxc_common/script_runner.rs L119-L125
  dryRunPassed: 'Dry run completed. Result: validation passed',
  dryRunFailed: 'Dry run completed. Result: validation failed: ',
  // core/mxc_common/config_parser.rs L1218-L1220
  missingWarning: "WARNING: filesystem path 'C:\\mxc-lab-nvx\\does-not-exist' (in 'readonlyPaths') does not exist on the host; the backend may fail at mount time",
  // core/mxc_contract/dev/primitives.rs L223
  image: 'microvm.image must include a registry host and image repository, such as docker.io/library/python:3.12-alpine',
  // nvx/runner.rs L50 and L583
  workloadTimedOut: 'NVX workload timed out',
  execTimedOut: 'NVX relayed exec timed out; workload deadline elapsed',
  // nvx/policy.rs L152
  fixedAtProvision: 'MicroVM network policy is fixed at provision',
  // nvx/runner.rs L859, and L259 for start
  withheld: (operation) => `NVX ${operation} failed; native error detail withheld to protect potentially sensitive proxy configuration`,
  startWithheld: 'NVX start failed; native error detail withheld to protect potentially sensitive proxy configuration; startup diagnostics withheld',
  // nvx/crate_runtime.rs L36
  badId: 'MicroVM sandbox ID must contain 32 lowercase hexadecimal digits',
  // core/mxc_common/validator.rs L78
  noNetwork: 'network.egress.default is not supported by the selected backend',
  // backends/hyperlight/common/mod.rs L256, L486-L489, L664 and L434
  hyperlightCwd: 'hyperlight policy error: workingDirectory is not supported by the hyperlight backend -- guest has its own filesystem namespace',
  hyperlightOverlap: 'hyperlight policy error: deniedPaths entry "C:\\\\mxc-lab-nvx\\\\out\\\\private" overlaps allow list path "C:\\\\mxc-lab-nvx\\\\out"; Hyperlight cannot safely expose overlapping allowed and denied host paths',
  hyperlightRestore: 'hyperlight runtime error: restore hyperlight snapshot: cannot open the host directory ',
  hyperlightMissing: /^hyperlight is not available on this host: no hyperlight image found for the python runtime\. .*run `wxc-exec --setup-hyperlight=python`/,
  // core/mxc_engine/dispatch.rs L95
  sdkHyperlight: "the mxc engine does not yet support streaming for the 'hyperlight' backend",
};
const AGENT = 'NVX signed bundled agent: ';
// The requests that MXC or the NVX agent refuses before a VM starts: config, what it asks for, the message.
const REFUSED = [
  // MXC's own checks of an NVX request: nvx/policy.rs L221, L232, L261, L207 and L187
  ['refuse-cwd', 'a Windows path as process.cwd', 'NVX process.cwd must be an absolute POSIX guest path'],
  ['refuse-env', 'process.env without inheritDefaultEnv', 'NVX process.env requires inheritDefaultEnv=true'],
  ['refuse-proxy-env', 'a proxy variable in process.env', 'NVX rejects proxy environment variables; use runtimeConfig.networkProxy'],
  ['refuse-timeout', 'a timeout of more than one hour', 'NVX process.timeout must not exceed 3600000 ms (one hour)'],
  ['refuse-ui', 'a ui section', 'NVX does not support UI policy'],
  // The NVX agent's checks
  ['refuse-relative', 'a relative host path', `${AGENT}malformed_request: filesystem.readonlyPaths must be an absolute host path: inputs`],
  ['refuse-missing', 'a host folder that does not exist', `${AGENT}policy_validation: filesystem.readonlyPaths entry C:\\mxc-lab-nvx\\does-not-exist is not accessible`],
  ['refuse-ro-in-rw', 'a read-only folder inside a read-write one', `${AGENT}policy_validation: filesystem.readonlyPaths entry C:\\mxc-lab-nvx\\out\\private lies inside the filesystem.readwritePaths entry C:\\mxc-lab-nvx\\out, where the host cannot keep it read-only; instead, map that directory read-only and the paths in it that the guest writes read-write`],
  ['refuse-icmp', 'a rule for ICMP only', `${AGENT}policy_validation: OpenVMM cannot select ICMP by itself`],
  ['refuse-proxy-53', 'a proxy on port 53', `${AGENT}policy_validation: a network proxy needs a port other than 53, where OpenVMM answers DNS at the guest's gateway`],
  ['refuse-proxy-alone', 'a proxy without a network section', `${AGENT}policy_validation: a network proxy needs a network section whose egress default is deny`],
];
// What --dry-run says of some of them: config, whether it passes, what it says.
const DRY = [
  ['run', true, 'checks run.json'],
  ['refuse-cwd', false, "checks MXC's own rules"],
  ['refuse-icmp', false, "asks the NVX agent about the network"],
  ['refuse-missing', true, 'only warns about a host folder that does not exist'],
  ['refuse-ro-in-rw', true, 'does not see a read-only folder inside a read-write one'],
];
const NOTE_TEXT = 'written by the first exec';
const PRIVATE_TEXT = 'private to the host';

const config = (name) => path.join(here, 'configs', name);
const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;
const lines = (text) => (text ?? '').split(/\r?\n/).map((line) => line.replace(/\s+$/, '')).filter((line) => line !== '');
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const exactly = (text) => new RegExp(`^${escape(text)}$`);
// Node.js reports an exit code of -1 on Windows as 4294967295.
const signed = (code) => (typeof code === 'number' && code > 0x7fffffff ? code - 0x100000000 : code);
const shorten = (text, length = 150) => (text.length > length ? `${text.slice(0, length - 1)}…` : text);

/**
 * Replaces this PC's user name, computer name and profile paths in what the steps printed, and numbers the
 * GUIDs (the guest's boot ID is one) and the 32-digit IDs of sandboxes, so that the record still shows which
 * values are the same. Names are replaced as whole words, so that a short name cannot change an error code
 * such as already_started, and a generic account name such as User stays, because the probe prints "user: 0".
 */
function makeRedactor() {
  const word = (name) => new RegExp(`(?<![A-Za-z0-9_])${escape(name)}(?![A-Za-z0-9_])`, 'gi');
  const generic = new Set(['user', 'admin', 'administrator', 'guest', 'owner', 'root', 'test']);
  const user = os.userInfo().username;
  const host = process.env.COMPUTERNAME ?? os.hostname();
  const userWord = (user.length >= 3 || /[^\x00-\x7f]/.test(user)) && !generic.has(user.toLowerCase()) ? word(user) : null;
  const hostWord = host.length >= 3 ? word(host) : null;
  const numbered = (label) => {
    const seen = new Map();
    return (value) => {
      const key = value.toLowerCase();
      if (!seen.has(key)) seen.set(key, `<${label}-${seen.size + 1}>`);
      return seen.get(key);
    };
  };
  const guid = numbered('guid');
  const id = numbered('id');
  return (text) => {
    // GUIDs and IDs first, so that a user or computer name made of hexadecimal letters cannot split one.
    let out = text.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, guid);
    out = out.replace(/\b[0-9a-f]{32}\b/gi, id);
    if (userWord) out = out.replace(userWord, '<user>');
    if (hostWord) out = out.replace(hostWord, '<host>');
    // C:\Users\<name>, also with escaped backslashes, and 8.3 names; not Public.
    return out.replace(/([A-Za-z]:)(\\+)Users\2(?!Public(?:\\|"|'|\s|$))[^\\\s"']+/gi, '$1$2Users$2<user>');
  };
}
const redact = makeRedactor();

let wxc;
let scratch;
let logCount = 0;

// How long to keep reading the output of a wxc-exec that has exited while its output is still open.
const OUTPUT_GRACE_MS = 2_000;

/**
 * Runs wxc-exec with its standard input empty, and waits for it to exit: verify never ends a wxc-exec that
 * may own a VM, and MXC's own time limits end a step that hangs. With `timed`, it also notes when each line
 * of output arrived, in milliseconds from the start.
 */
function runWxc(args, { cwd, timed = false } = {}) {
  return new Promise((resolve) => {
    const start = process.hrtime.bigint();
    const elapsed = () => Number((process.hrtime.bigint() - start) / 1_000_000n);
    const stdout = [];
    const stderr = [];
    const arrivals = [];
    const pending = { out: '', err: '' };
    const arrive = (stream, data) => {
      if (!timed) return;
      pending[stream] += data.toString('utf8');
      let end;
      while ((end = pending[stream].indexOf('\n')) >= 0) {
        const text = pending[stream].slice(0, end).trim();
        if (text) arrivals.push({ stream, text: redact(text), ms: elapsed() });
        pending[stream] = pending[stream].slice(end + 1);
      }
    };
    let done = false;
    let exitedMs = null;
    let heldOpen = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      for (const stream of ['out', 'err']) if (pending[stream].trim()) arrivals.push({ stream, text: redact(pending[stream].trim()), ms: elapsed() });
      const raw = decodeOutput(Buffer.concat(stdout));
      const entry = {
        code: result.code,
        stdout: redact(raw),
        stderr: redact(decodeOutput(Buffer.concat(stderr))),
        ...(result.error ? { error: result.error } : {}),
        ms: exitedMs ?? elapsed(),
        ...(timed ? { arrivals } : {}),
        ...(heldOpen ? { outputHeldOpen: true } : {}),
      };
      // The output as printed, which the lifecycle part needs for the sandbox ID. The record leaves it out.
      Object.defineProperty(entry, 'rawStdout', { value: raw, enumerable: false });
      resolve(entry);
    };
    const child = spawn(wxc, args, { cwd, detached: true, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (data) => {
      stdout.push(data);
      arrive('out', data);
    });
    child.stderr.on('data', (data) => {
      stderr.push(data);
      arrive('err', data);
    });
    child.on('error', (error) => finish({ code: null, error: redact(error.message) }));
    child.on('exit', (code) => {
      exitedMs = elapsed();
      setTimeout(() => {
        if (done) return;
        heldOpen = true;
        child.stdout.destroy();
        child.stderr.destroy();
        finish({ code: signed(code) });
      }, OUTPUT_GRACE_MS);
    });
    child.on('close', (code) => finish({ code: signed(code) }));
  });
}

/**
 * Reads what --log-file wrote: the "NVX sandbox started: {…}" line of each VM that started
 * (nvx/runner.rs L245), with its boot mode, why it booted cold, and the template it was cloned from.
 */
function readLog(file) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return { written: false, started: [] };
  }
  // wxc-exec puts "[<seconds since 1970>] " before every line of every piece that it writes, so also in the
  // middle of a line when the piece before it did not end the line (core/mxc_common/logger.rs L355-L368).
  const clean = text.replace(/\[\d+\] ?/g, '');
  const started = [];
  for (const line of clean.split(/\r?\n/)) {
    const at = line.indexOf('NVX sandbox started: ');
    if (at === -1) continue;
    try {
      const facts = JSON.parse(line.slice(at + 'NVX sandbox started: '.length));
      started.push({
        bootMode: facts.bootMode,
        ...(facts.coldReason ? { coldReason: facts.coldReason } : {}),
        ...(facts.template?.class ? { template: facts.template.class } : {}),
        bootMilliseconds: facts.bootMilliseconds,
      });
    } catch {
      started.push({ unparsed: true });
    }
  }
  return { written: true, started };
}

/** Runs one step and adds what it printed to the part. */
async function step(part, label, args, { cwd, timed = false, log = false, shown } = {}) {
  process.stdout.write(`  ${label} … `);
  // wxc-exec appends to a log file, so every step of the run gets its own.
  const logFile = log ? path.join(scratch, `${++logCount}.log`) : null;
  const result = await runWxc(logFile ? ['--log-file', logFile, ...args] : args, { cwd, timed });
  const entry = {
    label,
    args: shown ?? args.map((arg) => (arg.startsWith(here) ? path.relative(here, arg) : redact(arg))),
    ...(cwd ? { cwd: cwd === here ? '(the lab folder)' : redact(cwd) } : {}),
    ...result,
    ...(logFile ? { log: readLog(logFile) } : {}),
  };
  Object.defineProperty(entry, 'rawStdout', { value: result.rawStdout, enumerable: false });
  part.steps.push(entry);
  console.log(`exit ${entry.code} (${seconds(entry.ms)})`);
  return entry;
}

const find = (part, label) => {
  const entry = part.steps.find((candidate) => candidate.label === label);
  expect(entry, `the step "${label}" did not run`);
  return entry;
};
const errorOf = (entry) => mxcError(entry.stdout) ?? mxcError(entry.stderr);
function resultOf(entry) {
  for (const line of lines(entry?.stdout)) {
    if (!line.startsWith('{"result"')) continue;
    try {
      return JSON.parse(line).result;
    } catch {
      // Not the envelope.
    }
  }
  return null;
}
const matches = (pattern, text) => (typeof pattern === 'string' ? text === pattern : pattern.test(text));

/** Checks that a step failed with the expected exit code and error. */
function expectError(entry, { exit, code, message }) {
  const error = errorOf(entry);
  const seen = `exit ${entry.code}${error ? `, ${error.code}: ${error.message}` : ''}`;
  expect(entry.code === exit, `expected exit ${exit}, got ${shorten(seen)}`);
  expect(error, `no {"error":…} line (exit ${entry.code})`);
  expect(error.code === code, `expected ${code}, got ${shorten(seen)}`);
  if (message) expect(matches(message, error.message ?? ''), `unexpected message: ${shorten(error.message ?? '', 300)}`);
  return `exit ${entry.code}, ${error.code}: ${shorten(error.message, 110)}`;
}

/** Checks that a lifecycle phase answered {"result":{}}. */
function expectEmptyResult(entry) {
  const result = resultOf(entry);
  expect(entry.code === 0 && result && Object.keys(result).length === 0, `exit ${entry.code}: ${shorten(`${entry.stdout} ${entry.stderr}`.trim())}`);
  return `exit 0, {"result":{}} after ${seconds(entry.ms)}`;
}

/** The facts that a workload printed as "label: value" lines. */
function factsOf(text) {
  const facts = new Map();
  for (const line of lines(text)) {
    const at = line.indexOf(': ');
    if (at > 0) facts.set(line.slice(0, at), line.slice(at + 2));
    else if (line.endsWith(':')) facts.set(line.slice(0, -1), '');
  }
  return facts;
}
function factIn(facts, label) {
  expect(facts.has(label), `the workload printed no "${label}:" line`);
  return facts.get(label);
}

/** When a line arrived, from the arrivals that a timed step noted. */
function arrival(entry, text) {
  const found = (entry.arrivals ?? []).find((candidate) => candidate.text === text);
  expect(found, `no line "${text}" arrived`);
  return found.ms;
}

/** A file that the guests read or write in C:\mxc-lab-nvx, as the host sees it, or null. */
function readLabFile(...parts) {
  try {
    return readFileSync(path.join(LAB_DIR, ...parts), 'utf8').trim();
  } catch {
    return null;
  }
}

/** Whether a MicroVM step failed because MXC cannot start a MicroVM on this host, and why. */
function unavailableIn(entry) {
  const error = errorOf(entry);
  if (entry.code === 0 || !error || error.code !== 'backend_unavailable') return null;
  return `${entry.label}: exit ${entry.code}, ${error.code}: ${shorten(error.message, 300)}`;
}

/** Writes a copy of a request file with another port, for a port that is free on this PC. */
function withPort(name, from, to) {
  const file = path.join(scratch, name);
  writeFileSync(file, readFileSync(config(name), 'utf8').replaceAll(String(from), String(to)));
  return file;
}

async function collectRefuse() {
  const part = { steps: [] };
  await step(part, 'without --experimental', [config('run.json')], { log: true });
  // --probe answers before wxc-exec opens its log file.
  await step(part, 'probe a request', ['--probe', '--experimental', config('run.json')]);
  await step(part, 'refuse-image.invalid', ['--experimental', config('refuse-image.invalid.json')], { log: true });
  for (const [name] of REFUSED) await step(part, name, ['--experimental', config(`${name}.json`)], { log: true });
  for (const [name] of DRY) await step(part, `dry run of ${name}`, ['--experimental', '--dry-run', config(`${name}.json`)]);
  return part;
}

async function collectRun() {
  const part = { steps: [] };
  setupWorkspace();
  const first = await step(part, 'run.json', ['--experimental', config('run.json')], { log: true });
  part.hostFiles = { result: readLabFile('out', 'result.txt'), newFile: readLabFile('inputs', 'new.txt'), private: readLabFile('out', 'private', 'p.txt') };
  const unavailable = unavailableIn(first);
  if (unavailable) return { ...part, unavailable };
  await step(part, 'exit.json', ['--experimental', config('exit.json')]);
  await step(part, 'order.json', ['--experimental', config('order.json')], { timed: true });
  await step(part, 'env.json', ['--experimental', config('env.json')]);
  await step(part, 'pid1.json', ['--experimental', config('pid1.json')]);
  await step(part, 'timeout.json', ['--experimental', config('timeout.json')]);
  await step(part, 'memory.json', ['--experimental', config('memory.json')], { log: true });
  return part;
}

async function collectNetwork() {
  const part = { steps: [] };
  setupWorkspace();
  const first = await step(part, 'net-none.json', ['--experimental', config('net-none.json')], { log: true });
  const unavailable = unavailableIn(first);
  if (unavailable) return { ...part, unavailable };
  await step(part, 'net-allow.json', ['--experimental', config('net-allow.json')], { log: true });
  await step(part, 'net-rule.json', ['--experimental', config('net-rule.json')], { log: true });

  // The proxy runs in this process, on a port that is free now.
  const proxyPort = await freePort();
  part.proxyLog = [];
  const proxy = await startProxy(proxyPort, (line) => part.proxyLog.push(line.replaceAll(String(proxyPort), '<port>')));
  try {
    const file = withPort('net-proxy.json', 47080, proxyPort);
    await step(part, 'net-proxy.json', ['--experimental', file], { shown: ['--experimental', 'configs\\net-proxy.json (with a free port: <port>)'] });
  } finally {
    await new Promise((resolve) => proxy.close(resolve));
  }
  part.proxyPort = '<port>';
  const proxyEntry = part.steps.at(-1);
  proxyEntry.stdout = proxyEntry.stdout.replaceAll(`:${proxyPort}`, ':<port>');

  for (const posture of ['allow', 'deny']) {
    setupWorkspace();
    const port = await freePort();
    const file = withPort(`loopback-${posture}.json`, 47443, port);
    const label = `loopback-${posture}.json`;
    process.stdout.write(`  ${label} … `);
    const pending = runWxc(['--experimental', file]);
    let finished = false;
    pending.then(() => { finished = true; });
    const ready = await waitForReady(90_000, () => !finished);
    const knocks = [];
    if (ready) for (let attempt = 0; attempt < 3; attempt += 1) knocks.push(await knock(port));
    stopListener();
    const result = await pending;
    console.log(`exit ${result.code} (${seconds(result.ms)})`);
    part.steps.push({
      label,
      args: ['--experimental', `configs\\${label} (with a free port: <port>)`],
      ...result,
      stdout: result.stdout.replaceAll(String(port), '<port>'),
      ready,
      knocks,
    });
  }
  return part;
}

async function collectLifecycle() {
  const part = { steps: [] };
  setupWorkspace();
  const life = (label, phase, id, name, opts = {}) => step(part, label, ['--experimental', '--operation', phase, ...(id ? ['--container-id', id] : []), config(name)], opts);
  const provisioned = await life('provision', 'provision', null, 'session.provision.json');
  const id = resultOf({ stdout: provisioned.rawStdout })?.sandboxId;
  if (!id) return part;
  const folder = /^microvm:[0-9a-f]{32}$/.test(id) ? path.join(NVX_STATE, id.slice('microvm:'.length)) : null;
  part.stateFolder = { afterProvision: folder ? existsSync(folder) : null };
  try {
    await life('exec before start', 'exec', id, 'read.exec.json');
    const started = await life('start', 'start', id, 'session.start.json');
    const unavailable = unavailableIn(started);
    if (unavailable) part.unavailable = unavailable;
    if (started.code === 0) {
      await life('start again', 'start', id, 'session.start.json');
      await life('exec note', 'exec', id, 'note.exec.json');
      await life('exec read', 'exec', id, 'read.exec.json');
      await life('exec stream', 'exec', id, 'stream.exec.json', { timed: true });
      await life('exec past its timeout', 'exec', id, 'timeout.exec.json');
      await life('exec read after the timeout', 'exec', id, 'read.exec.json');
      await life('exec with a network section', 'exec', id, 'network.exec.json');
      await life('stop', 'stop', id, 'session.stop.json');
      await life('exec after stop', 'exec', id, 'read.exec.json');
      await life('stop again', 'stop', id, 'session.stop.json');
      await life('start after stop', 'start', id, 'session.start.json');
      await life('exec read after the second start', 'exec', id, 'read.exec.json');
      await life('stop the second time', 'stop', id, 'session.stop.json');
    }
  } finally {
    await life('deprovision', 'deprovision', id, 'session.deprovision.json');
    part.stateFolder.afterDeprovision = folder ? existsSync(folder) : null;
  }
  await life('exec after deprovision', 'exec', id, 'read.exec.json');
  await life('exec with a malformed ID', 'exec', 'microvm:not-an-id', 'read.exec.json');
  return part;
}

async function collectHyperlight() {
  const part = { steps: [] };
  setupWorkspace();
  await step(part, 'without --experimental', [config('hyperlight.json')]);
  await step(part, 'hyperlight.json', ['--experimental', config('hyperlight.json')], { timed: true });
  part.hostFiles = { written: readLabFile('out', 'hyperlight.txt'), newFile: readLabFile('inputs', 'new.txt') };
  for (const name of ['hl-env', 'hl-network', 'hl-cwd', 'hl-denied-inside', 'hl-file']) await step(part, `${name}.json`, ['--experimental', config(`${name}.json`)]);
  return part;
}

/** For a part that needs MicroVMs: checks whether one started, and returns true when the part ends here. */
function vmGate(part, checks, name, record) {
  if (record.options.expectNotRun) {
    checks.check(`${name}: no MicroVM starts on this host, as expected`, () => {
      expect(part.unavailable, 'a MicroVM started here: run this part here, and update the lab and its workflow');
      return part.unavailable;
    });
    return true;
  }
  if (part.unavailable) {
    checks.check(`${name}: a MicroVM starts on this host`, () => { throw new Error(part.unavailable); });
    return true;
  }
  return false;
}

function evaluateRefuse(part, checks) {
  checks.check('Refused without --experimental: MicroVM is experimental', () =>
    expectError(find(part, 'without --experimental'), { exit: -1, code: 'backend_unavailable', message: MESSAGES.experimental('microvm') }));
  checks.check('--probe with a request: only ProcessContainer requests can be probed', () =>
    expectError(find(part, 'probe a request'), { exit: 1, code: 'unsupported_containment', message: MESSAGES.probeOnly }));
  checks.check('Refused when MXC reads it: an image without a registry host (refuse-image.invalid.json)', () =>
    expectError(find(part, 'refuse-image.invalid'), { exit: 1, code: 'malformed_request', message: new RegExp(escape(MESSAGES.image)) }));
  for (const [name, what, message] of REFUSED) {
    checks.check(`Refused: ${what} (${name}.json)`, () => expectError(find(part, name), { exit: 1, code: 'policy_validation', message }));
  }
  checks.check('No refused request started a VM: their --log-file has no "NVX sandbox started" line', () => {
    const logged = part.steps.filter((entry) => entry.log);
    expect(logged.length === REFUSED.length + 2, `${logged.length} steps wrote a log`);
    const unwritten = logged.find((entry) => !entry.log.written);
    expect(!unwritten, `${unwritten?.label}: no log file`);
    const started = logged.find((entry) => entry.log.started.length > 0);
    expect(!started, `${started?.label}: a VM started`);
    return `${logged.length} logs, no VM`;
  });
  for (const [name, passes, what] of DRY) {
    checks.check(`--dry-run ${what}: ${name}.json ${passes ? 'passes' : 'fails'}`, () => {
      const entry = find(part, `dry run of ${name}`);
      const last = lines(entry.stdout).at(-1) ?? '';
      if (passes) {
        expect(entry.code === 0 && last === MESSAGES.dryRunPassed, `exit ${entry.code}: ${shorten(last)}`);
        if (name === 'refuse-missing') {
          expect(lines(entry.stdout).includes(MESSAGES.missingWarning), 'no WARNING about the missing folder');
          return 'exit 0, "validation passed", after a WARNING that the folder does not exist';
        }
        return 'exit 0, "validation passed"';
      }
      const message = REFUSED.find(([refused]) => refused === name)[2];
      expect(entry.code === 1 && last === `${MESSAGES.dryRunFailed}${message}`, `exit ${entry.code}: ${shorten(last, 300)}`);
      return `exit 1, "validation failed: ${shorten(message, 90)}"`;
    });
  }
}

function evaluateRun(part, checks, record) {
  if (vmGate(part, checks, 'run', record)) return;
  const probe = find(part, 'run.json');
  const ran = checks.check('run.json: the probe runs in a MicroVM, and exits 0', () => {
    const error = errorOf(probe);
    expect(probe.code === 0, `exit ${probe.code}${error ? `, ${error.code}: ${shorten(error.message, 300)}` : ''}`);
    return `exit 0 after ${seconds(probe.ms)}`;
  });
  if (ran) {
    const facts = factsOf(probe.stdout);
    const fact = (label, want, shown = (value) => value) => checks.check(`run.json: ${label}`, () => {
      const [key, test] = want;
      const value = factIn(facts, key);
      expect(typeof test === 'string' ? value === test : test.test(value), `${key}: ${value}`);
      return shown(value);
    });
    fact('a Linux kernel', ['kernel', 'Linux'], (value) => `kernel: ${value}`);
    fact('the workload runs as root (user 0), as process 1', ['user', '0'], () => {
      const pid = factIn(facts, 'pid');
      expect(pid === '1', `pid: ${pid}`);
      return 'user: 0, pid: 1';
    });
    fact('the working directory is /, and only four variables are set', ['cwd', '/'], () => {
      const variables = factIn(facts, 'environment');
      expect(variables === 'PATH PWD SHLVL _', `environment: ${variables}`);
      return `cwd: /, environment: ${variables}`;
    });
    fact('one CPU, and less than 256 MiB of memory by default', ['cpus', '1'], () => {
      const memory = factIn(facts, 'memory');
      const kb = Number(/^(\d+) kB$/.exec(memory)?.[1]);
      expect(kb > 0 && kb < 256 * 1024, `memory: ${memory}`);
      return `cpus: 1, memory: ${memory}`;
    });
    fact('no network: only the loopback interface', ['network interfaces', 'lo']);
    fact('C:\\mxc-lab-nvx holds only the mapped folders, under /mnt/c', ['mapped from C:\\mxc-lab-nvx', 'inputs out']);
    fact('reads the read-only folder', ['read inputs/hello.txt', 'hello from the host']);
    checks.check('run.json: cannot write to the read-only folder, and the host has no new file', () => {
      const value = factIn(facts, 'write inputs/new.txt');
      expect(/Read-only file system$/.test(value), `write inputs/new.txt: ${value}`);
      expect(part.hostFiles?.newFile === null, `inputs\\new.txt on the host: ${JSON.stringify(part.hostFiles?.newFile)}`);
      return `"${value.replace(/^.*: /, '')}"`;
    });
    checks.check('run.json: writes to the read-write folder, and the host sees the file', () => {
      const value = factIn(facts, 'write out/result.txt');
      expect(value === 'written', `write out/result.txt: ${value}`);
      expect(part.hostFiles?.result === 'written by the guest', `out\\result.txt on the host: ${JSON.stringify(part.hostFiles?.result ?? null)}`);
      return 'out\\result.txt on the host: "written by the guest"';
    });
    checks.check('run.json: the denied folder is missing from the listing, and cannot be read', () => {
      const listing = factIn(facts, 'list out');
      expect(listing === 'result.txt', `list out: ${listing}`);
      const read = factIn(facts, 'read out/private/p.txt');
      expect(/Permission denied$/.test(read), `read out/private/p.txt: ${read}`);
      expect(part.hostFiles?.private === PRIVATE_TEXT, `out\\private\\p.txt on the host: ${JSON.stringify(part.hostFiles?.private ?? null)}`);
      return `list out: ${listing}; reading p.txt: "Permission denied"`;
    });
    fact('a host folder that is not mapped is not there', ['read secret/token.txt', /No such file or directory$/], () => '"No such file or directory"');
    const boot = probe.log?.started?.[0];
    if (boot) checks.note('run.json: the boot that --log-file records', describeBoot(boot));
  }
  if (!ran) return;
  checks.check('exit.json: wxc-exec exits with the exit code of the command', () => {
    const entry = find(part, 'exit.json');
    expect(entry.code === 42 && lines(entry.stdout)[0] === 'the command ends with exit 42', `exit ${entry.code}: ${shorten(entry.stdout.trim())}`);
    return 'exit 42';
  });
  checks.check('order.json: wxc-exec prints the output when the command ends, not while it runs', () => {
    const entry = find(part, 'order.json');
    expect(entry.code === 0, `exit ${entry.code}`);
    expect(lines(entry.stdout).join('|') === 'out 1|out 2' && lines(entry.stderr).join('|') === 'err 1', `stdout ${JSON.stringify(lines(entry.stdout))}, stderr ${JSON.stringify(lines(entry.stderr))}`);
    const gap = arrival(entry, 'out 2') - arrival(entry, 'out 1');
    expect(gap < 1_000, `out 2 arrived ${seconds(gap)} after out 1, although the command sleeps 2 s between them`);
    return `out 1 and out 2 arrived ${gap} ms apart, although the command sleeps 2 s between them`;
  });
  checks.check('env.json: cwd, env and inheritDefaultEnv reach the workload', () => {
    const entry = find(part, 'env.json');
    const [cwd, lab, variables] = lines(entry.stdout);
    expect(entry.code === 0 && cwd === '/tmp' && lab === 'LAB=set by the request' && variables === 'variables: LAB PATH PWD SHLVL _',
      `exit ${entry.code}: ${JSON.stringify(lines(entry.stdout))}`);
    return `${cwd}; ${lab}; ${variables}`;
  });
  checks.check('pid1.json: the command is process 1, and kill -9 $$ does not end it', () => {
    const entry = find(part, 'pid1.json');
    expect(entry.code === 0 && lines(entry.stdout).join('|') === 'pid 1|still running after kill -9', `exit ${entry.code}: ${JSON.stringify(lines(entry.stdout))}`);
    return 'pid 1; still running after kill -9; exit 0';
  });
  checks.check('timeout.json: past process.timeout, MXC ends the VM and fails', () => {
    const entry = find(part, 'timeout.json');
    const seen = expectError(entry, { exit: -1, code: 'backend_error', message: MESSAGES.workloadTimedOut });
    expect(entry.ms >= 5_000 && entry.ms < 60_000, `it took ${seconds(entry.ms)}`);
    expect(!lines(entry.stdout).includes('not reached'), 'the command went on past the timeout');
    return `${seen} (after ${seconds(entry.ms)}; the timeout is 5 s)`;
  });
  checks.check('memory.json: microvm.provision.memoryMib gives the guest 512 MiB, and a VM that boots cold', () => {
    const entry = find(part, 'memory.json');
    const [memory, cpus] = lines(entry.stdout);
    const kb = Number(/^(\d+) kB$/.exec(memory ?? '')?.[1]);
    expect(entry.code === 0 && kb > 256 * 1024 && kb < 512 * 1024 && cpus === '1', `exit ${entry.code}: ${JSON.stringify(lines(entry.stdout))}`);
    const boot = entry.log?.started?.[0];
    expect(boot?.bootMode === 'cold' && boot.coldReason === 'memory-above-capacity', `--log-file: ${boot ? describeBoot(boot) : 'no "NVX sandbox started" line'}`);
    return `MemTotal ${memory}, ${cpus} CPU; ${describeBoot(boot)}`;
  });
}

function describeBoot(boot) {
  if (boot.unparsed) return 'a line that verify could not read';
  const from = boot.template ? `, cloned from the ${boot.template} template` : '';
  const why = boot.coldReason ? ` (${boot.coldReason})` : '';
  return `bootMode ${boot.bootMode}${why}${from}`;
}

function evaluateNetwork(part, checks, record) {
  if (vmGate(part, checks, 'network', record)) return;
  const posture = (name, want, template) => checks.check(`${name}: ${want.title}`, () => {
    const entry = find(part, name);
    expect(entry.code === 0, `exit ${entry.code}${errorOf(entry) ? `, ${errorOf(entry).code}: ${shorten(errorOf(entry).message, 300)}` : ''}`);
    const facts = factsOf(entry.stdout);
    for (const [label, test] of Object.entries(want.facts)) {
      const value = factIn(facts, label);
      expect(typeof test === 'string' ? value === test : test.test(value), `${label}: ${value || '(nothing)'}`);
    }
    const boot = entry.log?.started?.[0];
    if (template) expect(boot?.template === template, `--log-file: ${boot ? describeBoot(boot) : 'no "NVX sandbox started" line'}, not the ${template} template`);
    return want.shown(facts, boot);
  });
  const tcp = (facts) => ['1.1.1.1/80', '1.1.1.1/443', '1.0.0.1/443'].map((target) => `${target} ${facts.get(`tcp ${target}`)}`).join(', ');
  posture('net-none.json', {
    title: 'without a network section, the guest has only lo, and every connection fails at once',
    facts: {
      interfaces: 'lo',
      'name server': '',
      'look up example.com': 'not found',
      'tcp 1.1.1.1/80': /^failed at once \(exit \d+\)$/,
      'tcp 1.1.1.1/443': /^failed at once \(exit \d+\)$/,
      'tcp 1.0.0.1/443': /^failed at once \(exit \d+\)$/,
    },
    shown: (facts, boot) => `interfaces: lo; no name server; ${tcp(facts)}; ${describeBoot(boot)}`,
  }, 'noNic');
  posture('net-allow.json', {
    title: 'egress allow: eth0, a name server at the gateway, and every connection',
    facts: {
      interfaces: 'eth0 lo',
      'name server': '10.0.0.1',
      'look up example.com': 'found',
      'tcp 1.1.1.1/80': 'connected',
      'tcp 1.1.1.1/443': 'connected',
      'tcp 1.0.0.1/443': 'connected',
    },
    shown: (facts, boot) => `interfaces: eth0 lo; name server 10.0.0.1; ${tcp(facts)}; ${describeBoot(boot)}`,
  }, 'nic');
  posture('net-rule.json', {
    title: 'one rule (TCP 443 to 1.1.1.1): only that connection, and no name server',
    facts: {
      interfaces: 'eth0 lo',
      'name server': '',
      'look up example.com': 'not found',
      'tcp 1.1.1.1/80': 'no answer in 3 s',
      'tcp 1.1.1.1/443': 'connected',
      'tcp 1.0.0.1/443': 'no answer in 3 s',
    },
    shown: (facts) => `no name server; ${tcp(facts)}`,
  });
  checks.check('net-proxy.json: the guest\'s proxy variables point to the host, and the proxy on this PC answers', () => {
    const entry = find(part, 'net-proxy.json');
    expect(entry.code === 0, `exit ${entry.code}${errorOf(entry) ? `, ${errorOf(entry).code}: ${shorten(errorOf(entry).message, 300)}` : ''}`);
    const out = lines(entry.stdout);
    const variables = out.find((line) => line.startsWith('proxy variables:')) ?? '';
    const assigned = variables.replace(/^proxy variables: ?/, '').split(' ').filter(Boolean);
    for (const name of ['HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy']) {
      expect(assigned.includes(`${name}=http://10.0.0.1:<port>`), `${name} is not http://10.0.0.1:<port>: ${variables}`);
    }
    expect(out.includes('answered by the proxy on the host, which forwards nothing: http://example.com/asked-by-the-guest'), `curl printed ${JSON.stringify(out)}`);
    expect(out.includes('curl through the proxy: exit 0'), `curl: ${out.find((line) => line.startsWith('curl through')) ?? '(no line)'}`);
    expect(out.includes('tcp 1.1.1.1/80: blocked'), 'a direct connection was not blocked');
    expect(part.proxyLog?.length === 1 && part.proxyLog[0] === 'GET http://example.com/asked-by-the-guest (Host: example.com)', `the proxy saw ${JSON.stringify(part.proxyLog)}`);
    return 'HTTP_PROXY and HTTPS_PROXY are http://10.0.0.1:<port>; the proxy saw one GET; a direct connection is blocked';
  });
  checks.note('net-proxy.json: the variables in the guest', lines(find(part, 'net-proxy.json').stdout).find((line) => line.startsWith('proxy variables:')) ?? '(none)');
  checks.check('loopback-allow.json: hostLoopback allow lets this PC reach a port in the guest at 127.0.0.1', () => {
    const entry = find(part, 'loopback-allow.json');
    expect(entry.ready, `the guest's listener did not get ready (exit ${entry.code})`);
    expect(entry.knocks.length === 3 && entry.knocks.every((answer) => /^answered by openssl s_server/.test(answer)), `the knocks: ${entry.knocks.join('; ')}`);
    expect(entry.code === 0, `exit ${entry.code}`);
    return '3 of 3 connections answered by openssl s_server in the guest';
  });
  checks.check('loopback-deny.json: with hostLoopback deny, the same port refuses the connection', () => {
    const entry = find(part, 'loopback-deny.json');
    expect(entry.ready, `the guest's listener did not get ready (exit ${entry.code})`);
    expect(entry.knocks.length === 3 && entry.knocks.every((answer) => answer === 'failed: ECONNREFUSED'), `the knocks: ${entry.knocks.join('; ')}`);
    expect(entry.code === 0, `exit ${entry.code}`);
    return '3 of 3 connections refused (ECONNREFUSED); the listener in the guest ran';
  });
}

function evaluateLifecycle(part, checks, record) {
  const provision = find(part, 'provision');
  const id = resultOf(provision)?.sandboxId;
  checks.check('lifecycle: provision returns a sandbox ID, and creates its state folder', () => {
    expect(/^microvm:<id-\d+>$/.test(id ?? ''), `exit ${provision.code}: ${shorten(`${provision.stdout} ${provision.stderr}`.trim(), 300)}`);
    expect(part.stateFolder?.afterProvision === true, 'no folder for it in %LOCALAPPDATA%\\Microsoft\\MXC\\nvx');
    return `exit 0, {"result":{"sandboxId":"${id}"}}; %LOCALAPPDATA%\\Microsoft\\MXC\\nvx\\${id.slice('microvm:'.length)}`;
  });
  if (!id) return;
  checks.check('lifecycle: exec before start: not_started', () =>
    expectError(find(part, 'exec before start'), { exit: 1, code: 'not_started', message: MESSAGES.withheld('exec') }));
  if (!vmGate(part, checks, 'lifecycle', record)) {
    const start = find(part, 'start');
    checks.check('lifecycle: start boots the MicroVM', () => expectEmptyResult(start));
    if (/template store/.test(start.stderr)) {
      checks.note('lifecycle: the first start on this PC', `it captured the NVX templates: ${shorten(lines(start.stderr).join(' | '), 240)}`);
    }
    if (start.code === 0) {
      checks.check('lifecycle: start again: already_started', () =>
        expectError(find(part, 'start again'), { exit: 1, code: 'already_started', message: MESSAGES.startWithheld }));
      const note = find(part, 'exec note');
      const boot = lines(note.stdout)[0];
      checks.check('lifecycle: exec runs a command in the MicroVM, as process 1, with the mapped folder', () => {
        const [bootLine, pid, hello] = lines(note.stdout);
        expect(note.code === 0 && /^boot <guid-\d+>$/.test(bootLine ?? '') && pid === 'pid 1' && hello === 'hello from the host', `exit ${note.code}: ${JSON.stringify(lines(note.stdout))}`);
        return `exit 0: ${bootLine}, pid 1, read inputs/hello.txt`;
      });
      checks.check('lifecycle: the next exec runs in the same boot, and finds the note in /root', () => {
        const entry = find(part, 'exec read');
        expect(entry.code === 0 && lines(entry.stdout).join('|') === `${boot}|${NOTE_TEXT}`, `exit ${entry.code}: ${JSON.stringify(lines(entry.stdout))}, the first exec saw ${boot}`);
        return `${boot}, "${NOTE_TEXT}"`;
      });
      checks.check('lifecycle: exec hands over the output while the command runs', () => {
        const entry = find(part, 'exec stream');
        expect(entry.code === 0, `exit ${entry.code}`);
        const gap = arrival(entry, 'out 2') - arrival(entry, 'out 1');
        expect(gap >= 1_500, `out 2 arrived ${gap} ms after out 1`);
        return `out 2 arrived ${seconds(gap)} after out 1, as the command slept 2 s`;
      });
      checks.check('lifecycle: exec past process.timeout fails, and the MicroVM keeps running', () => {
        const entry = find(part, 'exec past its timeout');
        const seen = expectError(entry, { exit: -1, code: 'backend_error', message: MESSAGES.execTimedOut });
        const after = find(part, 'exec read after the timeout');
        expect(after.code === 0 && lines(after.stdout).join('|') === `${boot}|${NOTE_TEXT}`, `the next exec: exit ${after.code}, ${JSON.stringify(lines(after.stdout))}`);
        return `${seen} (after ${seconds(entry.ms)}); the next exec: the same boot and the note`;
      });
      checks.check('lifecycle: exec with a network section is refused: the policy is fixed at provision', () =>
        expectError(find(part, 'exec with a network section'), { exit: 1, code: 'policy_validation', message: MESSAGES.fixedAtProvision }));
      checks.check('lifecycle: stop shuts the MicroVM down', () => expectEmptyResult(find(part, 'stop')));
      checks.check('lifecycle: exec after stop: not_started', () =>
        expectError(find(part, 'exec after stop'), { exit: 1, code: 'not_started', message: MESSAGES.withheld('exec') }));
      checks.check('lifecycle: stop again: already_stopped', () =>
        expectError(find(part, 'stop again'), { exit: 1, code: 'already_stopped', message: MESSAGES.withheld('stop') }));
      checks.check('lifecycle: start after stop boots again: a new boot, without the note', () => {
        expectEmptyResult(find(part, 'start after stop'));
        const entry = find(part, 'exec read after the second start');
        const [bootLine, note] = lines(entry.stdout);
        expect(entry.code === 0 && /^boot <guid-\d+>$/.test(bootLine ?? '') && bootLine !== boot && note === 'no note', `exit ${entry.code}: ${JSON.stringify(lines(entry.stdout))}, the first boot was ${boot}`);
        return `${bootLine}, not ${boot.replace(/^boot /, '')}; no note`;
      });
      checks.check('lifecycle: stop the second time', () => expectEmptyResult(find(part, 'stop the second time')));
    }
  }
  checks.check('lifecycle: deprovision removes the sandbox and its state folder', () => {
    const seen = expectEmptyResult(find(part, 'deprovision'));
    expect(part.stateFolder?.afterDeprovision === false, 'its folder is still in %LOCALAPPDATA%\\Microsoft\\MXC\\nvx');
    return `${seen}; the folder is gone`;
  });
  checks.check('lifecycle: exec after deprovision: stale_id', () =>
    expectError(find(part, 'exec after deprovision'), { exit: 1, code: 'stale_id', message: MESSAGES.withheld('exec') }));
  checks.check('lifecycle: an ID that is not 32 hexadecimal digits: malformed_id', () =>
    expectError(find(part, 'exec with a malformed ID'), { exit: 1, code: 'malformed_id', message: MESSAGES.badId }));
}

function evaluateHyperlight(part, checks, record) {
  checks.check('hyperlight: refused without --experimental', () =>
    expectError(find(part, 'without --experimental'), { exit: -1, code: 'backend_unavailable', message: MESSAGES.experimental('hyperlight') }));
  const runtime = record.host.hyperlightRuntime;
  if (!runtime) {
    checks.check('hyperlight: without its python runtime, MXC says how to install it', () =>
      expectError(find(part, 'hyperlight.json'), { exit: -1, code: 'backend_unavailable', message: MESSAGES.hyperlightMissing }));
  } else {
    const entry = find(part, 'hyperlight.json');
    const ran = checks.check('hyperlight.json: python runs in a Hyperlight guest, and exits 0', () => {
      const error = errorOf(entry);
      expect(entry.code === 0, `exit ${entry.code}${error ? `, ${error.code}: ${shorten(error.message, 300)}` : ''}`);
      return `exit 0 after ${seconds(entry.ms)}`;
    });
    if (ran) {
      const out = lines(entry.stdout);
      checks.check('hyperlight.json: python on Unikraft, with the mapped folders under /host', () => {
        expect(/^python 3\.\d+\.\d+ on Unikraft$/.test(out[0] ?? ''), `the first line is ${JSON.stringify(out[0] ?? '')}`);
        expect(out[1] === 'mapped under /host: inputs out', `then ${JSON.stringify(out[1] ?? '')}`);
        expect(out[2] === 'read inputs/hello.txt: hello from the host', `then ${JSON.stringify(out[2] ?? '')}`);
        return `${out[0]}; ${out[1]}`;
      });
      checks.check('hyperlight.json: the read-only folder refuses a write (errno 30), the read-write one takes it', () => {
        expect(out[3] === 'write inputs/new.txt: OSError 30' && part.hostFiles?.newFile === null, `${out[3]}; inputs\\new.txt on the host: ${JSON.stringify(part.hostFiles?.newFile)}`);
        expect(out[4] === 'write out/hyperlight.txt: written' && part.hostFiles?.written === 'written by the Hyperlight guest', `${out[4]}; out\\hyperlight.txt on the host: ${JSON.stringify(part.hostFiles?.written)}`);
        return 'OSError 30 (read-only file system); out\\hyperlight.txt on the host: "written by the Hyperlight guest"';
      });
      checks.check('hyperlight.json: wxc-exec hands over the output while the guest runs', () => {
        expect(lines(entry.stderr).includes('to stderr'), `stderr: ${JSON.stringify(lines(entry.stderr))}`);
        const gap = arrival(entry, 'two seconds later') - arrival(entry, out[0]);
        expect(gap >= 1_500, `"two seconds later" arrived ${gap} ms after the first line`);
        return `"two seconds later" arrived ${seconds(gap)} after the first line`;
      });
    }
    checks.check('hl-env.json: process.env does not reach the guest, and nothing says so', () => {
      const env = find(part, 'hl-env.json');
      expect(env.code === 0 && lines(env.stdout).join('|') === 'LAB = None', `exit ${env.code}: ${JSON.stringify(lines(env.stdout))}`);
      return 'exit 0, LAB = None';
    });
    checks.check('hl-file.json: a file instead of a folder passes the policy, and fails when the guest starts', () => {
      const file = find(part, 'hl-file.json');
      expectError(file, { exit: -1, code: 'backend_error', message: /^hyperlight runtime error: restore hyperlight snapshot: cannot open the host directory .*C:\\mxc-lab-nvx\\inputs\\hello\.txt for the guest mount \/host\/hello\.txt: .*\(os error 267\)$/ });
      return 'exit -1, backend_error: "restore hyperlight snapshot: cannot open the host directory …\\inputs\\hello.txt for the guest mount /host/hello.txt: … (os error 267)"';
    });
  }
  checks.check('hl-network.json: a network section is refused', () =>
    expectError(find(part, 'hl-network.json'), { exit: 1, code: 'policy_validation', message: MESSAGES.noNetwork }));
  checks.check('hl-cwd.json: process.cwd is refused', () =>
    expectError(find(part, 'hl-cwd.json'), { exit: 1, code: 'policy_validation', message: MESSAGES.hyperlightCwd }));
  checks.check('hl-denied-inside.json: a denied folder inside a mapped one is refused', () =>
    expectError(find(part, 'hl-denied-inside.json'), { exit: 1, code: 'policy_validation', message: MESSAGES.hyperlightOverlap }));
}

// The part sdk: the lab's programs in three languages.
const SDK_TITLES = [
  'MicroVM needs an opt-in that the JSON cannot give',
  'a captured run returns the output and the exit code at the end',
  'a spawned run hands over each line while the command runs',
  'a provisioned MicroVM keeps its state from one exec to the next, and its mapped folder reaches the host',
  'the SDK cannot run Hyperlight in MXC 1.3.0',
];
const EXPERIMENTAL_MICROVM = MESSAGES.experimental('microvm');

/** What a program prints on Windows x64 when MicroVM runs. */
function sdkLines(system, arch) {
  return [
    `L400-08 MicroVM and Hyperlight through the SDK on ${system} ${arch}`,
    '',
    'Part 1. The opt-in',
    '1. Run a MicroVM request without the opt-in: MXC error backend_unavailable',
    `   ${EXPERIMENTAL_MICROVM}`,
    '',
    'Part 2. Create and run',
    '2. Capture a command that writes to stdout and stderr, then exits 3: exit 3',
    '   from the guest',
    '   Linux',
    '   to stderr',
    '3. Spawn a command that prints a line, sleeps 2 s and prints another: exit 0',
    '   first',
    '   second (1 s or more after first)',
    '   to stderr',
    '',
    'Part 3. One MicroVM for several commands',
    '4. Provision, with workspace/out read-write: {"result":{"sandboxId":"microvm:<32 hexadecimal digits>"}}',
    '5. Start: {"result":{}}',
    '6. Exec: note the boot ID and a line in /root, write guest.txt to workspace/out, and exit 4: exit 4',
    '7. Exec: compare the boot ID, and read the note: exit 0',
    '   the same boot as exec 1',
    `   ${NOTE_TEXT}`,
    '8. Stop: {"result":{}}',
    '9. Deprovision: {"result":{}}',
    '   the host reads workspace/out/guest.txt: from the guest',
    '',
    'Part 4. Hyperlight',
    '10. Run a Hyperlight request through the SDK: MXC error unsupported_containment',
    `   ${MESSAGES.sdkHyperlight}`,
    '',
    `ok 1 - ${SDK_TITLES[0]} (step 1: MXC error backend_unavailable: ${EXPERIMENTAL_MICROVM})`,
    `ok 2 - ${SDK_TITLES[1]} (step 2: exit 3, from the guest, Linux, to stderr)`,
    `ok 3 - ${SDK_TITLES[2]} (step 3: exit 0, first, second (1 s or more after first), to stderr)`,
    `ok 4 - ${SDK_TITLES[3]} (step 7: the same boot, and the note from step 6; the host read guest.txt)`,
    `ok 5 - ${SDK_TITLES[4]} (step 10: MXC error unsupported_containment: ${MESSAGES.sdkHyperlight})`,
    '5 checks: 5 passed, 0 failed, 0 not run',
  ];
}

/** What a program prints on Windows x64 when MXC cannot start a MicroVM: steps 3 to 9 do not run. */
function sdkUnavailableLines(system, arch, message) {
  const reason = `MXC cannot start a MicroVM on this host: ${message}`;
  return [
    `L400-08 MicroVM and Hyperlight through the SDK on ${system} ${arch}`,
    '',
    'Part 1. The opt-in',
    '1. Run a MicroVM request without the opt-in: MXC error backend_unavailable',
    `   ${EXPERIMENTAL_MICROVM}`,
    '',
    'Part 2. Create and run',
    '2. Capture a command that writes to stdout and stderr, then exits 3: MXC error backend_unavailable',
    `   ${message}`,
    '',
    'Part 4. Hyperlight',
    '10. Run a Hyperlight request through the SDK: MXC error unsupported_containment',
    `   ${MESSAGES.sdkHyperlight}`,
    '',
    `ok 1 - ${SDK_TITLES[0]} (step 1: MXC error backend_unavailable: ${EXPERIMENTAL_MICROVM})`,
    ...[2, 3, 4].map((number) => `not run ${number} - ${SDK_TITLES[number - 1]} (${reason})`),
    `ok 5 - ${SDK_TITLES[4]} (step 10: MXC error unsupported_containment: ${MESSAGES.sdkHyperlight})`,
    '5 checks: 2 passed, 0 failed, 3 not run',
  ];
}

/** What a program prints on any other host. */
function sdkElsewhereLines(system, arch) {
  return [
    `L400-08 MicroVM and Hyperlight through the SDK on ${system} ${arch}`,
    'control: this lab runs on Windows x64',
    ...SDK_TITLES.map((title, index) => `not run ${index + 1} - ${title} (this lab runs on Windows x64)`),
    '5 checks: 0 passed, 0 failed, 5 not run',
  ];
}

const outputLines = (text) => text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
const tail = (text, count = 6) => text.trim().split(/\r?\n/).slice(-count).join(' | ');

/** The MXC SDK version that each program uses, read from its project files. */
function sdkVersion(language) {
  try {
    if (language === 'node') {
      const lock = JSON.parse(readFileSync(path.join(here, 'node', 'package-lock.json'), 'utf8'));
      return lock.packages['node_modules/@microsoft/mxc-sdk'].version;
    }
    if (language === 'dotnet') {
      const project = readFileSync(path.join(here, 'dotnet', 'MicroVmSdk.csproj'), 'utf8');
      return /Include="Microsoft\.Mxc\.Sdk" Version="([^"]+)"/.exec(project)[1];
    }
    const lock = readFileSync(path.join(here, 'rust', 'Cargo.lock'), 'utf8');
    return /name = "mxc-sdk"\r?\nversion = "([^"]+)"/.exec(lock)[1];
  } catch {
    return 'unknown';
  }
}

// Each language: a label, the usage line that the program prints for a wrong argument, and a prepare step
// that installs or builds what the README asks for. prepare returns the program to run, or a string that says
// why the language is skipped.
const languages = {
  node: {
    label: 'TypeScript',
    usage: 'Usage: node microvm-sdk.ts',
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
      return { file: process.execPath, args: ['microvm-sdk.ts'] };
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
      let program;
      if (prebuilt) {
        expect(existsSync(prebuilt), `--rust-exe ${prebuilt} does not exist`);
        program = path.resolve(prebuilt);
      } else {
        const cargo = findOnPath('cargo');
        if (!cargo) return 'cargo was not found on PATH (or pass --rust-exe with a prebuilt program)';
        // rust\rust-toolchain.toml pins Rust 1.93, which rustup installs when cargo first runs here.
        const built = run(cargo, ['build', '--locked', '--quiet'], { cwd, timeoutMs: 3_600_000 });
        expect(built.code === 0, `cargo build failed: ${tail(built.stderr || built.stdout)}`);
        program = path.join(cwd, 'target', 'debug', `l400-08-microvm-hyperlight${windows ? '.exe' : ''}`);
      }
      if (windows && process.arch === 'x64') {
        expect(existsSync(path.join(path.dirname(program), BUNDLE)), `the ${BUNDLE} folder is not beside ${path.basename(program)}; MicroVM needs it`);
      }
      return { file: program, args: [] };
    },
  },
};

function collectSdk() {
  const part = { languages: {} };
  const selected = options.lang.split(',').map((name) => name.trim()).filter(Boolean);
  for (const name of selected) {
    if (!(name in languages)) throw new Error(`Unknown language "${name}". Use node, dotnet or rust.`);
  }
  const system = { win32: 'windows', linux: 'linux', darwin: 'macos' }[process.platform] ?? process.platform;
  for (const name of selected) {
    const cwd = path.join(here, name);
    console.log(`  ${languages[name].label}: install or build …`);
    let program;
    let failure;
    try {
      program = languages[name].prepare(cwd);
    } catch (error) {
      failure = redact(error.message);
    }
    const entry = { language: name, sdk: sdkVersion(name), host: { os: system, arch: os.arch() } };
    if (typeof program === 'string') entry.skipped = program;
    else if (failure) entry.prepareFailed = failure;
    else {
      entry.program = [program.file, ...program.args].map((file) => path.basename(file)).join(' ');
      process.stdout.write(`  ${languages[name].label}: run … `);
      const started = Date.now();
      const result = run(program.file, program.args, { cwd, timeoutMs: 900_000 });
      entry.run = { code: result.code, stdout: redact(result.stdout), stderr: redact(result.stderr), ...(result.error ? { error: redact(result.error.message) } : {}), ms: Date.now() - started };
      console.log(`exit ${result.code} (${seconds(entry.run.ms)})`);
      const wrong = run(program.file, [...program.args, '--experimental'], { cwd, timeoutMs: 120_000 });
      entry.usage = { code: wrong.code, stdout: redact(wrong.stdout), stderr: redact(wrong.stderr), ...(wrong.error ? { error: redact(wrong.error.message) } : {}) };
    }
    part.languages[name] = entry;
  }
  return part;
}

/** Compares a program's output with the expected lines, and says what differs first. */
function expectLines(actual, expected) {
  const index = expected.findIndex((want, i) => actual[i] !== want);
  if (index !== -1 || actual.length !== expected.length) {
    const at = index === -1 ? expected.length : index;
    throw new Error(`line ${at + 1} is "${actual[at] ?? '(nothing)'}", not "${expected[at] ?? '(nothing)'}"`);
  }
}

function evaluateSdk(part, checks, record) {
  const outputs = [];
  for (const entry of Object.values(part.languages)) {
    const { label, usage: usageLine } = languages[entry.language];
    if (entry.skipped) {
      checks.skip(`${label}: the program`, entry.skipped);
      continue;
    }
    const prepared = checks.check(`${label}: install or build the program (MXC SDK ${entry.sdk})`, () => {
      if (entry.prepareFailed) throw new Error(entry.prepareFailed);
      return entry.program;
    });
    if (!prepared) continue;
    const result = entry.run;
    const actual = outputLines(result.stdout);
    const { os: system, arch } = entry.host;
    const elsewhere = system !== 'windows' || arch !== 'x64';
    const unavailable = !elsewhere && actual.some((line) => /^not run 2 - /.test(line));
    if (elsewhere) {
      checks.check(`${label}: on ${system} ${arch}, every check is reported as not run, with exit 2`, () => {
        expectLines(actual, sdkElsewhereLines(system, arch));
        expect(result.code === 2, `exit ${result.code}, not 2`);
        return 'exit 2, 5 not run: this lab runs on Windows x64';
      });
    } else if (record.options.expectNotRun || unavailable) {
      if (!record.options.expectNotRun) {
        checks.check(`${label}: a MicroVM starts on this host`, () => { throw new Error(actual[8]?.trim() || 'it did not'); });
      }
      checks.check(`${label}: MXC cannot start a MicroVM here, and checks 2 to 4 are reported as not run`, () => {
        expect(!result.error, `could not run: ${result.error}`);
        expect(unavailable, 'a MicroVM started here: run the checks here, and update the lab and its workflow');
        const message = actual[8]?.trim() ?? '';
        expectLines(actual, sdkUnavailableLines(system, arch, message));
        expect(result.code === 2, `exit ${result.code}, not 2`);
        return `exit 2; step 2: ${shorten(message, 120)}`;
      });
    } else {
      const passed = checks.check(`${label}: the 10 steps run, and all 5 checks pass`, () => {
        expect(!result.error, `could not run: ${result.error}`);
        const failed = actual.find((line) => /^not ok /.test(line));
        expect(!failed, `a check failed (exit ${result.code}): ${failed}`);
        expectLines(actual, sdkLines(system, arch));
        expect(result.code === 0, `exit ${result.code}, not 0`);
        expect(result.stderr.trim() === '', `stderr: ${tail(result.stderr, 3)}`);
        return `exit 0 after ${seconds(result.ms)}`;
      });
      if (passed) outputs.push([label, actual]);
    }
    checks.check(`${label}: a wrong argument stops the program with exit 2`, () => {
      const { usage } = entry;
      expect(!usage.error, `could not run: ${usage.error}`);
      expect(usage.code === 2 && usage.stdout.trim() === '' && usage.stderr.trim() === usageLine, `exit ${usage.code}, stdout ${JSON.stringify(usage.stdout.trim())}, stderr ${JSON.stringify(usage.stderr.trim())}`);
      return 'exit 2 with the usage';
    });
  }
  if (outputs.length >= 2) {
    checks.check('All programs print the same output', () => {
      const [[firstLabel, first], ...others] = outputs;
      for (const [label, other] of others) {
        const index = Array.from({ length: Math.max(first.length, other.length) }, (_, i) => i).find((i) => other[i] !== first[i]);
        expect(index === undefined, `${label} differs from ${firstLabel} at line ${index + 1}: "${other[index] ?? ''}" and "${first[index] ?? ''}"`);
      }
      return outputs.map(([label]) => label).join(', ');
    });
  }
}

const COLLECT = { refuse: collectRefuse, run: collectRun, network: collectNetwork, lifecycle: collectLifecycle, hyperlight: collectHyperlight, sdk: collectSdk };
const EVALUATE = { refuse: evaluateRefuse, run: evaluateRun, network: evaluateNetwork, lifecycle: evaluateLifecycle, hyperlight: evaluateHyperlight, sdk: evaluateSdk };

let record;
if (options.replay) {
  record = JSON.parse(readFileSync(path.join(options.replay, 'record.json'), 'utf8'));
} else {
  const onWindows = windows && process.arch === 'x64';
  const wanted = onWindows ? parts : parts.filter((name) => name === 'sdk');
  if (wanted.length === 0) {
    console.log('L400-08 runs on Windows x64 only; there is nothing to verify on this host.');
    process.exit(0);
  }
  const needsWxc = wanted.some((name) => name !== 'sdk');
  if (needsWxc) {
    wxc = findExecutor('wxc-exec');
    if (!wxc) {
      console.error('wxc-exec.exe was not found. Add its folder to PATH, or set MXC_EXECUTOR to its full path.');
      process.exit(1);
    }
    if (!existsSync(path.join(path.dirname(wxc), BUNDLE))) {
      console.error(`wxc-exec needs the ${BUNDLE} folder beside it (${path.dirname(wxc)}): use the x64 folder of the release zip.`);
      process.exit(1);
    }
  }
  const ver = onWindows ? spawnSync('cmd.exe', ['/d', '/c', 'ver'], { encoding: 'utf8', windowsHide: true }) : null;
  record = {
    createdAt: new Date().toISOString(),
    host: {
      description: hostDescription(),
      ...(onWindows ? {
        windows: (ver.stdout ?? '').trim(),
        hypervisor: hypervisorPresent(),
        hyperlightRuntime: existsSync(path.join(HYPERLIGHT_HOME, 'python', 'snapshot')),
      } : {}),
    },
    wxcExec: wxc ? fileVersion(wxc) : null,
    options: { parts: wanted, expectNotRun: options['expect-not-run'] },
    parts: {},
  };
  const { created } = needsWxc ? setupWorkspace() : { created: false };
  scratch = mkdtempSync(path.join(os.tmpdir(), 'l400-08-'));
  try {
    for (const name of wanted) {
      console.log(`\n${name}:`);
      record.parts[name] = await COLLECT[name]();
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
    if (created && !options.keep) cleanWorkspace();
  }
  if (options.save) {
    mkdirSync(options.save, { recursive: true });
    writeFileSync(path.join(options.save, 'record.json'), `${JSON.stringify(record, null, 2)}\n`);
  }
}

const { host } = record;
const facts = host.windows === undefined ? '' : `, hypervisor ${host.hypervisor ? 'running' : host.hypervisor === false ? 'not running' : 'unknown'}, Hyperlight python runtime ${host.hyperlightRuntime ? 'installed' : 'not installed'}`;
const checks = new Checks(`L400-08 verification${options.replay ? ' (replay)' : ''}: ${host.description}${record.wxcExec ? `, wxc-exec ${record.wxcExec}` : ''}${facts}${record.options.expectNotRun ? ', expecting no MicroVM' : ''}`);
for (const [name, part] of Object.entries(record.parts)) EVALUATE[name](part, checks, record);
process.exit(checks.report());
