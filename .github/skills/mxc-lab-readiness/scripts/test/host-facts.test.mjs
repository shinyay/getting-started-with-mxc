import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  GENERIC_NAMES,
  OFF_PATH_LABELS,
  collectFacts,
  compareVersions,
  decodeOutput,
  firstVersion,
  machineArch,
  parseBackends,
  parseIptables,
  parseOsRelease,
  parseProbe,
  redact,
  windowsScript,
} from '../host-facts.mjs';
import { BACKENDS_SAMPLE, PROBE_SAMPLE } from './fixtures/hosts.mjs';

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('parseProbe and parseBackends read the outputs that 05 Setup quotes', () => {
  const probe = parseProbe(PROBE_SAMPLE);
  assert.equal(probe.tier, 'base-container');
  assert.deepEqual(probe.warnings, []);
  assert.equal(probe.probes.baseContainerApiPresent, true);
  assert.equal(probe.probes.isolationSessionAvailable, true);
  assert.equal(Object.keys(probe.probes.uiCapabilities).length, 10);
  assert.ok(Object.values(probe.probes.uiCapabilities).every((value) => value === true));
  assert.deepEqual(parseBackends(BACKENDS_SAMPLE), [{ backend: 'bubblewrap', capabilities: ['proxyEnforcement'], warnings: [] }]);
  for (const text of ['', 'Error: not JSON', '{}', '[]', '{"probes": 1}']) assert.equal(parseProbe(text), null, text);
  for (const text of ['', '{}', 'null']) assert.equal(parseBackends(text), null, text);
  assert.deepEqual(parseBackends('[{"backend":"lxc"},{"name":"x"}]'), [{ backend: 'lxc', capabilities: [], warnings: [] }]);
});

