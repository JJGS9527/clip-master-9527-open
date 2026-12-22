/**
 * 本机 llama.cpp 对话：管 llama-server 进程（OpenAI 兼容接口 + 工具调用），给 AI 剪辑 / 对话窗口当对话模型用。
 *
 * - 按需起：第一次对话时用选中的 GGUF 起一个 llama-server（只监听 127.0.0.1、随机端口），模型换了就重起；
 * - 闲置 idleMinutes 分钟没人用就关（显存还给出图 / 配音）；出图前也会主动关（见 releaseLlamaGpu）；
 * - 退出软件时关。
 *
 * 模型文件：llama 自己的模型目录（和它下面的 components/），外加 sd 模型目录 components/ 里那几个 Qwen3 文本编码器 ——
 * 那是同一份 GGUF（FLUX.2 klein 9B 用 Qwen3-8B、Z-Image / klein 4B 用 Qwen3-4B、Qwen-Image 2.1 用 Qwen3-VL-8B），不用再下一遍。
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { createServer } from 'node:net'
import { basename, join } from 'node:path'
import { mainCount, mainError, mainLog, registerDiagnosticsSection } from './fileLog'
import { resolveLibRoot } from './localRuntime'
import { explainNativeFailure, failureText, nvidiaInfo } from './nativeFailure'
import { stopSdServer } from './sdServer'
import { FALLBACK_MODELS, type ApiModelInfo } from '../shared/apiSettings'

const SERVER_EXE = 'llama-server.exe'
/** 视觉投影文件（mmproj）：不是对话模型本身 */
const MMPROJ_RE = /mmproj/i
/** 没下完的文件不算 */
const UNFINISHED_RE = /\.(part|tmp|download|crdownload)$/i
/** 分卷 GGUF 的文件名尾巴 */
const SPLIT_RE = /-(\d{5})-of-(\d{5})\.gguf$/i
/** sd 那边 components/ 里能直接拿来对话的文本编码器（其余 GGUF 是 umt5 / gemma 这类，不是对话模型或不适合） */
const SD_SHARED_CHAT_RE = /^(qwen3-(8b|4b-instruct|14b|vl-8b|vl-4b)|qwen2\.5-vl-7b-instruct|ministral-3-3b-instruct)[\w.-]*\.gguf$/i
/** Qwen3 的原生上下文长度 */
const DEFAULT_CTX = 40960

export interface LlamaModelFile {
  id: string
  path: string
  size: number
  mmproj?: string
}

/** 找 llama-server.exe：设置里填的目录优先，否则库里 llama-b<编号>-bin-win-cuda* 编号最大的那个 */
export function findLlamaEngine(fields: Record<string, string>): string {
  const want = (fields.engineDir || '').trim()
  if (want && existsSync(join(want, SERVER_EXE))) return want
  let libRoot = ''
  try {
    libRoot = resolveLibRoot()
  } catch {
    return ''
  }
  if (!libRoot || !existsSync(libRoot)) return ''
  const found = readdirSync(libRoot)
    .map((name) => ({ name, m: /^llama-b(\d+)-bin-win-(cuda|vulkan)/i.exec(name) }))
    .filter((x) => x.m && existsSync(join(libRoot, x.name, SERVER_EXE)))
    // CUDA 版排在 Vulkan 前；同类按编号新的在前
    .sort((a, b) => (a.m![2].toLowerCase() === b.m![2].toLowerCase() ? Number(b.m![1]) - Number(a.m![1]) : a.m![2].toLowerCase() === 'cuda' ? -1 : 1))
  if (want && !found.length) mainLog('llama', 'warn', '设置里的 llama.cpp 引擎目录里没有 llama-server.exe，库里也没找到', { engineDir: want })
  return found.length ? join(libRoot, found[0].name) : ''
}

function listGguf(dir: string): string[] {
  if (!dir || !existsSync(dir)) return []
  try {
    return readdirSync(dir).filter((name) => /\.gguf$/i.test(name) && !UNFINISHED_RE.test(name))
  } catch {
    return []
  }
}

