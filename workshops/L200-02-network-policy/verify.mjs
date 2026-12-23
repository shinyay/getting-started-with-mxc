// Verifies lab L200-02 on Windows or Linux: builds and runs the network-policy program in each SDK
// language, checks each part of its output, and checks that the programs print the same output.
//
// Usage: node verify.mjs [--lang node,dotnet,rust] [--rust-exe <path>]
//   --lang      the languages to run (all three by default). A language whose tools are missing
//               is skipped, with the reason.
//   --rust-exe  run this prebuilt Rust program instead of building it with cargo.
//
// The lab needs direct internet access. A blocked connection only shows that the policy works when
// the same connection succeeds from the host, so the script checks the host's access first.

import { existsSync, readFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Checks, expect, findOnPath, hostDescription, run } from '../_shared/verify.mjs';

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
      const project = readFileSync(path.join(here, 'dotnet', 'NetworkPolicy.csproj'), 'utf8');
      return /Include="Microsoft\.Mxc\.Sdk" Version="([^"]+)"/.exec(project)[1];
    }
    const lock = readFileSync(path.join(here, 'rust', 'Cargo.lock'), 'utf8');
    return /name = "mxc-sdk"\r?\nversion = "([^"]+)"/.exec(lock)[1];
  } catch {
    return 'unknown';
  }
}

const tail = (text, count = 6) => text.trim().split(/\r?\n/).slice(-count).join(' | ');

// The C# and Rust programs run their in-container server with the first Node.js on PATH. Put the
// Node.js that runs this script first, so every language uses the same one.
function environmentWithNode() {
  const key = Object.keys(process.env).find((name) => name.toUpperCase() === 'PATH') ?? 'PATH';
  return { ...process.env, [key]: `${path.dirname(process.execPath)}${path.delimiter}${process.env[key] ?? ''}` };
}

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
      return { file: process.execPath, args: ['network-policy.ts'] };
    },
  },
  dotnet: {
    label: 'C#',
    prepare(cwd) {
      const dotnet = findOnPath('dotnet');
      if (!dotnet) return 'dotnet was not found on PATH';
      const built = run(dotnet, ['build', '-nologo', '-v', 'q'], { cwd, timeoutMs: 900_000 });
      expect(built.code === 0, `dotnet build failed: ${tail(built.stdout || built.stderr)}`);
      return { file: dotnet, args: ['run', '--no-build'], env: environmentWithNode() };
    },
  },
  rust: {
    label: 'Rust',
    prepare(cwd) {
      const prebuilt = options['rust-exe'];
      if (prebuilt) {
        expect(existsSync(prebuilt), `--rust-exe ${prebuilt} does not exist`);
        return { file: path.resolve(prebuilt), args: [], env: environmentWithNode() };
      }
      const cargo = findOnPath('cargo');
      if (!cargo) return 'cargo was not found on PATH (or pass --rust-exe with a prebuilt program)';
      const built = run(cargo, ['build', '--locked', '--quiet'], { cwd, timeoutMs: 1_800_000 });
      expect(built.code === 0, `cargo build failed: ${tail(built.stderr || built.stdout)}`);
      const name = `l200-02-network-policy${windows ? '.exe' : ''}`;
      return { file: path.join(cwd, 'target', 'debug', name), args: [], env: environmentWithNode() };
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

// The destinations that the lab's steps use, reached directly from the host.
const destinations = [['1.1.1.1', 443], ['1.1.1.1', 80], ['1.0.0.1', 443], ['one.one.one.one', 443], ['example.com', 443], ['github.com', 443]];
function reach(host, port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port, timeout: 5000 });
    socket.once('connect', () => {
      socket.destroy();
      resolve(null);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve('timed out');
    });
    socket.once('error', (error) => resolve(error.code ?? error.message));
  });
}
const unreachable = [];
for (const [host, port] of destinations) {
  const problem = await reach(host, port);
  if (problem) unreachable.push(`${host}:${port} (${problem})`);
}

