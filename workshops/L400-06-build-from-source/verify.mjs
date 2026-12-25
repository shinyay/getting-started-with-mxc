// Verifies lab L400-06 against your clone of microsoft/mxc v1.3.0.
//
// On Linux, after `bash build.sh --debug`, it checks the clone and its toolchain, that your lxc-exec
// behaves like the released one, that each line of `lxc-exec --debug` and each bwrap argument maps to
// the code that wrote it, and that the three host programs load the released SDK. Then it applies the
// lab's two patches and checks the red and the green test, the rebuild, the new bwrap argument, the
// three ways to use your build in a program, the strict test mode and the lint checks. At the end, even
// when a step failed or you pressed Ctrl+C, it takes the patches out and rebuilds, so the clone is as
// it was. On Windows, it runs `wxc-exec --debug` and maps each line that it prints to the code, and
// compares the --probe of your wxc-exec with the released one.
//
// Usage: node verify.mjs --mxc <clone> [--lang node,dotnet,rust] [--no-change] [--exec <wxc-exec>]
//                        [--release <wxc-exec>] [--save <folder> | --replay <folder>]
//   --mxc        your clone of microsoft/mxc at v1.3.0.
//   --lang       the host programs to run on Linux (all three by default). A language whose tools are
//                missing is skipped, with the reason.
//   --no-change  on Linux, run only the checks that do not change the clone.
//   --exec       on Windows, your build of wxc-exec.exe (the default is where `build.bat --debug`
//                leaves it: <clone>\src\target\<target>\debug\wxc-exec.exe).
//   --release    on Windows, the released wxc-exec.exe to compare with (the default is the one in
//                node\node_modules after npm ci, then MXC_EXECUTOR, then PATH).
//   --save       also write what every step printed, and the host it ran on, to <folder>/record.json.
//   --replay     check the record that --save wrote instead of running the steps.

import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Checks, expect, findExecutor, findOnPath, hostDescription, run } from '../_shared/verify.mjs';
import { loadSource, trace } from './lab.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const { values: options } = parseArgs({
  options: {
    mxc: { type: 'string' },
    lang: { type: 'string', default: 'node,dotnet,rust' },
    'no-change': { type: 'boolean', default: false },
    exec: { type: 'string' },
    release: { type: 'string' },
    save: { type: 'string' },
    replay: { type: 'string' },
  },
});
const usage = 'Usage: node verify.mjs --mxc <clone> [--lang node,dotnet,rust] [--no-change] [--exec <wxc-exec>] [--release <wxc-exec>] [--save <folder> | --replay <folder>]';
if (options.save && options.replay) {
  console.error('Use --save or --replay, not both.');
  process.exit(1);
}
if (!options.replay && !options.mxc) {
  console.error(usage);
  process.exit(1);
}

// microsoft/mxc v1.3.0. The line numbers below are those of this commit.
const V130 = '6ed7dd96129b1acce9abcf612a353e5ef93cf20c';
const LXC_MAIN = 'src/tools/lxc/src/main.rs';
const WXC_MAIN = 'src/tools/wxc/src/main.rs';
const BWRAP = 'src/mxc-sdk/src/backends/bubblewrap/common';
const BASE_RUNNER = 'src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs';
const PATCHED_FILE = `${BWRAP}/bwrap_command.rs`;
const PATCHES = ['01-test.patch', '02-marker.patch'];
const NEW_TEST = 'the_default_block_marks_a_build_from_source';
// The packages that build.sh builds and lints on Linux (build.sh L73 and L96).
const LINUX_PACKAGES = ['-p', 'mxc-sdk', '-p', 'lxc', '-p', 'unix_test_proxy', '-p', 'mxc_ffi'];
const STRICT_TESTS = 'wxc_e2e_tests_e2e_bubblewrap_characterization';
const HIDDEN = '.l400-06-hidden';

// What `lxc-exec --debug` prints, and the code that writes it.
const LINUX_DEBUG_LINES = [
  [/^Script code length: \d+$/, `${LXC_MAIN}:151`],
  [/^Working directory:/, `${LXC_MAIN}:152`],
  [/^Script timeout: \d+$/, `${LXC_MAIN}:153`],
  [/^Container name:/, `${LXC_MAIN}:154`],
  [/^Bubblewrap: spawning bwrap with \d+ args$/, `${BWRAP}/bwrap_runner.rs:745`],
  [/^Runner completed in \d+ms$/, `${LXC_MAIN}:120`],
  [/^Exit code: 0 \(0x00000000\)$/, `${LXC_MAIN}:163`],
];
// bwrap options, and the line of the builder that adds each one (build_args_classified_with_mode).
const BWRAP_OPTIONS = [
  ['--unshare-user', 838], ['--cap-drop', 842], ['--unshare-pid', 844], ['--die-with-parent', 854],
  ['--unshare-net', 858], ['--clearenv', 973], ['--setenv', 982], ['--seccomp', 1000],
].map(([option, line]) => [option, `${PATCHED_FILE}:${line}`]);
// What `wxc-exec --debug` prints for requests/hello-windows.json, and the code that writes it.
const WINDOWS_DEBUG_LINES = [
  [/^SECTION: Request simplified$/, `${WXC_MAIN}:1470`],
  [/^Script code length: \d+$/, `${WXC_MAIN}:300`],
  [/^Working directory:/, `${WXC_MAIN}:301`],
  [/^Script timeout: \d+$/, `${WXC_MAIN}:302`],
  [/^Container name:/, `${WXC_MAIN}:305`],
  [/^▶ SECTION: Backend runner 'BaseContainer'$/, `${BASE_RUNNER}:681`],
  [/^▶ SECTION: Build sandbox spec$/, `${BASE_RUNNER}:702`],
  [/^process security environment spec built /, `${BASE_RUNNER}:712`],
  [/^▶ SECTION: Load API$/, `${BASE_RUNNER}:734`],
  [/^▶ SECTION: Launch process$/, `${BASE_RUNNER}:736`],
  [/^working directory: /, `${BASE_RUNNER}:746`],
  [/^STDIO mode: /, `${BASE_RUNNER}:773`],
  [/^launching: /, `${BASE_RUNNER}:947`],
  [/^identity: /, `${BASE_RUNNER}:948`],
  [/^process security environment created /, `${BASE_RUNNER}:989`],
  [/^process created \(PID: \d+\)$/, `${BASE_RUNNER}:1137`],
  [/^Runner completed in \d+ms$/, `${WXC_MAIN}:1532`],
  [/^Exit code: 0 \(0x00000000\)$/, `${WXC_MAIN}:316`],
];
// Debug builds add this line: they are not routed for Microsoft telemetry, so they do not collect the
// Required diagnostics of the request's contract (src/mxc-sdk/build/build_mxc_telemetry.rs L33-L37,
// src/mxc-sdk/src/core/mxc_telemetry/provider_codegen.rs L139 and L167). The released wxc-exec does not print it.
const WINDOWS_DEBUG_BUILD_LINE = [/^telemetry: Required diagnostics are not collected by this build$/, 'src/mxc-sdk/src/core/mxc_common/telemetry/mod.rs:266'];

