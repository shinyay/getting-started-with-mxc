// L300-03: run Linux tools from a Windows program with WSLc. The program runs one-shot commands in
// an isolated Linux container, reaches a server in a container through a port mapping, and keeps a
// container for several commands behind MXC's built-in proxy, which lets out only what the policy
// allows.
import {
  deprovisionContainer,
  getAvailableBackends,
  MxcError,
  provisionContainer,
  run,
  runInContainer,
  spawn,
  startContainer,
  stopContainer,
  validateProvision,
} from '@microsoft/mxc-sdk/v1';
import type { ContainerId, ContainerRequest, NetworkPolicy } from '@microsoft/mxc-sdk/v1';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';

const here = process.cwd();
const workspace = path.resolve('workspace');
// The program keeps the container ID here while the container exists.
const idFile = path.join(workspace, 'container-id.txt');

// Print paths without the parts that differ between PCs.
const shown = (text: string) => text.replace(here, '.');
let number = 0;
const say = (text: string) => console.log(`${++number}. ${shown(text)}`);
const detail = (text: string) => console.log(`   ${shown(text)}`);
const seconds = (start: number) => `${((performance.now() - start) / 1000).toFixed(1)} s`;
const lines = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 0);

// The first sentence of a message, or the part before the first colon or semicolon when it has one
// sentence.
function firstPart(message: string): string {
  const sentence = message.indexOf('. ');
  if (sentence >= 0) return message.slice(0, sentence + 1);
  const breaks = [message.indexOf(': '), message.indexOf('; ')].filter((at) => at >= 0);
  return breaks.length > 0 ? message.slice(0, Math.min(...breaks)) : message;
}

// What an MXC error says: its code, the Windows error code when there is one, and the start of
// its message.
function failure(error: unknown): string {
  if (!(error instanceof MxcError)) throw error;
  return `${error.code}${error.nativeCode ? ` (${error.nativeCode})` : ''}: ${firstPart(error.message)}`;
}

const exitOf = (result: { exitCode: number; timedOut: boolean }) => (result.timedOut ? 'timed out' : `exit ${result.exitCode}`);

// WSLc mounts C:\a\b at /mnt/c/a/b. Show such a path with only its first and last folders.
const inContainer = (windowsPath: string) => `/mnt/${windowsPath[0].toLowerCase()}${windowsPath.slice(2).replaceAll('\\', '/')}`;
const shortened = (linuxPath: string) => {
  const parts = linuxPath.split('/');
  return parts.length > 6 ? [...parts.slice(0, 3), '...', ...parts.slice(-2)].join('/') : linuxPath;
};

// A port on 127.0.0.1 that nothing listens on now.
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as net.AddressInfo;
      server.close(() => resolve(port));
    });
  });
}

// Asks http://127.0.0.1:<port>/ once and closes the connection, so that nc ends when the answer is
// read. Without an agent, Node.js sends Connection: close.
function ask(port: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const request = http.get({ host: '127.0.0.1', port, path: '/', agent: false, timeout: 3_000 }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk: string) => (body += chunk));
      response.on('end', () => resolve(`${response.statusCode} "${body.trim()}"`));
      response.on('error', reject);
    });
    request.on('timeout', () => request.destroy(new Error('no answer in 3 s')));
    request.on('error', reject);
  });
}

// No network at all: every default is deny, and there are no rules.
const isolated: NetworkPolicy = { egress: { default: 'deny' }, ingress: { default: 'deny', hostLoopback: 'deny' } };

// Only HTTPS to 1.1.1.1 goes out, and the container may reach servers on the host's 127.0.0.1.
// Anything other than all-deny or all-allow puts the container behind the built-in proxy.
const proxied: NetworkPolicy = {
  egress: { default: 'deny', allow: [{ to: [{ cidr: '1.1.1.1/32' }], ports: [{ protocol: 'tcp', port: 443 }] }] },
  ingress: { default: 'deny', hostLoopback: 'allow' },
};

const oneShot = (command: string, image: string, more: Partial<ContainerRequest> = {}): ContainerRequest => ({
  command,
  containment: { type: 'wslc', config: { image } },
  network: isolated,
  timeoutMs: 120_000,
  ...more,
});

let id: ContainerId<'wslc'> | undefined;
let deprovisioned = false;
const token = randomBytes(6).toString('hex');
// A server on the host's 127.0.0.1 that answers with this run's token.
const hostServer = http.createServer((request, response) => response.end(`host says ${token}\n`));

