// Verifies lab L400-07 on Windows: the Windows Sandbox backend of MXC v1.3.0, which is experimental.
//
// The default part, refuse, starts no VM. It holds the host's Windows Sandbox slot (the named mutex that
// MXC takes before it starts a VM), then checks what wxc-exec refuses, and what it accepts and then finds
// busy, with one-shot runs and with the lifecycle phases. Two more parts each start one VM:
//   run        one disposable VM that runs files\inputs\probe.cmd with configs\run.json;
//   lifecycle  one VM through provision, start, eight exec requests, stop and deprovision.
// A VM part takes a few minutes, and does not start while any Windows Sandbox runs on this PC. During a
// VM step, wxc-exec runs as a detached process. If you press Ctrl+C, verify ends at once and shows how to
// remove each sandbox that it provisioned and has not deprovisioned; wxc-exec goes on with its step (in
// the run part, it finishes the run and tears the VM down). In the refuse part, the helper that holds the
// slot keeps it 25 s longer, so that a start that was waiting for the slot gives up.
//
// Usage: node verify.mjs [--part refuse|run|lifecycle|all] [--pause-before-stop] [--keep] [--sandbox <id>]
//                        [--save <folder> | --replay <folder>]
//   --part               the parts to run, separated by commas: refuse (the default), run, lifecycle, or
//                        all for the three (two VMs).
//   --pause-before-stop  in the lifecycle part, wait for Enter before stop, so that you can send the
//                        running sandbox exec requests of your own.
//   --sandbox            in the lifecycle part, use a sandbox that you provisioned with
//                        configs\session.provision.json and started yourself, instead of provisioning and
//                        starting one; verify still stops and deprovisions it. If no Windows Sandbox runs,
//                        verify does not send start; if start starts the sandbox all the same, verify stops
//                        and deprovisions it at once.
//   --keep               keep C:\mxc-lab-wsb if verify created it. Verify also keeps it, and says so, while a
//                        folder in it is still in use (after a VM, this can last some minutes).
//   --save               also write what every step printed to <folder>\record.json. In what the steps print,
//                        your user name, this computer's name and profile paths become <user>, <host> and
//                        C:\Users\<user> (a generic account name, such as User or Admin, stays), and GUIDs,
//                        such as the sandbox's computer name, become <guid-1>, <guid-2> and so on (the same
//                        GUID gets the same number).
//   --replay             check the record that --save wrote instead of running the steps.
//
// On a PC without Windows Sandbox, such as GitHub's Windows runner, the refuse part checks what fails
// there instead, and the VM parts are skipped.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Checks, decodeOutput, expect, findExecutor, hostDescription, mxcError } from '../_shared/verify.mjs';
import {
  COMPANIONS, LAB_DIR, SLOT_MUTEX, cleanWorkspace, fileVersion, holdSlot, sandboxProcesses, setupWorkspace,
  windowsSandboxInstalled,
} from './lab.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const { values: options } = parseArgs({
  options: {
    part: { type: 'string', default: 'refuse' },
    'pause-before-stop': { type: 'boolean', default: false },
    keep: { type: 'boolean', default: false },
    save: { type: 'string' },
    replay: { type: 'string' },
    sandbox: { type: 'string' },
  },
});
const usage = 'Usage: node verify.mjs [--part refuse|run|lifecycle|all] [--pause-before-stop] [--keep] [--sandbox <id>] [--save <folder> | --replay <folder>]';
const PART_NAMES = ['refuse', 'run', 'lifecycle'];
const parts = options.part === 'all' ? PART_NAMES : options.part.split(',').map((name) => name.trim()).filter(Boolean);
if (options.save && options.replay) {
  console.error('Use --save or --replay, not both.');
  process.exit(1);
}
if (parts.length === 0 || parts.some((name) => !PART_NAMES.includes(name))) {
  console.error(usage);
  process.exit(1);
}
if (options.sandbox && (!/^wsb:[0-9a-f]{8}$/.test(options.sandbox) || parts.join() !== 'lifecycle' || options.replay)) {
  console.error('--sandbox takes an ID such as wsb:1a2b3c4d, and goes with --part lifecycle only.');
  process.exit(1);
}

// What MXC v1.3.0 prints. The places are in microsoft/mxc at v1.3.0; WSB is
// src/mxc-sdk/src/backends/windows_sandbox/lifecycle.
const MESSAGES = {
  // src/mxc-sdk/src/core/mxc_engine/experimental.rs
  experimental: "the 'windows_sandbox' backend is experimental; enable experimental features to use it",
  // src/tools/wxc/src/main.rs
  probeOnly: 'request-aware probe supports only ProcessContainer containment; got windows_sandbox',
  dryRunPassed: 'Dry run completed. Result: validation passed',
  dryRunNetwork: 'Dry run completed. Result: validation failed: network.egress.default is not supported by the selected backend',
  // the network check that every backend runs before it starts (one_shot.rs L131-L134)
  network: 'network.egress.default is not supported by the selected backend',
  // WSB/error.rs L33-L57
  policy: "The request's policy cannot be enforced by the Windows Sandbox backend.",
  busy: 'Windows Sandbox is already running and was not started by a disposable MXC run.',
  unavailable: 'Windows Sandbox is not available on this host.',
  // WSB/one_shot.rs L58-L62 and control_plane/os.rs L21
  busyDetail: /another Windows Sandbox VM owner holds the host slot: timed out acquiring named mutex "Local\\\\wxc-wsb-vm" after 5s/,
  // WSB/one_shot.rs L305-L311
  unavailableDetail: /WindowsSandbox\.exe not found/,
  // WSB/state_aware.rs
  daemonBusy: 'The daemon could not acquire the VM slot',
  secondSandbox: /^another Windows Sandbox \((wsb:[0-9a-f]{8})\) is already active; only one is supported$/,
  fixedAtProvision: 'Windows Sandbox filesystem/network policy is fixed at provision; it cannot be supplied or changed on a later phase',
  timedOut: 'execution failed: process timed out after 5000ms',
  // src/mxc-sdk/src/core/mxc_common/config_parser.rs L1167-L1170, printed with --debug
  duplicate: /appears in 'readwritePaths' and 'readonlyPaths'; applying most-restrictive intent \(readonly\)/,
};
// The folder checks of the planner (WSB/policy.rs L105-L157 and L168-L202): config, what it asks for, the detail.
const REFUSED = [
  ['refuse-file', 'a file instead of a folder', /is a file; Windows Sandbox can only map directories/],
  ['refuse-nested', 'a mapped folder inside another one', /overlaps another mapped path .*Windows Sandbox rejects nested mapped folders/],
  ['refuse-missing', 'a folder that does not exist', /does not exist or is inaccessible \(Windows Sandbox cannot map a missing host folder\)/],
  ['refuse-denied-inside', 'a denied path inside a mapped folder', /lies inside mapped share .*cannot carve a denied subtree out of a mapped folder/],
  ['refuse-both', 'one folder both read-write and read-only, spelled differently', /is listed as both read-write and read-only/],
];
const NOTE_TEXT = 'written by the first exec';

