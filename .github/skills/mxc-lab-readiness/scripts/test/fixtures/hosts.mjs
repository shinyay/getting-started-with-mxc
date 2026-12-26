// Host facts for the tests, in the shape that collectFacts() returns. The probe outputs are the ones
// that 05 Setup quotes, parsed by the same functions as a real run.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseMarkdown } from '../../../../../../scripts/lib/markdown.mjs';
import { parseBackends, parseProbe } from '../../host-facts.mjs';

export const ROOT = path.resolve(import.meta.dirname, '..', '..', '..', '..', '..', '..');

const setupFences = parseMarkdown(readFileSync(path.join(ROOT, 'docs', 'en', '05-setup.md'), 'utf8')).fences.filter((f) => f.lang === 'json');
export const PROBE_SAMPLE = setupFences.find((f) => f.content.includes('"baseContainerApiPresent"')).content;
export const BACKENDS_SAMPLE = setupFences.find((f) => f.content.trimStart().startsWith('[') && f.content.includes('"backend"')).content;

/** A deep merge where arrays and null replace what they meet. */
export function merge(base, patch) {
  if (patch === undefined) return base;
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) return patch;
  const out = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    const inner = base?.[key];
    out[key] = inner && typeof inner === 'object' && !Array.isArray(inner) && value && typeof value === 'object' && !Array.isArray(value)
      ? merge(inner, value)
      : value;
  }
  return out;
}

export const WINDOWS_PROBE = { command: 'wxc-exec.exe --probe', ok: true, ...parseProbe(PROBE_SAMPLE) };
export const LINUX_PROBE = { command: 'lxc-exec --available-backends', ok: true, backends: parseBackends(BACKENDS_SAMPLE) };

const TOOLS = {
  node: '24.24.0',
  npm: true,
  dotnet: ['8.0.404', '10.0.405'],
  dotnetOffPath: null,
  rust: { found: true, version: '1.94.0', rustup: true, offPath: null },
  git: true,
  copilot: true,
  pwsh: { found: true, version: '7.6.11' },
  curl: { found: true, version: '8.21.0' },
};

/** A Windows 11 PC that has everything that the labs ask for, like the one used for this guide. */
export const WINDOWS = {
  os: 'windows',
  arch: 'x64',
  hardware: { memGiB: 31.7, cpus: 12 },
  windows: {
    build: { current: 26300, ubr: 10191, release: '26H2', edition: 'Enterprise' },
    session: 1,
    remote: false,
    wsl: { installed: true, version: '3.1.0.0' },
    sandbox: { exe: true, running: [] },
    hypervisor: { present: true, features: { HypervisorPlatform: 'enabled', 'Microsoft-Hyper-V-All': 'enabled', 'Containers-DisposableClientVM': 'enabled' } },
    msvc: true,
    copilotPolicy: { key: false, keyValues: false, keySandbox: false, file: false, fileSandbox: null },
  },
  linux: null,
  tools: TOOLS,
  mxc: {
    executor: { name: 'wxc-exec.exe', found: true, from: 'PATH', version: '1.3.0+6ed7dd96', release: null, executable: null, missing: { wslc: [], wsb: [], nvx: [] } },
    probe: null,
  },
  disk: { freeGiB: 120 },
};

/** Ubuntu 24.04 with every package of the labs, in WSL 2. */
export const LINUX = {
  os: 'linux',
  arch: 'x64',
  hardware: { memGiB: 15.5, cpus: 12 },
  windows: null,
  linux: {
    distro: { id: 'ubuntu', version: '24.04', name: 'Ubuntu' },
    wsl: true,
    kernel: '6.18.64.2-microsoft-standard-WSL2',
    root: false,
    bwrap: '0.9.0',
    slirp4netns: '1.2.1',
    utilLinux: '2.39.3',
    nsenter: true,
    iptables: { version: '1.8.10', backend: 'nf_tables' },
    xtablesLock: null,
    ip6tables: true,
    iptablesRestore: true,
    ip6tablesRestore: true,
    iproute2: true,
    tun: 'rw',
    conntrack: 'builtin',
    userns: { apparmorRestrict: 0, maxUserNamespaces: 63000, maxNetNamespaces: 63000, unprivilegedClone: null },
    python3: true,
    python3OnPath: true,
    make: true,
    cc: true,
    cxx: true,
    pkgConfig: true,
    openssl: true,
    lxc: null,
    udhcpc: null,
    musl: false,
    copilotPolicy: { file: false, fileSandbox: null },
  },
  tools: merge(TOOLS, { pwsh: { found: false, version: null }, curl: { version: '8.5.0' } }),
  mxc: {
    executor: { name: 'lxc-exec', found: true, from: 'PATH', version: null, release: true, executable: true, missing: {} },
    probe: null,
  },
  disk: { freeGiB: 120 },
};

