using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Net;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;

// Lists the listening TCP ports with the name of the program on each. Reads no traffic, command lines or file paths.
static class ListeningPorts
{
    const int ListenersWithProcess = 3;

    [DllImport("iphlpapi.dll")] static extern uint GetExtendedTcpTable(IntPtr table, ref int size, bool sorted, int family, int kind, uint reserved);

    static void Add(SortedDictionary<string, object> found, int family, int rowSize, int addressAt, int addressSize, int portAt, int processAt)
    {
        int size = 0;
        GetExtendedTcpTable(IntPtr.Zero, ref size, false, family, ListenersWithProcess, 0);
        IntPtr table = Marshal.AllocHGlobal(size += 4096);
        try
        {
            uint code = GetExtendedTcpTable(table, ref size, false, family, ListenersWithProcess, 0);
            if (code != 0) throw new InvalidOperationException("port table: code " + code);
            var row = new byte[rowSize];
            for (int index = 0; index < Marshal.ReadInt32(table); index++)
            {
                Marshal.Copy(table + 4 + index * rowSize, row, 0, rowSize);
                var address = new byte[addressSize];
                Array.Copy(row, addressAt, address, 0, addressSize);
                int port = row[portAt] << 8 | row[portAt + 1];
                int process = BitConverter.ToInt32(row, processAt);
                bool isOnNetwork = !IPAddress.IsLoopback(new IPAddress(address));
                string key = port.ToString("D5") + " " + process + (isOnNetwork ? " lan" : "");
                found[key] = new { port, program = NameOf(process), lan = isOnNetwork };
            }
        }
        finally { Marshal.FreeHGlobal(table); }
    }

    static string NameOf(int process)
    {
        try { using (var found = Process.GetProcessById(process)) return found.ProcessName; }
        catch (ArgumentException) { return ""; }
        catch (InvalidOperationException) { return ""; }
    }

    public static string Describe()
    {
        var found = new SortedDictionary<string, object>();
        Add(found, 2, 24, 4, 4, 8, 20);
        Add(found, 23, 56, 0, 16, 20, 52);
        return new JavaScriptSerializer().Serialize(new { ports = found.Values.ToArray() });
    }
}
