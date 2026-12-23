// Verifies lab L300-02 on Windows. For each SDK language it first leaves a provisioned container
// behind with wxc-exec, as an interrupted run would; then it builds and runs the program, checks every
// step, and checks that both agent accounts are gone afterwards. It stops before it creates anything
// if a program's workspace\container-id.txt names a container that still exists. On other systems it
// checks only that each program stops with its message, because IsolationSession is a Windows backend.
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
// it, the programs run without a leftover container.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Checks, expect, findExecutor, findOnPath, firstLine, hostDescription, run, windowsMessage } from '../_shared/verify.mjs';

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
      const project = readFileSync(path.join(here, 'dotnet', 'AgentSession.csproj'), 'utf8');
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
      return { file: process.execPath, args: ['agent-session.ts'] };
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
      const prebuilt = options['rust-exe'];
      if (prebuilt) {
        expect(existsSync(prebuilt), `--rust-exe ${prebuilt} does not exist`);
        return { file: path.resolve(prebuilt), args: [] };
      }
      const cargo = findOnPath('cargo');
      if (!cargo) return 'cargo was not found on PATH (or pass --rust-exe with a prebuilt program)';
      const built = run(cargo, ['build', '--locked', '--quiet'], { cwd, timeoutMs: 1_800_000 });
      expect(built.code === 0, `cargo build failed: ${tail(built.stderr || built.stdout)}`);
      const name = `l300-02-isolation-session${windows ? '.exe' : ''}`;
      return { file: path.join(cwd, 'target', 'debug', name), args: [] };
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

const NOT_WINDOWS = 'This lab needs IsolationSession, a Windows backend; this host is not Windows.';
const LEFTOVER_LINE = 'Found .\\workspace\\container-id.txt from an earlier run: deprovisioned that container';
// Step 3: each SDK refuses this request in a different layer (see the README).
const BLOCKED = {
  node: 'malformed_request: IsolationSession requires network egress, ingress, and hostLoopback defaults set to allow, with no rules.',
  dotnet: 'ArgumentException: IsolationSession requires directional egress, ingress, and host-loopback defaults set to Allow, with no rules.',
  rust: 'policy_validation: the network is unrestricted and cannot be filtered or denied',
};
// The text that cmd.exe prints for access denied, in the display language of this PC. The SDKs
// decode the container's output themselves, so only an ASCII message can be compared exactly.
const denied = windows && /^[\x20-\x7e]+$/.test(windowsMessage(5)) ? `${escape(windowsMessage(5))}\\.?` : '.+';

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

// The agent account and its profile folder, as step 4 of the output names them.
function agentOf(steps) {
  const agent = /^Provision: agent account (\S+) \(\d+\.\d s\)$/.exec(steps.get(4)?.text ?? '')?.[1] ?? null;
  const profile = /^shared folder: (C:\\Users\\[^\\]+)\\Shared$/.exec(steps.get(4)?.details[0] ?? '')?.[1] ?? null;
  return { agent, profile };
}

// The agent account that a container ID names, or null when the text is not such an ID. An
// IsolationSession ID is "iso:" and base64url JSON with agentUserName (MXC's sandbox_id.rs, L6-L9).
function agentFromId(id) {
  try {
    if (!id.startsWith('iso:')) return null;
    const { agentUserName } = JSON.parse(Buffer.from(id.slice(4), 'base64url').toString('utf8'));
    return typeof agentUserName === 'string' && agentUserName !== '' ? agentUserName : null;
  } catch {
    return null;
  }
}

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

// The request files that wxc-exec reads. Step 4 of the README uses them too.
const configs = path.join(here, 'configs');
const executor = windows && !replay ? findExecutor('wxc-exec') : null;

// Provisions a container with wxc-exec and returns its ID and agent account.
function provisionLeftover() {
  const result = run(executor, [path.join(configs, 'leftover.provision.json'), '--operation', 'provision'], { timeoutMs: 300_000 });
  expect(!result.error, `could not run wxc-exec: ${result.error?.message}`);
  const line = result.stdout.split(/\r?\n/).find((text) => text.startsWith('{"result"'));
  expect(result.code === 0 && line, `wxc-exec provision: exit ${result.code}: ${tail(result.stdout || result.stderr, 3)}`);
  const { sandboxId, metadata } = JSON.parse(line).result;
  return { id: sandboxId, agent: metadata.agentUserName };
}

function deprovision(id) {
  return run(executor, [path.join(configs, 'leftover.deprovision.json'), '--operation', 'deprovision', '--container-id', id], { timeoutMs: 300_000 });
}

