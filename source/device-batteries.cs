using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Web.Script.Serialization;

// Battery levels that Windows already knows for connected wireless devices. Nothing is sent to any device.
static class DeviceBatteries
{
    [StructLayout(LayoutKind.Sequential)]
    struct Device { public int Size; public Guid Class; public int Instance; public IntPtr Reserved; }
    [StructLayout(LayoutKind.Sequential)]
    struct Key { public Guid Set; public int Id; public Key(string set, int id) { Set = new Guid(set); Id = id; } }

    [DllImport("setupapi.dll", CharSet = CharSet.Unicode)] static extern IntPtr SetupDiGetClassDevs(IntPtr classGuid, IntPtr enumerator, IntPtr window, int flags);
    [DllImport("setupapi.dll")] static extern bool SetupDiEnumDeviceInfo(IntPtr list, int index, ref Device device);
    [DllImport("setupapi.dll", EntryPoint = "SetupDiGetDevicePropertyW")] static extern bool SetupDiGetDeviceProperty(IntPtr list, ref Device device, ref Key key, out int type, byte[] buffer, int size, out int needed, int flags);
    [DllImport("setupapi.dll")] static extern bool SetupDiDestroyDeviceInfoList(IntPtr list);

    static Key Battery = new Key("104EA319-6EE2-4701-BD47-8DDBF425BBE5", 2);
    static Key Connected = new Key("83DA6326-97A6-4088-9453-A1923F573B29", 15);
    static Key Container = new Key("8C7ED206-3F8A-4827-B3AB-AE9E1FAEFC6C", 2);
    static Key Name = new Key("A45C254E-DF1C-4EFD-8020-67D146A850E0", 14);
    static Key ClassName = new Key("A45C254E-DF1C-4EFD-8020-67D146A850E0", 9);

    class Found { public string Name = "", Kind = "other"; public int Percent = -1; public bool IsConnected; }

    static byte[] Read(IntPtr list, ref Device device, Key key)
    {
        var buffer = new byte[512];
        int type, needed;
        if (!SetupDiGetDeviceProperty(list, ref device, ref key, out type, buffer, buffer.Length, out needed, 0)) return null;
        Array.Resize(ref buffer, needed);
        return buffer;
    }

    static string Text(byte[] value) { return value == null ? "" : Encoding.Unicode.GetString(value).TrimEnd('\0'); }

    public static string Describe()
    {
        // One device shows up as several entries that share a container; each holds part of the picture.
        var devices = new SortedDictionary<Guid, Found>();
        IntPtr list = SetupDiGetClassDevs(IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, 0x2 | 0x4);
        var device = new Device { Size = Marshal.SizeOf(typeof(Device)) };
        for (int index = 0; SetupDiEnumDeviceInfo(list, index, ref device); index++)
        {
            byte[] container = Read(list, ref device, Container);
            if (container == null) continue;
            var id = new Guid(container);
            Found found;
            if (!devices.TryGetValue(id, out found)) devices[id] = found = new Found();
            byte[] battery = Read(list, ref device, Battery);
            if (battery != null) found.Percent = battery[0];
            byte[] connected = Read(list, ref device, Connected);
            if (connected != null && connected[0] != 0)
            {
                found.IsConnected = true;
            }
            string type = Text(Read(list, ref device, ClassName));
            // The Bluetooth entry carries the plain product name.
            if (connected != null && connected[0] != 0 && (found.Name == "" || type == "Bluetooth")) found.Name = Text(Read(list, ref device, Name));
            if (type == "Mouse" && found.Kind != "keyboard") found.Kind = "mouse";
            else if (type == "Keyboard") found.Kind = "keyboard";
            else if ((type == "MEDIA" || type == "AudioEndpoint") && found.Kind == "other") found.Kind = "headphones";
        }
        SetupDiDestroyDeviceInfoList(list);

        var batteries = new List<object>();
        foreach (Found found in devices.Values)
        {
            if (found.IsConnected && found.Percent >= 0) batteries.Add(new Dictionary<string, object> { { "name", found.Name }, { "percent", found.Percent }, { "kind", found.Kind } });
        }
        int? mouse = ReceiverBattery.Percent;
        if (mouse != null) batteries.Add(new Dictionary<string, object> { { "name", "Machenike M721" }, { "percent", mouse }, { "kind", "mouse" } });
        return new JavaScriptSerializer().Serialize(new Dictionary<string, object> { { "batteries", batteries } });
    }
}
