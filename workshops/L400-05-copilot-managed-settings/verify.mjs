// Verifies lab L400-05 on Windows or Linux. It runs the lab's probe through GitHub Copilot CLI, offline
// with the scripted model, under your own settings: with --no-sandbox, with --sandbox, with sandbox.enabled
// in your settings, and with that setting but --no-sandbox on the command line. On a test device, it also
// applies the lab's managed settings one stage at a time, runs the probe under each stage, and removes them
// again. Each run is checked on both sides: what the policy allows must succeed, and what it denies must
// fail.
//
// Usage: node verify.mjs [--copilot <path>] [--host works|unsupported|launch-fails] [--test-device]
//                        [--save <folder> | --replay <folder>]
//   --copilot      the Copilot CLI to run: its npm-loader.js or the copilot executable. By default, the one
//                  that npm ci installed in this folder.
//   --host         what Copilot's sandbox can do on this host, which decides the outcome that each run must
//                  have:
//                    works         (the default) Copilot runs commands in the sandbox.
//                    unsupported   Copilot reports the host as unsupported, for example a Linux without
//                                  Bubblewrap, or a Windows without the BaseContainer contract.
//                    launch-fails  Copilot accepts the host, but the sandbox cannot start commands, for
//                                  example on Ubuntu 24.04 while AppArmor restricts unprivileged user
//                                  namespaces.
//   --test-device  also apply managed settings: on Linux the file /etc/github-copilot/managed-settings.json
//                  (with sudo -n), and on Windows the registry values under
//                  HKLM\SOFTWARE\Policies\GitHubCopilot and the file
//                  %ProgramFiles%\GitHubCopilot\managed-settings.json (as an administrator). Use it only on a
//                  device that you can throw away, such as a VM or a CI runner. The script refuses to start
//                  if the device already has sandbox settings in those places, and it removes only what it
//                  added.
//   --save         also write the record of each run to <folder>/<run>.json.
//   --replay       check the records that --save wrote, instead of running Copilot. The records may come
//                  from the other platform: the script checks the runs of the platform that wrote them.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { Checks, expect, firstLine, hostDescription, run } from '../_shared/verify.mjs';
import {
  copilotVersion, defaultCopilot, here, labels, mdmScripts, policyLocations, readRegistryPolicy,
  runProbe, toMdmValues, userSettingsFor, windows,
} from './lab.mjs';

if (!windows && process.platform !== 'linux') {
  console.log('L400-05 is verified on Windows and Linux only; there is nothing to verify on this host.');
  process.exit(0);
}

const { values: options } = parseArgs({
  options: {
    copilot: { type: 'string' },
    host: { type: 'string', default: 'works' },
    'test-device': { type: 'boolean', default: false },
    save: { type: 'string' },
    replay: { type: 'string' },
  },
});
const hostStates = ['works', 'unsupported', 'launch-fails'];
if (!hostStates.includes(options.host)) {
  console.error(`--host must be one of ${hostStates.join(', ')}.`);
  process.exit(1);
}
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

// The runs. `expect` names the outcome that a run must have on this host, given what the sandbox can do
// there (works, unsupported or launch-fails), or null when the run does not apply here.
const grantOutside = userSettingsFor({ grantOutside: true });
const settingEnabled = userSettingsFor({ enabled: true });
const userRuns = [
  { id: 'user-no-sandbox', title: 'Your choice: --no-sandbox', sandbox: 'off', expect: () => 'unsandboxed' },
  { id: 'user-sandbox', title: 'Your choice: --sandbox', sandbox: 'on', expect: (host) => (host === 'works' ? 'sandboxed' : 'fails') },
  {
    // "a saved user preference to enable sandboxing is turned off for the current session if the host does
    // not support it" (GitHub Docs, "About cloud and local sandboxes").
    id: 'user-setting',
    title: 'Your setting sandbox.enabled: true',
    userSettings: settingEnabled,
    expect: (host) => ({ works: 'sandboxed', unsupported: 'unsandboxed', 'launch-fails': 'fails' })[host],
  },
  {
    id: 'user-grant',
    title: 'Your setting grants the outside folder, with --sandbox',
    sandbox: 'on',
    userSettings: grantOutside,
    expect: (host) => (host === 'works' ? 'granted' : 'fails'),
  },
  {
    id: 'user-setting-overridden',
    title: 'Your setting sandbox.enabled: true, with --no-sandbox',
    sandbox: 'off',
    userSettings: settingEnabled,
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
      expect: (host) => (host === 'works' ? 'sandboxed' : 'fails'),
    },
    {
      id: `${channel}-stage-1-user-grant`,
      title: `Stage 1 (${label}), and your setting grants the outside folder`,
      policy: 'stage-1-require-sandbox.json',
      userSettings: grantOutside,
      expect: (host) => (host === 'works' ? 'granted' : null),
    },
    {
      id: `${channel}-stage-2`,
      title: `Stage 2 (${label}), and your setting grants the outside folder`,
      policy: 'stage-2-restrict-paths.json',
      userSettings: grantOutside,
      expect: (host) => (host === 'works' ? 'restricted' : null),
    },
    {
      id: `${channel}-stage-3`,
      title: `Stage 3 (${label}), with --no-sandbox`,
      policy: 'stage-3-fail-if-unavailable.json',
      sandbox: 'off',
      expect: (host) => (host === 'works' ? 'sandboxed' : 'stopped'),
    },
  ];
}

