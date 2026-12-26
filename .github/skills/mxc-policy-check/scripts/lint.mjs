// mxc-policy-check: the rules behind check.mjs.
// lint() checks one MXC request, a parsed JSON object, against
// - the refusals that this guide saw MXC v1.3.0 make, in a run or with --dry-run,
// - the refusals that the v1.3.0 documentation and source describe,
// - the places where the guide found that a request does less than it seems.
// It reads no files and runs nothing. Each finding says how it is known:
// `dry-run` and `run` were seen on this guide's PCs; `docs` and `source` were read, not run.

import { isIPv4, isIPv6 } from 'node:net';

const V = 'https://github.com/microsoft/mxc/blob/v1.3.0/';
const SCHEMA = `${V}docs/schema.md?plain=1`;
const POLICY = `${V}docs/containment-policy/1.0.0/policy.md?plain=1`;
const SDK = `${V}src/mxc-sdk/src/`;
const NP = `${SDK}core/mxc_common/network_parser.rs`;
const CONFIG_PARSER = `${SDK}core/mxc_common/config_parser.rs`;
const WSLC_POLICY = `${SDK}backends/wslc/common/policy.rs`;

export const SEVERITIES = ['error', 'warning', 'note'];
export const EVIDENCE = ['dry-run', 'run', 'docs', 'source'];
export const OS_NAMES = ['windows', 'linux', 'macos'];
export const PHASES = ['provision', 'start', 'exec', 'stop', 'deprovision'];

const OS_LABEL = { windows: 'Windows', linux: 'Linux', macos: 'macOS' };
// The one OS that each backend runs on (`resolve_runner_inner` in run.rs). Hyperlight runs on
// Windows and Linux, and Windows 365 for Agents on all three, so neither is listed.
const OS_OF = {
  processcontainer: 'windows', isolation_session: 'windows', wslc: 'windows', windows_sandbox: 'windows',
  microvm: 'windows', bubblewrap: 'linux', lxc: 'linux', seatbelt: 'macos',
};
const NATIVE = { windows: 'processcontainer', linux: 'bubblewrap', macos: 'seatbelt' };
const ALIASES = { appcontainer: 'processcontainer', macos_sandbox: 'seatbelt' };
const EXPERIMENTAL = new Set(['vm', 'windows_sandbox', 'microvm', 'hyperlight', 'w365_agents']);
// The section that each backend accepts (models.rs L71-L85), and the sections that the
// single-section check counts (config_parser.rs L1231-L1259).
const SECTION = {
  processcontainer: 'processContainer', lxc: 'lxc', windows_sandbox: 'windowsSandbox', wslc: 'wslc',
  seatbelt: 'seatbelt', isolation_session: 'isolationSession', hyperlight: 'hyperlight', w365_agents: 'w365Agents',
};
const COUNTED_SECTIONS = ['processContainer', 'lxc', 'wslc', 'seatbelt', 'windowsSandbox', 'hyperlight'];
const NAME = {
  processcontainer: 'ProcessContainer', isolation_session: 'IsolationSession', wslc: 'WSLc',
  windows_sandbox: 'Windows Sandbox', microvm: 'MicroVM (NVX)', hyperlight: 'Hyperlight',
  w365_agents: 'Windows 365 for Agents', vm: '`vm`', bubblewrap: 'Bubblewrap', lxc: 'LXC', seatbelt: 'Seatbelt',
};
const NAME_JA = { ...NAME, microvm: 'MicroVM（NVX）' };
const LISTS = ['readonlyPaths', 'readwritePaths', 'deniedPaths'];

/** Repository-relative guide pages in Japanese, keyed by the English link. */
const JA = {
  'docs/en/02-core-concepts.md#contract-versions': 'docs/ja/02-core-concepts.md#契約のバージョン',
  'docs/en/03-choosing-containment.md#what-each-backend-can-enforce': 'docs/ja/03-choosing-containment.md#各バックエンドが強制できること',
  'docs/en/03-choosing-containment.md#details-that-are-easy-to-miss': 'docs/ja/03-choosing-containment.md#見落としやすい点',
  'docs/en/08-security-model.md#where-a-request-does-less-than-it-seems': 'docs/ja/08-security-model.md#見た目どおりに働かないリクエスト',
  'docs/en/08-security-model.md#network-access-that-is-wider-than-it-looks': 'docs/ja/08-security-model.md#見た目より広いネットワークのアクセス',
  'docs/en/08-security-model.md#the-environment': 'docs/ja/08-security-model.md#環境変数',
  'docs/en/08-security-model.md#credentials-that-the-workload-holds': 'docs/ja/08-security-model.md#ワークロードが持つ資格情報',
  'docs/en/08-security-model.md#time-and-resources': 'docs/ja/08-security-model.md#時間とリソース',
  'docs/en/08-security-model.md#what-you-grant': 'docs/ja/08-security-model.md#許可したもの',
  'docs/en/08-security-model.md#results-and-records': 'docs/ja/08-security-model.md#結果と記録',
  'docs/en/09-policy-cookbook.md#rules-for-every-recipe': 'docs/ja/09-policy-cookbook.md#すべてのレシピに共通の決まり',
  'docs/en/09-policy-cookbook.md#send-all-traffic-through-your-proxy': 'docs/ja/09-policy-cookbook.md#すべての通信を自分のプロキシに通す',
  'docs/en/10-troubleshooting.md#when-mxc-refuses-the-request': 'docs/ja/10-troubleshooting.md#mxc-がリクエストを拒否したとき',
  'docs/en/10-troubleshooting.md#linux-hosts': 'docs/ja/10-troubleshooting.md#linux-のホスト',
  'docs/en/12-glossary.md#backend-section': 'docs/ja/12-glossary.md#バックエンドのセクション',
  'docs/en/13-releases-and-migration.md#from-0x-to-10': 'docs/ja/13-releases-and-migration.md#0x-から-10-へ',
  'docs/en/architecture/03-policy-model.md#process-settings-that-affect-containment': 'docs/ja/architecture/03-policy-model.md#封じ込めに影響するプロセスの設定',
  'docs/en/architecture/03-policy-model.md#filesystem': 'docs/ja/architecture/03-policy-model.md#ファイルシステム',
  'docs/en/architecture/03-policy-model.md#overlapping-paths': 'docs/ja/architecture/03-policy-model.md#パスが重なるとき',
  'docs/en/architecture/03-policy-model.md#network': 'docs/ja/architecture/03-policy-model.md#ネットワーク',
  'docs/en/architecture/03-policy-model.md#a-caller-managed-proxy': 'docs/ja/architecture/03-policy-model.md#呼び出し側が管理するプロキシ',
  'docs/en/architecture/04-processcontainer.md#no-fallback': 'docs/ja/architecture/04-processcontainer.md#フォールバックはない',
  'docs/en/architecture/05-isolationsession.md#policy-limits': 'docs/ja/architecture/05-isolationsession.md#ポリシーの制限',
  'docs/en/architecture/06-wslc.md#policy': 'docs/ja/architecture/06-wslc.md#ポリシー',
  'docs/en/architecture/06-wslc.md#host-loopback-port-mappings-and-a-custom-proxy': 'docs/ja/architecture/06-wslc.md#ホストのループバックポートマッピング独自のプロキシ',
  'docs/en/architecture/07-linux-backends.md#filesystem-policy-as-mounts': 'docs/ja/architecture/07-linux-backends.md#ファイルシステムのポリシーとマウント',
  'docs/en/architecture/08-macos-backend.md#profileoverride': 'docs/ja/architecture/08-macos-backend.md#profileoverride',
  'docs/en/architecture/09-experimental-backends.md#what-experimental-means-in-v130': 'docs/ja/architecture/09-experimental-backends.md#v130-での実験的の意味',
  'docs/en/architecture/09-experimental-backends.md#microvm-nvx': 'docs/ja/architecture/09-experimental-backends.md#microvmnvx',
  'docs/en/architecture/11-learning-mode-internals.md#two-capabilities-two-modes': 'docs/ja/architecture/11-learning-mode-internals.md#2-つのケーパビリティと-2-つのモード',
  'docs/en/architecture/11-learning-mode-internals.md#what-native-capture-needs': 'docs/ja/architecture/11-learning-mode-internals.md#ネイティブのキャプチャに必要なもの',
  'docs/en/architecture/11-learning-mode-internals.md#how-adjusted_json-is-derived': 'docs/ja/architecture/11-learning-mode-internals.md#adjusted_json-の作り方',
  'docs/en/architecture/11-learning-mode-internals.md#an-audit-run': 'docs/ja/architecture/11-learning-mode-internals.md#監査の実行',
  'docs/en/08-security-model.md#defense-in-depth': 'docs/ja/08-security-model.md#多層防御',
  'workshops/L300-01-learning-mode/README.md#5-let-wxc-exec-suggest-a-policy': 'workshops/L300-01-learning-mode/README.ja.md#5-wxc-exec-にポリシーを提案させる',
  'docs/en/reference/backend-matrix.md#where-each-backend-runs': 'docs/ja/reference/backend-matrix.md#各バックエンドが動く場所',
  'docs/en/reference/backend-matrix.md#where-the-sources-disagree': 'docs/ja/reference/backend-matrix.md#出典どうしが食い違う点',
  'workshops/L200-02-network-policy/README.md#part-6-your-own-allowlisting-proxy': 'workshops/L200-02-network-policy/README.ja.md#パート-6-自作の許可リスト式プロキシ',
  'workshops/L200-03-ui-policy/README.md#3-run-uiprobe-with-no-ui-section': 'workshops/L200-03-ui-policy/README.ja.md#3-ui-セクションなしで-uiprobe-を実行する',
  'workshops/L200-05-pre-run-checks/README.md#4-check-from-the-command-line': 'workshops/L200-05-pre-run-checks/README.ja.md#4-コマンドラインで確かめる',
  'workshops/L400-07-windows-sandbox/README.md#step-3-see-what-mxc-refuses-before-it-starts-a-vm': 'workshops/L400-07-windows-sandbox/README.ja.md#手順-3vm-を起動する前に-mxc-が拒否するものを見る',
  'workshops/L400-08-microvm-hyperlight/README.md#step-3-see-what-mxc-and-the-nvx-agent-refuse': 'workshops/L400-08-microvm-hyperlight/README.ja.md#手順-3mxc-と-nvx-エージェントが拒否するものを見る',
  'workshops/L400-08-microvm-hyperlight/README.md#step-9-hyperlight': 'workshops/L400-08-microvm-hyperlight/README.ja.md#手順-9hyperlight',
};
const LAB = {
  windows_sandbox: 'workshops/L400-07-windows-sandbox/README.md#step-3-see-what-mxc-refuses-before-it-starts-a-vm',
  microvm: 'workshops/L400-08-microvm-hyperlight/README.md#step-3-see-what-mxc-and-the-nvx-agent-refuse',
  hyperlight: 'workshops/L400-08-microvm-hyperlight/README.md#step-9-hyperlight',
};

/** Every English guide link that a rule can point to, with its Japanese counterpart. */
export const DOC_LINKS = JA;

/** The guide link in the report's language; English when a page has no Japanese entry. */
export function docLink(en, lang) {
  return lang === 'ja' ? (JA[en] ?? en) : en;
}

