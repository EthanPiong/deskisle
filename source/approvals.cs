using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

// Lets a permission question from Claude Code be answered on the island. The hook waits next to the terminal
// prompt; whichever is answered first counts. With no answer it prints nothing and the terminal decides.
static class Approvals
{
    const int LargestDetail = 4000;
    static readonly TimeSpan Wait = TimeSpan.FromSeconds(590);
    static readonly string Root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "deskisle");
    static readonly string Requests = Path.Combine(Root, "requests");
    static readonly string Answers = Path.Combine(Root, "answers");
    static readonly string Switch = Path.Combine(Root, "approvals-on");
    static readonly string Heartbeat = Path.Combine(Root, "island-alive");

    public static void Enable(bool isOn)
    {
        Directory.CreateDirectory(Root);
        if (isOn) File.WriteAllText(Switch, "");
        else File.Delete(Switch);
    }

    // The running helper calls this, so a hook never waits for an island that is not there.
    public static void Beat()
    {
        Directory.CreateDirectory(Root);
        File.WriteAllText(Heartbeat, "");
    }

    static bool IsIslandListening()
    {
        return File.Exists(Switch) && File.Exists(Heartbeat) && DateTime.UtcNow - File.GetLastWriteTimeUtc(Heartbeat) < TimeSpan.FromSeconds(10);
    }

    static string Show(object value)
    {
        return value as string ?? new JavaScriptSerializer().Serialize(value);
    }

    // Everything that decides what the tool will do, so nothing is approved unseen. For the two shells the
    // description is only a comment; for any other tool it may be what gets sent.
    static string Describe(string tool, Dictionary<string, object> input)
    {
        bool isShell = tool == "Bash" || tool == "PowerShell";
        var lines = new List<string>();
        object command;
        if (input.TryGetValue("command", out command)) lines.Add(Show(command));
        foreach (var pair in input)
            if (pair.Key != "command" && !(isShell && pair.Key == "description")) lines.Add(pair.Key + ": " + Show(pair.Value));
        return string.Join("\n", lines).Replace("\r\n", "\n");
    }

    public static void Ask(Stream stream)
    {
        string request = null, answer = null;
        try
        {
            var serializer = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
            var input = serializer.Deserialize<Dictionary<string, object>>(new StreamReader(stream, Encoding.UTF8).ReadToEnd());
            string tool = input["tool_name"] as string;
            // These need more than a yes or no.
            if (!IsIslandListening() || tool == "AskUserQuestion" || tool == "ExitPlanMode") return;
            string detail = Describe(tool, (Dictionary<string, object>)input["tool_input"]);
            string cwd = (string)input["cwd"];
            string folder = Path.GetFileName(cwd.TrimEnd('\\', '/'));
            string id = Guid.NewGuid().ToString("N");
            Directory.CreateDirectory(Requests);
            Directory.CreateDirectory(Answers);
            request = Path.Combine(Requests, id + ".json");
            answer = Path.Combine(Answers, id);
            var fields = new Dictionary<string, object>
            {
                { "id", id }, { "folder", folder }, { "cwd", cwd }, { "tool", tool },
                { "detail", detail.Length > LargestDetail ? detail.Substring(0, LargestDetail) : detail },
                { "truncated", detail.Length > LargestDetail },
                { "pid", Process.GetCurrentProcess().Id },
                { "session", input["session_id"] },
                { "call", CallOf(input) },
            };
            File.WriteAllText(request + ".part", serializer.Serialize(fields));
            File.Move(request + ".part", request);
            var clock = Stopwatch.StartNew();
            while (clock.Elapsed < Wait && !File.Exists(answer) && File.Exists(request) && IsIslandListening()) Thread.Sleep(300);
            if (!File.Exists(answer)) return;
            string decision = File.ReadAllText(answer);
            if (decision != "allow" && decision != "deny") return;
            var chosen = new Dictionary<string, object> { { "behavior", decision } };
            if (decision == "deny") chosen["message"] = "Denied on the island.";
            Console.Write(serializer.Serialize(new { hookSpecificOutput = new { hookEventName = "PermissionRequest", decision = chosen } }));
        }
        catch (Exception problem) { Console.Error.WriteLine(problem.Message); }
        finally
        {
            Remove(request);
            Remove(answer);
        }
    }

    static void Remove(string file)
    {
        try { if (file != null) File.Delete(file); }
        catch (Exception problem) { Console.Error.WriteLine(problem.GetType().Name); }
    }

    public static void Decide(string id, string decision)
    {
        Guid parsed;
        if (!Guid.TryParseExact(id, "N", out parsed) || (decision != "allow" && decision != "deny")) throw new ArgumentException("Not an answer");
        if (File.Exists(Path.Combine(Requests, id + ".json"))) {
            // Written aside and moved, so the waiting hook never reads half an answer.
            string part = Path.Combine(Answers, id + ".part");
            File.WriteAllText(part, decision);
            File.Move(part, Path.Combine(Answers, id));
        }
    }

    static string CallOf(Dictionary<string, object> input)
    {
        object tool, arguments;
        input.TryGetValue("tool_name", out tool);
        input.TryGetValue("tool_input", out arguments);
        var bytes = Encoding.UTF8.GetBytes(tool + " " + new JavaScriptSerializer { MaxJsonLength = int.MaxValue }.Serialize(arguments));
        using (var hash = System.Security.Cryptography.SHA256.Create()) return Convert.ToBase64String(hash.ComputeHash(bytes));
    }

    // Claude Code leaves the hook waiting when the terminal prompt is answered, so later events take the question back.
    public static void Settle(Dictionary<string, object> input)
    {
        object session, name;
        input.TryGetValue("session_id", out session);
        input.TryGetValue("hook_event_name", out name);
        bool isToolDone = "PostToolUse".Equals(name) || "PostToolUseFailure".Equals(name);
        bool isTurnOver = "Stop".Equals(name) || "UserPromptSubmit".Equals(name) || "SessionEnd".Equals(name);
        if ((!isToolDone && !isTurnOver) || !Directory.Exists(Requests)) return;
        var serializer = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        string call = isToolDone ? CallOf(input) : null;
        foreach (string file in Directory.GetFiles(Requests, "*.json"))
        {
            try
            {
                var fields = serializer.Deserialize<Dictionary<string, object>>(File.ReadAllText(file));
                if (fields["session"].Equals(session) && (isTurnOver || fields["call"].Equals(call))) File.Delete(file);
            }
            catch (IOException) { }
        }
    }

    static bool IsRunning(int id)
    {
        try { using (var process = Process.GetProcessById(id)) return !process.HasExited; }
        catch (ArgumentException) { return false; }
    }

    // All questions still waiting, newest first so an old one left behind never blocks a new one. One whose hook was cancelled is cleared away.
    public static string Pending()
    {
        var serializer = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        var found = new List<Dictionary<string, object>>();
        if (Directory.Exists(Requests))
            foreach (var file in new DirectoryInfo(Requests).GetFiles("*.json").OrderByDescending(entry => entry.CreationTimeUtc))
            {
                try
                {
                    var fields = serializer.Deserialize<Dictionary<string, object>>(File.ReadAllText(file.FullName));
                    if (!IsRunning((int)fields["pid"])) file.Delete();
                    else if (!File.Exists(Path.Combine(Answers, Path.GetFileNameWithoutExtension(file.Name))))
                    {
                        foreach (string hidden in new[] { "pid", "session", "call" }) fields.Remove(hidden);
                        found.Add(fields);
                    }
                }
                catch (IOException) { }
            }
        return serializer.Serialize(new { requests = found });
    }
}
