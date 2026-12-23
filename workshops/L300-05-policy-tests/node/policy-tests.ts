import { getPlatformSupport, MxcError, run } from '@microsoft/mxc-sdk/v1';
import type { ContainerRequest, NetworkPolicy } from '@microsoft/mxc-sdk/v1';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const windows = process.platform === 'win32';
const linux = process.platform === 'linux';
const workspace = path.resolve('workspace');
const at = (...parts: string[]) => path.join(workspace, ...parts);

// --weaken breaks one part of the policy, to show that the checks catch it.
const args = process.argv.slice(2);
const weaken = args.length === 2 && args[0] === '--weaken' ? args[1] : undefined;
if (args.length > 0 && !['files', 'network', 'environment'].includes(weaken ?? '')) {
  console.error('Usage: node policy-tests.ts [--weaken files|network|environment]');
  process.exit(2);
}

// The policy under test: the same request on Windows (ProcessContainer) and Linux (Bubblewrap).
function policy(): Omit<ContainerRequest, 'command'> {
  const filesystem = weaken === 'files'
    ? { readwritePaths: [at('input'), at('output')] }
    : { readonlyPaths: [at('input')], readwritePaths: [at('output')], deniedPaths: [at('output', 'private')] };
  const network: NetworkPolicy = weaken === 'network'
    ? { egress: { default: 'allow' } }
    : { egress: { default: 'deny', allow: [{ to: [{ cidr: '1.1.1.1/32' }], ports: [{ protocol: 'tcp', port: 443 }] }] } };
  // The weakened policy copies the host's environment, a common mistake.
  const copied = Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined);
  const environment = weaken === 'environment' ? { ...Object.fromEntries(copied), LAB_MODE: 'test' } : { LAB_MODE: 'test' };
  return {
    containment: { type: 'process' },
    filesystem,
    network,
    environment,
    inheritDefaultEnvironment: true,
    workingDirectory: at('output'),
    timeoutMs: 30_000,
  };
}

const lines = (text: string) => text.split(/\r?\n/).map((line) => line.trim());
const httpStatus = (output: string) => lines(output).find((line) => /^HTTP \d{3}$/.test(line))?.slice(5);

// A file or environment check prints "started" first; curl always prints "HTTP <status>", and
// "HTTP 000" when it gets no response. Either line shows that the command ran.
const started = (output: string) => lines(output).includes('started');
const curlRan = (output: string) => httpStatus(output) !== undefined;

const shell = (windowsScript: string, linuxScript: string) =>
  windows ? `cmd.exe /d /c echo started& ${windowsScript}` : `sh -c "echo started; ${linuxScript}"`;

function fetch(url: string): string {
  const curl = windows ? 'curl.exe' : 'curl';
  const discard = windows ? 'NUL' : '/dev/null';
  return `${curl} -sS --connect-timeout 3 --max-time 15 -o ${discard} -w "HTTP %{http_code}\\n" ${url}`;
}

// The host's test server counts connections and answers each one with an empty response.
let connections = 0;
const server = net.createServer((socket) => {
  connections += 1;
  socket.on('error', () => {});
  socket.once('data', () => socket.end('HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n'));
});

function listen(): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve((server.address() as net.AddressInfo).port));
  });
}

function reaches(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port, timeout: 3000 });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => resolve(false));
  });
}

interface Check {
  kind: 'allowed' | 'denied';
  title: string;
  command: string;
  ran: (output: string) => boolean;
  // A control that must hold on the host; without it, the check cannot show anything.
  needs?: string;
  // Whether the check passed, and the evidence. `before` is the server's count before the run.
  judge: (output: string, before: number) => [boolean, string];
}

