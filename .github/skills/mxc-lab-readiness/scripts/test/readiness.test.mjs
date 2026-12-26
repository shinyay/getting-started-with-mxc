import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseMarkdown } from '../../../../../scripts/lib/markdown.mjs';
import { evaluate, exitCode, formatJson, formatText, labTitle, loadCatalog, main, parseArgs, UsageError } from '../readiness.mjs';
import { HOSTS, LINUX, merge, ROOT, WINDOWS } from './fixtures/hosts.mjs';

const catalog = loadCatalog();
const ON = (os) => catalog.labs.filter((lab) => lab.hosts[os]).map((lab) => lab.id);
const lab = (result, id) => result.labs.find((l) => l.id === id);
const keys = (results) => results.flatMap((r) => r.items).filter((it) => it.state !== 'ok').map((it) => it.key);
const hostKeys = (result, id) => keys(lab(result, id).checks);
const optionalKeys = (result, id) => keys(lab(result, id).optional);
const languageKeys = (result) => keys(Object.values(result.languages).flatMap((l) => l.checks));
const byStatus = (result, status) => result.labs.filter((l) => l.status === status).map((l) => l.id);

/** What each host must give. `setup` and `check` list every lab with that status; the other labs of the OS are ready. */
const EXPECT = {
  'Windows, without the probe': {
    exit: 0, setup: [], check: ['L200-03', 'L300-01', 'L300-02'],
    also: (r) => ['L200-03', 'L300-01', 'L300-02'].forEach((id) => assert.deepEqual(hostKeys(r, id), ['probe.notrun'])),
  },
  'Windows, with the probe': { exit: 0, setup: [], check: [] },
  'Windows 11 Home 23H2': {
    exit: 1, setup: ON('windows'), check: [],
    also: (r) => {
      assert.deepEqual(languageKeys(r), ['node.old', 'dotnet.none', 'rust.none', 'msvc.none']);
      assert.ok(hostKeys(r, 'L100-01').includes('build.release'));
      assert.ok(hostKeys(r, 'L300-03').includes('wsl.none'));
      assert.ok(hostKeys(r, 'L400-07').includes('wsb.home'));
      assert.ok(hostKeys(r, 'L400-08').includes('hv.none'));
      // Part 1 of L400-05 needs a build where Copilot's sandbox runs; part 2 does not.
      assert.deepEqual(hostKeys(r, 'L400-05'), ['node.old']);
      assert.ok(optionalKeys(r, 'L400-05').includes('build.release'));
    },
  },
  'Windows Server 2025': {
    exit: 1, setup: ['L400-07'],
    check: ON('windows').filter((id) => !['L300-03', 'L400-05', 'L400-07', 'L400-08'].includes(id)),
    also: (r) => {
      assert.deepEqual(hostKeys(r, 'L100-01'), ['build.server', 'build.probehint']);
      // The probe answers for ProcessContainer only, so the IsolationSession lab gets no hint to run it.
      assert.deepEqual(hostKeys(r, 'L300-02'), ['build.server', 'probe.notrun']);
      assert.deepEqual(hostKeys(r, 'L300-01'), ['build.server', 'build.probehint', 'probe.notrun']);
      assert.deepEqual(hostKeys(r, 'L400-07'), ['wsb.server']);
      assert.deepEqual(optionalKeys(r, 'L400-05'), ['build.server', 'build.probehint']);
    },
  },
  'Windows with Hyper-V but no Windows Hypervisor Platform': {
    exit: 0, setup: [], check: ['L200-03', 'L300-01', 'L300-02'],
    also: (r) => assert.deepEqual(hostKeys(r, 'L400-08'), ['hv.hyperv']),
  },
  'Windows with Copilot policies that set sandbox': {
    exit: 0, setup: [], check: ['L200-03', 'L300-01', 'L300-02'],
    also: (r) => {
      assert.deepEqual(hostKeys(r, 'L100-02'), ['policy.sandbox']);
      assert.deepEqual(hostKeys(r, 'L400-05'), ['policy.sandbox', 'policy.device']);
    },
  },
  'Windows with a running sandbox': {
    exit: 1, setup: ['L400-07'], check: ['L200-03', 'L300-01', 'L300-02'],
    also: (r) => assert.deepEqual(hostKeys(r, 'L400-07'), ['wsb.busy']),
  },
  Linux: {
    exit: 0, setup: [], check: [],
    also: (r) => assert.deepEqual(optionalKeys(r, 'L300-04'), ['lxc.none', 'lxc.udhcpc']),
  },
  'Linux, with the probe': { exit: 0, setup: [], check: [] },
  'WSL with Node.js 22 and Rust off PATH': {
    exit: 1, setup: ON('linux').filter((id) => id !== 'L100-02'), check: [],
    also: (r) => {
      assert.deepEqual(languageKeys(r), ['node.old', 'dotnet.none', 'rust.offpath', 'openssl.pkgconfig']);
      assert.deepEqual(hostKeys(r, 'L400-05'), ['node.old']);
      // L400-06 asks for rustup, which is in the same folder as Rust, so only the PATH is missing.
      assert.deepEqual(hostKeys(r, 'L400-06'), ['openssl.pkgconfig', 'rust.offpath', 'node.old', 'dotnet.none']);
    },
  },
  "A GitHub runner with AppArmor's restriction": {
    exit: 1, setup: ON('linux').filter((id) => id !== 'L400-05'), check: [],
    also: (r) => {
      assert.deepEqual(hostKeys(r, 'L100-02'), ['userns.apparmor']);
      assert.deepEqual(optionalKeys(r, 'L400-05'), ['userns.apparmor']);
    },
  },
  'Linux with iptables-legacy and a module-only nf_conntrack': {
    exit: 1, setup: ['L100-02', 'L200-02', 'L300-04', 'L300-05', 'L400-03'], check: [],
    also: (r) => assert.deepEqual(hostKeys(r, 'L200-02'), ['net.legacy', 'net.conntrack.module']),
  },
  'Linux where Bubblewrap cannot enforce a proxy': {
    exit: 1, setup: ['L100-02', 'L200-02', 'L300-04', 'L300-05', 'L400-03'], check: [],
    also: (r) => assert.deepEqual(hostKeys(r, 'L400-03'), ['net.probe.no']),
  },
  'Alpine Linux': {
    exit: 1, setup: ['L100-02'], check: [],
    also: (r) => {
      assert.deepEqual(hostKeys(r, 'L100-02'), ['musl.yes']);
      assert.deepEqual(hostKeys(r, 'L400-06'), ['distro.other']);
    },
  },
  macOS: { exit: 0, setup: [], check: [] },
};

