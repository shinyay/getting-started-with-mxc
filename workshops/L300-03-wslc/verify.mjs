// Verifies lab L300-03 on Windows. For each SDK language it first leaves a provisioned WSLc container
// behind with wxc-exec, as an interrupted run would; then it builds and runs the program, checks every
// step, and checks with wxc-exec that both containers are gone afterwards. Before it creates anything,
// it deprovisions a container whose ID an earlier run left in a program's workspace\container-id.txt,
// as the program does when it starts. On other systems it checks only that each program stops with
// its message, because WSLc is a Windows backend.
//
// Usage: node verify.mjs [--lang node,dotnet,rust] [--rust-exe <path>] [--save <folder> | --replay <folder>]
//   --lang      the languages to run (all three by default). A language whose tools are missing
//               is skipped, with the reason.
//   --rust-exe  run this prebuilt Rust program instead of building it with cargo.
//   --save      also write what each program printed, and what was left afterwards, to
//               <folder>\<language>.json.
//   --replay    check the files that --save wrote instead of running the programs. Nothing is
//               created: use it to check a run again, or to test this script.
// wxc-exec is found through the MXC_EXECUTOR environment variable (a full path) or PATH. Without
// it, the programs run without a leftover container, and the script cannot check that the
// containers are gone. The Rust program needs wslcsdk.dll, wxc-wslc-daemon.exe and
// mxc-wslc-gateway.tar next to it: the script copies the missing ones from the folder of wxc-exec.

