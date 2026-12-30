using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Automation;

// Finds the window and terminal tab a Claude Code session runs in, and brings them back to the front.
static class SessionWindow
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct ProcessEntry
    {
        public uint Size, Usage, Id;
        public IntPtr Heap;
        public uint Module, Threads, ParentId;
        public int Priority;
        public uint Flags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string Name;
    }

    delegate bool WindowVisitor(IntPtr window, IntPtr unused);

    [DllImport("kernel32.dll")] static extern IntPtr CreateToolhelp32Snapshot(uint flags, uint id);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32First(IntPtr snapshot, ref ProcessEntry entry);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32Next(IntPtr snapshot, ref ProcessEntry entry);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32.dll")] static extern bool FreeConsole();
    [DllImport("kernel32.dll")] static extern bool AttachConsole(uint id);
    [DllImport("kernel32.dll")] static extern IntPtr GetConsoleWindow();
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern uint GetConsoleTitle(StringBuilder title, uint size);
    [DllImport("user32.dll")] static extern bool EnumWindows(WindowVisitor visitor, IntPtr unused);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint id);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr window, int command);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);

    static Dictionary<uint, ProcessEntry> Processes()
    {
        var processes = new Dictionary<uint, ProcessEntry>();
        IntPtr snapshot = CreateToolhelp32Snapshot(2, 0);
        var entry = new ProcessEntry { Size = (uint)Marshal.SizeOf(typeof(ProcessEntry)) };
        for (bool more = Process32First(snapshot, ref entry); more; more = Process32Next(snapshot, ref entry)) processes[entry.Id] = entry;
        CloseHandle(snapshot);
        return processes;
    }

    // Walks up from this hook to Claude Code, then on to the first program above it that has a window.
    public static void Find(out long window, out string title, out uint session)
    {
        window = 0;
        title = "";
        var processes = Processes();
        uint id = (uint)Process.GetCurrentProcess().Id;
        session = 0;
        ProcessEntry entry;
        for (int step = 0; step < 16 && processes.TryGetValue(id, out entry); step++, id = entry.ParentId)
        {
            string name = entry.Name.ToLowerInvariant();
            if (name == "explorer.exe") break;
            if (session == 0)
            {
                if (name == "claude.exe" || name == "node.exe") session = id;
                continue;
            }
            try { window = Process.GetProcessById((int)id).MainWindowHandle.ToInt64(); }
            catch (ArgumentException) { break; }
            if (window != 0) break;
        }
        if (session == 0) return;
        FreeConsole();
        if (!AttachConsole(session)) return;
        title = ConsoleTitle();
        if (window == 0) window = GetConsoleWindow().ToInt64();
        FreeConsole();
    }

    static string ConsoleTitle()
    {
        var text = new StringBuilder(512);
        GetConsoleTitle(text, (uint)text.Capacity);
        return text.ToString();
    }

    // Claude Code renames its tab as it goes, so the title is read again at the time of the click.
    static string CurrentTitle(string session)
    {
        uint id;
        FreeConsole();
        if (!uint.TryParse(session, out id) || !AttachConsole(id)) return "";
        string title = ConsoleTitle();
        FreeConsole();
        return title;
    }

    // Which programs that could be a session are still running.
    public static string Alive()
    {
        var ids = new List<uint>();
        foreach (ProcessEntry entry in Processes().Values)
        {
            string name = entry.Name.ToLowerInvariant();
            if (name == "claude.exe" || name == "node.exe") ids.Add(entry.Id);
        }
        ids.Sort();
        return "{\"alive\":[" + string.Join(",", ids) + "]}";
    }

    // The spinner in front of a title changes all the time.
    static string Bare(string title)
    {
        int start = 0;
        while (start < title.Length && !char.IsLetterOrDigit(title[start])) start++;
        return title.Substring(start).Trim();
    }

    static bool SelectTab(IntPtr window, string title)
    {
        var tabs = AutomationElement.FromHandle(window).FindAll(TreeScope.Descendants, new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.TabItem));
        foreach (AutomationElement tab in tabs)
        {
            object pattern;
            if (Bare(tab.Current.Name) != title || !tab.TryGetCurrentPattern(SelectionItemPattern.Pattern, out pattern)) continue;
            ((SelectionItemPattern)pattern).Select();
            return true;
        }
        return false;
    }

    static void BringForward(IntPtr window)
    {
        if (IsIconic(window)) ShowWindow(window, 9);
        // Windows only lets the program the person is using change the front window; a tap of Alt counts as use.
        keybd_event(0x12, 0, 0, UIntPtr.Zero);
        keybd_event(0x12, 0, 2, UIntPtr.Zero);
        SetForegroundWindow(window);
    }

    public static void Open(string number, string tab, string session)
    {
        var window = new IntPtr(long.Parse(number));
        if (!IsWindow(window)) return;
        string title = Bare(CurrentTitle(session));
        if (title == "") title = Bare(Encoding.UTF8.GetString(Convert.FromBase64String(tab)));
        uint owner;
        GetWindowThreadProcessId(window, out owner);
        // One terminal program can hold several windows, so each of its windows is searched for the tab.
        var windows = new List<IntPtr>();
        EnumWindows((other, unused) =>
        {
            uint id;
            GetWindowThreadProcessId(other, out id);
            if (id == owner && IsWindowVisible(other)) windows.Add(other);
            return true;
        }, IntPtr.Zero);
        if (title != "")
        {
            foreach (IntPtr candidate in windows)
            {
                if (!SelectTab(candidate, title)) continue;
                window = candidate;
                break;
            }
        }
        BringForward(window);
    }
}