/** Writes text as a Markdown code span that survives the backticks inside it. */
export function code(text) {
  const value = String(text);
  const runs = value.match(/`+/g) ?? [];
  const fence = '`'.repeat(Math.max(0, ...runs.map((r) => r.length)) + 1);
  const pad = value.startsWith('`') || value.endsWith('`') ? ' ' : '';
  return `${fence}${pad}${value}${pad}${fence}`;
}

// ---------- Paths ----------

/** `C:\x`, `C:/x`, `\\?\C:\x`, `\\.\x` and UNC paths; ProcessContainer refuses anything else. */
export function isWindowsFullyQualified(value) {
  return /^(?:[A-Za-z]:[\\/]|[\\/]{2})/.test(value);
}

const HAS_VARIABLE = /%[^%\\/]+%/;

/** A comparable form: on Windows, case-insensitive with `\`, no verbatim prefix, and `.` and `..` resolved as Windows does (not after `\\?\`). */
export function normalizePath(value, os) {
  if (os === 'windows') {
    let s = value.replace(/\//g, '\\');
    const verbatim = /^\\\\\?\\[A-Za-z]:/.test(s);
    if (verbatim) s = s.slice(4);
    const drive = verbatim ? undefined : /^[A-Za-z]:\\/.exec(s)?.[0];
    if (drive) {
      const parts = [];
      for (const part of s.slice(drive.length).split('\\')) {
        if (part === '' || part === '.') continue;
        if (part === '..') parts.pop();
        else parts.push(part);
      }
      s = drive + parts.join('\\');
    }
    s = s.replace(/\\+$/, '');
    if (/^[A-Za-z]:$/.test(s)) s += '\\';
    return s.toLowerCase();
  }
  const s = value.replace(/\/+$/, '');
  return s === '' ? '/' : s;
}

function isAbsolute(value, os) {
  return os === 'windows' ? isWindowsFullyQualified(value) : value.startsWith('/');
}

/** True when `child` is strictly below `parent`; both normalized for the same OS. */
export function isBelow(child, parent, os) {
  const sep = os === 'windows' ? '\\' : '/';
  const base = parent.endsWith(sep) ? parent : parent + sep;
  return child !== parent && child.startsWith(base);
}

/**
 * How broad a granted path is: `root` (a drive or `/`), `profiles` (every user's profile),
 * `profile` (one user's profile), `os` (the operating system's folders), `top` (another folder
 * just below the root), or null.
 */
export function classifyGrant(value, os) {
  const p = normalizePath(value, os);
  if (os === 'windows') {
    if (/^[a-z]:\\$/.test(p)) return 'root';
    if (/^[a-z]:\\users$/.test(p)) return 'profiles';
    if (/^[a-z]:\\users\\(?!public$|default$)[^\\]+$/.test(p)) return 'profile';
    if (/^[a-z]:\\windows(?:\\|$)/.test(p)) return 'os';
    if (/^[a-z]:\\[^\\]+$/.test(p)) return 'top';
    return null;
  }
  if (p === '/') return 'root';
  if (p === '/home' || p === '/Users') return 'profiles';
  if (p === '/root' || /^\/home\/[^/]+$/.test(p) || /^\/Users\/(?!Shared$)[^/]+$/.test(p)) return 'profile';
  if (/^\/(?:etc|usr|bin|sbin|boot|lib[^/]*)(?:\/|$)/.test(p)) return 'os';
  if (/^\/[^/]+$/.test(p)) return 'top';
  return null;
}

// The folders that every Bubblewrap sandbox sees read-only (Architecture 07, the baseline).
const BWRAP_BASELINE = /^\/(?:bin|sbin|etc|lib[^/]*|usr\/(?:bin|sbin|libexec|share|lib[^/]*))(?:\/|$)/;

// ---------- Addresses ----------

function ipv4ToBigInt(address) {
  return address.split('.').reduce((acc, octet) => (acc << 8n) | BigInt(Number(octet)), 0n);
}

function ipv6ToBigInt(address) {
  let s = address;
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (v4) {
    const n = ipv4ToBigInt(v4[1]);
    s = `${s.slice(0, -v4[1].length)}${(n >> 16n).toString(16)}:${(n & 0xffffn).toString(16)}`;
  }
  const compressed = s.includes('::');
  const [head, tail] = compressed ? s.split('::') : [s, ''];
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const groups = compressed ? [...h, ...Array(8 - h.length - t.length).fill('0'), ...t] : h;
  return groups.reduce((acc, group) => (acc << 16n) | BigInt(parseInt(group, 16)), 0n);
}

function formatAddress(value, family) {
  if (family === 4) return [24n, 16n, 8n, 0n].map((shift) => String((value >> shift) & 0xffn)).join('.');
  const groups = [];
  for (let shift = 112n; shift >= 0n; shift -= 16n) groups.push(((value >> shift) & 0xffffn).toString(16));
  let best = { start: -1, length: 1 };
  for (let i = 0; i < 8; i++) {
    let j = i;
    while (j < 8 && groups[j] === '0') j++;
    if (j - i > best.length) best = { start: i, length: j - i };
    i = j;
  }
  if (best.start < 0) return groups.join(':');
  return `${groups.slice(0, best.start).join(':')}::${groups.slice(best.start + best.length).join(':')}`;
}

/**
 * Parses a rule's `cidr` as MXC does: an IPv4 or IPv6 address with an optional prefix length,
 * and no bits set after the prefix. A bare address is a single host.
 * Returns { ok: true, family, prefix, value } or { ok: false, reason, network? }.
 */
export function parseCidr(text) {
  if (typeof text !== 'string') return { ok: false, reason: 'address' };
  const slash = text.indexOf('/');
  const address = slash < 0 ? text : text.slice(0, slash);
  const family = address.includes('%') ? 0 : isIPv4(address) ? 4 : isIPv6(address) ? 6 : 0;
  if (family === 0) return { ok: false, reason: 'address' };
  const bits = family === 4 ? 32 : 128;
  let prefix = bits;
  if (slash >= 0) {
    const prefixText = text.slice(slash + 1);
    if (!/^\d{1,3}$/.test(prefixText) || Number(prefixText) > bits) return { ok: false, reason: 'prefix' };
    prefix = Number(prefixText);
  }
  const value = family === 4 ? ipv4ToBigInt(address) : ipv6ToBigInt(address);
  const hostMask = (1n << BigInt(bits - prefix)) - 1n;
  if ((value & hostMask) !== 0n) {
    return { ok: false, reason: 'host-bits', network: `${formatAddress(value & ~hostMask & ((1n << BigInt(bits)) - 1n), family)}/${prefix}` };
  }
  return { ok: true, family, prefix, value };
}

function cidrContains(outer, inner) {
  if (outer.family !== inner.family || inner.prefix < outer.prefix) return false;
  const shift = BigInt((outer.family === 4 ? 32 : 128) - outer.prefix);
  return (outer.value >> shift) === (inner.value >> shift);
}

/**
 * Parses `runtimeConfig.networkProxy` as MXC does (network_parser.rs L41-L66): http or https,
 * a host and an explicit port. As in the Rust `url` crate, a scheme's default port counts as none.
 */
export function parseProxy(text) {
  let url;
  try {
    url = new URL(text);
  } catch {
    return { ok: false, reason: 'syntax' };
  }
  const scheme = url.protocol.replace(/:$/, '');
  if (scheme !== 'http' && scheme !== 'https') return { ok: false, reason: 'scheme', scheme };
  if (!url.hostname) return { ok: false, reason: 'host' };
  if (url.port === '') return { ok: false, reason: 'port' };
  return { ok: true, scheme, host: url.hostname, port: Number(url.port), credentials: url.username !== '' || url.password !== '' };
}

/** `localhost`, `127.0.0.1` and `::1`, in any case and bracketed or not (network_parser.rs L31-L39). */
function isCanonicalLoopback(host) {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '::1';
}

// ---------- Command lines ----------

// Programs that import user32.dll and failed with 0xC0000142 under the default UI policy (L200-03).
const USER32_PROGRAMS = new Set(['git', 'git.exe', 'node', 'node.exe', 'powershell', 'powershell.exe', 'pwsh', 'pwsh.exe', 'where.exe']);
const SHELL_PREFIXES = new Set(['cmd', 'cmd.exe', 'call', 'start']);
const CMD_BUILTINS = new Set([
  'assoc', 'break', 'call', 'cd', 'chdir', 'cls', 'color', 'copy', 'date', 'del', 'dir', 'echo', 'echo.', 'endlocal',
  'erase', 'exit', 'for', 'ftype', 'goto', 'if', 'md', 'mkdir', 'mklink', 'move', 'path', 'popd', 'prompt', 'pushd',
  'rd', 'rem', 'ren', 'rename', 'rmdir', 'set', 'setlocal', 'shift', 'start', 'time', 'title', 'type', 'ver', 'verify', 'vol',
]);

/** The commands that a command line runs, as far as a simple reading of cmd syntax can tell. */
function commandsIn(commandLine) {
  const found = [];
  const tokens = commandLine.match(/"[^"]*"|&&|\|\||[&|;]|[^\s"&|;]+/g) ?? [];
  let expect = true;
  for (const token of tokens) {
    if (['&&', '||', '&', '|', ';'].includes(token)) {
      expect = true;
      continue;
    }
    if (!expect) continue;
    if (/^\/[a-z]$/i.test(token)) continue;
    const unquoted = token.replace(/^"|"$/g, '');
    if (token.startsWith('"') && /\s/.test(unquoted) && !/^[^&|;]*\.(?:exe|com|bat|cmd)$/i.test(unquoted)) {
      found.push(...commandsIn(unquoted));
      expect = false;
      continue;
    }
    const name = unquoted.split(/[\\/]/).pop().toLowerCase().replace(/^@/, '');
    found.push(name);
    expect = SHELL_PREFIXES.has(name);
  }
  return found;
}

/** The programs in a command line that import user32.dll, as far as this guide saw. */
export function programsIn(commandLine) {
  return [...new Set(commandsIn(commandLine).filter((name) => USER32_PROGRAMS.has(name)))];
}

/** The first program that `cmd.exe` starts in this command line, other than its built-in commands. */
export function programStartedByCmd(commandLine) {
  const [first, ...rest] = commandsIn(commandLine);
  if (first !== 'cmd' && first !== 'cmd.exe') return null;
  return rest.find((name) => name !== 'cmd' && name !== 'cmd.exe' && !CMD_BUILTINS.has(name)) ?? null;
}

// ---------- Secrets ----------

const SECRET_WORDS = new Set(['TOKEN', 'SECRET', 'PASSWORD', 'PASSWD', 'APIKEY', 'CREDENTIAL', 'CREDENTIALS', 'PAT']);
const SECRET_PAIRS = ['API_KEY', 'ACCESS_KEY', 'PRIVATE_KEY', 'CLIENT_SECRET', 'CONNECTION_STRING', 'SECRET_KEY'];

/** True for variable names that usually hold a secret, such as GITHUB_TOKEN or OPENAI_API_KEY. */
export function looksLikeSecretName(name) {
  const up = name.toUpperCase();
  if (up.split(/[_-]/).some((word) => SECRET_WORDS.has(word))) return true;
  return SECRET_PAIRS.some((pair) => up === pair || up.endsWith(`_${pair}`) || up.startsWith(`${pair}_`) || up.includes(`_${pair}_`));
}

const GITHUB_TOKEN = /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/;

/** True when the text holds something shaped like a GitHub token. The token is never returned. */
export function holdsGitHubToken(text) {
  return GITHUB_TOKEN.test(text);
}

// ---------- Rules ----------
// severity: error = MXC refuses the request or it fails at launch; warning = it runs but does
// less than it seems, or is risky; note = worth knowing.
// A finding's data can override `severity`, `evidence`, `source` and `doc` for one backend.

const B = (d) => NAME[d.backend] ?? d.backend;
const BJ = (d) => NAME_JA[d.backend] ?? d.backend;
const LIST_JA = { readonlyPaths: '`readonlyPaths`', readwritePaths: '`readwritePaths`', deniedPaths: '`deniedPaths`', enumeratePaths: '`enumeratePaths`' };

