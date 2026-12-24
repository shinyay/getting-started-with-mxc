// Lab L400-04: a host that uses the V1.Dev JSON API of MXC. It sends complete request JSON with the
// contract version that it declares, uses a field of the development contract, meets the separate
// opt-in that experimental backends need, and asks MXC to prepare a stricter request from the
// observations that Windows reports when a policy blocks a sandbox. Control steps show what happens
// without each restriction. Then the host checks what MXC accepted, refused and changed.
import { getPlatformSupport, MxcError } from '@microsoft/mxc-sdk/v1';
import {
  mergePolicyFailures, parsePolicyFailures, PolicyFailureAccessValues, PolicyFailureActions, PolicyFailureClasses, PolicyFailureFlags,
  PolicyFailureOutcomes, PolicyFailureReasons, PolicyFailureResourceKinds, PolicyFailureValueKinds, PolicyFailureVersions,
  preparePolicyJson, runJson, serializePolicyFailures,
} from '@microsoft/mxc-sdk/v1/dev';
import type { PolicyFailureDetail, PolicyFailureResult, PolicyFailures, PolicyPreparationChange, PreparedPolicyRequest } from '@microsoft/mxc-sdk/v1/dev';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const windows = process.platform === 'win32';
const USAGE = 'Usage: node dev-json-api.ts';

// Run this program from its folder: the workspace goes there.
const workspace = path.resolve('workspace');
const project = path.join(workspace, 'project');
const secrets = path.join(project, 'secrets');
const SECRET = 'lab-key-4417';

const say = (line: string) => console.log(line);

// The program prints names instead of the paths, which differ on every PC.
function tidy(text: string): string {
  return text.split(project).join('<project>').split(workspace).join('<workspace>');
}

// One step's result: what MXC reported, and the lines that the workload printed.
interface Outcome {
  status: string;
  lines: string[];
  code?: string;
  feedback?: string;
}

const split = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length > 0);

// MXC's messages say where in the JSON a problem is, and list the fields that the contract allows. The
// program keeps what is wrong, without the position, which depends on how each language writes JSON.
function summary(message: string): string {
  const end = message.indexOf('. ');
  return (end < 0 ? message : message.slice(0, end + 1))
    .replace(/ at line \d+ column \d+/, '')
    .replace(/, expected one of .*$/, '');
}

function failure(error: unknown): Outcome {
  if (!(error instanceof MxcError)) throw error;
  const details = (error.details ?? {}) as { policyFeedbackError?: { code?: string; reason?: string } };
  const feedback = details.policyFeedbackError;
  const lines = [summary(error.message)];
  // policyFeedbackError says why MXC will not prepare a request from these observations. The rest of
  // the details repeats the observations, with their paths: do not log them.
  if (feedback) lines.push(`policyFeedbackError: ${feedback.code}: ${feedback.reason}`);
  return { status: `MXC error ${error.code}`, lines, code: error.code, feedback: feedback?.code };
}

async function attempt(json: string, experimental = false): Promise<Outcome> {
  try {
    const result = await runJson(json, { experimental });
    const status = result.timedOut ? 'exit timed out' : `exit ${result.exitCode}`;
    return { status, lines: [...split(result.stdout), ...split(result.stderr)] };
  } catch (error) {
    return failure(error);
  }
}

async function prepare(json: string, failures: PolicyFailures, experimental = false): Promise<PreparedPolicyRequest | Outcome> {
  try {
    return await preparePolicyJson(json, failures, { experimental });
  } catch (error) {
    return failure(error);
  }
}

const prepared = (value: PreparedPolicyRequest | Outcome): value is PreparedPolicyRequest => 'changes' in value;

// A change as MXC reports it: a JSON Pointer into the request, and the value before and after.
function show(value: unknown): string {
  if (value === null) return '(absent)';
  if (Array.isArray(value)) return `[${value.map((item) => (typeof item === 'string' ? item : JSON.stringify(item))).join(', ')}]`;
  return typeof value === 'string' ? `"${value}"` : JSON.stringify(value);
}
const describeChange = (change: PolicyPreparationChange) => `${change.operation} ${change.path}: ${show(change.before)} -> ${show(change.after)}`;

