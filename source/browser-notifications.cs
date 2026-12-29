using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Web.Script.Serialization;
using System.Xml;

// Reads new browser notifications from the record Windows keeps of them, which holds those of every app.
// The query picks out browsers, the record is opened read-only, and nothing read here is stored.
class BrowserNotifications
{
    const int ReadOnly = 1;
    const int Row = 100;
    const int Done = 101;
    const string Query =
        "select n.ArrivalTime, n.Payload from Notification n join NotificationHandler h on h.RecordId = n.HandlerId " +
        "where n.Type = 'toast' and n.ArrivalTime > ? and (h.PrimaryId like 'Chrome%' or h.PrimaryId like 'MSEdge%' " +
        "or h.PrimaryId like 'Brave%' or h.PrimaryId like 'Vivaldi%' or h.PrimaryId like 'Opera%' " +
        "or h.PrimaryId like '308046B0AF4A39CB%') order by n.ArrivalTime limit 20";

    [DllImport("winsqlite3.dll")] static extern int sqlite3_open_v2(byte[] file, out IntPtr database, int flags, IntPtr unused);
    [DllImport("winsqlite3.dll")] static extern int sqlite3_close_v2(IntPtr database);
    [DllImport("winsqlite3.dll")] static extern int sqlite3_busy_timeout(IntPtr database, int milliseconds);
    [DllImport("winsqlite3.dll")] static extern int sqlite3_prepare_v2(IntPtr database, byte[] query, int length, out IntPtr statement, IntPtr unused);
    [DllImport("winsqlite3.dll")] static extern int sqlite3_bind_int64(IntPtr statement, int index, long value);
    [DllImport("winsqlite3.dll")] static extern int sqlite3_step(IntPtr statement);
    [DllImport("winsqlite3.dll")] static extern long sqlite3_column_int64(IntPtr statement, int column);
    [DllImport("winsqlite3.dll")] static extern IntPtr sqlite3_column_blob(IntPtr statement, int column);
    [DllImport("winsqlite3.dll")] static extern int sqlite3_column_bytes(IntPtr statement, int column);
    [DllImport("winsqlite3.dll")] static extern int sqlite3_finalize(IntPtr statement);

    static readonly byte[] RecordFile = Encoding.UTF8.GetBytes(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData) + @"\Microsoft\Windows\Notifications\wpndatabase.db" + "\0");

    long lastArrival = DateTime.UtcNow.ToFileTimeUtc();

    static void Check(int code, int expected)
    {
        if (code != expected) throw new InvalidOperationException("notification record: code " + code);
    }

    static string Describe(string payload)
    {
        var document = new XmlDocument { XmlResolver = null };
        document.LoadXml(payload);
        var texts = document.SelectNodes("//binding/text").Cast<XmlElement>().ToLookup(text => text.GetAttribute("placement") == "attribution", text => text.InnerText);
        return new JavaScriptSerializer().Serialize(new
        {
            launch = document.DocumentElement.GetAttribute("launch"),
            attribution = texts[true].FirstOrDefault() ?? "",
            title = texts[false].FirstOrDefault() ?? "",
        });
    }

    public List<string> ReadNew()
    {
        var found = new List<string>();
        IntPtr database, statement = IntPtr.Zero;
        int opened = sqlite3_open_v2(RecordFile, out database, ReadOnly, IntPtr.Zero);
        try
        {
            Check(opened, 0);
            sqlite3_busy_timeout(database, 100);
            Check(sqlite3_prepare_v2(database, Encoding.UTF8.GetBytes(Query + "\0"), -1, out statement, IntPtr.Zero), 0);
            Check(sqlite3_bind_int64(statement, 1, lastArrival), 0);
            int step;
            while ((step = sqlite3_step(statement)) == Row)
            {
                lastArrival = sqlite3_column_int64(statement, 0);
                var payload = new byte[sqlite3_column_bytes(statement, 1)];
                if (payload.Length > 0) Marshal.Copy(sqlite3_column_blob(statement, 1), payload, 0, payload.Length);
                try { found.Add(Describe(Encoding.UTF8.GetString(payload))); }
                catch (XmlException) { Console.Error.WriteLine("notification record: one entry is not readable"); }
            }
            Check(step, Done);
        }
        finally
        {
            sqlite3_finalize(statement);
            sqlite3_close_v2(database);
        }
        return found;
    }
}
