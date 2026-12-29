using System;
using System.Diagnostics;
using System.IO;

// Opens a terminal the person can see and close, running Claude Code Remote Control as one account.
static class RemoteControl
{
    public static void Start(string number)
    {
        int account;
        if (!int.TryParse(number, out account) || account < 1 || account > 99) throw new ArgumentException("Not an account number");
        string home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        string projects = Path.Combine(home, "Projects");
        Process.Start(new ProcessStartInfo("cmd.exe", "/k cswap rc " + account)
        {
            UseShellExecute = true,
            WorkingDirectory = Directory.Exists(projects) ? projects : home,
        });
    }
}
