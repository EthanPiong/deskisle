using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using Microsoft.Win32.SafeHandles;

// The Machenike M721's 2.4 GHz receiver announces the mouse's charge every five seconds on its own vendor channel.
// This only listens: nothing is ever sent to the receiver. The value reads high while the mouse is charging.
static class ReceiverBattery
{
    const string Receiver = "vid_1a2c&pid_8fff&mi_00";
    static readonly TimeSpan Silence = TimeSpan.FromSeconds(16);
    static readonly byte[] Heading = { 0x00, 0xAA, 0x55, 0xCC, 0x33, 0xFD };
    static int percent;
    static long heardAt;

    [StructLayout(LayoutKind.Sequential)] struct Interface { public int Size; public Guid Class; public int Flags; public IntPtr Reserved; }

    [DllImport("hid.dll")] static extern void HidD_GetHidGuid(out Guid guid);
    [DllImport("setupapi.dll", CharSet = CharSet.Unicode)] static extern IntPtr SetupDiGetClassDevs(ref Guid guid, IntPtr enumerator, IntPtr window, int flags);
    [DllImport("setupapi.dll")] static extern bool SetupDiEnumDeviceInterfaces(IntPtr list, IntPtr device, ref Guid guid, int index, ref Interface found);
    [DllImport("setupapi.dll", CharSet = CharSet.Unicode, EntryPoint = "SetupDiGetDeviceInterfaceDetailW")] static extern bool SetupDiGetDeviceInterfaceDetail(IntPtr list, ref Interface found, IntPtr detail, int size, out int needed, IntPtr device);
    [DllImport("setupapi.dll")] static extern bool SetupDiDestroyDeviceInfoList(IntPtr list);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern SafeFileHandle CreateFile(string name, uint access, uint share, IntPtr security, uint disposition, uint flags, IntPtr template);

    // The last level heard, or null once the receiver has gone quiet.
    public static int? Percent
    {
        get { return DateTime.UtcNow.Ticks - Interlocked.Read(ref heardAt) < Silence.Ticks ? percent : (int?)null; }
    }

    public static void Listen()
    {
        new Thread(() =>
        {
            while (true)
            {
                try { Read(); }
                // Unplugging the receiver ends the read; it is looked for again below.
                catch (IOException problem) { Console.Error.WriteLine(problem.Message); }
                Thread.Sleep(5000);
            }
        }) { IsBackground = true }.Start();
    }

    static void Read()
    {
        string path = Find();
        if (path == null) return;
        SafeFileHandle handle = CreateFile(path, 0x80000000, 3, IntPtr.Zero, 3, 0x40000000, IntPtr.Zero);
        if (handle.IsInvalid) return;
        using (var stream = new FileStream(handle, FileAccess.Read, 65, true))
        {
            var report = new byte[65];
            while (stream.Read(report, 0, report.Length) > Heading.Length)
            {
                bool isCharge = report[Heading.Length] <= 100;
                for (int index = 0; index < Heading.Length; index++) isCharge &= report[index] == Heading[index];
                if (!isCharge) continue;
                percent = report[Heading.Length];
                Interlocked.Exchange(ref heardAt, DateTime.UtcNow.Ticks);
            }
        }
    }

    static string Find()
    {
        Guid guid;
        HidD_GetHidGuid(out guid);
        IntPtr list = SetupDiGetClassDevs(ref guid, IntPtr.Zero, IntPtr.Zero, 0x2 | 0x10);
        var found = new Interface { Size = Marshal.SizeOf(typeof(Interface)) };
        string result = null;
        for (int index = 0; result == null && SetupDiEnumDeviceInterfaces(list, IntPtr.Zero, ref guid, index, ref found); index++)
        {
            int needed;
            SetupDiGetDeviceInterfaceDetail(list, ref found, IntPtr.Zero, 0, out needed, IntPtr.Zero);
            IntPtr detail = Marshal.AllocHGlobal(needed);
            Marshal.WriteInt32(detail, IntPtr.Size == 8 ? 8 : 6);
            if (SetupDiGetDeviceInterfaceDetail(list, ref found, detail, needed, out needed, IntPtr.Zero))
            {
                string path = Marshal.PtrToStringUni(IntPtr.Add(detail, 4));
                if (path.ToLowerInvariant().Contains(Receiver)) result = path;
            }
            Marshal.FreeHGlobal(detail);
        }
        SetupDiDestroyDeviceInfoList(list);
        return result;
    }
}
