// Shared helpers for the lab verify scripts (Node.js 22 or later, built-in modules only).
//
// A verify script runs a lab's steps and checks both sides: what the policy allows must
// succeed, and what it denies must fail for the expected reason. It prints one line per check
// and a summary, and exits with code 1 if any check failed.

import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Finds an MXC executor: the MXC_EXECUTOR environment variable (a full path) first, then PATH.
 * @param {string} name `wxc-exec` or `lxc-exec`
 * @returns {string | null} the full path, or null when it is not found
 */
export function findExecutor(name) {
  const fromEnv = process.env.MXC_EXECUTOR;
  if (fromEnv) return existsSync(fromEnv) ? path.resolve(fromEnv) : null;
  const file = process.platform === 'win32' ? `${name}.exe` : name;
  for (const dir of (process.env.PATH ?? '').split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, file);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

/**
 * Finds a program on PATH. On Windows, only names with an extension from PATHEXT count, so the
 * shell scripts that some tools also install without an extension are not picked.
 * @param {string} name a program name without an extension, such as `dotnet` or `cargo`
 * @returns {string | null} the full path, or null when it is not found
 */
export function findOnPath(name) {
  const extensions = process.platform === 'win32'
    ? (process.env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean).map((extension) => extension.toLowerCase())
    : [''];
  for (const dir of (process.env.PATH ?? '').split(path.delimiter)) {
    if (!dir) continue;
    for (const extension of extensions) {
      const candidate = path.join(dir, name + extension);
      if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
    }
  }
  return null;
}

/**
 * Runs a program and waits for it to exit.
 * @returns {{ code: number | null, stdout: string, stderr: string, error?: Error }}
 */
export function run(file, args = [], { cwd, env, input, timeoutMs = 120_000 } = {}) {
  const result = spawnSync(file, args, {
    cwd,
    env,
    input,
    timeout: timeoutMs,
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
  });
  return {
    code: result.status,
    stdout: decodeOutput(result.stdout),
    stderr: decodeOutput(result.stderr),
    error: result.error,
  };
}

// Windows facts for reading console output, read once from Windows PowerShell.
let windowsFacts;

function readWindowsFacts() {
  if (windowsFacts !== undefined) return windowsFacts;
  windowsFacts = { oemCodePage: null, messages: {} };
  if (process.platform !== 'win32') return windowsFacts;
  // The text that Windows itself uses for these errors, in the display language.
  const script = [
    "$ErrorActionPreference = 'Stop'",
    '[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)',
    '$messages = @{}',
    'foreach ($code in 2, 3, 5) { $messages["$code"] = [ComponentModel.Win32Exception]::new($code).Message }',
    "$oem = (Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Nls\\CodePage').OEMCP",
    '[pscustomobject]@{ oemCodePage = [int]$oem; messages = $messages } | ConvertTo-Json -Compress',
  ].join('\n');
  const result = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
    { encoding: 'utf8', timeout: 60_000, windowsHide: true },
  );
  try {
    const parsed = JSON.parse(result.stdout);
    windowsFacts = { oemCodePage: parsed.oemCodePage ?? null, messages: parsed.messages ?? {} };
  } catch {
    // Keep the defaults: English messages, and output read as UTF-8 only.
  }
  return windowsFacts;
}

// Node.js decoders for the code pages that Windows uses for console output.
const DECODERS = {
  65001: 'utf-8', 866: 'ibm866', 874: 'windows-874', 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr',
  950: 'big5', 1250: 'windows-1250', 1251: 'windows-1251', 1252: 'windows-1252', 1253: 'windows-1253',
  1254: 'windows-1254', 1255: 'windows-1255', 1256: 'windows-1256', 1257: 'windows-1257', 1258: 'windows-1258',
};

/**
 * Whether the checks can compare the text of Windows messages. They can when the messages are
 * ASCII (the same bytes in every code page), or when Node.js can decode the code page that a
 * contained command writes in: a contained command gets its own console in the system OEM code
 * page (437 on an English Windows, 932 on a Japanese one), whatever the lab's terminal uses.
 */
export function canCompareWindowsMessages() {
  if (process.platform !== 'win32') return true;
  const { oemCodePage } = readWindowsFacts();
  const ascii = [2, 3, 5].every((code) => /^[\x20-\x7e]*$/.test(windowsMessage(code)));
  return ascii || oemCodePage in DECODERS;
}

/**
 * Decodes output line by line: UTF-8 when the line is valid UTF-8 (the executors and the SDK
 * programs write UTF-8), otherwise the system OEM code page (cmd.exe inside a container).
 * @param {Buffer | string | null | undefined} buffer
 * @param {number} [codePage] the code page for lines that are not UTF-8; the system OEM code page by default
 */
