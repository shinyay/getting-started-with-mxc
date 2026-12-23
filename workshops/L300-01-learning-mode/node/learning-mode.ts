// L300-01: find the least privilege that a tool needs, with Learning Mode. The program runs a small
// tool in ProcessContainer, records what the tool is denied (block) and everything it touches
// (allow), builds a policy from the record, and checks that policy without recording.
import { getAvailableBackends, MxcError, run } from '@microsoft/mxc-sdk/v1';
import type { ContainerRequest, ExecutionResult, FilesystemPolicy } from '@microsoft/mxc-sdk/v1';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const here = process.cwd();
const workspace = path.resolve('workspace');
const at = (...parts: string[]) => path.join(workspace, ...parts);
const report = at('project', 'out', 'report.txt');

// Every step runs the same tool in the project folder; only the policy and the capture mode change.
const command = 'cmd.exe /d /c ..\\tool\\report.cmd';

interface Settings {
  filesystem: FilesystemPolicy;
  // Folders that the tool may list but not read (ProcessContainer only).
  enumeratePaths?: string[];
  // How to record denials: block (deny and record), allow (allow and record), or no recording.
  capture?: 'block' | 'allow';
}

// The record of a step goes to workspace\denials\<name>.json; MXC adds a run ID to the name.
function request(settings: Settings, name: string): ContainerRequest {
  const capture = settings.capture
    ? { mode: settings.capture, outputPath: at('denials', `${name}.json`) }
    : undefined;
  return {
    command,
    containment: {
      type: 'processcontainer',
      config: {
        captureDenials: capture,
        filesystem: settings.enumeratePaths ? { enumeratePaths: settings.enumeratePaths } : undefined,
      },
    },
    filesystem: settings.filesystem,
    workingDirectory: at('project'),
    timeoutMs: 60_000,
  };
}

const split = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 0);
// Paths are printed relative to the folder the program runs in (.), so the output does not show
// where the lab is. The run ID in the name of a record differs on every run.
const inside = (resource: string) => resource.toLowerCase().startsWith(`${here.toLowerCase()}\\`);
const shorten = (resource: string) => (inside(resource) ? `.${resource.slice(here.length)}` : resource);
const withoutRunId = (file: string) => file.replace(/\.\d+_[0-9a-f]+\.json$/i, '.<run-id>.json');

interface Denial {
  resource: string;
  resourceType: string;
  accessType: string;
}

// What the record says: where it is, how many denials it has, and the ones inside this folder.
function record(result: ExecutionResult): string[] {
  const capture = result.outputMetadata?.captureDenials;
  if (!capture) return ['record: none'];
  const lines = [`record: ${withoutRunId(shorten(capture.outputPath))}, ${capture.totalDenials} denials`];
  const document = JSON.parse(readFileSync(capture.outputPath, 'utf8')) as { denials: Denial[] };
  const listed = document.denials
    .filter((denial) => denial.resourceType === 'file' && inside(denial.resource))
    .map((denial) => ({ path: shorten(denial.resource), access: denial.accessType }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.access < b.access ? -1 : a.access > b.access ? 1 : 0));
  for (const denial of listed) lines.push(`${denial.access.padEnd(8)} ${denial.path}`);
  lines.push(`and ${document.denials.length - listed.length} more outside this folder`);
  return lines;
}

async function step(number: number, title: string, settings: Settings) {
  // Every step starts without the report, so that each one shows whether the tool can create it.
  rmSync(report, { force: true });
  try {
    const result = await run(request(settings, `step${number}`));
    const status = result.timedOut ? 'exit timed out' : `exit ${result.exitCode}`;
    console.log(`${number}. ${title}: ${status}`);
    const lines = [
      ...split(result.stdout),
      ...split(result.stderr),
      ...result.warnings.map((warning) => `warning: ${warning}`),
      `report.txt exists: ${existsSync(report) ? 'yes' : 'no'}`,
      ...record(result),
    ];
    for (const line of lines) console.log(`   ${line}`);
  } catch (error) {
    if (!(error instanceof MxcError)) throw error;
    // The first sentence says what is wrong; the rest of the message says how to fix it.
    const end = error.message.indexOf('. ');
    console.log(`${number}. ${title}: MXC error ${error.code}`);
    console.log(`   ${end < 0 ? error.message : error.message.slice(0, end + 1)}`);
  }
}

try {
  // Learning Mode needs Windows ProcessContainer with native capture.
  const processContainer = getAvailableBackends().find((backend) => backend.backend === 'processcontainer');
  if (!processContainer?.capabilities.includes('captureDenials')) {
    throw new Error('This lab needs Windows ProcessContainer with the captureDenials capability, which this host does not have.');
  }
  console.log('This host can record denials: ProcessContainer has the captureDenials capability.');

  // The host app prepares the files. Only the tool runs inside MXC.
  rmSync(workspace, { recursive: true, force: true });
  for (const folder of [['tool'], ['project', 'data'], ['project', 'out'], ['secrets'], ['denials']]) {
    mkdirSync(at(...folder), { recursive: true });
  }
  copyFileSync(path.join('..', 'tool', 'report.cmd'), at('tool', 'report.cmd'));
  writeFileSync(at('project', 'config.ini'), 'title=Monthly sales\r\n');
  writeFileSync(at('project', 'data', 'sales.csv'), 'month,amount\r\n2026-11,120\r\n');
  writeFileSync(at('secrets', 'token.txt'), 'token-123\r\n');

  const toolOnly: FilesystemPolicy = { readonlyPaths: [at('tool')] };

  console.log('\nPart 1. Deny and record');
  await step(1, 'Run the tool with a grant for its own folder', { filesystem: toolOnly, capture: 'block' });

  console.log('\nPart 2. Allow and record');
  await step(2, 'Run it again with mode allow', { filesystem: toolOnly, capture: 'allow' });

  console.log('\nPart 3. Build the policy from the record');
  await step(3, 'Grant exactly the files in the record', {
    filesystem: {
      readonlyPaths: [at('tool'), at('project', 'config.ini'), at('project', 'data', 'sales.csv')],
      readwritePaths: [report],
    },
    capture: 'block',
  });
  const final: Settings = {
    filesystem: {
      readonlyPaths: [at('tool'), at('project', 'config.ini'), at('project', 'data', 'sales.csv')],
      readwritePaths: [at('project', 'out')],
    },
    enumeratePaths: [at('project'), at('project', 'data')],
  };
  await step(4, 'Let it list the folders, and write in the out folder', { ...final, capture: 'block' });

  console.log('\nPart 4. Check the policy without recording');
  await step(5, 'Run the final policy without captureDenials', final);

  // The request of step 1, without captureDenials, for wxc-exec --audit.
  const config = {
    version: '1.0.0',
    containment: 'processcontainer',
    process: { commandLine: command, cwd: at('project'), timeout: 60_000 },
    filesystem: { readonlyPaths: [at('tool')] },
  };
  writeFileSync(at('report-tool.json'), `${JSON.stringify(config, null, 2)}\n`);
  console.log(`\nSaved the request of step 1 for wxc-exec: ${shorten(at('report-tool.json'))}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
