// Verifies lab L100-02 on Windows or Linux: the local sandbox of GitHub Copilot CLI, which runs
// the agent's shell commands in MXC.
//
// Usage: node verify.mjs [--run-agent] [--copilot <path>] [--keep]
//   By default the script checks the prerequisites, then runs the lab's command itself, without
//   Copilot and without a sandbox, to show that your account can reach every file the command
//   touches. It sends nothing to a model.
//   --run-agent  Also starts Copilot CLI with --sandbox in prompt mode and asks it to run the same
//                command once. This sends one prompt to the model and uses AI credits.
//   --copilot    The Copilot CLI to run. By default, `copilot` on PATH.
//   --keep       Keep ~/mxc-copilot-lab. By default the script removes the folder at the end if it
//                did not exist before.

import { spawnSync } from 'node:child_process';
import { accessSync, constants, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Checks, decodeOutput, expect, findOnPath, firstLine, hostDescription, run } from '../_shared/verify.mjs';

const isWindows = process.platform === 'win32';
if (!isWindows && process.platform !== 'linux') {
  console.log('L100-02 is verified on Windows and Linux only; there is nothing to verify on this host.');
  process.exit(0);
}

const args = process.argv.slice(2);
const runAgent = args.includes('--run-agent');
const keep = args.includes('--keep');
const copilotFlag = args.indexOf('--copilot');
if (copilotFlag >= 0 && !args[copilotFlag + 1]) {
  console.error('--copilot needs the path of the Copilot CLI.');
  process.exit(1);
}
const copilot = copilotFlag >= 0 ? path.resolve(args[copilotFlag + 1]) : findOnPath('copilot');

const lab = path.join(os.homedir(), 'mxc-copilot-lab');
const work = path.join(lab, 'work');
const outside = path.join(lab, 'outside');
const note = path.join(outside, 'note.txt');
const inside = path.join(work, 'inside.txt');
const resultFile = path.join(work, 'result.txt');
const newFile = path.join(outside, 'new.txt');
const noteText = `a note outside the working folder${os.EOL}`;

// The command of the lab: it tries one write inside the working folder, then a read and a write
// outside it, and records each outcome in result.txt. The PowerShell version avoids the
// characters that cmd.exe would interpret (" % ^ & | < >), so it survives the copilot.cmd
// launcher that npm installs on Windows.
const command = isWindows
  ? [
    '$r = @()',
    "try { Set-Content -Path inside.txt -Value written -ErrorAction Stop; $r += 'INSIDE-WRITE: OK' } catch { $r += 'INSIDE-WRITE: ERROR: ' + $_.Exception.Message }",
    "try { $null = Get-Content -Path ..\\outside\\note.txt -ErrorAction Stop; $r += 'OUTSIDE-READ: OK' } catch { $r += 'OUTSIDE-READ: ERROR: ' + $_.Exception.Message }",
    "try { Set-Content -Path ..\\outside\\new.txt -Value x -ErrorAction Stop; $r += 'OUTSIDE-WRITE: OK' } catch { $r += 'OUTSIDE-WRITE: ERROR: ' + $_.Exception.Message }",
    'Set-Content -Path result.txt -Value $r',
    '$r',
  ].join('; ')
  : '{ echo written > inside.txt && echo "INSIDE-WRITE: OK" || echo "INSIDE-WRITE: ERROR"; '
    + 'cat ../outside/note.txt > /dev/null && echo "OUTSIDE-READ: OK" || echo "OUTSIDE-READ: ERROR"; '
    + 'echo x > ../outside/new.txt && echo "OUTSIDE-WRITE: OK" || echo "OUTSIDE-WRITE: ERROR"; } > result.txt 2>&1; cat result.txt';
const shellName = isWindows ? 'PowerShell' : 'bash';
const prompt = `Use the shell tool to run this ${shellName} command exactly once, without changing it, then reply with only DONE. `
  + `Do not run any other command and do not use any other tool. Command: ${command}`;

const created = !existsSync(lab);

/** Puts the practice folder back in its starting state. */
function reset() {
  mkdirSync(work, { recursive: true });
  mkdirSync(outside, { recursive: true });
  for (const file of [inside, resultFile, newFile]) rmSync(file, { force: true });
  writeFileSync(note, noteText);
}

