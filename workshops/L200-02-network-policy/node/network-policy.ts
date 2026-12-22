import { getPlatformSupport, MxcError, run } from '@microsoft/mxc-sdk/v1';
import type { ContainerRequest, NetworkPolicy } from '@microsoft/mxc-sdk/v1';
import { existsSync, readFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const windows = process.platform === 'win32';

// curl prints "HTTP <status>" when it gets a response, and an error message when it does not.
function fetch(url: string, options = ''): string {
  const curl = windows ? 'curl.exe' : 'curl';
  const discard = windows ? 'NUL' : '/dev/null';
  return `${curl} -sS --connect-timeout 3 --max-time 15 -o ${discard} -w "HTTP %{http_code}\\n" ${options}${url}`;
}

function request(command: string, network?: NetworkPolicy, changes: Partial<ContainerRequest> = {}): ContainerRequest {
  return { command, containment: { type: 'process' }, network, timeoutMs: 30_000, ...changes };
}

const cloudflare = (...addresses: string[]) => addresses.map((address) => ({ cidr: `${address}/32` }));
const https = [{ protocol: 'tcp' as const, port: 443 }];
const oneAddress: NetworkPolicy = { egress: { default: 'deny', allow: [{ to: cloudflare('1.1.1.1'), ports: https }] } };
const twoAddresses: NetworkPolicy = { egress: { default: 'deny', allow: [{ to: cloudflare('1.1.1.1', '1.0.0.1'), ports: https }] } };
const denyOne: NetworkPolicy = { egress: { ...twoAddresses.egress, deny: [{ to: cloudflare('1.0.0.1') }] } };

// The address that DNS queries from a Bubblewrap sandbox go to. MXC sends them to slirp's
// forwarder, 10.0.2.3, when every nameserver of the host is a loopback address.
function resolverAddress(): string | undefined {
  const text = existsSync('/etc/resolv.conf') ? readFileSync('/etc/resolv.conf', 'utf8') : '';
  const servers = text.split('\n').map((line) => line.trim().split(/\s+/)).filter(([key]) => key === 'nameserver').map(([, value]) => value ?? '');
  const loopback = (address: string) => address.startsWith('127.') || address === '::1';
  if (servers.length > 0 && servers.every(loopback) && servers.some((address) => net.isIPv4(address))) return '10.0.2.3';
  return servers.find((address) => net.isIPv4(address) && !loopback(address));
}

interface Outcome {
  status: string;
  lines: string[];
}

// Port numbers and times change from run to run, so the program prints placeholders for them.
const placeholders = new Map<string, string>();
function tidy(line: string): string {
  let result = line.replace(/after \d+ ms/, 'after <n> ms');
  for (const [port, name] of placeholders) result = result.replace(new RegExp(`\\b${port}\\b`, 'g'), name);
  return result;
}
// "HTTP 000" only means that curl got no response; its error message says why.
const split = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 0 && line !== 'HTTP 000');

async function attempt(containerRequest: ContainerRequest): Promise<Outcome> {
  try {
    const result = await run(containerRequest);
    const status = result.timedOut ? 'exit timed out' : `exit ${result.exitCode}`;
    return { status, lines: [...split(result.stdout), ...split(result.stderr)] };
  } catch (error) {
    if (!(error instanceof MxcError)) throw error;
    // The first sentence says what is wrong; the rest of the message says how to fix it.
    const end = error.message.indexOf('. ');
    return { status: `MXC error ${error.code}`, lines: [end < 0 ? error.message : error.message.slice(0, end + 1)] };
  }
}

function print(step: number, title: string, outcome: Outcome, extra: string[] = []) {
  console.log(`${step}. ${title}: ${outcome.status}`);
  const lines = [...outcome.lines, ...extra].map(tidy);
  for (const line of lines.length > 0 ? lines : ['(no output)']) console.log(`   ${line}`);
}

const skip = (step: number, title: string, reason: string) => console.log(`${step}. ${title}: skipped (${reason})`);

function listen(server: net.Server): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve((server.address() as net.AddressInfo).port));
  });
}