/** 本机能用的对话模型文件（id = 文件名去掉 .gguf，小写） */
export function scanLlamaFiles(fields: Record<string, string>): LlamaModelFile[] {
  const modelDir = (fields.modelDir || '').trim()
  const dirs: Array<{ dir: string; filter?: RegExp }> = [{ dir: modelDir }, { dir: modelDir ? join(modelDir, 'components') : '' }]
  try {
    const libRoot = resolveLibRoot()
    if (libRoot) dirs.push({ dir: join(libRoot, 'sd-models', 'components'), filter: SD_SHARED_CHAT_RE })
  } catch {
    // 库目录解析不出来就只看 llama 自己的目录
  }
  const out: LlamaModelFile[] = []
  const seen = new Set<string>()
  const mmprojs: string[] = []
  for (const { dir, filter } of dirs) {
    const names = listGguf(dir)
    for (const name of names) {
      const path = join(dir, name)
      if (MMPROJ_RE.test(name)) {
        mmprojs.push(path)
        continue
      }
      if (filter && !filter.test(name)) continue
      // 分卷模型（<id>-00001-of-0000N.gguf）：只认第一卷，而且几卷都要齐了才算装好
      const split = SPLIT_RE.exec(name)
      if (split && Number(split[1]) !== 1) continue
      const count = split ? Number(split[2]) : 1
      const stem = split ? name.slice(0, split.index) : name.replace(/\.gguf$/i, '')
      if (split) {
        const missing = Array.from({ length: count }, (_, i) => `${stem}-${String(i + 1).padStart(5, '0')}-of-${split[2]}.gguf`).filter((n) => !names.includes(n))
        if (missing.length) continue
      }
      const id = stem.toLowerCase()
      if (seen.has(id)) continue
      seen.add(id)
      let size = 0
      try {
        size = statSync(path).size
        if (split) for (let i = 2; i <= count; i++) size += statSync(join(dir, `${stem}-${String(i).padStart(5, '0')}-of-${split[2]}.gguf`)).size
      } catch {
        continue
      }
      out.push({ id, path, size })
    }
  }
  // 视觉模型配上 mmproj：文件名里带同一个家族名的那个（qwen3-vl-8b ↔ mmproj-qwen3-vl-8b-f16）
  // 目录里下的模型：mmproj 叫 mmproj-<id>-f16.gguf（见 shared/llamaCatalog.ts）
  for (const f of out) {
    const own = mmprojs.find((p) => basename(p).toLowerCase().startsWith(`mmproj-${f.id}`))
    if (own) {
      f.mmproj = own
      continue
    }
    if (!/-vl-/i.test(f.id)) continue
    const fam = /^(qwen[\d.]*-vl-\d+b)/i.exec(f.id)?.[1]?.toLowerCase()
    const hit = mmprojs.find((p) => fam && basename(p).toLowerCase().includes(fam))
    if (hit) f.mmproj = hit
  }
  return out
}

export function llamaModelsInfo(fields: Record<string, string>): ApiModelInfo[] {
  return scanLlamaFiles(fields).map((f) => ({
    id: f.id,
    name: f.id,
    kind: 'chat',
    ownedBy: 'installed',
    vision: Boolean(f.mmproj),
    contextTokens: llamaCtx(fields),
    note: `${(f.size / 1024 ** 3).toFixed(1)} GB · ${f.path}${f.mmproj ? ' · 带视觉投影，能看图' : /-vl-/i.test(f.id) ? ' · 没找到视觉投影（mmproj），先只能当纯文本模型用' : ''}`
  }))
}

export function llamaCtx(fields: Record<string, string>): number {
  const n = Math.round(Number(fields.ctxSize) || 0)
  return n >= 2048 ? Math.min(n, 262144) : DEFAULT_CTX
}

// ── 进程 ────────────────────────────────────────────────────────────
interface Running {
  proc: ChildProcess
  key: string
  port: number
  model: string
  ctx: number
  startedAt: number
  ready: Promise<void>
  log: string[]
}
let running: Running | null = null
let idleTimer: NodeJS.Timeout | null = null
let lastUse = 0
let starting: Promise<{ ok: true; base: string; model: string; ctx: number } | { ok: false; message: string }> | null = null

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer()
    srv.unref()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      srv.close(() => resolve(port))
    })
  })
}

