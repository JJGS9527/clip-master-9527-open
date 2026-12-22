import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { basename, join } from 'node:path'
import { app } from 'electron'
import type { CanvasImageProgress, CanvasImageRequest, CanvasImageResult } from '../shared/canvasImage'
import { SD_HIRES_UPSCALERS, SD_SAMPLERS, SD_SCHEDULERS } from '../shared/canvasImage'
import { asciiMirrorFile, buildSdEnv, sdEngineInstalled } from './localRuntime'
import { explainNativeFailure, failureText, nvidiaInfo } from './nativeFailure'
import { mainCount, mainError, mainLog } from './fileLog'
import { releaseLlamaGpu } from './llamaServer'
import { tempWorkDir } from './paths'
import { resolveSdRun, sdAlignedSize, sdAlphaReport, sdPromptForRequest, type SdRunContext } from './sdGenerate'
import { sdHiresSigmas } from '../shared/sdFolders'

/**
 * 常驻 sd-server 通道。
 *
 * 为什么要有它：走 sd-cli 每次出图都是新进程，模型要重新读一遍 —— 实测即使开了
 * `--mmap` 也还有约 1.5s 的固定开销（主要是往显存搬权重）。sd-server 启动时
 * 加载一次模型就常驻，后续请求直接用。
 *
 * 为什么**不做默认**（这点很重要，别当成纯粹的升级）：
 * - 服务端的任务模型只有 `queued / generating / completed`，**没有按步进度**
 *   （api.md 和 routes_sdcpp.cpp 里都没有 progress/step 字段）；
 * - `sd-server --help` 里**没有 --preview**，所以**出不了采样预览帧**。
 * 也就是说切到服务端会丢掉进度条百分比和「画面正在成形」的预览。
 * 所以它是一个可选引擎，默认仍走 sd-cli。
 *
 * 还有三条差异：
 * - 图片走 base64 JSON 进出（没有文件路径通道），所以入图要编码、出图要落盘；
 * - IP-Adapter / ControlNet 的**模型**是启动参数、和具体模型家族绑定，
 *   这里 v1 不支持，遇到这类请求会明确报错让用户切回 CLI，而不是悄悄少传参数；
 * - **同 seed 两条通道出的图不一样**（实测 CLI f79a49c8…、服务端 6c3500a9…）。
 *   各自内部是稳定可复现的（同通道重复跑 hash 相同），但互相不一致。
 *   排查过一轮：不是请求体的问题 —— 试过极简体、补 distilled_guidance、
 *   补 clip_skip / batch_count / strength，五种组合产出的 hash **完全相同**；
 *   CLI 侧也试过 --guidance 0 / 1.0 / 3.5，都不等于服务端那个值。
 *   也就是说差异在引擎两个前端各自的内部默认（大概是 RNG 初始化或调度器解析），
 *   从请求侧改不动。所以「换引擎重跑同一个种子」会得到另一张图，界面上要讲清楚。
 */

type ServerState = {
  proc: ChildProcess
  port: number
  /** 启动参数的指纹：模型/组件换了就必须重启（服务端的模型是启动时加载的） */
  signature: string
  /** 已经通过健康检查 */
  ready: boolean
  /** 进程输出的最后 4000 字（只在出问题时用） */
  tail?: string
}

let current: ServerState | null = null
/**
 * 上一次服务端没起来 / 中途死掉的现场：给界面解释用（见 nativeFailure.ts）。
 * 以前界面上只有「常驻服务端没能启动」，让用户自己去日志里找原因。
 */
let lastServerFailure: { code: number | null; signal: string | null; tail: string; timedOut: boolean; spawnError: string } | null = null

