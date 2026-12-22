/**
 * 用户自己的 Chrome（已经登录 YouTube）当素材浏览器：鼠标点、键盘打字、全屏录屏。
 *
 * ## 为什么不用 yt-dlp / 内嵌浏览器
 *
 * - yt-dlp：代理出口 IP 被 YouTube 判成机器人（Sign in to confirm you're not a bot），10 种播放器客户端全拦；
 *   匿名打开观看页也只给 LOGIN_REQUIRED（没有时长、没有预览图）。
 * - 把 Chrome 的 cookies 给 yt-dlp：Chrome 127+ 的 App-Bound 加密，外部程序解不开。
 * - CDP 接管用户的 Chrome：Chrome 136+ 对默认配置目录忽略 --remote-debugging-port。
 * - 在 Electron 里登录 Google：Google 拒绝嵌入式浏览器登录。
 *
 * 用户的 Chrome 本来就登录着、能正常看。所以照人的做法来：开一个新窗口，鼠标点搜索框、键盘打字回车；
 * 要数据就把这一页换成「查看网页源代码」整页复制（登录状态下页面里的 ytInitialData / ytInitialPlayerResponse
 * 有时长、章节、预览雪碧图）；要画面就全屏播放，用 Windows Graphics Capture（ffmpeg gfxcapture）录这个窗口。
 *
 * ## 安全
 *
 * - 键鼠只发给我们自己开的那个窗口：每次按键前助手核对前台窗口是不是它，不是就重新激活一次，还不是就停 ——
 *   不会把 Ctrl+A / Ctrl+C / 打字发到用户别的窗口里。关窗口发 WM_CLOSE 给这个窗口，不按 Ctrl+W。
 * - 剪贴板：复制源码前存一份、用完还原（文字 / HTML / RTF / 图片；资源管理器里复制的文件列表还原不了）。
 * - 字幕：用户开着 YouTube 字幕时录屏前关掉、录完按回去（不改用户自己的观看设置）。
 * - 鼠标：操作完放回原处；之前在前台的窗口重新激活。
 * - 操作期间屏幕和键鼠被占用，渲染进程在调用前给出提示。
 *
 * ## 实现
 *
 * Node 调不了 user32：起一个常驻的 Windows PowerShell，Add-Type 编译一小段 C#（EnumWindows / SetForegroundWindow /
 * SendInput / CopyFromScreen），stdin 一行一条 JSON 命令、stdout 一行一条结果。启动约 3 秒，之后每条命令几毫秒。
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, statSync } from 'node:fs'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app, clipboard, nativeImage } from 'electron'
import { pickProxyEncoder, type VideoEncoderProfile } from './encoderProbe'
import { resolveBinaries } from './ffmpeg'
import { mainError, mainLog } from './fileLog'
import { checkFootage, footageEncodeArgs, trimFootageTo } from './footageCheck'
import { webMediaDir } from './paths'
import { runLogged } from './runLog'
import { webVideoTailGuardSec } from '../shared/webMedia'

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** 左、上、右、下（物理像素） */
type Rect = [number, number, number, number]

// ---------------------------------------------------------------------------
// 常驻的键鼠助手
// ---------------------------------------------------------------------------

/**
 * 助手脚本。C# 部分只用 ASCII（Windows PowerShell 5.1 按 ANSI 读没有 BOM 的脚本，中文注释会吞掉换行）；
 * 落盘时也带 BOM。输入里的非 ASCII 由 Node 转成 \uXXXX 再发，输出里的由 Esc() 转回 \uXXXX。
 */
