/**
 * 测评采集器的 Windows 小助手（常驻 Windows PowerShell + 一段 C#），stdin 一行一条 JSON 命令、stdout 一行一条 JSON 结果：
 *
 * - find：按进程名 / 窗口标题找顶层窗口（含最小化的）
 * - place：还原、摆到指定位置和大小（不抢焦点）；front：拉到前台（键盘输入前用）
 * - rec_start / rec_stop / rec_status：每个窗口一个后台线程，按 fps 用 PrintWindow（PW_RENDERFULLCONTENT，窗口被挡住也拍得到）截图，
 *   存成按时间格编号的 JPEG（拍不到的格子留空，编码时补前一张）；rec_status 报每一路最后拍到哪一格、拍不到的原因
 *   （Windows Graphics Capture 对豆包电脑版这类 Chromium 窗口按窗口录拿不到帧，2026-12-06 实测，所以用逐帧截图）
 * - shot：截一张
 * - uia_list：列出窗口里某类控件（按钮 / 菜单项）的名字和位置；uia_invoke：按名字前缀点一个（Invoke / Expand，不动鼠标）
 * - uia_focus：让某个控件拿到键盘焦点；uia_exists：某个名字的控件在不在
 * - paste：把一段字放进剪贴板、Ctrl+V，再把剪贴板还原；key：发按键（Enter、Ctrl+N…）。按键前核对前台窗口是不是目标窗口，不是就停
 *
 * 只给开发者看的一个脚本，运行时写到临时目录（不随包放 .ps1，免得被杀软当成可疑脚本）。
 */
