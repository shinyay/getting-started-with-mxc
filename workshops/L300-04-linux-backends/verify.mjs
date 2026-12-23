// Verifies lab L300-04 on Linux. It builds and runs the linux-backends program in each SDK language
// with the backend that you choose, and checks every step against what this host should give: who
// runs inside the sandbox, with which privileges and folders, what the seccomp filter blocks, and
// which network the sandbox gets. It checks that the languages print the same output. For Bubblewrap
// it then runs each program again with the lab's broken slirp4netns first on PATH, and checks that
// only the run with a network fails, with a message that names the tool. On another OS it checks
// only that each program stops with its message.
//
// Usage: node verify.mjs [--backend bubblewrap|lxc] [--lang node,dotnet,rust] [--rust-exe <path>]
//                        [--save <folder> | --replay <folder>]
//   --backend   bubblewrap (the default) or lxc. LXC needs root: run this script as yourself, and it
//               builds the programs as you and runs them with `sudo -n`. It skips them when sudo
//               would ask for a password.
//   --lang      the languages to run (all three by default). A language whose tools are missing is
//               skipped, with the reason.
//   --rust-exe  run this prebuilt Rust program instead of building it with cargo.
//   --save      also write what each program printed, and the facts about this host that the checks
//               use, to <folder>/<language>.<backend>.json.
//   --replay    check the files that --save wrote instead of running the programs.

import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Checks, expect, findOnPath, hostDescription, run } from '../_shared/verify.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const windows = process.platform === 'win32';
const { values: options } = parseArgs({
  options: {
    backend: { type: 'string', default: 'bubblewrap' },
    lang: { type: 'string', default: 'node,dotnet,rust' },
    'rust-exe': { type: 'string' },
    save: { type: 'string' },
    replay: { type: 'string' },
  },
});
if (options.save && options.replay) {
  console.error('Use --save or --replay, not both.');
  process.exit(1);
}
const backend = options.backend;
if (backend !== 'bubblewrap' && backend !== 'lxc') {
  console.error(`Unknown backend "${backend}". Use bubblewrap or lxc.`);
  process.exit(1);
}
const replay = options.replay ? path.resolve(options.replay) : null;

// The SDK version that each program uses, read from its project files.
function sdkVersion(language) {
  try {
    if (language === 'node') {
      const lock = JSON.parse(readFileSync(path.join(here, 'node', 'package-lock.json'), 'utf8'));
      return lock.packages['node_modules/@microsoft/mxc-sdk'].version;
    }
    if (language === 'dotnet') {
      const project = readFileSync(path.join(here, 'dotnet', 'LinuxBackends.csproj'), 'utf8');
      return /Include="Microsoft\.Mxc\.Sdk" Version="([^"]+)"/.exec(project)[1];
    }
    const lock = readFileSync(path.join(here, 'rust', 'Cargo.lock'), 'utf8');
    return /name = "mxc-sdk"\r?\nversion = "([^"]+)"/.exec(lock)[1];
  } catch {
    return 'unknown';
  }
}

