using System;
using System.IO;
using System.Text;
using System.Diagnostics;
using System.Threading;
using System.Windows.Forms;
using System.Drawing;
using System.Security.Cryptography;

internal sealed class ProgressWindow : Form {
    private Label status;
    internal ProgressWindow(string title) {
        Text=title;
        StartPosition=FormStartPosition.CenterScreen;
        FormBorderStyle=FormBorderStyle.FixedDialog;
        ClientSize=new Size(480,110);
        ControlBox=false;
        ShowIcon=false;
        Font=new Font("Microsoft YaHei UI",10F);
        status=new Label { Left=24,Top=24,Width=430,Height=34 };
        Controls.Add(status);
        Controls.Add(new ProgressBar {Left=24,Top=68,Width=430,Height=9,Style=ProgressBarStyle.Marquee});
    }
    internal void Report(string message) {
        status.Text=message;
        if (!Visible) Show();
        Application.DoEvents();
    }
}
internal static class Program {
    private static readonly string title="剪辑高手9527"+(ReleaseKey.Edition=="open"?"开源版":"专业版")+" · 增量更新";
    private static string Pick(string filter, string title, string initial, bool folders) {
        using (var dlg=new OpenFileDialog { Filter=filter, Title=title, InitialDirectory=initial, RestoreDirectory=true, CheckFileExists=!folders }) {
            if (folders) dlg.FileName=ReleaseKey.Product+".exe";
            return dlg.ShowDialog()==DialogResult.OK ? Path.GetFullPath(dlg.FileName) : null;
        }
    }
    private static void WaitForEditor(string exe, int pid) {
        Process parent;
        try { parent=Process.GetProcessById(pid); }
        catch (ArgumentException) { return; }
        using (parent) {
            string actual;
            try { actual=parent.MainModule.FileName; }
            catch (InvalidOperationException) { if (parent.HasExited) return; throw; }
            Guard.Check(String.Equals(exe,actual,StringComparison.OrdinalIgnoreCase),"更新请求来源无效。");
            Guard.Check(parent.WaitForExit(120000),"编辑器没有退出，未修改程序。");
        }
        Thread.Sleep(1200);
    }
    private static void Run(string[] args, ProgressWindow progress) {
        string start=AppDomain.CurrentDomain.BaseDirectory;
        bool automated=(args.Length==4 || args.Length==5) && args[0]=="--apply";
        string root,patch=null;
        if (automated) {
            root=Path.GetFullPath(args[1]);
            patch=Path.GetFullPath(args[2]);
        } else {
            Guard.Check(args.Length==0,"请直接双击更新工具。");
            if (File.Exists(Path.Combine(start,ReleaseKey.Product+".exe")) || Directory.Exists(Path.Combine(start,".clipmaster-update"))) root=start;
            else {
                string selected=Pick(ReleaseKey.Product+"|"+ReleaseKey.Product+".exe","选择待升级文件夹里的 "+ReleaseKey.Product+".exe",start,true);
                if (selected==null) return;
                Guard.Check(String.Equals(Path.GetFileName(selected),ReleaseKey.Product+".exe",StringComparison.OrdinalIgnoreCase),"请选择正确的主程序。");
                root=Path.GetDirectoryName(selected);
            }
        }
        var tx=new Transaction(root,progress.Report);
        if (automated && args.Length==5) tx.UserData=args[4];
        string suffix;
        using (var hash=SHA256.Create()) suffix=Guard.Hex(hash.ComputeHash(Encoding.UTF8.GetBytes(tx.Exe.ToUpperInvariant())));
        using (var mutex=new Mutex(false,@"Local\ClipMasterUpdate-"+suffix)) {
            try { Guard.Check(mutex.WaitOne(0),"已有更新工具在运行。"); }
            catch (AbandonedMutexException) {}
            if (automated) {
                progress.Report("正在等待编辑器完全退出…");
                WaitForEditor(tx.Exe,Int32.Parse(args[3]));
            }
            if (tx.Recover()) {
                progress.Hide();
                MessageBox.Show("检测到上次更新中断，已恢复上一版本。请重新开始更新。",title,MessageBoxButtons.OK,MessageBoxIcon.Information);
                return;
            }
            if (!automated) {
                patch=Pick("剪辑高手增量包 (*.kbu)|*.kbu","选择下载好的 .kbu 增量包",start,false);
                if (patch==null) return;
            }
            progress.Report("正在核验更新签名和文件完整性…");
            using (var stream=File.OpenRead(patch)) {
                Package pkg=Package.Read(stream,false);
                if (!automated) {
                    progress.Hide();
                    if (MessageBox.Show("将从 "+pkg.Info.from+" 更新至 "+pkg.Info.version+"。\n"+tx.Root+
                        "\n\n"+pkg.Info.notes+"\n\n请保存工程并退出软件。现在开始更新？",title,
                        MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes) return;
                }
                tx.Apply(pkg);
            }
        }
    }
    [STAThread]
    private static int Main(string[] args) {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try {
            using (var progress=new ProgressWindow(title)) Run(args,progress);
            return 0;
        } catch (Exception e) {
            MessageBox.Show(e.Message,title,MessageBoxButtons.OK,MessageBoxIcon.Warning);
            return 1;
        }
    }
}
