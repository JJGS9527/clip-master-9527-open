/**
 * 本地原生引擎（sd-cli / sd-server、whisper-cli、sherpa-onnx、audio.cpp、llama-server…）失败时，
 * 把「退出码 + 最后几行输出」翻成用户一眼能看懂的话：**出了什么事、为什么、下一步点哪里**。
 *
 * ## 为什么要有这一层
 *
 * 2026-11-25 用户日志（RTX 3060，安装版）：sd15 出图连续十几次失败，界面上显示的是
 * 「生成失败：[K [I] loading tensors completed, taking 0.21s …」一截原始日志，
 * 后面跟着「张量形状不匹配，基本都是组件挑错了」—— 这句是错的：
 * 旧的嗅探用 `/tensor|shape/` 去匹配，正常的进度行「loading tensors completed」就命中了。
 * 真正的情况是 sd-cli 在开始采样时被强制终止（退出码 3221226505 = 0xC0000409），没留下原因。
 * 用户既看不懂，也被引到了错误的方向（去换组件）。
 *
 * 原则：
 * - 只用**具体的报错短语**匹配，不用 tensor / shape / memory 这种正常日志里也会出现的单词；
 * - 匹配不到具体短语时按 Windows 退出码（NTSTATUS）解释，退出码也认不出就照实说「没留下原因」；
 * - 结论里给出可以照做的步骤，原始输出只进日志。
 */
import { join } from 'node:path'
import type { RunLoggedResult } from './runLog'
import { runLogged } from './runLog'
import { mainLog } from './fileLog'

export type NativeFailure = {
  /** 一句话：出了什么事（界面上的主信息） */
  title: string
  /** 为什么会这样（可能有几种原因时按可能性排） */
  cause: string
  /** 照着做的步骤，按先后排 */
  fixes: string[]
  /** 归类，给日志 / 计数用 */
  kind:
  | 'spawn'
  | 'timeout'
  | 'vram'
  | 'ram'
  | 'driver-old'
  | 'gpu-unsupported'
  | 'no-gpu'
  | 'gpu-lost'
  | 'vulkan-missing'
  | 'cuda-error'
  | 'dll'
  | 'cpu-unsupported'
  | 'file-broken'
  | 'file-missing'
  | 'file-read'
  | 'model-unknown'
  | 'model-mismatch'
  | 'assert'
  | 'crash'
  | 'killed'
  | 'exit'
  /** 退出码的十六进制写法（0xC0000409），没有就空 */
  codeHex: string
  /** 从输出里摘出来的那一行原始报错（有的话），给懂行的人和日志看 */
  evidence: string
}

export type NativeFailureContext = {
  /** 给用户看的引擎名：「出图引擎（sd.cpp）」「语音识别引擎（whisper.cpp）」 */
  engineName: string
  /** 这次用的是哪种加速：决定崩溃时往显卡驱动方向提示 */
  accel?: 'cuda' | 'vulkan' | 'cpu'
  /** 显卡信息（有 N 卡时） */
  gpu?: NvidiaInfo | null
  /** 换引擎的入口说明，例如「API 配置 → Stable Diffusion.cpp → 引擎」 */
  settingsPath?: string
  /** 同类的另一种引擎装好了没有（CUDA 崩了能不能换 Vulkan 试） */
  otherAccelInstalled?: boolean
  /** 这一步的规模，降一档能缓解时写出来：「把尺寸降到 512×512」 */
  smallerTry?: string
  /** 超时时长（分钟），给超时那条用 */
  timeoutMinutes?: number
}

export type NvidiaInfo = { name: string; driver: string; vramMB: number; usedMB: number }

/** CUDA 12 版引擎在 Windows 上要的最低驱动（CUDA 12.0 GA：527.41） */
const CUDA12_MIN_DRIVER = 527.41

export function hexCode(code: number | null | undefined): string {
  if (code === null || code === undefined || !Number.isFinite(code)) return ''
  const unsigned = code < 0 ? code + 0x1_0000_0000 : code
  return unsigned > 0xffff ? `0x${unsigned.toString(16).toUpperCase().padStart(8, '0')}` : ''
}

/** 输出里第一处匹配到的那一行（去掉日志前缀，截短），当证据给出来 */
function lineOf(text: string, re: RegExp): string {
  const line = text.split(/\r?\n|\s\|\s/).find((item) => re.test(item)) ?? ''
  return line.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200)
}

function driverAdvice(gpu: NvidiaInfo | null | undefined): string {
  const current = gpu?.driver ? `（这台电脑现在是 ${gpu.driver}）` : ''
  return `到 NVIDIA 官网或 GeForce Experience 把显卡驱动更新到最新版${current}，装完重启电脑`
}