const config = (name) => path.join(here, 'configs', name);
const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;
const lines = (text) => (text ?? '').split(/\r?\n/).map((line) => line.replace(/\s+$/, '')).filter((line) => line !== '');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Node.js reports an exit code of -1 on Windows as 4294967295.
const signed = (code) => (typeof code === 'number' && code > 0x7fffffff ? code - 0x100000000 : code);
const shorten = (text, length = 150) => (text.length > length ? `${text.slice(0, length - 1)}…` : text);

/**
 * Replaces this PC's user name, computer name and profile paths in what the steps printed, and numbers the
 * GUIDs: the sandbox's computer name is a GUID that can stay the same from one VM to the next on a PC.
 * Names are replaced as whole words, so that a short name cannot change an error code such as
 * already_started, and a generic account name such as User stays, because the probe prints "user: …".
 */
function makeRedactor() {
  const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const word = (name) => new RegExp(`(?<![A-Za-z0-9_])${escape(name)}(?![A-Za-z0-9_])`, 'gi');
  const generic = new Set(['user', 'admin', 'administrator', 'guest', 'owner', 'root', 'test']);
  const user = os.userInfo().username;
  const host = process.env.COMPUTERNAME ?? os.hostname();
  const userWord = (user.length >= 3 || /[^\x00-\x7f]/.test(user)) && !generic.has(user.toLowerCase()) ? word(user) : null;
  const hostWord = host.length >= 3 ? word(host) : null;
  const guids = new Map();
  return (text) => {
    // GUIDs first, so that a name made of hexadecimal letters cannot split one.
    let out = text.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, (guid) => {
      const key = guid.toLowerCase();
      if (!guids.has(key)) guids.set(key, `<guid-${guids.size + 1}>`);
      return guids.get(key);
    });
    if (userWord) out = out.replace(userWord, '<user>');
    if (hostWord) out = out.replace(hostWord, '<host>');
    // C:\Users\<name>, also with escaped backslashes, and 8.3 names; not Public or the guest's account.
    return out.replace(/([A-Za-z]:)(\\+)Users\2(?!(?:Public|WDAGUtilityAccount)(?:\\|"|'|\s|$))[^\\\s"']+/gi, '$1$2Users$2<user>');
  };
}
const redact = makeRedactor();

let wxc;
// The sandboxes that verify provisioned or was given, and has not deprovisioned: shown after Ctrl+C.
const openSandboxes = new Set();
// Whether the step that runs now runs wxc-exec detached, so that it goes on after Ctrl+C.
let runningDetached = false;

// How long to keep reading the output of a wxc-exec that has exited while its output is still open.
const OUTPUT_GRACE_MS = 2_000;

/**
 * Runs wxc-exec with its standard input empty and waits for it to exit, however long that takes: verify
 * never ends a wxc-exec that may own a VM. MXC's own time limits end a step that hangs.
 *
 * A step ends when wxc-exec exits, not when its output closes. A lifecycle start leaves the sandbox's
 * daemon running, and the daemon inherits wxc-exec's output pipes: MXC starts it with Rust's Command
 * (WSB/state_aware.rs L515-L521), which lets a new process inherit every inheritable handle by default
 * (rust-lang/rust 1.93.0, library/std/src/sys/process/windows.rs L191 and L410-L415). Those pipes then
 * stay open until the sandbox stops, and a program that reads them to the end waits until then.
 */
function runWxc(args, { cwd, detached = false } = {}) {
  return new Promise((resolve) => {
    const start = process.hrtime.bigint();
    const elapsed = () => Number((process.hrtime.bigint() - start) / 1_000_000n);
    const stdout = [];
    const stderr = [];
    let done = false;
    let exitedMs = null;
    let heldOpen = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      resolve({
        code: result.code,
        stdout: redact(decodeOutput(Buffer.concat(stdout))),
        stderr: redact(decodeOutput(Buffer.concat(stderr))),
        ...(result.error ? { error: result.error } : {}),
        ms: exitedMs ?? elapsed(),
        ...(heldOpen ? { outputHeldOpen: true } : {}),
      });
    };
    const child = spawn(wxc, args, { cwd, detached, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (data) => stdout.push(data));
    child.stderr.on('data', (data) => stderr.push(data));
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

/** Runs one step and adds what it printed to the part. */
async function step(part, label, args, { cwd, detached = false } = {}) {
  process.stdout.write(`  ${label} … `);
  runningDetached = detached;
  const result = await runWxc(args, { cwd, detached });
  runningDetached = false;
  const shown = args.map((arg) => (arg.startsWith(here) ? path.relative(here, arg) : arg));
  const entry = { label, args: shown, ...(cwd ? { cwd: cwd === here ? '(the lab folder)' : cwd } : {}), ...result };
  part.steps.push(entry);
  const operation = args.includes('--operation') ? args[args.indexOf('--operation') + 1] : null;
  const provisioned = operation === 'provision' ? resultOf(entry)?.sandboxId : null;
  if (provisioned) openSandboxes.add(provisioned);
  if (operation === 'deprovision' && entry.code === 0) openSandboxes.delete(args[args.indexOf('--container-id') + 1]);
  console.log(`exit ${entry.code} (${seconds(entry.ms)})${provisioned ? `: ${provisioned}` : ''}`);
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
const matches = (pattern, text) => (typeof pattern === 'string' ? text.includes(pattern) : pattern.test(text));

/** Checks that a step failed with the expected exit code and error. */
function expectError(entry, { exit, code, message, detail }) {
  const error = errorOf(entry);
  const seen = `exit ${entry.code}${error ? `, ${error.code}: ${error.message}` : ''}`;
  expect(entry.code === exit, `expected exit ${exit}, got ${shorten(seen)}`);
  expect(error, `no {"error":…} line (exit ${entry.code})`);
  expect(error.code === code, `expected ${code}, got ${shorten(seen)}`);
  if (message) expect(matches(message, error.message ?? ''), `unexpected message: ${shorten(error.message ?? '')}`);
  if (detail) expect(matches(detail, error.extended_error ?? ''), `unexpected extended_error: ${shorten(error.extended_error ?? '(none)')}`);
  return `exit ${entry.code}, ${error.code}: ${shorten(detail ? error.extended_error : error.message, 110)}`;
}

/** Checks that a one-shot run was accepted and then failed Busy: the slot was held, so no VM started. */
function expectBusy(entry) {
  const seen = expectError(entry, { exit: -1, code: 'backend_error', message: MESSAGES.busy, detail: MESSAGES.busyDetail });
  expect(entry.ms >= 4_500, `it gave up after ${seconds(entry.ms)}, before the 5 s wait for the slot`);
  return `${seen} (after ${seconds(entry.ms)})`;
}

/** The facts that the probe printed, as label: [values]. */
function probeFacts(stdout) {
  const facts = new Map();
  for (const line of lines(stdout)) {
    const at = line.indexOf(': ');
    if (at <= 0) continue;
    const label = line.slice(0, at);
    facts.set(label, [...(facts.get(label) ?? []), line.slice(at + 2)]);
  }
  return facts;
}

/** The two files that the probe reads or writes, as the host sees them after the probe. */
function readHostFiles() {
  const read = (...parts) => {
    try {
      return readFileSync(path.join(LAB_DIR, ...parts), 'utf8').trim();
    } catch {
      return null;
    }
  };
  return { result: read('out', 'result.txt'), hello: read('inputs', 'hello.txt') };
}

/** Waits until no Windows Sandbox process is left, then up to 30 s more for the VM's memory. */
async function waitForTeardown(limitMs = 180_000) {
  const start = Date.now();
  let sandboxGoneMs = null;
  let memoryGoneMs = null;
  while (Date.now() - start < limitMs) {
    const { sandbox, memory } = sandboxProcesses();
    const at = Date.now() - start;
    if (sandboxGoneMs === null && sandbox.length === 0) sandboxGoneMs = at;
    if (sandboxGoneMs !== null && memory.length === 0) memoryGoneMs = at;
    if (sandboxGoneMs !== null && (memoryGoneMs !== null || at - sandboxGoneMs >= 30_000)) break;
    await sleep(2_000);
  }
  const { sandbox, memory } = sandboxProcesses();
  return { sandboxGoneMs, memoryGoneMs, left: [...sandbox, ...memory].map(({ name }) => name) };
}

/** Refuses to start a VM part while a Windows Sandbox runs: MXC would refuse it too, or wait. */
function blockedBy() {
  const { sandbox } = sandboxProcesses();
  return sandbox.length ? `a Windows Sandbox runs on this PC (${sandbox.map(({ name, pid }) => `${name} ${pid}`).join(', ')}); start the part when it has ended` : null;
}

async function collectRefuse() {
  const part = { steps: [], slot: null };
  const slot = await holdSlot();
  part.slot = slot.held ? 'held' : slot.answer || 'no answer';
  if (!slot.held) return part;
  // A step that MXC accepts would start a VM if the slot were free: check the helper before each one.
  const guarded = async (label, args, opts) => {
    if (!slot.alive()) throw new Error(`the helper that holds ${SLOT_MUTEX} has exited; stopping before "${label}"`);
    return step(part, label, args, opts);
  };
  try {
    await step(part, 'without --experimental', [config('run.json')]);
    await step(part, 'probe a request', ['--probe', '--experimental', config('run.json')]);
    await step(part, 'dry run', ['--experimental', '--dry-run', config('run.json')]);
    await step(part, 'dry run of a file', ['--experimental', '--dry-run', config('refuse-file.json')]);
    await step(part, 'network section', ['--experimental', config('refuse-network.json')]);
    await step(part, 'dry run of a network section', ['--experimental', '--dry-run', config('refuse-network.json')]);
    for (const [name] of REFUSED) await guarded(name, ['--experimental', config(`${name}.json`)]);
    await guarded('denied path outside the mapped folders', ['--experimental', config('accept-denied-outside.json')]);
    await guarded('same folder read-write and read-only, with --debug', ['--experimental', '--debug', config('accept-duplicate.json')]);
    await guarded('relative folder, from C:\\mxc-lab-wsb', ['--experimental', config('accept-relative.json')], { cwd: LAB_DIR });
    await guarded('relative folder, from the lab folder', ['--experimental', config('accept-relative.json')], { cwd: here });
    await guarded('run.json', ['--experimental', config('run.json')]);
    const life = (label, phase, id, name) => guarded(label, ['--experimental', '--operation', phase, ...(id ? ['--container-id', id] : []), config(name)]);
    await life('provision a file', 'provision', null, 'file.provision.json');
    const id = resultOf(await life('provision', 'provision', null, 'session.provision.json'))?.sandboxId;
    if (id) {
      await life('exec before start', 'exec', id, 'probe.exec.json');
      await life('exec with a network section', 'exec', id, 'network.exec.json');
      await life('start while the slot is held', 'start', id, 'session.start.json');
      await life('stop before start', 'stop', id, 'session.stop.json');
      await life('deprovision', 'deprovision', id, 'session.deprovision.json');
      await life('deprovision again', 'deprovision', id, 'session.deprovision.json');
      await life('start after deprovision', 'start', id, 'session.start.json');
    }
  } catch (error) {
    part.stopped = redact(error.message);
  } finally {
    await slot.release();
  }
  return part;
}

async function collectRun() {
  const part = { steps: [] };
  const blocked = blockedBy();
  if (blocked) return { ...part, blocked };
  setupWorkspace();
  await step(part, 'run', ['--experimental', config('run.json')], { detached: true });
  part.hostFiles = readHostFiles();
  part.after = await waitForTeardown();
  return part;
}

async function pause(part, id) {
  const start = Date.now();
  console.log(`\nPaused before stop. ${id} is running. Send it exec requests from another terminal, for example:`);
  console.log(`  wxc-exec --experimental --operation exec --container-id ${id} ${path.join('configs', 'note-read.exec.json')}`);
  console.log('Then press Enter here to stop and deprovision it.');
  await new Promise((resolve) => {
    process.stdin.resume();
    process.stdin.once('data', resolve);
    process.stdin.once('end', resolve);
  });
  process.stdin.pause();
  part.steps.push({ label: 'paused before stop', ms: Date.now() - start });
}

async function collectLifecycle() {
  const part = { steps: [] };
  const life = (label, phase, id, name) => step(part, label, ['--experimental', '--operation', phase, ...(id ? ['--container-id', id] : []), config(name)], { detached: true });
  let id = options.sandbox;
  if (id) {
    // start answers already_started only while a daemon runs this sandbox, and otherwise starts it
    // (WSB/state_aware.rs L688-L707). So verify sends start only while a Windows Sandbox runs, and if start
    // starts the sandbox all the same, verify stops and deprovisions it at once.
    part.attached = id;
    openSandboxes.add(id);
    if (sandboxProcesses().sandbox.length === 0) return { ...part, notRunning: `no Windows Sandbox runs on this PC, so ${id} is not started: start it first (step 6), or deprovision it` };
    setupWorkspace();
    const again = await life('start again', 'start', id, 'session.start.json');
    if (again.code === 0) {
      part.startedByVerify = true;
      await life('stop', 'stop', id, 'session.stop.json');
      await life('deprovision', 'deprovision', id, 'session.deprovision.json');
      part.after = await waitForTeardown();
      return part;
    }
    if (errorOf(again)?.code !== 'already_started') return part;
  } else {
    const blocked = blockedBy();
    if (blocked) return { ...part, blocked };
    setupWorkspace();
    id = resultOf(await life('provision', 'provision', null, 'session.provision.json'))?.sandboxId;
    if (!id) return part;
    const started = await life('start', 'start', id, 'session.start.json');
    if (started.code !== 0) {
      await life('deprovision', 'deprovision', id, 'session.deprovision.json');
      part.after = await waitForTeardown();
      return part;
    }
    await life('start again', 'start', id, 'session.start.json');
  }
  await life('exec probe.cmd', 'exec', id, 'probe.exec.json');
  part.hostFiles = readHostFiles();
  await life('exec note', 'exec', id, 'note.exec.json');
  await step(part, 'one-shot run while the sandbox runs', ['--experimental', config('run.json')], { detached: true });
  const second = resultOf(await life('provision a second sandbox', 'provision', null, 'session.provision.json'))?.sandboxId;
  if (second) {
    await life('start the second sandbox', 'start', second, 'session.start.json');
    await life('deprovision the second sandbox', 'deprovision', second, 'session.deprovision.json');
  }
  await life('exec note-read', 'exec', id, 'note-read.exec.json');
  await life('exec exit 7', 'exec', id, 'exit7.exec.json');
  await life('exec past its timeout', 'exec', id, 'timeout.exec.json');
  await life('exec note-read after the timeout', 'exec', id, 'note-read.exec.json');
  await life('exec with a network section', 'exec', id, 'network.exec.json');
  if (options['pause-before-stop']) await pause(part, id);
  await life('stop', 'stop', id, 'session.stop.json');
  await life('exec after stop', 'exec', id, 'note-read.exec.json');
  await life('stop again', 'stop', id, 'session.stop.json');
  await life('deprovision', 'deprovision', id, 'session.deprovision.json');
  part.after = await waitForTeardown();
  return part;
}

/** The checks of what probe.cmd printed in the guest, for the run and the lifecycle parts. */
function checkProbe(checks, prefix, entry, hostFiles, hostWindows) {
  const facts = probeFacts(entry.stdout);
  const one = (label) => {
    const values = facts.get(label);
    expect(values?.length, `the probe printed no "${label}:" line`);
    return values[0];
  };
  checks.check(`${prefix}: the workload runs as WDAGUtilityAccount`, () => {
    const user = one('user');
    expect(user.toLowerCase() === 'wdagutilityaccount', `user is ${user}`);
    return user;
  });
  checks.check(`${prefix}: the guest is another computer`, () => {
    const computer = one('computer');
    expect(computer !== '<host>', 'the guest has the name of this PC');
    return `${computer} (not this PC)`;
  });
  // Windows Sandbox boots from the copy of Windows installed on the host ("Dynamically generated image",
  // learn.microsoft.com/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-architecture).
  checks.check(`${prefix}: the guest runs this PC's Windows, with the same updates`, () => {
    const version = one('windows');
    const parse = (text) => text?.match(/\[Version (\d+)\.(\d+)\.(\d+)\.(\d+)\]/)?.slice(1).map(Number);
    const guest = parse(version);
    const host = parse(hostWindows);
    expect(guest && host && guest[0] === host[0] && guest[1] === host[1] && guest[3] === host[3], `guest: ${version}; this PC: ${hostWindows}`);
    return guest[2] === host[2] ? version : `${version}; this PC: ${hostWindows}, the same update revision (.${host[3]}), another build number`;
  });
  checks.check(`${prefix}: process.cwd is the working directory`, () => {
    const cwd = one('cwd');
    expect(cwd.toLowerCase() === 'c:\\mxc-lab-wsb\\out', `cwd is ${cwd}`);
    return cwd;
  });
  checks.check(`${prefix}: process.env does not reach the workload`, () => {
    const value = one('env MXC_LAB');
    expect(value === '[]', `MXC_LAB is ${value}`);
    return 'MXC_LAB is empty, although the request sets it';
  });
  checks.check(`${prefix}: C:\\mxc-lab-wsb holds only the mapped folders`, () => {
    const entries = (facts.get('lab folder') ?? []).map((name) => name.toLowerCase()).sort();
    expect(entries.join(',') === 'inputs,out', `it holds ${entries.join(', ') || 'nothing'}`);
    return 'inputs, out';
  });
  checks.check(`${prefix}: reads the read-only folder`, () => {
    const text = one('read inputs\\hello.txt');
    expect(text === 'hello from the host', `read "${text}"`);
    return `"${text}"`;
  });
  checks.check(`${prefix}: writes to the read-write folder, and the host sees the file`, () => {
    const written = one('write out\\result.txt');
    expect(written === 'ok', `the write ${written}`);
    expect(hostFiles?.result === 'written in the sandbox', `out\\result.txt on the host: ${JSON.stringify(hostFiles?.result ?? null)}`);
    return 'out\\result.txt on the host: "written in the sandbox"';
  });
  checks.check(`${prefix}: cannot write to the read-only folder`, () => {
    const written = one('write inputs\\hello.txt');
    expect(written === 'denied', `the write ${written}`);
    expect(hostFiles?.hello === 'hello from the host', `inputs\\hello.txt on the host: ${JSON.stringify(hostFiles?.hello ?? null)}`);
    return 'denied; inputs\\hello.txt on the host is unchanged';
  });
  checks.check(`${prefix}: a host folder that is not mapped is not in the guest`, () => {
    const secret = one('secret folder');
    expect(secret === 'absent', `C:\\mxc-lab-wsb\\secret is ${secret}`);
    return 'C:\\mxc-lab-wsb\\secret: absent';
  });
  checks.check(`${prefix}: wxc-exec's folder is in the guest as C:\\Sandbox-Guest`, () => {
    const agent = one('guest agent in C:\\Sandbox-Guest');
    expect(agent === 'present', `wxc-windows-sandbox-guest.exe is ${agent}`);
    return 'C:\\Sandbox-Guest\\wxc-windows-sandbox-guest.exe: present';
  });
  checks.check(`${prefix}: both downloads fail`, () => {
    const results = ['https://example.com', 'http://1.1.1.1'].map((url) => [url, one(`download ${url}`)]);
    for (const [url, result] of results) expect(/^exit [1-9]\d*$/.test(result), `${url}: ${result}`);
    return `curl ${results.map(([url, result]) => `${url} ${result}`).join(', ')}`;
  });
}

function checkTeardown(checks, prefix, after) {
  checks.check(`${prefix}: no Windows Sandbox process is left`, () => {
    expect(after, 'not measured');
    expect(after.sandboxGoneMs !== null, `still running after 180 s: ${after.left.join(', ')}`);
    return `none ${after.sandboxGoneMs === 0 ? 'when wxc-exec exited' : `${seconds(after.sandboxGoneMs)} after wxc-exec exited`}`;
  });
  if (after?.sandboxGoneMs !== null && after?.sandboxGoneMs !== undefined) {
    checks.note(`${prefix}: the VM's memory (vmmemWindowsSandbox)`, after.memoryGoneMs === null
      ? 'still listed 30 s after the last Windows Sandbox process ended; MXC does not wait for it'
      : `gone ${seconds(after.memoryGoneMs)} after wxc-exec exited`);
  }
}

function evaluateRefuse(part, checks, record) {
  checks.check(`Holds the host's Windows Sandbox slot (${SLOT_MUTEX}), so that no step can start a VM`, () => {
    expect(part.slot === 'held', `the helper answered: ${part.slot}`);
    return 'held by a helper process until the last step';
  });
  if (part.slot !== 'held') return;
  if (part.stopped) checks.check('All the steps ran', () => { throw new Error(part.stopped); });
  checks.check('Refused without --experimental: the backend is experimental', () =>
    expectError(find(part, 'without --experimental'), { exit: -1, code: 'backend_unavailable', message: MESSAGES.experimental }));
  checks.check('--probe with a request: only ProcessContainer requests can be probed', () =>
    expectError(find(part, 'probe a request'), { exit: 1, code: 'unsupported_containment', message: MESSAGES.probeOnly }));
  checks.check('--dry-run: run.json passes', () => {
    const entry = find(part, 'dry run');
    expect(entry.code === 0 && entry.stdout.includes(MESSAGES.dryRunPassed), `exit ${entry.code}: ${shorten(lines(entry.stdout).at(-1) ?? '')}`);
    return 'exit 0, "validation passed"';
  });
  checks.check('--dry-run does not check the folders: refuse-file.json passes too', () => {
    const entry = find(part, 'dry run of a file');
    expect(entry.code === 0 && entry.stdout.includes(MESSAGES.dryRunPassed), `exit ${entry.code}: ${shorten(lines(entry.stdout).at(-1) ?? '')}`);
    return 'exit 0, "validation passed"';
  });
  checks.check('A network section is refused before anything starts', () =>
    expectError(find(part, 'network section'), { exit: 1, code: 'policy_validation', message: MESSAGES.network }));
  checks.check('--dry-run refuses the network section too', () => {
    const entry = find(part, 'dry run of a network section');
    expect(entry.code === 1 && entry.stdout.includes(MESSAGES.dryRunNetwork), `exit ${entry.code}: ${shorten(lines(entry.stdout).at(-1) ?? '')}`);
    return 'exit 1, "validation failed: network.egress.default is not supported by the selected backend"';
  });
  const oneShotChecks = [
    ...REFUSED.map(([name, what]) => `Refused: ${what} (${name}.json)`),
    'Accepted, then busy: a denied path outside every mapped folder (accept-denied-outside.json)',
    'Accepted, then busy: the same folder read-write and read-only; --debug shows that it becomes read-only',
    'Accepted, then busy: a relative folder, run from C:\\mxc-lab-wsb (accept-relative.json)',
    'Refused: the same relative folder, run from another folder',
    'Busy: run.json waits 5 s for the slot, then fails without a VM',
  ];
  if (record.host.windowsSandbox) {
    for (const [index, [name, , detail]] of REFUSED.entries()) {
      checks.check(oneShotChecks[index], () => expectError(find(part, name), { exit: 1, code: 'policy_validation', message: MESSAGES.policy, detail }));
    }
    checks.check(oneShotChecks[5], () => expectBusy(find(part, 'denied path outside the mapped folders')));
    checks.check(oneShotChecks[6], () => {
      const entry = find(part, 'same folder read-write and read-only, with --debug');
      const seen = expectBusy(entry);
      const line = lines(`${entry.stdout}\n${entry.stderr}`).find((text) => MESSAGES.duplicate.test(text));
      expect(line, 'the --debug output has no "applying most-restrictive intent (readonly)" line');
      return `${seen}; --debug: "${shorten(line.trim(), 120)}"`;
    });
    checks.check(oneShotChecks[7], () => expectBusy(find(part, 'relative folder, from C:\\mxc-lab-wsb')));
    checks.check(oneShotChecks[8], () =>
      expectError(find(part, 'relative folder, from the lab folder'), { exit: 1, code: 'policy_validation', message: MESSAGES.policy, detail: /mapped path "inputs" does not exist or is inaccessible/ }));
    checks.check(oneShotChecks[9], () => expectBusy(find(part, 'run.json')));
    checks.note('The busy message names a sandbox that MXC did not start', 'here, the slot is held by a helper process and no sandbox runs; the message is the same whoever holds the slot (error.rs L38-L44)');
  } else {
    checks.check('Without Windows Sandbox, a run fails before its folders are checked (refuse-file.json)', () =>
      expectError(find(part, 'refuse-file'), { exit: -1, code: 'backend_unavailable', message: MESSAGES.unavailable, detail: MESSAGES.unavailableDetail }));
    checks.check('Without Windows Sandbox, run.json fails the same way', () =>
      expectError(find(part, 'run.json'), { exit: -1, code: 'backend_unavailable', message: MESSAGES.unavailable, detail: MESSAGES.unavailableDetail }));
    for (const name of oneShotChecks) checks.skip(name, 'Windows Sandbox is not installed here, and a one-shot run checks that first (one_shot.rs L51-L53)');
  }
  checks.check('provision checks the folders: a file is refused', () =>
    expectError(find(part, 'provision a file'), { exit: 1, code: 'policy_validation', message: /is a file; Windows Sandbox can only map directories/ }));
  checks.check('provision returns a sandbox ID and starts nothing', () => {
    const id = resultOf(find(part, 'provision'))?.sandboxId;
    expect(/^wsb:[0-9a-f]{8}$/.test(id ?? ''), `the result is ${shorten(find(part, 'provision').stdout.trim() || '(empty)')}`);
    return `exit 0, {"result":{"sandboxId":"${id}"}}`;
  });
  checks.check('exec before start: not_started', () =>
    expectError(find(part, 'exec before start'), { exit: 1, code: 'not_started', message: /^sandbox wsb:[0-9a-f]{8} is not started$/ }));
  checks.check('exec with a network section: refused, the policy is fixed at provision', () =>
    expectError(find(part, 'exec with a network section'), { exit: 1, code: 'policy_validation', message: MESSAGES.fixedAtProvision }));
  checks.check('start while the slot is held: the daemon waits 20 s, then gives up', () => {
    const entry = find(part, 'start while the slot is held');
    const seen = expectError(entry, { exit: -1, code: 'backend_unavailable', message: MESSAGES.daemonBusy });
    expect(entry.ms >= 19_000, `it gave up after ${seconds(entry.ms)}`);
    return `${seen} (after ${seconds(entry.ms)})`;
  });
  checks.check('stop before start: already_stopped', () =>
    expectError(find(part, 'stop before start'), { exit: 1, code: 'already_stopped', message: /is not started$/ }));
  checks.check('deprovision: exit 0', () => {
    const entry = find(part, 'deprovision');
    const result = resultOf(entry);
    expect(entry.code === 0 && result && Object.keys(result).length === 0, `exit ${entry.code}: ${shorten(entry.stdout.trim())}`);
    return 'exit 0, {"result":{}}';
  });
  checks.check('deprovision again: not_provisioned', () =>
    expectError(find(part, 'deprovision again'), { exit: 1, code: 'not_provisioned', message: /is not provisioned$/ }));
  checks.check('start after deprovision: not_provisioned', () =>
    expectError(find(part, 'start after deprovision'), { exit: 1, code: 'not_provisioned', message: /is not provisioned$/ }));
}

function evaluateRun(part, checks, record) {
  if (!record.host.windowsSandbox) {
    checks.skip('run: one disposable VM', 'Windows Sandbox is not installed here');
    return;
  }
  if (part.blocked) {
    checks.check('run: no Windows Sandbox runs before the VM part', () => { throw new Error(part.blocked); });
    return;
  }
  const entry = find(part, 'run');
  checks.check('run: the probe ran in a disposable VM and exited 0', () => {
    const error = errorOf(entry);
    expect(entry.code === 0, `exit ${entry.code}${error ? `, ${error.code}: ${shorten(error.message)}${error.extended_error ? ` (${shorten(error.extended_error, 200)})` : ''}` : ''}`);
    return `exit 0 after ${seconds(entry.ms)}, from the start of wxc-exec to its exit`;
  });
  if (entry.code === 0) checkProbe(checks, 'run', entry, part.hostFiles, record.host.windows);
  checkTeardown(checks, 'run', part.after);
}

function evaluateLifecycle(part, checks, record) {
  if (!record.host.windowsSandbox) {
    checks.skip('lifecycle: one VM, phase by phase', 'Windows Sandbox is not installed here');
    return;
  }
  if (part.blocked) {
    checks.check('lifecycle: no Windows Sandbox runs before the VM part', () => { throw new Error(part.blocked); });
    return;
  }
  if (part.notRunning) {
    checks.check('lifecycle: the sandbox given with --sandbox runs', () => { throw new Error(part.notRunning); });
    return;
  }
  let id = part.attached;
  if (id) {
    checks.note('lifecycle: provision and start', `not run by verify: it was given ${id}, which you provisioned and started (--sandbox)`);
  } else {
    id = resultOf(part.steps.find(({ label }) => label === 'provision'))?.sandboxId;
    checks.check('lifecycle: provision returns a sandbox ID', () => {
      expect(/^wsb:[0-9a-f]{8}$/.test(id ?? ''), 'no sandbox ID');
      return id;
    });
    if (!id) return;
  }
  const start = part.attached ? null : find(part, 'start');
  if (start) {
    checks.check('lifecycle: start boots the VM', () => {
      const error = errorOf(start);
      expect(start.code === 0, `exit ${start.code}${error ? `, ${error.code}: ${shorten(error.message)}` : ''}`);
      return `exit 0 after ${seconds(start.ms)}`;
    });
    if (start.code === 0 && start.outputHeldOpen) {
      checks.note('lifecycle: start exited, and its output stayed open', 'the daemon that runs the sandbox inherited wxc-exec\'s output pipes (WSB/state_aware.rs L515-L521); verify stopped reading 2 s after wxc-exec exited');
    }
  }
  if (part.startedByVerify) {
    checks.check('lifecycle: start again: already_started', () => {
      throw new Error(`exit 0: ${id} did not run, so start started it (WSB/state_aware.rs L688-L707); verify stopped and deprovisioned it`);
    });
  } else if (!start || start.code === 0) {
    checks.check('lifecycle: start again: already_started', () =>
      expectError(find(part, 'start again'), { exit: 1, code: 'already_started', message: new RegExp(`^sandbox ${id} is already started$`) }));
  }
  // With --sandbox, verify touches the sandbox only after start has answered already_started.
  if (part.attached && !part.startedByVerify && !part.steps.some(({ label }) => label === 'exec probe.cmd')) return;
  if (part.steps.some(({ label }) => label === 'exec probe.cmd')) {
    const probe = find(part, 'exec probe.cmd');
    checks.check('lifecycle: exec runs the probe', () => {
      expect(probe.code === 0, `exit ${probe.code}`);
      return `exit 0 after ${seconds(probe.ms)}`;
    });
    if (probe.code === 0) checkProbe(checks, 'lifecycle', probe, part.hostFiles, record.host.windows);
    const guest = probeFacts(probe.stdout).get('computer')?.[0];
    checks.check('lifecycle: an exec writes a note on the guest\'s own disk', () => {
      const entry = find(part, 'exec note');
      expect(entry.code === 0, `exit ${entry.code}`);
      expect(lines(entry.stdout)[0] === guest, `hostname ${lines(entry.stdout)[0]}, the probe saw ${guest}`);
      return `exit 0 on ${guest}; C:\\Users\\Public\\mxc-lab-note.txt`;
    });
    checks.check('lifecycle: a one-shot run meanwhile is busy and starts no second VM', () => expectBusy(find(part, 'one-shot run while the sandbox runs')));
    checks.note('lifecycle: the busy message', 'it says the running sandbox "was not started by a disposable MXC run": true, an MXC lifecycle started it (error.rs L38-L44)');
    checks.check('lifecycle: a second sandbox cannot start while the first runs', () => {
      const entry = find(part, 'start the second sandbox');
      const seen = expectError(entry, { exit: -1, code: 'backend_unavailable', message: MESSAGES.secondSandbox });
      const named = errorOf(entry).message.match(MESSAGES.secondSandbox)[1];
      expect(named === id, `the message names ${named}, not ${id}`);
      expect(entry.ms < 10_000, `it took ${seconds(entry.ms)}`);
      expect(find(part, 'deprovision the second sandbox').code === 0, 'the second sandbox was not deprovisioned');
      return `${seen} (after ${seconds(entry.ms)}); the second sandbox was deprovisioned`;
    });
    checks.check('lifecycle: the next exec finds the note: the same VM, with its disk', () => {
      const entry = find(part, 'exec note-read');
      expect(entry.code === 0, `exit ${entry.code}`);
      const [hostname, note] = lines(entry.stdout);
      expect(hostname === guest && note === NOTE_TEXT, `printed ${JSON.stringify(lines(entry.stdout))}`);
      return `exit 0: ${hostname}, "${note}"`;
    });
    checks.check('lifecycle: exec returns the exit code of the command', () => {
      const entry = find(part, 'exec exit 7');
      expect(entry.code === 7, `exit ${entry.code}`);
      return 'exit 7';
    });
    checks.check('lifecycle: exec past process.timeout: the guest ends the command, and exec fails', () => {
      const entry = find(part, 'exec past its timeout');
      const seen = expectError(entry, { exit: -1, code: 'backend_error', message: MESSAGES.timedOut });
      expect(entry.ms >= 5_000 && entry.ms < 60_000, `it took ${seconds(entry.ms)}`);
      return `${seen} (after ${seconds(entry.ms)})`;
    });
    checks.check('lifecycle: the sandbox still runs after the timeout', () => {
      const entry = find(part, 'exec note-read after the timeout');
      expect(entry.code === 0 && lines(entry.stdout)[1] === NOTE_TEXT, `exit ${entry.code}: ${JSON.stringify(lines(entry.stdout))}`);
      return 'exit 0, the note is still there';
    });
    checks.check('lifecycle: exec with a network section is refused: the policy is fixed at provision', () =>
      expectError(find(part, 'exec with a network section'), { exit: 1, code: 'policy_validation', message: MESSAGES.fixedAtProvision }));
    const stop = find(part, 'stop');
    checks.check('lifecycle: stop shuts the VM down', () => {
      const result = resultOf(stop);
      expect(stop.code === 0 && result && Object.keys(result).length === 0, `exit ${stop.code}: ${shorten(`${stop.stdout} ${stop.stderr}`.trim())}`);
      return `exit 0, {"result":{}} after ${seconds(stop.ms)}`;
    });
    checks.check('lifecycle: exec after stop: not_started', () =>
      expectError(find(part, 'exec after stop'), { exit: 1, code: 'not_started', message: /is not started$/ }));
    checks.check('lifecycle: stop again: already_stopped, "is already stopped"', () =>
      expectError(find(part, 'stop again'), { exit: 1, code: 'already_stopped', message: /is already stopped$/ }));
    const stopAgain = part.steps.find(({ label }) => label === 'stop again');
    if (/is already stopped$/.test(errorOf(stopAgain ?? {})?.message ?? '')) {
      checks.note('lifecycle: the state after stop', 'Stopped (WSB/state_aware.rs L923, L896-L902), not Provisioned as windows-sandbox-reference.md L211-L212 says; a stop of a provisioned sandbox answers "is not started" instead (L904-L919), as in the refuse part');
    }
  }
  checks.check('lifecycle: deprovision', () => {
    const entry = find(part, 'deprovision');
    const result = resultOf(entry);
    expect(entry.code === 0 && result && Object.keys(result).length === 0, `exit ${entry.code}: ${shorten(entry.stdout.trim())}`);
    return 'exit 0, {"result":{}}';
  });
  checkTeardown(checks, 'lifecycle', part.after);
}

const COLLECT = { refuse: collectRefuse, run: collectRun, lifecycle: collectLifecycle };
const EVALUATE = { refuse: evaluateRefuse, run: evaluateRun, lifecycle: evaluateLifecycle };

let record;
if (options.replay) {
  record = JSON.parse(readFileSync(path.join(options.replay, 'record.json'), 'utf8'));
} else {
  if (process.platform !== 'win32') {
    console.log('L400-07 runs on Windows only; there is nothing to verify on this host.');
    process.exit(0);
  }
  wxc = findExecutor('wxc-exec');
  if (!wxc) {
    console.error('wxc-exec.exe was not found. Add its folder to PATH, or set MXC_EXECUTOR to its full path.');
    process.exit(1);
  }
  const missing = COMPANIONS.filter((name) => !existsSync(path.join(path.dirname(wxc), name)));
  if (missing.length) {
    console.error(`wxc-exec needs ${missing.join(' and ')} in its folder (${path.dirname(wxc)}).`);
    process.exit(1);
  }
  const ver = spawnSync('cmd.exe', ['/d', '/c', 'ver'], { encoding: 'utf8', windowsHide: true });
  record = {
    createdAt: new Date().toISOString(),
    host: { description: hostDescription(), windows: (ver.stdout ?? '').trim(), windowsSandbox: windowsSandboxInstalled() },
    wxcExec: fileVersion(wxc),
    options: { parts, pauseBeforeStop: options['pause-before-stop'] },
    parts: {},
  };
  const { created } = setupWorkspace();
  // Ctrl+C ends verify at once. The wxc-exec of a VM step is detached and goes on with its step; a
  // lifecycle sandbox runs until stop or deprovision, so verify shows how to remove the ones it left.
  process.on('SIGINT', () => {
    console.log(`\n\nStopped with Ctrl+C.${runningDetached ? ' The wxc-exec of the step that was running is detached and goes on with that step.' : ''}`);
    for (const id of openSandboxes) {
      console.log(`${id} may still be provisioned or running. This command waits for a start that is still running, stops the sandbox if it runs, and removes it:`);
      console.log(`  & "${wxc}" --experimental --operation deprovision --container-id ${id} "${config('session.deprovision.json')}"`);
    }
    if (created && !options.keep) console.log(`${LAB_DIR} stays; node lab.mjs clean removes it.`);
    process.exit(130);
  });
  try {
    for (const name of parts) {
      console.log(`\n${name}:`);
      if (name !== 'refuse' && !record.host.windowsSandbox) {
        console.log('  skipped: Windows Sandbox is not installed here');
        record.parts[name] = { steps: [] };
        continue;
      }
      record.parts[name] = await COLLECT[name]();
    }
  } finally {
    // A folder that is still in use stays, and verify says so: a failed clean never loses the record or the
    // checks. On the PC used for this guide, a lifecycle sandbox's mapped folders stayed in use after
    // deprovision, while the VM's processes still ran.
    if (created && !options.keep) {
      let cleaned;
      try {
        cleaned = cleanWorkspace();
      } catch (error) {
        cleaned = { inUse: true, text: `kept ${LAB_DIR}: ${error.message}` };
      }
      if (cleaned.inUse) {
        record.workspaceKept = redact(cleaned.text);
        console.log(`\n${record.workspaceKept}`);
      }
    }
  }
  if (options.save) {
    mkdirSync(options.save, { recursive: true });
    writeFileSync(path.join(options.save, 'record.json'), `${JSON.stringify(record, null, 2)}\n`);
  }
}

const checks = new Checks(`L400-07 verification${options.replay ? ' (replay)' : ''}: ${record.host.description}, wxc-exec ${record.wxcExec ?? '(version unknown)'}, Windows Sandbox ${record.host.windowsSandbox ? 'installed' : 'not installed'}`);
for (const [name, part] of Object.entries(record.parts)) EVALUATE[name](part, checks, record);
if (record.workspaceKept) checks.note(`${LAB_DIR} at the end`, record.workspaceKept);
process.exit(checks.report());