export function decodeOutput(buffer, codePage) {
  if (!buffer) return '';
  if (typeof buffer === 'string') return buffer;
  const strict = new TextDecoder('utf-8', { fatal: true });
  const lines = [];
  let start = 0;
  while (start <= buffer.length) {
    let end = buffer.indexOf(0x0a, start);
    if (end === -1) end = buffer.length;
    const line = buffer.subarray(start, end);
    try {
      lines.push(strict.decode(line));
    } catch {
      const label = DECODERS[codePage ?? readWindowsFacts().oemCodePage];
      lines.push(label ? new TextDecoder(label).decode(line) : line.toString('latin1'));
    }
    start = end + 1;
  }
  return lines.join('\n');
}

const ENGLISH_MESSAGES = {
  2: 'The system cannot find the file specified',
  3: 'The system cannot find the path specified',
  5: 'Access is denied',
};

/**
 * The message that Windows prints for a Win32 error code, in the display language of this PC and
 * without the final period: 2 (file not found), 3 (path not found) or 5 (access denied).
 */
export function windowsMessage(code) {
  const message = readWindowsFacts().messages[String(code)] ?? ENGLISH_MESSAGES[code];
  return message.trim().replace(/[.。]$/u, '');
}

/** A regular expression that matches the Windows message for a Win32 error code. */
export function windowsMessagePattern(code) {
  return new RegExp(windowsMessage(code).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
}

/** Returns the first non-empty line of text, trimmed. */
export function firstLine(text) {
  return (text ?? '').split(/\r?\n/).map((line) => line.trim()).find((line) => line) ?? '';
}

/**
 * Finds the structured error that MXC writes as one JSON line: {"error":{"code":…,"message":…}}.
 * @returns {{ code: string, message: string } | null}
 */
export function mxcError(text) {
  for (const line of (text ?? '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('{"error"')) continue;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed?.error?.code) return parsed.error;
    } catch {
      // Not the envelope.
    }
  }
  return null;
}

/** Describes the host for the verification record. */
export function hostDescription() {
  return `${os.type()} ${os.release()}, ${os.arch()}, Node.js ${process.versions.node}`;
}

/** Throws with the message when the condition is false. */
export function expect(condition, message) {
  if (!condition) throw new Error(message);
}

/**
 * Checks a finished run against the expected exit code and output patterns.
 * @param {{ code: number | null, stdout: string, stderr: string, error?: Error }} result
 * @param {{ code?: number, stdout?: RegExp, stderr?: RegExp, output?: RegExp }} expected
 *   `output` matches stdout and stderr together.
 * @returns {string} a short description of what was seen
 */
export function expectRun(result, expected) {
  if (result.error) throw new Error(`could not run: ${result.error.message}`);
  const seen = `exit ${result.code}`;
  const shown = firstLine(result.stderr) || firstLine(result.stdout);
  const describe = () => (shown ? `${seen}: ${shown}` : seen);
  if (expected.code !== undefined && result.code !== expected.code) {
    throw new Error(`expected exit ${expected.code}, got ${describe()}`);
  }
  const streams = [
    ['stdout', expected.stdout, result.stdout],
    ['stderr', expected.stderr, result.stderr],
    ['output', expected.output, `${result.stdout}\n${result.stderr}`],
  ];
  for (const [stream, pattern, text] of streams) {
    if (pattern && !pattern.test(text)) throw new Error(`${stream} does not match ${pattern} (${describe()})`);
  }
  return describe();
}

/** Collects check results and prints them. */
export class Checks {
  #results = [];

  constructor(title) {
    this.title = title;
  }

  /**
   * Runs one check. The function returns a short detail when the check passes, and throws an
   * Error that says what was wrong when it fails.
   */
  check(name, fn) {
    try {
      const detail = fn();
      this.#results.push({ status: 'PASS', name, detail: detail ?? '' });
      return true;
    } catch (error) {
      this.#results.push({ status: 'FAIL', name, detail: error?.message ?? String(error) });
      return false;
    }
  }

  /** Records a check that could not run here, with the reason. */
  skip(name, reason) {
    this.#results.push({ status: 'SKIP', name, detail: reason });
  }

  /**
   * Records what happened in a case that the lab shows but does not check, such as a request that
   * Windows denies for a reason outside the policy.
   */
  note(name, detail) {
    this.#results.push({ status: 'NOTE', name, detail });
  }

  /** Prints the results and returns the exit code: 1 if any check failed, otherwise 0. */
  report() {
    console.log(`\n${this.title}`);
    for (const { status, name, detail } of this.#results) {
      console.log(`${status}  ${name}${detail ? ` — ${detail}` : ''}`);
    }
    const count = (status) => this.#results.filter((result) => result.status === status).length;
    const notes = count('NOTE') > 0 ? `, ${count('NOTE')} noted` : '';
    console.log(`\n${count('PASS')} passed, ${count('FAIL')} failed, ${count('SKIP')} skipped${notes}`);
    return count('FAIL') > 0 ? 1 : 0;
  }
}
