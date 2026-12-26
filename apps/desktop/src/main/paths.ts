import { existsSync, mkdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { readdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, resolve, sep } from 'node:path'
import { app } from 'electron'
import { mainCount, mainError, mainLog, registerDiagnosticsSection } from './fileLog'
import { readStorageConfig } from './storageConfig'

/**
 * 所有落盘目录的唯一出处。
 *
 * ## 为什么要收口
 *
 * 在这之前，「产物该放哪」这件事散在 20 个文件、26 个写盘点里，各写一遍
 * `join(app.getPath(...), '...')`，并存着六套根目录来源：
 * `userData` / `temp` / `os.tmpdir()` / `process.cwd()` / `__dirname` / 盘根。
 * 直接后果有三个，都是真实发生过的：
 *
 * 1. **清理名单和实际目录漂移**。`tempSweep` 的名单写着 `kb-audio`，而音乐/音效产物
 *    早就搬到了 `userData\kb-audio` —— 于是每次启动都在扫一个不存在的 `temp\kb-audio`，
 *    真正的产物**永远不会被清**。同时 `kb-canvas-preview`、`kb-canvas-mask`、
 *    `kb-matting`、`kb-frames`、`kb-frameseq`、`kb-enc-probe-*` 全都不在名单里。
 * 2. **代理 / 胶片条 / 生成素材只有「手动清空」**，没有任何容量或时效上限，
 *    长期使用能攒出几十 GB，而用户不知道它们在哪。
 * 3. 想回答「缓存一共占了多少」「清缓存会删掉什么」都要先翻一遍全仓。
 *
 * ## 约定
 *
 * - 这里的每个路径值都和收口之前**逐字一致**。改路径会让已有缓存变成孤儿
 *   （代理路径还写进了工程文件，见 `AssetSchema.proxyPath`），所以收口和搬家
 *   必须分成两步做，这一步只收口。
 * - 需要目录存在的用 `ensure*` 版本；只要路径字符串的用 `*Dir()`。
 * - 临时工作目录一律经 {@link tempWorkDir} 申请，并登记在 {@link TEMP_WORK_DIRS} 里，
 *   这样清理名单不可能再和实际目录漂移。
 */

// ---------------------------------------------------------------------------
// 根目录
// ---------------------------------------------------------------------------

export function userDataRoot(): string {
  return app.getPath('userData')
}

/**
 * 旧版本的全局缓存根 `userData\缓存`。
 *
 * 现在只在两种情况下还用它：程序目录写不进去时的兜底；以及让旧工程里指向这里的文件
 * （代理、胶片条、配音…）照样能读（见 {@link legacyCacheDirs}）。
 */
export function legacyCacheRoot(): string {
  return join(userDataRoot(), '缓存')
}

/** 与本版用户数据并列，独立于源码和其他安装。 */
export function defaultCacheBase(): string {
  return join(dirname(userDataRoot()), '缓存')
}

// 默认导出目录与本版缓存、资产目录并列。自定义配置也以各自用户数据的上级为根。
export function programDir(): string {
  return dirname(userDataRoot())
}

/** 目录能不能写：建得出来、写得进一个探针文件。结果按目录记住（每个进程只探一次）。 */
const writableMemo = new Map<string, boolean>()
function dirWritable(dir: string): boolean {
  const key = rootKey(dir)
  const known = writableMemo.get(key)
  if (known !== undefined) return known
  let ok = false
  try {
    mkdirSync(dir, { recursive: true })
    const probe = join(dir, `.kb-write-probe-${process.pid}`)
    writeFileSync(probe, 'ok')
    unlinkSync(probe)
    ok = true
  } catch (error) {
    mainLog('paths', 'warn', '目录写不进去', { dir, detail: error instanceof Error ? error.message : String(error) })
  }
  writableMemo.set(key, ok)
  return ok
}

export type CacheBaseSource = 'custom' | 'default' | 'fallback'
export type CacheBaseInfo = {
  /** 实际在用的总缓存目录 */
  dir: string
  /** 来源：用户指定 / 默认（程序目录） / 兜底（前两者写不进去，退回 userData\缓存） */
  source: CacheBaseSource
  /** 兜底时说明原因 */
  reason?: string
}

let cacheBaseMemo: CacheBaseInfo | null = null

/**
 * 总缓存目录（「设置 → 缓存与资产 → 总缓存目录」）。
 *
 * **每个进程只解析一次**：代理、转场预览这些模块会把目录记在自己身上，
 * 中途换目录会出现「一半写新位置一半写旧位置」，所以换目录统一要求重启生效。
 *
 * 名字默认是中文的「缓存」：用户会去这个目录里翻东西（定格画面、抠像结果、配音），中文目录名
 * 对他们更友好。Node 写盘没问题，但**绝不能**把它当作原生引擎（sd / whisper /
 * audio.cpp）的输出目录 —— 那些 exe 在非 ASCII 路径上会 0xC0000409 崩掉或静默不产出，
 * 那种情况要走 `asciiSafeOutDir`。
 */
export function cacheBaseInfo(): CacheBaseInfo {
  if (cacheBaseMemo) return cacheBaseMemo
  const configured = readStorageConfig().cacheRoot?.trim()
  let reason = ''
  if (configured && isAbsolute(configured)) {
    if (dirWritable(configured)) cacheBaseMemo = { dir: resolve(configured), source: 'custom' }
    else reason = `指定的总缓存目录写不进去（${configured}）`
  }
  if (!cacheBaseMemo) {
    const fallbackDefault = defaultCacheBase()
    if (dirWritable(fallbackDefault)) {
      cacheBaseMemo = reason ? { dir: fallbackDefault, source: 'fallback', reason } : { dir: fallbackDefault, source: 'default' }
    } else {
      reason = reason || `程序目录写不进去（${fallbackDefault}）`
      cacheBaseMemo = { dir: legacyCacheRoot(), source: 'fallback', reason }
    }
  }
  mainLog('paths', cacheBaseMemo.source === 'fallback' ? 'warn' : 'info', '总缓存目录', { ...cacheBaseMemo })
  return cacheBaseMemo
}

/** 总缓存目录（全局缓存的根）。见 {@link cacheBaseInfo}。 */
export function cacheRoot(): string {
  return cacheBaseInfo().dir
}

/**
 * 旧版本放全局缓存的几个位置（和现在的总缓存目录不同的那些）。
 *
 * 旧工程里写着这些位置的路径（代理 `proxyPath`、生成到未保存工程缓存里的素材…），
 * 所以它们一直留在可读名单里；「设置 → 缓存与资产」可以把它们搬到总缓存目录、或者清掉。
 */
export function legacyCacheDirs(): Array<{ from: string; to: string; label: string }> {
  const base = cacheRoot()
  const pairs = [
    { from: legacyCacheRoot(), to: base, label: '缓存' },
    { from: join(userDataRoot(), 'proxies'), to: join(base, 'proxies'), label: '代理文件' },
    { from: join(userDataRoot(), 'transition-previews'), to: join(base, 'transition-previews'), label: '转场预览' },
    { from: join(userDataRoot(), 'kb-align'), to: join(base, 'kb-align'), label: '歌词对齐' }
  ]
  return pairs.filter((pair) => rootKey(pair.from) !== rootKey(pair.to))
}

/** 系统临时目录。`app.getPath('temp')` 和 `os.tmpdir()` 在 Windows 上同值，统一走前者。 */
export function tempRoot(): string {
  return app.getPath('temp')
}

function ensure(dir: string): string {
  try {
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  } catch (error) {
    // 建不出来就让调用方自己撞写入失败，这里只负责留痕（磁盘满、权限、路径过长）
    mainCount('paths.mkdirFailed')
    mainError('paths', '目录创建失败', error, { dir })
  }
  return dir
}

// ---------------------------------------------------------------------------
// userData 下的长期产物
// ---------------------------------------------------------------------------

/**
 * 预览代理（在总缓存目录下）。
 * 代理路径会被写进工程文件；换了总缓存目录之后，打开旧工程时 proxyQueue 会强制向主进程重新确认一遍，
 * 指向旧位置的路径会被换成新位置（搬过去的直接复用，没搬的按需重建）。
 */
export function proxyDir(): string {
  return join(cacheRoot(), 'proxies')
}

/** 时间线胶片条（sheet + meta）。 */
export function filmstripDir(): string {
  return join(cacheRoot(), '胶片条')
}

/** 转场预览小视频。目录里还有一个 version.txt，格式版本变了就整体作废。 */
export function transitionPreviewDir(): string {
  return join(cacheRoot(), 'transition-previews')
}

/** 开始页「最近项目」的缩略图（projectThumbs.ts，文件名带工程文件的修改时间，删了下次打开开始页重抽） */
export function projectThumbDir(): string {
  return join(cacheRoot(), '工程缩略图')
}

/** AI 出图 / 超分等产物入库后的持久位置。 */
export function generatedDir(): string {
  return join(userDataRoot(), 'kb-generated')
}

/**
 * 联网获取的素材（下载的图片 / 视频、网页截图）。路径会写进工程，只设容量不设时效。
 * 每个文件旁边有一份 `.source.json` 记着出处和授权。
 */
export function webMediaDir(): string {
  return join(userDataRoot(), 'web-media')
}

/** 故事板分镜图。 */
export function storyboardDir(): string {
  return join(userDataRoot(), 'kb-storyboard')
}

/** 自定义动效文档（MotionDoc）。 */
export function motionDocDir(): string {
  return join(userDataRoot(), 'motion-docs')
}

/**
 * 用户下载的开源字体。
 *
 * **刻意不进 {@link CACHE_LIMITS}**：这些是用户主动下载的资产，不是派生缓存。
 * 被「清理缓存」扫掉的后果是所有工程的版式在下次打开时静默变样（回退字体的
 * 字宽不同，换行位置会变），而用户完全不会把它和自己点过的那个清理按钮联系起来。
 *
 * 目录名用英文：字体文件要通过 `kb-media://` 交给渲染进程，中文路径虽然能用，
 * 但这一条链路上的 URL 编码问题更难排查，没必要冒这个风险。
 */
export function fontsDir(): string {
  return join(userDataRoot(), 'fonts')
}

/** 本地/云端 TTS 产物。 */
export function ttsDir(): string {
  return join(cacheRoot(), 'tts')
}

/** 云 ASR 上传用的转码 mp3。 */
export function asrCloudDir(): string {
  return join(cacheRoot(), 'asr-cloud')
}

/**
 * 云端出图 / 生视频 / 云配乐的暂存：厂商给的结果链接大多只有 24 小时（MiniMax 视频只有 1 小时），
 * 拿到就下到这里，再由 adoptResultPaths 搬进当前工程缓存。上传前转码的参考图也放这里。
 */
export function cloudMediaDir(): string {
  return join(cacheRoot(), 'cloud-media')
}

/** audio.cpp / YuE 的音乐与音效产物。 */
export function audioGenDir(): string {
  return join(userDataRoot(), 'kb-audio')
}
/**
 * 音色库：VoxCPM2 的音色锚点、「音色」页存下来的参考音频（saved/）、试听缓存（previews/）。
 * 放 userData 而不是缓存目录：清缓存不能把用户存的音色一起清掉。里面只有音频文件。
 */
export function voiceBankDir(): string {
  return join(userDataRoot(), 'tts-voices')
}

/** 歌词强制对齐的工作目录。 */
export function lyricAlignDir(): string {
  return join(cacheRoot(), 'kb-align')
}

/**
 * 抠像结果。
 *
 * 有工程目录时跟着工程走 —— 抠像很慢，换台机器打开同一个工程不该重抠一遍。
 * 没有（工程还没保存过）才退回 userData。
 */
export function mattingDir(projectDir?: string): string {
  if (projectDir && existsSync(projectDir)) return join(projectDir, '缓存', '抠像')
  return join(cacheRoot(), '抠像')
}

/** 画面定格。同抠像：有工程目录就跟着工程走。 */
export function freezeFrameDir(projectDir?: string): string {
  if (projectDir && existsSync(projectDir)) return join(projectDir, '缓存', '定格')
  return join(cacheRoot(), '定格')
}

export function autosaveDir(): string {
  return join(userDataRoot(), 'autosave')
}

export function recentProjectsFile(): string {
  return join(userDataRoot(), 'recent-projects.json')
}

export function apiSettingsFile(): string {
  return join(userDataRoot(), 'api-settings.json')
}

export function logDir(): string {
  return join(userDataRoot(), 'logs')
}

export function gpuCacheDir(): string {
  return join(userDataRoot(), 'gpu-cache')
}

/** 原生 exe + dll 的 ASCII 镜像兜底位置（首选是盘根，见 localRuntime）。 */
export function asciiRuntimeFallbackDir(): string {
  return join(userDataRoot(), 'ascii-runtime')
}

// ---------------------------------------------------------------------------
// 临时工作目录
// ---------------------------------------------------------------------------

/**
 * 所有会落在系统临时目录下的工作目录，连带它们的清理口径。
 *
 * **新增临时目录必须登记在这里**，否则它永远不会被清理 —— 这正是收口之前
 * `kb-canvas-preview` / `kb-canvas-mask` / `kb-matting` / `kb-frames` /
 * `kb-frameseq` 六个目录的实际状态。
 *
 * `prefix: true` 表示这是「`<名字>-<时间戳>` 形式的一次性目录」，要按前缀匹配整目录删。
 */
export const TEMP_WORK_DIRS = [
  { name: 'kb-asr', 用途: '语音识别工作目录（wav + 引擎输出）', prefix: false },
  { name: 'kb-frames', 用途: '给 AI 看的抽帧（抽完即删，这里是兜底）', prefix: false },
  { name: 'kb-frameseq', 用途: '帧序列（跨多次 AI 工具调用存活）', prefix: false },
  { name: 'kb-canvas', 用途: 'SD 出图产物（入库后会被复制到 kb-generated）', prefix: false },
  { name: 'kb-canvas-preview', 用途: 'SD 采样过程预览帧', prefix: false },
  { name: 'kb-video-gen', 用途: '本机生视频（sd.cpp vid_gen）的输入图和 PNG 序列帧（编成 mp4 后即删，这里是兜底）', prefix: true },
  { name: 'kb-canvas-mask', 用途: '画布蒙版', prefix: false },
  { name: 'kb-canvas-edit', 用途: '裁剪 / 放大 / 调色产物', prefix: false },
  { name: 'kb-matting', 用途: '抠像中间帧（in / out）', prefix: false },
  { name: 'kb-sticker', 用途: '贴纸抠图的解码中间图（抠完即删）', prefix: false },
  { name: 'kb-enc-probe', 用途: '编码器实测探测产物', prefix: false },
  { name: 'kb-vision-video', 用途: '发给视觉模型的压缩视频（读成 base64 后即删）', prefix: false },
  { name: 'kb-cover-anim', 用途: '封面 GIF 动图的逐帧中间件（编完即删）', prefix: false },
  { name: 'kb-upload-cover', 用途: '手动上传封面的临时截帧（写完即删）', prefix: false },
  { name: 'kb-mg-worker', 用途: 'MG 场景渲染进程的浏览器配置目录（GPU 缓存等，随时可删）', prefix: false },
  { name: 'kb-export', 用途: '分段导出中间件', prefix: true },
  { name: 'kb-composite', 用途: '复合导出中间件', prefix: true },
  { name: 'kb-camtrack', 用途: '摄像机跟踪（COLMAP）的抽帧和重建中间件（跟踪完即删，这里是兜底）', prefix: false },
  { name: 'kb-blender', 用途: '3D合成导入 Blender 工程时的导出脚本和任务文件（转完即删，这里是兜底）', prefix: false },
  { name: 'kb-icecube', 用途: '方块人口播（Ice Cube 插件）出片的任务目录：表演时间线、渲染用 .blend、PNG 序列帧（出完即删，这里是兜底）', prefix: true },
  { name: 'kb-singer', 用途: 'Blender 角色唱歌（角色主播插件）出片的任务目录：表演方案、渲染用 .blend、PNG 序列帧、成片音轨（出完即删，这里是兜底）', prefix: true },
  { name: 'kb-liveocr', 用途: '直播评论识别：系统文字识别的脚本和当前这一张评论区截图（每次识别覆盖，随时可删）', prefix: false },
  { name: 'kb-host', 用途: '角色主播（make_character_talk）编码中的成片和截出来的透明版（编完搬进工程缓存，这里是兜底）', prefix: true },
  { name: 'kb-sfx-ai', 用途: '听音模型：解码出的临时 PCM / WAV（用完即删，这里是兜底）', prefix: false },
  { name: 'kb-deep-check', 用途: '硬件自检「深度检测」的测试配音、测试图、抠像 / 对口型产物（跑完即删，这里是兜底）', prefix: true }
] as const

export type TempWorkDirName = (typeof TEMP_WORK_DIRS)[number]['name']

/** 申请一个临时工作目录（自动建好）。子路径用 `sub` 传，别自己拼。 */
export function tempWorkDir(name: TempWorkDirName, sub?: string): string {
  const base = join(tempRoot(), name)
  return ensure(sub ? join(base, sub) : base)
}

/** 一次性临时目录：`<名字>-<时间戳>`，用完由调用方删，漏了由 {@link sweepTempWork} 兜。 */
export function tempStampDir(name: TempWorkDirName, stamp: number | string = Date.now()): string {
  return ensure(join(tempRoot(), `${name}-${stamp}`))
}

// ---------------------------------------------------------------------------
// kb-media 协议的可读范围
// ---------------------------------------------------------------------------

/**
 * 用户素材所在的目录白名单。
 *
 * `kb-media` 协议原来会把**任意绝对路径**的文件读出来给渲染进程，没有任何范围限制，
 * 而且响应头还带着 `Access-Control-Allow-Origin: *`。也就是说只要有内容能在这个应用里
 * 被渲染或注入（第三方页面、被污染的字幕文本、AI 拉回来的富文本），它就能
 * `fetch('kb-media://local/media?p=C:\\Users\\x\\.ssh\\id_rsa')` 读走本机任意文件 ——
 * 包括这个程序自己的 `api-settings.json`（里面是 API 密钥）。
 *
 * 所以要显式登记「哪些目录里的东西可以给渲染进程看」：
 * - 程序自己的产物目录（下面 {@link builtinMediaRoots}）；
 * - 用户导入过素材的目录、工程文件所在目录、重链接时指过的目录 —— 这些由
 *   {@link registerMediaRoot} 在导入 / 打开工程 / 重链接时登记。
 *
 * 刻意**不**整个放开 `userData`：那里面就有 `api-settings.json`。
 */
const mediaRoots = new Set<string>()

/** 归一化成可比较的前缀（Windows 不区分大小写，末尾统一带分隔符）。 */
function rootKey(dir: string): string {
  const full = resolve(dir)
  const withSep = full.endsWith(sep) ? full : full + sep
  return process.platform === 'win32' ? withSep.toLowerCase() : withSep
}

/**
 * 登记一个「里面的文件可以给渲染进程读」的目录。
 *
 * 传文件路径也可以，会自动取它所在目录 —— 调用点大多手里拿的是文件路径
 * （导入的素材、工程存档），让每个调用点自己 dirname 容易漏。
 */
export function registerMediaRoot(pathOrDir: string): void {
  if (!pathOrDir) return
  try {
    const dir = existsSync(pathOrDir) && statSync(pathOrDir).isDirectory() ? pathOrDir : dirname(pathOrDir)
    const key = rootKey(dir)
    if (mediaRoots.has(key)) return
    mediaRoots.add(key)
    mainLog('paths', 'debug', '登记可读素材目录', { dir, 当前数量: mediaRoots.size })
  } catch {
    // 路径已经不在了（比如刚失链的素材），登记不上也无所谓
  }
}

/**
 * 单个文件的放行名单（不放行它所在的目录）。
 *
 * 用户在文件选择框里挑的、从资源管理器拖进对话框 / 封面的图片视频，只该放行那一个文件：
 * 按目录登记的话，一张放在 userData 里的 png 就会把同目录的 api-settings.json 一起放开。
 */
const mediaFiles = new Set<string>()

const GRANTABLE_MEDIA = /\.(png|jpe?g|webp|bmp|gif|avif|tiff?|mp4|mov|m4v|mkv|webm|avi|flv|wmv|mts|m2ts|ts|3gp|mpg|mpeg|mp3|wav|m4a|aac|flac|ogg)$/i

function fileKey(filePath: string): string {
  const full = resolve(filePath)
  return process.platform === 'win32' ? full.toLowerCase() : full
}

/**
 * 放行用户亲手挑 / 拖进来的媒体文件（只放行文件本身，且必须是图片 / 视频 / 音频）。
 * 返回实际放行的个数。
 */
export function registerMediaFiles(paths: string[]): number {
  let count = 0
  for (const path of paths) {
    try {
      if (!path || !GRANTABLE_MEDIA.test(path) || !existsSync(path) || !statSync(path).isFile()) continue
      mediaFiles.add(fileKey(path))
      count += 1
    } catch {
      // 读不到状态的就不放行
    }
  }
  if (count) mainLog('paths', 'debug', '放行用户选择的媒体文件', { 数量: count, 当前总数: mediaFiles.size })
  return count
}

/** 程序自己的产物目录。这些一定要能读，否则代理、缩略图、配音、出图全部黑掉。 */
function builtinMediaRoots(): string[] {
  return [
    // 总缓存目录：抠像、定格、配音、云识别上传件、胶片条、代理都在它下面
    cacheRoot(),
    // 旧版本的缓存位置：旧工程里还写着这些路径，搬走 / 清掉之前都得能读
    ...legacyCacheDirs().map((pair) => pair.from),
    proxyDir(),
    transitionPreviewDir(),
    generatedDir(),
    webMediaDir(),
    storyboardDir(),
    audioGenDir(),
    // 音色库（参考音频、试听）：「音色」页要能直接播
    voiceBankDir(),
    lyricAlignDir(),
    // 下载来的字体。渲染进程在 file:// 下不能直接 fetch 本地文件，字体只能走 kb-media
    fontsDir(),
    // 临时工作目录：出图、抽帧、抠像中间件。只放开登记过的那几个，不整个放开 temp
    ...TEMP_WORK_DIRS.filter((item) => !item.prefix).map((item) => join(tempRoot(), item.name))
  ]
}

let builtinSeeded = false

/**
 * 这个文件能不能给渲染进程读。
 *
 * 判定用「解析后的绝对路径 + 前缀比对」，所以 `..\..\..\Windows\win.ini` 这类
 * 穿越写法在 `resolve` 之后就露馅了。
 */
export function isMediaReadable(filePath: string): boolean {
  if (!builtinSeeded) {
    builtinSeeded = true
    for (const dir of builtinMediaRoots()) mediaRoots.add(rootKey(dir))
  }
  let full: string
  try {
    full = resolve(filePath)
  } catch {
    return false
  }
  const probe = process.platform === 'win32' ? full.toLowerCase() : full
  if (mediaFiles.has(probe)) return true
  for (const root of mediaRoots) {
    if (probe.startsWith(root)) return true
  }
  return false
}

/** 诊断用：当前允许读的目录清单。 */
export function mediaReadableRoots(): string[] {
  if (!builtinSeeded) isMediaReadable('')
  return [...mediaRoots]
}

// ---------------------------------------------------------------------------
// 缓存清理
// ---------------------------------------------------------------------------

const MB = 1024 * 1024

/**
 * 长期缓存的容量与时效上限。
 *
 * 在这之前这些目录**一个上限都没有**，只有设置里的「清空」按钮。重度使用几周
 * 就能到几十 GB，而用户完全不知道它们存在。
 *
 * 口径的取舍：
 * - 代理给得最宽（8 GB）—— 重转一次 4K 素材要几分钟，而且它的路径写进了工程文件，
 *   删早了下次打开工程会先黑一阵再重排队。
 * - 生成类产物（出图 / 分镜 / 音乐）**只设容量不设时效**：它们的路径写在工程里，
 *   按时间删会让上个月的工程直接失链。容量超了才按「最旧优先」淘汰。
 * - 胶片条 / 转场预览是纯派生数据，删了只是下次重算，给得最紧。
 */
export const CACHE_LIMITS = [
  { dir: proxyDir, 名称: '预览代理', maxBytes: 8192 * MB, maxAgeMs: 0 },
  { dir: filmstripDir, 名称: '胶片条', maxBytes: 1024 * MB, maxAgeMs: 30 * 86400_000 },
  { dir: transitionPreviewDir, 名称: '转场预览', maxBytes: 512 * MB, maxAgeMs: 0 },
  // 一张约 20 KB；工程每保存一次换一张（旧的当场删），超期的多半是早就不在最近列表里的工程
  { dir: projectThumbDir, 名称: '工程缩略图', maxBytes: 64 * MB, maxAgeMs: 90 * 86400_000 },
  { dir: generatedDir, 名称: 'AI 生成素材', maxBytes: 6144 * MB, maxAgeMs: 0 },
  { dir: webMediaDir, 名称: '联网素材', maxBytes: 8192 * MB, maxAgeMs: 0 },
  { dir: storyboardDir, 名称: '分镜图', maxBytes: 2048 * MB, maxAgeMs: 0 },
  { dir: audioGenDir, 名称: '生成的音乐/音效', maxBytes: 4096 * MB, maxAgeMs: 0 },
  { dir: ttsDir, 名称: '配音', maxBytes: 2048 * MB, maxAgeMs: 0 },
  { dir: asrCloudDir, 名称: '云识别上传件', maxBytes: 512 * MB, maxAgeMs: 7 * 86400_000 },
  // 结果下载完就搬进工程缓存，这里只剩没搬走的残件和转码过的参考图
  { dir: cloudMediaDir, 名称: '云端生成暂存', maxBytes: 2048 * MB, maxAgeMs: 7 * 86400_000 },
  { dir: lyricAlignDir, 名称: '歌词对齐工作件', maxBytes: 256 * MB, maxAgeMs: 7 * 86400_000 }
] as const

type Entry = { path: string; size: number; mtimeMs: number; dir: boolean }

async function listEntries(dir: string): Promise<Entry[]> {
  let names: string[]
  try {
    names = await readdir(dir)
  } catch {
    // 目录不存在就是还没产出过东西，正常
    return []
  }
  const out: Entry[] = []
  for (const name of names) {
    const path = join(dir, name)
    try {
      const info = await stat(path)
      out.push({ path, size: info.size, mtimeMs: info.mtimeMs, dir: info.isDirectory() })
    } catch {
      // 正被写入 / 刚被别的进程删掉，跳过
    }
  }
  return out
}

/**
 * 按「先删过期、再按最旧优先削到容量线」清理一个目录。
 *
 * 只看顶层条目（目录按整体算一条）：这些缓存目录都是平铺的，递归统计对几万个文件
 * 的代理目录来说不值当。
 *
 * @returns 删掉的条目数与释放字节数
 */
export async function sweepDir(
  dir: string,
  limits: { maxBytes?: number; maxAgeMs?: number }
): Promise<{ removed: number; bytes: number; kept: number; total: number }> {
  const entries = await listEntries(dir)
  const total = entries.reduce((sum, item) => sum + item.size, 0)
  if (!entries.length) return { removed: 0, bytes: 0, kept: 0, total: 0 }

  const doomed: Entry[] = []
  let live = entries
  if (limits.maxAgeMs && limits.maxAgeMs > 0) {
    const cutoff = Date.now() - limits.maxAgeMs
    live = []
    for (const item of entries) {
      if (item.mtimeMs < cutoff) doomed.push(item)
      else live.push(item)
    }
  }
  if (limits.maxBytes && limits.maxBytes > 0) {
    // 最旧优先淘汰，削到容量线以下
    let bytes = live.reduce((sum, item) => sum + item.size, 0)
    if (bytes > limits.maxBytes) {
      const oldestFirst = [...live].sort((a, b) => a.mtimeMs - b.mtimeMs)
      for (const item of oldestFirst) {
        if (bytes <= limits.maxBytes) break
        doomed.push(item)
        bytes -= item.size
      }
    }
  }

  let removed = 0
  let bytes = 0
  for (const item of doomed) {
    try {
      await rm(item.path, { recursive: true, force: true })
      removed += 1
      bytes += item.size
    } catch (error) {
      // 被占用 / 权限：跳过单条，不影响其它
      mainLog('paths', 'debug', '跳过一个删不掉的缓存条目', {
        path: item.path,
        detail: error instanceof Error ? error.message : String(error)
      })
    }
  }
  return { removed, bytes, kept: entries.length - removed, total }
}

/**
 * 清理临时工作目录。
 *
 * @param maxAgeMs 只删这么久之前的。0 = 全删（设置里点「清理缓存」走这条）。
 *
 * 默认留 24 小时的原因没变：出图产物的绝对路径可能已经写进画布节点或素材库，
 * 删掉当前会话还在引用的文件会让画布变成一堆裂图。真要长期保存应该走
 * `keepGeneratedAsset` 挪进 {@link generatedDir}。
 */
export async function sweepTempWork(maxAgeMs = 24 * 3600_000): Promise<{ removed: number; bytes: number }> {
  const root = tempRoot()
  let removed = 0
  let bytes = 0

  for (const spec of TEMP_WORK_DIRS) {
    if (spec.prefix) continue
    const result = await sweepDir(join(root, spec.name), { maxAgeMs: maxAgeMs || 1 })
    removed += result.removed
    bytes += result.bytes
  }

  // `<名字>-<时间戳>` 形式的一次性目录：按前缀在 temp 根下找
  const prefixes = TEMP_WORK_DIRS.filter((item) => item.prefix).map((item) => `${item.name}-`)
  if (prefixes.length) {
    const cutoff = Date.now() - (maxAgeMs || 0)
    for (const item of await listEntries(root)) {
      const name = item.path.slice(root.length + 1)
      if (!prefixes.some((prefix) => name.startsWith(prefix))) continue
      if (maxAgeMs > 0 && item.mtimeMs >= cutoff) continue
      try {
        await rm(item.path, { recursive: true, force: true })
        removed += 1
        bytes += item.size
      } catch {
        // 导出正在进行时目录被占用，下次再清
      }
    }
  }

  if (removed) {
    mainCount('paths.tempSwept')
    mainLog('paths', 'info', '清理了临时工作目录', {
      删除条目: removed,
      释放MB: Math.round((bytes / MB) * 10) / 10,
      保留时长小时: Math.round(maxAgeMs / 3600_000)
    })
  }
  return { removed, bytes }
}

/** 按 {@link CACHE_LIMITS} 清理长期缓存。启动时跑一次即可。 */
export async function sweepLongTermCache(): Promise<{ removed: number; bytes: number }> {
  let removed = 0
  let bytes = 0
  for (const spec of CACHE_LIMITS) {
    const result = await sweepDir(spec.dir(), { maxBytes: spec.maxBytes, maxAgeMs: spec.maxAgeMs })
    if (result.removed) {
      mainLog('paths', 'info', `缓存超限已淘汰：${spec.名称}`, {
        目录: spec.dir(),
        删除条目: result.removed,
        释放MB: Math.round((result.bytes / MB) * 10) / 10,
        原占用MB: Math.round((result.total / MB) * 10) / 10,
        容量上限MB: Math.round(spec.maxBytes / MB)
      })
    }
    removed += result.removed
    bytes += result.bytes
  }
  return { removed, bytes }
}

/** 各缓存目录的占用情况。给设置页显示，也进诊断报告。 */
export async function cacheUsage(): Promise<Array<{ 名称: string; 目录: string; 占用MB: number; 上限MB: number; 条目数: number }>> {
  const out: Array<{ 名称: string; 目录: string; 占用MB: number; 上限MB: number; 条目数: number }> = []
  for (const spec of CACHE_LIMITS) {
    const dir = spec.dir()
    const entries = await listEntries(dir)
    out.push({
      名称: spec.名称,
      目录: dir,
      占用MB: Math.round((entries.reduce((sum, item) => sum + item.size, 0) / MB) * 10) / 10,
      上限MB: Math.round(spec.maxBytes / MB),
      条目数: entries.length
    })
  }
  return out
}

/**
 * 一次性清掉所有能重建的缓存（设置里的「清理缓存」）。
 *
 * 刻意**不动**这些：工程存档、自动保存草稿、最近项目、API 设置、自定义动效文档、
 * 日志。它们不是缓存，删了就没了。
 */
export async function clearAllCaches(): Promise<{ ok: boolean; message: string }> {
  try {
    const temp = await sweepTempWork(0)
    let removed = temp.removed
    let bytes = temp.bytes
    // 生成类产物（出图 / 分镜 / 音乐 / 配音）的路径写在工程里，不能无条件删 ——
    // 「清理缓存」只清纯派生数据
    const derived = [proxyDir(), filmstripDir(), transitionPreviewDir(), projectThumbDir(), asrCloudDir(), lyricAlignDir()]
    for (const dir of derived) {
      const result = await sweepDir(dir, { maxAgeMs: 1 })
      removed += result.removed
      bytes += result.bytes
    }
    const mb = Math.round((bytes / MB) * 10) / 10
    mainLog('paths', 'info', '手动清理缓存完成', { 删除条目: removed, 释放MB: mb })
    return { ok: true, message: `已清理 ${removed} 项，释放 ${mb} MB（生成的素材与配音已保留）` }
  } catch (error) {
    mainError('paths', '手动清理缓存失败', error)
    return { ok: false, message: error instanceof Error ? error.message : '清理失败' }
  }
}

// ---------------------------------------------------------------------------
// 诊断
// ---------------------------------------------------------------------------

/**
 * 最近一次 {@link sweepLongTermCache} 算出来的占用快照。
 *
 * 诊断分区的 provider 是同步的（`registerDiagnosticsSection` 的签名），而统计占用要
 * 读目录。所以这里缓存一份清理时顺手算出的结果，诊断报告读缓存，不在导报告的时候
 * 去 stat 几万个代理文件。
 */
let usageSnapshot: Array<{ 名称: string; 目录: string; 占用MB: number; 上限MB: number; 条目数: number }> = []
let usageAt = 0

export async function refreshCacheUsage(): Promise<void> {
  usageSnapshot = await cacheUsage()
  usageAt = Date.now()
}

export function registerPathsDiagnostics(): void {
  registerDiagnosticsSection('paths', () => {
    const lines = [
      '==== 落盘目录 ====',
      `userData：${userDataRoot()}`,
      `temp：${tempRoot()}`,
      `os.tmpdir：${tmpdir()}`,
      ''
    ]
    lines.push(
      usageAt
        ? `---- 长期缓存（统计于 ${new Date(usageAt).toISOString()}）----`
        : '---- 长期缓存（本次会话还没统计过）----'
    )
    for (const row of usageSnapshot) {
      lines.push(`${row.名称}：${row.占用MB} / ${row.上限MB} MB，${row.条目数} 项  ${row.目录}`)
    }
    lines.push('', '---- 临时工作目录 ----')
    for (const spec of TEMP_WORK_DIRS) {
      const dir = spec.prefix ? `${join(tempRoot(), spec.name)}-*` : join(tempRoot(), spec.name)
      lines.push(`${spec.name}：${spec.用途}  ${dir}`)
    }
    return lines.join('\n')
  })
}
