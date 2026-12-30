import { MAX_OBJECT_KEYS, validObjectKeys } from './objectKeys'
import { graphicSchema } from './graphic'
import { pictureSchema } from './picture'
import { z } from 'zod'
import { normalizeFolders } from './folders'
import { createId } from './ids'
import { Scene3dSchema } from './scene3d'
import { schemaLog, schemaWarnOnce, withSchemaLogMuted } from './log'

const CAT = 'schema:project'

export const PROJECT_VERSION = 2 as const
export const PROJECT_EXT = '.jjgs9527'

export const AssetKindSchema = z.enum([
  'video',
  'audio',
  'image',
  'subtitle',
  'motion',
  'effect',
  'sticker',
  'transition',
  'compound'
])
export const TrackKindSchema = z.enum(['mixed', 'video', 'audio', 'subtitle'])

export const SOLO_TRACK_HEIGHT = 56
export const MIXED_TRACK_HEIGHT = 112

export const TranscriptWordSchema = z.object({
  word: z.string(),
  startMs: z.number(),
  endMs: z.number(),
  confidence: z.number().optional(),
  /**
   * 谁说的（只在用户要求「去掉旁人说话」、跑过 find_other_speakers 之后才有）：main = 画面里的主讲人，other = 旁人 / 镜头外的人。
   * 标成 other 的词不出字幕、不进编排（agentTools 的 speechRunCues / formatTranscript）。没有这个字段 = 没查过，全算主讲人。
   */
  speaker: z.enum(['main', 'other']).optional()
})

export const TranscriptSegmentSchema = z.object({
  text: z.string(),
  startMs: z.number(),
  endMs: z.number()
})

export const AssetTranscriptSchema = z.object({
  version: z.literal(1),
  provider: z.string(),
  modelId: z.string(),
  language: z.string().optional(),
  words: z.array(TranscriptWordSchema),
  segments: z.array(TranscriptSegmentSchema).optional(),
  createdAt: z.string(),
  /** 旁人说话检测的结果摘要（find_other_speakers 写；重新转写后没有） */
  otherSpeakers: z
    .object({
      checkedAt: z.string(),
      /** voice = 只听声音；mouth = 只看嘴；both = 两种一起 */
      method: z.enum(['voice', 'mouth', 'both']),
      otherWords: z.number(),
      otherMs: z.number()
    })
    .optional()
})

/**
 * 一个镜头（`detect_scenes` 的产物）。时间是**素材内**毫秒，和 `transcript` 同一坐标系。
 */
export const AssetSceneSchema = z.object({
  startMs: z.number().nonnegative(),
  endMs: z.number().nonnegative(),
  /** 这个镜头拍的是什么，一句话 */
  summary: z.string(),
  /** 景别 + 运镜，例如「中景 手持轻晃」。模型给不出就没有 */
  shot: z.string().optional()
})

/**
 * 素材的镜头切分结果，跟着工程存盘。
 *
 * 为什么要落盘：`detect_scenes` 要把整条素材的帧送进画面理解模型，**是真花钱的**
 * （10 分钟素材约 18 万图片 token）。不存下来的话，下次打开工程想加包装、配 B-roll
 * 就得再花一次；而且下游工具（`suggest_broll` 等）也需要拿到这份结果。
 *
 * `everySec` / `sampledFrames` 一起存，是为了能判断这份结果**够不够细**：
 * 用 everySec=3 抽出来的划分会漏掉短镜头，下次想做精细工作时得知道要重跑。
 */
export const AssetScenesSchema = z.object({
  version: z.literal(1),
  provider: z.string(),
  modelId: z.string(),
  /** 抽帧间隔（秒）与实际抽到的帧数 */
  everySec: z.number().positive(),
  sampledFrames: z.number().int().nonnegative(),
  scenes: z.array(AssetSceneSchema),
  createdAt: z.string()
})

/**
 * 可重建的分析缓存字段：格式不认就当没有（下次用到时重新分析），不让它拦住整份工程。
 *
 * 为什么不交给 dropInvalidLeaves：它只会删「对象上的叶子字段」，必填字段缺了、数组元素不对、
 * 版本号来自更新的程序，它都删不掉，结果就是**整份工程打不开** —— 为了一段省钱用的缓存，代价完全不对等。
 */
function cacheField<T extends z.ZodTypeAny>(schema: T, what: string) {
  return schema.optional().catch((ctx) => {
    schemaLog('warn', CAT, `素材的${what}格式不认，按「没有」处理（下次用到时重新分析）`, {
      问题: ctx.error.issues.slice(0, 3).map((issue) => `${issue.path.join('.') || '(根)'}：${issue.message}`)
    })
    return undefined
  })
}

/**
 * AI 看过素材画面之后的结论（inspect_assets 写入）。
 *
 * 只有 description 是下游真正要用的（画面设计按它给台词配素材、list_assets 给模型看摘要），
 * 其余字段是「这份结论怎么来的」，用来在返回里说清楚、在日志里查。
 */
export const AssetVisualAnalysisSchema = z.object({
  provider: z.string(),
  modelId: z.string(),
  /** 怎么抽的帧：single（图片 / 3 秒以内 1 帧）/ interval（按间隔）/ sentence（口播按句子）。老工程迁移来的可能不知道 */
  mode: z.string().optional(),
  /** 实际送去看的帧数 */
  frames: z.number().int().nonnegative(),
  /** 按间隔抽时相邻两帧隔几秒 */
  everySec: z.number().positive().optional(),
  /**
   * 当时的抽帧设置、当时传的品类：**只做记录，不参与命中**。
   * 以前它们都在缓存键里：模型每次随手填的 categoryHint 不同、改一下抽帧设置，几十条素材就全部重看一遍，
   * 而画面一帧都没变。
   */
  samplingSig: z.string().optional(),
  hint: z.string().optional(),
  /** 看的时候素材有多长（秒）：重新链接到另一个文件、时长对不上，这份结论就不再用（见 renderer 的 assetAnalysis.ts） */
  sourceSec: z.number().nonnegative().optional(),
  /** 结论正文。末尾那行「关键词：…」原样留着：画面设计按整段描述给台词配素材，名词越全越配得上 */
  description: z.string(),
  /** 从「关键词：」那行拆出来的，方便程序直接用 */
  keywords: z.array(z.string()).optional(),
  createdAt: z.string()
})

/** AI 听过一段声音之后的听感结论（listen_audio 写入）。按听的那一段存：同一段再问直接用。 */
export const AssetAudioNoteSchema = z.object({
  provider: z.string(),
  modelId: z.string(),
  /** 听的是素材里的哪一段：起点秒、实际听了几秒 */
  startSec: z.number().nonnegative(),
  seconds: z.number().nonnegative(),
  /** 当时让它重点判断的（只做记录，不参与命中：结论本来就会把内容、情绪、音质、说话人数都说一遍） */
  question: z.string().optional(),
  /** 听的时候素材有多长（秒），用途同 AssetVisualAnalysisSchema.sourceSec */
  sourceSec: z.number().nonnegative().optional(),
  note: z.string(),
  createdAt: z.string()
})

/**
 * 素材的理解结论，跟着工程存盘。
 *
 * 为什么要落盘：和镜头切分一样，这些结论是**花钱换来的**（看画面每条几帧到上百帧图片 token，听声音要音频 token），
 * 素材文件不变结论就不会变。以前只存在内存和工作区状态里，键里还掺着素材路径和品类：换个会话、
 * 保存时素材被收进工程文件夹（路径变了），结论就对不上，同一个工程每次剪辑都要把素材重新看一遍。
 *
 * 只认素材 id（外加时长指纹 sourceSec），不认路径：收进工程文件夹、去水印换成副本都会改路径，画面没变。
 * 整段用 cacheField 包着：缓存坏了就当没看过，不影响打开工程。
 */
export const AssetAnalysisSchema = z.object({
  version: z.literal(1),
  visual: cacheField(AssetVisualAnalysisSchema, '画面理解结论'),
  audio: cacheField(z.array(AssetAudioNoteSchema), '听感结论')
})

/**
 * 复合片段的两种角色（由子时间线的内容推导，不用手动选）：
 * - composition：子时间线自己能出画面（有视频/图片/动效…），当成一个独立画面层用
 * - effect：子时间线里只有视频效果，那它就是一条「效果链」，作用在它下面那层画面上，
 *   链内自下而上逐层叠加（上面的效果吃下面效果的输出）
 */
export const CompoundRoleSchema = z.enum(['composition', 'effect'])

/**
 * 这条素材是**生成**出来的，不是拍/录来的。
 *
 * 存这个字段是为了让下游能拒绝一类操作：**合成音频不剪气口**。
 *
 * TTS 配音里的停顿是模型按标点和语气标签（`[停顿]` / `[长停顿]` / 省略号）演出来的，
 * 是内容的一部分；AI 配乐和音效同理。拿静默门限去剪它们，剪掉的正是作者写进
 * 文本里的设计。真正要调节奏的地方是**合成之前的文本**，不是合成之后的波形。
 *
 * 没有这个字段（老工程、导入的素材）就一律当成实拍，照常可剪。
 */
export const AssetOriginSchema = z.enum(['tts', 'music', 'sfx', 'image', 'video'])

