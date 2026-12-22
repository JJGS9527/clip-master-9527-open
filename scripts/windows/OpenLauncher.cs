// SPDX-License-Identifier: GPL-3.0-only
// Windows 本地工作目录启动器。应用仍从当前工作目录的源码构建产物启动。
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

[assembly: AssemblyTitle("剪辑高手9527 · 开源版")]
[assembly: AssemblyDescription("启动当前工作目录中的剪辑高手9527开源版")]
[assembly: AssemblyProduct("ClipMaster9527 Open")]
[assembly: AssemblyCopyright("Copyright © 2026 剪辑高手9527")]

internal static class OpenLauncher {
    private const string Title = "剪辑高手9527 · 开源版";
    private static string Quoted(string path) { return "\"" + path + "\""; }

    [STAThread]
    private static int Main(string[] args) {
        bool check = args.Length == 1 && args[0] == "--check";
        try {
            string root = AppDomain.CurrentDomain.BaseDirectory;
            string source = Path.Combine(root, "源码");
            string app = Path.Combine(source, "apps", "desktop");
            string electron = Path.Combine(source, @"node_modules\electron\dist\electron.exe");
            foreach (string file in new string[] { electron, Path.Combine(app, "package.json"),
                Path.Combine(app, @"out\main\index.js"), Path.Combine(app, @"out\renderer\index.html"),
                Path.Combine(app, @"out\main\build-info.json") }) {
                if (!File.Exists(file)) throw new FileNotFoundException("缺少文件\n" + file + "\n\n请先运行工作目录下的「重新构建.cmd」。");
            }
            if (!File.Exists(Path.Combine(app, @"out\preload\index.js")) &&
                !File.Exists(Path.Combine(app, @"out\preload\index.mjs"))) throw new InvalidDataException("请重新构建预加载程序。");
            string scratch = Path.Combine(root, "临时文件", check ? "启动检查" : "运行");
            string profile = check ? Path.Combine(scratch, "profile") : Path.Combine(root, "用户数据");
            string handoff = Path.Combine(scratch, "help-" + Process.GetCurrentProcess().Id + ".txt");
            Directory.CreateDirectory(scratch);
            Directory.CreateDirectory(profile);
            var start = new ProcessStartInfo(electron) {
                UseShellExecute = false,
                WorkingDirectory = app,
                Arguments = Quoted(app) + " " + Quoted("--user-data-dir=" + profile),
                CreateNoWindow = true
            };
            var env = start.EnvironmentVariables;
            foreach (string key in new string[] { "ELECTRON_RUN_AS_NODE", "NODE_OPTIONS", "ELECTRON_RENDERER_URL",
                "FFMPEG_PATH", "FFMPEG_BINARY", "FFPROBE_PATH" }) env.Remove(key);
            foreach (string key in new string[] { "TEMP", "TMP", "TMPDIR" }) env[key] = scratch;
            env["KB_OPEN_LIB_ROOT"] = Path.Combine(root, "库");
            // 不转发外部命令行参数。检查仅使用内置的离线帮助命令和隔离配置。
            if (check) {
                start.WindowStyle = ProcessWindowStyle.Hidden;
                start.Arguments += " --kb-agent help --kb-agent-out " + Quoted(handoff);
            }
            using (var child = Process.Start(start)) {
                if (child == null) throw new InvalidOperationException("无法启动 Electron。");
                if (check) {
                    if (!child.WaitForExit(60000)) return 4;
                    return child.ExitCode == 0 && File.Exists(handoff) && new FileInfo(handoff).Length > 30 ? 0 : 3;
                }
                if (child.WaitForExit(1250) && child.ExitCode != 0)
                    throw new InvalidOperationException("启动异常，退出代码 " + child.ExitCode + "。请检查「用户数据」下的日志。");
            }
            return 0;
        } catch (Exception err) {
            if (!check) MessageBox.Show(err.Message, Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
