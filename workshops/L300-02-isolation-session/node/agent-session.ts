// L300-02: keep one container for a whole task. The program provisions an IsolationSession
// container, runs several commands in it as the agent account that Windows created for it, stops
// and starts it again, and deprovisions it. The container keeps its files between commands.
import {
  deprovisionContainer,
  MxcError,
  probe,
  provisionContainer,
  runInContainer,
  startContainer,
  stopContainer,
  validateProcess,
  validateProvision,
} from '@microsoft/mxc-sdk/v1';
import type { ContainerId, ExecutionRequest, IsolationSessionNetworkConfig, ProvisionRequest } from '@microsoft/mxc-sdk/v1';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const here = process.cwd();
const workspace = path.resolve('workspace');
// The program keeps the container ID here while the container exists. MXC keeps no list of
// containers, so the ID is the only way to reach the container again.
const idFile = path.join(workspace, 'container-id.txt');
// A file of yours that the agent must not read: your temp folder is inside your profile.
const secretFolder = path.join(tmpdir(), 'mxc-l300-02');
const secret = path.join(secretFolder, 'secret.txt');

// Print paths without the parts that differ between PCs.
const shown = (text: string) => text.replace(here, '.').replace(tmpdir(), '%TEMP%');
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

// The only network posture that IsolationSession accepts: the backend cannot filter traffic, so
// the request must say that everything is allowed.
const allowAll: IsolationSessionNetworkConfig = {
  egress: { default: 'allow' },
  ingress: { default: 'allow', hostLoopback: 'allow' },
};

let id: ContainerId<'isolation_session'> | undefined;
let deprovisioned = false;