const tail = (text, count = 6) => text.trim().split(/\r?\n/).slice(-count).join(' | ');
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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
      return { file: process.execPath, args: ['linux-backends.ts'] };
    },
  },
  dotnet: {
    label: 'C#',
    prepare(cwd) {
      const found = findOnPath('dotnet');
      if (!found) return 'dotnet was not found on PATH';
      const built = run(found, ['build', '-nologo', '-v', 'q'], { cwd, timeoutMs: 900_000 });
      expect(built.code === 0, `dotnet build failed: ${tail(built.stdout || built.stderr)}`);
      // Run the built program with the real dotnet, so that it also runs under sudo, which drops
      // PATH; DOTNET_ROOT tells the program where the runtime is.
      const dotnet = realpathSync(found);
      return {
        file: dotnet,
        args: [path.join('bin', 'Debug', 'net8.0', 'LinuxBackends.dll')],
        environment: { DOTNET_ROOT: path.dirname(dotnet) },
      };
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
      return { file: path.join(cwd, 'target', 'debug', `l300-04-linux-backends${windows ? '.exe' : ''}`), args: [] };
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

const NOT_LINUX = 'This lab needs Linux: Bubblewrap and LXC are Linux backends, and this host is not Linux.';
const STUB = '<lab>/stubs/broken-slirp4netns/slirp4netns';
const STEP_LABELS = [
  'Platform support', 'Available backends', 'Run the probe', 'Identity', 'Capabilities', 'Other limits',
  'Root file system', 'Host folders', 'A new user namespace (unshare -U true)', 'System calls (python3)',
  'Network interfaces', 'Run the probe', 'Network interfaces', 'Resolver', 'HTTPS from the sandbox',
];
// What the seccomp filter of MXC's Bubblewrap backend gives each call (seccomp_filter.rs), and what
// it lets through.
const SECCOMP = [
  'socket AF_INET: allowed',
  'socket AF_UNIX: allowed',
  'socket AF_NETLINK: allowed',
  'socket AF_ALG: 1 Operation not permitted',
  'socket AF_VSOCK: 1 Operation not permitted',
  'io_uring_setup: 38 Function not implemented',
  'clone3 with size 0: 38 Function not implemented',
  'unshare(CLONE_NEWUSER): 1 Operation not permitted',
];
// The warning of a run with a network when the host resolves through a loopback nameserver, such as
// systemd-resolved's 127.0.0.53, and the policy does not allow DNS to slirp's forwarder (bwrap_runner.rs).
const DNS_PIN_WARNING = "WARNING: Bubblewrap pointed the sandbox at slirp's DNS forwarder 10.0.2.3 because the host "
  + 'resolves through a loopback nameserver, but network.egress does not admit UDP or TCP port 53 to it, so queries are '
  + "dropped and names will not resolve. Add an allow rule for '10.0.2.3/32' on port 53 with protocol 'any' if the "
  + 'workload needs to resolve names; a resolver falls back to TCP for answers that do not fit a datagram.';

// Whether an IPv6 address is ::1, however it is written: the URL parser writes every IPv6 address in
// its shortest form.
function isIpv6Loopback(literal) {
  try {
    return new URL(`http://[${literal}]/`).hostname === '[::1]';
  } catch {
    return false;
  }
}

// LXC mounts the granted folder as the container's root user, an unused host ID that is neither you nor in
// your group, so only the permissions for other users apply to it. Returns the first folder on the
// way to the workload folder that other users cannot search, or the probe when they cannot read it.
function hiddenFromOthers() {
  const workload = realpathSync(path.join(here, 'workload'));
  const folders = [];
  for (let folder = workload; ; folder = path.dirname(folder)) {
    folders.unshift(folder);
    if (path.dirname(folder) === folder) break;
  }
  const mode = (file) => statSync(file).mode & 0o777;
  const folder = folders.find((each) => (mode(each) & 0o001) === 0);
  if (folder) return { what: 'search', path: folder, mode: mode(folder).toString(8) };
  const probe = path.join(workload, 'probe.sh');
  return (mode(probe) & 0o004) === 0 ? { what: 'read', path: probe, mode: mode(probe).toString(8) } : null;
}

// Facts about this host that the checks compare with. Bubblewrap points the sandbox at slirp's DNS
// forwarder 10.0.2.3 only when every nameserver of the host is a loopback address and at least one
// of them is IPv4 (resolvers_are_loopback_only in proxy_network.rs).
function hostFacts() {
  const status = readFileSync('/proc/self/status', 'utf8');
  const id = (name) => Number(new RegExp(`^${name}:\\s+(\\d+)`, 'm').exec(status)?.[1]);
  let resolver = '';
  try {
    resolver = readFileSync('/etc/resolv.conf', 'utf8');
  } catch {
    // No resolver file: no nameservers, and nothing to pin.
  }
  const nameservers = [];
  let loopbackOnly = true;
  let ipv4Loopback = false;
  for (const line of resolver.split('\n')) {
    const words = line.trim().split(/\s+/);
    if (words[0] !== 'nameserver' || words.length < 2) continue;
    nameservers.push(words[1]);
    // MXC reads only directives that start a line.
    if (/^\s/.test(line)) continue;
    // A link-local IPv6 nameserver may carry a zone, which is not part of the address.
    const literal = words[1].split('%')[0];
    if (net.isIPv4(literal) && literal.startsWith('127.')) ipv4Loopback = true;
    else if (!(net.isIPv6(literal) && isIpv6Loopback(literal))) loopbackOnly = false;
  }
  return {
    uid: id('Uid'),
    gid: id('Gid'),
    os: /^PRETTY_NAME="?([^"\n]*)"?$/m.exec(readFileSync('/etc/os-release', 'utf8'))?.[1] ?? 'unknown',
    nameservers,
    pinsResolver: loopbackOnly && ipv4Loopback,
    // The folders where Bubblewrap's view of the host has programs: /usr/bin and /usr/sbin, not /usr/local.
    python3: ['/usr/bin/python3', '/usr/sbin/python3'].some((file) => existsSync(file)),
    hidden: hiddenFromOthers(),
  };
}