export const AssetSchema = z.object({
  graphic: graphicSchema.optional(),
  /** A portable motion document with one independently editable layer. */
  layerDoc: z.string().max(524288).optional(),
  embeddedDoc: z.object({type:z.enum(['motion','effect','animation']),sourceId:z.string().min(1).max(196),json:z.string().max(33554432)}).optional(),
  stagePart: z.enum(['source','matte','object']).optional(),
  /** 已编译的 GSmotion 声画快照。重开工程无需再装风格包。 */
  gsDesign: z.string().max(131072).optional(),
  id: z.string(),
  path: z.string(),
  name: z.string(),
  kind: AssetKindSchema,
  durationSec: z.number().nonnegative(),
  durationFrames: z.number().int().nonnegative(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  nativeFps: z.number().positive().optional(),
  hasAudio: z.boolean(),
  proxyPath: z.string().optional(),
  /**
   * 素材预览（源监视器）里打的标记，单位是**秒**（存帧的话改工程帧率就得跟着重算）。
   * 按时间排好之后两两成一段「标记片段」：第 1、2 个是一段，第 3、4 个是一段……
   * 标记片段可以直接拖到时间线上，放下的就是这一段（入点 = 前一个标记，出点 = 后一个标记）。
   */
  sourceMarkers: z.array(z.object({ id: z.string(), sec: z.number().nonnegative() })).optional(),
  /**
   * 这条素材是从另一条视频素材里分出来的：audio = 导出的音轨，silent = 去掉声音的画面。
   * 再分离同一条视频时按它找回已有的那份（不重复导出），素材库里也能看出它的来历。
   */
  derivedFrom: z.object({ assetId: z.string(), kind: z.enum(['audio', 'silent']) }).optional(),
  /** 仅复合片段素材有效，见 CompoundRoleSchema。 */
  compoundRole: CompoundRoleSchema.optional(),
  /** 生成来源。有值表示这是合成产物，见 AssetOriginSchema（合成音频不剪气口）。 */
  synthesized: AssetOriginSchema.optional(),
  /**
   * 配音念的是哪种语言（zh / yue / en / es / ru / ja，见 apps/desktop 的 shared/ttsLanguage.ts）。
   * TTS 合成时写上；转写 / 生成字幕按它选识别语种（英语配音按英语识别，粤语走 SenseVoice），不写 = 普通话。
   */
  spokenLanguage: z.string().optional(),
  /**
   * 这条视频是 MG 场景（AI 写的 HTML 动画）渲染出来的：场景 id + 渲染时的场景版本。
   * 改了场景代码之后按它找到时间线上的片段，重渲染替换（render_mg_scene replace）。
   */
  // Embedded built-in scene data. Media are resolved by project asset id only.
  ballRig:z.object({ref:z.string().regex(/^(?:stage|[0-9a-f]{64})$/),wide:z.boolean(),
    rate:z.number().min(.8).max(1.25),first:z.number().int().nonnegative()}).optional(),
  ballTemplate:z.object({title:z.string().max(100),rate:z.number().min(.8).max(1.25),wide:z.boolean()}).optional(),
  nativeScene: z.object({
    sourceAssetId:z.string().max(160).optional(),
    params:z.string().max(524288),
    inputs:z.array(z.object({id:z.string().max(160),from:z.number().finite().nonnegative()})).max(128),
    nodes:z.array(z.object({key:z.string().max(100),name:z.string().max(100),kind:z.string().max(32),
      startFrame:z.number().int().nonnegative().optional(),endFrame:z.number().int().positive().optional(),
      text:z.string().max(4096).optional(),color:z.string().max(32).optional(),children:z.array(z.string().max(100))})).max(20000)
  }).optional(),
  mgScene: z.object({ id: z.string(), version: z.number().int().nonnegative(), name: z.string().optional() }).optional(),
  /**
   * 这条效果素材来自第三方插件：插件 id、放上时间线时的插件版本、插件名。
   * 换一台没装这个插件的电脑打开工程，靠它告诉用户缺的是哪个插件（参数照样保留，装回就恢复）。
   */
  plugin: z.object({ id: z.string(), version: z.string(), name: z.string().optional() }).optional(),
  /**
   * 这条音频是「配乐适配」（fit_music）从另一首曲子剪出来的：原曲是谁、适配到多长、用的什么剪法。
   * 再适配一次时从原曲重新剪（不在剪过的版本上叠着剪），「还原原曲」也靠它找回去。
   */
  musicFit: z
    .object({
      sourceAssetId: z.string(),
      sourcePath: z.string(),
      sourceName: z.string().optional(),
      targetSec: z.number().nonnegative(),
      mode: z.string()
    })
    .optional(),
  /**
   * 视频带透明通道（VP9 alpha WebM、带 alpha 的 MOV…）。导入时由 ffprobe 判断，透明 MG 场景渲染后直接标上。
   * 这类素材不生成预览代理（代理是 H.264，透明会被压成黑底），预览和导出都解原文件。
   */
  alpha: z.boolean().optional(),
  /** 透明资产使用的实际算法。改变 AI 默认值不会更改已生成的资产。 */
  mattingMethod: z.enum(['custom', 'algorithm', 'modnet', 'birefnet']).optional(),
  /**
   * 这段视频已经有现成的透明版（同长度、同一条时间轴逐帧对齐，带同一段声音）：角色主播（make_character_talk）渲染时
   * 一次出两份 —— 带背景的这份当口播主画面，透明的那份挂在这里。抠像（apply_matting、抠出一层、抠素材）
   * 碰到它直接用透明版，不跑人像模型（人像模型认不出水果 / 方块人）。透明版只在素材库里，不放上时间线。
   */
  matte: z.object({ assetId: z.string() }).optional(),
  /** 所属素材文件夹（素材页的文件夹；AI 剪辑按"文件夹 → 同名时间线"分组处理） */
  folderId: z.string().optional(),
  transcript: AssetTranscriptSchema.optional(),
  /** 镜头切分结果（detect_scenes 写入）。见 AssetScenesSchema 关于为什么要落盘。 */
  scenes: AssetScenesSchema.optional(),
  /** AI 看画面 / 听声音的结论（inspect_assets / listen_audio 写入）。见 AssetAnalysisSchema。 */
  analysis: cacheField(AssetAnalysisSchema, '理解结论'),
  /**
   * 联网素材的出处（fetch_web_media 入库时写）：来源角标、片尾出处卡按它列，
   * 以后查「这段哪来的、能不能商用」也看它。platform = YouTube / B站 / Wikimedia Commons / 媒体名…，
   * author = 频道 / UP 主 / 作者 / 档案馆。
   */
  webSource: z
    .object({
      platform: z.string(),
      author: z.string().optional(),
      license: z.string().optional(),
      rights: z.enum(['free', 'attribution', 'restricted']).optional(),
      url: z.string().optional()
    })
    .optional()
})

/**
 * 素材文件夹（素材页的虚拟文件夹，可以多层嵌套）：顶层文件夹的名字与时间线同名时，
 * AI 会把该文件夹（含子文件夹）里的素材剪进那条时间线。树形工具见 folders.ts
 */
export const AssetFolderSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** 上级文件夹 id；不写 = 在素材库根目录（老工程的文件夹都没有这个字段，就是一层） */
  parentId: z.string().optional(),
  createdAt: z.number().optional()
})

export type AssetFolder = z.infer<typeof AssetFolderSchema>

export const ClipMotionSchema = z.object({
  id: z.string(),
  durationFrames: z.number().int().positive().optional(),
  params: z.record(z.union([z.number(), z.string(), z.boolean()])).optional()
})

export const ClipEffectSchema = ClipMotionSchema
export const ClipStickerSchema = ClipMotionSchema
/** @deprecated 老工程里「转场是一条独立片段」时期的载荷，只用于加载时迁移，见 migrateTransitionClips。 */
export const ClipTransitionSchema = ClipMotionSchema
export const ClipSubtitleSchema = ClipMotionSchema

/**
 * 转场相对交接点的对齐方式，和常规剪辑软件一致：
 * - center：横跨剪切点（默认）。前一半吃入场侧 in 点之前的余量，后一半吃出场侧 out 点之后的余量。
 * - start：整段落在剪切点**之后**（全部由出场侧的 out 点余量支撑）。
 * - end：整段落在剪切点**之前**（全部由入场侧的 in 点余量支撑）。
 */
export const TransitionAlignSchema = z.enum(['center', 'start', 'end'])

/**
 * 挂在片段某一端（交接点）上的转场。
 *
 * 这是「转场放在两个片段之间」的存储形式，和 OpenTimelineIO 的 Transition 同一个思路：
 * 转场不是轨道上的一段内容、不占时间线长度，它只是标在一个剪切点上的过渡方式，
 * 时长（durationFrames）向两侧片段借帧（handles）。
 *
 * 归属规则（保证一个剪切点最多一条转场）：
 * - `Clip.transitionOut` = 这条片段**出点**上的转场。后面紧跟着同轨的另一段画面时就是两段交叉过渡；
 *   后面没有画面时就是淡出（另一侧是下层画面或黑场）。
 * - `Clip.transitionIn` = 这条片段**入点**上的转场，只在前面没有紧邻画面时才成立
 *   （前面有紧邻画面时，那个剪切点归前一段的 transitionOut）。
 */
export const ClipTransitionEdgeSchema = z.object({
  id: z.string(),
  /** 想要的过渡长度（帧）。素材余量不够时引擎会自动缩短，不改这个值。 */
  durationFrames: z.number().int().positive(),
  align: TransitionAlignSchema.optional(),
  /**
   * 加的时候这个交接点两侧都有画面吗（true = 两段之间的交叉过渡）。
   *
   * 用来区分「A→B 的叠化」和「A 结尾淡出到黑」：两者在数据上都是 A 的 transitionOut，
   * 但语义不同 —— 前者失去 B 之后就没有意义了（和 Premiere 一样直接删掉），
   * 后者本来就只有一侧，不该因为旁边没有片段而消失。
   */
  paired: z.boolean().optional(),
  /**
   * 为了让过渡用上**真实帧**，两侧各让出（被裁掉）了多少帧。
   *
   * 背景：转场靠余量（handles）过渡，而最常见的摆法是片段用到素材末尾 ——
   * 余量恰好是 0，于是过渡里只能重复边界帧，画面表现为定格/抽动。
   * 真正的解法是让两段**真正重叠**：把 A 的尾巴和 B 的开头各让出一点变成余量，
   * 后面的内容整体左移（时间线总长因此缩短，和剪映 / CapCut 一致）。
   *
   * 记在这里是为了两件事：
   * - 删掉转场时把这些帧**还回去**，时间线恢复原长；
   * - 改时长时只应用**差量**，不会每改一次就再吃一口。
   *
   * `out` = 出场侧（剪切点之前那段）让出的尾部帧数，
   * `inn` = 入场侧（剪切点之后那段）让出的头部帧数。
   */
  consumed: z
    .object({
      out: z.number().int().nonnegative(),
      inn: z.number().int().nonnegative()
    })
    .optional(),
  params: z.record(z.union([z.number(), z.string(), z.boolean()])).optional()
})

