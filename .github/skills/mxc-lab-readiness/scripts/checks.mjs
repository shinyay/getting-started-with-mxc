// mxc-lab-readiness: the checks, with their messages in English and Japanese.
// A check reads the facts of host-facts.mjs and returns items, each with a state:
// ok, warn, unknown, missing, or na when the check does not apply to this OS.
// A missing item makes a lab or a language need setup; unknown asks the reader to check;
// warn never changes a result.

import { compareVersions, MXC_VERSION } from './host-facts.mjs';

export const STATES = ['na', 'ok', 'warn', 'unknown', 'missing'];
export const worst = (states) => states.reduce((a, b) => (STATES.indexOf(b) > STATES.indexOf(a) ? b : a), 'na');

// 05 Setup, step 1 (docs/en/05-setup.md L42-L47), from os-version-support.md L7-L12 of MXC v1.3.0.
export const MIN_BUILDS = [
  { release: '24H2', build: 26100, processcontainer: 9278, isolationsession: 9550 },
  { release: '25H2', build: 26200, processcontainer: 9278, isolationsession: 9550 },
  { release: '26H2', build: 26300, processcontainer: 9550, isolationsession: 9550 },
  { release: '26H1', build: 28000, processcontainer: 2804, isolationsession: 3086 },
];

// Pages to read when a check fails: [English, Japanese]. `lab:<ID>` means the prerequisites of a lab.
export const DOCS = {
  'setup-windows': ['docs/en/05-setup.md#windows', 'docs/ja/05-setup.md#windows'],
  'setup-linux': ['docs/en/05-setup.md#linux', 'docs/ja/05-setup.md#linux'],
  'setup-sdk': ['docs/en/05-setup.md#step-2-install-an-sdk', 'docs/ja/05-setup.md#手順-2sdk-を入れる'],
  'setup-ts-linux': ['docs/en/05-setup.md#typescript-on-linux-install-the-c-build-tools-first', 'docs/ja/05-setup.md#linux-の-typescript先に-c-のビルドツールを入れる'],
  'setup-rust-linux': ['docs/en/05-setup.md#rust-on-linux-install-openssl-first', 'docs/ja/05-setup.md#linux-の-rust先に-openssl-を入れる'],
  'setup-executors': ['docs/en/05-setup.md#step-3-get-the-executors', 'docs/ja/05-setup.md#手順-3実行ツールを入手する'],
  'setup-probe': ['docs/en/05-setup.md#step-4-check-that-mxc-runs', 'docs/ja/05-setup.md#手順-4mxc-が動くことを確かめる'],
  'arch-isolationsession': ['docs/en/architecture/05-isolationsession.md#when-it-is-available', 'docs/ja/architecture/05-isolationsession.md#使える条件'],
  'arch-capture': ['docs/en/architecture/11-learning-mode-internals.md#what-native-capture-needs', 'docs/ja/architecture/11-learning-mode-internals.md#ネイティブのキャプチャに必要なもの'],
  'troubleshooting-linux': ['docs/en/10-troubleshooting.md#linux-hosts', 'docs/ja/10-troubleshooting.md#linux-のホスト'],
  'copilot-install': ['https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/install-copilot-cli', 'https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/install-copilot-cli'],
  'copilot-sandbox-key': ['https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox', 'https://docs.github.com/en/copilot/reference/enterprise-administrators/enterprise-managed-settings#sandbox'],
  'l400-05-step-4': ['workshops/L400-05-copilot-managed-settings/README.md#4-part-2-choose-a-delivery-method-and-check-the-test-device', 'workshops/L400-05-copilot-managed-settings/README.ja.md#4-パート-2配布方法を選びテスト用のデバイスを確かめる'],
};

export const LABELS = {
  en: {
    'windows-build': 'Windows build', probe: 'Probe', 'interactive-session': 'Session', wsl: 'WSL',
    'windows-sandbox': 'Windows Sandbox', 'windows-sandbox-idle': 'Other sandboxes', hardware: 'Memory and CPU',
    hypervisor: 'Hypervisor', 'windows-x64': 'Architecture', 'linux-arch': 'Architecture', executor: 'Executor',
    'copilot-cli': 'Copilot CLI', 'copilot-policy': 'Managed settings', pwsh: 'PowerShell', curl: 'curl',
    node: 'Node.js', npm: 'npm', dotnet: '.NET SDK', rust: 'Rust', msvc: 'MSVC build tools', git: 'Git',
    bwrap: 'Bubblewrap', 'linux-network': 'Network tools', userns: 'User namespaces', 'not-root': 'User',
    'native-build': 'C++ build tools', 'openssl-dev': 'OpenSSL headers', python3: 'Python 3', lxc: 'LXC',
    disk: 'Disk space', 'not-musl': 'C library', distro: 'Distribution',
  },
  ja: {
    'windows-build': 'Windows のビルド', probe: 'プローブ', 'interactive-session': 'セッション', wsl: 'WSL',
    'windows-sandbox': 'Windows Sandbox', 'windows-sandbox-idle': 'ほかのサンドボックス', hardware: 'メモリーと CPU',
    hypervisor: 'ハイパーバイザー', 'windows-x64': 'アーキテクチャ', 'linux-arch': 'アーキテクチャ', executor: '実行ツール',
    'copilot-cli': 'Copilot CLI', 'copilot-policy': 'managed settings', pwsh: 'PowerShell', curl: 'curl',
    node: 'Node.js', npm: 'npm', dotnet: '.NET SDK', rust: 'Rust', msvc: 'MSVC のビルドツール', git: 'Git',
    bwrap: 'Bubblewrap', 'linux-network': 'ネットワークのツール', userns: 'ユーザー名前空間', 'not-root': 'ユーザー',
    'native-build': 'C++ のビルドツール', 'openssl-dev': 'OpenSSL のヘッダー', python3: 'Python 3', lxc: 'LXC',
    disk: 'ディスクの空き', 'not-musl': 'C ライブラリ', distro: 'ディストリビューション',
  },
};

const code = (s) => `\`${s}\``;
const codes = (list) => list.map(code).join(', ');
const WORDS = {
  en: {
    enabled: 'enabled', disabled: 'disabled', absent: 'not available', unknown: 'unknown',
    loaded: 'loaded', builtin: 'built into the kernel',
    'no-executor': 'the executor was not found', timeout: 'it timed out', json: 'its output was not the expected JSON',
    error: 'it could not be started', exit: 'it exited with an error',
  },
  ja: {
    enabled: '有効', disabled: '無効', absent: 'なし', unknown: '不明',
    loaded: '読み込まれています', builtin: 'カーネルに組み込まれています',
    'no-executor': '実行ツールが見つかりません', timeout: '時間切れになりました', json: '出力が想定した JSON ではありません',
    error: '起動できませんでした', exit: 'エラーで終了しました',
  },
};
export const word = (lang, value) => WORDS[lang][value] ?? String(value);