const HELPER_SCRIPT = String.raw`$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding $false
[Console]::InputEncoding = $utf8
[Console]::OutputEncoding = $utf8
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class KbInput {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] public struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public uint dwFlags; }
  [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] public struct HARDWAREINPUT { public uint uMsg; public ushort wParamL; public ushort wParamH; }
  [StructLayout(LayoutKind.Explicit)] public struct InputUnion { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; [FieldOffset(0)] public HARDWAREINPUT hi; }
  [StructLayout(LayoutKind.Sequential)] public struct INPUT { public uint type; public InputUnion u; }

  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, EnumProc cb, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern int GetWindowTextLengthW(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern void SwitchToThisWindow(IntPtr h, bool alt);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] inputs, int size);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr SendMessageTimeoutW(IntPtr h, uint msg, IntPtr w, IntPtr l, uint flags, uint timeout, out IntPtr result);
  [DllImport("imm32.dll")] static extern IntPtr ImmGetDefaultIMEWnd(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);
  [DllImport("user32.dll")] static extern bool GetMonitorInfoW(IntPtr m, ref MONITORINFO mi);
  [DllImport("user32.dll")] static extern bool PostMessageW(IntPtr h, uint msg, IntPtr w, IntPtr l);

  public static string Init() {
    bool p = false; long t = 0;
    try { p = SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { }
    try { t = SetThreadDpiAwarenessContext(new IntPtr(-4)).ToInt64(); } catch { }
    return "{\"process\":" + (p ? "true" : "false") + ",\"thread\":" + t + "}";
  }

  static string Text(IntPtr h) {
    int n = GetWindowTextLengthW(h);
    var sb = new StringBuilder(Math.Max(1, n + 1));
    GetWindowTextW(h, sb, sb.Capacity);
    return sb.ToString();
  }

  static string Cls(IntPtr h) {
    var sb = new StringBuilder(256);
    GetClassNameW(h, sb, sb.Capacity);
    return sb.ToString();
  }

  public static string Esc(string s) {
    var sb = new StringBuilder();
    foreach (char c in s) {
      if (c == '"' || c == '\\') { sb.Append('\\'); sb.Append(c); }
      else if (c < 0x20 || c > 0x7e) sb.AppendFormat("\\u{0:x4}", (int)c);
      else sb.Append(c);
    }
    return sb.ToString();
  }

  public static string Windows(string exe) {
    var list = new List<string>();
    EnumWindows(delegate (IntPtr h, IntPtr l) {
      if (!IsWindowVisible(h) || Cls(h) != "Chrome_WidgetWin_1") return true;
      string title = Text(h);
      if (title.Length == 0) return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      string name = "";
      try { name = Process.GetProcessById((int)pid).ProcessName; } catch { }
      if (!string.Equals(name, exe, StringComparison.OrdinalIgnoreCase)) return true;
      list.Add("{\"h\":" + h.ToInt64() + ",\"pid\":" + pid + ",\"title\":\"" + Esc(title) + "\"}");
      return true;
    }, IntPtr.Zero);
    return "[" + string.Join(",", list.ToArray()) + "]";
  }

  public static string Info(long hv) {
    IntPtr h = new IntPtr(hv);
    if (!IsWindow(h)) return "{\"alive\":false}";
    RECT r; GetWindowRect(h, out r);
    var mi = new MONITORINFO(); mi.cbSize = Marshal.SizeOf(typeof(MONITORINFO));
    GetMonitorInfoW(MonitorFromWindow(h, 2), ref mi);
    return "{\"alive\":true,\"title\":\"" + Esc(Text(h)) + "\",\"fg\":" + (GetForegroundWindow() == h ? "true" : "false") +
      ",\"min\":" + (IsIconic(h) ? "true" : "false") + ",\"max\":" + (IsZoomed(h) ? "true" : "false") +
      ",\"dpi\":" + GetDpiForWindow(h) +
      ",\"rect\":[" + r.Left + "," + r.Top + "," + r.Right + "," + r.Bottom + "]" +
      ",\"monitor\":[" + mi.rcMonitor.Left + "," + mi.rcMonitor.Top + "," + mi.rcMonitor.Right + "," + mi.rcMonitor.Bottom + "]" +
      ",\"work\":[" + mi.rcWork.Left + "," + mi.rcWork.Top + "," + mi.rcWork.Right + "," + mi.rcWork.Bottom + "]}";
  }

  public static string Children(long hv) {
    var list = new List<string>();
    EnumChildWindows(new IntPtr(hv), delegate (IntPtr h, IntPtr l) {
      if (!IsWindowVisible(h)) return true;
      RECT r; GetWindowRect(h, out r);
      list.Add("{\"h\":" + h.ToInt64() + ",\"cls\":\"" + Esc(Cls(h)) + "\",\"rect\":[" + r.Left + "," + r.Top + "," + r.Right + "," + r.Bottom + "]}");
      return true;
    }, IntPtr.Zero);
    return "[" + string.Join(",", list.ToArray()) + "]";
  }

  public static long Fg() { return GetForegroundWindow().ToInt64(); }

  public static void Guard(long hv) {
    if (GetForegroundWindow() != new IntPtr(hv)) throw new InvalidOperationException("not-foreground");
  }

  public static bool Focus(long hv, bool maximize) {
    IntPtr h = new IntPtr(hv);
    if (!IsWindow(h)) return false;
    if (IsIconic(h)) ShowWindow(h, 9);
    if (maximize && !IsZoomed(h)) ShowWindow(h, 3);
    if (GetForegroundWindow() == h) return true;
    SetForegroundWindow(h);
    Thread.Sleep(60);
    if (GetForegroundWindow() == h) return true;
    uint pid;
    uint fgThread = GetWindowThreadProcessId(GetForegroundWindow(), out pid);
    uint me = GetCurrentThreadId();
    bool attached = fgThread != 0 && fgThread != me && AttachThreadInput(me, fgThread, true);
    BringWindowToTop(h);
    SetForegroundWindow(h);
    if (attached) AttachThreadInput(me, fgThread, false);
    Thread.Sleep(60);
    if (GetForegroundWindow() == h) return true;
    SwitchToThisWindow(h, true);
    Thread.Sleep(150);
    if (GetForegroundWindow() == h) return true;
    ShowWindow(h, 6);
    Thread.Sleep(150);
    ShowWindow(h, maximize ? 3 : 9);
    Thread.Sleep(250);
    return GetForegroundWindow() == h;
  }

  public static bool ImeOff(long hv) {
    IntPtr ime = ImmGetDefaultIMEWnd(new IntPtr(hv));
    if (ime == IntPtr.Zero) return false;
    IntPtr res;
    SendMessageTimeoutW(ime, 0x283, new IntPtr(0x6), IntPtr.Zero, 0x2, 300, out res);
    return true;
  }

  static INPUT Key(ushort vk, ushort scan, uint flags) {
    var i = new INPUT(); i.type = 1;
    i.u.ki.wVk = vk; i.u.ki.wScan = scan; i.u.ki.dwFlags = flags;
    return i;
  }

  static bool Extended(int vk) {
    return (vk >= 0x21 && vk <= 0x28) || vk == 0x2D || vk == 0x2E || vk == 0x5B || vk == 0x5C;
  }

  public static uint Combo(int[] vks) {
    var list = new List<INPUT>();
    foreach (int v in vks) list.Add(Key((ushort)v, 0, Extended(v) ? 1u : 0u));
    for (int i = vks.Length - 1; i >= 0; i--) list.Add(Key((ushort)vks[i], 0, (Extended(vks[i]) ? 1u : 0u) | 2u));
    return SendInput((uint)list.Count, list.ToArray(), Marshal.SizeOf(typeof(INPUT)));
  }

  public static uint Type(string text) {
    uint sent = 0;
    foreach (char c in text) {
      var pair = new INPUT[] { Key(0, c, 4), Key(0, c, 4 | 2) };
      sent += SendInput(2, pair, Marshal.SizeOf(typeof(INPUT)));
      Thread.Sleep(4);
    }
    return sent;
  }

  public static void Move(int x, int y) { SetCursorPos(x, y); }

  public static string Cursor() { POINT p; GetCursorPos(out p); return "[" + p.X + "," + p.Y + "]"; }

  public static void Click(int x, int y, int count) {
    SetCursorPos(x, y);
    Thread.Sleep(40);
    for (int k = 0; k < count; k++) {
      var down = new INPUT(); down.type = 0; down.u.mi.dwFlags = 0x0002;
      var up = new INPUT(); up.type = 0; up.u.mi.dwFlags = 0x0004;
      SendInput(2, new INPUT[] { down, up }, Marshal.SizeOf(typeof(INPUT)));
      Thread.Sleep(70);
    }
  }

  public static string Shot(int x, int y, int w, int h, string path, long quality) {
    using (var bmp = new Bitmap(w, h, PixelFormat.Format24bppRgb)) {
      using (var g = Graphics.FromImage(bmp)) g.CopyFromScreen(x, y, 0, 0, new Size(w, h));
      var codec = Array.Find(ImageCodecInfo.GetImageEncoders(), delegate (ImageCodecInfo e) { return e.MimeType == "image/jpeg"; });
      var ps = new EncoderParameters(1);
      ps.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, quality);
      bmp.Save(path, codec, ps);
    }
    return path;
  }

  public static void Close(long hv) { PostMessageW(new IntPtr(hv), 0x0010, IntPtr.Zero, IntPtr.Zero); }
}
'@
$dpi = [KbInput]::Init()
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  if (-not $line.Trim()) { continue }
  $id = 0
  try {
    $c = $line | ConvertFrom-Json
    $id = [int]$c.id
    $r = switch ([string]$c.op) {
      'ping' { $dpi }
      'windows' { [KbInput]::Windows([string]$c.exe) }
      'info' { [KbInput]::Info([long]$c.h) }
      'children' { [KbInput]::Children([long]$c.h) }
      'fg' { [string][KbInput]::Fg() }
      'cursor' { [KbInput]::Cursor() }
      'focus' { if ([KbInput]::Focus([long]$c.h, [bool]$c.maximize)) { 'true' } else { 'false' } }
      'imeoff' { if ([KbInput]::ImeOff([long]$c.h)) { 'true' } else { 'false' } }
      'combo' { [KbInput]::Guard([long]$c.h); [string][KbInput]::Combo([int[]]$c.vks) }
      'type' { [KbInput]::Guard([long]$c.h); [string][KbInput]::Type([string]$c.text) }
      'click' { [KbInput]::Guard([long]$c.h); [KbInput]::Click([int]$c.x, [int]$c.y, [int]$c.count); 'true' }
      'move' { [KbInput]::Move([int]$c.x, [int]$c.y); 'true' }
      'shot' { '"' + [KbInput]::Esc([KbInput]::Shot([int]$c.x, [int]$c.y, [int]$c.w, [int]$c.hh, [string]$c.path, [long]$c.q)) + '"' }
      'close' { [KbInput]::Close([long]$c.h); 'true' }
      default { throw ('unknown op ' + [string]$c.op) }
    }
    [Console]::Out.WriteLine('{"id":' + $id + ',"ok":true,"r":' + $r + '}')
  } catch {
    [Console]::Out.WriteLine('{"id":' + $id + ',"ok":false,"error":"' + [KbInput]::Esc($_.Exception.Message) + '"}')
  }
  [Console]::Out.Flush()
}
`

const POWERSHELL = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')

type Waiter = { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: NodeJS.Timeout }

class InputHelper {
  private proc: ChildProcessWithoutNullStreams | null = null
  private ready: Promise<void> | null = null
  private buffer = ''
  private seq = 0
  private readonly waiting = new Map<number, Waiter>()
  private quitHooked = false

