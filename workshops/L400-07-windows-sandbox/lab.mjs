#!/usr/bin/env node
// Helpers for lab L400-07 (Windows Sandbox, an experimental backend of MXC v1.3.0).
//
//   node lab.mjs setup      copies the lab's files folder to C:\mxc-lab-wsb (inputs and secret) and creates
//                           the out folder
//   node lab.mjs check      shows whether this PC can run the lab: Windows Sandbox installed, no sandbox
//                           running, wxc-exec and its two Windows Sandbox programs, and what the guest sees
//                           of wxc-exec's folder
//   node lab.mjs hold-slot  holds the host's Windows Sandbox slot, the named mutex Local\wxc-wsb-vm, until
//                           you press Enter, so that no MXC run can start a VM meanwhile (after Ctrl+C, it
//                           keeps the slot 25 s longer)
//   node lab.mjs clean      removes C:\mxc-lab-wsb if setup created it; while a folder is still in use, it
//                           keeps the folder, says so and exits with 1
//
// Only MXC uses the mutex: holding it stops MXC runs, not Windows Sandbox started in other ways.

import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findExecutor } from '../_shared/verify.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

export const LAB_DIR = 'C:\\mxc-lab-wsb';
// The mutex that MXC's one-shot runs (5 s wait) and lifecycle daemons (20 s wait) take before they start
// a VM: src/mxc-sdk/src/backends/windows_sandbox/lifecycle/control_plane/os.rs L21 in microsoft/mxc v1.3.0.
export const SLOT_MUTEX = 'Local\\wxc-wsb-vm';
// The two programs that wxc-exec needs next to it for this backend.
export const COMPANIONS = ['wxc-windows-sandbox-daemon.exe', 'wxc-windows-sandbox-guest.exe'];
const MARKER = '.created-by-l400-07';
// The files that setup copies from the lab's files folder. (Lab folders named workspace are git-ignored.)
const LAB_FILES = [['inputs', 'hello.txt'], ['inputs', 'probe.cmd'], ['secret', 'token.txt']];

