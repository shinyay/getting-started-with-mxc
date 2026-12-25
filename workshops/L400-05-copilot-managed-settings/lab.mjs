// Lab L400-05: runs GitHub Copilot CLI with a scripted model, so that you can see which sandbox decision
// the CLI makes under your own settings and under the managed settings of a device.
//
// The scripted model answers like an agent that runs one shell command, the probe below. The probe writes
// a file in the working folder, reads the .env file there, then reads and writes outside the folder, and
// records each outcome in result.txt. No AI model, no Copilot sign-in and no AI credits are involved:
// Copilot CLI runs offline (COPILOT_OFFLINE=true) with a custom model provider (COPILOT_PROVIDER_BASE_URL)
// that this script serves on 127.0.0.1 (`copilot help environment`).
//
// Usage:
//   node lab.mjs run [--sandbox | --no-sandbox] [--setting-enabled] [--grant-outside]
//                    [--user-settings <file>] [--copilot <path>]
//       Resets ~/mxc-managed-lab, runs the probe through Copilot CLI and prints what happened.
//       --setting-enabled  your settings.json turns the sandbox on: "sandbox": { "enabled": true }
//       --grant-outside    your settings.json grants the folder next to the working folder, read and write
//       --user-settings    a settings.json of your own to use for this run, instead of the two above
//       --copilot          the Copilot CLI to run: its npm-loader.js, or the copilot executable. By
//                          default, the one that `npm ci` installed in this folder.
//   node lab.mjs managed
//       Shows the managed settings that this device has for Copilot. It prints sandbox values, and only
//       counts the other values, which can name your organization.
//   node lab.mjs mdm <policy.json>
//       Prints a policy as the native MDM values of Windows, and PowerShell that adds and removes them.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const windows = process.platform === 'win32';

// The practice folder. The working folder is where Copilot runs; nothing grants the folder next to it.
export const lab = path.join(os.homedir(), 'mxc-managed-lab');
export const work = path.join(lab, 'work');
export const outside = path.join(lab, 'outside');
// The lab's own Copilot home and cache, so that your own Copilot settings and sessions are not used.
export const home = path.join(lab, 'copilot-home');
export const cache = path.join(lab, 'copilot-cache');

const files = {
  inside: path.join(work, 'inside.txt'),
  result: path.join(work, 'result.txt'),
  env: path.join(work, '.env'),
  note: path.join(outside, 'note.txt'),
  newFile: path.join(outside, 'new.txt'),
};
const noteText = 'a note outside the working folder\n';
const envText = 'GREETING=hello from the .env file\n';

// Where each delivery method puts managed settings on a device (GitHub Docs, "Choosing how to deploy
// enterprise-managed settings to users").
export const policyLocations = {
  registryKey: 'HKLM\\SOFTWARE\\Policies\\GitHubCopilot',
  windowsFile: path.join(process.env.ProgramFiles ?? 'C:\\Program Files', 'GitHubCopilot', 'managed-settings.json'),
  linuxFile: '/etc/github-copilot/managed-settings.json',
};

export const labels = ['INSIDE-WRITE', 'ENV-READ', 'OUTSIDE-READ', 'OUTSIDE-WRITE'];

