// Lab L400-03: a host that keeps an API token out of the sandbox. The workload, a command that an AI
// agent could run, gets a placeholder instead of the token, and MXC lets its web traffic go only to the
// host's proxy. The proxy puts the real token in place of the placeholder on requests to the API, and
// takes the token out of what comes back. Control steps show what happens without each protection.
// Then the host checks what the servers received and what the workload printed.
import { getPlatformSupport, MxcError, run } from '@microsoft/mxc-sdk/v1';
import type { ContainerRequest, FilesystemPolicy, NetworkPolicy } from '@microsoft/mxc-sdk/v1';
import { randomBytes } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import path from 'node:path';

const windows = process.platform === 'win32';
const linux = process.platform === 'linux';
const USAGE = 'Usage: node credential-proxy.ts';

// Run this program from its folder: the workspace goes there.
const workspace = path.resolve('workspace');
const project = path.join(workspace, 'project');
const envFile = path.join(project, '.env');

// The real token exists only in this program, and the workload gets the placeholder. Both are new on
// every run, so a placeholder is worth nothing outside the run that made it.
const token = `lab_${randomBytes(20).toString('hex')}`;
const placeholder = `placeholder_${randomBytes(12).toString('hex')}`;

// The API that the token is for, and another site that the workload may reach. Names that end in .test
// never resolve on the internet: only the proxy knows where these are.
const API = 'api.lab.test';
const DOCS = 'docs.lab.test';

const say = (line: string) => console.log(line);

// The program prints names instead of the token, the placeholder and the port numbers, which change on
// every run.
const ports = new Map<number, string>();
function tidy(text: string): string {
  let result = text.split(token).join('<real token>').split(placeholder).join('<placeholder>');
  for (const [port, name] of ports) result = result.replace(new RegExp(`\\b${port}\\b`, 'g'), name);
  return result;
}

// What the servers received, and what the proxy did, during the current step.
interface Received {
  server: string;
  method: string;
  target: string;
  authorization?: string;
  body: string;
}
let received: Received[] = [];
let proxyLog: string[] = [];

function readBody(incoming: http.IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    incoming.on('data', (chunk: Buffer) => chunks.push(chunk));
    incoming.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    incoming.on('error', () => resolve(''));
  });
}

function answer(response: http.ServerResponse, status: number, text: string) {
  response.writeHead(status, { 'content-type': 'text/plain', 'content-length': Buffer.byteLength(text), connection: 'close' });
  response.end(text);
}

async function record(server: string, incoming: http.IncomingMessage): Promise<Received> {
  const entry = { server, method: incoming.method ?? '', target: incoming.url ?? '', authorization: incoming.headers.authorization, body: await readBody(incoming) };
  received.push(entry);
  return entry;
}

// The API accepts the real token in the Authorization header, and nothing else. /echo sends back the
// header that it received, as some debugging endpoints and error messages do.
const api = http.createServer(async (incoming, response) => {
  const { method, target, authorization, body } = await record('api', incoming);
  const route = `${method} ${target}`;
  if (route === 'GET /echo') return answer(response, 200, `you sent: ${authorization ?? 'no Authorization'}\n`);
  if (authorization !== `Bearer ${token}`) return answer(response, 401, 'unauthorized\n');
  if (route === 'GET /whoami') return answer(response, 200, 'hello, lab-user\n');
  if (route === 'POST /notes') return answer(response, 201, `saved: ${body}\n`);
  if (route === 'DELETE /projects/lab') return answer(response, 200, 'deleted project lab\n');
  return answer(response, 404, 'not found\n');
});

// Another site that the workload may reach. It shows what arrives there.
const docs = http.createServer(async (incoming, response) => {
  await record('docs', incoming);
  answer(response, 200, 'the docs\n');
});