// Splits a program's output into its numbered steps: "N. <label>: <result>" and the indented lines
// under it.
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

// The backends of step 2, with their capabilities and warnings.
function backendsOf(step) {
  const entries = new Map();
  let last = null;
  for (const line of step.lines) {
    const entry = /^([a-z_]+): capabilities (.+); (\d+) warning\(s\)$/.exec(line);
    if (entry) {
      last = { capabilities: entry[2] === 'none' ? [] : entry[2].split(', '), count: Number(entry[3]), warnings: [] };
      entries.set(entry[1], last);
    } else if (last && line.startsWith('warning: ')) {
      last.warnings.push(line.slice('warning: '.length));
    }
  }
  return entries;
}

const text = (step) => [step.result, ...step.lines].join('\n');

function expectStep(steps, number, expected) {
  const step = steps.get(number);
  const ok = expected instanceof RegExp ? expected.test(step.result) : step.result === expected;
  expect(ok, `step ${number} (${step.label}): expected ${expected instanceof RegExp ? expected : `"${expected}"`}, got "${step.result}"`);
  return step;
}

// The bits of a capability mask that a check needs: net_admin is 12 and net_raw is 13.
const hasBit = (hex, bit) => ((BigInt(`0x${hex}`) >> BigInt(bit)) & 1n) === 1n;

// Runs one program with the backend. LXC runs as root: through `sudo -n env …` when this script is
// not root, with DOTNET_ROOT passed on, because sudo resets the environment.
function runProgram(program, cwd, { environment, sudo } = {}) {
  const args = [...program.args, backend];
  const result = sudo
    ? run('sudo', ['-n', 'env', ...Object.entries(program.environment ?? {}).map(([key, value]) => `${key}=${value}`), program.file, ...args],
      { cwd, timeoutMs: 600_000 })
    : run(program.file, args, { cwd, env: { ...process.env, ...program.environment, ...environment }, timeoutMs: 600_000 });
  return { code: result.code, stdout: result.stdout, stderr: result.stderr, error: result.error?.message };
}

const linuxHost = process.platform === 'linux';
const root = linuxHost && process.getuid() === 0;
let sudoProblem = null;
if (!replay && linuxHost && backend === 'lxc' && !root) {
  const probe = run('sudo', ['-n', 'true'], { timeoutMs: 30_000 });
  if (probe.code !== 0) {
    sudoProblem = `LXC needs root, and sudo -n did not run (${tail(probe.stderr || probe.stdout || probe.error?.message || '', 1)}). Run this script on a host where sudo needs no password, or as root`;
  }
}

// Builds and runs one language, and returns its record: what the program printed, and the facts
// about this host that the checks use.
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
    checks.skip(`${label}: the linux-backends program`, program);
    return null;
  }
  const prepared = checks.check(`${label}: install or build the program`, () => {
    if (failure) throw failure;
    const relative = path.relative(here, program.file);
    return relative.startsWith('..') || path.isAbsolute(relative) ? path.basename(program.file) : relative;
  });
  if (!prepared) return null;
  if (!linuxHost) {
    return { language: name, backend, linux: false, stopped: runProgram(program, cwd) };
  }
  if (sudoProblem) {
    checks.skip(`${label}: the linux-backends program with LXC`, sudoProblem);
    return null;
  }
  const record = { language: name, backend, linux: true, root: backend === 'lxc' || root, host: hostFacts() };
  record.normal = runProgram(program, cwd, { sudo: backend === 'lxc' && !root });
  if (backend === 'bubblewrap') {
    const stubs = path.join(here, 'stubs', 'broken-slirp4netns');
    record.broken = runProgram(program, cwd, { environment: { PATH: `${stubs}${path.delimiter}${process.env.PATH}` } });
  }
  return record;
}