try {
  if (process.platform !== 'win32') {
    throw new Error('This lab needs WSLc, a Windows backend; this host is not Windows.');
  }
  mkdirSync(workspace, { recursive: true });

  // A container that an interrupted run left behind may still exist: remove it first.
  if (existsSync(idFile)) {
    const leftover = readFileSync(idFile, 'utf8').trim() as ContainerId<'wslc'>;
    try {
      await deprovisionContainer(leftover);
      console.log(shown(`Found ${idFile} from an earlier run: deprovisioned that container\n`));
    } catch (error) {
      console.log(shown(`Found ${idFile} from an earlier run: ${failure(error)}\n`));
    }
    rmSync(idFile);
  }

  console.log('Part 1. One-shot runs in an isolated container');
  const available = getAvailableBackends().some((entry) => entry.backend === 'wslc');
  say(`Can this host run WSLc containers: ${available ? 'yes' : 'no'}`);
  if (!available) {
    throw new Error('This host cannot run WSLc containers. See the prerequisites of this lab.');
  }

  const input = '2026-10,120\n2026-11,135\n2026-12,150\n';
  writeFileSync(path.join(workspace, 'input.txt'), input);
  rmSync(path.join(workspace, 'from-linux.txt'), { force: true });
  const tools = [
    'echo "kernel: $(uname -sr)"',
    '. /etc/os-release && echo "distribution: $PRETTY_NAME"',
    'echo "user: $(id -un) (uid $(id -u))"',
    'echo "directory: $(pwd)"',
    `awk -F, '{ total += $2 } END { print "total: " total }' input.txt > from-linux.txt`,
    'if nc -z -w 3 1.1.1.1 443; then echo "network: open"; else echo "network: blocked"; fi',
  ].join('; ');
  let start = performance.now();
  const linux = await run(oneShot(tools, 'alpine:latest', {
    filesystem: { readwritePaths: [workspace] },
    workingDirectory: workspace,
  }));
  say(`Run Linux tools on a Windows folder (alpine:latest): ${exitOf(linux)} (${seconds(start)})`);
  for (const line of lines(linux.stdout)) {
    if (line.startsWith('directory: ')) {
      const directory = line.slice('directory: '.length);
      detail(`directory: ${shortened(directory)}${directory === inContainer(workspace) ? ' (the workspace folder)' : ''}`);
    } else {
      detail(line);
    }
  }
  for (const line of lines(linux.stderr)) detail(`stderr: ${line}`);
  const fromLinux = path.join(workspace, 'from-linux.txt');
  detail(`Windows reads workspace\\from-linux.txt, which awk wrote from input.txt: ${existsSync(fromLinux) ? `"${readFileSync(fromLinux, 'utf8').trim()}"` : 'missing'}`);

  // With egress denied, MXC does not pull an image that the store does not have.
  start = performance.now();
  try {
    const python = await run(oneShot('python3 --version', 'python:3.12-alpine'));
    say(`Run an image that you did not put in the store (python:3.12-alpine): ${exitOf(python)} (${seconds(start)})`);
    for (const line of lines(python.stdout + python.stderr)) detail(line);
  } catch (error) {
    say(`Run an image that you did not put in the store (python:3.12-alpine): ${failure(error)} (${seconds(start)})`);
  }

  console.log('\nPart 2. A port mapping');
  const port = await freePort();
  // BusyBox nc answers one connection and exits when the client closes it.
  const serve = "printf 'HTTP/1.0 200 OK\\r\\nContent-Length: 16\\r\\n\\r\\nhello from wslc\\n' | nc -l -p 8080";
  start = performance.now();
  const server = await spawn(oneShot(serve, 'alpine:latest', {
    containment: { type: 'wslc', config: { image: 'alpine:latest', portMappings: [{ windowsPort: port, containerPort: 8080 }] } },
  }));
  // Take the output stream before waiting. Waiting drains the streams that nobody took.
  const output: string[] = [];
  const reading = new Promise<void>((resolve) => {
    const stream = server.standardOutput;
    if (stream === null) return resolve();
    stream.setEncoding('utf8');
    stream.on('data', (chunk: string) => output.push(chunk));
    stream.once('end', resolve);
    stream.once('error', () => resolve());
  });
  let exited = false;
  const waiting = server.wait().then((result) => {
    exited = true;
    return result;
  });
  // The mapping exists only once the container runs, so ask again until the server answers.
  let answer = 'no answer';
  let answeredAfter = '';
  while (!exited && performance.now() - start < 60_000) {
    try {
      answer = await ask(port);
      answeredAfter = seconds(start);
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  const served = await waiting;
  await reading;
  server.dispose();
  say(`Serve on port 8080 in the container, mapped to 127.0.0.1:<port> on Windows: ${exitOf(served)} (${seconds(start)})`);
  detail(`Windows asked http://127.0.0.1:<port>/ and got: ${answer}${answeredAfter ? ` (after ${answeredAfter})` : ''}`);
  detail(`the server in the container saw: ${lines(output.join(''))[0] ?? '(nothing)'}`);

  console.log('\nPart 3. A container that keeps its state, behind the built-in proxy');
  await new Promise<void>((resolve) => hostServer.listen(0, '127.0.0.1', resolve));
  const hostPort = (hostServer.address() as net.AddressInfo).port;
  const image = 'curlimages/curl:latest';
  const validated = await validateProvision({ containment: 'wslc', image, network: proxied });
  say(`Validate the provision request: passes, ${validated.warnings.length} warning(s)`);
  start = performance.now();
  const provisioned = await provisionContainer({ containment: 'wslc', image, network: proxied });
  id = provisioned.containerId;
  writeFileSync(idFile, `${id}\n`);
  say(`Provision (${image}): ${id} (${seconds(start)})`);
  detail(`saved the container ID to ${idFile}`);
  start = performance.now();
  await startContainer(id);
  say(`Start (${seconds(start)})`);

  const command = (text: string) => runInContainer(id!, { command: text, timeoutMs: 60_000 });
  const who = await command('id; echo kept > /tmp/state.txt && echo "wrote /tmp/state.txt"');
  say(`Who runs the commands, and leave a file in /tmp: ${exitOf(who)}`);
  for (const line of lines(who.stdout + who.stderr)) detail(line);
  // curl prints the proxy's answer to CONNECT and the server's HTTP status; 000 means there was no
  // answer. The last request ignores the proxy variables and tries to connect directly.
  const requests = await command([
    'check() { out=$(curl -s -o /dev/null -m 20 -w "CONNECT %{http_connect}, HTTP %{http_code}" "$@"); echo "$out, curl exit $?"; }',
    'for url in https://1.1.1.1/ https://1.0.0.1/ http://1.1.1.1/ https://www.microsoft.com/; do echo "$url -> $(check "$url")"; done',
    `echo "https://1.1.1.1/ without the proxy -> $(check --noproxy '*' https://1.1.1.1/)"`,
  ].join('\n'));
  say(`Five requests: ${exitOf(requests)}`);
  for (const line of lines(requests.stdout + requests.stderr)) detail(line);
  const loopback = await command(`curl -s -m 10 http://host.wslc.internal:${hostPort}/`);
  const reply = lines(loopback.stdout)[0] ?? '(no reply)';
  say(`Ask the host's server at host.wslc.internal: ${exitOf(loopback)}`);
  detail(`reply: ${reply.replace(token, '<token>')}${reply === `host says ${token}` ? " (this run's token)" : ''}`);
  const variables = await command("env | grep -i '_proxy=' | sort");
  say(`The proxy variables of the commands: ${exitOf(variables)}`);
  // Group the variables that have the same value.
  const byValue = new Map<string, string[]>();
  for (const line of lines(variables.stdout)) {
    const at = line.indexOf('=');
    const value = line.slice(at + 1);
    byValue.set(value, [...(byValue.get(value) ?? []), line.slice(0, at)]);
  }
  for (const [value, names] of byValue) detail(`${names.join(', ')} = ${value}`);
  const kept = await command('cat /tmp/state.txt');
  say(`Read /tmp/state.txt in the next command: ${exitOf(kept)}; ${lines(kept.stdout + kept.stderr).join('; ') || '(no output)'}`);

  start = performance.now();
  await stopContainer(id);
  say(`Stop (${seconds(start)})`);
  try {
    const stopped = await command('cat /tmp/state.txt');
    say(`Run a command while it is stopped: ${exitOf(stopped)}; ${lines(stopped.stdout + stopped.stderr).join('; ')}`);
  } catch (error) {
    say(`Run a command while it is stopped: ${failure(error)}`);
  }
  start = performance.now();
  await startContainer(id);
  say(`Start again (${seconds(start)})`);
  const after = await command('cat /tmp/state.txt');
  say(`Read /tmp/state.txt after the stop: ${exitOf(after)}; ${lines(after.stdout + after.stderr).join('; ') || '(no output)'}`);

  start = performance.now();
  await deprovisionContainer(id);
  deprovisioned = true;
  rmSync(idFile);
  say(`Deprovision (${seconds(start)})`);
  try {
    const gone = await command('id');
    say(`Run a command after deprovision: ${exitOf(gone)}`);
  } catch (error) {
    say(`Run a command after deprovision: ${failure(error)}`);
  }
} catch (error) {
  console.error(error instanceof MxcError ? failure(error) : error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (id && !deprovisioned) {
    try {
      await deprovisionContainer(id);
      rmSync(idFile, { force: true });
      console.error('Deprovisioned the container after the error.');
    } catch (error) {
      console.error(`Could not deprovision the container; its ID is in ${shown(idFile)}: ${failure(error)}`);
    }
  }
  hostServer.close();
}
