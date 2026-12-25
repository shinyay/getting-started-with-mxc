// Lab L400-08: a host that runs Linux commands in MicroVMs through the V1.Dev JSON API of MXC. MicroVM is an
// experimental backend: the host passes the opt-in as an argument, and it sends complete request JSON,
// because the typed V1 API has no MicroVM. The host captures one command, reads another while it runs,
// keeps one MicroVM for two commands, and asks for Hyperlight, which the SDKs of MXC 1.3.0 cannot run.
import { MxcError } from '@microsoft/mxc-sdk/v1';
import {
  deprovisionContainerJson, provisionContainerJson, runInContainerJson, runJson, spawnJson, startContainerJson,
  stopContainerJson,
} from '@microsoft/mxc-sdk/v1/dev';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import type { Readable } from 'node:stream';

const USAGE = 'Usage: node microvm-sdk.ts';
const VERSION = '1.1.0-alpha';
const IMAGE = 'mcr.microsoft.com/azurelinux/base/core:3.0';
const NOTE = 'written by the first exec';
const FROM_GUEST = 'from the guest';
const TIMEOUT_MS = 60_000;

// Run this program from its folder: the folder that the MicroVM writes to goes there.
const workspace = path.resolve('workspace');
const out = path.join(workspace, 'out');

const say = (line: string) => console.log(line);
const split = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 0);

/** The path where the MicroVM sees a host folder: C:\a\b becomes /mnt/c/a/b. */
function guestPath(hostPath: string): string {
  return `/mnt/${hostPath[0].toLowerCase()}/${hostPath.slice(3).split('\\').join('/')}`;
}

// One step's result: what MXC reported, and the lines that the workload printed.
interface Outcome {
  status: string;
  lines: string[];
  code?: string;
}

function failure(error: unknown): Outcome {
  if (!(error instanceof MxcError)) throw error;
  return { status: `MXC error ${error.code}`, lines: [error.message], code: error.code };
}

const exited = (result: { exitCode: number; timedOut: boolean }) => (result.timedOut ? 'exit timed out' : `exit ${result.exitCode}`);

const request = (commandLine: string) => JSON.stringify({
  version: VERSION,
  containment: 'microvm',
  microvm: { image: IMAGE },
  process: { commandLine, timeout: TIMEOUT_MS },
});

async function capture(json: string, experimental: boolean): Promise<Outcome> {
  try {
    const result = await runJson(json, { experimental });
    return { status: exited(result), lines: [...split(result.stdout), ...split(result.stderr)] };
  } catch (error) {
    return failure(error);
  }
}

/** Reads a stream line by line, and notes when each line arrived. */
async function timedLines(stream: Readable | null): Promise<{ text: string; at: number }[]> {
  const lines: { text: string; at: number }[] = [];
  if (!stream) return lines;
  let pending = '';
  for await (const chunk of stream) {
    pending += chunk.toString();
    let end;
    while ((end = pending.indexOf('\n')) >= 0) {
      const text = pending.slice(0, end).trim();
      if (text) lines.push({ text, at: Date.now() });
      pending = pending.slice(end + 1);
    }
  }
  if (pending.trim()) lines.push({ text: pending.trim(), at: Date.now() });
  return lines;
}

async function spawned(json: string): Promise<Outcome> {
  try {
    const child = await spawnJson(json, { experimental: true });
    try {
      const [stdout, stderr] = await Promise.all([timedLines(child.standardOutput), timedLines(child.standardError)]);
      const result = await child.wait();
      const first = stdout.find((line) => line.text === 'first');
      const lines = stdout.map(({ text, at }) => (text === 'second' && first
        ? `second (${at - first.at >= 1_000 ? '1 s or more' : 'less than 1 s'} after first)` : text));
      return { status: exited(result), lines: [...lines, ...stderr.map(({ text }) => text)] };
    } finally {
      child.dispose();
    }
  } catch (error) {
    return failure(error);
  }
}

