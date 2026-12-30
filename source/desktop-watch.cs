using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

// Prints "desktop" or "app" whenever it changes: is the desktop in view on the main screen, or is an app window open there?
// Reads window classes and positions only, never titles or contents. Ends when the program that started it ends.
// Also prints "quiet" or "loud" when Do Not Disturb changes, and one JSON line for each new browser notification, and the listening ports when they change.
static class DesktopWatch
{
    const int CheckInterval = 120;
    const int ChecksPerNotificationRead = 8;
    const int ChecksPerPortRead = 40;
    const int ChecksPerBatteryRead = 125;
    static ulong quietMode = 0x0D83063EA3BF1C75;
    const int ExtendedStyle = -20;
    const int ClickThrough = 0x20;
    const int ToolWindow = 0x80;
    const int NeverActive = 0x08000000;
    const int Cloaked = 14;

    [StructLayout(LayoutKind.Sequential)]
    struct Point { public int X, Y; }

    delegate bool WindowVisitor(IntPtr window, IntPtr unused);

    [DllImport("user32.dll")] static extern bool EnumWindows(WindowVisitor visitor, IntPtr unused);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr window, int index);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder name, int length);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr window, uint fallback);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(Point point, uint fallback);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr window, int attribute, out int value, int size);

    [DllImport("ntdll.dll")] static extern int NtQueryWnfStateData(ref ulong name, IntPtr type, IntPtr scope, out uint stamp, out int value, ref int size);

    static bool IsQuiet()
    {
        uint stamp;
        int value, size = 4;
        return NtQueryWnfStateData(ref quietMode, IntPtr.Zero, IntPtr.Zero, out stamp, out value, ref size) == 0 && value != 0;
    }

    static bool IsAppWindow(IntPtr window, string className)
    {
        if (IsIconic(window) || className == "Windows.UI.Core.CoreWindow" || className == "XamlExplorerHostIslandWindow") return false;
        if ((GetWindowLong(window, ExtendedStyle) & (ClickThrough | ToolWindow | NeverActive)) != 0) return false;
        int cloaked;
        return DwmGetWindowAttribute(window, Cloaked, out cloaked, 4) != 0 || cloaked == 0;
    }

    static bool IsDesktopInView()
    {
        IntPtr mainScreen = MonitorFromPoint(new Point(), 1);
        bool isDesktopInView = true;
        // Windows come from front to back. Win+D puts the desktop in front of windows that are still open.
        EnumWindows((window, unused) =>
        {
            if (!IsWindowVisible(window)) return true;
            var name = new StringBuilder(64);
            GetClassName(window, name, name.Capacity);
            string className = name.ToString();
            if (className == "Progman" || className == "WorkerW") return false;
            if (MonitorFromWindow(window, 0) != mainScreen || !IsAppWindow(window, className)) return true;
            isDesktopInView = false;
            return false;
        }, IntPtr.Zero);
        return isDesktopInView;
    }

    static int Main(string[] arguments)
    {
        if (arguments.Length == 4 && arguments[0] == "--focus")
        {
            SessionWindow.Open(arguments[1], arguments[2], arguments[3]);
            return 0;
        }
        if (arguments.Length == 2 && arguments[0] == "--remote")
        {
            RemoteControl.Start(arguments[1]);
            return 0;
        }
        if (arguments.Length == 1 && arguments[0] == "--hook")
        {
            SessionAlerts.Record(Console.OpenStandardInput());
            return 0;
        }
        Console.OutputEncoding = new UTF8Encoding(false);
        if (arguments.Length == 1 && arguments[0] == "--calendar") return Web.Calendar();
        if (arguments.Length == 1 && arguments[0] == "--github") return GitHub.Notifications();
        if (arguments.Length == 1 && arguments[0] == "--pasted") return Shelf.Pasted();
        if (arguments.Length == 2 && arguments[0] == "--copy") return Shelf.Copy(arguments[1]);
        if (arguments.Length == 2 && arguments[0] == "--drag") return Shelf.Drag(arguments[1]);
        if (arguments.Length == 2 && arguments[0] == "--open")
        {
            if (!arguments[1].StartsWith("https://github.com/", StringComparison.Ordinal)) return 1;
            System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(arguments[1]) { UseShellExecute = true });
            return 0;
        }
        if (arguments.Length == 2 && arguments[0] == "--check") return Web.Check(arguments[1]);
        if (arguments.Length == 1 && arguments[0] == "--permit")
        {
            Approvals.Ask(Console.OpenStandardInput());
            return 0;
        }
        if (arguments.Length == 3 && arguments[0] == "--decide")
        {
            Approvals.Decide(arguments[1], arguments[2]);
            return 0;
        }
        if (arguments.Length == 2 && arguments[0] == "--approvals")
        {
            Approvals.Enable(arguments[1] == "on");
            return 0;
        }
        new Thread(() =>
        {
            while (Console.In.Read() != -1) { }
            Environment.Exit(0);
        }) { IsBackground = true }.Start();

        bool? shown = null, quiet = null;
        ReceiverBattery.Listen();
        PrivacyUse.Listen();
        var notifications = new BrowserNotifications();
        string lastProblem = null, lastPorts = null, lastBatteries = null, lastAlive = null, lastRequests = null, lastUsage = null;
        for (int check = 0; ; check++)
        {
            bool isDesktopInView = IsDesktopInView();
            if (shown != isDesktopInView) Console.Out.WriteLine(isDesktopInView ? "desktop" : "app");
            shown = isDesktopInView;
            if (check % ChecksPerPortRead == 0)
            {
                try
                {
                    string ports = ListeningPorts.Describe();
                    if (ports != lastPorts) Console.Out.WriteLine(ports);
                    lastPorts = ports;
                }
                catch (InvalidOperationException problem) { Console.Error.WriteLine(problem.Message); }
            }
            if (check % ChecksPerBatteryRead == 0)
            {
                string batteries = DeviceBatteries.Describe();
                if (batteries != lastBatteries) Console.Out.WriteLine(batteries);
                lastBatteries = batteries;
            }
            if (check % ChecksPerPortRead == 0)
            {
                string alive = SessionWindow.Alive();
                if (alive != lastAlive) Console.Out.WriteLine(alive);
                lastAlive = alive;
            }
            if (check % ChecksPerNotificationRead == 0)
            {
                // A passing problem with a file, device or process must not end the loop.
                try
                {
                    Approvals.Beat();
                    string requests = Approvals.Pending();
                    if (requests != lastRequests) Console.Out.WriteLine(requests);
                    lastRequests = requests;
                    string usage = PrivacyUse.Describe();
                    if (usage != lastUsage) Console.Out.WriteLine(usage);
                    lastUsage = usage;
                }
                catch (Exception problem) { Console.Error.WriteLine("watch: " + problem.GetType().Name); }
                foreach (string session in SessionAlerts.Take()) Console.Out.WriteLine(session);
                bool isQuiet = IsQuiet();
                if (quiet != isQuiet) Console.Out.WriteLine(isQuiet ? "quiet" : "loud");
                quiet = isQuiet;
                try
                {
                    foreach (string notification in notifications.ReadNew()) Console.Out.WriteLine(notification);
                    lastProblem = null;
                }
                catch (Exception problem)
                {
                    if (problem.Message != lastProblem) Console.Error.WriteLine(problem.Message);
                    lastProblem = problem.Message;
                }
            }
            Thread.Sleep(CheckInterval);
        }
    }
}
