using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;

// Which programs are recording from a microphone or streaming from a camera right now. Nothing is captured here.
static class PrivacyUse
{
    // Only the methods up to the last one called are declared, in the order the system defines them.
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class DeviceEnumerator { }

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IDeviceEnumerator { void EnumAudioEndpoints(int flow, int states, out IDeviceCollection devices); }

    [ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IDeviceCollection { void GetCount(out int count); void Item(int index, out IDevice device); }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IDevice { void Activate(ref Guid wanted, int context, IntPtr unused, [MarshalAs(UnmanagedType.IUnknown)] out object found); }

    [ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ISessionManager
    {
        void GetAudioSessionControl(IntPtr a, int b, out IntPtr c);
        void GetSimpleAudioVolume(IntPtr a, int b, out IntPtr c);
        void GetSessionEnumerator(out ISessionList sessions);
    }

    [ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ISessionList { void GetCount(out int count); void GetSession(int index, out ISession session); }

    [ComImport, Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ISession
    {
        void GetState(out int state);
        void GetDisplayName(out IntPtr name);
        void SetDisplayName(IntPtr name, IntPtr context);
        void GetIconPath(out IntPtr path);
        void SetIconPath(IntPtr path, IntPtr context);
        void GetGroupingParam(out Guid group);
        void SetGroupingParam(ref Guid group, IntPtr context);
        void RegisterAudioSessionNotification(IntPtr events);
        void UnregisterAudioSessionNotification(IntPtr events);
        void GetSessionIdentifier(out IntPtr id);
        void GetSessionInstanceIdentifier(out IntPtr id);
        void GetProcessId(out int process);
    }

    [ComImport, Guid("DE5072EE-DBE3-46DC-8A87-B6F631194751"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IActivityCallback { [PreserveSig] int OnActivitiesReport(IActivities activities); }

    [ComImport, Guid("683F7A5E-4A19-43CD-B1A9-DBF4AB3F7777"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IActivities { void GetCount(out int count); void GetActivityReport(int index, out IActivity activity); }

    [ComImport, Guid("3E8C4BE1-A8C2-4528-90DE-2851BDE5FEAD"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IActivity
    {
        void GetFriendlyName(IntPtr name, int length, out int written);
        void GetSymbolicLink(IntPtr link, int length, out int written);
        void GetProcessCount(out int count);
        void GetProcessActivity(int index, out IProcessActivity process);
    }

    [ComImport, Guid("39DC7F4A-B141-4719-813C-A7F46162A2B8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IProcessActivity { void GetProcessId(out int process); void GetStreamingState(out bool isStreaming); }

    [ComImport, Guid("D0CEF145-B3F4-4340-A2E5-7A5080CA05CB"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IActivityMonitor { void Start(); void Stop(); }

    [DllImport("mfplat.dll")] static extern int MFStartup(int version, int flags);
    [DllImport("mfsensorgroup.dll")] static extern int MFCreateSensorActivityMonitor(IActivityCallback callback, out IActivityMonitor monitor);

    static string NameOf(int id)
    {
        try { using (var process = Process.GetProcessById(id)) return process.ProcessName; }
        // Gone, or not ours to look at.
        catch (Exception) { return null; }
    }

    // Windows reports camera use as it happens, so the latest state of every program is kept.
    class Cameras : IActivityCallback
    {
        // By camera and program: one camera stopping says nothing about another.
        readonly Dictionary<Tuple<int, int>, bool> streaming = new Dictionary<Tuple<int, int>, bool>();

        public int OnActivitiesReport(IActivities activities)
        {
            int count;
            activities.GetCount(out count);
            lock (streaming)
                for (int camera = 0; camera < count; camera++)
                {
                    IActivity activity;
                    activities.GetActivityReport(camera, out activity);
                    int programs;
                    activity.GetProcessCount(out programs);
                    for (int index = 0; index < programs; index++)
                    {
                        IProcessActivity program;
                        activity.GetProcessActivity(index, out program);
                        int id;
                        bool isStreaming;
                        program.GetProcessId(out id);
                        program.GetStreamingState(out isStreaming);
                        streaming[Tuple.Create(camera, id)] = isStreaming;
                    }
                }
            return 0;
        }

        public IEnumerable<int> Ids()
        {
            var ids = new List<int>();
            lock (streaming)
                foreach (var pair in streaming)
                    if (pair.Value) ids.Add(pair.Key.Item2);
            return ids;
        }

        // A program that ends may never report that it stopped, and its number is later reused.
        public void Forget(int id)
        {
            lock (streaming)
                foreach (var key in new List<Tuple<int, int>>(streaming.Keys))
                    if (key.Item2 == id) streaming.Remove(key);
        }
    }

    static int reads;
    static readonly Cameras cameras = new Cameras();
    static IActivityMonitor monitor;

    public static void Listen()
    {
        try
        {
            MFStartup(0x20070, 0);
            Marshal.ThrowExceptionForHR(MFCreateSensorActivityMonitor(cameras, out monitor));
            monitor.Start();
        }
        catch (Exception problem) { Console.Error.WriteLine("camera watch: " + problem.Message); }
    }

    static IEnumerable<int> Recorders()
    {
        var ids = new List<int>();
        IDeviceCollection devices;
        ((IDeviceEnumerator)new DeviceEnumerator()).EnumAudioEndpoints(1, 1, out devices);
        int count;
        devices.GetCount(out count);
        for (int index = 0; index < count; index++)
        {
            IDevice device;
            devices.Item(index, out device);
            var wanted = typeof(ISessionManager).GUID;
            object manager;
            device.Activate(ref wanted, 23, IntPtr.Zero, out manager);
            ISessionList sessions;
            ((ISessionManager)manager).GetSessionEnumerator(out sessions);
            int total;
            sessions.GetCount(out total);
            for (int number = 0; number < total; number++)
            {
                ISession session;
                sessions.GetSession(number, out session);
                int state, id;
                session.GetState(out state);
                session.GetProcessId(out id);
                if (state == 1 && id != 0) ids.Add(id);
            }
        }
        return ids;
    }

    static void Add(List<object> found, string device, IEnumerable<int> ids)
    {
        var names = new SortedSet<string>();
        foreach (int id in ids)
        {
            string name = NameOf(id);
            if (name != null) names.Add(name);
            else if (device == "camera") cameras.Forget(id);
        }
        foreach (string program in names) found.Add(new { device, program });
    }

    public static string Describe()
    {
        var found = new List<object>();
        // The audio objects above are only freed by a collection, which this quiet loop would rarely trigger.
        if (++reads % 30 == 0) GC.Collect();
        try { Add(found, "microphone", Recorders()); }
        catch (Exception problem) { Console.Error.WriteLine("microphone watch: " + problem.GetType().Name); }
        Add(found, "camera", cameras.Ids());
        return new JavaScriptSerializer().Serialize(new { @using = found });
    }
}