/** Whether Windows Sandbox is installed: MXC looks for WindowsSandbox.exe in the system folder. */
export function windowsSandboxInstalled() {
  return existsSync(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsSandbox.exe'));
}

/** The running processes, from tasklist: { name, pid }. */
function processes() {
  const listed = spawnSync('tasklist', ['/fo', 'csv', '/nh'], { encoding: 'utf8', windowsHide: true });
  return (listed.stdout ?? '').split(/\r?\n/).map((line) => line.match(/^"([^"]+)","(\d+)"/)).filter(Boolean)
    .map(([, name, pid]) => ({ name, pid: Number(pid) }));
}

/**
 * Windows Sandbox processes. MXC refuses to start a VM while a process whose name starts with
 * WindowsSandbox runs and it cannot prove that it started it (teardown.rs L22, L118-L158 and L529),
 * whoever started it. wsb.exe is listed too. vmmemWindowsSandbox, the memory of a VM, is listed apart:
 * its name does not start with WindowsSandbox, so MXC does not count it.
 */
export function sandboxProcesses() {
  const all = processes();
  return {
    sandbox: all.filter(({ name }) => /^windowssandbox/i.test(name) || /^wsb\.exe$/i.test(name)),
    memory: all.filter(({ name }) => /^vmmemwindowssandbox/i.test(name)),
  };
}

/**
 * Holds the host's Windows Sandbox slot, so that every MXC run that would start a VM fails Busy instead.
 * The holder, a PowerShell process, waits up to 30 s for the slot, for example while the holder of a
 * verify that was stopped still holds it.
 *
 * Node.js puts the processes that it starts in a job object that ends them when it exits, but lets
 * their own children leave the job (JOB_OBJECT_LIMIT_SILENT_BREAKAWAY_OK). So the helper that this
 * function starts starts the holder, and passes lines between them. An empty line releases the slot. If
 * the holder's input ends instead, because the program that holds the slot was stopped (with Ctrl+C, for
 * example), the holder keeps the slot 25 s longer: a lifecycle start that the program sent waits 20 s for
 * the slot (bin/windows_sandbox_daemon/main.rs L34 and L108), and must give up rather than start a VM.
 * If the holder ends, the helper ends too, so alive() tells whether the slot is held. If the holder
 * ends without releasing the mutex, Windows marks it abandoned and MXC takes it over (os.rs L322-L326).
 * (A helper started detached could not do it: Windows PowerShell without a console ran nothing.)
 * @returns {Promise<{ held: boolean, answer: string, alive: () => boolean, release: () => Promise<void> }>}
 */
export async function holdSlot() {
  const holder = [
    "$ProgressPreference = 'SilentlyContinue'",
    `$m = [System.Threading.Mutex]::new($false, '${SLOT_MUTEX}')`,
    'try { $got = $m.WaitOne(30000) } catch [System.Threading.AbandonedMutexException] { $got = $true }',
    "if (-not $got) { 'busy'; exit 3 }",
    "'held'",
    'if ($null -eq [Console]::In.ReadLine()) { Start-Sleep -Seconds 25 }',
    "$m.ReleaseMutex(); $m.Dispose(); 'released'",
  ].join('\n');
  const encode = (text) => Buffer.from(text, 'utf16le').toString('base64');
  const script = [
    "$ProgressPreference = 'SilentlyContinue'",
    `$psi = [System.Diagnostics.ProcessStartInfo]::new("$PSHOME\\powershell.exe", '-NoProfile -NonInteractive -EncodedCommand ${encode(holder)}')`,
    '$psi.UseShellExecute = $false; $psi.CreateNoWindow = $true',
    '$psi.RedirectStandardInput = $true; $psi.RedirectStandardOutput = $true',
    '$p = [System.Diagnostics.Process]::Start($psi)',
    '$answer = $p.StandardOutput.ReadLine()',
    '$answer',
    "if ($answer -ne 'held') { $p.WaitForExit(); exit 3 }",
    '$read = [System.IO.StreamReader]::new([Console]::OpenStandardInput()).ReadLineAsync()',
    'while (-not $read.IsCompleted -and -not $p.HasExited) { Start-Sleep -Milliseconds 100 }',
    "if ($p.HasExited) { 'the holder ended'; exit 4 }",
    '$p.StandardInput.WriteLine()',
    '$p.StandardOutput.ReadToEnd().Trim()',
    '$p.WaitForExit()',
  ].join('\n');
  const helper = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encode(script)], {
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let answer = '';
  helper.stdout.on('data', (data) => { answer += data; });
  helper.stderr.on('data', (data) => { answer += data; });
  const exited = new Promise((resolve) => helper.on('close', resolve));
  const until = Date.now() + 45_000;
  while (Date.now() < until && !/held|busy/.test(answer) && helper.exitCode === null) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const held = /held/.test(answer);
  const release = async () => {
    if (helper.exitCode === null) helper.stdin.end('\n');
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 15_000))]);
  };
  if (!held) await release();
  return { held, answer: answer.trim().split(/\r?\n/)[0] ?? '', alive: () => helper.exitCode === null, release };
}

/** Copies the lab's files folder to C:\mxc-lab-wsb and empties the out folder. */
export function setupWorkspace() {
  const created = !existsSync(LAB_DIR);
  for (const folder of ['inputs', 'out', 'secret']) mkdirSync(path.join(LAB_DIR, folder), { recursive: true });
  if (created) writeFileSync(path.join(LAB_DIR, MARKER), 'Created by lab L400-07; node lab.mjs clean removes this folder.\n');
  for (const parts of LAB_FILES) copyFileSync(path.join(here, 'files', ...parts), path.join(LAB_DIR, ...parts));
  rmSync(path.join(LAB_DIR, 'out', 'result.txt'), { force: true });
  return { created };
}

/**
 * Removes C:\mxc-lab-wsb if setup created it, and otherwise only the file that the probe writes. Returns what
 * it did, and whether something that it had to remove was in use: on the PC used for this guide, the folders
 * that a lifecycle sandbox mapped stayed in use after deprovision, while the VM's processes still ran. The
 * marker goes last, so that a folder that stays keeps it, and a later clean removes the folder.
 */