// Older MV background nodes saved Canvas rgb(r,g,b) while the parameter
// panel expects #rrggbb. Keep valid old projects editable and reject bad values.
const ObjectColorSchema = z.string().transform(value => {
  const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i.exec(value)
  if (!rgb || rgb.slice(1).some(component => Number(component) > 255)) return value
  return '#' + rgb.slice(1).map(c => Number(c).toString(16).padStart(2, '0')).join('')
}).pipe(z.string().regex(/^#[0-9a-f]{6}$/i))

export const ClipSchema = z.object({
  // Retain the source mapping on the picture too. Removing an applied matte
  // must not leave its baked, transparent result permanently enabled.
  matteSource: z.object({
    effectClipId: z.string(), mattedAssetId: z.string(), sourceAssetId: z.string(),
    sourceInFrame: z.number().int().nonnegative()
  }).optional(),
  /** Source clock for extracted shots and layers. inFrame/outFrame crop this interval. */
  element: z.object({
    label: z.string().max(128), totalFrames: z.number().int().positive(),
    /** 自动复用轨道时保留组内绘制顺序。拖到其他轨后，该对象改按用户选择的层级合成。 */
    layoutTrackId: z.string().optional(),
    /** 拆分对象在素材内的有效帧区间 [first, end)。延长时保持边界，参数关键帧继续。 */
    sampleRange: z.tuple([z.number().int().nonnegative(), z.number().int().positive()])
      .refine(([first, end]) => first < end).optional(),
    node:z.object({
      group:z.string().min(1).max(100), key:z.string().max(128), kind:z.string().max(32), order:z.number().int().nonnegative(),
      keys:z.array(z.string().max(128)).max(MAX_OBJECT_KEYS).refine(validObjectKeys), text:z.string().max(4096).optional(),
      color:ObjectColorSchema.optional()
    }).optional(),
    part: z.string().max(64).optional(), field: z.string().max(64).optional(), row: z.number().int().nonnegative().optional()
  }).optional(),
  gsOrigin: z.object({ key: z.string(), digest: z.string(), source: z.string(), rule: z.string() }).optional(),
  // 配音风格重排只替换同一旁白创建的片段，跨保存及撤销保留归属。
  /** Origin of an editable keyword intro. Each page, drawing and its sound
   * retain the same edit target after splitting and saving. */
  matchIntro: z.object({
    id: z.string().min(1), mode: z.enum(['insert', 'overlay']), hostId: z.string().optional(),
    role: z.enum(['picture', 'sound']), trackId: z.string().optional(), memberId: z.string().optional()
  }).optional(),
  editor11VoiceId: z.string().optional(),
  // 按配乐片段隔离同一时间线上的多次快剪。
  // Remember which narration generated a caption so replacing a voice never removes unrelated text.
  subtitleSourceClipId: z.string().optional(),
  editor11MusicId: z.string().optional(),
  /** 上一次自动配乐曲线的帧、值对。只移除仍与生成时相同的曲线。 */
  editor11Envelope: z.string().optional(),
  /** 同一乐段重排时沿用落轨拍点。旧工程没有此项，沿用自动分析。 */
  editor11Rhythm: z.object({
    basis: z.string(), requested: z.number().optional(), bpm: z.number(), source: z.string(),
    grid: z.array(z.object({ frame:z.number(), beat:z.number(), downbeat:z.boolean(), power:z.number() })).max(8192)
  }).optional(),
  id: z.string(),
  assetId: z.string(),
  trackId: z.string(),
  startFrame: z.number().int().nonnegative(),
  inFrame: z.number().int().nonnegative(),
  outFrame: z.number().int().nonnegative(),
  volume: z.number().min(0).max(2).default(1),
  volumeKeyframes: z
    .array(z.object({ frame: z.number().int().nonnegative(), value: z.number().min(0).max(2) }))
    .optional(),
  /**
   * 音频属性。
   * - speed：音速，只改时长不改音调（由 playbackRate + preservesPitch 实现）
   * - pitch：音调，半音为单位，只改音调不改时长（granular 移调）
   * - pan：音像，-1 全左 ~ 1 全右
   * - fadeInFrames / fadeOutFrames：淡入淡出，相对片段首尾的帧数
   *
   * 下面是**音频效果**。全部是「0 / 关位 = 不处理」的单值参数，不做成效果数组：
   * 口播需要的就是这一串固定的修声工序，顺序也是固定的
   * （降噪 → 噪声门 → 高通 → 低通 → 三段EQ → 去齿音 → 压缩 → 混响 → 响度），
   * 做成可排序的数组只会让用户和两套渲染实现都更难对齐。
   *
   * 预览（WebAudio）与导出（ffmpeg）两条链各实现一遍，口径见
   * `preview-engine/mixer.ts` 的 `applyVoiceFx` 与 `export-ffmpeg/audioMix.ts` 的 `fxChain`。
   * `denoise` / `gateDb` / `loudnessLufs` 三项**只在导出时生效**：浏览器没有对应的原生节点，
   * 用 Biquad 拼一个假的只会让人按着预览调出错误的参数。属性面板里已经标注。
   */
  audio: z
    .object({
      speed: z.number().min(0.25).max(4).default(1),
      pitch: z.number().min(-12).max(12).default(0),
      pan: z.number().min(-1).max(1).default(0),
      fadeInFrames: z.number().int().nonnegative().default(0),
      fadeOutFrames: z.number().int().nonnegative().default(0),
      /** Elapsed portion of a fade when a split falls inside its ramp. */
      fadeInOffsetFrames: z.number().int().nonnegative().optional(),
      fadeOutOffsetFrames: z.number().int().nonnegative().optional(),
      /** 降噪强度 0~1（0=关）。导出走 afftdn 频域降噪，只在导出生效 */
      denoise: z.number().min(0).max(1).default(0).optional(),
      /** 噪声门阈值 dB，-100=关。低于阈值的段落压掉，用来清掉句子之间的底噪。只在导出生效 */
      gateDb: z.number().min(-100).max(0).default(-100).optional(),
      /** 低频滚降截止 Hz，0=关。去空调声、桌面隆隆声、喷麦低频 */
      highpassHz: z.number().min(0).max(400).default(0).optional(),
      /** 高频滚降截止 Hz，0=关。压掉嘶嘶声与电流声 */
      lowpassHz: z.number().min(0).max(20000).default(0).optional(),
      /** 三段 EQ 增益 dB：低架 180Hz / 中频钟形 1.2kHz / 高架 5kHz */
      eqLowDb: z.number().min(-18).max(18).default(0).optional(),
      eqMidDb: z.number().min(-18).max(18).default(0).optional(),
      eqHighDb: z.number().min(-18).max(18).default(0).optional(),
      /** 去齿音强度 0~1（0=关）。压 6.5kHz 附近的 s/sh 刺耳峰 */
      deEss: z.number().min(0).max(1).default(0).optional(),
      /** 压缩强度 0~1（0=关）。把大小声拉齐，口播最常用的一项 */
      compress: z.number().min(0).max(1).default(0).optional(),
      /** 混响/空间感 0~1（0=关） */
      reverb: z.number().min(0).max(1).default(0).optional(),
      /** 响度标准化目标 LUFS，0=关（典型 -16 ~ -14）。只在导出生效 */
      loudnessLufs: z.number().min(-40).max(0).default(0).optional()
    })
    .optional(),
  /** 卡点标记：frame 相对片段起点，用于音频卡点联动 */
  markers: z.array(z.object({ frame: z.number().int().nonnegative(), color: z.string() })).optional(),
  /**
   * 参数关键帧。key = 参数名（效果 / 动效 / 贴纸 / 字幕 / 转场的数值参数），
   * frame = **相对该片段起点**的帧（片段被移动、裁剪、分割时关键帧跟着片段走）。
   * 某个参数只要有关键帧，就覆盖它的静态值。
   */
  paramTracks: z
    .record(
      z.string(),
      z.array(
        z.object({
          frame: z.number().int().nonnegative(),
          /**
           * 刻意不加上下界。
           *
           * 参数的合法范围写在各自的 spec（min/max）里，是**界面**的约束；
           * 这里加 min/max 就要为几百个参数各写一套 schema，而且以后改 spec
           * 还会让老存档打不开。越界值由渲染侧各自钳制。
           */
          value: z.number(),
          /**
           * 到下一个关键帧之间的插值类型：
           * ease（默认，smoothstep 平滑）/ linear（线性）/ hold（阶跃）/
           * easeIn（二次缓入）/ easeOut（二次缓出）。
           *
           * 用 string 而不是 enum 是为了让以后新增类型的存档还能被老版本打开
           * （老版本遇到不认识的类型会退化成平滑并记一条 warn）。
           * 写入口（store 的 setParamKeyframeEase / setParamKeyframes）会按
           * `PARAM_EASES` 校验，所以正常路径不会写进非法值。
           */
          ease: z.string().optional(),
          easeRange: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]).optional()
        })
      )
    )
    .optional(),
  opacity: z.number().min(0).max(1).default(1),
  picture: pictureSchema.optional(),
  hasVideo: z.boolean(),
  hasAudio: z.boolean(),
  motion: ClipMotionSchema.optional(),
  /** 案卷镜头所属口播。复开后也能仅重排本工具生成的片段。 */
  caseHostId: z.string().optional(),
  effect: ClipEffectSchema.optional(),
  sticker: ClipStickerSchema.optional(),
  /**
   * @deprecated 老工程里的转场片段载荷。加载时会被 migrateTransitionClips 转成
   * 相邻两段之间的 transitionOut / transitionIn，之后不再写入。
   */
  transition: ClipTransitionSchema.optional(),
  /** 这条片段**出点**（和同轨下一段的交接点）上的转场。见 ClipTransitionEdgeSchema。 */
  transitionOut: ClipTransitionEdgeSchema.optional(),
  /** 这条片段**入点**上的转场，只在前面没有紧邻画面时成立。见 ClipTransitionEdgeSchema。 */
  transitionIn: ClipTransitionEdgeSchema.optional(),
  /** Independent transition control. The original pictures stay on their track. */
  transitionStrip:z.object({
    id:z.string().min(1),targetTrackId:z.string(),anchorId:z.string(),
    edge:z.enum(['in','out']),paired:z.boolean(),offset:z.number().int()
  }).optional(),
  subtitle: ClipSubtitleSchema.optional(),
  hidden: z.boolean().optional(),
  detachedFromClipId: z.string().optional(),
  /**
   * 分割血缘：这条片段是从哪一条原始片段切出来的（原始片段的 id）。
   *
   * 分割时两半都写上同一个值（被切的片段本来就有就沿用，所以切了好几刀的一串都是同一个值）。
   * 「移除分割」靠它确认两段真是同一条片段切开的：同血缘 + 同轨首尾相接 + 素材里也首尾相接
   * （左段出点 = 右段入点），三条都满足才能连回去 —— 中间删过一段、挪过位置、或者只是
   * 碰巧同一个素材的两段，都连不回去。
   *
   * 只是一个标签，不参与渲染；老工程没有这个字段，那时切开的片段不能「移除分割」（无从确认）。
   */
  splitOrigin: z.string().optional(),
  /** 已经制作的延时或末帧定格的最远出点（素材坐标）。缩短后仍可拉回，不给新片段增加时长。 */
  extendedOutFrame: z.number().int().positive().optional(),
  // Local source cursor after a non-destructive trim/split of a speed effect.
  retimeSource: z.object({
    totalFrames: z.number().int().positive(),
    offsetFrames: z.number().int().nonnegative(),
    sourceDelta: z.number().finite()
  }).optional(),
  /**
   * 动效 / 贴纸自带的声音：动效文档 `sounds` 声明的音效，按这条片段的长度混成的一段 wav
   * （桌面端 lib/motionSound.ts 合成并挂上来）。
   *
   * - 从片段**起点**开始响（和动效的动画时间一样不看 inFrame），片段裁短了尾巴就截掉；
   *   移动 / 复制 / 删除 / 撤销都跟着片段走，不用另找一条音效片段去对齐。
   * - 预览和导出按普通音频混进去：片段音量、淡入淡出、声像、轨道静音 / 独奏照常生效。
   * - `key` = 声明 + 片段长度的指纹：出场音效按「距结尾」算，长度变了要重新合成。
   * - `path` 为空 = 用户把声音关了（或分离成了单独的音效片段），不再自动配。
   *
   * 不复用 hasAudio：那会把叠加轨变成混合轨、让时间线去给 kb- 伪路径画波形。
   */
  sound: z
    .object({
      path: z.string(),
      durationSec: z.number().nonnegative(),
      key: z.string().optional()
    })
    .optional(),
  face: z
    .object({
      x: z.number(),
      y: z.number(),
      w: z.number(),
      h: z.number(),
      /**
       * 不是真人的角色（角色主播的水果）：整只角色（连垂着的手、叶子）在源画面里的范围（0..1）。
       * 水果的「脸」只是身上的五官，按真人脸的比例推近会把整只水果放大到出框；
       * 有它时人像窗口改成「整只装进窗口」（见 preview-engine split.ts 的 bodyFitBox）。
       */
      body: z
        .object({
          x: z.number(),
          y: z.number(),
          w: z.number(),
          h: z.number(),
          /** 身子本身（不算手）被源画面左右边切掉了（特写）：窗口左右按铺满取景，不把切口当成伸出画的手淡出 */
          clipped: z.boolean().optional(),
          /**
           * 整只的轮廓：上面这个范围从上到下等分成几条横条，每条里角色最左 / 最右（源画面 0..1；null = 这一条里没有角色）。
           * 圆 / 椭圆 / 胶囊窗口按它看整只（连垂在下角的手）装不装得进去（见 preview-engine subjectFit.ts）
           */
          rows: z.array(z.tuple([z.number(), z.number()]).nullable()).max(64).optional()
        })
        .optional()
    })
    .optional(),
  /**
   * 按时间分段量的人脸框（源画面 0..1；from / to 是这条素材的秒数，挪片段不失效）。
   * 主画面缩成小窗 / 装进框的那一段里在 25%、50%、75% 各抽一帧取平均（见 renderer lib/faceSpans.ts），不逐帧跟踪：
   * 人说话会挪位置，整条视频一个框时小窗里脸会偏、头顶会被切。
   * 引擎给效果的人脸框按当前素材时间取这里的那一段（clipFaceAt），没有就用 face。
   */
  faceSpans: z
    .array(z.object({
      from: z.number(), to: z.number(), x: z.number(), y: z.number(), w: z.number(), h: z.number(),
      headMeasured: z.boolean().optional(),
      sampleMode: z.literal('mean3').optional(),
      // 兼容曾保存关键点的工程。播放器只读取静态平均框，新工程不记录 track。
      track: z.array(z.object({ at: z.number(), x: z.number(), y: z.number(), w: z.number(), h: z.number() })).max(5).optional()
    }))
    .max(400)
    .optional()
})

/**
 * 音频轨的用途。
 *
 * ## 为什么需要它
 *
 * 之前所有音频轨在代码里完全等价，唯一区别是数组下标。于是「挑一条音频轨」
 * 只能写成 `tracks.find(kind === 'audio')` —— 永远拿到 A1。配音占了 A1 之后，
 * 音效、配乐全都往 A1 上挤，再被横向避让推到配音末尾，串成一长条。
 * 那不是某一处的 bug，是「轨道没有用途」这个信息缺失的必然结果。
 *
 * 有了 role，`resolveAudioLane` 就能按用途各归各轨：配音一条、音效一条、配乐一条，
 * 而且是**按需新建**，不是写死 A1/A2/A3 —— 没有配乐的片子就不会凭空多一条空轨。
 *
 * ## 为什么不塞进 track.name
 *
 * `normalizeTrackLayout` 每次都会把音频轨的名字无条件重写成 `A1..An`，
 * 塞进名字里活不过一次归一化。但它用的是 `{ ...track, name: ... }`，
 * 只覆盖 name、保留其它字段，所以放在独立字段里是安全的。
 */
export const TrackRoleSchema = z.enum(['voice', 'sfx', 'music', 'ambience'])
export type TrackRole = z.infer<typeof TrackRoleSchema>

export const TrackSchema = z.object({
  id: z.string(),
  kind: TrackKindSchema,
  name: z.string(),
  muted: z.boolean().optional().default(false),
  solo: z.boolean().optional().default(false),
  locked: z.boolean().optional().default(false),
  audioFolded: z.boolean().optional().default(false),
  /** 轨道头的「隐」：画面轨藏效果 / 贴纸 / 动效 / 转场，字幕轨藏这一轨的字幕（见 {@link clipHiddenByTrackFx}） */
  fxHidden: z.boolean().optional(),
  /**
   * 这条轨是干什么用的。只对音频轨有意义，画面轨留空。
   *
   * 可选字段：存量工程没有它，读进来是 undefined，`resolveAudioLane`
   * 会把「没标记的音频轨」当成可以收养的轨（见那边的注释），不会因此新建一堆空轨。
   */
  role: TrackRoleSchema.optional()
})