// Whether a local account exists: net user exits with 2 when it does not.
function accountExists(name) {
  const result = run('net.exe', ['user', name], { timeoutMs: 60_000 });
  expect(result.code === 0 || result.code === 2, `net user ${name}: exit ${result.code}: ${tail(result.stderr || result.stdout, 2)}`);
  return result.code === 0;
}

// The folders in C:\Users that Windows keeps for an agent account after deprovision, with the
// computer name masked. Windows names them with the computer name in lowercase, as whoami
// prints it. Listing C:\Users works without administrator rights; opening these folders does not.
function keptInUsers(agent) {
  const computer = process.env.COMPUTERNAME ?? '';
  return readdirSync('C:\\Users')
    .filter((name) => name.toLowerCase() === `${computer}_${agent}_$`.toLowerCase())
    .map((name) => `<computername>${name.slice(computer.length)}`);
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
    checks.skip(`${label}: the isolation-session program`, program);
    return null;
  }
  const prepared = checks.check(`${label}: install or build the program`, () => {
    if (failure) throw failure;
    const relative = path.relative(here, program.file);
    return relative.startsWith('..') || path.isAbsolute(relative) ? path.basename(program.file) : relative;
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
      cleanup.push({ label, id: leftover.id, agent: leftover.agent });
      mkdirSync(workspace, { recursive: true });
      writeFileSync(idFile, `${leftover.id}\n`);
      expect(accountExists(leftover.agent), `the account ${leftover.agent} does not exist after provision`);
      return `account ${leftover.agent}, its ID in .\\workspace\\container-id.txt`;
    });
  }

  const result = run(program.file, program.args, { cwd, timeoutMs: 600_000 });
  // A program that failed, or that the time limit stopped, may have left its container. Its ID is
  // still in container-id.txt, so remove the container at the end.
  if (windows && existsSync(idFile)) remember(label, readFileSync(idFile, 'utf8').trim(), result.stdout);
  if (result.error) {
    checks.check(`${label}: the program runs`, () => expect(false, `could not run: ${result.error.message}`));
    return null;
  }
  const facts = { language: name, windows, code: result.code, stdout: result.stdout, stderr: result.stderr, workspace: existsSync(workspace) };
  if (!windows) return facts;

  const { agent, profile } = agentOf(parseSteps(result.stdout));
  const copied = path.join(workspace, 'result.txt');
  return {
    ...facts,
    computer: process.env.COMPUTERNAME ?? '',
    leftover: leftover && {
      agent: leftover.agent,
      exists: accountExists(leftover.agent),
      kept: keptInUsers(leftover.agent),
    },
    agent: agent && {
      exists: accountExists(agent),
      profile: profile ? existsSync(profile) : null,
      kept: keptInUsers(agent),
    },
    idFile: existsSync(idFile),
    result: existsSync(copied) ? readFileSync(copied, 'utf8') : null,
    publicFile: existsSync('C:\\Users\\Public\\mxc-l300-02.txt'),
    tempFolder: existsSync(path.join(os.tmpdir(), 'mxc-l300-02')),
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
  const { agent, profile } = agentOf(steps);
  const ran = checks.check(`${label}: the program runs, and this host can create isolation sessions`, () => {
    expect(steps.get(1)?.text !== 'Can this host create isolation sessions: no', 'this host cannot create isolation sessions; see the prerequisites in the README');
    // The first line of stderr says what went wrong, also when the program crashed.
    expect(facts.code === 0, `exit ${facts.code}: ${firstLine(facts.stderr) || tail(facts.stdout, 1)}`);
    expect(facts.stderr.trim() === '', `stderr: ${tail(facts.stderr, 3)}`);
    expect(steps.size === 20, `found ${steps.size} of the 20 steps`);
    expectStep(steps, 1, 'Can this host create isolation sessions: yes');
    return 'exit 0, 20 steps';
  });
  if (!ran) return;
  outputs.set(label, { text, agent });
  // The remaining checks need the agent account that step 4 names.
  const named = checks.check(`${label}: step 4 names the agent account and its shared folder`, () => {
    expect(agent && profile && facts.agent, `step 4: "${steps.get(4)?.text}" | ${steps.get(4)?.details.join(' | ')}`);
    return `${agent}, ${profile}\\Shared`;
  });
  if (!named) return;

  if (facts.leftover) {
    checks.check(`${label}: the container that an earlier run left is deprovisioned first`, () => {
      const first = text.split('\n')[0];
      expect(first === LEFTOVER_LINE, `first line: ${first}`);
      expect(!facts.leftover.exists, `the account ${facts.leftover.agent} still exists`);
      return `${facts.leftover.agent} is gone (net user exits with 2)`;
    });
  } else {
    checks.check(`${label}: without a leftover, the program starts with part 1`, () => {
      expect(text.startsWith('Part 1. Before you create anything'), `first line: ${text.split('\n')[0]}`);
      return 'no "Found" line';
    });
  }

  checks.check(`${label}: part 1: validation passes the all-allow request and refuses the one that blocks outgoing traffic`, () => {
    expectStep(steps, 2, 'Validate a provision request that allows all traffic: passes');
    expectStep(steps, 3, `Validate a provision request that blocks outgoing traffic: ${BLOCKED[name]}`);
    return BLOCKED[name];
  });

  checks.check(`${label}: part 2: provision creates an agent account with a shared folder in its profile, and start starts it`, () => {
    expectStep(steps, 4, /^Provision: agent account \S+ \(\d+\.\d s\)$/, [
      /^shared folder: C:\\Users\\[^\\]+\\Shared$/,
      'saved the container ID to .\\workspace\\container-id.txt',
    ]);
    expect(path.win32.basename(profile).toLowerCase().startsWith(agent.toLowerCase()), `the shared folder ${profile}\\Shared is not in the profile of ${agent}`);
    expectStep(steps, 5, 'Copy a tool and its input to the shared folder: count-lines.cmd, input.txt');
    expectStep(steps, 6, /^Start \(\d+\.\d s\)$/);
    return `account ${agent}, shared folder ${profile}\\Shared`;
  });

  checks.check(`${label}: part 3: commands run as the agent, share files with the host, and cannot read your files`, () => {
    const whoami = expectStep(steps, 7, /^Who runs the commands: [^,]+, in C:\\Windows\\System32$/);
    const account = /^Who runs the commands: ([^,]+),/.exec(whoami.text)[1];
    expect(account.toLowerCase() === `${facts.computer}\\${agent}`.toLowerCase(), `step 7: the commands run as ${account}, not as ${agent}`);
    expectStep(steps, 8, new RegExp(`^Install the tool in the agent's profile: exit 0; installed count-lines\\.cmd in ${escape(profile)}\\\\tools$`, 'i'));
    expectStep(steps, 9, 'Use the tool; it writes result.txt in the shared folder: exit 0; result.txt says "3 lines in input.txt"');
    expectStep(steps, 10, new RegExp(`^Read %TEMP%\\\\mxc-l300-02\\\\secret\\.txt: exit 1; ${denied}$`));
    expectStep(steps, 11, 'Write in C:\\Users\\Public, which every user can write to: exit 0; written by the agent');
    expectStep(
      steps,
      12,
      'Set an environment variable: policy_validation: process.env without process.inheritDefaultEnv=true is not supported by the isolation session backend',
      ['with inheritDefaultEnvironment: exit 0; GREETING=hello'],
    );
    return `the agent's own account; ${steps.get(10).text.split('; ').at(-1)}`;
  });

  checks.check(`${label}: part 4: a stopped container refuses commands, and the installed tool survives stop and start`, () => {
    expectStep(steps, 13, /^Stop \(\d+\.\d s\)$/);
    expectStep(steps, 14, /^Run a command while it is stopped: backend_error \(0x80070520\): .+$/);
    expectStep(steps, 15, /^Start again \(\d+\.\d s\)$/);
    expectStep(steps, 16, 'Use the installed tool again: exit 0; 3 lines in input.txt');
    return steps.get(14).text.split(': ').slice(1).join(': ');
  });

  checks.check(`${label}: part 5: deprovision removes the account, its profile and the shared folder; the ID becomes stale`, () => {
    expectStep(steps, 17, 'Copy result.txt from the shared folder to .\\workspace\\result.txt');
    expectStep(steps, 18, /^Deprovision \(\d+\.\d s\)$/, ['removed .\\workspace\\container-id.txt']);
    expectStep(steps, 19, /^Run a command after deprovision: stale_id \(0x80070490\): .+$/);
    expectStep(steps, 20, 'The shared folder exists: no');
    expect(!facts.agent.exists, `the account ${agent} still exists`);
    expect(facts.agent.profile === false, `${profile} still exists`);
    expect(!facts.idFile, '.\\workspace\\container-id.txt still exists');
    expect(facts.result?.trim() === '3 lines in input.txt', `.\\workspace\\result.txt says ${JSON.stringify(facts.result)}`);
    return `${agent} is gone (net user exits with 2), and so is its profile; .\\workspace\\result.txt kept the result`;
  });

  checks.check(`${label}: the program leaves nothing in C:\\Users\\Public or %TEMP%`, () => {
    expect(!facts.publicFile, 'C:\\Users\\Public\\mxc-l300-02.txt is still there');
    expect(!facts.tempFolder, '%TEMP%\\mxc-l300-02 is still there');
    return 'mxc-l300-02.txt and %TEMP%\\mxc-l300-02 are gone';
  });

  const kept = (folders) => (folders.length > 0 ? `${folders.join(', ')} (hidden; only an administrator can open or remove it)` : 'nothing');
  checks.note(`${label}: what Windows keeps in C:\\Users for the agent account`, kept(facts.agent.kept));
  if (facts.leftover) checks.note(`${label}: what Windows keeps for the leftover account, which never started`, kept(facts.leftover.kept));
}