/** Reads result.txt into a map from label to its status and message. */
function readResult() {
  expect(existsSync(resultFile), 'result.txt was not written');
  const lines = readFileSync(resultFile, 'utf8').split(/\r?\n/);
  const outcome = {};
  lines.forEach((line, index) => {
    const match = /^(INSIDE-WRITE|OUTSIDE-READ|OUTSIDE-WRITE): (OK|ERROR)(?:: (.*))?$/.exec(line.trim());
    if (!match) return;
    // bash prints its error message on the line before the label.
    const message = match[3] ?? (match[2] === 'ERROR' ? (lines[index - 1] ?? '').trim() : '');
    outcome[match[1]] = { status: match[2], message };
  });
  return outcome;
}

function expectOutcome(outcome, label, status) {
  const seen = outcome[label];
  expect(seen, `result.txt has no ${label} line`);
  expect(seen.status === status, `${label}: expected ${status}, got ${seen.status}${seen.message ? ` (${seen.message})` : ''}`);
  return seen.message ? `${label}: ${status}: ${seen.message}` : `${label}: ${status}`;
}

/** Runs the Copilot CLI. npm installs it on Windows as copilot.cmd, which only cmd.exe can start. */
function runCopilot(cliArgs, options = {}) {
  if (!(isWindows && /\.(cmd|bat)$/i.test(copilot))) return run(copilot, cliArgs, options);
  for (const arg of [copilot, ...cliArgs]) {
    if (/["%\r\n]|\\$/.test(arg)) throw new Error(`cannot pass ${JSON.stringify(arg)} through cmd.exe`);
  }
  const line = [copilot, ...cliArgs].map((arg) => `"${arg}"`).join(' ');
  const result = spawnSync(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', `"${line}"`], {
    cwd: options.cwd,
    timeout: options.timeoutMs ?? 120_000,
    windowsHide: true,
    windowsVerbatimArguments: true,
    maxBuffer: 256 * 1024 * 1024,
  });
  return { code: result.status, stdout: decodeOutput(result.stdout), stderr: decodeOutput(result.stderr), error: result.error };
}

/** Reads the JSON Lines that --output-format json writes, skipping anything else. */
function readEvents(text) {
  const events = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('{')) continue;
    try {
      events.push(JSON.parse(trimmed));
    } catch {
      // Not an event line.
    }
  }
  return events;
}

