import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import { mainError, mainLog } from '../fileLog'
import type { McpStdioInfo } from '../../shared/mcp'

/**
 * MCP「命令行方式（stdio）」的桥：给只能填启动命令的客户端用（Claude Desktop、部分国产插件、各家客户端的 stdio 配置），
 * 把它的 stdin / stdout 转成对本机 HTTP 端点的请求。
 *
 * 为什么不用 mcp-remote：它要装 Node.js、还要能连上 npm（国内经常很慢或连不上），剪口播的用户多半没有。
 * 这里用 Windows 自带的 PowerShell 5.1 + .NET Framework（Win10 / Win11 默认都有）：脚本里内嵌一段 C#，
 * 第一次运行时编译成 DLL 缓存在同一个目录，之后直接加载。不需要用户装任何东西。
 *
 * 连接信息（地址 + 令牌）不写进 IDE 配置，而是放在同目录的 connection.json，由软件维护：
 * 换端口、重新生成令牌都不用改 IDE 里的配置。这个文件在用户自己的 AppData 里，
 * 和 IDE 配置文件里明文存令牌是同一个保护级别。
 *
 * 文件都在 userData\mcp\ 下：kb-mcp-stdio.ps1（脚本）、connection.json（连接信息）、kb-mcp-bridge-<hash>.dll（编译缓存）。
 */

/**
 * 桥本体（C# 5：PowerShell 5.1 的 Add-Type 用的是 .NET Framework 自带的编译器，只认 C# 5 —— 不能用 $"" 插值、?.、nameof、out var）。
 *
 * - 每行一条 JSON-RPC 消息，每条都并发转发（导出这种长调用不会挡住后面的 ping / 取消）；
 * - 新版协议（_meta 里带版本）的请求补上 MCP-Protocol-Version / Mcp-Method / Mcp-Name 头；旧版按 initialize 协商出的版本带头；
 * - 服务端用 SSE 回包时逐行转发（进度通知、最终结果），客户端看得到长任务在动；
 * - notifications/cancelled：断开对应的 HTTP 请求（新版的取消），同时把通知照转给服务端（旧版的取消）；
 * - 软件没开 / 接口没开：请求一律回一条说清原因的 JSON-RPC 错误，不让客户端干等。
 */