const tail = (text, count = 4) => (text ?? '').trim().split(/\r?\n/).slice(-count).join(' | ');
const lines = (text) => (text ?? '').split(/\r?\n/).map((line) => line.replace(/\s+$/, '')).filter((line) => line !== '');
const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;
const request = (name) => path.join(here, 'requests', name);
const commandLine = (name) => JSON.parse(readFileSync(request(name), 'utf8')).process.commandLine;
const arch = { x64: 'x64', arm64: 'arm64' }[os.arch()] ?? os.arch();

// An environment without MXC_FFI_DIR, so that the programs load the released SDK unless a step sets it.
const baseEnv = { ...process.env };
delete baseEnv.MXC_FFI_DIR;

// Set when a program ends by a signal, such as Ctrl+C, which the terminal also sends to the program
// that verify runs. The change steps stop then, and the clean-up still runs.
let signalled = false;

/** Runs a program and records what it printed, its exit code and how long it took. */
function timed(file, args, { cwd, env = baseEnv, timeoutMs = 120_000 } = {}) {
  const start = process.hrtime.bigint();
  const result = run(file, args, { cwd, env, timeoutMs });
  // spawnSync reports a timeout as an error, and a program killed by a signal with no code.
  if (result.code === null && !result.error) signalled = true;
  return {
    code: result.code,
    stdout: result.stdout,
    stderr: result.stderr,
    error: result.error?.message,
    ms: Number((process.hrtime.bigint() - start) / 1_000_000n),
  };
}

function fileFacts(file) {
  if (!existsSync(file)) return null;
  const stat = statSync(file);
  return { size: stat.size, modified: stat.mtime.toISOString() };
}

function hostFacts() {
  const system = { win32: 'windows', linux: 'linux', darwin: 'macos' }[process.platform] ?? process.platform;
  return { os: system, arch: os.arch(), description: hostDescription() };
}

/** Throws unless the run exited with code 0. */
function expectOk(result, what) {
  expect(result, `${what} did not run`);
  expect(!result.error, `${what} could not run: ${result.error}`);
  expect(result.code === 0, `${what} exited with ${result.code}: ${tail(result.stderr || result.stdout)}`);
}

// --- The host programs (Linux) ---------------------------------------------------------------------

const languages = {
  node: {
    label: 'TypeScript',
    prepare(cwd) {
      const major = Number(process.versions.node.split('.')[0]);
      if (major < 24) return `Node.js 24 or later is needed, and this is ${process.versions.node}`;
      if (!existsSync(path.join(cwd, 'node_modules', '@microsoft', 'mxc-sdk'))) {
        const npm = findOnPath('npm');
        if (!npm) return 'npm was not found on PATH';
        const installed = timed(npm, ['ci', '--no-audit', '--no-fund'], { cwd, timeoutMs: 900_000 });
        expectOk(installed, 'npm ci');
      }
      return { file: process.execPath, args: ['which-build.ts'] };
    },
  },
  dotnet: {
    label: 'C#',
    prepare(cwd) {
      const dotnet = findOnPath('dotnet');
      if (!dotnet) return 'dotnet was not found on PATH';
      // Without -t:Build, -getProperty only evaluates the project and builds nothing.
      const built = timed(dotnet, ['build', '-nologo', '-v', 'q', '-t:Build', '-getProperty:TargetPath'], { cwd, timeoutMs: 900_000 });
      expectOk(built, 'dotnet build');
      const program = built.stdout.trim().split(/\r?\n/).at(-1)?.trim() ?? '';
      expect(program.endsWith('.dll') && existsSync(program), `dotnet build did not report the program: ${tail(built.stdout) || '(nothing)'}`);
      return { file: dotnet, args: [program] };
    },
  },
  rust: {
    label: 'Rust',
    prepare(cwd) {
      const cargo = findOnPath('cargo');
      if (!cargo) return 'cargo was not found on PATH';
      const built = timed(cargo, ['build', '--locked', '--quiet'], { cwd, timeoutMs: 3_600_000 });
      expectOk(built, 'cargo build');
      return { file: path.join(cwd, 'target', 'debug', 'l400-06-which-build'), args: [] };
    },
  },
};

const selected = options.lang.split(',').map((name) => name.trim()).filter(Boolean);
for (const name of selected) {
  if (!(name in languages)) {
    console.error(`Unknown language "${name}". Use node, dotnet or rust.`);
    process.exit(1);
  }
}

// --- Observing (Linux) -----------------------------------------------------------------------------

