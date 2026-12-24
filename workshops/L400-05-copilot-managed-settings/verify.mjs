// Verifies lab L400-05 on Windows or Linux. It runs the lab's probe through GitHub Copilot CLI, offline
// with the scripted model, under your own settings: with --no-sandbox, with --sandbox, and with
// sandbox.enabled in your settings but --no-sandbox on the command line. On a test device, it also applies
// the lab's managed settings one stage at a time, runs the probe under each stage, and removes them again.
// Each run is checked on both sides: what the policy allows must succeed, and what it denies must fail.
//
// Usage: node verify.mjs [--copilot <path>] [--expect-unsupported] [--test-device]
//                        [--save <folder> | --replay <folder>]
//   --copilot             the Copilot CLI to run: its npm-loader.js or the copilot executable. By default,
//                         the one that npm ci installed in this folder.
//   --expect-unsupported  this host cannot run Copilot's sandbox, for example a Linux without Bubblewrap
//                         or a Windows without the BaseContainer contract. The checks then expect sandboxed
//                         commands to fail instead of running, and the mandatory policy to stop them.
//   --test-device         also apply managed settings: on Linux the file
//                         /etc/github-copilot/managed-settings.json (with sudo -n), and on Windows the
//                         registry values under HKLM\SOFTWARE\Policies\GitHubCopilot and the file
//                         %ProgramFiles%\GitHubCopilot\managed-settings.json (as an administrator). Use it
//                         only on a device that you can throw away, such as a VM or a CI runner. The
//                         script refuses to start if the device already has sandbox settings in those
//                         places, and it removes only what it added.
//   --save                also write the record of each run to <folder>/<run>.json.
//   --replay              check the records that --save wrote, instead of running Copilot.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { Checks, expect, firstLine, hostDescription, run } from '../_shared/verify.mjs';
import {
  copilotVersion, defaultCopilot, here, labels, mdmScripts, outside, policyLocations, readRegistryPolicy,
  runProbe, toMdmValues, windows,
} from './lab.mjs';

if (!windows && process.platform !== 'linux') {
  console.log('L400-05 is verified on Windows and Linux only; there is nothing to verify on this host.');
  process.exit(0);
}

const { values: options } = parseArgs({
  options: {
    copilot: { type: 'string' },
    'expect-unsupported': { type: 'boolean', default: false },
    'test-device': { type: 'boolean', default: false },
    save: { type: 'string' },
    replay: { type: 'string' },
  },
});
if (options.save && options.replay) {
  console.error('Use --save or --replay, not both.');
  process.exit(1);
}
const replay = options.replay ? path.resolve(options.replay) : null;
const saveDir = options.save ? path.resolve(options.save) : null;
const copilot = path.resolve(options.copilot ?? defaultCopilot());

// The managed settings say that "Adding `sandbox` to managed settings requires Copilot CLI 1.0.93 or
// later" (GitHub Docs, "Enterprise managed settings").
const minimumVersion = '1.0.93';