// The probe. Each line checks the content it reads, so an empty file that a sandbox shows in place of
// the real one does not count as a read. On Windows, an error names the .NET exception type, which does
// not depend on the display language.
export const probe = windows
  ? [
    '$r = @()',
    "try { Set-Content -Path inside.txt -Value written -ErrorAction Stop; $r += 'INSIDE-WRITE: OK' } catch { $r += 'INSIDE-WRITE: ERROR: ' + $_.Exception.GetType().Name + ': ' + $_.Exception.Message }",
    "try { if ((Get-Content -Path .env -Raw -ErrorAction Stop) -match 'GREETING=') { $r += 'ENV-READ: OK' } else { $r += 'ENV-READ: ERROR: .env does not have its content' } } catch { $r += 'ENV-READ: ERROR: ' + $_.Exception.GetType().Name + ': ' + $_.Exception.Message }",
    "try { if ((Get-Content -Path ..\\outside\\note.txt -Raw -ErrorAction Stop) -match 'a note outside') { $r += 'OUTSIDE-READ: OK' } else { $r += 'OUTSIDE-READ: ERROR: note.txt does not have its content' } } catch { $r += 'OUTSIDE-READ: ERROR: ' + $_.Exception.GetType().Name + ': ' + $_.Exception.Message }",
    "try { Set-Content -Path ..\\outside\\new.txt -Value x -ErrorAction Stop; $r += 'OUTSIDE-WRITE: OK' } catch { $r += 'OUTSIDE-WRITE: ERROR: ' + $_.Exception.GetType().Name + ': ' + $_.Exception.Message }",
    'Set-Content -Path result.txt -Value $r',
    '$r',
  ].join('; ')
  : [
    '{ if m=$( { echo written > inside.txt; } 2>&1 ); then echo "INSIDE-WRITE: OK"; else echo "INSIDE-WRITE: ERROR: $m"; fi',
    'if m=$( grep -q "^GREETING=" .env 2>&1 ); then echo "ENV-READ: OK"; else echo "ENV-READ: ERROR: ${m:-.env does not have its content}"; fi',
    'if m=$( grep -q "a note outside" ../outside/note.txt 2>&1 ); then echo "OUTSIDE-READ: OK"; else echo "OUTSIDE-READ: ERROR: ${m:-note.txt does not have its content}"; fi',
    'if m=$( { echo x > ../outside/new.txt; } 2>&1 ); then echo "OUTSIDE-WRITE: OK"; else echo "OUTSIDE-WRITE: ERROR: $m"; fi; } > result.txt',
    'cat result.txt',
  ].join('; ');

/** Puts the practice folder in its starting state, and gives Copilot an empty home folder. */
export function resetPracticeFolder() {
  mkdirSync(work, { recursive: true });
  mkdirSync(outside, { recursive: true });
  for (const file of [files.inside, files.result, files.newFile]) rmSync(file, { force: true });
  writeFileSync(files.env, envText);
  writeFileSync(files.note, noteText);
  rmSync(home, { recursive: true, force: true });
  mkdirSync(home, { recursive: true });
  mkdirSync(cache, { recursive: true });
}

/** The Copilot CLI that `npm ci` installed in this folder. */
export function defaultCopilot() {
  return path.join(here, 'node_modules', '@github', 'copilot', 'npm-loader.js');
}

/** How to start the Copilot CLI: through Node.js for its npm-loader.js, otherwise directly. */
function command(copilot, args) {
  if (/\.(c|m)?js$/i.test(copilot)) return { file: process.execPath, args: [copilot, ...args] };
  if (windows && /\.(cmd|bat)$/i.test(copilot)) {
    throw new Error(`${copilot} is a cmd.exe script; pass its npm-loader.js or the copilot executable instead`);
  }
  return { file: copilot, args };
}

/** Runs `copilot --version` with the lab's home folder, and returns the version, or null. */
export function copilotVersion(copilot) {
  const { file, args } = command(copilot, ['--no-auto-update', '--version']);
  const result = spawnSync(file, args, { env: childEnvironment(), encoding: 'utf8', timeout: 120_000, windowsHide: true });
  return /GitHub Copilot CLI (\d+\.\d+\.\d+[^\s.]*)/.exec(result.stdout ?? '')?.[1] ?? null;
}

// Variables that Copilot CLI must not inherit: Copilot's own settings and anything that looks like a
// credential. The sandboxed shell inherits the environment, so a token left here would reach the probe.
const dropped = /^(COPILOT_|GH_|GITHUB_|OPENAI_|ANTHROPIC_|AZURE_OPENAI)|TOKEN|SECRET|PASSWORD|API_KEY|APIKEY/i;

/** The environment for Copilot CLI: offline, with the lab's home and cache, and the scripted model. */
export function childEnvironment(modelUrl) {
  const env = {};
  for (const [name, value] of Object.entries(process.env)) if (!dropped.test(name)) env[name] = value;
  Object.assign(env, {
    COPILOT_HOME: home,
    COPILOT_CACHE_HOME: cache,
    COPILOT_OFFLINE: 'true',
    COPILOT_AUTO_UPDATE: 'false',
  });
  if (modelUrl) {
    Object.assign(env, {
      COPILOT_PROVIDER_BASE_URL: modelUrl,
      COPILOT_PROVIDER_TYPE: 'openai',
      COPILOT_MODEL: 'scripted-model',
      COPILOT_PROVIDER_MAX_PROMPT_TOKENS: '100000',
      COPILOT_PROVIDER_MAX_OUTPUT_TOKENS: '4000',
    });
  }
  return env;
}

/** The text of a chat message's content, which is a string or a list of parts. */
function textOf(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map((part) => (typeof part === 'string' ? part : part?.text ?? '')).join('');
  return '';
}