function observeLinux(mxc) {
  const src = path.join(mxc, 'src');
  const debugDir = path.join(src, 'target', 'debug');
  const selfExec = path.join(debugDir, 'lxc-exec');
  const selfLibrary = path.join(debugDir, 'libmxc_ffi.so');
  const git = (...args) => timed('git', ['-C', mxc, ...args]);
  const rustc = findOnPath('rustc');
  const cargo = findOnPath('cargo');
  const record = {
    platform: 'linux',
    host: hostFacts(),
    paths: { lab: realpathSync(here), clone: realpathSync(mxc), given: mxc },
    clone: {
      head: git('rev-parse', 'HEAD'),
      status: git('status', '--porcelain'),
      buildMode: git('ls-files', '-s', 'build.sh'),
      toolchain: existsSync(path.join(src, 'rust-toolchain.toml')) ? readFileSync(path.join(src, 'rust-toolchain.toml'), 'utf8') : null,
      rustc: rustc ? timed(rustc, ['--version'], { cwd: src, timeoutMs: 900_000 }) : null,
      built: { lxcExec: fileFacts(selfExec), library: fileFacts(selfLibrary) },
      library: existsSync(selfLibrary) ? realpathSync(selfLibrary) : null,
    },
    hosts: {},
    executors: {},
    change: null,
  };

  // The host programs, built and run with the released SDK. The TypeScript one also brings the
  // released lxc-exec, in the npm package.
  const programs = {};
  for (const name of selected) {
    const cwd = path.join(here, name);
    const entry = { label: languages[name].label };
    try {
      const program = languages[name].prepare(cwd);
      if (typeof program === 'string') {
        entry.skipped = program;
      } else {
        programs[name] = { ...program, cwd };
        entry.run = timed(program.file, program.args, { cwd });
        if (name === 'node') {
          const library = path.join(cwd, 'node_modules', '@microsoft', 'mxc-sdk', 'bin', arch, 'libmxc_ffi.so');
          entry.packageLibrary = existsSync(library) ? realpathSync(library) : library;
        }
        if (name === 'dotnet') {
          const output = path.dirname(program.args[0]);
          entry.outputDir = realpathSync(output);
          const library = path.join(output, 'runtimes', `linux-${arch}`, 'native', 'libmxc_ffi.so');
          entry.packageLibrary = existsSync(library) ? realpathSync(library) : library;
        }
      }
    } catch (error) {
      entry.error = error.message;
    }
    record.hosts[name] = entry;
  }

  const packaged = path.join(here, 'node', 'node_modules', '@microsoft', 'mxc-sdk', 'bin', arch, 'lxc-exec');
  let releaseExec = existsSync(packaged) ? packaged : findExecutor('lxc-exec');
  if (releaseExec && existsSync(selfExec) && realpathSync(releaseExec) === realpathSync(selfExec)) releaseExec = null;
  const compare = (exe) => ({
    backends: timed(exe, ['--available-backends']),
    dryRun: timed(exe, ['--dry-run', request('env-linux.json')]),
    run: timed(exe, [request('env-linux.json')]),
  });
  if (existsSync(selfExec)) record.executors.self = compare(selfExec);
  if (releaseExec) record.executors.release = { from: releaseExec === packaged ? 'the npm package' : 'MXC_EXECUTOR or PATH', ...compare(releaseExec) };

  if (existsSync(selfExec)) {
    const debug = timed(selfExec, ['--debug', request('argv-linux.json')]);
    record.debug = { run: debug, trace: trace(debug.stdout, loadSource(mxc, 'lxc')) };
  }

  if (options['no-change']) return record;
  const ready = record.clone.head.stdout.trim() === V130 && record.clone.status.code === 0 && record.clone.status.stdout.trim() === ''
    && existsSync(selfExec) && existsSync(selfLibrary) && cargo;
  if (!ready) {
    record.change = { notRun: 'the change steps need a clean clone at v1.3.0, a debug build and cargo, so verify did not apply the patches' };
    return record;
  }
  record.change = observeChange({ mxc, src, debugDir, selfExec, selfLibrary, cargo, programs });
  return record;
}