export const TimelineSchema = z.object({
  id: z.string(),
  name: z.string(),
  tracks: z.array(TrackSchema),
  clips: z.array(ClipSchema),
  // Local editorial provenance. Optional for old projects. No paths, prompts or transcript copies.
  // Saved identities are local to this timeline. [] distinguishes a cleared batch from legacy data.
  styleRuns: z.array(z.object({
    from: z.number().int().nonnegative(), to: z.number().int().positive(),
    clips: z.array(z.string()), tracks: z.array(z.string())
  })).optional(),
  filmSources: z.array(z.object({
    skill: z.string(), style: z.string(), tool: z.string(),
    clips: z.array(z.object({ id: z.string(), assetId: z.string() }))
  })).optional(),
  filmEdits: z.array(z.object({
    id: z.string(), skill: z.string(), style: z.string(),
    startFrame: z.number().int().nonnegative(), endFrame: z.number().int().positive(),
    anchors: z.array(z.string()), sources: z.array(z.string()),
    bindings: z.array(z.object({
      id: z.string(), assetId: z.string(), startFrame: z.number().int(),
      inFrame: z.number().int(), outFrame: z.number().int(),
      hasVideo: z.boolean(), hasAudio: z.boolean(), audible: z.boolean().optional()
    })).optional(),
    tracks: z.array(z.string()), assets: z.array(z.string()),
    items: z.array(z.object({
      id: z.string(), assetId: z.string(), startFrame: z.number().int(), endFrame: z.number().int(),
      act: z.enum(['open', 'body', 'close', 'bed']), role: z.string()
    })),
    shots: z.array(z.object({
      frame: z.number().int(), act: z.enum(['open', 'body', 'close']), purpose: z.string()
    }))
  })).optional(),
  /** 复合片段的子时间线：不出现在顶部标签里，只能从复合片段进入。 */
  isCompound: z.boolean().optional(),
  /** 该子时间线由哪个复合片段打开（用于返回上级）。 */
  parentClipId: z.string().optional(),
  /**
   * 3D合成：有这一项的子时间线不按 2D 叠加，而是把每层画面交给节点图摆进三维再渲染（见 scene3d.ts）。
   * 只在复合片段的子时间线上有意义。
   */
  scene3d: Scene3dSchema.optional()
})