// Each message takes the item's vars and the language's word function.
export const MESSAGES = {
  en: {
    'build.ok': (v) => `${v.version} (${v.release}), at or above ${v.min}, the minimum for ${v.backend}.`,
    'build.old': (v) => `${v.version} is older than ${v.min}, the minimum for ${v.backend}. Install the latest Windows updates.`,
    'build.release': (v) => `${v.version} is older than every release in the table of minimum builds. ${v.backend} needs Windows 11 24H2 (${v.min}) or later.`,
    'build.unlisted': (v) => `${v.version} is not in the table of minimum builds, so this check cannot tell whether ${v.backend} runs here.`,
    'build.server': (v) => `Windows Server (${code(v.edition)}), build ${v.version}. The table of minimum builds is for Windows 11.`,
    'build.unread': () => 'Could not read the Windows build.',
    'build.probehint': () => `Run with ${code('--probe')} to ask ${code('wxc-exec.exe')} whether ProcessContainer runs here.`,
    'build.probe.ok': () => `${code('wxc-exec.exe --probe')} reports ${code('baseContainerApiPresent: true')}.`,
    'build.probe.no': () => `${code('wxc-exec.exe --probe')} reports ${code('baseContainerApiPresent: false')}, so ProcessContainer cannot run here.`,
    'build.probe.warnings': (v) => `${code('wxc-exec.exe --probe')} reports ${v.count} warning(s): ${v.text}`,
    'probe.notrun': (v) => `Not checked. Run with ${code('--probe')} to ask ${code(v.command)}.`,
    'probe.failed': (v, w) => `${code(v.command)} gave no answer: ${w(v.reason)}${v.status == null ? '' : ` (${v.status})`}.`,
    'probe.true': (v) => `${code(v.command)} reports ${code(`${v.field}: true`)}.`,
    'probe.false': (v) => `${code(v.command)} reports ${code(`${v.field}: false`)}.`,
    'probe.absent': (v) => `${code(v.command)} does not report ${code(v.field)}.`,
    'probe.ui.ok': (v) => `${code(v.command)} reports all ${v.total} ${code('uiCapabilities')} as true.`,
    'probe.ui.off': (v) => `${code(v.command)} reports ${v.count} of the ${v.total} ${code('uiCapabilities')} as false: ${codes(v.names)}.`,
    'session.ok': (v) => `Session ${v.session}, not Session 0.`,
    'session.zero': () => 'This process runs in Session 0, where services run. Run the lab in the desktop session that you signed in to.',
    'session.ssh': () => `This looks like an SSH session (${code('SSH_CONNECTION')} or ${code('SSH_CLIENT')} is set). The lab needs the desktop session that you signed in to.`,
    'session.unread': () => 'Could not read the session of this process.',
    'wsl.ok': (v) => `WSL ${v.version}; the lab needs ${v.min} or later.`,
    'wsl.none': (v) => `WSL is not installed. The lab needs WSL ${v.min} or later.`,
    'wsl.old': (v) => `WSL ${v.version} is older than ${v.min}. Update it with ${code('wsl --update')}.`,
    'wsl.unread': () => `Could not read the version from ${code('wsl.exe --version')}.`,
    'wsb.enabled': () => `${code('WindowsSandbox.exe')} is in ${code('System32')}, so Windows Sandbox is enabled.`,
    'wsb.home': (v) => `This is a Home edition (${code(v.edition)}). Microsoft Learn lists Windows Sandbox for Pro, Enterprise, Pro Education/SE and Education, not Home.`,
  'wsb.server': (v) => `This is Windows Server (${code(v.edition)}). Microsoft Learn lists Windows Sandbox for Windows Pro, Enterprise, Pro Education/SE and Education, and GitHub's Windows Server 2025 runner had none.`,
    'wsb.disabled': (v, w) => `${code('WindowsSandbox.exe')} is not in ${code('System32')}, so Windows Sandbox is not enabled (${code('Containers-DisposableClientVM')}: ${w(v.state)}). Enabling it needs an administrator and a restart.`,
    'wsb.idle': () => `No process whose name starts with ${code('WindowsSandbox')} is running.`,
    'wsb.busy': (v) => `A Windows Sandbox is running (${codes(v.names)}), and MXC does not start a VM while one runs. Close it only if you started it; never close another tool's sandbox.`,
    'hw.ok': (v) => `${v.memory} GiB of memory and ${v.cpus} logical processors. Microsoft Learn asks for at least ${v.minMemory} GB of memory and ${v.minCores} CPU cores.`,
    'hw.memory': (v) => `${v.memory} GiB of memory. Microsoft Learn asks for at least ${v.minMemory} GB (8 GB recommended).`,
    'hw.cpus': (v) => `${v.cpus} logical processor(s). Microsoft Learn asks for at least ${v.minCores} CPU cores.`,
    'hv.whp': () => 'A hypervisor is running, and Windows Hypervisor Platform is enabled.',
    'hv.hyperv': () => "A hypervisor is running and Hyper-V is enabled, but Windows Hypervisor Platform is not. MXC's guide asks for Windows Hypervisor Platform; on the PC used for this guide, the same setup ran MicroVM and Hyperlight.",
    'hv.nowhp': () => 'A hypervisor is running, but neither Windows Hypervisor Platform nor Hyper-V is enabled. Enabling Windows Hypervisor Platform needs an administrator and a restart.',
    'hv.none': (v, w) => `No hypervisor is running (Windows Hypervisor Platform: ${w(v.whp)}, Hyper-V: ${w(v.hyperv)}). Enabling Windows Hypervisor Platform needs an administrator and a restart.`,
    'hv.unread': () => 'Could not tell whether a hypervisor is running.',
    'arch.ok': (v) => `${v.arch}.`,
    'arch.x64': (v) => `${v.arch}. The lab needs Windows on x64.`,
    'arch.linux': (v) => `${v.arch}. MXC's Bubblewrap backend needs x86-64 or AArch64.`,
    'exe.ok': (v) => `${code(v.name)} ${v.version}, found through ${code(v.from)}.`,
    'exe.version': (v) => `${code(v.name)} ${v.version}, found through ${code(v.from)}. The labs were written for ${v.expected}.`,
    'exe.noversion': (v) => `${code(v.name)} was found through ${code(v.from)}, but its version could not be read.`,
    'exe.none': (v) => `${code(v.name)} was not found: neither ${code('MXC_EXECUTOR')} nor ${code('PATH')} leads to it.`,
    'exe.badenv': () => `${code('MXC_EXECUTOR')} is set, but it does not point to a file.`,
    'exe.companions': (v) => `The folder of ${code(v.name)} lacks ${codes(v.files)}. Keep the files that come beside it in the release zip.`,
    'exe.noexec': (v) => `${code(v.name)} is not executable. The zip does not keep the mode, so run ${code('chmod +x')} on it.`,
    'exe.release': (v) => `${code(v.name)}, found through ${code(v.from)}, is the x64 release build of v${v.expected} (SHA-256).`,
    'exe.notrelease': (v) => `${code(v.name)}, found through ${code(v.from)}, is not the x64 release build of v${v.expected}, for example a build of your own.`,
    'exe.found': (v) => `${code(v.name)}, found through ${code(v.from)}.`,
    'copilot.ok': () => `${code('copilot')} is on ${code('PATH')}. This check does not run it, so it knows neither its version nor whether you are signed in.`,
    'copilot.none': () => `${code('copilot')} is not on ${code('PATH')}. Install GitHub Copilot CLI.`,
    'policy.none': () => 'No managed settings for Copilot were found.',
    'policy.other': () => `This device has managed settings for Copilot, with no ${code('sandbox')} key. This check never shows their values.`,
    'policy.sandbox': () => `This device has managed settings with a ${code('sandbox')} key, which imposes "restrictions rather than defaults". The lab's steps may then run differently.`,
    'policy.device': () => 'This device already has managed settings for Copilot, so it is not a test device for part 2 of L400-05.',
    'policy.unread': () => 'Could not check for managed settings for Copilot.',
    'pwsh.ok': (v) => `PowerShell ${v.version} (${code('pwsh')}).`,
    'pwsh.found': () => `${code('pwsh')} is on ${code('PATH')}.`,
    'pwsh.none': (v) => `${code('pwsh')} is not on ${code('PATH')}. On Windows, Copilot CLI needs PowerShell ${v.min} or later.`,
    'pwsh.old': (v) => `PowerShell ${v.version} is older than ${v.min}.`,
    'curl.ok': (v) => `curl ${v.version}.`,
    'curl.okmin': (v) => `curl ${v.version}, at or above ${v.min}.`,
    'curl.old': (v) => `curl ${v.version} is older than ${v.min}.`,
    'curl.noversion': () => `${code('curl --version')} gave no version.`,
    'curl.none.windows': () => `${code('curl.exe')} is not in ${code('System32')}.`,
    'curl.none.linux': () => `${code('/usr/bin/curl')} is missing. On Ubuntu, install it with ${code('sudo apt install curl')}.`,
    'node.ok': (v) => `Node.js ${v.version}.`,
    'node.okmin': (v) => `Node.js ${v.version}, at or above ${v.min}.`,
    'node.old': (v) => `Node.js ${v.version} is older than ${v.min}.`,
    'npm.ok': () => `${code('npm')} is on ${code('PATH')}.`,
    'npm.none': () => `${code('npm')} is not on ${code('PATH')}.`,
    'dotnet.ok': (v) => `.NET SDK ${v.versions}; the lab needs ${v.min} or later.`,
    'dotnet.none': (v) => `No .NET SDK was found. The lab needs the .NET SDK ${v.min} or later.`,
    'dotnet.old': (v) => `.NET SDK ${v.versions} is older than ${v.min}.`,
    'dotnet.offpath': (v) => `.NET SDK ${v.versions} is in ${code(v.where)}, which is not on ${code('PATH')}. Add that folder to ${code('PATH')}.`,
    'dotnet.offpath.old': (v) => `.NET SDK ${v.versions} is in ${code(v.where)}, which is not on ${code('PATH')}, and the lab needs ${v.min} or later.`,
    'rust.ok': (v) => `Rust ${v.version}.`,
    'rust.okmin': (v) => `Rust ${v.version}, at or above ${v.min}.`,
    'rust.none': () => `${code('rustc')} is not on ${code('PATH')}. Install Rust through rustup.`,
    'rust.offpath': (v) => `${v.version ? `Rust ${v.version}` : 'Rust'} is in ${code(v.where)}, which is not on ${code('PATH')}. Add that folder to ${code('PATH')}.`,
    'rust.noversion': () => `${code('rustc --version')} gave no version. With rustup, set a default toolchain: ${code('rustup default stable')}.`,
    'rust.old': (v) => `Rust ${v.version} is older than ${v.min}. With rustup, update it with ${code('rustup update stable')}.`,
    'rust.norustup': () => `${code('rustup')} is not on ${code('PATH')}. The lab pins its own Rust version, which rustup installs.`,
    'msvc.ok': () => 'Visual Studio with the C++ build tools was found.',
    'msvc.none': () => 'No Visual Studio with the MSVC build tools for this architecture was found.',
    'msvc.unread': () => 'Could not look for the MSVC build tools.',
    'git.ok': () => `${code('git')} is on ${code('PATH')}.`,
    'git.none': () => `${code('git')} is not on ${code('PATH')}.`,
    'bwrap.ok': (v) => `Bubblewrap ${v.version}; MXC needs ${v.min} or later.`,
    'bwrap.none': () => `${code('bwrap')} is not on ${code('PATH')}. On Ubuntu, install it with ${code('sudo apt install bubblewrap')}.`,
    'bwrap.old': (v) => `Bubblewrap ${v.version} is older than ${v.min}.`,
    'bwrap.noversion': () => `${code('bwrap --version')} gave no version.`,
    'bwrap.probe': (v) => `${code(v.command)} does not list ${code('bubblewrap')}.`,
    'net.ok': (v, w) => `The tools for MXC's network modes are in place, and ${code('nf_conntrack')} is ${w(v.conntrack)}.`,
    'net.tools': (v) => `Missing: ${codes(v.tools)}. On Ubuntu, install them with ${code('sudo apt install slirp4netns util-linux iptables iproute2')}.`,
    'net.utillinux': (v) => `util-linux ${v.version} is older than ${v.min}.`,
    'net.legacy': () => `${code('iptables')} uses the legacy backend and ${code('/run/xtables.lock')} is not writable, so MXC refuses its network modes. Switch to ${code('iptables-nft')}.`,
    'net.conntrack.module': () => `${code('nf_conntrack')} is a module that is not loaded, and unprivileged Bubblewrap cannot load it. Load it before a run, for example with ${code('sudo modprobe nf_conntrack')}.`,
    'net.conntrack.missing': () => `This kernel has no ${code('nf_conntrack')}, built in or as a module.`,
    'net.conntrack.unknown': () => `Could not tell whether this kernel has ${code('nf_conntrack')}.`,
    'net.tun': () => `${code('/dev/net/tun')} does not exist.`,
    'net.tunaccess': () => `You cannot read and write ${code('/dev/net/tun')}.`,
    'net.probe.ok': (v) => `${code(v.command)} lists ${code('bubblewrap')} with ${code('proxyEnforcement')}.`,
    'net.probe.no': (v) => `${code(v.command)} lists ${code('bubblewrap')} without ${code('proxyEnforcement')}: ${v.warning}`,
    'userns.ok': () => 'Nothing restricts unprivileged user namespaces.',
    'userns.apparmor': () => `${code('kernel.apparmor_restrict_unprivileged_userns')} is 1, so AppArmor blocks the user namespaces that Bubblewrap needs. The prerequisites of L300-04 show two ways out.`,
    'userns.clone': () => `${code('kernel.unprivileged_userns_clone')} is 0, so unprivileged users cannot create user namespaces.`,
    'userns.max': (v) => `${code(v.setting)} is 0.`,
    'root.no': () => 'Not running as root.',
    'root.yes': () => `You are running as root. Run the Bubblewrap part as yourself: a root caller needs subordinate IDs in ${code('/etc/subuid')} and ${code('/etc/subgid')}.`,
    'native.ok': () => `Python 3, ${code('make')} and a C++ compiler are on ${code('PATH')}.`,
    'native.skip': (v) => `Missing: ${codes(v.tools)}, so ${code('npm ci')} cannot build ${code('node-pty')}. Install them with ${code('sudo apt install build-essential python3')}, or skip the build with ${code('npm ci --ignore-scripts')}.`,
    'native.need': (v) => `Missing: ${codes(v.tools)}. Install them with ${code('sudo apt install build-essential python3')}.`,
    'openssl.ok': () => `${code('pkg-config')} finds OpenSSL.`,
    'openssl.pkgconfig': () => `${code('pkg-config')} is not on ${code('PATH')}. On Ubuntu, install it with ${code('sudo apt install pkg-config libssl-dev')}.`,
    'openssl.none': () => `${code('pkg-config')} does not find OpenSSL. On Ubuntu, install the headers with ${code('sudo apt install libssl-dev')}.`,
    'python.ok': () => `${code('/usr/bin/python3')} exists.`,
    'python.none': () => `${code('/usr/bin/python3')} is missing.`,
    'lxc.ok': (v) => `LXC ${v.version}, and BusyBox has ${code('udhcpc')}.`,
    'lxc.none': () => `${code('lxc-create')} is not on ${code('PATH')}. On Ubuntu, install it with ${code('sudo apt install lxc')}.`,
    'lxc.old': (v) => `LXC ${v.version} is older than ${v.min}.`,
    'lxc.noversion': () => `${code('lxc-create --version')} gave no version.`,
    'lxc.udhcpc': () => `BusyBox with the ${code('udhcpc')} applet was not found.`,
    'disk.ok': (v) => `${v.free} GiB free on the file system of the current folder; the lab needs about ${v.gib} GB.`,
    'disk.low': (v) => `Only ${v.free} GiB free on the file system of the current folder; the lab needs about ${v.gib} GB.`,
    'disk.unread': () => 'Could not read the free disk space.',
    'musl.no': () => 'Not a musl-based system.',
    'musl.yes': () => "This system uses musl. Copilot's sandbox does not support Alpine and other musl-based distributions.",
    'distro.ok': (v) => `${v.name} ${v.version}.`,
    'distro.other': (v) => `${v.name} ${v.version}. The lab's commands are for Ubuntu ${v.want}.`,
  },
  ja: {
    'build.ok': (v) => `${v.version}（${v.release}）。${v.backend} に必要な ${v.min} 以降です。`,
    'build.old': (v) => `${v.version} は、${v.backend} に必要な ${v.min} より古いビルドです。Windows Update で最新の更新プログラムを入れてください。`,
    'build.release': (v) => `${v.version} は、最小ビルドの表のどのリリースよりも古いビルドです。${v.backend} には Windows 11 24H2（${v.min}）以降が必要です。`,
    'build.unlisted': (v) => `${v.version} は最小ビルドの表にないため、${v.backend} が動くかどうかをこの確認では判断できません。`,
    'build.server': (v) => `Windows Server（${code(v.edition)}）、ビルド ${v.version} です。最小ビルドの表は Windows 11 のものです。`,
    'build.unread': () => 'Windows のビルドを読み取れませんでした。',
    'build.probehint': () => `${code('--probe')} を付けて実行すると、ここで ProcessContainer が動くかを ${code('wxc-exec.exe')} に確かめます。`,
    'build.probe.ok': () => `${code('wxc-exec.exe --probe')} は ${code('baseContainerApiPresent: true')} を返しました。`,
    'build.probe.no': () => `${code('wxc-exec.exe --probe')} が ${code('baseContainerApiPresent: false')} を返したため、ここでは ProcessContainer を使えません。`,
    'build.probe.warnings': (v) => `${code('wxc-exec.exe --probe')} が警告を ${v.count} 件返しました：${v.text}`,
    'probe.notrun': (v) => `未確認です。${code('--probe')} を付けて実行すると、${code(v.command)} に確かめます。`,
    'probe.failed': (v, w) => `${code(v.command)} から結果を得られませんでした。${w(v.reason)}${v.status == null ? '' : `（${v.status}）`}。`,
    'probe.true': (v) => `${code(v.command)} は ${code(`${v.field}: true`)} を返しました。`,
    'probe.false': (v) => `${code(v.command)} は ${code(`${v.field}: false`)} を返しました。`,
    'probe.absent': (v) => `${code(v.command)} の出力に ${code(v.field)} がありません。`,
    'probe.ui.ok': (v) => `${code(v.command)} は、${code('uiCapabilities')} の ${v.total} 項目をすべて true と返しました。`,
    'probe.ui.off': (v) => `${code(v.command)} は、${code('uiCapabilities')} の ${v.total} 項目のうち ${v.count} 項目を false と返しました：${codes(v.names)}。`,
    'session.ok': (v) => `Session ${v.session} です（Session 0 ではありません）。`,
    'session.zero': () => 'このプロセスは、サービスが動く Session 0 で動いています。サインインしたデスクトップのセッションでラボを実行してください。',
    'session.ssh': () => `SSH のセッションのようです（${code('SSH_CONNECTION')} か ${code('SSH_CLIENT')} が設定されています）。このラボには、サインインしたデスクトップのセッションが必要です。`,
    'session.unread': () => 'このプロセスのセッションを読み取れませんでした。',
    'wsl.ok': (v) => `WSL ${v.version}。このラボには ${v.min} 以降が必要です。`,
    'wsl.none': (v) => `WSL が入っていません。このラボには WSL ${v.min} 以降が必要です。`,
    'wsl.old': (v) => `WSL ${v.version} は ${v.min} より古いバージョンです。${code('wsl --update')} で更新してください。`,
    'wsl.unread': () => `${code('wsl.exe --version')} からバージョンを読み取れませんでした。`,
    'wsb.enabled': () => `${code('System32')} に ${code('WindowsSandbox.exe')} があるため、Windows Sandbox は有効です。`,
    'wsb.home': (v) => `Home エディション（${code(v.edition)}）です。Microsoft Learn が Windows Sandbox の対象に挙げているのは Pro、Enterprise、Pro Education/SE、Education で、Home は含まれません。`,
  'wsb.server': (v) => `Windows Server（${code(v.edition)}）です。Microsoft Learn が Windows Sandbox の対象に挙げているのは Windows の Pro、Enterprise、Pro Education/SE、Education で、GitHub の Windows Server 2025 のランナーにもありませんでした。`,
    'wsb.disabled': (v, w) => `${code('System32')} に ${code('WindowsSandbox.exe')} がないため、Windows Sandbox は有効になっていません（${code('Containers-DisposableClientVM')}：${w(v.state)}）。有効にするには、管理者の権限と再起動が必要です。`,
    'wsb.idle': () => `名前が ${code('WindowsSandbox')} で始まるプロセスは動いていません。`,
    'wsb.busy': (v) => `Windows Sandbox が動いています（${codes(v.names)}）。動いている間、MXC は VM を起動しません。閉じてよいのは自分で起動したものだけで、ほかのツールのサンドボックスは閉じないでください。`,
    'hw.ok': (v) => `メモリー ${v.memory} GiB、論理プロセッサー ${v.cpus} 個。Microsoft Learn は、少なくとも ${v.minMemory} GB のメモリーと ${v.minCores} つの CPU コアを求めています。`,
    'hw.memory': (v) => `メモリーは ${v.memory} GiB です。Microsoft Learn は少なくとも ${v.minMemory} GB（推奨は 8 GB）を求めています。`,
    'hw.cpus': (v) => `論理プロセッサーは ${v.cpus} 個です。Microsoft Learn は少なくとも ${v.minCores} つの CPU コアを求めています。`,
    'hv.whp': () => 'ハイパーバイザーが動いていて、Windows Hypervisor Platform も有効です。',
    'hv.hyperv': () => 'ハイパーバイザーが動いていて Hyper-V は有効ですが、Windows Hypervisor Platform は有効になっていません。MXC のガイドは Windows Hypervisor Platform を求めています。このガイドで使った PC は同じ構成で、MicroVM と Hyperlight が動きました。',
    'hv.nowhp': () => 'ハイパーバイザーは動いていますが、Windows Hypervisor Platform も Hyper-V も有効になっていません。Windows Hypervisor Platform を有効にするには、管理者の権限と再起動が必要です。',
    'hv.none': (v, w) => `ハイパーバイザーが動いていません（Windows Hypervisor Platform：${w(v.whp)}、Hyper-V：${w(v.hyperv)}）。Windows Hypervisor Platform を有効にするには、管理者の権限と再起動が必要です。`,
    'hv.unread': () => 'ハイパーバイザーが動いているかどうかを確かめられませんでした。',
    'arch.ok': (v) => `${v.arch} です。`,
    'arch.x64': (v) => `${v.arch} です。このラボには x64 の Windows が必要です。`,
    'arch.linux': (v) => `${v.arch} です。MXC の Bubblewrap バックエンドには x86-64 か AArch64 が必要です。`,
    'exe.ok': (v) => `${code(v.name)} ${v.version}（${code(v.from)} で見つかりました）。`,
    'exe.version': (v) => `${code(v.name)} ${v.version}（${code(v.from)} で見つかりました）。ラボは ${v.expected} を前提に書いています。`,
    'exe.noversion': (v) => `${code(v.name)} は ${code(v.from)} で見つかりましたが、バージョンを読み取れませんでした。`,
    'exe.none': (v) => `${code(v.name)} が見つかりません。${code('MXC_EXECUTOR')} にも ${code('PATH')} にもありません。`,
    'exe.badenv': () => `${code('MXC_EXECUTOR')} は設定されていますが、ファイルを指していません。`,
    'exe.companions': (v) => `${code(v.name)} のフォルダーに ${codes(v.files)} がありません。リリースの zip で隣にあるファイルも一緒に置いてください。`,
    'exe.noexec': (v) => `${code(v.name)} に実行の権限がありません。zip はファイルのモードを保たないため、${code('chmod +x')} で付けてください。`,
    'exe.release': (v) => `${code(v.from)} で見つかった ${code(v.name)} は、v${v.expected} の x64 のリリースのビルドです（SHA-256 で確認）。`,
    'exe.notrelease': (v) => `${code(v.from)} で見つかった ${code(v.name)} は、v${v.expected} の x64 のリリースのビルドではありません（自分でビルドしたものなど）。`,
    'exe.found': (v) => `${code(v.name)}（${code(v.from)} で見つかりました）。`,
    'copilot.ok': () => `${code('copilot')} は ${code('PATH')} にあります。この確認では実行しないため、バージョンとサインインの状態は分かりません。`,
    'copilot.none': () => `${code('PATH')} に ${code('copilot')} がありません。GitHub Copilot CLI を入れてください。`,
    'policy.none': () => 'Copilot の managed settings は見つかりませんでした。',
    'policy.other': () => `このデバイスには Copilot の managed settings がありますが、${code('sandbox')} のキーはありません。この確認では値を表示しません。`,
    'policy.sandbox': () => `このデバイスには、${code('sandbox')} のキーを含む managed settings があります。このキーは「既定値ではなく制限」（restrictions rather than defaults）として働くため、ラボの手順が違う結果になることがあります。`,
    'policy.device': () => 'このデバイスには Copilot の managed settings がすでにあるため、L400-05 のパート 2 のテスト用のデバイスには使えません。',
    'policy.unread': () => 'Copilot の managed settings の有無を確かめられませんでした。',
    'pwsh.ok': (v) => `PowerShell ${v.version}（${code('pwsh')}）です。`,
    'pwsh.found': () => `${code('pwsh')} は ${code('PATH')} にあります。`,
    'pwsh.none': (v) => `${code('PATH')} に ${code('pwsh')} がありません。Windows の Copilot CLI には PowerShell ${v.min} 以降が必要です。`,
    'pwsh.old': (v) => `PowerShell ${v.version} は ${v.min} より古いバージョンです。`,
    'curl.ok': (v) => `curl ${v.version} です。`,
    'curl.okmin': (v) => `curl ${v.version}。${v.min} 以降です。`,
    'curl.old': (v) => `curl ${v.version} は ${v.min} より古いバージョンです。`,
    'curl.noversion': () => `${code('curl --version')} からバージョンを得られませんでした。`,
    'curl.none.windows': () => `${code('System32')} に ${code('curl.exe')} がありません。`,
    'curl.none.linux': () => `${code('/usr/bin/curl')} がありません。Ubuntu では ${code('sudo apt install curl')} で入れます。`,
    'node.ok': (v) => `Node.js ${v.version} です。`,
    'node.okmin': (v) => `Node.js ${v.version}。${v.min} 以降です。`,
    'node.old': (v) => `Node.js ${v.version} は ${v.min} より古いバージョンです。`,
    'npm.ok': () => `${code('npm')} は ${code('PATH')} にあります。`,
    'npm.none': () => `${code('PATH')} に ${code('npm')} がありません。`,
    'dotnet.ok': (v) => `.NET SDK ${v.versions}。このラボには ${v.min} 以降が必要です。`,
    'dotnet.none': (v) => `.NET SDK が見つかりません。このラボには .NET SDK ${v.min} 以降が必要です。`,
    'dotnet.old': (v) => `.NET SDK ${v.versions} は ${v.min} より古いバージョンです。`,
    'dotnet.offpath': (v) => `.NET SDK ${v.versions} は ${code(v.where)} にありますが、このフォルダーは ${code('PATH')} に入っていません。${code('PATH')} に追加してください。`,
    'dotnet.offpath.old': (v) => `.NET SDK ${v.versions} は ${code(v.where)} にありますが、このフォルダーは ${code('PATH')} に入っていません。また、このラボには ${v.min} 以降が必要です。`,
    'rust.ok': (v) => `Rust ${v.version} です。`,
    'rust.okmin': (v) => `Rust ${v.version}。${v.min} 以降です。`,
    'rust.none': () => `${code('PATH')} に ${code('rustc')} がありません。rustup で Rust を入れてください。`,
    'rust.offpath': (v) => `${v.version ? `Rust ${v.version}` : 'Rust'} は ${code(v.where)} にありますが、このフォルダーは ${code('PATH')} に入っていません。${code('PATH')} に追加してください。`,
    'rust.noversion': () => `${code('rustc --version')} からバージョンを得られませんでした。rustup を使っているなら、既定のツールチェーンを設定してください（${code('rustup default stable')}）。`,
    'rust.old': (v) => `Rust ${v.version} は ${v.min} より古いバージョンです。rustup を使っているなら ${code('rustup update stable')} で更新します。`,
    'rust.norustup': () => `${code('PATH')} に ${code('rustup')} がありません。ラボは Rust のバージョンを固定していて、そのバージョンを入れるのは rustup です。`,
    'msvc.ok': () => 'C++ のビルドツールを含む Visual Studio が見つかりました。',
    'msvc.none': () => 'このアーキテクチャ用の MSVC のビルドツールを含む Visual Studio が見つかりません。',
    'msvc.unread': () => 'MSVC のビルドツールを探せませんでした。',
    'git.ok': () => `${code('git')} は ${code('PATH')} にあります。`,
    'git.none': () => `${code('PATH')} に ${code('git')} がありません。`,
    'bwrap.ok': (v) => `Bubblewrap ${v.version}。MXC には ${v.min} 以降が必要です。`,
    'bwrap.none': () => `${code('PATH')} に ${code('bwrap')} がありません。Ubuntu では ${code('sudo apt install bubblewrap')} で入れます。`,
    'bwrap.old': (v) => `Bubblewrap ${v.version} は ${v.min} より古いバージョンです。`,
    'bwrap.noversion': () => `${code('bwrap --version')} からバージョンを得られませんでした。`,
    'bwrap.probe': (v) => `${code(v.command)} の一覧に ${code('bubblewrap')} がありません。`,
    'net.ok': (v, w) => `MXC のネットワークのモードに必要なツールがそろっていて、${code('nf_conntrack')} は${w(v.conntrack)}。`,
    'net.tools': (v) => `${codes(v.tools)} がありません。Ubuntu では ${code('sudo apt install slirp4netns util-linux iptables iproute2')} で入れます。`,
    'net.utillinux': (v) => `util-linux ${v.version} は ${v.min} より古いバージョンです。`,
    'net.legacy': () => `${code('iptables')} がレガシーのバックエンドを使っていて、${code('/run/xtables.lock')} に書き込めないため、MXC はネットワークのモードを拒否します。${code('iptables-nft')} に切り替えてください。`,
    'net.conntrack.module': () => `${code('nf_conntrack')} はモジュールで、まだ読み込まれていません。特権のない Bubblewrap はこれを読み込めないため、実行の前に読み込んでください（例：${code('sudo modprobe nf_conntrack')}）。`,
    'net.conntrack.missing': () => `このカーネルには、組み込みでもモジュールでも ${code('nf_conntrack')} がありません。`,
    'net.conntrack.unknown': () => `このカーネルに ${code('nf_conntrack')} があるかどうかを確かめられませんでした。`,
    'net.tun': () => `${code('/dev/net/tun')} がありません。`,
    'net.tunaccess': () => `${code('/dev/net/tun')} を読み書きする権限がありません。`,
    'net.probe.ok': (v) => `${code(v.command)} は ${code('bubblewrap')} を ${code('proxyEnforcement')} 付きで返しました。`,
    'net.probe.no': (v) => `${code(v.command)} は ${code('bubblewrap')} を返しましたが、${code('proxyEnforcement')} がありません：${v.warning}`,
    'userns.ok': () => '特権のないユーザー名前空間を制限する設定はありません。',
    'userns.apparmor': () => `${code('kernel.apparmor_restrict_unprivileged_userns')} が 1 のため、Bubblewrap に必要なユーザー名前空間を AppArmor が止めます。L300-04 の前提条件に、2 つの対処が載っています。`,
    'userns.clone': () => `${code('kernel.unprivileged_userns_clone')} が 0 のため、特権のないユーザーはユーザー名前空間を作れません。`,
    'userns.max': (v) => `${code(v.setting)} が 0 です。`,
    'root.no': () => 'root ではありません。',
    'root.yes': () => `root で実行しています。Bubblewrap のパートは自分のユーザーで実行してください。root で呼び出すには、${code('/etc/subuid')} と ${code('/etc/subgid')} に下位 ID が必要です。`,
    'native.ok': () => `Python 3、${code('make')}、C++ コンパイラーが ${code('PATH')} にあります。`,
    'native.skip': (v) => `${codes(v.tools)} がないため、${code('npm ci')} で ${code('node-pty')} をビルドできません。${code('sudo apt install build-essential python3')} で入れるか、${code('npm ci --ignore-scripts')} でビルドを省いてください。`,
    'native.need': (v) => `${codes(v.tools)} がありません。${code('sudo apt install build-essential python3')} で入れてください。`,
    'openssl.ok': () => `${code('pkg-config')} が OpenSSL を見つけました。`,
    'openssl.pkgconfig': () => `${code('PATH')} に ${code('pkg-config')} がありません。Ubuntu では ${code('sudo apt install pkg-config libssl-dev')} で入れます。`,
    'openssl.none': () => `${code('pkg-config')} が OpenSSL を見つけられません。Ubuntu では ${code('sudo apt install libssl-dev')} でヘッダーを入れます。`,
    'python.ok': () => `${code('/usr/bin/python3')} があります。`,
    'python.none': () => `${code('/usr/bin/python3')} がありません。`,
    'lxc.ok': (v) => `LXC ${v.version}。BusyBox に ${code('udhcpc')} もあります。`,
    'lxc.none': () => `${code('PATH')} に ${code('lxc-create')} がありません。Ubuntu では ${code('sudo apt install lxc')} で入れます。`,
    'lxc.old': (v) => `LXC ${v.version} は ${v.min} より古いバージョンです。`,
    'lxc.noversion': () => `${code('lxc-create --version')} からバージョンを得られませんでした。`,
    'lxc.udhcpc': () => `${code('udhcpc')} アプレットを含む BusyBox が見つかりません。`,
    'disk.ok': (v) => `現在のフォルダーがあるファイルシステムに ${v.free} GiB の空きがあります。このラボには約 ${v.gib} GB が必要です。`,
    'disk.low': (v) => `現在のフォルダーがあるファイルシステムの空きは ${v.free} GiB です。このラボには約 ${v.gib} GB が必要です。`,
    'disk.unread': () => 'ディスクの空きを読み取れませんでした。',
    'musl.no': () => 'musl を使うシステムではありません。',
    'musl.yes': () => 'このシステムは musl を使っています。Copilot のサンドボックスは、Alpine など musl を使うディストリビューションに対応していません。',
    'distro.ok': (v) => `${v.name} ${v.version} です。`,
    'distro.other': (v) => `${v.name} ${v.version} です。ラボのコマンドは Ubuntu ${v.want} 向けです。`,
  },
};