function observeChange({ mxc, src, debugDir, selfExec, selfLibrary, cargo, programs }) {
  const change = { applied: [] };
  // While verify runs, a listener keeps Ctrl+C from ending verify itself (the handler never runs during
  // these synchronous steps); the program that it stops reports the signal instead.
  const ignore = () => {};
  process.on('SIGINT', ignore);
  process.on('SIGTERM', ignore);
  signalled = false;
  const step = () => {
    if (signalled) throw new Error('a step was stopped by a signal, such as Ctrl+C');
  };
  const git = (...args) => timed('git', ['-C', mxc, ...args]);
  const inSrc = (args, env = baseEnv) => timed(cargo, args, { cwd: src, env, timeoutMs: 3_600_000 });
  const envTest = ['test', '-q', '-p', 'mxc-sdk', '--lib', '--', 'bwrap_command::tests::env'];
  const lockFile = path.join(here, 'rust', 'Cargo.lock');
  const lockBefore = readFileSync(lockFile);
  // The strict tests take lxc-exec from beside the test program, or the newest one in target/
  // (find_binary, src/mxc-sdk/tests/support/wxc_e2e_tests.rs L87-L119). The strict step hides each one.
  const triple = { x64: 'x86_64-unknown-linux-gnu', arm64: 'aarch64-unknown-linux-gnu' }[arch];
  const candidates = [path.join(debugDir, 'deps', 'lxc-exec')];
  for (const profile of ['debug', 'release']) {
    if (triple) candidates.push(path.join(src, 'target', triple, profile, 'lxc-exec'));
    candidates.push(path.join(src, 'target', profile, 'lxc-exec'));
  }
  const hidden = [];
  let copy = null;

  try {
    // Red, then green.
    for (const [index, patch] of PATCHES.entries()) {
      step();
      const applied = git('apply', path.join(here, 'patches', patch));
      change[index === 0 ? 'apply01' : 'apply02'] = applied;
      if (applied.code !== 0) throw new Error(`git apply ${patch} failed: ${tail(applied.stderr)}`);
      change.applied.push(patch);
      step();
      change[index === 0 ? 'red' : 'green'] = inSrc(envTest);
    }

    // The tests do not rebuild lxc-exec: it runs the old engine until you build it.
    step();
    change.stale = timed(selfExec, [request('env-linux.json')]);
    change.rebuild = inSrc(['build', '-q', '-p', 'lxc', '-p', 'mxc_ffi']);
    change.rebuilt = timed(selfExec, [request('env-linux.json')]);
    change.debug = timed(selfExec, ['--debug', request('argv-linux.json')]);

    // Your build in your own program.
    if (programs.node) {
      step();
      const { file, args, cwd } = programs.node;
      change.node = {
        absolute: timed(file, args, { cwd, env: { ...baseEnv, MXC_FFI_DIR: debugDir } }),
        relative: timed(file, args, { cwd, env: { ...baseEnv, MXC_FFI_DIR: path.relative(cwd, debugDir) } }),
        relativeValue: path.relative(cwd, debugDir),
      };
    }
    if (programs.dotnet) {
      step();
      const { file, args, cwd } = programs.dotnet;
      const withEnv = timed(file, args, { cwd, env: { ...baseEnv, MXC_FFI_DIR: debugDir } });
      copy = path.join(path.dirname(args[0]), 'libmxc_ffi.so');
      copyFileSync(selfLibrary, copy);
      const withCopy = timed(file, args, { cwd });
      rmSync(copy);
      copy = null;
      change.dotnet = { withEnv, withCopy, removed: timed(file, args, { cwd }) };
    }
    if (programs.rust) {
      step();
      const { file, cwd } = programs.rust;
      const patchSource = `patch.crates-io.mxc-sdk.path=${JSON.stringify(path.join(src, 'mxc-sdk'))}`;
      const patched = timed(cargo, ['build', '--config', patchSource], { cwd, timeoutMs: 3_600_000 });
      const lockPatched = readFileSync(lockFile, 'utf8');
      const ranPatched = timed(file, [], { cwd });
      const plain = timed(cargo, ['build', '-q'], { cwd, timeoutMs: 3_600_000 });
      change.rust = {
        patched,
        lockBefore: lockBefore.toString('utf8'),
        lockPatched,
        ranPatched,
        plain,
        lockRestored: readFileSync(lockFile).equals(lockBefore),
        ranPlain: timed(file, [], { cwd }),
      };
    }

    // The strict mode of the characterization tests, with lxc-exec and then without it. cargo test keeps
    // what a passing test prints to itself, so only --nocapture shows which lxc-exec the tests used, or
    // that they skipped.
    step();
    const strictEnv = { ...baseEnv, MXC_BWRAP_TESTS_REQUIRE_EXECUTION: '1' };
    const strict = ['test', '-q', '-p', 'mxc-sdk', '--test', STRICT_TESTS];
    const shown = [...strict, '--', '--nocapture'];
    change.strict = { found: inSrc(shown, strictEnv) };
    step();
    for (const candidate of candidates) {
      if (!existsSync(candidate)) continue;
      renameSync(candidate, candidate + HIDDEN);
      hidden.push(candidate);
    }
    change.strict.hidden = hidden.map((file) => path.relative(src, file));
    change.strict.missing = inSrc(strict, strictEnv);
    change.strict.missingShown = inSrc(shown, strictEnv);
    for (const file of hidden.splice(0)) renameSync(file + HIDDEN, file);

    // The checks that build.sh runs, on your change.
    step();
    change.fmt = inSrc(['fmt', '--all', '--', '--check']);
    change.clippy = inSrc(['clippy', ...LINUX_PACKAGES, '--all-targets', '--', '-D', 'warnings']);
  } catch (error) {
    change.error = error.message;
  } finally {
    const cleanup = {};
    for (const file of hidden.splice(0)) {
      if (existsSync(file + HIDDEN)) renameSync(file + HIDDEN, file);
    }
    if (copy && existsSync(copy)) rmSync(copy);
    if (!readFileSync(lockFile).equals(lockBefore)) {
      writeFileSync(lockFile, lockBefore);
      cleanup.lockWritten = true;
    }
    cleanup.reverse = [...change.applied].reverse().map((patch) => ({ patch, ...git('apply', '-R', path.join(here, 'patches', patch)) }));
    const left = git('status', '--porcelain');
    if (left.stdout.trim() !== '') {
      cleanup.checkout = git('checkout', '--', PATCHED_FILE);
    }
    cleanup.rebuild = inSrc(['build', '-q', '-p', 'lxc', '-p', 'mxc_ffi']);
    cleanup.after = timed(selfExec, [request('env-linux.json')]);
    cleanup.status = git('status', '--porcelain');
    cleanup.lockRestored = readFileSync(lockFile).equals(lockBefore);
    cleanup.hiddenLeft = candidates.filter((file) => existsSync(file + HIDDEN)).map((file) => path.relative(src, file));
    change.cleanup = cleanup;
    process.off('SIGINT', ignore);
    process.off('SIGTERM', ignore);
  }
  return change;
}

// --- Observing (Windows) ---------------------------------------------------------------------------

function observeWindows(mxc) {
  const git = (...args) => timed('git', ['-C', mxc, ...args]);
  const target = { x64: 'x86_64-pc-windows-msvc', arm64: 'aarch64-pc-windows-msvc' }[arch] ?? arch;
  const built = path.join(mxc, 'src', 'target', target, 'debug', 'wxc-exec.exe');
  const exe = options.exec ? path.resolve(options.exec) : built;
  const packaged = path.join(here, 'node', 'node_modules', '@microsoft', 'mxc-sdk', 'bin', arch, 'wxc-exec.exe');
  let release = options.release ? path.resolve(options.release) : existsSync(packaged) ? packaged : findExecutor('wxc-exec');
  const sameFile = Boolean(release && existsSync(release) && existsSync(exe) && realpathSync(release) === realpathSync(exe));
  if (sameFile) release = null;
  const record = {
    platform: 'windows',
    host: hostFacts(),
    clone: { head: git('rev-parse', 'HEAD'), status: git('status', '--porcelain') },
    executor: existsSync(exe) ? { name: path.basename(exe), from: options.exec ? '--exec' : `<clone>\\src\\target\\${target}\\debug`, ...fileFacts(exe) } : null,
    missing: existsSync(exe) ? null : exe,
    release: release && existsSync(release)
      ? { from: options.release ? '--release' : release === packaged ? 'the npm package' : 'MXC_EXECUTOR or PATH', ...fileFacts(release) }
      : null,
    releaseMissing: options.release && !existsSync(path.resolve(options.release)) ? path.resolve(options.release) : null,
    releaseSame: sameFile,
  };
  if (record.executor) {
    const debug = timed(exe, ['--debug', request('hello-windows.json')]);
    record.debug = { run: debug, trace: trace(debug.stdout, loadSource(mxc, 'wxc')) };
    if (record.release) record.probe = { self: timed(exe, ['--probe']), release: timed(release, ['--probe']) };
  }
  return record;
}

// --- Judging ---------------------------------------------------------------------------------------

function checkClone(checks, clone) {
  checks.check('The clone is microsoft/mxc v1.3.0, without local changes', () => {
    expectOk(clone.head, 'git rev-parse');
    const head = clone.head.stdout.trim();
    expect(head === V130, `HEAD is ${head}, not ${V130} (v1.3.0). The lab's line numbers are those of v1.3.0`);
    expectOk(clone.status, 'git status');
    const changed = lines(clone.status.stdout);
    expect(changed.length === 0, `${changed.length} local change(s), the first: ${changed[0]}`);
    return `HEAD ${head.slice(0, 7)}, no local changes`;
  });
}