function armIdle(fields: Record<string, string>): void {
  lastUse = Date.now()
  if (idleTimer) clearTimeout(idleTimer)
  const minutes = Number(fields.idleMinutes)
  const ms = (Number.isFinite(minutes) && minutes > 0 ? minutes : 10) * 60_000
  idleTimer = setTimeout(() => stopLlamaServer(`闲置 ${Math.round(ms / 60000)} 分钟`), ms)
  idleTimer.unref?.()
}

/** 关掉 llama-server（闲置、出图要显存、换模型、退出软件） */
export function stopLlamaServer(reason: string): void {
  if (idleTimer) clearTimeout(idleTimer)
  idleTimer = null
  const r = running
  running = null
  if (!r) return
  mainLog('llama', 'info', '关掉 llama-server', { 原因: reason, 模型: r.model, 跑了秒: Math.round((Date.now() - r.startedAt) / 1000) })
  try {
    r.proc.kill()
  } catch {
    // 已经退出了
  }
}

/** 出图 / 生视频这类吃显存的活开始前调：llama-server 占着 8–10GB，不关的话 sd 会显存不够 */
export function releaseLlamaGpu(why: string): void {
  if (running) stopLlamaServer(`给${why}让显存`)
}

export function llamaRunning(): { model: string; port: number } | null {
  return running ? { model: running.model, port: running.port } : null
}

/**
 * 确保 llama-server 在跑、加载的是 modelId，返回 OpenAI 兼容地址（…/v1）。
 * 模型还在加载时等它（最多 3 分钟），起不来时把 llama-server 的最后几行输出带回去。
 */
export async function ensureLlamaServer(
  fields: Record<string, string>,
  modelId: string
): Promise<{ ok: true; base: string; model: string; ctx: number } | { ok: false; message: string }> {
  if (starting) {
    const r = await starting.catch(() => null)
    if (r && r.ok && r.model === modelId) {
      armIdle(fields)
      return r
    }
  }
  starting = startInner(fields, modelId)
  try {
    return await starting
  } finally {
    starting = null
  }
}