function switchEngine(ctx: NativeFailureContext): string {
  const where = ctx.settingsPath ? `「${ctx.settingsPath}」` : '设置'
  if (ctx.accel === 'cuda') {
    return ctx.otherAccelInstalled
      ? `在${where}里把引擎改成 Vulkan 再试（已经装好了，不用下载）`
      : `在${where}里把引擎改成 Vulkan 再试（没装的话在「引擎配置 → 下载引擎」里装「Vulkan 新版」）`
  }
  if (ctx.accel === 'vulkan') return `有 N 卡的话在${where}里把引擎改成 CUDA 再试`
  return ''
}

/**
 * 解释一次失败。拿不出任何线索时也返回一条（「没留下原因」+ 通用步骤），不返回空：
 * 界面上宁可说「不知道为什么」，也不要贴一截原始日志。
 */
export function explainNativeFailure(result: Pick<RunLoggedResult, 'code' | 'signal' | 'stdout' | 'stderr' | 'timedOut' | 'spawnError'>, ctx: NativeFailureContext): NativeFailure {
  const out = `${result.stdout || ''}\n${result.stderr || ''}`
  const code = result.code
  const codeHex = hexCode(code)
  const name = ctx.engineName
  const gpuLike = ctx.accel === 'cuda' || ctx.accel === 'vulkan'
  const make = (kind: NativeFailure['kind'], title: string, cause: string, fixes: Array<string | false | undefined>, evidence = ''): NativeFailure => ({
    kind,
    title,
    cause,
    fixes: fixes.filter((item): item is string => Boolean(item)),
    codeHex,
    evidence
  })

  if (result.spawnError) {
    const denied = /EACCES|EPERM|access is denied|拒绝访问/i.test(result.spawnError)
    return denied
      ? make('spawn', `${name}被系统或杀毒软件拦住了，没能启动`, '杀毒软件（含 Windows 安全中心）可能把引擎文件当成可疑程序隔离或阻止运行。', [
        '打开杀毒软件 / Windows 安全中心的「保护历史记录」，把被拦的文件恢复并加入信任',
        '把软件的库目录（用户数据/lib）加入杀毒软件的排除列表',
        '回到软件里重新下载这个引擎'
      ], result.spawnError)
      : make('spawn', `${name}的程序文件找不到，没能启动`, '引擎文件不在了：没装完、被删了，或者被杀毒软件隔离了。', [
        '在「API 配置」对应引擎的「引擎配置 → 下载引擎」里重新安装',
        '还是不行就检查杀毒软件有没有隔离它'
      ], result.spawnError)
  }
  if (result.timedOut) {
    return make('timeout', `${name}超过 ${ctx.timeoutMinutes ?? '规定'} 分钟没有完成，已强制结束`, gpuLike ? '一般是显存不够、引擎退到了很慢的方式在算，或者显卡被别的程序占满了。' : '这台电脑算得太慢（没有用上显卡）。', [
      '关掉占显卡的程序（游戏、直播软件、别的 AI 工具）再试',
      ctx.smallerTry,
      gpuLike ? undefined : '有 N 卡的话换成 CUDA 版引擎'
    ])
  }

  // ── 具体的报错短语（按可信度排）──
  let m = lineOf(out, /out of memory|cudaErrorMemoryAllocation|ErrorOutOfDeviceMemory|OutOfDeviceMemory|cannot make enough memory available|failed during weight preparation|failed to allocate (?:CUDA|Vulkan|compute|buffer)|not enough space in the (?:context|buffer)/i)
  if (m) {
    const vram = ctx.gpu?.vramMB ? `这块显卡共 ${Math.round(ctx.gpu.vramMB / 1024)} GB 显存` : ''
    return make('vram', `显存不够，${name}没算完`, `${vram ? `${vram}，` : ''}这次的模型 / 尺寸放不下，或者显存被别的程序占着。`, [
      '关掉占显存的程序（游戏、直播软件、浏览器里的网页游戏、别的 AI 工具）再试',
      ctx.smallerTry,
      '还不行就换一个更小的模型'
    ], m)
  }
  m = lineOf(out, /std::bad_alloc|bad allocation|failed to allocate host memory|Not enough memory resources/i)
  if (m || code === -1073741801 /* 0xC0000017 */ || code === -1073741523 /* 0xC000012D */ || code === 3221225495 || code === 3221225773) {
    return make('ram', `电脑内存（不是显存）不够，${name}被迫退出`, '模型要先读进内存。内存小、或者别的程序占得多时就会这样；系统虚拟内存（页面文件）太小也会。', [
      '关掉暂时不用的程序和浏览器标签页再试',
      '在 Windows「高级系统设置 → 性能 → 虚拟内存」里改成「自动管理所有驱动器的分页文件大小」',
      ctx.smallerTry,
      '换一个更小的模型（文件越小占内存越少）'
    ], m)
  }
  m = lineOf(out, /driver version is insufficient|cudaErrorInsufficientDriver|CUDA driver is a stub|unsupported toolchain|PTX JIT compil/i)
  if (m) {
    return make('driver-old', '显卡驱动太旧，CUDA 版引擎用不了', `CUDA 12 版引擎至少要 ${CUDA12_MIN_DRIVER} 版的 NVIDIA 驱动。`, [driverAdvice(ctx.gpu), switchEngine(ctx)], m)
  }
  m = lineOf(out, /no kernel image is available|cudaErrorNoKernelImageForDevice|invalid device function/i)
  if (m) {
    return make('gpu-unsupported', `这块显卡${ctx.gpu?.name ? `（${ctx.gpu.name}）` : ''}不在 CUDA 版引擎的支持范围里`, '引擎没有为这一代显卡编译 CUDA 代码（太老的卡常见，比如 GTX 900 系以前）。', [switchEngine(ctx) || '换成 Vulkan 版引擎再试'], m)
  }
  m = lineOf(out, /no CUDA-capable device|cudaErrorNoDevice|ggml_cuda_init: failed|CUDA driver.*not (?:found|installed)|nvcuda\.dll/i)
  if (m) {
    return make('no-gpu', `${name}找不到可用的 NVIDIA 显卡`, '没有 N 卡、N 卡驱动没装好，或者是远程桌面 / 虚拟机里看不到显卡。', [driverAdvice(ctx.gpu), switchEngine(ctx)], m)
  }
  m = lineOf(out, /VK_ERROR_DEVICE_LOST|ErrorDeviceLost|DeviceLostError|device lost/i)
  if (m) {
    return make('gpu-lost', '显卡驱动在计算中途重置了，这次没算完', '显卡驱动崩溃或超时重启（屏幕闪一下黑就是这个）。常见于驱动有问题、显卡超频、电源供电不稳。', [
      driverAdvice(ctx.gpu),
      '显卡有超频的话先恢复默认频率',
      ctx.smallerTry,
      switchEngine(ctx)
    ], m)
  }
  m = lineOf(out, /ErrorIncompatibleDriver|vkCreateInstance failed|No Vulkan devices|ggml_vulkan: No devices found|vulkan-1\.dll/i)
  if (m) {
    return make('vulkan-missing', '这台电脑的显卡驱动不支持 Vulkan，Vulkan 版引擎用不了', '显卡驱动太旧，或者只有系统自带的基本显示驱动。', [
      '到显卡厂商官网（NVIDIA / AMD / Intel）下载安装最新显卡驱动，装完重启',
      ctx.accel === 'vulkan' ? '有 N 卡的话换成 CUDA 版引擎' : undefined
    ], m)
  }
  m = lineOf(out, /CUBLAS_STATUS_[A-Z_]+|cublas.*(?:failed|error)/i)
  if (m) {
    return make('cuda-error', 'CUDA 数学库（cuBLAS）出错，这次没算完', 'CUDA 运行库和显卡驱动版本对不上，或者运行库文件不完整。', [
      driverAdvice(ctx.gpu),
      '在「引擎配置 → 下载引擎」里重新安装「CUDA 12 运行库」',
      switchEngine(ctx)
    ], m)
  }
  m = lineOf(out, /CUDA error|cudaError\w+/i)
  if (m) {
    return make('cuda-error', `显卡计算出错（CUDA），${name}没算完`, '多半是显卡驱动或 CUDA 运行库的问题。', [driverAdvice(ctx.gpu), switchEngine(ctx), ctx.smallerTry], m)
  }
  m = lineOf(out, /invalid magic|header too large|unexpected end of file|unexpected EOF|failed to read (?:the )?(?:file|tensor|model)|safetensors.*(?:invalid|corrupt|error)|gguf.*(?:invalid|failed to read)|file is (?:truncated|corrupt)/i)
  if (m) {
    return make('file-broken', '模型文件不完整或已损坏', '多半是下载中断过、没下完，或者磁盘出错。', ['在「API 配置」的模型列表里把这个模型删掉重新下载'], m)
  }
  m = lineOf(out, /get sd version from file failed|unknown model|unsupported model (?:type|version|architecture)|unknown (?:model )?architecture|model version.*unknown/i)
  if (m) {
    return make('model-unknown', `${name}不认识这个模型`, '引擎版本太旧，不支持这个模型；或者这个文件根本不是这类引擎用的模型。', [
      '在「引擎配置 → 下载引擎」里装最新版引擎',
      '确认模型是从本软件的模型列表里下载的'
    ], m)
  }
  m = lineOf(out, /tensor '[^']*' has wrong shape|shape mismatch|tensor shape mismatch|wrong number of (?:dimensions|elements)|expected shape/i)
  if (m) {
    return make('model-mismatch', '模型和配套文件（VAE / 文本编码器）对不上', '配套文件不是这个模型家族的。', ['在「API 配置」里点这个模型旁边的「下载」，把缺的 / 对不上的配套文件补成官方那一份'], m)
  }
  m = lineOf(out, /GGML_ASSERT\([^)]*\) failed|GGML_ABORT|ggml_abort/i)
  if (m) {
    return make('assert', `${name}内部检查没通过，中止了`, '通常是模型、配套文件和引擎版本不搭，或者这组参数引擎不支持。', [
      '换一个模型试试，能出图就说明是这个模型的问题',
      '在「引擎配置 → 下载引擎」里装最新版引擎',
      ctx.smallerTry
    ], m)
  }
  m = lineOf(out, /(?:failed to open|cannot open|could not open|no such file|file not found|does not exist)\b.*/i)
  if (m) {
    return make('file-missing', `${name}找不到它要读的文件`, '模型或配套文件被移走了、没下载完，或者路径里有引擎读不了的字符。', ['在「API 配置」里重新检查模型目录，点「测试连接」看缺什么'], m)
  }

  // ── 认 Windows 退出码 ──
  const u = code === null || code === undefined ? null : code < 0 ? code + 0x1_0000_0000 : code
  const where = codeHex ? `（退出码 ${codeHex}）` : ''
  if (u === 0xc0000135 || u === 0xc0000139 || u === 0xc0000142 || u === 0xc000007b) {
    return make('dll', `${name}缺少运行库，没能启动${where}`, '引擎要的 DLL 文件缺了或版本不对（VC++ 运行库、CUDA 运行库、引擎自带的加速库）。', [
      '在「引擎配置 → 下载引擎」里重新安装这个引擎（CUDA 版会连 CUDA 12 运行库一起装）',
      '安装微软 Visual C++ 2015–2022 运行库（x64）',
      '检查杀毒软件有没有隔离引擎目录里的 .dll'
    ])
  }
  if (u === 0xc000001d) {
    return make('cpu-unsupported', `这台电脑的 CPU 太老，${name}跑不了${where}`, '引擎用到了这颗 CPU 不支持的指令（AVX / AVX2）。', ['换一台近几年的电脑；或者换成在线（云端）模型'])
  }
  if (u === 0xc0000006) {
    return make('file-read', `${name}读模型文件时出错${where}`, '模型放在移动硬盘 / 网络盘 / 正在休眠的硬盘上，或者文件被杀毒软件锁着在扫描。', [
      '把模型目录挪到本机的固态硬盘上（在「API 配置」里改模型目录）',
      '把模型目录加入杀毒软件的排除列表'
    ])
  }
  if (u === 0xc000013a || result.signal === 'SIGTERM' || result.signal === 'SIGKILL') {
    return make('killed', `${name}被结束了${where}`, '程序被手动结束、被系统关掉，或者电脑进入了睡眠。', ['重新再点一次'])
  }
  if (u === 0xc0000409 || u === 0xc0000005 || u === 0xc0000374 || u === 0xe06d7363 || u === 0xc00000fd || u === 0xc0000602) {
    const what =
      u === 0xc0000005 ? '访问了不该访问的内存' : u === 0xc0000374 ? '内存数据被破坏' : u === 0xc00000fd ? '栈溢出' : '自己中止了运行'
    return gpuLike
      ? make('crash', `${name}在显卡计算时崩溃了，没有留下错误原因${where}`, `引擎${what}。显卡加速的引擎这样退出，最常见的原因依次是：显卡驱动太旧或有问题、CUDA 运行库和驱动不搭、显存 / 内存不够。${ctx.gpu ? `这台电脑：${ctx.gpu.name}${ctx.gpu.driver ? `，驱动 ${ctx.gpu.driver}` : ''}${ctx.gpu.vramMB ? `，显存 ${Math.round(ctx.gpu.vramMB / 1024)} GB` : ''}。` : ''}`, [
        driverAdvice(ctx.gpu),
        switchEngine(ctx),
        ctx.smallerTry ? `${ctx.smallerTry}，能出图就说明是显存 / 内存不够` : undefined,
        '都不行的话把日志（preview.log）发给我们'
      ])
      : make('crash', `${name}崩溃了，没有留下错误原因${where}`, `引擎${what}。常见原因：内存不够、模型文件损坏、路径里有引擎读不了的字符。`, [
        '关掉别的大程序再试',
        '把这个模型删掉重新下载',
        '都不行的话把日志（preview.log）发给我们'
      ])
  }
  // 先找末尾几行里真正报错的那句（「audiocpp_cli failed: CosyVoice3 requires reference audio」），
  // 找不到再退回原来的取法 —— 原来固定取倒数第三行，常常取到启动时的「ggml_cuda_init: found 1 CUDA devices」
  const tail = out.split(/\r?\n/).filter((line) => line.trim())
  const last =
    lineOf(tail.slice(-6).join('\n'), /failed|error|requires|exception|invalid|not found|失败|错误/i) || lineOf(tail.slice(-3).join('\n'), /\S/)
  if (code === 0) {
    return make('exit', `${name}运行完了，但没有产出可用的结果`, last ? `引擎最后说的是：${last}` : '引擎没有说明原因。', [
      '参数恢复默认再试一次',
      '换一个模型试试',
      '都不行的话把日志（preview.log）发给我们'
    ], last)
  }
  return make('exit', `${name}出错退出了${code !== null && code !== undefined ? `（退出码 ${codeHex || code}）` : ''}`, last ? `引擎最后说的是：${last}` : '引擎没有说明原因。', [
    '再试一次',
    '在「API 配置」里点这个引擎的「测试连接」，看看缺什么',
    '都不行的话把日志（preview.log）发给我们'
  ], last)
}