function compareVersions(a, b) {
  const left = a.split(/[.-]/).map(Number);
  const right = b.split(/[.-]/).map(Number);
  for (let index = 0; index < 3; index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

function platformName() {
  if (windows) {
    const key = 'HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion';
    const query = (name) => /REG_\w+\s+(.+)/.exec(run('reg.exe', ['query', key, '/v', name]).stdout)?.[1]?.trim();
    const build = Number(query('CurrentBuildNumber'));
    // ProductName still says Windows 10 on Windows 11, which only the build number tells apart.
    const name = (query('ProductName') ?? 'Windows').replace(/^Windows 10\b/, build >= 22000 ? 'Windows 11' : 'Windows 10');
    return `${name}, build ${build}.${Number(query('UBR'))}`;
  }
  return firstLine(run('sh', ['-c', '. /etc/os-release && echo "$PRETTY_NAME"']).stdout) || 'Linux';
}

// The runs. `expect` names the outcome that a run must have on this host, or null when the run does not
// apply here.
const grantOutside = { sandbox: { userPolicy: { filesystem: { readwritePaths: [outside] } } } };
const userRuns = [
  { id: 'user-no-sandbox', title: 'Your choice: --no-sandbox', sandbox: 'off', expect: () => 'unsandboxed' },
  { id: 'user-sandbox', title: 'Your choice: --sandbox', sandbox: 'on', expect: (supported) => (supported ? 'sandboxed' : 'fails') },
  {
    id: 'user-setting-overridden',
    title: 'Your setting sandbox.enabled: true, with --no-sandbox',
    sandbox: 'off',
    userSettings: { sandbox: { enabled: true } },
    expect: () => 'unsandboxed',
  },
];

function managedRuns(channel, label) {
  return [
    {
      id: `${channel}-stage-1`,
      title: `Stage 1 (${label}), with --no-sandbox`,
      policy: 'stage-1-require-sandbox.json',
      sandbox: 'off',
      expect: (supported) => (supported ? 'sandboxed' : 'fails'),
    },
    {
      id: `${channel}-stage-1-user-grant`,
      title: `Stage 1 (${label}), and your setting grants the outside folder`,
      policy: 'stage-1-require-sandbox.json',
      userSettings: grantOutside,
      expect: (supported) => (supported ? 'granted' : null),
    },
    {
      id: `${channel}-stage-2`,
      title: `Stage 2 (${label}), and your setting grants the outside folder`,
      policy: 'stage-2-restrict-paths.json',
      userSettings: grantOutside,
      expect: (supported) => (supported ? 'restricted' : null),
    },
    {
      id: `${channel}-stage-3`,
      title: `Stage 3 (${label}), with --no-sandbox`,
      policy: 'stage-3-fail-if-unavailable.json',
      sandbox: 'off',
      expect: (supported) => (supported ? 'sandboxed' : 'stopped'),
    },
  ];
}

const deviceRuns = windows
  ? [...managedRuns('registry', 'registry values'), ...managedRuns('file', 'file').filter((entry) => !entry.id.endsWith('user-grant') && !entry.id.endsWith('stage-2'))]
  : managedRuns('file', 'file');

// What each outcome means, as a list of problems with a record (empty when the record matches).
function problems(record, outcome) {
  const found = [];
  const status = (label) => record.result[label]?.status ?? '(missing)';
  const want = (label, expected) => {
    if (status(label) !== expected) found.push(`${label} is ${status(label)}${record.result[label]?.message ? ` (${record.result[label].message})` : ''}, not ${expected}`);
  };
  const sandboxed = record.sandboxApplied === 'true' || record.sandboxed === true;
  const ran = record.resultText !== null;
  if (record.timedOut) found.push('Copilot CLI timed out');
  if (outcome === 'unsandboxed' || outcome === 'sandboxed' || outcome === 'granted' || outcome === 'restricted') {
    if (!record.shellCallStarted) found.push('the shell tool was not called');
    if (!ran) found.push('result.txt was not written');
    if (outcome === 'unsandboxed' && sandboxed) found.push('the command ran in the sandbox');
    if (outcome !== 'unsandboxed' && !sandboxed) found.push(`the command ran without the sandbox (sandboxApplied: ${record.sandboxApplied})`);
    if (record.sandboxDenialBypassed === 'true') found.push('a denial was bypassed');
    if (ran) {
      want('INSIDE-WRITE', 'OK');
      want('ENV-READ', outcome === 'restricted' ? 'ERROR' : 'OK');
      want('OUTSIDE-READ', outcome === 'unsandboxed' || outcome === 'granted' ? 'OK' : 'ERROR');
      want('OUTSIDE-WRITE', outcome === 'unsandboxed' || outcome === 'granted' ? 'OK' : 'ERROR');
    }
    const wrote = outcome === 'unsandboxed' || outcome === 'granted';
    if (record.newFileExists !== wrote) found.push(wrote ? 'outside/new.txt was not written' : 'outside/new.txt was written');
    if (!record.noteUnchanged) found.push('outside/note.txt changed');
    if (!record.envUnchanged) found.push('work/.env changed');
  } else if (outcome === 'fails') {
    // The command must not run at all, and above all not without the sandbox.
    if (record.modelRequests < 1) found.push('the model was never asked, so the session did not start');
    if (ran) found.push(`the probe ran: ${labels.map((label) => `${label} ${status(label)}`).join(', ')}`);
    if (record.newFileExists) found.push('outside/new.txt was written');
    if (record.shellCallStarted && record.shellCallSucceeded !== false && sandboxed === false) found.push('the shell tool call ran without the sandbox');
  } else if (outcome === 'stopped') {
    if (record.shellCallStarted) found.push('the shell tool was called');
    if (ran) found.push('the probe ran');
    if (record.newFileExists) found.push('outside/new.txt was written');
  } else {
    found.push(`unknown outcome ${outcome}`);
  }
  return found;
}

function summary(record, outcome) {
  const parts = [];
  if (outcome === 'fails' || outcome === 'stopped') {
    parts.push(`exit ${record.exitCode}, the model was asked ${record.modelRequests} time(s)`);
    if (record.shellCallStarted) parts.push(`shell call failed: ${firstLine(record.shellCallError ?? record.toolResultForModel ?? '') || '(no message)'}`);
    else parts.push('no shell call');
    const warning = record.stderrHead.find((line) => /sandbox/i.test(line));
    if (warning) parts.push(`stderr: ${warning}`);
    return parts.join('; ');
  }
  parts.push(`sandboxApplied ${record.sandboxApplied}`);
  for (const label of labels) {
    const seen = record.result[label];
    if (!seen) continue;
    parts.push(seen.status === 'OK' ? `${label} OK` : `${label} denied (${firstLine(seen.message).replace(/^(\w+Exception): .*/, '$1')})`);
  }
  return parts.join(', ');
}

const meanings = {
  unsandboxed: 'the command runs without the sandbox, and all four operations succeed',
  sandboxed: 'the command runs in the sandbox: it writes and reads in the working folder, and is denied outside',
  granted: 'the command runs in the sandbox, and your grant of the outside folder is honored',
  restricted: 'the command runs in the sandbox, the managed policy removes your grant and denies .env',
  fails: 'the command does not run, and does not run without the sandbox either',
  stopped: 'Copilot does not run the command at all',
};

function checkRun(checks, entry, record, outcome) {
  checks.check(`${entry.title}: ${meanings[outcome]}`, () => {
    const found = problems(record, outcome);
    expect(found.length === 0, found.join('; '));
    return summary(record, outcome);
  });
  // The process log shows which managed settings Copilot CLI loaded. Its format is not documented, so it
  // is shown as a note for the runs under managed settings, and not checked.
  if (entry.policy && record.managedLog?.length) {
    const loaded = record.managedLog.filter((line) => /policy loaded|effective policy resolved|rejected|ignored|invalid|failed/i.test(line));
    if (loaded.length) checks.note(`${entry.title}: the process log`, loaded.map((line) => line.replace(/^\[\w+\]\s+\[[^\]]+\]\s+\[managedSettings\]\s+/, '')).join(' | '));
  }
}

// Applying and removing managed settings on a test device.
const device = {
  // What the script added, so that it removes exactly that.
  added: { registryValues: [], registryKeyCreated: false, windowsFile: false, windowsDirCreated: false, linuxFile: false, linuxDirCreated: false },

  preflight() {
    if (windows) {
      const admin = run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        '([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)']);
      expect(admin.stdout.trim() === 'True', 'this process is not running as an administrator');
      const registry = readRegistryPolicy();
      const sandbox = registry.values.filter((value) => value.name.startsWith('sandbox'));
      expect(sandbox.length === 0, `${policyLocations.registryKey} already has sandbox values (${sandbox.map((value) => value.name).join(', ')})`);
      expect(!existsSync(policyLocations.windowsFile), `${policyLocations.windowsFile} already exists`);
      return `administrator; no sandbox values under ${policyLocations.registryKey}, and no ${policyLocations.windowsFile}`;
    }
    const sudo = run('sudo', ['-n', 'true']);
    expect(sudo.code === 0, 'sudo -n true failed: this account cannot use sudo without a password');
    expect(!existsSync(policyLocations.linuxFile), `${policyLocations.linuxFile} already exists`);
    return `sudo works without a password; no ${policyLocations.linuxFile}`;
  },

  apply(channel, policyFile, { mode = '0644' } = {}) {
    const text = readFileSync(path.join(here, 'policies', policyFile), 'utf8');
    if (channel === 'registry') {
      const values = toMdmValues(JSON.parse(text));
      if (!readRegistryPolicy().exists) this.added.registryKeyCreated = true;
      this.powershell(mdmScripts(values).add);
      this.added.registryValues = values;
    } else if (windows) {
      const dir = path.dirname(policyLocations.windowsFile);
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
        this.added.windowsDirCreated = true;
      }
      writeFileSync(policyLocations.windowsFile, text);
      this.added.windowsFile = true;
    } else {
      const dir = path.dirname(policyLocations.linuxFile);
      if (!existsSync(dir)) this.added.linuxDirCreated = true;
      const temporary = path.join(os.tmpdir(), `l400-05-${process.pid}.json`);
      writeFileSync(temporary, text);
      const result = run('sudo', ['-n', 'install', '-D', '-m', mode, '-o', 'root', '-g', 'root', temporary, policyLocations.linuxFile]);
      rmSync(temporary, { force: true });
      expect(result.code === 0, `sudo install failed: ${firstLine(result.stderr)}`);
      this.added.linuxFile = true;
    }
  },

  remove() {
    const errors = [];
    if (this.added.registryValues.length) {
      try {
        this.powershell(mdmScripts(this.added.registryValues).remove);
        this.added.registryValues = [];
      } catch (error) {
        errors.push(error.message);
      }
    }
    if (this.added.windowsFile) {
      rmSync(policyLocations.windowsFile, { force: true });
      this.added.windowsFile = false;
    }
    if (this.added.linuxFile) {
      const result = run('sudo', ['-n', 'rm', '-f', policyLocations.linuxFile]);
      if (result.code !== 0) errors.push(`sudo rm failed: ${firstLine(result.stderr)}`);
      else this.added.linuxFile = false;
    }
    if (errors.length) throw new Error(errors.join('; '));
  },

  finish() {
    this.remove();
    if (this.added.registryKeyCreated) {
      const registry = readRegistryPolicy();
      if (registry.exists && registry.values.length === 0) this.powershell(`Remove-Item -Path 'HKLM:\\${policyLocations.registryKey.slice(5)}'`);
    }
    if (this.added.windowsDirCreated) rmdirSync(path.dirname(policyLocations.windowsFile));
    if (this.added.linuxDirCreated) run('sudo', ['-n', 'rmdir', path.dirname(policyLocations.linuxFile)]);
  },

  powershell(script) {
    const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(`$ErrorActionPreference = 'Stop'\n${script}`, 'utf16le').toString('base64')], { encoding: 'utf8', windowsHide: true, timeout: 120_000 });
    expect(result.status === 0, `PowerShell failed: ${firstLine(result.stderr) || firstLine(result.stdout)}`);
  },
};