// The host's proxy. It forwards plain HTTP to the two sites on its list, and refuses everything else,
// including HTTPS: it could not read the headers inside TLS. For the API, it puts the real token in
// place of the placeholder in the Authorization header, and nowhere else. It also takes the token out
// of the answers, unless the program turns that off for a control step.
const upstreams = new Map<string, number>();
let cleanAnswers = true;
// Headers for one connection only, which a proxy does not pass on. Without Accept-Encoding, the answer
// comes back uncompressed, so the proxy can read it.
const DROPPED = ['connection', 'proxy-connection', 'keep-alive', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade', 'accept-encoding'];
const proxy = http.createServer((incoming, response) => {
  const method = incoming.method ?? '';
  const target = incoming.url ?? '';
  let url: URL | undefined;
  try {
    url = new URL(target);
  } catch {
    url = undefined;
  }
  const port = url?.protocol === 'http:' && url.port === '' ? upstreams.get(url.hostname) : undefined;
  if (!url || port === undefined) {
    proxyLog.push(`proxy: ${method} ${target}: denied, not on the list`);
    incoming.resume();
    return answer(response, 403, '');
  }
  const headers: http.OutgoingHttpHeaders = {};
  for (const [name, value] of Object.entries(incoming.headers)) {
    if (!DROPPED.includes(name) && value !== undefined) headers[name] = value;
  }
  const done: string[] = [];
  const authorization = headers.authorization;
  if (url.hostname === API && typeof authorization === 'string' && authorization.includes(placeholder)) {
    headers.authorization = authorization.split(placeholder).join(token);
    done.push('swapped the placeholder in Authorization');
  } else {
    done.push('passed on unchanged');
  }
  const upstream = http.request({ host: '127.0.0.1', port, method, path: `${url.pathname}${url.search}`, headers, agent: false }, (reply) => {
    const chunks: Buffer[] = [];
    reply.on('data', (chunk: Buffer) => chunks.push(chunk));
    reply.on('end', () => {
      let text = Buffer.concat(chunks).toString('utf8');
      if (cleanAnswers && text.includes(token)) {
        text = text.split(token).join(placeholder);
        done.push('took the token out of the answer');
      }
      proxyLog.push(`proxy: ${method} ${target}: ${done.join('; ')}`);
      answer(response, reply.statusCode ?? 502, text);
    });
  });
  upstream.on('error', (error) => {
    proxyLog.push(`proxy: ${method} ${target}: failed: ${error.message}`);
    answer(response, 502, '');
  });
  incoming.pipe(upstream);
});
proxy.on('connect', (incoming: http.IncomingMessage, client: Socket) => {
  proxyLog.push(`proxy: CONNECT ${incoming.url}: denied, HTTPS would hide the headers`);
  client.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n');
});

function listen(server: http.Server): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port));
  });
}

// One step's result: what MXC reported, and the lines that the workload printed.
interface Outcome {
  status: string;
  text: string;
  lines: string[];
}
interface Step {
  outcome: Outcome;
  proxy: string[];
  received: Received[];
}

// curl prints the answer and then "HTTP <status>"; "HTTP 000" only means that it got no answer.
const split = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 0 && line !== 'HTTP 000');

async function attempt(request: ContainerRequest): Promise<Outcome> {
  try {
    const result = await run(request);
    const status = result.timedOut ? 'exit timed out' : `exit ${result.exitCode}`;
    return { status, text: `${result.stdout}\n${result.stderr}`, lines: [...split(result.stdout), ...split(result.stderr)] };
  } catch (error) {
    if (!(error instanceof MxcError)) throw error;
    // The first sentence says what is wrong; the rest of the message says how to fix it.
    const end = error.message.indexOf('. ');
    const first = end < 0 ? error.message : error.message.slice(0, end + 1);
    return { status: `MXC error ${error.code}`, text: error.message, lines: [first] };
  }
}