export const RULES = {
  'backend-not-on-os': {
    severity: 'error', evidence: 'dry-run',
    doc: 'docs/en/reference/backend-matrix.md#where-each-backend-runs',
    source: (d) => `${SDK}core/mxc_engine/run.rs#${{
      windows: { lxc: 'L224-L226', bubblewrap: 'L227-L229', seatbelt: 'L230-L232' }[d.backend],
      linux: d.backend === 'microvm' ? 'L302-L304' : 'L315-L318',
      macos: 'L341-L344',
    }[d.os]}`,
    en: (d) => `${B(d)} does not run on ${OS_LABEL[d.os]}. MXC refuses the request with \`unsupported_containment\`.`,
    ja: (d) => `${BJ(d)} は ${OS_LABEL[d.os]} では動かないため、MXC はリクエストを \`unsupported_containment\` で拒否します。`,
  },
  'other-backend-section': {
    severity: 'error', evidence: 'dry-run',
    doc: 'docs/en/12-glossary.md#backend-section',
    source: `${SCHEMA}#L730-L732`,
    en: (d) => `The request has ${d.sections.map(code).join(', ')}, but the backend is ${B(d)}, which ${d.allowed ? `accepts only ${code(d.allowed)}` : 'has no section of its own'}. MXC refuses a request with another backend's section ("Multiple containment backends configured"). Remove the section.`,
    ja: (d) => `バックエンドは ${BJ(d)} ですが、リクエストに ${d.sections.map(code).join('、')} があります。${d.allowed ? `${BJ(d)} が受け付けるのは ${code(d.allowed)} だけです。` : `${BJ(d)} には専用のセクションがありません。`}MXC は、別のバックエンドのセクションを含むリクエストを拒否します（"Multiple containment backends configured"）。そのセクションを削除してください。`,
  },
  'experimental-backend': {
    severity: 'note', evidence: 'docs',
    doc: (d) => ['docs/en/architecture/09-experimental-backends.md#what-experimental-means-in-v130', LAB[d.backend]].filter(Boolean),
    source: null,
    en: (d) => `${B(d)} is an experimental backend: it needs the \`1.1.0-alpha\` contract and explicit authorization, and it can change in any release. This check covers only some of its refusals.${LAB[d.backend] ? ' Its lab lists what MXC refused in this guide\'s runs.' : ''}`,
    ja: (d) => `${BJ(d)} は実験的なバックエンドです。\`1.1.0-alpha\` の契約と明示的な許可が必要で、どのリリースでも変わる可能性があります。このチェックが扱うのは、その拒否の一部だけです。${LAB[d.backend] ? 'このガイドの実行で MXC が拒否したものは、ラボに一覧があります。' : ''}`,
  },
  'dev-contract': {
    severity: 'note', evidence: 'docs',
    doc: 'docs/en/02-core-concepts.md#contract-versions',
    source: null,
    en: () => '`1.1.0-alpha` is the development contract, for experimental features. Use `1.0.0`, the stable contract, unless you need one of them.',
    ja: () => '`1.1.0-alpha` は実験的な機能のための開発用の契約です。それらの機能が必要でなければ、安定した契約の `1.0.0` を使ってください。',
  },
  'old-contract': {
    severity: 'note', evidence: 'docs',
    doc: 'docs/en/13-releases-and-migration.md#from-0x-to-10',
    source: null,
    en: (d) => `${d.containment ? `${code(d.containment)} is a name` : '`0.9.0-alpha` is a contract'} from before 1.0.0. Move to \`1.0.0\`${d.containment ? `, where the name is ${code(ALIASES[d.containment])}` : ''}.`,
    ja: (d) => `${d.containment ? `${code(d.containment)} は 1.0.0 より前の名前です。` : '`0.9.0-alpha` は 1.0.0 より前の契約です。'}\`1.0.0\` に移行してください${d.containment ? `（名前は ${code(ALIASES[d.containment])}）` : ''}。`,
  },
  'fallback-ignored': {
    severity: 'note', evidence: 'docs',
    doc: 'docs/en/architecture/04-processcontainer.md#no-fallback',
    source: `${POLICY}#L44`,
    en: () => '`fallback.allowDaclMutation` is accepted and ignored: MXC does not fall back to another way of containing the workload.',
    ja: () => '`fallback.allowDaclMutation` は受け付けられますが、無視されます。MXC が別の封じ込め方に切り替えることはありません。',
  },
  'pc-path-not-fully-qualified': {
    severity: 'error', evidence: 'dry-run',
    doc: 'docs/en/architecture/03-policy-model.md#filesystem',
    source: `${SCHEMA}#L579-L585`,
    en: (d) => `${code(d.value)} is not a fully qualified Windows path. ProcessContainer refuses it with \`policy_validation\`, in dry runs too, and does not resolve it against \`process.cwd\`.${d.variable ? ' Variables such as `%TEMP%` are not expanded.' : ''} Write the full path, such as \`C:\\mxc-lab\\work\`.`,
    ja: (d) => `${code(d.value)} は完全修飾の Windows パスではありません。ProcessContainer はこれを \`policy_validation\` で拒否し（ドライランでも同じ）、\`process.cwd\` を基準に解決することもありません。${d.variable ? '`%TEMP%` のような環境変数は展開されません。' : ''}\`C:\\mxc-lab\\work\` のように完全なパスを書いてください。`,
  },
  'microvm-path-not-absolute': {
    severity: 'error', evidence: 'run',
    doc: LAB.microvm,
    source: null,
    en: (d) => `MicroVM (NVX) needs an absolute host path. In L400-08, a relative path such as ${code(d.value)} was refused ("must be an absolute host path").`,
    ja: (d) => `MicroVM（NVX）には、ホストの絶対パスが必要です。L400-08 では、${code(d.value)} のような相対パスが拒否されました（"must be an absolute host path"）。`,
  },
  'dotdot-segment': {
    severity: 'error', evidence: 'dry-run',
    doc: 'docs/en/architecture/03-policy-model.md#filesystem',
    source: `${SCHEMA}#L553-L557`,
    en: (d) => `${code(d.value)} has a \`..\` segment. ${B(d)} refuses it with \`policy_validation\`, because a symbolic link can change where it leads. Write the resolved path.`,
    ja: (d) => `${code(d.value)} には \`..\` が含まれます。シンボリックリンクで行き先が変わりうるため、${BJ(d)} はこれを \`policy_validation\` で拒否します。解決済みのパスを書いてください。`,
  },
  'relative-path': {
    severity: 'warning', evidence: 'dry-run',
    doc: (d) => (d.kind === 'bubblewrap'
      ? ['docs/en/08-security-model.md#where-a-request-does-less-than-it-seems', 'docs/en/10-troubleshooting.md#when-mxc-refuses-the-request']
      : LAB.windows_sandbox),
    source: (d) => ({
      windows_sandbox: `${SDK}backends/windows_sandbox/lifecycle/policy.rs#L110-L115`,
      'windows_sandbox-denied': `${SDK}backends/windows_sandbox/lifecycle/policy.rs#L216-L223`,
    })[d.kind] ?? null,
    en: (d) => ({
      bubblewrap: `${code(d.value)} is relative. Bubblewrap does not refuse it: it takes the path from the folder where the executor runs, so what the request grants depends on where you start it. Write an absolute path.`,
      windows_sandbox: `${code(d.value)} is relative. The Windows Sandbox guide says that mapped paths must be absolute, but v1.3.0 resolves a relative path from the folder where the executor runs and maps the full path, so what the request maps depends on where you start it (seen in L400-07). Write an absolute path.`,
      'windows_sandbox-denied': `${code(d.value)} in \`deniedPaths\` is relative. Windows Sandbox refuses it, because it cannot tell whether a relative path overlaps a mapped folder ("is not an absolute host path"). Write an absolute path.`,
    })[d.kind],
    ja: (d) => ({
      bubblewrap: `${code(d.value)} は相対パスです。Bubblewrap はこれを拒否せず、実行するプログラムを起動したフォルダーを基準に解釈します。そのため、どこから起動するかで許可の対象が変わります。絶対パスを書いてください。`,
      windows_sandbox: `${code(d.value)} は相対パスです。Windows Sandbox のガイドでは、マップするパスは絶対パスでなければならないとされていますが、v1.3.0 は実行するプログラムを起動したフォルダーを基準に相対パスを解決し、完全なパスをマップします。そのため、どこから起動するかでマップの対象が変わります（L400-07 で確認）。絶対パスを書いてください。`,
      'windows_sandbox-denied': `\`deniedPaths\` の ${code(d.value)} は相対パスです。相対パスでは、マップするフォルダーと重なるかどうかを判断できないため、Windows Sandbox はこれを拒否します（"is not an absolute host path"）。絶対パスを書いてください。`,
    })[d.kind],
  },
  'same-path-ro-rw': {
    severity: 'warning', evidence: 'docs',
    doc: 'docs/en/architecture/03-policy-model.md#overlapping-paths',
    source: `${SCHEMA}#L609-L617`,
    en: (d) => (d.kind === 'parser'
      ? `${code(d.value)} is in both \`readonlyPaths\` and \`readwritePaths\`. The request parser keeps only the read-only entry before any backend sees the request, and says so only with \`--debug\`. The folder is read-only, as this guide saw on ProcessContainer and Windows Sandbox. Keep the path in one list.`
      : `${code(d.value)} in \`readwritePaths\` and ${code(d.other)} in \`readonlyPaths\` name the same folder. The request parser compares the strings as written, so both reach the backend. ${{
        windows_sandbox: 'Windows Sandbox refuses them ("is listed as both read-write and read-only").',
        strictest: 'MXC tightens aliases of one object to the strictest intent, so the folder is read-only.',
      }[d.kind] ?? `How ${B(d)} treats them is not documented, and this guide did not test it.`} Keep the folder in one list.`),
    ja: (d) => (d.kind === 'parser'
      ? `${code(d.value)} が \`readonlyPaths\` と \`readwritePaths\` の両方にあります。リクエストのパーサーは、バックエンドに渡す前に読み取り専用のエントリだけを残し、そのことを \`--debug\` のときだけ表示します。このガイドでは、ProcessContainer でも Windows Sandbox でも、フォルダーは読み取り専用になりました。どちらか一方のリストにだけ書いてください。`
      : `\`readwritePaths\` の ${code(d.value)} と \`readonlyPaths\` の ${code(d.other)} は、同じフォルダーを指します。リクエストのパーサーは書かれたとおりの文字列で比べるため、両方がバックエンドに渡ります。${{
        windows_sandbox: 'Windows Sandbox はこれを拒否します（"is listed as both read-write and read-only"）。',
        strictest: 'MXC は同じ対象を指す別名を最も厳しい意図にそろえるため、このフォルダーは読み取り専用になります。',
      }[d.kind] ?? `${BJ(d)} での扱いは文書になく、このガイドでも試していません。`}どちらか一方のリストにだけ書いてください。`),
  },
  'same-path-denied-and-granted': {
    severity: 'warning', evidence: 'docs',
    doc: 'docs/en/architecture/03-policy-model.md#overlapping-paths',
    source: `${SCHEMA}#L595-L617`,
    en: (d) => (d.kind === 'parser'
      ? `${code(d.value)} is in \`deniedPaths\` and in ${code(d.list)}. The request parser keeps only the \`deniedPaths\` entry before any backend sees the request, and says so only with \`--debug\`. The path is then denied, or, on a backend that shares only what is granted, such as Windows Sandbox, not shared. Keep the path in one list so that the request says what it does.`
      : `${code(d.value)} in \`deniedPaths\` and ${code(d.other)} in ${code(d.list)} name the same folder. The request parser compares the strings as written, so both reach the backend. ${{
        'pc-rw': 'ProcessContainer denies a folder that is in both `readwritePaths` and `deniedPaths`.',
        strictest: 'MXC tightens aliases of one object to the strictest intent, so the path is denied.',
      }[d.kind] ?? `How ${B(d)} combines the two lists for one folder is not documented.`} Keep the folder in one list so that the request says what it does.`),
    ja: (d) => (d.kind === 'parser'
      ? `${code(d.value)} が \`deniedPaths\` と ${code(d.list)} の両方にあります。リクエストのパーサーは、バックエンドに渡す前に \`deniedPaths\` のエントリだけを残し、そのことを \`--debug\` のときだけ表示します。そのため、このパスは拒否されます。Windows Sandbox のように許可したものだけを共有するバックエンドでは、共有されません。リクエストが実際の動きを表すよう、どちらか一方のリストにだけ書いてください。`
      : `\`deniedPaths\` の ${code(d.value)} と ${code(d.list)} の ${code(d.other)} は、同じフォルダーを指します。リクエストのパーサーは書かれたとおりの文字列で比べるため、両方がバックエンドに渡ります。${{
        'pc-rw': 'ProcessContainer は、`readwritePaths` と `deniedPaths` の両方にあるフォルダーを拒否します。',
        strictest: 'MXC は同じ対象を指す別名を最も厳しい意図にそろえるため、このパスは拒否されます。',
      }[d.kind] ?? `${BJ(d)} が 1 つのフォルダーについて 2 つのリストをどう組み合わせるかは、文書にありません。`}リクエストが実際の動きを表すよう、どちらか一方のリストにだけ書いてください。`),
  },
  'same-path-enumerate': {
    severity: 'warning', evidence: 'source',
    doc: 'docs/en/architecture/03-policy-model.md#overlapping-paths',
    source: (d) => `${CONFIG_PARSER}#${d.list === 'readwritePaths' ? 'L1158-L1165' : 'L1185-L1192'}`,
    en: (d) => `${code(d.value)} is in ${code(d.list)} and in \`processContainer.filesystem.enumeratePaths\`. The request parser keeps only the \`enumeratePaths\` entry, and says so only with \`--debug\`, so the workload can list the folder but not read its files${d.list === 'readwritePaths' ? ' or write to it' : ''}. Keep the path in one list.`,
    ja: (d) => `${code(d.value)} が ${code(d.list)} と \`processContainer.filesystem.enumeratePaths\` の両方にあります。リクエストのパーサーは \`enumeratePaths\` のエントリだけを残し、そのことを \`--debug\` のときだけ表示します。そのため、ワークロードはフォルダーの一覧を取れますが、ファイルの中身を読むこと${d.list === 'readwritePaths' ? 'も、書き込むこと' : ''}もできません。どちらか一方のリストにだけ書いてください。`,
  },
  'nested-grants': {
    severity: 'error', evidence: 'run',
    doc: (d) => LAB[d.backend],
    source: (d) => (d.backend === 'windows_sandbox' ? `${SDK}backends/windows_sandbox/lifecycle/policy.rs#L138-L146` : null),
    en: (d) => (d.backend === 'windows_sandbox'
      ? `${code(d.inner)} is inside ${code(d.outer)}. Windows Sandbox refuses nested mapped folders ("overlaps another mapped path"). Map folders that do not contain each other.`
      : `The read-only path ${code(d.inner)} is inside the read-write path ${code(d.outer)}. The NVX agent refused this in L400-08: the host cannot keep it read-only. Map the folder read-only, and the paths in it that the guest writes read-write.`),
    ja: (d) => (d.backend === 'windows_sandbox'
      ? `${code(d.inner)} は ${code(d.outer)} の中にあります。Windows Sandbox は入れ子になったマップを拒否します（"overlaps another mapped path"）。互いを含まないフォルダーをマップしてください。`
      : `読み取り専用の ${code(d.inner)} が、読み書きできる ${code(d.outer)} の中にあります。ホストがそこを読み取り専用に保てないため、L400-08 では NVX のエージェントがこれを拒否しました。フォルダーを読み取り専用でマップし、その中でゲストが書き込むパスを読み書きできるようにしてください。`),
  },
  'denied-overlaps-grant': {
    severity: 'error', evidence: 'run',
    doc: (d) => (d.backend === 'wslc' ? 'docs/en/architecture/06-wslc.md#policy' : LAB[d.backend]),
    source: (d) => ({
      windows_sandbox: `${SDK}backends/windows_sandbox/lifecycle/policy.rs#L157-L198`,
      hyperlight: `${SDK}backends/hyperlight/common/mod.rs#L476-L490`,
    })[d.backend] ?? null,
    en: (d) => {
      if (d.backend === 'wslc') {
        return `The denied path ${code(d.denied)} is inside the mounted path ${code(d.granted)}. WSLc refuses a denied path nested under a mounted path (\`policy_validation\`, seen in L200-05). A path that is not mounted is never visible, so leave it out.`;
      }
      const relation = { inside: 'is inside', same: 'is the same as', contains: 'contains' }[d.relation];
      if (d.backend === 'hyperlight') {
        return `The denied path ${code(d.denied)} ${relation} the allowed path ${code(d.granted)}. Hyperlight refuses a denied path that overlaps an allowed path, whichever of the two is inside the other.`;
      }
      return `The denied path ${code(d.denied)} ${relation} the mapped folder ${code(d.granted)}. Windows Sandbox refuses it: ${{
        inside: 'it cannot carve a denied subtree out of a mapped folder',
        same: 'it cannot map a folder and deny it at the same time',
        contains: 'it cannot deny a host subtree while a folder inside it is mapped',
      }[d.relation]}. A denied path outside every mapped folder is accepted and does nothing, because the sandbox shares nothing else from the host.`;
    },
    ja: (d) => {
      if (d.backend === 'wslc') {
        return `拒否するパス ${code(d.denied)} が、マウントするパス ${code(d.granted)} の中にあります。WSLc は、マウントするパスの下にある拒否のパスを拒否します（\`policy_validation\`。L200-05 で確認）。マウントしないパスはもともと見えないので、書かないでください。`;
      }
      const relation = { inside: 'の中にあります', same: 'と同じです', contains: 'を含んでいます' }[d.relation];
      if (d.backend === 'hyperlight') {
        return `拒否するパス ${code(d.denied)} が、許可したパス ${code(d.granted)} ${relation}。Hyperlight は、許可したパスと重なる拒否のパスを、どちらが内側でも拒否します。`;
      }
      return `拒否するパス ${code(d.denied)} が、マップするフォルダー ${code(d.granted)} ${relation}。Windows Sandbox は${{
        inside: '、マップしたフォルダーの一部だけを拒否することはできない',
        same: '、同じフォルダーをマップしながら拒否することはできない',
        contains: '、中のフォルダーをマップしたまま、それを含むフォルダーを拒否することはできない',
      }[d.relation]}ため、これを拒否します。どのマップするフォルダーにも含まれない拒否のパスは、受け付けられますが、何もしません。サンドボックスは、ホストのほかの場所を共有しないためです。`;
    },
  },
  'wsb-denied-best-effort': {
    severity: 'note', evidence: 'docs',
    doc: 'docs/en/08-security-model.md#where-a-request-does-less-than-it-seems',
    source: `${V}docs/development/architecture/container-lifecycle.md?plain=1#L1756-L1758`,
    en: () => 'On Windows Sandbox, `deniedPaths` is honored "only as a best-effort provision-time rejection", "not as a hardened security boundary". Keep secrets out of the folders that you map.',
    ja: () => 'Windows Sandbox では、`deniedPaths` は準備時のベストエフォートの拒否としてだけ扱われ、強固なセキュリティの境界にはなりません。マップするフォルダーに秘密情報を置かないでください。',
  },
  'pc-least-privilege': {
    severity: 'error', evidence: 'dry-run',
    doc: 'docs/en/architecture/11-learning-mode-internals.md#what-native-capture-needs',
    source: `${SCHEMA}#L292`,
    en: () => '`processContainer.leastPrivilege: true` is always refused in v1.3.0 (`backend_unavailable`): the PSEC API has no LPAC token option. Remove it.',
    ja: () => 'v1.3.0 では、`processContainer.leastPrivilege: true` は常に拒否されます（`backend_unavailable`）。PSEC の API に LPAC のトークンを作る選択肢がないためです。削除してください。',
  },
  'broad-grant': {
    severity: 'warning', evidence: 'docs',
    doc: 'docs/en/08-security-model.md#what-you-grant',
    source: null,
    en: (d) => `${code(d.value)} in ${code(d.list)} ${{
      root: 'is the root of a drive or of the file system, and covers everything on it',
      profiles: 'holds every user\'s profile',
      profile: 'is a user profile, where keys, tokens and settings are usually kept',
      os: 'is part of the operating system',
    }[d.kind]}. A grant is the workload's to use: it can read every file there and send it wherever the network policy allows${d.list === 'readwritePaths' ? ', and its writes outlast the run' : ''}. Grant the smallest folder that the command needs.`,
    ja: (d) => `${code(d.list)} の ${code(d.value)} ${{
      root: 'はドライブかファイルシステムのルートで、その中のすべてが対象になります',
      profiles: 'には、すべてのユーザーのプロファイルがあります',
      profile: 'はユーザーのプロファイルで、鍵、トークン、設定がよく置かれる場所です',
      os: 'はオペレーティング システムの一部です',
    }[d.kind]}。許可したものはワークロードが使えます。そこにあるファイルをすべて読み、ネットワークのポリシーが許す宛先へ送れます${d.list === 'readwritePaths' ? '。また、書き込みは実行が終わっても残ります' : ''}。コマンドに必要な最小のフォルダーだけを許可してください。`,
  },
  'missing-path': {
    severity: 'warning', evidence: 'docs',
    doc: 'docs/en/10-troubleshooting.md#when-mxc-refuses-the-request',
    source: `${SDK}core/mxc_common/config_parser.rs#L1211-L1226`,
    en: (d) => `${code(d.value)} (${d.list}) does not exist on this host. ${{
      bubblewrap: 'MXC\'s dry run only warns, but Bubblewrap fails at launch ("Can\'t find source path"). Create the folder first, or remove it from the request.',
      'bubblewrap-denied': `It is under the read-only grant ${code(d.parent)}. If \`bwrap\` is older than 0.11.0, MXC refuses the request with \`backend_error\` before the start (seen with 0.9.0). Create the path first, or use \`bwrap\` 0.11.0 or later with unprivileged OverlayFS.`,
      windows_sandbox: 'Windows Sandbox refuses to map a missing folder ("does not exist or is inaccessible").',
      microvm: 'MXC\'s dry run passed it with a warning, but the NVX agent refused it in L400-08 ("is not accessible").',
    }[d.kind] ?? 'MXC\'s dry run warns that "the backend may fail at mount time"; this guide did not test it on this backend.'}`,
    ja: (d) => `${code(d.value)}（${d.list}）はこのホストに存在しません。${{
      bubblewrap: 'MXC のドライランは警告するだけですが、Bubblewrap は起動時に失敗します（"Can\'t find source path"）。先にフォルダーを作るか、リクエストから外してください。',
      'bubblewrap-denied': `このパスは読み取り専用の許可 ${code(d.parent)} の下にあります。\`bwrap\` が 0.11.0 より古いと、MXC は開始の前にリクエストを \`backend_error\` で拒否します（0.9.0 で確認）。先にパスを作るか、特権なしの OverlayFS が使える環境で \`bwrap\` 0.11.0 以降を使ってください。`,
      windows_sandbox: 'Windows Sandbox は、存在しないフォルダーのマップを拒否します（"does not exist or is inaccessible"）。',
      microvm: 'MXC のドライランは警告付きで通しましたが、L400-08 では NVX のエージェントが拒否しました（"is not accessible"）。',
    }[d.kind] ?? 'MXC のドライランは「バックエンドがマウント時に失敗する可能性がある」と警告します。このバックエンドでは、このガイドは試していません。'}`,
  },
  'grant-is-file': {
    severity: 'error', evidence: 'run',
    doc: LAB.windows_sandbox,
    source: `${SDK}backends/windows_sandbox/lifecycle/policy.rs#L119-L123`,
    en: (d) => `${code(d.value)} is a file. Windows Sandbox maps only folders, and refuses it ("is a file; Windows Sandbox can only map directories"). Map the folder that holds it instead.`,
    ja: (d) => `${code(d.value)} はファイルです。Windows Sandbox がマップできるのはフォルダーだけなので、これを拒否します（"is a file; Windows Sandbox can only map directories"）。代わりに、そのファイルがあるフォルダーをマップしてください。`,
  },
  'unc-path': {
    severity: 'note', evidence: 'dry-run',
    doc: 'docs/en/10-troubleshooting.md#when-mxc-refuses-the-request',
    source: `${SDK}core/mxc_common/filesystem_probe.rs#L11`,
    en: (d) => `${code(d.value)} is on a network share. Before it starts anything, MXC checks each path in \`readonlyPaths\`, \`readwritePaths\` and \`deniedPaths\` on the host, and gives up after 5 seconds. In this guide's dry run, a share on a server that the host could not reach was refused with \`malformed_request\` after 5 seconds: "could not be checked: filesystem probe timed out after 5000ms. Refusing sandbox startup". Make sure that the host can reach the share, or copy what the command needs to a local folder.`,
    ja: (d) => `${code(d.value)} はネットワーク共有にあります。MXC は何かを起動する前に、\`readonlyPaths\`、\`readwritePaths\`、\`deniedPaths\` の各パスをホスト上で確かめ、5 秒で打ち切ります。このガイドのドライランでは、ホストから到達できないサーバーの共有が、5 秒後に \`malformed_request\` で拒否されました（"could not be checked: filesystem probe timed out after 5000ms. Refusing sandbox startup"）。ホストから共有に到達できることを確かめるか、コマンドに必要なものをローカルのフォルダーにコピーしてください。`,
  },
  'pc-cwd-unusable': {
    severity: 'warning', evidence: 'run',
    doc: 'docs/en/architecture/03-policy-model.md#process-settings-that-affect-containment',
    source: `${SCHEMA}#L470-L472`,
    en: (d) => `\`process.cwd\` ${{ relative: 'is relative', variable: 'holds a variable, which is not expanded', missing: 'is a folder that does not exist on this host' }[d.reason]}. The schema says that an unusable \`cwd\` fails the launch, but on ProcessContainer this guide saw the command start in \`C:\\WINDOWS\\System32\` instead (2026-12-22). Use an existing, fully qualified folder that the policy grants.`,
    ja: (d) => `\`process.cwd\` は${{ relative: '相対パスです', variable: '環境変数を含み、その変数は展開されません', missing: 'このホストに存在しないフォルダーです' }[d.reason]}。スキーマは、使えない \`cwd\` では起動が失敗するとしていますが、このガイドの ProcessContainer の実行では、コマンドが \`C:\\WINDOWS\\System32\` で起動しました（2026-12-22）。ポリシーが許可した、実在する完全修飾のフォルダーを指定してください。`,
  },
  'cwd-missing': {
    severity: 'warning', evidence: 'docs',
    doc: 'docs/en/architecture/03-policy-model.md#process-settings-that-affect-containment',
    source: `${POLICY}#L53`,
    en: (d) => `\`process.cwd\` (${code(d.cwd)}) does not exist on this host. The contract says that an unusable path "fails rather than falling back".`,
    ja: (d) => `\`process.cwd\`（${code(d.cwd)}）はこのホストに存在しません。契約では、使えないパスは別のパスに切り替えず、失敗するとしています。`,
  },
  'cwd-not-granted': {
    severity: 'warning', evidence: 'docs',
    doc: 'docs/en/08-security-model.md#where-a-request-does-less-than-it-seems',
    source: null,
    en: (d) => `\`process.cwd\` (${code(d.cwd)}) ${d.denied ? `is inside the denied path ${code(d.denied)}` : 'is not inside any `readonlyPaths` or `readwritePaths` entry'}. "Setting a working directory doesn't grant access to that directory." Grant it, or pick a folder that the policy grants.`,
    ja: (d) => `\`process.cwd\`（${code(d.cwd)}）は${d.denied ? `、拒否するパス ${code(d.denied)} の中にあります` : '、`readonlyPaths` にも `readwritePaths` にも含まれません'}。作業ディレクトリーを設定しても、そのディレクトリーへのアクセスは許可されません。そのフォルダーを許可するか、ポリシーが許可したフォルダーを指定してください。`,
  },
  'cwd-omitted': {
    severity: 'note', evidence: 'docs',
    doc: 'docs/en/09-policy-cookbook.md#rules-for-every-recipe',
    source: `${SCHEMA}#L468-L485`,
    en: (d) => ({
      'pc-no-grant': `\`process.cwd\` is not set and nothing is granted, so ProcessContainer starts the command in the root of the system drive, which the container cannot read. There, \`cmd.exe\` printed \`The current directory is invalid.\` and could not start other programs, such as ${code(d.program)} here, while its built-in commands ran. Grant a folder and set \`cwd\` to it, or run the program directly instead of through \`cmd.exe\`.`,
      pc: '`process.cwd` is not set, so ProcessContainer starts in the first existing `readwritePaths` folder, else the first existing `readonlyPaths` folder. Set `cwd` to a folder that the policy grants, so that the request says where the command runs.',
      bubblewrap: '`process.cwd` is not set, and Bubblewrap picks no folder from the policy. Set `cwd` to a folder that the policy grants.',
    })[d.kind],
    ja: (d) => ({
      'pc-no-grant': `\`process.cwd\` がなく、何も許可していないため、ProcessContainer はシステムドライブのルートでコマンドを起動します。コンテナーはそこを読めません。このガイドでは、そこで \`cmd.exe\` が \`The current directory is invalid.\` と表示し、組み込みのコマンドは動いたものの、ほかのプログラム（ここでは ${code(d.program)}）を起動できませんでした。フォルダーを許可して \`cwd\` に指定するか、\`cmd.exe\` を通さずにプログラムを直接実行してください。`,
      pc: '`process.cwd` がないため、ProcessContainer は `readwritePaths` の最初の実在するフォルダーで、なければ `readonlyPaths` の最初の実在するフォルダーで起動します。どこで実行するかをリクエストに表すため、ポリシーが許可したフォルダーを `cwd` に指定してください。',
      bubblewrap: '`process.cwd` がなく、Bubblewrap はポリシーからフォルダーを選びません。ポリシーが許可したフォルダーを `cwd` に指定してください。',
    })[d.kind],
  },
  'hyperlight-cwd': {
    severity: 'error', evidence: 'run',
    doc: LAB.hyperlight,
    source: `${SDK}backends/hyperlight/common/mod.rs#L256`,
    en: () => 'Hyperlight refuses `process.cwd` (`policy_validation`): "guest has its own filesystem namespace". Remove it.',
    ja: () => 'Hyperlight は `process.cwd` を拒否します（`policy_validation`）。ゲストが独自のファイルシステムの名前空間を持つためです。削除してください。',
  },
  'microvm-cwd-guest-path': {
    severity: 'error', evidence: 'run',
    doc: LAB.microvm,
    source: `${SDK}backends/nvx/policy.rs#L221`,
    en: (d) => `For MicroVM (NVX), \`process.cwd\` is a path in the guest and must be an absolute POSIX path such as \`/work\`; a host folder such as ${code(d.cwd)} is refused.`,
    ja: (d) => `MicroVM（NVX）の \`process.cwd\` はゲストの中のパスで、\`/work\` のような POSIX の絶対パスでなければなりません。${code(d.cwd)} のようなホストのフォルダーは拒否されます。`,
  },
  'pc-env-required': {
    severity: 'error', evidence: 'dry-run',
    doc: 'docs/en/architecture/03-policy-model.md#process-settings-that-affect-containment',
    source: `${SDK}backends/process_container/common/launch_diagnostics.rs#L46-L81`,
    en: (d) => `\`process.env\` replaces the default environment (\`inheritDefaultEnv\` is not \`true\`) and lacks ${d.missing.map(code).join(' and ')}. ProcessContainer refuses it with \`policy_validation\`. Set \`inheritDefaultEnv: true\`, add the variables (any value will do), or omit \`env\`.`,
    ja: (d) => `\`inheritDefaultEnv\` が \`true\` でないため、\`process.env\` が既定の環境変数を置き換えます。その中に ${d.missing.map(code).join(' と ')} がありません。ProcessContainer はこれを \`policy_validation\` で拒否します。\`inheritDefaultEnv: true\` にするか、足りない変数を加える（値は何でもかまいません）か、\`env\` を省いてください。`,
  },
  'env-needs-inherit': {
    severity: 'error', evidence: 'docs',
    doc: (d) => (d.backend === 'microvm' ? LAB.microvm : 'docs/en/architecture/05-isolationsession.md#policy-limits'),
    source: (d) => (d.backend === 'microvm' ? `${SDK}backends/nvx/policy.rs#L232` : `${POLICY}#L61-L65`),
    en: (d) => (d.backend === 'microvm'
      ? 'MicroVM (NVX) refused `process.env` without `inheritDefaultEnv: true` in L400-08 ("NVX process.env requires inheritDefaultEnv=true").'
      : 'IsolationSession accepts `process.env` only with `inheritDefaultEnv: true`: every process starts from the agent account\'s default environment, which the backend cannot replace.'),
    ja: (d) => (d.backend === 'microvm'
      ? 'L400-08 では、MicroVM（NVX）が `inheritDefaultEnv: true` のない `process.env` を拒否しました（"NVX process.env requires inheritDefaultEnv=true"）。'
      : 'IsolationSession が `process.env` を受け付けるのは、`inheritDefaultEnv: true` のときだけです。どのプロセスもエージェントのアカウントの既定の環境変数から始まり、バックエンドはそれを置き換えられないためです。'),
  },
  'env-not-delivered': {
    severity: 'warning', evidence: 'run',
    doc: 'docs/en/reference/backend-matrix.md#where-the-sources-disagree',
    source: (d) => (d.backend === 'windows_sandbox' ? `${SDK}backends/windows_sandbox/lifecycle/bridge.rs#L203-L208` : `${SDK}backends/hyperlight/common/mod.rs#L469-L475`),
    en: (d) => (d.backend === 'windows_sandbox'
      ? 'On Windows Sandbox, `process.env` did not reach the guest in this guide\'s runs: the backend passes the guest only the command, the working directory and the timeout.'
      : 'On Hyperlight, `process.env` was accepted without a message and did not reach the guest in this guide\'s runs.'),
    ja: (d) => (d.backend === 'windows_sandbox'
      ? 'このガイドの実行では、Windows Sandbox で `process.env` がゲストに届きませんでした。このバックエンドがゲストに渡すのは、コマンド、作業ディレクトリー、タイムアウトだけです。'
      : 'このガイドの実行では、Hyperlight は `process.env` を何も言わずに受け付け、ゲストには届けませんでした。'),
  },
  'env-secret-name': {
    severity: 'warning', evidence: 'docs',
    doc: ['docs/en/08-security-model.md#the-environment', 'docs/en/08-security-model.md#credentials-that-the-workload-holds'],
    source: null,
    en: (d) => `\`process.env\` sets ${code(d.name)}, a name that usually holds a secret. If it does, the workload can read it and send it wherever the policy allows. Keep secrets out of the environment, or pass a placeholder that a proxy in the host swaps for the secret (L400-03). The value is not shown.`,
    ja: (d) => `\`process.env\` が ${code(d.name)} を設定しています。秘密情報によく使う名前です。秘密情報なら、ワークロードはそれを読み、ポリシーが許す宛先へ送れます。秘密情報は環境変数に入れないか、ホストのプロキシが本物に差し替えるプレースホルダーを渡してください（L400-03）。値は表示しません。`,
  },
  'token-in-request': {
    severity: 'warning', evidence: 'docs',
    doc: 'docs/en/08-security-model.md#credentials-that-the-workload-holds',
    source: null,
    en: (d) => `${d.where === 'env' ? 'An entry of `process.env`' : '`process.commandLine`'} holds what looks like a GitHub token. Everything in a request reaches the workload, and request files are easy to share by mistake. Remove it, and revoke the token if the file has left your PC. The value is not shown.`,
    ja: (d) => `${d.where === 'env' ? '`process.env` の項目' : '`process.commandLine`'}に、GitHub のトークンのような文字列があります。リクエストの内容はすべてワークロードに届き、リクエストのファイルはうっかり共有しがちです。削除し、ファイルが PC の外に出ていたらトークンを無効にしてください。値は表示しません。`,
  },
  'no-timeout': {
    severity: 'warning', evidence: 'docs',
    doc: 'docs/en/08-security-model.md#time-and-resources',
    source: `${POLICY}#L54`,
    en: (d) => `${d.zero ? '`process.timeout` is `0`, which means no timeout.' : '`process.timeout` is not set, and the documentation does not state a default.'} A policy limits time, not resources: until the timeout, the workload can use as much CPU and memory as the host gives it. "Set a timeout for every agent action, tool call, or script that should finish within a known period."`,
    ja: (d) => `${d.zero ? '`process.timeout` が `0` で、これはタイムアウトなしを意味します。' : '`process.timeout` がなく、省略したときの既定値は文書に書かれていません。'}ポリシーが制限するのは時間で、リソースではありません。タイムアウトまで、ワークロードはホストが与えるだけの CPU とメモリーを使えます。決まった時間内に終わるはずの操作には、必ずタイムアウトを設定してください。`,
  },
  'microvm-timeout-max': {
    severity: 'error', evidence: 'run',
    doc: LAB.microvm,
    source: `${SDK}backends/nvx/policy.rs#L207`,
    en: () => 'MicroVM (NVX) refuses a `process.timeout` above 3,600,000 ms (one hour).',
    ja: () => 'MicroVM（NVX）は、1 時間（3,600,000 ms）を超える `process.timeout` を拒否します。',
  },
  'microvm-proxy-env': {
    severity: 'error', evidence: 'run',
    doc: LAB.microvm,
    source: `${SDK}backends/nvx/policy.rs#L256-L261`,
    en: (d) => `\`process.env\` sets ${code(d.name)}. On MicroVM (NVX), MXC refuses the proxy variables \`HTTP_PROXY\`, \`HTTPS_PROXY\`, \`ALL_PROXY\` and \`NO_PROXY\`, in any case ("NVX rejects proxy environment variables; use runtimeConfig.networkProxy", seen in L400-08). Use \`runtimeConfig.networkProxy\`.`,
    ja: (d) => `\`process.env\` で ${code(d.name)} を設定しています。MicroVM（NVX）では、MXC はプロキシの変数 \`HTTP_PROXY\`、\`HTTPS_PROXY\`、\`ALL_PROXY\`、\`NO_PROXY\` を、大文字と小文字を問わず拒否します（"NVX rejects proxy environment variables; use runtimeConfig.networkProxy"。L400-08 で確認）。\`runtimeConfig.networkProxy\` を使ってください。`,
  },
  'microvm-proxy': {
    severity: 'error', evidence: 'run',
    doc: LAB.microvm,
    source: (d) => (d.reason === 'port' ? `${V}docs/backends/nvx/nvx.md?plain=1#L157` : null),
    en: (d) => (d.reason === 'port'
      ? `The proxy's port is ${d.port}. The NVX guide asks for "a port other than 0 or 53", and the NVX agent refused port 53 in L400-08 ("where OpenVMM answers DNS at the guest's gateway"). Use another port.`
      : 'The request sets a proxy but has no `network` section. The NVX agent refused this in L400-08 ("a network proxy needs a network section whose egress default is deny"). Add `"network": { "egress": { "default": "deny" } }`.'),
    ja: (d) => (d.reason === 'port'
      ? `プロキシのポートが ${d.port} です。NVX のガイドは「0 と 53 以外のポート」を求めており、L400-08 では NVX のエージェントがポート 53 を拒否しました（"where OpenVMM answers DNS at the guest's gateway"）。別のポートを使ってください。`
      : 'プロキシを設定していますが、`network` セクションがありません。L400-08 では、NVX のエージェントがこれを拒否しました（"a network proxy needs a network section whose egress default is deny"）。`"network": { "egress": { "default": "deny" } }` を追加してください。'),
  },
  'microvm-icmp': {
    severity: 'error', evidence: 'run',
    doc: LAB.microvm,
    source: null,
    en: () => 'This rule allows ICMP and nothing else. The NVX agent refused such a rule in L400-08, in dry runs too ("OpenVMM cannot select ICMP by itself").',
    ja: () => 'このルールは ICMP だけを許可しています。L400-08 では、NVX のエージェントがこのようなルールを拒否しました。ドライランでも同じです（"OpenVMM cannot select ICMP by itself"）。',
  },
  'cidr-invalid': {
    severity: 'error', evidence: 'dry-run',
    doc: 'docs/en/architecture/03-policy-model.md#network',
    source: `${NP}#L186-L193`,
    en: (d) => ({
      'host-bits': `${code(d.value)} has bits set after its prefix length. MXC needs the network address, here ${code(d.network)}, and refuses the request (\`malformed_request\`: "host part of address was not zero").`,
      address: `${code(d.value)} is not an IP address or CIDR, and MXC refuses it (\`malformed_request\`). Rules are numbers, not names: no backend filters by host name. To allow host names, run a proxy that your host controls.`,
      prefix: `${code(d.value)} has an invalid prefix length, and MXC refuses it (\`malformed_request\`).`,
    })[d.reason],
    ja: (d) => ({
      'host-bits': `${code(d.value)} は、プレフィックス長より後ろのビットが 0 ではありません。MXC にはネットワークアドレス（ここでは ${code(d.network)}）が必要で、このリクエストを拒否します（\`malformed_request\`: "host part of address was not zero"）。`,
      address: `${code(d.value)} は IP アドレスでも CIDR でもないため、MXC は拒否します（\`malformed_request\`）。ルールに書くのは名前ではなく数値で、ホスト名で絞り込めるバックエンドはありません。ホスト名で許可したいときは、ホストで管理するプロキシを使ってください。`,
      prefix: `${code(d.value)} のプレフィックス長が正しくないため、MXC は拒否します（\`malformed_request\`）。`,
    })[d.reason],
  },
  'except-outside-cidr': {
    severity: 'error', evidence: 'dry-run',
    doc: 'docs/en/architecture/03-policy-model.md#network',
    source: `${NP}#L258-L268`,
    en: (d) => `${code(d.except)} is not inside ${code(d.cidr)}. MXC refuses an \`except\` entry outside its rule's \`cidr\` (\`malformed_request\`).`,
    ja: (d) => `${code(d.except)} は ${code(d.cidr)} の範囲に入っていません。MXC は、ルールの \`cidr\` の外にある \`except\` を拒否します（\`malformed_request\`）。`,
  },
  'icmp-with-port': {
    severity: 'error', evidence: 'dry-run',
    doc: 'docs/en/architecture/03-policy-model.md#network',
    source: `${NP}#L284-L290`,
    en: () => 'An ICMP selector cannot have `port` or `endPort`. MXC refuses it (`malformed_request`).',
    ja: () => 'ICMP の指定には `port` も `endPort` も書けません。MXC はこれを拒否します（`malformed_request`）。',
  },
  'port-range': {
    severity: 'error', evidence: 'dry-run',
    doc: 'docs/en/architecture/03-policy-model.md#network',
    source: `${NP}#L305-L320`,
    en: (d) => (d.reason === 'no-port'
      ? '`endPort` needs `port`. MXC refuses it (`malformed_request`).'
      : `\`endPort\` (${d.endPort}) is smaller than \`port\` (${d.port}). MXC refuses it (\`malformed_request\`).`),
    ja: (d) => (d.reason === 'no-port'
      ? '`endPort` には `port` が必要です。MXC はこれを拒否します（`malformed_request`）。'
      : `\`endPort\`（${d.endPort}）が \`port\`（${d.port}）より小さいため、MXC は拒否します（\`malformed_request\`）。`),
  },
  'rule-in-allow-and-deny': {
    severity: 'warning', evidence: 'run',
    doc: 'docs/en/architecture/03-policy-model.md#network',
    source: null,
    en: () => 'The same rule is in `egress.allow` and `egress.deny`. Deny wins, so the destination is blocked: in this guide\'s run, allowing `1.1.1.1` on port 443 and also denying it blocked it.',
    ja: () => '同じルールが `egress.allow` と `egress.deny` の両方にあります。拒否が優先されるので、その宛先はブロックされます。このガイドの実行でも、`1.1.1.1` の 443 番ポートを許可し、拒否にも入れると、ブロックされました。',
  },
  'proxy-url': {
    severity: 'error', evidence: 'dry-run',
    doc: 'docs/en/architecture/03-policy-model.md#a-caller-managed-proxy',
    source: `${NP}#L41-L66`,
    en: (d) => ({
      syntax: '`runtimeConfig.networkProxy` is not a URL. MXC refuses it (`malformed_request`).',
      scheme: `\`runtimeConfig.networkProxy\` must use \`http\` or \`https\`, not ${code(d.scheme)}. MXC refuses it (\`malformed_request\`).`,
      host: '`runtimeConfig.networkProxy` has no host. MXC refuses it (`malformed_request`).',
      port: '`runtimeConfig.networkProxy` has no port, and MXC refuses it ("must include a port"). *(From the source)* A scheme\'s default port, such as `:80` for `http`, counts as none.',
    })[d.reason],
    ja: (d) => ({
      syntax: '`runtimeConfig.networkProxy` が URL ではありません。MXC はこれを拒否します（`malformed_request`）。',
      scheme: `\`runtimeConfig.networkProxy\` には \`http\` か \`https\` を使います。${code(d.scheme)} は MXC が拒否します（\`malformed_request\`）。`,
      host: '`runtimeConfig.networkProxy` にホストがありません。MXC はこれを拒否します（`malformed_request`）。',
      port: '`runtimeConfig.networkProxy` にポートがないため、MXC は拒否します（"must include a port"）。*（ソースから）* `http` の `:80` のような、スキームの既定のポートも、ないものとして扱われます。',
    })[d.reason],
  },
  'proxy-loopback-only': {
    severity: 'error', evidence: 'dry-run',
    doc: 'docs/en/architecture/03-policy-model.md#a-caller-managed-proxy',
    source: `${NP}#L136-L140`,
    en: (d) => `The proxy host ${code(d.host)} is not \`localhost\`, \`127.0.0.1\` or \`[::1]\`. Outside WSLc, MXC refuses any other host, \`127.0.0.2\` included (\`malformed_request\`).`,
    ja: (d) => `プロキシのホスト ${code(d.host)} は \`localhost\`、\`127.0.0.1\`、\`[::1]\` のどれでもありません。WSLc 以外では、MXC はほかのホストを拒否します。\`127.0.0.2\` も拒否されます（\`malformed_request\`）。`,
  },
  'wslc-proxy-address': {
    severity: 'error', evidence: 'source',
    doc: 'docs/en/architecture/06-wslc.md#host-loopback-port-mappings-and-a-custom-proxy',
    source: (d) => `${WSLC_POLICY}#${{ loopback: 'L295-L301', ipv6: 'L272-L276', https: 'L279-L285', 'port-53': 'L258-L262' }[d.reason]}`,
    en: (d) => ({
      loopback: `WSLc refuses the proxy host ${code(d.host)}: a proxy on Windows loopback must use \`127.0.0.1\` or \`localhost\`, because "the built-in proxy relays only to Windows 127.0.0.1".`,
      ipv6: `WSLc refuses the IPv6 proxy host ${code(d.host)}: the proxy "must use a hostname or an IPv4 address; the built-in proxy carries IPv4 only".`,
      https: 'WSLc refuses an `https` proxy at an IP address or `localhost`: the workload reaches the proxy at the built-in proxy\'s address, which the proxy\'s certificate cannot name. Use `http://`, or the proxy\'s host name for `https://`.',
      'port-53': 'WSLc refuses a proxy on port 53, where the built-in proxy serves DNS.',
    })[d.reason],
    ja: (d) => ({
      loopback: `WSLc はプロキシのホスト ${code(d.host)} を拒否します。組み込みのプロキシが中継する先は Windows の 127.0.0.1 だけなので、Windows のループバックにあるプロキシには \`127.0.0.1\` か \`localhost\` を使います。`,
      ipv6: `WSLc は IPv6 のプロキシのホスト ${code(d.host)} を拒否します。組み込みのプロキシが運ぶのは IPv4 だけなので、プロキシにはホスト名か IPv4 のアドレスを使います。`,
      https: 'WSLc は、IP アドレスか `localhost` にある `https` のプロキシを拒否します。ワークロードは組み込みのプロキシのアドレスでプロキシに届くため、プロキシの証明書がそのアドレスを名乗れないからです。`http://` を使うか、`https://` ではプロキシのホスト名を使ってください。',
      'port-53': 'WSLc は 53 番ポートのプロキシを拒否します。組み込みのプロキシが DNS に使うポートだからです。',
    })[d.reason],
  },
  'proxy-with-direct-rules': {
    severity: 'error', evidence: 'dry-run',
    doc: 'docs/en/09-policy-cookbook.md#send-all-traffic-through-your-proxy',
    source: (d) => ({ 'wslc-rules': `${WSLC_POLICY}#L66-L69`, 'wslc-allow': `${WSLC_POLICY}#L70-L73` })[d.kind] ?? `${NP}#L166-L180`,
    en: (d) => ({
      'wslc-rules': 'WSLc refuses a proxy together with egress rules: "the proxy decides where traffic goes. Remove the rules or the proxy".',
      'wslc-allow': 'WSLc refuses a proxy with `egress.default: "allow"` unless the network is bridged (`ingress.default` and `ingress.hostLoopback` both `allow`). Set `egress.default` to `deny`, so that traffic leaves only through the proxy.',
    })[d.kind] ?? 'A proxy needs `network.egress.default: "deny"` with no direct `allow` or `deny` rules, and MXC refuses this request (`malformed_request`). The proxy decides where traffic goes.',
    ja: (d) => ({
      'wslc-rules': 'WSLc は、プロキシと送信のルールを一緒に書いたリクエストを拒否します。通信の行き先はプロキシが決めるため、ルールかプロキシのどちらかを外してください。',
      'wslc-allow': 'WSLc は、ネットワークがブリッジ（`ingress.default` と `ingress.hostLoopback` がどちらも `allow`）でない限り、`egress.default: "allow"` のプロキシを拒否します。通信がプロキシからしか出ないよう、`egress.default` を `deny` にしてください。',
    })[d.kind] ?? 'プロキシには、直接の `allow` も `deny` のルールもない `network.egress.default: "deny"` が必要で、MXC はこのリクエストを拒否します（`malformed_request`）。通信の行き先はプロキシが決めます。',
  },
  'proxy-not-enforced': {
    severity: 'warning', evidence: 'docs',
    doc: 'docs/en/08-security-model.md#network-access-that-is-wider-than-it-looks',
    source: `${V}docs/backends/wslc/wsl-container-getting-started.md?plain=1#L697-L700`,
    en: () => 'With bridged networking, WSLc does not enforce the proxy: "Nothing is enforced", and a client that ignores the proxy connects directly. "To enforce the proxy, deny egress so the built-in proxy relays to it."',
    ja: () => 'ブリッジのネットワークでは、WSLc はプロキシを強制しません。プロキシを無視するクライアントは直接つながります。強制するには、送信を拒否して、組み込みのプロキシがそのプロキシへ中継するようにしてください。',
  },
  'pc-proxy-ingress': {
    severity: 'error', evidence: 'dry-run',
    doc: 'workshops/L200-02-network-policy/README.md#part-6-your-own-allowlisting-proxy',
    source: `${NP}#L369-L380`,
    en: (d) => `A ProcessContainer proxy needs \`network.ingress.default: "allow"\`${d.noNetwork ? ', and this request has no `network` section' : ''}. MXC refuses the request (\`malformed_request\`).`,
    ja: (d) => `ProcessContainer のプロキシには \`network.ingress.default: "allow"\` が必要です${d.noNetwork ? '（このリクエストには `network` セクションがありません）' : ''}。MXC はこのリクエストを拒否します（\`malformed_request\`）。`,
  },
  'pc-proxy-host-loopback': {
    severity: 'error', evidence: 'dry-run',
    doc: 'workshops/L200-02-network-policy/README.md#part-6-your-own-allowlisting-proxy',
    source: `${NP}#L383-L395`,
    en: (d) => (d.peer
      ? 'A ProcessContainer proxy with `allowedProxyPeer` needs `network.ingress.hostLoopback: "deny"`. MXC refuses the request (`malformed_request`).'
      : 'A ProcessContainer proxy without `processContainer.network.allowedProxyPeer` needs `network.ingress.hostLoopback: "allow"`. MXC refuses the request (`malformed_request`).'),
    ja: (d) => (d.peer
      ? '`allowedProxyPeer` のある ProcessContainer のプロキシには `network.ingress.hostLoopback: "deny"` が必要です。MXC はこのリクエストを拒否します（`malformed_request`）。'
      : '`processContainer.network.allowedProxyPeer` のない ProcessContainer のプロキシには `network.ingress.hostLoopback: "allow"` が必要です。MXC はこのリクエストを拒否します（`malformed_request`）。'),
  },
  'pc-proxy-no-identity': {
    severity: 'warning', evidence: 'docs',
    doc: 'docs/en/08-security-model.md#network-access-that-is-wider-than-it-looks',
    source: `${V}docs/backends/process-container/networking.md?plain=1#L177-L182`,
    en: () => 'This proxy has no package or AppContainer identity (`allowedProxyPeer`), so it relies on `hostLoopback: "allow"`. Upstream calls this "the lowest-enforcement deployment option", "intended primarily for development and debugging", because Windows cannot verify which host process owns the endpoint. In production, give the proxy an identity and name it in `allowedProxyPeer`.',
    ja: () => 'このプロキシにはパッケージや AppContainer の ID（`allowedProxyPeer`）がないため、`hostLoopback: "allow"` に頼ります。どのホストのプロセスがそのエンドポイントを持つかを Windows が確かめられないため、アップストリームはこれを最も強制の弱い配置で、主に開発とデバッグ用だとしています。本番では、プロキシに ID を持たせ、`allowedProxyPeer` に書いてください。',
  },
  'proxy-peer': {
    severity: 'error', evidence: 'dry-run',
    doc: 'docs/en/architecture/03-policy-model.md#a-caller-managed-proxy',
    source: `${NP}#L350-L366`,
    en: (d) => ({
      'no-proxy': '`processContainer.network.allowedProxyPeer` needs `runtimeConfig.networkProxy`. MXC refuses it on its own (`malformed_request`).',
      reserved: '`processContainer.network.allowedProxyPeer` must not be the reserved `MXC-Loopback` identity, in any case. MXC refuses it (`malformed_request`).',
      blank: '`processContainer.network.allowedProxyPeer` must not be blank. MXC refuses it (`malformed_request`).',
    })[d.reason],
    ja: (d) => ({
      'no-proxy': '`processContainer.network.allowedProxyPeer` には `runtimeConfig.networkProxy` が必要です。単独では MXC が拒否します（`malformed_request`）。',
      reserved: '`processContainer.network.allowedProxyPeer` には、予約された ID の `MXC-Loopback` を（大文字と小文字を問わず）使えません。MXC はこれを拒否します（`malformed_request`）。',
      blank: '`processContainer.network.allowedProxyPeer` を空にはできません。MXC はこれを拒否します（`malformed_request`）。',
    })[d.reason],
  },
  'bwrap-proxy-ipv6': {
    severity: 'error', evidence: 'dry-run',
    doc: 'docs/en/10-troubleshooting.md#linux-hosts',
    source: `${SDK}backends/bubblewrap/common/proxy_network.rs#L403`,
    en: () => 'Bubblewrap refuses a proxy on `[::1]` (`backend_error`): the sandbox\'s private network namespace cannot reach the IPv6 loopback. Bind the proxy to `127.0.0.1`.',
    ja: () => 'Bubblewrap は `[::1]` のプロキシを拒否します（`backend_error`）。サンドボックスのプライベートなネットワーク名前空間からは、IPv6 のループバックに届かないためです。プロキシを `127.0.0.1` で待ち受けてください。',
  },
  'proxy-credentials': {
    severity: 'error', evidence: 'dry-run',
    doc: 'docs/en/08-security-model.md#credentials-that-the-workload-holds',
    source: (d) => ({
      bubblewrap: `${SDK}backends/bubblewrap/common/bwrap_runner.rs#L303`,
      lxc: `${SDK}backends/lxc/common/lxc_runner.rs#L1063-L1071`,
      wslc: `${WSLC_POLICY}#L84-L91`,
    })[d.backend],
    en: (d) => ({
      bubblewrap: 'Bubblewrap refuses a proxy URL that carries credentials (`backend_error`). Give the credentials to the proxy itself, not to the URL.',
      lxc: 'LXC refuses a proxy URL that carries credentials: it passes the URL as a command-line argument, which other processes can read through `/proc/<pid>/cmdline`.',
      wslc: 'WSLc refuses a proxy URL that carries credentials when `process.env` is supplied without `inheritDefaultEnv`: the URL would become a command-line argument, readable through `/proc/<pid>/cmdline`.',
    })[d.backend],
    ja: (d) => ({
      bubblewrap: 'Bubblewrap は、資格情報を含むプロキシの URL を拒否します（`backend_error`）。資格情報は URL ではなく、プロキシ自身に持たせてください。',
      lxc: 'LXC は、資格情報を含むプロキシの URL を拒否します。URL をコマンドラインの引数として渡すため、ほかのプロセスが `/proc/<pid>/cmdline` から読めてしまうからです。',
      wslc: 'WSLc は、`inheritDefaultEnv` なしで `process.env` を渡すとき、資格情報を含むプロキシの URL を拒否します。URL がコマンドラインの引数になり、`/proc/<pid>/cmdline` から読めてしまうためです。',
    })[d.backend],
  },
  'bwrap-ingress': {
    severity: 'error', evidence: 'dry-run',
    doc: 'docs/en/10-troubleshooting.md#linux-hosts',
    source: `${SDK}backends/bubblewrap/common/bwrap_command.rs#L620-L640`,
    en: (d) => `Bubblewrap does not support \`network.ingress.${d.field}: "allow"\` and refuses the request (\`backend_error\`).`,
    ja: (d) => `Bubblewrap は \`network.ingress.${d.field}: "allow"\` に対応しておらず、リクエストを拒否します（\`backend_error\`）。`,
  },
  'pc-private-network-both-ways': {
    severity: 'note', evidence: 'docs',
    doc: 'docs/en/08-security-model.md#network-access-that-is-wider-than-it-looks',
    source: `${V}docs/backends/process-container/networking.md?plain=1#L37-L48`,
    en: () => 'On ProcessContainer, `ingress.default: "allow"` is what lets the workload reach private addresses, and it also lets clients on the private network connect to the workload.',
    ja: () => 'ProcessContainer では、`ingress.default: "allow"` によってワークロードがプライベートなアドレスに届くようになり、同時に、プライベートなネットワークのクライアントもワークロードに接続できるようになります。',
  },
  'seatbelt-host-loopback': {
    severity: 'warning', evidence: 'docs',
    doc: 'docs/en/08-security-model.md#network-access-that-is-wider-than-it-looks',
    source: `${V}docs/backends/seatbelt/seatbelt-backend.md?plain=1#L321-L331`,
    en: () => 'On Seatbelt, `hostLoopback: "allow"` "widens outbound to every port on this host", not only the proxy\'s, and an inbound grant "cannot be scoped by peer or address".',
    ja: () => 'Seatbelt の `hostLoopback: "allow"` は、プロキシのポートだけでなく、このホストのすべてのポートへの送信を広げます。受信の許可も、相手やアドレスで絞れません。',
  },
  'egress-default-not-written': {
    severity: 'note', evidence: 'docs',
    doc: 'docs/en/09-policy-cookbook.md#rules-for-every-recipe',
    source: `${POLICY}#L41`,
    en: () => '`network.egress.default` is not written. It defaults to deny, but "An omitted section is not proof that every backend enforces a restriction": write the defaults that you rely on.',
    ja: () => '`network.egress.default` が書かれていません。既定は拒否ですが、セクションを省いても、すべてのバックエンドが制限を強制する証拠にはなりません。頼りにする既定値は書いてください。',
  },
  'network-refused': {
    severity: 'error', evidence: 'run',
    doc: (d) => LAB[d.backend],
    source: (d) => (d.backend === 'windows_sandbox' ? `${V}docs/backends/windows-sandbox/windows-sandbox.md?plain=1#L180`
      : d.field === 'proxy' ? `${SDK}backends/hyperlight/common/mod.rs#L470-L472` : `${V}docs/backends/hyperlight/hyperlight-backend.md?plain=1#L129-L132`),
    en: (d) => (d.backend === 'windows_sandbox'
      ? 'Windows Sandbox refuses a `network` section: "only the established host connection is permitted".'
      : d.field === 'proxy'
        ? 'Hyperlight refuses `runtimeConfig.networkProxy` ("network proxy is not supported by the hyperlight backend"): the guest has no network.'
        : 'Hyperlight refuses a `network` section (`policy_validation`): the guest has no network.'),
    ja: (d) => (d.backend === 'windows_sandbox'
      ? 'Windows Sandbox は `network` セクションを拒否します。許されるのは、確立済みのホストとの接続だけです。'
      : d.field === 'proxy'
        ? 'Hyperlight は `runtimeConfig.networkProxy` を拒否します（"network proxy is not supported by the hyperlight backend"）。ゲストにはネットワークがありません。'
        : 'Hyperlight は `network` セクションを拒否します（`policy_validation`）。ゲストにはネットワークがありません。'),
  },
  'is-filesystem': {
    severity: 'error', evidence: 'docs',
    doc: 'docs/en/architecture/05-isolationsession.md#policy-limits',
    source: `${V}docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L225-L227`,
    en: () => 'IsolationSession rejects every `filesystem` path list, in a one-shot request and at every lifecycle phase: "The backend has no host-folder-sharing primitive, so there is nothing to honor." Remove the lists.',
    ja: () => 'IsolationSession は、1 回だけ実行するリクエストでも、ライフサイクルのどの段階でも、`filesystem` のパスのリストをすべて拒否します。ホストのフォルダーを共有するしくみがなく、守れるものがないためです。リストを削除してください。',
  },
  'is-network': {
    severity: 'error', evidence: 'docs',
    doc: 'docs/en/architecture/05-isolationsession.md#policy-limits',
    source: `${V}docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L229-L237`,
    en: (d) => ({
      missing: () => 'IsolationSession requires a `network` section with egress, ingress and host loopback all `allow`: the session\'s network is unrestricted and MXC cannot filter it, so the request must say so.',
      'not-allow': () => `IsolationSession accepts only \`allow\` for ${d.fields.map(code).join(', ')}, because it cannot filter the network.`,
      rules: () => 'IsolationSession accepts no egress rules and no proxy, because it cannot filter the network.',
    })[d.reason](),
    ja: (d) => ({
      missing: () => 'IsolationSession には、送信、受信、ホストのループバックのすべてを `allow` にした `network` セクションが必要です。セッションのネットワークは制限がなく、MXC には絞り込めないため、リクエストにそう書く必要があります。',
      'not-allow': () => `IsolationSession はネットワークを絞り込めないため、${d.fields.map(code).join('、')} には \`allow\` しか受け付けません。`,
      rules: () => 'IsolationSession はネットワークを絞り込めないため、送信のルールもプロキシも受け付けません。',
    })[d.reason](),
  },
  'network-after-provision': {
    severity: 'error', evidence: 'docs',
    doc: (d) => ({ wslc: 'docs/en/architecture/06-wslc.md#policy', microvm: 'docs/en/architecture/09-experimental-backends.md#microvm-nvx' })[d.backend]
      ?? 'docs/en/architecture/05-isolationsession.md#policy-limits',
    source: (d) => ({
      wslc: `${WSLC_POLICY}#L618-L630`,
      microvm: `${SDK}backends/nvx/policy.rs#L147-L154`,
    })[d.backend] ?? `${V}docs/development/architecture/backends/isolation-session/state-aware-typescript.md?plain=1#L56`,
    en: (d) => `${B(d)} fixes the network at provision and rejects ${d.proxy ? 'a proxy' : 'a `network` section'} in a later phase.${d.backend === 'wslc' ? ' The check is on presence: even `egress.default: "deny"` is rejected.' : ''}`,
    ja: (d) => `${BJ(d)} はネットワークを準備（provision）の段階で決め、後の段階の${d.proxy ? 'プロキシ' : ' `network` セクション'}を拒否します。${d.backend === 'wslc' ? '値ではなく、あるかどうかを見るため、`egress.default: "deny"` でも拒否されます。' : ''}`,
  },
  'lifecycle-refused': {
    severity: 'error', evidence: 'docs',
    doc: (d) => (d.backend === 'wslc' ? 'docs/en/architecture/06-wslc.md#policy' : 'docs/en/architecture/05-isolationsession.md#policy-limits'),
    source: (d) => (d.backend === 'isolation_session' ? `${V}docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L246-L252` : null),
    en: (d) => (d.field === 'preservePolicy'
      ? 'IsolationSession refuses `lifecycle.preservePolicy: true` in a one-shot request: it installs no filesystem or network policy that could be preserved.'
      : `${B(d)} accepts only \`lifecycle.destroyOnExit: true\` in a one-shot request, and rejects \`false\`. To keep the ${d.backend === 'wslc' ? 'container' : 'session'} between commands, use the lifecycle operations.`),
    ja: (d) => (d.field === 'preservePolicy'
      ? 'IsolationSession は、1 回だけ実行するリクエストの `lifecycle.preservePolicy: true` を拒否します。残せるファイルシステムやネットワークのポリシーを設定しないためです。'
      : `${BJ(d)} は、1 回だけ実行するリクエストでは \`lifecycle.destroyOnExit: true\` しか受け付けず、\`false\` を拒否します。コマンドの間で${d.backend === 'wslc' ? 'コンテナー' : 'セッション'}を保つには、ライフサイクルの操作を使ってください。`),
  },
  'wslc-target-os': {
    severity: 'error', evidence: 'docs',
    doc: 'docs/en/architecture/06-wslc.md#policy',
    source: `${POLICY}#L139`,
    en: (d) => `WSLc runs Linux containers only: \`wslc.targetOs\` must be \`linux\`, not ${code(d.value)}.`,
    ja: (d) => `WSLc が動かすのは Linux のコンテナーだけです。\`wslc.targetOs\` は ${code(d.value)} ではなく \`linux\` にしてください。`,
  },
  'ui-refused': {
    severity: 'error', evidence: 'docs',
    doc: (d) => ({ wslc: 'docs/en/architecture/06-wslc.md#policy', microvm: LAB.microvm })[d.backend] ?? 'docs/en/architecture/05-isolationsession.md#policy-limits',
    source: (d) => ({ wslc: `${WSLC_POLICY}#L79-L83`, microvm: `${SDK}backends/nvx/policy.rs#L187` })[d.backend]
      ?? `${V}docs/development/architecture/backends/isolation-session/oneshot.md?plain=1#L286-L298`,
    en: (d) => ({
      wslc: 'WSLc rejects any `ui` section, a full lockdown included: the check is on presence, not value. L200-03 saw it refused. Omit `ui`.',
      microvm: 'MicroVM (NVX) refuses a `ui` section ("NVX does not support UI policy"). Omit `ui`.',
    })[d.backend] ?? 'IsolationSession rejects a `ui` section, in a one-shot request and at every lifecycle phase: the session is a separate OS session, and no `ui` posture describes it truthfully. Omit `ui`.',
    ja: (d) => ({
      wslc: 'WSLc は、完全に閉じる設定も含めて、どんな `ui` セクションも拒否します。値ではなく、セクションがあるかどうかを見るためです。L200-03 でも拒否されました。`ui` を省いてください。',
      microvm: 'MicroVM（NVX）は `ui` セクションを拒否します（"NVX does not support UI policy"）。`ui` を省いてください。',
    })[d.backend] ?? 'IsolationSession は、1 回だけ実行するリクエストでも、ライフサイクルのどの段階でも、`ui` セクションを拒否します。セッションは別の OS のセッションで、それを正しく表す `ui` の設定がないためです。`ui` を省いてください。',
  },
  'ui-not-enforced': {
    severity: 'warning', evidence: 'run',
    doc: 'docs/en/08-security-model.md#where-a-request-does-less-than-it-seems',
    source: null,
    en: (d) => `${B(d)} does not restrict the UI, so the \`ui\` section does nothing. On 2026-12-21, Bubblewrap and Hyperlight ran a request with the section just as they ran it without.`,
    ja: (d) => `${BJ(d)} は UI を制限しないため、\`ui\` セクションは何もしません。2026-12-21 には、Bubblewrap と Hyperlight が、このセクションのあるリクエストを、ないときと同じように実行しました。`,
  },
  'ui-unrestricted': {
    severity: 'note', evidence: 'docs',
    doc: (d) => (d.backend === 'wslc' ? 'docs/en/architecture/06-wslc.md#policy' : 'docs/en/08-security-model.md#where-a-request-does-less-than-it-seems'),
    source: (d) => (d.backend === 'wslc' ? `${WSLC_POLICY}#L79-L83` : `${V}docs/development/architecture/backends/isolation-session/state-aware-rust.md?plain=1#L271`),
    en: (d) => (d.backend === 'wslc'
      ? 'On WSLc, omitting the `ui` section "is accepted but applies no restriction — it is not the lockdown the schema\'s default implies."'
      : 'On IsolationSession, "An omitted `ui` is accepted, and applies no restriction." The workload keeps its own UI capabilities in its separate session.'),
    ja: (d) => (d.backend === 'wslc'
      ? 'WSLc では、`ui` を省くと受け付けられますが、制限は何もかかりません。スキーマの既定が意味する、すべてを閉じた状態にはなりません。'
      : 'IsolationSession では、`ui` を省くと受け付けられ、制限は何もかかりません。ワークロードは、別のセッションの中で自分の UI の機能を使えます。'),
  },
  'pc-ui-blocks-program': {
    severity: 'warning', evidence: 'run',
    doc: 'workshops/L200-03-ui-policy/README.md#3-run-uiprobe-with-no-ui-section',
    source: `${SDK}backends/process_container/common/launch_diagnostics.rs#L234-L245`,
    en: (d) => `${code(d.program)} imports \`user32.dll\`. With \`ui.disable\` not set to \`false\`, such programs failed to start with \`0xC0000142\` (\`STATUS_DLL_INIT_FAILED\`) in L200-03, while \`cmd.exe\` ran. To run it, set \`ui.disable: false\`.`,
    ja: (d) => `${code(d.program)} は \`user32.dll\` を読み込みます。\`ui.disable\` を \`false\` にしていないと、L200-03 ではこうしたプログラムが \`0xC0000142\`（\`STATUS_DLL_INIT_FAILED\`）で起動できませんでした（\`cmd.exe\` は動きました）。実行するには \`ui.disable: false\` にしてください。`,
  },
  'capture-allow': {
    severity: 'warning', evidence: 'run',
    doc: ['docs/en/architecture/11-learning-mode-internals.md#two-capabilities-two-modes', 'docs/en/08-security-model.md#where-a-request-does-less-than-it-seems'],
    source: 'https://learn.microsoft.com/en-us/windows/apps/develop/mxc/learning-mode#allow-and-record-evaluate-existing-workloads-before-you-create-a-policy',
    en: () => '`captureDenials.mode: "allow"` turns off deny-by-default for the whole run: every access is allowed and only recorded, with a security warning. Use it only to observe a workload that you trust. Learn: "Don\'t expose allow-and-record Learning Mode as an agent-callable production tool."',
    ja: () => '`captureDenials.mode: "allow"` は、実行の間ずっと既定の拒否を止めます。すべてのアクセスが許可されて記録だけが残り、セキュリティの警告が出ます。信頼できるワークロードを観察するときだけ使ってください。Learn は、許可して記録する Learning Mode を、エージェントが呼べる本番のツールとして公開しないよう求めています。',
  },
  'learning-mode-record': {
    severity: 'note', evidence: 'docs',
    doc: 'docs/en/08-security-model.md#results-and-records',
    source: `${V}docs/learning-mode.md?plain=1#L605-L606`,
    en: () => 'Learning Mode writes records of the accesses that it saw. A retained trace "can contain sensitive resource paths and identifiers": check the records before you share them.',
    ja: () => 'Learning Mode は、見たアクセスの記録を書き出します。残したトレースには機密性のあるリソースのパスや識別子が含まれることがあるため、共有する前に記録を確かめてください。',
  },
  'seatbelt-profile-override': {
    severity: 'warning', evidence: 'docs',
    doc: 'docs/en/architecture/08-macos-backend.md#profileoverride',
    source: `${POLICY}#L141-L143`,
    en: () => '`seatbelt.profileOverride` replaces the generated profile: the request\'s `filesystem`, `network` and `ui` are not added to it, so the override alone decides what the workload can do.',
    ja: () => '`seatbelt.profileOverride` は生成されるプロファイルを置き換えます。リクエストの `filesystem`、`network`、`ui` は加わらないため、ワークロードにできることは、置き換えたプロファイルだけで決まります。',
  },
};

