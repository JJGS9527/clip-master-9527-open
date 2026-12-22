import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import { mainCount, mainError, mainLog, mainSpan } from './fileLog'

/**
 * 给每个 IPC 通道套上计时 + 失败记录。
 *
 * 原来 20 来个 ipcMain.handle 全是裸的：渲染进程 invoke 失败只会拿到一个 rejected promise，
 * 而调用方大多写成 void / try-catch 后只弹一句提示，真正的堆栈谁都看不到。
 * 这里统一收口，任何通道的耗时和异常都会落到日志。
 */

/** 名字像密钥的对象字段：值只留长度 */
const SENSITIVE_FIELD = /key|token|secret|password|passwd|authorization|cookie|credential|卡密/i

/**
 * 按**位置**传密钥的通道：这些下标上的参数只留长度。
 *
 * 字段名打码管不到位置参数 —— `plugins:secretSet(插件, 名字, 值)` 的第三个参数就是插件存的密钥原文，
 * 原来会以 debug 级「调用」日志原样落盘（≤200 字的字符串不折叠）。
 */
const SENSITIVE_POSITIONAL: Record<string, readonly number[]> = {
  'plugins:secretSet': [2],
  // 插件存的值、联网请求（网址查询串、请求头、≤200 字的请求体）都可能带令牌：只留形状不留内容
  'plugins:storageSet': [2],
  'plugins:netFetch': [1]
}

function summarizeArgs(channel: string, args: unknown[]): unknown[] {
  const hidden = SENSITIVE_POSITIONAL[channel]
  return args.map((arg, index) =>
    hidden?.includes(index)
      ? typeof arg === 'string' && arg
        ? `<redacted len=${arg.length}>`
        : arg === null || arg === undefined
          ? arg
          : '<redacted>'
      : summarizeArg(arg)
  )
}

/** 参数摘要：不能把整个 project 对象写进日志（几 MB），只留能定位问题的形状信息。 */
function summarizeArg(arg: unknown, depth = 0): unknown {
  if (arg === null || arg === undefined) return arg
  const type = typeof arg
  if (type === 'string') {
    const str = arg as string
    // base64 之类的长字符串只留长度
    if (str.length > 200) return `<string len=${str.length}>`
    return str
  }
  if (type === 'number' || type === 'boolean') return arg
  if (Array.isArray(arg)) {
    if (arg.length > 8) return `<array len=${arg.length}>`
    if (depth >= 2) return `<array len=${arg.length}>`
    return arg.map((item) => summarizeArg(item, depth + 1))
  }
  /**
   * 二进制先拦住，只报字节数。
   *
   * 这一条不是锦上添花：`Uint8Array` 的 `typeof` 是 'object'，会掉进下面那个
   * `Object.entries(record)` 分支 —— 对一帧 1080×1920 的 RGBA（8.3 MB）来说，
   * 那是**创建一个 800 万项的数组**，每帧一次，界面直接卡死。
   * 逐帧导出把这条路走热了，所以必须在这里短路。
   */
  if (ArrayBuffer.isView(arg)) {
    const view = arg as ArrayBufferView
    return `<${(arg as object).constructor?.name ?? 'TypedArray'} bytes=${view.byteLength}>`
  }
  if (arg instanceof ArrayBuffer) return `<ArrayBuffer bytes=${arg.byteLength}>`
  if (type === 'object') {
    const record = arg as Record<string, unknown>
    // 工程对象特殊处理：只报规模，不报内容
    if (Array.isArray(record.timelines) && Array.isArray(record.assets)) {
      const timelines = record.timelines as Array<{ clips?: unknown[]; tracks?: unknown[] }>
      return {
        '<project>': true,
        assets: (record.assets as unknown[]).length,
        timelines: timelines.length,
        clips: timelines.reduce((sum, tl) => sum + (tl.clips?.length ?? 0), 0),
        tracks: timelines.reduce((sum, tl) => sum + (tl.tracks?.length ?? 0), 0),
        fps: record.fps,
        size: `${record.width}x${record.height}`
      }
    }
    if (depth >= 2) return '<object>'
    const out: Record<string, unknown> = {}
    let count = 0
    for (const [key, value] of Object.entries(record)) {
      if (count >= 12) {
        out['…'] = `+${Object.keys(record).length - count} more`
        break
      }
      // 敏感字段永不入日志
      if (SENSITIVE_FIELD.test(key)) {
        out[key] = typeof value === 'string' && value ? `<redacted len=${value.length}>` : '<redacted>'
      } else {
        out[key] = summarizeArg(value, depth + 1)
      }
      count += 1
    }
    return out
  }
  return `<${type}>`
}

