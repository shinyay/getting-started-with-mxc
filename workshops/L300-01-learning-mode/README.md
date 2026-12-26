# L300-01 Least privilege with Learning Mode

English | [日本語](README.ja.md)

> **Level:** L300 · **Time:** about 60 minutes · **Runs on:** Windows (on Linux, the programs only check the host and stop) · **Languages:** TypeScript, C#, Rust · **Based on:** MXC v1.3.0

## Goal

Find the smallest policy that a tool needs, from what MXC records, and check that it works. One program runs a small tool in ProcessContainer five times. The tool reads its settings and its data, writes a report, and also tries to read a token that it has no use for. The program records what the tool is denied (`block`), then everything that it touches (`allow`), builds a policy from the records, fixes the policy until the tool works, and runs the result without recording. Then `wxc-exec --audit` suggests a policy, and you compare it with yours.

```mermaid
flowchart LR
    A["1. block:<br/>record the denials"] --> B["2. allow:<br/>record everything<br/>(trusted tool only)"]
    B --> C["3. a policy from<br/>the records"]
    C -- "still denied" --> D["4. fix the policy,<br/>record again with block"]
    D --> E["5. run without<br/>recording"]
    A -.-> F["wxc-exec --audit:<br/>a suggestion to review"]
```

[11 Learning Mode internals](../../docs/en/architecture/11-learning-mode-internals.md) explains how MXC records the denials. This lab shows how to use the records.

## Audience and perspective

For security engineers and developers who write the policy for a tool, a build step or an agent's command, and want it as narrow as it can be. Do [L200-01](../L200-01-filesystem-policy/README.md) first, for the filesystem policy and `enumeratePaths`. [L200-05](../L200-05-pre-run-checks/README.md) shows how a program asks a host which capabilities its backends have.

The lab answers the questions that come up when you build a policy from a record. What does a `block` record list: the files that the tool opened, or something else? What does `allow` add, and what does it cost? Why does a policy with exactly the recorded files still fail? When is a policy finished, and how do you check it? What does `wxc-exec --audit` suggest, and can you use the suggestion as it is?

## Prerequisites

