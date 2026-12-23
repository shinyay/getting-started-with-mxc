import { getPlatformSupport, MxcError, policy, run } from '@microsoft/mxc-sdk/v1';
import type { ContainerRequest } from '@microsoft/mxc-sdk/v1';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const windows = process.platform === 'win32';
const workspace = path.resolve('workspace');
const at = (...parts: string[]) => path.join(workspace, ...parts);
const project = at('project');

// The policy for parts 1 to 3. Every step runs in the project folder.
const filesystem = {
  readwritePaths: [project, at('docs', 'drafts'), at('shared'), at('project', 'vault', 'inbox')],
  readonlyPaths: [at('docs'), at('shared')],
  deniedPaths: [at('project', 'secrets'), at('project', 'vault')],
};

function request(command: string, changes: Partial<ContainerRequest> = {}): ContainerRequest {
  return { command, containment: { type: 'process' }, filesystem, workingDirectory: project, timeoutMs: 30_000, ...changes };
}

interface Outcome {
  status: string;
  lines: string[];
}

const split = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 0);
// The program prints paths relative to the folder it runs in (.), so the output does not show where the lab is.
const here = process.cwd();
const shorten = (line: string) => line.split(here).join('.');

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
  const lines = [...outcome.lines.map(shorten), ...extra];
  for (const line of lines.length > 0 ? lines : ['(no output)']) console.log(`   ${line}`);
}

const skip = (step: number, title: string) => console.log(`${step}. ${title}: skipped (Windows only)`);
const exists = (...parts: string[]) => `${parts.at(-1)} exists: ${existsSync(at(...parts)) ? 'yes' : 'no'}`;

// Part 1: each step tries one file. `file` is the file that a write step creates.
const part1 = [
  { title: 'Write notes.txt in the read-write folder', windows: 'cmd.exe /d /c echo note> notes.txt', linux: 'sh -c "echo note > notes.txt"', file: ['project', 'notes.txt'] },
  { title: 'Read secrets/token.txt in the denied subfolder', windows: 'cmd.exe /d /c type secrets\\token.txt', linux: 'sh -c "cat secrets/token.txt"' },
  { title: 'Read docs/guide.txt in the read-only folder', windows: 'cmd.exe /d /c type ..\\docs\\guide.txt', linux: 'sh -c "cat ../docs/guide.txt"' },
  { title: 'Write docs/new.txt in the read-only folder', windows: 'cmd.exe /d /c echo new> ..\\docs\\new.txt', linux: 'sh -c "echo new > ../docs/new.txt"', file: ['docs', 'new.txt'] },
  { title: 'Write docs/drafts/draft.txt, a read-write folder in the read-only one', windows: 'cmd.exe /d /c echo draft> ..\\docs\\drafts\\draft.txt', linux: 'sh -c "echo draft > ../docs/drafts/draft.txt"', file: ['docs', 'drafts', 'draft.txt'] },
  { title: 'Write shared/shared.txt, a folder in both lists', windows: 'cmd.exe /d /c echo shared> ..\\shared\\shared.txt', linux: 'sh -c "echo shared > ../shared/shared.txt"', file: ['shared', 'shared.txt'] },
  { title: 'Write vault/inbox/message.txt, a read-write folder in the denied one', windows: 'cmd.exe /d /c echo message> vault\\inbox\\message.txt', linux: 'sh -c "echo message > vault/inbox/message.txt"', file: ['project', 'vault', 'inbox', 'message.txt'] },
  { title: 'Read vault/other.txt in the denied folder', windows: 'cmd.exe /d /c type vault\\other.txt', linux: 'sh -c "cat vault/other.txt"' },
  { title: 'Read outside.txt, which no grant covers', windows: 'cmd.exe /d /c type ..\\outside.txt', linux: 'sh -c "cat ../outside.txt"' },
];

// Part 4: a summary of the environment that `set` or `env` printed. Names are shown only for a
// short list, because the default environment on Windows holds your own variables.
function environment(outcome: Outcome): string[] {
  if (!outcome.status.startsWith('exit')) return outcome.lines;
  const variables = outcome.lines.filter((line) => line.includes('='));
  const value = (name: string) => variables.find((line) => line.startsWith(`${name}=`))?.slice(name.length + 1) ?? 'not set';
  const summary = [`variables: ${variables.length}; LAB_GREETING: ${value('LAB_GREETING')}; LAB_HOST_ONLY: ${value('LAB_HOST_ONLY')}`];
  if (variables.length <= 10) summary.push(`names: ${variables.map((line) => line.split('=')[0]).sort().join(', ')}`);
  return summary;
}