function summarizeResult(result: unknown): unknown {
  if (result === null || result === undefined) return result
  if (typeof result === 'string') {
    return result.length > 200 ? `<string len=${result.length}>` : result
  }
  if (typeof result === 'number' || typeof result === 'boolean') return result
  if (Array.isArray(result)) return `<array len=${result.length}>`
  if (typeof result === 'object') {
    const record = result as Record<string, unknown>
    const out: Record<string, unknown> = {}
    // 结果里最有价值的是 ok / canceled / message / path 这些状态字段
    for (const key of ['ok', 'canceled', 'count', 'message', 'path', 'outputPath', 'error']) {
      if (key in record) out[key] = summarizeArg(record[key], 1)
    }
    if (!Object.keys(out).length) return `<object keys=${Object.keys(record).length}>`
    return out
  }
  return `<${typeof result}>`
}

/** 各通道的慢操作阈值：转码、ASR 这类本来就慢，不该动不动就报警。 */
const SLOW_MS: Record<string, number> = {
  'gpu:status': 3000,
  // 硬件自检深度检测：逐项实跑推理，几分钟（preload 侧同值）
  'hardware:deepCheck': 3_600_000,
  'media:import': 60_000,
  'media:import-paths': 60_000,
  'project:save': 5000,
  'project:open': 10_000,
  'export:render': 3_600_000,
  'asr:transcribe': 3_600_000,
  'asr:extractFrames': 300_000,
  // 3D合成的 AI 抠像整段跑（BiRefNet 在 CPU 上一帧要一两秒），能取消（matting:cancel）
  'matting:apply': 3_600_000,
  // 智能抠像：首次加载模型几秒；跟踪按帧数走，几分钟正常；模型 190 MB 慢网要下很久（preload 侧同值）
  'sam:segment': 30_000,
  // 自动找物体：首次加载模型 + 编码 + 按预算解码（默认 1.2 秒），CPU 上一张三四秒（preload 侧同值）
  'sam:propose': 60_000,
  'sam:track': 3_600_000,
  'sam:download': 3_600_000,
  'lipsync:download': 3_600_000,
  'audioModels:download': 24 * 3_600_000,
  'clap:index': 3_600_000,
  'clap:search': 600_000,
  'clap:classify': 600_000,
  'caption:run': 24 * 3_600_000,
  'lipsync:run': 24 * 3_600_000,
  'lipsync:setup': 24 * 3_600_000,
  // 快捷工作流：人物画面铺满配音（FFmpeg 重新编码）
  'quickFlow:fitPresenter': 3_600_000,
  // 摄像机跟踪（COLMAP）：几百帧在 CPU 上要几分钟，长素材十几分钟正常（preload 侧同值）
  'camtrack:colmap': 3_600_000,
  // 3D合成导入 Blender 工程：Blender 后台打开、导出 GLB，大场景几分钟（preload 侧同值）
  'scene3d:blendToGlb': 900_000,
  'scene3d:pickModel': 600_000,
  // 方块人口播：查状态要后台起一次 Blender 问扩展目录（冷启动十几秒）；装插件要复制 40 多 MB 再起一次 Blender 启用（preload 侧同值）
  'icecube:status': 180_000,
  'icecube:install': 600_000,
  'icecube:render': 3_600_000,
  // Blender 角色唱歌：查状态 / 装插件各起一次 Blender；出片按帧数走（1080p 每帧约 0.5 秒，3 分钟的歌半小时多；preload 侧同值）
  'airSuitMv:command': 320_000,
  'blenderSinger:status': 180_000,
  'blenderSinger:install': 600_000,
  // MetaHuman 数字人主播：选目录等用户点；装进 Program Files 要等管理员确认框（preload 侧同值）
  'metahuman:pickEngine': 600_000,
  'metahuman:pickProject': 600_000,
  'metahuman:install': 600_000,
  'blenderSinger:prepareAudio': 300_000,
  'blenderSinger:render': 14_400_000,
  'interior:run': 14_400_000,
  // 角色主播：收尾要等 ffmpeg 把最后几帧编完（VP9 透明版长片要十几秒）；单帧写带背压（preload 侧同值）
  'characterHost:finish': 900_000,
  'characterHost:frame': 60_000,
  'characterHost:cutMatte': 900_000,
  // 五官识别：按帧数走（一分钟素材十几秒），长素材几分钟正常（preload 侧同值）
  'facemesh:track': 3_600_000,
  'speakers:diarize': 7_200_000,
  'speakers:download': 3_600_000,
  'facemesh:image': 30_000,
  // 视频扒谱：标定抽 30 来帧几秒；逐帧识别 4 分钟的 1080p 视频约半分钟，长视频 / 慢机器几分钟正常（preload 侧同值）
  'pianoVideo:calibrate': 120_000,
  'pianoVideo:transcribe': 3_600_000,
  'pianoVideo:cancel': 5000,
  'media:cutoutSticker': 30_000,
  // 封面抠图：首次加载模型几秒到二十秒，CPU 上一张 1024 的推理几秒到十几秒（preload 侧同值）
  'cover:cutout': 180_000,
  // 封面自定义抠像：解一张图 + 出预览 JPG 一两秒；应用时 2048 的图做导向滤波 + 写 PNG 几秒（preload 侧同值）
  'cover:maskSource': 60_000,
  'cover:maskApply': 120_000,
  // 照片深度图：首次加载模型一两秒，CPU 上一张 518 的推理一两秒；前面有排队的照片要等（preload 侧同值）
  'media:depthMap': 180_000,
  // AI 节拍：解码一两秒 + CPU 上每 30 秒音频约 1 秒推理（4 分钟的歌十秒上下）；前面有排队的歌要等（preload 侧同值）
  'media:beatTrack': 300_000,
  'canvas:generate': 600_000,
  // 生视频：云端从提交到下载完，万相参考生视频官方示例最长 17 分钟；本机显卡引擎超时 85 分钟（main/sdVideo.ts，preload 侧同值）
  'videoGen:generate': 5_400_000,
  'videoGen:resume': 2_700_000,
  // 云端配乐 / 音色复刻（preload 侧同值）
  'cloudMusic:generate': 900_000,
  'cloudMusic:lyrics': 200_000,
  // 豆包复刻要轮询训练状态（最多 5 分钟）+ 上传样本
  'voice:create': 480_000,
  'yue:generate': 1_800_000,
  'audio:run': 1_800_000,
  // 音效比整首歌短得多，但首次要加载模型，10 分钟的余量足够（preload 侧同值）
  'sfx:generate': 600_000,
  'asset:waveform': 30_000,
  'asset:waveformDetail': 30_000,
  // 一次顺序解码整条素材，长素材几十秒是正常的
  'asset:filmstripSheet': 300_000,
  'asset:save-frame': 5000,
  // 分离人声 + 强制对齐两段推理串着跑，比单次音乐生成还久（preload 侧同值）
  'lyric:align': 2_400_000,
  /**
   * 故事板拆解：两步 LLM，长文还要按段分块，每块各一次调用。
   * 一篇几千字的文章能跑出十几次请求，按普通通道的 2 秒算每次都会误报慢操作。
   */
  'storyboard:breakdown': 1_800_000,
  // 骰子人生写故事：设定 + 每章一次 + 每 20 个分镜一次，30 分钟的故事要三十来次请求（preload 侧同值）
  'agent:chat': 300_000,
  // 插件：检查插件包要等选文件对话框 + 解压校验；安装要搬目录（preload 侧同值）
  'plugins:list': 10_000,
  'plugins:readFile': 10_000,
  'plugins:inspect': 900_000,
  'plugins:inspectPath': 600_000,
  'plugins:install': 120_000,
  'plugins:uninstall': 60_000,
  'plugins:addDev': 600_000,
  'plugins:netFetch': 40_000,
  'plugins:openFile': 900_000,
  'plugins:saveFile': 900_000,
  'plugins:checkUpdates': 120_000,
  // 流式对话本来就是长连接：一次可能思考几分钟，超时阈值不能按普通通道算
  'agent:stream': 900_000,
  'agent:streamAbort': 3000,
  'apiSettings:downloadModel': 3_600_000,
  'export:composite-begin': 60_000,
  'export:composite-frame': 60_000,
  'export:composite-finish': 3_600_000,
  // 手绘动画一份可能几 MB（preload 侧同值）
  'animDocs:list': 30_000,
  'animDocs:save': 30_000,
  // 缓存 / 资产统计要递归扫目录；清理与换资产目录（带复制）可能搬几个 GB（preload 侧同值）
  'storage:info': 30_000,
  'storage:clear': 120_000,
  'storage:setAssetRoot': 600_000,
  // 换总缓存目录 / 搬旧缓存：代理可能有好几个 GB
  'storage:setCacheRoot': 1_800_000,
  'storage:migrateLegacyCache': 1_800_000,
  // 长视频的音轨转 AAC 要几十秒到几分钟
  'media:splitStreams': 600_000,
  // 关键帧画面变化：正常 1–2 秒，十几分钟的 4K 长素材在机器忙时也可能要半分钟
  'media:visualChange': 120_000,
  // 教程录屏收尾要把整段录像重封装一遍（原样拷贝，几分钟的录像几秒）；另存 MP4 要重新编码（软编时长录像要好几分钟）
  'tutorial:finish': 300_000,
  'tutorial:toMp4': 3_600_000,
  'storage:saveAsset': 120_000,
  // 学习复刻：整段参考视频按帧间隔解码落盘 + 一遍镜头检测
  'learn:extract': 900_000,
  'learn:read': 60_000,
  // 模板库：打包 / 套用要复制素材文件（几个 GB 也有可能），导出 / 导入还要等对话框（preload 侧同值）
  'templates:save': 1_800_000,
  'templates:materialize': 1_800_000,
  'templates:export': 3_600_000,
  'templates:import': 3_600_000,
  'templates:list': 10_000,
  // 这几条会停在系统对话框上等用户挑，停多久都正常（preload 侧同值）
  'cover:pick-save': 600_000,
  'export:pickDir': 600_000,
  'export:targets': 600_000,
  'dialog:pickPaths': 600_000,
  'dialog:saveText': 600_000,
  'skills:import': 600_000,
  'soundfont:import': 600_000,
  'pianoRoll:openMidi': 600_000,
  'pianoRoll:saveMidi': 600_000,
  'skills:export': 600_000,
  // 免费音色库几十 MB，慢网上要下好几分钟（preload 侧同值）
  'soundfont:download': 1_800_000,
  // 引擎下载：CUDA 运行库 700 多 MB，慢网上要半个多小时（preload 侧同值）
  'engines:download': 3_600_000,
  // GIF 动图要跑两遍调色板
  'cover:write': 120_000,
  // 联网素材：几个源并行搜 + 拉缩略图；下载视频 / 截网页可能要几分钟（preload 侧同值）
  'webMedia:search': 60_000,
  'webMedia:fetch': 900_000,
  'douyinDownload:start': 900_000,
  'douyinDownload:directory': 600_000,
  'douyinDownload:profile': 450_000,
  'douyinDownload:existing': 120_000,
  'webMedia:inspect': 90_000,
  'webMedia:browseChannel': 60_000,
  'webMedia:status': 20_000,
  'webMedia:sources': 20_000,
  'webMedia:checkFootage': 90_000,
  'webMedia:cleanFootage': 300_000,
  'webMedia:installYtDlp': 300_000,
  // 查资料（和 preload 的 SLOW_MS 同值）
  'research:search': 60_000,
  'research:article': 60_000,
  'research:referenceVideos': 180_000,
  'research:video': 300_000,
  // GitHub 项目推荐：读仓库资料（接口不通时要开页面读）/ 录网页（最多 12 屏，代理不通换直连再录一遍）
  'repoTour:info': 200_000,
  'repoTour:capture': 330_000,
  'repoTour:example': 200_000,
  'webSfx:search': 40_000,
  'webSfx:fetch': 90_000,
  // 抖音官方组件：下载安装约 20 MB；发起扫码要等设备 SDK；停在确认框上等用户点（preload 侧同值）
  'douyinCli:install': 1_800_000,
  'douyinCli:loginBegin': 120_000,
  'douyinCli:loginComplete': 60_000,
  'douyinCli:refresh': 60_000,
  'douyinCli:checkUpdate': 30_000,
  'douyinCli:logout': 600_000,
  'douyinCli:pickExe': 600_000,
  // 抖音助手：查询走官方接口；确认框等用户；评论清单逐条间隔发；剪辑工具 / 转交任务要等另一个对话做完（preload 侧同值）
  'douyinAssistant:query': 120_000,
  'douyinAssistant:planPublish': 60_000,
  'douyinAssistant:confirmPublish': 600_000,
  'douyinAssistant:confirmComments': 600_000,
  'douyinAssistant:waitBatch': 3_600_000,
  'douyinAssistant:pickFile': 600_000,
  'douyinAssistant:editorTool': 10_800_000,
  'douyinAssistant:askEditor': 10_800_000,
  'douyinAssistant:askAssistant': 7_200_000
}

