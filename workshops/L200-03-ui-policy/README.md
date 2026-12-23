# L200-03 UI policy

English | [日本語](README.ja.md)

> **Level:** L200 · **Time:** about 45 minutes · **Runs on:** Windows · **Based on:** MXC v1.3.0

## Goal

Test each setting of the ProcessContainer UI policy with a small program, UiProbe. UiProbe tries one user-interface operation, such as reading the clipboard or finding another program's window, and prints the result as one line of JSON. You run it on the host and inside ProcessContainer with `wxc-exec.exe`, and see what each setting allows, what it denies, and the error that each denial returns. You also see why many programs do not start at all under the default policy, and what Windows still denies when the policy allows everything.

## Audience and perspective

For security engineers who review policies for programs with a user interface, and for developers whose programs fail in a container with exit code `0xC0000142`. Do [L100-01](../L100-01-run-with-wxc-exec/README.md) first.

The lab sends JSON requests with `wxc-exec.exe`, without an SDK. The SDKs have the same settings, one of them under another name, and step 10 maps them. What the lab tests is what Windows does with each setting, which does not depend on how the request is sent.

The lab answers these questions. Why do Node.js, Git and PowerShell fail in a container with the default policy, while `cmd.exe` runs? What does `ui.disable: false` open, and what stays closed? What do the isolation levels hide: the global atom table, other programs' windows, or both? Can a contained program inject keyboard and mouse input? And when the policy allows everything, does the program get everything?

## Prerequisites