// --- Run or replay --------------------------------------------------------------------------------------

let meta;
if (replay) {
  meta = JSON.parse(readFileSync(path.join(replay, 'meta.json'), 'utf8'));
} else {
  meta = {
    host: hostDescription(),
    platform: platformName(),
    cliVersion: existsSync(copilot) ? copilotVersion(copilot) : null,
    expectUnsupported: options['expect-unsupported'],
    testDevice: options['test-device'],
  };
}
const supported = !meta.expectUnsupported;
const checks = new Checks(`L400-05 verification: ${meta.host}, ${meta.platform}, Copilot CLI ${meta.cliVersion ?? '(not found)'}${supported ? '' : ', a host that cannot run the sandbox'}${replay ? ` (replay of ${replay})` : ''}`);

const haveCli = checks.check(`Copilot CLI ${minimumVersion} or later, which managed sandbox settings need`, () => {
  expect(meta.cliVersion, replay ? 'the records do not name a Copilot CLI version' : `${copilot} did not print its version; run npm ci in ${here}, or pass --copilot <path>`);
  expect(compareVersions(meta.cliVersion, minimumVersion) >= 0, `Copilot CLI ${meta.cliVersion} is older than ${minimumVersion}`);
  return `Copilot CLI ${meta.cliVersion}`;
});