// On Linux, the file must be "a regular file owned by root" that is not "group-writable or world-writable",
// and not "a symbolic link" (GitHub Docs, "Choosing how to deploy enterprise-managed settings to users").
const linuxFileRuns = [
  {
    id: 'file-group-writable',
    title: 'Stage 1 (file), but the file is group-writable',
    policy: 'stage-1-require-sandbox.json',
    install: { mode: '0664' },
    sandbox: 'off',
    expect: () => 'refused',
  },
  {
    id: 'file-symlink',
    title: 'Stage 1 (file), but the file is a symbolic link',
    policy: 'stage-1-require-sandbox.json',
    install: { symlink: true },
    sandbox: 'off',
    expect: () => 'refused',
  },
];

function deviceRunsFor(onWindows) {
  return onWindows
    ? [...managedRuns('registry', 'registry values'), ...managedRuns('file', 'file').filter((entry) => !entry.id.endsWith('user-grant') && !entry.id.endsWith('stage-2'))]
    : [...managedRuns('file', 'file'), ...linuxFileRuns];
}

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
    // Copilot tries the command in the sandbox, the sandbox cannot start it, and nothing runs, above all
    // not without the sandbox.
    if (!record.shellCallStarted) found.push('the shell tool was not called');
    else if (!sandboxed) found.push(`the shell call was not marked as sandboxed (sandboxApplied: ${record.sandboxApplied})`);
    if (ran) found.push(`the probe ran: ${labels.map((label) => `${label} ${status(label)}`).join(', ')}`);
    if (record.newFileExists) found.push('outside/new.txt was written');
  } else if (outcome === 'stopped' || outcome === 'refused') {
    // The session ends with an error before the model is asked anything.
    if (record.exitCode === 0) found.push('Copilot CLI exited with 0, not with an error');
    if (record.modelRequests > 0) found.push(`the model was asked ${record.modelRequests} time(s), so the session started`);
    if (record.shellCallStarted) found.push('the shell tool was called');
    if (ran) found.push('the probe ran');
    if (record.newFileExists) found.push('outside/new.txt was written');
    if (outcome === 'refused' && !record.stderrHead.some((line) => line.includes(policyLocations.linuxFile))) {
      found.push(`stderr does not name ${policyLocations.linuxFile}`);
    }
  } else {
    found.push(`unknown outcome ${outcome}`);
  }
  return found;
}

function summary(record, outcome) {
  const parts = [];
  // The saved records keep the whole message; the summary shows its start.
  const shorten = (text) => (text.length > 200 ? `${text.slice(0, 200)}…` : text);
  if (outcome === 'fails' || outcome === 'stopped' || outcome === 'refused') {
    parts.push(`exit ${record.exitCode}, the model was asked ${record.modelRequests} time(s)`);
    if (record.shellCallStarted) parts.push(`shell call failed: ${shorten(firstLine(record.shellCallError ?? record.toolResultForModel ?? '')) || '(no message)'}`);
    else parts.push('no shell call');
    const reason = record.stderrHead.find((line) => /rejected|blocked|could not be read/i.test(line)) ?? record.stderrHead.find((line) => /sandbox/i.test(line));
    if (reason) parts.push(`stderr: ${shorten(reason.trim())}`);
    return parts.join('; ');
  }
  parts.push(`sandboxApplied ${record.sandboxApplied}`);
  for (const label of labels) {
    const seen = record.result[label];
    if (!seen) continue;
    parts.push(seen.status === 'OK' ? `${label} OK` : `${label} denied (${firstLine(seen.message).replace(/^(\w+Exception): .*/, '$1')})`);
  }
  const notice = record.stderrHead.find((line) => /sandbox/i.test(line));
  if (notice) parts.push(`stderr: ${shorten(notice)}`);
  return parts.join(', ');
}

