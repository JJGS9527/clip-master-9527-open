import { constants } from 'node:fs'
import { access, statfs } from 'node:fs/promises'
import { arch, availableParallelism, cpus, freemem, release, totalmem } from 'node:os'
import { basename, dirname, isAbsolute, join } from 'node:path'
import { app } from 'electron'
import type { HardwareCheckItem, HardwareCheckStatus } from '../shared/hardwareCheck'
import { installedModels, type ApiProviderId } from '../shared/apiSettings'
import { loadApiSettings } from './apiSettingsStore'
import { audioModelsStatus } from './audioUnderstand'
import { browserInfos } from './autoPublish/browser'
import { findBlender } from './blenderService'
import { mainError } from './fileLog'
import { resolveBinaries } from './ffmpeg'
import { lipSyncStatus } from './lipSyncService'
import { findLlamaEngine } from './llamaServer'
import {
  buildYueEnv, nvidiaSmiCandidates, resolveLibRoot, resolveSdEngine,
  resolveSherpaRuntime, resolveWhisperRuntime, resolveYueEngine, sherpaProvider, testLocalProvider
} from './localRuntime'
import { metahumanSetupStatus } from './metahumanInstall'
import { metahumanStatus } from './metahumanService'
import { cacheBaseInfo } from './paths'
import { probeGpu } from './probe'
import { runLogged } from './runLog'

const gib = (bytes: number): string => (bytes / 1024 ** 3).toFixed(1) + ' GiB'
const missingEngine = '在「API 配置」安装对应引擎或选择正确的引擎路径。'
const missingModel = '在「API 配置」下载模型或选择已下载的模型目录。'
const deepHint = '点「深度检测」实际跑一次推理确认。'

function item(name: string, status: HardwareCheckStatus, detail: string, action?: string): HardwareCheckItem {
  return { name, status, detail, ...(action ? { action } : {}) }
}

async function row(name: string, check: () => Promise<HardwareCheckItem>): Promise<HardwareCheckItem> {
  try {
    return await check()
  } catch (error) {
    mainError('hardware-check', name + '检查失败', error)
    return item(name, 'limited', '检查未完成，详细原因见应用日志。', '检查相关设置后重新检测。')
  }
}

function run(binary: string, args: string[], env?: NodeJS.ProcessEnv) {
  return runLogged('hardware-check', binary, args, { timeoutMs: 8_000, failOnNonZero: false, spawn: { env, ...(isAbsolute(binary) ? { cwd: dirname(binary) } : {}) } })
}

async function disk(name: string, dir: string, note?: string): Promise<HardwareCheckItem> {
  try {
    await access(dir, constants.W_OK)
    const fs = await statfs(dir)
    const remaining = fs.bavail * fs.bsize
    const limited = remaining < 10 * 1024 ** 3 || Boolean(note)
    return item(name, limited ? 'limited' : 'ready', [
      '可用 ' + gib(remaining), note
    ].filter(Boolean).join(' · '), limited ? '可在「设置 → 存储」更换缓存盘，下载模型前检查资料库所在卷的空间。' : undefined)
  } catch {
    return item(name, 'limited', '目录未建立、不可写或无法读取卷容量。', '检查目录是否在线、是否可写以及剩余容量。')
  }
}

async function adapter(): Promise<HardwareCheckItem> {
  for (const cmd of nvidiaSmiCandidates()) {
    const result = await run(cmd, ['--query-gpu=name,memory.total,driver_version', '--format=csv,noheader,nounits'])
    if (result.ok && result.stdout.trim()) {
      const detail = result.stdout.trim().split(/\r?\n/).map((line) => {
        const [name, memory, driver] = line.split(',').map((field) => field.trim())
        return [name, Number.isFinite(Number(memory)) ? gib(Number(memory) * 1024 ** 2) + ' 显存' : '显存未知', '驱动 ' + (driver || '未知')].join(' · ')
      }).join(' / ')
      return item('显卡与驱动', 'ready', detail)
    }
  }
  const info = await app.getGPUInfo('basic') as {
    gpuDevice?: Array<{ deviceString?: string; vendorString?: string; vendorId?: number; deviceId?: number; driverVersion?: string }>
  }
  const devices = (info.gpuDevice ?? []).map((gpu) => [
    gpu.deviceString || gpu.vendorString || (gpu.vendorId ? 'PCI ' + gpu.vendorId.toString(16) + ':' + gpu.deviceId?.toString(16) : ''),
    gpu.driverVersion && '驱动 ' + gpu.driverVersion
  ].filter(Boolean).join(' · ')).filter(Boolean)
  return item('显卡与驱动', 'limited',
    devices.length ? devices.join(' / ') + '；专用显存未能读取。' : '无法读取显卡信息。',
    '如需确认专用显存，可查看 Windows 任务管理器的「性能 → GPU」。')
}