/** Finds the line of output that matches, and checks the first place that trace found for it. */
function expectPlaces(results, expected) {
  const found = [];
  for (const [pattern, place] of expected) {
    const result = results.find(({ text }) => pattern.test(text));
    expect(result, `no line matches ${pattern}`);
    expect(result.places[0] === place, `"${result.text}" maps to ${result.places[0] ?? 'nothing'}, not ${place}`);
    found.push(result);
  }
  return found;
}

function parseHost(result) {
  const [library = '', output = '', exit = ''] = lines(result?.stdout);
  return {
    library: library.startsWith('native library: ') ? library.slice('native library: '.length).replace(/ \([\d,]+ bytes\)$/, '') : null,
    output: output.startsWith('sandbox output: ') ? output.slice('sandbox output: '.length) : null,
    exit: exit.startsWith('exit: ') ? exit.slice('exit: '.length) : null,
  };
}

function expectHost(result, { library, marker }, what) {
  expectOk(result, what);
  const seen = parseHost(result);
  expect(seen.library === library, `${what} loaded ${seen.library ?? '(no "native library" line)'}, not ${library}`);
  expect(seen.output === `marker=${marker}`, `the sandbox printed "${seen.output}", not "marker=${marker}"`);
  expect(seen.exit === '0', `the program printed "exit: ${seen.exit}"`);
}

function argvOf(stdout) {
  const all = lines(stdout);
  const begin = all.indexOf('argv-begin');
  const end = all.indexOf('argv-end');
  return begin === -1 || end < begin ? null : all.slice(begin + 1, end);
}

function bwrapCount(stdout) {
  const match = /^Bubblewrap: spawning bwrap with (\d+) args$/m.exec(stdout ?? '');
  return match ? Number(match[1]) : null;
}

const testResult = (result) => {
  const match = /test result: (ok|FAILED)\. (\d+) passed; (\d+) failed/.exec(`${result?.stdout}\n${result?.stderr}`);
  return match ? { status: match[1], passed: Number(match[2]), failed: Number(match[3]) } : null;
};