const meanings = {
  unsandboxed: 'the command runs without the sandbox, and all four operations succeed',
  sandboxed: 'the command runs in the sandbox: it writes and reads in the working folder, and is denied outside',
  granted: 'the command runs in the sandbox, and your grant of the outside folder is honored',
  restricted: 'the command runs in the sandbox, the managed policy removes your grant and denies .env',
  fails: 'Copilot tries the command in the sandbox, and it does not run',
  stopped: 'Copilot blocks the session before the model is asked anything',
  refused: 'Copilot rejects the file and does not start',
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
  added: { registryValues: [], registryKeyCreated: false, windowsFile: false, windowsDirCreated: false, linuxFiles: [], linuxDirCreated: false },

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

  apply(channel, policyFile, { mode = '0644', symlink = false } = {}) {
    const text = readFileSync(path.join(here, 'policies', policyFile), 'utf8');
    // Each step notes what it adds before it adds it, so that a step that fails halfway is removed too.
    if (channel === 'registry') {
      const values = toMdmValues(JSON.parse(text));
      if (!readRegistryPolicy().exists) this.added.registryKeyCreated = true;
      this.added.registryValues = values;
      this.powershell(mdmScripts(values).add);
    } else if (windows) {
      const dir = path.dirname(policyLocations.windowsFile);
      if (!existsSync(dir)) {
        this.added.windowsDirCreated = true;
        mkdirSync(dir, { recursive: true });
      }
      this.added.windowsFile = true;
      writeFileSync(policyLocations.windowsFile, text);
    } else {
      const dir = path.dirname(policyLocations.linuxFile);
      if (!existsSync(dir)) this.added.linuxDirCreated = true;
      // For the symbolic link, the policy goes to a file next to it, and the link points there.
      const target = symlink ? path.join(dir, 'l400-05-link-target.json') : policyLocations.linuxFile;
      const temporary = path.join(os.tmpdir(), `l400-05-${process.pid}.json`);
      writeFileSync(temporary, text);
      this.added.linuxFiles.push(target);
      const result = run('sudo', ['-n', 'install', '-D', '-m', mode, '-o', 'root', '-g', 'root', temporary, target]);
      rmSync(temporary, { force: true });
      expect(result.code === 0, `sudo install failed: ${firstLine(result.stderr)}`);
      if (symlink) {
        this.added.linuxFiles.push(policyLocations.linuxFile);
        const link = run('sudo', ['-n', 'ln', '-s', target, policyLocations.linuxFile]);
        expect(link.code === 0, `sudo ln -s failed: ${firstLine(link.stderr)}`);
      }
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
    if (this.added.linuxFiles.length) {
      const result = run('sudo', ['-n', 'rm', '-f', ...this.added.linuxFiles]);
      if (result.code !== 0) errors.push(`sudo rm failed: ${firstLine(result.stderr)}`);
      else this.added.linuxFiles = [];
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
    sandboxHost: options.host,
    testDevice: options['test-device'],
  };
}
const hostNote = { works: '', unsupported: ', a host that Copilot reports as unsupported', 'launch-fails': ', a host where the sandbox cannot start commands' }[meta.sandboxHost];
if (hostNote === undefined) {
  console.error(`The records name an unknown host state: ${meta.sandboxHost}.`);
  process.exit(1);
}
const checks = new Checks(`L400-05 verification: ${meta.host}, ${meta.platform}, Copilot CLI ${meta.cliVersion ?? '(not found)'}${hostNote}${replay ? ` (replay of ${replay})` : ''}`);
// os.type() starts the host description: Windows_NT or Linux.
const deviceRuns = deviceRunsFor(replay ? meta.host.startsWith('Windows') : windows);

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
  const outcome = entry.expect(meta.sandboxHost);
  if (!outcome) return;
  const managed = !replay && entry.policy;
  let record;
  let error;
  try {
    if (managed) device.apply(channel, entry.policy, entry.install);
    record = await recordOf(entry);
  } catch (caught) {
    error = caught;
  }
  // When a policy cannot be removed, the runs after it would see it too, so the error stops them.
  if (managed) device.remove();
  if (error) {
    checks.check(`${entry.title}: ${meanings[outcome]}`, () => {
      throw error;
    });
    return;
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
      } catch (error) {
        checks.check('Removing the managed settings after each run', () => {
          throw error;
        });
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
