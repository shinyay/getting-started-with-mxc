// Verifies lab L200-03 on Windows: publishes UiProbe, runs it on the host and under each UI policy
// with wxc-exec, and checks what each setting allows and denies, with the reason for each denial.
//
// Usage: node verify.mjs [--keep] [--no-build]
//   Publishes UiProbe to C:\mxc-ui\bin with the .NET SDK (8 or later) unless --no-build is given.
//   If C:\mxc-ui did not exist, the script removes it at the end unless --keep is given.
//   wxc-exec.exe must be on PATH, or set MXC_EXECUTOR to its full path.
//   The script replaces the text on your clipboard with the lab's text.

import { spawn } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { Checks, expect, expectRun, findExecutor, findOnPath, hostDescription, mxcError, run } from '../_shared/verify.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const config = (name) => path.join(here, 'configs', name);
const labRoot = 'C:\\mxc-ui';
const probe = path.join(labRoot, 'bin', 'UiProbe.exe');

if (process.platform !== 'win32') {
  console.log('L200-03 runs on Windows only; there is nothing to verify on this host.');
  process.exit(0);
}

const wxc = findExecutor('wxc-exec');
if (!wxc) {
  console.error('wxc-exec.exe was not found. Add its folder to PATH, or set MXC_EXECUTOR to its full path.');
  process.exit(1);
}

const keep = process.argv.includes('--keep');
const created = !existsSync(labRoot);
if (!process.argv.includes('--no-build')) {
  const dotnet = findOnPath('dotnet');
  if (!dotnet) {
    console.error('dotnet was not found. Install the .NET SDK 8 or later, or publish UiProbe yourself and add --no-build.');
    process.exit(1);
  }
  const built = run(dotnet, ['publish', path.join(here, 'uiprobe'), '-c', 'Release', '-o', path.dirname(probe), '--nologo'], { timeoutMs: 600_000 });
  if (built.code !== 0) {
    console.error(`dotnet publish failed (exit ${built.code}):\n${built.stdout}${built.stderr}`);
    process.exit(1);
  }
}
if (!existsSync(probe)) {
  console.error(`${probe} was not found. Publish UiProbe as in step 2 of the lab.`);
  process.exit(1);
}
console.log('This script replaces the text on your clipboard.');

const version = run('powershell.exe', ['-NoProfile', '-Command', `(Get-Item -LiteralPath '${wxc}').VersionInfo.ProductVersion`]);
const checks = new Checks(`L200-03 verification: ${hostDescription()}, wxc-exec ${version.stdout.trim() || '(version unknown)'}`);

// UiProbe prints its result as the last line of JSON that starts with {"op".
function withResult(finished) {
  const line = finished.stdout.split(/\r?\n/).map((text) => text.trim()).filter((text) => text.startsWith('{"op"')).at(-1);
  return { ...finished, json: line ? JSON.parse(line) : null };
}
const onHost = (op, ...args) => withResult(run(probe, [op, ...args]));
const inBox = (name, op, ...args) => withResult(run(wxc, [config(name), '--', probe, op, ...args]));

/** Describes a UiProbe result: ok, or the step that failed and why. */
function describe(result) {
  const json = result.json;
  if (!json) return `exit ${result.code}, no result line`;
  if (json.ok) return 'ok';
  const reason = json.error !== undefined ? `error ${json.error}${json.errorName ? ` ${json.errorName}` : ''}` : json.detail;
  return `${json.step ?? json.op}: ${reason}`;
}

function expectOk(result) {
  expect(result.json?.ok === true, describe(result));
}

function expectDenied(result, step, error) {
  expect(result.json?.ok === false, `expected a denial, got ${describe(result)}`);
  expect(result.json.step === step, `expected a denial at ${step}, got ${describe(result)}`);
  if (error !== undefined) expect(result.json.error === error, `expected error ${error}, got ${describe(result)}`);
  return describe(result);
}

