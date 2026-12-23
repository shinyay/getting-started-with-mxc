// L200-05: before you run a workload, check what this host can run and whether MXC will take the
// request; then trigger the errors that are left and see who must act on each one.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import * as mxc from '@microsoft/mxc-sdk/v1';

const windows = process.platform === 'win32';
const here = process.cwd();
const workspace = path.join(here, 'workspace');
const secret = path.join(workspace, 'secret');
mkdirSync(secret, { recursive: true });

// Print paths relative to this folder, so the output is the same on every PC.
const shown = (text: string) => text.split(here).join('.');
let step = 0;
const say = (text: string) => console.log(`${++step}. ${shown(text)}`);
const detail = (text: string) => console.log(`   ${shown(text)}`);

// Who must act on each error code. The exit code of an executor follows the same split.
function whoActs(code: string): string {
  switch (code) {
    case 'malformed_request': return 'fix the code that builds the request';
    case 'policy_validation': return 'change the policy';
    case 'unsupported_containment': return 'choose a backend that this host has';
    case 'backend_unavailable': return 'the host or this MXC build lacks something; no request change helps';
    case 'backend_error': return 'it failed while running; read the message';
    default: return 'check the container ID and its state';
  }
}

// Runs one step. A success prints what the step returns; an MXC error prints its code, who must
// act, and its message. Any other error is a bug in this program, so it stops the program.
const errors: mxc.MxcError[] = [];
async function attempt(label: string, action: () => Promise<string> | string): Promise<void> {
  try {
    say(`${label}: ${await action()}`);
  } catch (error) {
    if (!(error instanceof mxc.MxcError)) throw error;
    errors.push(error);
    say(`${label}: ${error.code}, ${whoActs(error.code)}`);
    detail(error.message);
  }
}

const yes = (value: boolean) => (value ? 'yes' : 'no');
const probed = (output: mxc.ProbeOutput) =>
  output.error ? `refused: ${output.error}` : `tier ${output.tier}, ${output.warnings.length} warning(s)`;
const validated = (result: mxc.ValidationResult) => `passes, ${result.warnings.length} warning(s)`;
const ran = (result: mxc.ExecutionResult) => {
  const stderr = result.stderr.trim().split(/\r?\n/)[0];
  return `ran, exit ${result.exitCode}${stderr ? `; stderr: ${stderr}` : ''}`;
};

const echo = windows ? 'cmd.exe /d /c echo hi' : 'echo hi';
// The only network posture that an IsolationSession container accepts.
const allowAll: mxc.IsolationSessionNetworkConfig = {
  egress: { default: 'allow' },
  ingress: { default: 'allow', hostLoopback: 'allow' },
};

console.log('Part 1. What this host can run');
const support = mxc.getPlatformSupport();
const methods = [...support.availableMethods].sort().join(', ') || 'none';
say(`Platform support: ${support.isSupported ? 'supported' : `not supported (${support.reason})`}; backends ${methods}`);
const backends = [...mxc.getAvailableBackends()].sort((a, b) => (a.backend < b.backend ? -1 : a.backend > b.backend ? 1 : 0));
say(`Available backends: ${backends.length}`);
for (const backend of backends) {
  const capabilities = [...backend.capabilities].sort().join(', ') || 'none';
  detail(`${backend.backend}: tier ${backend.tier ?? 'none'}; capabilities ${capabilities}; ${backend.warnings.length} warning(s)`);
  for (const warning of backend.warnings) detail(`  warning: ${warning}`);
}

console.log('\nPart 2. Will ProcessContainer take this request? (probe, Windows only)');
const withoutSystemRoot: mxc.ContainerRequest = { command: echo, environment: { GREETING: 'hi' }, timeoutMs: 30_000 };
if (windows) {
  const host = mxc.probe();
  say(`Probe the host: tier ${host.tier}; deny paths ${yes(host.probes.baseContainerSupportsDenyPaths)}; `
    + `enumerate paths ${yes(host.probes.baseContainerSupportsEnumeratePaths)}; `
    + `IsolationSession ${yes(host.probes.isolationSessionAvailable)}`);
  say(`Probe a request that denies a folder: ${probed(mxc.probe({
    command: echo, filesystem: { readwritePaths: [workspace], deniedPaths: [secret] },
  }))}`);
  say(`Probe a request with a relative path: ${probed(mxc.probe({ command: echo, filesystem: { readonlyPaths: ['workspace'] } }))}`);
  say(`Probe a request whose environment has no SystemRoot: ${probed(mxc.probe(withoutSystemRoot))}`);
  await attempt('Run that request', async () => ran(await mxc.run(withoutSystemRoot)));
} else {
  try {
    mxc.probe();
    say('Probe the host: answered');
  } catch (error) {
    say(`Probe the host: not on this OS (${(error as Error).message})`);
  }
  for (const label of ['Probe a request that denies a folder', 'Probe a request with a relative path',
    'Probe a request whose environment has no SystemRoot', 'Run that request']) {
    say(`${label}: skipped, Windows only`);
  }
}

console.log('\nPart 3. Dry-run lifecycle requests (validate)');
await attempt('Validate a WSLc provision', async () => validated(await mxc.validateProvision({ containment: 'wslc' })));
await attempt('Validate a WSLc provision that denies a folder inside a mounted one', async () =>
  validated(await mxc.validateProvision({
    containment: 'wslc', filesystem: { readwritePaths: [workspace], deniedPaths: [secret] },
  })));
await attempt('Validate an IsolationSession provision', async () =>
  validated(await mxc.validateProvision({ containment: 'isolation_session', network: allowAll })));
await attempt('Validate starting a WSLc container that was never provisioned', async () =>
  validated(await mxc.validateStart('wslc:0123456789abcdef0123456789abcdef' as mxc.ContainerId<'wslc'>)));
await attempt('Validate starting an ID with no backend prefix', async () =>
  validated(await mxc.validateStart('not-an-id' as mxc.ContainerId)));
await attempt('Validate starting an ID with an unknown prefix', async () =>
  validated(await mxc.validateStart('abc:123' as mxc.ContainerId)));

console.log('\nPart 4. When it fails anyway: who acts');
await attempt('An empty command', async () => ran(await mxc.run({ command: '', timeoutMs: 30_000 })));
if (windows) {
  await attempt('A relative path in the policy', async () =>
    ran(await mxc.run({ command: echo, filesystem: { readonlyPaths: ['workspace'] }, timeoutMs: 30_000 })));
} else {
  await attempt('A path with ".." in the policy', async () =>
    ran(await mxc.run({ command: echo, filesystem: { readonlyPaths: [`${workspace}/../workspace`] }, timeoutMs: 30_000 })));
}
await attempt('A backend from another OS', async () =>
  ran(await mxc.run({ command: echo, containment: windows ? { type: 'bubblewrap' } : { type: 'processcontainer' }, timeoutMs: 30_000 })));
await attempt('A granted folder that does not exist', async () =>
  ran(await mxc.run({ command: echo, filesystem: { readonlyPaths: [path.join(here, 'missing-folder')] }, timeoutMs: 30_000 })));
await attempt('A program that does not exist', async () =>
  ran(await mxc.run({ command: path.join(here, windows ? 'missing.exe' : 'missing-program'), timeoutMs: 30_000 })));
const extra = errors.filter((error) => error.operation || error.nativeCode || error.remediation);
say(`Errors with operation, nativeCode or remediation: ${extra.length} of ${errors.length}`);