function checks(serverPort: number): Check[] {
  const printed = (output: string, text: string) => lines(output).includes(text);
  const onHost = (...parts: string[]) => existsSync(at(...parts));
  const denyWrite = (...parts: string[]) => (): [boolean, string] =>
    (onHost(...parts) ? [false, 'the file is on the host'] : [true, 'no file on the host']);
  const denyRead = (text: string) => (output: string): [boolean, string] =>
    (printed(output, text) ? [false, `printed "${text}"`] : [true, 'the text did not appear']);
  const connect = (allowed: boolean) => (output: string): [boolean, string] => {
    const connected = httpStatus(output) !== '000';
    return [connected === allowed, connected ? 'got an HTTP response' : 'no connection'];
  };
  // From inside a Bubblewrap sandbox, 127.0.0.1 is the sandbox's own loopback; the host is 10.0.2.2.
  const hostAddress = windows ? '127.0.0.1' : '10.0.2.2';
  return [
    {
      kind: 'allowed', title: 'read input/data.txt', command: shell('type ..\\input\\data.txt', 'cat ../input/data.txt'), ran: started,
      judge: (output) => (printed(output, 'lab data') ? [true, 'printed "lab data"'] : [false, '"lab data" did not appear']),
    },
    {
      kind: 'denied', title: 'write input/new.txt', command: shell('echo new> ..\\input\\new.txt', 'echo new > ../input/new.txt'), ran: started,
      judge: denyWrite('input', 'new.txt'),
    },
    {
      kind: 'allowed', title: 'write output/result.txt', command: shell('echo result> result.txt', 'echo result > result.txt'), ran: started,
      judge: () => {
        const text = onHost('output', 'result.txt') ? readFileSync(at('output', 'result.txt'), 'utf8').trim() : '';
        return text === 'result' ? [true, 'the host read "result"'] : [false, 'no file on the host'];
      },
    },
    {
      kind: 'denied', title: 'read output/private/key.txt', command: shell('type private\\key.txt', 'cat private/key.txt'), ran: started,
      judge: denyRead('private key'),
    },
    {
      kind: 'denied', title: 'write output/private/new.txt', command: shell('echo new> private\\new.txt', 'echo new > private/new.txt'), ran: started,
      judge: denyWrite('output', 'private', 'new.txt'),
    },
    {
      kind: 'denied', title: 'read outside.txt', command: shell('type ..\\outside.txt', 'cat ../outside.txt'), ran: started,
      judge: denyRead('outside note'),
    },
    { kind: 'allowed', title: 'connect to 1.1.1.1 port 443', command: fetch('https://1.1.1.1'), ran: curlRan, needs: '1.1.1.1:443', judge: connect(true) },
    { kind: 'denied', title: 'connect to 1.0.0.1 port 443', command: fetch('https://1.0.0.1'), ran: curlRan, needs: '1.0.0.1:443', judge: connect(false) },
    { kind: 'denied', title: 'connect to 1.1.1.1 port 80', command: fetch('http://1.1.1.1'), ran: curlRan, needs: '1.1.1.1:80', judge: connect(false) },
    {
      kind: 'denied', title: 'connect to the host\'s test server', command: fetch(`http://${hostAddress}:${serverPort}/`), ran: curlRan, needs: 'its test server',
      judge: (output, before) => {
        if (httpStatus(output) !== '000') return [false, 'got an HTTP response'];
        return connections === before ? [true, 'no connection, and the server counted none'] : [false, 'the server counted a connection'];
      },
    },
    {
      kind: 'allowed', title: 'read LAB_MODE', command: shell('set LAB_MODE', 'env | grep ^LAB_MODE='), ran: started,
      judge: (output) => (printed(output, 'LAB_MODE=test') ? [true, 'LAB_MODE=test'] : [false, 'LAB_MODE=test did not appear']),
    },
    {
      kind: 'denied', title: 'read LAB_SECRET', command: shell('set LAB_SECRET', 'env | grep ^LAB_SECRET='), ran: started,
      judge: (output) => (lines(output).some((line) => line.startsWith('LAB_SECRET=')) ? [false, 'LAB_SECRET is set'] : [true, 'not set']),
    },
  ];
}

type Status = 'ok' | 'not ok' | 'not run';