test('the small parsers', () => {
  assert.deepEqual(parseIptables('iptables v1.8.10 (nf_tables)'), { version: '1.8.10', backend: 'nf_tables' });
  assert.deepEqual(parseIptables('iptables v1.8.7 (legacy)'), { version: '1.8.7', backend: 'legacy' });
  assert.deepEqual(parseOsRelease('NAME="Ubuntu"\nVERSION_ID="24.04"\nID=ubuntu\nID_LIKE=debian\n'), { id: 'ubuntu', idLike: ['debian'], version: '24.04', name: 'Ubuntu' });
  assert.equal(firstVersion('bubblewrap 0.9.0'), '0.9.0');
  assert.equal(firstVersion('unshare from util-linux 2.39.3'), '2.39.3');
  assert.equal(firstVersion('no version'), null);
  assert.equal(compareVersions('1.3.0+6ed7dd96', '1.3.0'), 0);
  assert.equal(compareVersions('22.24.0', '24'), -1);
  assert.equal(compareVersions('3.1.0.0', '3.0.5'), 1);
  assert.equal(compareVersions('10.0.100', '8'), 1);
  assert.equal(machineArch('x86_64'), 'x64');
  assert.equal(machineArch('AMD64'), 'x64');
  assert.equal(machineArch('aarch64'), 'arm64');
  // wsl.exe writes UTF-16LE, with or without a byte order mark.
  const text = 'WSL version: 3.1.0.0\r\n';
  assert.equal(decodeOutput(Buffer.from(text, 'utf16le')), text);
  assert.equal(decodeOutput(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')])), text);
  assert.equal(decodeOutput(Buffer.from(text, 'utf8')), text);
});

test('redact replaces profile paths and personal names, and keeps generic words', () => {
  // In paths, the fake names are written as `${'alice'}`, so that the repository's check for personal paths
  // (scripts/lib/hygiene.mjs) does not take them for real ones, as scripts/test/checks.test.mjs does.
  const windows = { home: `C:\\Users\\${'alice'}`, user: 'alice', computer: 'PC-01' };
  assert.equal(redact(`at C:\\Users\\${'alice'}\\x and c:\\users\\ALICE\\y`, windows), 'at C:\\Users\\<user>\\x and c:\\users\\<user>\\y');
  assert.equal(redact('"C:\\\\Users\\\\bob\\\\a.json"', windows), '"C:\\\\Users\\\\<user>\\\\a.json"');
  assert.equal(redact(`C:/Users/${'carol'}/repo`, windows), 'C:/Users/<user>/repo');
  assert.equal(redact('C:\\Users\\Public\\x and C:\\Users, done', windows), 'C:\\Users\\Public\\x and C:\\Users, done');
  assert.equal(redact('alice on PC-01 (pc-01.corp), not alicex or PC-012', windows), '<user> on <computer> (<computer>.corp), not alicex or PC-012');
  assert.equal(redact(`alice on PC-01 at C:\\Users\\${'alice'}\\z`, { ...windows, names: false }), 'alice on PC-01 at C:\\Users\\<user>\\z');
  const linux = { home: `/home/${'dave'}`, user: 'dave', computer: 'box1' };
  assert.equal(redact(`/mnt/c/Users/${'Carol'}/repo, /home/${'dave'}/x and /home/${'erin'}`, linux), '/mnt/c/Users/<user>/repo, /home/<user>/x and /home/<user>');
  assert.equal(redact(`/Users/${'erin'}/Library`, { home: `/Users/${'erin'}`, user: 'erin', computer: 'mac' }), '/Users/<user>/Library');
  assert.equal(redact('C:\\Users\\<user>\\x /home/<user>/y', linux), 'C:\\Users\\<user>\\x /home/<user>/y');
  // A CI runner, a cloud image or WSL: the names are not personal, and the text keeps its words.
  assert.equal(redact('a CI runner on ubuntu as root (WSL)', { home: '/home/runner', user: 'runner', computer: 'ubuntu' }), 'a CI runner on ubuntu as root (WSL)');
  assert.equal(redact('Ubuntu 24.04 (WSL), kernel 6.6-WSL2', { home: `/home/${'x'}`, user: 'x', computer: 'wsl' }), 'Ubuntu 24.04 (WSL), kernel 6.6-WSL2');
  for (const name of ['runner', 'ubuntu', 'wsl', 'node', 'root']) assert.ok(GENERIC_NAMES.has(name));
});

function strings(value, where = 'facts', out = []) {
  if (typeof value === 'string') out.push([where, value]);
  else if (Array.isArray(value)) value.forEach((item, i) => strings(item, `${where}[${i}]`, out));
  else if (value && typeof value === 'object') for (const [key, item] of Object.entries(value)) strings(item, `${where}.${key}`, out);
  return out;
}

test('the facts of this host keep no path, user name or computer name', () => {
  const facts = collectFacts();
  const json = JSON.stringify(facts);
  const personal = [os.userInfo().username, os.hostname(), process.env.COMPUTERNAME]
    .filter((name) => name && name.length >= 3 && !GENERIC_NAMES.has(name.toLowerCase()));
  for (const name of personal) assert.doesNotMatch(json, new RegExp(`(?<![\\w.-])${escape(name)}(?![\\w-])`, 'i'), 'a user or computer name is in the facts');
  for (const dir of [os.homedir(), process.cwd(), os.tmpdir()]) assert.ok(!json.toLowerCase().includes(dir.toLowerCase().replaceAll('\\', '\\\\')), 'a folder of this host is in the facts');
  // Strings with a slash are only the labels of the default install folders.
  const labels = new Set(Object.values(OFF_PATH_LABELS).flatMap((l) => [...l.win32, ...l.posix]));
  assert.deepEqual(strings(facts).filter(([, value]) => /[\\/]/.test(value) && !labels.has(value)), []);
});

test('the probe warnings are redacted when they are collected', () => {
  const home = os.homedir();
  const sample = JSON.parse(PROBE_SAMPLE);
  sample.warnings = [`could not read ${path.join(home, 'AppData', 'x.json')}`];
  const backends = [{ backend: 'bubblewrap', capabilities: [], warnings: [`bwrap not found under ${path.posix.join('/home', 'zoe', 'bin')}`] }];
  const run = (file, args) => (args[0] === '--probe' ? { ok: true, status: 0, error: null, stdout: JSON.stringify(sample), stderr: '' }
    : args[0] === '--available-backends' ? { ok: true, status: 0, error: null, stdout: JSON.stringify(backends), stderr: '' }
      : { ok: false, status: 1, error: null, stdout: '', stderr: '' });
  const env = { PATH: '', MXC_EXECUTOR: process.execPath };
  const windows = collectFacts({ probe: true, platform: 'win32', env, run });
  assert.equal(windows.mxc.probe.ok, true);
  assert.match(windows.mxc.probe.warnings[0], /<user>/);
  assert.ok(!windows.mxc.probe.warnings[0].includes(home));
  const linux = collectFacts({ probe: true, platform: 'linux', env, run });
  assert.equal(linux.mxc.probe.backends[0].warnings[0], 'bwrap not found under /home/<user>/bin');
});

test('collecting the facts runs only version queries and the probe, never wsb', () => {
  const allowed = {
    powershell: (args) => args.slice(0, 3).join(' ') === '-NoProfile -NonInteractive -EncodedCommand' && args.length === 4,
    wsl: (args) => args.join(' ') === '--version',
    rustc: (args) => args.join(' ') === '--version',
    pwsh: (args) => args.join(' ') === '--version',
    curl: (args) => args.join(' ') === '--version',
    bwrap: (args) => args.join(' ') === '--version',
    slirp4netns: (args) => args.join(' ') === '--version',
    unshare: (args) => args.join(' ') === '--version',
    iptables: (args) => args.join(' ') === '--version',
    'lxc-create': (args) => args.join(' ') === '--version',
    busybox: (args) => args.join(' ') === '--list',
    'pkg-config': (args) => args.join(' ') === '--exists openssl',
  };
  for (const platform of ['win32', 'linux']) {
    const calls = [];
    const run = (file, args) => {
      calls.push({ file, args });
      return { ok: false, status: 1, error: null, stdout: '', stderr: '' };
    };
    // The executor is this Node.js, so that the probe has a file to call; the recorder runs nothing.
    collectFacts({ probe: true, platform, run, env: { ...process.env, MXC_EXECUTOR: process.execPath } });
    assert.ok(calls.length > 0);
    for (const { file, args } of calls) {
      const name = path.basename(file.replaceAll('\\', '/')).replace(/\.exe$/i, '').toLowerCase();
      assert.doesNotMatch(name, /^wsb/, `${platform} ran ${name}`);
      assert.ok(!args.some((arg) => /^wsb(\.exe)?$/i.test(arg)), `${platform} passed wsb to ${name}`);
      if (file === process.execPath) {
        assert.deepEqual(args, [platform === 'win32' ? '--probe' : '--available-backends']);
        continue;
      }
      assert.ok(allowed[name]?.(args), `${platform} ran ${name} ${args.slice(0, 3).join(' ')}`);
    }
    if (platform === 'win32') {
      const encoded = calls.find((call) => /(^|[\\/])powershell\.exe$/i.test(call.file)).args[3];
      assert.match(Buffer.from(encoded, 'base64').toString('utf16le'), /GetValueNames\(\)/);
    }
  }
});

test('the PowerShell script reads names under Copilot policy key, never values or other keys', () => {
  const script = windowsScript({ executor: 'C:\\mxc\\wxc-exec.exe', arch: 'x64' });
  assert.match(script, /\.GetValueNames\(\)/);
  assert.doesNotMatch(script, /\.GetValue\(|Get-ItemProperty\b/);
  // Get-ItemPropertyValue reads only four named values of the CurrentVersion key.
  assert.deepEqual([...script.matchAll(/Get-ItemPropertyValue -LiteralPath (\$\w+) -Name (\w+)/g)].map((m) => `${m[1]} ${m[2]}`), ['$cv CurrentBuild', '$cv UBR', '$cv DisplayVersion', '$cv EditionID']);
  assert.equal(script.match(/Get-ItemPropertyValue/g).length, 4);
  assert.match(script, /\$cv = 'HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion'/);
  assert.doesNotMatch(script, /HKCU|HKEY_CURRENT_USER/i);
  assert.deepEqual([...script.matchAll(/Policies\\(\w+)/g)].map((m) => m[1]), ['GitHubCopilot']);
  assert.deepEqual([...script.matchAll(/'(HK\w+:[^']*)'/g)].map((m) => m[1]), ['HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion', 'HKLM:\\SOFTWARE\\Policies\\GitHubCopilot']);
  assert.deepEqual([...script.matchAll(/Get-Item -LiteralPath (\S+?)\)/g)].map((m) => m[1]), ['$key', "'C:\\mxc\\wxc-exec.exe'"]);
  // Outside the quoted strings, which hold the feature names, only these commands appear.
  const commands = new Set(script.replace(/"[^"]*"|'[^']*'/g, '').match(/\b[A-Z][a-zA-Z]+-[A-Z][a-zA-Z]+\b/g));
  assert.deepEqual([...commands].sort(), ['ConvertTo-Json', 'ForEach-Object', 'Get-CimInstance', 'Get-Item', 'Get-ItemPropertyValue', 'Get-Process', 'Join-Path', 'Sort-Object', 'Test-Path', 'Where-Object']);
  assert.doesNotMatch(script, /\bwsb\b/i);
  assert.doesNotMatch(script, /\b(?:Set|New|Remove|Clear|Rename|Copy|Move|Stop|Start|Invoke|Enable|Disable)-\w+|\biex\b/i);
});

test('no script names wsb.exe as a program', () => {
  for (const file of ['host-facts.mjs', 'checks.mjs', 'readiness.mjs']) {
    const source = readFileSync(path.join(import.meta.dirname, '..', file), 'utf8');
    assert.doesNotMatch(source, /['"`]wsb(?:\.exe)?['"`]/i, file);
  }
});