export const MACOS = { os: 'macos', arch: 'arm64', hardware: { memGiB: 16, cpus: 10 }, windows: null, linux: null, tools: TOOLS, mxc: null, disk: { freeGiB: 200 } };

/** Named hosts for the scenarios of the tests. */
export const HOSTS = {
  'Windows, without the probe': WINDOWS,
  'Windows, with the probe': merge(WINDOWS, { mxc: { probe: WINDOWS_PROBE } }),
  'Windows 11 Home 23H2': merge(WINDOWS, {
    windows: {
      build: { current: 22631, ubr: 4890, release: '23H2', edition: 'Core' },
      wsl: { installed: false, version: null },
      sandbox: { exe: false },
      hypervisor: { present: false, features: { HypervisorPlatform: 'disabled', 'Microsoft-Hyper-V-All': 'absent', 'Containers-DisposableClientVM': 'absent' } },
      msvc: false,
    },
    tools: { node: '20.11.0', dotnet: [], rust: { found: false, version: null, rustup: false, offPath: null } },
    mxc: { executor: { found: false, from: null, version: null, missing: {} } },
  }),
  'Windows Server 2025': merge(WINDOWS, {
    windows: {
      build: { current: 26100, ubr: 32000, release: '24H2', edition: 'ServerDatacenter' },
      sandbox: { exe: false },
      hypervisor: { features: { 'Containers-DisposableClientVM': 'absent' } },
    },
  }),
  'Windows with Hyper-V but no Windows Hypervisor Platform': merge(WINDOWS, { windows: { hypervisor: { features: { HypervisorPlatform: 'disabled' } } } }),
  'Windows with Copilot policies that set sandbox': merge(WINDOWS, { windows: { copilotPolicy: { key: true, keyValues: true, keySandbox: true } } }),
  'Windows with a running sandbox': merge(WINDOWS, { windows: { sandbox: { running: ['WindowsSandboxRemoteSession', 'WindowsSandboxServer'] } } }),
  'Linux': LINUX,
  'Linux, with the probe': merge(LINUX, { mxc: { probe: LINUX_PROBE } }),
  'WSL with Node.js 22 and Rust off PATH': merge(LINUX, {
    linux: { pkgConfig: false, openssl: null },
    tools: { node: '22.22.0', dotnet: [], rust: { found: false, version: null, rustup: false, offPath: { where: '~/.cargo/bin', version: '1.100.1', rustup: true } } },
  }),
  "A GitHub runner with AppArmor's restriction": merge(LINUX, { linux: { wsl: false, kernel: '6.11.0-1018-azure', userns: { apparmorRestrict: 1 } } }),
  'Linux with iptables-legacy and a module-only nf_conntrack': merge(LINUX, { linux: { iptables: { backend: 'legacy' }, xtablesLock: false, conntrack: 'module' } }),
  'Linux where Bubblewrap cannot enforce a proxy': merge(LINUX, { mxc: { probe: { ...LINUX_PROBE, backends: [{ backend: 'bubblewrap', capabilities: [], warnings: ['slirp4netns was not found'] }] } } }),
  'Alpine Linux': merge(LINUX, { linux: { distro: { id: 'alpine', version: '3.21.0', name: 'Alpine Linux' }, musl: true, wsl: false } }),
  macOS: MACOS,
};