// Keeps a global atom and a hidden window named `name` on the host until stop() is called. The window
// reports every mouse input that UiProbe inject tagged, so arrived(tag) tells whether an injection
// reached this session; your own mouse input carries no tag.
async function hold(name) {
  const child = spawn(probe, ['hold', name], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  const lines = [];
  const tags = new Set();
  const waiting = new Set();
  const exited = new Promise((resolve) => child.on('exit', resolve));
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('hold did not start within 30 s')), 30_000);
    createInterface({ input: child.stdout }).on('line', (line) => {
      lines.push(line);
      const json = JSON.parse(line);
      if (json.input !== undefined) tags.add(json.input);
      for (const wake of waiting) wake();
      if (lines.length === 1) {
        clearTimeout(timer);
        resolve(json);
      }
    });
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
  const info = await ready;
  return {
    info,
    arrived: (tag) => tags.has(tag),
    // Resolves to true when the window reports `tag`, or to false after `timeoutMs`.
    waitFor(tag, timeoutMs = 5_000) {
      if (tags.has(tag)) return Promise.resolve(true);
      return new Promise((resolve) => {
        const wake = () => {
          if (!tags.has(tag)) return;
          waiting.delete(wake);
          clearTimeout(timer);
          resolve(true);
        };
        const timer = setTimeout(() => {
          waiting.delete(wake);
          resolve(false);
        }, timeoutMs);
        waiting.add(wake);
      });
    },
    async stop() {
      child.stdin.end();
      const timer = setTimeout(() => child.kill(), 10_000);
      await exited;
      clearTimeout(timer);
      return lines.length > 1 ? JSON.parse(lines.at(-1)) : null;
    },
  };
}

checks.check('--probe: this host can enforce every UI restriction', () => {
  const probed = run(wxc, ['--probe']);
  expectRun(probed, { code: 0 });
  const capabilities = JSON.parse(probed.stdout).probes?.uiCapabilities ?? {};
  const names = Object.keys(capabilities);
  const missing = names.filter((name) => capabilities[name] !== true);
  expect(names.length === 10 && missing.length === 0, `uiCapabilities: ${JSON.stringify(capabilities)}`);
  return 'all 10 uiCapabilities are true';
});

checks.check('On the host: UiProbe runs outside an AppContainer', () => {
  const info = onHost('info');
  expectOk(info);
  expect(info.json.appContainer === false, `appContainer is ${info.json.appContainer}`);
  return `${info.json.windowStation}\\${info.json.desktop}, ${info.json.integrity} integrity, appContainer false`;
});

// No ui section: the defaults, starting with disable: true.
checks.check('Denied: with no ui section, UiProbe cannot start (0xC0000142)', () => {
  const finished = run(wxc, [config('no-ui.json')]);
  expect(finished.code !== null && finished.code >>> 0 === 0xC0000142, `expected exit 0xC0000142, got ${finished.code}`);
  expect(/STATUS_DLL_INIT_FAILED \(0xC0000142\)/.test(finished.stderr), 'stderr does not explain STATUS_DLL_INIT_FAILED');
  const error = mxcError(finished.stderr);
  expect(error?.code === 'backend_error', `error code is ${error?.code ?? 'missing'}`);
  return `exit ${finished.code} (0xC0000142), {"error":{"code":"backend_error",…}} on stderr`;
});

checks.check('Allowed: with no ui section, a console command runs', () =>
  expectRun(run(wxc, [config('no-ui.json'), '--', 'cmd.exe', '/c', 'echo console only']), { code: 0, stdout: /console only/ }));

// ui.disable: false, and every other setting at its default.
checks.check('Allowed: with ui.disable false, UiProbe starts, in an AppContainer at Low integrity', () => {
  const info = inBox('gui.json', 'info');
  expectOk(info);
  expect(info.json.appContainer === true, `appContainer is ${info.json.appContainer}`);
  expect(info.json.integrity === 'Low', `integrity is ${info.json.integrity}`);
  return `${info.json.windowStation}\\${info.json.desktop}, Low integrity, appContainer true`;
});

checks.check('Allowed: create a window of its own', () => {
  expectOk(inBox('gui.json', 'window'));
  return 'ok';
});

const hostText = `mxc-l200-03-host-${process.pid}`;
const boxText = `mxc-l200-03-box-${process.pid}`;
const hostWrite = onHost('clipboard-write', hostText);
if (hostWrite.json?.ok !== true) {
  checks.skip('Denied by default: read and write the clipboard', `the host itself cannot write the clipboard: ${describe(hostWrite)}`);
} else {
  checks.check('Denied by default: read the clipboard', () => {
    const seen = expectDenied(inBox('gui.json', 'clipboard-read'), 'OpenClipboard', 5);
    const back = onHost('clipboard-read');
    expect(back.json?.text === hostText, `on the host: ${describe(back)}`);
    return `${seen}; on the host: ok`;
  });
  checks.check('Denied by default: write the clipboard', () => {
    const seen = expectDenied(inBox('gui.json', 'clipboard-write', boxText), 'OpenClipboard', 5);
    const back = onHost('clipboard-read');
    expect(back.json?.text === hostText, `the clipboard changed: ${back.json?.text ?? describe(back)}`);
    return `${seen}; the clipboard still holds the host's text`;
  });
}