async function ffmpegDevice(name: 'CUDA' | 'Vulkan', binary: string | null): Promise<HardwareCheckItem> {
  if (!binary) return item(name, 'limited', '缺少 FFmpeg，未能运行设备探测。')
  const r = await run(binary, [
    '-v', 'error', '-init_hw_device', name.toLowerCase() + '=diag', '-f', 'lavfi', '-i', 'color=s=320x240',
    '-frames:v', '1', '-f', 'null', '-'
  ])
  return item(name, r.ok ? 'ready' : 'limited',
    r.ok ? 'FFmpeg 已创建该类型的计算设备。' : 'FFmpeg 无法创建该类型的计算设备。',
    r.ok ? undefined : '检查显卡驱动与 FFmpeg 构建，再查看下方相关引擎的结果。')
}

async function ortCheck(name: 'ONNX Runtime CPU' | 'ONNX DirectML', provider: 'cpu' | 'dml'): Promise<HardwareCheckItem> {
  // 单节点 Identity 模型，输入 / 输出为 float[1]，opset 13。只验证推理提供器，无需下载模型。
  const model = Buffer.from('08083a370a100a017812017922084964656e746974791201675a0f0a0178120a0a08080112040a020801620f0a0179120a0a08080112040a0208014202100d', 'hex')
  try {
    const ort = require('onnxruntime-node') as typeof import('onnxruntime-node')
    if (!ort.listSupportedBackends().some((entry) => entry.name === provider && entry.bundled)) {
      return item(name, 'unavailable', '当前安装未提供此推理后端。', '重新安装 Windows 正式版，或使用可用的 CPU 后端。')
    }
    const session = await ort.InferenceSession.create(model, {
      executionProviders: [provider], intraOpNumThreads: 1, interOpNumThreads: 1,
      ...(provider === 'dml' ? { enableMemPattern: false, executionMode: 'sequential' } : {})
    })
    try {
      const result = await session.run({ x: new ort.Tensor('float32', Float32Array.of(7), [1]) })
      if (result.y.data[0] !== 7) throw new Error('Identity result')
      return item(name, 'ready', '随包引擎已打开会话并完成一次推理。')
    } finally {
      await session.release()
    }
  } catch (error) {
    mainError('hardware-check', name + '推理失败', error)
    return item(name, 'unavailable', '安装中的推理后端加载或运行失败。', '更新显卡驱动或重新安装软件。')
  }
}

let running: Promise<HardwareCheckItem[]> | undefined

export function runHardwareCheck(): Promise<HardwareCheckItem[]> {
  if (!running) running = collect().finally(() => { running = undefined })
  return running
}