export const ProjectSchema = z.object({
  version: z.literal(PROJECT_VERSION),
  name: z.string(),
  fps: z.number().positive(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  assets: z.array(AssetSchema),
  /** 素材文件夹（素材页分组；与时间线同名时 AI 会成对处理） */
  folders: z.array(AssetFolderSchema).optional(),
  timelines: z.array(TimelineSchema).min(1),
  activeTimelineId: z.string()
})

export type AssetKind = z.infer<typeof AssetKindSchema>
export type TrackKind = z.infer<typeof TrackKindSchema>
export type TranscriptWord = z.infer<typeof TranscriptWordSchema>
export type TranscriptSegment = z.infer<typeof TranscriptSegmentSchema>
export type AssetTranscript = z.infer<typeof AssetTranscriptSchema>
export type AssetScene = z.infer<typeof AssetSceneSchema>
export type AssetScenes = z.infer<typeof AssetScenesSchema>
export type AssetVisualAnalysis = z.infer<typeof AssetVisualAnalysisSchema>
export type AssetAudioNote = z.infer<typeof AssetAudioNoteSchema>
export type AssetAnalysis = z.infer<typeof AssetAnalysisSchema>
export type AssetOrigin = z.infer<typeof AssetOriginSchema>
export type Asset = z.infer<typeof AssetSchema>
export type ClipMotion = z.infer<typeof ClipMotionSchema>
export type ClipEffect = z.infer<typeof ClipEffectSchema>
export type ClipSticker = z.infer<typeof ClipStickerSchema>
export type ClipTransition = z.infer<typeof ClipTransitionSchema>
export type ClipTransitionEdge = z.infer<typeof ClipTransitionEdgeSchema>
export type TransitionAlign = z.infer<typeof TransitionAlignSchema>
export type ClipSubtitle = z.infer<typeof ClipSubtitleSchema>
export type CompoundRole = z.infer<typeof CompoundRoleSchema>

/** 复合片段素材：指向工程内一条子时间线。 */
export const COMPOUND_PREFIX = 'kb-compound:'

/**
 * 老工程里转场片段的素材 path 前缀（`kb-transition:<预设id>`）。
 * 新结构下转场不再是片段、也不再需要素材，这个前缀只用于加载时的迁移与识别。
 */
export const TRANSITION_PATH_PREFIX = 'kb-transition:'

export function compoundPath(timelineId: string): string {
  return `${COMPOUND_PREFIX}${timelineId}`
}

export function compoundTimelineIdFromPath(path: string): string | null {
  return path.startsWith(COMPOUND_PREFIX) ? path.slice(COMPOUND_PREFIX.length) : null
}

export function isCompoundAssetKind(kind: AssetKind): boolean {
  return kind === 'compound'
}

/** 这个复合片段是一条效果链（作用在下层画面上），而不是一个独立画面层。 */
export function isEffectChainAsset(asset: { kind: string; compoundRole?: CompoundRole } | undefined | null): boolean {
  return Boolean(asset && asset.kind === 'compound' && asset.compoundRole === 'effect')
}

/** 子时间线自己能不能出画面：除了视频效果，其它素材都算能出画面。 */
function timelineProducesPixels(
  assets: Asset[],
  timelines: Timeline[],
  timelineId: string,
  seen: Set<string>
): boolean {
  if (seen.has(timelineId)) {
    // 复合片段套了自己（工程数据成环）。这里当「不出画面」处理，
    // 结果就是它被判成效果链，画面会整体消失 —— 必须留痕。
    schemaWarnOnce(`pixels-cycle:${timelineId}`, CAT, '复合片段引用成环，按「不出画面」处理', {
      timelineId,
      已访问: [...seen],
      后果: '这个复合片段会被判成效果链，画面不再单独输出'
    })
    return false
  }
  seen.add(timelineId)
  const timeline = timelines.find((item) => item.id === timelineId)
  if (!timeline) {
    schemaWarnOnce(`pixels-miss:${timelineId}`, CAT, '推导复合片段角色时子时间线不存在', {
      timelineId,
      后果: '按「不出画面」处理，复合片段会被当成效果链'
    })
    return false
  }
  // 3D合成一定出画面：子时间线里一段素材都没有（只有文字、纯色节点）时也是一个画面层，不是效果链
  if (timeline.scene3d) return true
  for (const clip of timeline.clips) {
    const asset = assets.find((item) => item.id === clip.assetId)
    if (!asset) continue
    if (asset.kind === 'compound') {
      const childId = compoundTimelineIdFromPath(asset.path)
      if (childId && timelineProducesPixels(assets, timelines, childId, seen)) return true
      continue
    }
    if (asset.kind !== 'effect') return true
  }
  return false
}

/** 按子时间线内容推导复合片段的角色。 */
export function compoundRoleFor(
  assets: Asset[],
  timelines: Timeline[],
  timelineId: string
): CompoundRole {
  const timeline = timelines.find((item) => item.id === timelineId)
  if (!timeline) {
    schemaWarnOnce(`role-miss:${timelineId}`, CAT, '推导复合片段角色：子时间线不存在，按画面层处理', {
      timelineId,
      现有时间线: timelines.map((item) => item.id)
    })
    return 'composition'
  }
  if (timeline.clips.length === 0) return 'composition'
  return timelineProducesPixels(assets, timelines, timelineId, new Set()) ? 'composition' : 'effect'
}
export type Clip = z.infer<typeof ClipSchema>
export type Track = z.infer<typeof TrackSchema>
export type Timeline = z.infer<typeof TimelineSchema>
export type Project = z.infer<typeof ProjectSchema>

export type TrackGroup = 'subtitle' | 'video' | 'audio'

export const TRACK_KIND_LABEL: Record<TrackKind, string> = {
  mixed: '混合',
  video: '视频',
  audio: '音频',
  subtitle: '字幕'
}

export const TRACK_GROUP_CODE: Record<TrackGroup, string> = {
  subtitle: 'S',
  video: 'V',
  audio: 'A'
}

export function trackGroup(kind: TrackKind): TrackGroup {
  if (kind === 'subtitle') return 'subtitle'
  if (kind === 'audio') return 'audio'
  return 'video'
}

export function clipStreamsForAsset(asset: Asset): { hasVideo: boolean; hasAudio: boolean } {
  if (asset.kind === 'audio') return { hasVideo: false, hasAudio: true }
  if (
    asset.kind === 'image' ||
    asset.kind === 'subtitle' ||
    asset.kind === 'motion' ||
    asset.kind === 'effect' ||
    asset.kind === 'sticker' ||
    asset.kind === 'transition'
  ) {
    return { hasVideo: true, hasAudio: false }
  }
  return { hasVideo: true, hasAudio: asset.hasAudio }
}

export function canDetachClipAudio(clip: Clip, asset?: Asset | null): boolean {
  return Boolean(clip.hasVideo && clip.hasAudio && (asset ? asset.hasAudio : true))
}

export function isOverlayAssetKind(kind: AssetKind): boolean {
  return kind === 'effect' || kind === 'sticker' || kind === 'transition'
}

/**
 * 轨道头「隐」管哪些片段：
 * - 画面轨 / 音视频轨：效果、贴纸、转场、动效（文字动效 / MG 动效），以及效果链复合片段；普通画面不动。
 *   以前漏了动效 —— 叠在画面上的标题、文字动画点「隐」没反应，看起来就是按钮坏了。
 * - 字幕轨：这一轨上的全部字幕。预览、导出都走 getLayersAtFrame，在那里一起藏掉。
 */
export function clipHiddenByTrackFx(track?: Track | null, asset?: Asset | null): boolean {
  if (!track?.fxHidden || !asset) return false
  if (track.kind === 'subtitle') return true
  return isOverlayAssetKind(asset.kind) || asset.kind === 'motion' || isEffectChainAsset(asset)
}

export function clipIsPreviewHidden(clip: Clip, track?: Track | null, asset?: Asset | null): boolean {
  if (clip.hidden) return true
  return clipHiddenByTrackFx(track, asset)
}

/** 这条轨上有没有声音来源：音频轨、音视频轨，或者放着带声音片段的画面轨 */
function trackCarriesAudio(track: Track, clips: Clip[]): boolean {
  if (track.kind === 'audio' || track.kind === 'mixed') return true
  if (track.kind === 'subtitle') return false
  return clips.some((clip) => clip.trackId === track.id && (clip.hasAudio || Boolean(clip.sound?.path)))
}

/**
 * 声音的「独」开着没有：有声音来源的轨道里有一条点了独。
 * 只独一条纯画面轨（看单独一层画面）不影响声音 —— 那条轨本来就不出声，按它来会把整片静音。
 */
export function audioSoloActive(tracks: Track[], clips: Clip[]): boolean {
  return tracks.some((track) => track.solo && trackCarriesAudio(track, clips))
}

/**
 * 轨道发不发声 —— 预览、导出混音、时间线体检共用这一个口径（以前三处各写一份、规则不一样：
 * 预览里独一条音视频轨不影响声音、导出里却把别的轨全静音了）。
 * 静音永远优先（独 + 静 = 不出声）；有声音轨点了独，就只有点了独的出声。
 */
export function trackPlaysAudio(track: Track | undefined | null, soloActive: boolean): boolean {
  if (!track || track.kind === 'subtitle' || track.muted) return false
  return soloActive ? Boolean(track.solo) : true
}

function clipsOverlap(a: Clip, b: Clip): boolean {
  return a.startFrame < clipEndFrame(b) && b.startFrame < clipEndFrame(a)
}

export function findDetachedAudioClips(videoClip: Clip, clips: Clip[]): Clip[] {
  if (!videoClip.hasVideo) return []
  const tagged = clips.filter(
    (item) => item.detachedFromClipId === videoClip.id && item.hasAudio && !item.hasVideo
  )
  if (tagged.length) return tagged
  return clips.filter(
    (item) =>
      item.id !== videoClip.id &&
      !item.detachedFromClipId &&
      item.assetId === videoClip.assetId &&
      item.hasAudio &&
      !item.hasVideo &&
      clipsOverlap(item, videoClip)
  )
}

export function findSourceVideoClip(audioClip: Clip, clips: Clip[]): Clip | null {
  if (audioClip.hasVideo || !audioClip.hasAudio) return null
  if (audioClip.detachedFromClipId) {
    return clips.find((item) => item.id === audioClip.detachedFromClipId && item.hasVideo) ?? null
  }
  return (
    clips.find(
      (item) =>
        item.id !== audioClip.id &&
        item.assetId === audioClip.assetId &&
        item.hasVideo &&
        !item.hasAudio &&
        clipsOverlap(item, audioClip)
    ) ?? null
  )
}

export function canRelinkClipAudio(clip: Clip, clips: Clip[]): boolean {
  if (clip.hasVideo && !clip.hasAudio) return findDetachedAudioClips(clip, clips).length > 0
  if (!clip.hasVideo && clip.hasAudio) return Boolean(findSourceVideoClip(clip, clips))
  return false
}

/**
 * 恢复音频：从原素材重新复原音频（重新启用视频片段的音频流）。
 * 已分离出去的音频片段是独立片段，不会被删除或合并。
 */
export function canRestoreAudio(clip: Clip, asset: Asset | undefined, clips: Clip[]): boolean {
  if (clip.hasVideo) return !clip.hasAudio && Boolean(asset?.hasAudio)
  if (!clip.hasVideo && clip.hasAudio) return Boolean(findSourceVideoClip(clip, clips))
  return false
}

export function visualTrackKind(track: Track, clips: Clip[] | ReadonlySet<string>): TrackKind {
  if (track.kind === 'audio' || track.kind === 'subtitle') return track.kind
  const hasAudio = Array.isArray(clips)
    ? clips.some((clip) => clip.trackId === track.id && clip.hasAudio)
    : clips.has(track.id)
  return hasAudio ? 'mixed' : 'video'
}

export function trackLaneHeight(kind: TrackKind, audioFolded = false): number {
  return kind === 'mixed' && !audioFolded ? MIXED_TRACK_HEIGHT : SOLO_TRACK_HEIGHT
}

export function nextTrackName(tracks: Track[], kind: TrackKind): string {
  const group = trackGroup(kind)
  const code = TRACK_GROUP_CODE[group]
  const count = tracks.filter((track) => trackGroup(track.kind) === group).length
  return `${code}${count + 1}`
}

export function normalizeTrackLayout(tracks: Track[]): Track[] {
  const subtitle = tracks.filter((track) => trackGroup(track.kind) === 'subtitle')
  const video = tracks.filter((track) => trackGroup(track.kind) === 'video')
  const audio = tracks.filter((track) => trackGroup(track.kind) === 'audio')
  return [
    ...subtitle.map((track, index) => ({ ...track, name: `S${subtitle.length - index}` })),
    ...video.map((track, index) => ({ ...track, name: `V${video.length - index}` })),
    ...audio.map((track, index) => ({ ...track, name: `A${index + 1}` }))
  ]
}

/**
 * 音频轨的纵向顺序：配音 → 音效 → 配乐 → 环境底噪。
 *
 * 新建一条带用途的音频轨时按这个顺序插进去，而不是一律追加到最后 ——
 * 否则先生成配乐、后加音效的片子会变成 A1 配音 / A2 配乐 / A3 音效，
 * 和剪辑习惯（人声在最上，音效紧跟，BGM 垫底）反过来。
 * 没标记用途的旧轨按「配音」处理：它们绝大多数装的就是原声或旁白。
 */
export const AUDIO_ROLE_ORDER: Record<TrackRole, number> = {
  voice: 0,
  sfx: 1,
  music: 2,
  ambience: 3
}

export function insertTrackOfKind(
  tracks: Track[],
  kind: TrackKind,
  role?: TrackRole
): { tracks: Track[]; track: Track } {
  const track = createTrack(kind, '', role)
  let next: Track[]
  if (kind === 'subtitle') {
    next = [track, ...tracks]
  } else if (kind === 'audio') {
    next = [...tracks]
    // 带用途的音频轨按 AUDIO_ROLE_ORDER 插到同组里对应的位置；不带用途的照旧追加到最后
    const rank = role ? AUDIO_ROLE_ORDER[role] : Number.POSITIVE_INFINITY
    const before = role
      ? next.findIndex(
        (item) => trackGroup(item.kind) === 'audio' && (item.role ? AUDIO_ROLE_ORDER[item.role] : 0) > rank
      )
      : -1
    if (before >= 0) next.splice(before, 0, track)
    else next.push(track)
  } else {
    const firstVideo = tracks.findIndex((item) => trackGroup(item.kind) === 'video')
    const firstAudio = tracks.findIndex((item) => item.kind === 'audio')
    const at = firstVideo >= 0 ? firstVideo : firstAudio >= 0 ? firstAudio : tracks.length
    next = [...tracks]
    next.splice(at, 0, track)
  }
  const tracksOut = normalizeTrackLayout(next)
  const created = tracksOut.find((item) => item.id === track.id) ?? track
  return { tracks: tracksOut, track: created }
}

export function ensureTrackLayout(timeline: Timeline): Timeline {
  let tracks = [...timeline.tracks]
  if (!tracks.some((track) => track.kind === 'subtitle')) {
    // 时间线里凭空多出一条 S1，就是这里补的（旧工程或被删空的字幕组）
    schemaLog('info', CAT, '时间线缺字幕轨，自动补一条 S1', {
      时间线: timeline.name,
      timelineId: timeline.id,
      原有轨道: timeline.tracks.map((track) => `${track.kind}/${track.name}`)
    })
    tracks = [createTrack('subtitle', 'S1'), ...tracks]
  }
  tracks = normalizeTrackLayout(tracks)
  const same =
    tracks.length === timeline.tracks.length &&
    tracks.every((track, index) => {
      const prev = timeline.tracks[index]
      return prev && prev.id === track.id && prev.name === track.name && prev.kind === track.kind
    })
  return same ? timeline : { ...timeline, tracks }
}

export function syncTimelineTracks(timeline: Timeline): Timeline {
  let changed = false
  const flips: string[] = []
  const audioTracks = new Set(timeline.clips.filter(clip => clip.hasAudio).map(clip => clip.trackId))
  const tracks = timeline.tracks.map((track) => {
    const kind = visualTrackKind(track, audioTracks)
    if (kind === track.kind) return track
    changed = true
    // 「轨道高度突然变了 / 多出一层音频波形」= 轨道在 video 和 mixed 之间切换
    flips.push(`${track.name}: ${track.kind} → ${kind}`)
    return { ...track, kind, audioFolded: kind === 'mixed' ? true : track.audioFolded }
  })
  if (changed) {
    schemaLog('debug', CAT, '轨道类型随内容切换', {
      时间线: timeline.name,
      timelineId: timeline.id,
      变化: flips,
      片段数: timeline.clips.length
    })
  }
  return ensureTrackLayout(changed ? { ...timeline, tracks } : timeline)
}

/**
 * 展开某条混合轨的音频层。
 *
 * 混合轨默认是折叠的：`syncTimelineTracks` 在 video→mixed 翻转时强制 `audioFolded: true`，
 * `createTrack` 也是 `audioFolded: kind === 'mixed'`。而折叠状态下时间线**不渲染纯音频片段**
 * （Timeline 里 `folded && !clip.hasVideo && clip.hasAudio` 会被过滤掉，
 * CSS 还有一道 `.tl-lane--folded .clip--on-mixed-audio { display: none }`，
 * 而且 `.clip--on-mixed-audio` 定位在 top: 62px，折叠后的 56px 轨道压根放不下它）。
 *
 * 于是往视频轨/混合轨上放一段纯音频的结果是：数据进去了、状态栏说「已放入」、
 * 导出也会有声音，但界面上什么都没多出来 —— 用户只能理解成「放不进去」。
 * 放入纯音频之后调一次这个，让它当场可见。
 */
export function unfoldMixedTrack(timeline: Timeline, trackId: string): Timeline {
  let changed = false
  const tracks = timeline.tracks.map((track) => {
    if (track.id !== trackId || track.kind !== 'mixed' || !track.audioFolded) return track
    changed = true
    return { ...track, audioFolded: false }
  })
  if (!changed) return timeline
  schemaLog('info', CAT, '放入了纯音频片段，自动展开混合轨的音频层', {
    时间线: timeline.name,
    timelineId: timeline.id,
    trackId
  })
  return { ...timeline, tracks }
}

export type ProjectView = Project & {
  tracks: Track[]
  clips: Clip[]
}

export function createTrack(kind: TrackKind, name: string, role?: TrackRole): Track {
  return {
    id: createId('track'),
    kind,
    name,
    muted: false,
    solo: false,
    locked: false,
    audioFolded: kind === 'mixed',
    fxHidden: false,
    ...(role ? { role } : {})
  }
}

/**
 * 还是不是程序起的默认名（「时间线 1」「时间线 12」，或者清洗后退回的「时间线」）。
 *
 * 导出文件名 = 时间线名。AI 剪完不改名，成片就叫「时间线 1.mp4」：导出前要先按内容起个名字。
 */
export function isDefaultTimelineName(name: string | undefined | null): boolean {
  return /^时间线\s*\d*$/.test(String(name ?? '').trim())
}

export function createEmptyTimeline(name = '时间线 1'): Timeline {
  return {
    id: createId('tl'),
    name,
    tracks: normalizeTrackLayout([
      createTrack('subtitle', 'S1'),
      createTrack('video', 'V1'),
      createTrack('audio', 'A1')
    ]),
    clips: []
  }
}

/**
 * 画幅取值收敛：正整数、偶数、在合理范围内。
 *
 * 偶数是硬要求 —— 导出用 yuv420p，色度平面按 2×2 取样，奇数宽高 ffmpeg 直接报错。
 * 不在入口挡住就要等到导出最后一步才炸。
 */
export function normalizeFrameSize(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback
  const clamped = Math.min(7680, Math.max(128, Math.round(value)))
  return clamped % 2 === 0 ? clamped : clamped + 1
}

export function createEmptyProject(
  name = '未命名工程',
  fps = 30,
  width = 1920,
  height = 1080
): Project {
  const timeline = createEmptyTimeline('时间线 1')
  return {
    version: PROJECT_VERSION,
    name,
    // 空工程的帧率随便设都没有代价（没有任何帧号要重算），所以新建时直接采纳设置里的默认值
    fps: Number.isFinite(fps) && fps >= 1 && fps <= 240 ? fps : 30,
    // 画幅同理：空工程改画幅没有代价，新建时直接用设置里的默认画幅
    width: normalizeFrameSize(width, 1920),
    height: normalizeFrameSize(height, 1080),
    assets: [],
    timelines: [timeline],
    activeTimelineId: timeline.id
  }
}

export function getTimeline(project: Project, timelineId?: string): Timeline {
  const id = timelineId ?? project.activeTimelineId
  const found = project.timelines.find((item) => item.id === id)
  if (found) return found
  // 这个函数在渲染路径上被反复调用，同一个失效 id 只记一次，
  // 否则一次误操作就能把日志冲掉。症状：操作莫名落到了第一条时间线上。
  schemaWarnOnce(`timeline-miss:${id}`, CAT, '时间线 id 不存在，退回第一条时间线', {
    请求的: id,
    来源: timelineId ? '调用方指定' : 'activeTimelineId',
    退回到: project.timelines[0]?.id,
    现有时间线: project.timelines.map((item) => `${item.id}/${item.name}${item.isCompound ? '(子)' : ''}`)
  })
  return project.timelines[0]
}

export function projectView(project: Project, timelineId?: string): ProjectView {
  const timeline = getTimeline(project, timelineId)
  return {
    ...project,
    tracks: timeline.tracks,
    clips: timeline.clips
  }
}

// Only active, explicitly grouped tags participate. Splitting a clip copies its
// source interval, so two halves with the same index must still count as one.
export function syncSpecIndices(timeline: Timeline): Timeline {
  const groups = new Map<string, Clip[]>()
  for (const clip of timeline.clips) {
    const m = clip.motion
    if (m?.id !== 'eb2-spec-tag' || !m.params?.indexSeries) continue
    const key = String(m.params.indexSeries)
    const list = groups.get(key) ?? []
    list.push(clip)
    groups.set(key, list)
  }
  if (!groups.size) return timeline
  const locked = new Set(timeline.tracks.filter(track => track.locked).map(track => track.id))
  const changes = new Map<Clip, string>()
  for (const clips of groups.values()) {
    if (clips.some(c => locked.has(c.trackId))) continue
    // A tag can occupy several tracks. Renumber the logical tag once and
    // propagate that number to its children, including trimmed or split nodes.
    const tags = new Map<string, Clip[]>()
    clips.sort((a,b) => a.startFrame - b.startFrame)
    for (const clip of clips) {
      const group = clip.element?.node?.group
      const key = group ? 'node/' + group : 'clip/' + clip.id
      const tag = tags.get(key)
      if (tag) tag.push(clip)
      else tags.set(key, [clip])
    }
    let number = 0
    let previous: Clip | undefined
    for (const tag of tags.values()) {
      const clip = tag[0]
      const continuous = previous && !previous.element?.node && !clip.element?.node &&
        previous.trackId === clip.trackId && clipEndFrame(previous) === clip.startFrame &&
        previous.outFrame === clip.inFrame && clip.inFrame > 0 &&
        (previous.splitOrigin || clip.splitOrigin
          ? previous.splitOrigin === clip.splitOrigin
          : previous.motion!.params?.index === clip.motion!.params?.index)
      if (!continuous) number++
      const next = String(number).padStart(2, '0')
      for (const child of tag) {
        if (child.motion!.params?.index !== next) changes.set(child, next)
      }
      previous = clip
    }
  }
  if (!changes.size) return timeline
  return { ...timeline, clips: timeline.clips.map(clip => {
    const index = changes.get(clip)
    return index ? { ...clip, motion: { ...clip.motion!, params: { ...clip.motion!.params, index } } } : clip
  }) }
}

export function mapTimeline(
  project: Project,
  timelineId: string,
  mapper: (timeline: Timeline) => Timeline
): Project {
  let hit = false
  const timelines = project.timelines.map((timeline) => {
    if (timeline.id !== timelineId) return timeline
    hit = true
    const next = mapper(timeline)
    return next.clips !== timeline.clips || next.tracks !== timeline.tracks
      ? syncSpecIndices(next) : next
  })
  if (!hit) {
    // mapper 根本没跑：这条编辑操作彻底丢了，界面上表现为「点了没反应」
    schemaWarnOnce(`map-miss:${timelineId}`, CAT, '要修改的时间线不存在，本次编辑被丢弃', {
      timelineId,
      现有时间线: project.timelines.map((item) => item.id)
    })
  }
  return { ...project, timelines }
}

export function elementSourceFrame(clip: Clip, local: number): number {
  const source = local + clip.inFrame
  const range = clip.element?.sampleRange
  return range ? Math.max(range[0], Math.min(range[1] - 1, source)) : source
}

export function elementPlaybackFrame(clip: Clip, local: number): number {
  return clip.element ? elementSourceFrame(clip, local) : local
}

export function clipDurationFrames(clip: Clip): number {
  return Math.max(0, clip.outFrame - clip.inFrame)
}

export function clipMediaLimit(clip: Clip, asset: Asset): number {
  return asset.kind === 'video'
    ? Math.max(asset.durationFrames, clip.outFrame, clip.extendedOutFrame ?? 0)
    : asset.durationFrames
}

export function clipEndFrame(clip: Clip): number {
  return clip.startFrame + clipDurationFrames(clip)
}

export type VolumeKeyframe = { frame: number; value: number }
export type ClipMarker = { frame: number; color: string }

/** 标记相对片段的帧位置（已排序去重） */
export function clipMarkerFrames(clip: Clip): number[] {
  const frames = (clip.markers ?? []).map((marker) => Math.max(0, Math.round(marker.frame)))
  return [...new Set(frames)].sort((a, b) => a - b)
}

/** 落在 [startFrame, endFrame) 时间线区间内的标记（相对片段起点） */
export function clipMarkersInRange(clip: Clip, startFrame: number, endFrame: number): number[] {
  return clipMarkerFrames(clip).filter((relative) => {
    const absolute = clip.startFrame + relative
    return absolute >= startFrame && absolute < endFrame
  })
}

function clampVolume(value: number): number {
  return Math.min(2, Math.max(0, value))
}

/** 片段在时间线 frame 处的音量（含关键帧包络；无关键帧时用固定 volume）。 */
/** Keep the original linear gain on both sides of any cut. An endpoint
 * outside the kept range still affects the gain at the boundary. */
export function sliceVolumeKeyframes(clip:Clip, offset:number, duration:number):NonNullable<Clip['volumeKeyframes']> {
  if(!clip.volumeKeyframes?.length)return []
  const end=offset+duration
  const keys=[...new Map(clip.volumeKeyframes.map(k=>[k.frame,k])).values()].sort((a,b)=>a.frame-b.frame)
  const result=keys.filter(k=>k.frame>=offset&&k.frame<=end).map(k=>({...k,frame:k.frame-offset}))
  const at=(frame:number)=>clipVolumeAt({...clip,volumeKeyframes:keys},clip.startFrame+frame)
  if(keys[0].frame<offset&&result[0]?.frame!==0)result.unshift({frame:0,value:at(offset)})
  if(keys[keys.length-1].frame>end&&result.at(-1)?.frame!==duration)result.push({frame:duration,value:at(end)})
  return result
}

/** Keep the fade clock continuous when splitting. An interior clip must
 * not start its own second fade-in or prematurely fade out at the cut. */
export function sliceAudioFades(clip:Clip, offset:number, duration:number):Clip['audio'] {
  const audio=clip.audio
  if(!audio||(!audio.fadeInFrames&&!audio.fadeOutFrames))return audio
  const begin=Math.max(0,(audio.fadeInOffsetFrames??0)+offset)
  const end=Math.max(0,(audio.fadeOutOffsetFrames??0)+clipDurationFrames(clip)-offset-duration)
  const fadeInFrames=begin<audio.fadeInFrames?audio.fadeInFrames:0
  const fadeOutFrames=end<audio.fadeOutFrames?audio.fadeOutFrames:0
  return {...audio,fadeInFrames,fadeOutFrames,
    fadeInOffsetFrames:fadeInFrames&&begin||undefined,
    fadeOutOffsetFrames:fadeOutFrames&&end||undefined}
}

export function clipVolumeAt(clip: Clip, frame: number): number {
  const keys = clip.volumeKeyframes
  if (!keys || keys.length === 0) return clampVolume(clip.volume)
  const local = frame - clip.startFrame
  const sorted = [...keys].sort((a, b) => a.frame - b.frame)
  // Keep the most recent write for duplicate points in older projects.
  for(let i=sorted.length-1;i>0;i--)if(sorted[i].frame===sorted[i-1].frame)sorted.splice(i-1,1)
  if (local <= sorted[0].frame) return clampVolume(sorted[0].value)
  const last = sorted[sorted.length - 1]
  if (local >= last.frame) return clampVolume(last.value)
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i]
    const b = sorted[i + 1]
    if (local >= a.frame && local <= b.frame) {
      const span = Math.max(1, b.frame - a.frame)
      const t = (local - a.frame) / span
      return clampVolume(a.value + (b.value - a.value) * t)
    }
  }
  return clampVolume(clip.volume)
}