// Checks that a run printed every step in order, and returns its steps.
function checkRun(label, run, what) {
  const steps = parseSteps(run.stdout);
  const ok = checks.check(`${label}: ${what}`, () => {
    expect(!run.error, `could not run: ${run.error}`);
    expect(run.code === 0, `exit ${run.code}: ${tail(run.stderr || run.stdout, 3)}`);
    expect(run.stdout.startsWith('Part 1. What this host offers'), `first line: ${run.stdout.split(/\r?\n/)[0]}`);
    expect(steps.size === STEP_LABELS.length && [...steps.keys()].every((number, index) => number === index + 1),
      `found ${steps.size} of the ${STEP_LABELS.length} steps`);
    const wrong = STEP_LABELS.findIndex((expected, index) => steps.get(index + 1).label !== expected);
    expect(wrong === -1, `step ${wrong + 1} is "${steps.get(wrong + 1)?.label}", not "${STEP_LABELS[wrong]}"`);
    return `exit 0, ${steps.size} steps`;
  });
  return ok ? steps : null;
}

function judgeBubblewrap(label, record) {
  const { host } = record;
  const steps = checkRun(label, record.normal, 'the program runs to the end');
  if (!steps) return null;

  // With AppArmor's restriction on unprivileged user namespaces (Ubuntu 23.10 and later), nothing
  // after part 1 can work, so the other checks are skipped.
  let refused = null;
  checks.check(`${label}: part 1: the SDK offers Bubblewrap, with proxy enforcement`, () => {
    const support = /^supported; backends (.+)$/.exec(expectStep(steps, 1, /^supported; backends /).result);
    const entry = backendsOf(steps.get(2)).get('bubblewrap');
    expect(support[1].split(', ').includes('bubblewrap') && entry, `bubblewrap is not in steps 1 and 2: ${text(steps.get(2))}`);
    refused = entry.warnings.find((warning) => /unprivileged user and network namespaces|apparmor_restrict_unprivileged_userns/.test(warning)) ?? null;
    expect(!refused, `this host refuses the unprivileged user namespaces that Bubblewrap needs: ${refused}`);
    expect(entry.capabilities.includes('proxyEnforcement'), `bubblewrap has capabilities ${entry.capabilities.join(', ') || 'none'}`);
    expect(entry.warnings.length === 0 && entry.count === 0, `bubblewrap has warnings: ${entry.warnings.join(' | ')}`);
    return `backends ${support[1]}; bubblewrap: proxyEnforcement, no warning`;
  });
  if (refused) {
    checks.skip(`${label}: parts 2 and 3`, 'the host refuses unprivileged user namespaces; see "Prerequisites" in the README');
    return steps;
  }

  checks.check(`${label}: part 2: the probe runs as you, with no capabilities, no new privileges and a seccomp filter`, () => {
    expectStep(steps, 3, 'exit 0; 0 warning(s)');
    expectStep(steps, 4, `uid ${host.uid}, gid ${host.gid} (this program: uid ${host.uid}); uid_map ${host.uid} 0 1`);
    expectStep(steps, 5, 'effective 0000000000000000 (none); bounding 0000000000000000 (none)');
    const filters = Number(/; filters (\d+)$/.exec(expectStep(steps, 6, /^NoNewPrivs 1; Seccomp 2; filters \d+$/).result)[1]);
    expect(filters >= 1, `step 6: ${filters} filters`);
    return `uid ${host.uid}, uid_map ${host.uid} 0 1, no capabilities, NoNewPrivs 1, seccomp mode 2 with ${filters} filter(s)`;
  });
  checks.check(`${label}: part 2: the sandbox shows the host's system folders, and of the lab only the granted folder, read-only`, () => {
    expectStep(steps, 7, `${host.os} (this host: ${host.os})`);
    expectStep(steps, 8, '<lab> contains workload; writing to workload: Read-only file system');
    return `${host.os}; <lab> shows only workload, and a write fails with EROFS`;
  });
  checks.check(`${label}: part 2: the seccomp filter refuses a new user namespace and the calls on its list`, () => {
    expectStep(steps, 9, 'Operation not permitted');
    if (host.python3) {
      const step = expectStep(steps, 10, `${SECCOMP.length} result(s)`);
      expect(step.lines.join('\n') === SECCOMP.join('\n'), `step 10: ${step.lines.join(' | ')}`);
      return 'unshare -U: EPERM; AF_ALG and AF_VSOCK: EPERM; io_uring_setup and clone3: ENOSYS';
    }
    expectStep(steps, 10, 'skipped, python3 is not in this root file system');
    return 'unshare -U: EPERM; the system call probe skipped: this host has no python3 in /usr/bin';
  });
  checks.check(`${label}: part 2: with no network, the sandbox has only the loopback interface`, () => {
    expectStep(steps, 11, 'lo');
    return 'lo';
  });
  checks.check(`${label}: part 3: slirp4netns gives the sandbox its own network, and only HTTPS to 1.1.1.1 gets out`, () => {
    const listed = host.nameservers.join(', ') || 'none';
    if (host.pinsResolver) {
      const step = expectStep(steps, 12, 'exit 0; 1 warning(s)');
      expect(step.lines.length === 1 && step.lines[0] === `warning: ${DNS_PIN_WARNING}`, `step 12: ${step.lines.join(' | ')}`);
    } else {
      expectStep(steps, 12, 'exit 0; 0 warning(s)');
    }
    expectStep(steps, 13, 'lo, tap0; tap0 10.0.2.100/24; gateway 10.0.2.2');
    expectStep(steps, 14, `${host.pinsResolver ? '10.0.2.3' : listed} (this host: ${listed})`);
    expectStep(steps, 15, '1.1.1.1 reached; 1.0.0.1 blocked');
    return `tap0 10.0.2.100/24 via 10.0.2.2; resolver ${host.pinsResolver ? '10.0.2.3, with the warning about DNS' : `the host's (${listed})`}; 1.1.1.1 reached, 1.0.0.1 blocked`;
  });

  if (!record.broken) {
    checks.skip(`${label}: with a broken slirp4netns`, 'the record has no run with the broken slirp4netns');
    return steps;
  }
  const broken = checkRun(label, record.broken, 'with a broken slirp4netns first on PATH: the program runs to the end');
  if (broken) {
    checks.check(`${label}: with a broken slirp4netns: the runs with no network still work, and the run with one fails with a message that names the tool`, () => {
      const entry = backendsOf(broken.get(2)).get('bubblewrap');
      expect(entry, `bubblewrap is not in step 2: ${text(broken.get(2))}`);
      expect(entry.capabilities.length === 0, `step 2: bubblewrap still has capabilities ${entry.capabilities.join(', ')}`);
      const warning = `Bubblewrap: runtimeConfig.networkProxy requires a working slirp4netns installation (${STUB} --version exited with exit status: 1)`;
      expect(entry.warnings.length === 1 && entry.warnings[0] === warning, `step 2: ${entry.warnings.join(' | ') || 'no warning'}`);
      for (let number = 3; number <= 11; number += 1) {
        expect(text(broken.get(number)) === text(steps.get(number)), `step ${number} differs from the run without the stub: "${broken.get(number).result}"`);
      }
      const step = expectStep(broken, 12, 'backend_error, it failed while running; read the message');
      const message = `Bubblewrap: network.egress requires a working slirp4netns installation (${STUB} --version exited with exit status: 1)`;
      expect(step.lines.length === 1 && step.lines[0] === message, `step 12: ${step.lines.join(' | ')}`);
      for (const number of [13, 14, 15]) expectStep(broken, number, 'not run');
      return 'step 2: no proxyEnforcement and one warning; steps 3 to 11 unchanged; step 12: backend_error that names the stub';
    });
  }
  return steps;
}