try {
  if (process.platform !== 'win32') {
    throw new Error('This lab needs IsolationSession, a Windows backend; this host is not Windows.');
  }
  mkdirSync(workspace, { recursive: true });
  mkdirSync(secretFolder, { recursive: true });
  writeFileSync(secret, 'a secret of the signed-in user\r\n');

  // A container that an interrupted run left behind still exists: remove it first.
  if (existsSync(idFile)) {
    const leftover = readFileSync(idFile, 'utf8').trim() as ContainerId<'isolation_session'>;
    await deprovisionContainer(leftover);
    rmSync(idFile);
    console.log(shown(`Found ${idFile} from an earlier run: deprovisioned that container\n`));
  }

  console.log('Part 1. Before you create anything');
  const available = probe().probes.isolationSessionAvailable;
  say(`Can this host create isolation sessions: ${available ? 'yes' : 'no'}`);
  if (!available) {
    throw new Error('This host cannot create isolation sessions. See the prerequisites of this lab.');
  }
  await validateProvision({ containment: 'isolation_session', network: allowAll });
  say('Validate a provision request that allows all traffic: passes');
  // TypeScript's types already refuse this request; the cast sends it anyway to show the refusal.
  const blockOutgoing = {
    containment: 'isolation_session',
    network: { ...allowAll, egress: { default: 'deny' } },
  } as unknown as ProvisionRequest<'isolation_session'>;
  try {
    await validateProvision(blockOutgoing);
    say('Validate a provision request that blocks outgoing traffic: passes');
  } catch (error) {
    say(`Validate a provision request that blocks outgoing traffic: ${failure(error)}`);
  }

  console.log('\nPart 2. Create the container');
  let start = performance.now();
  const provisioned = await provisionContainer({ containment: 'isolation_session', network: allowAll });
  id = provisioned.containerId;
  writeFileSync(idFile, `${id}\n`);
  const agent = provisioned.metadata!.agentUserName;
  const shared = provisioned.metadata!.ephemeralWorkspacePath;
  say(`Provision: agent account ${agent} (${seconds(start)})`);
  detail(`shared folder: ${shared}`);
  detail(`saved the container ID to ${idFile}`);

  // The host and the agent exchange files through the shared folder.
  copyFileSync(path.join('..', 'tool', 'count-lines.cmd'), path.join(shared, 'count-lines.cmd'));
  writeFileSync(path.join(shared, 'input.txt'), '2026-10,120\r\n2026-11,135\r\n2026-12,150\r\n');
  say('Copy a tool and its input to the shared folder: count-lines.cmd, input.txt');

  start = performance.now();
  await startContainer(id);
  say(`Start (${seconds(start)})`);

  // Runs one command in the container. Commands run as cmd.exe /c <command>.
  const command = (request: ExecutionRequest<'isolation_session'>) => runInContainer(id!, { timeoutMs: 60_000, ...request });
  const inShared = (text: string) => command({ command: text, workingDirectory: shared });
  const exitAndOutput = (result: { exitCode: number; stdout: string; stderr: string }) =>
    [`exit ${result.exitCode}`, ...lines(result.stdout), ...lines(result.stderr)].join('; ');

  console.log('\nPart 3. Several commands in one container');
  const whoami = await command({ command: 'whoami & cd' });
  say(`Who runs the commands: ${lines(whoami.stdout).join(', in ')}`);
  const install = await inShared('md "%USERPROFILE%\\tools" && copy count-lines.cmd "%USERPROFILE%\\tools" > NUL && echo installed count-lines.cmd in %USERPROFILE%\\tools');
  say(`Install the tool in the agent's profile: ${exitAndOutput(install)}`);
  const use = await inShared('call "%USERPROFILE%\\tools\\count-lines.cmd" input.txt > result.txt');
  const result = readFileSync(path.join(shared, 'result.txt'), 'utf8').trim();
  say(`Use the tool; it writes result.txt in the shared folder: exit ${use.exitCode}; result.txt says "${result}"`);
  const yours = await command({ command: `type "${secret}"` });
  say(`Read ${secret}: ${exitAndOutput(yours)}`);
  const everyone = await command({
    command: '(echo written by the agent)> C:\\Users\\Public\\mxc-l300-02.txt && type C:\\Users\\Public\\mxc-l300-02.txt && del C:\\Users\\Public\\mxc-l300-02.txt',
  });
  say(`Write in C:\\Users\\Public, which every user can write to: ${exitAndOutput(everyone)}`);
  try {
    await validateProcess(id, { command: 'echo %GREETING%', environment: { GREETING: 'hello' } });
    say('Set an environment variable: passes');
  } catch (error) {
    say(`Set an environment variable: ${failure(error)}`);
  }
  const greeting = await command({ command: 'echo GREETING=%GREETING%', environment: { GREETING: 'hello' }, inheritDefaultEnvironment: true });
  detail(`with inheritDefaultEnvironment: ${exitAndOutput(greeting)}`);

  console.log('\nPart 4. Stop and start again');
  start = performance.now();
  await stopContainer(id);
  say(`Stop (${seconds(start)})`);
  try {
    const stopped = await command({ command: 'whoami' });
    say(`Run a command while it is stopped: ${exitAndOutput(stopped)}`);
  } catch (error) {
    say(`Run a command while it is stopped: ${failure(error)}`);
  }
  start = performance.now();
  await startContainer(id);
  say(`Start again (${seconds(start)})`);
  const again = await inShared('call "%USERPROFILE%\\tools\\count-lines.cmd" input.txt');
  say(`Use the installed tool again: ${exitAndOutput(again)}`);

  console.log('\nPart 5. Deprovision');
  // The shared folder goes away with the container: collect the result first.
  copyFileSync(path.join(shared, 'result.txt'), path.join(workspace, 'result.txt'));
  say(`Copy result.txt from the shared folder to ${path.join(workspace, 'result.txt')}`);
  start = performance.now();
  await deprovisionContainer(id);
  deprovisioned = true;
  rmSync(idFile);
  say(`Deprovision (${seconds(start)})`);
  detail(`removed ${idFile}`);
  try {
    const gone = await command({ command: 'whoami' });
    say(`Run a command after deprovision: ${exitAndOutput(gone)}`);
  } catch (error) {
    say(`Run a command after deprovision: ${failure(error)}`);
  }
  say(`The shared folder exists: ${existsSync(shared) ? 'yes' : 'no'}`);
} catch (error) {
  console.error(error instanceof MxcError ? failure(error) : error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  // Whatever happened, do not leave a Windows account behind.
  if (id && !deprovisioned) {
    try {
      await deprovisionContainer(id);
      rmSync(idFile, { force: true });
      console.error('Deprovisioned the container after the error.');
    } catch (error) {
      console.error(`Could not deprovision the container; its ID is in ${shown(idFile)}: ${failure(error)}`);
    }
  }
  rmSync(secretFolder, { recursive: true, force: true });
}