export const WIN_HELPER_PS1 = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing, System.Windows.Forms, UIAutomationClient, UIAutomationTypes
Add-Type -ReferencedAssemblies System.Drawing @"
using System; using System.Text; using System.Drawing; using System.Drawing.Imaging; using System.IO; using System.Threading;
using System.Collections.Generic; using System.Runtime.InteropServices;
public static class KbWin {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint f);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint f);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  public static List<string> Find(HashSet<uint> pids, string title) {
    var o = new List<string>();
    EnumWindows((h, l) => {
      uint pid; GetWindowThreadProcessId(h, out pid);
      if (pids.Count > 0 && !pids.Contains(pid)) return true;
      var t = new StringBuilder(512); GetWindowText(h, t, 512);
      if (t.Length == 0 || (!IsWindowVisible(h) && !IsIconic(h))) return true;
      if (!string.IsNullOrEmpty(title) && t.ToString().IndexOf(title, StringComparison.OrdinalIgnoreCase) < 0) return true;
      var c = new StringBuilder(256); GetClassName(h, c, 256); RECT r; GetWindowRect(h, out r);
      o.Add(h.ToInt64() + "\t" + pid + "\t" + IsIconic(h) + "\t" + c + "\t" + t + "\t" + r.L + "," + r.T + "," + (r.R - r.L) + "," + (r.B - r.T) + "\t" + IsZoomed(h));
      return true; }, IntPtr.Zero);
    return o;
  }
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  /** 屏幕上的点（物理像素）在不在窗口矩形里（PowerShell 里拿 [ref] 传结构体读不回值，放在 C# 里判） */
  public static bool InWindow(IntPtr h, int x, int y) { RECT r; if (!GetWindowRect(h, out r)) return false; return x >= r.L && x <= r.R && y >= r.T && y <= r.B; }
  public static string RectOf(IntPtr h) { RECT r; if (!GetWindowRect(h, out r)) return ""; return r.L + "," + r.T + "," + r.R + "," + r.B; }
  public static bool Snap(IntPtr h, string path, int maxW, long quality) { return SnapWhy(h, path, maxW, quality) == ""; }
  /** 截一张；拍不到时返回原因（gone 窗口没了 / min 最小化 / hidden 被藏起来 / small 尺寸不对），拍到了返回空串 */
  public static string SnapWhy(IntPtr h, string path, int maxW, long quality, bool recording = false) {
    if (!IsWindow(h)) return "gone";
    if (IsIconic(h)) return "min";
    if (!IsWindowVisible(h)) return "hidden";
    RECT r; if (!GetWindowRect(h, out r)) return "gone"; int w = r.R - r.L, ht = r.B - r.T; if (w < 8 || ht < 8) return "small";
    using (var bmp = new Bitmap(w, ht, PixelFormat.Format32bppArgb)) {
      using (var g = Graphics.FromImage(bmp)) { var hdc = g.GetHdc(); PrintWindow(h, hdc, 2); g.ReleaseHdc(hdc); }
      double fit = recording
        ? Math.Min(1.0, Math.Min(maxW / (double)Math.Max(w, ht), 2160.0 / Math.Min(w, ht)))
        : Math.Min(1.0, maxW / (double)w);
      int ow = Math.Max(2, (int)Math.Round(w * fit)), oh = Math.Max(2, (int)Math.Round(ht * fit));
      if (recording) { ow &= ~1; oh &= ~1; }
      using (var small = new Bitmap(ow, oh)) {
        using (var g2 = Graphics.FromImage(small)) {
          if (recording && fit == 1.0) g2.DrawImageUnscaled(bmp, 0, 0);
          else {
            g2.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
            g2.DrawImage(bmp, 0, 0, ow, oh);
          }
        }
        var enc = Array.Find(ImageCodecInfo.GetImageEncoders(), e => e.MimeType == "image/jpeg");
        var ps = new EncoderParameters(1); ps.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, quality);
        var tmp = path + ".part"; small.Save(tmp, enc, ps); if (File.Exists(path)) File.Delete(path); File.Move(tmp, path);
      }
    }
    return "";
  }
  /*
   * 录制：每个窗口一个线程，帧号 = 开录以来的第几个 1/fps 时间格（f000123.jpg 就是第 123 格）。
   * 一个窗口拍不到（最小化、被藏起来）或者 PrintWindow 卡住（对方界面线程忙），只缺它自己的那几格，另一个窗口照常录；
   * 卡住的线程回来以后直接跳到当前格，不补拍。缺的格子由编码那一步拿前一张补上，两路录屏的时间轴始终对得上。
   * （2026-12-06 实测：两个窗口共用一个线程时，豆包那一路卡住，剪辑软件那一路也跟着停了。）
   * 每一次录制一个代号：停止 = 代号加一，线程发现代号变了就退出（共用一个开关时，上一段没停干净的线程被下一次开录重新放行，接着往上一段的目录里写）。
   */
  static volatile int recGen; static Thread[] recThreads; static System.Diagnostics.Stopwatch recSw; static double recStep;
  static int[] recLast; static int[] recShots; static string[] recWhy; static long[] recBeat;
  public static int RecSlots() { var sw = recSw; return sw == null ? 0 : (int)Math.Floor(sw.Elapsed.TotalMilliseconds / recStep) + 1; }
  public static void RecStart(long[] hwnds, string[] dirs, double fps, int maxW) {
    RecStop(); int gen = recGen; int k = hwnds.Length;
    // 线程只用自己这一次的局部变量：卡住的旧线程回来时，下一次录制已经换了一套数组，不能往新的里写
    double step = 1000.0 / Math.Max(0.2, fps); var last = new int[k]; var shots = new int[k]; var whys = new string[k]; var beat = new long[k]; var threads = new Thread[k];
    var sw = System.Diagnostics.Stopwatch.StartNew();
    recStep = step; recLast = last; recShots = shots; recWhy = whys; recBeat = beat; recThreads = threads; recSw = sw;
    for (int w = 0; w < k; w++) {
      int i = w; last[i] = -1; whys[i] = "";
      var t = new Thread(() => {
        try {
          int n = 0;
          while (recGen == gen) {
            double wait = n * step - sw.Elapsed.TotalMilliseconds; if (wait > 0) Thread.Sleep((int)wait);
            if (recGen != gen) break;
            string why;
            try { why = SnapWhy(new IntPtr(hwnds[i]), Path.Combine(dirs[i], "f" + n.ToString("D6") + ".jpg"), maxW, 94L, true); } catch (Exception e) { why = "err:" + e.Message; }
            if (recGen != gen) break;
            whys[i] = why; beat[i] = sw.ElapsedMilliseconds;
            if (why == "") { last[i] = n; shots[i]++; }
            // 拍慢了（或卡过一阵）就跳到当前格，不追拍
            n = Math.Max(n + 1, (int)Math.Floor(sw.Elapsed.TotalMilliseconds / step));
          }
        } catch { }
      });
      t.IsBackground = true; threads[i] = t; t.Start();
    }
  }
  /** 每个窗口：最后拍到第几格、一共拍到几张、最近一次拍不到的原因、离最近一次拍完过了多少毫秒（卡在 PrintWindow 里时会一直涨） */
  public static string RecStatus() {
    var sw = recSw; var last = recLast; var shots = recShots; var whys = recWhy; var beat = recBeat;
    if (sw == null || last == null) return "";
    long now = sw.ElapsedMilliseconds; var parts = new List<string>();
    for (int i = 0; i < last.Length; i++) parts.Add(last[i] + "|" + shots[i] + "|" + whys[i] + "|" + (now - beat[i]));
    return ((int)Math.Floor(now / recStep) + 1) + ";" + string.Join(";", parts.ToArray());
  }
  /** 停止，返回一共多少格（编码时每一路都补齐到这个数，两路一样长） */
  public static int RecStop() {
    int slots = RecSlots(); recGen++;
    var threads = recThreads; recThreads = null; recSw = null; recLast = null;
    if (threads != null) { foreach (var t in threads) { if (t != null) t.Join(2000); } }
    return slots;
  }
  /** 父进程（剪辑高手9527 主进程）没了就自己退出：被强杀时 stdin 不一定会断，常驻的录制线程会一直往目录里写（2026-12-06 实测） */
  public static void WatchParent(int ppid) {
    if (ppid <= 0) return;
    var t = new Thread(() => {
      while (true) {
        Thread.Sleep(2000);
        bool alive = true;
        try { var p = System.Diagnostics.Process.GetProcessById(ppid); alive = !p.HasExited; } catch { alive = false; }
        if (!alive) { recGen++; Environment.Exit(0); }
      }
    });
    t.IsBackground = true; t.Start();
  }
  public static void Key(byte vk, bool down) { keybd_event(vk, 0, down ? 0u : 2u, UIntPtr.Zero); }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, int dx, int dy, uint data, UIntPtr extra);
  /** 点一下屏幕坐标（物理像素），点完鼠标放回原处 */
  public static void Click(int x, int y) {
    POINT old; GetCursorPos(out old);
    SetCursorPos(x, y); Thread.Sleep(60);
    mouse_event(0x0002, 0, 0, 0, UIntPtr.Zero); Thread.Sleep(40); mouse_event(0x0004, 0, 0, 0, UIntPtr.Zero);
    Thread.Sleep(80); SetCursorPos(old.X, old.Y);
  }
  /*
   * 最小化监视（2026-12-10）：录屏时剪辑高手9527 的窗口偶尔被最小化，原因一直没查到。系统事件 EVENT_SYSTEM_MINIMIZESTART 一来就记一笔：
   * 哪个窗口、什么时候、那一刻前台是谁（进程名、标题）。采集器每 2 秒取一次，马上不抢焦点地还原，并把这一笔写进日志。
   * 钩子要有消息循环：单独一个线程跑 GetMessage；停止时给那个线程发 WM_QUIT。
   */
  public delegate void WinEventProc(IntPtr hook, uint ev, IntPtr hwnd, int idObj, int idChild, uint thread, uint time);
  [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint evMin, uint evMax, IntPtr mod, WinEventProc proc, uint pid, uint tid, uint flags);
  [DllImport("user32.dll")] static extern bool UnhookWinEvent(IntPtr hook);
  [StructLayout(LayoutKind.Sequential)] public struct MSG { public IntPtr h; public uint m; public IntPtr w; public IntPtr l; public uint t; public int x; public int y; }
  [DllImport("user32.dll")] static extern int GetMessage(out MSG msg, IntPtr h, uint a, uint b);
  [DllImport("user32.dll")] static extern bool PostThreadMessage(uint tid, uint msg, IntPtr w, IntPtr l);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  static WinEventProc minProc; static Thread minThread; static uint minTid; static readonly object minLock = new object();
  static HashSet<long> minWatch = new HashSet<long>(); static List<string> minLog = new List<string>();
  static string ProcName(uint pid) { try { return System.Diagnostics.Process.GetProcessById((int)pid).ProcessName; } catch { return "?"; } }
  public static void MinWatch(long[] hwnds) {
    lock (minLock) { minWatch = new HashSet<long>(hwnds); minLog.Clear(); }
    if (minThread != null) return;
    minProc = (hook, ev, hwnd, idObj, idChild, thread, time) => {
      if (idObj != 0) return;
      long h = hwnd.ToInt64();
      lock (minLock) { if (!minWatch.Contains(h)) return; }
      IntPtr fg = GetForegroundWindow(); uint fpid; GetWindowThreadProcessId(fg, out fpid);
      var t = new StringBuilder(256); GetWindowText(fg, t, 256);
      string line = DateTime.UtcNow.ToString("HH:mm:ss.fff") + "\t" + h + "\t" + fg.ToInt64() + "\t" + ProcName(fpid) + "\t" + t.ToString().Replace("\t", " ");
      lock (minLock) { if (minLog.Count < 200) minLog.Add(line); }
    };
    var ready = new ManualResetEvent(false);
    minThread = new Thread(() => {
      minTid = GetCurrentThreadId();
      IntPtr hook = SetWinEventHook(0x0016, 0x0016, IntPtr.Zero, minProc, 0, 0, 0);
      ready.Set();
      MSG m; while (GetMessage(out m, IntPtr.Zero, 0, 0) > 0) { }
      if (hook != IntPtr.Zero) UnhookWinEvent(hook);
    });
    minThread.IsBackground = true; minThread.Start(); ready.WaitOne(3000);
  }
  /** 取走记下的最小化事件（一行一件：时刻 \t 被最小化的窗口 \t 前台窗口 \t 前台进程 \t 前台标题） */
  public static string[] MinTake() { lock (minLock) { var a = minLog.ToArray(); minLog.Clear(); return a; } }
  public static void MinStop() {
    lock (minLock) { minWatch.Clear(); minLog.Clear(); }
    if (minThread != null) { PostThreadMessage(minTid, 0x0012, IntPtr.Zero, IntPtr.Zero); minThread.Join(2000); minThread = null; }
  }
}
"@
[KbWin]::SetProcessDPIAware() | Out-Null
if ($env:KB_HELPER_PARENT) { [KbWin]::WatchParent([int]$env:KB_HELPER_PARENT) }
$A = [System.Windows.Automation.AutomationElement]
function Out-Json($o) { [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress -Depth 6)); [Console]::Out.Flush() }
function Ctl($name) { [System.Windows.Automation.ControlType]::$name }
function Elements($hwnd, $type) {
  $root = $A::FromHandle([IntPtr][long]$hwnd)
  $cond = New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, (Ctl $type))
  return $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, $cond)
}
function FindEl($hwnd, $type, $prefix, $contains, $exact) {
  foreach ($e in (Elements $hwnd $type)) {
    try { $n = $e.Current.Name; if (($exact -and $n -eq $exact) -or ($prefix -and $n.StartsWith($prefix)) -or ($contains -and $n.Contains($contains))) { return $e } } catch {}
  }
  return $null
}
function Front($h) {
  # 最小化的才还原（SW_RESTORE）；本来摆着 / 最大化着的只是显示出来（SW_SHOW），不然最大化的窗口会被还原成小窗
  if ([KbWin]::IsIconic($h)) { [KbWin]::ShowWindow($h, 9) | Out-Null } else { [KbWin]::ShowWindow($h, 5) | Out-Null }
  for ($i = 0; $i -lt 4; $i++) {
    [KbWin]::Key(0x12, $true); [KbWin]::Key(0x12, $false)
    [KbWin]::SetForegroundWindow($h) | Out-Null; Start-Sleep -Milliseconds 150
    if ([KbWin]::GetForegroundWindow() -eq $h) { return $true }
  }
  return $false
}
[Console]::InputEncoding = [Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
Out-Json @{ ready = $true }
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($line -eq $null) { break }
  $id = $null
  try {
    $c = $line | ConvertFrom-Json
    $id = $c.id
    $r = @{ id = $id; ok = $true }
    switch ($c.cmd) {
      'find' {
        $pids = New-Object 'System.Collections.Generic.HashSet[uint32]'
        if ($c.process) { Get-Process -Name $c.process -ErrorAction SilentlyContinue | ForEach-Object { [void]$pids.Add([uint32]$_.Id) } ; if ($pids.Count -eq 0) { $r.windows = @(); break } }
        $r.windows = @([KbWin]::Find($pids, [string]$c.title) | ForEach-Object { $f = $_ -split "\t"; @{ hwnd = [long]$f[0]; pid = [int]$f[1]; min = ($f[2] -eq 'True'); cls = $f[3]; title = $f[4]; rect = $f[5]; max = ($f[6] -eq 'True') } })
      }
      'place' { $h = [IntPtr][long]$c.hwnd; if ([KbWin]::IsIconic($h)) { [KbWin]::ShowWindow($h, 4) | Out-Null; Start-Sleep -Milliseconds 300 }; [KbWin]::ShowWindow($h, 4) | Out-Null; $r.done = [KbWin]::SetWindowPos($h, [IntPtr]::Zero, [int]$c.x, [int]$c.y, [int]$c.w, [int]$c.h, 0x0010 -bor 0x0040) }
      'front' { $r.done = Front ([IntPtr][long]$c.hwnd) }
      'show' { $r.done = [KbWin]::ShowWindow([IntPtr][long]$c.hwnd, [int]$c.state) }
      'shot' { $mw = 1600; if ($c.maxW) { $mw = [int]$c.maxW }; $r.done = [KbWin]::Snap([IntPtr][long]$c.hwnd, [string]$c.path, $mw, 85L) }
      'rec_start' { [KbWin]::RecStart([long[]]@($c.hwnds), [string[]]@($c.dirs), [double]$c.fps, [int]$c.maxW) }
      'rec_stop' { $r.frames = [KbWin]::RecStop() }
      'rec_status' { $r.status = [KbWin]::RecStatus() }
      'uia_list' {
        $items = @()
        foreach ($e in (Elements $c.hwnd $c.type)) { try { $b = $e.Current.BoundingRectangle; $n = $e.Current.Name; if ($n) { $items += @{ name = $n; aid = $e.Current.AutomationId; x = [int]$b.X; y = [int]$b.Y; w = [int]$b.Width; h = [int]$b.Height; off = $e.Current.IsOffscreen } } } catch {} }
        $r.items = $items
      }
      'uia_invoke' {
        # exact：名字完全一样才算（豆包 2.39 起「新工作任务」外面套了个名字同样开头的按钮）
        $e = FindEl $c.hwnd $c.type $c.prefix $c.contains $c.exact
        if (-not $e) { $r.ok = $false; $r.message = "找不到 $($c.type)「$($c.exact)$($c.prefix)$($c.contains)」"; break }
        $p = $null
        if ($e.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$p)) { $p.Invoke(); $r.how = 'invoke' }
        elseif ($e.TryGetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern, [ref]$p)) { $p.Expand(); $r.how = 'expand' }
        elseif ($e.TryGetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern, [ref]$p)) { $p.Select(); $r.how = 'select' }
        else { $r.ok = $false; $r.message = '这个控件点不了' }
        $r.name = $e.Current.Name
      }
      'uia_focus' {
        $e = FindEl $c.hwnd $c.type $c.prefix $c.contains $c.exact
        if (-not $e) { $r.ok = $false; $r.message = "找不到 $($c.type)「$($c.prefix)$($c.contains)」"; break }
        $e.SetFocus(); $r.name = $e.Current.Name
      }
      'uia_exists' { $e = FindEl $c.hwnd $c.type $c.prefix $c.contains; $r.exists = [bool]$e; if ($e) { $r.name = $e.Current.Name } }
      'click_xy' {
        # 点屏幕上的一个点（物理像素）：只在目标窗口拉到前台、并且这个点在它的窗口矩形里时点，点完鼠标放回原处
        $h = [IntPtr][long]$c.hwnd
        # 先拉到前台（最小化着的会还原）再核对位置
        if (-not (Front $h)) { $r.ok = $false; $r.message = '目标窗口拉不到前台，没点'; break }
        Start-Sleep -Milliseconds 300
        if (-not [KbWin]::InWindow($h, [int]$c.x, [int]$c.y)) { $r.ok = $false; $r.message = "这个点 $([int]$c.x),$([int]$c.y) 不在窗口 $([KbWin]::RectOf($h)) 里（或窗口没了）"; break }
        [KbWin]::Click([int]$c.x, [int]$c.y)
      }
      'uia_at' {
        # 中心落在屏幕矩形 [x0,y0]-[x1,y1] 里的所有控件（任意类型）：类型、名字、类名、AutomationId、位置。调试用（找没名字的按钮）
        $root = $A::FromHandle([IntPtr][long]$c.hwnd)
        $items = @()
        foreach ($e in $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)) {
          try {
            $b = $e.Current.BoundingRectangle
            if ($b.IsEmpty) { continue }
            $cx = $b.X + $b.Width / 2; $cy = $b.Y + $b.Height / 2
            if ($cx -lt $c.x0 -or $cx -gt $c.x1 -or $cy -lt $c.y0 -or $cy -gt $c.y1) { continue }
            $items += @{ type = $e.Current.ControlType.ProgrammaticName; name = $e.Current.Name; cls = $e.Current.ClassName; aid = $e.Current.AutomationId; rect = "$([int]$b.X),$([int]$b.Y),$([int]$b.Width)x$([int]$b.Height)"; enabled = $e.Current.IsEnabled }
          } catch {}
        }
        $r.items = $items
      }
      'uia_beside' {
        # 同一行、紧挨在某个按钮右边的那个按钮（豆包的发送 / 停止键没有名字，只能按位置找：在模型按钮右边）；invoke=true 时点它
        $anchor = FindEl $c.hwnd 'Button' $c.prefix $c.contains
        if (-not $anchor) { $r.ok = $false; $r.message = "找不到按钮「$($c.prefix)$($c.contains)」"; break }
        $ab = $anchor.Current.BoundingRectangle; $acy = $ab.Y + $ab.Height / 2; $best = $null; $bd = 1e9
        foreach ($e in (Elements $c.hwnd 'Button')) {
          try {
            $b = $e.Current.BoundingRectangle
            if ($b.IsEmpty) { continue }
            if ([math]::Abs(($b.Y + $b.Height / 2) - $acy) -gt $ab.Height) { continue }
            $dx = $b.X - ($ab.X + $ab.Width)
            if ($dx -lt -2) { continue }
            if ($dx -lt $bd) { $bd = $dx; $best = $e }
          } catch {}
        }
        if (-not $best) { $r.ok = $false; $r.message = '旁边没有按钮'; break }
        $bb = $best.Current.BoundingRectangle
        $r.name = $best.Current.Name; $r.cls = $best.Current.ClassName; $r.enabled = $best.Current.IsEnabled; $r.rect = "$([int]$bb.X),$([int]$bb.Y),$([int]$bb.Width)x$([int]$bb.Height)"
        if ($c.invoke) {
          $p = $null
          if ($best.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$p)) { $p.Invoke(); $r.how = 'invoke' } else { $r.ok = $false; $r.message = '这个按钮点不了' }
        }
      }
      'uia_click' {
        # 按名字找到控件，点它的中心（只在目标窗口在前台时点）
        $h = [IntPtr][long]$c.hwnd
        $e = FindEl $c.hwnd $c.type $c.prefix $c.contains $c.exact
        if (-not $e) { $r.ok = $false; $r.message = "找不到 $($c.type)「$($c.exact)$($c.prefix)$($c.contains)」"; break }
        $b = $e.Current.BoundingRectangle
        if ($b.IsEmpty) { $r.ok = $false; $r.message = '控件不在屏幕上'; break }
        if (-not (Front $h)) { $r.ok = $false; $r.message = '目标窗口拉不到前台，没点'; break }
        [KbWin]::Click([int]($b.X + $b.Width / 2), [int]($b.Y + $b.Height / 2)); $r.name = $e.Current.Name
      }
      'paste' {
        $h = [IntPtr][long]$c.hwnd
        if (-not (Front $h)) { $r.ok = $false; $r.message = '目标窗口拉不到前台，没粘贴'; break }
        # 只备份 / 还原剪贴板里的文字：整个 DataObject 还原（SetDataObject 带 copy）在别的程序延迟提供数据时会卡死（2026-12-06 实测）
        $saved = $null; try { if ([System.Windows.Forms.Clipboard]::ContainsText()) { $saved = [System.Windows.Forms.Clipboard]::GetText() } } catch {}
        [System.Windows.Forms.Clipboard]::SetText([string]$c.text)
        Start-Sleep -Milliseconds 120
        if ([KbWin]::GetForegroundWindow() -ne $h) { $r.ok = $false; $r.message = '前台窗口变了，没粘贴'; break }
        [KbWin]::Key(0x11, $true); [KbWin]::Key(0x56, $true); [KbWin]::Key(0x56, $false); [KbWin]::Key(0x11, $false)
        Start-Sleep -Milliseconds 400
        if ($saved) { try { [System.Windows.Forms.Clipboard]::SetText($saved) } catch {} }
      }
      'key' {
        $h = [IntPtr][long]$c.hwnd
        if (-not (Front $h)) { $r.ok = $false; $r.message = '目标窗口拉不到前台，没按键'; break }
        $mods = @($c.mods | ForEach-Object { [byte]$_ })
        foreach ($m in $mods) { [KbWin]::Key($m, $true) }
        [KbWin]::Key([byte]$c.vk, $true); [KbWin]::Key([byte]$c.vk, $false)
        [array]::Reverse($mods); foreach ($m in $mods) { [KbWin]::Key($m, $false) }
      }
      'minwatch_start' { [KbWin]::MinWatch([long[]]@($c.hwnds)) }
      'minwatch_take' { $r.events = @([KbWin]::MinTake() | ForEach-Object { $f = $_ -split "\t"; @{ at = $f[0]; hwnd = [long]$f[1]; fg = [long]$f[2]; fgProc = $f[3]; fgTitle = $f[4] } }) }
      'minwatch_stop' { [KbWin]::MinStop() }
      'proc_find' {
        # 命令行里带某段字的进程（找豆包起的连接器命令行桥 kb-mcp-stdio.ps1），带上父进程名
        $items = @()
        foreach ($p in (Get-CimInstance Win32_Process -Filter "Name='powershell.exe' OR Name='pwsh.exe'" -ErrorAction SilentlyContinue)) {
          $cmd = [string]$p.CommandLine
          if (-not $cmd.Contains([string]$c.match)) { continue }
          $pn = ''; try { $pn = (Get-Process -Id $p.ParentProcessId -ErrorAction Stop).ProcessName } catch {}
          $items += @{ pid = [int]$p.ProcessId; ppid = [int]$p.ParentProcessId; parent = $pn; cmd = $cmd }
        }
        $r.items = $items
      }
      'proc_path' { $r.paths = @(Get-Process -Name $c.name -ErrorAction SilentlyContinue | ForEach-Object { try { $_.Path } catch { $null } } | Where-Object { $_ } | Sort-Object -Unique) }
      'reg_uninstall' {
        # 卸载信息里名字对得上的程序（找豆包电脑版装在哪）：安装目录、图标、卸载命令
        $items = @()
        foreach ($k in 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall', 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall') {
          foreach ($e in (Get-ChildItem $k -ErrorAction SilentlyContinue)) {
            $p = Get-ItemProperty $e.PSPath -ErrorAction SilentlyContinue
            if ($p -and ([string]$p.DisplayName) -match [string]$c.match) { $items += @{ key = $e.PSChildName; name = [string]$p.DisplayName; icon = [string]$p.DisplayIcon; location = [string]$p.InstallLocation; uninstall = [string]$p.UninstallString } }
          }
        }
        $r.items = $items
      }
      'quit' { Out-Json $r; exit 0 }
      default { $r.ok = $false; $r.message = "不认识的命令 $($c.cmd)" }
    }
    Out-Json $r
  } catch {
    Out-Json @{ id = $id; ok = $false; message = $_.Exception.Message }
  }
}
`