// Steps 3 and 12 of LXC. When the probe did not run and other users cannot reach the workload folder,
// says so: that stops LXC from mounting it, and the SDK reports only that the container was aborting.
function expectProbeRan(steps, number, host) {
  const { hidden } = host;
  expect(steps.get(number).result === 'exit 0; 0 warning(s)' || !hidden,
    `step ${number}: LXC could not run the probe. It mounts the granted folder as the container's root user, an unused host ID that gets only the permissions for other users, and other users cannot ${hidden?.what} ${hidden?.path} (mode ${hidden?.mode}). See "Prerequisites" in the README`);
  expectStep(steps, number, 'exit 0; 0 warning(s)');
}

function judgeLxc(label, record) {
  const { host } = record;
  const steps = checkRun(label, record.normal, 'the program runs to the end');
  if (!steps) return null;

  checks.check(`${label}: part 1: the SDK offers LXC`, () => {
    const support = /^supported; backends (.+)$/.exec(expectStep(steps, 1, /^supported; backends /).result);
    const entry = backendsOf(steps.get(2)).get('lxc');
    expect(support[1].split(', ').includes('lxc') && entry, `lxc is not in steps 1 and 2: ${text(steps.get(2))}`);
    return `backends ${support[1]}; lxc: capabilities ${entry.capabilities.join(', ') || 'none'}, ${entry.count} warning(s)`;
  });
  checks.check(`${label}: part 2: root in the container is an unused range of host IDs, and lacks net_admin and net_raw`, () => {
    expectProbeRan(steps, 3, host);
    const map = /^uid 0, gid 0 \(this program: uid 0\); uid_map 0 (\d+) (\d+)$/.exec(expectStep(steps, 4, /^uid 0, gid 0 \(this program: uid 0\); uid_map 0 \d+ \d+$/).result);
    expect(map[1] !== '0', 'step 4: root in the container is root on the host');
    const masks = /^effective ([0-9a-f]{16}) \(([^)]*)\); bounding ([0-9a-f]{16}) \(([^)]*)\)$/.exec(steps.get(5).result);
    expect(masks, `step 5: got "${steps.get(5).result}"`);
    for (const [hex, described] of [[masks[1], masks[2]], [masks[3], masks[4]]]) {
      expect(!hasBit(hex, 12) && !hasBit(hex, 13), `step 5: ${hex} has net_admin or net_raw`);
      expect(/not .*\bnet_admin, net_raw\b/.test(described), `step 5: "${described}" does not name net_admin and net_raw`);
    }
    const limits = /^NoNewPrivs ([01]); Seccomp 2; filters (\d+)$/.exec(expectStep(steps, 6, /^NoNewPrivs [01]; Seccomp 2; filters \d+$/).result);
    checks.note(`${label}: NoNewPrivs and the seccomp filters in the LXC container`, `NoNewPrivs ${limits[1]}, ${limits[2]} filter(s)`);
    return `uid 0 in the container is ${map[1]} on the host (${map[2]} IDs); effective ${masks[1]}, without net_admin and net_raw`;
  });
  checks.check(`${label}: part 2: the container has its own root file system, and of the lab only the granted folder, read-only`, () => {
    expectStep(steps, 7, new RegExp(`^Alpine Linux v3\\.23 \\(this host: ${escape(host.os)}\\)$`));
    expectStep(steps, 8, '<lab> contains workload; writing to workload: Read-only file system');
    expectStep(steps, 10, 'skipped, python3 is not in this root file system');
    checks.note(`${label}: unshare -U true in the LXC container`, steps.get(9).result);
    return 'Alpine Linux v3.23; <lab> shows only workload, and a write fails with EROFS; no python3 in Alpine';
  });
  checks.check(`${label}: part 2: with no network, the container has only the loopback interface`, () => {
    expectStep(steps, 11, 'lo');
    return 'lo';
  });
  checks.check(`${label}: part 3: the container gets a veth on the LXC bridge with its dnsmasq as the resolver, and only HTTPS to 1.1.1.1 gets out`, () => {
    expectProbeRan(steps, 12, host);
    const network = /^lo, eth0; eth0 (\S+)\/(\d+); gateway (\S+)$/.exec(steps.get(13).result);
    expect(network && net.isIPv4(network[1]) && net.isIPv4(network[3]), `step 13: got "${steps.get(13).result}"`);
    expectStep(steps, 14, `${network[3]} (this host: ${host.nameservers.join(', ') || 'none'})`);
    const https = steps.get(15).result;
    expect(https !== '1.1.1.1 blocked; 1.0.0.1 blocked',
      'step 15: the allowed address is blocked too. Check the FORWARD policy of the host\'s firewall: Docker sets it to DROP (see "Prerequisites" in the README)');
    expectStep(steps, 15, '1.1.1.1 reached; 1.0.0.1 blocked');
    return `eth0 ${network[1]}/${network[2]} via ${network[3]}, which is also the resolver; 1.1.1.1 reached, 1.0.0.1 blocked`;
  });
  return steps;
}

