// UiProbe tries one user-interface operation and prints the result as one line of JSON.
// Lab L200-03 runs it inside ProcessContainer with wxc-exec, and directly on the host to compare.
//
// It leaves the PC as it was: it puts only the lab's own text on the clipboard, sets a system
// parameter to the value it already has, tests the current display mode without applying it,
// creates a desktop and closes it without switching to it, and injects a mouse move of zero
// pixels, tagged so that hold can tell it from your own input. The output is ASCII, so it reads
// the same in every console code page.

using System.Runtime.InteropServices;
using System.Text.Json.Nodes;

namespace UiProbe;

internal static class Program
{
    // The clipboard text that this program writes, and the only clipboard text it prints.
    private const string Marker = "mxc-l200-03-";

    private const string Usage = """
        Usage: UiProbe <operation> [argument]
          info                    the window station, desktop, integrity level and AppContainer state of this process
          window                  create a hidden window and destroy it
          clipboard-write <text>  put text that starts with mxc-l200-03- on the clipboard
          clipboard-read          read the clipboard text (printed only when it is the lab's text)
          atom-find <name>        look up a global atom
          window-find <name>      find the window that hold created and post a message to it
          hold <name>             keep a global atom and a hidden window with this name until you press Enter,
                                  and print the tag of every tagged mouse input that reaches this session
          inject <tag>            inject a mouse move of zero pixels, tagged with a number from 1 to 65535
          desktop                 create a desktop and close it, without switching to it
          sysparam                set the mouse hover time to the value it already has
          display                 test the current display mode without applying it
          ime                     get the IME input context of a hidden window
        """;

    private static int Main(string[] args)
    {
        var result = new JsonObject { ["op"] = args.Length > 0 ? args[0] : null };
        bool ok;
        try
        {
            ok = (args.Length, args.ElementAtOrDefault(0)) switch
            {
                (1, "info") => Info(result),
                (1, "window") => Window(result),
                (2, "clipboard-write") => ClipboardWrite(result, args[1]),
                (1, "clipboard-read") => ClipboardRead(result),
                (2, "atom-find") => AtomFind(result, args[1]),
                (2, "window-find") => WindowFind(result, args[1]),
                (2, "hold") => Hold(result, args[1]),
                (2, "inject") => Inject(result, args[1]),
                (1, "desktop") => Desktop(result),
                (1, "sysparam") => SystemParameter(result),
                (1, "display") => DisplayMode(result),
                (1, "ime") => Ime(result),
                _ => throw new ArgumentException(Usage),
            };
        }
        catch (ArgumentException e)
        {
            Console.Error.WriteLine(e.Message);
            return 2;
        }
        result["ok"] = ok;
        Console.WriteLine(result.ToJsonString());
        return ok ? 0 : 1;
    }