const BRIDGE_CS = String.raw`using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

public static class KbMcpBridge
{
    static readonly UTF8Encoding Utf8 = new UTF8Encoding(false);
    static readonly object WriteLock = new object();
    static readonly Dictionary<string, CancellationTokenSource> Inflight = new Dictionary<string, CancellationTokenSource>();
    static Stream Out;
    static TextWriter Err;
    static HttpClient Http;
    static string FixedUrl;
    static string FixedToken;
    static string ConnectionFile;
    static volatile string LegacyVersion;
    const int Unreachable = -31001;

    static JavaScriptSerializer Json()
    {
        var json = new JavaScriptSerializer();
        json.MaxJsonLength = int.MaxValue;
        json.RecursionLimit = 1000;
        return json;
    }

    public static int Run(string url, string token, string connectionFile)
    {
        Out = Console.OpenStandardOutput();
        var err = new StreamWriter(Console.OpenStandardError(), Utf8);
        err.AutoFlush = true;
        Err = TextWriter.Synchronized(err);
        FixedUrl = string.IsNullOrEmpty(url) ? null : url;
        FixedToken = string.IsNullOrEmpty(token) ? null : token;
        ConnectionFile = connectionFile;
        ServicePointManager.DefaultConnectionLimit = 64;
        ServicePointManager.Expect100Continue = false;
        var handler = new HttpClientHandler();
        handler.UseProxy = false;
        Http = new HttpClient(handler);
        Http.Timeout = Timeout.InfiniteTimeSpan;
        Err.WriteLine("[kb-mcp] 剪辑高手9527开源版 命令行桥已启动");
        var input = new StreamReader(Console.OpenStandardInput(65536), Utf8);
        string line;
        while ((line = input.ReadLine()) != null)
        {
            var text = line.Trim();
            if (text.Length > 0) Handle(text);
        }
        // 客户端关掉了输入：在跑的请求一律取消（新版协议里断开就是取消）
        lock (Inflight)
        {
            foreach (var cts in new List<CancellationTokenSource>(Inflight.Values)) cts.Cancel();
        }
        return 0;
    }

    static object Field(Dictionary<string, object> map, string key)
    {
        object value;
        return map != null && map.TryGetValue(key, out value) ? value : null;
    }

    static string IdKey(object id)
    {
        return Json().Serialize(id);
    }

    static void Handle(string text)
    {
        Dictionary<string, object> message = null;
        try
        {
            message = Json().DeserializeObject(text) as Dictionary<string, object>;
        }
        catch (Exception)
        {
            message = null;
        }
        if (message == null)
        {
            Write(ErrorJson(null, -32700, "Parse error：不是合法的 JSON-RPC 消息"));
            return;
        }
        var method = Field(message, "method") as string;
        // 客户端发来的响应：服务端从不向客户端发请求，丢掉
        if (method == null) return;
        object id = Field(message, "id");
        bool hasId = message.ContainsKey("id") && id != null;
        var parameters = Field(message, "params") as Dictionary<string, object>;
        if (method == "notifications/cancelled" && parameters != null)
        {
            var requestId = Field(parameters, "requestId");
            if (requestId != null) Cancel(IdKey(requestId));
        }
        var meta = Field(parameters, "_meta") as Dictionary<string, object>;
        var modern = Field(meta, "io.modelcontextprotocol/protocolVersion") as string;
        var name = Field(parameters, method == "resources/read" ? "uri" : "name") as string;
        var cts = new CancellationTokenSource();
        string key = hasId ? IdKey(id) : null;
        if (key != null)
        {
            lock (Inflight) Inflight[key] = cts;
        }
        Task.Run(async () => await Forward(text, id, hasId, method, modern, name, key, cts));
    }

    static void Cancel(string key)
    {
        CancellationTokenSource cts;
        lock (Inflight)
        {
            if (!Inflight.TryGetValue(key, out cts)) return;
            Inflight.Remove(key);
        }
        try { cts.Cancel(); }
        catch (ObjectDisposedException) { /* The reply has already completed. */ }
    }

    static bool Endpoint(out string url, out string token, out string why)
    {
        url = FixedUrl;
        token = FixedToken;
        why = null;
        if (url != null && token != null) return true;
        try
        {
            if (!File.Exists(ConnectionFile))
            {
                why = "没找到连接信息：请在剪辑高手9527开源版「设置 → MCP 接口」里开启 MCP 接口";
                return false;
            }
            var conn = Json().DeserializeObject(File.ReadAllText(ConnectionFile, Utf8)) as Dictionary<string, object>;
            var enabled = Field(conn, "enabled");
            if (!(enabled is bool) || !(bool)enabled)
            {
                why = "剪辑高手9527开源版 的 MCP 接口没有开启（设置 → MCP 接口）";
                return false;
            }
            if (url == null) url = Field(conn, "url") as string;
            if (token == null) token = Field(conn, "token") as string;
            if (string.IsNullOrEmpty(url) || string.IsNullOrEmpty(token))
            {
                why = "连接信息不完整：请在剪辑高手9527开源版「设置 → MCP 接口」里关掉再打开一次";
                return false;
            }
            return true;
        }
        catch (Exception e)
        {
            why = "读不了连接信息（" + ConnectionFile + "）：" + e.Message;
            return false;
        }
    }

    static bool HeaderSafe(string value)
    {
        if (value.Length == 0 || value.Trim() != value) return false;
        if (value.StartsWith("=?base64?") && value.EndsWith("?=")) return false;
        foreach (char c in value)
        {
            if (c < 0x20 || c > 0x7E) return false;
        }
        return true;
    }

    static string HeaderValue(string value)
    {
        return HeaderSafe(value) ? value : "=?base64?" + Convert.ToBase64String(Utf8.GetBytes(value)) + "?=";
    }

    static async Task Forward(string body, object id, bool hasId, string method, string modern, string name, string key, CancellationTokenSource cts)
    {
        string url = null;
        HttpRequestMessage request = null;
        bool replied = false;
        try
        {
            string token;
            string why;
            if (!Endpoint(out url, out token, out why))
            {
                if (hasId) Write(ErrorJson(id, Unreachable, why));
                return;
            }
            request = new HttpRequestMessage(HttpMethod.Post, url);
            // The editor closes idle sockets between user turns. Do not borrow one
            // for a new local tool call or replay an edit whose reply was lost.
            request.Headers.ConnectionClose = true;
            request.Content = new StringContent(body, Utf8, "application/json");
            request.Headers.Accept.ParseAdd("application/json");
            request.Headers.Accept.ParseAdd("text/event-stream");
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            request.Headers.TryAddWithoutValidation("User-Agent", "kb-mcp-stdio/1");
            var version = modern ?? LegacyVersion;
            if (version != null && method != "initialize") request.Headers.TryAddWithoutValidation("MCP-Protocol-Version", version);
            if (modern != null)
            {
                request.Headers.TryAddWithoutValidation("Mcp-Method", method);
                if (name != null) request.Headers.TryAddWithoutValidation("Mcp-Name", HeaderValue(name));
            }
            using (var response = await Http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cts.Token))
            using (cts.Token.Register(() => response.Dispose()))
            {
                if ((int)response.StatusCode == 202 && !hasId) return;
                var type = response.Content.Headers.ContentType == null ? "" : response.Content.Headers.ContentType.MediaType;
                if (type == "text/event-stream")
                {
                    using (var stream = await response.Content.ReadAsStreamAsync())
                    using (var reader = new StreamReader(stream, Utf8))
                    {
                        // An SSE event can span several data: fields. Dispatch the
                        // complete event, then flatten its JSON to one stdio line.
                        var buffer = new StringBuilder();
                        while (true)
                        {
                            var line = await reader.ReadLineAsync();
                            if (cts.IsCancellationRequested) return;
                            if (string.IsNullOrEmpty(line))
                            {
                                if (buffer.Length > 0)
                                {
                                    var data = buffer.ToString().Trim();
                                    buffer.Length = 0;
                                    if (data.Length > 0 && Emit(data, method, id, hasId))
                                    {
                                        replied = true;
                                        return;
                                    }
                                }
                                if (line == null) break;
                                continue;
                            }
                            if (!line.StartsWith("data:", StringComparison.Ordinal)) continue;
                            var start = line.Length > 5 && line[5] == ' ' ? 6 : 5;
                            if (buffer.Length > 0) buffer.Append('\n');
                            buffer.Append(line, start, line.Length - start);
                        }
                    }
                    if (hasId && !cts.IsCancellationRequested)
                        Write(ErrorJson(id, Unreachable, "连接在工具返回结果前中断，操作可能已执行，请先核对工程状态"));
                    return;
                }
                var text = await response.Content.ReadAsStringAsync();
                if (!hasId || cts.IsCancellationRequested) return;
                if (!text.TrimStart().StartsWith("{"))
                {
                    Write(ErrorJson(id, Unreachable, "HTTP " + (int)response.StatusCode + "：" + (text.Length > 200 ? text.Substring(0, 200) : text)));
                    return;
                }
                replied = Emit(text.Trim(), method, id, hasId);
                if (!replied) Write(ErrorJson(id, Unreachable, "工具未返回对应的响应，请核对工程状态"));
            }
        }
        catch (Exception e)
        {
            // 客户端取消了：新版协议规定之后不能再回任何消息
            if (cts.IsCancellationRequested) return;
            if (hasId && !replied) Write(ErrorJson(id, Unreachable, Describe(e, url)));
        }
        finally
        {
            if (request != null) request.Dispose();
            if (key != null)
            {
                lock (Inflight)
                {
                    CancellationTokenSource current;
                    if (Inflight.TryGetValue(key, out current) && current == cts) Inflight.Remove(key);
                }
            }
            cts.Dispose();
        }
    }

    static string Describe(Exception error, string url)
    {
        for (var e = error; e != null; e = e.InnerException)
        {
            var socket = e as SocketException;
            if (socket != null && socket.SocketErrorCode == SocketError.ConnectionRefused)
            {
                return "连不上剪辑高手9527开源版（" + url + "）：软件没有打开，或「设置 → MCP 接口」没有开启";
            }
        }
        var inner = error;
        while (inner.InnerException != null) inner = inner.InnerException;
        return "转发到剪辑高手9527开源版 失败：" + inner.Message;
    }

    /** 服务端回的消息：id 为空的错误（令牌不对之类在校验阶段就拦下的）补上请求 id；initialize 的结果记下协商出的版本 */
    static bool Emit(string text, string method, object id, bool hasId)
    {
        var json = Json();
        var message = json.DeserializeObject(text) as Dictionary<string, object>;
        if (message == null) return false;
        if (text.IndexOf('\n') >= 0 || text.IndexOf('\r') >= 0) text = json.Serialize(message);
        if (message.ContainsKey("method"))
        {
            Write(text);
            return false;
        }
        if (!hasId || !message.ContainsKey("id") ||
            !(message.ContainsKey("result") || message.ContainsKey("error"))) return false;
        if (message["id"] == null)
        {
            message["id"] = id;
            text = json.Serialize(message);
        }
        else if (IdKey(message["id"]) != IdKey(id)) return false;
        if (method == "initialize")
        {
            var result = Field(message, "result") as Dictionary<string, object>;
            var version = Field(result, "protocolVersion") as string;
            if (version != null) LegacyVersion = version;
        }
        Write(text);
        return true;
    }

    static string ErrorJson(object id, int code, string message)
    {
        var error = new Dictionary<string, object>();
        error["code"] = code;
        error["message"] = message;
        var response = new Dictionary<string, object>();
        response["jsonrpc"] = "2.0";
        response["id"] = id;
        response["error"] = error;
        return Json().Serialize(response);
    }

    static void Write(string json)
    {
        var bytes = Utf8.GetBytes(json.Replace("\r", "").Replace("\n", "") + "\n");
        lock (WriteLock)
        {
            Out.Write(bytes, 0, bytes.Length);
            Out.Flush();
        }
    }
}
`