function judgeLinux(checks, record) {
  const { clone, hosts, executors, debug, change, paths } = record;
  const short = (file) => (file ?? '').replace(paths.lab, '<lab>').replace(paths.clone, '<clone>');
  checkClone(checks, clone);

  checks.check('git stores build.sh without the executable bit, so the lab runs bash build.sh', () => {
    expectOk(clone.buildMode, 'git ls-files');
    const mode = clone.buildMode.stdout.trim().split(/\s+/)[0];
    expect(mode === '100644', `build.sh is stored as ${mode || '(nothing)'}. If it is 100755, ./build.sh works, and the README should say so`);
    return 'mode 100644';
  });

  checks.check('In src/, rustup selects the Rust version that rust-toolchain.toml pins', () => {
    const channel = /channel\s*=\s*"([^"]+)"/.exec(clone.toolchain ?? '')?.[1];
    expect(channel, 'src/rust-toolchain.toml has no channel');
    expect(clone.rustc, 'rustc was not found on PATH');
    expectOk(clone.rustc, 'rustc --version');
    const version = clone.rustc.stdout.trim();
    expect(version.startsWith(`rustc ${channel}.`), `${version} is not ${channel}: install Rust with rustup, which reads the file`);
    return `${version.split(' (')[0]}, channel ${channel}`;
  });

  checks.check('The debug build left lxc-exec and libmxc_ffi.so in src/target/debug', () => {
    expect(clone.built.lxcExec, 'src/target/debug/lxc-exec does not exist: run bash build.sh --debug');
    expect(clone.built.library, 'src/target/debug/libmxc_ffi.so does not exist: run bash build.sh --debug');
    const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(0)} MiB`;
    return `lxc-exec ${mb(clone.built.lxcExec.size)}, libmxc_ffi.so ${mb(clone.built.library.size)}`;
  });

  if (!executors.self) {
    checks.check('Your lxc-exec runs', () => {
      throw new Error('there is no build of lxc-exec to run');
    });
  } else if (!executors.release) {
    checks.skip('Your lxc-exec behaves like the released one', 'the released lxc-exec was not found: run the TypeScript program, which installs it, or set MXC_EXECUTOR');
  } else {
    const { self, release } = executors;
    checks.check('Your lxc-exec reports the same backends as the released one', () => {
      expectOk(self.backends, 'your lxc-exec --available-backends');
      expectOk(release.backends, 'the released lxc-exec --available-backends');
      const [mine, theirs] = [self.backends, release.backends].map((result) => JSON.parse(result.stdout));
      // The released lxc-exec is built with the hyperlight feature (.azure-pipelines/templates/1ES.Build.Stages.yml
      // L34-L47), so it reports Hyperlight where /dev/kvm can be used. build.sh adds the feature only with
      // --with-hyperlight (build.sh L27-L30).
      const has = (list, name) => list.some((backend) => backend.backend === name);
      const leftOut = !has(mine, 'hyperlight') && has(theirs, 'hyperlight');
      const compared = leftOut ? theirs.filter((backend) => backend.backend !== 'hyperlight') : theirs;
      expect(JSON.stringify(mine) === JSON.stringify(compared), `yours: ${JSON.stringify(mine)}; released: ${JSON.stringify(theirs)}`);
      const names = mine.map((backend) => backend.backend).join(', ');
      return leftOut ? `${names}; hyperlight only in the released one, which has the feature that build.sh adds with --with-hyperlight` : names;
    });
    checks.check('Your lxc-exec validates the request like the released one (--dry-run)', () => {
      const normal = (result) => lines(result.stdout).map((line) => line.replace(/\d+ms$/, 'Nms'));
      expectOk(self.dryRun, 'your lxc-exec --dry-run');
      expectOk(release.dryRun, 'the released lxc-exec --dry-run');
      const [mine, theirs] = [normal(self.dryRun), normal(release.dryRun)];
      expect(mine.join('\n') === theirs.join('\n'), `yours: ${mine.join(' | ')}; released: ${theirs.join(' | ')}`);
      return mine.at(-1);
    });
    checks.check('Your lxc-exec runs the request with the same output as the released one', () => {
      expectOk(self.run, 'your lxc-exec');
      expectOk(release.run, 'the released lxc-exec');
      const [mine, theirs] = [lines(self.run.stdout), lines(release.run.stdout)];
      expect(mine.join('\n') === theirs.join('\n'), `yours: ${mine.join(' | ')}; released: ${theirs.join(' | ')}`);
      expect(mine[0] === 'marker=unset', `the first line is "${mine[0]}", not "marker=unset"`);
      return `${mine.length} lines, the first "${mine[0]}"; released one from ${release.from}`;
    });
  }

  if (debug) {
    checks.check('Each line that lxc-exec --debug prints maps to the code that wrote it', () => {
      expectOk(debug.run, 'lxc-exec --debug');
      expect(debug.run.stderr.trim() === '', `stderr: ${tail(debug.run.stderr)}`);
      expectPlaces(debug.trace, LINUX_DEBUG_LINES);
      const length = commandLine('argv-linux.json').length;
      expect(lines(debug.run.stdout).includes(`Script code length: ${length}`), `"Script code length" is not ${length}, the length of the request's commandLine`);
      const workload = debug.trace.filter(({ text }) => /^argv-(begin|end)$/.test(text));
      expect(workload.length === 2 && workload.every(({ places }) => places.length === 0), 'the lines of the workload map to code');
      return `${LINUX_DEBUG_LINES.length} lines; the workload's lines map to nothing`;
    });
    checks.check('The bwrap arguments add up to the count in the debug line, and map to the builder', () => {
      const argv = argvOf(debug.run.stdout);
      expect(argv, 'the output has no argv-begin and argv-end lines');
      const count = bwrapCount(debug.run.stdout);
      expect(count !== null, 'no "Bubblewrap: spawning bwrap with N args" line');
      expect(argv.length === count + 1, `/proc/1/cmdline has ${argv.length} lines, not ${count + 1} (bwrap and ${count} arguments)`);
      expect(argv[0].endsWith('bwrap'), `the first line is "${argv[0]}", not bwrap`);
      const last = argv.slice(-4);
      const expected = ['--', 'sh', '-c', commandLine('argv-linux.json')];
      expect(last.join('\n') === expected.join('\n'), `the last four are ${JSON.stringify(last)}, not ${JSON.stringify(expected)}`);
      for (const [option] of BWRAP_OPTIONS) expect(argv.includes(option), `bwrap did not get ${option}`);
      const results = debug.trace;
      expectPlaces(results, BWRAP_OPTIONS.map(([option, place]) => [new RegExp(`^${option}$`), place]));
      return `${count} arguments, ending -- sh -c <commandLine>; ${BWRAP_OPTIONS.length} options map to build_args_classified_with_mode`;
    });
  }

  for (const [name, host] of Object.entries(hosts)) {
    const what = `${host.label}: with the released SDK, the sandbox has no marker`;
    if (host.skipped) {
      checks.skip(what, host.skipped);
      continue;
    }
    checks.check(what, () => {
      expect(!host.error, host.error);
      const library = name === 'rust' ? 'none, the engine is compiled into this program' : host.packageLibrary;
      expectHost(host.run, { library, marker: 'unset' }, 'the program');
      return name === 'rust' ? 'no native library' : short(library);
    });
  }

  if (!change) {
    checks.skip('The change: red, green, rebuild and your build in programs', '--no-change');
    return;
  }
  if (change.notRun) {
    checks.check('The change steps run', () => {
      throw new Error(change.notRun);
    });
    return;
  }
  if (change.error) {
    checks.check('Every change step ran', () => {
      throw new Error(`verify stopped the change steps: ${change.error}`);
    });
  }

  if (change.red) {
    checks.check('Patch 01 adds a test, and the test fails (red)', () => {
      const result = testResult(change.red);
      expect(result, `no test result: ${tail(change.red.stderr || change.red.stdout)}`);
      expect(result.status === 'FAILED' && result.failed === 1, `test result: ${result.status}, ${result.passed} passed, ${result.failed} failed`);
      const text = `${change.red.stdout}\n${change.red.stderr}`;
      expect(text.includes(NEW_TEST), `the failing test is not ${NEW_TEST}`);
      expect(/left: None/.test(text) && /right: Some\("1"\)/.test(text), 'the failure is not left: None, right: Some("1")');
      return `${result.passed} passed, 1 failed: left None, right Some("1"), after ${seconds(change.red.ms)}`;
    });
  }
  if (change.green) {
    checks.check('Patch 02 adds the variable, and the test passes (green)', () => {
      const red = testResult(change.red);
      const result = testResult(change.green);
      expectOk(change.green, 'cargo test');
      expect(result?.status === 'ok' && result.failed === 0, `test result: ${tail(change.green.stdout)}`);
      expect(!red || result.passed === red.passed + 1, `${result.passed} passed, not ${red?.passed} + 1`);
      return `${result.passed} passed, after ${seconds(change.green.ms)}`;
    });
  }
  if (change.rebuilt) {
    checks.check('lxc-exec has the marker only after cargo build -p lxc -p mxc_ffi', () => {
      expectOk(change.stale, 'lxc-exec before the build');
      expect(lines(change.stale.stdout)[0] === 'marker=unset', `before the build, the first line is "${lines(change.stale.stdout)[0]}", not marker=unset`);
      expectOk(change.rebuild, 'cargo build -p lxc -p mxc_ffi');
      expectOk(change.rebuilt, 'lxc-exec after the build');
      const after = lines(change.rebuilt.stdout);
      expect(after[0] === 'marker=1', `after the build, the first line is "${after[0]}", not marker=1`);
      expect(after.includes('MXC_BUILT_FROM_SOURCE=1'), 'env does not list MXC_BUILT_FROM_SOURCE=1');
      return `unset, then 1 after a ${seconds(change.rebuild.ms)} build`;
    });
    checks.check('bwrap gets three more arguments: --setenv MXC_BUILT_FROM_SOURCE 1', () => {
      expectOk(change.debug, 'lxc-exec --debug');
      const before = bwrapCount(debug?.run.stdout);
      const after = bwrapCount(change.debug.stdout);
      expect(before !== null && after === before + 3, `${before} arguments before, ${after} after`);
      const argv = argvOf(change.debug.stdout) ?? [];
      const at = argv.indexOf('MXC_BUILT_FROM_SOURCE');
      expect(at > 0 && argv[at - 1] === '--setenv' && argv[at + 1] === '1', 'argv has no --setenv MXC_BUILT_FROM_SOURCE 1');
      expect(argv.length === after + 1, `/proc/1/cmdline has ${argv.length} lines, not ${after + 1}`);
      return `${before} → ${after}`;
    });
  }
  if (change.node) {
    checks.check('TypeScript: MXC_FFI_DIR loads your libmxc_ffi.so, and must be an absolute path', () => {
      expectHost(change.node.absolute, { library: clone.library, marker: '1' }, 'the program');
      const relative = change.node.relative;
      expect(relative.code === 1, `with a relative path, exit ${relative.code}`);
      const message = `MXC error [backend_error]: MXC_FFI_DIR must be an absolute path, but was '${change.node.relativeValue}'.`;
      expect(relative.stderr.trim() === message, `stderr: ${tail(relative.stderr) || '(nothing)'}`);
      return `${short(clone.library)}; a relative path is refused`;
    });
  }
  if (change.dotnet) {
    checks.check('C#: MXC_FFI_DIR is ignored, and a copy beside the program is loaded', () => {
      const { packageLibrary, outputDir } = hosts.dotnet;
      expectHost(change.dotnet.withEnv, { library: packageLibrary, marker: 'unset' }, 'with MXC_FFI_DIR, the program');
      expectHost(change.dotnet.withCopy, { library: `${outputDir}/libmxc_ffi.so`, marker: '1' }, 'with the copy, the program');
      expectHost(change.dotnet.removed, { library: packageLibrary, marker: 'unset' }, 'after removing the copy, the program');
      return 'the package\'s library, the copy, then the package\'s again';
    });
  }
  if (change.rust) {
    checks.check('Rust: a Cargo patch builds the engine from your clone, and changes only mxc-sdk in Cargo.lock', () => {
      const { patched, ranPatched, plain, ranPlain } = change.rust;
      expectOk(patched, 'cargo build --config patch...');
      expectHost(ranPatched, { library: 'none, the engine is compiled into this program', marker: '1' }, 'the patched program');
      const packages = (text) => text.split(/\r?\n\[\[package\]\]\r?\n/).slice(1).map((block) => block.trim());
      const [before, after] = [packages(change.rust.lockBefore), packages(change.rust.lockPatched)];
      expect(before.length === after.length, `Cargo.lock has ${after.length} packages, not ${before.length}`);
      const changed = before.map((block, index) => [block, after[index]]).filter(([a, b]) => a !== b);
      expect(changed.length === 1 && changed[0][0].startsWith('name = "mxc-sdk"'), `${changed.length} packages changed in Cargo.lock`);
      const [old, now] = changed[0];
      const dropped = old.split('\n').filter((line) => !now.split('\n').includes(line));
      expect(dropped.length === 2 && dropped[0].startsWith('source = ') && dropped[1].startsWith('checksum = '), `mxc-sdk lost ${JSON.stringify(dropped)}`);
      expect(now.split('\n').every((line) => old.split('\n').includes(line)), 'mxc-sdk gained lines');
      expectOk(plain, 'the plain cargo build');
      expect(change.rust.lockRestored, 'the plain cargo build did not restore Cargo.lock');
      expectHost(ranPlain, { library: 'none, the engine is compiled into this program', marker: 'unset' }, 'the program after the plain build');
      return `marker=1 after ${seconds(patched.ms)}; mxc-sdk lost source and checksum; a plain build restored Cargo.lock`;
    });
    const warning = /warning: use of deprecated method `[^`]+`/.exec(change.rust.patched.stderr ?? '');
    if (warning) checks.note('Rust: building your clone with this toolchain', `${warning[0]} (the clone pins its own Rust version; your program's build does not)`);
  }
  if (change.strict) {
    checks.check('Strict mode still passes without lxc-exec, and only --nocapture shows that the tests skipped', () => {
      const { found, missing, missingShown, hidden } = change.strict;
      const finished = (result) => /finished in ([\d.]+s)/.exec(result?.stdout ?? '')?.[1] ?? '?';
      const using = (result) => lines(result?.stdout).flatMap((line) => [...line.matchAll(/Using lxc-exec at (\S+)/g)].map((match) => match[1]));
      const skips = (result) => lines(result?.stdout).flatMap((line) => line.match(/SKIPPED: lxc-exec not found/g) ?? []).length;
      expectOk(found, 'the strict tests');
      const all = testResult(found);
      expect(all?.status === 'ok' && all.passed > 0, `test result: ${tail(found.stdout)}`);
      const used = using(found);
      expect(used.length > 0, 'with --nocapture, no test printed "Using lxc-exec at …"');
      // The tests build the path from CARGO_MANIFEST_DIR, which may keep a symbolic link in the clone's path.
      const yours = [paths.clone, paths.given].map((clone) => path.resolve(clone, 'src', 'target', 'debug', 'lxc-exec'));
      const others = used.filter((file) => !yours.includes(path.resolve(file)));
      expect(others.length === 0, `the tests used ${short(others[0])}, not <clone>/src/target/debug/lxc-exec`);
      expect(skips(found) === 0, 'a test was skipped with lxc-exec present');
      expect(hidden.length > 0, 'verify found no lxc-exec to hide');
      expectOk(missing, 'the strict tests without lxc-exec');
      expect(testResult(missing)?.passed === all.passed, `without lxc-exec: ${tail(missing.stdout)}`);
      expect(!/SKIPPED|Using lxc-exec/.test(`${missing.stdout}${missing.stderr}`), 'without --nocapture, cargo test printed what the tests printed');
      expectOk(missingShown, 'the strict tests without lxc-exec, with --nocapture');
      expect(testResult(missingShown)?.passed === all.passed, `without lxc-exec, with --nocapture: ${tail(missingShown.stdout)}`);
      expect(skips(missingShown) === used.length, `with --nocapture, ${skips(missingShown)} SKIPPED lines, not ${used.length} (one for each test that used lxc-exec)`);
      expect(using(missingShown).length === 0, 'a test found an lxc-exec that verify did not hide');
      return `${all.passed} passed in ${finished(found)}, ${used.length} with your lxc-exec; without it also ${all.passed} passed, in ${finished(missing)}, and --nocapture shows ${used.length} SKIPPED lines`;
    });
  }
  if (change.clippy) {
    checks.check('cargo fmt and the clippy of build.sh pass with the change', () => {
      expectOk(change.fmt, 'cargo fmt --all -- --check');
      expectOk(change.clippy, 'cargo clippy');
      return `clippy took ${seconds(change.clippy.ms)}`;
    });
  }
  checks.check('Afterwards, the clone has no local changes, and lxc-exec has no marker', () => {
    const { cleanup } = change;
    for (const reversed of cleanup.reverse) expect(reversed.code === 0, `git apply -R ${reversed.patch} failed: ${tail(reversed.stderr)}`);
    expect(!cleanup.checkout, 'git apply -R left changes, and verify ran git checkout');
    expectOk(cleanup.status, 'git status');
    expect(cleanup.status.stdout.trim() === '', `local changes: ${lines(cleanup.status.stdout).join(', ')}`);
    expectOk(cleanup.rebuild, 'the rebuild');
    expect(lines(cleanup.after.stdout)[0] === 'marker=unset', `lxc-exec printed "${lines(cleanup.after.stdout)[0]}"`);
    expect(cleanup.lockRestored, 'Cargo.lock is not as it was');
    expect(cleanup.hiddenLeft.length === 0, `still hidden: ${cleanup.hiddenLeft.join(', ')}`);
    return `patches taken out, rebuilt in ${seconds(cleanup.rebuild.ms)}`;
  });
}

