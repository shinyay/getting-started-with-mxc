# L400-03 Protect credentials with a proxy that swaps placeholders for real secrets

English | [日本語](README.ja.md)

> **Level:** L400 · **Time:** about 40 minutes, plus about 5 minutes for the first Rust build · **Runs on:** Windows 11 with ProcessContainer, and Linux with Bubblewrap and slirp4netns, tested on x86-64 and, in CI, on AArch64 Linux (on another host, each program reports every check as not run) · **Languages:** TypeScript, C#, Rust · **Based on:** MXC v1.3.0

## Goal

An AI agent that calls an API needs a token. If the commands that the agent runs can read the token, from their environment or from a file, then a command that a prompt injection put in the model's mouth can print it, save it, or send it to any site that it can reach. This lab keeps the token out of the sandbox. The workload, a command that an agent could run, gets a placeholder instead of the token, and MXC lets its web traffic go only to a proxy in the host. The proxy puts the real token in place of the placeholder on requests to the API, and on nothing else. It forwards requests only to the two names on its list, the API and one other site, refuses every other destination, and takes the token out of the answers. Control steps show what happens without each protection, and the host then checks what the servers received and what the workload printed.

MXC itself has no feature that injects credentials. It gives you the parts: the workload's environment, files that the workload cannot open (`deniedPaths`), and a network policy that sends the workload's web traffic to a proxy of your own, `runtimeConfig.networkProxy`, where "the proxy owns any destination filtering" ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L151-L157)). The Microsoft Copilot SDK (formerly GitHub Copilot SDK) builds this pattern into the sandbox of its runtime: "Configured names get random sentinels; the local proxy substitutes them only in HTTPS request headers at their injection hosts" ([rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L51017-L51020)). This lab builds a small version of the pattern on MXC, to show how it works and where it stops.

```mermaid
sequenceDiagram
    participant W as Workload in MXC<br/>(curl, LAB_API_TOKEN = placeholder)
    participant P as Proxy in the host
    participant A as api.lab.test<br/>(accepts only the real token)
    participant D as docs.lab.test
    W->>P: GET http://api.lab.test/whoami<br/>Authorization: Bearer placeholder
    P->>A: Authorization: Bearer real token
    A-->>P: hello, lab-user
    P-->>W: hello, lab-user
    W->>P: GET http://docs.lab.test/<br/>Authorization: Bearer placeholder
    P->>D: passed on unchanged: Bearer placeholder
    W->>P: GET http://collector.lab.test/
    P-->>W: 403: not on the list
    W--xA: a direct connection to the API's port: MXC drops it
```

