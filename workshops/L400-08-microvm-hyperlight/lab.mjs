#!/usr/bin/env node
// Helpers for lab L400-08 (MicroVM and Hyperlight, experimental backends of MXC v1.3.0).
//
//   node lab.mjs setup             copies the lab's files folder to C:\mxc-lab-nvx (inputs and secret) and
//                                  creates the folders out, out\private and loop
//   node lab.mjs check             shows whether this PC can run the lab: Windows x64, a hypervisor, wxc-exec
//                                  and the NVX agent bundle beside it, the Hyperlight runtime, and the disk
//                                  space that the backends use
//   node lab.mjs proxy             runs an HTTP proxy on 127.0.0.1:47080 for configs\net-proxy.json until you
//                                  press Ctrl+C: it answers every request itself and prints what it was asked
//   node lab.mjs loopback <allow|deny>
//                                  runs wxc-exec with configs\loopback-<allow|deny>.json, and when the guest's
//                                  listener is ready, connects to 127.0.0.1:47443 on this PC three times
//   node lab.mjs clean             removes C:\mxc-lab-nvx if setup created it

import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';
import { fileURLToPath } from 'node:url';
import { findExecutor } from '../_shared/verify.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

export const LAB_DIR = 'C:\\mxc-lab-nvx';
export const PROXY_PORT = 47080;
export const LOOPBACK_PORT = 47443;
// The NVX agent bundle that wxc-exec needs in its folder for MicroVM: the x64 folder of the release zip
// has it (docs/backends/nvx/nvx.md L38-L46 in microsoft/mxc v1.3.0).
export const BUNDLE = 'aci-edge-sandboxes';
// Where the NVX agent keeps its images, templates and sandboxes (nvx.md L101-L104 and L270-L292), and where
// wxc-exec --setup-hyperlight installs the Hyperlight runtimes (the help of wxc-exec 1.3.0).
export const NVX_STATE = path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local'), 'Microsoft', 'MXC', 'nvx');
export const HYPERLIGHT_HOME = process.env.MXC_HYPERLIGHT_HOME
  ?? path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local'), 'mxc-hyperlight');
const MARKER = '.created-by-l400-08';
// The files that setup copies from the lab's files folder. (Lab folders named workspace are git-ignored.)
const LAB_FILES = [['inputs', 'hello.txt'], ['inputs', 'probe.sh'], ['secret', 'token.txt']];
const PRIVATE_TEXT = 'private to the host\n';

/** Copies the lab's files folder to C:\mxc-lab-nvx and empties the folders that the guests write to. */
export function setupWorkspace() {
  const created = !existsSync(LAB_DIR);
  for (const folder of ['inputs', 'out', 'secret', 'loop']) mkdirSync(path.join(LAB_DIR, folder), { recursive: true });
  if (created) writeFileSync(path.join(LAB_DIR, MARKER), 'Created by lab L400-08; node lab.mjs clean removes this folder.\n');
  for (const parts of LAB_FILES) copyFileSync(path.join(here, 'files', ...parts), path.join(LAB_DIR, ...parts));
  for (const file of [['inputs', 'new.txt'], ['out', 'result.txt'], ['out', 'hyperlight.txt'], ['loop', 'ready'], ['loop', 'stop']]) {
    rmSync(path.join(LAB_DIR, ...file), { force: true });
  }
  mkdirSync(path.join(LAB_DIR, 'out', 'private'), { recursive: true });
  writeFileSync(path.join(LAB_DIR, 'out', 'private', 'p.txt'), PRIVATE_TEXT);
  return { created };
}

/** Removes C:\mxc-lab-nvx if setup created it, and otherwise only the files that the guests write. */
export function cleanWorkspace() {
  if (existsSync(path.join(LAB_DIR, MARKER))) {
    rmSync(LAB_DIR, { recursive: true, force: true });
    return 'removed C:\\mxc-lab-nvx';
  }
  for (const file of [['inputs', 'new.txt'], ['out', 'result.txt'], ['out', 'hyperlight.txt'], ['loop', 'ready'], ['loop', 'stop']]) {
    rmSync(path.join(LAB_DIR, ...file), { force: true });
  }
  return existsSync(LAB_DIR) ? 'kept C:\\mxc-lab-nvx (setup did not create it); removed the files that the guests write' : 'nothing to remove';
}

/** The number of files under a folder and their size in bytes. */
export function folderSize(folder) {
  let files = 0;
  let bytes = 0;
  const walk = (dir) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        files += 1;
        try {
          bytes += statSync(full).size;
        } catch {
          // Removed meanwhile.
        }
      }
    }
  };
  walk(folder);
  return { files, bytes };
}