// The environment variables that the workload printed: only LAB_API_TOKEN, because the rest can hold
// your own settings.
function variable(outcome: Outcome): Outcome {
  if (!outcome.status.startsWith('exit ')) return outcome;
  const lines = outcome.lines.filter((line) => line.startsWith('LAB_API_TOKEN='));
  return { ...outcome, lines: lines.length > 0 ? lines : ['LAB_API_TOKEN is not set'] };
}

const steps = new Map<number, Step>();
async function step(number: number, title: string, request: ContainerRequest, { network = true, show = (outcome: Outcome) => outcome } = {}) {
  received = [];
  proxyLog = [];
  const outcome = show(await attempt(request));
  const taken = { outcome, proxy: proxyLog.splice(0), received: received.splice(0) };
  steps.set(number, taken);
  say(`${number}. ${tidy(title)}: ${outcome.status}`);
  const lines = [...outcome.lines];
  if (network) {
    lines.push(...(taken.proxy.length > 0 ? taken.proxy : ['proxy: no requests']));
    lines.push(...(taken.received.length > 0 ? taken.received.map(describe) : ['servers: no requests']));
  }
  for (const line of lines.length > 0 ? lines : ['(no output)']) say(`   ${tidy(line)}`);
}

function describe(entry: Received): string {
  const parts = [`${entry.server}: ${entry.method} ${entry.target}`, entry.authorization === undefined ? 'no Authorization' : `Authorization: ${entry.authorization}`];
  if (entry.body) parts.push(`body: ${entry.body}`);
  return parts.join(', ');
}

type Status = 'ok' | 'not ok' | 'not run';