  private async scriptPath(): Promise<string> {
    const dir = join(app.getPath('userData'), 'tools')
    await mkdir(dir, { recursive: true })
    const hash = createHash('sha1').update(HELPER_SCRIPT).digest('hex').slice(0, 10)
    const path = join(dir, `kb-input-${hash}.ps1`)
    // 每次起助手都重写一遍：执行的一定是这份代码里的脚本
    await writeFile(path, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(HELPER_SCRIPT, 'utf8')]))
    return path
  }

  start(): Promise<void> {
    if (this.ready && this.proc && this.proc.exitCode === null) return this.ready
    const ready = (async () => {
      const script = await this.scriptPath()
      const proc = spawn(POWERSHELL, ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe']
      })
      this.proc = proc
      this.buffer = ''
      proc.stdout.setEncoding('utf8')
      proc.stdout.on('data', (chunk: string) => this.onData(chunk))
      proc.stderr.setEncoding('utf8')
      proc.stderr.on('data', (chunk: string) => mainLog('chrome', 'warn', '键鼠助手 stderr', { text: chunk.slice(0, 400) }))
      proc.on('error', (error) => mainError('chrome', '键鼠助手起不来', error))
      proc.on('exit', (code) => {
        if (this.proc === proc) {
          this.proc = null
          this.ready = null
        }
        for (const [id, waiter] of this.waiting) {
          clearTimeout(waiter.timer)
          waiter.reject(new Error(`键鼠助手退出了（${code ?? '被结束'}）`))
          this.waiting.delete(id)
        }
      })
      if (!this.quitHooked) {
        this.quitHooked = true
        app.once('will-quit', () => this.stop())
      }
      const started = Date.now()
      const pong = await this.send('ping', {}, 45_000)
      mainLog('chrome', 'info', '键鼠助手就绪', { ms: Date.now() - started, dpi: pong })
    })()
    this.ready = ready
    ready.catch(() => this.stop())
    return ready
  }

  async call<T>(op: string, args: Record<string, unknown> = {}, timeoutMs = 10_000): Promise<T> {
    await this.start()
    return (await this.send(op, args, timeoutMs)) as T
  }

  private send(op: string, args: Record<string, unknown>, timeoutMs: number): Promise<unknown> {
    const proc = this.proc
    if (!proc) return Promise.reject(new Error('键鼠助手没起来'))
    const id = ++this.seq
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id)
        reject(new Error(`键鼠助手「${op}」超时`))
      }, timeoutMs)
      this.waiting.set(id, { resolve, reject, timer })
      // 非 ASCII 一律转成 \uXXXX：PowerShell 5.1 读管道的编码靠不住，纯 ASCII 怎么读都对
      const line = JSON.stringify({ id, op, ...args }).replace(/[\u007f-\uffff]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`)
      proc.stdin.write(`${line}\n`)
    })
  }

  private onData(chunk: string): void {
    this.buffer += chunk
    let at = this.buffer.indexOf('\n')
    while (at >= 0) {
      const line = this.buffer.slice(0, at).trim()
      this.buffer = this.buffer.slice(at + 1)
      at = this.buffer.indexOf('\n')
      if (!line) continue
      let msg: { id?: number; ok?: boolean; r?: unknown; error?: string }
      try {
        msg = JSON.parse(line) as typeof msg
      } catch {
        mainLog('chrome', 'debug', '键鼠助手输出', { line: line.slice(0, 200) })
        continue
      }
      if (typeof msg.id !== 'number') continue
      const waiter = this.waiting.get(msg.id)
      if (!waiter) continue
      this.waiting.delete(msg.id)
      clearTimeout(waiter.timer)
      if (msg.ok) waiter.resolve(msg.r)
      else waiter.reject(new Error(msg.error || '键鼠助手报错'))
    }
  }

  stop(): void {
    const proc = this.proc
    this.proc = null
    this.ready = null
    if (!proc) return
    try {
      proc.stdin.end()
      proc.kill()
    } catch {
      // 已经退了
    }
  }
}

const helper = new InputHelper()

// ---------------------------------------------------------------------------
// Chrome 在哪
// ---------------------------------------------------------------------------

let chromeCache: { path: string | null; at: number } | null = null

async function registryChrome(): Promise<string | null> {
  for (const hive of ['HKCU', 'HKLM']) {
    const run = await runLogged('chrome:where', 'reg.exe', ['query', `${hive}\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\chrome.exe`, '/ve'], {
      timeoutMs: 5000,
      failOnNonZero: false
    })
    const hit = /REG_SZ\s+(.+chrome\.exe)/i.exec(run.stdout)?.[1]?.trim().replace(/^"|"$/g, '')
    if (hit && existsSync(hit)) return hit
  }
  return null
}

export async function findChrome(): Promise<string | null> {
  if (process.platform !== 'win32') return null
  if (chromeCache && Date.now() - chromeCache.at < 10 * 60_000) return chromeCache.path
  const env = process.env
  const candidates = [
    env.ProgramFiles && join(env.ProgramFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    env['ProgramFiles(x86)'] && join(env['ProgramFiles(x86)'], 'Google', 'Chrome', 'Application', 'chrome.exe'),
    env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe')
  ].filter((item): item is string => Boolean(item))
  const path = candidates.find((item) => existsSync(item)) ?? (await registryChrome())
  chromeCache = { path, at: Date.now() }
  return path
}

// ---------------------------------------------------------------------------
// 截图像素
// ---------------------------------------------------------------------------

type Pixels = { w: number; h: number; px: Buffer }

/** BGRA 里数满足条件的像素（step 隔几个取一个，大图省时间） */
function countPixels(img: Pixels, test: (r: number, g: number, b: number) => boolean, step = 1): number {
  let n = 0
  for (let y = 0; y < img.h; y += step) {
    for (let x = 0; x < img.w; x += step) {
      const i = (y * img.w + x) * 4
      if (test(img.px[i + 2] ?? 0, img.px[i + 1] ?? 0, img.px[i] ?? 0)) n += 1
    }
  }
  return n
}

/** 最长一段「广告黄」的横线：YouTube 播广告时进度条是黄的（正片是红的） */
function yellowRun(img: Pixels): number {
  let best = 0
  for (let y = 0; y < img.h; y += 1) {
    let run = 0
    for (let x = 0; x < img.w; x += 1) {
      const i = (y * img.w + x) * 4
      const r = img.px[i + 2] ?? 0
      const g = img.px[i + 1] ?? 0
      const b = img.px[i] ?? 0
      if (r > 215 && g > 165 && g < 228 && b < 80) {
        run += 1
        if (run > best) best = run
      } else run = 0
    }
  }
  return best
}

/** 两张同尺寸截图的平均差（0–1），看画面在不在动 */
function meanDiff(a: Pixels, b: Pixels): number {
  if (a.w !== b.w || a.h !== b.h) return 1
  let sum = 0
  let n = 0
  for (let i = 0; i < a.px.length; i += 4 * 9) {
    sum += Math.abs((a.px[i] ?? 0) - (b.px[i] ?? 0)) + Math.abs((a.px[i + 1] ?? 0) - (b.px[i + 1] ?? 0)) + Math.abs((a.px[i + 2] ?? 0) - (b.px[i + 2] ?? 0))
    n += 3
  }
  return n ? sum / n / 255 : 0
}

const white = (r: number, g: number, b: number): boolean => r > 232 && g > 232 && b > 232
/** YouTube 的红（左上角 logo） */
const pureRed = (r: number, g: number, b: number): boolean => r > 190 && g < 90 && b < 90
/** YouTube 进度条已播部分：红（#ff0000）；会员是粉到红的渐变（#ff2791 → #ff0000） */
const barRed = (r: number, g: number, b: number): boolean => r > 185 && g < 95 && b < 175 && r - g > 120

/**
 * 进度条上播放头在哪（0–1）：截图里找「从左边距开始、连着往右」的那一段红色横线（已播部分），
 * 它的右端就是播放头。章节之间有 2–4 像素的缝，允许小断口。
 * 进度条左右边距对称，右端 = 宽度 − 左端。控制条没出来（找不到红线）返回 null。
 */
function playheadFraction(img: Pixels, s: number): number | null {
  const maxStart = Math.round(48 * s)
  const gap = Math.round(7 * s)
  const ends: number[] = []
  let start = -1
  for (let y = 0; y < img.h; y += 1) {
    let x0 = -1
    let x1 = -1
    let miss = 0
    for (let x = 0; x < img.w; x += 1) {
      const i = (y * img.w + x) * 4
      const red = barRed(img.px[i + 2] ?? 0, img.px[i + 1] ?? 0, img.px[i] ?? 0)
      if (x0 < 0) {
        if (red && x <= maxStart) x0 = x
        else if (x > maxStart) break
        continue
      }
      if (red) {
        x1 = x
        miss = 0
      } else if (++miss > gap) break
    }
    if (x0 >= 0 && x1 - x0 >= 2) {
      ends.push(x1)
      start = start < 0 ? x0 : Math.min(start, x0)
    }
  }
  // 进度条只有 3–6 像素粗：满足的行太多说明是画面里一大片红，不是进度条
  if (!ends.length || ends.length > Math.round(14 * s) || start < 0) return null
  ends.sort((a, b) => a - b)
  const end = ends[Math.floor(ends.length / 2)] ?? start
  const right = img.w - start
  if (right - start < img.w * 0.5) return null
  // 播放头圆点（悬停时才出来）会让右端多出一个半径：估出来的位置只会偏晚、不会偏早 —— 对「别录过片尾」是保守的方向
  return Math.max(0, Math.min(1, (end - start) / (right - start)))
}

// ---------------------------------------------------------------------------
// 剪贴板（复制网页源码要借用，用完还原）
// ---------------------------------------------------------------------------

type SavedClipboard = { text: string; html: string; rtf: string; image: Electron.NativeImage | null; empty: boolean }

function saveClipboard(): SavedClipboard {
  const formats = clipboard.availableFormats()
  const image = formats.some((item) => item.startsWith('image/')) ? clipboard.readImage() : null
  return {
    text: clipboard.readText(),
    html: clipboard.readHTML(),
    rtf: clipboard.readRTF(),
    image: image && !image.isEmpty() ? image : null,
    empty: formats.length === 0
  }
}

function restoreClipboard(saved: SavedClipboard): void {
  const data: Electron.Data = {}
  if (saved.text) data.text = saved.text
  if (saved.html) data.html = saved.html
  if (saved.rtf) data.rtf = saved.rtf
  if (saved.image) data.image = saved.image
  if (Object.keys(data).length) clipboard.write(data)
  else clipboard.clear()
}

// ---------------------------------------------------------------------------
// 一个我们自己开的 Chrome 窗口
// ---------------------------------------------------------------------------

type WinRow = { h: number; pid: number; title: string }
type WinInfo = { alive: boolean; title: string; fg: boolean; min: boolean; max: boolean; dpi: number; rect: Rect; monitor: Rect; work: Rect }

const VK: Record<string, number> = {
  ctrl: 0x11,
  shift: 0x10,
  alt: 0x12,
  enter: 0x0d,
  esc: 0x1b,
  tab: 0x09,
  home: 0x24,
  end: 0x23,
  delete: 0x2e,
  space: 0x20,
  left: 0x25,
  right: 0x27,
  a: 0x41,
  c: 0x43,
  f: 0x46,
  j: 0x4a,
  k: 0x4b,
  l: 0x4c,
  '0': 0x30
}

class ChromeWindow {
  constructor(readonly h: number) { }

  info(): Promise<WinInfo> {
    return helper.call<WinInfo>('info', { h: this.h })
  }

  focus(maximize = false): Promise<boolean> {
    return helper.call<boolean>('focus', { h: this.h, maximize })
  }

  /** 按键 / 打字前：前台必须是这个窗口。不是就重新激活一次（用户点走了），还不是就停 */
  private async input<T>(op: string, args: Record<string, unknown>): Promise<T> {
    try {
      return await helper.call<T>(op, { h: this.h, ...args })
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'not-foreground') throw error
      if (!(await this.focus())) throw new Error('Chrome 窗口被切到后台、抢不回前台（用户在操作别的窗口？），已停止键鼠操作')
      await wait(150)
      return helper.call<T>(op, { h: this.h, ...args })
    }
  }

  async keys(...names: string[]): Promise<string> {
    const vks = names.map((name) => VK[name] ?? 0)
    if (vks.some((vk) => !vk)) throw new Error(`不认识的按键：${names.join('+')}`)
    // 单个字母键（YouTube 的 f / c / k 快捷键）：中文输入法开着会被它吃进候选框，先关掉
    if (names.length === 1 && /^[a-z0-9]$/.test(names[0] ?? '')) await this.imeOff()
    return this.input<string>('combo', { vks })
  }

  type(text: string): Promise<string> {
    return this.input<string>('type', { text })
  }

  click(x: number, y: number, count = 1): Promise<boolean> {
    return this.input<boolean>('click', { x: Math.round(x), y: Math.round(y), count })
  }

  async imeOff(): Promise<void> {
    await helper.call('imeoff', { h: this.h }).catch(() => undefined)
  }

  async waitTitle(test: (title: string) => boolean, ms: number): Promise<WinInfo | null> {
    const started = Date.now()
    while (Date.now() - started < ms) {
      const info = await this.info()
      if (!info.alive) throw new Error('Chrome 窗口被关掉了')
      if (test(info.title)) return info
      await wait(250)
    }
    return null
  }

  /** 网页内容区（Chrome_RenderWidgetHostHWND）：不含标签栏、地址栏、书签栏 */
  async content(): Promise<Rect> {
    const kids = await helper.call<Array<{ h: number; cls: string; rect: Rect }>>('children', { h: this.h })
    const area = (rect: Rect): number => Math.max(0, rect[2] - rect[0]) * Math.max(0, rect[3] - rect[1])
    const view = kids.filter((item) => item.cls === 'Chrome_RenderWidgetHostHWND').sort((a, b) => area(b.rect) - area(a.rect))[0]
    if (view) return view.rect
    const info = await this.info()
    return info.rect
  }

  async shot(rect: Rect, name: string): Promise<Pixels> {
    const [left, top, right, bottom] = rect
    const dir = join(webMediaDir(), 'shot')
    await mkdir(dir, { recursive: true })
    const file = join(dir, `chrome_${name}_${process.pid}.jpg`)
    await helper.call('shot', { x: left, y: top, w: Math.max(1, right - left), hh: Math.max(1, bottom - top), path: file, q: 88 }, 15_000)
    const image = nativeImage.createFromPath(file)
    // 字幕按钮 / 进度条这几张留最后一份（判断出错时拿来查，每次覆盖，不攒）
    if (/^(cc_|bar)/.test(name)) await rename(file, join(dir, `last_${name}.jpg`)).catch(() => rm(file, { force: true }).catch(() => undefined))
    else await rm(file, { force: true }).catch(() => undefined)
    const size = image.getSize()
    return { w: size.width, h: size.height, px: image.toBitmap() }
  }

  /** 动一下鼠标让播放器的控制条出来（全屏时整块屏幕都是播放器） */
  async jiggle(monitor: Rect): Promise<void> {
    const x = Math.round((monitor[0] + monitor[2]) / 2)
    const y = Math.round(monitor[1] + (monitor[3] - monitor[1]) * 0.6)
    await helper.call('move', { x, y })
    await wait(90)
    await helper.call('move', { x: x + 5, y: y + 3 })
    await wait(380)
  }

  async waitFullscreen(ms: number): Promise<WinInfo | null> {
    const started = Date.now()
    while (Date.now() - started < ms) {
      const info = await this.info()
      const [l, t, r, b] = info.rect
      const [ml, mt, mr, mb] = info.monitor
      if (l === ml && t === mt && r === mr && b === mb) return info
      await wait(200)
    }
    return null
  }

  /** 换成「查看网页源代码」整页复制出来（登录状态下的页面数据）。复制不全就隔一会儿再复制 */
  async copySource(url: string, mustHave: string): Promise<string> {
    await this.keys('ctrl', 'l')
    await wait(180)
    await this.type(`view-source:${url}`)
    // 地址栏的行内补全可能接上一截历史地址：删掉它再回车
    await this.keys('delete')
    await this.keys('enter')
    if (!(await this.waitTitle((title) => /view-source:/i.test(title), 15_000))) return ''
    const saved = saveClipboard()
    try {
      for (let attempt = 0; attempt < 14; attempt += 1) {
        await wait(attempt ? 900 : 1300)
        clipboard.writeText('')
        await this.keys('ctrl', 'a')
        await wait(150)
        await this.keys('ctrl', 'c')
        await wait(400)
        const text = clipboard.readText()
        if (text.includes(mustHave) && /<\/html>\s*$/i.test(text)) return text
      }
      return ''
    } finally {
      restoreClipboard(saved)
    }
  }

  async close(): Promise<void> {
    await helper.call('close', { h: this.h }).catch(() => undefined)
  }
}

/** 开一个新窗口（用户已经开着的 Chrome 里多一个窗口；没开着就启动它），等它出来 */
async function openWindow(chrome: string, url: string, maximize: boolean): Promise<ChromeWindow> {
  const before = new Set((await helper.call<WinRow[]>('windows', { exe: 'chrome' })).map((item) => item.h))
  // 独立进程：Chrome 没开着时由它启动，不能挂在本软件下面（本软件退出不能把用户的浏览器带走）
  const child = spawn(chrome, ['--new-window', url], { detached: true, stdio: 'ignore', windowsHide: false })
  child.on('error', (error) => mainError('chrome', '启动 Chrome 失败', error, { chrome }))
  child.unref()
  const started = Date.now()
  while (Date.now() - started < 15_000) {
    await wait(250)
    const fresh = (await helper.call<WinRow[]>('windows', { exe: 'chrome' })).filter((item) => !before.has(item.h))
    if (fresh.length) {
      const win = new ChromeWindow(fresh[0]!.h)
      await win.focus(maximize)
      return win
    }
  }
  throw new Error('Chrome 的新窗口 15 秒没出来')
}

// ---------------------------------------------------------------------------
// 排队：键盘鼠标只有一套，同一时间只做一件事
// ---------------------------------------------------------------------------

type Session = { open: (url: string, maximize?: boolean) => Promise<ChromeWindow> }

let queue: Promise<unknown> = Promise.resolve()
let activeLabel = ''

/** 正在用 Chrome 做什么（空 = 没在用） */
export function chromeActivity(): string {
  return activeLabel
}

function exclusive<T>(label: string, job: (session: Session) => Promise<T>): Promise<T> {
  const run = async (): Promise<T> => {
    const chrome = await findChrome()
    if (!chrome) throw new Error('这台电脑上没找到 Chrome')
    activeLabel = label
    const opened: ChromeWindow[] = []
    const started = Date.now()
    const previous = await helper.call<number | string>('fg').catch(() => 0)
    const cursor = await helper.call<[number, number]>('cursor').catch(() => null)
    try {
      return await job({
        open: async (url, maximize = true) => {
          const win = await openWindow(chrome, url, maximize)
          opened.push(win)
          return win
        }
      })
    } finally {
      for (const win of opened) await win.close()
      if (cursor) await helper.call('move', { x: cursor[0], y: cursor[1] }).catch(() => undefined)
      const prev = Number(previous)
      if (prev && !opened.some((win) => win.h === prev)) {
        await wait(250)
        await helper.call('focus', { h: prev, maximize: false }).catch(() => undefined)
      }
      activeLabel = ''
      mainLog('chrome', 'info', `${label}结束`, { ms: Date.now() - started })
    }
  }
  const next = queue.then(run, run)
  queue = next.catch(() => undefined)
  return next
}

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error))

// ---------------------------------------------------------------------------
// YouTube：搜索 / 读页面数据 / 录屏
// ---------------------------------------------------------------------------

/** 标题里有没有这次搜的词（YouTube 结果页标题是「关键词 - YouTube」） */
function titleHasQuery(title: string, query: string): boolean {
  const norm = (text: string): string => text.toLowerCase().replace(/\s+/g, ' ').trim()
  return norm(title).includes(norm(query).slice(0, 12))
}

/**
 * 在用户的 Chrome 里搜 YouTube：打开首页、鼠标点搜索框、键盘输入关键词回车（和人一样），
 * 结果页出来后换成源码整页复制回来（登录状态下的结果，带时长、频道、匹配章节）。
 */
export async function chromeYouTubeSearch(query: string): Promise<{ ok: true; html: string } | { ok: false; message: string }> {
  try {
    return await exclusive('YouTube 搜索', async ({ open }) => {
      const win = await open('https://www.youtube.com/')
      if (!(await win.waitTitle((title) => /YouTube/i.test(title), 20_000))) throw new Error('YouTube 首页 20 秒没打开（网络连不上？）')
      const view = await win.content()
      const scale = Math.max(1, (await win.info()).dpi / 96)
      // 等顶栏画出来：左上角的红色 logo
      let painted = false
      for (let i = 0; i < 40 && !painted; i += 1) {
        const top = await win.shot([view[0], view[1], view[0] + Math.round(320 * scale), view[1] + Math.round(56 * scale)], 'mast')
        painted = countPixels(top, pureRed) > 30
        if (!painted) await wait(300)
      }
      const resultsUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`
      let searched = false
      if (painted) {
        await win.click((view[0] + view[2]) / 2 - 60 * scale, view[1] + 28 * scale)
        await wait(350)
        await win.type(query)
        await wait(250)
        await win.keys('enter')
        searched = Boolean(await win.waitTitle((title) => titleHasQuery(title, query), 15_000))
      }
      if (!searched) {
        // 搜索框没点中（页面布局不一样）：在地址栏输结果页地址，照样是这个登录着的浏览器在搜
        await win.keys('ctrl', 'l')
        await wait(180)
        await win.type(resultsUrl)
        await win.keys('delete')
        await win.keys('enter')
        if (!(await win.waitTitle((title) => titleHasQuery(title, query), 15_000))) throw new Error('搜索结果页 15 秒没出来')
      }
      await wait(1200)
      const html = await win.copySource(resultsUrl, 'ytInitialData')
      if (!html) throw new Error('复制结果页源码没成功')
      mainLog('chrome', 'info', 'YouTube 搜索完成', { query, 方式: searched ? '点搜索框打字' : '地址栏', 源码KB: Math.round(html.length / 1024) })
      return { ok: true as const, html }
    })
  } catch (error) {
    mainLog('chrome', 'warn', 'YouTube 搜索（Chrome）失败', { query, error: errorText(error) })
    return { ok: false, message: errorText(error) }
  }
}