function judgeOtherOs(label, record) {
  checks.check(`${label}: the program stops on a host that is not Linux`, () => {
    const { stopped } = record;
    expect(!stopped.error, `could not run: ${stopped.error}`);
    expect(stopped.code === 1, `exit ${stopped.code}: ${tail(stopped.stderr || stopped.stdout, 3)}`);
    expect(stopped.stdout.trim() === '', `stdout: ${tail(stopped.stdout, 3)}`);
    expect(stopped.stderr.trim() === NOT_LINUX, `stderr: ${tail(stopped.stderr, 3) || '(nothing)'}`);
    return 'exit 1 with the message';
  });
}

const versions = selected.map((name) => `${name} ${sdkVersion(name)}`).join(', ');
const source = replay ? `, replaying ${path.basename(replay)}` : '';
const checks = new Checks(`L300-04 verification (${backend}): ${hostDescription()}, MXC SDK (${versions})${source}`);
// The Bubblewrap steps of the lab describe a sandbox that a normal user starts.
const asRoot = !replay && linuxHost && backend === 'bubblewrap' && root;
if (asRoot) {
  checks.check('This script runs as a normal user', () => {
    throw new Error('the lab runs Bubblewrap as a normal user, and its checks expect one: run this script as yourself, not as root');
  });
}
const outputs = new Map();
const brokenOutputs = new Map();