async function serverFailureText(ctx: SdRunContext, fallback: string): Promise<{ message: string; hint: string }> {
  const f = lastServerFailure
  if (!f) return { message: fallback, hint: '把引擎切回「本地 CLI」再出一次，能看到具体原因。' }
  const [gpu, otherAccelInstalled] = await Promise.all([
    nvidiaInfo().catch(() => null),
    sdEngineInstalled(ctx.runEngine.engine === 'cuda12' ? 'vulkan' : 'cuda12').catch(() => false)
  ])
  return failureText(
    explainNativeFailure(
      { code: f.code, signal: f.signal, stdout: f.tail, stderr: '', timedOut: f.timedOut, spawnError: f.spawnError },
      {
        engineName: `出图服务（sd.cpp ${ctx.runEngine.label}）`,
        accel: ctx.runEngine.engine === 'cuda12' ? 'cuda' : 'vulkan',
        gpu,
        settingsPath: 'API 配置 → Stable Diffusion.cpp → 引擎',
        otherAccelInstalled,
        smallerTry: '把尺寸先降一档试一张',
        timeoutMinutes: 3
      }
    )
  )
}
let starting: Promise<ServerState | null> | null = null

/** 关掉常驻服务端（应用退出、或模型换了要重启时调） */
export function stopSdServer(reason: string): void {
  const state = current
  current = null
  if (!state) return
  mainLog('sdServer', 'info', '关闭常驻服务端', { reason, port: state.port, pid: state.proc.pid })
  try {
    state.proc.kill()
  } catch (error) {
    mainLog('sdServer', 'warn', '关闭服务端失败（可能已经退出）', {
      detail: error instanceof Error ? error.message : String(error)
    })
  }
}

// 应用退出时一定要收掉，否则会留一个占着几 GB 显存的孤儿进程
app.on('will-quit', () => stopSdServer('应用退出'))

/** 找一个空闲端口。不用固定 1234：用户可能自己在跑一个 sd-server */
async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.unref()
    probe.on('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const addr = probe.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      probe.close(() => (port ? resolve(port) : reject(new Error('拿不到空闲端口'))))
    })
  })
}

async function httpJson(
  port: number,
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
  timeoutMs = 30_000
): Promise<{ status: number; json: unknown; text: string }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal
    })
    const text = await response.text()
    let json: unknown = null
    try {
      json = text ? JSON.parse(text) : null
    } catch {
      json = null
    }
    return { status: response.status, json, text }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 启动（或复用）常驻服务端。
 *
 * 指纹一致就直接复用；不一致说明模型/组件换了 —— 服务端的模型是启动时加载的，
 * 换模型只能重启，没有别的办法。
 */