test('every host scenario gives the statuses that the lab READMEs lead to', () => {
  assert.deepEqual(Object.keys(EXPECT).sort(), Object.keys(HOSTS).sort());
  for (const [name, facts] of Object.entries(HOSTS)) {
    const result = evaluate(catalog, facts);
    const expect = EXPECT[name];
    const onHost = ON(facts.os);
    assert.equal(exitCode(result), expect.exit, name);
    assert.deepEqual(byStatus(result, 'setup'), expect.setup, `${name}: setup`);
    assert.deepEqual(byStatus(result, 'check'), expect.check, `${name}: check`);
    assert.deepEqual(byStatus(result, 'ready'), onHost.filter((id) => !expect.setup.includes(id) && !expect.check.includes(id)), `${name}: ready`);
    assert.deepEqual(byStatus(result, 'other-host'), catalog.labs.map((l) => l.id).filter((id) => !onHost.includes(id)), `${name}: other-host`);
    expect.also?.(result);
  }
  // The WSL host has rustup next to Rust, so the report does not also say that rustup is missing.
  assert.ok(!languageKeys(evaluate(catalog, HOSTS['WSL with Node.js 22 and Rust off PATH'])).includes('rust.norustup'));
});

test('optional checks, and languages that only one step uses, never change a status', () => {
  const plain = structuredClone(catalog);
  for (const l of plain.labs) {
    delete l.optional;
    if (l.sdkFor) delete l.sdk;
  }
  assert.ok(catalog.labs.some((l) => l.optional?.length) && catalog.labs.some((l) => l.sdkFor));
  for (const [name, facts] of Object.entries(HOSTS)) {
    const statuses = (c) => evaluate(c, facts).labs.map((l) => `${l.id} ${l.status}`);
    assert.deepEqual(statuses(catalog), statuses(plain), name);
  }
});