const BRIDGE_HASH = createHash('sha256').update(BRIDGE_CS).digest('hex').slice(0, 10)
const DLL_NAME = `kb-mcp-bridge-${BRIDGE_HASH}.dll`

/** PowerShell 外壳：编译 / 加载上面的 C#，然后把 stdin / stdout 交给它。不能出现反引号（PowerShell 的转义符）和 ${ */
function bridgePs1(): string {
  return [
    '# 剪辑高手9527开源版 · MCP 命令行桥（stdio <-> 本机 HTTP）',
    '# 由软件自动生成（设置 -> MCP 接口），软件更新时会覆盖，请勿手改。',
    '# 用法：powershell -NoProfile -ExecutionPolicy Bypass -File kb-mcp-stdio.ps1 [-Url <地址> -Token <令牌>]',
    '# 不带参数时从同目录的 connection.json 读地址和令牌（软件开着 MCP 接口时自动维护）。',
    "param([string]$Url = '', [string]$Token = '')",
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    '$here = Split-Path -Parent $MyInvocation.MyCommand.Path',
    `$dll = Join-Path $here '${DLL_NAME}'`,
    "$refs = @('System.Net.Http', 'System.Web.Extensions')",
    "$source = @'",
    BRIDGE_CS.replace(/\r?\n/g, '\r\n').trimEnd(),
    "'@",
    "if (-not ('KbMcpBridge' -as [type])) {",
    '  if (Test-Path -LiteralPath $dll) {',
    '    Add-Type -LiteralPath $dll',
    '  } else {',
    '    try {',
    '      Add-Type -TypeDefinition $source -ReferencedAssemblies $refs -OutputAssembly $dll -OutputType Library',
    '      Add-Type -LiteralPath $dll',
    '    } catch {',
    "      if (-not ('KbMcpBridge' -as [type])) { Add-Type -TypeDefinition $source -ReferencedAssemblies $refs }",
    '    }',
    '  }',
    '}',
    "exit ([KbMcpBridge]::Run($Url, $Token, (Join-Path $here 'connection.json')))",
    ''
  ].join('\r\n')
}

