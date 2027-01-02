using System;
using System.IO;
using System.Diagnostics;
using System.Threading;
using System.Text;
using System.Collections.Generic;

internal sealed class Transaction {
    internal readonly string Root;
    internal readonly string Exe;
    private readonly string work;
    private readonly Action<string> report;
    private string FileAt(string name) { return Guard.Child(work,name); }
    private string Target(string name) { return Guard.Child(Root,name); }
    internal Transaction(string folder, Action<string> progress) {
        Root=Path.GetFullPath(folder);
        var drive=new DriveInfo(Path.GetPathRoot(Root));
        Guard.Check(drive.DriveType==DriveType.Fixed || drive.DriveType==DriveType.Removable,
            "请把便携版放在本地硬盘或移动硬盘。");
        for (var dir=new DirectoryInfo(Root);dir!=null;dir=dir.Parent) Guard.NoLink(dir.FullName);
        Exe=Target(ReleaseKey.Product+".exe");
        work=Target(".clipmaster-update");
        report=progress;
    }
    private static void Write(string path, byte[] data) {
        using (var s=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None)) {
            s.Write(data,0,data.Length);
            s.Flush(true);
        }
    }
    private static bool Matches(string file, string hash) {
        return hash==null ? !File.Exists(file) && !Directory.Exists(file) : File.Exists(file) && Guard.Hash(file)==hash;
    }
    private void CheckApp(string exeHash,string appHash) {
        Guard.Check(Matches(Exe,exeHash) && Matches(Target("resources/app.asar"),appHash),
            "主程序与补丁要求的版本不符，请检查版本、目录和文件完整性。");
    }
    internal void RequireClosed() {
        foreach (var proc in Process.GetProcessesByName(ReleaseKey.Product)) {
            using (proc) {
                string path;
                try { path=proc.MainModule.FileName; }
                catch (InvalidOperationException) { continue; }
                catch (System.ComponentModel.Win32Exception) {
                    if (proc.HasExited) continue;
                    throw new IOException("有同名程序仍在运行，请先退出。");
                }
                Guard.Check(!String.Equals(path,Exe,StringComparison.OrdinalIgnoreCase),"请保存工程，完全退出当前版本后再更新。");
            }
        }
    }
    private void Preflight(Plan p) {
        RequireClosed();
        CheckApp(p.baseExe,p.baseAsar);
        long needed=64L*1024*1024;
        foreach (var e in p.files) {
            string file=Target(e.path);
            needed+=e.size+4096;
            // A first-time user may have saved the standalone updater beside the old app.
            bool helper=e.path==ReleaseKey.Product+"Updater.exe" && e.before==null && Matches(file,e.after);
            Guard.Check(helper || Matches(file,e.before),"本地文件有变化，未覆盖 "+e.path+"。请备份后使用完整包。");
        }
        Guard.Check(new DriveInfo(Path.GetPathRoot(Root)).AvailableFreeSpace >= needed,
          "磁盘空间不足，请至少预留 "+((needed+1048575)/1048576)+" MB。");
    }
    private void Cleanup(Plan p) {
        for (int i=0;i<p.files.Length;i++) {
            string backup=FileAt(i+".old");
            if (File.Exists(backup)) {
                Guard.Check(Matches(backup,p.files[i].before),"备份被修改，已保留。");
                File.Delete(backup);
            }
            File.Delete(FileAt(i+".new"));
            File.Delete(FileAt(i+".kept"));
        }
        foreach (var file in Directory.GetFiles(work,"live-*")) {
            var name=Path.GetFileName(file);
            if (System.Text.RegularExpressions.Regex.IsMatch(name,@"\Alive-[a-f0-9]{32}\z")) File.Delete(FileAt(name));
        }
        File.Delete(FileAt("pending"));
        File.Delete(FileAt("committed"));
        File.Delete(FileAt("plan.bin"));
        if (Directory.GetFileSystemEntries(work).Length==0) Directory.Delete(work);
    }
    private void Restore(Plan p) {
        RequireClosed();
        report("正在恢复上一版本…");
        for (int i=p.files.Length-1;i>=0;i--) {
            var e=p.files[i];
            string file=Target(e.path), backup=FileAt(i+".old");
            if (File.Exists(backup)) {
                Guard.Check(Matches(backup,e.before),"原文件备份校验失败，已保留备份。");
                if (File.Exists(file)) {
                    Guard.Check(Matches(file,e.after),"检测到外部修改，已保留文件及备份。");
                    File.Delete(file);
                }
                File.Move(backup,file);
            } else if (e.before==null && !File.Exists(FileAt(i+".kept")) && !File.Exists(FileAt(i+".new")) && File.Exists(file)) {
                Guard.Check(Matches(file,e.after),"新文件已被修改，未删除。");
                File.Delete(file);
            }
        }
        CheckApp(p.baseExe,p.baseAsar);
    }
    internal bool Recover() {
        if (!Directory.Exists(work)) return false;
        if (Directory.GetFileSystemEntries(work).Length==0) { Directory.Delete(work); return false; }
        Plan p;
        using (var s=File.OpenRead(FileAt("plan.bin"))) p=Package.Read(s,true).Info;
        bool interrupted=File.Exists(FileAt("pending")) && !File.Exists(FileAt("committed"));
        if (interrupted) Restore(p);
        else if (File.Exists(FileAt("committed"))) CheckApp(p.nextExe,p.nextAsar);
        Cleanup(p);
        return interrupted;
    }
    private void Switch(Plan p) {
        RequireClosed();
        Write(FileAt("pending"),new byte[]{1});
        for (int i=0;i<p.files.Length;i++) {
            var e=p.files[i];
            if (File.Exists(FileAt(i+".kept"))) continue;
            string file=Target(e.path);
            Guard.Check(Matches(file,e.before),"更新期间有文件发生变化，正在恢复。");
            if (e.before!=null) File.Move(file,FileAt(i+".old"));
            if (e.after!=null) {
                Directory.CreateDirectory(Path.GetDirectoryName(file));
                File.Move(FileAt(i+".new"),Target(e.path));
            }
        }
        CheckApp(p.nextExe,p.nextAsar);
    }
    private void StartAndCheck(Plan p) {
        string token=Guid.NewGuid().ToString("N"), marker=FileAt("live-"+token);
        Guard.Check(!File.Exists(marker),"启动标记冲突。");
        string args="--clip-update-health="+token;
        if (!String.IsNullOrEmpty(UserData)) {
            string profile=Path.GetFullPath(UserData).TrimEnd(Path.DirectorySeparatorChar);
            Guard.Check(Directory.Exists(profile) && !profile.Contains("\""),"用户目录无效。");
            args+=" \"--user-data-dir="+profile+"\"";
        }
        var start=new ProcessStartInfo(Exe,args) { UseShellExecute=false, WorkingDirectory=Root };
        using (var proc=Process.Start(start)) {
            Guard.Check(proc!=null,"新版本未能启动。");
            var watch=Stopwatch.StartNew();
            while (!proc.WaitForExit(250) && watch.Elapsed.TotalSeconds<120) {
                if (File.Exists(marker)) {
                    try {
                        if (File.ReadAllText(marker)==p.version+"|"+proc.Id && !proc.WaitForExit(1500)) return;
                    } catch (IOException) {}
                }
            }
            if (!proc.HasExited) {
                proc.CloseMainWindow();
                if (!proc.WaitForExit(5000)) {
                    proc.Kill();
                    proc.WaitForExit(5000);
                }
            }
        }
        Thread.Sleep(1200);
        throw new IOException("新版启动检查未通过。");
    }
    internal string UserData;
    internal void Apply(Package package) {
        var p=package.Info;
        report("正在检查版本、空间和本地文件…");
        Preflight(p);
        Guard.Check(!Directory.Exists(work),"存在未完成的更新，请先恢复。");
        Directory.CreateDirectory(work);
        Write(FileAt("plan.bin"),package.Header);
        bool switched=false;
        try {
            for (int i=0;i<p.files.Length;i++) {
                var e=p.files[i];
                report("正在重建并校验文件  "+(i+1)+" / "+p.files.Length);
                if (e.path==ReleaseKey.Product+"Updater.exe" && e.before==null && Matches(Target(e.path),e.after))
                    Write(FileAt(i+".kept"),new byte[]{1});
                package.Stage(e,Target(e.path),FileAt(i+".new"));
            }
            report("正在切换版本，请勿断电…");
            Switch(p);
            switched=true;
            report("正在启动 "+p.version+"，等待编辑器就绪…");
            StartAndCheck(p);
            Write(FileAt("committed"),new byte[]{1});
        } catch (Exception failure) {
            try {
                if (File.Exists(FileAt("pending"))) Restore(p);
                Cleanup(p);
            } catch (Exception rollback) {
                throw new IOException(failure.Message+"\n恢复未完成，备份已保留。请关闭程序，再次运行更新工具。\n"+rollback.Message);
            }
            throw new IOException(failure.Message+(switched?"\n已恢复上一版本。":"\n已保留原版。"),failure);
        }
        try { Cleanup(p); }
        catch (Exception) { report("更新完成，备份会在下次更新时清理。"); }
    }
}