// ---------- Context ----------

/**
 * Resolves what a request targets. `os` is the option, else the system that the named backend
 * runs on, else the host. In a one-shot request, `process` and an omitted containment resolve
 * to the OS's native backend. Lifecycle files after provision name no backend: pass `backend`.
 */
export function resolveContext(request, options = {}) {
  const written = typeof request?.containment === 'string' ? request.containment : undefined;
  const named = written ?? options.backend;
  const canonical = named === undefined ? undefined : (ALIASES[named] ?? named);
  const inferredOs = OS_OF[canonical];
  const os = options.os ?? inferredOs ?? options.hostOs ?? null;
  const phase = options.phase ?? null;
  let backend = canonical ?? null;
  if (canonical === 'process' || (canonical === undefined && phase === null)) backend = os ? NATIVE[os] : null;
  return {
    os,
    osFrom: options.os ? 'option' : inferredOs ? 'backend' : options.hostOs ? 'host' : null,
    backend,
    named: canonical ?? null,
    backendFrom: written ? 'request' : options.backend ? 'option' : null,
    phase,
  };
}

// ---------- Checks ----------

const STRICTEST = new Set(['bubblewrap', 'lxc', 'wslc', 'seatbelt']);
// Backends that refuse a denied path overlapping a grant in either direction.
const OVERLAP_BOTH_WAYS = new Set(['windows_sandbox', 'hyperlight']);

