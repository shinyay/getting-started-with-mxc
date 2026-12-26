// mxc-lab-readiness: collects facts about this host for readiness.mjs.
// Everything here only reads: files, the output of version commands, and on Windows a few
// registry values and CIM classes through one PowerShell call. It never runs wsb.exe, which starts
// Windows Sandbox's server; it reads the names of Copilot's policy values, never their data; and the
// facts that it returns hold no path, user name or computer name.
// With `probe: true`, it also runs `wxc-exec.exe --probe` or `lxc-exec --available-backends`,
// which start no workload.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { accessSync, constants, existsSync, readdirSync, readFileSync, realpathSync, statSync, statfsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const MXC_VERSION = '1.3.0';
// lxc-exec in the x64 folder of the v1.3.0 release zip, the same file as bin/x64 of the npm package
// @microsoft/mxc-sdk 1.3.0 (05 Setup, step 3).
export const LXC_EXEC_SHA256 = { x64: '58f9477814526f002e99da1c3b6a4acd0b76305532c7ae4d8354fdcda9ad8ac8' };
// The files that a backend needs beside wxc-exec.exe: 05 Setup step 3 (WSLc), L400-07 (Windows
// Sandbox) and L400-08 (MicroVM).
export const COMPANIONS = {
  wslc: ['wslcsdk.dll', 'wxc-wslc-daemon.exe', 'mxc-wslc-gateway.tar'],
  wsb: ['wxc-windows-sandbox-daemon.exe', 'wxc-windows-sandbox-guest.exe'],
  nvx: ['aci-edge-sandboxes'],
};
export const FEATURES = ['HypervisorPlatform', 'Microsoft-Hyper-V-All', 'Containers-DisposableClientVM'];
// InstallState of Win32_OptionalFeature.
const FEATURE_STATE = { 1: 'enabled', 2: 'disabled', 3: 'absent', 4: 'unknown' };
// The settings of Copilot CLI that the labs need to know about (L400-05, step 4).
const COPILOT_POLICY_KEY = 'HKLM:\\SOFTWARE\\Policies\\GitHubCopilot';
const isSandboxKey = (name) => name === 'sandbox' || name.startsWith('sandbox.');

const safely = (fn) => {
  try {
    return fn() ?? '';
  } catch {
    return '';
  }
};

// Generic account and host names of CI runners, cloud images and dev containers. They are not personal,
// and replacing them as words would change ordinary text, such as "a CI runner", "ubuntu" or `node`.
// The labs' verify scripts keep generic names in the same way (L400-08 verify.mjs, makeRedactor).
export const GENERIC_NAMES = new Set(['user', 'admin', 'administrator', 'guest', 'owner', 'root', 'test', 'runner', 'ubuntu', 'vscode', 'codespace', 'node', 'localhost', 'wsl']);