/** 用登录着的 Chrome 打开网页源码整页复制回来（YouTube 观看页：时长、章节、预览雪碧图都在里面） */
export async function chromePageSource(url: string, mustHave: string): Promise<{ ok: true; html: string } | { ok: false; message: string }> {
  try {
    return await exclusive('读网页数据', async ({ open }) => {
      const win = await open('about:blank', false)
      await wait(300)
      const html = await win.copySource(url, mustHave)
      if (!html) throw new Error('复制网页源码没成功（页面没打开或太慢）')
      return { ok: true as const, html }
    })
  } catch (error) {
    mainLog('chrome', 'warn', '读网页源码（Chrome）失败', { url, error: errorText(error) })
    return { ok: false, message: errorText(error) }
  }
}

/** 录屏的实时编码参数（和裁剪共用一套，见 footageCheck.footageEncodeArgs） */
const captureArgs = (profile: VideoEncoderProfile): string[] => footageEncodeArgs(profile)

async function probeVideo(path: string): Promise<{ width: number; height: number; durationSec: number } | null> {
  const { ffprobe } = await resolveBinaries()
  if (!ffprobe) return null
  const run = await runLogged('chrome:probe', ffprobe, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', path], {
    timeoutMs: 20_000,
    failOnNonZero: false
  })
  try {
    const json = JSON.parse(run.stdout) as { streams?: Array<{ width?: number; height?: number }>; format?: { duration?: string } }
    const stream = json.streams?.[0]
    if (!stream?.width || !stream.height) return null
    return { width: stream.width, height: stream.height, durationSec: Number(json.format?.duration ?? 0) || 0 }
  } catch {
    return null
  }
}