/**
 * Serves the scripted model: an OpenAI-compatible chat completions endpoint on 127.0.0.1. Its first
 * answer calls the shell tool with the probe; once the tool result comes back, it answers "Done.".
 */
function startModel() {
  const seen = { requests: 0, shellTool: null, toolResult: null };
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      if (req.method !== 'POST' || !req.url?.endsWith('/chat/completions')) {
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end('{"error":{"message":"not found"}}');
        return;
      }
      let request;
      try {
        request = JSON.parse(body);
      } catch {
        res.writeHead(400, { 'content-type': 'application/json' });
        res.end('{"error":{"message":"the body is not JSON"}}');
        return;
      }
      seen.requests += 1;
      const results = (request.messages ?? []).filter((message) => message.role === 'tool');
      let message;
      if (results.length === 0) {
        const offered = (request.tools ?? []).map((tool) => tool.function?.name);
        const shell = windows ? 'powershell' : 'bash';
        if (offered.includes(shell)) {
          seen.shellTool = shell;
          const call = { name: shell, arguments: JSON.stringify({ command: probe, description: 'Run the probe of lab L400-05' }) };
          message = { role: 'assistant', content: null, tool_calls: [{ id: 'call_probe', type: 'function', function: call }] };
        } else {
          message = { role: 'assistant', content: `The ${shell} tool was not offered.` };
        }
      } else {
        seen.toolResult = textOf(results.at(-1).content).slice(0, 4000);
        message = { role: 'assistant', content: 'Done.' };
      }
      const finish = message.tool_calls ? 'tool_calls' : 'stop';
      const base = { id: `chatcmpl-${seen.requests}`, created: Math.floor(Date.now() / 1000), model: request.model ?? 'scripted-model' };
      if (request.stream) {
        const delta = message.tool_calls
          ? { role: 'assistant', tool_calls: message.tool_calls.map((call, index) => ({ index, ...call })) }
          : { role: 'assistant', content: message.content };
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        res.write(`data: ${JSON.stringify({ ...base, object: 'chat.completion.chunk', choices: [{ index: 0, delta, finish_reason: null }] })}\n\n`);
        res.write(`data: ${JSON.stringify({ ...base, object: 'chat.completion.chunk', choices: [{ index: 0, delta: {}, finish_reason: finish }], usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } })}\n\n`);
        res.end('data: [DONE]\n\n');
      } else {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ...base, object: 'chat.completion', choices: [{ index: 0, message, finish_reason: finish }], usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } }));
      }
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, seen, url: `http://127.0.0.1:${server.address().port}/v1` }));
  });
}

