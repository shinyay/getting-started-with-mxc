import { getPlatformSupport, MxcError, run, spawn, spawnWithExtendedOptions, spawnWithPty } from '@microsoft/mxc-sdk/v1';
import type { Containment, ContainerRequest } from '@microsoft/mxc-sdk/v1';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { setTimeout as delay } from 'node:timers/promises';

const windows = process.platform === 'win32';
const workloadFolder = path.resolve(import.meta.dirname, '..', 'workload');

// The Node.js that runs this program runs the workload inside the container.
// Without --preserve-symlinks-main, Node.js on Windows looks up the script's real path, folder by
// folder from C:\, and fails with EPERM on the folders that the container cannot read.
const workload = (mode: string) => `"${process.execPath}" --preserve-symlinks-main workload.cjs ${mode}`;

function request(command: string, changes: Partial<ContainerRequest> = {}): ContainerRequest {
  return {
    command,
    containment: { type: 'process' },
    filesystem: { readonlyPaths: [workloadFolder, path.dirname(process.execPath)] },
    workingDirectory: workloadFolder,
    // Node.js needs UI access on Windows (lab L200-03).
    ui: windows ? { disable: false } : undefined,
    timeoutMs: 30_000,
    ...changes,
  };
}

const status = (result: { exitCode: number; timedOut: boolean }) => (result.timedOut ? 'timed out' : `exit ${result.exitCode}`);

function print(step: number, title: string, state: string, lines: string[]) {
  console.log(`${step}. ${title}: ${state}`);
  for (const line of lines.length > 0 ? lines : ['(no output)']) console.log(`   ${line}`);
}

const skip = (step: number, title: string, reason: string) => console.log(`${step}. ${title}: skipped (${reason})`);

// The first sentence of an MXC error says what is wrong; the rest says how to fix it.
function refused(step: number, title: string, error: unknown) {
  if (!(error instanceof MxcError)) throw error;
  const end = error.message.indexOf('. ');
  print(step, title, `MXC error ${error.code}`, [end < 0 ? error.message : error.message.slice(0, end + 1)]);
}

const linesOf = (text: string) => text.split(/\r?\n/).filter((line) => line.length > 0);
const labelled = (label: string, text: string) => linesOf(text).map((line) => `${label}: ${line}`);

// How many ticks arrive depends on timing, so the programs print <n> for the last one.
function ticks(lines: string[]): string {
  const counted = lines.length >= 2 && lines.every((line, index) => line === `tick ${index + 1}`);
  return counted ? 'stdout: tick 1 ... tick <n>' : `stdout: ${lines.length > 0 ? lines.join(', ') : '(none)'}`;
}

// Reads a stream line by line, and notes when each line arrived.
interface Line {
  label: string;
  text: string;
  at: number;
}
function collect(stream: Readable | null, label: string, lines: Line[], onLine?: (text: string) => void): Promise<void> {
  if (stream === null) return Promise.resolve();
  stream.setEncoding('utf8');
  let rest = '';
  const add = (text: string) => {
    lines.push({ label, text, at: performance.now() });
    onLine?.(text);
  };
  return new Promise((resolve, reject) => {
    stream.on('data', (chunk: string) => {
      rest += chunk;
      for (let end = rest.indexOf('\n'); end >= 0; end = rest.indexOf('\n')) {
        add(rest.slice(0, end).replace(/\r$/, ''));
        rest = rest.slice(end + 1);
      }
    });
    stream.once('end', () => {
      if (rest.length > 0) add(rest);
      resolve();
    });
    stream.once('error', reject);
  });
}

const shown = (lines: Line[]) => lines.map((line) => `${line.label}: ${line.text}`);

// Turns what a terminal received into lines of text: drops the escape sequences, and the lines
// that the terminal drew a second time.
function screen(text: string): string[] {
  const plain = text
    .replace(/\x1b\[\d*(;\d*)?[Hf]/g, '\n')
    .replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g, '')
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '')
    .replace(/\x1b./g, '');
  const seen = new Set<string>();
  return plain
    .split(/[\r\n]+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !seen.has(line) && seen.add(line))
    .map((line) => `terminal: ${line}`);
}

async function terminal(step: number, title: string, containment: Containment) {
  try {
    const terminalProcess = await spawnWithPty(request(workload('terminal'), { containment }), { size: { rows: 30, columns: 100 } });
    let text = '';
    let resized = false;
    const ended = new Promise((resolve) => terminalProcess.output.once('end', resolve));
    terminalProcess.output.setEncoding('utf8');
    terminalProcess.output.on('data', (chunk: string) => {
      text += chunk;
      // Once the workload has printed its size, make the terminal bigger.
      if (!resized && text.includes('waiting for a resize')) {
        resized = true;
        terminalProcess.resize({ rows: 40, columns: 120 });
      }
    });
    const result = await terminalProcess.wait();
    await Promise.race([ended, delay(2000)]);
    terminalProcess.dispose();
    print(step, title, status(result), screen(text));
  } catch (error) {
    refused(step, title, error);
  }
}

// Shows a string's characters other than ASCII as \uXXXX, so the output looks the same in any console.
const visible = (text: string) =>
  text.replace(/[^\x20-\x7e]/g, (letter) => `\\u${letter.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`);