const settings = [
  ['desktop', 'create a desktop', 'CreateDesktop', 5],
  ['sysparam', 'change a system parameter', 'SystemParametersInfo(SPI_SETMOUSEHOVERTIME)', 5],
  ['display', 'test a display mode', 'ChangeDisplaySettingsEx(CDS_TEST)', undefined],
  ['ime', 'use the IME', 'ImmGetContext', undefined],
];
const hostSettings = {};
for (const [op, label, step, error] of settings) {
  hostSettings[op] = onHost(op);
  if (hostSettings[op].json?.ok !== true) {
    checks.skip(`Denied by default: ${label}`, `fails on the host too: ${describe(hostSettings[op])}`);
    continue;
  }
  checks.check(`Denied by default: ${label}`, () => `${expectDenied(inBox('gui.json', op), step, error)}; on the host: ok`);
}

if (hostSettings.ime.json?.ok === true) {
  checks.check('Allowed: the IME with processContainer.ui.ime true', () => {
    const result = inBox('ime.json', 'ime');
    expectOk(result);
    return 'input context present';
  });
}

// Isolation: the global atom table and the windows of other processes. The same window then shows
// which injected input reaches this session.
const name = `mxc-l200-03-${process.pid}`;
let holder;
try {
  holder = await hold(name);
} catch (error) {
  checks.skip('isolation and injection checks', `UiProbe hold did not start on the host: ${error.message}`);
}
let hostPosts = 0;
if (holder) {
  const hostAtom = onHost('atom-find', name);
  const hostWindow = onHost('window-find', name);
  hostPosts = hostWindow.json?.ok === true ? 1 : 0;
  if (hostAtom.json?.ok !== true || hostWindow.json?.ok !== true) {
    checks.skip('isolation checks', `on the host: atom-find ${describe(hostAtom)}, window-find ${describe(hostWindow)}`);
  } else {
    const cases = [
      ['gui.json', 'container', false, false],
      ['isolation-handles.json', 'handles', true, false],
      ['isolation-atoms.json', 'atoms', false, true],
      ['isolation-desktop.json', 'desktop', true, true],
    ];
    for (const [file, isolation, atomShared, windowVisible] of cases) {
      checks.check(`isolation "${isolation}": the global atom table is ${atomShared ? 'shared' : 'private'}`, () => {
        const found = inBox(file, 'atom-find', name);
        if (!atomShared) return `${expectDenied(found, 'GlobalFindAtom', 2)}; on the host: found`;
        expectOk(found);
        expect(found.json.atom === hostAtom.json.atom, `found atom ${found.json.atom}, the host's is ${hostAtom.json.atom}`);
        return `found the host's atom ${found.json.atom}`;
      });
      checks.check(`isolation "${isolation}": the host's window is ${windowVisible ? 'visible, but its messages are blocked' : 'hidden'}`, () => {
        const found = inBox(file, 'window-find', name);
        if (!windowVisible) {
          const seen = expectDenied(found, 'PostMessage', 1400);
          expect(found.json.ownerPid === 0, `owner PID is ${found.json.ownerPid}`);
          return `owner PID 0; ${seen}`;
        }
        const seen = expectDenied(found, 'PostMessage', 5);
        expect(found.json.ownerPid === holder.info.pid, `owner PID is ${found.json.ownerPid}, the holder's is ${holder.info.pid}`);
        return `owner PID ${found.json.ownerPid}; ${seen}`;
      });
    }
  }
}

// Input injection. Each injection carries a tag, and the window of hold reports the tags that reach
// this session. The tags differ from run to run, so two runs at the same time do not mix.
const firstTag = 1 + (process.pid % 6_000) * 10;
const tags = { control: firstTag, box: firstTag + 1, sentinel: firstTag + 2, relaxed: firstTag + 3, relaxedSentinel: firstTag + 4 };

// Injects `tag` from the container, then `sentinel` from the host. Windows handles input in order,
// so once the sentinel has arrived, the container's input would have arrived before it.
async function injectFromBox(file, tag, sentinel) {
  const result = inBox(file, 'inject', String(tag));
  const sent = onHost('inject', String(sentinel));
  const sentinelArrived = sent.json?.ok === true && (await holder.waitFor(sentinel));
  return { result, sentinelArrived, arrived: holder.arrived(tag) };
}