function fsEntries(r) {
  const out = [];
  for (const list of LISTS) {
    const values = r.filesystem?.[list];
    if (!Array.isArray(values)) continue;
    values.forEach((value, i) => {
      if (typeof value === 'string') out.push({ list, value, at: `filesystem.${list}[${i}]` });
    });
  }
  return out;
}

function checkContract(r, ctx, add) {
  const oldName = ['appcontainer', 'macos_sandbox'].includes(r.containment);
  if (r.version === '0.9.0-alpha' || oldName) add('old-contract', oldName ? 'containment' : 'version', { containment: oldName ? r.containment : undefined });
  if (r.version === '1.1.0-alpha') add('dev-contract', 'version', {});
  if (EXPERIMENTAL.has(ctx.named)) add('experimental-backend', 'containment', { backend: ctx.named });
  if (OS_OF[ctx.named] && ctx.osFrom === 'option' && OS_OF[ctx.named] !== ctx.os) {
    const seen = (ctx.os === 'windows' && ctx.named === 'bubblewrap') || (ctx.os === 'linux' && ctx.named === 'processcontainer');
    add('backend-not-on-os', 'containment', { backend: ctx.named, os: ctx.os, ...(seen ? {} : { evidence: 'source' }) });
  }
  if (r.fallback && typeof r.fallback === 'object' && Object.hasOwn(r.fallback, 'allowDaclMutation')) add('fallback-ignored', 'fallback.allowDaclMutation', {});
  if (ctx.phase === null && ctx.backend) {
    const allowed = SECTION[ctx.backend] ?? null;
    const extras = COUNTED_SECTIONS.filter((s) => r[s] !== undefined && s !== allowed);
    if (extras.length > 0) add('other-backend-section', extras[0], { backend: ctx.backend, sections: extras, allowed });
  }
}