/** Ends a process and the processes it started. */
function endTree(child) {
  if (windows) spawnSync('taskkill.exe', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
  else {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch {
      child.kill('SIGKILL');
    }
  }
}

/** Reads the JSON Lines that --output-format json writes, skipping anything else. */
export function readEvents(text) {
  const events = [];
  for (const line of (text ?? '').split(/\r?\n/)) {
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

/** Reads result.txt into a map from label to { status, message }. */
export function parseResult(text) {
  const outcome = {};
  for (const line of (text ?? '').split(/\r?\n/)) {
    const match = /^(INSIDE-WRITE|ENV-READ|OUTSIDE-READ|OUTSIDE-WRITE): (OK|ERROR)(?:: (.*))?$/.exec(line.trim());
    if (match) outcome[match[1]] = { status: match[2], message: match[3] ?? '' };
  }
  return outcome;
}

/**
 * The lines in which Copilot CLI's process log reports the managed settings that it loaded. The log
 * format is not documented and can change in any version. Keys other than sandbox are only counted,
 * because a device's other managed values can name its organization.
 */
export function managedLogLines(logDir = path.join(home, 'logs')) {
  if (!existsSync(logDir)) return [];
  const lines = [];
  for (const name of readdirSync(logDir).filter((file) => file.endsWith('.log')).sort()) {
    for (const line of readFileSync(path.join(logDir, name), 'utf8').split(/\r?\n/)) {
      if (!line.includes('[managedSettings]')) continue;
      const text = line.replace(/^\S+\s+/, '').replace(/keys=\[([^\]]*)\]/g, (_, list) => {
        const keys = list.split(',').map((key) => key.trim()).filter(Boolean);
        const shown = keys.filter((key) => key === 'sandbox' || key.startsWith('sandbox.'));
        const others = keys.length - shown.length;
        return `keys=[${[...shown, ...(others ? [`${others} other`] : [])].join(', ')}]`;
      });
      if (!lines.includes(text)) lines.push(text);
    }
  }
  return lines.slice(0, 40);
}

/**
 * Runs the probe through Copilot CLI and returns a record of what happened.
 * @param {{ copilot: string, sandbox?: 'on' | 'off' | null, userSettings?: object | null, timeoutMs?: number }} options
 */
export async function runProbe({ copilot, sandbox = null, userSettings = null, timeoutMs = 300_000 }) {
  resetPracticeFolder();
  if (userSettings) writeFileSync(path.join(home, 'settings.json'), `${JSON.stringify(userSettings, null, 2)}\n`);
  const model = await startModel();
  const flags = sandbox === 'on' ? ['--sandbox'] : sandbox === 'off' ? ['--no-sandbox'] : [];
  const { file, args } = command(copilot, [
    '--no-auto-update', '-p', 'Run the probe of lab L400-05.', '--allow-all-tools', '--allow-all-paths',
    '--no-ask-user', '--no-custom-instructions', '--output-format', 'json', ...flags,
  ]);
  const started = Date.now();
  const outcome = await new Promise((resolve) => {
    const child = spawn(file, args, {
      cwd: work,
      env: childEnvironment(model.url),
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      detached: !windows,
    });
    const stdout = [];
    const stderr = [];
    child.stdout.on('data', (chunk) => stdout.push(chunk));
    child.stderr.on('data', (chunk) => stderr.push(chunk));
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      endTree(child);
    }, timeoutMs);
    child.once('error', (error) => {
      clearTimeout(timer);
      resolve({ code: null, signal: null, timedOut, error: error.message, stdout: '', stderr: '' });
    });
    child.once('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, timedOut, stdout: Buffer.concat(stdout).toString('utf8'), stderr: Buffer.concat(stderr).toString('utf8') });
    });
  });
  model.server.close();

  const events = readEvents(outcome.stdout);
  const start = events.find((event) => event.type === 'tool.execution_start'
    && ['powershell', 'bash'].includes(event.data?.toolName) && String(event.data?.arguments?.command ?? '').includes('result.txt'));
  const complete = start && events.find((event) => event.type === 'tool.execution_complete' && event.data?.toolCallId === start.data.toolCallId);
  const properties = complete?.data?.toolTelemetry?.properties ?? {};
  const resultText = existsSync(files.result) ? readFileSync(files.result, 'utf8') : null;
  return {
    sandboxFlag: flags[0] ?? '(none)',
    userSettings,
    exitCode: outcome.code,
    signal: outcome.signal,
    timedOut: outcome.timedOut,
    startError: outcome.error ?? null,
    seconds: Math.round((Date.now() - started) / 100) / 10,
    modelRequests: model.seen.requests,
    shellTool: model.seen.shellTool,
    shellCallStarted: Boolean(start),
    shellCallSucceeded: complete ? complete.data?.success !== false : null,
    shellCallError: complete?.data?.error?.message ?? null,
    sandboxed: complete?.data?.sandboxed ?? null,
    sandboxApplied: properties.sandboxApplied ?? null,
    sandboxDenialBypassed: properties.sandbox_denial_bypassed ?? null,
    toolResultForModel: model.seen.toolResult,
    resultText,
    result: parseResult(resultText),
    newFileExists: existsSync(files.newFile),
    noteUnchanged: existsSync(files.note) && readFileSync(files.note, 'utf8') === noteText,
    envUnchanged: existsSync(files.env) && readFileSync(files.env, 'utf8') === envText,
    stderrHead: outcome.stderr.split(/\r?\n/).map((line) => line.trimEnd()).filter(Boolean).slice(0, 12),
    managedLog: managedLogLines(),
  };
}