function clipSpansOverlap(startA: number, endA: number, startB: number, endB: number): boolean {
  return startA < endB && startB < endA
}

/**
 * 找一条现有音频轨，能在 [startFrame, endFrame) 放下（不与轨上任何片段重叠）。
 * 找不到返回 null（调用方再新建音频轨）。
 */
export function findAudioTrackWithRoom(
  timeline: Timeline,
  startFrame: number,
  endFrame: number,
  excludeClipId?: string
): Track | null {
  const end = Math.max(startFrame + 1, endFrame)
  const audioTracks = timeline.tracks.filter((track) => track.kind === 'audio')
  for (const track of audioTracks) {
    const busy = timeline.clips.some(
      (clip) =>
        clip.trackId === track.id &&
        clip.id !== excludeClipId &&
        clipSpansOverlap(startFrame, end, clip.startFrame, clipEndFrame(clip))
    )
    if (!busy) return track
  }
  // 分离音频 / 插入配音时找不到空位，调用方会新建一条音频轨（界面上音频轨越来越多就是这个原因）
  schemaLog('info', CAT, '现有音频轨都放不下，调用方需要新建音频轨', {
    时间线: timeline.name,
    区间: `${startFrame}~${end}`,
    音频轨数: audioTracks.length,
    音频轨: audioTracks.map((track) => track.name),
    ...(excludeClipId ? { 忽略片段: excludeClipId } : {})
  })
  return null
}

function migrateV1(data: Record<string, unknown>): Record<string, unknown> {
  const timeline = {
    id: createId('tl'),
    name: '时间线 1',
    tracks: (data.tracks as Track[] | undefined) ?? createEmptyTimeline().tracks,
    clips: (data.clips as Clip[] | undefined) ?? []
  }
  // 老工程（单时间线）升级成多时间线结构。工程打开后「时间线名字变了」就是这里
  schemaLog('info', CAT, '旧版工程升级：单时间线 → 多时间线', {
    原版本: data.version ?? '(缺失，按 v1 处理)',
    目标版本: PROJECT_VERSION,
    工程名: data.name,
    轨道数: timeline.tracks.length,
    片段数: timeline.clips.length,
    素材数: Array.isArray(data.assets) ? data.assets.length : 0,
    新时间线id: timeline.id,
    补齐的字段: [
      data.tracks === undefined ? 'tracks(用默认轨道)' : null,
      data.clips === undefined ? 'clips(空)' : null,
      data.fps === undefined ? 'fps=30' : null,
      data.width === undefined ? 'width=1920' : null,
      data.height === undefined ? 'height=1080' : null,
      data.assets === undefined ? 'assets(空)' : null
    ].filter(Boolean)
  })
  return {
    version: PROJECT_VERSION,
    name: data.name ?? '未命名工程',
    fps: data.fps ?? 30,
    width: data.width ?? 1920,
    height: data.height ?? 1080,
    assets: data.assets ?? [],
    timelines: [timeline],
    activeTimelineId: timeline.id
  }
}

function inferClipStreams(
  clip: { hasVideo?: boolean; hasAudio?: boolean; assetId: string; trackId: string },
  track: Track | undefined,
  asset: Asset | undefined
): { hasVideo: boolean; hasAudio: boolean } {
  if (clip.hasVideo !== undefined && clip.hasAudio !== undefined) {
    return { hasVideo: clip.hasVideo, hasAudio: clip.hasAudio }
  }
  if (track?.kind === 'audio' || asset?.kind === 'audio') {
    return { hasVideo: false, hasAudio: true }
  }
  if (
    asset?.kind === 'image' ||
    asset?.kind === 'subtitle' ||
    asset?.kind === 'motion' ||
    asset?.kind === 'effect' ||
    asset?.kind === 'sticker' ||
    asset?.kind === 'transition'
  ) {
    return { hasVideo: true, hasAudio: false }
  }
  return { hasVideo: true, hasAudio: Boolean(asset?.hasAudio) }
}

/**
 * 复合片段的元数据修复：
 * - 被复合素材指向的时间线一定是子时间线（不出现在时间线列表里）
 * - parentClipId 指向仍然存在的宿主片段，否则改指任意一个引用它的片段
 * - 复合素材没了（或宿主片段都被删了）的孤儿子时间线降级成普通时间线，避免变成看不见的死数据
 */
function repairCompoundTimelines(assets: Asset[], timelines: Timeline[]): Timeline[] {
  const assetOfChild = new Map<string, string>()
  for (const asset of assets) {
    if (asset.kind !== 'compound') continue
    const childId = compoundTimelineIdFromPath(asset.path)
    if (childId) assetOfChild.set(childId, asset.id)
  }
  const hostsOfAsset = new Map<string, string[]>()
  for (const timeline of timelines) {
    for (const clip of timeline.clips) {
      const list = hostsOfAsset.get(clip.assetId)
      if (list) list.push(clip.id)
      else hostsOfAsset.set(clip.assetId, [clip.id])
    }
  }
  return timelines.map((timeline) => {
    const assetId = assetOfChild.get(timeline.id)
    const hosts = assetId ? hostsOfAsset.get(assetId) ?? [] : []
    if (!assetId || hosts.length === 0) {
      if (!timeline.isCompound && timeline.parentClipId === undefined) return timeline
      // 孤儿子时间线降级：原本进不去也删不掉的死数据，现在会出现在顶部标签里
      schemaLog('warn', CAT, '孤儿子时间线降级为普通时间线', {
        时间线: timeline.name,
        timelineId: timeline.id,
        原因: assetId ? '复合素材还在但没有任何宿主片段引用它' : '对应的复合素材已不存在',
        原parentClipId: timeline.parentClipId,
        片段数: timeline.clips.length,
        后果: '这条时间线会以普通时间线的身份出现在顶部标签里'
      })
      const { isCompound: _drop, parentClipId: _dropParent, ...rest } = timeline
      return rest as Timeline
    }
    const parentClipId =
      timeline.parentClipId && hosts.includes(timeline.parentClipId) ? timeline.parentClipId : hosts[0]
    if (timeline.isCompound === true && timeline.parentClipId === parentClipId) return timeline
    schemaLog('info', CAT, '修复子时间线的归属', {
      时间线: timeline.name,
      timelineId: timeline.id,
      复合素材: assetId,
      宿主片段数: hosts.length,
      parentClipId: `${timeline.parentClipId ?? '(缺失)'} → ${parentClipId}`,
      标记为子时间线: timeline.isCompound !== true ? '是（原先不是）' : '维持'
    })
    return { ...timeline, isCompound: true, parentClipId }
  })
}