- Windows 11 with a build that supports ProcessContainer; [05 Setup](../../docs/en/05-setup.md#windows) lists the minimum builds. Of the backends you can run on Windows, only ProcessContainer enforces the UI policy ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L683-L695)).
- `wxc-exec.exe` from the MXC v1.3.0 release, with its folder on `PATH`, as in [05 Setup, step 3](../../docs/en/05-setup.md#step-3-get-the-executors).
- The .NET SDK 8 or later, to build UiProbe. UiProbe targets .NET 8, and runs on a newer runtime when .NET 8 is not installed.
- PowerShell: Windows PowerShell 5.1 or PowerShell 7.
- A desktop session that you signed in to: UiProbe works with the clipboard, the windows and the input of that session.
- No administrator rights.
- Optional: Node.js 22 or later, to run the verify script.

The lab replaces the text on your clipboard, creates a desktop and closes it without switching to it, sets the mouse hover time to the value it already has, tests the current display mode without applying it, and moves the mouse by zero pixels. It changes nothing else, and writes files only to `C:\mxc-ui`.

Open PowerShell in this lab's folder, `workshops/L200-03-ui-policy`. The commands below use paths relative to it.

## Steps

### 1. Check that the host can enforce the UI policy

```powershell
(wxc-exec.exe --probe | ConvertFrom-Json).probes.uiCapabilities
```

```text
canBlockClipboardRead          : True
canBlockClipboardWrite         : True
canBlockInputInjection         : True
canBlockInputMethodChanges     : True
canBlockExternalUiObjects      : True
canBlockGlobalUiNamespace      : True
canBlockDesktopSwitching       : True
canBlockLogoffOrShutdown       : True
canBlockSystemParameterChanges : True
canBlockDisplaySettingsChanges : True
```

Each field says whether this host can enforce one UI restriction ([probe.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/probe.rs#L62-L80)). MXC works them out from the Windows build number: the IME limit needs build 22621 or later, the injection limit build 26100 or later, and the others any build ([job_object.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/job_object.rs#L98-L112), [L133-L187](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/job_object.rs#L133-L187)). Every build that 05 Setup lists for ProcessContainer meets both, so expect ten `True`.

### 2. Build UiProbe and run it on the host

```powershell
dotnet publish uiprobe -c Release -o C:\mxc-ui\bin --nologo
C:\mxc-ui\bin\UiProbe.exe info
```

```text
{"op":"info","pid":43936,"windowStation":"WinSta0","desktop":"Default","appContainer":false,"integrity":"Medium","ok":true}
```

The requests grant read-only access to `C:\mxc-ui\bin` and nothing else. ProcessContainer needs fully qualified paths, so UiProbe goes to a fixed folder rather than this lab's folder, whose path differs on every PC.

[`uiprobe/Program.cs`](uiprobe/Program.cs) is one file. Each operation calls the Win32 functions that any program with a user interface would call. On success it prints `"ok":true`; on failure, the step that failed and the Win32 error code from `GetLastError`, with its name.

| Operation | What it does | Win32 functions |
|---|---|---|
| `info` | Prints the window station, desktop, integrity level and AppContainer state of its own process | `GetProcessWindowStation`, `GetThreadDesktop`, `GetTokenInformation` |
| `window` | Creates a hidden window and destroys it | `CreateWindowEx` |
| `clipboard-write <text>` | Puts text that starts with `mxc-l200-03-` on the clipboard | `OpenClipboard`, `SetClipboardData` |
| `clipboard-read` | Reads the clipboard text, and prints it only when it is the lab's text | `IsClipboardFormatAvailable`, `OpenClipboard`, `GetClipboardData` |
| `atom-find <name>` | Looks up a global atom | `GlobalFindAtom` |
| `window-find <name>` | Finds the window of `hold` and posts a message to it | `FindWindow`, `GetWindowThreadProcessId`, `PostMessage` |
| `hold <name>` | Keeps a global atom and a hidden window with this name until you press Enter, and prints the tag of every tagged mouse input that reaches the session | `GlobalAddAtom`, `RegisterRawInputDevices` |
| `inject <tag>` | Injects a mouse move of zero pixels, tagged with a number from 1 to 65535 | `SendInput` |
| `desktop` | Creates a desktop and closes it, without switching to it | `CreateDesktop` |
| `sysparam` | Sets the mouse hover time to the value it already has | `SystemParametersInfo` |
| `display` | Tests the current display mode without applying it | `ChangeDisplaySettingsEx` with `CDS_TEST` |
| `ime` | Gets the IME input context of a hidden window | `ImmGetContext` |

On the host, every operation succeeds. `info` shows the normal state of a program that you start: your window station and desktop (`WinSta0\Default`), Medium integrity, and no AppContainer.

### 3. Run UiProbe with no `ui` section

[`configs/no-ui.json`](configs/no-ui.json) runs `UiProbe.exe info` with read-only access to its folder, and has no `ui` section:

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
  }
}
```

Every UI setting then has its default, starting with `disable: true`. That setting "completely disables access to the GUI subsystem via `DisallowWin32kSystemCalls` — the process cannot create windows, use GDI, or make any `NtUser*`/`NtGdi*` system calls" ([UIPolicy_Schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L68-L75)).

Before you run it, turn off error dialogs in this PowerShell window. In a PowerShell 7 window, Windows can show a dialog when a program fails to start, and the program then waits until someone closes it. This call sets the error mode of the PowerShell process to the value that Node.js sets at startup ([core.c in Node.js v24.24.0](https://github.com/nodejs/node/blob/v24.24.0/deps/uv/src/win/core.c#L179-L182)):

```powershell
Add-Type -Namespace Lab -Name ErrorMode -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetErrorMode(uint mode);'
[Lab.ErrorMode]::SetErrorMode(0x8003) | Out-Null
```

`0x8003` combines `SEM_FAILCRITICALERRORS` (0x0001), `SEM_NOGPFAULTERRORBOX` (0x0002) and `SEM_NOOPENFILEERRORBOX` (0x8000), and "a child process inherits the error mode of its parent process" ([SetErrorMode](https://learn.microsoft.com/en-us/windows/win32/api/errhandlingapi/nf-errhandlingapi-seterrormode)). On the PC used for this guide, the inherited mode also reached the workload in the container: read in PowerShell 7, in `wxc-exec.exe` and in the workload, it was 0x1 (dialogs on) in all three before the call, and 0x8002 (dialogs off) in all three after it. These are the raw NT values that `NtQueryInformationProcess` returns for `ProcessDefaultHardErrorMode`, whose bit 0 is the inverse of `SEM_FAILCRITICALERRORS`: in the same PowerShell process, `GetErrorMode` returned 0x0 and 0x8003. In Windows PowerShell 5.1, the dialogs were already off. 5.1 sets `SEM_FAILCRITICALERRORS` itself when it starts: `GetErrorMode` returned 0x8001 or 0x1 in 5.1, whatever mode its parent had (four were tried), and without the call, 0x8000 (dialogs off) reached `wxc-exec.exe` and the workload. The call does no harm there. The setting ends when you close the window.

Now run the request:

```powershell
wxc-exec.exe configs\no-ui.json
$LASTEXITCODE
```

```text
The target executable exited with STATUS_DLL_INIT_FAILED (0xC0000142). This often means the sandbox is blocking Win32k system calls (UI subsystem access), which is often required to initialize. Enable UI access in your sandbox policy: set `ui.disable: false` in the JSON config, or `ui.allowWindows: true` if you are using the SDK's SandboxPolicy.
{"error":{"code":"backend_error","message":"The target executable exited with STATUS_DLL_INIT_FAILED (0xC0000142). This often means the sandbox is blocking Win32k system calls (UI subsystem access), which is often required to initialize. Enable UI access in your sandbox policy: set `ui.disable: false` in the JSON config, or `ui.allowWindows: true` if you are using the SDK's SandboxPolicy."}}
-1073741502
```

UiProbe did not start. `-1073741502` is `0xC0000142`, `STATUS_DLL_INIT_FAILED`: a DLL that the program loads at startup failed to initialize, and Windows ended the process. When `wxc-exec.exe` sees this exit code, it prints the hint ([launch_diagnostics.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/launch_diagnostics.rs#L234-L245)), and it exits with the program's exit code, as in L100-01. The run ended in about 0.3 seconds. The hint's second suggestion, `ui.allowWindows`, does not exist in the v1.3.0 SDKs, which call the setting `disable` (step 10).

A console command still runs under the same policy:

```powershell
wxc-exec.exe configs\no-ui.json -- cmd.exe /c echo console only
```

```text
console only
```

Which programs start under the default policy? On the PC used for this guide, every program that failed with `0xC0000142` imports `user32.dll`, the DLL for windows and messages, and the two programs that ran do not. This was read from the import table of each file, the list of DLLs that Windows loads with the program:

| Program | Imports `user32.dll` | Under the default policy | Seen in |
|---|---|---|---|
| `cmd.exe` | No | Runs | This step |
| `curl.exe` | No | Runs | [L100-01](../L100-01-run-with-wxc-exec/README.md) |
| `where.exe`, `git.exe` | Yes | `0xC0000142` | [L200-01](../L200-01-filesystem-policy/README.md) |
| `node.exe` | Yes | `0xC0000142` | [L200-02](../L200-02-network-policy/README.md) |
| `powershell.exe`, `pwsh.exe` | Yes | `0xC0000142` | [Architecture 04](../../docs/en/architecture/04-processcontainer.md#powershell-as-a-workload) |
| `UiProbe.exe` | Yes | `0xC0000142` | This step |

A program does not need a window to import `user32.dll`: Node.js, Git and PowerShell run in a console. The pattern fits the hint and the Win32k block, but which DLL failed to initialize was not traced. To run such a program, set `ui.disable: false`, as in step 4.

#### Without the call to `SetErrorMode`

In a PowerShell 7 window where you did not make the call, the same request can show an error dialog on your desktop. UiProbe waits until someone closes the dialog, and `wxc-exec.exe` waits for UiProbe. On the PC used for this guide, the System log recorded each of these dialogs as an Application Popup event (event ID 26). This command prints the latest one, if there is one:

```powershell
(Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Application Popup' } -MaxEvents 1).Message
```

```text
Application popup: UiProbe.exe - Application Error : The application was unable to start correctly (0xc0000142). Click OK to close the application.
```

Runs of PowerShell in a container that met the dialog did not end until the request's timeout, with an error that does not mention 0xC0000142 ([Architecture 04](../../docs/en/architecture/04-processcontainer.md#powershell-as-a-workload)):

```text
{"error":{"code":"backend_error","message":"script timed out after 30000ms: script timed out after 30000ms"}}
```

So in a window whose dialogs are on, a program that cannot start can look like a program that hangs. The verify script sends its requests from Node.js, which turns the dialogs off, so its runs end at once.

### 4. Allow the GUI subsystem with `ui.disable: false`

[`configs/gui.json`](configs/gui.json) is `no-ui.json` with one addition:

<!-- mxc-config: skip -->
```json
"ui": {
  "disable": false
}
```

With `disable: false`, MXC no longer sets the Win32k block ([base_container_helpers.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/backends/process_container/common/base_container_helpers.rs#L59)). Every other UI setting keeps its default, and each default sets a job-object UI limit ([ui_policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/ui_policy.rs#L66-L133), [UIPolicy_Schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L208-L220)).

```powershell
wxc-exec.exe configs\gui.json
```

```text
{"op":"info","pid":37596,"windowStation":"WinSta0","desktop":"Default","appContainer":true,"integrity":"Low","ok":true}
```

UiProbe starts now. It runs on your desktop (`WinSta0\Default`), in an AppContainer at Low integrity. The PID differs on every run.

Now try each operation in the container. A command after `--` replaces `UiProbe.exe info`. The two commands without `wxc-exec.exe` run on the host: the first puts the lab's text on the clipboard, and the second reads it back after the container has tried.

```powershell
wxc-exec.exe configs\gui.json -- C:\mxc-ui\bin\UiProbe.exe window
C:\mxc-ui\bin\UiProbe.exe clipboard-write mxc-l200-03-host
wxc-exec.exe configs\gui.json -- C:\mxc-ui\bin\UiProbe.exe clipboard-read
wxc-exec.exe configs\gui.json -- C:\mxc-ui\bin\UiProbe.exe clipboard-write mxc-l200-03-box
C:\mxc-ui\bin\UiProbe.exe clipboard-read
wxc-exec.exe configs\gui.json -- C:\mxc-ui\bin\UiProbe.exe desktop
wxc-exec.exe configs\gui.json -- C:\mxc-ui\bin\UiProbe.exe sysparam
wxc-exec.exe configs\gui.json -- C:\mxc-ui\bin\UiProbe.exe display
wxc-exec.exe configs\gui.json -- C:\mxc-ui\bin\UiProbe.exe ime
```

```text
{"op":"window","ok":true}
{"op":"clipboard-write","written":"mxc-l200-03-host","ok":true}
{"op":"clipboard-read","textAvailable":true,"step":"OpenClipboard","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
{"op":"clipboard-write","step":"OpenClipboard","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
{"op":"clipboard-read","textAvailable":true,"text":"mxc-l200-03-host","ok":true}
{"op":"desktop","step":"CreateDesktop","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
{"op":"sysparam","mouseHoverTimeMs":400,"step":"SystemParametersInfo(SPI_SETMOUSEHOVERTIME)","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
{"op":"display","result":-1,"step":"ChangeDisplaySettingsEx(CDS_TEST)","detail":"DISP_CHANGE_FAILED","ok":false}
{"op":"ime","inputContext":false,"step":"ImmGetContext","detail":"the window has no IME input context","ok":false}
```

| Operation | Setting | Job-object UI limit | In the container |
|---|---|---|---|
| `window` | `disable: false` | None | Allowed |
| `clipboard-read`, `clipboard-write` | `clipboard: "none"` | `READCLIPBOARD`, `WRITECLIPBOARD` | `OpenClipboard` fails with error 5, `ERROR_ACCESS_DENIED`; the host still reads its own text |
| `desktop` | `desktopSystemControl: false` | `DESKTOP`, `EXITWINDOWS` | `CreateDesktop` fails with error 5 |
| `sysparam` | `systemSettings: "none"` | `SYSTEMPARAMETERS`, `DISPLAYSETTINGS` | `SystemParametersInfo` fails with error 5 |
| `display` | `systemSettings: "none"` | The same | `ChangeDisplaySettingsEx` returns `DISP_CHANGE_FAILED` |
| `ime` | `ime: false` | `IME` | The window has no IME input context |

Run the same operations without `wxc-exec.exe` to compare: on the host, each one succeeds. The limits come from the field reference of [UIPolicy_Schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L85-L204), which also says that the desktop limit makes `CreateDesktop` return `ERROR_ACCESS_DENIED` ([L148](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L148)).

One detail of the clipboard: `OpenClipboard` failed, but `IsClipboardFormatAvailable` said that the clipboard holds text (`"textAvailable":true`). A contained program can tell that there is text on the clipboard, though it cannot read it. The MXC documents do not mention this.

### 5. Isolate atoms and windows

`isolation` is in `processContainer.ui`, the part of the request that only ProcessContainer reads ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L696-L699)). Its four values combine two job-object UI limits ([UIPolicy_Schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L106-L130)):

| `isolation` | Handle limit (`UILIMIT_HANDLES`) | Atom limit (`UILIMIT_GLOBALATOMS`) | Request |
|---|---|---|---|
| `container` (the default) | Yes | Yes | [`gui.json`](configs/gui.json) |
| `handles` | Yes | No | [`isolation-handles.json`](configs/isolation-handles.json) |
| `atoms` | No | Yes | [`isolation-atoms.json`](configs/isolation-atoms.json) |
| `desktop` | No | No | [`isolation-desktop.json`](configs/isolation-desktop.json) |

This is `isolation-handles.json`; the other two differ only in the value:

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
  },
  "processContainer": {
    "ui": {
      "isolation": "handles"
    }
  }
}
```

Open a second PowerShell window and start `hold`. It keeps a global atom and a hidden window, both named `mxc-l200-03-demo`, until you press Enter:

```powershell
C:\mxc-ui\bin\UiProbe.exe hold mxc-l200-03-demo
```

```text
{"op":"hold","ready":true,"pid":13396,"atom":49361}
```

Leave it running until step 8. In the first window, look for the atom and the window from the host, then from each request:

```powershell
C:\mxc-ui\bin\UiProbe.exe atom-find mxc-l200-03-demo
C:\mxc-ui\bin\UiProbe.exe window-find mxc-l200-03-demo
foreach ($request in 'gui', 'isolation-handles', 'isolation-atoms', 'isolation-desktop') {
  wxc-exec.exe configs\$request.json -- C:\mxc-ui\bin\UiProbe.exe atom-find mxc-l200-03-demo
  wxc-exec.exe configs\$request.json -- C:\mxc-ui\bin\UiProbe.exe window-find mxc-l200-03-demo
}
```

```text
{"op":"atom-find","atom":49361,"ok":true}
{"op":"window-find","ownerPid":13396,"ok":true}
{"op":"atom-find","step":"GlobalFindAtom","error":2,"errorName":"ERROR_FILE_NOT_FOUND","ok":false}
{"op":"window-find","ownerPid":0,"step":"PostMessage","error":1400,"errorName":"ERROR_INVALID_WINDOW_HANDLE","ok":false}
{"op":"atom-find","atom":49361,"ok":true}
{"op":"window-find","ownerPid":0,"step":"PostMessage","error":1400,"errorName":"ERROR_INVALID_WINDOW_HANDLE","ok":false}
{"op":"atom-find","step":"GlobalFindAtom","error":2,"errorName":"ERROR_FILE_NOT_FOUND","ok":false}
{"op":"window-find","ownerPid":13396,"step":"PostMessage","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
{"op":"atom-find","atom":49361,"ok":true}
{"op":"window-find","ownerPid":13396,"step":"PostMessage","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
```

| `isolation` | The host's atom | The host's window |
|---|---|---|
| `container` | Not found (error 2) | Found, but the owner PID reads 0 and `PostMessage` fails with error 1400 |
| `handles` | Found | Found, but the owner PID reads 0 and `PostMessage` fails with error 1400 |
| `atoms` | Not found (error 2) | Found with its owner PID; `PostMessage` fails with error 5 |
| `desktop` | Found | Found with its owner PID; `PostMessage` fails with error 5 |

- **The atom limit** gives the job a private atom table ([UIPolicy_Schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L129-L130)), so `GlobalFindAtom` finds nothing: `ERROR_FILE_NOT_FOUND`.
- **The handle limit** let `FindWindow` return a handle, but the handle was of no use: the owner PID read 0, and `PostMessage` failed with `ERROR_INVALID_WINDOW_HANDLE`. UIPolicy_Schema.md says that this limit "restricts the process from seeing or interacting with USER handles" ([L113](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L113)). What happened matches the wording on Learn, which says that the limit "prevents processes associated with the job from using USER handles owned by processes not associated with the same job" ([JOBOBJECT_BASIC_UI_RESTRICTIONS](https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-jobobject_basic_ui_restrictions)): the program could find the window, but not use it.
- **Without the handle limit**, the window and its owner were visible, and `PostMessage` still failed, with `ERROR_ACCESS_DENIED`. The policy sets no limit here, so something else denies it. The PostMessage page says that "the thread of a process can post messages only to message queues of threads in processes of lesser or equal integrity level", and that "when a message is blocked by UIPI the last error, retrieved with GetLastError, is set to 5 (access denied)" ([PostMessage](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-postmessagew)). The container runs at Low integrity and `hold` at Medium. That fits User Interface Privilege Isolation (UIPI), but it was not established that UIPI is the reason.

`hold` counts the messages that reach its window. Step 8 shows the count.

### 6. Allow the IME

`processContainer.ui.ime` defaults to `false`, which keeps IME modules out of the process. It protects the contained process from untrusted IME modules rather than the system from the process, and once set, the limit cannot be removed ([UIPolicy_Schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L176-L190)). [`configs/ime.json`](configs/ime.json) sets it to `true`:

```powershell
wxc-exec.exe configs\ime.json -- C:\mxc-ui\bin\UiProbe.exe ime
```

```text
{"op":"ime","inputContext":true,"ok":true}
```

The window now has an IME input context, as it does on the host. MXC evaluates this setting even when `disable` is `true` ([ui_policy.rs](https://github.com/microsoft/mxc/blob/v1.3.0/src/mxc-sdk/src/core/mxc_common/ui_policy.rs#L129-L133)).

### 7. Inject input

`ui.injection` defaults to `false`, which sets `JOB_OBJECT_UILIMIT_INJECTION`, the limit that "blocks synthetic input injection via `SendInput` and related APIs" ([UIPolicy_Schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L194-L204)). How does a blocked injection show?

`inject` calls `SendInput` with a mouse move of zero pixels, and marks it with a tag. The window of `hold`, still running in the second window, registers for the raw mouse input of the whole session; with `RIDEV_INPUTSINK`, it receives the input "even when the caller is not in the foreground" ([RAWINPUTDEVICE](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-rawinputdevice)). It prints the tag of each tagged input that reaches the session. Your own mouse input carries no tag, so `hold` prints nothing for it. In the first window:

```powershell
C:\mxc-ui\bin\UiProbe.exe inject 1
wxc-exec.exe configs\gui.json -- C:\mxc-ui\bin\UiProbe.exe inject 2
C:\mxc-ui\bin\UiProbe.exe inject 3
```

```text
{"op":"inject","tag":1,"sent":1,"ok":true}
{"op":"inject","tag":2,"sent":1,"ok":true}
{"op":"inject","tag":3,"sent":1,"ok":true}
```

The second window shows:

```text
{"op":"hold","input":1}
{"op":"hold","input":3}
```

All three calls returned 1, "the number of events that it successfully inserted into the keyboard or mouse input stream" ([SendInput](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendinput)). But `hold` printed tags 1 and 3, and never tag 2, the one from the container, though the host injected tag 3 after it.

A contained program cannot tell from `SendInput` that its input was dropped. The MXC documents do not say how a blocked injection shows. The SendInput page says this of UIPI: "This function fails when it is blocked by UIPI. Note that neither GetLastError nor the return value will indicate the failure was caused by UIPI blocking." It also says that "applications are permitted to inject input only into applications that are at an equal or lesser integrity level". The input went to whichever window was in the foreground, whose integrity level was not recorded, so it was not established whether the job limit or UIPI dropped it.

### 8. Allow everything

[`configs/relaxed.json`](configs/relaxed.json) sets every UI setting to its most open value:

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
    "disable": false,
    "clipboard": "all",
    "injection": true
  },
  "processContainer": {
    "ui": {
      "isolation": "desktop",
      "desktopSystemControl": true,
      "systemSettings": "all",
      "ime": true
    }
  }
}
```

```powershell
wxc-exec.exe configs\relaxed.json
wxc-exec.exe configs\relaxed.json -- C:\mxc-ui\bin\UiProbe.exe clipboard-read
wxc-exec.exe configs\relaxed.json -- C:\mxc-ui\bin\UiProbe.exe clipboard-write mxc-l200-03-box
wxc-exec.exe configs\relaxed.json -- C:\mxc-ui\bin\UiProbe.exe desktop
wxc-exec.exe configs\relaxed.json -- C:\mxc-ui\bin\UiProbe.exe sysparam
wxc-exec.exe configs\relaxed.json -- C:\mxc-ui\bin\UiProbe.exe display
wxc-exec.exe configs\relaxed.json -- C:\mxc-ui\bin\UiProbe.exe inject 4
C:\mxc-ui\bin\UiProbe.exe inject 5
```

```text
{"op":"info","pid":38280,"windowStation":"WinSta0","desktop":"Default","appContainer":true,"integrity":"Low","ok":true}
{"op":"clipboard-read","textAvailable":true,"step":"OpenClipboard","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
{"op":"clipboard-write","step":"OpenClipboard","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
{"op":"desktop","step":"CreateDesktop","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
{"op":"sysparam","mouseHoverTimeMs":400,"step":"SystemParametersInfo(SPI_SETMOUSEHOVERTIME)","error":5,"errorName":"ERROR_ACCESS_DENIED","ok":false}
{"op":"display","result":-1,"step":"ChangeDisplaySettingsEx(CDS_TEST)","detail":"DISP_CHANGE_FAILED","ok":false}
{"op":"inject","tag":4,"sent":1,"ok":true}
{"op":"inject","tag":5,"sent":1,"ok":true}
```

The second window shows `{"op":"hold","input":5}`, and not tag 4.

Everything that step 4 denied is still denied, with the same errors, and the injected input still does not arrive. UiProbe still runs in an AppContainer at Low integrity. UIPolicy_Schema.md says what an allowing value means: MXC "does not set the corresponding UI limit. It does not explicitly enable clipboard access — other parts of the process-container security environment may still deny it" ([L102](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L102); the same for desktop control in [L145](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L145) and system settings in [L172](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L172)). The field table in [schema.md](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L677-L681) does not say so. Which part of the environment denies each operation was not established.

Now press Enter in the second window. `hold` ends, and prints the number of messages that reached its window:

```text
{"op":"hold","received":1,"ok":true}
```

The one message is the `window-find` that you ran on the host in step 5. None of the runs in the container got a message through.

### 9. See requests that MXC refuses

In the request contract, the `ui` section has three fields, and the ProcessContainer-only fields go in `processContainer.ui` ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L677-L699)). UIPolicy_Schema.md, whose status reads "Draft — for review", shows all seven fields in one flat `ui` block ([L42-L60](https://github.com/microsoft/mxc/blob/v1.3.0/docs/backends/process-container/UIPolicy_Schema.md?plain=1#L42-L60)). [`configs/flat-ui.invalid.json`](configs/flat-ui.invalid.json) follows that layout:

<!-- mxc-config: invalid -->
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
    "disable": false,
    "clipboard": "all",
    "isolation": "desktop"
  }
}
```

```powershell
wxc-exec.exe configs\flat-ui.invalid.json
$LASTEXITCODE
```

```text
Configuration parse error: Invalid one-shot request: Invalid configuration at `ui.isolation`: unknown field `isolation`, expected one of `disable`, `clipboard`, `injection` at line 14 column 15
{"error":{"code":"malformed_request","message":"Configuration parse error: Invalid one-shot request: Invalid configuration at `ui.isolation`: unknown field `isolation`, expected one of `disable`, `clipboard`, `injection` at line 14 column 15"}}
1
```

The schema allows no other fields in `ui` ([stable schema](https://github.com/microsoft/mxc/blob/v1.3.0/schemas/stable/mxc-config.schema.1.0.0.json#L1227-L1245)), so MXC refuses the request before it starts anything.

The other backends on Windows do not enforce the UI policy. [`configs/wslc-ui.json`](configs/wslc-ui.json) asks WSLc for one:

```powershell
wxc-exec.exe configs\wslc-ui.json
$LASTEXITCODE
```

The last two lines:

```text
{"error":{"code":"policy_validation","message":"WSLc: the ui section is not supported. The backend has no mechanism to enforce UI restrictions on a container, so no ui posture is truthful here. Omitting the ui section is accepted but applies no restriction — it is not the lockdown the schema's default implies. Use a backend that enforces UI policy if you need one"}}
1
```

IsolationSession and WSLc refuse any `ui` section, and accept a request without one, but apply no UI restriction then ([schema](https://github.com/microsoft/mxc/blob/v1.3.0/docs/schema.md?plain=1#L683-L695)). On those backends, leaving out `ui` does not mean the lockdown that it means on ProcessContainer.

### 10. Find the settings in the SDKs

The SDKs carry the same settings. Only `injection` has another name.

| JSON request | TypeScript (`@microsoft/mxc-sdk/v1`) | C# (`Microsoft.Mxc.Sdk.V1`) | Rust (`mxc_sdk::v1`) |
|---|---|---|---|
| `ui` | `ContainerRequest.ui`: [`UiPolicy`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L205-L215) | `ContainerRequest.Ui`: [`UiPolicy`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L1566-L1579) | `ContainerRequest.ui`: [`UiPolicy`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L897-L911) |
| `ui.disable` | `disable` (required) | `Disable` (default `true`) | `disable` |
| `ui.clipboard` | `clipboard` | `Clipboard` | `clipboard` |
| `ui.injection` | `allowInputInjection` | `AllowInputInjection` | `allow_input_injection` |
| `processContainer.ui` | `config.ui` of `Containment.ProcessContainer`: [`BaseProcessUiConfig`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/node/v1/types.md?plain=1#L43-L54) | `Ui` of `Containment.ProcessContainer`: [`ProcessContainerUiPolicy`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/dotnet/v1/types.md?plain=1#L1095-L1111) | `ui` of `ProcessContainerConfig`: [`ProcessContainerUi`](https://github.com/microsoft/mxc/blob/v1.3.0/docs/api-reference/rust/v1/types.md?plain=1#L1039-L1054) |
| `processContainer.ui.isolation` | `isolation` | `Isolation` | `isolation` |
| `processContainer.ui.desktopSystemControl` | `desktopSystemControl` | `DesktopSystemControl` | `desktop_system_control` |
| `processContainer.ui.systemSettings` | `systemSettings` | `SystemSettings` | `system_settings` |
| `processContainer.ui.ime` | `ime` | `Ime` | `ime` |

In TypeScript, all four fields of `BaseProcessUiConfig` are required. This table comes from the API references; the lab does not run the SDKs.

## Expected output

| Step | What you run | Expected output | Exit code |
|---|---|---|---|
| 1 | `--probe`, `uiCapabilities` | Ten fields, all `True` | — |
| 2 | `UiProbe.exe info` on the host | `"appContainer":false,"integrity":"Medium"` | 0 |
| 3 | `configs\no-ui.json` | The `STATUS_DLL_INIT_FAILED (0xC0000142)` hint and `{"error":{"code":"backend_error",…}}` | -1073741502 |
| 3 | `configs\no-ui.json -- cmd.exe /c echo console only` | `console only` | 0 |
| 4 | `configs\gui.json` | `"appContainer":true,"integrity":"Low"` | 0 |
| 4 | `window` in the container | `{"op":"window","ok":true}` | 0 |
| 4 | `clipboard-read`, `clipboard-write`, `desktop`, `sysparam` in the container | `"error":5,"errorName":"ERROR_ACCESS_DENIED"` | 1 |
| 4 | `display` in the container | `"detail":"DISP_CHANGE_FAILED"` | 1 |
| 4 | `ime` in the container | `"detail":"the window has no IME input context"` | 1 |
| 5 | `atom-find` with `container` and `atoms` | `"error":2,"errorName":"ERROR_FILE_NOT_FOUND"` | 1 |
| 5 | `atom-find` with `handles` and `desktop` | The host's atom | 0 |
| 5 | `window-find` with `container` and `handles` | `"ownerPid":0` and `"error":1400` | 1 |
| 5 | `window-find` with `atoms` and `desktop` | The PID of `hold` and `"error":5` | 1 |
| 6 | `ime` with `ime.json` | `"inputContext":true` | 0 |
| 7 | `inject 1`, `inject 2` in the container, `inject 3` | `"sent":1` three times; the second window shows tags 1 and 3 only | 0 |
| 8 | The operations with `relaxed.json` | The same denials as in step 4; the second window shows tag 5, not tag 4 | 1, or 0 for `info` and `inject` |
| 8 | Enter in the second window | `{"op":"hold","received":1,"ok":true}` | 0 |
| 9 | `configs\flat-ui.invalid.json` | `{"error":{"code":"malformed_request",…}}` | 1 |
| 9 | `configs\wslc-ui.json` | `{"error":{"code":"policy_validation",…}}` | 1 |

## Checkpoints

- Denied with no `ui` section: a program that imports `user32.dll` does not start (`0xC0000142`), and a console command such as `cmd.exe` runs.
- Allowed with `ui.disable: false`: UiProbe starts, in an AppContainer at Low integrity, and creates a window of its own.
- Denied by default, for the right reason: the clipboard, desktop and system-parameter operations fail with `ERROR_ACCESS_DENIED`, the display test with `DISP_CHANGE_FAILED`, and the window has no IME input context. On the host, the same operations succeed.
- Isolation: the atom limit hides the host's atom (error 2), and the handle limit leaves the host's window unusable (owner PID 0, error 1400). Without the handle limit, the window is visible, and messages to it are still blocked (error 5).
- Injection: `SendInput` in the container returns 1, but its input never reaches the session, while the host's input does.
- Relaxed: allowing everything in the policy does not grant those operations.
- Refused: the flat `ui` layout (`malformed_request`), and a `ui` section on WSLc (`policy_validation`).

### Check them automatically

[`verify.mjs`](verify.mjs) builds UiProbe, repeats steps 1 to 9 with a host baseline for each operation, and checks each result, including the reason for each denial:

```powershell
node verify.mjs
```

| Option | What it does |
|---|---|
| `--no-build` | Uses the UiProbe in `C:\mxc-ui\bin` instead of building it |
| `--keep` | Keeps `C:\mxc-ui` at the end, when the script created it |

The script sends its requests from Node.js, so a program that cannot start never shows a dialog. It runs its own `hold` in the background, with a name and tags derived from its process ID, so you need no second window. The injection check has a control: the host's input must reach the session first, and after the container's injection, the host's next tag must arrive while the container's tag does not. The relaxed results are notes (`NOTE`), not checks, because the policy does not promise them. The script replaces the text on your clipboard. If `wxc-exec.exe` is not on `PATH`, set `MXC_EXECUTOR` to its full path first. The output on the PC used for this guide:

```text
This script replaces the text on your clipboard.

L200-03 verification: Windows_NT 10.0.26300, x64, Node.js 24.24.0, wxc-exec 1.3.0+6ed7dd96
PASS  --probe: this host can enforce every UI restriction — all 10 uiCapabilities are true
PASS  On the host: UiProbe runs outside an AppContainer — WinSta0\Default, Medium integrity, appContainer false
PASS  Denied: with no ui section, UiProbe cannot start (0xC0000142) — exit 3221225794 (0xC0000142), {"error":{"code":"backend_error",…}} on stderr
PASS  Allowed: with no ui section, a console command runs — exit 0: console only
PASS  Allowed: with ui.disable false, UiProbe starts, in an AppContainer at Low integrity — WinSta0\Default, Low integrity, appContainer true
PASS  Allowed: create a window of its own — ok
PASS  Denied by default: read the clipboard — OpenClipboard: error 5 ERROR_ACCESS_DENIED; on the host: ok
PASS  Denied by default: write the clipboard — OpenClipboard: error 5 ERROR_ACCESS_DENIED; the clipboard still holds the host's text
PASS  Denied by default: create a desktop — CreateDesktop: error 5 ERROR_ACCESS_DENIED; on the host: ok
PASS  Denied by default: change a system parameter — SystemParametersInfo(SPI_SETMOUSEHOVERTIME): error 5 ERROR_ACCESS_DENIED; on the host: ok
PASS  Denied by default: test a display mode — ChangeDisplaySettingsEx(CDS_TEST): DISP_CHANGE_FAILED; on the host: ok
PASS  Denied by default: use the IME — ImmGetContext: the window has no IME input context; on the host: ok
PASS  Allowed: the IME with processContainer.ui.ime true — input context present
PASS  isolation "container": the global atom table is private — GlobalFindAtom: error 2 ERROR_FILE_NOT_FOUND; on the host: found
PASS  isolation "container": the host's window is hidden — owner PID 0; PostMessage: error 1400 ERROR_INVALID_WINDOW_HANDLE
PASS  isolation "handles": the global atom table is shared — found the host's atom 49379
PASS  isolation "handles": the host's window is hidden — owner PID 0; PostMessage: error 1400 ERROR_INVALID_WINDOW_HANDLE
PASS  isolation "atoms": the global atom table is private — GlobalFindAtom: error 2 ERROR_FILE_NOT_FOUND; on the host: found
PASS  isolation "atoms": the host's window is visible, but its messages are blocked — owner PID 42300; PostMessage: error 5 ERROR_ACCESS_DENIED
PASS  isolation "desktop": the global atom table is shared — found the host's atom 49379
PASS  isolation "desktop": the host's window is visible, but its messages are blocked — owner PID 42300; PostMessage: error 5 ERROR_ACCESS_DENIED
PASS  Control: input that the host injects reaches the session — SendInput returned 1; the hold window got tag 11481
PASS  Denied by default: inject input (SendInput returns 1, nothing arrives) — SendInput returned 1; the host's next tag 11483 arrived, the container's tag 11482 did not
PASS  Relaxed: with every UI setting allowed, UiProbe still runs in an AppContainer at Low integrity — appContainer true, Low integrity
NOTE  Relaxed: read the clipboard — still denied: OpenClipboard: error 5 ERROR_ACCESS_DENIED
NOTE  Relaxed: write the clipboard — still denied: OpenClipboard: error 5 ERROR_ACCESS_DENIED
NOTE  Relaxed: inject input — still dropped: SendInput returned 1, but tag 11484 did not arrive
NOTE  Relaxed: create a desktop — still denied: CreateDesktop: error 5 ERROR_ACCESS_DENIED
NOTE  Relaxed: change a system parameter — still denied: SystemParametersInfo(SPI_SETMOUSEHOVERTIME): error 5 ERROR_ACCESS_DENIED
NOTE  Relaxed: test a display mode — still denied: ChangeDisplaySettingsEx(CDS_TEST): DISP_CHANGE_FAILED
PASS  No message from the container reached the host window — received 1, from the host
PASS  Refused: the flat ui layout of UIPolicy_Schema.md (malformed_request) — exit 1, unknown field `isolation`, expected one of `disable`, `clipboard`, `injection`
PASS  Refused: a ui section on WSLc (policy_validation) — exit 1, "WSLc: the ui section is not supported…"

27 passed, 0 failed, 0 skipped, 6 noted
```

Node.js reports the exit code `0xC0000142` as the unsigned number 3221225794, and PowerShell as the signed number -1073741502. When an operation fails on the host itself, for example because another program holds the clipboard, the script skips the checks of that operation instead of failing them. When WSLc refuses the request with another error code, the script skips the last check instead of failing it.

## Clean up

If `hold` is still running in the second window, press Enter there. Then:

```powershell
Remove-Item -Recurse -Force C:\mxc-ui
```

Your clipboard holds the lab's text, `mxc-l200-03-host` or the verify script's own; copy something else to replace it. The error mode that you set in step 3 lasts until you close that PowerShell window. If you ran step 3 without `SetErrorMode` and an error dialog is still open, close it.

## What you learned

- With no `ui` section, the Win32k block is on, and programs that import `user32.dll`, including console programs such as Node.js, Git and PowerShell, fail with `0xC0000142` before they start. Programs that do not, such as `cmd.exe` and `curl.exe`, run.
- Where error dialogs are on, such a failure shows as a dialog and then a timeout. A child process inherits the error mode, and so does the workload in the container.
- `ui.disable: false` lifts only the Win32k block. The clipboard, injection, desktops, system settings and the IME stay denied until you allow each, and the program runs in an AppContainer at Low integrity.
- `isolation` combines two limits: a private atom table, and handles to other programs' windows that cannot be used. Even without them, a program at Low integrity could not post messages to a window of yours.
- A blocked injection is silent: `SendInput` reports success.
- Allowing an operation in the UI policy only stops MXC from setting its limit; Windows can still deny it.
- The ProcessContainer-only fields go in `processContainer.ui`, not in `ui`, and WSLc and IsolationSession refuse a `ui` section.

## Next lab

- [L200-04](../L200-04-ways-to-run/README.md): ways to run a workload: run, spawn, PTY, combined output, inherited stdio and timeouts.
- [L200-05](../L200-05-pre-run-checks/README.md): checks before you run, including the probe of step 1.
- [L300-01](../L300-01-learning-mode/README.md): Learning Mode, to find the least privilege that a workload needs.

## Verification record

| Item | Value |
|---|---|
| Date | 2026-12-23 |
| OS | Windows 11 Enterprise 26H2, build 26300.10191, x64, display language English |
| MXC | v1.3.0: `wxc-exec.exe` 1.3.0+6ed7dd96 from the release zip |
| UiProbe | Built with the .NET SDK 9.0.321 for .NET 8, and run on .NET 8.0.34 |
| Shells | PowerShell 7.6.11 for every step; steps 1 and 3 also in Windows PowerShell 5.1, with the same output |
| Verify script | Node.js 24.24.0: 27 passed and 6 noted, while someone was using the mouse and keyboard of the PC. Node.js 22.24.0: the same |
| Changed policies | Through the verify script, seven changes, each caught: `gui.json` with `disable: true` (11 checks failed), `ime.json` with `ime: false` (1), the values of `isolation-handles.json` and `isolation-atoms.json` swapped (4), `isolation-desktop.json` with `container` (2), `no-ui.json` with `disable: false` (1), `flat-ui.invalid.json` without `isolation` (1), and the script with the container's injection run on the host (1) |
| Error mode | Read with `NtQueryInformationProcess` (`ProcessDefaultHardErrorMode`, the raw NT value, whose bit 0 is the inverse of `SEM_FAILCRITICALERRORS`) in PowerShell 7.6.11, in `wxc-exec.exe` and in a workload in the container (`cmd.exe`): 0x1 in all three without `SetErrorMode`, 0x8002 in all three with it; `GetErrorMode` in the same PowerShell returned 0x0 and 0x8003. In Windows PowerShell 5.1 without the call: 0x8000 in all three, and `GetErrorMode` 0x8001; 5.1 started with `GetErrorMode` 0x8001 or 0x1 when its parent had 0x0, 0x2, 0x8000 or 0x8003. With the call, step 3 logged no Application Popup event |
| Imports | The import tables of `cmd.exe`, `curl.exe`, `where.exe`, `powershell.exe`, `pwsh.exe` 7.6.11, `git.exe` 2.56.1, `node.exe` 24.24.0 and `UiProbe.exe`, read from the files |
| Where | On the PC used for this guide. Not in CI |
| Not verified | Clicking OK in the error dialog; step 3 without `SetErrorMode` in Windows PowerShell 5.1; the error mode of a PowerShell window opened from Windows Terminal or the Start menu; the error mode of C# and Rust programs that send requests through the SDKs; which DLL fails to initialize under the Win32k block; which part of the environment denies the operations that `relaxed.json` allows, and whether the job limit or UIPI drops the injected input (the integrity level of the foreground window was not recorded); Windows on ARM64, other Windows 11 builds and other display languages; a session over SSH or Remote Desktop; the WSLc refusal on a PC without WSL; the SDKs |