/** 界面上显示的两段：message（出了什么事）+ hint（为什么、怎么办） */
export function failureText(failure: NativeFailure): { message: string; hint: string } {
  const steps = failure.fixes.map((fix, index) => `${'①②③④⑤⑥'[index] ?? `${index + 1}.`} ${fix}`).join('  ')
  return {
    message: failure.title,
    hint: `${failure.cause}${steps ? `  怎么办：${steps}` : ''}`
  }
}

let nvidiaCache: { at: number; info: NvidiaInfo | null } | null = null

/**
 * N 卡的名字、驱动版本、显存（nvidia-smi）。崩溃诊断要用：驱动版本是排查「换台电脑就出不了图」的第一条线索，
 * 以前日志里只记了显卡名字。查不到（没有 N 卡 / 没装驱动）返回 null。缓存 5 分钟。
 */
export async function nvidiaInfo(): Promise<NvidiaInfo | null> {
  if (nvidiaCache && Date.now() - nvidiaCache.at < 5 * 60_000) return nvidiaCache.info
  const candidates = [
    'nvidia-smi',
    join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'nvidia-smi.exe'),
    'C:\\Program Files\\NVIDIA Corporation\\NVSMI\\nvidia-smi.exe'
  ]
  let info: NvidiaInfo | null = null
  for (const cmd of candidates) {
    const result = await runLogged('nvidia-smi', cmd, ['--query-gpu=name,driver_version,memory.total,memory.used', '--format=csv,noheader,nounits'], {
      timeoutMs: 15_000,
      slowMs: 5000,
      failOnNonZero: false
    })
    if (result.spawnError || !result.ok) continue
    const [name = '', driver = '', total = '', used = ''] = (result.stdout.trim().split(/\r?\n/)[0] ?? '').split(',').map((part) => part.trim())
    if (!name) continue
    info = { name, driver, vramMB: Number(total) || 0, usedMB: Number(used) || 0 }
    break
  }
  nvidiaCache = { at: Date.now(), info }
  if (info) mainLog('gpu:nvidia', 'info', '显卡驱动信息', { 显卡: info.name, 驱动: info.driver, 显存MB: info.vramMB, 已用MB: info.usedMB, CUDA12最低驱动: CUDA12_MIN_DRIVER })
  return info
}

/** 驱动版本低于 CUDA 12 的最低要求（认不出版本号时返回 false，不误报） */
export function driverTooOldForCuda12(info: NvidiaInfo | null | undefined): boolean {
  const v = Number.parseFloat(info?.driver ?? '')
  return Number.isFinite(v) && v > 0 && v < CUDA12_MIN_DRIVER
}

export { CUDA12_MIN_DRIVER }