try {
  const support = getPlatformSupport();
  if (!support.isSupported) throw new Error(support.reason ?? 'MXC does not support this host.');
  console.log('MXC is supported on this host.');

  console.log('\nPart 1. Run: wait for the end, then read everything');
  const captured = await run(request(workload('streams')));
  print(1, 'Run and capture the output', status(captured), [...labelled('stdout', captured.stdout), ...labelled('stderr', captured.stderr)]);
  const noInput = await run(request(workload('stdin')));
  print(2, 'Run a command that reads stdin', status(noInput), labelled('stdout', noInput.stdout));

  console.log('\nPart 2. Spawn: read and write while it runs');
  {
    const slow = await spawn(request(workload('slow')));
    const lines: Line[] = [];
    // Take the streams before waiting. Waiting drains the streams that nobody took.
    const reading = Promise.all([collect(slow.standardOutput, 'stdout', lines), collect(slow.standardError, 'stderr', lines)]);
    const result = await slow.wait();
    await reading;
    slow.dispose();
    const first = lines.find((line) => line.text === 'first');
    const second = lines.find((line) => line.text === 'second');
    const timing = !first || !second ? []
      : [second.at - first.at >= 1000 ? '"second" came 1 s or more after "first"' : '"second" came less than 1 s after "first"'];
    print(3, 'Spawn and read the output as it comes', status(result), [...shown(lines), ...timing]);
  }
  {
    const reader = await spawn(request(workload('stdin')));
    const replies: Line[] = [];
    const replying = collect(reader.standardOutput, 'stdout', replies);
    const written: string[] = [];
    if (reader.standardInput !== null) {
      // Ending the stream gives the command end-of-file.
      reader.standardInput.end('hello from the host\n');
      written.push('wrote: hello from the host');
    } else {
      written.push('stdin: none');
    }
    const result = await reader.wait();
    await replying;
    reader.dispose();
    print(4, 'Spawn and write to stdin', status(result), [...written, ...shown(replies)]);
  }

  console.log('\nPart 3. One pipe for stdout and stderr');
  skip(5, 'Spawn with one pipe for stdout and stderr', 'the TypeScript SDK has no such mode');

  console.log('\nPart 4. A terminal');
  await terminal(6, 'Run in a terminal (PTY)', { type: 'process' });
  if (windows) await terminal(7, 'Run in a terminal with ProcessContainer named', { type: 'processcontainer' });
  else skip(7, 'Run in a terminal with ProcessContainer named', 'Windows only');

  console.log('\nPart 5. Share this program\'s streams');
  {
    // Write everything above before the workload writes to the same stdout.
    await new Promise((resolve) => process.stdout.write('', resolve));
    const sharing = await spawnWithExtendedOptions(request(workload('inherit')), { stdio: 'inherit' });
    const streams = [sharing.standardInput, sharing.standardOutput, sharing.standardError].every((stream) => stream === null) ? 'none' : 'some';
    const result = await sharing.wait();
    sharing.dispose();
    print(8, 'Share this program\'s streams (inherit)', status(result), [`streams to read: ${streams}`]);
  }

  console.log('\nPart 6. Timeouts and stopping');
  const timedRun = await run(request(workload('ticks'), { timeoutMs: 10_000 }));
  print(9, 'Run with a 10-second timeout', status(timedRun), [ticks(linesOf(timedRun.stdout))]);
  {
    const timed = await spawn(request(workload('ticks'), { timeoutMs: 10_000 }));
    const lines: Line[] = [];
    const reading = collect(timed.standardOutput, 'stdout', lines);
    const result = await timed.wait();
    await Promise.race([reading, delay(2000)]);
    timed.dispose();
    print(10, 'Spawn with a 10-second timeout', status(result), [ticks(lines.map((line) => line.text))]);
  }
  {
    const ticking = await spawn(request(workload('ticks')));
    let killedAfter = '(never)';
    const reading = collect(ticking.standardOutput, 'stdout', [], (text) => {
      if (text === 'tick 2') {
        ticking.kill();
        killedAfter = text;
      }
    });
    const result = await ticking.wait();
    await Promise.race([reading, delay(2000)]);
    ticking.dispose();
    print(11, 'Spawn and kill it after tick 2', status(result), [`killed after: ${killedAfter}`, `timed out: ${result.timedOut ? 'yes' : 'no'}`]);
  }

  console.log('\nPart 7. Text that is not ASCII');
  if (windows) {
    const sent = 'café 日本語';
    const asIs = await run(request(`cmd.exe /d /c echo ${sent}`));
    const utf8 = await run(request(`cmd.exe /d /c "chcp 65001 >nul & cmd.exe /d /c echo ${sent}"`));
    print(12, 'Print text that is not ASCII from cmd.exe', status(utf8), [
      `sent: ${visible(sent)}`,
      `as is: ${visible(asIs.stdout.trim())}`,
      `after chcp 65001 in an outer cmd.exe: ${visible(utf8.stdout.trim())}`,
    ]);
  } else {
    skip(12, 'Print text that is not ASCII from cmd.exe', 'Windows only');
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}

// On Windows, the terminal of step 7 leaves handles open after the process ends, and they would keep
// this program running. End it explicitly.
process.exit();