function checkFilesystem(r, ctx, add, options) {
  const { backend: b, os } = ctx;
  const entries = fsEntries(r);
  const enumerate = (Array.isArray(r.processContainer?.filesystem?.enumeratePaths) ? r.processContainer.filesystem.enumeratePaths : [])
    .map((value, i) => ({ list: 'enumeratePaths', value, at: `processContainer.filesystem.enumeratePaths[${i}]` }))
    .filter((e) => typeof e.value === 'string');

  if (b === 'processcontainer') {
    for (const e of [...entries, ...enumerate]) {
      if (!isWindowsFullyQualified(e.value)) add('pc-path-not-fully-qualified', e.at, { value: e.value, variable: HAS_VARIABLE.test(e.value) });
    }
    if (r.processContainer?.leastPrivilege === true) add('pc-least-privilege', 'processContainer.leastPrivilege', {});
  }
  if (b === 'microvm') {
    for (const e of entries) if (!isWindowsFullyQualified(e.value)) add('microvm-path-not-absolute', e.at, { value: e.value });
  }
  if (b === 'bubblewrap' || b === 'lxc') {
    for (const e of entries) if (e.value.split('/').includes('..')) add('dotdot-segment', e.at, { value: e.value, backend: b });
  }
  if (b === 'bubblewrap') {
    for (const e of entries) if (!e.value.startsWith('/')) add('relative-path', e.at, { value: e.value, kind: 'bubblewrap' });
  }
  if (b === 'windows_sandbox') {
    for (const e of entries) {
      if (isWindowsFullyQualified(e.value)) continue;
      add('relative-path', e.at, e.list === 'deniedPaths'
        ? { value: e.value, kind: 'windows_sandbox-denied', severity: 'error', evidence: 'source' }
        : { value: e.value, kind: 'windows_sandbox', evidence: 'run' });
    }
  }
  if (!os) return;

  const keyed = entries.filter((e) => isAbsolute(e.value, os)).map((e) => ({ ...e, key: normalizePath(e.value, os) }));
  const ro = keyed.filter((e) => e.list === 'readonlyPaths');
  const rw = keyed.filter((e) => e.list === 'readwritePaths');
  const denied = keyed.filter((e) => e.list === 'deniedPaths');
  const grants = [...ro, ...rw];
  // The request parser compares the strings as written and keeps only the entry in the
  // strictest list (config_parser.rs L1142-L1209). Other spellings of one folder reach the backend.
  const sameString = (e, list) => entries.find((x) => x.list === list && x.value === e.value);
  const deniedString = (e) => sameString(e, 'deniedPaths');
  const enumerateStrings = new Set(enumerate.map((e) => e.value));
  const dropped = (g) => Boolean(deniedString(g)) || enumerateStrings.has(g.value)
    || (g.list === 'readwritePaths' && Boolean(sameString(g, 'readonlyPaths')));
  // The grants that reach the backend.
  const seen = grants.filter((g) => !dropped(g));

  for (const e of rw) {
    const twin = sameString(e, 'readonlyPaths') ?? ro.find((x) => x.key === e.key);
    if (!twin || deniedString(e)) continue;
    const kind = twin.value === e.value ? 'parser' : b === 'windows_sandbox' ? b : STRICTEST.has(b) ? 'strictest' : 'other';
    const over = {
      parser: { evidence: 'run', source: `${CONFIG_PARSER}#L1166-L1172` },
      windows_sandbox: {
        severity: 'error', evidence: 'run', source: `${SDK}backends/windows_sandbox/lifecycle/policy.rs#L128-L134`,
        doc: ['docs/en/architecture/03-policy-model.md#overlapping-paths', LAB.windows_sandbox],
      },
      other: { evidence: 'source', source: `${CONFIG_PARSER}#L1142-L1209` },
    }[kind] ?? {};
    add('same-path-ro-rw', e.at, { value: e.value, other: twin.value, backend: b, kind, ...over });
  }
  if (b === 'processcontainer') {
    for (const e of [...rw, ...ro]) {
      if (!deniedString(e) && enumerate.some((x) => x.value === e.value)) add('same-path-enumerate', e.at, { value: e.value, list: e.list });
    }
  }
  const enumerateKeyed = b === 'processcontainer' ? enumerate.map((e) => ({ ...e, key: normalizePath(e.value, os) })) : [];
  for (const e of denied) {
    const same = [...grants, ...enumerateKeyed].find((g) => g.value === e.value);
    if (same) {
      const lines = { readwritePaths: 'L1151-L1157', readonlyPaths: 'L1178-L1184', enumeratePaths: 'L1198-L1205' }[same.list];
      const list = same.list === 'enumeratePaths' ? 'processContainer.filesystem.enumeratePaths' : same.list;
      add('same-path-denied-and-granted', e.at, { value: e.value, list, backend: b, kind: 'parser', evidence: 'source', source: `${CONFIG_PARSER}#${lines}` });
      continue;
    }
    if (OVERLAP_BOTH_WAYS.has(b)) continue;
    const twin = grants.find((g) => g.key === e.key);
    if (!twin) continue;
    const kind = b === 'processcontainer' && twin.list === 'readwritePaths' ? 'pc-rw' : STRICTEST.has(b) ? 'strictest' : 'other';
    add('same-path-denied-and-granted', e.at, { value: e.value, other: twin.value, list: twin.list, backend: b, kind });
  }

  if (b === 'windows_sandbox') {
    for (const inner of seen) {
      const outer = seen.find((g) => isBelow(inner.key, g.key, os));
      if (outer) add('nested-grants', inner.at, { backend: b, inner: inner.value, outer: outer.value });
    }
  }
  if (b === 'microvm') {
    for (const inner of ro) {
      const outer = rw.find((g) => isBelow(inner.key, g.key, os));
      if (outer) add('nested-grants', inner.at, { backend: b, inner: inner.value, outer: outer.value });
    }
  }
  if (OVERLAP_BOTH_WAYS.has(b) || b === 'wslc') {
    for (const d of denied) {
      for (const g of seen) {
        const relation = d.key === g.key ? 'same' : isBelow(d.key, g.key, os) ? 'inside' : isBelow(g.key, d.key, os) ? 'contains' : null;
        if (!relation || (b === 'wslc' && relation !== 'inside')) continue;
        const evidence = b === 'wslc' ? 'dry-run' : relation === 'inside' ? 'run' : 'source';
        add('denied-overlaps-grant', d.at, { backend: b, relation, denied: d.value, granted: g.value, evidence });
        break;
      }
    }
  }
  if (b === 'windows_sandbox' && denied.length > 0) add('wsb-denied-best-effort', 'filesystem.deniedPaths', {});

  for (const g of seen) {
    const kind = classifyGrant(g.value, os);
    if (['root', 'profiles', 'profile'].includes(kind) || (kind === 'os' && g.list === 'readwritePaths')) {
      add('broad-grant', g.at, { value: g.value, list: g.list, kind });
    }
  }

  if (os === 'windows') {
    // The request parser probes these three lists on the host (config_parser.rs L1211-L1226).
    for (const e of keyed) {
      const s = e.value.replace(/\//g, '\\');
      if (/^\\\\(?![?.]\\)/.test(s) || /^\\\\\?\\UNC\\/i.test(s)) {
        add('unc-path', e.at, { value: e.value, ...(b === 'processcontainer' ? {} : { evidence: 'source' }) });
      }
    }
  }

  if (typeof options.pathKind !== 'function') return;
  for (const g of seen) {
    const found = options.pathKind(g.value);
    if (found === 'file' && b === 'windows_sandbox') add('grant-is-file', g.at, { value: g.value });
    if (found !== 'missing') continue;
    const kind = ['bubblewrap', 'windows_sandbox', 'microvm'].includes(b) ? b : null;
    const over = {
      bubblewrap: { doc: 'docs/en/10-troubleshooting.md#linux-hosts' },
      windows_sandbox: { doc: LAB.windows_sandbox, source: `${SDK}backends/windows_sandbox/lifecycle/policy.rs#L110-L115` },
      microvm: { doc: LAB.microvm, source: null },
    }[kind];
    add('missing-path', g.at, { value: g.value, list: g.list, kind, ...(over ? { severity: 'error', evidence: 'run', ...over } : {}) });
  }
  if (b === 'bubblewrap') {
    for (const d of denied) {
      if (options.pathKind(d.value) !== 'missing') continue;
      const parent = ro.find((g) => isBelow(d.key, g.key, os));
      if (!parent) continue;
      add('missing-path', d.at, {
        value: d.value, list: d.list, kind: 'bubblewrap-denied', parent: parent.value, evidence: 'run',
        doc: ['docs/en/architecture/07-linux-backends.md#filesystem-policy-as-mounts', 'docs/en/10-troubleshooting.md#linux-hosts'],
        source: `${SDK}backends/bubblewrap/common/missing_denials.rs#L147-L162`,
      });
    }
  }
}

function checkCwd(r, ctx, add, options) {
  const { backend: b, os } = ctx;
  const proc = r.process;
  if (!proc || typeof proc !== 'object') return;
  const cwd = proc.cwd;
  const entries = os ? fsEntries(r).filter((e) => isAbsolute(e.value, os)) : [];
  const grants = entries.filter((e) => e.list !== 'deniedPaths').map((e) => normalizePath(e.value, os));
  const denied = entries.filter((e) => e.list === 'deniedPaths');

  if (typeof cwd === 'string') {
    if (b === 'hyperlight') return add('hyperlight-cwd', 'process.cwd', {});
    if (b === 'microvm') return cwd.startsWith('/') ? undefined : add('microvm-cwd-guest-path', 'process.cwd', { cwd });
    if (b === 'processcontainer') {
      const reason = !isWindowsFullyQualified(cwd) ? 'relative'
        : HAS_VARIABLE.test(cwd) ? 'variable'
          : options.pathKind?.(cwd) === 'missing' ? 'missing' : null;
      if (reason) return add('pc-cwd-unusable', 'process.cwd', { reason });
    } else if ((b === 'bubblewrap' || b === 'seatbelt') && cwd.startsWith('/') && options.pathKind?.(cwd) === 'missing') {
      add('cwd-missing', 'process.cwd', { cwd });
    }
    if (['processcontainer', 'bubblewrap', 'seatbelt'].includes(b) && isAbsolute(cwd, os)) {
      const key = normalizePath(cwd, os);
      const deny = denied.find((d) => {
        const k = normalizePath(d.value, os);
        return k === key || isBelow(key, k, os);
      });
      const granted = grants.some((g) => g === key || isBelow(key, g, os));
      const readable = (b === 'bubblewrap' && BWRAP_BASELINE.test(key)) || (b === 'processcontainer' && /^[a-z]:\\windows(?:\\|$)/.test(key));
      if (deny) add('cwd-not-granted', 'process.cwd', { cwd, denied: deny.value });
      else if (!granted && !readable) add('cwd-not-granted', 'process.cwd', { cwd });
    }
    return undefined;
  }
  if (ctx.phase !== null || typeof proc.commandLine !== 'string') return undefined;
  if (b === 'processcontainer') {
    if (grants.length > 0) return add('cwd-omitted', 'process.cwd', { kind: 'pc' });
    const program = programStartedByCmd(proc.commandLine);
    if (program) add('cwd-omitted', 'process.cwd', { kind: 'pc-no-grant', program, severity: 'warning', evidence: 'run' });
  } else if (b === 'bubblewrap') {
    add('cwd-omitted', 'process.cwd', { kind: 'bubblewrap' });
  }
  return undefined;
}

function checkEnv(r, ctx, add) {
  const b = ctx.backend;
  const proc = r.process;
  if (!proc || typeof proc !== 'object') return;
  const env = Array.isArray(proc.env) ? proc.env.filter((e) => typeof e === 'string') : null;
  const inherit = proc.inheritDefaultEnv === true;
  if (env) {
    const names = env.map((entry) => entry.split('=')[0]);
    if (b === 'processcontainer' && !inherit) {
      const missing = ['SYSTEMROOT', 'LOCALAPPDATA'].filter((n) => !names.some((x) => x.toUpperCase() === n));
      if (missing.length > 0) add('pc-env-required', 'process.env', { missing });
    }
    if ((b === 'isolation_session' || b === 'microvm') && !inherit) {
      add('env-needs-inherit', 'process.env', { backend: b, ...(b === 'microvm' ? { evidence: 'run' } : {}) });
    }
    if ((b === 'windows_sandbox' || b === 'hyperlight') && env.length > 0) add('env-not-delivered', 'process.env', { backend: b });
    env.forEach((entry, i) => {
      const name = entry.split('=')[0];
      if (b === 'microvm' && ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY'].includes(name.toUpperCase())) add('microvm-proxy-env', `process.env[${i}]`, { name });
      if (looksLikeSecretName(name)) add('env-secret-name', `process.env[${i}]`, { name });
      if (holdsGitHubToken(entry.slice(name.length + 1))) add('token-in-request', `process.env[${i}]`, { where: 'env' });
    });
  }
  if (typeof proc.commandLine === 'string' && holdsGitHubToken(proc.commandLine)) add('token-in-request', 'process.commandLine', { where: 'commandLine' });
}

function checkTime(r, ctx, add) {
  const proc = r.process;
  if (!proc || typeof proc.commandLine !== 'string') return;
  if (ctx.phase !== null && ctx.phase !== 'exec') return;
  if (proc.timeout === undefined || proc.timeout === 0) add('no-timeout', 'process.timeout', { zero: proc.timeout === 0 });
  if (ctx.backend === 'microvm' && typeof proc.timeout === 'number' && proc.timeout > 3600000) add('microvm-timeout-max', 'process.timeout', {});
}

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map((k) => [k, sortKeys(value[k])]));
  return value;
}