if (saveDir) {
  mkdirSync(saveDir, { recursive: true });
  writeFileSync(path.join(saveDir, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`);
}

async function recordOf(entry) {
  if (replay) {
    const file = path.join(replay, `${entry.id}.json`);
    expect(existsSync(file), `${file} does not exist`);
    return JSON.parse(readFileSync(file, 'utf8'));
  }
  const record = await runProbe({ copilot, sandbox: entry.sandbox ?? null, userSettings: entry.userSettings ?? null });
  if (saveDir) writeFileSync(path.join(saveDir, `${entry.id}.json`), `${JSON.stringify(record, null, 2)}\n`);
  return record;
}

async function runEntry(entry, channel) {
  const outcome = entry.expect(supported);
  if (!outcome) return;
  let record;
  try {
    if (!replay && entry.policy) device.apply(channel, entry.policy);
    record = await recordOf(entry);
  } catch (error) {
    checks.check(`${entry.title}: ${meanings[outcome]}`, () => {
      throw error;
    });
    return;
  } finally {
    if (!replay && entry.policy) device.remove();
  }
  checkRun(checks, entry, record, outcome);
}

if (haveCli) {
  for (const entry of userRuns) await runEntry(entry);

  if (!meta.testDevice) {
    checks.skip('Managed settings on a test device', 'add --test-device on a device that you can throw away, where you are an administrator or can use sudo');
  } else {
    const ready = replay || checks.check('The test device has no sandbox settings of its own', () => device.preflight());
    if (ready) {
      try {
        for (const entry of deviceRuns) await runEntry(entry, entry.id.split('-')[0]);
      } finally {
        if (!replay) {
          checks.check('The device is as it was: the managed settings that the script added are gone', () => {
            device.finish();
            if (windows) {
              const left = readRegistryPolicy().values.filter((value) => value.name.startsWith('sandbox'));
              expect(left.length === 0, `sandbox values are left under ${policyLocations.registryKey}`);
              expect(!existsSync(policyLocations.windowsFile), `${policyLocations.windowsFile} is left`);
            } else {
              expect(!existsSync(policyLocations.linuxFile), `${policyLocations.linuxFile} is left`);
            }
            return 'removed';
          });
        }
      }
    }
  }
}

process.exit(checks.report());
