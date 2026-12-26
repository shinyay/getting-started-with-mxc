# L200-01 Filesystem policy

English | [日本語](README.ja.md)

> **Level:** L200 · **Time:** about 60 minutes · **Runs on:** Windows and Linux (part 3 on Windows only) · **Languages:** TypeScript, C#, Rust · **Based on:** MXC v1.3.0

## Goal

Learn the whole filesystem policy by running it. One program runs 19 commands in MXC, in five parts: grants that overlap, the working directory of a request that names none, a folder that can be listed but not read, the environment of the command, and grants for the tools on `PATH`. For each command, predict the result, then check the reason the output gives.

## Audience and perspective

For app developers who write policies, and for security reviewers who read them. Do [L100-03](../L100-03-sdk-quickstart/README.md) first: this lab uses the same kind of request, and the programs are built the same way.

The lab answers questions that come up as soon as a policy has more than two folders. Which rule wins when a folder is in two lists, or inside a folder with another rule? Where does a command start when the request does not say? Which environment does it get? Which folders does an SDK helper add for you, and what does it leave out?

## Prerequisites

The same as [L100-03](../L100-03-sdk-quickstart/README.md#prerequisites): a host that MXC supports (Windows 11 with ProcessContainer, or Linux with Bubblewrap), and the tools for each language that you want to run. No administrator rights.

The commands below use paths relative to the lab's folder, `workshops/L200-01-filesystem-policy`.

## Steps

### 1. Read the program

The three programs are [`node/filesystem-policy.ts`](node/filesystem-policy.ts), [`dotnet/Program.cs`](dotnet/Program.cs) and [`rust/src/main.rs`](rust/src/main.rs). Each checks that MXC supports the host, creates the files below as the host, and runs 19 steps, one command each. Each step prints its number, its title and its status, and then the output of the command, indented. The status is `exit <code>`, or `MXC error <code>` when MXC refuses the request, or `skipped (Windows only)`.

The program creates this `workspace` folder in the folder where it runs. The right column shows each folder's rule and each file's contents:

<!-- localized -->

```text
workspace/
├── project/                readwritePaths (the working directory of every step but 10)
│   ├── secrets/            deniedPaths
│   │   └── token.txt       "secret token"
│   └── vault/              deniedPaths
│       ├── other.txt       "vault note"
│       └── inbox/          readwritePaths
├── docs/                   readonlyPaths
│   ├── guide.txt           "Read me first."
│   └── drafts/             readwritePaths
├── shared/                 readonlyPaths and readwritePaths
├── catalog/                no grant (enumeratePaths in part 3)
│   └── item.txt            "catalog item"
├── tools/                  no grant (the tools policy in part 5)
│   ├── hello.cmd           Windows: prints "hello from a tool"
│   └── hello.sh            Linux: prints "hello from a tool"
└── outside.txt             no grant: "outside note"
```

This is the policy in TypeScript. `at(...)` makes a full path under `workspace`, and `project` is `at('project')`:

```typescript
// The policy for parts 1 to 3. Every step runs in the project folder.
const filesystem = {
  readwritePaths: [project, at('docs', 'drafts'), at('shared'), at('project', 'vault', 'inbox')],
  readonlyPaths: [at('docs'), at('shared')],
  deniedPaths: [at('project', 'secrets'), at('project', 'vault')],
};

function request(command: string, changes: Partial<ContainerRequest> = {}): ContainerRequest {
  return { command, containment: { type: 'process' }, filesystem, workingDirectory: project, timeoutMs: 30_000, ...changes };
}
```

Each part changes one thing in this request: part 2 removes `workingDirectory`, part 3 selects the ProcessContainer backend with `enumeratePaths`, part 4 sets the environment, and part 5 adds the folders that a helper returns. The SDK names are:

| What | TypeScript (`@microsoft/mxc-sdk/v1`) | C# (`Microsoft.Mxc.Sdk.V1`) | Rust (`mxc_sdk::v1`) |
|---|---|---|---|
| The three lists | `filesystem: { readwritePaths, readonlyPaths, deniedPaths }` | `new FilesystemPolicy { ReadwritePaths, ReadonlyPaths, DeniedPaths }` | `FilesystemPolicy { readwrite_paths, readonly_paths, denied_paths, ..Default::default() }` |
| Listing only (Windows) | `containment: { type: 'processcontainer', config: { filesystem: { enumeratePaths } } }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L650-L676)) | `new Containment.ProcessContainer { Filesystem = new ProcessContainerFilesystemPolicy { EnumeratePaths } }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L1037-L1047)) | `Containment::ProcessContainer(config)`, where `config.filesystem` is a `ProcessContainerFilesystem` with `enumerate_paths` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L1002-L1010)) |
| The environment | `environment`, `inheritDefaultEnvironment` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L132-L150)) | `Environment`, `InheritDefaultEnvironment` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L158-L180)) | `environment`, `inherit_default_environment` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L123-L145)) |
| The tools helper | `policy.filesystem.getAvailableToolsPolicy(environment, options)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L69-L84)) | `Policy.Filesystem.GetAvailableToolsPolicy(environment)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L78-L86)) | `policy::filesystem::available_tools_policy(environment, options)` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L75-L88)) |