/** 真正能当转场一侧的「画面」片段（音频 / 效果 / 贴纸 / 老转场条 / 效果链都不算）。 */
function isPictureClipForTransition(clip: Clip, asset: Asset | undefined): boolean {
  if (!asset || !clip.hasVideo) return false
  if (
    asset.kind === 'audio' ||
    asset.kind === 'effect' ||
    asset.kind === 'sticker' ||
    asset.kind === 'transition'
  ) {
    return false
  }
  return !isEffectChainAsset(asset)
}

/**
 * 老工程迁移：把「盖住剪切点的转场片段」转成挂在交接点上的 transitionOut / transitionIn。
 *
 * 老结构里转场是轨道上一条独立片段，靠位置去「压住」两段画面的交接，交接点这个概念
 * 只在渲染时被猜出来。这里按它当时压住的位置把交接点认定下来、写进载体片段，
 * 然后把转场片段和 kb-transition: 素材一起删掉 —— 存档从此只有一种转场表示法。
 */
function migrateTransitionClips(
  assets: Asset[],
  timelines: Timeline[]
): { assets: Asset[]; timelines: Timeline[] } {
  const legacyAssetIds = new Set(
    assets.filter((asset) => asset.kind === 'transition').map((asset) => asset.id)
  )
  // 也要覆盖「转场素材已经没了、片段上只剩废弃的 transition 载荷」这种半迁移状态
  const hasLegacyField = timelines.some((timeline) => timeline.clips.some((clip) => clip.transition))
  if (!legacyAssetIds.size && !hasLegacyField) return { assets, timelines }
  const moved: string[] = []
  const dropped: string[] = []

  /** 在候选画面里找离 mid 最近的交接点（trackId 为空表示不限轨道）。 */
  const pickJunction = (
    pictures: Clip[],
    trackId: string | null,
    mid: number,
    tolerance: number
  ): { carrierId: string; edge: 'in' | 'out'; cut: number } | null => {
    const pool = trackId ? pictures.filter((clip) => clip.trackId === trackId) : pictures
    let best: { carrierId: string; edge: 'in' | 'out'; cut: number } | null = null
    let bestDist = Number.POSITIVE_INFINITY
    const consider = (carrierId: string, edge: 'in' | 'out', cut: number): void => {
      const dist = Math.abs(cut - mid)
      if (dist > tolerance || dist >= bestDist) return
      bestDist = dist
      best = { carrierId, edge, cut }
    }
    for (const clip of pool) {
      const end = clipEndFrame(clip)
      const sameTrack = pool.filter((item) => item.trackId === clip.trackId && item.id !== clip.id)
      const next = sameTrack
        .filter((item) => item.startFrame >= end)
        .sort((a, b) => a.startFrame - b.startFrame)[0]
      const prev = sameTrack
        .filter((item) => clipEndFrame(item) <= clip.startFrame)
        .sort((a, b) => clipEndFrame(b) - clipEndFrame(a))[0]
      // 出点：后面有画面 → 两段交接；没有 → 淡出
      consider(clip.id, 'out', next ? Math.min(end, next.startFrame) : end)
      // 入点只在前面没有紧邻画面时成立（有的话那个交接点归前一段的出点）
      if (!prev || clipEndFrame(prev) !== clip.startFrame) consider(clip.id, 'in', clip.startFrame)
    }
    return best
  }

  const nextTimelines = timelines.map((timeline) => {
    const legacy = timeline.clips.filter((clip) => legacyAssetIds.has(clip.assetId))
    const carriesLegacyField = timeline.clips.some(
      (clip) => clip.transition && !legacyAssetIds.has(clip.assetId)
    )
    if (!legacy.length && !carriesLegacyField) return timeline
    const pictures = timeline.clips
      .filter((clip) =>
        isPictureClipForTransition(
          clip,
          assets.find((item) => item.id === clip.assetId)
        )
      )
      .sort((a, b) => a.startFrame - b.startFrame || a.id.localeCompare(b.id))
    const picks = new Map<string, { in?: ClipTransitionEdge; out?: ClipTransitionEdge }>()
    for (const clip of [...legacy].sort((a, b) => a.startFrame - b.startFrame)) {
      const asset = assets.find((item) => item.id === clip.assetId)
      const fromPath =
        asset && asset.path.startsWith(TRANSITION_PATH_PREFIX)
          ? asset.path.slice(TRANSITION_PATH_PREFIX.length)
          : ''
      const id = clip.transition?.id ?? fromPath
      const span = Math.max(1, clipEndFrame(clip) - clip.startFrame)
      if (!id) {
        dropped.push(`${clip.id}（取不到转场预设 id）`)
        continue
      }
      const mid = (clip.startFrame + clipEndFrame(clip)) / 2
      /**
       * 容差 = 半个条身 + 4 帧。
       *
       * 老引擎的判据是「条要盖住剪切点」，也就是 |cut - mid| 最多半个条身；
       * 4 帧是它当年的额外容差。给得比这更宽会让**当时根本没生效**的转场
       * 升级之后突然生效，还开始吃两侧片段的帧 —— 那是改变成品，不是迁移。
       */
      const tolerance = Math.ceil(span / 2) + 4
      const hit =
        pickJunction(pictures, clip.trackId, mid, tolerance) ??
        pickJunction(pictures, null, mid, tolerance)
      if (!hit) {
        dropped.push(`${id}（${clip.startFrame} 帧附近找不到画面交接）`)
        continue
      }
      const slot = picks.get(hit.carrierId) ?? {}
      if (slot[hit.edge]) {
        dropped.push(`${id}（${hit.cut} 帧的交接点上已经有一条转场了）`)
        continue
      }
      const params = clip.transition?.params
      // 出点交接、且同轨后面紧邻着另一段画面 → 当时就是两段之间的交叉过渡
      const carrier = pictures.find((item) => item.id === hit.carrierId)
      const paired =
        hit.edge === 'out' &&
        Boolean(carrier) &&
        pictures.some(
          (item) =>
            item.id !== hit.carrierId &&
            item.trackId === carrier?.trackId &&
            item.startFrame === hit.cut
        )
      slot[hit.edge] = {
        id,
        durationFrames: span,
        align: 'center',
        ...(paired ? { paired: true } : {}),
        ...(params && Object.keys(params).length ? { params } : {})
      }
      picks.set(hit.carrierId, slot)
      moved.push(`${id} → 片段 ${hit.carrierId} 的${hit.edge === 'out' ? '出' : '入'}点（${hit.cut} 帧）`)
    }
    const clips = timeline.clips
      .filter((clip) => !legacyAssetIds.has(clip.assetId))
      .map((clip) => {
        const slot = picks.get(clip.id)
        // 老的 transition 载荷一律清掉：新结构只认 transitionIn / transitionOut
        const { transition: _legacy, ...rest } = clip
        const next: Clip = rest as Clip
        if (!slot) return next
        return {
          ...next,
          ...(slot.out ? { transitionOut: slot.out } : {}),
          ...(slot.in ? { transitionIn: slot.in } : {})
        }
      })
    return syncTimelineTracks({ ...timeline, clips })
  })

  // 没有片段再引用的转场素材要一起清掉，否则素材库里留一堆死条目
  const stillUsed = new Set(
    nextTimelines.flatMap((timeline) => timeline.clips.map((clip) => clip.assetId))
  )
  const nextAssets = assets.filter((asset) => asset.kind !== 'transition' || stillUsed.has(asset.id))

  if (moved.length || dropped.length) {
    schemaLog(dropped.length ? 'warn' : 'info', CAT, '老工程升级：转场片段 → 片段之间的转场', {
      迁移: moved.length,
      明细: moved.slice(0, 12),
      ...(dropped.length
        ? { 丢弃: dropped.length, 丢弃明细: dropped.slice(0, 12), 说明: '这些转场当时就没压住任何画面交接，本来也不生效' }
        : {}),
      清理转场素材: assets.length - nextAssets.length
    })
  }
  return { assets: nextAssets, timelines: nextTimelines }
}

/** 片段上形状是 ClipMotionSchema 的几种载荷：durationFrames 是「可选的正整数」 */
const CLIP_PAYLOAD_KEYS = ['motion', 'effect', 'sticker', 'transition', 'subtitle'] as const

/**
 * 载荷里不合法的 durationFrames（0、负数、小数、非数字）：≥ 1 的小数取整，其余直接去掉（它是可选的，去掉 = 按片段长度）。
 *
 * 编辑器改字幕样式时一直往 `subtitle.durationFrames` 里写 0（字幕的时长就是片段本身，这个值没人读），
 * schema 却要求它是正整数 —— 改过字幕样式、或者 AI 调过 style_subtitles / emphasize_keywords 的工程，
 * 保存下来就再也打不开。2026-10-13 罗斯福那份：129 条字幕全是 0，正式存档和三份自动保存草稿一起打不开。
 * 写入那一侧已经不写了（store.ts），这里负责让已经存下来的老文件能打开、以后保存的文件不再带它。
 */
function normalizeClipPayloads<T>(clip: T, fixes?: string[]): T {
  if (!clip || typeof clip !== 'object') return clip
  const record = clip as Record<string, unknown>
  let next: Record<string, unknown> | null = null
  for (const key of CLIP_PAYLOAD_KEYS) {
    const payload = record[key]
    if (!payload || typeof payload !== 'object' || !('durationFrames' in payload)) continue
    const value = (payload as Record<string, unknown>).durationFrames
    if (value === undefined || (typeof value === 'number' && Number.isInteger(value) && value > 0)) continue
    const { durationFrames: _invalid, ...rest } = payload as Record<string, unknown>
    const fixed = typeof value === 'number' && Number.isFinite(value) && value >= 1 ? { ...rest, durationFrames: Math.round(value) } : rest
    next = { ...(next ?? record), [key]: fixed }
    fixes?.push(`${String(record.id)}.${key}.durationFrames=${JSON.stringify(value)}`)
  }
  return (next ?? clip) as T
}

/**
 * 整份工程的载荷时长都过一遍 normalizeClipPayloads（保存前用：存下来的文件一定不带这类非法值）。
 * 没有要改的返回原对象（不复制）；只换掉改过的片段 / 时间线，别的键（封面、元数据）原样保留。
 */
export function normalizeProjectPayloads<T>(project: T): { project: T; fixed: number } {
  if (!project || typeof project !== 'object') return { project, fixed: 0 }
  const record = project as Record<string, unknown>
  if (!Array.isArray(record.timelines)) return { project, fixed: 0 }
  const fixes: string[] = []
  let changed = false
  const timelines = record.timelines.map((timeline: unknown) => {
    if (!timeline || typeof timeline !== 'object' || !Array.isArray((timeline as Record<string, unknown>).clips)) return timeline
    const clips = (timeline as Record<string, unknown>).clips as unknown[]
    let touched = false
    const nextClips = clips.map((clip) => {
      const fixed = normalizeClipPayloads(clip, fixes)
      if (fixed !== clip) touched = true
      return fixed
    })
    if (!touched) return timeline
    changed = true
    return { ...(timeline as Record<string, unknown>), clips: nextClips }
  })
  return changed ? { project: { ...record, timelines } as T, fixed: fixes.length } : { project, fixed: 0 }
}

/**
 * zod 校验没过时的兜底：把出问题的**那个字段**去掉再校验一次。
 *
 * 不合法的值多半出在可选的样式 / 参数字段上（编辑器某处写了 schema 不认的值），去掉它就是回到默认值；
 * 为了一个字段让整个工程打不开，代价远大于丢掉这个值。只去「对象上的叶子字段」：
 * 去掉之后还过不了（比如是必填字段、或者整条数据都坏了）就放弃，照旧报原来的错，不会乱删片段 / 素材。
 */