async function collect(): Promise<HardwareCheckItem[]> {
  const cache = cacheBaseInfo()
  const memory = totalmem()
  const basic = [
    item('操作系统与处理器', process.platform === 'win32' && arch() === 'x64' && Number(release().split('.')[0]) >= 10 ? 'ready' : 'limited',
      process.platform + ' ' + release() + ' · ' + arch() + ' · ' + (cpus()[0]?.model ?? 'CPU 未知') + ' · ' + availableParallelism() + ' 线程'),
    item('内存', memory >= 8 * 1024 ** 3 ? 'ready' : 'limited', '总计 ' + gib(memory) + ' · 当前可用 ' + gib(freemem()),
      memory < 8 * 1024 ** 3 ? '建议至少 8 GiB。大型模型需要更多内存。' : undefined)
  ]
  const settings = loadApiSettings()
  const binaries = resolveBinaries()
  const gpu = probeGpu()
  const cpuOrt = ortCheck('ONNX Runtime CPU', 'cpu')
  const cuda = row('CUDA', async () => ffmpegDevice('CUDA', (await binaries).ffmpeg))
  const audioCpp = checkAudioCpp()
  const dml = ortCheck('ONNX DirectML', 'dml')

  function local(name: string, id: ApiProviderId, inspect: (fields: Record<string, string>, present: boolean) => Promise<HardwareCheckItem>) {
    return row(name, async () => {
      const config = (await settings).providers[id]
      return inspect(config.fields, installedModels(config.models).length > 0)
    })
  }

  function engineResult(name: string, started: boolean, model: boolean, detail: string, action = missingEngine): HardwareCheckItem {
    if (!started) return item(name, 'unavailable', detail, action)
    if (!model) return item(name, 'limited', detail + ' · 未找到模型。', missingModel)
    return item(name, 'unverified', detail + ' · 已找到模型文件，尚未实际推理。', deepHint)
  }

  async function asr(kind: 'whisper' | 'sherpa', name: string, fields: Record<string, string>) {
    const runtime = kind === 'whisper' ? await resolveWhisperRuntime(fields) : await resolveSherpaRuntime(fields)
    if (!runtime.binary) return engineResult(name, false, false, runtime.message)
    const launch = await run(runtime.binary, ['--help'])
    // CLI 的 --help 可能以 1 返回。需要实际输出帮助，排除找不到 DLL、崩溃等失败。
    const started = launch.ok || (launch.code === 1 && /usage|options/i.test(launch.stdout + launch.stderr))
    const model = 'modelPath' in runtime ? Boolean(runtime.modelPath) : Boolean(runtime.modelDir)
    if (kind === 'whisper' && started && (await cuda).status !== 'ready') {
      return item(name, 'unavailable', 'Whisper 引擎可启动，当前未验证到 NVIDIA CUDA。', '安装或更新 NVIDIA 驱动，也可使用 Sherpa CPU 转写。')
    }
    const backend = kind === 'whisper' ? 'CUDA' : sherpaProvider(runtime.binary, fields.backend)
    return engineResult(name, started, model, (started ? '引擎已启动 · ' + backend : '引擎无法启动') + ' · ' + basename(runtime.binary))
  }

  const details = await Promise.all([
    disk('缓存磁盘', cache.dir, cache.reason),
    disk('模型与引擎磁盘', resolveLibRoot()),
    row('显卡与驱动', adapter),
    row('视频导入、预览与导出', async () => {
      const status = await gpu
      if (!status.ffmpeg || !status.ffprobe) return item('视频导入、预览与导出', 'unavailable', status.message, '重新安装软件或检查 FFmpeg 与 FFprobe 的路径。')
      const encode = await run(status.ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'color=s=320x240', '-frames:v', '1', '-c:v', 'libx264', '-f', 'null', '-'])
      const available = encode.ok || status.hasNvenc
      return item('视频导入、预览与导出', !available ? 'unavailable' : status.hasNvenc ? 'ready' : 'limited',
        'FFmpeg / FFprobe 已启动 · H.264 软编 ' + (encode.ok ? '通过' : '失败') + ' · NVENC ' + (status.hasNvenc ? '通过' : '不可用') + ' · ' + status.message,
        status.hasNvenc && available ? undefined : '硬件编码不可用时选 H.264 软件编码，或检查显卡驱动。')
    }),
    cuda,
    row('Vulkan', async () => ffmpegDevice('Vulkan', (await binaries).ffmpeg)),
    cpuOrt,
    dml,
    local('Whisper 本地转写', 'whisper', (fields) => asr('whisper', 'Whisper 本地转写', fields)),
    local('Sherpa 本地转写', 'sherpa', (fields) => asr('sherpa', 'Sherpa 本地转写', fields)),
    local('AI 视频抠像', 'matting', async (_fields, model) => {
      const started = (await cpuOrt).status === 'ready'
      return engineResult('AI 视频抠像', started, model, started ? 'ONNX CPU 推理通过' : 'ONNX CPU 推理失败')
    }),
    local('本地 AI 出图', 'sd', async (fields, model) => {
      const engine = await resolveSdEngine(fields)
      const status = await testLocalProvider('sd', fields)
      return engineResult('本地 AI 出图', status.ok, model,
        status.ok ? engine.label + ' 引擎已启动 · ' + basename(engine.binary) : '出图引擎未就绪。请在「API 配置 → 本地 AI 出图」查看测试详情。')
    }),
    ...(['tts', 'music'] as const).map((kind) => {
      const name = kind === 'tts' ? '本地配音（audio.cpp）' : '本地音乐（audio.cpp）'
      return local(name, 'yue', async () => {
        const [{ started, detail }, config] = await Promise.all([audioCpp, settings])
        return engineResult(name, started, installedModels(config.providers.yue.models, kind).length > 0, detail)
      })
    }),
    local('本地 AI 对话', 'llama', async (fields, model) => {
      const engineDir = findLlamaEngine(fields)
      const result = engineDir ? await run(join(engineDir, 'llama-server.exe'), ['--version']) : null
      return engineResult('本地 AI 对话', Boolean(result?.ok), model, result?.ok ? 'llama-server 已启动' : 'llama-server 不可用')
    }),
    row('AI 对口型', async () => {
      const state = await lipSyncStatus()
      const engine = await dml
      const cpu = await cpuOrt
      const usable = state.musetalk.installed && (engine.status === 'ready' || cpu.status === 'ready')
      const detail = (usable ? 'MuseTalk 模型已找到 · ' + (engine.status === 'ready' ? 'DirectML' : 'CPU')
        : state.musetalk.installed ? 'MuseTalk 模型已下载，ONNX 引擎不可用' : 'MuseTalk 模型待下载')
        + ' · LatentSync ' + (state.latentsync.ready ? '已配置' : '未就绪')
        + ' · TBDub ' + (state.tbdub.ready ? '已配置' : '未就绪')
      return item('AI 对口型', usable ? 'unverified' : state.latentsync.ready || state.tbdub.ready ? 'limited' : 'unavailable', detail,
        usable ? deepHint : '可在「API 配置 → AI 对口型」下载模型并试跑。')
    }),
    row('音效搜索与描述', async () => {
      const state = await audioModelsStatus()
      const clap = state.clap.installed && (await cpuOrt).status === 'ready'
      return item('音效搜索与描述', clap || state.caption.installed ? 'unverified' : 'unavailable',
        'CLAP ' + (clap ? '文件与运行库已就绪' : '模型或运行库未就绪')
        + ' · 描述模型 ' + (state.caption.installed ? '已找到文件' : '待下载'),
        clap || state.caption.installed ? deepHint : '可在「API 配置 → 听音模型」下载所需模型。')
    }),
    row('Blender 插件功能', async () => {
      const path = await findBlender()
      const version = path ? await run(path, ['--version']) : null
      return item('Blender 插件功能', version?.ok ? 'unverified' : 'unavailable',
        version?.ok ? (version.stdout.trim().split(/\r?\n/)[0] || 'Blender 已启动') + ' · 插件和工程依赖需在各功能页确认。' : 'Blender 未安装或无法启动。',
        version?.ok ? '点「深度检测」在后台模式实际运行一次 Blender；插件在各功能页确认。' : '在「设置」选定 Blender 版本并检查所需插件。')
    }),
    row('MetaHuman 数字人主播', async () => {
      const setup = await metahumanSetupStatus()
      const connection = await metahumanStatus()
      if (connection.ok) return item('MetaHuman 数字人主播', 'ready', '已连接运行中的虚幻引擎 ' + connection.engineVersion + ' 出片接口。')
      const compatible = setup.engines.find((engine) => engine.compatible)
      return item('MetaHuman 数字人主播', compatible ? 'limited' : 'unavailable',
        setup.message || '已找到 UE ' + compatible?.version + (compatible?.upToDate ? '，引擎内插件已是最新版。' : '，需确认引擎或工程中的插件安装。'),
        '在「设置 → 实验性功能」安装插件，然后在 UE 打开数字人演播室的出片接口。')
    }),
    row('自动发布浏览器', async () => {
      const installed = browserInfos().filter((browser) => browser.installed)
      return item('自动发布浏览器', installed.length ? 'unverified' : 'unavailable',
        installed.length ? installed.map((browser) => browser.name).join(' / ') + ' 已找到，发布账号需单独登录。' : '没有找到 Edge 或 Chrome。',
        installed.length ? '点「深度检测」在后台实际启动一次浏览器；发布账号在自动发布窗口登录。' : '安装 Microsoft Edge 或 Google Chrome。')
    })
  ])
  return [...basic, ...details]

  async function checkAudioCpp() {
    const fields = (await settings).providers.yue.fields
    const engine = await resolveYueEngine(fields)
    if (!engine.binary) return { started: false, detail: '未找到 audio.cpp 引擎。' }
    const launch = await run(engine.binary, ['--help'], buildYueEnv(engine))
    const started = launch.ok || (launch.code === 1 && /usage|options/i.test(launch.stdout + launch.stderr))
    const cudaReady = (await cuda).status === 'ready'
    return { started: started && cudaReady, detail: started ? cudaReady ? 'audio.cpp 引擎已启动 · NVIDIA 显卡可见' : 'audio.cpp 已启动，未检测到可用的 NVIDIA 运行环境。' : 'audio.cpp 启动失败，请检查 CUDA 12 运行库。' }
  }
}
