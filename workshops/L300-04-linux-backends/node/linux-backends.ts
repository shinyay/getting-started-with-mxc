// L300-04: one probe in the two Linux backends of MXC, Bubblewrap and LXC. The program asks the SDK
// what this host offers, then runs workload/probe.sh in the backend that you choose: once with no
// network, and once with HTTPS to 1.1.1.1 allowed. It prints what the probe saw from the inside, next
// to the same facts about this host.
// Usage: node linux-backends.ts [bubblewrap|lxc]   (LXC needs root; see the README)
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import * as mxc from '@microsoft/mxc-sdk/v1';

const backend = process.argv[2] ?? 'bubblewrap';
if (backend !== 'bubblewrap' && backend !== 'lxc') {
  console.error(`Unknown backend "${backend}". Use bubblewrap or lxc.`);
  process.exit(2);
}
if (process.platform !== 'linux') {
  console.error('This lab needs Linux: Bubblewrap and LXC are Linux backends, and this host is not Linux.');
  process.exit(1);
}
const lab = path.dirname(process.cwd());
const workload = path.join(lab, 'workload');
const probe = path.join(workload, 'probe.sh');
if (!existsSync(probe)) {
  console.error('Run this program from its folder in the lab: node, dotnet or rust.');
  process.exit(2);
}

// Print the lab folder as <lab>, so the output is the same on every PC.
const shown = (text: string) => text.split(lab).join('<lab>');
let step = 0;
const say = (text: string) => console.log(`${++step}. ${shown(text)}`);
const detail = (text: string) => console.log(`   ${shown(text)}`);
const lines = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 0);

// Who must act on each error code, as in lab L200-05.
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

// The same facts about this host, to print next to what the probe sees.
const hostUid = /^Uid:\s+(\d+)/m.exec(readFileSync('/proc/self/status', 'utf8'))?.[1] ?? 'unknown';
const hostOs = /^PRETTY_NAME="?([^"\n]*)"?$/m.exec(readFileSync('/etc/os-release', 'utf8'))?.[1] ?? 'unknown';
let hostNameservers = 'none';
try {
  const nameservers = readFileSync('/etc/resolv.conf', 'utf8').split('\n')
    .map((line) => line.trim().split(/\s+/))
    .filter((words) => words[0] === 'nameserver' && words.length > 1)
    .map((words) => words[1]);
  if (nameservers.length > 0) hostNameservers = nameservers.join(', ');
} catch {
  // No /etc/resolv.conf: this host has no resolver to show.
}

// The backend, the probe as a shell command, and the folder that the policy lets it read.
const containment: mxc.Containment = backend === 'lxc'
  ? { type: 'lxc', config: { distribution: 'alpine', release: '3.23' } }
  : { type: 'bubblewrap' };
const name = backend === 'lxc' ? 'LXC (alpine 3.23)' : 'Bubblewrap';
const quoted = (text: string) => `'${text.replaceAll("'", "'\\''")}'`;
// Only HTTPS to 1.1.1.1 goes out. Everything else, DNS included, stays denied.
const httpsTo1111: mxc.NetworkPolicy = {
  egress: { default: 'deny', allow: [{ to: [{ cidr: '1.1.1.1/32' }], ports: [{ protocol: 'tcp', port: 443 }] }] },
};