const mib = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MiB`;

/**
 * The disk space that the files under a folder take: their number, their size, and the bytes allocated to
 * them on the disk (GetCompressedFileSizeW). The NVX agent keeps sparse files of 64 GiB in its state
 * folder, which take almost no space, so the size of the files says little.
 */
export function diskUse(folder) {
  const script = [
    "Add-Type -Namespace Lab -Name Disk -MemberDefinition '[DllImport(\"kernel32.dll\", CharSet = CharSet.Unicode, SetLastError = true)] public static extern uint GetCompressedFileSizeW(string name, out uint high);'",
    '$files = 0; $size = [long]0; $allocated = [long]0',
    `Get-ChildItem -LiteralPath '${folder.replace(/'/g, "''")}' -Recurse -File -Force -ErrorAction SilentlyContinue | ForEach-Object {`,
    '  $files++; $size += $_.Length; $high = [uint32]0',
    '  $low = [Lab.Disk]::GetCompressedFileSizeW($_.FullName, [ref]$high)',
    '  if ($low -ne [uint32]::MaxValue) { $allocated += ([long]$high -shl 32) + $low }',
    '}',
    '"$files $size $allocated"',
  ].join('\n');
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const [files, size, allocated] = (result.stdout ?? '').trim().split(' ').map(Number);
  return Number.isFinite(allocated) ? { files, size, allocated } : null;
}

/** Whether Windows runs on a hypervisor (Win32_ComputerSystem.HypervisorPresent), as true, false or null. */
export function hypervisorPresent() {
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '(Get-CimInstance Win32_ComputerSystem).HypervisorPresent'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  const answer = (result.stdout ?? '').trim();
  return answer === 'True' ? true : answer === 'False' ? false : null;
}

/** The version of an executable file, from its version resource. */
export function fileVersion(file) {
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `(Get-Item -LiteralPath '${file.replace(/'/g, "''")}').VersionInfo.ProductVersion`], {
    encoding: 'utf8',
    windowsHide: true,
  });
  return (result.stdout ?? '').trim() || null;
}

/** A port on 127.0.0.1 that nothing listens on now. */
export function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

/** Whether a program on this PC listens on 127.0.0.1:<port>. */
export function portInUse(port) {
  return new Promise((resolve) => {
    const server = createServer();
    server.once('error', () => resolve(true));
    server.listen(port, '127.0.0.1', () => server.close(() => resolve(false)));
  });
}

/**
 * Starts the proxy for configs\net-proxy.json on 127.0.0.1:<port>. It forwards nothing: it answers every
 * request itself, and refuses CONNECT, which a client sends for https URLs. `log` receives one line per request.
 */