const item = (state, key, vars = {}, docs = []) => ({ state, key, vars, docs });
const na = () => [item('na', 'na')];
const isWin = (f) => f.os === 'windows';
const isLinux = (f) => f.os === 'linux';
const buildText = (b) => (b.ubr == null ? String(b.current) : `${b.current}.${b.ubr}`);
export const PROBE_COMMAND = { windows: 'wxc-exec.exe --probe', linux: 'lxc-exec --available-backends' };
const probeOf = (f) => f.mxc?.probe ?? null;

export const CHECKS = {
  'windows-build'(f, p) {
    if (!isWin(f)) return na();
    const column = p.column === 'isolationsession' ? 'isolationsession' : 'processcontainer';
    const backend = column === 'isolationsession' ? 'IsolationSession' : 'ProcessContainer';
    const docs = ['setup-windows'];
    const b = f.windows?.build;
    let build;
    if (!b) build = item('unknown', 'build.unread', {}, docs);
    else {
      const version = buildText(b);
      const row = MIN_BUILDS.find((r) => r.build === b.current);
      if (/server/i.test(b.edition ?? '')) build = item('unknown', 'build.server', { version, edition: b.edition }, docs);
      else if (b.current < MIN_BUILDS[0].build) build = item('missing', 'build.release', { version, backend, min: `${MIN_BUILDS[0].build}.${MIN_BUILDS[0][column]}` }, docs);
      else if (!row) build = item('unknown', 'build.unlisted', { version, backend }, docs);
      else if (b.ubr == null) build = item('unknown', 'build.unread', {}, docs);
      else {
        const min = `${row.build}.${row[column]}`;
        build = b.ubr >= row[column]
          ? item('ok', 'build.ok', { version, release: row.release, min, backend })
          : item('missing', 'build.old', { version, min, backend }, docs);
      }
    }
    const items = [build];
    if (column !== 'processcontainer') return items;
    const probe = probeOf(f);
    if (!probe?.ok) {
      if (build.state === 'unknown') items.push(item('unknown', 'build.probehint', {}, ['setup-probe']));
      return items;
    }
    // MXC's own probe settles what the table cannot tell, but does not overrule the documented minimum.
    const present = probe.probes?.baseContainerApiPresent;
    if (present === true) items.push(item('ok', 'build.probe.ok'));
    if (present === false) items.push(item('missing', 'build.probe.no', {}, ['setup-probe']));
    if (probe.warnings?.length) items.push(item('warn', 'build.probe.warnings', { count: probe.warnings.length, text: probe.warnings.join(' / ') }, ['setup-probe']));
    let state = present === false || build.state === 'missing' ? 'missing' : present === true ? 'ok' : build.state;
    if (state === 'ok' && probe.warnings?.length) state = 'warn';
    return { state, items };
  },

  probe(f, p) {
    if (!isWin(f)) return na();
    const command = PROBE_COMMAND.windows;
    const docs = { nativeCaptureAvailable: ['arch-capture'], isolationSessionAvailable: ['arch-isolationsession'] }[p.field] ?? ['setup-probe'];
    const probe = probeOf(f);
    if (!probe) return [item('unknown', 'probe.notrun', { command }, ['setup-probe'])];
    if (!probe.ok) return [item('unknown', 'probe.failed', { command, reason: probe.reason, status: probe.status ?? null }, ['setup-probe'])];
    if (p.field === 'uiCapabilities') {
      const ui = probe.probes?.uiCapabilities;
      if (!ui || !Object.keys(ui).length) return [item('unknown', 'probe.absent', { command, field: p.field }, ['setup-probe'])];
      const total = Object.keys(ui).length;
      const off = Object.entries(ui).filter(([, value]) => value !== true).map(([name]) => name);
      return off.length
        ? [item('missing', 'probe.ui.off', { command, count: off.length, total, names: off }, docs)]
        : [item('ok', 'probe.ui.ok', { command, total })];
    }
    const value = probe.probes?.[p.field];
    if (value === true) return [item('ok', 'probe.true', { command, field: p.field })];
    if (value === false) return [item('missing', 'probe.false', { command, field: p.field }, docs)];
    return [item('unknown', 'probe.absent', { command, field: p.field }, ['setup-probe'])];
  },

  'interactive-session'(f) {
    if (!isWin(f)) return na();
    const docs = ['arch-isolationsession'];
    const session = f.windows?.session;
    if (session === 0) return [item('missing', 'session.zero', {}, docs)];
    if (f.windows?.remote) return [item('warn', 'session.ssh', {}, docs)];
    if (session == null) return [item('unknown', 'session.unread', {}, docs)];
    return [item('ok', 'session.ok', { session })];
  },

  wsl(f, p) {
    if (!isWin(f)) return na();
    const docs = ['lab:L300-03'];
    const wsl = f.windows?.wsl;
    const min = p.min ?? '3.0.5';
    if (!wsl?.installed) return [item('missing', 'wsl.none', { min }, docs)];
    if (!wsl.version) return [item('unknown', 'wsl.unread', {}, docs)];
    if (compareVersions(wsl.version, min) < 0) return [item('missing', 'wsl.old', { version: wsl.version, min }, docs)];
    return [item('ok', 'wsl.ok', { version: wsl.version, min })];
  },

  'windows-sandbox'(f) {
    if (!isWin(f)) return na();
    const docs = ['lab:L400-07'];
    if (f.windows?.sandbox?.exe) return [item('ok', 'wsb.enabled')];
    const edition = f.windows?.build?.edition ?? '';
    if (/^Core/i.test(edition)) return [item('missing', 'wsb.home', { edition }, docs)];
    if (/server/i.test(edition)) return [item('missing', 'wsb.server', { edition }, docs)];
    return [item('missing', 'wsb.disabled', { state: f.windows?.hypervisor?.features?.['Containers-DisposableClientVM'] ?? 'unknown' }, docs)];
  },

  'windows-sandbox-idle'(f) {
    if (!isWin(f)) return na();
    const running = f.windows?.sandbox?.running ?? [];
    return running.length ? [item('missing', 'wsb.busy', { names: running }, ['lab:L400-07'])] : [item('ok', 'wsb.idle')];
  },

  hardware(f, p) {
    if (!isWin(f)) return na();
    const docs = ['lab:L400-07'];
    const { memGiB, cpus } = f.hardware ?? {};
    const minMemory = p.memoryGB ?? 4;
    const minCores = p.cores ?? 2;
    const items = [];
    // A PC with 4 GB of memory reports a little less than 4 GiB.
    if (typeof memGiB === 'number' && memGiB < minMemory * 0.9) items.push(item('missing', 'hw.memory', { memory: memGiB, minMemory }, docs));
    if (typeof cpus === 'number' && cpus < minCores) items.push(item('missing', 'hw.cpus', { cpus, minCores }, docs));
    return items.length ? items : [item('ok', 'hw.ok', { memory: memGiB, cpus, minMemory, minCores })];
  },

  hypervisor(f) {
    if (!isWin(f)) return na();
    const docs = ['lab:L400-08'];
    const h = f.windows?.hypervisor;
    const whp = h?.features?.HypervisorPlatform ?? 'unknown';
    const hyperv = h?.features?.['Microsoft-Hyper-V-All'] ?? 'unknown';
    if (h?.present === false) return [item('missing', 'hv.none', { whp, hyperv }, docs)];
    if (h?.present !== true) return [item('unknown', 'hv.unread', {}, docs)];
    if (whp === 'enabled') return [item('ok', 'hv.whp')];
    if (hyperv === 'enabled') return [item('warn', 'hv.hyperv', {}, docs)];
    return [item('missing', 'hv.nowhp', {}, docs)];
  },

  'windows-x64'(f) {
    if (!isWin(f)) return na();
    return f.arch === 'x64' ? [item('ok', 'arch.ok', { arch: f.arch })] : [item('missing', 'arch.x64', { arch: f.arch })];
  },

  'linux-arch'(f) {
    if (!isLinux(f)) return na();
    return ['x64', 'arm64'].includes(f.arch) ? [item('ok', 'arch.ok', { arch: f.arch })] : [item('missing', 'arch.linux', { arch: f.arch }, ['lab:L300-04'])];
  },

  executor(f, p) {
    if (!isWin(f) && !isLinux(f)) return na();
    const docs = ['setup-executors'];
    const e = f.mxc?.executor;
    if (!e?.found) return [e?.from === 'MXC_EXECUTOR' ? item('missing', 'exe.badenv', {}, docs) : item('missing', 'exe.none', { name: e?.name ?? (isWin(f) ? 'wxc-exec.exe' : 'lxc-exec') }, docs)];
    const base = { name: e.name, from: e.from, expected: MXC_VERSION };
    const items = [];
    if (isWin(f)) {
      if (!e.version) items.push(item('unknown', 'exe.noversion', base, docs));
      else if (compareVersions(e.version, MXC_VERSION) === 0) items.push(item('ok', 'exe.ok', { ...base, version: e.version }));
      else items.push(item('warn', 'exe.version', { ...base, version: e.version }, docs));
      const missing = p.companions ? e.missing?.[p.companions] ?? [] : [];
      if (missing.length) items.push(item('missing', 'exe.companions', { name: e.name, files: missing }, docs));
      return items;
    }
    if (e.executable === false) items.push(item('missing', 'exe.noexec', { name: e.name }, docs));
    if (e.release === true) items.push(item('ok', 'exe.release', base));
    else if (e.release === false) items.push(item('warn', 'exe.notrelease', base));
    else if (e.executable !== false) items.push(item('ok', 'exe.found', base));
    return items;
  },

  'copilot-cli'(f) {
    return f.tools?.copilot ? [item('ok', 'copilot.ok')] : [item('missing', 'copilot.none', {}, ['copilot-install'])];
  },

  'copilot-policy'(f, p) {
    const policy = isWin(f) ? f.windows?.copilotPolicy : isLinux(f) ? f.linux?.copilotPolicy : null;
    if (!policy) return na();
    const docs = ['copilot-sandbox-key'];
    if ((isWin(f) && (policy.key === null || policy.keySandbox === null)) || (policy.file && policy.fileSandbox === null)) {
      return [item('unknown', 'policy.unread', {}, docs)];
    }
    const sandbox = policy.keySandbox === true || policy.fileSandbox === true;
    const any = policy.keyValues === true || policy.file === true;
    const items = [sandbox ? item('warn', 'policy.sandbox', {}, docs) : item('ok', any ? 'policy.other' : 'policy.none')];
    if (p.testDevice && any) items.push(item('warn', 'policy.device', {}, ['l400-05-step-4']));
    return items;
  },

  pwsh(f, p) {
    if (!isWin(f)) return na();
    const docs = ['lab:L400-05'];
    const min = p.min ?? '6';
    const pwsh = f.tools?.pwsh;
    if (!pwsh?.found) return [item('missing', 'pwsh.none', { min }, docs)];
    if (!pwsh.version) return [item('ok', 'pwsh.found')];
    if (compareVersions(pwsh.version, min) < 0) return [item('missing', 'pwsh.old', { version: pwsh.version, min }, docs)];
    return [item('ok', 'pwsh.ok', { version: pwsh.version })];
  },

  curl(f, p) {
    if (!isWin(f) && !isLinux(f)) return na();
    const docs = ['lab:L200-02'];
    const curl = f.tools?.curl;
    if (!curl?.found) return [item('missing', isWin(f) ? 'curl.none.windows' : 'curl.none.linux', {}, docs)];
    if (!curl.version) return [item('unknown', 'curl.noversion', {}, docs)];
    if (p.min && compareVersions(curl.version, p.min) < 0) return [item('missing', 'curl.old', { version: curl.version, min: p.min }, docs)];
    return [p.min ? item('ok', 'curl.okmin', { version: curl.version, min: p.min }) : item('ok', 'curl.ok', { version: curl.version })];
  },

  node(f, p) {
    const version = f.tools?.node;
    if (p.min && compareVersions(version, p.min) < 0) return [item('missing', 'node.old', { version, min: p.min }, ['setup-sdk'])];
    return [p.min ? item('ok', 'node.okmin', { version, min: p.min }) : item('ok', 'node.ok', { version })];
  },

  npm(f) {
    return f.tools?.npm ? [item('ok', 'npm.ok')] : [item('missing', 'npm.none', {}, ['setup-sdk'])];
  },

  dotnet(f, p) {
    const docs = ['setup-sdk'];
    const min = p.min ?? '8';
    const sdks = f.tools?.dotnet ?? [];
    if (!sdks.length) {
      const off = f.tools?.dotnetOffPath;
      if (!off?.sdks?.length) return [item('missing', 'dotnet.none', { min }, docs)];
      const offVersions = off.sdks.slice(-3).join(', ');
      return [off.sdks.some((v) => compareVersions(v, min) >= 0)
        ? item('missing', 'dotnet.offpath', { versions: offVersions, where: off.where, min }, docs)
        : item('missing', 'dotnet.offpath.old', { versions: offVersions, where: off.where, min }, docs)];
    }
    const versions = sdks.slice(-3).join(', ');
    return sdks.some((v) => compareVersions(v, min) >= 0)
      ? [item('ok', 'dotnet.ok', { versions, min })]
      : [item('missing', 'dotnet.old', { versions, min }, docs)];
  },

  rust(f, p) {
    const docs = ['setup-sdk'];
    const rust = f.tools?.rust;
    const items = [];
    const off = rust?.found ? null : rust?.offPath;
    if (off) {
      // Adding the folder to PATH is the fix; a version below the lab's minimum also needs an update.
      items.push(item('missing', 'rust.offpath', { where: off.where, version: off.version }, docs));
      if (p.min && off.version && compareVersions(off.version, p.min) < 0) items.push(item('missing', 'rust.old', { version: off.version, min: p.min }, docs));
    } else if (!rust?.found) items.push(item('missing', 'rust.none', {}, docs));
    else if (!rust.version) items.push(item('unknown', 'rust.noversion', {}, docs));
    else if (p.min && compareVersions(rust.version, p.min) < 0) items.push(item('missing', 'rust.old', { version: rust.version, min: p.min }, docs));
    else items.push(p.min ? item('ok', 'rust.okmin', { version: rust.version, min: p.min }) : item('ok', 'rust.ok', { version: rust.version }));
    if (p.rustup && !rust?.rustup && !off?.rustup) items.push(item('missing', 'rust.norustup', {}, docs));
    return items;
  },

  msvc(f) {
    if (!isWin(f)) return na();
    const msvc = f.windows?.msvc;
    if (msvc === true) return [item('ok', 'msvc.ok')];
    return [item(msvc === false ? 'missing' : 'unknown', msvc === false ? 'msvc.none' : 'msvc.unread', {}, ['setup-sdk'])];
  },

  git(f) {
    return f.tools?.git ? [item('ok', 'git.ok')] : [item('missing', 'git.none')];
  },

  bwrap(f, p) {
    if (!isLinux(f)) return na();
    const docs = ['setup-linux'];
    const min = p.min ?? '0.5.0';
    const version = f.linux?.bwrap;
    const items = [];
    if (version == null) items.push(item('missing', 'bwrap.none', {}, docs));
    else if (version === '') items.push(item('unknown', 'bwrap.noversion', {}, docs));
    else if (compareVersions(version, min) < 0) items.push(item('missing', 'bwrap.old', { version, min }, docs));
    else items.push(item('ok', 'bwrap.ok', { version, min }));
    const probe = probeOf(f);
    if (probe?.ok && !probe.backends.some((b) => b.backend === 'bubblewrap')) {
      items.push(item('missing', 'bwrap.probe', { command: PROBE_COMMAND.linux }, ['setup-probe']));
    }
    return items;
  },

  'linux-network'(f, p) {
    if (!isLinux(f)) return na();
    const docs = ['setup-linux', 'troubleshooting-linux'];
    const l = f.linux ?? {};
    const items = [];
    // The tools that MXC's private-namespace network modes need (Bubblewrap guide L65-L71 of MXC v1.3.0).
    const tools = [
      ['slirp4netns', l.slirp4netns != null], ['unshare', l.utilLinux != null], ['nsenter', l.nsenter], ['ip', l.iproute2],
      ['iptables', l.iptables != null], ['ip6tables', l.ip6tables], ['iptables-restore', l.iptablesRestore], ['ip6tables-restore', l.ip6tablesRestore],
    ].filter(([, found]) => !found).map(([name]) => name);
    if (tools.length) items.push(item('missing', 'net.tools', { tools }, docs));
    if (p.utilLinux && l.utilLinux && compareVersions(l.utilLinux, p.utilLinux) < 0) items.push(item('missing', 'net.utillinux', { version: l.utilLinux, min: p.utilLinux }, docs));
    if (l.iptables?.backend === 'legacy' && l.xtablesLock !== true) items.push(item('missing', 'net.legacy', {}, docs));
    if (l.conntrack === 'module') items.push(item('missing', 'net.conntrack.module', {}, docs));
    else if (l.conntrack === 'missing') items.push(item('missing', 'net.conntrack.missing', {}, docs));
    else if (l.conntrack == null) items.push(item('unknown', 'net.conntrack.unknown', {}, docs));
    // Copilot's sandbox also needs /dev/net/tun (`copilot help sandbox`, quoted in L100-02).
    if (p.tun && l.tun === 'missing') items.push(item('missing', 'net.tun', {}, docs));
    if (p.tun && l.tun === 'no-access') items.push(item('missing', 'net.tunaccess', {}, docs));
    const probe = probeOf(f);
    const bubblewrap = probe?.ok ? probe.backends.find((b) => b.backend === 'bubblewrap') : null;
    if (bubblewrap?.capabilities.includes('proxyEnforcement')) items.push(item('ok', 'net.probe.ok', { command: PROBE_COMMAND.linux }));
    else if (bubblewrap) items.push(item('missing', 'net.probe.no', { command: PROBE_COMMAND.linux, warning: bubblewrap.warnings.join(' / ') || '-' }, docs));
    if (items.every((i) => i.state === 'ok')) items.unshift(item('ok', 'net.ok', { conntrack: l.conntrack }));
    return items;
  },

  userns(f) {
    if (!isLinux(f)) return na();
    const docs = ['lab:L300-04'];
    const u = f.linux?.userns ?? {};
    const items = [];
    if (u.apparmorRestrict === 1) items.push(item('missing', 'userns.apparmor', {}, docs));
    if (u.unprivilegedClone === 0) items.push(item('missing', 'userns.clone', {}, docs));
    if (u.maxUserNamespaces === 0) items.push(item('missing', 'userns.max', { setting: 'user.max_user_namespaces' }, docs));
    if (u.maxNetNamespaces === 0) items.push(item('missing', 'userns.max', { setting: 'user.max_net_namespaces' }, docs));
    return items.length ? items : [item('ok', 'userns.ok')];
  },

  'not-root'(f) {
    if (!isLinux(f)) return na();
    return f.linux?.root ? [item('missing', 'root.yes', {}, ['lab:L300-04'])] : [item('ok', 'root.no')];
  },

  'native-build'(f, p) {
    if (!isLinux(f)) return na();
    const l = f.linux ?? {};
    const tools = [['python3', l.python3OnPath], ['make', l.make], ['c++', l.cxx], ...(p.required ? [['cc', l.cc]] : [])]
      .filter(([, found]) => !found).map(([name]) => name);
    if (!tools.length) return [item('ok', 'native.ok')];
    // On Linux the SDK uses node-pty only on Windows, so `npm ci --ignore-scripts` is a way out (05 Setup).
    return [item(p.required ? 'missing' : 'warn', p.required ? 'native.need' : 'native.skip', { tools }, ['setup-ts-linux'])];
  },

  'openssl-dev'(f) {
    if (!isLinux(f)) return na();
    const docs = ['setup-rust-linux'];
    if (!f.linux?.pkgConfig) return [item('missing', 'openssl.pkgconfig', {}, docs)];
    return f.linux.openssl === true ? [item('ok', 'openssl.ok')] : [item('missing', 'openssl.none', {}, docs)];
  },

  python3(f) {
    if (!isLinux(f)) return na();
    return f.linux?.python3 ? [item('ok', 'python.ok')] : [item('missing', 'python.none', {}, ['lab:L300-04'])];
  },

  lxc(f, p) {
    if (!isLinux(f)) return na();
    const docs = ['lab:L300-04'];
    const l = f.linux ?? {};
    const min = p.min ?? '5.0';
    const items = [];
    if (l.lxc == null) items.push(item('missing', 'lxc.none', {}, docs));
    else if (l.lxc === '') items.push(item('unknown', 'lxc.noversion', {}, docs));
    else if (compareVersions(l.lxc, min) < 0) items.push(item('missing', 'lxc.old', { version: l.lxc, min }, docs));
    if (l.udhcpc !== true) items.push(item('missing', 'lxc.udhcpc', {}, docs));
    return items.length ? items : [item('ok', 'lxc.ok', { version: l.lxc })];
  },

  disk(f, p) {
    const free = f.disk?.freeGiB;
    if (typeof free !== 'number') return [item('unknown', 'disk.unread')];
    return [item(free < p.gib ? 'warn' : 'ok', free < p.gib ? 'disk.low' : 'disk.ok', { free, gib: p.gib })];
  },

  'not-musl'(f) {
    if (!isLinux(f)) return na();
    return f.linux?.musl ? [item('missing', 'musl.yes', {}, ['lab:L100-02'])] : [item('ok', 'musl.no')];
  },

  distro(f, p) {
    if (!isLinux(f)) return na();
    const d = f.linux?.distro ?? {};
    const vars = { name: d.name ?? d.id ?? '?', version: d.version ?? '', want: p.version };
    return d.id === p.id && d.version === p.version ? [item('ok', 'distro.ok', vars)] : [item('warn', 'distro.other', vars, ['lab:L400-06'])];
  },
};

/** Runs one check of labs.json on the facts. */
export function runCheck(spec, facts) {
  const fn = CHECKS[spec.check];
  if (!fn) throw new Error(`Unknown check: ${spec.check}`);
  const out = fn(facts, spec);
  const items = (Array.isArray(out) ? out : out.items).map((i) => ({ ...i, check: spec.check }));
  return { check: spec.check, state: Array.isArray(out) ? worst(items.map((i) => i.state)) : out.state, items };
}

/** The text of an item in a language. */
export function message(it, lang) {
  const fn = MESSAGES[lang][it.key];
  if (!fn) throw new Error(`No ${lang} message for ${it.key}`);
  return fn(it.vars, (value) => word(lang, value));
}