    private static bool Info(JsonObject result)
    {
        result["pid"] = Environment.ProcessId;
        result["windowStation"] = ObjectName(GetProcessWindowStation());
        result["desktop"] = ObjectName(GetThreadDesktop(GetCurrentThreadId()));
        if (!OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, out IntPtr token)) return Fail(result, "OpenProcessToken", LastError());
        try
        {
            result["appContainer"] = GetTokenInformation(token, TokenIsAppContainer, out uint isAppContainer, sizeof(uint), out _) && isAppContainer != 0;
            result["integrity"] = IntegrityLevel(token);
        }
        finally
        {
            CloseHandle(token);
        }
        return true;
    }

    private static string? IntegrityLevel(IntPtr token)
    {
        GetTokenInformation(token, TokenIntegrityLevel, IntPtr.Zero, 0, out uint needed);
        if (needed == 0) return null;
        IntPtr buffer = Marshal.AllocHGlobal((int)needed);
        try
        {
            if (!GetTokenInformation(token, TokenIntegrityLevel, buffer, needed, out _)) return null;
            // TOKEN_MANDATORY_LABEL starts with the SID pointer; the last subauthority is the level.
            IntPtr sid = Marshal.ReadIntPtr(buffer);
            int count = Marshal.ReadByte(GetSidSubAuthorityCount(sid));
            uint level = (uint)Marshal.ReadInt32(GetSidSubAuthority(sid, (uint)(count - 1)));
            return level switch
            {
                < 0x1000 => "Untrusted",
                < 0x2000 => "Low",
                < 0x3000 => "Medium",
                < 0x4000 => "High",
                _ => "System",
            };
        }
        finally
        {
            Marshal.FreeHGlobal(buffer);
        }
    }

    private static bool Window(JsonObject result)
    {
        IntPtr window = CreateWindowExW(0, "Static", "mxc-l200-03", WS_POPUP, 0, 0, 10, 10, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
        if (window == IntPtr.Zero) return Fail(result, "CreateWindowEx", LastError());
        DestroyWindow(window);
        return true;
    }

    private static bool ClipboardWrite(JsonObject result, string text)
    {
        if (!text.StartsWith(Marker, StringComparison.Ordinal)) throw new ArgumentException($"The text must start with {Marker}");
        IntPtr owner = MessageWindow();
        if (owner == IntPtr.Zero) return Fail(result, "CreateWindowEx", LastError());
        try
        {
            if (!OpenClipboardWithRetry(owner, out int openError)) return Fail(result, "OpenClipboard", openError);
            try
            {
                if (!EmptyClipboard()) return Fail(result, "EmptyClipboard", LastError());
                IntPtr memory = GlobalAlloc(GMEM_MOVEABLE, (nuint)((text.Length + 1) * sizeof(char)));
                if (memory == IntPtr.Zero) return Fail(result, "GlobalAlloc", LastError());
                IntPtr pointer = GlobalLock(memory);
                Marshal.Copy(text.ToCharArray(), 0, pointer, text.Length);
                Marshal.WriteInt16(pointer, text.Length * sizeof(char), 0);
                GlobalUnlock(memory);
                if (SetClipboardData(CF_UNICODETEXT, memory) == IntPtr.Zero)
                {
                    int error = LastError();
                    GlobalFree(memory);
                    return Fail(result, "SetClipboardData", error);
                }
            }
            finally
            {
                CloseClipboard();
            }
        }
        finally
        {
            DestroyWindow(owner);
        }
        result["written"] = text;
        return true;
    }

    private static bool ClipboardRead(JsonObject result)
    {
        IntPtr owner = MessageWindow();
        if (owner == IntPtr.Zero) return Fail(result, "CreateWindowEx", LastError());
        try
        {
            result["textAvailable"] = IsClipboardFormatAvailable(CF_UNICODETEXT);
            if (!OpenClipboardWithRetry(owner, out int openError)) return Fail(result, "OpenClipboard", openError);
            try
            {
                IntPtr data = GetClipboardData(CF_UNICODETEXT);
                if (data == IntPtr.Zero) return Fail(result, "GetClipboardData", LastError());
                string text = Marshal.PtrToStringUni(GlobalLock(data)) ?? "";
                GlobalUnlock(data);
                result["text"] = text.StartsWith(Marker, StringComparison.Ordinal) ? text : "(other text, not printed)";
                return true;
            }
            finally
            {
                CloseClipboard();
            }
        }
        finally
        {
            DestroyWindow(owner);
        }
    }

    private static bool AtomFind(JsonObject result, string name)
    {
        ushort atom = GlobalFindAtomW(name);
        if (atom == 0) return Fail(result, "GlobalFindAtom", LastError());
        result["atom"] = atom;
        return true;
    }

    // Counts the WM_APP messages that window-find posts to the window of hold, and prints the tag of
    // every mouse input that inject marked. The window receives raw input even when it is not in the
    // foreground, and your own mouse input carries no tag, so it prints nothing for it.
    private static int received;
    private static readonly WndProc Procedure = WindowProcedure;

    private static IntPtr WindowProcedure(IntPtr window, uint message, IntPtr wParam, IntPtr lParam)
    {
        if (message == WM_APP)
        {
            received++;
            return IntPtr.Zero;
        }
        if (message == WM_INPUT)
        {
            uint? tag = InputTag(lParam);
            if (tag is not null) Emit(new JsonObject { ["op"] = "hold", ["input"] = tag });
        }
        return DefWindowProcW(window, message, wParam, lParam);
    }

    // RAWINPUT starts with RAWINPUTHEADER (two DWORDs, a HANDLE and a WPARAM). For a mouse, RAWMOUSE
    // follows, with ulExtraInformation at offset 20. SendInput passes dwExtraInfo there.
    private static readonly int RawHeaderSize = 8 + 2 * IntPtr.Size;

    private static uint? InputTag(IntPtr rawInput)
    {
        uint size = 0;
        if (GetRawInputData(rawInput, RID_INPUT, IntPtr.Zero, ref size, (uint)RawHeaderSize) != 0 || size < RawHeaderSize + 24) return null;
        IntPtr buffer = Marshal.AllocHGlobal((int)size);
        try
        {
            if (GetRawInputData(rawInput, RID_INPUT, buffer, ref size, (uint)RawHeaderSize) != size) return null;
            if (Marshal.ReadInt32(buffer, 0) != RIM_TYPEMOUSE) return null;
            uint extra = (uint)Marshal.ReadInt32(buffer, RawHeaderSize + 20);
            return (extra & 0xFFFF0000) == TagMark ? extra & 0xFFFF : null;
        }
        finally
        {
            Marshal.FreeHGlobal(buffer);
        }
    }

    private static bool Hold(JsonObject result, string name)
    {
        ushort atom = GlobalAddAtomW(name);
        if (atom == 0) return Fail(result, "GlobalAddAtom", LastError());
        try
        {
            var windowClass = new WNDCLASSW
            {
                lpfnWndProc = Marshal.GetFunctionPointerForDelegate(Procedure),
                hInstance = GetModuleHandleW(null),
                lpszClassName = WindowClassName,
            };
            if (RegisterClassW(ref windowClass) == 0) return Fail(result, "RegisterClass", LastError());
            IntPtr window = CreateWindowExW(0, WindowClassName, name, WS_POPUP, 0, 0, 10, 10, IntPtr.Zero, IntPtr.Zero, windowClass.hInstance, IntPtr.Zero);
            if (window == IntPtr.Zero) return Fail(result, "CreateWindowEx", LastError());
            RAWINPUTDEVICE[] mouse = [new RAWINPUTDEVICE { usUsagePage = HID_USAGE_PAGE_GENERIC, usUsage = HID_USAGE_GENERIC_MOUSE, dwFlags = RIDEV_INPUTSINK, hwndTarget = window }];
            if (!RegisterRawInputDevices(mouse, 1, (uint)Marshal.SizeOf<RAWINPUTDEVICE>()))
            {
                int error = LastError();
                DestroyWindow(window);
                return Fail(result, "RegisterRawInputDevices", error);
            }
            uint thread = GetCurrentThreadId();
            Emit(new JsonObject { ["op"] = "hold", ["ready"] = true, ["pid"] = Environment.ProcessId, ["atom"] = atom });
            new Thread(() =>
            {
                Console.ReadLine();
                PostThreadMessageW(thread, WM_QUIT, IntPtr.Zero, IntPtr.Zero);
            }) { IsBackground = true }.Start();
            while (GetMessageW(out MSG message, IntPtr.Zero, 0, 0) > 0)
            {
                TranslateMessage(ref message);
                DispatchMessageW(ref message);
            }
            DestroyWindow(window);
            result["received"] = received;
            return true;
        }
        finally
        {
            GlobalDeleteAtom(atom);
        }
    }

    private static bool WindowFind(JsonObject result, string name)
    {
        IntPtr window = FindWindowW(WindowClassName, name);
        if (window == IntPtr.Zero) return Fail(result, "FindWindow", LastError());
        GetWindowThreadProcessId(window, out uint owner);
        result["ownerPid"] = owner;
        if (!PostMessageW(window, WM_APP, IntPtr.Zero, IntPtr.Zero)) return Fail(result, "PostMessage", LastError());
        return true;
    }

    // SendInput returns the number of events that it inserted into the input stream. Whether the input
    // then reaches this session shows in the window of hold, which prints the tag when it does.
    private static bool Inject(JsonObject result, string tagText)
    {
        if (!ushort.TryParse(tagText, out ushort tag) || tag == 0) throw new ArgumentException(Usage);
        INPUT[] inputs = [new INPUT { type = INPUT_MOUSE, mi = new MOUSEINPUT { dwFlags = MOUSEEVENTF_MOVE, dwExtraInfo = (IntPtr)(TagMark | tag) } }];
        uint sent = SendInput(1, inputs, Marshal.SizeOf<INPUT>());
        int sendError = LastError();
        result["tag"] = tag;
        result["sent"] = sent;
        return sent == 1 || Fail(result, "SendInput", sendError);
    }

    private static bool Desktop(JsonObject result)
    {
        string name = $"{Marker}desktop-{Environment.ProcessId}";
        IntPtr desktop = CreateDesktopW(name, IntPtr.Zero, IntPtr.Zero, 0, DESKTOP_READOBJECTS | DESKTOP_CREATEWINDOW, IntPtr.Zero);
        if (desktop == IntPtr.Zero) return Fail(result, "CreateDesktop", LastError());
        CloseDesktop(desktop);
        result["desktop"] = name;
        return true;
    }

    private static bool SystemParameter(JsonObject result)
    {
        uint hoverTime = 0;
        if (!SystemParametersInfoW(SPI_GETMOUSEHOVERTIME, 0, ref hoverTime, 0))
        {
            return Fail(result, "SystemParametersInfo(SPI_GETMOUSEHOVERTIME)", LastError());
        }
        result["mouseHoverTimeMs"] = hoverTime;
        if (hoverTime == 0)
        {
            result["detail"] = "the hover time read as 0, so it was not set";
            return false;
        }
        // The same value, not saved to the user profile and not announced to other programs.
        if (!SystemParametersInfoW(SPI_SETMOUSEHOVERTIME, hoverTime, IntPtr.Zero, 0))
        {
            return Fail(result, "SystemParametersInfo(SPI_SETMOUSEHOVERTIME)", LastError());
        }
        return true;
    }

    private static bool DisplayMode(JsonObject result)
    {
        var mode = new DEVMODEW { dmSize = (ushort)Marshal.SizeOf<DEVMODEW>() };
        if (!EnumDisplaySettingsW(null, ENUM_CURRENT_SETTINGS, ref mode)) return Fail(result, "EnumDisplaySettings", LastError());
        // CDS_TEST asks whether the mode could be set; it changes nothing.
        int code = ChangeDisplaySettingsExW(null, ref mode, IntPtr.Zero, CDS_TEST, IntPtr.Zero);
        result["result"] = code;
        if (code == DISP_CHANGE_SUCCESSFUL) return true;
        result["step"] = "ChangeDisplaySettingsEx(CDS_TEST)";
        result["detail"] = code switch
        {
            1 => "DISP_CHANGE_RESTART",
            -1 => "DISP_CHANGE_FAILED",
            -2 => "DISP_CHANGE_BADMODE",
            -3 => "DISP_CHANGE_NOTUPDATED",
            -4 => "DISP_CHANGE_BADFLAGS",
            -5 => "DISP_CHANGE_BADPARAM",
            -6 => "DISP_CHANGE_BADDUALVIEW",
            _ => "unknown result",
        };
        return false;
    }

    private static bool Ime(JsonObject result)
    {
        IntPtr window = CreateWindowExW(0, "Edit", null, WS_POPUP, 0, 0, 10, 10, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
        if (window == IntPtr.Zero) return Fail(result, "CreateWindowEx", LastError());
        try
        {
            IntPtr context = ImmGetContext(window);
            result["inputContext"] = context != IntPtr.Zero;
            if (context != IntPtr.Zero)
            {
                ImmReleaseContext(window, context);
                return true;
            }
            result["step"] = "ImmGetContext";
            result["detail"] = "the window has no IME input context";
            return false;
        }
        finally
        {
            DestroyWindow(window);
        }
    }

    private static bool Fail(JsonObject result, string step, int error)
    {
        result["step"] = step;
        result["error"] = error;
        result["errorName"] = error switch
        {
            0 => "ERROR_SUCCESS",
            2 => "ERROR_FILE_NOT_FOUND",
            5 => "ERROR_ACCESS_DENIED",
            87 => "ERROR_INVALID_PARAMETER",
            1114 => "ERROR_DLL_INIT_FAILED",
            1400 => "ERROR_INVALID_WINDOW_HANDLE",
            1418 => "ERROR_CLIPBOARD_NOT_OPEN",
            1459 => "ERROR_REQUIRES_INTERACTIVE_WINDOWSTATION",
            _ => null,
        };
        return false;
    }

    private static int LastError() => Marshal.GetLastPInvokeError();

    // Writes one line at once, so that a program that reads the output of hold sees it immediately.
    private static void Emit(JsonObject line)
    {
        Console.WriteLine(line.ToJsonString());
        Console.Out.Flush();
    }

    // Another program may have the clipboard open for a moment, so try for up to a second.
    private static bool OpenClipboardWithRetry(IntPtr owner, out int error)
    {
        for (int attempt = 1; ; attempt++)
        {
            if (OpenClipboard(owner))
            {
                error = 0;
                return true;
            }
            error = LastError();
            if (attempt == 20) return false;
            Thread.Sleep(50);
        }
    }

    // SetClipboardData needs a clipboard owner, so the clipboard operations open it with this window.
    private static IntPtr MessageWindow() =>
        CreateWindowExW(0, "Static", null, 0, 0, 0, 0, 0, HWND_MESSAGE, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);

    private static string? ObjectName(IntPtr handle)
    {
        GetUserObjectInformationW(handle, UOI_NAME, IntPtr.Zero, 0, out uint needed);
        if (needed == 0) return null;
        IntPtr buffer = Marshal.AllocHGlobal((int)needed);
        try
        {
            return GetUserObjectInformationW(handle, UOI_NAME, buffer, needed, out _) ? Marshal.PtrToStringUni(buffer) : null;
        }
        finally
        {
            Marshal.FreeHGlobal(buffer);
        }
    }

    private const string WindowClassName = "MxcL20003Window";
    private const uint WS_POPUP = 0x80000000;
    private const uint CF_UNICODETEXT = 13;
    private const uint GMEM_MOVEABLE = 0x0002;
    private const uint WM_QUIT = 0x0012;
    private const uint WM_APP = 0x8000;
    private const uint WM_INPUT = 0x00FF;
    private const int UOI_NAME = 2;
    private const uint INPUT_MOUSE = 0;
    private const uint MOUSEEVENTF_MOVE = 0x0001;
    // The lab marks its input with "MX" in the high 16 bits of dwExtraInfo and the tag in the low 16 bits.
    private const uint TagMark = 0x4D580000;
    private const ushort HID_USAGE_PAGE_GENERIC = 0x01;
    private const ushort HID_USAGE_GENERIC_MOUSE = 0x02;
    private const uint RIDEV_INPUTSINK = 0x00000100;
    private const uint RID_INPUT = 0x10000003;
    private const int RIM_TYPEMOUSE = 0;
    private const uint DESKTOP_READOBJECTS = 0x0001;
    private const uint DESKTOP_CREATEWINDOW = 0x0002;
    private const uint SPI_GETMOUSEHOVERTIME = 0x0066;
    private const uint SPI_SETMOUSEHOVERTIME = 0x0067;
    private const int ENUM_CURRENT_SETTINGS = -1;
    private const uint CDS_TEST = 0x0002;
    private const int DISP_CHANGE_SUCCESSFUL = 0;
    private const uint TOKEN_QUERY = 0x0008;
    private const int TokenIntegrityLevel = 25;
    private const int TokenIsAppContainer = 29;
    private static readonly IntPtr HWND_MESSAGE = new(-3);

    private delegate IntPtr WndProc(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct WNDCLASSW
    {
        public uint style;
        public IntPtr lpfnWndProc;
        public int cbClsExtra;
        public int cbWndExtra;
        public IntPtr hInstance;
        public IntPtr hIcon;
        public IntPtr hCursor;
        public IntPtr hbrBackground;
        public string? lpszMenuName;
        public string lpszClassName;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MSG
    {
        public IntPtr hwnd;
        public uint message;
        public IntPtr wParam;
        public IntPtr lParam;
        public uint time;
        public int ptX;
        public int ptY;
        public uint lPrivate;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MOUSEINPUT
    {
        public int dx;
        public int dy;
        public uint mouseData;
        public uint dwFlags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    // MOUSEINPUT is the largest member of the INPUT union, so this has the size that SendInput expects.
    [StructLayout(LayoutKind.Sequential)]
    private struct INPUT
    {
        public uint type;
        public MOUSEINPUT mi;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct RAWINPUTDEVICE
    {
        public ushort usUsagePage;
        public ushort usUsage;
        public uint dwFlags;
        public IntPtr hwndTarget;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct DEVMODEW
    {
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmDeviceName;
        public ushort dmSpecVersion;
        public ushort dmDriverVersion;
        public ushort dmSize;
        public ushort dmDriverExtra;
        public uint dmFields;
        public int dmPositionX;
        public int dmPositionY;
        public uint dmDisplayOrientation;
        public uint dmDisplayFixedOutput;
        public short dmColor;
        public short dmDuplex;
        public short dmYResolution;
        public short dmTTOption;
        public short dmCollate;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmFormName;
        public ushort dmLogPixels;
        public uint dmBitsPerPel;
        public uint dmPelsWidth;
        public uint dmPelsHeight;
        public uint dmDisplayFlags;
        public uint dmDisplayFrequency;
        public uint dmICMMethod;
        public uint dmICMIntent;
        public uint dmMediaType;
        public uint dmDitherType;
        public uint dmReserved1;
        public uint dmReserved2;
        public uint dmPanningWidth;
        public uint dmPanningHeight;
    }

    [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern IntPtr CreateWindowExW(uint exStyle, string className, string? windowName, uint style, int x, int y, int width, int height, IntPtr parent, IntPtr menu, IntPtr instance, IntPtr param);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool DestroyWindow(IntPtr window);

    [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern ushort RegisterClassW(ref WNDCLASSW windowClass);

    [DllImport("user32.dll")]
    private static extern IntPtr DefWindowProcW(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern int GetMessageW(out MSG message, IntPtr window, uint filterMin, uint filterMax);

    [DllImport("user32.dll")]
    private static extern bool TranslateMessage(ref MSG message);

    [DllImport("user32.dll")]
    private static extern IntPtr DispatchMessageW(ref MSG message);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool PostThreadMessageW(uint thread, uint message, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool PostMessageW(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);

    [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern IntPtr FindWindowW(string? className, string? windowName);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool OpenClipboard(IntPtr owner);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool CloseClipboard();

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool EmptyClipboard();

    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr SetClipboardData(uint format, IntPtr memory);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr GetClipboardData(uint format);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool IsClipboardFormatAvailable(uint format);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr GetProcessWindowStation();

    [DllImport("user32.dll", SetLastError = true)]
    private static extern IntPtr GetThreadDesktop(uint thread);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool GetUserObjectInformationW(IntPtr handle, int index, IntPtr info, uint length, out uint needed);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern uint SendInput(uint count, INPUT[] inputs, int size);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool RegisterRawInputDevices(RAWINPUTDEVICE[] devices, uint count, uint size);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern uint GetRawInputData(IntPtr rawInput, uint command, IntPtr data, ref uint size, uint headerSize);

    [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern IntPtr CreateDesktopW(string name, IntPtr device, IntPtr deviceMode, uint flags, uint access, IntPtr attributes);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool CloseDesktop(IntPtr desktop);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool SystemParametersInfoW(uint action, uint param, ref uint value, uint winIni);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool SystemParametersInfoW(uint action, uint param, IntPtr value, uint winIni);

    [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern bool EnumDisplaySettingsW(string? deviceName, int modeNumber, ref DEVMODEW mode);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int ChangeDisplaySettingsExW(string? deviceName, ref DEVMODEW mode, IntPtr window, uint flags, IntPtr param);

    [DllImport("imm32.dll")]
    private static extern IntPtr ImmGetContext(IntPtr window);

    [DllImport("imm32.dll")]
    private static extern bool ImmReleaseContext(IntPtr window, IntPtr context);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr GlobalAlloc(uint flags, nuint bytes);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr GlobalLock(IntPtr memory);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GlobalUnlock(IntPtr memory);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr GlobalFree(IntPtr memory);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern ushort GlobalAddAtomW(string name);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern ushort GlobalFindAtomW(string name);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern ushort GlobalDeleteAtom(ushort atom);

    [DllImport("kernel32.dll")]
    private static extern uint GetCurrentThreadId();

    [DllImport("kernel32.dll")]
    private static extern IntPtr GetCurrentProcess();

    [DllImport("kernel32.dll")]
    private static extern bool CloseHandle(IntPtr handle);

    [DllImport("advapi32.dll", SetLastError = true)]
    private static extern bool OpenProcessToken(IntPtr process, uint access, out IntPtr token);

    [DllImport("advapi32.dll", SetLastError = true)]
    private static extern bool GetTokenInformation(IntPtr token, int infoClass, out uint value, uint length, out uint returned);

    [DllImport("advapi32.dll", SetLastError = true)]
    private static extern bool GetTokenInformation(IntPtr token, int infoClass, IntPtr buffer, uint length, out uint returned);

    [DllImport("advapi32.dll")]
    private static extern IntPtr GetSidSubAuthority(IntPtr sid, uint index);

    [DllImport("advapi32.dll")]
    private static extern IntPtr GetSidSubAuthorityCount(IntPtr sid);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr GetModuleHandleW(string? moduleName);
}