/** 录这个窗口 durSec 秒：优先 Windows Graphics Capture（只录这个窗口），不行退回整块屏幕 GDI 截取 */
async function recordWindow(hwnd: number, monitor: Rect, durSec: number, out: string): Promise<string> {
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) throw new Error('录屏要 ffmpeg（设置 → 导出里检查 ffmpeg 路径）')
  const profile = await pickProxyEncoder(1080)
  if (!profile) throw new Error('这台机器上没有能用的视频编码器，录不了屏')
  const target = out.replace(/\.[a-z0-9]+$/i, profile.ext)
  const encode = ['-c:v', profile.codec, ...captureArgs(profile), '-an', ...(profile.ext === '.mp4' ? ['-movflags', '+faststart'] : []), target]
  const scale = "scale=-2:'min(1080,ih)':flags=bicubic,format=yuv420p"
  const attempts: Array<{ name: string; input: string[]; vf: string }> = [
    { name: 'gfxcapture', input: ['-f', 'lavfi', '-i', `gfxcapture=hwnd=${hwnd}:capture_cursor=0:max_framerate=30`], vf: `hwdownload,format=bgra,fps=30,${scale}` },
    {
      name: 'gdigrab',
      input: [
        '-f',
        'gdigrab',
        '-framerate',
        '30',
        '-draw_mouse',
        '0',
        '-offset_x',
        String(monitor[0]),
        '-offset_y',
        String(monitor[1]),
        '-video_size',
        `${monitor[2] - monitor[0]}x${monitor[3] - monitor[1]}`,
        '-i',
        'desktop'
      ],
      vf: `fps=30,${scale}`
    }
  ]
  let last = ''
  for (const attempt of attempts) {
    const run = await runLogged('chrome:record', ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...attempt.input, '-t', durSec.toFixed(2), '-vf', attempt.vf, ...encode], {
      timeoutMs: (durSec + 45) * 1000,
      captureStdout: false,
      data: { 方式: attempt.name, 秒: durSec, 编码: profile.codec }
    })
    if (run.ok && existsSync(target) && statSync(target).size > 4096) return target
    last = `${attempt.name}：${run.stderr.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).pop() || run.spawnError || '没有产出文件'}`
  }
  throw new Error(`录屏失败（${last.slice(0, 200)}）`)
}

/**
 * 黑边在哪：抽 3 帧缩到 320 宽，按列 / 按行取亮度的 90 分位，三帧取最大 —— 一直暗着的列 / 行就是黑边。
 *
 * 不用 ffmpeg 的 cropdetect：软件自带的是 LGPL 构建，没有这个（GPL）滤镜。
 * 用 90 分位而不是最大值：上传者常在黑边里放一个台标（只占这一列的几个百分点），不能因为它就认不出黑边。
 * 只认左右对称 / 上下对称的（播放器和上传者加的 letterbox / pillarbox），暗场景误判出来的不对称裁切不管。
 */
