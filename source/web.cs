using System;
using System.Net;
using System.Threading;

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
    static int Status(string address)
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
            // It runs on its own thread, where anything uncaught would end the program.
            catch (Exception) { }
        }
        return status;
    }

    // One process for the whole list, with the addresses asked at the same time.
    public static int Check(string[] addresses)
    {
        var statuses = new int[addresses.Length];
        var threads = new Thread[addresses.Length];
        for (int number = 0; number < addresses.Length; number++)
        {
            int index = number;
            threads[index] = new Thread(() => statuses[index] = Status(addresses[index]));
            threads[index].Start();
        }
        foreach (var thread in threads) thread.Join();
        Console.Write(string.Join(" ", statuses));
        return 0;
    }
}