export function cleanWorkspace() {
  const inUse = (error) => {
    if (!['EBUSY', 'EPERM', 'ENOTEMPTY'].includes(error.code)) throw error;
    return {
      inUse: true,
      text: `kept ${LAB_DIR}: ${error.path ?? LAB_DIR} is in use (${error.code}). After deprovision, the folders that a sandbox mapped can stay in use for some minutes; node lab.mjs clean removes the folder when node lab.mjs check no longer lists vmmemWindowsSandbox.`,
    };
  };
  try {
    if (existsSync(path.join(LAB_DIR, MARKER))) {
      for (const name of readdirSync(LAB_DIR)) if (name !== MARKER) rmSync(path.join(LAB_DIR, name), { recursive: true, force: true });
      rmSync(LAB_DIR, { recursive: true, force: true });
      return { inUse: false, text: 'removed C:\\mxc-lab-wsb' };
    }
    rmSync(path.join(LAB_DIR, 'out', 'result.txt'), { force: true });
  } catch (error) {
    return inUse(error);
  }
  return { inUse: false, text: existsSync(LAB_DIR) ? 'kept C:\\mxc-lab-wsb (setup did not create it); removed out\\result.txt' : 'nothing to remove' };
}

/** The version of an executable file, from its version resource. */
export function fileVersion(file) {
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `(Get-Item -LiteralPath '${file.replace(/'/g, "''")}').VersionInfo.ProductVersion`], {
    encoding: 'utf8',
    windowsHide: true,
  });
  return (result.stdout ?? '').trim() || null;
}

function check() {
  const lines = [];
  const installed = windowsSandboxInstalled();
  lines.push(`Windows Sandbox installed: ${installed ? 'yes' : 'no (enable the optional feature Containers-DisposableClientVM and restart; an administrator has to do it)'}`);
  const { sandbox, memory } = sandboxProcesses();
  const list = (found) => found.map(({ name, pid }) => `${name} (${pid})`).join(', ');
  lines.push(`Windows Sandbox running: ${sandbox.length ? `yes: ${list(sandbox)}. MXC will not start a VM until it ends.` : 'no'}`);
  if (memory.length) lines.push(`VM memory still held: ${list(memory)} (MXC does not count it)`);
  const wxc = findExecutor('wxc-exec');
  if (!wxc) {
    lines.push('wxc-exec: not found. Add its folder to PATH, or set MXC_EXECUTOR to its full path.');
  } else {
    lines.push(`wxc-exec: ${wxc} (${fileVersion(wxc) ?? 'version unknown'})`);
    const folder = path.dirname(wxc);
    for (const name of COMPANIONS) lines.push(`  ${name}: ${existsSync(path.join(folder, name)) ? 'present' : 'missing (copy it from the same release as wxc-exec)'}`);
    const entries = readdirSync(folder);
    lines.push(`  the guest sees this folder, read-only, as C:\\Sandbox-Guest: ${entries.length} ${entries.length === 1 ? 'entry' : 'entries'} (${entries.slice(0, 8).join(', ')}${entries.length > 8 ? ', …' : ''})`);
  }
  lines.push(`Lab folder: ${existsSync(LAB_DIR) ? `${LAB_DIR} (${readdirSync(LAB_DIR).filter((name) => name !== MARKER).join(', ')})` : `${LAB_DIR} does not exist; run node lab.mjs setup`}`);
  console.log(lines.join('\n'));
}

const main = path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url);
if (main) {
  const command = process.argv[2];
  if (process.platform !== 'win32') {
    console.error('Lab L400-07 runs on Windows only.');
    process.exit(1);
  }
  if (command === 'setup') {
    const { created } = setupWorkspace();
    console.log(`${created ? 'Created' : 'Updated'} ${LAB_DIR}: inputs\\hello.txt, inputs\\probe.cmd, secret\\token.txt and an empty out folder.`);
  } else if (command === 'check') {
    check();
  } else if (command === 'hold-slot') {
    const slot = await holdSlot();
    if (!slot.held) {
      console.error(`Could not hold the slot: ${slot.answer || 'no answer'}. An MXC run holds it now; try again when it ends.`);
      process.exit(1);
    }
    console.log(`Holding ${SLOT_MUTEX}: MXC runs that would start a Windows Sandbox VM now fail Busy. Press Enter to release it.`);
    process.stdin.once('data', async () => {
      await slot.release();
      console.log('Released.');
      process.exit(0);
    });
  } else if (command === 'clean') {
    const { inUse, text } = cleanWorkspace();
    console.log(text);
    if (inUse) process.exitCode = 1;
  } else {
    console.error('Usage: node lab.mjs setup | check | hold-slot | clean');
    process.exit(2);
  }
}