async function ensureServer(ctx: SdRunContext): Promise<ServerState | null> {
  const serverBinary = ctx.runEngine.binary
    ? join(ctx.runEngine.dir, basename(ctx.runEngine.binary).replace(/sd-cli(\.exe)?$/i, 'sd-server$1'))
    : ''
  if (!serverBinary || !existsSync(serverBinary)) {
    mainError('sdServer', '找不到 sd-server 可执行文件', undefined, { 期望位置: serverBinary })
    return null
  }
  const signature = JSON.stringify([serverBinary, ctx.contextArgs])
  if (current && current.signature === signature && current.ready && current.proc.exitCode == null) {
    return current
  }
  if (current) stopSdServer(current.signature === signature ? '上次进程已退出' : '模型或组件变了，需要重启')
  if (starting) await starting.catch(() => null)
  if (current && current.signature === signature && current.ready) return current

  starting = (async (): Promise<ServerState | null> => {
    const port = await freePort()
    const args = ['--listen-ip', '127.0.0.1', '--listen-port', String(port), ...ctx.contextArgs]
    mainLog('sdServer', 'info', '启动常驻服务端', {
      binary: serverBinary,
      port,
      model: basename(ctx.modelPath),
      家族: ctx.family.key,
      参数个数: args.length
    })
    releaseLlamaGpu('出图服务')
    const proc = spawn(serverBinary, args, {
      cwd: ctx.runEngine.dir || undefined,
      env: buildSdEnv(ctx.runEngine),
      windowsHide: true
    })
    const state: ServerState = { proc, port, signature, ready: false }
    current = state
    lastServerFailure = null
    // 服务端的输出只在出问题时有用，全量转进日志会很吵，这里只收尾部
    let tail = ''
    const collect = (chunk: Buffer): void => {
      tail = `${tail}${String(chunk)}`.slice(-4000)
      state.tail = tail
    }
    proc.stdout?.on('data', collect)
    proc.stderr?.on('data', collect)
    proc.on('error', (error) => {
      lastServerFailure = { code: null, signal: null, tail, timedOut: false, spawnError: error.message }
    })
    proc.on('exit', (code, signal) => {
      mainLog('sdServer', code === 0 ? 'info' : 'warn', '常驻服务端退出', {
        code,
        signal,
        输出尾部: tail.slice(-600)
      })
      // 我们自己停的（换模型、退出）不算失败
      if (code !== 0 && signal !== 'SIGTERM') lastServerFailure = { code, signal, tail, timedOut: false, spawnError: '' }
      if (current === state) current = null
    })

    /**
     * 健康检查：轮询 capabilities，直到它答应。
     *
     * 模型加载要好几秒（实测 4.9GB 权重约 3s），所以给到 180s ——
     * 大模型第一次加载会更久。中间进程要是自己退了就立刻失败，不必等满。
     */
    const deadline = Date.now() + 180_000
    while (Date.now() < deadline) {
      if (proc.exitCode != null) {
        mainError('sdServer', '服务端启动后立刻退出', undefined, { code: proc.exitCode, 输出尾部: tail.slice(-800) })
        if (current === state) current = null
        return null
      }
      try {
        const probe = await httpJson(port, 'GET', '/sdcpp/v1/capabilities', undefined, 3000)
        if (probe.status === 200) {
          state.ready = true
          const caps = probe.json as { model?: { name?: string }; limits?: { max_batch_count?: number } } | null
          mainLog('sdServer', 'info', '常驻服务端就绪', {
            port,
            加载的模型: caps?.model?.name ?? '(没报)',
            最大批量: caps?.limits?.max_batch_count ?? '(没报)'
          })
          return state
        }
      } catch {
        /* 还没起来，继续等 */
      }
      await new Promise((resolve) => setTimeout(resolve, 400))
    }
    mainError('sdServer', '服务端健康检查超时', undefined, { port, 输出尾部: tail.slice(-800) })
    stopSdServer('健康检查超时')
    lastServerFailure = { code: null, signal: null, tail, timedOut: true, spawnError: '' }
    return null
  })()

  try {
    return await starting
  } finally {
    starting = null
  }
}

/** 把文件读成 base64（服务端的图片字段只吃 base64 / data URL，没有路径通道） */
function fileBase64(filePath: string | undefined): string | null {
  const path = filePath?.trim()
  if (!path) return null
  const real = asciiMirrorFile(path)
  if (!existsSync(real)) {
    mainLog('sdServer', 'warn', '输入图片不存在，按没有处理', { path: real })
    return null
  }
  return readFileSync(real).toString('base64')
}

/** 出图产物落盘目录，和 CLI 通道共用同一个（渲染层只认路径） */
function outDir(): string {
  const dir = tempWorkDir('kb-canvas')
  mkdirSync(dir, { recursive: true })
  return dir
}

const cancelled = new Set<string>()
const runningJobs = new Map<string, { port: number; jobId: string }>()

/** 取消一次服务端出图。返回 true 表示确实发出了取消 */
export function cancelSdServerJob(requestId: string): boolean {
  const id = requestId.trim()
  if (!id) return false
  cancelled.add(id)
  const live = runningJobs.get(id)
  if (!live) {
    // 还没提交上去：标记一下，提交前会检查
    mainLog('sdServer', 'info', '标记取消（任务还没提交）', { requestId: id })
    return true
  }
  void httpJson(live.port, 'POST', `/sdcpp/v1/jobs/${live.jobId}/cancel`, undefined, 5000)
    .then((response) => {
      mainLog('sdServer', 'info', '已请求取消任务', { requestId: id, jobId: live.jobId, status: response.status })
    })
    .catch((error: unknown) => {
      mainLog('sdServer', 'warn', '取消请求失败', {
        requestId: id,
        detail: error instanceof Error ? error.message : String(error)
      })
    })
  return true
}