// Runs one part of the probe and prints the step for the run. Returns the probe's facts by name, or
// null when MXC did not run it.
async function runProbe(part: string, network?: mxc.NetworkPolicy): Promise<Map<string, string[]> | null> {
  try {
    const result = await mxc.run({
      command: `sh ${quoted(probe)} ${part} ${quoted(lab)}`,
      containment,
      filesystem: { readonlyPaths: [workload] },
      network,
      timeoutMs: 120_000,
    });
    say(`Run the probe: ${result.timedOut ? 'timed out' : `exit ${result.exitCode}`}; ${result.warnings.length} warning(s)`);
    for (const warning of result.warnings) detail(`warning: ${warning}`);
    for (const line of lines(result.stderr)) detail(`stderr: ${line}`);
    const facts = new Map<string, string[]>();
    for (const line of lines(result.stdout)) {
      const at = line.indexOf(': ');
      if (at > 0) facts.set(line.slice(0, at), [...(facts.get(line.slice(0, at)) ?? []), line.slice(at + 2)]);
    }
    return facts;
  } catch (error) {
    if (!(error instanceof mxc.MxcError)) throw error;
    say(`Run the probe: ${error.code}, ${whoActs(error.code)}`);
    // A message can span several lines, such as lxc-start's. Indent each one under the step.
    for (const line of lines(error.message)) detail(line);
    return null;
  }
}

// Prints a step from the probe's facts, or "not run" when the probe did not run.
function show(facts: Map<string, string[]> | null, label: string, text: (fact: (key: string) => string) => string) {
  const fact = (key: string) => facts?.get(key)?.join('; ') ?? 'missing';
  say(`${label}: ${facts ? text(fact) : 'not run'}`);
}

console.log('Part 1. What this host offers');
const support = mxc.getPlatformSupport();
const methods = [...support.availableMethods].sort().join(', ') || 'none';
say(`Platform support: ${support.isSupported ? 'supported' : `not supported (${support.reason})`}; backends ${methods}`);
const backends = [...mxc.getAvailableBackends()].sort((a, b) => (a.backend < b.backend ? -1 : a.backend > b.backend ? 1 : 0));
say(`Available backends: ${backends.length}`);
for (const entry of backends) {
  const capabilities = [...entry.capabilities].sort().join(', ') || 'none';
  detail(`${entry.backend}: capabilities ${capabilities}; ${entry.warnings.length} warning(s)`);
  for (const warning of entry.warnings) detail(`  warning: ${warning}`);
}

console.log(`\nPart 2. Inside ${name}, with no network`);
const inside = await runProbe('inside');
show(inside, 'Identity', (fact) => `uid ${fact('uid')}, gid ${fact('gid')} (this program: uid ${hostUid}); uid_map ${fact('uid_map')}`);
show(inside, 'Capabilities', (fact) => `effective ${fact('CapEff')}; bounding ${fact('CapBnd')}`);
show(inside, 'Other limits', (fact) => `NoNewPrivs ${fact('NoNewPrivs')}; Seccomp ${fact('Seccomp')}; filters ${fact('Seccomp_filters')}`);
show(inside, 'Root file system', (fact) => `${fact('os')} (this host: ${hostOs})`);
show(inside, 'Host folders', (fact) => `<lab> contains ${fact('lab folder')}; writing to workload: ${fact('write to workload')}`);
show(inside, 'A new user namespace (unshare -U true)', (fact) => fact('unshare -U'));
const seccomp = inside?.get('seccomp') ?? [];
if (!inside) {
  say('System calls (python3): not run');
} else if (seccomp.length === 1 && seccomp[0].startsWith('skipped')) {
  say(`System calls (python3): ${seccomp[0]}`);
} else {
  say(`System calls (python3): ${seccomp.length} result(s)`);
  for (const line of seccomp) detail(line);
}
show(inside, 'Network interfaces', (fact) => fact('interfaces'));

console.log(`\nPart 3. Inside ${name}, with HTTPS to 1.1.1.1 allowed`);
const outside = await runProbe('network', httpsTo1111);
show(outside, 'Network interfaces', (fact) => {
  const addresses = (outside!.get('address') ?? []).filter((address) => !address.startsWith('lo '));
  return `${fact('interfaces')}; ${addresses.join(', ') || 'no IPv4 address'}; gateway ${fact('gateway')}`;
});
show(outside, 'Resolver', (fact) => `${fact('nameservers')} (this host: ${hostNameservers})`);
show(outside, 'HTTPS from the sandbox', (fact) => `1.1.1.1 ${fact('https://1.1.1.1')}; 1.0.0.1 ${fact('https://1.0.0.1')}`);
