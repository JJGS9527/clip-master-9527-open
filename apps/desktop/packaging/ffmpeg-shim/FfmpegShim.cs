// ffmpeg 转接器（给 .motion 模板的运行脚本用）。
//
// MotionGit 的 .motion 模板运行脚本（film-kit / html-canvas / 各作者自带的 render.mjs）都写死了 `-c:v libx264`，
// 并且直接 spawn('ffmpeg') 从 PATH 找。软件自带的 FFmpeg 是 LGPL 版，没有 libx264（x264 是 GPL）。
// 这个小程序放在 PATH 最前面冒充 ffmpeg：把 libx264 换成 h264_nvenc（有 N 卡）或 libopenh264，
// x264 专有参数换成对应写法，其余参数原样交给真正的 ffmpeg（环境变量 KB_REAL_FFMPEG），标准输入输出直接继承。
//
// 编码器由 KB_H264_ENCODER 决定（软件按本机实测选好再传进来）：h264_nvenc / libopenh264。
// 编译：C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe /nologo /optimize /out:ffmpeg.exe FfmpegShim.cs
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Text;

static class FfmpegShim
{
    static int Main(string[] args)
    {
        // 配置先看环境变量，再看 exe 旁边的 ffmpeg.shim.txt（MotionGit 官方助手起子进程时只透传 PATH / TEMP 这几个变量，
        // 自定义环境变量会被滤掉，所以软件把配置写成文件放在转接器旁边）
        string real = Environment.GetEnvironmentVariable("KB_REAL_FFMPEG");
        string enc = Environment.GetEnvironmentVariable("KB_H264_ENCODER");
        try
        {
            string dir = System.IO.Path.GetDirectoryName(System.Reflection.Assembly.GetExecutingAssembly().Location);
            string cfg = System.IO.Path.Combine(dir, "ffmpeg.shim.txt");
            if (System.IO.File.Exists(cfg))
            {
                foreach (string raw in System.IO.File.ReadAllLines(cfg, Encoding.UTF8))
                {
                    string line = raw.Trim();
                    int eq = line.IndexOf('=');
                    if (eq <= 0) continue;
                    string k = line.Substring(0, eq).Trim(), v = line.Substring(eq + 1).Trim();
                    if (k == "real" && string.IsNullOrEmpty(real)) real = v;
                    if (k == "encoder" && string.IsNullOrEmpty(enc)) enc = v;
                }
            }
        }
        catch { }
        if (string.IsNullOrEmpty(real) || !System.IO.File.Exists(real))
        {
            Console.Error.WriteLine("ffmpeg shim: real ffmpeg not configured (KB_REAL_FFMPEG / ffmpeg.shim.txt)");
            return 127;
        }
        if (enc != "h264_nvenc") enc = "libopenh264";
        List<string> outArgs = Rewrite(args, enc);
        var psi = new ProcessStartInfo(real, Join(outArgs));
        psi.UseShellExecute = false;
        try
        {
            using (Process p = Process.Start(psi))
            {
                p.WaitForExit();
                return p.ExitCode;
            }
        }
        catch (Exception e)
        {
            Console.Error.WriteLine("ffmpeg shim: " + e.Message);
            return 126;
        }
    }

    static bool IsVideoCodecFlag(string a)
    {
        return a == "-c:v" || a == "-vcodec" || a == "-codec:v" || a == "-c:v:0";
    }

    /// <summary>只在输出编码器是 libx264 时改写：去掉 x264 专有参数，crf 换成对应的质量参数</summary>
    static List<string> Rewrite(string[] args, string enc)
    {
        bool x264 = false;
        for (int i = 0; i + 1 < args.Length; i++)
            if (IsVideoCodecFlag(args[i]) && args[i + 1] == "libx264") x264 = true;
        var list = new List<string>(args);
        if (!x264) return list;
        var res = new List<string>();
        string crf = null;
        bool hasBitrate = false;
        for (int i = 0; i < list.Count; i++)
        {
            string a = list[i];
            string next = i + 1 < list.Count ? list[i + 1] : null;
            if (IsVideoCodecFlag(a) && next == "libx264") { res.Add(a); res.Add(enc); i++; continue; }
            if ((a == "-crf" || a == "-crf:v") && next != null) { crf = next; i++; continue; }
            if ((a == "-preset" || a == "-preset:v") && next != null) { i++; continue; }
            if ((a == "-tune" || a == "-tune:v" || a == "-x264-params" || a == "-x264opts" || a == "-profile:v" || a == "-level" || a == "-level:v") && next != null) { i++; continue; }
            if (a == "-b:v") hasBitrate = true;
            res.Add(a);
        }
        // 质量参数插在输出文件（最后一个参数）前面
        var extra = new List<string>();
        double q;
        if (!double.TryParse(crf ?? "", NumberStyles.Float, CultureInfo.InvariantCulture, out q)) q = 18;
        if (enc == "h264_nvenc")
        {
            extra.AddRange(new[] { "-preset", "p5", "-tune", "hq", "-rc", "vbr", "-cq", ((int)Math.Round(q + 1)).ToString(CultureInfo.InvariantCulture) });
            if (!hasBitrate) extra.AddRange(new[] { "-b:v", "0" });
        }
        else if (!hasBitrate)
        {
            // openh264 没有 crf：按 crf 粗估码率（crf 14 ≈ 24M、18 ≈ 16M、23 ≈ 8M，1080p）
            int mbps = q <= 14 ? 24 : q <= 18 ? 16 : q <= 23 ? 8 : 5;
            extra.AddRange(new[] { "-b:v", mbps + "M", "-maxrate", (mbps * 2) + "M" });
        }
        int at = Math.Max(0, res.Count - 1);
        res.InsertRange(at, extra);
        return res;
    }

    /// <summary>Windows 命令行转义（CommandLineToArgvW 规则）</summary>
    static string Join(List<string> args)
    {
        var sb = new StringBuilder();
        foreach (string a in args)
        {
            if (sb.Length > 0) sb.Append(' ');
            sb.Append(Quote(a));
        }
        return sb.ToString();
    }

    static string Quote(string a)
    {
        if (a.Length > 0 && a.IndexOfAny(new[] { ' ', '\t', '"', '\n', '\v' }) < 0) return a;
        var sb = new StringBuilder("\"");
        int slashes = 0;
        foreach (char c in a)
        {
            if (c == '\\') { slashes++; continue; }
            if (c == '"') { sb.Append('\\', slashes * 2 + 1); sb.Append('"'); }
            else { sb.Append('\\', slashes); sb.Append(c); }
            slashes = 0;
        }
        sb.Append('\\', slashes * 2);
        sb.Append('"');
        return sb.ToString();
    }
}