type SdcppJob = {
  id?: string
  status?: string
  queue_position?: number
  result?: { output_format?: string; images?: Array<{ index?: number; b64_json?: string }> } | null
  error?: { message?: string; code?: string } | null
}

/**
 * 走常驻服务端出图。
 *
 * 进度只有「排队 → 生成中 → 完成」三档 —— 服务端不提供按步进度，也没有预览帧。
 * 这里如实只报这三档，**不伪造百分比**：假进度比没进度更误导人。
 */
export async function generateViaSdServer(
  request: CanvasImageRequest,
  emit: (progress: Omit<CanvasImageProgress, 'requestId'>) => void
): Promise<CanvasImageResult> {
  const requestId = (request.requestId ?? '').trim()
  const resolved = await resolveSdRun(request)
  if (!resolved.ok) return resolved.result
  const ctx = resolved.ctx

  /**
   * v1 不支持 IP-Adapter / ControlNet。
   *
   * 它们的**模型路径**是服务端的启动参数（和模型家族绑定），要支持就得把这些
   * 也纳入启动指纹、并在换节点类型时重启服务端 —— 收益很小（这两条在本机还缺模型），
   * 复杂度不小。所以明确报错让用户切回 CLI，而不是悄悄少传参数出一张不对的图。
   */
  // 故事板自动带的参考图（referenceOptional）不拦：服务端通道直接不用它，结果里写明（见下面 optionalRefNote）
  const optionalRefNote =
    request.referenceImage?.trim() && request.referenceOptional && !request.controlImage?.trim()
      ? '常驻服务端不支持 IP-Adapter，这次没用上参考图；要用参考图把引擎切回「本地 CLI」。'
      : ''
  if ((request.referenceImage?.trim() && !optionalRefNote) || request.controlImage?.trim()) {
    return {
      ok: false,
      message: '常驻服务端通道暂不支持风格参考（IP-Adapter）和构图控制（ControlNet）',
      hint: '这两个的模型要在服务端启动时加载。把引擎切回「本地 CLI」即可正常使用；或者换用不带这两项的节点。'
    }
  }

  const server = await ensureServer(ctx)
  if (!server) {
    const text = await serverFailureText(ctx, '出图服务（常驻服务端）没能启动')
    return { ok: false, message: text.message, hint: `${text.hint}  也可以先把引擎切回「本地 CLI」出图。` }
  }

  const used = {
    modelId: ctx.modelId,
    family: ctx.family.key,
    components: Object.entries(ctx.resolvedRoles)
      .filter(([, file]) => Boolean(file))
      .map(([role, file]) => `${role}=${basename(file)}`),
    mode: request.maskImage ? ('inpaint' as const) : request.initImage ? ('img2img' as const) : ('text2img' as const)
  }

  const clampInt = (value: unknown, min: number, max: number, fallback: number): number => {
    const n = Math.round(Number(value))
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
  }
  const clampFloat = (value: unknown, min: number, max: number, fallback: number): number => {
    const n = Number(value)
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
  }

  // 透明背景的提示词包装 / 不支持时拦下，和 CLI 通道同一份规则。
  // 服务端不解析提示词里的 <lora:名:权重>（LoRA 走下面的结构化 body.lora），标签留在提示词里只会被当成普通文字：
  // 这里传空的 loraTag，服务端和 sd-cli 出的图才一致（2026-12-03 用户确认要改）
  const prompted = sdPromptForRequest(request, { ...ctx, loraTag: '' })
  if (!prompted.ok) return prompted.result
  // 固定 sigma 表的家族（Qwen-Image 2.1 Turbo）：步数按表长来，表本身走 custom_sigmas
  const sigmas = ctx.family.sigmas?.length ? ctx.family.sigmas : undefined
  const steps = sigmas ? sigmas.length - 1 : clampInt(request.steps, 1, 80, ctx.family.defaults?.steps ?? 20)
  const cfg = request.cfgScale != null ? clampFloat(request.cfgScale, 0, 20, 7) : ctx.family.defaults?.cfg
  const batch = clampInt(request.batchCount, 1, 8, 1)
  const sampler = request.sampler?.trim() || ctx.family.defaults?.sampler || ''
  const scheduler = request.scheduler?.trim()
  const hiresUpscaler = request.hiresUpscaler?.trim()
  const hiresScale = clampFloat(request.hiresScale, 1.05, 4, 2)
  const hiresDenoise = clampFloat(request.hiresDenoise, 0, 1, 0.7)
  const width = sdAlignedSize(request.width, ctx.family.align)
  const height = sdAlignedSize(request.height, ctx.family.align)
  /**
   * 大图分块解 VAE，和 CLI 通道同一条规矩（sdGenerate：DiT 家族、最终尺寸过约 1MP 就加 --vae-tiling）。
   * 服务端没有启动参数可加，要在每次请求里带 vae_tiling_params；不带的话 1088×1920 这类竖图在 12GB 卡上整张解码会爆显存。
   */
  const finalPixels = width * height * (request.hires ? hiresScale * hiresScale : 1)
  const vaeTiled = ctx.flags.needsDiffusion && finalPixels > 1_000_000

  const body: Record<string, unknown> = {
    prompt: prompted.prompt,
    negative_prompt: request.negative?.trim() ?? '',
    // 对齐倍数按家族（Qwen-Image 2.1 要 32），和 CLI 通道出一样大的图
    width,
    height,
    batch_count: batch,
    seed: request.seed != null && Number.isFinite(Number(request.seed)) ? Math.floor(Number(request.seed)) : -1,
    strength: clampFloat(request.strength, 0, 1, 0.75),
    output_format: 'png',
    // CLI 不传 --clip-skip 时是 -1（未指定），这里显式对齐
    clip_skip: -1,
    sample_params: {
      sample_steps: steps,
      // 采样器/调度器不填就不发，服务端的默认值也是 "default"（同样交给模型家族决定）
      ...(sampler && (SD_SAMPLERS as readonly string[]).includes(sampler) ? { sample_method: sampler } : {}),
      ...(scheduler && (SD_SCHEDULERS as readonly string[]).includes(scheduler) ? { scheduler } : {}),
      ...(sigmas ? { custom_sigmas: sigmas } : {}),
      shifted_timestep: 0,
      /**
       * guidance **必须整块发全**。
       *
       * api.md 的「可省略、由后端补默认值」清单里只有 scheduler / sample_method /
       * eta / flow_shift / guidance.img_cfg —— **没有 distilled_guidance，也没有 slg**。
       * 只发 `{ txt_cfg }` 的话另外几项会变成 0，而 CLI 那边 `--guidance` 默认是 3.5，
       * 于是同 seed 两条通道出的图不一样（实测过：产物 hash 不同）。
       * 所以这里按 CLI 的默认值逐项对齐，img_cfg 留空让后端跟随 txt_cfg。
       */
      guidance: {
        txt_cfg: cfg ?? 7,
        // 3.5 = 引擎 `--guidance` 的默认值。CLI 通道也从不显式传它，所以两边一致
        distilled_guidance: 3.5,
        slg: { layers: [7, 8, 9], layer_start: 0.01, layer_end: 0.2, scale: 0 }
      }
    },
    hires: {
      enabled: Boolean(request.hires),
      scale: hiresScale,
      // 固定 sigma 表的家族第二遍按截出来的表走（和 CLI 的 --hires-sigmas 同一份，见 sdHiresSigmas），步数不另给
      steps: sigmas ? 0 : clampInt(request.hiresSteps, 0, 80, 0),
      denoising_strength: hiresDenoise,
      ...(sigmas && request.hires ? { custom_sigmas: sdHiresSigmas(sigmas, hiresDenoise) } : {}),
      ...(hiresUpscaler && (SD_HIRES_UPSCALERS as readonly string[]).includes(hiresUpscaler)
        ? { upscaler: hiresUpscaler }
        : {})
    },
    ...(vaeTiled ? { vae_tiling_params: { enabled: true } } : {})
  }
  /**
   * LoRA 在服务端走**结构化数组**，不是提示词标签
   * （api.md 明确写 "Prompt-embedded `<lora:...>` tags are intentionally unsupported"）。
   * 所以提示词里的标签对服务端无效，这里必须额外给一份。
   */
  if (ctx.loraFile) {
    body.lora = [{ path: ctx.loraFile, multiplier: ctx.loraWeight }]
  }
  const initB64 = fileBase64(request.initImage ?? request.refImage)
  if (initB64) body.init_image = initB64
  const maskB64 = fileBase64(request.maskImage)
  if (maskB64) body.mask_image = maskB64

  if (requestId && cancelled.has(requestId)) {
    cancelled.delete(requestId)
    return { ok: false, message: '已取消', used }
  }

  emit({ step: 0, totalSteps: steps, ratio: 0, label: '提交到常驻服务端…' })
  const submit = await httpJson(server.port, 'POST', '/sdcpp/v1/img_gen', body, 30_000)
  const submitted = submit.json as SdcppJob | null
  if (submit.status !== 202 || !submitted?.id) {
    mainCount('sdServer.submitFailed')
    mainError('sdServer', '提交任务失败', undefined, { status: submit.status, 响应: submit.text.slice(0, 600) })
    return {
      ok: false,
      message: `提交到服务端失败（HTTP ${submit.status}）`,
      hint: submit.text ? submit.text.slice(0, 300) : undefined,
      used
    }
  }
  const jobId = submitted.id
  if (requestId) runningJobs.set(requestId, { port: server.port, jobId })
  mainLog('sdServer', 'info', '任务已提交', { requestId, jobId, batch, steps, hires: Boolean(request.hires) })

  try {
    /**
     * 轮询。500ms 一次：服务端没有推送通道，只能轮询；
     * 再密也拿不到更细的信息（它不报步数），只会白耗 CPU。
     */
    const deadline = Date.now() + 30 * 60 * 1000
    let lastStatus = ''
    while (Date.now() < deadline) {
      if (requestId && cancelled.has(requestId)) {
        cancelled.delete(requestId)
        await httpJson(server.port, 'POST', `/sdcpp/v1/jobs/${jobId}/cancel`, undefined, 5000).catch((error: unknown) => {
          // 取消没送到 = 显卡还在跑这张图，下一次出图要排在它后面
          mainLog('sd', 'warn', '取消出图任务的请求没送到出图服务，这张图可能还在后台生成', {
            jobId,
            detail: error instanceof Error ? error.message : String(error)
          })
          return null
        })
        return { ok: false, message: '已取消', used }
      }
      // 服务端在出图中途崩了（显卡驱动、显存…）：别再轮询一个死进程，直接说清楚原因
      if (server.proc.exitCode != null || server.proc.signalCode) {
        mainCount('sdServer.diedDuringJob')
        const text = await serverFailureText(ctx, '出图服务在出图中途退出了')
        return { ok: false, message: text.message, hint: text.hint, used }
      }
      const poll = await httpJson(server.port, 'GET', `/sdcpp/v1/jobs/${jobId}`, undefined, 10_000).catch((error: unknown) => {
        // 连不上多半是进程刚死：下一轮上面那个判断会接住；真是网络抖动就再等一轮
        mainLog('sdServer', 'warn', '轮询任务状态失败', { jobId, detail: error instanceof Error ? error.message : String(error) })
        return null
      })
      if (!poll) {
        await new Promise((resolve) => setTimeout(resolve, 500))
        continue
      }
      if (poll.status === 404 || poll.status === 410) {
        return { ok: false, message: '服务端上找不到这个任务（可能已过期）', used }
      }
      const job = poll.json as SdcppJob | null
      const status = job?.status ?? ''
      if (status !== lastStatus) {
        lastStatus = status
        mainLog('sdServer', 'info', '任务状态变化', { jobId, status, 队列位置: job?.queue_position })
      }
      if (status === 'queued') {
        const pos = job?.queue_position ?? 0
        // 只报「排队中」，不编百分比 —— 服务端不给按步进度，假进度比没进度更误导
        emit({ step: 0, totalSteps: steps, ratio: 0, label: pos > 0 ? `排队中（第 ${pos} 位）` : '排队中…' })
      } else if (status === 'generating') {
        emit({ step: 0, totalSteps: steps, ratio: 0.5, label: '生成中（服务端不提供按步进度）' })
      } else if (status === 'completed') {
        const images = job?.result?.images ?? []
        if (!images.length) {
          return { ok: false, message: '服务端报完成但没有返回图片', used }
        }
        /**
         * 服务端返回的是 base64，必须落盘 ——
         * 渲染层只认文件路径（节点要进 localStorage，塞 base64 会撑爆配额）。
         */
        const dir = outDir()
        const stem = `srv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
        const paths: string[] = []
        images.forEach((image, index) => {
          if (!image?.b64_json) return
          const file = join(dir, images.length > 1 ? `${stem}_${String(index).padStart(2, '0')}.png` : `${stem}.png`)
          writeFileSync(file, Buffer.from(image.b64_json, 'base64'))
          paths.push(file)
        })
        if (!paths.length) return { ok: false, message: '服务端返回的图片是空的', used }
        emit({ step: steps, totalSteps: steps, ratio: 1, label: '完成' })
        mainLog('sdServer', 'info', '服务端出图完成', { jobId, 张数: paths.length, 首张: paths[0] })
        const alpha = request.transparent ? await sdAlphaReport(paths[0], ctx.modelId) : undefined
        return {
          ok: true,
          path: paths[0],
          paths,
          message: paths.length > 1 ? `生成完成，共 ${paths.length} 张（常驻服务端）` : '生成完成（常驻服务端）',
          hint: [optionalRefNote, alpha?.hint].filter(Boolean).join(' ') || undefined,
          used,
          alphaCoverage: alpha?.coverage
        }
      } else if (status === 'failed') {
        mainCount('sdServer.jobFailed')
        mainError('sdServer', '任务失败', undefined, { jobId, error: job?.error })
        // 服务端给的错误文字也过一遍同一套解释（显存、驱动、模型文件…），认不出再原样给
        const explained = explainNativeFailure(
          { code: 1, signal: null, stdout: `${job?.error?.message ?? ''}\n${server.tail ?? ''}`, stderr: '', timedOut: false, spawnError: '' },
          { engineName: `出图服务（sd.cpp ${ctx.runEngine.label}）`, accel: ctx.runEngine.engine === 'cuda12' ? 'cuda' : 'vulkan', settingsPath: 'API 配置 → Stable Diffusion.cpp → 引擎', smallerTry: '把尺寸先降一档试一张' }
        )
        if (explained.kind !== 'exit') {
          const text = failureText(explained)
          return { ok: false, message: text.message, hint: text.hint, used }
        }
        return {
          ok: false,
          message: job?.error?.message ? `出图服务报错：${job.error.message}` : '出图服务没出成图，也没说原因',
          hint: '把引擎切回「本地 CLI」再出一次，能看到具体原因和解决办法。',
          used
        }
      } else if (status === 'cancelled') {
        return { ok: false, message: '已取消', used }
      }
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
    return { ok: false, message: '等服务端出图超过 30 分钟，已放弃', used }
  } finally {
    if (requestId) {
      runningJobs.delete(requestId)
      cancelled.delete(requestId)
    }
  }
}