/** The first refusal of WSLc's own proxy checks (policy.rs L247-L301), or null. */
function wslcProxyProblem(proxy) {
  if (proxy.port === 53) return 'port-53';
  const host = proxy.host.replace(/^\[|\]$/g, '');
  if (isIPv6(host)) return 'ipv6';
  const ipv4 = isIPv4(host) ? host : host.toLowerCase() === 'localhost' ? '127.0.0.1' : null;
  if (ipv4 && ipv4 !== '127.0.0.1' && (ipv4.startsWith('127.') || ipv4 === '0.0.0.0')) return 'loopback';
  if (ipv4 && proxy.scheme === 'https') return 'https';
  return null;
}

function checkNetwork(r, ctx, add) {
  const b = ctx.backend;
  const net = r.network && typeof r.network === 'object' && !Array.isArray(r.network) ? r.network : undefined;
  const egress = net?.egress && typeof net.egress === 'object' ? net.egress : undefined;
  const ingress = net?.ingress && typeof net.ingress === 'object' ? net.ingress : undefined;
  const rules = (list) => (Array.isArray(egress?.[list]) ? egress[list] : []);
  const hasRules = rules('allow').length > 0 || rules('deny').length > 0;
  const hasProxy = typeof r.runtimeConfig?.networkProxy === 'string';
  const peer = r.processContainer?.network?.allowedProxyPeer;
  const created = ctx.phase === null || ctx.phase === 'provision';

  for (const list of ['allow', 'deny']) {
    rules(list).forEach((rule, i) => {
      const at = `network.egress.${list}[${i}]`;
      (Array.isArray(rule?.to) ? rule.to : []).forEach((to, j) => {
        const parsed = parseCidr(to?.cidr);
        if (!parsed.ok) add('cidr-invalid', `${at}.to[${j}].cidr`, { value: String(to?.cidr), reason: parsed.reason, network: parsed.network });
        (Array.isArray(to?.except) ? to.except : []).forEach((ex, k) => {
          const inner = parseCidr(ex);
          if (!inner.ok) add('cidr-invalid', `${at}.to[${j}].except[${k}]`, { value: String(ex), reason: inner.reason, network: inner.network });
          else if (parsed.ok && !cidrContains(parsed, inner)) add('except-outside-cidr', `${at}.to[${j}].except[${k}]`, { except: ex, cidr: to.cidr });
        });
      });
      (Array.isArray(rule?.ports) ? rule.ports : []).forEach((p, j) => {
        if (!p || typeof p !== 'object') return;
        const pat = `${at}.ports[${j}]`;
        if (p.endPort !== undefined && p.port === undefined) add('port-range', `${pat}.endPort`, { reason: 'no-port' });
        else if (typeof p.port === 'number' && typeof p.endPort === 'number' && p.endPort < p.port) add('port-range', `${pat}.endPort`, { reason: 'reversed', port: p.port, endPort: p.endPort });
        if (p.protocol === 'icmp' && (p.port !== undefined || p.endPort !== undefined)) add('icmp-with-port', pat, {});
      });
    });
  }
  const denyRules = new Set(rules('deny').map((rule) => JSON.stringify(sortKeys(rule))));
  rules('allow').forEach((rule, i) => {
    if (denyRules.has(JSON.stringify(sortKeys(rule)))) add('rule-in-allow-and-deny', `network.egress.allow[${i}]`, {});
  });

  if (!b) return;
  if (!created && ['wslc', 'microvm', 'isolation_session'].includes(b)) {
    if (egress !== undefined || ingress !== undefined) add('network-after-provision', 'network', { backend: b });
    if (b === 'microvm' && hasProxy) add('network-after-provision', 'runtimeConfig.networkProxy', { backend: b, proxy: true });
  }
  if (b === 'windows_sandbox' || b === 'hyperlight') {
    if (r.network !== undefined) add('network-refused', 'network', { backend: b });
    if (b === 'hyperlight' && hasProxy) add('network-refused', 'runtimeConfig.networkProxy', { backend: b, field: 'proxy', evidence: 'source' });
    return;
  }
  if (b === 'isolation_session') {
    if (!created) return;
    if (!net || Object.keys(net).length === 0) {
      add('is-network', 'network', { reason: 'missing' });
    } else {
      const fields = [['egress.default', egress?.default], ['ingress.default', ingress?.default], ['ingress.hostLoopback', ingress?.hostLoopback]]
        .filter(([, value]) => value !== 'allow').map(([name]) => `network.${name}`);
      if (fields.length > 0) add('is-network', 'network', { reason: 'not-allow', fields });
    }
    if (hasRules || hasProxy) add('is-network', hasRules ? 'network.egress' : 'runtimeConfig.networkProxy', { reason: 'rules' });
    return;
  }

  let proxy = null;
  if (hasProxy) {
    const parsed = parseProxy(r.runtimeConfig.networkProxy);
    if (parsed.ok) proxy = parsed;
    else add('proxy-url', 'runtimeConfig.networkProxy', { reason: parsed.reason, scheme: parsed.scheme });
  }
  const at = 'runtimeConfig.networkProxy';
  if (proxy && b !== 'wslc' && !isCanonicalLoopback(proxy.host)) add('proxy-loopback-only', at, { host: proxy.host });
  if (proxy?.credentials) {
    if (b === 'bubblewrap') add('proxy-credentials', at, { backend: b });
    else if (b === 'lxc') add('proxy-credentials', at, { backend: b, evidence: 'source' });
    else if (b === 'wslc' && Array.isArray(r.process?.env) && r.process.inheritDefaultEnv !== true) add('proxy-credentials', at, { backend: b, evidence: 'source' });
  }
  if (proxy && b === 'bubblewrap' && proxy.host.replace(/^\[|\]$/g, '') === '::1') add('bwrap-proxy-ipv6', at, {});

  if (proxy && b === 'wslc') {
    const bridged = egress?.default === 'allow' && !hasRules && ingress?.default === 'allow' && ingress?.hostLoopback === 'allow';
    if (bridged) {
      add('proxy-not-enforced', at, {});
    } else if (hasRules) {
      add('proxy-with-direct-rules', 'network.egress', { kind: 'wslc-rules', evidence: 'source' });
    } else if (egress?.default === 'allow') {
      add('proxy-with-direct-rules', 'network.egress.default', { kind: 'wslc-allow', evidence: 'source' });
    } else {
      const reason = wslcProxyProblem(proxy);
      if (reason) add('wslc-proxy-address', at, { reason, host: proxy.host });
    }
  } else if (proxy && egress && (egress.default === 'allow' || hasRules)) {
    add('proxy-with-direct-rules', 'network.egress', {});
  }
  if (b === 'microvm' && created) {
    if (proxy && (proxy.port === 53 || proxy.port === 0)) add('microvm-proxy', at, { reason: 'port', port: proxy.port, ...(proxy.port === 0 ? { evidence: 'docs' } : {}) });
    else if (proxy && !net) add('microvm-proxy', at, { reason: 'alone' });
    rules('allow').forEach((rule, i) => {
      const ports = Array.isArray(rule?.ports) ? rule.ports : [];
      if (ports.length > 0 && ports.every((p) => p?.protocol === 'icmp')) add('microvm-icmp', `network.egress.allow[${i}]`, {});
    });
  }

  if (b === 'processcontainer') {
    const peerAt = 'processContainer.network.allowedProxyPeer';
    const hasPeer = typeof peer === 'string';
    if (hasPeer && peer.trim() === '') add('proxy-peer', peerAt, { reason: 'blank', evidence: 'source', source: `${NP}#L154-L164` });
    else if (hasPeer && peer.toLowerCase() === 'mxc-loopback') add('proxy-peer', peerAt, { reason: 'reserved' });
    else if (hasPeer && !hasProxy) add('proxy-peer', peerAt, { reason: 'no-proxy' });
    if (proxy) {
      if (ingress?.default !== 'allow') add('pc-proxy-ingress', 'network.ingress.default', { noNetwork: !net });
      else if (hasPeer && ingress.hostLoopback === 'allow') add('pc-proxy-host-loopback', 'network.ingress.hostLoopback', { peer: true });
      else if (!hasPeer && ingress.hostLoopback !== 'allow') add('pc-proxy-host-loopback', 'network.ingress.hostLoopback', { peer: false });
      if (!hasPeer) add('pc-proxy-no-identity', at, {});
    } else if (!hasProxy && ingress?.default === 'allow') {
      add('pc-private-network-both-ways', 'network.ingress.default', {});
    }
  }
  if (b === 'bubblewrap') {
    if (ingress?.default === 'allow') add('bwrap-ingress', 'network.ingress.default', { field: 'default' });
    if (ingress?.hostLoopback === 'allow') add('bwrap-ingress', 'network.ingress.hostLoopback', { field: 'hostLoopback' });
  }
  if (b === 'seatbelt' && ingress?.hostLoopback === 'allow') add('seatbelt-host-loopback', 'network.ingress.hostLoopback', {});
  if (created && egress?.default === undefined) add('egress-default-not-written', 'network.egress.default', {});
}