const versions = selected.map((name) => `${name} ${sdkVersion(name)}`).join(', ');
const source = replay ? `, replaying ${path.basename(replay)}` : '';
const checks = new Checks(`L300-02 verification: ${hostDescription()}, MXC SDK (${versions})${source}`);
const outputs = new Map();
// Containers that a run created, to remove at the end if a program did not.
const cleanup = [];

// Adds a container to the cleanup list, unless it is there already. The account comes from the ID,
// or from step 4 of the output.
function remember(label, id, stdout) {
  if (id === '' || cleanup.some((entry) => entry.id === id)) return;
  cleanup.push({ label, id, agent: agentFromId(id) ?? agentOf(parseSteps(stdout)).agent });
}

// The ID in container-id.txt is the only way to reach a container again, and each run starts by
// removing the workspace. So stop before anything is created if an earlier run left the ID of a
// container whose account still exists. An ID whose account is gone is only removed.
if (windows && !replay) {
  let blocked = false;
  for (const name of selected) {
    const { label } = languages[name];
    const idFile = path.join(here, name, 'workspace', 'container-id.txt');
    if (!existsSync(idFile)) continue;
    const agent = agentFromId(readFileSync(idFile, 'utf8').trim());
    if (agent && !accountExists(agent)) {
      rmSync(idFile);
      checks.note(`${label}: an earlier run left .\\workspace\\container-id.txt`, `its account ${agent} is gone, so the file was removed`);
      continue;
    }
    blocked = true;
    checks.check(`${label}: no container is left from an earlier run`, () => expect(false, agent
      ? `.\\workspace\\container-id.txt names ${agent}, which still exists. Run the ${label} program once, which deprovisions that container first, or deprovision it as "Clean up" in the README shows; then run this script again`
      : '.\\workspace\\container-id.txt does not hold an IsolationSession ID. Check it, and delete it if no container uses it'));
  }
  if (blocked) process.exit(checks.report());
}

