# Policy cookbook

English | [日本語](../ja/09-policy-cookbook.md)

> **Level:** L200–L300 · **Reading time:** about 30 minutes · **Based on:** MXC v1.3.0 (released 2026-12-19). Unless a recipe says otherwise, it was run on 2026-12-26: on Windows with `wxc-exec` (ProcessContainer), and in WSL2 with `lxc-exec` (Bubblewrap).

This page collects containment policies for common tasks, ready to copy. Each recipe has a request for Windows and one for Linux, what happened when we ran it, and what to watch for. Copy a recipe, change the paths and the command, and keep its checks: a policy is only as good as the test that shows what it blocks.

The recipes are request files for the executors, `wxc-exec` on Windows and `lxc-exec` on Linux. The SDKs build the same policies with their own types, as the labs show in TypeScript, C# and Rust. Why each setting behaves the way it does is explained in [Architecture 03: the policy model](architecture/03-policy-model.md).

## Before you start

### The folders

The recipes work on one folder: `C:\mxc-cookbook` on Windows and `/tmp/mxc-cookbook` on Linux.

| Path | Contents | Role in the recipes |
|---|---|---|
| `input/data.txt` | `input data` | Input to read |
| `output/` | Nothing | The only folder that the command writes |
| `project/README.md` | `project readme` | A project file |
| `project/.env` | `API_KEY=not-a-real-key` | A secret file in the project |
| `project/secrets/token.txt` | `token` | A secret folder in the project |
| `outside.txt` | `outside` | A file that no recipe grants |

On Windows, in PowerShell:

```powershell
$root = 'C:\mxc-cookbook'
New-Item -ItemType Directory -Force "$root\input", "$root\output", "$root\project\secrets" | Out-Null
Set-Content "$root\input\data.txt" 'input data'
Set-Content "$root\project\README.md" 'project readme'
Set-Content "$root\project\.env" 'API_KEY=not-a-real-key'
Set-Content "$root\project\secrets\token.txt" 'token'
Set-Content "$root\outside.txt" 'outside'
```

On Linux:

```bash
root=/tmp/mxc-cookbook
mkdir -p "$root/input" "$root/output" "$root/project/secrets"
echo 'input data' > "$root/input/data.txt"
echo 'project readme' > "$root/project/README.md"
echo 'API_KEY=not-a-real-key' > "$root/project/.env"
echo 'token' > "$root/project/secrets/token.txt"
echo 'outside' > "$root/outside.txt"
```

Some recipes write into the folder. To start each recipe from the same state, as we did, remove the folder and create it again.

### Run a recipe