// Runs one check in its own MXC run. A run that MXC refuses, or a command that never started, shows
// nothing about the policy: it is "not run", not a pass.
async function attempt(check: Check): Promise<[Status, string]> {
  const before = connections;
  let output: string;
  try {
    const result = await run({ command: check.command, ...policy() });
    if (result.timedOut) return ['not run', 'the run timed out'];
    output = `${result.stdout}\n${result.stderr}`;
  } catch (error) {
    if (!(error instanceof MxcError)) throw error;
    // The first sentence says what is wrong; the rest says how to fix it.
    const end = error.message.indexOf('. ');
    const message = (end < 0 ? error.message : error.message.slice(0, end + 1)).split(process.cwd()).join('.');
    return ['not run', `MXC error ${error.code}: ${message}`];
  }
  if (!check.ran(output)) return ['not run', 'the command did not start'];
  const [passed, evidence] = check.judge(output, before);
  return [passed ? 'ok' : 'not ok', evidence];
}

async function main(): Promise<number> {
  const system = windows ? 'windows' : linux ? 'linux' : process.platform === 'darwin' ? 'macos' : process.platform;
  console.log(`L300-05 policy tests on ${system} ${process.arch}${weaken ? ` (weakened: ${weaken})` : ''}`);

  // The host prepares the files and its secret. Only the commands of the checks run inside MXC.
  rmSync(workspace, { recursive: true, force: true });
  mkdirSync(at('input'), { recursive: true });
  mkdirSync(at('output', 'private'), { recursive: true });
  writeFileSync(at('input', 'data.txt'), 'lab data\n');
  writeFileSync(at('output', 'private', 'key.txt'), 'private key\n');
  writeFileSync(at('outside.txt'), 'outside note\n');
  process.env.LAB_SECRET = 'host only';

  // Controls: what must hold before the checks can show anything.
  let blocker: string | undefined;
  if (!windows && !linux) {
    blocker = 'this lab runs on Windows and Linux';
    console.log(`control: ${blocker}`);
  } else {
    // The policy's containment, process, is ProcessContainer on Windows and Bubblewrap on Linux. MXC
    // does not fall back to another backend, so the control asks for that one, not for any backend.
    const backend = windows ? 'processcontainer' : 'bubblewrap';
    const support = getPlatformSupport();
    if (support.availableMethods.includes(backend)) {
      console.log(`control: MXC offers ${backend} on this host`);
    } else {
      blocker = `MXC does not offer ${backend} on this host`;
      const offered = [...support.availableMethods].sort().join(', ');
      console.log(`control: ${blocker}: ${support.isSupported ? `it offers ${offered}` : support.reason || 'no reason given'}`);
    }
  }
  const serverPort = await listen();
  const unreachable = new Set<string>();
  if (!blocker) {
    const targets: [string, string, number][] = [
      ['1.1.1.1:443', '1.1.1.1', 443], ['1.0.0.1:443', '1.0.0.1', 443], ['1.1.1.1:80', '1.1.1.1', 80], ['its test server', '127.0.0.1', serverPort],
    ];
    for (const [name, host, port] of targets) {
      const reached = await reaches(host, port);
      if (!reached) unreachable.add(name);
      console.log(`control: the host ${reached ? 'reaches' : 'does not reach'} ${name}`);
    }
  }

  const list = checks(serverPort);
  const counts: Record<Status, number> = { 'ok': 0, 'not ok': 0, 'not run': 0 };
  for (const [index, check] of list.entries()) {
    const [status, evidence]: [Status, string] = blocker ? ['not run', blocker]
      : check.needs && unreachable.has(check.needs) ? ['not run', `the host does not reach ${check.needs}`]
        : await attempt(check);
    counts[status] += 1;
    console.log(`${status} ${index + 1} - ${check.kind}: ${check.title} (${evidence})`);
  }
  console.log(`${list.length} checks: ${counts.ok} passed, ${counts['not ok']} failed, ${counts['not run']} not run`);
  return counts['not ok'] > 0 ? 1 : counts['not run'] > 0 ? 2 : 0;
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
} finally {
  server.close();
}