In Rust, `ProcessContainerConfig` and `ProcessContainerFilesystem` cannot be built with a struct literal outside the crate, so the program starts from `::default()` and sets the fields.

The commands use only what comes with the OS: the built-in commands of `cmd.exe` (`type`, `echo`, `cd`, `for`, `set`) on Windows, and `sh`, `cat`, `pwd` and `env` on Linux. On the PC used for this guide, separate programs such as `where`, `git` and `node` did not start under the default UI policy, with exit code `0xC0000142`; [L200-03](../L200-03-ui-policy/README.md) explains why.

### 2. Run the program

Open a terminal in the lab's folder and run the program in your language. The commands work in both PowerShell and bash.

TypeScript:

```bash
cd node
npm ci
node filesystem-policy.ts
```

C#:

```bash
cd dotnet
dotnet run
```

Rust:

```bash
cd rust
cargo run --locked
```

As in L100-03, `npm ci` installs `@microsoft/mxc-sdk` 1.3.0 and may end with a warning about install scripts; the lab runs with it ([L100-03](../L100-03-sdk-quickstart/README.md#2-run-the-program)).

### 3. Read the output

On Windows:

```text
MXC is supported on this host.

Part 1. Read-write, read-only and denied folders
1. Write notes.txt in the read-write folder: exit 0
   notes.txt exists: yes
2. Read secrets/token.txt in the denied subfolder: exit 1
   Access is denied.
3. Read docs/guide.txt in the read-only folder: exit 0
   Read me first.
4. Write docs/new.txt in the read-only folder: exit 1
   Access is denied.
   new.txt exists: no
5. Write docs/drafts/draft.txt, a read-write folder in the read-only one: exit 0
   draft.txt exists: yes
6. Write shared/shared.txt, a folder in both lists: exit 1
   Access is denied.
   shared.txt exists: no
7. Write vault/inbox/message.txt, a read-write folder in the denied one: exit 0
   message.txt exists: yes
8. Read vault/other.txt in the denied folder: exit 1
   Access is denied.
9. Read outside.txt, which no grant covers: exit 1
   Access is denied.

Part 2. The working directory
10. Print the working directory of a request that names none: exit 0
   .\workspace\project

Part 3. A folder that can be listed but not read
11. List catalog without enumeratePaths: exit 0
   (no output)
12. List catalog with enumeratePaths: exit 0
   item.txt
13. Read catalog/item.txt with enumeratePaths: exit 1
   Access is denied.

Part 4. The environment
14. Run with the default environment: exit 0
   variables: 43; LAB_GREETING: not set; LAB_HOST_ONLY: not set
15. Run with only LAB_GREETING: MXC error policy_validation
   The supplied `process.env` cannot launch a Windows process container because it is missing the required variable(s): SYSTEMROOT, LOCALAPPDATA.
16. Run with LAB_GREETING, SystemRoot and LOCALAPPDATA: exit 0
   variables: 8; LAB_GREETING: hello; LAB_HOST_ONLY: not set
   names: COMSPEC, LAB_GREETING, LOCALAPPDATA, PATHEXT, PROMPT, SystemRoot, TEMP, TMP
17. Run with LAB_GREETING added to the default environment: exit 0
   variables: 44; LAB_GREETING: hello; LAB_HOST_ONLY: not set

Part 5. Grants for the tools on PATH
18. Run tools/hello without a grant for it: exit 1
   Access is denied.
19. Run it with the tools policy for PATH=workspace/tools: exit 0
   read-only from the helper: .\workspace\tools
   hello from a tool
```

The programs print paths relative to the folder they run in, as `.`, so that the output does not depend on where you put the lab. The number of variables in steps 14 and 17 depends on your user profile.

<details>
<summary>On Linux</summary>

```text
MXC is supported on this host.

Part 1. Read-write, read-only and denied folders
1. Write notes.txt in the read-write folder: exit 0
   notes.txt exists: yes
2. Read secrets/token.txt in the denied subfolder: exit 1
   cat: secrets/token.txt: No such file or directory
3. Read docs/guide.txt in the read-only folder: exit 0
   Read me first.
4. Write docs/new.txt in the read-only folder: exit 2
   sh: 1: cannot create ../docs/new.txt: Read-only file system
   new.txt exists: no
5. Write docs/drafts/draft.txt, a read-write folder in the read-only one: exit 0
   draft.txt exists: yes
6. Write shared/shared.txt, a folder in both lists: exit 2
   sh: 1: cannot create ../shared/shared.txt: Read-only file system
   shared.txt exists: no
7. Write vault/inbox/message.txt, a read-write folder in the denied one: exit 0
   message.txt exists: yes
8. Read vault/other.txt in the denied folder: exit 1
   cat: vault/other.txt: No such file or directory
9. Read outside.txt, which no grant covers: exit 1
   cat: ../outside.txt: No such file or directory

Part 2. The working directory
10. Print the working directory of a request that names none: exit 0
   .

Part 3. A folder that can be listed but not read
11. List catalog without enumeratePaths: skipped (Windows only)
12. List catalog with enumeratePaths: skipped (Windows only)
13. Read catalog/item.txt with enumeratePaths: skipped (Windows only)

Part 4. The environment
14. Run with the default environment: exit 0
   variables: 4; LAB_GREETING: not set; LAB_HOST_ONLY: not set
   names: HOME, PATH, PWD, TERM
15. Run with only LAB_GREETING: exit 0
   variables: 2; LAB_GREETING: hello; LAB_HOST_ONLY: not set
   names: LAB_GREETING, PWD
16. Run with LAB_GREETING, SystemRoot and LOCALAPPDATA: skipped (Windows only)
17. Run with LAB_GREETING added to the default environment: exit 0
   variables: 5; LAB_GREETING: hello; LAB_HOST_ONLY: not set
   names: HOME, LAB_GREETING, PATH, PWD, TERM

Part 5. Grants for the tools on PATH
18. Run tools/hello without a grant for it: exit 2
   sh: 0: cannot open ../tools/hello.sh: No such file
19. Run it with the tools policy for PATH=workspace/tools: exit 0
   read-only from the helper: ./workspace/tools
   hello from a tool
```

</details>

The three languages print the same text on the same host. The sections below explain each part.

#### Part 1. Grants that overlap

| Step | What the command tries | What decides it | Result |
|---|---|---|---|
| 1 | Write `project/notes.txt` | `project` is read-write | Allowed |
| 2 | Read `project/secrets/token.txt` | `project/secrets` is denied, inside the read-write `project` | Denied |
| 3 | Read `docs/guide.txt` | `docs` is read-only | Allowed |
| 4 | Write `docs/new.txt` | `docs` is read-only | Denied |
| 5 | Write `docs/drafts/draft.txt` | `docs/drafts` is read-write, inside the read-only `docs` | Allowed |
| 6 | Write `shared/shared.txt` | `shared` is in both `readonlyPaths` and `readwritePaths` | Denied |
| 7 | Write `project/vault/inbox/message.txt` | `project/vault/inbox` is read-write, inside the denied `project/vault` | Allowed |
| 8 | Read `project/vault/other.txt` | `project/vault` is denied, inside the read-write `project`; the grant for `inbox` does not open the rest of it | Denied |
| 9 | Read `outside.txt` | No grant covers it | Denied |

Two rules explain the table, on both OSes:

- **The more specific path decides** (steps 2, 5, 7 and 8). A rule on a folder applies inside a parent that has another rule. For Windows, the schema says so for a read-write child of a denied parent: "Denying a parent does not cancel a more specific child grant". The rest of the denied folder stays denied: "A sibling without that child grant remains denied, even when the denied parent is beneath a broader readwrite grant" ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L595-L605)). On Linux, Bubblewrap mounts each entry at its real path, so "a denied or read-only path inside a grant applies, and a grant inside a denied directory stays visible" ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L518-L522)).
- **A folder in two lists gets the stricter rule** (step 6). On Linux, Bubblewrap tightens the entries that name the same object to the strictest intent, `denied` > `readonly` > `readwrite` ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L609-L611)). For Windows, the v1.3.0 documentation states the rule only for `readwritePaths` with `deniedPaths`: the folder is denied ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L599)). It says nothing about `readwritePaths` with `readonlyPaths`. In this lab, read-only won, as in the `wxc-exec` run in [architecture 03](../../docs/en/architecture/03-policy-model.md#overlapping-paths).

The messages differ by OS, as in L100-03:

- **Windows.** ProcessContainer denies the access, and `cmd.exe` prints `Access is denied.` with exit code 1. `deniedPaths` needs PSEC support for denied paths; on a host without it, MXC refuses any request that has `deniedPaths` ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L575-L577)). The probe reports the support as `baseContainerSupportsDenyPaths` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L601-L629)), which was `true` on the PC used for this guide. [L200-05](../L200-05-pre-run-checks/README.md) shows how to read it.
- **Linux.** Bubblewrap builds the view of the file system instead of checking each access ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L469-L474)). A denied folder is covered with an empty, read-only tmpfs, so the files in it are not there (`No such file or directory`), and a read-only grant is a read-only mount (`Read-only file system`, after which `sh` exits with 2). `outside.txt` is not mounted at all. The masks for denied folders are mounted after the grants, so a grant inside a denied folder keeps its own access ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L486-L492)).

