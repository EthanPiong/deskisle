using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;

// A Claude Code hook leaves one small file per event, and the running helper picks it up.
// Kept are the kind of event, the project folder name, and where to find the session, never what was said.
static class SessionAlerts
{
    static readonly string Folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "deskisle", "alerts");
    static readonly TimeSpan Stale = TimeSpan.FromMinutes(1);

    static string Field(Dictionary<string, object> input, string name)
    {
        object value;
        return input.TryGetValue(name, out value) ? value as string ?? "" : "";
    }

    static string KindOf(Dictionary<string, object> input)
    {
        switch (Field(input, "hook_event_name"))
        {
            case "Stop": return "done";
            case "UserPromptSubmit": return "working";
            case "SessionEnd": return "ended";
            case "PreToolUse": return "question";
            case "StopFailure": return "limit";
            case "Notification": return Field(input, "notification_type") == "permission_prompt" ? "approval" : "question";
            default: return null;
        }
    }

    // Never fails and never prints, so it cannot get in the way of the session.
    public static void Record(Stream stream)
    {
        try
        {
            var reader = new StreamReader(stream, Encoding.UTF8);
            var serializer = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
            var input = serializer.Deserialize<Dictionary<string, object>>(reader.ReadToEnd());
            Approvals.Settle(input);
            string kind = KindOf(input);
            if (kind == null) return;
            string name = Path.GetFileName(Field(input, "cwd").TrimEnd('\\', '/'));
            if (name.Length > 40) name = name.Substring(0, 40);
            Directory.CreateDirectory(Folder);
            var fields = new Dictionary<string, object> { { "session", kind }, { "folder", name } };
            fields["id"] = Field(input, "session_id");
            long window;
            string title;
            uint process;
            SessionWindow.Find(out window, out title, out process);
            if (process != 0) fields["pid"] = process;
            if (window != 0)
            {
                fields["window"] = window;
                // The title often sums up the conversation: it goes no further than this file, which is deleted once read.
                fields["tab"] = Convert.ToBase64String(Encoding.UTF8.GetBytes(title));
            }
            var line = serializer.Serialize(fields);
            File.WriteAllText(Path.Combine(Folder, Guid.NewGuid().ToString("N") + ".json"), line);
        }
        catch (Exception problem) { Console.Error.WriteLine(problem.Message); }
    }

    public static IEnumerable<string> Take()
    {
        var lines = new List<string>();
        if (!Directory.Exists(Folder)) return lines;
        foreach (string file in Directory.GetFiles(Folder, "*.json"))
        {
            try
            {
                // Events from while the island was not running are old news.
                if (DateTime.UtcNow - File.GetLastWriteTimeUtc(file) < Stale) lines.Add(File.ReadAllText(file));
                File.Delete(file);
            }
            catch (IOException) { }
        }
        return lines;
    }
}