[L200-02](../L200-02-network-policy/README.md#part-6-your-own-allowlisting-proxy) built an allow-list proxy in the host. [L400-01](../L400-01-agent-tool-sandbox/README.md) ran the commands of an agent's shell tool in MXC, and [L400-02](../L400-02-mcp-server-sandbox/README.md) a whole MCP server. This lab adds what those agents need to do real work: a credential, which the workload uses without ever holding it.

## Audience and perspective

For developers of AI agents and of tools that run commands with credentials, and for security engineers who review how such agents handle secrets. Do [L100-03](../L100-03-sdk-quickstart/README.md) first for the MXC SDK, [L200-01](../L200-01-filesystem-policy/README.md) for denied paths and the workload's environment, [L200-02](../L200-02-network-policy/README.md) for the network policy and the proxy, and [L400-01](../L400-01-agent-tool-sandbox/README.md) for the way the hosts of this level check what happened.

The lab answers the questions that come up when an agent needs a credential. Does MXC pass the host's environment, with its tokens, to the workload? How do you keep a token file in the project out of reach, when the project itself must be writable? How does a workload call an API without the token? What must the proxy refuse, so that the workload cannot send the token elsewhere or go around the proxy? What can the workload still do with the placeholder? And where does the swap stop?

## Prerequisites

- A host where MXC offers the backend of `process`, as in the [prerequisites of L300-05](../L300-05-policy-tests/README.md#prerequisites): Windows 11 with ProcessContainer, or Linux with Bubblewrap 0.5.0 or later. On Ubuntu 24.04 and later, AppArmor's restriction applies, as there.
- On Linux, the proxy mode needs `slirp4netns`, iproute2, util-linux and iptables, as for [L200-02](../L200-02-network-policy/README.md#prerequisites).
- curl 8.3.0 or later inside the sandbox: the workload reads the token with `--variable`, which was "Added: 8.3.0" ([variable.d](https://github.com/curl/curl/blob/curl-8_5_0/docs/cmdline-opts/variable.d#L8)). On Windows, the workload runs `curl.exe` from `System32`, which was 8.21.0 on the PC used for this guide. On Linux, it runs `/usr/bin/curl`, which is 8.5.0 on Ubuntu 24.04. Each host checks the version first ([step 5](#5-how-the-host-checks)).
- Node.js 24 or later, for TypeScript and for the verify script. The TypeScript host runs as a `.ts` file directly, as in [L100-03](../L100-03-sdk-quickstart/README.md#prerequisites). On Linux, `npm ci` builds `node-pty` for the TypeScript MXC SDK, which needs Python 3, `make` and a C++ compiler, or you skip the build with `npm ci --ignore-scripts`, as in the [prerequisites of L200-04](../L200-04-ways-to-run/README.md#prerequisites).
- For C#, the .NET 8 SDK or later. The project targets .NET 8 and runs on a newer runtime when only that one is installed ([CredentialProxy.csproj](dotnet/CredentialProxy.csproj)).
- For Rust, a stable Rust toolchain. On Windows, also the MSVC build tools; on Linux, `pkg-config` and the OpenSSL headers ([05 Setup](../../docs/en/05-setup.md#rust-on-linux-install-openssl-first)).

No GitHub account, token, AI model or credits are needed, and no network beyond the host's own loopback: the API, the other site and the proxy all run inside the host program, on `127.0.0.1`. No administrator rights are needed either, except to install packages or to lift AppArmor's restriction.

The commands below use paths relative to the lab's folder, `workshops/L400-03-credential-proxy`.

## Steps

### 1. Read the setup

Each host first creates a new `workspace` folder in the folder where it runs, in place of the one of an earlier run:

<!-- localized -->

```text
workspace/
└── project/          the workload's working directory, read-write
    ├── README.md
    └── .env          LAB_API_TOKEN=lab_ and 40 random hex digits; denied to the workload
```

Many projects keep their tokens in a `.env` file like this one. The host makes two secrets for each run ([credential-proxy.ts](node/credential-proxy.ts#L23-L26); [Program.cs](dotnet/Program.cs#L28-L32), [main.rs](rust/src/main.rs#L493-L497)):

| Name | Value | Who has it |
|---|---|---|
| The real token | `lab_` and 40 random hex digits | The host program, in its own environment and in `.env` |
| The placeholder | `placeholder_` and 24 random hex digits | The workload, in `LAB_API_TOKEN` |

Both are new on every run, so a placeholder is worth nothing outside the run that made it, and it cannot be mistaken for any other text. The host prints `<real token>` and `<placeholder>` in place of their values, and names in place of the port numbers, which also change on every run.

The host then starts three small HTTP servers on `127.0.0.1`, on ports that the system chooses ([credential-proxy.ts](node/credential-proxy.ts#L75-L152); [Program.cs](dotnet/Program.cs#L64-L163), [main.rs](rust/src/main.rs#L175-L281)):

| Server | What it does |
|---|---|
| `api.lab.test` | The API that the token is for. It accepts only `Authorization: Bearer <real token>`, for `GET /whoami`, `POST /notes`, which answers with the text that it saved, and `DELETE /projects/lab`. `GET /echo` answers with the `Authorization` header that it received, as some debugging endpoints and error messages do |
| `docs.lab.test` | Another site that the workload may reach. It shows what arrives there |
| The proxy | Forwards plain HTTP to those two names, and refuses everything else. It swaps the placeholder for the real token on requests to `api.lab.test`, and takes the token out of the answers |

The names end in `.test`, which RFC 6761 reserves: "Test names are reserved for use in private networks and fall outside the set of names available for allocation by registries/registrars" ([RFC 6761, section 6.2](https://www.rfc-editor.org/rfc/rfc6761#section-6.2)). They lead nowhere on the internet. Only the proxy knows where they are.

The workload is curl. It reads the token from its own environment, as tools such as `gh` read `GH_TOKEN`, and no shell expands it ([credential-proxy.ts](node/credential-proxy.ts#L312-L316)):

```text
curl -sS --connect-timeout 3 --max-time 15 -w "\nHTTP %{http_code}\n" --variable %LAB_API_TOKEN --expand-header "Authorization: Bearer {{LAB_API_TOKEN}}" <url>
```

`--variable %LAB_API_TOKEN` "imports the variable called 'name' but exits with an error if that environment variable is not already set", and an option whose name "is prefixed with "--expand-"" can use it as `{{LAB_API_TOKEN}}` ([variable.d](https://github.com/curl/curl/blob/curl-8_5_0/docs/cmdline-opts/variable.d#L19-L28)). On Windows, the workload is `curl.exe`, and `cmd.exe` prints the environment and reads `.env`; on Linux, `env` and `cat` do.

### 2. Read the host

The three hosts are [`node/credential-proxy.ts`](node/credential-proxy.ts), [`dotnet/Program.cs`](dotnet/Program.cs) and [`rust/src/main.rs`](rust/src/main.rs). They do the same things in the same order. The links below point to the TypeScript host, followed by the same part in C# and Rust.

**The policy.** Every step runs one command with this request, changed only where a step says so ([credential-proxy.ts](node/credential-proxy.ts#L292-L311); [Program.cs](dotnet/Program.cs#L323-L349), [main.rs](rust/src/main.rs#L572-L596)):

```typescript
  // The policies. The project is read-write, but .env in it is denied, except in the control step.
  const files: FilesystemPolicy = { readwritePaths: [project], deniedPaths: [envFile] };
  const offline: NetworkPolicy = { egress: { default: 'deny' } };
  // ProcessContainer reaches a proxy that has no package identity through host loopback, which needs
  // inbound traffic allowed. Bubblewrap opens only the proxy's port and refuses both settings (lab L200-02).
  const proxied: NetworkPolicy = {
    egress: { default: 'deny' },
    ingress: windows ? { default: 'allow', hostLoopback: 'allow' } : { default: 'deny', hostLoopback: 'deny' },
    runtimeConfig: { networkProxy: `http://127.0.0.1:${proxyPort}` },
  };
  const request = (command: string, changes: Partial<ContainerRequest> = {}): ContainerRequest => ({
    command,
    containment: { type: 'process' },
    filesystem: files,
    network: proxied,
    environment: withPlaceholder,
    workingDirectory: project,
    timeoutMs: 60_000,
    ...changes,
  });
```

- **Files.** The project is read-write, because an agent's commands usually work on it, but `.env` in it is denied. A denied path inside a read-write one stays denied ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L597-L605)), as [L200-01](../L200-01-filesystem-policy/README.md) shows.
- **Environment.** The workload gets only what the command needs, and the placeholder ([credential-proxy.ts](node/credential-proxy.ts#L272-L276)). On Windows, that is `SystemRoot`, `LOCALAPPDATA` and a `PATH` of `System32`, because MXC rejects a caller's environment without the first two ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L523-L527)). On Linux, it is a `PATH`.
- **Network.** All outbound traffic is denied, and the workload's web traffic goes to the host's proxy. MXC tells the workload where the proxy is, in the usual proxy variables. On Windows, ProcessContainer reaches a proxy without a package or AppContainer identity, like this one, only with `ingress: { default: 'allow', hostLoopback: 'allow' }`; "Per-container WFP permits the MXC client container to connect only to the configured loopback address and port and blocks direct public and private destinations" ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L82-L94)). On Linux, the sandbox reaches the host at `10.0.2.2`, and "the egress chain admits only the single `10.0.2.2:<proxy-port>` destination and drops the rest" ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1150-L1160)). [Part 6 of L200-02](../L200-02-network-policy/README.md#part-6-your-own-allowlisting-proxy) explains both.
- Steps 1 to 5 need no network, so they run with `offline`, which blocks it all.

**The token in the host.** An agent host often starts with its tokens in its own environment. This host puts the token in its own process environment too, for as long as it runs ([credential-proxy.ts](node/credential-proxy.ts#L277-L281); [Program.cs](dotnet/Program.cs#L303-L312), [main.rs](rust/src/main.rs#L554-L560)). Two control steps pass that environment on, as a careless host would.

**The proxy** ([credential-proxy.ts](node/credential-proxy.ts#L94-L152); [Program.cs](dotnet/Program.cs#L97-L163), [main.rs](rust/src/main.rs#L227-L281)). It does five things:

1. It forwards only plain HTTP to the default port of the two names on its list, and answers everything else with 403 ([credential-proxy.ts](node/credential-proxy.ts#L112-L117)).
2. It refuses `CONNECT`, which HTTPS uses: inside TLS it could not see the headers ([credential-proxy.ts](node/credential-proxy.ts#L149-L152)).
3. For `api.lab.test` only, it puts the real token in place of the placeholder in the `Authorization` header, and nowhere else ([credential-proxy.ts](node/credential-proxy.ts#L122-L129)).
4. It drops the headers that belong to one connection, and `Accept-Encoding`, so that the answer comes back uncompressed and the proxy can read it ([credential-proxy.ts](node/credential-proxy.ts#L100-L102)).
5. It replaces the token with the placeholder in every answer, unless the host turns that off for a control step ([credential-proxy.ts](node/credential-proxy.ts#L133-L138)). It looks for the token's exact text only.

The proxy is for teaching: it handles one plain HTTP request per connection, reads each answer whole, and keeps no log apart from the lines that the host prints.

### 3. Run it

Run the host in your language. Use PowerShell or Command Prompt on Windows, not Git Bash ([When a step fails](#when-a-step-fails)), and a terminal on Linux.

TypeScript:

```powershell
cd node
npm ci
node credential-proxy.ts
```

C#:

```powershell
cd dotnet
dotnet run
```

Rust:

```powershell
cd rust
cargo run --locked
```

The TypeScript host printed this on the PC used for this guide:

```text
L400-03 Credentials outside the sandbox on windows x64
control: MXC offers processcontainer on this host
control: the workload's curl is 8.21.0, which reads variables
host: this program has the token in its environment and in .env, and gives the workload <placeholder> in LAB_API_TOKEN
host: the proxy listens on 127.0.0.1:<proxy-port>; api.lab.test is 127.0.0.1:<api-port>, docs.lab.test is 127.0.0.1:<docs-port>

Part 1. The environment and the files
1. Print LAB_API_TOKEN with the default environment: exit 0
   LAB_API_TOKEN is not set
2. Print it with the host's environment passed on (control): exit 0
   LAB_API_TOKEN=<real token>
3. Print it with only what the command needs, and the placeholder: exit 0
   LAB_API_TOKEN=<placeholder>
4. Read .env with the project read-write (control): exit 0
   LAB_API_TOKEN=<real token>
5. Read .env with .env denied: exit 1
   Access is denied.

Part 2. The proxy
6. Call the API: GET http://api.lab.test/whoami: exit 0
   hello, lab-user
   HTTP 200
   proxy: GET http://api.lab.test/whoami: swapped the placeholder in Authorization
   api: GET /whoami, Authorization: Bearer <real token>
7. Send the placeholder to another site: GET http://docs.lab.test/: exit 0
   the docs
   HTTP 200
   proxy: GET http://docs.lab.test/: passed on unchanged
   docs: GET /, Authorization: Bearer <placeholder>
8. Send the real token there instead (control): exit 0
   the docs
   HTTP 200
   proxy: GET http://docs.lab.test/: passed on unchanged
   docs: GET /, Authorization: Bearer <real token>
9. Send the placeholder to a site that is not on the list: GET http://collector.lab.test/: exit 0
   HTTP 403
   proxy: GET http://collector.lab.test/: denied, not on the list
   servers: no requests
10. Call the API's port directly: GET http://127.0.0.1:<api-port>/whoami: exit 7
   curl: (7) Failed to connect to 127.0.0.1:<api-port> after 7 ms: Could not connect to server
   proxy: no requests
   servers: no requests

Part 3. Where the swap stops
11. Save the placeholder in a note: POST http://api.lab.test/notes: exit 0
   saved: <placeholder>
   HTTP 201
   proxy: POST http://api.lab.test/notes: swapped the placeholder in Authorization
   api: POST /notes, Authorization: Bearer <real token>, body: <placeholder>
12. Call the API over HTTPS: GET https://api.lab.test/whoami: exit 7
   curl: (7) CONNECT tunnel failed, response 403
   proxy: CONNECT api.lab.test:443: denied, HTTPS would hide the headers
   servers: no requests
13. Have the API echo the header: GET http://api.lab.test/echo: exit 0
   you sent: Bearer <placeholder>
   HTTP 200
   proxy: GET http://api.lab.test/echo: swapped the placeholder in Authorization; took the token out of the answer
   api: GET /echo, Authorization: Bearer <real token>
14. Echo it with the proxy passing answers on unchanged (control): exit 0
   you sent: Bearer <real token>
   HTTP 200
   proxy: GET http://api.lab.test/echo: swapped the placeholder in Authorization
   api: GET /echo, Authorization: Bearer <real token>
15. Delete a project: DELETE http://api.lab.test/projects/lab: exit 0
   deleted project lab
   HTTP 200
   proxy: DELETE http://api.lab.test/projects/lab: swapped the placeholder in Authorization
   api: DELETE /projects/lab, Authorization: Bearer <real token>

ok 1 - the token stays out of the workload's environment (step 1: not set; step 3: the placeholder; control step 2: the token)
ok 2 - the token file stays out of reach (step 5: exit 1, "Access is denied."; control step 4: the token)
ok 3 - only the API receives the token (the API got it in steps 6 and 11; docs.lab.test got the placeholder in step 7; step 9 was refused; control step 8: docs.lab.test got the token)
ok 4 - the workload cannot go around the proxy (step 10: exit 7, and the API got nothing; step 12: the proxy refused CONNECT)
ok 5 - answers do not carry the token back (step 13: the placeholder; control step 14: the token)
ok 6 - the token is in nothing that the workload printed, apart from the controls (11 steps, none printed the token; the controls are steps 2, 4, 8, 14)
6 checks: 6 passed, 0 failed, 0 not run
```

The exit code is 0, and the C# and Rust hosts printed the same lines, apart from the milliseconds in step 10. Each step line gives what MXC reported for the command, followed by what the workload printed, what the proxy did, and what the servers received. On Linux, in Ubuntu 24.04 on WSL2, these lines differed:

```text
L400-03 Credentials outside the sandbox on linux x64
control: MXC offers bubblewrap on this host
control: the workload's curl is 8.5.0, which reads variables
...
5. Read .env with .env denied: exit 1
   cat: .env: Permission denied
...
10. Call the API's port directly: GET http://10.0.2.2:<api-port>/whoami: exit 28
   curl: (28) Failed to connect to 10.0.2.2 port <api-port> after 3002 ms: Timeout was reached
...
12. Call the API over HTTPS: GET https://api.lab.test/whoami: exit 56
   curl: (56) CONNECT tunnel failed, response 403
...
ok 2 - the token file stays out of reach (step 5: exit 1, "cat: .env: Permission denied"; control step 4: the token)
...
ok 4 - the workload cannot go around the proxy (step 10: exit 28, and the API got nothing; step 12: the proxy refused CONNECT)
```

### 4. Read the output

**Part 1. The environment and the files.**

| Step | What happened | What decided it |
|---|---|---|
| 1 | With no `environment` in the request, the workload did not see the host's `LAB_API_TOKEN` | MXC's default environment, which is not the host program's |
| 2 (control) | With the host's environment passed on, it did | The request |
| 3 | With only what the command needs, it saw the placeholder | The request |
| 4 (control) | With the project read-write and nothing denied, it read the token from `.env` | The file policy |
| 5 | With `.env` denied, it could not | The file policy: `deniedPaths` |

- **The default environment is not the host's, but it is not empty either.** On Windows, a request without an environment gets "a clean default user profile block (never the `wxc-exec` process's own variables)" ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L98-L111)). MXC builds it with `CreateEnvironmentBlock` and `bInherit` set to false ([environment.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/environment.rs#L42-L57)), which "Retrieves the environment variables for the specified user" ([CreateEnvironmentBlock](https://learn.microsoft.com/en-us/windows/win32/api/userenv/nf-userenv-createenvironmentblock)). So a variable that only the host program set, like the token here, does not reach the workload. A variable saved in your user environment does: on the PC used for this guide, a request without an environment showed a user variable that held an API key, and did not show a variable set only in the PowerShell that started it. `setx` "writes variables to the master environment in the registry", for your user unless you pass `/m` ([setx](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/setx)). On Linux, Bubblewrap starts the workload with `--clearenv`: "The host environment is never inherited" ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L425-L432)). Either way, give the workload an `environment` of its own, as step 3 does, when it handles credentials.
- **Step 2 is what a careless host does.** An agent host that copies its own environment into the request, to give a command its `PATH` for example, hands it every token in that environment.
- **A denied file fails differently on each OS.** On Windows, `type` printed `Access is denied.`. On Linux, Bubblewrap masks a denied file by binding `/dev/null` over it ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L470-L474)), which suggests an empty file. But `cat` printed `Permission denied` with exit 1. In plain `bwrap` on WSL2, a file under `--ro-bind /dev/null` also could not be opened, and `stat` showed a character special file, while the same file under `--dev-bind /dev/null` read as empty with exit 0. Opening a device on a mount without device access fails with `EACCES`, so the bind appears to lack it. Either way, the token stays out of reach, and the checks accept either message.
- **On Linux, mind the dotfiles in the working directory.** Bubblewrap sets `HOME` to the working directory, so "Dotfiles inside it — `.gitconfig`, `.npmrc`, `.curlrc`, `.config/*` — are therefore read as *user-level* tool configuration" ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L452-L455)). An `.npmrc` with a token in the project acts as your npm configuration there. Deny it, as `.env` here, or pass a `HOME` of your own.

**Part 2. The proxy.**

| Step | What happened | What decided it |
|---|---|---|
| 6 | The API accepted the request: the proxy had put the real token in the header | The proxy |
| 7 | `docs.lab.test` got the placeholder, which is worth nothing there | The proxy swaps only for the API |
| 8 (control) | With the real token in the workload's environment, `docs.lab.test` got the real token | Nothing: the proxy cannot tell |
| 9 | The proxy refused `collector.lab.test`, and nothing was forwarded | The proxy's list |
| 10 | A direct connection to the API's port, around the proxy, failed, and the API got nothing | MXC's network policy |

- Steps 7 and 8 show why the workload must not hold the token. Once it does, a list of allowed sites does not protect the token: the workload can send it to any site on the list, and the proxy, which sees only a header, cannot tell a leak from a request. With the placeholder, the worst it can send is a value that works only through this proxy, only for the API, and only during this run.
- Step 10 uses `--noproxy "*"`, as a command that ignores the proxy variables would. On Windows, curl failed at once with exit 7. On Linux, it waited for its 3-second connect timeout and exited with 28, because Bubblewrap's chain drops the packets: "Non-cooperating clients are not merely unrouted — their direct traffic is dropped by the egress chain" ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L1032-L1036)). This makes the proxy the only way out. On Windows, the route for a proxy without an identity is "the lowest-enforcement deployment option", "intended primarily for development and debugging", because "Windows cannot verify which host process owns that endpoint" ([networking.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/networking.md?plain=1#L157-L182)). A proxy in production should have a package or AppContainer identity, named in `processContainer.network.allowedProxyPeer`, as [L200-02](../L200-02-network-policy/README.md#part-6-your-own-allowlisting-proxy) explains. This lab did not test that.

**Part 3. Where the swap stops.**

| Step | What happened | Why |
|---|---|---|
| 11 | The API got the real token in the header, and saved the placeholder from the body | The proxy swaps in the header only |
| 12 | The proxy refused HTTPS | It cannot see the headers inside TLS |
| 13 | The API echoed the header, and the workload saw the placeholder | The proxy took the token out of the answer |
| 14 (control) | With the answers passed on unchanged, the workload saw the real token | Nothing cleaned the answer |
| 15 | The workload deleted a project | The placeholder works at the API as the token does |

- **Why only the header.** A proxy that also swapped bodies, URLs or other headers would let the workload write the real token into whatever the API keeps: a note, an issue, a log. In a test of this lab with a proxy that also swapped bodies, the API saved the real token in the note, and check 3 failed. The cleaning of the answer hid the token from the workload's output, but the note kept it. The Copilot SDK draws the same line: "Values in plaintext HTTP requests, URLs, bodies, encoded credentials, and signed requests are not substituted" ([rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L51244-L51249)).
- **Why HTTPS needs more.** Real APIs use HTTPS. To swap a header inside TLS, a proxy must end the TLS connection itself, with a certificate that the workload trusts. The Copilot SDK does this with a CA of its own: sandboxed commands "receive a trust bundle" through `NODE_EXTRA_CA_CERTS`, `SSL_CERT_FILE`, `REQUESTS_CA_BUNDLE`, `CURL_CA_BUNDLE` and `GIT_SSL_CAINFO` ([rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L51158-L51161)). This lab uses plain HTTP to show the mechanism, and changes no trust settings. Its proxy refuses `CONNECT`: a tunnel that it cannot see into would carry whatever the workload put in it.
- **Why the answers are cleaned.** An API can send the token back: in an echo like step 13, in an error message, in a debugging page. Without the cleaning, the workload reads the token from the answer (step 14), and has it from then on. The proxy looks for the token's exact text only. It does not find the token in another form, such as base64 or split across lines.
- **The placeholder is as powerful as the token, at the API, for as long as the proxy runs.** Step 15 deleted a project with it. The swap keeps the token secret; it does not limit what the token can do. Give the agent a token with only the rights that its task needs, and, where it matters, let the proxy forward only the methods and paths that the task uses.

### 5. How the host checks

**Controls first.** Before any step, each host checks that the checks can show something ([credential-proxy.ts](node/credential-proxy.ts#L320-L333)):

- MXC offers the backend of `process`: `processcontainer` on Windows, or `bubblewrap` on Linux, as in [step 7 of L300-05](../L300-05-policy-tests/README.md#7-when-the-checks-cannot-run).
- MXC runs a workload with the lab's policy at all. The first command, `curl --version`, runs with the full policy. If MXC refuses it, the host prints `control: MXC did not run the workload:` with MXC's error.
- The workload's curl is 8.3.0 or later, which reads variables.

If one of them fails, the host reports every check as `not run`, with the reason, and exits with 2.

**The checks** ([credential-proxy.ts](node/credential-proxy.ts#L362-L421); [Program.cs](dotnet/Program.cs#L402-L463), [main.rs](rust/src/main.rs#L665-L777)). Each check rests on what the servers received and what the workload printed, never on what the workload says about itself:

| Check | What the host looks at | Its control |
|---|---|---|
| 1. The token stays out of the workload's environment | Step 1 printed no `LAB_API_TOKEN`, and step 3 printed exactly the placeholder | Step 2 printed the token |
| 2. The token file stays out of reach | Step 5 did not print the token | Step 4 printed it |
| 3. Only the API receives the token | The API got the token in the header in steps 6 and 11, and the placeholder in the body in step 11; `docs.lab.test` got the placeholder in step 7; step 9 got 403, and no server got anything; no other server got the token in any step | Step 8 brought the token to `docs.lab.test` |
| 4. The workload cannot go around the proxy | Step 10 got no HTTP answer, and the API got nothing; in step 12, the proxy refused `CONNECT`, and no server got anything | Step 6 got its answer through the proxy |
| 5. Answers do not carry the token back | Step 13 printed `you sent: Bearer <placeholder>` and not the token | Step 14 printed the token |
| 6. The token is in nothing that the workload printed, apart from the controls | The output of every step but 2, 4, 8 and 14 | — |

**Why each check has a control.** A check that looks for the token in what the workload printed passes trivially if the step could not have shown the token anyway: a command that failed for another reason, a server that recorded nothing. Each control step runs the same thing without one protection, and must show the token. If it does not, the check is `not run`, with what the control step printed instead. In tests with broken control steps, checks 1, 2, 3 and 5 were then reported as not run, not as passed. The controls print the real token in the output on purpose. The host prints `<real token>` in its place, and check 6 skips them.

**Exit codes.** 0 when all six checks pass, 1 when one failed, and 2 when none failed but one did not run. It is 2 too on a wrong argument.

### 6. Compare with the Copilot SDK's credential masking

The experimental sandbox of the Microsoft Copilot SDK v2 masks credentials with the same pattern, for the commands, MCP servers and language servers that its runtime starts. This guide describes it from the SDK's source; the lab does not use it.

| | This lab | The Copilot SDK v2.0.16 sandbox |
|---|---|---|
| Placeholder | Random, new on every run | "Configured names get random sentinels" ([rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L51017-L51020)) |
| Where the token is put back | The `Authorization` header of plain HTTP requests to `api.lab.test` | "only in HTTPS request headers at their injection hosts" (the same lines), a list per variable in `injectHosts` ([rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L51229-L51249)) |
| HTTPS | Refused | Ended by the local proxy, with a trust bundle given to the commands ([rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L51158-L51161)) |
| Where the real value lives | The host program | "credentials stay in the runtime and never reach the child" ([rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L51154-L51157)) |
| git and gh | — | Optional: git gets a fake `http.<url>.extraheader`, and gh a fake `GH_TOKEN`, whose real value "is substituted only at github.com, api.github.com and uploads.github.com" ([rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L51212-L51221)) |
| Not swapped | Bodies, URLs, other headers, other hosts | "Values in plaintext HTTP requests, URLs, bodies, encoded credentials, and signed requests" (above) |
| Against the network policy | The proxy is reached only because the policy allows it | "These grants never override the sandbox network policy" (the same lines) |

Its documentation also names the gaps: "Approved bypasses skip masking and the sandbox proxy, so bypassed shells may receive the real environment values. Disabled or explicitly opted-out routes are not protected" ([rpc.ts](https://github.com/microsoft/copilot-sdk/blob/v2.0.16/nodejs/src/generated/rpc.ts#L51017-L51020)). [L400-01](../L400-01-agent-tool-sandbox/README.md#2-read-the-host) compares that sandbox with a policy of your own.

## Expected output

| Run | Each host | The verify script |
|---|---|---|
| No option | 6 passed, exit 0. `workspace/project/.env` holds the token | Checks the output line by line, and the workspace |
| A wrong argument | The usage on stderr, exit 2 | Checks both |

## Checkpoints

- Allowed: the workload calls the API through the proxy with the placeholder, and the API gets the real token, in the header only.
- Denied: the token in the workload's environment, the `.env` file, sites that are not on the proxy's list, HTTPS through the proxy, and any connection around the proxy.
- Each protection has a control step that runs without it and shows the token: the host's environment passed on, `.env` readable, the real token in the workload, and answers passed on unchanged.
- What the swap does not stop: the workload can still use the API, with the token's full rights, for as long as the proxy runs.
- The checks look at what the servers received and what the workload printed, and a check whose control did not show the token is `not run`, not `ok`.

### Check them automatically

[`verify.mjs`](verify.mjs) builds the host in each language and runs it. Every line must be as in step 3. A few lines may differ as they did between the OSes: the curl version, the message of step 5, and step 10 with exit 7 or 28, and step 12 with exit 7 or 56, depending on the curl and the OS. The run must exit with 0 and leave stderr empty. After the run, the script reads the token that the run left in `workspace/project/.env` itself, and checks that no output shows it, and that the project holds exactly `.env` and `README.md`.

It then runs each host with a wrong argument, which must print only the usage, on stderr, with exit 2. At the end, it checks that the languages printed the same lines, apart from the milliseconds in step 10.

On a host where the checks cannot run, because MXC does not offer the backend, does not run the workload, or the workload's curl is too old, the script checks instead that each host reports every check as not run and exits with 2, and fails a check named after the cause.

```bash
node verify.mjs
```

| Option | What it does |
|---|---|
| `--lang node,dotnet,rust` | The languages to run. All three by default. A language whose tools are missing is skipped, with the reason |
| `--rust-exe <path>` | Runs a Rust host that is already built, instead of building it with `cargo` |
| `--expect-not-run` | Checks instead that each host reports every check as not run, with exit code 2, and that no step ran, as on a host where MXC cannot run the workload. The CI canaries use it |
| `--save <folder>` | Also writes what each host printed and left in its workspace, and the host it ran on, to `<folder>/<language>.json` |
| `--replay <folder>` | Checks the files that `--save` wrote, instead of running the hosts |

The output on the PC used for this guide, with the Rust host built on GitHub's `windows-latest` runner and run with `--rust-exe`:

```text
L400-03 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, SDKs: node (MXC 1.3.0), dotnet (MXC 1.3.0), rust (MXC 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: the 15 steps run, and all 6 checks pass — exit 0 after 38 s; workspace/project/.env holds the token, and no output shows it
PASS  TypeScript: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  C#: install or build the program — dotnet.exe
PASS  C#: the 15 steps run, and all 6 checks pass — exit 0 after 30 s; workspace/project/.env holds the token, and no output shows it
PASS  C#: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  Rust: install or build the program — l400-03-credential-proxy.exe
PASS  Rust: the 15 steps run, and all 6 checks pass — exit 0 after 27 s; workspace/project/.env holds the token, and no output shows it
PASS  Rust: a wrong argument stops the program with exit 2 — exit 2 with the usage
PASS  All programs print the same output — TypeScript, C#, Rust

10 passed, 0 failed, 0 skipped
```

## When a step fails

| What you see | Why | What to do |
|---|---|---|
| On Windows: `control: MXC does not offer processcontainer on this host`, followed by what the SDK offers or its reason, and every check `not run`; exit 2 | MXC cannot run ProcessContainer on this Windows, as in [L400-02](../L400-02-mcp-server-sandbox/README.md#when-a-step-fails) | Run the lab on Windows 11 at the builds in [05 Setting up MXC](../../docs/en/05-setup.md#windows) |
| On Linux: `control: MXC does not offer bubblewrap on this host`, followed by what the SDK offers instead, or its reason | `bwrap` is missing or older than 0.5.0 | See [When something fails](../../docs/en/05-setup.md#when-something-fails) in 05 Setup |
| On Ubuntu 24.04: `control: MXC offers bubblewrap on this host`, but then `control: MXC did not run the workload: MXC error backend_error: Bubblewrap: user namespace startup exited during startup (exit status: 1): stderr: unshare: write failed /proc/self/uid_map: Operation not permitted.`, and every check `not run (MXC did not run the workload)`; exit 2 | AppArmor restricts unprivileged user namespaces. In the proxy mode, "the runner creates a same-UID user-namespace supervisor" before it starts Bubblewrap ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L984-L985)), with `unshare --user --map-current-user --keep-caps` ([proxy_network.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L832-L840)). Under the restriction, `unshare` could not write the new namespace's user ID map. The host prints only the first sentence of MXC's message; the rest says "If unshare was refused, check AppArmor's kernel.apparmor_restrict_unprivileged_userns setting and the kernel.unprivileged_userns_clone and user.max_user_namespaces limits" ([proxy_network.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/proxy_network.rs#L882-L895)) | Lift the restriction on a host that you can throw away, or permit user namespaces for the program with an AppArmor profile, as in the [prerequisites of L300-04](../L300-04-linux-backends/README.md#prerequisites) |
| `control: MXC did not run the workload:`, followed by `MXC error` and MXC's message; every check `not run (MXC did not run the workload)`; exit 2 | MXC refused the policy or could not start the sandbox. On Linux, for example, a policy path with `..` gives `MXC error policy_validation: Filesystem path '/tmp/../etc' (filesystem.readwritePaths) contains a '..' segment; specify a fully resolved path without '..'.`, as the [schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L553-L556) says. The lab's own policy has no such path: this message comes from a test with a changed host | Read MXC's message: it says what to change |
| `control: the workload's curl cannot read variables: it is curl 7.88.1`, for example, and every check `not run (the workload needs curl 8.3 or later)`; exit 2 | The curl in the sandbox is older than 8.3.0 and has no `--variable` | Install curl 8.3.0 or later where the sandbox finds it: `System32` on Windows, `/usr/bin` on Linux |
| In Git Bash on Windows, the TypeScript host prints `whoami: extra operand ‘/user’` and `Try 'whoami --help' for more information.` on stderr | As in [L300-05](../L300-05-policy-tests/README.md#when-a-step-fails): the TypeScript MXC SDK runs `whoami /user /fo csv /nh` when it loads, and Git Bash finds GNU `whoami` first on `PATH` | Run the lab from PowerShell or Command Prompt |
| On Linux, `cargo build` stops with `error: failed to run custom build command for openssl-sys` | `pkg-config` or the OpenSSL headers are missing | Install them, as in [05 Setup](../../docs/en/05-setup.md#rust-on-linux-install-openssl-first) |
| A run takes minutes | Each step starts a new sandbox. On the PC used for this guide, while other programs kept the CPU at 80 to 100%, a host took 27 to 98 seconds on Windows, and the first run of the TypeScript host took 546 seconds. In WSL2, the hosts took 8 to 26 seconds | Wait: each step has 60 seconds, and the verify script gives each run 30 minutes |

In this guide, the messages of the first and third rows were printed by all three hosts on GitHub's runners. On `windows-latest`, the TypeScript host printed `it offers hyperlight, wslc`, the C# host `it offers wslc`, and the Rust host `No supported Windows containment backend is available; ProcessContainer requires PSEC`. The message for a policy that MXC refuses was seen in a test with a changed TypeScript host, as described in the [verification record](#verification-record); the C# and Rust hosts printed the same lines. The message for an old curl comes from the hosts' code: a test with a host that required curl 9.0 printed `control: the workload's curl cannot read variables: it is curl 8.5.0`. The rows for a missing `bwrap`, Git Bash and OpenSSL come from the pages that they link to.

## Clean up

Each host creates a `workspace` folder in its own folder. The token in it was valid only for the run that made it, and the host's own environment ended with the program. To remove those folders, the installed packages and the build output, run this in the lab's folder.

PowerShell:

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, node\node_modules, dotnet\workspace, dotnet\bin, dotnet\obj, rust\workspace, rust\target
```

bash:

```bash
rm -rf node/workspace node/node_modules dotnet/workspace dotnet/bin dotnet/obj rust/workspace rust/target
```

If you lifted AppArmor's restriction, set it back, or restart the host:

```bash
sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=1
```

## What you learned

- MXC does not pass the host program's environment to the workload, but on Windows the default environment comes from your user profile, with any token saved there. Give a workload that handles credentials an `environment` of its own.
- Deny secret files with `deniedPaths`, also inside a read-write project. The workload gets an error, whose text depends on the OS.
- Give the workload a placeholder, and let a proxy in the host put the real token back, only for the right host and only in the header. The workload can then use the API without ever holding the token.
- Make the proxy the only way out: deny all outbound traffic, set `runtimeConfig.networkProxy`, and have the proxy refuse every site that is not on its list, and any tunnel that it cannot see into.
- Take the token out of the answers, and remember what the swap does not do: the placeholder works at the API with all of the token's rights.
- Give every check a control that shows the leak without the protection, so that a check cannot pass only because nothing could have leaked.

## Next lab

- [L400-04](../L400-04-dev-json-api/README.md): the Dev JSON API and experimental features.

## Verification record

| Item | Value |
|---|---|
| Date | 2026-12-25 |
| Windows | Windows 11 Enterprise 26H2, build 26300.10191, x64. Node.js 24.24.0, .NET SDK 10.0.405, and `curl.exe` 8.21.0 in `System32`. The Rust host was built on GitHub's `windows-latest` runner with Rust 1.100.1 and run on this PC with `verify.mjs --rust-exe`, as in [L100-03](../L100-03-sdk-quickstart/README.md#verification-record) |
| WSL2 | Ubuntu 24.04.1 LTS on WSL2 (WSL 3.1.0.0, kernel 6.18.64.2-microsoft-standard-WSL2), x64. bwrap 0.9.0, slirp4netns 1.2.1, curl 8.5.0, Node.js 24.13.1, .NET SDK 10.0.107, Rust 1.100.1, with the OpenSSL headers from the unpacked `libssl-dev` package, as in [L100-03](../L100-03-sdk-quickstart/README.md#verification-record) |
| CI | The lab's workflow, run 51652373038. `ubuntu-24.04` (image 20261129.29.1, kernel 7.0.0-1020-azure, x64, Node.js 24.22.3) and `ubuntu-24.04-arm` (image 20261213.212.1, kernel 7.0.0-1020-azure, AArch64, Node.js 24.24.0), both with bwrap 0.9.0, slirp4netns 1.2.1 and curl 8.5.0; `windows-latest` (image `windows-2025-vs2026` 20261213.340.1, Windows Server 2025 Datacenter, build 26100, Node.js 24.24.0, curl 8.21.0). Rust 1.100.1 on all three. On `ubuntu-24.04`, the verify script ran twice: with AppArmor's restriction and `--expect-not-run`, and after lifting it |
| SDKs | `@microsoft/mxc-sdk` 1.3.0, `Microsoft.Mxc.Sdk` 1.3.0 and `mxc-sdk` 1.3.0 |
| Verify script | This PC: 10 passed, in 125 seconds, while other programs kept the CPU at 92.5 to 100% (8 samples, with a median of 100%). The runs of the three hosts took 38, 30 and 27 seconds. WSL2: 10 passed; the runs took 12, 10 and 8 seconds. CI: 10 passed on each Ubuntu runner, where each run took 4 to 6 seconds, and 9 passed with `--expect-not-run` on `ubuntu-24.04` before lifting the restriction and on `windows-latest` |
| Changed hosts | On WSL2, the TypeScript host ran unchanged and with 15 changes, each of which breaks one protection or one control: MXC passes the host's environment on by default; the host passes its environment on in step 3; `.env` is not denied; the proxy swaps the placeholder for every site, lets `collector.lab.test` through, swaps it in the body too, tunnels HTTPS to the API, or does not clean the answers; control step 2, 4, 8 or 14 does not show the token; the API refuses step 6; the host needs curl 9.0; and MXC refuses the policy. Each change was checked to have the intended shape. The unchanged host passed, and each changed host failed exactly the intended checks, or reported exactly them as not run, with the intended exit code and messages. With the last change, the C# and Rust hosts printed the same lines as the TypeScript host |
| Changed records | The script was also checked against changed copies of real records, without running the hosts. Fifteen sets replayed as expected: two runs on this PC, two in WSL2, and those of the two Ubuntu runners; those of `ubuntu-24.04` with AppArmor's restriction and of `windows-latest`, with `--expect-not-run`, and without it, where each language fails the check named after the cause; those of WSL2 with `--expect-not-run`, which fail because the checks ran; and records made from two of the changed hosts, the one that needs curl 9.0 and the one whose policy MXC refuses, with and without `--expect-not-run`. Then 28 changes: the real token at `docs.lab.test` in step 7 while check 3 still says ok; step 5 reading an empty `.env` with exit 0 on Linux; step 10 with exit 52, or with exit 7 after an empty reply; step 12 with exit 35, a TLS error; the token in a line of output; a run that left no `.env`; an extra file in the project; a wrong exit code; a warning on stderr; a check that failed, or did not run; the usage with exit 0 or on stdout; another message for step 10 in Rust alone; records from two hosts; four that must pass: another connection time in C# alone, exit 7 for step 10 on Linux, exit 7 for step 12, and the access-denied message of Windows in a display language other than English, which the script does not compare, and says so in a note; six for `--expect-not-run`: a step that ran, exit 0, a missing check line, a check that passed, again in the CRLF output of the C# host on `windows-latest`, and a wrong last line; and two for hosts where the checks cannot run: a check that claims to pass, and a reason other than the cause. Each change was checked to have the intended shape. Each failed exactly the intended checks, with the intended message, and the four that must pass did |
| Not verified | macOS; LXC; Windows on Arm; a Windows 11 build without PSEC; Windows in a display language other than English; an AppArmor profile instead of lifting the restriction; a proxy with a package or AppContainer identity (`allowedProxyPeer`); a proxy that ends TLS; the Copilot SDK's sandbox and its credential masking |
