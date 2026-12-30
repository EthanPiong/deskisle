using System;
using System.Net;

// The requests the page itself is not allowed to make.
static class Web
{
    static HttpWebRequest Create(string address)
    {
        ServicePointManager.SecurityProtocol |= (SecurityProtocolType)3072;
        var request = (HttpWebRequest)WebRequest.Create(address);
        request.UserAgent = "deskisle";
        request.Timeout = 10000;
        return request;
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
}