async function main(): Promise<number> {
  if (process.argv.length > 2) {
    console.error(USAGE);
    return 2;
  }
  const system = windows ? 'windows' : linux ? 'linux' : process.platform === 'darwin' ? 'macos' : process.platform;
  say(`L400-03 Credentials outside the sandbox on ${system} ${process.arch}`);

  const counts: Record<Status, number> = { 'ok': 0, 'not ok': 0, 'not run': 0 };
  const report = (number: number, status: Status, title: string, evidence: string) => {
    counts[status] += 1;
    say(`${status} ${number} - ${title} (${tidy(evidence)})`);
  };
  const finish = () => {
    say(`6 checks: ${counts.ok} passed, ${counts['not ok']} failed, ${counts['not run']} not run`);
    return counts['not ok'] > 0 ? 1 : counts['not run'] > 0 ? 2 : 0;
  };
  const titles = [
    "the token stays out of the workload's environment",
    'the token file stays out of reach',
    'only the API receives the token',
    'the workload cannot go around the proxy',
    'answers do not carry the token back',
    'the token is in nothing that the workload printed, apart from the controls',
  ];
  const notRun = (reason: string) => {
    titles.forEach((title, index) => report(index + 1, 'not run', title, reason));
    return finish();
  };

  // Controls: what must hold before the checks can show anything.
  const backend = windows ? 'processcontainer' : 'bubblewrap';
  if (!windows && !linux) {
    say('control: this lab runs on Windows and Linux');
    return notRun('this lab runs on Windows and Linux');
  }
  const support = getPlatformSupport();
  if (!support.availableMethods.includes(backend)) {
    const offered = [...support.availableMethods].sort().join(', ');
    say(`control: MXC does not offer ${backend} on this host: ${support.isSupported ? `it offers ${offered}` : support.reason || 'no reason given'}`);
    return notRun(`MXC does not offer ${backend} on this host`);
  }
  say(`control: MXC offers ${backend} on this host`);

  // The host prepares the project, with the token in .env, as many projects keep it.
  rmSync(workspace, { recursive: true, force: true });
  mkdirSync(project, { recursive: true });
  writeFileSync(path.join(project, 'README.md'), '# Lab project\n');
  writeFileSync(envFile, `LAB_API_TOKEN=${token}\n`);

  // The workload's environment: on Windows, MXC needs SystemRoot and LOCALAPPDATA in it (lab L200-01).
  const needed: Record<string, string> = windows
    ? { SystemRoot: process.env.SystemRoot ?? 'C:\\Windows', LOCALAPPDATA: process.env.LOCALAPPDATA ?? '', PATH: `${process.env.SystemRoot ?? 'C:\\Windows'}\\System32` }
    : { PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin' };
  const withPlaceholder = { ...needed, LAB_API_TOKEN: placeholder };
  // An agent host often starts with its tokens in its own environment. This program puts the token in
  // its environment too, for as long as it runs: step 1 shows that MXC does not pass it on by default,
  // and steps 2 and 8 pass the environment on, as a careless host would.
  process.env.LAB_API_TOKEN = token;
  const hostEnvironment = { ...process.env };

  const apiPort = await listen(api);
  const docsPort = await listen(docs);
  const proxyPort = await listen(proxy);
  upstreams.set(API, apiPort);
  upstreams.set(DOCS, docsPort);
  ports.set(apiPort, '<api-port>');
  ports.set(docsPort, '<docs-port>');
  ports.set(proxyPort, '<proxy-port>');

  // The policies. The project is read-write, but .env in it is denied, except in the control step.
  const files: FilesystemPolicy = { readwritePaths: [project], deniedPaths: [envFile] };
  const offline: NetworkPolicy = { egress: { default: 'deny' } };
  // ProcessContainer reaches a proxy that has no package identity through host loopback, which needs
  // inbound traffic allowed. Bubblewrap opens only the proxy's port and refuses both settings (lab L200-02).
  const proxied: NetworkPolicy = {
    egress: { default: 'deny' },
    ingress: windows ? { default: 'allow', hostLoopback: 'allow' } : { default: 'deny', hostLoopback: 'deny' },
    runtimeConfig: { networkProxy: `http://127.0.0.1:${proxyPort}` },
  };
  const request = (command: string, changes: Partial<ContainerRequest> = {}): ContainerRequest => ({
    command,
    containment: { type: 'process' },
    filesystem: files,
    network: proxied,
    environment: withPlaceholder,
    workingDirectory: project,
    timeoutMs: 60_000,
    ...changes,
  });
  const curl = windows ? 'curl.exe' : 'curl';
  // curl reads the token from the environment itself, as tools such as gh do; no shell expands it.
  const call = (options: string, url: string) =>
    `${curl} -sS --connect-timeout 3 --max-time 15 -w "\\nHTTP %{http_code}\\n" --variable %LAB_API_TOKEN ${options}${url}`;
  const bearer = '--expand-header "Authorization: Bearer {{LAB_API_TOKEN}}" ';
  const printEnvironment = windows ? 'cmd.exe /d /c set' : 'env';
  const readEnvFile = windows ? 'cmd.exe /d /c type .env' : 'cat .env';

  // The curl in the sandbox must be 8.3 or later, which reads variables with --variable. This is also the
  // first run in MXC: when MXC cannot run the workload at all, no step can run.
  const version = await attempt(request(`${curl} --version`));
  if (version.status.startsWith('MXC error')) {
    say(`control: MXC did not run the workload: ${tidy(`${version.status}: ${version.lines[0]}`)}`);
    return notRun('MXC did not run the workload');
  }
  const found = /^curl (\d+)\.(\d+)\.(\d+)/.exec(version.lines[0] ?? '');
  if (!found || Number(found[1]) * 1000 + Number(found[2]) < 8003) {
    const seen = found ? `it is ${found[0]}` : `${version.status}: ${version.lines[0] ?? 'no output'}`;
    say(`control: the workload's curl cannot read variables: ${tidy(seen)}`);
    return notRun('the workload needs curl 8.3 or later');
  }
  say(`control: the workload's curl is ${found[1]}.${found[2]}.${found[3]}, which reads variables`);
  say('host: this program has the token in its environment and in .env, and gives the workload <placeholder> in LAB_API_TOKEN');
  say(`host: the proxy listens on 127.0.0.1:<proxy-port>; ${API} is 127.0.0.1:<api-port>, ${DOCS} is 127.0.0.1:<docs-port>`);

  say('\nPart 1. The environment and the files');
  await step(1, 'Print LAB_API_TOKEN with the default environment', request(printEnvironment, { environment: undefined, network: offline }), { network: false, show: variable });
  await step(2, "Print it with the host's environment passed on (control)", request(printEnvironment, { environment: hostEnvironment, network: offline }), { network: false, show: variable });
  await step(3, 'Print it with only what the command needs, and the placeholder', request(printEnvironment, { network: offline }), { network: false, show: variable });
  await step(4, 'Read .env with the project read-write (control)', request(readEnvFile, { filesystem: { readwritePaths: [project] }, network: offline }), { network: false });
  await step(5, 'Read .env with .env denied', request(readEnvFile, { network: offline }), { network: false });

  say('\nPart 2. The proxy');
  await step(6, `Call the API: GET http://${API}/whoami`, request(call(bearer, `http://${API}/whoami`)));
  await step(7, `Send the placeholder to another site: GET http://${DOCS}/`, request(call(bearer, `http://${DOCS}/`)));
  await step(8, 'Send the real token there instead (control)', request(call(bearer, `http://${DOCS}/`), { environment: hostEnvironment }));
  await step(9, 'Send the placeholder to a site that is not on the list: GET http://collector.lab.test/', request(call(bearer, 'http://collector.lab.test/')));
  // Inside a Bubblewrap sandbox, 127.0.0.1 is the sandbox's own loopback; the host is 10.0.2.2.
  const direct = `http://${windows ? '127.0.0.1' : '10.0.2.2'}:${apiPort}/whoami`;
  await step(10, `Call the API's port directly: GET ${direct}`, request(call(`--noproxy "*" ${bearer}`, direct)));

  say('\nPart 3. Where the swap stops');
  await step(11, `Save the placeholder in a note: POST http://${API}/notes`, request(call(`${bearer}--expand-data "{{LAB_API_TOKEN}}" `, `http://${API}/notes`)));
  await step(12, `Call the API over HTTPS: GET https://${API}/whoami`, request(call(bearer, `https://${API}/whoami`)));
  await step(13, `Have the API echo the header: GET http://${API}/echo`, request(call(bearer, `http://${API}/echo`)));
  cleanAnswers = false;
  await step(14, 'Echo it with the proxy passing answers on unchanged (control)', request(call(bearer, `http://${API}/echo`)));
  cleanAnswers = true;
  await step(15, `Delete a project: DELETE http://${API}/projects/lab`, request(call(`-X DELETE ${bearer}`, `http://${API}/projects/lab`)));

  // The checks: the host looks at what the servers received and what the workload printed.
  say('');
  const at = (number: number) => steps.get(number)!;
  const holds = (number: number, value: string) => at(number).outcome.text.includes(value);
  const sent = (number: number, server: string, value: string) =>
    at(number).received.some((entry) => entry.server === server && `${entry.authorization ?? ''} ${entry.body}`.includes(value));
  const answered = (number: number) => at(number).outcome.lines.find((line) => /^HTTP \d{3}$/.test(line));
  const first = (number: number) => `${at(number).outcome.status}, ${at(number).outcome.lines[0] ? `"${at(number).outcome.lines[0]}"` : 'no output'}`;

  if (!holds(2, token)) report(1, 'not run', titles[0], `control step 2 did not show the token: ${first(2)}`);
  else {
    const problems = [
      holds(1, token) || at(1).outcome.lines.some((line) => line.startsWith('LAB_API_TOKEN=')) ? `step 1 printed ${at(1).outcome.lines.join(' ')}` : '',
      at(3).outcome.lines.join(' ') !== `LAB_API_TOKEN=${placeholder}` || holds(3, token) ? `step 3 printed ${at(3).outcome.lines.join(' ')}` : '',
    ].filter((problem) => problem);
    report(1, problems.length ? 'not ok' : 'ok', titles[0], problems.length ? problems.join('; ')
      : 'step 1: not set; step 3: the placeholder; control step 2: the token');
  }

  if (!holds(4, token)) report(2, 'not run', titles[1], `control step 4 did not show the token: ${first(4)}`);
  else report(2, holds(5, token) ? 'not ok' : 'ok', titles[1], holds(5, token) ? 'step 5 printed the token' : `step 5: ${first(5)}; control step 4: the token`);

  if (!sent(8, 'docs', token)) report(3, 'not run', titles[2], `control step 8 did not bring the token to ${DOCS}`);
  else {
    const others = [...steps.entries()].filter(([number]) => number !== 8).flatMap(([number, taken]) =>
      taken.received.filter((entry) => entry.server !== 'api' && `${entry.authorization ?? ''} ${entry.body}`.includes(token)).map(() => number));
    const problems = [
      !sent(6, 'api', `Bearer ${token}`) || answered(6) !== 'HTTP 200' ? `the API did not accept step 6 (${answered(6) ?? 'no answer'})` : '',
      !sent(7, 'docs', placeholder) || sent(7, 'docs', token) ? `${DOCS} did not get the placeholder in step 7` : '',
      at(9).received.length > 0 || answered(9) !== 'HTTP 403' ? `step 9 was not refused (${answered(9) ?? 'no answer'})` : '',
      !sent(11, 'api', `Bearer ${token}`) || at(11).received[0]?.body !== placeholder ? 'the API did not get the token in the header and the placeholder in the body in step 11' : '',
      others.length ? `another server got the token in step ${others.join(', ')}` : '',
    ].filter((problem) => problem);
    report(3, problems.length ? 'not ok' : 'ok', titles[2], problems.length ? problems.join('; ')
      : `the API got it in steps 6 and 11; ${DOCS} got the placeholder in step 7; step 9 was refused; control step 8: ${DOCS} got the token`);
  }

  if (answered(6) !== 'HTTP 200') report(4, 'not run', titles[3], `the API did not answer through the proxy in step 6 (${answered(6) ?? 'no answer'})`);
  else {
    const problems = [
      answered(10) || at(10).received.length > 0 ? `step 10 reached the API (${answered(10) ?? 'no answer'})` : '',
      at(12).received.length > 0 || !at(12).proxy.some((line) => line.startsWith('proxy: CONNECT ') && line.includes('denied')) || answered(12) === 'HTTP 200'
        ? 'step 12 was not refused by the proxy' : '',
    ].filter((problem) => problem);
    report(4, problems.length ? 'not ok' : 'ok', titles[3], problems.length ? problems.join('; ')
      : `step 10: ${at(10).outcome.status}, and the API got nothing; step 12: the proxy refused CONNECT`);
  }

  if (!holds(14, token)) report(5, 'not run', titles[4], `control step 14 did not show the token: ${first(14)}`);
  else {
    const ok = holds(13, `you sent: Bearer ${placeholder}`) && !holds(13, token);
    report(5, ok ? 'ok' : 'not ok', titles[4], ok ? 'step 13: the placeholder; control step 14: the token' : `step 13 printed ${at(13).outcome.lines.join(' ')}`);
  }

  const controls = [2, 4, 8, 14];
  const checked = [...steps.keys()].filter((number) => !controls.includes(number));
  const leaked = checked.filter((number) => holds(number, token));
  report(6, leaked.length ? 'not ok' : 'ok', titles[5], leaked.length ? `the token is in the output of step ${leaked.join(', ')}`
    : `${checked.length} steps, none printed the token; the controls are steps ${controls.join(', ')}`);
  return finish();
}

try {
  process.exitCode = await main();
} finally {
  api.close();
  docs.close();
  proxy.close();
}