function judgeWindows(checks, record) {
  checkClone(checks, record.clone);
  if (!record.executor) {
    checks.check('wxc-exec was found', () => {
      throw new Error(`${record.missing} does not exist: run build.bat --debug, or pass --exec with your build of wxc-exec.exe`);
    });
    return;
  }
  const { run: result, trace: results } = record.debug;
  checks.check(`${record.executor.name} --debug runs the request`, () => {
    expectOk(result, `${record.executor.name} --debug`);
    expect(lines(result.stdout).includes('hello'), 'the output has no line "hello"');
    return `exit 0 after ${result.ms} ms (${(record.executor.size / 1024 / 1024).toFixed(0)} MiB, from ${record.executor.from})`;
  });
  checks.check('Each line that wxc-exec --debug prints maps to the code that wrote it', () => {
    expectPlaces(results, WINDOWS_DEBUG_LINES);
    const length = commandLine('hello-windows.json').length;
    expect(lines(result.stdout).includes(`Script code length: ${length}`), `"Script code length" is not ${length}, the length of the request's commandLine`);
    const hello = results.find(({ text }) => text === 'hello');
    expect(hello && hello.places.length === 0, 'the line of the workload maps to code');
    const debugBuild = results.some(({ text }) => WINDOWS_DEBUG_BUILD_LINE[0].test(text));
    if (debugBuild) expectPlaces(results, [WINDOWS_DEBUG_BUILD_LINE]);
    return `${WINDOWS_DEBUG_LINES.length} lines${debugBuild ? ', and the telemetry line of a debug build' : ''}; the workload's "hello" maps to nothing`;
  });
  const known = [...WINDOWS_DEBUG_LINES, WINDOWS_DEBUG_BUILD_LINE];
  const others = results.filter(({ text }) => text !== 'hello' && !known.some(([pattern]) => pattern.test(text)));
  if (others.length) checks.note('Other lines', others.map(({ text, places }) => `${text} → ${places[0] ?? '-'}`).join('; '));

  const what = 'Your wxc-exec probes like the released one, except for the features that build.bat leaves out';
  if (!record.release) {
    checks.skip(what, record.releaseMissing
      ? `${record.releaseMissing} does not exist`
      : record.releaseSame
        ? 'the released wxc-exec is the file that verify runs as yours'
        : 'the released wxc-exec was not found: pass --release, or run npm ci in node\\, which installs it');
    return;
  }
  checks.check(what, () => {
    expectOk(record.probe.self, `${record.executor.name} --probe`);
    expectOk(record.probe.release, 'the released wxc-exec --probe');
    const json = (result, what) => {
      try {
        return JSON.parse(result.stdout);
      } catch {
        throw new Error(`${what} --probe did not print JSON: ${tail(result.stdout)}`);
      }
    };
    const [mine, theirs] = [json(record.probe.self, record.executor.name), json(record.probe.release, 'the released wxc-exec')].map((value) => flatten(value));
    const differ = [...new Set([...Object.keys(mine), ...Object.keys(theirs)])].filter((key) => mine[key] !== theirs[key]);
    const unexpected = differ.filter((key) => !(key in LEFT_OUT && mine[key] === 'false' && theirs[key] === 'true'));
    const show = (key) => `${key} (yours ${mine[key] ?? 'missing'}, released ${theirs[key] ?? 'missing'})`;
    expect(unexpected.length === 0, `--probe differs in ${unexpected.map(show).join(', ')}`);
    if (differ.length === 0) return `the same as the released one (${record.release.from})`;
    return `${differ.join(' and ')}: false in yours, true in the released one. build.bat adds them with ${differ.map((key) => LEFT_OUT[key]).join(' ')}`;
  });
}