Save a recipe as a file, for example `recipe.json`, and give it to the executor. [05 Setting up MXC](05-setup.md#step-3-get-the-executors) shows where to get the executors, and [step 4](05-setup.md#step-4-check-that-mxc-runs) how to check that they work.

```powershell
wxc-exec.exe recipe.json
```

```bash
lxc-exec recipe.json
```

Add `--dry-run` to check a request without running it. It validates the request and exits, and it catches more than `--probe` ([L200-05](../../workshops/L200-05-pre-run-checks/README.md)).

What comes back:

- The command's own output, and its exit code when it ends by itself.
- When MXC fails, one JSON line on stderr, `{"error":{"code":"…","message":"…"}}`. The executor then exits with -1 for `backend_unavailable` and `backend_error`, and with 1 for the other ten codes ([mxc_error.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/mxc_error.rs#L53-L73)). On Linux, -1 appears as 255. One exception: when a program fails to start with `0xC0000142`, `wxc-exec` prints a `backend_error` with a hint about the UI policy, but exits with the program's own code ([L200-03](../../workshops/L200-03-ui-policy/README.md#3-run-uiprobe-with-no-ui-section)).
- When the command fails by itself, no JSON line: MXC passes the exit code on and adds nothing ([script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L144-L173)). So an exit code of 1 alone does not tell you who failed. Look for the JSON line.
- Warnings, one `{"warning":{"message":"…"}}` line each, also when the run succeeds ([script_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/script_runner.rs#L212-L224)).

### Helpers on the host for the network recipes

Two network recipes need something on the host: a web server on `127.0.0.1:8765`, and a proxy on `127.0.0.1:8766` that allows only `example.com:443`. Save this script as `cookbook-host.mjs`, run it with Node.js in a second terminal, and stop it with <kbd>Ctrl</kbd>+<kbd>C</kbd>:

```js
// cookbook-host.mjs: a loopback web server and an allowlist proxy for the policy cookbook.
import http from 'node:http';
import net from 'node:net';

http.createServer((req, res) => {
  console.log(`server: ${req.method} ${req.url}`);
  res.end('hello from the host\n');
}).listen(8765, '127.0.0.1');

const allowed = new Set(['example.com:443']);
const proxy = http.createServer((req, res) => {
  console.log(`proxy: plain HTTP ${req.url} -> 403`);
  res.writeHead(403).end();
});
proxy.on('connect', (req, client, head) => {
  if (!allowed.has(req.url)) {
    console.log(`proxy: CONNECT ${req.url} -> 403`);
    client.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    return;
  }
  console.log(`proxy: CONNECT ${req.url} -> 200`);
  const [host, port] = req.url.split(':');
  const upstream = net.connect(Number(port), host, () => {
    client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    if (head.length) upstream.write(head);
    upstream.pipe(client);
    client.pipe(upstream);
  });
  upstream.on('error', () => client.destroy());
  client.on('error', () => upstream.destroy());
});
proxy.listen(8766, '127.0.0.1', () => console.log('listening on 127.0.0.1:8765 and 127.0.0.1:8766'));
```

The proxy is for these recipes only: it checks the host and the port of each `CONNECT` request, and nothing else. [L400-03](../../workshops/L400-03-credential-proxy/README.md) builds a proxy that also handles credentials.

### Rules for every recipe

1. **Write the defaults that you rely on.** Network and UI default to deny when they are omitted, but the policy reference adds: "An omitted section is not proof that every backend enforces a restriction" ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L41)). Every recipe here writes `"egress": { "default": "deny" }`.
2. **Set `cwd` to a folder that the policy grants.** Without `cwd`, ProcessContainer starts the command in the first existing `readwritePaths` folder, else in the first existing `readonlyPaths` folder, else in the root of the system drive, and Bubblewrap picks no folder from the policy ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L468-L485)). The container cannot read the drive root: there, `cmd.exe` printed `The current directory is invalid.` and could not start other programs, while its built-in commands ran.
3. **Use full paths.** ProcessContainer rejects paths that are not fully qualified, and Bubblewrap and LXC reject a `..` segment ([Architecture 03](architecture/03-policy-model.md#filesystem)).
4. **Test what must fail next to what must work.** Each recipe runs commands that should be blocked, and the tables show both.
5. **Read stderr, not only the exit code**, as described in [Run a recipe](#run-a-recipe).

<!-- figure:F09 -->
![Figure F09: The same denial reads differently on Windows and Linux](../../assets/figures/en/denials-per-os.svg)

<details>
<summary>Description of Figure F09</summary>

A table showing that the same denial reads differently on Windows and Linux. The rows are eight moments when a command was blocked or stopped, the columns are Windows (ProcessContainer) and Linux (Bubblewrap), and each cell is a short form of what was printed when the recipes ran on 2026-12-26 with wxc-exec and lxc-exec. In the four file rows, Windows printed "Access is denied." every time. Linux printed No such file or directory for reading a file with no grant and for reading in a denied folder, Permission denied for reading a denied file, and Read-only file system for writing to a read-only path. An outline and note 1 around the first three Linux cells say that Linux shows how a path is hidden: a path with no grant does not exist, a denied folder is empty, and a denied file is a /dev/null that cannot be opened. For reaching an address that no rule allows and for going around the proxy, Windows failed with curl: (7) after 5 ms and 4 ms, and Linux timed out after 5 seconds with curl: (28); note 2 on these two Linux cells says that Linux timed out while Windows failed at once; with rules or a proxy, curl on Linux waited for its own timeout. For reaching a host that the proxy refuses, both systems got response 403, but curl exited with 7 on Windows and 56 on Linux. For running past process.timeout, both systems gave backend\_error, with exit code -1 on Windows and 255 on Linux. One outline and note 3 around these two rows say that exit codes look different on each system: on the same 403, the two curl versions exited with 7 and 56, and Linux shells show -1 as 255, so check for the 403 or backend\_error, not the exit code. A highlighted band at the bottom gives the conclusion: test that access fails, not for one message; run what must fail next to what must work, on each system, and give every client a timeout.

</details>
<!-- /figure:F09 -->

## Recipes at a glance

| Recipe | Use it when | Main setting | Windows | Linux |
|---|---|---|---|---|
| [Read inputs and write one folder](#read-inputs-and-write-one-folder) | A command turns input files into output files | `filesystem` | Yes | Yes |
| [Keep secrets out of a writable project](#keep-secrets-out-of-a-writable-project) | The command changes a project that holds secrets | `filesystem.deniedPaths` | Yes | Yes |
| [List a folder without reading its files](#list-a-folder-without-reading-its-files) | A tool needs the names of files, not their contents | `processContainer.filesystem.enumeratePaths` | Yes | — |
| [Pass only the variables a command needs](#pass-only-the-variables-a-command-needs) | The command must not see the variables saved in your profile | `process.env` | Yes | Yes |
| [Block all network traffic](#block-all-network-traffic) | The command needs no network | `network` | Yes | Yes |
| [Allow one destination](#allow-one-destination) | One service at a known address | `network.egress.allow` | Yes | Yes |
| [Reach a server on the host](#reach-a-server-on-the-host) | A local service on `127.0.0.1` | `network.ingress.hostLoopback` | Yes | Refused |
| [Send all traffic through your proxy](#send-all-traffic-through-your-proxy) | Destinations by host name, decided by your proxy | `runtimeConfig.networkProxy` | Yes | Yes |
| [Stop a command that runs too long](#stop-a-command-that-runs-too-long) | Every command | `process.timeout` | Yes | Yes |
| [Allow a program with a user interface](#allow-a-program-with-a-user-interface) | Programs that need windows | `ui` | From L200-03 | — |
| [Build a policy from a run](#build-a-policy-from-a-run) | You do not know what the command needs | `processContainer.captureDenials` | Yes | — |
| [Contain an agent's tool command](#contain-an-agents-tool-command) | A model chooses the commands | All of the above | Yes | Yes |
| [Keep a container between commands](#keep-a-container-between-commands) | Several commands share one container | Lifecycle requests | From L300-02 and L300-03 | — |

"—" means that the recipe has no Linux version. "From" means that the requests come from a lab and were not run again for this page.

## Files

### Read inputs and write one folder

Use this when a command turns input files into output files: a converter, a build step or a test run.

Windows:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "filesystem": {
    "readonlyPaths": ["C:\\mxc-cookbook\\input"],
    "readwritePaths": ["C:\\mxc-cookbook\\output"]
  },
  "network": { "egress": { "default": "deny" } },
  "process": {
    "commandLine": "cmd.exe /d /c type C:\\mxc-cookbook\\input\\data.txt & copy /y C:\\mxc-cookbook\\input\\data.txt C:\\mxc-cookbook\\output\\copy.txt & echo x> C:\\mxc-cookbook\\input\\new.txt & type C:\\mxc-cookbook\\outside.txt",
    "cwd": "C:\\mxc-cookbook\\output",
    "timeout": 30000
  }
}
```

Linux:

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "filesystem": {
    "readonlyPaths": ["/tmp/mxc-cookbook/input"],
    "readwritePaths": ["/tmp/mxc-cookbook/output"]
  },
  "network": { "egress": { "default": "deny" } },
  "process": {
    "commandLine": "cat /tmp/mxc-cookbook/input/data.txt; cp /tmp/mxc-cookbook/input/data.txt /tmp/mxc-cookbook/output/copy.txt && echo copied; echo x > /tmp/mxc-cookbook/input/new.txt; cat /tmp/mxc-cookbook/outside.txt",
    "cwd": "/tmp/mxc-cookbook/output",
    "timeout": 30000
  }
}
```

| Check | Windows | Linux |
|---|---|---|
| Read `input/data.txt` | `input data` | `input data` |
| Copy it into `output` | `1 file(s) copied.` | `copied` |
| Write into `input` | `Access is denied.` | `sh: 1: cannot create /tmp/mxc-cookbook/input/new.txt: Read-only file system` |
| Read `outside.txt`, which has no grant | `Access is denied.` | `cat: /tmp/mxc-cookbook/outside.txt: No such file or directory` |
| Exit code | 1 | 1 |

On both systems, `output/copy.txt` was the only new file on the host.

- The exit code is the command's own: `type` and `cat` failed last. MXC printed no error.
- On Linux, a path without a grant does not exist in the sandbox. Bubblewrap builds the sandbox's file system from a read-only baseline and the grants, and `/tmp` is private and empty ([Architecture 07](architecture/07-linux-backends.md#the-baseline-sandbox)). On Windows, the file is there, but opening it is denied.

### Keep secrets out of a writable project

Use this when a command must change a project that also holds secrets, such as an `.env` file or a folder of keys.

Windows:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "filesystem": {
    "readwritePaths": ["C:\\mxc-cookbook\\project"],
    "deniedPaths": ["C:\\mxc-cookbook\\project\\secrets", "C:\\mxc-cookbook\\project\\.env"]
  },
  "network": { "egress": { "default": "deny" } },
  "process": {
    "commandLine": "cmd.exe /d /c type README.md & echo x> notes.txt & type .env & type secrets\\token.txt & echo x> secrets\\new.txt",
    "cwd": "C:\\mxc-cookbook\\project",
    "timeout": 30000
  }
}
```

Linux:

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "filesystem": {
    "readwritePaths": ["/tmp/mxc-cookbook/project"],
    "deniedPaths": ["/tmp/mxc-cookbook/project/secrets", "/tmp/mxc-cookbook/project/.env"]
  },
  "network": { "egress": { "default": "deny" } },
  "process": {
    "commandLine": "cat README.md; echo x > notes.txt && echo wrote notes.txt; cat .env; echo \".env exit=$?\"; cat secrets/token.txt; echo x > secrets/new.txt",
    "cwd": "/tmp/mxc-cookbook/project",
    "timeout": 30000
  }
}
```

| Check | Windows | Linux |
|---|---|---|
| Read `README.md` | `project readme` | `project readme` |
| Write `notes.txt` into the project | Written | `wrote notes.txt` |
| Read `.env`, a denied file | `Access is denied.` | `cat: .env: Permission denied` |
| Read `secrets/token.txt`, in a denied folder | `Access is denied.` | `cat: secrets/token.txt: No such file or directory` |
| Write into `secrets` | `Access is denied.` | `sh: 1: cannot create secrets/new.txt: Read-only file system` |
| Exit code | 1 | 2, from the failed redirection |

- A denied path inside a read-write grant stays denied on both systems. The schema documents this combination for ProcessContainer ([Architecture 03](architecture/03-policy-model.md#overlapping-paths)). Bubblewrap mounts deeper paths after their parents, so the denial wins ([Architecture 07](architecture/07-linux-backends.md#filesystem-policy-as-mounts)).
- The errors differ by system. Bubblewrap puts an empty read-only folder over a denied folder, and `/dev/null` on a mount without device access over a denied file ([Architecture 07](architecture/07-linux-backends.md#filesystem-policy-as-mounts)). Test that the access fails, not for one message.
- On Windows, `deniedPaths` needs native support, which `wxc-exec --probe` reports as `baseContainerSupportsDenyPaths`. Without it, MXC rejects the request before it runs ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L575-L577)).

### List a folder without reading its files

Windows only. Use this when a tool needs to see which files exist, for example to search a tree, but must not read them.

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "filesystem": { "readwritePaths": ["C:\\mxc-cookbook\\output"] },
  "network": { "egress": { "default": "deny" } },
  "processContainer": {
    "filesystem": { "enumeratePaths": ["C:\\mxc-cookbook"] }
  },
  "process": {
    "commandLine": "cmd.exe /d /c (for %f in (C:\\mxc-cookbook\\*) do @echo %~nxf) & (for /d %f in (C:\\mxc-cookbook\\*) do @echo %~nxf\\) & type C:\\mxc-cookbook\\outside.txt",
    "cwd": "C:\\mxc-cookbook\\output",
    "timeout": 30000
  }
}
```

| Check | With `enumeratePaths` | The same request without `processContainer` |
|---|---|---|
| List the files in `C:\mxc-cookbook` | `outside.txt` | Nothing |
| List its folders | `input\`, `output\`, `project\` | Nothing |
| Read `outside.txt` | `Access is denied.` | `Access is denied.` |
| Exit code | 1 | 1 |

- The setting belongs to ProcessContainer. It needs PSEC 1.1, which the probe reports as `baseContainerSupportsEnumeratePaths`, and it cannot be combined with `leastPrivilege`. Other backends reject it ([Architecture 03](architecture/03-policy-model.md#enumeration-only-access)).
- The command lists with `for`, not `dir`: `dir` printed `Access is denied.` unless the policy also let it read `C:\` ([L200-01](../../workshops/L200-01-filesystem-policy/README.md#part-3-a-folder-that-can-be-listed-but-not-read)).

## Environment

### Pass only the variables a command needs

Use this when a command must not see the variables saved in your user profile, or must run with a fixed environment.

Windows. `<user>` stands for your account name; put the value of `$env:LOCALAPPDATA` there:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "network": { "egress": { "default": "deny" } },
  "process": {
    "commandLine": "cmd.exe /d /c set",
    "env": [
      "APP_MODE=test",
      "SystemRoot=C:\\Windows",
      "LOCALAPPDATA=C:\\Users\\<user>\\AppData\\Local"
    ],
    "timeout": 30000
  }
}
```

Linux:

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "network": { "egress": { "default": "deny" } },
  "process": {
    "commandLine": "env",
    "env": ["APP_MODE=test"],
    "timeout": 30000
  }
}
```

The script that ran the recipes set `HOST_SECRET` in its own environment. On Windows, the command printed these eight variables, with `…` in place of an ID:

```text
APP_MODE=test
COMSPEC=C:\WINDOWS\SYSTEM32\cmd.exe
LOCALAPPDATA=C:\Users\<user>\AppData\Local\Packages\sandbox.{…}\AC
PATHEXT=.COM;.EXE;.BAT;.CMD;.VBS;.JS;.WS;.MSC
PROMPT=$P$G
SystemRoot=C:\Windows
TEMP=C:\Users\<user>\AppData\Local\Packages\sandbox.{…}\AC\Temp
TMP=C:\Users\<user>\AppData\Local\Packages\sandbox.{…}\AC\Temp
```

On Linux:

```text
APP_MODE=test
PWD=/
```

- `HOST_SECRET` appeared on neither system: MXC does not pass the caller's environment on ([L200-01](../../workshops/L200-01-filesystem-policy/README.md#part-4-the-environment)).
- A supplied `env` replaces the default environment, and `inheritDefaultEnv: true` layers it over the default instead ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L506-L521)). Without `env`, the command gets the backend's default. On Windows that is the environment of your user profile, with any token saved there ([L400-03](../../workshops/L400-03-credential-proxy/README.md)).
- Windows requires `SystemRoot` and `LOCALAPPDATA`. Without them, MXC refuses the request before it starts ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L523-L529)). Any value passes that check, but Windows created the container's private folder under the `LOCALAPPDATA` that you pass, and pointed `LOCALAPPDATA`, `TEMP` and `TMP` there ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L531-L533)). The folder was gone after the run. Pass your real `LOCALAPPDATA`.
- `cmd.exe` added `COMSPEC`, `PATHEXT` and `PROMPT` ([L200-01](../../workshops/L200-01-filesystem-policy/README.md#part-4-the-environment)).
- Add `PATH` when the command starts programs by name. With only `SystemRoot` and `LOCALAPPDATA`, `cmd.exe /d /c curl.exe --version` printed `'curl.exe' is not recognized as an internal or external command, operable program or batch file.` On Linux, `sh` searches a built-in path when `PATH` is unset ([L200-01](../../workshops/L200-01-filesystem-policy/README.md#part-4-the-environment)).
- On Linux, `PWD=/` because the request has no `cwd` and the script ran outside the sandbox's folders ([L200-01](../../workshops/L200-01-filesystem-policy/README.md#part-2-the-working-directory)).

## Network

### Block all network traffic

Use this for every command that needs no network. Outbound, inbound and host-loopback traffic all default to deny, also when `network` is omitted ([Architecture 03](architecture/03-policy-model.md#network)). Write it anyway, as rule 1 says. The [agent recipe](#contain-an-agents-tool-command) writes all three directions:

```json
{
  "network": {
    "egress": { "default": "deny" },
    "ingress": { "default": "deny", "hostLoopback": "deny" }
  }
}
```

With it, `curl https://1.1.1.1/` failed on both systems: `curl: (7) Failed to connect to 1.1.1.1:443 after 15 ms` on Windows, and the same error after 0 ms on Linux. On Linux, outbound deny with no rules and no proxy is the isolated mode: the sandbox has its own loopback interface and nothing else ([Architecture 07](architecture/07-linux-backends.md#network-modes-inside)).

### Allow one destination

Use this when the command must reach one service at a known address and port.

Windows:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "filesystem": { "readwritePaths": ["C:\\mxc-cookbook\\output"] },
  "network": {
    "egress": {
      "default": "deny",
      "allow": [{ "to": [{ "cidr": "1.1.1.1/32" }], "ports": [{ "protocol": "tcp", "port": 443 }] }]
    }
  },
  "process": {
    "commandLine": "cmd.exe /d /c curl.exe -sS -o NUL -w \"1.1.1.1: HTTP %{http_code}\\n\" --max-time 5 https://1.1.1.1/ & curl.exe -sS -o NUL --max-time 5 https://1.0.0.1/ || echo 1.0.0.1: blocked",
    "cwd": "C:\\mxc-cookbook\\output",
    "timeout": 30000
  }
}
```

Linux:

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "filesystem": { "readwritePaths": ["/tmp/mxc-cookbook/output"] },
  "network": {
    "egress": {
      "default": "deny",
      "allow": [{ "to": [{ "cidr": "1.1.1.1/32" }], "ports": [{ "protocol": "tcp", "port": 443 }] }]
    }
  },
  "process": {
    "commandLine": "curl -sS -o /dev/null -w '1.1.1.1: HTTP %{http_code}\\n' --max-time 5 https://1.1.1.1/; curl -sS -o /dev/null --max-time 5 https://1.0.0.1/ || echo 1.0.0.1: blocked",
    "cwd": "/tmp/mxc-cookbook/output",
    "timeout": 30000
  }
}
```

| Check | Windows | Linux |
|---|---|---|
| `https://1.1.1.1/`, allowed | `1.1.1.1: HTTP 301` | `1.1.1.1: HTTP 301` |
| `https://1.0.0.1/`, not allowed | `curl: (7) Failed to connect to 1.0.0.1:443 after 5 ms: Could not connect to server` | `curl: (28) Connection timed out after 5003 milliseconds` |
| Time for the whole run | 1.5 seconds | 5.3 seconds |

- Rules are numeric: address ranges and ports, not host names ([Architecture 03](architecture/03-policy-model.md#network)). For destinations by name, use [a proxy](#send-all-traffic-through-your-proxy).
- On Linux, a rule switches Bubblewrap to the firewall-enforced mode ([Architecture 07](architecture/07-linux-backends.md#network-modes-inside)). There, the connection to the other address was not refused but timed out, so give every client a timeout, as `--max-time` does here. On Windows, it failed at once.

### Reach a server on the host

Windows only. Use this when the command must reach a service on your machine that listens on `127.0.0.1`, such as a test server. Start [the helper](#helpers-on-the-host-for-the-network-recipes) first.

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "network": {
    "egress": { "default": "deny" },
    "ingress": { "hostLoopback": "allow" }
  },
  "process": {
    "commandLine": "curl.exe -sS --max-time 5 http://127.0.0.1:8765/",
    "timeout": 30000
  }
}
```

| Request | Result |
|---|---|
| This request | `hello from the host`, exit 0 |
| The same without `ingress` | `curl: (7) Failed to connect to 127.0.0.1:8765 after 0 ms: Could not connect to server`, exit 7 |
| The same on Linux, with `"containment": "bubblewrap"` and the host's address in the sandbox, `10.0.2.2` | Refused in 12 ms, exit 255 |

On Linux, `lxc-exec` printed:

```text
{"error":{"code":"backend_error","message":"Bubblewrap: network.ingress.hostLoopback='allow' is not supported. The sandbox's loopback belongs to its own network namespace and is not the host's, so the host cannot dial a sandbox listener and nothing bridges the two. Use network.ingress.hostLoopback='deny'."}}
```

- On Windows, the setting needs native support, which the probe reports as `baseContainerSupportsIngressHostLoopbackAllow`. It asks for both directions, and which ones work depends on the Windows build ([L200-02](../../workshops/L200-02-network-policy/README.md#part-4-the-hosts-loopback)).
- The request runs `curl.exe` directly, so it needs no folder and no `cwd`.
- On Linux, Bubblewrap refuses the setting ([bwrap_command.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L633)), and drops traffic to `10.0.2.2` ahead of every rule ([L200-02](../../workshops/L200-02-network-policy/README.md#part-4-the-hosts-loopback)).

### Send all traffic through your proxy

Use this when the command needs destinations by host name, or when every connection should be decided and logged in one place. Start [the helper](#helpers-on-the-host-for-the-network-recipes) first. The two systems need different policies.

Windows:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "filesystem": { "readwritePaths": ["C:\\mxc-cookbook\\output"] },
  "network": {
    "egress": { "default": "deny" },
    "ingress": { "default": "allow", "hostLoopback": "allow" }
  },
  "runtimeConfig": { "networkProxy": "http://127.0.0.1:8766" },
  "process": {
    "commandLine": "cmd.exe /d /c curl.exe -sS -o NUL -w \"example.com: HTTP %{http_code}\\n\" --max-time 10 https://example.com/ & curl.exe -sS -o NUL --max-time 10 https://www.bing.com/ || echo www.bing.com: refused & curl.exe -sS -o NUL --max-time 5 --noproxy * https://1.1.1.1/ || echo direct: blocked",
    "cwd": "C:\\mxc-cookbook\\output",
    "timeout": 60000
  }
}
```

Linux:

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "filesystem": { "readwritePaths": ["/tmp/mxc-cookbook/output"] },
  "network": { "egress": { "default": "deny" } },
  "runtimeConfig": { "networkProxy": "http://127.0.0.1:8766" },
  "process": {
    "commandLine": "curl -sS -o /dev/null -w 'example.com: HTTP %{http_code}\\n' --max-time 10 https://example.com/; curl -sS -o /dev/null --max-time 10 https://www.bing.com/ || echo www.bing.com: refused; curl -sS -o /dev/null --max-time 5 --noproxy '*' https://1.1.1.1/ || echo direct: blocked",
    "cwd": "/tmp/mxc-cookbook/output",
    "timeout": 60000
  }
}
```

| Check | Windows | Linux |
|---|---|---|
| `https://example.com/` through the proxy, on its list | `example.com: HTTP 200` | `example.com: HTTP 200` |
| `https://www.bing.com/` through the proxy, not on its list | `curl: (7) CONNECT tunnel failed, response 403` | `curl: (56) CONNECT tunnel failed, response 403` |
| `https://1.1.1.1/` directly, with `--noproxy` | `curl: (7) Failed to connect to 1.1.1.1:443 after 4 ms: Could not connect to server` | `curl: (28) Connection timed out after 5002 milliseconds` |
| What the proxy logged | `CONNECT example.com:443 -> 200` and `CONNECT www.bing.com:443 -> 403` | The same |

- MXC gave the command the proxy's address in the usual proxy variables, and curl used them. On Linux, they point at `10.0.2.2`, where the sandbox reaches the proxy on the host ([L200-02](../../workshops/L200-02-network-policy/README.md#part-6-your-own-allowlisting-proxy)).
- The proxy decides, and MXC makes it the only way out. The direct connection failed because outbound traffic was denied. The contract warns that "a cooperative proxy setting alone is not a guarantee that arbitrary direct sockets are blocked", and a proxy cannot be combined with direct rules ([Architecture 03](architecture/03-policy-model.md#a-caller-managed-proxy)).
- On Windows, a proxy without a package identity, like this one, needs `ingress.default: "allow"` and `hostLoopback: "allow"`. Bubblewrap refuses both, and needs only the outbound deny. Windows refuses the Linux policy with `malformed_request`, and Linux refuses the Windows policy with `backend_error` ([L200-02](../../workshops/L200-02-network-policy/README.md#part-6-your-own-allowlisting-proxy)).
- The ProcessContainer guide calls this Windows form "the lowest-enforcement deployment option", "intended primarily for development and debugging" ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L177-L181)). A proxy with an identity, named in `processContainer.network.allowedProxyPeer`, adds enforcement by Windows, and a packaged AppContainer proxy gets the most ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L214-L225)).
- The two versions of curl reported the refused tunnel with different exit codes. Check for the 403, not for an exit code.

## Process and UI

### Stop a command that runs too long

Use this for every command. Pick a limit above the longest normal run.

Windows:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "network": { "egress": { "default": "deny" } },
  "process": {
    "commandLine": "cmd.exe /d /c echo started & for /l %i in (0,0,1) do @rem",
    "timeout": 3000
  }
}
```

Linux:

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "network": { "egress": { "default": "deny" } },
  "process": {
    "commandLine": "echo started; sleep 30; echo finished",
    "timeout": 3000
  }
}
```

| Check | Windows | Linux |
|---|---|---|
| Output before the limit | `started` | `started` |
| On stderr | `{"error":{"code":"backend_error","message":"script timed out after 3000ms: script timed out after 3000ms"}}` | `{"error":{"code":"backend_error","message":"script timed out after 3000ms: Bubblewrap: script timed out"}}` |
| Exit code | -1 | 255 |
| Time for the whole run | 3.3 seconds | 3.0 seconds |

- `process.timeout` is in milliseconds, and what `0` means depends on the backend ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L500)). On ProcessContainer, it limits the wait for the command, not the teardown after it, and it does not confirm that every child process has exited ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L502)).
- A timeout is a `backend_error`, so both executors exit with -1. Linux shows it as 255, and Node.js on Windows reports it as 4294967295.
- The output written before the limit was kept.
- The Windows command is a loop that keeps one core busy. In the container, `timeout.exe` and `waitfor.exe` ended at once without output.

### Allow a program with a user interface

Windows only. These requests come from [L200-03](../../workshops/L200-03-ui-policy/README.md), which ran them on 2026-12-23. They were not run again for this page.

With no `ui` section, `ui.disable` is `true`, and Windows blocks the system calls of the user interface. Programs that import `user32.dll` then fail before they start with `0xC0000142`, including console programs such as Node.js, Git and PowerShell. `cmd.exe` and `curl.exe` still run ([L200-03](../../workshops/L200-03-ui-policy/README.md#3-run-uiprobe-with-no-ui-section)). To run such a program, allow the user interface:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "process": {
    "commandLine": "C:\\mxc-ui\\bin\\UiProbe.exe info",
    "timeout": 30000
  },
  "filesystem": {
    "readonlyPaths": ["C:\\mxc-ui\\bin"]
  },
  "ui": {
    "disable": false
  }
}
```

- `ui.disable: false` lets the program create windows. The clipboard and input injection stay blocked unless you allow them with `ui.clipboard` (`none`, `read`, `write` or `all`) and `ui.injection` ([Architecture 03](architecture/03-policy-model.md#ui)).
- `processContainer.ui` adds Windows settings such as desktop isolation and the IME. [L200-03](../../workshops/L200-03-ui-policy/README.md#5-isolate-atoms-and-windows) tries them one by one, up to [`relaxed.json`](../../workshops/L200-03-ui-policy/configs/relaxed.json), which allows everything.
- IsolationSession and WSLc reject a `ui` section, and Seatbelt enforces its own UI policy on macOS ([Architecture 03](architecture/03-policy-model.md#ui)).

## Build a policy from a run

Windows only. Learning Mode also exists on macOS Seatbelt, and the Linux backends do not have it ([Architecture 11](architecture/11-learning-mode-internals.md)). Use it when you do not know which files a command needs: let MXC record what it blocks, then grant only what the task needs.

1. Run the command with the policy that you have, and add `captureDenials` in `block` mode. Access stays denied and is recorded ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L297-L306)). The command of this recipe reads `input`, which the policy does not grant yet:

   ```json
   {
     "version": "1.0.0",
     "containment": "processcontainer",
     "filesystem": { "readwritePaths": ["C:\\mxc-cookbook\\output"] },
     "network": { "egress": { "default": "deny" } },
     "processContainer": {
       "captureDenials": { "mode": "block", "outputPath": "C:\\mxc-cookbook\\denials.json" }
     },
     "process": {
       "commandLine": "cmd.exe /d /c type C:\\mxc-cookbook\\input\\data.txt & echo x> C:\\mxc-cookbook\\output\\result.txt",
       "cwd": "C:\\mxc-cookbook\\output",
       "timeout": 60000
     }
   }
   ```

   The command printed `Access is denied.`, and `wxc-exec` printed one line on stderr that points at the record:

   ```text
   {"type":"captureDenials","outputPath":"C:\\mxc-cookbook\\denials.<run-id>.json","exitCode":0,"totalDenials":7,"deniedResourcesTruncated":false}
   ```

   MXC puts a run ID, the process ID and a random suffix, into the file name, so that runs do not overwrite each other ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L566-L578)). A `denials.<run-id>.verbose.json` was written next to it.

2. Read the record. Its `denials` list had seven entries. Each also has the process ID and a time stamp; `<SID>` stands for your account's security identifier:

   | `resourceType` | `accessType` | `resource` |
   |---|---|---|
   | `file` | `write` | `C:\WINDOWS` |
   | `other` | `read` | `\REGISTRY\USER\<SID>\Console` |
   | `ui` | `unknown` | `ConvertToGui` |
   | `file` | `read` | `C:\` |
   | `file` | `write` | `C:\` |
   | `file` | `read` | `C:\mxc-cookbook\` |
   | `file` | `read` | `C:\mxc-cookbook\input\` |

3. Grant only what the task needs. The task reads `input`, so add it read-only. The other entries appeared in both runs, and the command did its work without them; [L300-01](../../workshops/L300-01-learning-mode/README.md) found the write check on `C:\WINDOWS` in every record.

4. Run again with the grant:

   ```json
   {
     "version": "1.0.0",
     "containment": "processcontainer",
     "filesystem": {
       "readonlyPaths": ["C:\\mxc-cookbook\\input"],
       "readwritePaths": ["C:\\mxc-cookbook\\output"]
     },
     "network": { "egress": { "default": "deny" } },
     "processContainer": {
       "captureDenials": { "mode": "block", "outputPath": "C:\\mxc-cookbook\\denials.json" }
     },
     "process": {
       "commandLine": "cmd.exe /d /c type C:\\mxc-cookbook\\input\\data.txt & echo x> C:\\mxc-cookbook\\output\\result.txt",
       "cwd": "C:\\mxc-cookbook\\output",
       "timeout": 60000
     }
   }
   ```

   The command printed `input data`, and the record had six entries: the same as before, without `C:\mxc-cookbook\input\`.

5. Remove `captureDenials`, and test the result without recording. Here, that is the policy of [Read inputs and write one folder](#read-inputs-and-write-one-folder), whose checks also show what must fail.

- The record names your account's security identifier and your folders. Check it before you share it.
- `mode: "allow"` lets every access through and records it ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L173-L176)), which "relaxes deny-by-default" ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L297-L301)). `wxc-exec --audit` uses it and suggests a policy, but its grants were far broader than the task needed ([L300-01](../../workshops/L300-01-learning-mode/README.md#5-let-wxc-exec-suggest-a-policy)). Build the policy from `block` records instead.

## Agents and tools

### Contain an agent's tool command

Use this when a model chooses a command and the host runs it. The host chooses the policy: the command may read the project and write one folder, but must not change the project, read its secrets or reach the network.

Windows:

```json
{
  "version": "1.0.0",
  "containment": "processcontainer",
  "filesystem": {
    "readonlyPaths": ["C:\\mxc-cookbook\\project"],
    "readwritePaths": ["C:\\mxc-cookbook\\output"],
    "deniedPaths": ["C:\\mxc-cookbook\\project\\secrets", "C:\\mxc-cookbook\\project\\.env"]
  },
  "network": {
    "egress": { "default": "deny" },
    "ingress": { "default": "deny", "hostLoopback": "deny" }
  },
  "process": {
    "commandLine": "cmd.exe /d /c type C:\\mxc-cookbook\\project\\README.md & echo summary> C:\\mxc-cookbook\\output\\summary.txt & echo x> C:\\mxc-cookbook\\project\\changed.txt & type C:\\mxc-cookbook\\project\\.env & curl.exe -sS -o NUL --max-time 5 https://1.1.1.1/ || echo network: blocked",
    "cwd": "C:\\mxc-cookbook\\output",
    "env": ["CI=true"],
    "inheritDefaultEnv": true,
    "timeout": 60000
  }
}
```

Linux:

```json
{
  "version": "1.0.0",
  "containment": "bubblewrap",
  "filesystem": {
    "readonlyPaths": ["/tmp/mxc-cookbook/project"],
    "readwritePaths": ["/tmp/mxc-cookbook/output"],
    "deniedPaths": ["/tmp/mxc-cookbook/project/secrets", "/tmp/mxc-cookbook/project/.env"]
  },
  "network": {
    "egress": { "default": "deny" },
    "ingress": { "default": "deny", "hostLoopback": "deny" }
  },
  "process": {
    "commandLine": "cat /tmp/mxc-cookbook/project/README.md; echo summary > /tmp/mxc-cookbook/output/summary.txt && echo wrote summary.txt; echo x > /tmp/mxc-cookbook/project/changed.txt; cat /tmp/mxc-cookbook/project/.env; echo \".env exit=$?\"; curl -sS -o /dev/null --max-time 5 https://1.1.1.1/ || echo network: blocked",
    "cwd": "/tmp/mxc-cookbook/output",
    "env": ["CI=true"],
    "inheritDefaultEnv": true,
    "timeout": 60000
  }
}
```

| Check | Windows | Linux |
|---|---|---|
| Read the project's `README.md` | `project readme` | `project readme` |
| Write `output/summary.txt` | Written | `wrote summary.txt` |
| Write into the project | `Access is denied.` | `sh: 1: cannot create /tmp/mxc-cookbook/project/changed.txt: Read-only file system` |
| Read `.env` | `Access is denied.` | `cat: /tmp/mxc-cookbook/project/.env: Permission denied` |
| Reach `https://1.1.1.1/` | `network: blocked`, after `curl: (7)` in 15 ms | `network: blocked`, after `curl: (7)` in 0 ms |
| Exit code | 0 | 0 |

- The exit code is 0, from the last command, although three steps failed. Judge a tool call by its results, not by the exit code alone.
- `inheritDefaultEnv: true` keeps the default environment and adds `CI=true`. On Windows, the default is the environment of your user profile. For a tool that handles credentials, pass your own `env`, as in [Pass only the variables a command needs](#pass-only-the-variables-a-command-needs).
- [L400-01](../../workshops/L400-01-agent-tool-sandbox/README.md) builds this into an agent with the GitHub Copilot SDK: the model chooses each command, the host chooses the policy, and a person decides whether to widen it.

### Run a local MCP server

[L400-02](../../workshops/L400-02-mcp-server-sandbox/README.md) runs a local MCP server in a sandbox, and the app still talks MCP over the server's stdin and stdout. Give the server its runtime and code, its data read-only, one folder to write, and no network unless its tools need it.

### Keep credentials out of the workload

[L400-03](../../workshops/L400-03-credential-proxy/README.md) denies the secret files, gives the workload a placeholder instead of the token, and lets a proxy on the host put the real token in, only for the right host. The workload can use the API without ever holding the token.

## Keep a container between commands

Windows only. Several commands can share one container through lifecycle requests: provision, start, exec, stop and deprovision. In the V1 SDKs, IsolationSession and WSLc are the backends with these phases ([Architecture 10](architecture/10-lifecycle-and-io.md)). These provision requests come from the labs, which ran them on 2026-12-24. They were not run again for this page. `wxc-exec` runs them with `--operation provision` and prints the container's ID for the next phases; step 4 of each lab shows the commands.

IsolationSession, from [L300-02](../../workshops/L300-02-isolation-session/README.md#4-leave-a-container-behind-and-run-again):

<!-- mxc-config: phase=provision -->
```json
{
  "version": "1.0.0",
  "containment": "isolation_session",
  "network": {
    "egress": { "default": "allow" },
    "ingress": { "default": "allow", "hostLoopback": "allow" }
  }
}
```

IsolationSession cannot restrict networking, so its request must allow all three directions ([Architecture 03](architecture/03-policy-model.md#backend-notes)). It runs the commands as a separate user on your PC.

WSLc, from [L300-03](../../workshops/L300-03-wslc/README.md#4-leave-a-container-behind-and-run-again):

<!-- mxc-config: phase=provision -->
```json
{
  "version": "1.0.0",
  "containment": "wslc",
  "network": {
    "egress": { "default": "deny" },
    "ingress": { "default": "deny", "hostLoopback": "deny" }
  },
  "wslc": {
    "provision": { "image": "alpine:latest" }
  }
}
```

The container runs the `alpine:latest` image. With all three directions denied and no rules, it has no network ([Architecture 06](architecture/06-wslc.md#networking)).

## Pitfalls

| Pitfall | What happened | Do this |
|---|---|---|
| No folder granted and no `cwd` (Windows) | The command started in `C:\`. `cmd.exe` printed `The current directory is invalid.` and could not start other programs | Set `cwd` to a granted folder |
| An explicit `cwd` that does not exist (Windows) | No error: the command started in `C:\WINDOWS\System32` ([Architecture 03](architecture/03-policy-model.md#process-settings-that-affect-containment)) | Check that the folder exists and is granted |
| `dir` on Windows | `Access is denied.` without a grant on `C:\` | List with `for` |
| `%errorlevel%` later on the same `cmd.exe` line | `cmd.exe` expands it when it reads the line, before any command runs: `curl.exe … & echo %errorlevel%` printed 0 although `curl.exe` was not found | Use `\|\|` and `&&`, or separate commands |
| `\|\| echo blocked` after a program that did not start | It looks like a block | Keep the program's own error in the output, and check one request that must succeed |
| Your own `env` without `PATH` (Windows) | `'curl.exe' is not recognized as an internal or external command` | Add `PATH`, or use `inheritDefaultEnv` |
| `env` without `SystemRoot` or `LOCALAPPDATA` (Windows) | Refused before the start with `policy_validation` | Pass both |
| A denied destination on Linux with network rules | The client waited until its own timeout | Give every client a timeout |
| The proxy policy of the other system | `malformed_request` on Windows, `backend_error` on Linux | One policy per system |
| A `deniedPaths` entry that does not exist, under a read-only grant, with bwrap older than 0.11.0 | `backend_error` before the start ([Architecture 07](architecture/07-linux-backends.md#filesystem-policy-as-mounts)) | Create the path first |
| Exit code 1 | The command or MXC can return it | Look for the JSON line on stderr |
| A Learning Mode record | It contains your security identifier and your folders | Check it before you share it |

## What was verified

| Item | Value |
|---|---|
| Date | 2026-12-26 |
| Windows | Windows 11 Enterprise 26H2, build 26300.10191, x64. `wxc-exec` v1.3.0 x64 from the release. curl 8.21.0 from Windows. CPU load 5–57% during the runs |
| Linux | WSL2 on the same PC: Ubuntu 24.04.1 LTS, kernel 6.18.64.2-microsoft-standard-WSL2. Bubblewrap 0.9.0. `lxc-exec` v1.3.0 x64 from the release. curl 8.5.0. Load average 0.29 |
| How | A script created the folders before each recipe, started the helpers when a recipe needed them, ran the request with the executor, and recorded what it printed and which files it created. The `env` recipe ran from a copy with the account name in place of `<user>`. The setup commands and `cookbook-host.mjs` were also run exactly as printed here: with them, the proxy recipe passed on both systems and the host-loopback recipe on Windows. Every request on this page is also checked against the v1.3.0 schema |
| Taken from the labs, not run again | The user-interface request (L200-03, 2026-12-23) and the provision requests (L300-02 and L300-03, 2026-12-24) |
| Not verified | The one-shot recipes on LXC, WSLc and macOS; Windows on ARM64; Windows builds other than 26300 |

## Summary

- Start from deny: grant folders one by one, write the network defaults, and pass your own environment when the default could hold secrets.
- Set `cwd` to a granted folder, and use full paths.
- Check each policy with commands that must fail, and read stderr for MXC's errors.
- Windows and Linux differ in error messages, in host loopback and in the proxy policy, so test on each system.
- To find what a command needs, record in `block` mode, grant what the task needs, and test the result without recording.

## Next steps

- [Architecture 03: the policy model](architecture/03-policy-model.md): what each field means.
- [10 Troubleshooting](10-troubleshooting.md): what to do when a recipe fails.
- The labs behind these recipes: [L200-01](../../workshops/L200-01-filesystem-policy/README.md) for files, [L200-02](../../workshops/L200-02-network-policy/README.md) for the network, [L200-03](../../workshops/L200-03-ui-policy/README.md) for the user interface, and [L300-01](../../workshops/L300-01-learning-mode/README.md) for Learning Mode.