type Phase = (json: string, options: { experimental: boolean }) => Promise<string>;
async function phase(operation: Phase, json: string): Promise<Outcome> {
  try {
    return { status: await operation(json, { experimental: true }), lines: [] };
  } catch (error) {
    return failure(error);
  }
}

async function exec(json: string): Promise<Outcome> {
  try {
    const result = await runInContainerJson(json, { experimental: true });
    return { status: exited(result), lines: [...split(result.stdout), ...split(result.stderr)] };
  } catch (error) {
    return failure(error);
  }
}

type Status = 'ok' | 'not ok' | 'not run';

async function main(): Promise<number> {
  if (process.argv.length > 2) {
    console.error(USAGE);
    return 2;
  }
  const system = process.platform === 'win32' ? 'windows' : process.platform === 'linux' ? 'linux' : process.platform === 'darwin' ? 'macos' : process.platform;
  say(`L400-08 MicroVM and Hyperlight through the SDK on ${system} ${process.arch}`);

  const counts: Record<Status, number> = { 'ok': 0, 'not ok': 0, 'not run': 0 };
  const report = (number: number, status: Status, title: string, evidence: string) => {
    counts[status] += 1;
    say(`${status} ${number} - ${title} (${evidence})`);
  };
  const finish = () => {
    say(`5 checks: ${counts.ok} passed, ${counts['not ok']} failed, ${counts['not run']} not run`);
    return counts['not ok'] > 0 ? 1 : counts['not run'] > 0 ? 2 : 0;
  };
  const titles = [
    'MicroVM needs an opt-in that the JSON cannot give',
    'a captured run returns the output and the exit code at the end',
    'a spawned run hands over each line while the command runs',
    'a provisioned MicroVM keeps its state from one exec to the next, and its mapped folder reaches the host',
    'the SDK cannot run Hyperlight in MXC 1.3.0',
  ];

  if (process.platform !== 'win32' || process.arch !== 'x64') {
    say('control: this lab runs on Windows x64');
    titles.forEach((title, index) => report(index + 1, 'not run', title, 'this lab runs on Windows x64'));
    return finish();
  }

  const steps = new Map<number, Outcome>();
  const step = (number: number, title: string, outcome: Outcome) => {
    steps.set(number, outcome);
    say(`${number}. ${title}: ${outcome.status}`);
    for (const line of outcome.lines) say(`   ${line}`);
  };
  const at = (number: number): Outcome => steps.get(number) ?? { status: 'not run', lines: [] };
  const first = (number: number) => `${at(number).status}${at(number).lines.length ? `: ${at(number).lines[0]}` : ''}`;

  say('\nPart 1. The opt-in');
  step(1, 'Run a MicroVM request without the opt-in', await capture(request(`echo '${FROM_GUEST}'`), false));

  say('\nPart 2. Create and run');
  step(2, 'Capture a command that writes to stdout and stderr, then exits 3',
    await capture(request(`echo '${FROM_GUEST}'; uname -s; echo 'to stderr' >&2; exit 3`), true));
  // Without a hypervisor that the NVX agent can use, or without the NVX runtime, no MicroVM starts.
  const unavailable = at(2).code === 'backend_unavailable';
  let written: string | null = null;
  if (!unavailable) {
    step(3, 'Spawn a command that prints a line, sleeps 2 s and prints another',
      await spawned(request("echo first; sleep 2; echo second; echo 'to stderr' >&2")));

    say('\nPart 3. One MicroVM for several commands');
    rmSync(workspace, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    const provisioned = await phase(provisionContainerJson, JSON.stringify({
      version: VERSION,
      phase: 'provision',
      containment: 'microvm',
      microvm: { image: IMAGE },
      filesystem: { readwritePaths: [out] },
    }));
    let sandboxId: string | null = null;
    if (!provisioned.code) {
      sandboxId = (JSON.parse(provisioned.status) as { result?: { sandboxId?: string } }).result?.sandboxId ?? null;
      provisioned.status = provisioned.status.replace(/microvm:[0-9a-f]{32}/, 'microvm:<32 hexadecimal digits>');
    }
    step(4, 'Provision, with workspace/out read-write', provisioned);
    if (sandboxId) {
      const lifecycle = (name: string, extra: object = {}) => JSON.stringify({ version: VERSION, phase: name, sandboxId, ...extra });
      const command = (commandLine: string) => lifecycle('exec', { process: { commandLine, timeout: TIMEOUT_MS } });
      try {
        step(5, 'Start', await phase(startContainerJson, lifecycle('start')));
        step(6, 'Exec: note the boot ID and a line in /root, write guest.txt to workspace/out, and exit 4', await exec(command(
          `cat /proc/sys/kernel/random/boot_id > /root/boot.txt; echo '${NOTE}' > /root/note.txt; echo '${FROM_GUEST}' > '${guestPath(out)}/guest.txt'; exit 4`)));
        step(7, 'Exec: compare the boot ID, and read the note', await exec(command(
          '[ "$(cat /proc/sys/kernel/random/boot_id)" = "$(cat /root/boot.txt)" ] && echo "the same boot as exec 1" || echo "another boot"; cat /root/note.txt')));
        step(8, 'Stop', await phase(stopContainerJson, lifecycle('stop')));
      } finally {
        step(9, 'Deprovision', await phase(deprovisionContainerJson, lifecycle('deprovision')));
      }
      const file = path.join(out, 'guest.txt');
      written = existsSync(file) ? readFileSync(file, 'utf8').trim() : null;
      say(`   the host reads workspace/out/guest.txt: ${written ?? '(no file)'}`);
    }
  }

  say('\nPart 4. Hyperlight');
  step(10, 'Run a Hyperlight request through the SDK', await capture(JSON.stringify({
    version: VERSION,
    containment: 'hyperlight',
    hyperlight: { runtime: 'python' },
    process: { commandLine: "print('hello from hyperlight')", timeout: TIMEOUT_MS },
  }), true));

  say('');
  report(1, at(1).code === 'backend_unavailable' && /experimental/.test(at(1).lines[0] ?? '') ? 'ok' : 'not ok', titles[0], `step 1: ${first(1)}`);
  if (unavailable) {
    for (const number of [2, 3, 4]) report(number, 'not run', titles[number - 1], `MXC cannot start a MicroVM on this host: ${at(2).lines[0]}`);
  } else {
    report(2, at(2).status === 'exit 3' && at(2).lines.join('|') === `${FROM_GUEST}|Linux|to stderr` ? 'ok' : 'not ok', titles[1],
      `step 2: ${at(2).status}, ${at(2).lines.join(', ')}`);
    report(3, at(3).status === 'exit 0' && at(3).lines.join('|') === 'first|second (1 s or more after first)|to stderr' ? 'ok' : 'not ok', titles[2],
      `step 3: ${at(3).status}, ${at(3).lines.join(', ')}`);
    const problems = [
      !at(4).status.includes('"sandboxId":"microvm:<32 hexadecimal digits>"') ? `step 4: ${first(4)}` : '',
      at(5).status !== '{"result":{}}' ? `step 5: ${first(5)}` : '',
      at(6).status !== 'exit 4' ? `step 6: ${first(6)}` : '',
      at(7).status !== 'exit 0' || at(7).lines.join('|') !== `the same boot as exec 1|${NOTE}` ? `step 7: ${at(7).status}, ${at(7).lines.join(', ')}` : '',
      at(8).status !== '{"result":{}}' ? `step 8: ${first(8)}` : '',
      at(9).status !== '{"result":{}}' ? `step 9: ${first(9)}` : '',
      written !== FROM_GUEST ? `guest.txt: ${written ?? '(no file)'}` : '',
    ].filter((problem) => problem);
    report(4, problems.length ? 'not ok' : 'ok', titles[3], problems.length ? problems.join('; ')
      : 'step 7: the same boot, and the note from step 6; the host read guest.txt');
  }
  report(5, at(10).code === 'unsupported_containment' && /hyperlight/.test(at(10).lines[0] ?? '') ? 'ok' : 'not ok', titles[4], `step 10: ${first(10)}`);
  return finish();
}

process.exitCode = await main();