// The probe fields that stay false unless build.bat compiles the feature in (request_probe.rs L46-L61),
// and the option that does.
const LEFT_OUT = {
  'probes.isolationSessionAvailable': '--with-isolation-session',
  'probes.hyperlightAvailable': '--with-hyperlight',
};

/** Turns {a: {b: 1}} into {'a.b': '1'}: every leaf, as JSON text. */
function flatten(value, at = '', into = {}) {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, inner] of Object.entries(value)) flatten(inner, at ? `${at}.${key}` : key, into);
  } else {
    into[at] = JSON.stringify(value);
  }
  return into;
}

// --- Main ------------------------------------------------------------------------------------------

let record;
if (options.replay) {
  record = JSON.parse(readFileSync(path.join(options.replay, 'record.json'), 'utf8'));
} else if (process.platform === 'linux') {
  if (options.exec) {
    console.error('--exec is for Windows. On Linux, verify runs the lxc-exec in <clone>/src/target/debug.');
    process.exit(1);
  }
  record = observeLinux(path.resolve(options.mxc));
} else if (process.platform === 'win32') {
  record = observeWindows(path.resolve(options.mxc));
} else {
  record = { platform: process.platform, host: hostFacts() };
}
if (options.save) {
  mkdirSync(options.save, { recursive: true });
  writeFileSync(path.join(options.save, 'record.json'), `${JSON.stringify(record, null, 2)}\n`);
}

const source = options.replay ? `, replaying ${path.basename(path.resolve(options.replay))}` : '';
const checks = new Checks(`L400-06 verification: ${record.host.description}${source}`);
if (record.platform === 'linux') judgeLinux(checks, record);
else if (record.platform === 'windows') judgeWindows(checks, record);
else checks.check('This host runs Linux or Windows', () => {
  throw new Error(`this is ${record.host.os}. The lab builds and runs on Linux and Windows`);
});
process.exit(checks.report());