try {
  const support = getPlatformSupport();
  if (!support.isSupported) throw new Error(support.reason ?? 'MXC does not support this host.');
  console.log('MXC is supported on this host.');

  // The host app prepares the files. Only the commands run inside MXC.
  rmSync(workspace, { recursive: true, force: true });
  for (const folder of [['project', 'secrets'], ['project', 'vault', 'inbox'], ['docs', 'drafts'], ['shared'], ['catalog'], ['tools']]) {
    mkdirSync(at(...folder), { recursive: true });
  }
  writeFileSync(at('project', 'secrets', 'token.txt'), 'secret token\n');
  writeFileSync(at('docs', 'guide.txt'), 'Read me first.\n');
  writeFileSync(at('project', 'vault', 'other.txt'), 'vault note\n');
  writeFileSync(at('outside.txt'), 'outside note\n');
  writeFileSync(at('catalog', 'item.txt'), 'catalog item\n');
  writeFileSync(at('tools', 'hello.cmd'), '@echo hello from a tool\r\n');
  writeFileSync(at('tools', 'hello.sh'), 'echo hello from a tool\n');
  // A variable that only the host process has. No step should see it.
  process.env.LAB_HOST_ONLY = 'set by the host';

  console.log('\nPart 1. Read-write, read-only and denied folders');
  for (const [index, item] of part1.entries()) {
    const outcome = await attempt(request(windows ? item.windows : item.linux));
    print(index + 1, item.title, outcome, item.file ? [exists(...item.file)] : []);
  }

  console.log('\nPart 2. The working directory');
  print(10, 'Print the working directory of a request that names none',
    await attempt(request(windows ? 'cmd.exe /d /c cd' : 'pwd', { workingDirectory: undefined })));

  console.log('\nPart 3. A folder that can be listed but not read');
  const list = 'cmd.exe /d /c for %f in (..\\catalog\\*) do @echo %~nxf';
  const enumerate = { containment: { type: 'processcontainer' as const, config: { filesystem: { enumeratePaths: [at('catalog')] } } } };
  if (windows) {
    print(11, 'List catalog without enumeratePaths', await attempt(request(list)));
    print(12, 'List catalog with enumeratePaths', await attempt(request(list, enumerate)));
    print(13, 'Read catalog/item.txt with enumeratePaths', await attempt(request('cmd.exe /d /c type ..\\catalog\\item.txt', enumerate)));
  } else {
    skip(11, 'List catalog without enumeratePaths');
    skip(12, 'List catalog with enumeratePaths');
    skip(13, 'Read catalog/item.txt with enumeratePaths');
  }

  console.log('\nPart 4. The environment');
  const show = windows ? 'cmd.exe /d /c set' : 'env';
  let outcome = await attempt(request(show));
  print(14, 'Run with the default environment', { status: outcome.status, lines: environment(outcome) });
  const greeting = { LAB_GREETING: 'hello' };
  outcome = await attempt(request(show, { environment: greeting }));
  print(15, 'Run with only LAB_GREETING', { status: outcome.status, lines: environment(outcome) });
  if (windows) {
    outcome = await attempt(request(show, { environment: { ...greeting, SystemRoot: process.env.SystemRoot, LOCALAPPDATA: process.env.LOCALAPPDATA } }));
    print(16, 'Run with LAB_GREETING, SystemRoot and LOCALAPPDATA', { status: outcome.status, lines: environment(outcome) });
  } else {
    skip(16, 'Run with LAB_GREETING, SystemRoot and LOCALAPPDATA');
  }
  outcome = await attempt(request(show, { environment: greeting, inheritDefaultEnvironment: true }));
  print(17, 'Run with LAB_GREETING added to the default environment', { status: outcome.status, lines: environment(outcome) });

  console.log('\nPart 5. Grants for the tools on PATH');
  const tool = windows ? 'cmd.exe /d /c ..\\tools\\hello.cmd' : 'sh ../tools/hello.sh';
  print(18, 'Run tools/hello without a grant for it', await attempt(request(tool)));
  // The helper reads PATH and other well-known variables from the environment that it is given.
  const tools = policy.filesystem.getAvailableToolsPolicy({ PATH: at('tools') });
  const withTools = { ...filesystem, readonlyPaths: [...filesystem.readonlyPaths, ...tools.readonlyPaths] };
  outcome = await attempt(request(tool, { filesystem: withTools }));
  const found = tools.readonlyPaths.map((folder) => `read-only from the helper: ${folder}`);
  print(19, 'Run it with the tools policy for PATH=workspace/tools', { status: outcome.status, lines: [...found, ...outcome.lines] });
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