// A port that is free on the host now, for the server that runs inside the container.
async function freePort(): Promise<number> {
  const probe = net.createServer();
  const port = await listen(probe);
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

// The host app's proxy. It tunnels HTTPS (CONNECT) to the destinations on its list and refuses the rest.
const allowList = new Set(['example.com:443']);
const proxyLog: string[] = [];
const proxy = http.createServer((incoming, response) => {
  proxyLog.push(`proxy: ${incoming.method} ${incoming.url} denied`);
  response.writeHead(403).end();
});
proxy.on('connect', (incoming: http.IncomingMessage, client: net.Socket, head: Buffer) => {
  const target = incoming.url ?? '';
  if (!allowList.has(target)) {
    proxyLog.push(`proxy: CONNECT ${target} denied`);
    client.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n');
    return;
  }
  proxyLog.push(`proxy: CONNECT ${target} allowed`);
  const [host, port] = target.split(':');
  const upstream = net.connect(Number(port), host, () => {
    client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    upstream.write(head);
    upstream.pipe(client);
    client.pipe(upstream);
  });
  upstream.on('error', () => client.destroy());
  client.on('error', () => upstream.destroy());
});
const proxyRequests = () => (proxyLog.length > 0 ? proxyLog.splice(0) : ['proxy: no requests']);

// A server on the host's loopback.
const hostServer = http.createServer((incoming, response) => response.end('hello from the host\n'));

// A server that runs inside the container for five seconds or until it answers one request.
function containerServer(port: number, network: NetworkPolicy): ContainerRequest {
  const code = `const s=require('http').createServer((q,r)=>{r.end('hello from the container\\n');console.log('served a request');s.close()});`
    + `s.listen(${port},'127.0.0.1',()=>console.log('listening on 127.0.0.1:${port}'));`
    + `setTimeout(()=>{console.log('no client came');process.exit(3)},5000).unref()`;
  // Node.js needs UI access on Windows (lab L200-03), and the sandbox must be able to read it.
  return request(`"${process.execPath}" -e "${code}"`, network, {
    filesystem: { readonlyPaths: [path.dirname(process.execPath)] },
    ui: windows ? { disable: false } : undefined,
  });
}

// The host tries to reach the container's server until the container exits.
async function knock(port: number, running: Promise<unknown>): Promise<string> {
  let finished = false;
  running.then(() => (finished = true), () => (finished = true));
  while (!finished) {
    const reply = await new Promise<string | undefined>((resolve) => {
      const get = http.get({ host: '127.0.0.1', port, path: '/', timeout: 500, agent: false }, (response) => {
        let body = '';
        response.on('data', (chunk) => (body += chunk));
        response.on('end', () => resolve(body.trim()));
      });
      get.on('timeout', () => get.destroy());
      get.on('error', () => resolve(undefined));
    });
    if (reply !== undefined) return `host: got "${reply}"`;
    await delay(250);
  }
  return 'host: could not connect';
}

async function inbound(step: number, title: string, network: NetworkPolicy) {
  const port = await freePort();
  placeholders.set(String(port), '<server-port>');
  const pending = attempt(containerServer(port, network));
  const host = await knock(port, pending);
  print(step, title, await pending, [host]);
}

try {
  const support = getPlatformSupport();
  if (!support.isSupported) throw new Error(support.reason ?? 'MXC does not support this host.');
  console.log('MXC is supported on this host.');

  const hostPort = await listen(hostServer);
  const proxyPort = await listen(proxy);
  placeholders.set(String(hostPort), '<host-port>');
  placeholders.set(String(proxyPort), '<proxy-port>');

  console.log('\nPart 1. No network policy');
  print(1, 'Fetch https://example.com', await attempt(request(fetch('https://example.com'))));
  print(2, 'Fetch https://1.1.1.1', await attempt(request(fetch('https://1.1.1.1'))));

  console.log('\nPart 2. Allow an address and a port');
  print(3, 'Fetch https://1.1.1.1 with 1.1.1.1 port 443 allowed', await attempt(request(fetch('https://1.1.1.1'), oneAddress)));
  print(4, 'Fetch http://1.1.1.1, port 80', await attempt(request(fetch('http://1.1.1.1'), oneAddress)));
  print(5, 'Fetch https://1.0.0.1, another address', await attempt(request(fetch('https://1.0.0.1'), oneAddress)));
  print(6, 'Fetch https://1.0.0.1 with both addresses allowed', await attempt(request(fetch('https://1.0.0.1'), twoAddresses)));
  print(7, 'Fetch https://1.0.0.1 when a deny rule also names it', await attempt(request(fetch('https://1.0.0.1'), denyOne)));

  console.log('\nPart 3. Host names and DNS');
  print(8, 'Fetch https://one.one.one.one with both addresses allowed', await attempt(request(fetch('https://one.one.one.one'), twoAddresses)));
  const resolver = windows ? undefined : resolverAddress();
  if (resolver) {
    const dns = { to: [{ cidr: `${resolver}/32` }], ports: [{ protocol: 'any' as const, port: 53 }] };
    const withDns: NetworkPolicy = { egress: { default: 'deny', allow: [...twoAddresses.egress!.allow!, dns] } };
    print(9, 'Fetch it again with DNS to the resolver allowed', await attempt(request(fetch('https://one.one.one.one'), withDns)), [`DNS rule: ${resolver}/32, port 53`]);
  } else {
    skip(9, 'Fetch it again with DNS to the resolver allowed', windows ? 'Linux only' : 'no IPv4 nameserver in /etc/resolv.conf');
  }

  console.log('\nPart 4. The host\'s loopback');
  // Inside a Bubblewrap sandbox, 127.0.0.1 is the sandbox's own loopback; the host is 10.0.2.2.
  const hostUrl = `http://${windows ? '127.0.0.1' : '10.0.2.2'}:${hostPort}/`;
  print(10, 'Fetch http://127.0.0.1:<host-port>/ with no network policy', await attempt(request(fetch(`http://127.0.0.1:${hostPort}/`))));
  print(11, `Fetch ${tidy(hostUrl)} with outbound traffic allowed`, await attempt(request(fetch(hostUrl), { egress: { default: 'allow' } })));
  const loopbackAllowed: NetworkPolicy = { egress: { default: 'deny' }, ingress: { default: 'deny', hostLoopback: 'allow' } };
  print(12, 'Fetch http://127.0.0.1:<host-port>/ with host loopback allowed',
    await attempt(request(`${windows ? 'curl.exe' : 'curl'} -sS --connect-timeout 3 --max-time 15 http://127.0.0.1:${hostPort}/`, loopbackAllowed)));

  console.log('\nPart 5. A server inside the container');
  await inbound(13, 'Run a server in the container with host loopback denied', { egress: { default: 'deny' } });
  await inbound(14, 'Run it with host loopback allowed', loopbackAllowed);
  await inbound(15, 'Run it with inbound traffic allowed', { egress: { default: 'deny' }, ingress: { default: 'allow', hostLoopback: 'deny' } });

  console.log('\nPart 6. Your own allowlisting proxy');
  const proxyUrl = `http://127.0.0.1:${proxyPort}`;
  // ProcessContainer reaches a proxy that has no package identity through host loopback, which needs
  // inbound traffic allowed. Bubblewrap opens only the proxy's port and refuses both settings.
  const proxyPolicy = (forWindows: boolean): NetworkPolicy => ({
    egress: { default: 'deny' },
    ingress: forWindows ? { default: 'allow', hostLoopback: 'allow' } : { default: 'deny', hostLoopback: 'deny' },
    runtimeConfig: { networkProxy: proxyUrl },
  });
  const viaProxy = proxyPolicy(windows);
  print(16, 'Fetch https://example.com through the proxy', await attempt(request(fetch('https://example.com'), viaProxy)), proxyRequests());
  print(17, 'Fetch https://github.com through the proxy', await attempt(request(fetch('https://github.com'), viaProxy)), proxyRequests());
  print(18, 'Fetch https://example.com without the proxy', await attempt(request(fetch('https://example.com', '--noproxy example.com '), viaProxy)), proxyRequests());
  const variables = await attempt(request(windows ? 'cmd.exe /d /c set' : 'env', viaProxy));
  const proxyVariables = variables.lines.filter((line) => /^[a-z_]*proxy=/i.test(line)).sort();
  print(19, 'Print the proxy variables in the container', { status: variables.status, lines: proxyVariables.length > 0 ? proxyVariables : ['no proxy variables'] });
  print(20, `Use the ${windows ? 'Linux' : 'Windows'} proxy policy instead`, await attempt(request(fetch('https://example.com'), proxyPolicy(!windows))));
  const withRule: NetworkPolicy = { ...viaProxy, egress: { default: 'deny', allow: [{ to: cloudflare('1.1.1.1'), ports: https }] } };
  print(21, 'Add a direct allow rule to the proxy policy', await attempt(request(fetch('https://example.com'), withRule)));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  hostServer.close();
  proxy.close();
}
