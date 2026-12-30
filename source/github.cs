using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Web.Script.Serialization;

// Unread GitHub notifications. The token is one the person stored in Windows Credential Manager themselves;
// it is sent to api.github.com only and never printed, logged or written anywhere.
static class GitHub
{
    const string Target = "deskisle:github";

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct Credential
    {
        public int Flags, Type;
        public string TargetName, Comment;
        public long LastWritten;
        public int BlobSize;
        public IntPtr Blob;
        public int Persist, AttributeCount;
        public IntPtr Attributes;
        public string TargetAlias, UserName;
    }

    [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CredRead(string target, int type, int flags, out IntPtr credential);
    [DllImport("advapi32.dll")] static extern void CredFree(IntPtr buffer);

    static string Token()
    {
        IntPtr found;
        if (!CredRead(Target, 1, 0, out found)) return null;
        try
        {
            var credential = (Credential)Marshal.PtrToStructure(found, typeof(Credential));
            return credential.BlobSize > 0 ? Marshal.PtrToStringUni(credential.Blob, credential.BlobSize / 2) : null;
        }
        finally { CredFree(found); }
    }

    static int Answer(object value, int code)
    {
        Console.Write(new JavaScriptSerializer().Serialize(value));
        return code;
    }

    public static int Notifications()
    {
        string token = Token();
        if (token == null) return Answer(new { state = "missing" }, 0);
        try
        {
            ServicePointManager.SecurityProtocol |= (SecurityProtocolType)3072;
            var request = (HttpWebRequest)WebRequest.Create("https://api.github.com/notifications?per_page=20");
            request.UserAgent = "deskisle";
            request.Accept = "application/vnd.github+json";
            request.Timeout = 10000;
            // A redirect must not carry the token somewhere else.
            request.AllowAutoRedirect = false;
            request.Headers["Authorization"] = "Bearer " + token.Trim();
            using (var response = request.GetResponse())
            using (var reader = new StreamReader(response.GetResponseStream(), Encoding.UTF8))
            {
                var list = new JavaScriptSerializer { MaxJsonLength = int.MaxValue }.Deserialize<List<Dictionary<string, object>>>(reader.ReadToEnd());
                var items = list.Select(entry =>
                {
                    var subject = (Dictionary<string, object>)entry["subject"];
                    var repository = (Dictionary<string, object>)entry["repository"];
                    return new { title = subject["title"], repository = repository["full_name"], url = subject["url"] };
                }).ToList();
                return Answer(new { state = "ok", items }, 0);
            }
        }
        catch (WebException problem)
        {
            var response = problem.Response as HttpWebResponse;
            bool isRefused = response != null && ((int)response.StatusCode == 401 || (int)response.StatusCode == 403);
            return Answer(new { state = isRefused ? "refused" : "failed" }, 0);
        }
        catch (Exception problem)
        {
            Console.Error.WriteLine("github: " + problem.GetType().Name);
            return 1;
        }
    }
}