// A blocked connection fails at once on Windows (exit 7). Bubblewrap drops it, so curl gives up
// after its connect timeout (exit 28).
const blocked = windows ? '7' : '28';
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// The Rust SDK puts "failed to build request: " in front of the messages of the shared parser.
const rustPrefix = 'failed to build request: ';
const parseError = (text) => new RegExp(`^(${escape(rustPrefix)})?Configuration parse error: ${escape(text)}`);
const bubblewrapRefuses = (setting) => new RegExp(`^Bubblewrap: network\\.ingress\\.${setting}='allow' is not supported\\.`);
const httpStatus = /^HTTP [1-5]\d\d$/;
const failedToConnect = (host, port) => new RegExp(`^curl: \\(\\d+\\) Failed to connect to ${escape(host)}(:| port )${escape(port)} `);

// Splits the program's output into its numbered steps.
function parseSteps(text) {
  const steps = new Map();
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const header = /^(\d+)\. (.+): (exit timed out|exit \S+|MXC error \S+|skipped \(.+\))$/.exec(line);
    if (header) {
      current = { title: header[2], status: header[3], lines: [] };
      steps.set(Number(header[1]), current);
    } else if (current && line.startsWith('   ')) {
      current.lines.push(line.trim());
    } else {
      current = null;
    }
  }
  return steps;
}

function expectStatus(number, step, ...expected) {
  const allowed = expected.map((status) => (status.startsWith('MXC error') || status.startsWith('skipped') ? status : `exit ${status}`));
  expect(allowed.includes(step.status), `step ${number}: expected ${allowed.join(' or ')}, got "${step.status}"`);
}

function expectLine(number, step, pattern) {
  const matches = typeof pattern === 'string' ? (line) => line === pattern : (line) => pattern.test(line);
  expect(step.lines.some(matches), `step ${number}: no line matches ${pattern}: ${step.lines.join(' | ')}`);
}

const versions = selected.map((name) => `${name} ${sdkVersion(name)}`).join(', ');
const checks = new Checks(`L200-02 verification: ${hostDescription()}, MXC SDK (${versions})`);
const outputs = new Map();

const online = checks.check('The host reaches the lab\'s destinations directly', () => {
  expect(unreachable.length === 0, `not reachable: ${unreachable.join(', ')}. The lab needs direct internet access`);
  return destinations.map(([host, port]) => `${host}:${port}`).join(', ');
});