// An observation in words, with the names that the SDK gives to the numbers.
const access = (value: string) => ({
  [PolicyFailureAccessValues.None]: 'denied',
  [PolicyFailureAccessValues.ReadOnly]: 'read-only',
  [PolicyFailureAccessValues.ReadWrite]: 'read-write',
})[value] ?? value;
function describeObservations(failures: PolicyFailures): string[] {
  return failures.results.flatMap((result, index) => result.details.map((detail) => {
    const where = detail.failureClass === PolicyFailureClasses.Network ? 'network'
      : detail.failureClass === PolicyFailureClasses.Filesystem ? 'filesystem' : `class ${detail.failureClass}`;
    const what = detail.requiredAction === PolicyFailureActions.RemoveCapability ? `remove the capability ${detail.resource}`
      : detail.requiredAction === PolicyFailureActions.RestrictFilesystemAccess
        ? `${detail.resource} must be ${detail.requiredValue === PolicyFailureAccessValues.None ? 'denied' : `at most ${access(detail.requiredValue)}`} (the request asked for ${access(detail.requestedValue)})`
        : `action ${detail.requiredAction}`;
    return `batch ${index + 1}, ${result.outcome === PolicyFailureOutcomes.Blocked ? 'blocked' : `outcome ${result.outcome}`}: ${where}: ${what}`;
  }));
}

// The agent's request: the project read-write, and the internet allowed.
const work = '(type README.md && echo read: yes || echo read: no) & (echo note> out.txt && echo write: yes || echo write: no) & (type secrets\\api-key.txt && echo secret: yes || echo secret: no)';
const original = {
  version: '1.0.0',
  containment: 'processcontainer',
  process: { commandLine: `cmd.exe /d /c "${work}"`, cwd: project, timeout: 60_000 },
  filesystem: { readwritePaths: [project] },
  network: { egress: { default: 'allow' } },
};

// The host's review of a prepared request: it accepts only changes that narrow what the request grants.
// A real host could also ask a person; it must never run a candidate that it has not looked at.
function narrows(change: PolicyPreparationChange): boolean {
  const list = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);
  const before = list(change.before);
  const after = list(change.after);
  switch (change.path) {
    case '/filesystem/readwritePaths':
      return after.every((entry) => before.includes(entry));
    case '/filesystem/readonlyPaths':
      return after.every((entry) => before.includes(entry) || original.filesystem.readwritePaths.includes(entry));
    case '/filesystem/deniedPaths':
      return before.every((entry) => after.includes(entry));
    case '/network/egress/default':
      return change.after === 'deny';
    default:
      return false;
  }
}

// What Windows reports when an administrator's policy blocks the sandbox: one batch per refused
// creation, in the format of PolicyFailures. This PC has no such policy, so the program writes the
// observations that two refusals would give. MXC treats them as untrusted data in any case.
const { None: DENIED, ReadOnly: READ_ONLY, ReadWrite: READ_WRITE } = PolicyFailureAccessValues;
const flags = PolicyFailureFlags.HasActionableDetails | PolicyFailureFlags.ResourceComplete;
const blocked = (...details: PolicyFailureDetail[]): PolicyFailureResult => ({
  version: PolicyFailureVersions.Result,
  minimumReaderVersion: PolicyFailureVersions.MinimumReader,
  outcome: PolicyFailureOutcomes.Blocked,
  details,
});
// A folder that the policy allows with less access than the request asked for.
const restrict = (reason: number, requested: string, required: string, resource: string): PolicyFailureDetail => ({
  failureClass: PolicyFailureClasses.Filesystem,
  failureReason: reason,
  requiredAction: PolicyFailureActions.RestrictFilesystemAccess,
  resourceKind: PolicyFailureResourceKinds.Path,
  valueKind: PolicyFailureValueKinds.Access,
  flags,
  requestedValue: requested,
  requiredValue: required,
  resource,
});
const fileBatch = blocked(
  restrict(PolicyFailureReasons.AccessExceedsCeiling, READ_WRITE, READ_ONLY, project),
  restrict(PolicyFailureReasons.DenyRequired, READ_WRITE, DENIED, secrets),
);
const networkBatch = blocked({
  failureClass: PolicyFailureClasses.Network,
  failureReason: PolicyFailureReasons.CapabilityNotAllowed,
  requiredAction: PolicyFailureActions.RemoveCapability,
  resourceKind: PolicyFailureResourceKinds.Capability,
  valueKind: PolicyFailureValueKinds.None,
  flags,
  requestedValue: '0',
  requiredValue: '0',
  resource: 'internetClient',
});
// Observations that would widen access: from read-only to read-write. MXC must refuse them.
const wideningBatch = blocked(restrict(PolicyFailureReasons.AccessExceedsCeiling, READ_ONLY, READ_WRITE, project));
// Observations about a folder that the request does not grant: there is nothing to narrow.
const elsewhereBatch = blocked(restrict(PolicyFailureReasons.AccessExceedsCeiling, READ_WRITE, READ_ONLY, path.join(workspace, 'elsewhere')));
const observations = (...results: PolicyFailureResult[]): PolicyFailures => ({ formatVersion: PolicyFailureVersions.Format, results });