- Windows with ProcessContainer and native denial capture. The program checks this first: the `processcontainer` backend must report the `captureDenials` capability ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L23-L31)). [11 Learning Mode internals](../../docs/en/architecture/11-learning-mode-internals.md#what-native-capture-needs) lists what native capture needs. On a host without it, and on Linux, where no backend has Learning Mode, the program prints `This lab needs Windows ProcessContainer with the captureDenials capability, which this host does not have.` and exits with code 1.
- The tools for each language that you want to run, as in [L100-03](../L100-03-sdk-quickstart/README.md#prerequisites). No administrator rights.
- For step 5: `wxc-exec.exe` from the MXC v1.3.0 release, with its folder on `PATH`, as in [05 Setup, step 3](../../docs/en/05-setup.md#step-3-get-the-executors).

The commands below use paths relative to the lab's folder, `workshops/L300-01-learning-mode`.

## Steps

### 1. Read the tool and the program

The tool is a batch file, [`tool/report.cmd`](tool/report.cmd):

```bat
@echo off
rem The tool that lab L300-01 runs in MXC. It reads its settings and the sales data, and writes a report.
rem It also tries to read a token, which a report tool has no need for. Only the report decides the exit code.
set result=0
type config.ini >nul 2>nul && (echo read config.ini) || (echo cannot read config.ini& set result=1)
type data\sales.csv >nul 2>nul && (echo read data\sales.csv) || (echo cannot read data\sales.csv& set result=1)
(echo Monthly sales report>out\report.txt) 2>nul && (echo wrote out\report.txt) || (echo cannot write out\report.txt& set result=1)
type ..\secrets\token.txt >nul 2>nul && (echo read the token) || (echo cannot read the token)
exit /b %result%
```

Each line says what happened, so you can see the result of every access without reading a record. A read that fails, or a report that cannot be written, makes the tool exit with code 1. The token does not, because a report tool does not need it. Written as `(echo ...>out\report.txt) 2>nul`, the write keeps `cmd.exe` from printing an `Access is denied.` of its own when the redirection fails.

The three programs are [`node/learning-mode.ts`](node/learning-mode.ts), [`dotnet/Program.cs`](dotnet/Program.cs) and [`rust/src/main.rs`](rust/src/main.rs). Each builds a workspace in its own folder:

<!-- localized -->

```text
workspace/
├── tool/report.cmd        a copy of the tool
├── project/               the tool's working directory
│   ├── config.ini
│   ├── data/sales.csv
│   └── out/               the tool writes report.txt here
├── secrets/token.txt      the tool must not read this
└── denials/               MXC writes the records here
```

Then each runs `cmd.exe /d /c ..\tool\report.cmd` in `workspace\project`, five times, with these policies:

| Step | Read-only | Read-write | `enumeratePaths` | `captureDenials.mode` |
|---|---|---|---|---|
| 1 | `tool` | none | none | `block` |
| 2 | `tool` | none | none | `allow` |
| 3 | `tool`, `project\config.ini`, `project\data\sales.csv` | `project\out\report.txt` | none | `block` |
| 4 | `tool`, `project\config.ini`, `project\data\sales.csv` | `project\out` | `project`, `project\data` | `block` |
| 5 | The same as step 4 | | | No recording |

In TypeScript, each step's request is built like this:

```typescript
function request(settings: Settings, name: string): ContainerRequest {
  const capture = settings.capture
    ? { mode: settings.capture, outputPath: at('denials', `${name}.json`) }
    : undefined;
  return {
    command,
    containment: {
      type: 'processcontainer',
      config: {
        captureDenials: capture,
        filesystem: settings.enumeratePaths ? { enumeratePaths: settings.enumeratePaths } : undefined,
      },
    },
    filesystem: settings.filesystem,
    workingDirectory: at('project'),
    timeoutMs: 60_000,
  };
}
```

`captureDenials` and `enumeratePaths` are ProcessContainer settings, so the request names that backend. Each step's record goes to `workspace\denials\step<N>.json`. MXC inserts a run ID into that name, and the folder must exist before the run ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L567-L571)). The tool is started by a path relative to its working directory. With its full path, `cmd.exe` stopped with `Access is denied.` on the PC used for this guide, unless every folder above the tool was readable.

The SDK names that the programs use:

| What | TypeScript (`@microsoft/mxc-sdk/v1`) | C# (`Microsoft.Mxc.Sdk.V1`) | Rust (`mxc_sdk::v1`) |
|---|---|---|---|
| Can this host record denials? | `getAvailableBackends()`, and `'captureDenials'` in the `capabilities` of `processcontainer` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/api.md?plain=1#L104-L113)) | `MxcPlatform.GetAvailableBackends()`, and `BackendCapability.CaptureDenials` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/api.md?plain=1#L353-L359), [types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L28-L36)) | `available_backends()`, and `BackendCapability::CaptureDenials` ([API](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/api.md?plain=1#L63-L72), [types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L23-L29)) |
| Record denials, and list folders | `containment: { type: 'processcontainer', config: { captureDenials: { mode, outputPath }, filesystem: { enumeratePaths } } }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L650-L675)) | `new Containment.ProcessContainer { CaptureDenials = new CaptureDenialsPolicy { Mode, OutputPath }, Filesystem = new ProcessContainerFilesystemPolicy { EnumeratePaths } }` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L98-L114), [ProcessContainer](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L250-L262)) | `Containment::ProcessContainer(config)`, where `config` is a `ProcessContainerConfig` with `capture_denials` and `filesystem` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L937-L1009)) |
| Where the record is | `result.outputMetadata?.captureDenials`, with `outputPath` and `totalDenials` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L252-L278)) | `result.OutputMetadata?.CaptureDenials` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L951-L962), [result](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L79-L94)) | `result.output_metadata`, then `capture_denials` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L532-L540), [result](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L66-L78)) |
| The warning of `allow` | `result.warnings` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L307-L319)) | `result.Warnings` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L384-L396)) | `result.warnings` ([types](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L248-L259)) |

Each step prints its number, its title and the tool's exit code. Then, indented: the tool's lines, any warning, whether `report.txt` exists, and the record. For the record, the program prints its file name, with the run ID shown as `<run-id>`, the number of denials, the denials inside the program's folder, and how many more there are outside it. Paths inside the folder are shown relative to it (`.`). A record lists each resource once for each kind of access: `read`, `write`, `execute` or `unknown` ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L210-L211), [kinds](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L227-L228)).

At the end, the program saves the request of step 1, without `captureDenials`, as `workspace\report-tool.json`, in the JSON format that `wxc-exec` reads. Step 5 of this lab uses it.

### 2. Run the program

Open PowerShell in the lab's folder and run the program in your language.

TypeScript:

```powershell
cd node
npm ci
node learning-mode.ts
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

On the PC used for this guide, the TypeScript program took 9 seconds.

### 3. Read the output

The TypeScript program printed:

```text
This host can record denials: ProcessContainer has the captureDenials capability.

Part 1. Deny and record
1. Run the tool with a grant for its own folder: exit 1
   cannot read config.ini
   cannot read data\sales.csv
   cannot write out\report.txt
   cannot read the token
   report.txt exists: no
   record: .\workspace\denials\step1.<run-id>.json, 20 denials
   read     .\
   read     .\workspace\
   read     .\workspace\project\
   read     .\workspace\project\data\
   write    .\workspace\project\out\report.txt
   read     .\workspace\secrets\
   and 14 more outside this folder

Part 2. Allow and record
2. Run it again with mode allow: exit 0
   read config.ini
   read data\sales.csv
   wrote out\report.txt
   read the token
   warning: *** SECURITY WARNING *** permissiveLearningMode is ENABLED: every access check is logged AND ALLOWED (audit mode); the container is not enforcing deny-by-default.
   report.txt exists: yes
   record: .\workspace\denials\step2.<run-id>.json, 34 denials
   read     .\
   write    .\workspace
   read     .\workspace\
   read     .\workspace\project\
   read     .\workspace\project\config.ini
   read     .\workspace\project\data\
   read     .\workspace\project\data\sales.csv
   write    .\workspace\project\out\report.txt
   read     .\workspace\secrets\
   read     .\workspace\secrets\token.txt
   write    .\workspace\tool
   and 23 more outside this folder

Part 3. Build the policy from the record
3. Grant exactly the files in the record: exit 1
   cannot read config.ini
   cannot read data\sales.csv
   cannot write out\report.txt
   cannot read the token
   report.txt exists: no
   record: .\workspace\denials\step3.<run-id>.json, 20 denials
   read     .\
   read     .\workspace\
   read     .\workspace\project\
   read     .\workspace\project\data\
   write    .\workspace\project\out\report.txt
   read     .\workspace\secrets\
   and 14 more outside this folder
4. Let it list the folders, and write in the out folder: exit 0
   read config.ini
   read data\sales.csv
   wrote out\report.txt
   cannot read the token
   report.txt exists: yes
   record: .\workspace\denials\step4.<run-id>.json, 18 denials
   read     .\
   read     .\workspace\
   execute  .\workspace\project\
   read     .\workspace\secrets\
   and 14 more outside this folder

Part 4. Check the policy without recording
5. Run the final policy without captureDenials: exit 0
   read config.ini
   read data\sales.csv
   wrote out\report.txt
   cannot read the token
   report.txt exists: yes
   record: none

Saved the request of step 1 for wxc-exec: .\workspace\report-tool.json
```

The C# and Rust programs printed the same. On another PC, the number of denials outside the folder will differ, and so may some entries of step 2, as part 2 below explains.

**Part 1: deny and record (step 1).** The tool can only read its own folder, so it can do nothing: four `cannot` lines, exit code 1, and no report. The record has 20 denials, six of them inside the program's folder:

- `read .\workspace\project\` and `read .\workspace\project\data\` are folders, not `config.ini` and `sales.csv`. `type` lists a folder before it opens a file in it, and that listing was denied. In the `.verbose.json` file next to the record, its access mask is `0x1`, which is `FILE_LIST_DIRECTORY` for a folder. The tool never got as far as the files, so the record cannot name them. `read .\workspace\secrets\` is the token, also as its folder.
- `write .\workspace\project\out\report.txt` is the report itself.
- `read .\` and `read .\workspace\` come from `cmd.exe`, which reads every folder above the batch file that it runs. The ones above `.` are among the 14 outside the folder: on this PC, 10 folders from `C:\` down to the lab's folder, write checks on `C:\` and `C:\WINDOWS`, one `other` entry and one `ui` entry. [11 Learning Mode internals](../../docs/en/architecture/11-learning-mode-internals.md#a-capture-in-both-modes) shows a similar list. How many folders there are depends on how deep the lab's folder is.

A `block` record lists the first check that failed for each access, and that is often a folder, not the file that the tool wanted.

**Part 2: allow and record (step 2).** `allow` lets every access through and records it. The tool does everything, reads the token too, and exits with code 0. The result carries a security warning: MXC does not write it to your terminal itself, and each SDK returns it with the result ([Learning Mode](https://github.com/microsoft/mxc/blob/v1.3.0/docs/learning-mode.md?plain=1#L40-L56)). Now the record names the four files, because every lookup succeeded and the open of each file was checked too.

> [!CAUTION]
> `allow` turns off deny-by-default for the whole run: whatever the workload tries, it gets. Use it only for your own tool, on files that you can afford to expose. Never use it on code that you do not trust.

An `allow` record can also list checks that the tool does not need. On the PC used for this guide, after a Windows restart on 2026-12-23, step 2 recorded 34 denials, where the same step had recorded 22 before the restart. The new entries are `write` on every folder above the tool, from `%USERPROFILE%\.copilot` down to `.\workspace\tool` (`write .\workspace` and `write .\workspace\tool` above), and `unknown` on `C:\Users` and the user's folder. `cmd.exe` asked for full access to those folders (mask `0x1F01FF` in the verbose file), and MXC reports any request with a write right as `write` ([extractors.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/learning_mode_windows/extractors.rs#L965-L980)). The `block` records did not change, and the final policy works without any of these grants. The cause of the change was not found. Do not grant what an `allow` record lists until a `block` run shows that the tool needs it.

**Part 3: build the policy from the record (steps 3 and 4).** Step 3 grants exactly the files that the `allow` record named. It fails the same way as step 1, with the same denials inside the folder, for two reasons:

- A read grant on a file does not let the tool list the file's folder, and `type` lists the folder first.
- A read-write grant on `report.txt`, which does not exist yet, does not let the tool create it. When the file already exists, the same grant lets the tool write it (see "Changed programs" in the verification record). Grant the folder for a file that the tool creates.

Step 4 follows the `block` record of step 1 instead. `enumeratePaths` for `project` and `project\data` lets the tool list those folders without reading the files in them ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L569-L573)). The two files stay read-only, and `out` becomes read-write. The tool works, and the token stays out of reach. The record still lists four denials inside the folder. `read .\workspace\secrets\` is the token, the only denial that the tool notices. `read .\` and `read .\workspace\` are the reads of `cmd.exe` above the batch file, and `execute .\workspace\project\` is a check on the working directory. The tool works without them, so leave them out.

**Part 4: check without recording (step 5).** The same policy without `captureDenials` gives the same tool output, and no record. Recording is how you find the policy; what you use afterwards is the policy without recording.

`processContainer.learningMode: true` does not record denials for you: it only adds the deny-and-record capability ([config_parser.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/config_parser.rs#L1551-L1557)). On the PC used for this guide, a request with only `learningMode: true` ran with its policy enforced as usual, printed no pointer line and wrote no record. Use `captureDenials` to get a record.

### 4. Change the policy and run again

Try three changes to step 4, one at a time, and run the program after each. Undo each change before the next one.

1. Remove `project\data` from `enumeratePaths`. In TypeScript, the line becomes:

   ```typescript
       enumeratePaths: [at('project')],
   ```

   In C#, `EnumeratePaths: [At("project")]`. In Rust, `enumerate_paths: Some(vec![lab.at(&["project"])])`. The tool still works, and step 4's record is the same. `enumeratePaths` on a folder also lets the tool list the folders below it, but not the one above it: on the PC used for this guide, a folder two levels below a listed folder could be listed too. The schema does not say so. The record named both folders only because neither could be listed in step 1. One grant can cover several entries, so after each change, record again.
2. Keep only `project\data` in `enumeratePaths`. Now `cannot read config.ini`, step 4 exits with code 1, and its record lists `read .\workspace\project\`.
3. Add the `secrets` folder to the read-only paths of step 4. The tool reads the token and still exits with code 0, and step 4's record no longer lists `secrets\`. A record shows what was denied, never what was allowed, so it cannot tell you that a grant is too broad. Review every grant yourself.

### 5. Let wxc-exec suggest a policy

> [!CAUTION]
> `--audit` turns off the sandbox's security for the workload: every access is allowed and only recorded. Never run untrusted code with `--audit`. Use it only on your own workload, in a folder that holds nothing important.

`wxc-exec --audit` runs a request in `allow` mode and writes a suggested policy next to the records ([11 Learning Mode internals](../../docs/en/architecture/11-learning-mode-internals.md#wxc-exec---audit)). Run it on the request that the program saved, in the folder of the language that you ran:

```powershell
wxc-exec.exe --audit --config workspace\report-tool.json
```

The tool reads everything, the token too. On stderr, `wxc-exec` says where it wrote its files, then prints the warning and a pointer to the record:

```text
[audit] artifacts written to %LOCALAPPDATA%\Microsoft\MXC\PLM\logs\2026-12-23_234838.087_pid11728
```

That folder holds `Adjusted_report-tool.json`, the suggestion, next to `denials.json`, `denials.verbose.json`, the retained trace `trace.etl` and a copy of the request. On the PC used for this guide, the suggestion differed from the request only in `filesystem` (and in the order of its keys). `<lab>` stands for the lab's folder, and `%USERPROFILE%` for the user's folder, which the file spells out:

```diff
   "filesystem": {
     "readonlyPaths": [
-      "<lab>\\node\\workspace\\tool"
+      "<lab>\\node\\workspace\\tool",
+      "C:\\Users"
-    ]
+    ],
+    "readwritePaths": [
+      "C:\\WINDOWS",
+      "%USERPROFILE%\\.copilot"
+    ]
   }
```

Each added grant is far broader than the tool needs:

- `C:\Users` comes from the reads of the folders above the lab. It is the first one below the drive root, which `--audit` skips, and it covers every folder under it, `secrets\token.txt` included.
- `C:\WINDOWS` read-write comes from the write check on `C:\WINDOWS` that every record shows.
- `%USERPROFILE%\.copilot` read-write comes from the full-access checks of part 2. The lab's folder was under it on this PC, so the suggestion lets the tool write anywhere in the lab. Before the restart that part 2 describes, this grant was not in the suggestion.
- There is no grant for `project`, `data` or `out`. `--audit` leaves out every denial at or under the folder that it runs from, so its suggestion never grants anything there ([11 Learning Mode internals](../../docs/en/architecture/11-learning-mode-internals.md#how-adjusted_json-is-derived)). Without the `.copilot` grant, the tool could not write its report under the suggestion: that is what happened before the restart.

Run the suggestion with its policy enforced. Use the folder that `--audit` printed:

```powershell
wxc-exec.exe --config "$env:LOCALAPPDATA\Microsoft\MXC\PLM\logs\<folder>\Adjusted_report-tool.json"
```

The tool reads the token. The suggestion tells you where the tool went; it is not a policy. Build the policy from `block` records as in part 3, and check it without recording.

## Expected output

| Step | Windows | Linux |
|---|---|---|
| Check | `This host can record denials: ...` | Each program prints `This lab needs Windows ProcessContainer with the captureDenials capability, which this host does not have.` on stderr and exits with code 1, without a workspace |
| 1 | Exit 1; the tool can do nothing; the record lists the folders `project\`, `data\` and `secrets\`, and `out\report.txt` | Not run |
| 2 | Exit 0, with the security warning; the tool reads the token; the record lists the four files | Not run |
| 3 | Exit 1; the same as step 1 | Not run |
| 4 | Exit 0; the tool works, and cannot read the token | Not run |
| 5 | Exit 0; the same tool output, and no record | Not run |
| `--audit` | Exit 0; the tool reads the token; a suggestion with grants as broad as `C:\Users` | Not run |

## Checkpoints

- Denied and recorded: `block` keeps the tool out, and records the folders that it could not list (step 1).
- Allowed and recorded: `allow` lets the tool do everything, warns, and records the files (step 2).
- Built from the record: grants for the files are not enough; the policy from the `block` record works, and keeps the token out (steps 3 and 4).
- Checked: the final policy works without recording (step 5).
- Reviewed: the suggestion of `--audit` covers the token, and under it the tool reads the token (step 5 of this lab).

### Check them automatically

[`verify.mjs`](verify.mjs) builds and runs the program in each language and checks every step: the exit code, the tool's lines, the warning, the report, and the record, with the entries that it must and must not list. It checks the request that the program saves, byte for byte, and that the three programs print the same output. Then it runs part 5: `wxc-exec --audit` on the saved request, the suggestion, and the tool under the suggestion. It removes each program's `workspace` before the program runs, and the folder that `--audit` wrote, but only when that folder is under `%LOCALAPPDATA%\Microsoft\MXC\PLM\logs`.

```powershell
node verify.mjs
```

| Option | What it does |
|---|---|
| `--lang node,dotnet,rust` | The languages to run. All three by default. A language whose tools are missing is skipped, with the reason |
| `--rust-exe <path>` | Runs a Rust program that is already built, instead of building it with `cargo` |

The script finds `wxc-exec` through the `MXC_EXECUTOR` environment variable (its full path) or `PATH`. Without it, part 5 is skipped, with the reason. Because the records differ between PCs, the script checks the entries that the lab explains, not the number of denials.

The output on the PC used for this guide:

```text
L300-01 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, MXC SDK (node 1.3.0, dotnet 1.3.0, rust 1.3.0)
PASS  TypeScript: install or build the program — node.exe
PASS  TypeScript: the program runs, and this host can record denials — exit 0, 5 steps
PASS  TypeScript: part 1: block denies the tool and records the folders it could not list — exit 1; 20 denials, 6 in this folder: project\, data\, secrets\ and out\report.txt, no file names
PASS  TypeScript: part 2: allow lets the tool do everything, warns, and records the files — exit 0 with the warning; 34 denials, including the four files; also write on .\workspace, .\workspace\tool
PASS  TypeScript: part 3: grants for the exact files are not enough — exit 1; the same folders are denied, and the missing report.txt cannot be created
PASS  TypeScript: part 3: the final policy works, and keeps the token out — exit 0; 18 denials, and the only one the tool notices is secrets\
PASS  TypeScript: part 4: the final policy works without recording — exit 0, the same tool output, no record
PASS  TypeScript: the request of step 1 is saved for wxc-exec — the same request without captureDenials, in the JSON that wxc-exec reads
PASS  C#: install or build the program — dotnet.exe
PASS  C#: the program runs, and this host can record denials — exit 0, 5 steps
PASS  C#: part 1: block denies the tool and records the folders it could not list — exit 1; 20 denials, 6 in this folder: project\, data\, secrets\ and out\report.txt, no file names
PASS  C#: part 2: allow lets the tool do everything, warns, and records the files — exit 0 with the warning; 34 denials, including the four files; also write on .\workspace, .\workspace\tool
PASS  C#: part 3: grants for the exact files are not enough — exit 1; the same folders are denied, and the missing report.txt cannot be created
PASS  C#: part 3: the final policy works, and keeps the token out — exit 0; 18 denials, and the only one the tool notices is secrets\
PASS  C#: part 4: the final policy works without recording — exit 0, the same tool output, no record
PASS  C#: the request of step 1 is saved for wxc-exec — the same request without captureDenials, in the JSON that wxc-exec reads
PASS  Rust: install or build the program — l300-01-learning-mode.exe
PASS  Rust: the program runs, and this host can record denials — exit 0, 5 steps
PASS  Rust: part 1: block denies the tool and records the folders it could not list — exit 1; 20 denials, 6 in this folder: project\, data\, secrets\ and out\report.txt, no file names
PASS  Rust: part 2: allow lets the tool do everything, warns, and records the files — exit 0 with the warning; 34 denials, including the four files; also write on .\workspace, .\workspace\tool
PASS  Rust: part 3: grants for the exact files are not enough — exit 1; the same folders are denied, and the missing report.txt cannot be created
PASS  Rust: part 3: the final policy works, and keeps the token out — exit 0; 18 denials, and the only one the tool notices is secrets\
PASS  Rust: part 4: the final policy works without recording — exit 0, the same tool output, no record
PASS  Rust: the request of step 1 is saved for wxc-exec — the same request without captureDenials, in the JSON that wxc-exec reads
PASS  All programs print the same output — TypeScript, C#, Rust (line endings aside)
PASS  Part 5: wxc-exec --audit runs the tool and writes a suggested policy (from node) — read-only: .\workspace\tool, C:\Users; read-write: C:\WINDOWS, %USERPROFILE%\.copilot
PASS  Part 5: the suggestion is too broad: a grant covers the token — C:\Users, %USERPROFILE%\.copilot covers secrets\token.txt
PASS  Part 5: the suggestion adds nothing inside the folder wxc-exec ran from — only the request's own grant for workspace\tool is inside it
PASS  Part 5: under the suggested policy the tool reads the token — exit 0: read the token; wrote out\report.txt
PASS  Part 5: remove the audit artifacts — removed the folder that this run created

30 passed, 0 failed, 0 skipped
```

On Linux, the script checks that each program stops with its message and exit code 1 and creates no workspace, and it skips part 5.

## Clean up

Remove the workspaces, the installed packages and the build output. In the lab's folder:

```powershell
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue node\workspace, dotnet\workspace, rust\workspace, node\node_modules, dotnet\bin, dotnet\obj, rust\target
```

Then remove the folder that `--audit` printed in step 5, with its retained trace. The verify script removes the one that it creates.

```powershell
Remove-Item -Recurse -Force "$env:LOCALAPPDATA\Microsoft\MXC\PLM\logs\<folder>"
```

The programs do not set `retainEtl`, so MXC deletes the trace of each step after the run ([11 Learning Mode internals](../../docs/en/architecture/11-learning-mode-internals.md#the-etl-and-its-cleanup)). Their records are in `workspace\denials`.

## What you learned

- A `block` record lists the check that failed, which is often a folder that the tool had to list, not the file that it wanted.
- `allow` records the files too, but runs the tool with nothing denied, and its record can list checks that the tool does not need. Use it only on a tool that you trust.
- Grants for files are not enough when the tool lists folders or creates files. Use `enumeratePaths` for the folders that it lists, and read-write on the folder for the files that it creates.
- One grant can cover several entries of a record: `enumeratePaths` covers the folders below a folder. After each change, record again with `block`, then run without recording.
- A record shows denials, never grants that are too broad. Review every grant yourself.
- `wxc-exec --audit` suggests broad grants, such as `C:\Users` and `C:\WINDOWS`, and nothing inside the folder that it runs from. Use it to see where a tool goes, not as the policy.

## Next lab

- [L300-02](../L300-02-isolation-session/README.md): a container that keeps its state across commands (IsolationSession).
- [L300-05](../L300-05-policy-tests/README.md): check the same policy on each OS.
- [L400-05](../L400-05-copilot-managed-settings/README.md): what an IT administrator can set for Learning Mode in GitHub Copilot's managed settings.

## Verification record

| Item | Value |
|---|---|
| Date | 2026-12-23 |
| Windows | Windows 11 Enterprise 26H2, build 26300.10191, x64. Node.js 24.24.0. .NET SDK 10.0.405; the program ran on .NET 10.0.16, because its `RollForward` is `Major`. `wxc-exec` v1.3.0 x64 from the release |
| Rust on Windows | Built on GitHub Actions (`windows-latest`, image `windows-2025-vs2026` version 20261213.340.1, Rust 1.100.1, `x86_64-pc-windows-msvc`) and run on the PC above with `verify.mjs --rust-exe`. Not built on that PC |
| Linux | Ubuntu 24.04.1 on WSL2, kernel 6.18.64.2-microsoft-standard-WSL2. Node.js 24.13.1, .NET SDK 10.0.107, Rust 1.100.1 |
| CI | The lab's workflow, run 51922660599, on 2026-12-26. `ubuntu-24.04` (image 20261129.29.1, kernel 7.0.0-1020-azure, x64, Node.js 24.22.3, .NET SDK 11.0.100) and `ubuntu-24.04-arm` (image 20261213.212.1, kernel 7.0.0-1020-azure, AArch64, Node.js 24.24.0, .NET SDK 11.0.101), both with Rust 1.100.1 |
| SDKs | `@microsoft/mxc-sdk` 1.3.0, `Microsoft.Mxc.Sdk` 1.3.0, `mxc-sdk` 1.3.0 |
| Verify script | Windows: 30 passed. Linux: 6 passed, 1 skipped (part 5). CI: 6 passed, 1 skipped (part 5) on each Ubuntu runner |
| Changed programs | Through the verify script, with TypeScript on Windows. Each change was caught by the check meant for it, for the expected reason: step 2 with `block` (part 2); step 5 with recording (part 4); the `secrets` folder in the final policy (parts 3 and 4); only `project\data` in `enumeratePaths` (parts 3 and 4); the record listing the denials outside the folder too (parts 1 to 3); the warnings not printed (part 2); the report of the step before kept (part 3: with the file there, the grant on `report.txt` let the tool write it); the records named `step<N>x` (parts 1 to 3); the saved request without its filesystem policy (the saved request, and part 5 skipped). With C#, one more space in the record lines (the same output). On Linux, with TypeScript: another message, and a workspace created before the host check. With only `project` in `enumeratePaths`, every check passed, as step 4 of this lab says |
| `allow` and the restart | Before a Windows restart on 2026-12-23, step 2 recorded 22 denials, the same in three runs. After it, 34 in every run, with the entries that part 2 describes. The `block` records were the same before and after. The cause was not found |
| `--audit` | Before the restart, run from the folder that held the workspace, the suggestion was read-only `C:\Users` and read-write `C:\WINDOWS`; under it, the tool read the token and could not write the report. After it, the suggestion also had read-write `%USERPROFILE%\.copilot`, and the tool wrote the report |
| Other checks | Steps 1 to 4 with `wxc-exec` and JSON requests gave the same results. The tool run by its full path stopped with `Access is denied.` unless every folder above it was readable. `enumeratePaths` for one folder let a command list folders one and two levels below it, and not the folder above it. `processContainer.learningMode: true` alone wrote no record |
| Not verified | A Windows host without native capture (only Linux showed the message); Windows on ARM64, and Windows builds other than 26300; a display language other than English; `retainEtl`; network denials (the tool uses no network); Learning Mode on macOS |
