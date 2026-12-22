// Verifies lab L100-01 on Windows: runs the lab's steps with wxc-exec and checks that what the
// policy allows succeeds and what it denies fails for the expected reason.
//
// Usage: node verify.mjs [--keep]
//   Uses C:\mxc-lab like the lab. If the folder did not exist, the script removes it at the end
//   unless --keep is given. wxc-exec.exe must be on PATH, or set MXC_EXECUTOR to its full path.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Checks, canCompareWindowsMessages, expect, expectRun, findExecutor, hostDescription, mxcError, run, windowsMessage,
  windowsMessagePattern,
} from '../_shared/verify.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const config = (name) => path.join(here, 'configs', name);
const lab = 'C:\\mxc-lab';
const hello = path.join(lab, 'input', 'hello.txt');
const result = path.join(lab, 'output', 'result.txt');

if (process.platform !== 'win32') {
  console.log('L100-01 runs on Windows only; there is nothing to verify on this host.');
  process.exit(0);
}

const wxc = findExecutor('wxc-exec');
if (!wxc) {
  console.error('wxc-exec.exe was not found. Add its folder to PATH, or set MXC_EXECUTOR to its full path.');
  process.exit(1);
}
const version = run('powershell.exe', ['-NoProfile', '-Command', `(Get-Item -LiteralPath '${wxc}').VersionInfo.ProductVersion`]);
const exec = (...args) => run(wxc, args);
const inPolicy = (...command) => exec(config('policy.json'), '--', ...command);

const keep = process.argv.includes('--keep');
const created = !existsSync(lab);
mkdirSync(path.join(lab, 'input'), { recursive: true });
mkdirSync(path.join(lab, 'output'), { recursive: true });
writeFileSync(hello, 'hello from the input folder\r\n');
writeFileSync(path.join(lab, 'secret.txt'), 'top secret\r\n');
rmSync(result, { force: true });

// Windows prints these messages in its display language. When this script cannot read them in
// the code page that contained commands write in, it checks the exit codes and the files only.
const compare = canCompareWindowsMessages();
const message = (code) => (compare ? { output: windowsMessagePattern(code) } : {});
const textNote = compare ? '' : ' (message text not compared on this code page)';

const checks = new Checks(`L100-01 verification: ${hostDescription()}, wxc-exec ${version.stdout.trim() || '(version unknown)'}`);

checks.check('--probe reports native ProcessContainer support', () => {
  const probe = exec('--probe');
  expectRun(probe, { code: 0 });
  const json = JSON.parse(probe.stdout);
  expect(json.tier === 'base-container', `tier is ${json.tier}`);
  return `tier ${json.tier}, ${json.warnings.length} warning(s)`;
});

checks.check('--probe with policy.json: this host can enforce the request', () => {
  expectRun(exec('--probe', config('policy.json')), { code: 0 });
  return 'exit 0';
});

checks.check('Allowed: read the input file (read-only grant)', () =>
  expectRun(exec(config('policy.json')), { code: 0, stdout: /hello from the input folder/ }));

checks.check('Allowed: write to the output folder (read-write grant)', () => {
  const seen = expectRun(inPolicy('cmd.exe', '/c', `echo done> ${result}`), { code: 0 });
  expect(existsSync(result), `${result} was not written`);
  const text = readFileSync(result, 'utf8').trim();
  expect(text === 'done', `${result} contains "${text}"`);
  return `${seen}; result.txt contains "done"`;
});

checks.check('Denied: write to the input folder (read-only)', () => {
  const seen = expectRun(inPolicy('cmd.exe', '/c', `echo changed> ${hello}`), { code: 1, ...message(5) });
  const text = readFileSync(hello, 'utf8').trim();
  expect(text === 'hello from the input folder', `hello.txt changed to "${text}"`);
  return `${seen}; hello.txt is unchanged${textNote}`;
});
writeFileSync(hello, 'hello from the input folder\r\n');

checks.check('Denied: read a file outside the grants', () => {
  const seen = expectRun(inPolicy('cmd.exe', '/c', 'type', path.join(lab, 'secret.txt')), { code: 1, ...message(5) });
  return `${seen}${textNote}`;
});

checks.check('Contrast: a missing file fails with a different message', () => {
  const seen = expectRun(inPolicy('cmd.exe', '/c', 'type', path.join(lab, 'input', 'nothing.txt')), { code: 1, ...message(2) });
  if (compare) expect(!windowsMessagePattern(5).test(seen), `the message is the access-denied one: ${seen}`);
  return `${seen}${textNote}`;
});

const curlArgs = (url) => ['-sS', '-m', '8', url, '-o', 'NUL'];
const networkChecks = [
  ['by host name', 'https://example.com', 6, /Could not resolve host/],
  ['by IP address', 'https://1.1.1.1', 7, /Could not connect to server|Failed to connect/],
];
for (const [how, url, code, pattern] of networkChecks) {
  const onHost = run('curl.exe', curlArgs(url));
  if (onHost.code !== 0) {
    checks.skip(`Denied: download ${how}`, `the host itself cannot reach ${url} (exit ${onHost.code})`);
    continue;
  }
  checks.check(`Denied: download ${how} (outbound traffic denied)`, () =>
    `${expectRun(inPolicy('curl.exe', ...curlArgs(url)), { code, output: pattern })}; on the host: exit 0`);
}

checks.check('--debug shows the steps of a run', () => {
  expectRun(exec('--debug', config('policy.json')), {
    code: 0,
    stdout: /SECTION: Launch process[\s\S]*process security environment created[\s\S]*hello from the input folder/,
  });
  return 'exit 0; sections up to "Launch process", then the output';
});

checks.check('--probe with relative-path.json: exit 1 and an "error" field', () => {
  const probe = exec('--probe', config('relative-path.json'));
  expectRun(probe, { code: 1 });
  const json = JSON.parse(probe.stdout);
  expect(/fully qualified/.test(json.error ?? ''), `error is ${JSON.stringify(json.error)}`);
  return 'exit 1, "expected a fully qualified Windows filesystem path"';
});

checks.check('Refused: relative-path.json fails with policy_validation before launch', () => {
  const refused = exec(config('relative-path.json'));
  expectRun(refused, { code: 1 });
  const error = mxcError(refused.stderr);
  expect(error?.code === 'policy_validation', `error code is ${error?.code ?? 'missing'}`);
  return `exit 1, {"error":{"code":"${error.code}",…}} on stderr`;
});

if (created && !keep) rmSync(lab, { recursive: true, force: true });
process.exit(checks.report());