async function startInner(
  fields: Record<string, string>,
  modelId: string
): Promise<{ ok: true; base: string; model: string; ctx: number } | { ok: false; message: string }> {
  const engineDir = findLlamaEngine(fields)
  if (!engineDir) {
    return { ok: false, message: '没找到 llama.cpp 引擎（llama-server.exe）：在「API 配置 → llama.cpp」里填引擎目录，或把官方 Windows CUDA 版解压到 库\\llama-b<编号>-bin-win-cuda-12.4-x64' }
  }
  const files = scanLlamaFiles(fields)
  const file = files.find((f) => f.id === modelId.toLowerCase())
  if (!file) {
    return {
      ok: false,
      message: files.length
        ? `本机没有对话模型「${modelId}」。已装：${files.map((f) => f.id).join('、')}`
        : '本机还没有对话模型（.gguf）：在「API 配置 → llama.cpp」里下载一个（12GB 显卡推荐 qwen3-8b-q4_k_m）'
    }
  }
  const ctx = llamaCtx(fields)
  // 放进显存的层数：填了数字就照填的；留空 / auto = 交给 llama-server 的 --fit（按显存自动定，放不下的层和 MoE 专家放内存）
  const glRaw = (fields.gpuLayers || '').trim().toLowerCase()
  const gpuLayers = /^\d+$/.test(glRaw) ? glRaw : 'auto'
  const key = [file.path, file.mmproj || '', ctx, gpuLayers, fields.device || '0', engineDir].join('|')
  if (running && running.key === key && running.proc.exitCode === null) {
    try {
      await running.ready
      armIdle(fields)
      return { ok: true, base: `http://127.0.0.1:${running.port}/v1`, model: running.model, ctx: running.ctx }
    } catch {
      stopLlamaServer('上一次没起来')
    }
  }
  if (running) stopLlamaServer('换模型 / 换参数')
  // 常驻的 sd-server（出图）也占着显存：对话模型要整块显存，先请它退出（下次出图会自己再起）
  stopSdServer('给本地对话模型让显存')
  const port = await freePort()
  const args = [
    '-m', file.path,
    '--host', '127.0.0.1',
    '--port', String(port),
    ...(gpuLayers === 'auto' ? ['--fit', 'on'] : ['-ngl', gpuLayers]),
    '-c', String(ctx),
    // 闪电注意力 + 8 位 KV 缓存：同样的显存能放下两倍长的上下文
    '-fa', 'on',
    '-ctk', 'q8_0',
    '-ctv', 'q8_0',
    // 只有一个会话在用：一个槽，整个上下文都给它
    '-np', '1',
    '--jinja',
    '--no-webui',
    '-a', file.id
  ]
  if (file.mmproj) args.push('--mmproj', file.mmproj)
  // Windows 的环境变量名不分大小写，process.env 里是 Path：两个写法都设成同一个值（和 buildSdEnv 一样），免得子进程拿到旧的那个
  const env: NodeJS.ProcessEnv = { ...process.env }
  const path0 = env.PATH ?? env.Path ?? ''
  env.PATH = `${engineDir};${path0}`
  env.Path = env.PATH
  if (fields.device && /^\d+$/.test(fields.device.trim())) env.CUDA_VISIBLE_DEVICES = fields.device.trim()
  mainLog('llama', 'info', '启动 llama-server', { 引擎: engineDir, 模型: file.path, mmproj: file.mmproj || '(无)', 上下文: ctx, GPU层: gpuLayers, 端口: port })
  const t0 = Date.now()
  const loadMs = 180_000 + Math.round((file.size / 1024 ** 3) * 4000)
  const proc = spawn(join(engineDir, SERVER_EXE), args, { cwd: engineDir, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  const log: string[] = []
  const keep = (chunk: Buffer): void => {
    for (const line of chunk.toString('utf8').split(/\r?\n/)) {
      if (!line.trim()) continue
      log.push(line.slice(0, 400))
      if (log.length > 80) log.shift()
    }
  }
  proc.stdout?.on('data', keep)
  proc.stderr?.on('data', keep)
  const r: Running = { proc, key, port, model: file.id, ctx, startedAt: t0, ready: Promise.resolve(), log }
  // 起不来时给用户解释用（见 nativeFailure.ts）
  const startFail = { code: null as number | null, spawnError: '', timedOut: false }
  r.ready = new Promise<void>((resolve, reject) => {
    let done = false
    const fail = (why: string): void => {
      if (done) return
      done = true
      reject(new Error(why))
    }
    proc.on('error', (error) => {
      startFail.spawnError = error.message
      fail(`llama-server 起不来：${error.message}`)
    })
    proc.on('exit', (code) => {
      if (running === r) running = null
      startFail.code = code
      fail(`llama-server 退出了（代码 ${code}）`)
    })
    const poll = async (): Promise<void> => {
      while (!done) {
        // 大模型从硬盘读几十上百 GB：按文件大小放宽（每 GB 多等 4 秒）
        if (Date.now() - t0 > loadMs) {
          startFail.timedOut = true
          fail(`llama-server ${Math.round(loadMs / 60000)} 分钟还没加载完模型`)
          return
        }
        try {
          const res = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(2000) })
          if (res.ok) {
            done = true
            resolve()
            return
          }
        } catch {
          // 还没开始监听
        }
        await new Promise((x) => setTimeout(x, 300))
      }
    }
    void poll()
  })
  running = r
  try {
    await r.ready
  } catch (error) {
    const tail = log.slice(-12).join('\n')
    mainCount('llama.startFailed')
    mainError('llama', 'llama-server 没起来', error, { 模型: file.path, 输出末尾: tail })
    stopLlamaServer('启动失败')
    const oom = /out of memory|cudaMalloc failed|failed to allocate/i.test(tail)
    if (oom) {
      return {
        ok: false,
        message: '本地对话模型显存不够，没加载起来｜怎么办：① 在「API 配置 → 本地对话模型（llama.cpp）」里把「上下文长度」调小（比如 16384）  ② 关掉占显存的程序（出图、游戏）  ③ 换一个小一点的模型'
      }
    }
    const text = failureText(
      explainNativeFailure(
        { code: startFail.code, signal: null, stdout: log.join('\n'), stderr: '', timedOut: startFail.timedOut, spawnError: startFail.spawnError },
        {
          engineName: '本地对话模型（llama.cpp）',
          accel: gpuLayers === '0' ? 'cpu' : 'cuda',
          gpu: await nvidiaInfo().catch(() => null),
          settingsPath: 'API 配置 → 本地对话模型（llama.cpp）',
          smallerTry: '把「上下文长度」调小（比如 16384）或换一个小一点的模型',
          timeoutMinutes: Math.round(loadMs / 60000)
        }
      )
    )
    return { ok: false, message: `${text.message}｜${text.hint}` }
  }
  // 实际上下文以服务端为准（模型本身更短时 llama-server 会按模型的来）
  try {
    const props = (await (await fetch(`http://127.0.0.1:${port}/props`, { signal: AbortSignal.timeout(3000) })).json()) as { default_generation_settings?: { n_ctx?: number } }
    const n = props.default_generation_settings?.n_ctx
    if (n && n > 1024) r.ctx = n
  } catch {
    // 读不到就按请求的算
  }
  mainLog('llama', 'info', 'llama-server 就绪', { 模型: file.id, 端口: port, 上下文: r.ctx, 加载秒: Math.round((Date.now() - t0) / 100) / 10 })
  armIdle(fields)
  return { ok: true, base: `http://127.0.0.1:${port}/v1`, model: file.id, ctx: r.ctx }
}