export function startProxy(port, log) {
  const server = http.createServer((request, response) => {
    log(`${request.method} ${request.url} (Host: ${request.headers.host ?? ''})`);
    const body = `answered by the proxy on the host, which forwards nothing: ${request.url}\n`;
    response.writeHead(200, { 'content-type': 'text/plain', 'content-length': Buffer.byteLength(body), connection: 'close' });
    response.end(body);
  });
  server.on('connect', (request, socket) => {
    log(`CONNECT ${request.url} (refused)`);
    socket.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

/** Waits until the guest has written loop\ready, or until the time is up. */
export async function waitForReady(limitMs, stillRunning = () => true) {
  const ready = path.join(LAB_DIR, 'loop', 'ready');
  const start = Date.now();
  while (Date.now() - start < limitMs && stillRunning()) {
    if (existsSync(ready)) return true;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return existsSync(ready);
}

/**
 * Connects to 127.0.0.1:<port> with TLS, sends a request and reads the answer. The listener in the guest
 * is openssl s_server with a certificate that it makes for itself, so the certificate is not checked.
 */
export function knock(port) {
  return new Promise((resolve) => {
    const socket = tls.connect({ host: '127.0.0.1', port, rejectUnauthorized: false, timeout: 5_000 });
    let data = '';
    socket.on('secureConnect', () => socket.write('GET / HTTP/1.0\r\n\r\n'));
    socket.on('data', (chunk) => { data += chunk; });
    socket.on('end', () => resolve(/s_server/.test(data) ? `answered by openssl s_server (${data.length} bytes)` : `answered ${data.length} bytes, without "s_server"`));
    socket.on('timeout', () => {
      socket.destroy();
      resolve('no answer in 5 s');
    });
    socket.on('error', (error) => resolve(`failed: ${error.code ?? error.message}`));
  });
}

/** Tells the guest to end its listener and its command. */
export function stopListener() {
  writeFileSync(path.join(LAB_DIR, 'loop', 'stop'), 'stop\n');
}

function check() {
  const lines = [];
  lines.push(`Windows x64: ${process.platform === 'win32' && process.arch === 'x64' ? 'yes' : `no (${process.platform} ${process.arch}); MicroVM and this lab need Windows x64`}`);
  const hypervisor = hypervisorPresent();
  lines.push(`Hypervisor running: ${hypervisor === null ? 'unknown' : hypervisor ? 'yes' : 'no (MicroVM and Hyperlight need Hyper-V or Windows Hypervisor Platform)'}`);
  const wxc = findExecutor('wxc-exec');
  if (!wxc) {
    lines.push('wxc-exec: not found. Add its folder to PATH, or set MXC_EXECUTOR to its full path.');
  } else {
    lines.push(`wxc-exec: ${wxc} (${fileVersion(wxc) ?? 'version unknown'})`);
    const bundle = path.join(path.dirname(wxc), BUNDLE);
    const size = folderSize(bundle);
    lines.push(`  ${BUNDLE} beside it: ${size.files ? `${size.files} files, ${mib(size.bytes)}` : 'missing (use the x64 folder of the release zip; MicroVM needs it)'}`);
  }
  const python = path.join(HYPERLIGHT_HOME, 'python');
  const runtime = existsSync(path.join(python, 'snapshot')) ? diskUse(python) : null;
  lines.push(`Hyperlight python runtime: ${runtime ? `${python} (${mib(runtime.allocated)} on the disk)` : 'not installed; run wxc-exec --setup-hyperlight=python'}`);
  const state = existsSync(NVX_STATE) ? diskUse(NVX_STATE) : null;
  lines.push(`NVX state folder: ${state?.files ? `${NVX_STATE} (${state.files} files, ${mib(state.allocated)} on the disk)` : `${NVX_STATE} (not created yet)`}`);
  lines.push(`Lab folder: ${existsSync(LAB_DIR) ? `${LAB_DIR} (${readdirSync(LAB_DIR).filter((name) => name !== MARKER).join(', ')})` : `${LAB_DIR} does not exist; run node lab.mjs setup`}`);
  console.log(lines.join('\n'));
}

async function proxy() {
  if (await portInUse(PROXY_PORT)) {
    console.error(`Something on this PC already listens on 127.0.0.1:${PROXY_PORT}. Stop it, or change the port here and in configs\\net-proxy.json.`);
    process.exit(1);
  }
  await startProxy(PROXY_PORT, (line) => console.log(`proxy: ${line}`));
  console.log(`The proxy listens on 127.0.0.1:${PROXY_PORT}. In another terminal, run wxc-exec --experimental configs\\net-proxy.json. Press Ctrl+C to stop the proxy.`);
}

async function loopback(posture) {
  const wxc = findExecutor('wxc-exec');
  if (!wxc) {
    console.error('wxc-exec was not found. Add its folder to PATH, or set MXC_EXECUTOR to its full path.');
    process.exit(1);
  }
  if (await portInUse(LOOPBACK_PORT)) {
    console.error(`Something on this PC already listens on 127.0.0.1:${LOOPBACK_PORT}, and it would answer instead of the guest. Stop it first.`);
    process.exit(1);
  }
  setupWorkspace();
  const config = path.join(here, 'configs', `loopback-${posture}.json`);
  console.log(`Running wxc-exec --experimental configs\\loopback-${posture}.json …`);
  const child = spawn(wxc, ['--experimental', config], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', (data) => { output += data; });
  child.stderr.on('data', (data) => { output += data; });
  const exited = new Promise((resolve) => child.on('close', resolve));
  let running = true;
  exited.then(() => { running = false; });
  if (await waitForReady(90_000, () => running)) {
    console.log(`The guest's listener is ready. Connecting to 127.0.0.1:${LOOPBACK_PORT} on this PC:`);
    for (let attempt = 1; attempt <= 3; attempt += 1) console.log(`  attempt ${attempt}: ${await knock(LOOPBACK_PORT)}`);
  } else {
    console.log('The guest did not report that its listener was ready.');
  }
  stopListener();
  const code = await exited;
  console.log(`wxc-exec exited with ${code}. What the guest printed:`);
  for (const line of output.split(/\r?\n/).filter((text) => text.trim())) console.log(`  ${line}`);
}

const main = path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url);
if (main) {
  const [command, argument] = process.argv.slice(2);
  if (process.platform !== 'win32') {
    console.error('Lab L400-08 runs on Windows only.');
    process.exit(1);
  }
  if (command === 'setup') {
    const { created } = setupWorkspace();
    console.log(`${created ? 'Created' : 'Updated'} ${LAB_DIR}: inputs\\hello.txt, inputs\\probe.sh, secret\\token.txt, out\\private\\p.txt and an empty loop folder.`);
  } else if (command === 'check') {
    check();
  } else if (command === 'proxy') {
    await proxy();
  } else if (command === 'loopback' && ['allow', 'deny'].includes(argument)) {
    await loopback(argument);
  } else if (command === 'clean') {
    console.log(cleanWorkspace());
  } else {
    console.error('Usage: node lab.mjs setup | check | proxy | loopback <allow|deny> | clean');
    process.exit(2);
  }
}
