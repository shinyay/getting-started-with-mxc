// Runs one command in a Bubblewrap sandbox and shows which MXC native library this process loaded.
import { readFileSync, statSync } from 'node:fs';
import { MxcError, run } from '@microsoft/mxc-sdk/v1';

if (process.platform !== 'linux') {
  console.error('This program runs on Linux: the lab patch changes the Bubblewrap backend.');
  process.exit(2);
}

// /proc/self/maps lists every file that this process has mapped, including the native MXC library.
function loadedLibrary(): string {
  const entry = readFileSync('/proc/self/maps', 'utf8')
    .split('\n')
    .find((line) => line.endsWith('/libmxc_ffi.so'));
  if (!entry) return '(none)';
  const file = entry.slice(entry.indexOf('/'));
  return `${file} (${statSync(file).size.toLocaleString('en-US')} bytes)`;
}

try {
  const result = await run({
    command: "sh -c 'echo marker=${MXC_BUILT_FROM_SOURCE:-unset}'",
    containment: { type: 'process' },
    timeoutMs: 30_000,
  });
  console.log(`native library: ${loadedLibrary()}`);
  console.log(`sandbox output: ${result.stdout.trim()}`);
  console.log(`exit: ${result.timedOut ? 'timed out' : result.exitCode}`);
  process.exitCode = result.exitCode === 0 ? 0 : 1;
} catch (error) {
  if (error instanceof MxcError) {
    console.error(`MXC error [${error.code}]: ${error.message}`);
  } else {
    console.error(error instanceof Error ? error.message : error);
  }
  process.exitCode = 1;
}