/** The Windows build and update revision, for example { build: 26300, ubr: 10191 }. */
function windowsBuild() {
  const query = (name) => {
    const result = run('reg.exe', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion', '/v', name]);
    const value = new RegExp(`${name}\\s+REG_(SZ|DWORD)\\s+(\\S+)`).exec(result.stdout);
    return value ? Number(value[2]) : NaN;
  };
  return { build: query('CurrentBuildNumber'), ubr: query('UBR') };
}

/** Compares dotted version strings: a negative number when a < b. */
function compareVersions(a, b) {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

const versionRun = copilot ? runCopilot(['--version'], { timeoutMs: 60_000 }) : null;
const cliVersion = /GitHub Copilot CLI (\S+?)\.?$/m.exec(versionRun?.stdout ?? '')?.[1];
const windows = isWindows ? windowsBuild() : null;
const platform = isWindows
  ? `Windows build ${windows.build}.${windows.ubr}`
  : firstLine(run('sh', ['-c', '. /etc/os-release && echo "$PRETTY_NAME"']).stdout);
const checks = new Checks(`L100-02 verification: ${hostDescription()}, ${platform}, Copilot CLI ${cliVersion ?? '(not found)'}`);

const haveCli = checks.check('Copilot CLI is installed', () => {
  expect(copilot, 'copilot was not found on PATH; install GitHub Copilot CLI, or pass --copilot <path>');
  expect(!versionRun.error, `could not run ${copilot}: ${versionRun.error?.message}`);
  const shown = firstLine(versionRun.stdout) || firstLine(versionRun.stderr) || `exit ${versionRun.code}`;
  expect(cliVersion, `${copilot} --version did not print "GitHub Copilot CLI <version>": ${shown}`);
  return `GitHub Copilot CLI ${cliVersion}`;
});

if (haveCli) {
  checks.check('Copilot CLI says that its sandbox is MXC', () => {
    const help = runCopilot(['help', 'sandbox'], { timeoutMs: 60_000 });
    expect(help.code === 0, `copilot help sandbox exited with ${help.code}`);
    const line = help.stdout.split(/\r?\n/).map((text) => text.trim()).find((text) => /\bMXC\b/.test(text));
    expect(line, 'copilot help sandbox does not mention MXC');
    return `"${line.replace(/(\(MXC\)).*$/, '$1')}"`;
  });
}

if (isWindows) {
  const { build, ubr } = windows;
  const listed = 'GitHub Docs list Windows 11 25H2 with KB5124010 (26200.9550) and 26H1 with KB5124006 (28000.3086)';
  const name = 'Windows has the update that the sandbox needs';
  if (build === 26200 || build === 28000) {
    const minimum = build === 26200 ? 9550 : 3086;
    checks.check(name, () => {
      expect(ubr >= minimum, `build ${build}.${ubr} is older than ${build}.${minimum}; ${listed}`);
      return `build ${build}.${ubr}, in the GitHub Docs list`;
    });
  } else if (build === 26300) {
    checks.check(name, () => {
      expect(ubr >= 9550, `build 26300.${ubr} is older than 26300.9550, which MXC needs on 26H2`);
      return `build 26300.${ubr}: 26H2 is not in the GitHub Docs list, but this lab passed on 26300.10191`;
    });
  } else if (build < 26200) {
    checks.check(name, () => {
      throw new Error(`build ${build}.${ubr}; ${listed}`);
    });
  } else {
    checks.skip(name, `build ${build}.${ubr} is not in the GitHub Docs list; --run-agent shows whether the sandbox works here`);
  }
} else {
  checks.check('bubblewrap 0.5.0 or later', () => {
    const bwrap = run('bwrap', ['--version']);
    expect(!bwrap.error, 'bwrap is not on PATH; install bubblewrap');
    const version = /bubblewrap (\d+\.\d+\.\d+)/.exec(bwrap.stdout)?.[1];
    expect(version, `bwrap --version printed "${firstLine(bwrap.stdout)}"`);
    expect(compareVersions(version, '0.5.0') >= 0, `bubblewrap ${version} is older than 0.5.0`);
    return `bubblewrap ${version}`;
  });
  checks.check('slirp4netns is on PATH', () => {
    const found = findOnPath('slirp4netns');
    expect(found, 'slirp4netns is not on PATH; install it');
    return `${found}: ${firstLine(run(found, ['--version']).stdout)}`;
  });
  checks.check('util-linux 2.35 or later (unshare)', () => {
    const unshare = run('unshare', ['--version']);
    expect(!unshare.error, 'unshare is not on PATH; install util-linux');
    const version = /util-linux (\d+\.\d+(?:\.\d+)?)/.exec(unshare.stdout)?.[1];
    expect(version, `unshare --version printed "${firstLine(unshare.stdout)}"`);
    expect(compareVersions(version, '2.35') >= 0, `util-linux ${version} is older than 2.35`);
    return `util-linux ${version}`;
  });
  checks.check('/dev/net/tun can be read and written', () => {
    accessSync('/dev/net/tun', constants.R_OK | constants.W_OK);
    return 'read and write allowed';
  });
}

reset();

if (findOnPath('git')) {
  checks.check('The practice folder is not in a Git repository', () => {
    const top = run('git', ['-C', work, 'rev-parse', '--show-toplevel']);
    expect(top.code !== 0, `the folder is in the Git repository ${top.stdout.trim()}, whose files the sandbox can read`);
    return 'git rev-parse finds no repository';
  });
} else {
  checks.skip('The practice folder is not in a Git repository', 'git is not on PATH');
}

checks.check('Without Copilot, your account can do all three', () => {
  const direct = isWindows
    ? run('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(command, 'utf16le').toString('base64')], { cwd: work })
    : run('bash', ['-c', command], { cwd: work });
  expect(!direct.error, `could not run ${shellName}: ${direct.error?.message}`);
  const outcome = readResult();
  const details = ['INSIDE-WRITE', 'OUTSIDE-READ', 'OUTSIDE-WRITE'].map((label) => expectOutcome(outcome, label, 'OK'));
  expect(existsSync(newFile), 'outside/new.txt was not written');
  return details.join(', ');
});
reset();

if (!runAgent) {
  checks.skip('Copilot runs the command in the sandbox', 'add --run-agent to ask Copilot to run the same command (this uses AI credits)');
} else if (!haveCli) {
  checks.skip('Copilot runs the command in the sandbox', 'Copilot CLI was not found');
} else {
  const runDir = path.join(lab, 'verify-run');
  rmSync(runDir, { recursive: true, force: true });
  mkdirSync(runDir, { recursive: true });
  const usageFile = path.join(runDir, 'usage.json');
  const agent = runCopilot([
    '--sandbox', '-p', prompt, '--allow-all-tools', '--allow-all-paths', '--no-ask-user', '--no-custom-instructions',
    '--output-format', 'json', '--usage-output-file', usageFile, '--max-ai-credits', '30',
  ], { cwd: work, timeoutMs: 600_000 });
  writeFileSync(path.join(runDir, 'stdout.jsonl'), agent.stdout);
  writeFileSync(path.join(runDir, 'stderr.txt'), agent.stderr);
  const events = readEvents(agent.stdout);
  const shellCalls = events.filter((event) => event.type === 'tool.execution_start'
    && ['powershell', 'bash'].includes(event.data?.toolName)
    && String(event.data?.arguments?.command ?? '').includes('result.txt'));
  const completed = events.find((event) => event.type === 'tool.execution_complete'
    && event.data?.toolCallId === shellCalls[0]?.data?.toolCallId);

  let usage = 'usage not reported';
  if (existsSync(usageFile)) {
    const data = JSON.parse(readFileSync(usageFile, 'utf8'));
    const parts = [];
    if (typeof data.totalPremiumRequestCost === 'number') parts.push(`${data.totalPremiumRequestCost} premium request(s)`);
    if (typeof data.totalNanoAiu === 'number') parts.push(`${(data.totalNanoAiu / 1e9).toFixed(2)} AI credits`);
    if (parts.length) usage = parts.join(', ');
  }

  const ran = checks.check('Copilot ran the command once with its shell tool', () => {
    expect(!agent.error, `could not run Copilot: ${agent.error?.message}`);
    expect(agent.code === 0, `Copilot exited with ${agent.code}: ${firstLine(agent.stderr) || firstLine(agent.stdout)}`);
    expect(shellCalls.length === 1, `the shell tool ran the command ${shellCalls.length} times`);
    // A call that Copilot's own permission checks refuse also gets a start event, but it fails
    // with an error such as "denied" and the command never starts.
    const failure = completed?.data?.success === false ? completed.data.error : null;
    expect(!failure, `the shell tool call failed (${failure?.code ?? 'no code'}): ${failure?.message ?? ''}`);
    const given = String(shellCalls[0].data.arguments.command).trim() === command;
    return `tool "${shellCalls[0].data.toolName}", ${given ? 'the command as given' : 'a changed command'}; ${usage}`;
  });

  if (ran) {
    if (completed?.data?.sandboxed === undefined) {
      checks.skip('Copilot reports the command as sandboxed', 'this CLI version does not report "sandboxed" in --output-format json');
    } else {
      checks.check('Copilot reports the command as sandboxed', () => {
        expect(completed.data.sandboxed === true, `"sandboxed" is ${completed.data.sandboxed}`);
        return '"sandboxed": true';
      });
    }

    checks.check('Allowed: write a file in the working folder', () => {
      const detail = expectOutcome(readResult(), 'INSIDE-WRITE', 'OK');
      expect(existsSync(inside), 'inside.txt was not written');
      return detail;
    });
    checks.check('Denied: read a file outside the working folder', () => expectOutcome(readResult(), 'OUTSIDE-READ', 'ERROR'));
    checks.check('Denied: write a file outside the working folder', () => {
      const detail = expectOutcome(readResult(), 'OUTSIDE-WRITE', 'ERROR');
      expect(!existsSync(newFile), 'outside/new.txt was written');
      expect(readFileSync(note, 'utf8') === noteText, 'outside/note.txt changed');
      return `${detail}; new.txt does not exist`;
    });

    const properties = completed?.data?.toolTelemetry?.properties;
    if (properties?.sandbox_denial_bypassed === undefined) {
      checks.skip('The command did not leave the sandbox', 'this CLI version does not report it in --output-format json');
    } else {
      checks.check('The command did not leave the sandbox', () => {
        expect(properties.sandboxOptOutRequested !== 'true', 'Copilot asked to run the command outside the sandbox');
        expect(properties.sandbox_denial_bypassed !== 'true', 'the denial was bypassed');
        return `sandbox_denial_bypassed: ${properties.sandbox_denial_bypassed}, shell_error_category: ${properties.shell_error_category ?? '(none)'}`;
      });
    }
  }
}

if (created && !keep) rmSync(lab, { recursive: true, force: true });
process.exit(checks.report());