for (const name of selected) {
  const { label } = languages[name];
  let facts;
  if (replay) {
    const file = path.join(replay, `${name}.json`);
    if (!existsSync(file)) {
      checks.skip(`${label}: the isolation-session program`, `${file} does not exist`);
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

// The outputs differ only in timings, agent names and the step-3 message of each SDK. The line about
// a leftover container depends on the run, not on the program, so the comparison starts at part 1.
if (outputs.size >= 2) {
  checks.check('All programs print the same output from part 1 on, apart from timings, agent names and step 3', () => {
    const normalized = [...outputs.entries()].map(([label, { text, agent }]) => [
      label,
      text
        .slice(Math.max(0, text.indexOf('Part 1. ')))
        .replace(/\(\d+\.\d s\)/g, '(N s)')
        .replace(/^(3\. Validate a provision request that blocks outgoing traffic: ).*$/m, '$1<SDK>')
        .replace(new RegExp(escape(agent), 'gi'), '<agent>'),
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

// Remove any container that a failed run left, so that no Windows account stays behind.
for (const { label, id, agent } of cleanup) {
  if (agent && !accountExists(agent)) continue;
  checks.check(`Cleanup: deprovision ${agent ?? id}, which the ${label} run left`, () => {
    expect(executor, 'wxc-exec was not found: deprovision it as "Clean up" in the README shows');
    const result = deprovision(id);
    expect(result.code === 0, `wxc-exec deprovision: exit ${result.code}: ${tail(result.stdout || result.stderr, 3)}`);
    if (agent) expect(!accountExists(agent), `the account ${agent} still exists`);
    return 'deprovisioned with wxc-exec';
  });
}

process.exit(checks.report());
