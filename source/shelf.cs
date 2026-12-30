using System;
using System.Collections.Specialized;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

// The clipboard and dragging for the file shelf. Files are only named, never opened, moved or changed.
static class Shelf
{
    // Both need a single-threaded apartment.
    static void Apartment(Action work)
    {
        var thread = new Thread(() => work());
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        thread.Join();
    }

    static string Existing(string encoded)
    {
        string path = Encoding.UTF8.GetString(Convert.FromBase64String(encoded));
        return Path.IsPathRooted(path) && (File.Exists(path) || Directory.Exists(path)) ? path : null;
    }

    // The files that were copied in Explorer.
    public static int Pasted()
    {
        string[] files = new string[0];
        Apartment(() => files = Clipboard.ContainsFileDropList() ? Clipboard.GetFileDropList().Cast<string>().ToArray() : files);
        Console.Write(new JavaScriptSerializer().Serialize(new { files }));
        return 0;
    }

    public static int Copy(string encoded)
    {
        string path = Existing(encoded);
        if (path == null) return 2;
        Apartment(() => Clipboard.SetFileDropList(new StringCollection { path }));
        return 0;
    }

    [DllImport("user32.dll")] static extern void mouse_event(uint flags, int x, int y, uint data, UIntPtr extra);
    const uint LeftDown = 2, LeftUp = 4;

    // Started while the mouse button is still down on the island. Windows only lets a program drag if the button
    // went down on its own window, so a small see-through window under the pointer lets go and presses again.
    public static int Drag(string encoded)
    {
        string path = Existing(encoded);
        if (path == null) return 2;
        Apartment(() =>
        {
            if ((Control.MouseButtons & MouseButtons.Left) == 0) return;
            using (var form = new Form { FormBorderStyle = FormBorderStyle.None, ShowInTaskbar = false, TopMost = true, Opacity = 0.01, StartPosition = FormStartPosition.Manual })
            using (var giveUp = new System.Windows.Forms.Timer { Interval = 2000 })
            {
                form.Load += (sender, unused) => form.SetBounds(Cursor.Position.X - 8, Cursor.Position.Y - 8, 16, 16);
                form.Shown += (sender, unused) =>
                {
                    // Let go meanwhile: pressing now would leave the button stuck down.
                    if ((Control.MouseButtons & MouseButtons.Left) == 0) { form.Close(); return; }
                    mouse_event(LeftUp, 0, 0, 0, UIntPtr.Zero);
                    mouse_event(LeftDown, 0, 0, 0, UIntPtr.Zero);
                    giveUp.Start();
                };
                form.MouseDown += (sender, unused) =>
                {
                    giveUp.Stop();
                    var data = new DataObject();
                    data.SetFileDropList(new StringCollection { path });
                    form.DoDragDrop(data, DragDropEffects.Copy);
                    form.Close();
                };
                // The press went elsewhere: nothing to drag.
                giveUp.Tick += (sender, unused) => form.Close();
                Application.Run(form);
            }
        });
        return 0;
    }
}