type Status = 'ok' | 'not ok' | 'not run';

async function main(): Promise<number> {
  if (process.argv.length > 2) {
    console.error(USAGE);
    return 2;
  }
  const system = windows ? 'windows' : process.platform === 'linux' ? 'linux' : process.platform === 'darwin' ? 'macos' : process.platform;
  say(`L400-04 The Dev JSON API on ${system} ${process.arch}`);

  const counts: Record<Status, number> = { 'ok': 0, 'not ok': 0, 'not run': 0 };
  const report = (number: number, status: Status, title: string, evidence: string) => {
    counts[status] += 1;
    say(`${status} ${number} - ${title} (${tidy(evidence)})`);
  };
  const finish = () => {
    say(`4 checks: ${counts.ok} passed, ${counts['not ok']} failed, ${counts['not run']} not run`);
    return counts['not ok'] > 0 ? 1 : counts['not run'] > 0 ? 2 : 0;
  };
  const titles = [
    'the declared contract decides which fields exist',
    "service enumeration needs the development contract and the host's support",
    'experimental backends need an opt-in that the JSON cannot give',
    'preparation only narrows the request, and the host decides',
  ];
  const notRun = (reason: string) => {
    titles.forEach((title, index) => report(index + 1, 'not run', title, reason));
    return finish();
  };

  // Controls: what must hold before the checks can show anything.
  if (!windows) {
    say('control: this lab runs on Windows');
    return notRun('this lab runs on Windows');
  }
  const support = getPlatformSupport();
  if (!support.availableMethods.includes('processcontainer')) {
    const offered = [...support.availableMethods].sort().join(', ');
    say(`control: MXC does not offer processcontainer on this host: ${support.isSupported ? `it offers ${offered}` : support.reason || 'no reason given'}`);
    return notRun('MXC does not offer processcontainer on this host');
  }
  say('control: MXC offers processcontainer on this host');

  const request = (version: string, command: string, extra: object = {}) =>
    JSON.stringify({ version, containment: 'processcontainer', process: { commandLine: command, timeout: 60_000 }, ...extra });
  const hello = 'cmd.exe /d /c echo hello';
  const baseline = await attempt(request('1.0.0', hello));
  if (baseline.code) {
    say(`control: MXC did not run the workload: ${baseline.status}: ${baseline.lines[0]}`);
    return notRun('MXC did not run the workload');
  }
  say(`control: MXC ran a 1.0.0 request through the JSON API: ${baseline.status}, ${baseline.lines.join(' ') || 'no output'}`);

  rmSync(workspace, { recursive: true, force: true });
  mkdirSync(secrets, { recursive: true });
  writeFileSync(path.join(project, 'README.md'), '# Lab project\r\n');
  writeFileSync(path.join(secrets, 'api-key.txt'), `${SECRET}\r\n`);

  const steps = new Map<number, Outcome>();
  const step = (number: number, title: string, outcome: Outcome) => {
    steps.set(number, outcome);
    say(`${number}. ${tidy(title)}: ${outcome.status}`);
    for (const line of outcome.lines.length > 0 ? outcome.lines : ['(no output)']) say(`   ${tidy(line)}`);
  };

  say('\nPart 1. The declared contract');
  step(1, 'Add the development field test, and declare 1.0.0', await attempt(request('1.0.0', hello, { test: { message: 'lab' } })));
  step(2, 'Declare 1.1.0-alpha instead', await attempt(request('1.1.0-alpha', hello, { test: { message: 'lab' } })));

  say('\nPart 2. Service enumeration');
  const query = 'sc.exe query';
  const enumerate = { processContainer: { services: { enumerateVisible: true } } };
  step(3, 'List the services without a grant (control)', await attempt(request('1.0.0', query)));
  step(4, 'Grant enumeration in 1.0.0', await attempt(request('1.0.0', query, enumerate)));
  step(5, 'Grant it in 1.1.0-alpha', await attempt(request('1.1.0-alpha', query, enumerate)));

  say('\nPart 3. Experimental backends');
  const guest = (version: string, extra: object = {}) =>
    JSON.stringify({ version, containment: 'hyperlight', process: { commandLine: 'print("hello")' }, hyperlight: { runtime: 'python' }, ...extra });
  const empty = observations();
  step(6, 'Ask for hyperlight in 1.0.0', await attempt(guest('1.0.0')));
  step(7, 'Ask for it in 1.1.0-alpha, without the opt-in', await attempt(guest('1.1.0-alpha')));
  step(8, 'Put "experimental": true in the JSON', await attempt(guest('1.1.0-alpha', { experimental: true })));
  const refused = await prepare(guest('1.1.0-alpha'), empty);
  step(9, 'Prepare the request without the opt-in', prepared(refused) ? { status: `${refused.changes.length} changes`, lines: [] } : refused);
  // With the opt-in, preparation passes the same check as creation, and returns the request unchanged
  // when there are no observations. It starts no VM.
  const backends: Array<[string, string]> = [
    ['hyperlight', guest('1.1.0-alpha')],
    ['microvm', JSON.stringify({ version: '1.1.0-alpha', containment: 'microvm', process: { commandLine: 'uname -a' }, microvm: { image: 'mcr.microsoft.com/azurelinux/base/core:3.0' } })],
    ['windows_sandbox', JSON.stringify({ version: '1.1.0-alpha', containment: 'windows_sandbox', process: { commandLine: 'cmd.exe /d /c echo hello' } })],
  ];
  const optedIn: string[] = [];
  for (const [name, json] of backends) {
    const result = await prepare(json, empty, true);
    optedIn.push(prepared(result)
      ? `${name}: ${result.requestJson === json ? 'unchanged' : 'changed'}, ${result.changes.length} changes`
      : `${name}: ${result.status}: ${result.lines.join(' ')}`);
  }
  step(10, 'Prepare hyperlight, microvm and windows_sandbox requests with the opt-in', { status: `${optedIn.filter((line) => line.endsWith(': unchanged, 0 changes')).length} of 3 accepted`, lines: optedIn });

  say('\nPart 4. Preparing a stricter request');
  const originalJson = JSON.stringify(original);
  step(11, "Run the agent's request (control)", await attempt(originalJson));

  // The host keeps the observations of each refusal, and merges them with what it kept before.
  const stored = serializePolicyFailures(observations(fileBatch, networkBatch));
  const failures = mergePolicyFailures(parsePolicyFailures(stored), observations(networkBatch));
  const total = failures.results.reduce((sum, result) => sum + result.details.length, 0);
  step(12, 'Load the stored observations, and merge a second copy of batch 2', {
    status: `${failures.results.length} batches, ${total} details`,
    lines: describeObservations(failures),
  });

  const candidate = await prepare(originalJson, failures);
  step(13, 'Prepare a stricter request from them', prepared(candidate)
    ? { status: `${candidate.changes.length} changes`, lines: candidate.changes.map(describeChange) }
    : candidate);

  let ran: Outcome = { status: 'not run', lines: ['there is no candidate to run'] };
  if (prepared(candidate)) {
    const rejected = candidate.changes.filter((change) => !narrows(change));
    if (rejected.length > 0 || candidate.changes.length === 0) {
      ran = { status: 'not run', lines: [`review: rejected ${rejected.length ? rejected.map((change) => change.path).join(', ') : 'a candidate without changes'}`] };
    } else {
      // The control in step 11 wrote out.txt. The host removes it, so that a write by the candidate would show.
      rmSync(path.join(project, 'out.txt'), { force: true });
      const result = await attempt(candidate.requestJson);
      ran = { ...result, lines: [`review: all ${candidate.changes.length} changes narrow the request; accepted`, ...result.lines] };
    }
  }
  step(14, 'Review the changes, and run the candidate', ran);

  const widening = await prepare(originalJson, observations(wideningBatch));
  step(15, 'Prepare from observations that would widen access', prepared(widening)
    ? { status: `${widening.changes.length} changes`, lines: widening.changes.map(describeChange) }
    : { ...widening, lines: [...widening.lines, ...(widening.feedback ? ['host: stop, and do not retry with these observations'] : [])] });

  const elsewhere = await prepare(originalJson, observations(elsewhereBatch));
  step(16, 'Prepare from observations about a folder that the request does not grant', prepared(elsewhere)
    ? {
      status: `${elsewhere.changes.length} changes`,
      lines: [`the candidate is ${elsewhere.requestJson === originalJson ? 'the request unchanged' : 'a changed request'}`,
        ...(elsewhere.changes.length === 0 ? ['host: nothing to narrow, so stop: running it again would be refused again'] : elsewhere.changes.map(describeChange))],
    }
    : elsewhere);

  // The checks.
  say('');
  const at = (number: number) => steps.get(number)!;
  const has = (number: number, text: string) => at(number).lines.some((line) => line.includes(text));
  const first = (number: number) => `${at(number).status}, ${at(number).lines[0] ? `"${tidy(at(number).lines[0])}"` : 'no output'}`;

  {
    const problems = [
      at(1).code !== 'malformed_request' || !has(1, 'unknown field `test`') ? `step 1: ${first(1)}` : '',
      at(2).status !== 'exit 0' || at(2).lines.join(' ') !== 'hello' ? `step 2: ${first(2)}` : '',
    ].filter((problem) => problem);
    report(1, problems.length ? 'not ok' : 'ok', titles[0], problems.length ? problems.join('; ')
      : 'step 1: unknown field `test`; step 2: exit 0; control: the 1.0.0 request without the field ran');
  }

  if (at(3).status === 'exit 0') report(2, 'not run', titles[1], `control step 3 listed the services without a grant: ${first(3)}`);
  else {
    const refusedHere = at(5).code === 'backend_unavailable' && has(5, 'PSEC 1.3');
    // On a Windows with PSEC 1.3, step 5 runs. This guide could not check that on such a Windows.
    const listed = at(5).status === 'exit 0' && has(5, 'SERVICE_NAME:');
    const problems = [
      at(4).code !== 'malformed_request' || !has(4, 'unknown field `services`') ? `step 4: ${first(4)}` : '',
      !refusedHere && !listed ? `step 5: ${first(5)}` : '',
    ].filter((problem) => problem);
    report(2, problems.length ? 'not ok' : 'ok', titles[1], problems.length ? problems.join('; ')
      : `step 4: unknown field \`services\`; step 5: ${refusedHere ? 'this Windows lacks PSEC 1.3' : 'the services were listed'}; control step 3: ${first(3)}`);
  }

  {
    const problems = [
      at(6).code !== 'malformed_request' || !has(6, 'unknown variant `hyperlight`') ? `step 6: ${first(6)}` : '',
      at(7).code !== 'backend_unavailable' || !has(7, 'experimental') ? `step 7: ${first(7)}` : '',
      at(8).code !== 'malformed_request' || !has(8, 'unknown field `experimental`') ? `step 8: ${first(8)}` : '',
      at(9).code !== 'backend_unavailable' ? `step 9: ${first(9)}` : '',
      at(10).status !== '3 of 3 accepted' ? `step 10: ${at(10).lines.join('; ')}` : '',
    ].filter((problem) => problem);
    report(3, problems.length ? 'not ok' : 'ok', titles[2], problems.length ? problems.join('; ')
      : 'steps 7 and 9: backend_unavailable; steps 6 and 8: malformed_request; step 10: accepted with the opt-in, and unchanged');
  }

  const control = at(11);
  if (control.status !== 'exit 0' || !['read: yes', 'write: yes', 'secret: yes'].every((line) => control.lines.includes(line)) || !has(11, SECRET)) {
    report(4, 'not run', titles[3], `control step 11 did not read, write and see the secret: ${first(11)}`);
  } else {
    const expected = [
      `add /filesystem/deniedPaths: (absent) -> [${secrets}]`,
      `add /filesystem/readonlyPaths: (absent) -> [${project}]`,
      `replace /filesystem/readwritePaths: [${project}] -> []`,
      'replace /network/egress/default: "allow" -> "deny"',
    ];
    const changes = at(13).lines;
    const problems = [
      changes.length !== expected.length || !expected.every((line) => changes.includes(line)) ? `step 13: ${at(13).status}` : '',
      at(14).status !== 'exit 0' || !['read: yes', 'write: no', 'secret: no'].every((line) => at(14).lines.includes(line)) || has(14, SECRET)
        ? `step 14: ${at(14).status}, ${at(14).lines.filter((line) => /^(review|read|write|secret):/.test(line)).join(', ')}` : '',
      at(15).code !== 'policy_validation' || at(15).feedback !== 'unsafeReplay' ? `step 15: ${first(15)}` : '',
      at(16).status !== '0 changes' || !has(16, 'the request unchanged') ? `step 16: ${first(16)}` : '',
    ].filter((problem) => problem);
    report(4, problems.length ? 'not ok' : 'ok', titles[3], problems.length ? problems.join('; ')
      : 'step 13: 4 narrowing changes; step 14: read, but no write and no secret; step 15: unsafeReplay; step 16: unchanged; control step 11: read, write and the secret');
  }
  return finish();
}

process.exitCode = await main();