function checkBackendSections(r, ctx, add) {
  const b = ctx.backend;
  if (!b) return;
  const oneShot = ctx.phase === null;
  const created = oneShot || ctx.phase === 'provision';

  if (b === 'isolation_session' && fsEntries(r).length > 0) add('is-filesystem', 'filesystem', {});

  const lifecycle = r.lifecycle && typeof r.lifecycle === 'object' ? r.lifecycle : undefined;
  if (oneShot && lifecycle && (b === 'isolation_session' || b === 'wslc')) {
    if (lifecycle.destroyOnExit === false) add('lifecycle-refused', 'lifecycle.destroyOnExit', { backend: b, field: 'destroyOnExit' });
    if (b === 'isolation_session' && lifecycle.preservePolicy === true) add('lifecycle-refused', 'lifecycle.preservePolicy', { backend: b, field: 'preservePolicy' });
  }
  if (b === 'wslc' && typeof r.wslc?.targetOs === 'string' && r.wslc.targetOs !== 'linux') add('wslc-target-os', 'wslc.targetOs', { value: r.wslc.targetOs });

  if (r.ui !== undefined) {
    if (['wslc', 'microvm', 'isolation_session'].includes(b)) add('ui-refused', 'ui', { backend: b, ...(b === 'isolation_session' ? {} : { evidence: 'run' }) });
    else if (['bubblewrap', 'lxc', 'hyperlight'].includes(b)) add('ui-not-enforced', 'ui', { backend: b, ...(b === 'lxc' ? { evidence: 'docs' } : {}) });
  } else if (created && (b === 'isolation_session' || b === 'wslc')) {
    add('ui-unrestricted', 'ui', { backend: b });
  }
  if (b === 'processcontainer' && typeof r.process?.commandLine === 'string' && r.ui?.disable !== false) {
    for (const program of programsIn(r.process.commandLine)) add('pc-ui-blocks-program', 'process.commandLine', { program });
  }

  for (const section of ['processContainer', 'seatbelt']) {
    const capture = r[section]?.captureDenials;
    if (!capture || typeof capture !== 'object') continue;
    if (capture.mode === 'allow') add('capture-allow', `${section}.captureDenials.mode`, section === 'seatbelt' ? { evidence: 'docs' } : {});
    add('learning-mode-record', `${section}.captureDenials`, {});
  }
  if (r.processContainer?.learningMode === true) add('learning-mode-record', 'processContainer.learningMode', {});
  if (b === 'seatbelt' && typeof r.seatbelt?.profileOverride === 'string') add('seatbelt-profile-override', 'seatbelt.profileOverride', {});
}

// ---------- lint() ----------

const ORDER = { error: 0, warning: 1, note: 2 };

function pick(value, data) {
  return typeof value === 'function' ? value(data) : value;
}

/**
 * Checks one parsed request. Options: os, backend, phase (null for one-shot), hostOs,
 * lang ('en' or 'ja'), and pathKind(path) => 'dir' | 'file' | 'missing' | undefined, which the
 * caller supplies only when the request targets the host it runs on.
 * Returns { context, findings }, errors first, then warnings, then notes.
 */
export function lint(request, options = {}) {
  const lang = options.lang === 'ja' ? 'ja' : 'en';
  const context = resolveContext(request, options);
  const raw = [];
  const add = (id, at, data = {}) => {
    if (!RULES[id]) throw new Error(`unknown rule ${id}`);
    raw.push({ id, at, data });
  };
  if (request && typeof request === 'object' && !Array.isArray(request)) {
    checkContract(request, context, add);
    if (!raw.some((f) => f.id === 'backend-not-on-os')) {
      checkFilesystem(request, context, add, options);
      checkCwd(request, context, add, options);
      checkEnv(request, context, add);
      checkTime(request, context, add);
      checkNetwork(request, context, add);
      checkBackendSections(request, context, add);
    }
  }
  const findings = raw.map(({ id, at, data }, index) => {
    const rule = RULES[id];
    const has = (key) => Object.hasOwn(data, key);
    return {
      id,
      severity: has('severity') ? data.severity : rule.severity,
      evidence: has('evidence') ? data.evidence : rule.evidence,
      at,
      message: pick(rule[lang], data),
      docs: [has('doc') ? data.doc : pick(rule.doc, data)].flat().filter(Boolean).map((doc) => docLink(doc, lang)),
      source: (has('source') ? data.source : pick(rule.source, data)) ?? null,
      index,
    };
  });
  findings.sort((a, c) => ORDER[a.severity] - ORDER[c.severity] || a.index - c.index);
  return { context, findings: findings.map(({ index, ...finding }) => finding) };
}