async function detectBars(path: string, size: { width: number; height: number; durationSec: number }): Promise<string> {
  const { ffmpeg } = await resolveBinaries()
  if (!ffmpeg) return ''
  const dir = join(webMediaDir(), 'shot')
  await mkdir(dir, { recursive: true })
  const W = 320
  const colP90 = new Float32Array(W)
  let rowP90: Float32Array | null = null
  let H = 0
  const p90 = (values: number[]): number => {
    values.sort((a, b) => a - b)
    return values[Math.floor(values.length * 0.9)] ?? 0
  }
  for (const [index, at] of [0.2, 0.5, 0.8].entries()) {
    const file = join(dir, `bars_${process.pid}_${index}.png`)
    const run = await runLogged(
      'chrome:bars',
      ffmpeg,
      ['-hide_banner', '-loglevel', 'error', '-y', '-ss', (size.durationSec * at).toFixed(2), '-i', path, '-frames:v', '1', '-vf', `scale=${W}:-2`, file],
      { timeoutMs: 20_000, failOnNonZero: false }
    )
    if (!run.ok || !existsSync(file)) continue
    const image = nativeImage.createFromPath(file)
    await rm(file, { force: true }).catch(() => undefined)
    const { width, height } = image.getSize()
    if (width !== W || !height) continue
    const px = image.toBitmap()
    const luma = (x: number, y: number): number => {
      const i = (y * width + x) * 4
      return 0.114 * (px[i] ?? 0) + 0.587 * (px[i + 1] ?? 0) + 0.299 * (px[i + 2] ?? 0)
    }
    if (!rowP90 || H !== height) {
      H = height
      rowP90 = new Float32Array(height)
    }
    for (let x = 0; x < width; x += 1) {
      const column: number[] = []
      for (let y = 0; y < height; y += 1) column.push(luma(x, y))
      colP90[x] = Math.max(colP90[x] ?? 0, p90(column))
    }
    for (let y = 0; y < height; y += 1) {
      const row: number[] = []
      for (let x = 0; x < width; x += 1) row.push(luma(x, y))
      rowP90[y] = Math.max(rowP90[y] ?? 0, p90(row))
    }
  }
  if (!rowP90 || !H) return ''
  const DARK = 30
  const first = (values: Float32Array): number => values.findIndex((value) => value > DARK)
  const last = (values: Float32Array): number => {
    for (let i = values.length - 1; i >= 0; i -= 1) if ((values[i] ?? 0) > DARK) return i
    return -1
  }
  const left = first(colP90)
  const right = W - 1 - last(colP90)
  const top = first(rowP90)
  const bottom = H - 1 - last(rowP90)
  if (left < 0 || top < 0) return ''
  const sides = left >= W * 0.03 && Math.abs(left - right) <= W * 0.02 && left <= W * 0.3
  const caps = top >= H * 0.03 && Math.abs(top - bottom) <= H * 0.02 && top <= H * 0.3
  if (!sides && !caps) return ''
  const sx = size.width / W
  const sy = size.height / H
  const even = (value: number): number => Math.max(0, Math.round(value / 2) * 2)
  // 往里多收 2 个原始像素：缩小后的边界会糊进一点黑
  const x = sides ? even(left * sx + 2) : 0
  const y = caps ? even(top * sy + 2) : 0
  const w = sides ? even(size.width - x - (right * sx + 2)) : size.width
  const h = caps ? even(size.height - y - (bottom * sy + 2)) : size.height
  return w > 0 && h > 0 ? `crop=${w}:${h}:${x}:${y}` : ''
}

export type YouTubeRecordResult =
  /** startSec：录到的画面大约从视频的第几秒开始（开头几秒的段落没法提前打开，会往后挪一点） */
  | { ok: true; path: string; width: number; height: number; durationSec: number; startSec: number; notes: string[] }
  | { ok: false; message: string }

/**
 * 录播放器从视频里第几秒开始的画面要提前多少秒打开：页面加载、全屏、查广告 / 字幕、等控制条消失，
 * 这些步骤加起来约 8 秒，视频一直在播。录到的起点会有 1–2 秒误差（加载快慢不一样）。
 */
const RECORD_LEAD_SEC = 8

/**
 * 片尾留多少秒不录：YouTube 允许创作者在最后 5–20 秒放「片尾画面」（订阅按钮、推荐视频卡片压在画面上），
 * 放完之后是「下一个视频将在 N 秒后播放」和自动播放 —— 实测录进过推荐卡片和下一条视频的色板。
 * 档位和渲染进程挑段落、主进程 yt-dlp 下一段用的是同一份（shared/webMedia.webVideoTailGuardSec）。
 */
export function youtubeTailGuardSec(total: number): number {
  return webVideoTailGuardSec(total, 'youtube')
}

/** 起点没量准（进度条读不出来、按打开时的 t= 估的）时，录到哪再往前让几秒：估计值通常偏晚 1–3 秒 */
const UNMEASURED_MARGIN_SEC = 3

/** 按 c 之前字幕是开着还是关着；none = 按 c 看不出任何按钮变化（这条视频没有字幕） */
type CaptionToggle = 'was-on' | 'was-off' | 'none'

/**
 * 字幕按钮「白得多（实心）」的那个状态是开还是关。
 *
 * YouTube 改过好几版播放器：红色下划线、实心 / 空心图标……猜错一次就会把用户关着的字幕打开录进去。
 * 所以不写死：默认按实测（2026-10，实心 = 关），每次录完用画面体检核对 ——
 * 画面里录进了字幕、而按钮判断说已经关掉了，说明这一版是反的，翻过来并记到 userData，下次直接用对的。
 */
let filledMeansOn: boolean | null = null
const polarityFile = (): string => join(app.getPath('userData'), 'tools', 'yt-caption-polarity.json')

async function captionPolarity(): Promise<boolean> {
  if (filledMeansOn !== null) return filledMeansOn
  try {
    const raw = JSON.parse(await readFile(polarityFile(), 'utf8')) as { filledMeansOn?: unknown }
    filledMeansOn = typeof raw.filledMeansOn === 'boolean' ? raw.filledMeansOn : false
  } catch {
    filledMeansOn = false
  }
  return filledMeansOn
}

async function learnCaptionPolarity(value: boolean): Promise<void> {
  if (filledMeansOn === value) return
  filledMeansOn = value
  mainLog('chrome', 'info', '字幕按钮的图标含义学到了', { 实心是开: value })
  await mkdir(join(app.getPath('userData'), 'tools'), { recursive: true }).catch(() => undefined)
  await writeFile(polarityFile(), JSON.stringify({ filledMeansOn: value, learnedAt: new Date().toISOString() }), 'utf8').catch(() => undefined)
}

/**
 * 按 c 前后两张控制条截图，找出变化最大的那个按钮宽的窗口 —— 那就是字幕按钮；返回哪张白得多（实心图标）。
 *
 * 以前是整条右下角数白点 + 红点：进度条在缓冲（灰条变长）、清晰度角标（红色 HD）一变，就判反了 ——
 * 实测把本来关着的字幕打开录了进去。现在只看进度条以下的按钮那几行，只认一个按钮宽的局部变化。
 */
function captionToggleOf(a: Pixels, b: Pixels, s: number): 'before-filled' | 'after-filled' | 'none' {
  if (a.w !== b.w || a.h !== b.h) return 'none'
  // 进度条那一行：灰白像素横贯大半个截图宽度的行；按钮在它下面
  let barRow = -1
  let barBest = 0
  for (let y = 0; y < Math.floor(a.h * 0.6); y += 1) {
    let n = 0
    for (let x = 0; x < a.w; x += 1) {
      const i = (y * a.w + x) * 4
      const r = a.px[i + 2] ?? 0
      const g = a.px[i + 1] ?? 0
      const bl = a.px[i] ?? 0
      if (Math.max(r, g, bl) > 110 && Math.max(r, g, bl) - Math.min(r, g, bl) < 40) n += 1
      else if (barRed(r, g, bl)) n += 1
    }
    if (n > barBest) {
      barBest = n
      barRow = y
    }
  }
  const top = barBest > a.w * 0.6 ? Math.min(a.h - 4, barRow + Math.round(6 * s)) : Math.floor(a.h * 0.3)
  const colA = new Float32Array(a.w)
  const colB = new Float32Array(a.w)
  for (let y = top; y < a.h; y += 1) {
    for (let x = 0; x < a.w; x += 1) {
      const i = (y * a.w + x) * 4
      if (white(a.px[i + 2] ?? 0, a.px[i + 1] ?? 0, a.px[i] ?? 0)) colA[x] += 1
      if (white(b.px[i + 2] ?? 0, b.px[i + 1] ?? 0, b.px[i] ?? 0)) colB[x] += 1
    }
  }
  const win = Math.max(8, Math.round(30 * s))
  let best = 0
  for (let x0 = 0; x0 + win <= a.w; x0 += 2) {
    let sum = 0
    for (let x = x0; x < x0 + win; x += 1) sum += (colA[x] ?? 0) - (colB[x] ?? 0)
    if (Math.abs(sum) > Math.abs(best)) best = sum
  }
  // 实心和空心图标差 150–300 个白像素（按 DPI 放大）；差得太少说明按 c 没有改变任何按钮
  if (Math.abs(best) < 60 * s * s) return 'none'
  return best > 0 ? 'before-filled' : 'after-filled'
}

type RecordPlan = {
  startSec: number
  durationSec: number
  total: number
  tailGuard: number
}