let injectionWorks = false;
if (holder) {
  const control = onHost('inject', String(tags.control));
  injectionWorks = control.json?.ok === true && (await holder.waitFor(tags.control));
  checks.check('Control: input that the host injects reaches the session', () => {
    expect(injectionWorks, `on the host: ${describe(control)}; tag ${tags.control} did not arrive within 5 s`);
    return `SendInput returned 1; the hold window got tag ${tags.control}`;
  });
  if (injectionWorks) {
    const boxed = await injectFromBox('gui.json', tags.box, tags.sentinel);
    checks.check('Denied by default: inject input (SendInput returns 1, nothing arrives)', () => {
      expect(boxed.result.json?.ok === true && boxed.result.json.sent === 1, `in the container: ${describe(boxed.result)}`);
      expect(boxed.sentinelArrived, `the host's tag ${tags.sentinel} did not arrive within 5 s`);
      expect(!boxed.arrived, `the container's tag ${tags.box} arrived`);
      return `SendInput returned 1; the host's next tag ${tags.sentinel} arrived, the container's tag ${tags.box} did not`;
    });
  }
}

// Everything allowed in the policy: what Windows still denies is outside the policy, so the script
// notes it instead of checking it.
checks.check('Relaxed: with every UI setting allowed, UiProbe still runs in an AppContainer at Low integrity', () => {
  const info = inBox('relaxed.json', 'info');
  expectOk(info);
  expect(info.json.appContainer === true && info.json.integrity === 'Low', `appContainer ${info.json.appContainer}, ${info.json.integrity} integrity`);
  return 'appContainer true, Low integrity';
});
for (const [op, label, args] of [
  ['clipboard-read', 'read the clipboard', []],
  ['clipboard-write', 'write the clipboard', [boxText]],
  ['inject', 'inject input', []],
  ['desktop', 'create a desktop', []],
  ['sysparam', 'change a system parameter', []],
  ['display', 'test a display mode', []],
]) {
  if (op !== 'inject') {
    const result = inBox('relaxed.json', op, ...args);
    checks.note(`Relaxed: ${label}`, result.json?.ok === true ? 'allowed' : `still denied: ${describe(result)}`);
  } else if (injectionWorks) {
    const relaxed = await injectFromBox('relaxed.json', tags.relaxed, tags.relaxedSentinel);
    let outcome;
    if (relaxed.result.json?.ok !== true) outcome = `failed: ${describe(relaxed.result)}`;
    else if (relaxed.arrived) outcome = `allowed: tag ${tags.relaxed} arrived`;
    else if (!relaxed.sentinelArrived) outcome = `unknown: the host's tag ${tags.relaxedSentinel} did not arrive within 5 s`;
    else outcome = `still dropped: SendInput returned ${relaxed.result.json.sent}, but tag ${tags.relaxed} did not arrive`;
    checks.note(`Relaxed: ${label}`, outcome);
  }
}

if (holder) {
  const final = await holder.stop();
  checks.check('No message from the container reached the host window', () => {
    expect(final?.received === hostPosts, `the window received ${final?.received} message(s); the host posted ${hostPosts}`);
    return `received ${final.received}, from the host`;
  });
}

// Requests that MXC refuses before anything runs.
checks.check('Refused: the flat ui layout of UIPolicy_Schema.md (malformed_request)', () => {
  const refused = run(wxc, [config('flat-ui.invalid.json')]);
  expectRun(refused, { code: 1 });
  const error = mxcError(refused.stderr);
  expect(error?.code === 'malformed_request', `error code is ${error?.code ?? 'missing'}`);
  expect(/unknown field `isolation`/.test(error.message), `message: ${error.message}`);
  return 'exit 1, unknown field `isolation`, expected one of `disable`, `clipboard`, `injection`';
});

const wslcName = 'Refused: a ui section on WSLc (policy_validation)';
const wslc = run(wxc, [config('wslc-ui.json')]);
const wslcError = mxcError(wslc.stderr);
if (wslc.code !== 0 && wslcError && wslcError.code !== 'policy_validation') {
  checks.skip(wslcName, `WSLc refused the request for another reason: ${wslcError.code}: ${wslcError.message}`);
} else {
  checks.check(wslcName, () => {
    expect(wslcError?.code === 'policy_validation', `exit ${wslc.code}, error code ${wslcError?.code ?? 'missing'}`);
    expect(/the ui section is not supported/.test(wslcError.message), `message: ${wslcError.message}`);
    return 'exit 1, "WSLc: the ui section is not supported…"';
  });
}

if (created && !keep) rmSync(labRoot, { recursive: true, force: true });
process.exit(checks.report());