function dropInvalidLeaves(data: unknown, issues: readonly z.ZodIssue[]): { data: unknown; dropped: string[] } {
  const copy = JSON.parse(JSON.stringify(data)) as unknown
  const dropped: string[] = []
  for (const issue of issues) {
    if (!issue.path.length) continue
    const leaf = issue.path[issue.path.length - 1]
    let parent: unknown = copy
    for (const key of issue.path.slice(0, -1)) {
      parent = parent && typeof parent === 'object' ? (parent as Record<string | number, unknown>)[key] : undefined
    }
    if (!parent || typeof parent !== 'object' || Array.isArray(parent) || typeof leaf !== 'string' || !(leaf in parent)) continue
    const before = (parent as Record<string, unknown>)[leaf]
    delete (parent as Record<string, unknown>)[leaf]
    const shown = JSON.stringify(before)
    dropped.push(`${issue.path.join('.')}=${shown && shown.length > 60 ? `${shown.slice(0, 60)}…` : shown}（${issue.message}）`)
  }
  return { data: copy, dropped }
}

function prepareProjectData(data: unknown): unknown {
  if (!data || typeof data !== 'object') {
    schemaLog('error', CAT, '工程数据不是对象，无法预处理', { 类型: typeof data, 值: String(data).slice(0, 120) })
    return data
  }
  const record = data as Record<string, unknown>
  if (!Array.isArray(record.timelines) || !Array.isArray(record.assets)) {
    // 直接交给 zod 报错，但先把「缺哪个数组」写清楚，否则 zod 的报错很难读
    schemaLog('error', CAT, '工程数据缺少 timelines / assets 数组，跳过预处理', {
      timelines: Array.isArray(record.timelines) ? `${record.timelines.length} 条` : typeof record.timelines,
      assets: Array.isArray(record.assets) ? `${record.assets.length} 个` : typeof record.assets,
      顶层字段: Object.keys(record)
    })
    return data
  }
  const fps = typeof record.fps === 'number' && record.fps > 0 ? record.fps : 30
  if (fps !== record.fps) {
    schemaLog('warn', CAT, '工程 fps 非法，预处理按 30 计算图片时长', { 存档里的fps: record.fps })
  }
  // 历史工程里的图片可能被 ffprobe 记成 1 帧，加载时统一恢复为静帧时长
  const imageFixes: string[] = []
  const assets = (record.assets as Asset[]).map((asset) => {
    if (!(asset.kind === 'image' && (asset.durationFrames ?? 0) <= 1)) return asset
    const durationFrames = Math.max(1, Math.round(fps * 5))
    imageFixes.push(`${asset.name}: ${asset.durationFrames ?? 0}帧 → ${durationFrames}帧`)
    return { ...asset, durationSec: Math.max(asset.durationSec ?? 0, 5), durationFrames }
  })
  if (imageFixes.length) {
    schemaLog('info', CAT, `修正 ${imageFixes.length} 张图片素材的时长（原先被记成 1 帧）`, {
      明细: imageFixes.slice(0, 12)
    })
  }
  // 片段的音视频流标记缺失时要推断出来，推断错了会导致片段放错轨道 / 没声音
  let inferred = 0
  const orphanClips: string[] = []
  const orphanTracks: string[] = []
  const payloadFixes: string[] = []
  const timelines = (record.timelines as Timeline[]).map((timeline) => {
    const clips = timeline.clips.map((clip) => {
      const track = timeline.tracks.find((item) => item.id === clip.trackId)
      const asset = assets.find((item) => item.id === clip.assetId)
      if (!asset) orphanClips.push(`${clip.id}→assetId ${clip.assetId}`)
      if (!track) orphanTracks.push(`${clip.id}→trackId ${clip.trackId}`)
      if (clip.hasVideo === undefined || clip.hasAudio === undefined) inferred += 1
      return { ...normalizeClipPayloads(clip, payloadFixes), ...inferClipStreams(clip, track, asset) }
    })
    return syncTimelineTracks({ ...timeline, clips })
  })
  if (inferred) {
    schemaLog('info', CAT, `${inferred} 个片段缺少 hasVideo/hasAudio 标记，已按素材类型推断`, {})
  }
  if (payloadFixes.length) {
    // 老版本改字幕样式时写的 subtitle.durationFrames=0（见 normalizeClipPayloads）：去掉不影响画面
    schemaLog('info', CAT, `${payloadFixes.length} 个片段载荷的时长不合法（多为字幕样式写的 0），已去掉`, {
      明细: payloadFixes.slice(0, 8)
    })
  }
  if (orphanClips.length) {
    // 素材没了片段还在：时间线上会出现放不出画面的空片段，导出时会直接报错
    schemaLog('error', CAT, `${orphanClips.length} 个片段引用了不存在的素材`, {
      明细: orphanClips.slice(0, 12),
      后果: '预览里是黑的，导出会中断'
    })
  }
  if (orphanTracks.length) {
    schemaLog('error', CAT, `${orphanTracks.length} 个片段挂在不存在的轨道上`, {
      明细: orphanTracks.slice(0, 12),
      后果: '这些片段在时间线上根本画不出来'
    })
  }
  // 转场先迁移：它会删片段、删素材，后面的复合片段修复要看的是迁移之后的结果
  const migratedTransitions = migrateTransitionClips(assets, timelines)
  const repaired = repairCompoundTimelines(migratedTransitions.assets, migratedTransitions.timelines)
  // 复合片段是「画面」还是「效果链」由内容决定，每次加载都重算一遍，避免存档里的旧标记骗人
  const roleFlips: string[] = []
  const rolled = migratedTransitions.assets.map((asset) => {
    if (asset.kind !== 'compound') return asset
    const childId = compoundTimelineIdFromPath(asset.path)
    if (!childId) {
      schemaLog('error', CAT, '复合素材的 path 不是 kb-compound: 形式，找不到子时间线', {
        asset: asset.name,
        assetId: asset.id,
        path: asset.path
      })
      return asset
    }
    const role = compoundRoleFor(migratedTransitions.assets, repaired, childId)
    if (asset.compoundRole === role) return asset
    roleFlips.push(`${asset.name}: ${asset.compoundRole ?? '(未标记)'} → ${role}`)
    return { ...asset, compoundRole: role }
  })
  if (roleFlips.length) {
    // 角色决定复合片段是独立画面层还是效果链，变了会直接改变画面叠加顺序
    schemaLog('info', CAT, `${roleFlips.length} 个复合素材的角色按内容重算后发生变化`, {
      明细: roleFlips.slice(0, 12)
    })
  }
  // 打开工程时始终落在顶层时间线上：子时间线只能从复合片段进入
  const active =
    repaired.find((timeline) => timeline.id === record.activeTimelineId && !timeline.isCompound) ??
    repaired.find((timeline) => !timeline.isCompound) ??
    repaired[0]
  if (active && active.id !== record.activeTimelineId) {
    schemaLog('info', CAT, '存档里的当前时间线不可用，改落在顶层时间线上', {
      存档里的: record.activeTimelineId,
      改为: `${active.id}/${active.name}`,
      原因: repaired.some((timeline) => timeline.id === record.activeTimelineId)
        ? '存档里记的是子时间线，子时间线只能从复合片段进入'
        : '存档里记的时间线已不存在'
    })
  }
  if (!active) {
    schemaLog('error', CAT, '工程里没有任何时间线', { activeTimelineId: record.activeTimelineId })
  }
  // 素材文件夹（可嵌套）：上级断链 / 成环、素材指向不存在的文件夹，都放回根目录
  const rawFolders = Array.isArray(record.folders) ? (record.folders as AssetFolder[]) : undefined
  const folderFix = normalizeFolders(rawFolders, rolled)
  if (folderFix.fixes.length) {
    schemaLog('info', CAT, `素材文件夹有 ${folderFix.fixes.length} 处不一致，已修正`, { 明细: folderFix.fixes.slice(0, 12) })
  }
  return {
    ...record,
    assets: folderFix.assets,
    ...(rawFolders ? { folders: folderFix.folders } : {}),
    timelines: repaired,
    activeTimelineId: active ? active.id : record.activeTimelineId
  }
}

export function parseProject(data: unknown): Project {
  return parseProjectWithReport(data).project
}

/** 打开工程的结果 + 为了能打开而去掉的字段（见 dropInvalidLeaves；没去掉任何东西就是空数组） */
export type ProjectParseReport = { project: Project; repairs: string[] }

/**
 * 保存前自检：这份数据按「打开工程」那条路走一遍能不能打开（不写日志、不改传进来的数据）。
 * `repairs` = 下次打开时会被去掉的字段；`issues` = 去掉之后仍然打不开的问题（非空就说明存下来的文件打不开）。
 */
export function checkProjectLoadable(data: unknown): { repairs: string[]; issues: string[] } {
  return withSchemaLogMuted(() => {
    try {
      return { repairs: parseProjectWithReport(JSON.parse(JSON.stringify(data)) as unknown).repairs, issues: [] }
    } catch (error) {
      const issues =
        error instanceof z.ZodError
          ? error.issues.slice(0, 20).map((issue) => `${issue.path.join('.') || '(根)'}：${issue.message}`)
          : [error instanceof Error ? error.message : String(error)]
      return { repairs: [], issues }
    }
  })
}

/**
 * 解析工程。校验没过时先试一次 dropInvalidLeaves（去掉出问题的叶子字段再校验），还不行才抛原来的错；
 * 去掉了哪些字段放在 `repairs` 里交给调用方提示用户。
 */
export function parseProjectWithReport(data: unknown): ProjectParseReport {
  const startedAt = Date.now()
  let raw = data
  let migrated = false
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>
    schemaLog('info', CAT, '开始解析工程', {
      version: record.version,
      工程名: record.name,
      fps: record.fps,
      分辨率: `${record.width}x${record.height}`,
      素材数: Array.isArray(record.assets) ? record.assets.length : '(非数组)',
      时间线数: Array.isArray(record.timelines) ? record.timelines.length : '(非数组)',
      文件夹数: Array.isArray(record.folders) ? record.folders.length : 0
    })
    if (record.version === 1 || (Array.isArray(record.tracks) && !Array.isArray(record.timelines))) {
      raw = migrateV1(record)
      migrated = true
    } else if (record.version !== PROJECT_VERSION) {
      // 比当前版本更新的存档：zod 的 literal 校验会直接失败，先把原因说清楚
      schemaLog('error', CAT, '工程版本号与当前程序不匹配', {
        存档版本: record.version,
        程序支持: PROJECT_VERSION,
        提示: record.version && Number(record.version) > PROJECT_VERSION ? '存档来自更新版本的程序' : '版本号缺失或非法'
      })
    }
  } else {
    schemaLog('error', CAT, '工程数据为空或不是对象', { 类型: typeof data })
  }
  const prepared = prepareProjectData(raw)
  try {
    let repairs: string[] = []
    let parsed = ProjectSchema.safeParse(prepared)
    if (!parsed.success) {
      const { data: trimmed, dropped } = dropInvalidLeaves(prepared, parsed.error.issues)
      const retry = dropped.length ? ProjectSchema.safeParse(trimmed) : null
      // 去掉之后还过不了：照旧抛第一次的错（日志里看到的是原始问题，而不是去掉字段之后的连锁反应）
      if (!retry?.success) throw parsed.error
      repairs = dropped
      schemaLog('warn', CAT, `工程里有 ${dropped.length} 个字段不合规，去掉后打开（这些设置回到默认值）`, {
        明细: dropped.slice(0, 20)
      })
      parsed = retry
    }
    const project = parsed.data
    const clipCount = project.timelines.reduce((sum, timeline) => sum + timeline.clips.length, 0)
    schemaLog('info', CAT, '工程解析完成', {
      工程名: project.name,
      fps: project.fps,
      分辨率: `${project.width}x${project.height}`,
      素材数: project.assets.length,
      时间线数: project.timelines.length,
      子时间线数: project.timelines.filter((timeline) => timeline.isCompound).length,
      片段总数: clipCount,
      当前时间线: project.activeTimelineId,
      已升级: migrated,
      ...(repairs.length ? { 去掉的不合规字段: repairs.length } : {}),
      耗时ms: Date.now() - startedAt
    })
    return { project, repairs }
  } catch (error) {
    // 「打开工程失败」最常见的落点。zod 的 issue 里有精确路径，一定要写进日志，
    // 否则用户只能看到一句无从下手的 Invalid input。
    const issues =
      error instanceof z.ZodError
        ? error.issues.slice(0, 20).map((issue) => ({
          位置: issue.path.length ? issue.path.join('.') : '(根)',
          问题: issue.message,
          类型: issue.code
        }))
        : undefined
    schemaLog('error', CAT, '工程校验失败，无法打开', {
      错误: error instanceof Error ? error.message.slice(0, 400) : String(error),
      问题数: error instanceof z.ZodError ? error.issues.length : undefined,
      明细: issues,
      已升级: migrated,
      耗时ms: Date.now() - startedAt
    })
    throw error
  }
}
