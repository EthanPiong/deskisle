using System;
using System.IO;
using System.Net;
using System.Text;

// The requests the page itself is not allowed to make. Errors never repeat an address, as a calendar address is a secret.
static class Web
{
    const int LargestCalendar = 5 * 1024 * 1024;

    static HttpWebRequest Create(string address)
    {
        ServicePointManager.SecurityProtocol |= (SecurityProtocolType)3072;
        var request = (HttpWebRequest)WebRequest.Create(address);
        request.UserAgent = "deskisle";
        request.Timeout = 10000;
        return request;
    }

    static string Read(HttpWebRequest request, int largest)
    {
        using (var response = request.GetResponse())
        using (var reader = new StreamReader(response.GetResponseStream(), Encoding.UTF8))
        {
            var text = new StringBuilder();
            var part = new char[8192];
            int count;
            while ((count = reader.Read(part, 0, part.Length)) > 0)
            {
                text.Append(part, 0, count);
                if (text.Length > largest) throw new InvalidDataException("answer too large");
            }
            return text.ToString();
        }
    }

    // Only whether the address answers matters, so the body is never read.
    public static int Check(string address)
    {
        int status = 0;
        if (address.StartsWith("http://", StringComparison.Ordinal) || address.StartsWith("https://", StringComparison.Ordinal))
        {
            try
            {
                using (var response = (HttpWebResponse)Create(address).GetResponse()) status = (int)response.StatusCode;
            }
            catch (WebException problem)
            {
                var response = problem.Response as HttpWebResponse;
                if (response != null) status = (int)response.StatusCode;
            }
            catch (UriFormatException) { }
        }
        Console.Write(status);
        return 0;
    }

    // The address is put in this file by hand; it is not part of the project.
    public static int Calendar()
    {
        string file = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "deskisle", "calendar.txt");
        string address = File.Exists(file) ? File.ReadAllText(file).Trim() : "";
        if (!address.StartsWith("https://", StringComparison.Ordinal))
        {
            Console.Write("{\"configured\":false}");
            return 0;
        }
        try
        {
            Console.Write(Read(Create(address), LargestCalendar));
            return 0;
        }
        catch (Exception problem)
        {
            Console.Error.WriteLine("calendar: " + problem.GetType().Name);
            return 1;
        }
    }
}