function bridgeDir(): string {
  return join(app.getPath('userData'), 'mcp')
}

/** 客户端配置里填的启动命令（全路径：有的客户端启动子进程时 PATH 不全） */
export function stdioInfo(): McpStdioInfo {
  const systemRoot = process.env.SystemRoot || process.env.windir || 'C:\\Windows'
  const script = join(bridgeDir(), 'kb-mcp-stdio.ps1')
  return {
    command: join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script],
    script
  }
}

/** 写桥脚本（内容没变就不写）并清掉旧版本的编译缓存。开着 MCP 接口时调 */
export function ensureStdioBridge(): void {
  const dir = bridgeDir()
  try {
    mkdirSync(dir, { recursive: true })
    const file = join(dir, 'kb-mcp-stdio.ps1')
    // Windows PowerShell 5.1 按系统 ANSI 代码页读没有 BOM 的脚本：不带 BOM 中文提示会变乱码
    const content = `\uFEFF${bridgePs1()}`
    if (!existsSync(file) || readFileSync(file, 'utf8') !== content) {
      writeFileSync(file, content, 'utf8')
      mainLog('mcp', 'info', '写入命令行桥脚本', { file, 版本: BRIDGE_HASH })
    }
    for (const name of readdirSync(dir)) {
      if (/^kb-mcp-bridge-[0-9a-f]+\.dll$/.test(name) && name !== DLL_NAME) {
        // 正在被某个桥进程加载着的旧 DLL 删不掉：下次再删
        try {
          rmSync(join(dir, name), { force: true })
        } catch {
          // ignore
        }
      }
    }
  } catch (error) {
    mainError('mcp', '写命令行桥脚本失败（命令行方式连不上，HTTP 方式不受影响）', error, { dir })
  }
}

/** 连接信息（地址 + 令牌）给命令行桥读。关掉接口时只留 enabled:false，不留令牌 */
export function writeConnectionFile(info: { enabled: boolean; url?: string; token?: string; toolMode?: string }): void {
  const dir = bridgeDir()
  const file = join(dir, 'connection.json')
  try {
    if (!info.enabled && !existsSync(file)) return
    mkdirSync(dir, { recursive: true })
    const body = info.enabled
      ? { enabled: true, url: info.url, token: info.token, toolMode: info.toolMode, pid: process.pid, updatedAt: new Date().toISOString() }
      : { enabled: false, updatedAt: new Date().toISOString() }
    writeFileSync(file, JSON.stringify(body, null, 2), 'utf8')
  } catch (error) {
    mainError('mcp', '写命令行桥的连接信息失败', error, { file })
  }
}