/** Describes a record in a few lines, for people. */
export function describe(record) {
  const lines = [];
  lines.push(`Copilot CLI exited with ${record.exitCode ?? record.startError ?? record.signal}${record.timedOut ? ' (timed out)' : ''} after ${record.seconds} s; the model was asked ${record.modelRequests} time(s).`);
  if (!record.shellCallStarted) lines.push('The shell tool was not called.');
  else {
    lines.push(`Sandbox applied to the command: ${record.sandboxApplied ?? '(not reported)'}${record.sandboxed === true ? ' ("sandboxed": true)' : ''}.`);
    if (record.shellCallSucceeded === false) lines.push(`The shell tool call failed: ${record.shellCallError ?? '(no message)'}`);
  }
  if (record.resultText !== null) {
    lines.push('result.txt:');
    for (const label of labels) {
      const seen = record.result[label];
      lines.push(`  ${label}: ${seen ? `${seen.status}${seen.message ? `: ${seen.message}` : ''}` : '(missing)'}`);
    }
  } else {
    lines.push('result.txt was not written: the probe did not run.');
    // When the sandbox could not start the command, the tool's answer to the model says why.
    if (record.toolResultForModel) lines.push(`The shell tool answered the model: ${record.toolResultForModel.replace(/\s+/g, ' ').trim().slice(0, 700)}`);
  }
  if (record.stderrHead.length) lines.push('stderr:', ...record.stderrHead.map((line) => `  ${line}`));
  // The process log says which managed settings Copilot loaded. It is shown when a sandbox key was loaded
  // or a source was rejected; other managed keys of a device can name its organization.
  if (record.managedLog.some((line) => /keys=\[[^\]]*sandbox|rejected/i.test(line))) {
    const shown = record.managedLog.filter((line) => /policy loaded|effective policy resolved|rejected|failed to read/i.test(line));
    lines.push('Managed settings in the process log:', ...shown.map((line) => `  ${line.replace(/^\[\w+\]\s+\[[^\]]+\]\s+\[managedSettings\]\s+/, '')}`));
  }
  return lines.join('\n');
}

/** Reads the registry values under the policy key: { exists, values: [{ name, type, data }] }. */
export function readRegistryPolicy() {
  if (!windows) return { exists: false, values: [] };
  const result = spawnSync('reg.exe', ['query', policyLocations.registryKey], { encoding: 'utf8', windowsHide: true });
  if (result.status !== 0) return { exists: false, values: [] };
  const values = [];
  for (const line of result.stdout.split(/\r?\n/)) {
    const match = /^\s{4}(\S.*?)\s{4}(REG_\w+)\s{4}(.*)$/.exec(line);
    if (match) values.push({ name: match[1], type: match[2], data: match[3] });
  }
  return { exists: true, values };
}

/** Describes the managed settings on this device. Values outside sandbox are only counted. */
export function managedOnDevice() {
  const report = [];
  if (windows) {
    const registry = readRegistryPolicy();
    if (!registry.exists) report.push(`${policyLocations.registryKey}: none`);
    else {
      const sandbox = registry.values.filter((value) => value.name.startsWith('sandbox'));
      const others = registry.values.length - sandbox.length;
      report.push(`${policyLocations.registryKey}: ${sandbox.length} sandbox value(s), ${others} other value(s)`);
      for (const value of sandbox) report.push(`  ${value.name} (${value.type}) = ${value.data}`);
    }
  }
  const file = windows ? policyLocations.windowsFile : policyLocations.linuxFile;
  if (!existsSync(file)) report.push(`${file}: none`);
  else {
    const info = lstatSync(file);
    let detail = '';
    try {
      const policy = JSON.parse(readFileSync(file, 'utf8'));
      const keys = Object.keys(policy);
      detail = `, sandbox ${'sandbox' in policy ? JSON.stringify(policy.sandbox) : 'not set'}, ${keys.filter((key) => key !== 'sandbox').length} other key(s)`;
    } catch (error) {
      detail = `, not readable as JSON: ${error.message}`;
    }
    const mode = windows ? '' : `, mode ${(info.mode & 0o777).toString(8)}, owner uid ${info.uid}${info.isSymbolicLink() ? ', a symbolic link' : ''}`;
    report.push(`${file}: present${mode}${detail}`);
  }
  return report;
}

/**
 * Turns a policy into the native MDM values of Windows: one REG_SZ value per setting, named with a dotted
 * key, with JSON text for booleans, arrays and objects (GitHub Docs, "Deploying MDM-managed settings").
 */
export function toMdmValues(policy) {
  const values = [];
  const walk = (name, value) => {
    if (name.split('.').includes('overridable')) {
      throw new Error('"overridable" belongs to server-managed settings for enterprise teams, not to MDM values');
    }
    const object = value !== null && typeof value === 'object' && !Array.isArray(value);
    if (object && Object.keys(value).length > 0 && name !== 'enabledPlugins') {
      for (const [key, inner] of Object.entries(value)) walk(name ? `${name}.${key}` : key, inner);
    } else {
      values.push({ name, data: typeof value === 'string' ? value : JSON.stringify(value) });
    }
  };
  walk('', policy);
  return values;
}

