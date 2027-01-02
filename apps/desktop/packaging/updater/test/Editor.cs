// Simulated editor for a disposable test folder.
using System;
using System.IO;
using System.Diagnostics;
using System.Threading;

internal static class Editor {
    internal static void Main(string[] args) {
        if (File.Exists("start-fails")) return;
        var nonce=args[0].Substring("--clip-update-health=".Length);
        File.WriteAllText(Path.Combine(".clipmaster-update","live-"+nonce),"0.1.9|"+Process.GetCurrentProcess().Id);
        Thread.Sleep(2400);
    }
}