/** 一次录屏尝试：打开、全屏、等广告、处理字幕、对准时间、录、恢复字幕、关窗口。返回原始录像路径 */
async function recordOnce(
  videoId: string,
  plan: RecordPlan,
  raw: string,
  notes: string[],
  options: { invertCaptions: boolean }
): Promise<{ file: string; actualStart: number; seconds: number; captions: CaptionToggle; toggle: 'before-filled' | 'after-filled' | 'none'; measured: boolean }> {
  const { startSec, total } = plan
  const from = Math.max(0, Math.floor(startSec - RECORD_LEAD_SEC))
  return exclusive('YouTube 录屏', async ({ open }) => {
    const win = await open(`https://www.youtube.com/watch?v=${videoId}&t=${from}s`)
    const titled = await win.waitTitle((title) => / - YouTube/.test(title) && !/^(\(\d+\)\s*)?YouTube( - |$)/.test(title), 25_000)
    if (!titled) throw new Error('观看页 25 秒没打开（网络？视频已删除？）')
    // 窗口标题 = 视频标题：录之前再核对一次，变了说明这条已经放完、自动播放到了下一条
    const bareTitle = (title: string): string => title.replace(/^\(\d+\)\s*/, '').trim()
    const openedTitle = bareTitle(titled.title)
    await wait(1200)
    await win.imeOff()
    await win.keys('f')
    let full = await win.waitFullscreen(3000)
    if (!full) {
      // 播放器还没准备好时 f 会被吞掉：再按一次
      await wait(800)
      await win.imeOff()
      await win.keys('f')
      full = await win.waitFullscreen(3000)
    }
    if (!full) throw new Error('播放器没进全屏（视频可能放不了：要会员、已下架或地区限制）')
    const monitor = full.monitor
    const width = monitor[2] - monitor[0]
    const height = monitor[3] - monitor[1]
    const s = Math.max(1, full.dpi / 96)
    const bottomBand: Rect = [monitor[0], monitor[1] + Math.round(height * 0.85), monitor[2], monitor[3]]
    const adShowing = async (): Promise<boolean> => {
      await win.jiggle(monitor)
      return yellowRun(await win.shot(bottomBand, 'ad')) >= Math.round(24 * s)
    }
    // 广告：黄色进度条在就等，连续两次看不到才算完
    if (await adShowing()) {
      const adStart = Date.now()
      let clear = 0
      while (clear < 2) {
        if (Date.now() - adStart > 90_000) throw new Error('广告放了 90 秒还没完，换一条')
        await wait(1200)
        clear = (await adShowing()) ? 0 : clear + 1
      }
      notes.push(`等了 ${Math.round((Date.now() - adStart) / 1000)} 秒广告`)
    }
    /**
     * 字幕：按 c 前后各截一次右下角的按钮行，只看变化最大的那个按钮（见 captionToggleOf）。
     * 本来开着 → 现在关了，录完按回去；本来关着（按了反而打开）→ 再按一次关回去。
     * invertCaptions：上一次录出来画面里有字幕（按钮判反了），这次反着来。
     */
    const ccBand: Rect = [monitor[2] - Math.round(460 * s), monitor[3] - Math.round(70 * s), monitor[2] - Math.round(4 * s), monitor[3] - Math.round(4 * s)]
    await win.jiggle(monitor)
    const before = await win.shot(ccBand, 'cc_a')
    await win.keys('c')
    await wait(450)
    await win.jiggle(monitor)
    const after = await win.shot(ccBand, 'cc_b')
    const toggle = captionToggleOf(before, after, s)
    const filledOn = await captionPolarity()
    // 按 c 之前是开着还是关着（按图标含义换算；invert = 上一次按这个判断录出来有字幕，这次反着信）
    let captions: CaptionToggle = toggle === 'none' ? 'none' : (toggle === 'before-filled') === filledOn ? 'was-on' : 'was-off'
    if (options.invertCaptions && captions !== 'none') captions = captions === 'was-on' ? 'was-off' : 'was-on'
    // 现在（按过一次 c）：was-on → 已经关了，录完按回去；was-off → 刚被打开了，马上再按一次关回去
    let restoreCaptions = captions === 'was-on'
    if (captions === 'was-off') await win.keys('c')
    if (captions === 'none' && options.invertCaptions) {
      // 按钮看不出变化、但上次录出来有字幕：现在已经按过一次了，就这样录，录完按回去
      restoreCaptions = true
    } else if (captions === 'none') {
      // 没变化：按回去（万一按钮只是没截到），保持用户原来的状态
      await win.keys('c')
    }
    if (captions === 'was-on') notes.push('录屏前关了 YouTube 字幕（录完已恢复）')
    try {
      /**
       * 对准时间：控制条出来的那一刻截一张，从进度条红线量出播放头在第几秒（知道片长才量得出），
       * 算出「播放到 startSec」是什么时候。离得太近（来不及等控制条消失）就 ← 退 5 秒再量；太远就 l 进 10 秒。
       * 量不出来（找不到进度条）就按打开时的 t= 估计，误差 1–2 秒，靠录完的体检兜底。
       */
      const settleMs = 3800
      const fullBar: Rect = [monitor[0], monitor[3] - Math.round(110 * s), monitor[2], monitor[3] - Math.round(30 * s)]
      let lastInput = Date.now()
      let target = 0
      let measured = false
      // 起点就在片头几秒：按 0 从头放、等到起点再录，本身就是准的（量了也来不及等控制条消失）
      const fromTop = startSec < settleMs / 1000 + 2.5
      if (total > 0 && !fromTop) {
        for (let round = 0; round < 4; round += 1) {
          await win.jiggle(monitor)
          lastInput = Date.now()
          const shotAt = Date.now()
          const fraction = playheadFraction(await win.shot(fullBar, 'bar'), s)
          if (fraction === null) break
          const pos = fraction * total + (Date.now() - shotAt) / 2000
          const at = shotAt + (startSec - pos) * 1000
          const earliest = Date.now() + settleMs
          if (at < earliest - 250) {
            // 来不及（或者已经过了起点）：退回去，按一次退 5 秒
            const presses = Math.min(6, Math.ceil((earliest - at) / 5000 + 0.15))
            for (let k = 0; k < presses; k += 1) {
              await win.keys('left')
              await wait(120)
            }
            await wait(700)
            continue
          }
          if (at > earliest + 25_000) {
            // t= 没生效（从头放了）或者广告之后跳回了开头：往前跳，按一次进 10 秒
            const presses = Math.min(12, Math.floor((at - earliest - 3000) / 10_000))
            for (let k = 0; k < presses; k += 1) {
              await win.keys('l')
              await wait(120)
            }
            await wait(900)
            continue
          }
          target = at
          measured = true
          break
        }
      }
      let actualStart: number
      if (measured) {
        await wait(Math.max(0, target - Date.now()))
        actualStart = startSec
      } else {
        // 没量（片头几秒的段落）或量不出来：段落在开头时按 0 跳回开头、等到起点；否则按打开时的 t= 估计
        const restart = fromTop || (from === 0 && startSec < RECORD_LEAD_SEC)
        if (restart) {
          await win.keys('0')
          lastInput = Date.now()
        }
        const settle = restart ? Math.max(3.8, startSec) : 3.8
        await wait(Math.max(0, Math.round(settle * 1000) - (Date.now() - lastInput)))
        actualStart = restart ? settle : startSec
        if (total && !restart) notes.push('没量到进度条上的播放位置，起点可能差 1–2 秒')
      }
      // 控制条和「按 Esc 退出全屏」提示要已经消失
      const idle = Date.now() - lastInput
      if (idle < settleMs) await wait(settleMs - idle)
      const center: Rect = [monitor[0] + Math.round(width * 0.25), monitor[1] + Math.round(height * 0.25), monitor[0] + Math.round(width * 0.75), monitor[1] + Math.round(height * 0.75)]
      const a = await win.shot(center, 'still_a')
      await wait(500)
      const b = await win.shot(center, 'still_b')
      if (meanDiff(a, b) < 0.002) notes.push('录屏前画面没在动（可能是静止镜头，也可能暂停了）：capture_preview 看一眼')
      if (bareTitle((await win.info()).title) !== openedTitle) throw new Error('准备录的时候这条视频已经放完、自动播放到了下一条（视频太短或起点太靠后）：挑更靠前的时间，或换一条')
      /**
       * 录到哪为止：片长 − 整个片尾区（不是一半 —— 以前只让一半，片尾画面最长 20 秒，正好录进推荐卡片）；
       * 起点是估的（没量到进度条）再往前让几秒：估计值通常偏晚。余量（起点误差的那 0.6–1 秒）也不能越过这条线。
       * 录不到 1 秒就不录：录了也只是一闪，还可能就是片尾。
       */
      const stopAt = total - plan.tailGuard - (measured ? 0 : UNMEASURED_MARGIN_SEC)
      const room = stopAt - actualStart
      if (room < 1) {
        throw new Error(
          `这一段离片尾太近：片长 ${Math.round(total)} 秒，最后 ${Math.round(plan.tailGuard)} 秒是片尾画面 / 推荐卡片区` +
          `${measured ? '' : '（起点没量准，又多让了几秒）'}，从 ${actualStart.toFixed(1)} 秒起录不到 1 秒干净画面：挑更靠前的时间，或换一条`
        )
      }
      const seconds = Math.min(plan.durationSec + (measured ? 0.6 : 1), room)
      const started = Date.now()
      const file = await recordWindow(win.h, monitor, seconds, raw)
      mainLog('chrome', 'info', 'YouTube 录屏完成', { videoId, 起点: actualStart, 秒: seconds, 片长: total, 片尾区: plan.tailGuard, 对准: measured, 字幕按钮: toggle, 判断: captions, ms: Date.now() - started })
      // 录完再核对一次窗口标题：变了 = 录的过程中这条放完、自动播放到了下一条（片长读错了），这段里混着别的视频
      if (bareTitle((await win.info()).title) !== openedTitle) {
        await rm(file, { force: true }).catch(() => undefined)
        throw new Error('录的过程中这条视频放完了、自动播放到了下一条（读到的片长和实际不符），这段不能用：挑更靠前的时间，或换一条')
      }
      if (await adShowing()) throw new Error('AD_DURING_RECORDING')
      return { file, actualStart, seconds, captions, toggle, measured }
    } finally {
      if (restoreCaptions) await win.keys('c').catch(() => undefined)
      await win.keys('esc').catch(() => undefined)
    }
  })
}