/**
 * 不逐次记日志的通道。
 *
 * 逐帧导出会调用 `export:composite-frame` 成千上万次 —— 每次两条 debug 日志的话，
 * 一次导出就能把整个日志文件冲掉，真正有用的上下文全被挤走。
 * 计数器和慢调用告警仍然生效（mainCount + mainSpan），失败也照样记，
 * 只是不再为每一帧留「调用 / 完成」两行。
 */
const QUIET_CHANNELS = new Set(['export:composite-frame', 'tutorial:chunk', 'tutorial:status'])

/**
 * 替代 ipcMain.handle。签名保持一致，行为多了日志。
 * 用法：handleLogged('project:save', (event, project) => ...)
 */
export function handleLogged<T>(
  channel: string,
  handler: (event: IpcMainInvokeEvent, ...args: never[]) => T | Promise<T>
): void {
  const quiet = QUIET_CHANNELS.has(channel)
  ipcMain.handle(channel, async (event, ...args: unknown[]) => {
    mainCount(`ipc.${channel}`)
    const argSummary = quiet || !args.length ? undefined : summarizeArgs(channel, args)
    if (!quiet) {
      mainLog(`ipc:${channel}`, 'debug', '调用', argSummary ? { args: argSummary } : undefined)
    }
    try {
      const result = await mainSpan(
        `ipc:${channel}`,
        async () => handler(event, ...(args as never[])),
        { slowMs: SLOW_MS[channel] ?? 2000, data: argSummary ? { args: argSummary } : undefined }
      )
      if (!quiet) mainLog(`ipc:${channel}`, 'debug', '完成', { result: summarizeResult(result) })
      return result
    } catch (error) {
      /**
       * mainSpan 已经按 `ipc:<通道>` 记过这次失败（带参数摘要和堆栈），渲染进程那头 preload 也会再记一条。
       * 原来这里又记一条 error，同一次失败在日志里出现三四遍，真正的上下文反而被冲散；现在只计数。
       */
      mainCount(`ipc.${channel}.failed`)
      throw error
    }
  })
}

/** 替代 ipcMain.on（单向消息，没有返回值）。 */
export function onLogged(
  channel: string,
  handler: (event: Electron.IpcMainEvent, ...args: never[]) => void
): void {
  ipcMain.on(channel, (event, ...args: unknown[]) => {
    mainCount(`ipc.${channel}`)
    try {
      handler(event, ...(args as never[]))
    } catch (error) {
      mainCount(`ipc.${channel}.failed`)
      mainError(`ipc:${channel}`, '单向 IPC 处理失败', error, {
        args: args.length ? summarizeArgs(channel, args) : undefined
      })
    }
  })
}