test('a lab needs setup only when no language can run it, and is ready only when one can', () => {
  const dotnetOnly = merge(WINDOWS, { tools: { node: null, rust: { found: false, version: null, rustup: false, offPath: null } }, mxc: { probe: HOSTS['Windows, with the probe'].mxc.probe } });
  const result = evaluate(catalog, dotnetOnly);
  assert.equal(lab(result, 'L100-03').status, 'ready');
  assert.deepEqual(Object.entries(lab(result, 'L100-03').languages).map(([k, v]) => `${k} ${v.state}`), ['typescript setup', 'csharp ready', 'rust setup']);
  assert.equal(evaluate(catalog, dotnetOnly, { sdks: ['typescript', 'rust'] }).labs.find((l) => l.id === 'L100-03').status, 'setup');
});

const BAD_TEXT = /undefined|\bnull\b|NaN|\[object Object\]/;
const slugCache = new Map();
function assertLink(link, where) {
  const [file, anchor] = link.split('#');
  assert.ok(existsSync(path.join(ROOT, file)), `${where}: ${link}`);
  if (!slugCache.has(file)) slugCache.set(file, new Set(parseMarkdown(readFileSync(path.join(ROOT, file), 'utf8')).headings.map((h) => h.slug)));
  assert.ok(slugCache.get(file).has(anchor), `${where}: ${link}`);
}