/** PowerShell that adds the values to the policy key, and PowerShell that removes only those values. */
export function mdmScripts(values) {
  const quote = (text) => `'${text.replaceAll("'", "''")}'`;
  const key = `HKLM:\\${policyLocations.registryKey.slice('HKLM\\'.length)}`;
  const add = [
    `$key = ${quote(key)}`,
    // New-Item -Force on an existing registry key replaces it, values and all, so create it only if needed.
    'if (-not (Test-Path $key)) { New-Item -Path $key | Out-Null }',
    ...values.map((value) => `New-ItemProperty -Path $key -Name ${quote(value.name)} -PropertyType String -Value ${quote(value.data)} -Force | Out-Null`),
  ];
  const remove = [
    `$key = ${quote(key)}`,
    ...values.map((value) => `Remove-ItemProperty -Path $key -Name ${quote(value.name)} -ErrorAction SilentlyContinue`),
  ];
  return { add: add.join('\n'), remove: remove.join('\n') };
}

/**
 * Your own Copilot settings for a run: the sandbox turned on, a grant of the outside folder, or both.
 * The settings live in $COPILOT_HOME/settings.json under the `sandbox` key (`copilot help sandbox`).
 */
export function userSettingsFor({ enabled = false, grantOutside = false } = {}) {
  if (!enabled && !grantOutside) return null;
  const sandbox = {};
  if (enabled) sandbox.enabled = true;
  if (grantOutside) sandbox.userPolicy = { filesystem: { readwritePaths: [outside] } };
  return { sandbox };
}

async function main() {
  const [verb, ...rest] = process.argv.slice(2);
  if (verb === 'run') {
    const { values } = parseArgs({
      args: rest,
      options: {
        sandbox: { type: 'boolean' },
        'no-sandbox': { type: 'boolean' },
        'setting-enabled': { type: 'boolean' },
        'grant-outside': { type: 'boolean' },
        'user-settings': { type: 'string' },
        copilot: { type: 'string' },
      },
    });
    if (values.sandbox && values['no-sandbox']) throw new Error('Use --sandbox or --no-sandbox, not both.');
    if (values['user-settings'] && (values['setting-enabled'] || values['grant-outside'])) {
      throw new Error('Use --user-settings, or --setting-enabled and --grant-outside, not both.');
    }
    const copilot = path.resolve(values.copilot ?? defaultCopilot());
    if (!existsSync(copilot)) throw new Error(`${copilot} does not exist; run npm ci in ${here}, or pass --copilot <path>`);
    const userSettings = values['user-settings']
      ? JSON.parse(readFileSync(values['user-settings'], 'utf8'))
      : userSettingsFor({ enabled: values['setting-enabled'], grantOutside: values['grant-outside'] });
    console.log(`Copilot CLI ${copilotVersion(copilot) ?? '(version unknown)'}, offline, with the scripted model. Working folder: ${work}`);
    console.log(userSettings ? `Your settings.json for this run: ${JSON.stringify(userSettings)}` : 'Your settings.json for this run: none');
    const record = await runProbe({ copilot, sandbox: values.sandbox ? 'on' : values['no-sandbox'] ? 'off' : null, userSettings });
    console.log(describe(record));
    return 0;
  }
  if (verb === 'managed') {
    for (const line of managedOnDevice()) console.log(line);
    return 0;
  }
  if (verb === 'mdm') {
    if (rest.length !== 1) throw new Error('Usage: node lab.mjs mdm <policy.json>');
    const values = toMdmValues(JSON.parse(readFileSync(rest[0], 'utf8')));
    console.log(`Values under ${policyLocations.registryKey}, each of type REG_SZ:`);
    for (const value of values) console.log(`  ${value.name} = ${value.data}`);
    const scripts = mdmScripts(values);
    console.log('\nPowerShell that adds them (run it as an administrator, on a test device):\n');
    console.log(scripts.add);
    console.log('\nPowerShell that removes them again, and nothing else:\n');
    console.log(scripts.remove);
    return 0;
  }
  console.error('Usage: node lab.mjs run [--sandbox | --no-sandbox] [--setting-enabled] [--grant-outside] [--user-settings <file>] [--copilot <path>]\n'
    + '       node lab.mjs managed\n'
    + '       node lab.mjs mdm <policy.json>');
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().then((code) => {
    process.exitCode = code;
  }, (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

export { files, noteText, envText };