for (const name of online ? selected : []) {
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
    checks.skip(`${label}: the network-policy program`, program);
    continue;
  }
  const prepared = checks.check(`${label}: install or build the program`, () => {
    if (failure) throw failure;
    const relative = path.relative(here, program.file);
    return relative.startsWith('..') || path.isAbsolute(relative) ? path.basename(program.file) : relative;
  });
  if (!prepared) continue;

  const result = run(program.file, program.args, { cwd, env: program.env, timeoutMs: 900_000 });
  const steps = parseSteps(result.stdout);
  outputs.set(label, result.stdout.split(/\r?\n/).map((line) => line.trimEnd()).join('\n').trim());

  const ran = checks.check(`${label}: the program runs, and MXC supports this host`, () => {
    expect(!result.error, `could not run: ${result.error?.message}`);
    expect(result.code === 0, `exit ${result.code}: ${tail(result.stderr || result.stdout, 3)}`);
    expect(result.stdout.startsWith('MXC is supported on this host.'), `first line: ${result.stdout.split(/\r?\n/)[0]}`);
    expect(steps.size === 21, `found ${steps.size} of the 21 steps`);
    return 'exit 0, 21 steps';
  });
  if (!ran) continue;
  const step = (number) => steps.get(number);

  checks.check(`${label}: part 1: with no network policy, nothing gets out`, () => {
    expectStatus(1, step(1), '6');
    expectLine(1, step(1), /^curl: \(6\) Could not resolve host: example\.com/);
    expectStatus(2, step(2), '7');
    expectLine(2, step(2), failedToConnect('1.1.1.1', '443'));
    return 'example.com: exit 6 (no name resolution); 1.1.1.1: exit 7';
  });

  checks.check(`${label}: part 2: an allow rule opens one address and port, and a deny rule wins`, () => {
    for (const number of [3, 6]) {
      expectStatus(number, step(number), '0');
      expectLine(number, step(number), httpStatus);
    }
    for (const [number, host, port] of [[4, '1.1.1.1', '80'], [5, '1.0.0.1', '443'], [7, '1.0.0.1', '443']]) {
      expectStatus(number, step(number), blocked);
      expectLine(number, step(number), failedToConnect(host, port));
    }
    const how = windows ? 'refused at once' : 'dropped, so curl timed out';
    return `allowed 3, 6 (${step(3).lines[0]}); blocked 4, 5, 7 with exit ${blocked} (${how})`;
  });

  if (windows) {
    checks.check(`${label}: part 3: host names resolve once any allow rule exists`, () => {
      expectStatus(8, step(8), '0');
      expectLine(8, step(8), httpStatus);
      expectStatus(9, step(9), 'skipped (Linux only)');
      return `one.one.one.one: exit 0, ${step(8).lines[0]}; step 9 is for Linux`;
    });
  } else {
    checks.check(`${label}: part 3: without a DNS rule, host names do not resolve`, () => {
      expectStatus(8, step(8), '6');
      expectLine(8, step(8), /^curl: \(6\) Could not resolve host: one\.one\.one\.one/);
      return 'one.one.one.one: exit 6';
    });
    if (step(9).status === 'skipped (no IPv4 nameserver in /etc/resolv.conf)') {
      checks.skip(`${label}: part 3: a DNS rule for the resolver`, 'this host has no IPv4 nameserver in /etc/resolv.conf');
    } else {
      checks.check(`${label}: part 3: a DNS rule for the resolver makes host names work`, () => {
        expectStatus(9, step(9), '0');
        expectLine(9, step(9), httpStatus);
        expectLine(9, step(9), /^DNS rule: \d{1,3}(\.\d{1,3}){3}\/32, port 53$/);
        return `exit 0, ${step(9).lines[0]}; ${step(9).lines.at(-1)}`;
      });
    }
  }

  checks.check(`${label}: part 4: the host's loopback`, () => {
    expectStatus(10, step(10), '7');
    expectLine(10, step(10), failedToConnect('127.0.0.1', '<host-port>'));
    const hostAddress = windows ? '127.0.0.1' : '10.0.2.2';
    expect(step(11).title.startsWith(`Fetch http://${hostAddress}:<host-port>/`), `step 11: title "${step(11).title}"`);
    expectStatus(11, step(11), blocked);
    expectLine(11, step(11), failedToConnect(hostAddress, '<host-port>'));
    if (windows) {
      expectStatus(12, step(12), '0');
      expectLine(12, step(12), 'hello from the host');
      return 'blocked with no policy (exit 7) and with outbound traffic allowed (exit 7); hostLoopback allow: hello from the host';
    }
    expectStatus(12, step(12), 'MXC error backend_error');
    expectLine(12, step(12), bubblewrapRefuses('hostLoopback'));
    return 'blocked with no policy (exit 7) and at 10.0.2.2 with outbound traffic allowed (exit 28); hostLoopback allow refused (backend_error)';
  });

  checks.check(`${label}: part 5: a server inside the container`, () => {
    expectStatus(13, step(13), '3');
    for (const line of ['listening on 127.0.0.1:<server-port>', 'no client came', 'host: could not connect']) expectLine(13, step(13), line);
    if (windows) {
      expectStatus(14, step(14), '0');
      for (const line of ['served a request', 'host: got "hello from the container"']) expectLine(14, step(14), line);
      expectStatus(15, step(15), '3');
      for (const line of ['no client came', 'host: could not connect']) expectLine(15, step(15), line);
      return 'the host reaches it only with hostLoopback allow; ingress.default allow does not open loopback';
    }
    expectStatus(14, step(14), 'MXC error backend_error');
    expectLine(14, step(14), bubblewrapRefuses('hostLoopback'));
    expectStatus(15, step(15), 'MXC error backend_error');
    expectLine(15, step(15), bubblewrapRefuses('default'));
    for (const number of [14, 15]) expectLine(number, step(number), 'host: could not connect');
    return 'the host never reaches it; hostLoopback allow and ingress.default allow are refused (backend_error)';
  });

  checks.check(`${label}: part 6: the proxy tunnels only what it allows`, () => {
    expectStatus(16, step(16), '0');
    expectLine(16, step(16), httpStatus);
    expectLine(16, step(16), 'proxy: CONNECT example.com:443 allowed');
    // curl versions report a refused tunnel with different exit codes: 7 or 56.
    expectStatus(17, step(17), '7', '56');
    expectLine(17, step(17), /CONNECT tunnel failed, response 403/);
    expectLine(17, step(17), 'proxy: CONNECT github.com:443 denied');
    // A direct connection must fail while connecting. ProcessContainer refuses it (exit 7), and
    // Bubblewrap drops it, so curl gives up after --connect-timeout (exit 28). The address needs
    // no name lookup, which a Bubblewrap proxy chain does not allow.
    expectStatus(18, step(18), windows ? '7' : '28');
    expectLine(18, step(18), failedToConnect('1.1.1.1', '443'));
    expectLine(18, step(18), 'proxy: no requests');
    return `example.com allowed; github.com denied by the proxy (${step(17).status}); a direct connection fails (${step(18).status})`;
  });

  checks.check(`${label}: part 6: MXC tells programs where the proxy is`, () => {
    expectStatus(19, step(19), '0');
    const names = step(19).lines.map((line) => line.split('=')[0]);
    // MXC removes any NO_PROXY from the environment and does not set one.
    expect(!names.some((name) => name.toUpperCase() === 'NO_PROXY'), `step 19: NO_PROXY is set: ${step(19).lines.join(' | ')}`);
    if (windows) {
      // ProcessContainer sets these two names only, in upper case.
      const expected = ['HTTPS_PROXY', 'HTTP_PROXY'].map((name) => `${name}=http://127.0.0.1:<proxy-port>`);
      expect(step(19).lines.join('\n') === expected.join('\n'), `step 19: ${step(19).lines.join(' | ')}`);
    } else {
      const expected = ['ALL_PROXY', 'FTP_PROXY', 'HTTPS_PROXY', 'HTTP_PROXY', 'all_proxy', 'ftp_proxy', 'http_proxy', 'https_proxy']
        .map((name) => `${name}=http://10.0.2.2:<proxy-port>/`);
      expect(step(19).lines.join('\n') === expected.join('\n'), `step 19: ${step(19).lines.join(' | ')}`);
    }
    return `${names.join(', ')}; no NO_PROXY`;
  });

  checks.check(`${label}: part 6: proxy policies that MXC refuses`, () => {
    const other = windows ? 'Linux' : 'Windows';
    expect(step(20).title === `Use the ${other} proxy policy instead`, `step 20: title "${step(20).title}"`);
    if (windows) {
      expectStatus(20, step(20), 'MXC error malformed_request');
      expectLine(20, step(20), parseError("ProcessContainer runtimeConfig.networkProxy requires network.ingress.default='allow'"));
    } else {
      expectStatus(20, step(20), 'MXC error backend_error');
      expectLine(20, step(20), bubblewrapRefuses('default'));
    }
    expectStatus(21, step(21), 'MXC error malformed_request');
    expectLine(21, step(21), parseError("runtimeConfig.networkProxy requires network.egress.default='deny' with no direct allow or deny rules"));
    return `the ${other} proxy policy: ${step(20).status}; a proxy with a direct rule: ${step(21).status}`;
  });
}

if (outputs.size >= 2) {
  checks.check('All programs print the same output', () => {
    const prefix = new RegExp(`^( {3})${escape(rustPrefix)}`, 'gm');
    const prefixed = [...outputs.values()].some((text) => new RegExp(`^ {3}${escape(rustPrefix)}`, 'm').test(text));
    const normalized = [...outputs.entries()].map(([label, text]) => [label, text.replace(prefix, '$1')]);
    const [first, ...others] = normalized;
    const firstLines = first[1].split('\n');
    for (const [label, text] of others) {
      const lines = text.split('\n');
      const index = lines.findIndex((line, i) => line !== firstLines[i]);
      const at = index === -1 ? firstLines.length : index;
      expect(text === first[1], `${label} differs from ${first[0]} at line ${at + 1}: "${lines[at] ?? ''}" and "${firstLines[at] ?? ''}"`);
    }
    const aside = prefixed ? `line endings and the Rust SDK's "${rustPrefix.trim()}" prefix aside` : 'line endings aside';
    return `${[...outputs.keys()].join(', ')} (${aside})`;
  });
}

process.exit(checks.report());