// Any profile folder, not only this user's: C:\Users\<name> (also with escaped backslashes or slashes),
// /mnt/c/Users/<name> in WSL, /Users/<name> on macOS and /home/<name> on Linux. Public stays.
const PROFILE_PATHS = [
  [/([A-Za-z]:)(\\\\|\\|\/)Users\2(?!(?:Public|<user>)(?:[\\/"'\s,;)]|$))[^\\/\s"',;)]+/gi, '$1$2Users$2<user>'],
  [/((?:\/mnt\/[A-Za-z])?\/Users|\/home)\/(?!(?:Public|<user>)(?:[/"'\s,;)]|$))[^/\s"',;)]+/g, '$1/<user>'],
];

/**
 * Replaces profile paths, the user name and the computer name in a text with `<user>` and `<computer>`.
 * The facts keep only one kind of free text, the warnings of the probe, and pass them through here.
 * With `names: false`, only paths are replaced: readiness.mjs uses that for the whole report, whose
 * other text is its own and must not lose a word that happens to be a user's or a computer's name.
 * Bash does not export HOSTNAME, so the computer name also comes from os.hostname().
 */
export function redact(text, {
  home = os.homedir(),
  user = safely(() => os.userInfo().username),
  computer = process.env.COMPUTERNAME || process.env.HOSTNAME || safely(() => os.hostname()),
  names = true,
} = {}) {
  let out = String(text ?? '');
  const windows = /^[A-Za-z]:/.test(home ?? '');
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const users = new Set(user ? [user] : []);
  if (home && home.length >= 3) {
    const folder = path.basename(home.replaceAll('\\', '/'));
    for (const variant of [...new Set([home, home.replaceAll('\\', '\\\\'), home.replaceAll('\\', '/')])].sort((a, b) => b.length - a.length)) {
      out = out.replace(new RegExp(`${escape(variant)}(?![\\w.-])`, windows ? 'gi' : 'g'), (match) => `${match.slice(0, match.length - folder.length)}<user>`);
    }
    users.add(folder);
  }
  for (const [pattern, replacement] of PROFILE_PATHS) out = out.replace(pattern, replacement);
  if (!names) return out;
  const personal = (name) => Boolean(name) && (name.length >= 3 || /[^\x00-\x7f]/.test(name)) && !GENERIC_NAMES.has(name.toLowerCase());
  for (const name of [...users].filter(personal).sort((a, b) => b.length - a.length)) {
    out = out.replace(new RegExp(`(?<![\\w.-])${escape(name)}(?![\\w.-])`, 'gi'), '<user>');
  }
  if (personal(computer)) out = out.replace(new RegExp(`(?<![\\w.-])${escape(computer)}(?![\\w-])`, 'gi'), '<computer>');
  return out;
}

/** The architecture of the machine, not of Node.js: x64 Node.js can run on Arm64 Windows. */
export function machineArch(machine = typeof os.machine === 'function' ? os.machine() : process.arch) {
  const value = String(machine).toLowerCase();
  if (['x86_64', 'amd64', 'x64'].includes(value)) return 'x64';
  if (['aarch64', 'arm64'].includes(value)) return 'arm64';
  return value;
}

/** Decodes command output; wsl.exe writes UTF-16LE. */
export function decodeOutput(data) {
  if (data == null) return '';
  if (typeof data === 'string') return data;
  const buffer = Buffer.from(data);
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) return buffer.subarray(2).toString('utf16le');
  const sample = buffer.subarray(0, 256);
  let zeros = 0;
  for (let i = 1; i < sample.length; i += 2) if (sample[i] === 0) zeros += 1;
  return sample.length >= 4 && zeros >= sample.length / 4 ? buffer.toString('utf16le') : buffer.toString('utf8');
}

/** The first dotted version in a text, such as `0.9.0` in `bubblewrap 0.9.0`. */
export function firstVersion(text) {
  return /(\d+(?:\.\d+){1,3})/.exec(text ?? '')?.[1] ?? null;
}

/** Compares the numeric parts of two versions; `1.3.0+6ed7dd96` compares as 1.3.0. */
export function compareVersions(a, b) {
  const parts = (value) => (/^\d+(?:\.\d+)*/.exec(String(value))?.[0] ?? '0').split('.').map(Number);
  const x = parts(a);
  const y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return Math.sign(d);
  }
  return 0;
}

/** ID, VERSION_ID and NAME from /etc/os-release. */
export function parseOsRelease(text) {
  const fields = {};
  for (const line of (text ?? '').split(/\r?\n/)) {
    const match = /^([A-Z_]+)=(.*)$/.exec(line.trim());
    if (match) fields[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2');
  }
  return { id: fields.ID ?? null, idLike: (fields.ID_LIKE ?? '').split(/\s+/).filter(Boolean), version: fields.VERSION_ID ?? null, name: fields.NAME ?? null };
}

/** The fields of `wxc-exec.exe --probe` that the labs need, or null when the text is not its JSON. */
export function parseProbe(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!value || typeof value !== 'object' || !value.probes || typeof value.probes !== 'object') return null;
  const p = value.probes;
  const bool = (v) => (typeof v === 'boolean' ? v : null);
  const ui = p.uiCapabilities && typeof p.uiCapabilities === 'object'
    ? Object.fromEntries(Object.entries(p.uiCapabilities).filter(([, v]) => typeof v === 'boolean'))
    : null;
  return {
    tier: typeof value.tier === 'string' ? value.tier : null,
    warnings: Array.isArray(value.warnings) ? value.warnings.map(String) : [],
    probes: {
      baseContainerApiPresent: bool(p.baseContainerApiPresent),
      nativeCaptureAvailable: bool(p.nativeCaptureAvailable),
      isolationSessionAvailable: bool(p.isolationSessionAvailable),
      hyperlightAvailable: bool(p.hyperlightAvailable),
      uiCapabilities: ui,
    },
  };
}

/** The backends of `lxc-exec --available-backends`, or null when the text is not its JSON. */
export function parseBackends(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Array.isArray(value)) return null;
  return value.filter((b) => b && typeof b.backend === 'string').map((b) => ({
    backend: b.backend,
    capabilities: Array.isArray(b.capabilities) ? b.capabilities.map(String) : [],
    warnings: Array.isArray(b.warnings) ? b.warnings.map(String) : [],
  }));
}

/** The version and backend of `iptables --version`, such as `iptables v1.8.10 (nf_tables)`. */
export function parseIptables(text) {
  return { version: firstVersion(text), backend: /\((nf_tables|legacy)\)/.exec(text ?? '')?.[1] ?? null };
}

function isFile(file) {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

/** Finds a program on PATH, as the labs do; on Windows only with an extension from PATHEXT. */
export function findOnPath(name, { env = process.env, platform = process.platform, extra = [], exists = isFile } = {}) {
  const windows = platform === 'win32';
  const extensions = windows ? (env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean).map((e) => e.toLowerCase()) : [''];
  const join = windows ? path.win32.join : path.posix.join;
  const dirs = [...(env.PATH ?? env.Path ?? '').split(windows ? ';' : ':'), ...extra];
  for (const raw of dirs) {
    const dir = raw.trim().replace(/^"(.*)"$/, '$1');
    if (!dir) continue;
    for (const extension of extensions) {
      const file = join(dir, `${name}${extension}`);
      if (exists(file)) return file;
    }
  }
  return null;
}

/** Runs a program and returns its decoded output. Never throws. */
export function runCommand(file, args, { env = process.env, cwd, timeout = 20_000 } = {}) {
  const result = spawnSync(file, args, { env, cwd, timeout, windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
  if (result.error) return { ok: false, status: null, error: result.error.code === 'ETIMEDOUT' ? 'timeout' : 'error', stdout: '', stderr: '' };
  return { ok: result.status === 0, status: result.status, error: null, stdout: decodeOutput(result.stdout), stderr: decodeOutput(result.stderr) };
}

/**
 * The PowerShell script for the Windows facts. It reads four named values of the CurrentVersion
 * key, two CIM classes, the names of WindowsSandbox* processes, and the names of the values under
 * Copilot's policy key, never their data.
 */
export function windowsScript({ executor = null, arch = process.arch } = {}) {
  const quote = (s) => `'${String(s).replace(/'/g, "''")}'`;
  const vcTools = arch === 'arm64' ? 'Microsoft.VisualStudio.Component.VC.Tools.ARM64' : 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64';
  const filter = FEATURES.map((name) => `Name='${name}'`).join(' or ');
  return [
    "$ErrorActionPreference = 'SilentlyContinue'",
    "$cv = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion'",
    '$r = [ordered]@{}',
    '$r.build = [string](Get-ItemPropertyValue -LiteralPath $cv -Name CurrentBuild)',
    '$r.ubr = [string](Get-ItemPropertyValue -LiteralPath $cv -Name UBR)',
    '$r.release = [string](Get-ItemPropertyValue -LiteralPath $cv -Name DisplayVersion)',
    '$r.edition = [string](Get-ItemPropertyValue -LiteralPath $cv -Name EditionID)',
    '$r.session = (Get-Process -Id $PID).SessionId',
    '$r.hypervisor = (Get-CimInstance -ClassName Win32_ComputerSystem -Property HypervisorPresent).HypervisorPresent',
    `$r.features = @(Get-CimInstance -ClassName Win32_OptionalFeature -Filter "${filter}" | ForEach-Object { [ordered]@{ name = $_.Name; state = [int]$_.InstallState } })`,
    "$r.sandbox = @(Get-Process -Name 'WindowsSandbox*' | ForEach-Object { $_.ProcessName } | Sort-Object -Unique)",
    `$key = ${quote(COPILOT_POLICY_KEY)}`,
    '$r.policyKey = Test-Path -LiteralPath $key',
    '$r.policyValues = $null',
    '$r.policySandbox = $null',
    "if ($r.policyKey) { $names = @((Get-Item -LiteralPath $key).GetValueNames()); $r.policyValues = $names.Count -gt 0; $r.policySandbox = @($names | Where-Object { $_ -eq 'sandbox' -or $_ -like 'sandbox.*' }).Count -gt 0 }",
    "$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\\Installer\\vswhere.exe'",
    '$r.msvc = $false',
    `if (Test-Path -LiteralPath $vswhere) { $r.msvc = [bool](& $vswhere -products * -requires ${vcTools} -property installationPath) }`,
    ...(executor ? [`$r.executorVersion = [string](Get-Item -LiteralPath ${quote(executor)}).VersionInfo.ProductVersion`] : []),
    '$r | ConvertTo-Json -Compress -Depth 4',
  ].join('\n');
}

/** Whether a managed-settings.json exists, and whether it sets `sandbox`. Only key names are kept. */
function policyFile(file) {
  if (!existsSync(file)) return { file: false, fileSandbox: null };
  try {
    const value = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    const keys = value && typeof value === 'object' && !Array.isArray(value) ? Object.keys(value) : [];
    return { file: true, fileSandbox: keys.some(isSandboxKey) };
  } catch {
    return { file: true, fileSandbox: null };
  }
}

function findExecutor(env, platform) {
  const name = platform === 'win32' ? 'wxc-exec.exe' : 'lxc-exec';
  if (env.MXC_EXECUTOR) return { name, from: 'MXC_EXECUTOR', file: isFile(env.MXC_EXECUTOR) ? path.resolve(env.MXC_EXECUTOR) : null };
  const file = findOnPath(platform === 'win32' ? 'wxc-exec' : 'lxc-exec', { env, platform });
  return { name, from: file ? 'PATH' : null, file };
}

function dotnetSdks(dotnet) {
  if (!dotnet) return [];
  let dir;
  try {
    dir = path.dirname(realpathSync(dotnet));
  } catch {
    dir = path.dirname(dotnet);
  }
  try {
    return readdirSync(path.join(dir, 'sdk')).filter((name) => /^\d+\.\d+\.\d+/.test(name)).sort(compareVersions);
  } catch {
    return [];
  }
}

function freeSpace(dir) {
  try {
    const s = statfsSync(dir);
    return { freeGiB: Math.round((s.bavail * s.bsize) / 2 ** 30 * 10) / 10 };
  } catch {
    return null;
  }
}

// Where rustup and the .NET install script put their tools by default. When a tool is not on PATH but
// is there, the report says so by these labels, which are never the actual paths.
export const OFF_PATH_LABELS = {
  rust: { win32: ['%CARGO_HOME%\\bin', '%USERPROFILE%\\.cargo\\bin'], posix: ['$CARGO_HOME/bin', '~/.cargo/bin'] },
  dotnet: { win32: ['%DOTNET_ROOT%', '%ProgramFiles%\\dotnet', '%LOCALAPPDATA%\\Microsoft\\dotnet'], posix: ['$DOTNET_ROOT', '~/.dotnet'] },
};

function offPathDirs(tool, env, platform) {
  const windows = platform === 'win32';
  const join = windows ? path.win32.join : path.posix.join;
  const home = (windows ? env.USERPROFILE : env.HOME) || os.homedir();
  const dirs = {
    rust: [env.CARGO_HOME && join(env.CARGO_HOME, 'bin'), home && join(home, '.cargo', 'bin')],
    dotnet: windows
      ? [env.DOTNET_ROOT, env.ProgramFiles && join(env.ProgramFiles, 'dotnet'), env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Microsoft', 'dotnet')]
      : [env.DOTNET_ROOT, home && join(home, '.dotnet')],
  }[tool];
  const labels = OFF_PATH_LABELS[tool][windows ? 'win32' : 'posix'];
  return dirs.map((dir, i) => [labels[i], dir]).filter(([, dir]) => dir);
}

/** A program in one of the default folders of its installer, when it is not on PATH. */
function findOffPath(tool, name, env, platform) {
  for (const [where, dir] of offPathDirs(tool, env, platform)) {
    const file = findOnPath(name, { env: { PATH: dir, PATHEXT: env.PATHEXT }, platform });
    if (file) return { file, where, dir };
  }
  return null;
}

function toolFacts(env, run, platform) {
  const find = (name) => findOnPath(name, { env, platform });
  // From the temp folder, so that no rust-toolchain.toml selects a toolchain, and with
  // RUSTUP_AUTO_INSTALL=0, so that rustup installs nothing.
  const rustVersion = (file) => {
    const result = run(file, ['--version'], { env: { ...env, RUSTUP_AUTO_INSTALL: '0' }, cwd: os.tmpdir() });
    return result.ok ? firstVersion(result.stdout) : null;
  };
  const rustc = find('rustc');
  const rust = { found: Boolean(rustc), version: rustc ? rustVersion(rustc) : null, rustup: Boolean(find('rustup')), offPath: null };
  if (!rustc) {
    const off = findOffPath('rust', 'rustc', env, platform);
    if (off) {
      const rustup = findOnPath('rustup', { env: { PATH: off.dir, PATHEXT: env.PATHEXT }, platform });
      rust.offPath = { where: off.where, version: rustVersion(off.file), rustup: Boolean(rustup) };
    }
  }
  const dotnetFile = find('dotnet');
  const dotnet = dotnetSdks(dotnetFile);
  let dotnetOffPath = null;
  if (!dotnetFile) {
    const off = findOffPath('dotnet', 'dotnet', env, platform);
    const sdks = off ? dotnetSdks(off.file) : [];
    if (sdks.length) dotnetOffPath = { where: off.where, sdks };
  }
  const curlFile = platform === 'win32'
    ? path.join(env.SystemRoot ?? env.windir ?? 'C:\\Windows', 'System32', 'curl.exe')
    : '/usr/bin/curl';
  let curl = { found: false, version: null };
  if (isFile(curlFile)) {
    const result = run(curlFile, ['--version'], { env });
    curl = { found: true, version: result.ok ? firstVersion(result.stdout) : null };
  }
  const pwshFile = find('pwsh');
  let pwsh = { found: false, version: null };
  if (pwshFile) {
    // `--version` prints the version and exits, without loading a profile.
    const result = run(pwshFile, ['--version'], { env });
    pwsh = { found: true, version: result.ok ? firstVersion(result.stdout) : null };
  }
  return {
    node: process.versions.node,
    npm: Boolean(find('npm')),
    dotnet,
    dotnetOffPath,
    rust,
    git: Boolean(find('git')),
    // Only whether it is on PATH: running it would write its logs.
    copilot: Boolean(find('copilot')),
    pwsh,
    curl,
  };
}

function windowsFacts(env, run, executor) {
  const system = path.join(env.SystemRoot ?? env.windir ?? 'C:\\Windows', 'System32');
  const powershell = path.join(system, 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const script = windowsScript({ executor: executor.file });
  const result = run(powershell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { env, timeout: 120_000 });
  let raw = {};
  try {
    raw = JSON.parse(result.stdout.trim().split(/\r?\n/).pop() ?? '') ?? {};
  } catch {
    raw = {};
  }
  let wsl = { installed: false, version: null };
  const wslExe = path.join(system, 'wsl.exe');
  if (isFile(wslExe)) {
    const out = run(wslExe, ['--version'], { env: { ...env, WSL_UTF8: '1' }, timeout: 60_000 });
    const first = out.stdout.split(/\r?\n/).find((line) => line.trim()) ?? '';
    wsl = { installed: true, version: out.ok ? firstVersion(first) : null };
  }
  const features = Array.isArray(raw.features)
    ? Object.fromEntries(FEATURES.map((name) => [name, FEATURE_STATE[raw.features.find((f) => f?.name === name)?.state] ?? 'absent']))
    : Object.fromEntries(FEATURES.map((name) => [name, 'unknown']));
  const build = /^\d+$/.test(raw.build ?? '') ? {
    current: Number(raw.build),
    ubr: /^\d+$/.test(raw.ubr ?? '') ? Number(raw.ubr) : null,
    release: raw.release || null,
    edition: raw.edition || null,
  } : null;
  const programFiles = env.ProgramFiles ?? 'C:\\Program Files';
  return {
    facts: {
      build,
      session: Number.isInteger(raw.session) ? raw.session : null,
      remote: Boolean(env.SSH_CONNECTION || env.SSH_CLIENT),
      wsl,
      sandbox: { exe: isFile(path.join(system, 'WindowsSandbox.exe')), running: Array.isArray(raw.sandbox) ? raw.sandbox.map(String) : [] },
      hypervisor: { present: typeof raw.hypervisor === 'boolean' ? raw.hypervisor : null, features },
      msvc: typeof raw.msvc === 'boolean' ? raw.msvc : null,
      copilotPolicy: {
        key: typeof raw.policyKey === 'boolean' ? raw.policyKey : null,
        keyValues: typeof raw.policyValues === 'boolean' ? raw.policyValues : raw.policyKey === false ? false : null,
        keySandbox: typeof raw.policySandbox === 'boolean' ? raw.policySandbox : raw.policyKey === false ? false : null,
        ...policyFile(path.join(programFiles, 'GitHubCopilot', 'managed-settings.json')),
      },
    },
    executorVersion: raw.executorVersion || null,
  };
}

function linuxFacts(env, run) {
  const read = (file) => {
    try {
      return readFileSync(file, 'utf8');
    } catch {
      return null;
    }
  };
  const number = (file) => {
    const text = read(file);
    return text === null ? null : Number.parseInt(text.trim(), 10);
  };
  // Debian keeps iptables and ip in /usr/sbin and /sbin, which a user's PATH may not have.
  const which = (name) => findOnPath(name, { env, platform: 'linux', extra: ['/usr/sbin', '/sbin', '/usr/bin', '/bin'] });
  const output = (name, args = ['--version']) => {
    const file = which(name);
    if (!file) return null;
    const result = run(file, args, { env });
    return `${result.stdout}\n${result.stderr}`;
  };
  const release = os.release();
  const modules = read('/proc/modules') ?? '';
  const builtin = read(`/lib/modules/${release}/modules.builtin`);
  const dep = read(`/lib/modules/${release}/modules.dep`);
  const conntrack = /(^|\n)nf_conntrack\s/.test(modules) ? 'loaded'
    : builtin !== null && /\/nf_conntrack\.ko/.test(builtin) ? 'builtin'
      : dep !== null && /\/nf_conntrack\.ko/.test(dep) ? 'module'
        : builtin !== null || dep !== null ? 'missing' : null;
  let tun = null;
  if (existsSync('/dev/net/tun')) {
    try {
      accessSync('/dev/net/tun', constants.R_OK | constants.W_OK);
      tun = 'rw';
    } catch {
      tun = 'no-access';
    }
  } else {
    tun = 'missing';
  }
  const distro = parseOsRelease(read('/etc/os-release') ?? '');
  let musl = distro.id === 'alpine' || distro.idLike.includes('alpine');
  try {
    musl ||= readdirSync('/lib').some((name) => name.startsWith('ld-musl-'));
  } catch {
    // no /lib to look at
  }
  const iptables = output('iptables');
  const busybox = output('busybox', ['--list']);
  const lxc = output('lxc-create');
  const pkgConfig = which('pkg-config');
  // iptables-legacy needs this lock to be writable (Bubblewrap guide L98-L110 of MXC v1.3.0).
  let xtablesLock = null;
  try {
    accessSync('/run/xtables.lock', constants.W_OK);
    xtablesLock = true;
  } catch (error) {
    xtablesLock = error.code === 'ENOENT' ? null : false;
  }
  return {
    distro: { id: distro.id, version: distro.version, name: distro.name },
    wsl: /microsoft/i.test(read('/proc/version') ?? '') || Boolean(env.WSL_DISTRO_NAME),
    kernel: release,
    root: typeof process.getuid === 'function' ? process.getuid() === 0 : null,
    bwrap: firstVersion(output('bwrap')) ?? (which('bwrap') ? '' : null),
    slirp4netns: firstVersion(output('slirp4netns')) ?? (which('slirp4netns') ? '' : null),
    utilLinux: firstVersion(output('unshare')) ?? (which('unshare') ? '' : null),
    nsenter: Boolean(which('nsenter')),
    iptables: iptables === null ? null : parseIptables(iptables),
    xtablesLock,
    ip6tables: Boolean(which('ip6tables')),
    iptablesRestore: Boolean(which('iptables-restore')),
    ip6tablesRestore: Boolean(which('ip6tables-restore')),
    iproute2: Boolean(which('ip')),
    tun,
    conntrack,
    userns: {
      apparmorRestrict: number('/proc/sys/kernel/apparmor_restrict_unprivileged_userns'),
      maxUserNamespaces: number('/proc/sys/user/max_user_namespaces'),
      maxNetNamespaces: number('/proc/sys/user/max_net_namespaces'),
      unprivilegedClone: number('/proc/sys/kernel/unprivileged_userns_clone'),
    },
    python3: isFile('/usr/bin/python3'),
    python3OnPath: Boolean(which('python3')),
    make: Boolean(which('make')),
    cc: Boolean(which('cc')),
    cxx: ['c++', 'g++', 'clang++'].some((name) => which(name)),
    pkgConfig: Boolean(pkgConfig),
    openssl: pkgConfig ? run(pkgConfig, ['--exists', 'openssl'], { env }).ok : null,
    lxc: lxc === null ? null : firstVersion(lxc) ?? '',
    udhcpc: busybox === null ? null : /(^|\n)udhcpc(\r?\n|$)/.test(busybox),
    musl,
    copilotPolicy: policyFile('/etc/github-copilot/managed-settings.json'),
  };
}

function sha256(file) {
  try {
    return createHash('sha256').update(readFileSync(file)).digest('hex');
  } catch {
    return null;
  }
}

function runProbe(executor, { env, run, platform }) {
  const windows = platform === 'win32';
  const command = windows ? 'wxc-exec.exe --probe' : 'lxc-exec --available-backends';
  if (!executor.file) return { command, ok: false, reason: 'no-executor' };
  const result = run(executor.file, [windows ? '--probe' : '--available-backends'], { env, timeout: 120_000 });
  if (result.error) return { command, ok: false, reason: result.error };
  if (result.status !== 0) return { command, ok: false, reason: 'exit', status: result.status };
  if (windows) {
    const parsed = parseProbe(result.stdout);
    if (!parsed) return { command, ok: false, reason: 'json' };
    return { command, ok: true, ...parsed, warnings: parsed.warnings.map((w) => redact(w)) };
  }
  const backends = parseBackends(result.stdout);
  if (!backends) return { command, ok: false, reason: 'json' };
  return { command, ok: true, backends: backends.map((b) => ({ ...b, warnings: b.warnings.map((w) => redact(w)) })) };
}

/**
 * Collects the facts. `run` and `env` can be replaced in tests.
 * @returns {object} facts without any path, user name or computer name
 */
export function collectFacts({ probe = false, env = process.env, run = runCommand, cwd = process.cwd(), platform = process.platform } = {}) {
  const facts = {
    os: { win32: 'windows', linux: 'linux', darwin: 'macos' }[platform] ?? 'other',
    arch: machineArch(),
    hardware: {
      memGiB: Math.round((os.totalmem() / 2 ** 30) * 10) / 10,
      cpus: typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length,
    },
    windows: null,
    linux: null,
    tools: toolFacts(env, run, platform),
    mxc: null,
    disk: freeSpace(cwd),
  };
  if (facts.os !== 'windows' && facts.os !== 'linux') return facts;
  const executor = findExecutor(env, platform);
  let version = null;
  if (facts.os === 'windows') {
    const windows = windowsFacts(env, run, executor);
    facts.windows = windows.facts;
    version = windows.executorVersion;
  } else {
    facts.linux = linuxFacts(env, run);
  }
  const info = {
    name: executor.name,
    found: Boolean(executor.file),
    from: executor.from,
    version,
    release: null,
    executable: null,
    missing: {},
  };
  if (executor.file && facts.os === 'windows') {
    const dir = path.dirname(executor.file);
    for (const [group, files] of Object.entries(COMPANIONS)) info.missing[group] = files.filter((file) => !existsSync(path.join(dir, file)));
  }
  if (executor.file && facts.os === 'linux') {
    try {
      accessSync(executor.file, constants.X_OK);
      info.executable = true;
    } catch {
      info.executable = false;
    }
    const known = LXC_EXEC_SHA256[process.arch];
    info.release = known ? sha256(executor.file) === known : null;
  }
  facts.mxc = { executor: info, probe: probe ? runProbe(executor, { env, run, platform }) : null };
  return facts;
}