/**
 * 在用户的 Chrome 里全屏播放这条 YouTube 视频，录下 [startSec, startSec + durationSec) 这一段的画面（不带声音）。
 *
 * 步骤：新窗口打开 watch?v=…&t=（提前 RECORD_LEAD_SEC 秒）→ 按 f 全屏 → 黄色进度条 = 广告，等它放完 →
 * 字幕开着就按 c 关掉 → 量进度条对准起点 → 等控制条和「按 Esc 退出全屏」提示消失 → 录这个窗口 → 字幕按回去 → 关窗口。
 * 录完体检（footageCheck）：片尾推荐 / 下一条视频 / 黑场 / 空白画面裁掉，录进了字幕就反着处理字幕再录一次，
 * 能用的不够长就报失败（不把别的东西交给时间线）。最后去黑边。
 */
export async function chromeYouTubeRecord(videoId: string, startSec: number, durationSec: number, videoDurationSec = 0): Promise<YouTubeRecordResult> {
  if (!/^[\w-]{11}$/.test(videoId)) return { ok: false, message: '不是 YouTube 视频号' }
  const total = videoDurationSec > 0 ? videoDurationSec : 0
  /**
   * 不知道片长就不录。录屏是实时播放 + 定长录制：不知道片子在哪结束，就没法躲开片尾画面、推荐卡片和自动播放的下一条，
   * 只能指望录完的画面体检 —— 而体检只认得「几乎不动的深色推荐墙」，盖在还在播的画面上的片尾卡片、
   * UP 主自己的片尾都认不出来（这就是以前录进片尾画面的那条路）。调用方（webMedia.youtubeFetch）会先用候选里的时长、
   * 匿名观看页、登录着的 Chrome 读页面数据三种办法拿片长，三种都拿不到才走到这里。
   */
  if (!total) {
    return { ok: false, message: '读不到这条视频的片长（观看页数据拿不到）：不知道片尾在哪，为了不录进片尾画面 / 推荐卡片 / 下一条视频，这条不录。换一条候选' }
  }
  const tailGuard = youtubeTailGuardSec(total)
  const wanted = Math.max(1, Math.min(30, durationSec))
  const notes: string[] = []
  // 段落伸进了片尾那一截：整段往前挪；片子比要的还短就缩短
  let start = Math.max(0, startSec)
  let dur = wanted
  const usable = Math.max(0, total - tailGuard)
  if (usable < 1.5) return { ok: false, message: `这条视频只有 ${Math.round(total)} 秒，躲开片尾 ${Math.round(tailGuard)} 秒之后没有能录的画面：换一条` }
  if (start + dur > usable) {
    const moved = Math.max(0, usable - dur)
    if (moved < start - 0.5) notes.push(`要的段落伸进了片尾 ${Math.round(tailGuard)} 秒（片尾画面 / 推荐卡片区），起点从 ${start.toFixed(1)} 秒挪到 ${moved.toFixed(1)} 秒`)
    start = moved
    dur = Math.min(dur, usable - start)
  }
  const dir = join(webMediaDir(), 'video')
  await mkdir(dir, { recursive: true })
  const tag = `youtube_${videoId}_${Math.round(start * 10)}-${Math.round((start + dur) * 10)}`
  const raw = join(dir, `${tag}.rec.mp4`)
  const plan: RecordPlan = { startSec: start, durationSec: dur, total, tailGuard }
  try {
    let attempt = await recordOnce(videoId, plan, raw, notes, { invertCaptions: false }).catch(async (error: unknown) => {
      // 录的过程中插播了广告：广告完了再录一次
      if (errorText(error) !== 'AD_DURING_RECORDING') throw error
      notes.push('第一次录的时候插播了广告，重录了一次')
      return recordOnce(videoId, plan, raw, notes, { invertCaptions: false })
    })
    let check = await checkFootage(attempt.file, { recording: true, captions: true })
    const clean = (share: number | undefined): boolean => (share ?? 0) < 0.3
    // 用体检结果核对字幕按钮的判断：录出来干净 / 有字幕，反推出「实心」是开还是关，记下来
    // 按钮看得出变化、按判断把字幕关了，画面里却还有字幕 —— 图标含义是反的，翻过来记住
    if (attempt.toggle !== 'none' && !clean(check.captionShare)) await learnCaptionPolarity(!(await captionPolarity()))
    if (!clean(check.captionShare)) {
      // 画面里有字幕：字幕按钮判反了（或者看不出来），反着处理再录一次；第二次也有就照实说
      mainLog('chrome', 'warn', '录屏画面里有 YouTube 字幕，反着处理字幕重录', { videoId, 占比: check.captionShare })
      const retry = await recordOnce(videoId, plan, raw, notes, { invertCaptions: attempt.toggle === 'none' }).catch(() => null)
      if (retry) {
        const second = await checkFootage(retry.file, { recording: true, captions: true })
        attempt = retry
        check = second
        if (!clean(second.captionShare)) notes.push('画面里录进了 YouTube 字幕（两次都没关掉）：放上去后 capture_preview 看一眼，挡事就换一段')
        else notes.push('第一次录进了 YouTube 字幕，已关掉字幕重录')
      } else notes.push('画面里录进了 YouTube 字幕（重录失败）：放上去后 capture_preview 看一眼')
    }
    notes.push(...check.notes)
    const keep = check.keep
    const need = Math.min(1.5, wanted * 0.5)
    if (!keep || keep.toSec - keep.fromSec < need) {
      await rm(attempt.file, { force: true }).catch(() => undefined)
      return {
        ok: false,
        message:
          `录下来的画面里能用的不到 ${need.toFixed(1)} 秒：${check.notes.join('；') || '整段是黑场 / 空白'}。` +
          (check.endscreenAt !== null ? '这一段离片尾太近（视频很短、或起点估晚了）：挑更靠前的时间，或换一条' : '换一个时间点或换一条')
      }
    }
    // 去黑边 + 裁掉坏的那几截，一次编码完成
    const size = await probeVideo(attempt.file)
    const crop = size ? await detectBars(attempt.file, size).catch(() => '') : ''
    const keepAll = keep.fromSec <= 0.05 && keep.toSec >= check.durationSec - 0.05
    let finalPath = join(dir, `${tag}${attempt.file.slice(attempt.file.lastIndexOf('.rec') + 4)}`)
    if (keepAll && !crop) {
      await rm(finalPath, { force: true }).catch(() => undefined)
      await rename(attempt.file, finalPath)
    } else {
      const out = await trimFootageTo(attempt.file, keep, crop, join(dir, tag))
      if (out) {
        finalPath = out.path
        if (crop) notes.push('去掉了播放器两边 / 上下的黑边')
        await rm(attempt.file, { force: true }).catch(() => undefined)
      } else {
        await rm(finalPath, { force: true }).catch(() => undefined)
        await rename(attempt.file, finalPath)
        if (!keepAll) notes.push('要裁掉的坏画面没裁成（编码器不可用），放上去后 capture_preview 看一眼')
      }
    }
    const info = await probeVideo(finalPath)
    const startAt = attempt.actualStart + (keepAll ? 0 : keep.fromSec)
    const length = info?.durationSec || keep.toSec - keep.fromSec
    if (length < dur - 0.5) notes.push(`只录到 ${length.toFixed(1)} 秒能用的画面（要 ${dur.toFixed(1)} 秒）`)
    return {
      ok: true,
      path: finalPath,
      width: info?.width ?? 1920,
      height: info?.height ?? 1080,
      durationSec: length,
      startSec: startAt,
      notes
    }
  } catch (error) {
    await rm(raw, { force: true }).catch(() => undefined)
    mainLog('chrome', 'warn', 'YouTube 录屏失败', { videoId, startSec, error: errorText(error) })
    return { ok: false, message: errorText(error) === 'AD_DURING_RECORDING' ? '两次录屏都赶上了插播广告，换一条或者过一会儿再试' : errorText(error) }
  }
}