test('the text report reads well in both languages and links only to headings that exist', () => {
  const LINK = /(?:docs|workshops)\/[^\s、,)`]+\.md#[^\s、,)`]+/g;
  for (const [name, facts] of Object.entries(HOSTS)) {
    for (const lang of ['en', 'ja']) {
      for (const all of [false, true]) {
        const result = evaluate(catalog, facts);
        const text = formatText(facts, result, { lang, catalog, all });
        const where = `${name} ${lang}${all ? ' all' : ''}`;
        assert.doesNotMatch(text, BAD_TEXT, where);
        for (const link of text.match(LINK) ?? []) assertLink(link, where);
        if (lang === 'ja') assert.doesNotMatch(text, /\.md#[^\s、]+, (?:docs|workshops|https)/, `${where}: links joined with a comma`);
        else assert.doesNotMatch(text, /\.md#[^\s,]+、/, where);
      }
    }
  }
  const ja = formatText(HOSTS['Windows 11 Home 23H2'], evaluate(catalog, HOSTS['Windows 11 Home 23H2']), { lang: 'ja', catalog });
  assert.match(ja, /\.md#[^\s、]+、(?:docs|workshops|https)/);
});

test('the text report shows details only for labs that are not ready or that warn', () => {
  const facts = HOSTS['Windows with Hyper-V but no Windows Hypervisor Platform'];
  const result = evaluate(catalog, facts);
  const text = formatText(facts, result, { lang: 'en', catalog });
  const details = text.slice(text.indexOf('\nDetails'));
  const titled = catalog.labs.filter((l) => details.includes(`${labTitle(l, 'en')}: `)).map((l) => l.id);
  assert.deepEqual(titled, ['L200-03', 'L300-01', 'L300-02', 'L400-08']);
  assert.match(details, /\[Warning\] [^\n]+Windows Hypervisor Platform is not/);
});

test('the final pass removes profile paths that reach the report, and keeps generic words', () => {
  // `${'alice'}`: a fake name that the repository's check for personal paths does not take for a real one.
  const warning = `cannot read C:\\Users\\${'alice'}\\AppData\\x and /home/${'alice'}/.cache; the runner and wsl are fine`;
  const facts = merge(LINUX, { mxc: { probe: { ...HOSTS['Linux where Bubblewrap cannot enforce a proxy'].mxc.probe, backends: [{ backend: 'bubblewrap', capabilities: [], warnings: [warning] }] } } });
  const result = evaluate(catalog, facts);
  for (const out of [formatText(facts, result, { lang: 'en', catalog }), formatJson(facts, result, { lang: 'en', catalog })]) {
    assert.doesNotMatch(out, /alice/);
    assert.match(out, /C:\\{1,2}Users\\{1,2}<user>\\{1,2}AppData/);
    assert.match(out, /\/home\/<user>\/\.cache/);
    assert.match(out, /the runner and wsl are fine/);
  }
});

test('the JSON report parses and keeps other-host labs short', () => {
  for (const [name, facts] of Object.entries(HOSTS)) {
    const result = evaluate(catalog, facts);
    const json = JSON.parse(formatJson(facts, result, { lang: 'ja', catalog }));
    assert.equal(json.lang, 'ja', name);
    assert.equal(json.labs.length, catalog.labs.length, name);
    for (const l of json.labs) {
      if (l.status === 'other-host') assert.deepEqual(Object.keys(l), ['id', 'status', 'hosts'], name);
      else {
        assertLink(l.prerequisites, name);
        for (const it of [...l.checks, ...l.optional].flatMap((c) => c.items)) {
          assert.ok(it.text && !BAD_TEXT.test(it.text), `${name} ${l.id} ${it.key}`);
          for (const link of it.docs.filter((d) => !d.startsWith('https://'))) assertLink(link, `${name} ${l.id}`);
        }
      }
    }
  }
});

function run(argv, facts = HOSTS['Windows, with the probe']) {
  const out = { stdout: '', stderr: '', collected: [] };
  out.code = main(argv, {
    collect: (opts) => { out.collected.push(opts); return facts; },
    write: (s) => { out.stdout += s; },
    writeError: (s) => { out.stderr += s; },
  });
  return out;
}

test('main returns 0, 1 or 2 and passes --probe to the collector', () => {
  assert.equal(run([]).code, 0);
  assert.equal(run(['--lang', 'ja']).stdout.split('\n')[0], 'MXC のラボの準備状況（MXC v1.3.0）');
  assert.equal(run([], HOSTS['Windows 11 Home 23H2']).code, 1);
  assert.equal(run([], HOSTS.macOS).code, 0);
  assert.deepEqual(run(['--probe']).collected, [{ probe: true }]);
  assert.deepEqual(run([]).collected, [{ probe: false }]);

  const busy = HOSTS['Windows with a running sandbox'];
  assert.equal(run(['--lab', 'l400-07'], busy).code, 1);
  assert.equal(run(['--lab', 'L100-01'], busy).code, 0);
  const one = run(['--lab=L400-07-windows-sandbox'], busy).stdout;
  assert.equal((one.match(/^\| L\d{3}-\d{2}/gm) ?? []).length, 1);
  assert.match(one, /\[Missing\] [^\n]+A Windows Sandbox is running/);
  // With --lab, a ready lab shows its details too.
  assert.match(run(['--lab', 'L100-01']).stdout, /\[OK\]/);

  const json = JSON.parse(run(['--json', '--sdk', 'ts,c#', '--lab', 'L100-03,L100-03']).stdout);
  assert.deepEqual(Object.keys(json.languages), ['typescript', 'csharp']);
  assert.deepEqual(json.labs.map((l) => l.id), ['L100-03']);
  assert.deepEqual(Object.keys(json.labs[0].languages), ['typescript', 'csharp']);
});

test('a wrong argument prints the help to stderr, returns 2 and collects nothing', () => {
  for (const argv of [['--lang', 'fr'], ['--lab', 'L999-99'], ['--sdk', 'go'], ['--sdk', ''], ['--bogus'], ['--probe=yes'], ['--json=1'], ['--lab']]) {
    const out = run(argv);
    assert.equal(out.code, 2, argv.join(' '));
    assert.equal(out.stdout, '', argv.join(' '));
    assert.deepEqual(out.collected, [], argv.join(' '));
    assert.match(out.stderr, /^.+\n\nUsage: node readiness\.mjs/, argv.join(' '));
  }
  const help = run(['--help']);
  assert.equal(help.code, 0);
  assert.match(help.stdout, /^Usage: node readiness\.mjs/);
  assert.deepEqual(help.collected, []);
  assert.throws(() => parseArgs(['--lab', 'nope'], catalog), (error) => error instanceof UsageError && /The labs are L100-01, /.test(error.message));
});

test('a lab title comes from the first line of its README', () => {
  assert.equal(labTitle(catalog.labs[0], 'en'), readFileSync(path.join(ROOT, 'workshops', catalog.labs[0].folder, 'README.md'), 'utf8').split('\n')[0].slice(2).trim());
  assert.equal(labTitle({ id: 'L999-99', folder: 'no-such-folder' }, 'ja'), 'L999-99');
});