for (const name of selected) {
  if (asRoot) break;
  const { label } = languages[name];
  let record;
  if (replay) {
    const file = path.join(replay, `${name}.${backend}.json`);
    if (!existsSync(file)) {
      checks.skip(`${label}: the linux-backends program`, `${file} does not exist`);
      continue;
    }
    record = JSON.parse(readFileSync(file, 'utf8'));
  } else {
    record = collect(name, label);
    if (!record) continue;
    if (options.save) {
      mkdirSync(options.save, { recursive: true });
      writeFileSync(path.join(options.save, `${name}.${backend}.json`), `${JSON.stringify(record, null, 2)}\n`);
    }
  }
  if (!record.linux) {
    judgeOtherOs(label, record);
    continue;
  }
  const steps = backend === 'lxc' ? judgeLxc(label, record) : judgeBubblewrap(label, record);
  if (steps) {
    outputs.set(label, record.normal.stdout);
    if (record.broken) brokenOutputs.set(label, record.broken.stdout);
  }
}

// The outputs differ only in the address that the LXC bridge gives each new container.
function compare(name, texts) {
  if (texts.size < 2) return;
  checks.check(name, () => {
    const normalized = [...texts.entries()].map(([label, output]) => [
      label,
      output.replace(/\r\n/g, '\n').replace(/eth0 \d+\.\d+\.\d+\.\d+\//g, 'eth0 <address>/'),
    ]);
    const [first, ...others] = normalized;
    const firstLines = first[1].split('\n');
    for (const [label, output] of others) {
      const lines = output.split('\n');
      const index = lines.findIndex((line, i) => line !== firstLines[i]);
      const at = index === -1 ? firstLines.length : index;
      expect(output === first[1], `${label} differs from ${first[0]} at line ${at + 1}: "${lines[at] ?? ''}" and "${firstLines[at] ?? ''}"`);
    }
    return [...texts.keys()].join(', ');
  });
}
compare(`All programs print the same output${backend === 'lxc' ? ', apart from the address of eth0' : ''}`, outputs);
compare('All programs print the same output with the broken slirp4netns', brokenOutputs);

process.exit(checks.report());