Each write step also prints whether the file exists on the host afterwards. A denied write leaves no file, and `secret token`, `vault note` and `outside note` never appear in the output.

#### Part 2. The working directory

Step 10 leaves out `workingDirectory`, and the command prints the folder it started in.

- **Windows: `.\workspace\project`.** ProcessContainer starts the command in the first `readwritePaths` entry that is an existing folder, else the first such `readonlyPaths` entry, else the root of the system drive ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L481), [working_directory.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/working_directory.rs#L63-L74)). Here that is `project`, the first read-write entry.
- **Linux: `.`, the folder where the program runs.** Bubblewrap takes no folder from the policy, and MXC passes no `--chdir` when the request names none ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L483), [bwrap_command.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/bubblewrap/common/bwrap_command.rs#L680-L695)). bwrap 0.9.0 then starts the command in the caller's folder if that path exists in the sandbox, else in `$HOME`, else in `/` ([bubblewrap.c](https://github.com/containers/bubblewrap/blob/v0.9.0/bubblewrap.c#L3277-L3297)). MXC leaves `HOME` unset in this case ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L446-L449)).

So on Linux, the start folder depends on where your program runs. On 2026-12-23, a request with one grant, `node/workspace/project`, and no working directory ran `pwd` and `ls -A` from three folders:

| The program ran in | The command started in |
|---|---|
| The lab's `node` folder, which contains the grant | The same folder, where `ls -A` listed only `workspace`: bwrap creates the parent folders of each grant, empty |
| `/tmp` | `/tmp`, the sandbox's own empty `/tmp` |
| `/mnt/c`, which is not in the sandbox | `/` |

Set `workingDirectory` whenever the command uses relative paths. On Windows, an explicit folder that does not exist does not fail either: on this PC, the command started in `C:\WINDOWS\System32` ([architecture 04](../../docs/en/architecture/04-processcontainer.md#environment-working-directory-and-output)).

#### Part 3. A folder that can be listed but not read

This part runs on Windows only. `catalog` has no grant.

- **Step 11** lists it with `for`, which prints nothing: without access, the listing finds no files.
- **Step 12** adds `catalog` to `enumeratePaths`, a ProcessContainer setting for paths that the command "can query or enumerate without reading file contents" ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L569-L573)). Now `item.txt` is listed.
- **Step 13** shows the other half: reading `item.txt` is still denied.

The setting belongs to the ProcessContainer backend, so these requests name that backend instead of the `process` intent. Other backends reject it ([validator.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/validator.rs#L164-L172)), which is why the programs skip this part on Linux. It needs PSEC 1.1 support, which the probe reports as `baseContainerSupportsEnumeratePaths` (`true` on this PC), and it cannot be combined with `leastPrivilege` ([policy 1.0.0](https://github.com/microsoft/mxc/blob/v1.3.0/docs/containment-policy/1.0.0/policy.md?plain=1#L135)).

The programs list with `for` rather than `dir`. On this PC, `dir` printed `Access is denied.` even in a read-write folder, unless the policy also let it read `C:\`. A grant on a drive root covers only the root itself, not the folders under it ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L651-L658)).

#### Part 4. The environment

| Step | The request sets | Windows | Linux |
|---|---|---|---|
| 14 | Nothing | 43 variables on this PC: the environment of your user profile | 4: `HOME`, `PATH`, `PWD`, `TERM` |
| 15 | `environment` with `LAB_GREETING` | Refused: `MXC error policy_validation`, naming `SYSTEMROOT` and `LOCALAPPDATA` | 2: `LAB_GREETING`, `PWD` |
| 16 | `environment` with `LAB_GREETING`, `SystemRoot` and `LOCALAPPDATA` | 8: those three, `TEMP` and `TMP` from Windows, and `COMSPEC`, `PATHEXT` and `PROMPT` from `cmd.exe` | Skipped |
| 17 | `environment` with `LAB_GREETING`, and `inheritDefaultEnvironment` | 44: step 14 and `LAB_GREETING` | 5: step 14 and `LAB_GREETING` |

- **The command never gets your program's environment.** Each program sets `LAB_HOST_ONLY` in its own process before it runs anything, and no step sees it. On Windows, the default comes from your user profile through `CreateEnvironmentBlock`, not from your program ([environment.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/environment.rs#L42-L55)): a variable that you set only in a terminal does not appear, but one saved in your profile does. On Linux, Bubblewrap starts with `--clearenv` ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L427-L432)). The programs print the names only for short lists, because the Windows default holds your own variables.
- **`environment` replaces the default** unless `inheritDefaultEnvironment` is set, which adds it on top ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L506-L521)). On Windows, MXC uses the supplied block as it is, apart from proxy variables ([base_container_runner.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_runner.rs#L96-L110)), and the block must contain `SystemRoot` and `LOCALAPPDATA`. Without them, MXC refuses the request before anything starts ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L523-L529), [launch_diagnostics.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/launch_diagnostics.rs#L33-L46)). The programs print the first sentence of the message; the rest says how to fix it.
- **Step 16 shows what is added below MXC.** `cmd.exe` adds `COMSPEC`, `PATHEXT` and `PROMPT` when they are missing. `TEMP` and `TMP` come from Windows: on 2026-12-23, `node.exe` run with the same block saw `LAB_GREETING`, `LOCALAPPDATA`, `SystemRoot`, `TEMP` and `TMP`, with `TEMP` and `TMP` in the container's private folder and `LOCALAPPDATA` changed to that folder ([architecture 04](../../docs/en/architecture/04-processcontainer.md#the-private-temporary-folder)).
- **On Linux, step 15 has no `PATH`.** `env` still ran: MXC runs the command under `/bin/sh`, and dash, Ubuntu's `sh`, uses a built-in search path when `PATH` is unset ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L456-L461)). It does not pass that path on. `PWD` comes from bwrap, which always sets it ([bubblewrap.c](https://github.com/containers/bubblewrap/blob/v0.9.0/bubblewrap.c#L3297)), and `HOME` in steps 14 and 17 is the working directory ([Bubblewrap guide](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/bwrap/bubblewrap-backend.md?plain=1#L434-L449)).

#### Part 5. Grants for the tools on PATH

Step 18 runs `tools/hello`, which no grant covers. It fails: `Access is denied.` on Windows, and on Linux `sh` cannot open the script, because the folder is not in the sandbox. Step 19 asks the SDK for grants with the tools helper, passing an environment whose `PATH` is the `tools` folder. The helper returns that folder as a read-only grant, the program adds it to the policy, and the tool runs.

The helper works like this ([filesystem.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/policy/filesystem.ts#L257-L322)):

- It reads `PATH` and well-known variables that point at tools and SDKs, such as `JAVA_HOME`, `GOROOT`, `CARGO_HOME`, `DOTNET_ROOT`, `NODE_PATH` and `VIRTUAL_ENV` ([filesystem.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/policy/filesystem.ts#L66-L111)). Without an argument, it reads your program's environment.
- It drops folders that do not exist, and system folders: anything under `%WINDIR%` on Windows, and `/bin`, `/sbin`, `/usr/bin`, `/usr/sbin`, `/boot`, `/proc`, `/sys` and `/dev` on Linux ([filesystem.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/policy/filesystem.ts#L128-L142)).
- In TypeScript and Rust, an option for ProcessContainer also drops folders whose ACL already grants access to `ALL APPLICATION PACKAGES`, which a ProcessContainer can read without a grant ([filesystem.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/policy/filesystem.ts#L144-L171), [policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/policy.rs#L332-L376)). The option is `{ containerType: 'processcontainer' }` in TypeScript and `ToolsPolicyOptions` in Rust ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L644-L656)). The C# method has no options ([Filesystem.cs](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/dotnet/Microsoft.Mxc.Sdk/V1/Policy/Filesystem.cs#L48-L95)).
- On Windows, when `pwsh.exe` is on `PATH`, it adds the PSReadLine history folder as read-write ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L71-L77)).

The helper only returns grants. It does not change `PATH` in the container: on Linux, the command's `PATH` is still the default from part 4, so a tool in a granted folder still needs its path, or a `PATH` that you set in `environment`. On Windows, a tool in a folder that `ALL APPLICATION PACKAGES` can read may run without any grant; in the upstream sample of such folders, `C:\Program Files` is one ([baseline](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/common-filesystem-baseline.json#L4-L6), [filesystem.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/filesystem.md?plain=1#L15-L27)).

Two more helpers return grants in the same form: `getTemporaryFilesPolicy` for the host's temporary folder, read-write, and `getUserProfilePolicy` for application folders in your user profile, read-only ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L116-L133)). To see what the three return on your PC, run this in the `node` folder after `npm ci`:

```bash
node -e "import('@microsoft/mxc-sdk/v1').then(({ policy: { filesystem: f } }) => console.log(f.getAvailableToolsPolicy(), f.getTemporaryFilesPolicy(), f.getUserProfilePolicy()))"
```

On the PC used for this guide, the tools helper returned 31 read-only folders and 1 read-write folder on Windows, and 52 read-only folders in WSL, where `PATH` also holds Windows folders under `/mnt/c`. Read such a list before you use it: the command can read every folder in it.

### 4. Change the policy and run again

Take `shared` out of `readonlyPaths`, so that it is only read-write. In TypeScript:

```typescript
  readonlyPaths: [at('docs')],
```

In C#, write `ReadonlyPaths = { At("docs") }`. In Rust, write `let mut readonly_paths = vec![self.at(&["docs"])];`.

Run the program again. Step 6 now succeeds, on Windows and on Linux:

```text
6. Write shared/shared.txt, a folder in both lists: exit 0
   shared.txt exists: yes
```

The title still says "in both lists"; only the policy changed. Undo the change before you go on.

## Expected output

| Step | Windows | Linux |
|---|---|---|
| 1 | Exit 0; `notes.txt exists: yes` | The same |
| 2 | Exit 1; `Access is denied.` | Exit 1; `cat: secrets/token.txt: No such file or directory` |
| 3 | Exit 0; `Read me first.` | The same |
| 4 | Exit 1; `Access is denied.`; `new.txt exists: no` | Exit 2; `sh: 1: cannot create ../docs/new.txt: Read-only file system`; `new.txt exists: no` |
| 5 | Exit 0; `draft.txt exists: yes` | The same |
| 6 | Exit 1; `Access is denied.`; `shared.txt exists: no` | Exit 2; `sh: 1: cannot create ../shared/shared.txt: Read-only file system`; `shared.txt exists: no` |
| 7 | Exit 0; `message.txt exists: yes` | The same |
| 8 | Exit 1; `Access is denied.` | Exit 1; `cat: vault/other.txt: No such file or directory` |
| 9 | Exit 1; `Access is denied.` | Exit 1; `cat: ../outside.txt: No such file or directory` |
| 10 | Exit 0; `.\workspace\project` | Exit 0; `.` |
| 11 | Exit 0; no output | Skipped |
| 12 | Exit 0; `item.txt` | Skipped |
| 13 | Exit 1; `Access is denied.` | Skipped |
| 14 | Exit 0; the variables of your profile | Exit 0; `HOME`, `PATH`, `PWD`, `TERM` |
| 15 | `MXC error policy_validation` | Exit 0; `LAB_GREETING`, `PWD` |
| 16 | Exit 0; 8 variables | Skipped |
| 17 | Exit 0; step 14 and `LAB_GREETING` | The same |
| 18 | Exit 1; `Access is denied.` | Exit 2; `sh: 0: cannot open ../tools/hello.sh: No such file` |
| 19 | Exit 0; `hello from a tool` | The same |

## Checkpoints

- Allowed: steps 1, 3, 5 and 7 exit with 0, and the files that they write exist on the host.
- Denied for the right reason: steps 2, 4, 6, 8 and 9 fail. On Windows the reason is `Access is denied.`; on Linux, the reads fail because the files are not in the sandbox, and the writes because the file system is read-only. No denied write leaves a file, and no denied file's contents appear.
- The more specific path decides (steps 2, 5, 7 and 8), and a folder in two lists gets the stricter rule (step 6).
- Without `workingDirectory`, the command starts in `project` on Windows and in the program's folder on Linux (step 10).
- Windows: `catalog` is listed only with `enumeratePaths`, and its file stays unreadable (steps 11 to 13).
- `LAB_HOST_ONLY` never appears. On Windows, an environment without `SystemRoot` and `LOCALAPPDATA` is refused with `policy_validation` (step 15). Adding to the default adds exactly one variable (step 17).
- The tool runs only with the folder that the tools helper returns (steps 18 and 19).
- The same: TypeScript, C# and Rust print the same output on the same host.

### Check them automatically

[`verify.mjs`](verify.mjs) builds and runs the program in each language and checks every part, including the reason for each denial:

```bash
node verify.mjs
```

| Option | What it does |
|---|---|
| `--lang node,dotnet,rust` | The languages to run. All three by default. A language whose tools are missing is skipped, with the reason |
| `--rust-exe <path>` | Runs a Rust program that is already built, instead of building it with `cargo` |
| `--keep` | Keeps the `workspace` folders that the programs create |

The output on the PC used for this guide:

```text
L200-01 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: the program runs, and MXC supports this host — exit 0, 19 steps
PASS  TypeScript: part 1: grants that overlap — allowed 1, 3, 5, 7; denied 2, 4, 6, 8, 9 (exit 1: Access is denied.); no file content leaked
PASS  TypeScript: part 2: the working directory of a request that names none — .\workspace\project
PASS  TypeScript: part 3: enumeratePaths lists a folder but does not let the command read it — without it, nothing listed; with it, item.txt listed, and reading it gives exit 1: Access is denied.
PASS  TypeScript: part 4: the environment — default 43 variables; only LAB_GREETING refused (policy_validation); explicit 8; added to the default 44; LAB_HOST_ONLY never seen
PASS  TypeScript: part 5: the tools policy grants the folder on PATH — without it, exit 1: Access is denied.; with it, exit 0: hello from a tool
PASS  C#: install or build the program — dotnet.exe
PASS  C#: the program runs, and MXC supports this host — exit 0, 19 steps
PASS  C#: part 1: grants that overlap — allowed 1, 3, 5, 7; denied 2, 4, 6, 8, 9 (exit 1: Access is denied.); no file content leaked
PASS  C#: part 2: the working directory of a request that names none — .\workspace\project
PASS  C#: part 3: enumeratePaths lists a folder but does not let the command read it — without it, nothing listed; with it, item.txt listed, and reading it gives exit 1: Access is denied.
PASS  C#: part 4: the environment — default 43 variables; only LAB_GREETING refused (policy_validation); explicit 8; added to the default 44; LAB_HOST_ONLY never seen
PASS  C#: part 5: the tools policy grants the folder on PATH — without it, exit 1: Access is denied.; with it, exit 0: hello from a tool
PASS  Rust: install or build the program — l200-01-filesystem-policy.exe
PASS  Rust: the program runs, and MXC supports this host — exit 0, 19 steps
PASS  Rust: part 1: grants that overlap — allowed 1, 3, 5, 7; denied 2, 4, 6, 8, 9 (exit 1: Access is denied.); no file content leaked
PASS  Rust: part 2: the working directory of a request that names none — .\workspace\project
PASS  Rust: part 3: enumeratePaths lists a folder but does not let the command read it — without it, nothing listed; with it, item.txt listed, and reading it gives exit 1: Access is denied.
PASS  Rust: part 4: the environment — default 43 variables; only LAB_GREETING refused (policy_validation); explicit 8; added to the default 44; LAB_HOST_ONLY never seen
PASS  Rust: part 5: the tools policy grants the folder on PATH — without it, exit 1: Access is denied.; with it, exit 0: hello from a tool
PASS  All programs print the same output — TypeScript, C#, Rust (line endings aside)

22 passed, 0 failed, 0 skipped
```

On Linux, part 3 is reported as `SKIP` for each language, and the denial lines show the Linux messages, for example `denied 2, 8, 9 (exit 1: cat: secrets/token.txt: No such file or directory) and 4, 6 (exit 2: sh: 1: cannot create ../docs/new.txt: Read-only file system)`. On Windows, the script compares the message text only when Windows prints it in plain ASCII, as in L100-03.

## Clean up

The programs leave a `workspace` folder in `node`, `dotnet` and `rust`; the verify script removes them unless you pass `--keep`. To remove them and the installed packages and build output too, run this in the lab's folder.

PowerShell:

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, node\node_modules, dotnet\workspace, dotnet\bin, dotnet\obj, rust\workspace, rust\target
```

bash:

```bash
rm -rf node/workspace node/node_modules dotnet/workspace dotnet/bin dotnet/obj rust/workspace rust/target
```

## What you learned

- The more specific path decides: a grant inside a denied or read-only folder keeps its own access, and a denied folder inside a grant stays denied.
- A folder in two lists gets the stricter rule. Linux documents it; on Windows it is what this lab observed for read-only and read-write.
- The reasons differ by OS: `Access is denied.` on Windows; on Linux, a file that is not there or a file system that is read-only.
- Without `workingDirectory`, Windows starts the command in the first granted folder, and Linux in a folder that depends on where your program runs. Set it.
- `enumeratePaths` lets a command list a folder on Windows without reading its files.
- The command never inherits your program's environment. `environment` replaces the default unless you also set `inheritDefaultEnvironment`, and on Windows it must include `SystemRoot` and `LOCALAPPDATA`.
- The tools helper turns `PATH` and similar variables into read-only grants. It does not set `PATH` in the container, and the C# version has no ProcessContainer filter.

## Next lab

- [L200-02](../L200-02-network-policy/README.md): the network policy.
- [L200-03](../L200-03-ui-policy/README.md): the UI policy, and why some programs need `ui.disable: false`.
- [L200-05](../L200-05-pre-run-checks/README.md): checks that you can run before you run a command, including the probe.
- [L300-01](../L300-01-learning-mode/README.md): Learning Mode, which finds the grants that a command needs.

## Verification record

| Item | Value |
|---|---|
| Date | 2026-12-23 |
| Windows | Windows 11 Enterprise 26H2, build 26300.10191, x64. Node.js 24.24.0 with npm 11.21.3. .NET SDK 9.0.321; the program ran on .NET 8.0.34 |
| Rust on Windows | Built on GitHub Actions (`windows-latest`, image `windows-2025-vs2026` version 20261213.340.1, Rust 1.100.1, `x86_64-pc-windows-msvc`) and run on the PC above with `verify.mjs --rust-exe`. Not built on that PC |
| Linux | Ubuntu 24.04.1 on WSL2, kernel 6.18.64.2-microsoft-standard-WSL2, bwrap 0.9.0. Node.js 24.13.1 with npm 11.8.0, .NET SDK 10.0.107, Rust 1.100.1, with the OpenSSL headers set up as in L100-03 |
| CI | The lab's workflow, run 51922660535, on 2026-12-26. `ubuntu-24.04` (image 20261129.29.1, kernel 7.0.0-1020-azure, x64, Node.js 24.22.3, .NET SDK 11.0.100) and `ubuntu-24.04-arm` (image 20261213.212.1, kernel 7.0.0-1020-azure, AArch64, Node.js 24.24.0, .NET SDK 11.0.101), both with bwrap 0.9.0, slirp4netns 1.2.1, curl 8.5.0 and Rust 1.100.1 |
| SDKs | `@microsoft/mxc-sdk` 1.3.0, `Microsoft.Mxc.Sdk` 1.3.0, `mxc-sdk` 1.3.0 |
| Verify script | Windows: 22 passed. Linux, from a copy of the lab (`npm ci`, `dotnet build`, `cargo build --locked`): 19 passed, 3 skipped (part 3). CI: 19 passed and 3 skipped (part 3) on each Ubuntu runner |
| Step 4 | Run by hand in TypeScript on Windows and Linux, with the output shown above. Not run in C# or Rust |
| Changed policies | TypeScript, through the verify script, on Windows and Linux. Without the deny for `project/secrets`, the step 2 check failed; without the deny for `project/vault`, the step 8 check failed; with `shared` only read-write, the step 6 check failed; without `inheritDefaultEnvironment`, the step 17 check failed; without the folder from the tools helper, the step 19 check failed. On Windows, with `enumeratePaths` empty, the step 12 check failed; on Linux, with a working directory for step 10, the step 10 check failed |
| Load | The PC's CPU was at 95–100% from other work during the runs on Windows and in WSL2. In one Linux run at that load, the TypeScript program stopped before its first step. The Node.js SDK gives `bwrap --version` five seconds ([platform.ts](https://github.com/microsoft/mxc/blob/v1.3.0/sdk/node/src/v1/platform.ts#L651)); the check timed out, and `getPlatformSupport` reported `Neither LXC nor Bubblewrap is available on this system`, with `timed out after 5000ms` in the reason. Run again, all checks passed |
| Other checks | The probe on Windows reported `baseContainerSupportsDenyPaths` and `baseContainerSupportsEnumeratePaths` as `true`. On Windows, `node.exe` showed which variables Windows adds to a supplied environment, and `dir` was denied without access to `C:\`. On Linux, the start folder without a working directory was checked from three folders, as shown in part 2. The tools helper's `containerType: 'processcontainer'` option was tried in TypeScript on Windows: it dropped 14 of the 31 read-only folders, each with an `ALL APPLICATION PACKAGES` entry in its ACL, and kept none that had one |
| Not verified | Windows on ARM64, a Windows whose display language is not English, a Windows host without PSEC support for denied paths or `enumeratePaths`, other Linux distributions and shells other than dash, LXC, macOS, and the Rust option `ToolsPolicyOptions` with ProcessContainer |