import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Checks, expect, findExecutor, findOnPath, firstLine, hostDescription, mxcError, run } from '../_shared/verify.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const windows = process.platform === 'win32';
const { values: options } = parseArgs({
  options: {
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
const replay = options.replay ? path.resolve(options.replay) : null;

// The SDK version that each program uses, read from its project files.
function sdkVersion(language) {
  try {
    if (language === 'node') {
      const lock = JSON.parse(readFileSync(path.join(here, 'node', 'package-lock.json'), 'utf8'));
      return lock.packages['node_modules/@microsoft/mxc-sdk'].version;
    }
    if (language === 'dotnet') {
      const project = readFileSync(path.join(here, 'dotnet', 'LinuxTools.csproj'), 'utf8');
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

// The request files that wxc-exec reads. The README uses them too.
const configs = path.join(here, 'configs');
const executor = windows && !replay ? findExecutor('wxc-exec') : null;

// The files that WSLc needs next to the Rust program; the release zip has them next to wxc-exec.
const WSLC_FILES = ['wslcsdk.dll', 'wxc-wslc-daemon.exe', 'mxc-wslc-gateway.tar'];

function placeWslcFiles(folder) {
  const missing = WSLC_FILES.filter((name) => !existsSync(path.join(folder, name)));
  if (missing.length === 0) return '';
  const source = executor && path.dirname(executor);
  const copyable = source && missing.every((name) => existsSync(path.join(source, name)));
  expect(copyable, `${missing.join(', ')} not found next to the program: copy them there from the x64 folder of the release zip (see the README)`);
  for (const name of missing) copyFileSync(path.join(source, name), path.join(folder, name));
  return `; copied ${missing.join(', ')} from the folder of wxc-exec`;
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
      return { file: process.execPath, args: ['linux-tools.ts'] };
    },
  },
  dotnet: {
    label: 'C#',
    prepare(cwd) {
      const dotnet = findOnPath('dotnet');
      if (!dotnet) return 'dotnet was not found on PATH';
      const built = run(dotnet, ['build', '-nologo', '-v', 'q'], { cwd, timeoutMs: 900_000 });
      expect(built.code === 0, `dotnet build failed: ${tail(built.stdout || built.stderr)}`);
      return { file: dotnet, args: ['run', '--no-build'] };
    },
  },
  rust: {
    label: 'Rust',
    prepare(cwd) {
      let file;
      const prebuilt = options['rust-exe'];
      if (prebuilt) {
        expect(existsSync(prebuilt), `--rust-exe ${prebuilt} does not exist`);
        file = path.resolve(prebuilt);
      } else {
        const cargo = findOnPath('cargo');
        if (!cargo) return 'cargo was not found on PATH (or pass --rust-exe with a prebuilt program)';
        const built = run(cargo, ['build', '--locked', '--quiet'], { cwd, timeoutMs: 1_800_000 });
        expect(built.code === 0, `cargo build failed: ${tail(built.stderr || built.stdout)}`);
        file = path.join(cwd, 'target', 'debug', `l300-03-wslc${windows ? '.exe' : ''}`);
      }
      const copied = windows ? placeWslcFiles(path.dirname(file)) : '';
      return { file, args: [], copied };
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

const NOT_WINDOWS = 'This lab needs WSLc, a Windows backend; this host is not Windows.';
const LEFTOVER_LINE = 'Found .\\workspace\\container-id.txt from an earlier run: deprovisioned that container';
const CONTAINER_ID = /wslc:[0-9a-f]{32}/;
const WHOLE_ID = new RegExp(`^${CONTAINER_ID.source}$`);
const SECONDS = '\\(\\d+\\.\\d s\\)';

// WSLc mounts C:\a\b at /mnt/c/a/b, and the programs print such a path with only its first and last
// folders.
const inContainer = (windowsPath) => `/mnt/${windowsPath[0].toLowerCase()}${windowsPath.slice(2).replaceAll('\\', '/')}`;
const shortened = (linuxPath) => {
  const parts = linuxPath.split('/');
  return parts.length > 6 ? [...parts.slice(0, 3), '...', ...parts.slice(-2)].join('/') : linuxPath;
};

// Splits the program's output into its numbered steps, each with its detail lines.
function parseSteps(text) {
  const steps = new Map();
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const header = /^(\d+)\. (.+)$/.exec(line);
    if (header) {
      current = { text: header[2], details: [] };
      steps.set(Number(header[1]), current);
    } else if (current && line.startsWith('   ')) {
      current.details.push(line.trim());
    } else {
      current = null;
    }
  }
  return steps;
}

// The container that step 6 provisioned.
const containerOf = (steps) => /^Provision \(curlimages\/curl:latest\): (wslc:[0-9a-f]{32}) /.exec(steps.get(6)?.text ?? '')?.[1] ?? null;

function expectStep(steps, number, pattern, details = []) {
  const step = steps.get(number);
  expect(step, `step ${number} is missing`);
  const matches = typeof pattern === 'string' ? step.text === pattern : pattern.test(step.text);
  expect(matches, `step ${number}: "${step.text}" ${typeof pattern === 'string' ? `is not "${pattern}"` : `does not match ${pattern}`}`);
  expect(step.details.length === details.length, `step ${number}: expected ${details.length} detail line(s), got ${step.details.join(' | ') || 'none'}`);
  details.forEach((detail, index) => {
    const line = step.details[index];
    const ok = typeof detail === 'string' ? line === detail : detail.test(line);
    expect(ok, `step ${number}: detail "${line}" does not match ${detail}`);
  });
  return step;
}

// Provisions a container with wxc-exec and returns its ID.
function provisionLeftover() {
  const result = run(executor, [path.join(configs, 'leftover.provision.json'), '--operation', 'provision'], { timeoutMs: 300_000 });
  expect(!result.error, `could not run wxc-exec: ${result.error?.message}`);
  const line = result.stdout.split(/\r?\n/).find((text) => text.startsWith('{"result"'));
  expect(result.code === 0 && line, `wxc-exec provision: exit ${result.code}: ${tail(result.stdout || result.stderr, 3)}`);
  return JSON.parse(line).result.sandboxId;
}

function deprovision(id) {
  return run(executor, [path.join(configs, 'leftover.deprovision.json'), '--operation', 'deprovision', '--container-id', id], { timeoutMs: 300_000 });
}

// Whether a container is gone: deprovision reports not_provisioned for an ID that the daemon does not
// know. A container that still exists is deprovisioned by this, so the check also cleans up.
function containerGone(id) {
  if (!executor || !id) return null;
  const result = deprovision(id);
  const error = mxcError(result.stdout) ?? mxcError(result.stderr);
  if (result.code !== 0 && error?.code === 'not_provisioned') return { gone: true };
  return { gone: false, detail: result.code === 0 ? 'it still existed; the script deprovisioned it' : `exit ${result.code}: ${error ? `${error.code}: ${error.message}` : tail(result.stdout || result.stderr, 2)}` };
}

// Where the WSLc daemon that runs now was started from, as daemon.json in %TEMP% records it.
function daemonFolder(rustFolder) {
  const record = path.join(os.tmpdir(), 'mxc-wslc', 'state-aware', 'daemon.json');
  if (!existsSync(record)) return 'no daemon record';
  let pid;
  try {
    pid = JSON.parse(readFileSync(record, 'utf8')).pid;
  } catch {
    return 'an unreadable daemon record';
  }
  const script = `$ErrorActionPreference = 'Stop'; [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); (Get-Process -Id ${Number(pid)}).Path`;
  const result = run('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { timeoutMs: 60_000 });
  const exe = result.code === 0 ? result.stdout.trim() : '';
  if (!exe) return `no daemon is running (the record names process ${pid})`;
  const folder = path.dirname(exe).toLowerCase();
  if (executor && folder === path.dirname(executor).toLowerCase()) return 'the folder of wxc-exec';
  if (rustFolder && folder === rustFolder.toLowerCase()) return 'the folder of the Rust program';
  const relative = path.relative(here, exe);
  return relative.startsWith('..') || path.isAbsolute(relative) ? `another folder (${path.basename(exe)})` : relative;
}

// Runs one program on Windows and returns what the checks need: what it printed, and what was
// left afterwards. Returns null when the language is skipped or could not be prepared.
function collect(name, label) {
  const cwd = path.join(here, name);
  const workspace = path.join(cwd, 'workspace');
  const idFile = path.join(workspace, 'container-id.txt');
  let program;
  let failure;
  try {
    program = languages[name].prepare(cwd);
  } catch (error) {
    failure = error;
  }
  if (typeof program === 'string') {
    // Not a failure: the tools for this language are not installed here.
    checks.skip(`${label}: the Linux tools program`, program);
    return null;
  }
  const prepared = checks.check(`${label}: install or build the program`, () => {
    if (failure) throw failure;
    const relative = path.relative(here, program.file);
    const shown = relative.startsWith('..') || path.isAbsolute(relative) ? path.basename(program.file) : relative;
    return `${shown}${program.copied ?? ''}`;
  });
  if (!prepared) return null;

  // Start without a workspace, so the checks see only what this run wrote.
  rmSync(workspace, { recursive: true, force: true });

  // An interrupted run leaves its container ID in workspace\container-id.txt.
  let leftover = null;
  if (!windows) {
    // The programs stop before they look for it.
  } else if (!executor) {
    checks.skip(`${label}: leave a container behind for the program to find`, 'wxc-exec was not found: set MXC_EXECUTOR to its full path, or add its folder to PATH');
  } else {
    checks.check(`${label}: leave a container behind for the program to find (wxc-exec provision)`, () => {
      leftover = provisionLeftover();
      cleanup.push({ label, id: leftover });
      mkdirSync(workspace, { recursive: true });
      writeFileSync(idFile, `${leftover}\n`);
      return `${leftover}, its ID in .\\workspace\\container-id.txt`;
    });
  }

  const result = run(program.file, program.args, { cwd, timeoutMs: 600_000 });
  // A program that failed, or that the time limit stopped, may have left its container. Its ID is in
  // container-id.txt and in step 6 of the output, so remove the container at the end.
  const container = windows ? containerOf(parseSteps(result.stdout)) : null;
  if (windows) {
    remember(label, container);
    if (existsSync(idFile)) remember(label, readFileSync(idFile, 'utf8').trim());
  }
  if (result.error) {
    checks.check(`${label}: the program runs`, () => expect(false, `could not run: ${result.error.message}`));
    return null;
  }
  const facts = { language: name, windows, code: result.code, stdout: result.stdout, stderr: result.stderr, workspace: existsSync(workspace) };
  if (!windows) return facts;

  const fromLinux = path.join(workspace, 'from-linux.txt');
  return {
    ...facts,
    directory: shortened(inContainer(workspace)),
    fromLinux: existsSync(fromLinux) ? readFileSync(fromLinux, 'utf8') : null,
    idFile: existsSync(idFile),
    daemon: daemonFolder(name === 'rust' ? path.dirname(program.file) : null),
    leftover: leftover && { id: leftover, ...containerGone(leftover) },
    container: container && containerGone(container),
  };
}

// Checks one program's run from its facts, which collect gathered or --replay read.
function judge(name, label, facts) {
  if (!facts.windows) {
    checks.check(`${label}: the program stops on a host that is not Windows`, () => {
      expect(facts.code === 1, `expected exit 1, got exit ${facts.code}: ${tail(facts.stdout || facts.stderr, 3)}`);
      expect(facts.stderr.trim() === NOT_WINDOWS, `stderr: ${tail(facts.stderr, 3) || '(nothing)'}`);
      expect(facts.stdout.trim() === '', `stdout: ${tail(facts.stdout, 3)}`);
      expect(!facts.workspace, 'it created the workspace');
      return `exit 1: ${NOT_WINDOWS}`;
    });
    return;
  }

  const steps = parseSteps(facts.stdout);
  const text = facts.stdout.split(/\r?\n/).map((line) => line.trimEnd()).join('\n').trim();
  const container = containerOf(steps);
  const ran = checks.check(`${label}: the program runs, and this host can run WSLc containers`, () => {
    expect(steps.get(1)?.text !== 'Can this host run WSLc containers: no', 'this host cannot run WSLc containers; see the prerequisites in the README');
    // The first line of stderr says what went wrong, also when the program crashed.
    expect(facts.code === 0, `exit ${facts.code}: ${firstLine(facts.stderr) || tail(facts.stdout, 1)}`);
    expect(facts.stderr.trim() === '', `stderr: ${tail(facts.stderr, 3)}`);
    expect(steps.size === 18, `found ${steps.size} of the 18 steps`);
    expectStep(steps, 1, 'Can this host run WSLc containers: yes');
    return 'exit 0, 18 steps';
  });
  if (!ran) return;
  outputs.set(label, text);

  if (facts.leftover) {
    checks.check(`${label}: the container that an earlier run left is deprovisioned first`, () => {
      const first = text.split('\n')[0];
      expect(first === LEFTOVER_LINE, `first line: ${first}`);
      expect(facts.leftover.gone, `${facts.leftover.id} was not gone: ${facts.leftover.detail}`);
      return `${facts.leftover.id} is gone (wxc-exec deprovision: not_provisioned)`;
    });
  } else {
    checks.check(`${label}: without a leftover, the program starts with part 1`, () => {
      expect(text.startsWith('Part 1. One-shot runs in an isolated container'), `first line: ${text.split('\n')[0]}`);
      return 'no "Found" line';
    });
  }

  checks.check(`${label}: part 1: Linux tools run on a Windows folder without a network, and an image that is not in the store is refused`, () => {
    expectStep(steps, 2, new RegExp(`^Run Linux tools on a Windows folder \\(alpine:latest\\): exit 0 ${SECONDS}$`), [
      /^kernel: Linux \S+-microsoft-standard-WSL2$/,
      /^distribution: Alpine Linux v\d+\.\d+$/,
      'user: root (uid 0)',
      `directory: ${facts.directory} (the workspace folder)`,
      'network: blocked',
      'Windows reads workspace\\from-linux.txt, which awk wrote from input.txt: "total: 405"',
    ]);
    expect(facts.fromLinux?.trim() === 'total: 405', `.\\workspace\\from-linux.txt says ${JSON.stringify(facts.fromLinux)}`);
    const refused = "policy_validation: WSLC image 'python:3.12-alpine' is not cached, and this sandbox's egress default is deny.";
    const python = steps.get(3)?.text ?? '';
    expect(!/: exit \d+ \(/.test(python), `step 3: "${python}": python:3.12-alpine is in the image store; the lab expects it not to be (see the checkpoints in the README)`);
    expectStep(steps, 3, new RegExp(`^Run an image that you did not put in the store \\(python:3\\.12-alpine\\): ${escape(refused)} ${SECONDS}$`));
    return `${steps.get(2).details[0]}; ${refused}`;
  });

  checks.check(`${label}: part 2: a server in an otherwise isolated container answers on 127.0.0.1 through a port mapping`, () => {
    const served = expectStep(steps, 4, new RegExp(`^Serve on port 8080 in the container, mapped to 127\\.0\\.0\\.1:<port> on Windows: exit 0 \\((\\d+\\.\\d) s\\)$`), [
      /^Windows asked http:\/\/127\.0\.0\.1:<port>\/ and got: 200 "hello from wslc" \(after (\d+\.\d) s\)$/,
      'the server in the container saw: GET / HTTP/1.1',
    ]);
    // nc ends when the client closes the connection, so the run ends soon after the answer.
    const total = Number(/\((\d+\.\d) s\)$/.exec(served.text)[1]);
    const answered = Number(/\(after (\d+\.\d) s\)$/.exec(served.details[0])[1]);
    expect(total - answered < 10, `the run ended ${(total - answered).toFixed(1)} s after the answer; the client may have kept the connection open`);
    return `200 "hello from wslc" after ${answered.toFixed(1)} s; the run ended ${(total - answered).toFixed(1)} s later`;
  });

  checks.check(`${label}: part 3: provision and start a container behind the built-in proxy; commands run as the image's user`, () => {
    expectStep(steps, 5, 'Validate the provision request: passes, 0 warning(s)');
    expectStep(steps, 6, new RegExp(`^Provision \\(curlimages/curl:latest\\): wslc:[0-9a-f]{32} ${SECONDS}$`), [
      'saved the container ID to .\\workspace\\container-id.txt',
    ]);
    expectStep(steps, 7, new RegExp(`^Start ${SECONDS}$`));
    expectStep(steps, 8, 'Who runs the commands, and leave a file in /tmp: exit 0', [
      /^uid=100\(curl_user\) gid=101\(curl_group\)/,
      'wrote /tmp/state.txt',
    ]);
    return `${container}, uid=100(curl_user)`;
  });

  checks.check(`${label}: part 3: the proxy lets out only HTTPS to 1.1.1.1, and the host's 127.0.0.1 is reachable at host.wslc.internal`, () => {
    const first = steps.get(9)?.details[0] ?? '';
    expect(!/CONNECT 5\d\d/.test(first), `step 9: "${first}": the proxy could not reach 1.1.1.1:443; this step needs internet access`);
    expectStep(steps, 9, 'Five requests: exit 0', [
      /^https:\/\/1\.1\.1\.1\/ -> CONNECT 200, HTTP [1-5]\d\d, curl exit 0$/,
      'https://1.0.0.1/ -> CONNECT 403, HTTP 000, curl exit 7',
      'http://1.1.1.1/ -> CONNECT 000, HTTP 403, curl exit 0',
      'https://www.microsoft.com/ -> CONNECT 403, HTTP 000, curl exit 7',
      'https://1.1.1.1/ without the proxy -> CONNECT 000, HTTP 000, curl exit 7',
    ]);
    expectStep(steps, 10, "Ask the host's server at host.wslc.internal: exit 0", ["reply: host says <token> (this run's token)"]);
    expectStep(steps, 11, 'The proxy variables of the commands: exit 0', [
      /^ALL_PROXY, FTP_PROXY, HTTPS_PROXY, HTTP_PROXY, all_proxy, ftp_proxy, http_proxy, https_proxy = http:\/\/10\.231\.\d{1,3}\.254:3128$/,
      'NODE_USE_ENV_PROXY = 1',
      'NO_PROXY, no_proxy = host.wslc.internal',
    ]);
    const proxy = / = (http:\/\/\S+)$/.exec(steps.get(11).details[0])[1];
    return `allowed: ${first.split(' -> ')[1]}; denied: CONNECT 403; the proxy is ${proxy}`;
  });

  checks.check(`${label}: part 3: /tmp survives commands and a stop; a stopped or removed container refuses commands`, () => {
    expectStep(steps, 12, 'Read /tmp/state.txt in the next command: exit 0; kept');
    expectStep(steps, 13, new RegExp(`^Stop ${SECONDS}$`));
    expectStep(steps, 14, `Run a command while it is stopped: not_started: sandbox ${container} is not started`);
    expectStep(steps, 15, new RegExp(`^Start again ${SECONDS}$`));
    expectStep(steps, 16, 'Read /tmp/state.txt after the stop: exit 0; kept');
    expectStep(steps, 17, new RegExp(`^Deprovision ${SECONDS}$`));
    expectStep(steps, 18, `Run a command after deprovision: not_provisioned: unknown sandbox ${container}`);
    expect(!facts.idFile, '.\\workspace\\container-id.txt still exists');
    if (facts.container) expect(facts.container.gone, `${container} was not gone: ${facts.container.detail}`);
    return `not_started, then not_provisioned; ${facts.container ? `${container} is gone (wxc-exec deprovision: not_provisioned)` : 'not checked with wxc-exec'}`;
  });

  checks.note(`${label}: where the WSLc daemon that ran the lifecycle steps was started from`, facts.daemon);
}

const versions = selected.map((name) => `${name} ${sdkVersion(name)}`).join(', ');
const source = replay ? `, replaying ${path.basename(replay)}` : '';
const checks = new Checks(`L300-03 verification: ${hostDescription()}, MXC SDK (${versions})${source}`);
const outputs = new Map();
// Containers that a run created, to remove at the end if a program did not.
const cleanup = [];

// Adds a container to the cleanup list, unless it is there already.
function remember(label, id) {
  if (id && WHOLE_ID.test(id) && !cleanup.some((entry) => entry.id === id)) cleanup.push({ label, id });
}

// The ID in container-id.txt is the only way to reach a container again, and each run starts by
// removing the workspace. So before anything is created, deprovision a container whose ID an earlier
// run left, as the program does when it starts. Without wxc-exec, stop instead.
if (windows && !replay) {
  let blocked = false;
  const block = (label, message) => {
    blocked = true;
    checks.check(`${label}: no container is left from an earlier run`, () => expect(false, message));
  };
  for (const name of selected) {
    const { label } = languages[name];
    const idFile = path.join(here, name, 'workspace', 'container-id.txt');
    if (!existsSync(idFile)) continue;
    const id = readFileSync(idFile, 'utf8').trim();
    if (!WHOLE_ID.test(id)) {
      block(label, '.\\workspace\\container-id.txt does not hold a WSLc container ID. Check it, and delete it if no container uses it');
      continue;
    }
    if (!executor) {
      block(label, `.\\workspace\\container-id.txt names ${id}, and without wxc-exec this script cannot remove it. Run the ${label} program once, which deprovisions that container first, or deprovision it as "Clean up" in the README shows; then run this script again`);
      continue;
    }
    const result = deprovision(id);
    const error = mxcError(result.stdout) ?? mxcError(result.stderr);
    if (result.code === 0 || error?.code === 'not_provisioned') {
      rmSync(idFile);
      checks.note(`${label}: an earlier run left .\\workspace\\container-id.txt`, result.code === 0
        ? `${id} still existed: the script deprovisioned it with wxc-exec and removed the file`
        : `${id} is gone (wxc-exec deprovision: not_provisioned), so the file was removed`);
      continue;
    }
    block(label, `.\\workspace\\container-id.txt names ${id}, and wxc-exec could not deprovision it: ${result.error ? result.error.message : `exit ${result.code}: ${error ? `${error.code}: ${error.message}` : tail(result.stdout || result.stderr, 3)}`}`);
  }
  if (blocked) process.exit(checks.report());
}

for (const name of selected) {
  const { label } = languages[name];
  let facts;
  if (replay) {
    const file = path.join(replay, `${name}.json`);
    if (!existsSync(file)) {
      checks.skip(`${label}: the Linux tools program`, `${file} does not exist`);
      continue;
    }
    facts = JSON.parse(readFileSync(file, 'utf8'));
  } else {
    facts = collect(name, label);
    if (!facts) continue;
    if (options.save) {
      mkdirSync(options.save, { recursive: true });
      writeFileSync(path.join(options.save, `${name}.json`), `${JSON.stringify(facts, null, 2)}\n`);
    }
  }
  judge(name, label, facts);
}

// The outputs differ only in timings, container IDs, the folder of each language and the address of
// the proxy. The line about a leftover container depends on the run, so the comparison starts at part 1.
if (outputs.size >= 2) {
  checks.check('All programs print the same output from part 1 on, apart from timings, container IDs and folders', () => {
    const normalized = [...outputs.entries()].map(([label, text]) => [
      label,
      text
        .slice(Math.max(0, text.indexOf('Part 1. ')))
        .replace(/\((after )?\d+\.\d s\)/g, '($1N s)')
        .replace(new RegExp(CONTAINER_ID.source, 'g'), 'wslc:<id>')
        .replace(/\/[^/ ]+\/workspace \(the workspace folder\)$/m, '/<language>/workspace (the workspace folder)')
        .replace(/10\.231\.\d{1,3}\.254/g, '10.231.<n>.254'),
    ]);
    const [first, ...others] = normalized;
    const firstLines = first[1].split('\n');
    for (const [label, normal] of others) {
      const lines = normal.split('\n');
      const index = lines.findIndex((line, i) => line !== firstLines[i]);
      const at = index === -1 ? firstLines.length : index;
      expect(normal === first[1], `${label} differs from ${first[0]} at line ${at + 1}: "${lines[at] ?? ''}" and "${firstLines[at] ?? ''}"`);
    }
    return `${[...outputs.keys()].join(', ')} (line endings aside)`;
  });
}

// Remove any container that a failed run left, so that it does not keep the daemon running.
for (const { label, id } of executor ? cleanup : []) {
  const result = deprovision(id);
  const error = mxcError(result.stdout) ?? mxcError(result.stderr);
  if (result.code !== 0 && error?.code === 'not_provisioned') continue;
  checks.check(`Cleanup: deprovision ${id}, which the ${label} run left`, () => {
    expect(result.code === 0, `wxc-exec deprovision: exit ${result.code}: ${error ? `${error.code}: ${error.message}` : tail(result.stdout || result.stderr, 3)}`);
    return 'deprovisioned with wxc-exec';
  });
}

process.exit(checks.report());