/** 「测试」按钮：找得到引擎、有模型，就真的起一次并发一句话 */
export async function testLlama(fields: Record<string, string>): Promise<{ ok: boolean; message: string }> {
  const engineDir = findLlamaEngine(fields)
  if (!engineDir) return { ok: false, message: '没找到 llama-server.exe（填引擎目录，或把官方 Windows CUDA 版解压进库目录）' }
  const files = scanLlamaFiles(fields)
  if (!files.length) return { ok: false, message: `引擎：${engineDir}。还没有对话模型：点下面模型旁的「下载」（12GB 显卡推荐 qwen3-8b-q4_k_m）` }
  const want = (fields.defaultModel || '').trim().toLowerCase()
  const rank = (id: string): number => {
    const i = FALLBACK_MODELS.llama.findIndex((m) => m.id === id)
    return i < 0 ? 999 : i
  }
  const file = files.find((f) => f.id === want) ?? [...files].sort((a, b) => rank(a.id) - rank(b.id))[0]
  const t0 = Date.now()
  const up = await ensureLlamaServer(fields, file.id)
  if (!up.ok) return { ok: false, message: up.message }
  try {
    const res = await fetch(`${up.base}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: up.model, messages: [{ role: 'user', content: '用一句话说你好' }], max_tokens: 64, chat_template_kwargs: { enable_thinking: false } }),
      signal: AbortSignal.timeout(60_000)
    })
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }>; timings?: { predicted_per_second?: number } }
    const text = json.choices?.[0]?.message?.content?.trim() || ''
    const tps = json.timings?.predicted_per_second ? ` · ${Math.round(json.timings.predicted_per_second)} token/秒` : ''
    return { ok: Boolean(text), message: `${up.model} · 上下文 ${up.ctx}${tps} · ${Math.round((Date.now() - t0) / 100) / 10} 秒 · 回答：${text.slice(0, 60) || '（空）'}` }
  } catch (error) {
    return { ok: false, message: `llama-server 起来了，但对话请求失败：${error instanceof Error ? error.message : String(error)}` }
  }
}

registerDiagnosticsSection('本机对话模型（llama.cpp）', () => {
  const lines: string[] = []
  if (running) {
    lines.push(`在跑：${running.model} 端口 ${running.port} 上下文 ${running.ctx}，已跑 ${Math.round((Date.now() - running.startedAt) / 1000)} 秒，上次使用 ${Math.round((Date.now() - lastUse) / 1000)} 秒前`)
    lines.push(...running.log.slice(-6).map((l) => `  ${l}`))
  } else lines.push('没在跑（第一次对话时自动起）')
  return lines.join('\n')
})
