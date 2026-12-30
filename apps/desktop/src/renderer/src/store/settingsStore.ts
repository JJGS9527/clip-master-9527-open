import { create } from 'zustand'
import { AI_SETTINGS_KEY, normalizeAlgorithm, type AlgorithmMatting, normalizeMattingMethod, normalizeMattingQuality, type AiMattingMethod, type CustomMattingQuality } from '../../../shared/matting'
import { normalizeFrameSize } from '@kb/project-schema'
import {
  DEFAULT_PROXY_SETTINGS,
  normalizeProxyHeight,
  type ProxySettings
} from '../../../shared/proxyMedia'
import { CONCURRENCY_MAX, clampConcurrency } from '../../../shared/concurrent'
import {
  MODEL_CAPABILITIES,
  defaultModelPrefs,
  type ModelCapability,
  type ModelChoice,
  type ModelPrefs
} from '../../../shared/capabilities'
import { MG_MUSIC_STYLES } from '../../../shared/mgMusicStyles'
import { isThinkingChoice, type ThinkingChoice } from '../../../shared/thinking'
import { DEFAULT_SFX_CHANNEL, isSfxChannel, type SfxChannel } from '../../../shared/sfxChannel'
import { DEFAULT_MUSIC_CHANNEL, isMusicChannel, type MusicChannel } from '../../../shared/musicChannel'
import { persistRead, persistWrite, storeAction, trackedSet } from '../lib/storeLog'
import type { ExperimentalFeatureId } from '../lib/experimental'
import { readExperimentalFlags } from '../../../shared/experimentalFlags'
import {
  ANALYSIS_MAX_FRAMES_RANGE,
  SHORT_CLIP_SEC,
  clampAnalysisMaxFrames,
  clampAnalysisMode,
  clampEverySec,
  clampFramesPer,
  clampSentenceFrames,
  intervalLabel,
  type AnalysisMode
} from '../lib/frameSampling'

/** ai = AI 节拍（Beat This!，每一拍）；ai-bar = AI 强拍（每小节第一拍）；其余是本地 DSP 起音 / 节拍检测 */
export type BeatMethod = 'ai' | 'ai-bar' | 'energy' | 'flux' | 'hfc' | 'hybrid' | 'grid'

export const BEAT_METHODS: readonly BeatMethod[] = ['ai', 'ai-bar', 'energy', 'flux', 'hfc', 'hybrid', 'grid']

/** 界面语言（i18n）。zh = 简体中文（完整），en = English（逐步铺开，缺词回退中文，见 lib/i18n.ts） */
export type Lang = 'zh' | 'en'

export type BeatSettings = {
  method: BeatMethod
  /**
   * 检测方式是不是用户在下拉框里亲手选的。
   * 以前默认是 hybrid，而节拍检测弹窗每跑一次都把当时的参数存下来 —— 存档里的 hybrid 大多只是旧默认值。
   * 存档里是 hybrid、又没有这个标记的，加载时换成新默认（AI 节拍）；之后亲手选的（包括再选回 hybrid）保持原样。
   */
  methodPicked?: boolean
  sensitivity: number
  minInterval: number
  bpm: number
  color: string
}

/**
 * 自动封面能出的比例：就是内置封面预设能出的四种（lib/coverPresets 的 CoverPresetRatio，字面量一致）。
 * 这里单独写一份，是为了不让设置 store 去 import 封面预设那一大包。
 */
export type AutoCoverRatio = '9:16' | '3:4' | '4:3' | '16:9'
export const AUTO_COVER_RATIOS: readonly AutoCoverRatio[] = ['9:16', '3:4', '4:3', '16:9']

/** AI 剪辑设置：画面识别方式、粗剪阈值、缺素材时怎么生成 */
export type AiEditSettings = {
  /** frames = 抽帧识别图像（便宜，默认）；video = 直接识别视频（更贵，理解更连续） */
  visionMode: 'frames' | 'video'
  /**
   * 识别素材怎么抽帧（规则见 lib/frameSampling.ts、判断见 lib/assetSampling.ts）：
   * - `auto`（默认）：镜头基本不切、一直有人在说话的口播按句子抽，其它按间隔抽；
   * - `interval`：一律按间隔抽；
   * - `sentence`：有人声就按句子抽（不看画面切不切）。
   * 不管哪种，3 秒及以内只抽中间 1 帧，图片永远 1 帧。
   */
  analysisMode: AnalysisMode
  /** 间隔抽法：每几秒（1–5）抽 analysisFramesPer 帧。默认每 1 秒 1 帧。「直接识别视频」压视频时也按这个帧率 */
  analysisEverySec: number
  /** 间隔抽法：这几秒里抽几帧（1–5） */
  analysisFramesPer: number
  /** 按句子抽：每句抽几帧（1–3，默认 1） */
  sentenceFrames: number
  /** 单条素材 / 片段最多抽几帧（4–120）：超过就等比放大间隔 / 少挑几句，长素材不至于一次塞几百张图 */
  analysisMaxFrames: number
  /** 机剪气口：大于这个秒数的静默段剪掉（时间线「机剪气口」按钮与 AI 机剪都用它） */
  silenceSec: number
  /** 语境剪辑是否需要 AI（关掉就只用机剪气口，不转写不判断语境） */
  semanticCut: boolean
  /** 文件夹里没有合适素材时：off / local（本地生成）/ cloud（云模型生成）。提示词由对话里多轮商量，不在这里配。 */
  assetGenerateMode: 'off' | 'local' | 'cloud'
  /** 生成素材尺寸 */
  assetGenerateSize: '1080x1920' | '1920x1080' | '1024x1024' | '832x1216' | '1216x832'
  /**
   * 分镜出图模型（三维动效 风格13「骰子人生」等整片按分镜批量出图的功能用）：本地模型文件 id。
   * 空 = 自动：按 lib/storyImageModel.ts 的优先级挑本机装了的、12GB 显卡上效果最好的那个。
   */
  storyImageModel: string
  /**
   * 导入素材后是否自动跑词级转写。默认关：转写很重，而且进度会一路刷到菜单栏右侧，
   * 只想导个素材的时候很干扰。需要词级时间戳的功能（字幕、AI 语境剪辑）会各自按需触发。
   */
  autoTranscribeOnImport: boolean
  /**
   * 剪辑前先出效果图，默认关。开着时 AI 剪辑会话里的剪辑工具先在试剪副本上跑，
   * 用真实引擎把每个加效果的时间点渲染出来，弹出「效果预览」窗口让用户写意见 / 确认，
   * 确认后才落到时间线（见 lib/preEdit/preEditSession.ts）。关着时照原来的流程直接剪。
   */
  preEditPreview: boolean
  /**
   * 素材识别的并发条数。
   *
   * 影响 AI 逐条看素材（抽帧 / 画面理解）这类**一条一条发请求**的活儿。
   * 之前是写死的串行：几十条素材要一条接一条等，总时长等于每条之和。
   *
   * 取值范围 1 ~ {@link CONCURRENCY_MAX}（上界为什么是这个数，见那里的说明；
   * 简单说：各家厂商限流差得很远，用最保守那一家的数字去套所有人是在惩罚正常用户）。
   * 调太大的代价是 429 重试，反而更慢，所以默认保守。
   *
   * 本地引擎那条路不受这个值影响 —— whisper 和 audio.cpp 在主进程各有一条
   * 并发度 1 的串行队列（显存就那么多，并发只会互相拖慢）。
   */
  concurrency: number
  /**
   * 对话的「深度思考」档位（AI 剪辑输入框右下角的下拉框、设置里的「深度思考」是同一项，所有对话窗口共用）。
   *
   * - `auto`（默认）：定计划、工具报错后、看图核对、读完资料后的那几轮开思考，
   *   其余纯执行轮（按计划连着调工具）关掉；单轮想 5 分钟还没开口会截停（防跑飞）。
   * - `always`：每轮都思考，强度用厂商默认，不截停。
   * - `low` / `high` / `max`：每轮都思考并指定强度（DeepSeek 的 reasoning_effort），不截停。
   *   MiMo 没有强度档位，这三档在 MiMo 上按 `always` 算。
   * - `off`：全程不思考，最快。
   *
   * 档位怎么换算成请求参数见 shared/thinking.ts。
   *
   * 为什么要这一项：日志里一次成片 24 轮用了 40 分钟，模型输出的正文只有几十个字，
   * 思考却动辄一两万字、单轮 4–5 分钟 —— 八成的等待时间是在「想」。
   * 定计划和排错值得想，照着计划落包装、铺音效不值得每一轮都重新想一遍；要质量就让用户自己点名。
   */
  agentThinking: ThinkingChoice
  /**
   * 自动审批（对话输入框上的开关）。
   *
   * 关（默认）：结构改动（删减、重排、批量剪切、整片调色、改画幅）先出方案卡等用户点头，
   * 花钱 / 不可逆的（付费生成、下载模型、覆盖导出）必须明确确认。
   * 开：这些都不停下来问，AI 按自己的判断直接做完，做完在汇报里列清楚做了哪些。
   * 删除用户磁盘上的文件仍然要问 —— 那是撤销也找不回来的。
   *
   * 每轮读一次（附在消息末尾，不进 system 段），跑到一半拨开关下一轮就生效。
   */
  agentAutoApprove: boolean
  /**
   * 学习复刻：每 N 帧读一帧（按参考视频自己的帧率）。默认 2。
   *
   * 按帧不按秒：快切 4–8 帧一刀、字幕弹出 3–6 帧，按秒抽会全部漏掉（见 shared/learnReplicate.ts）。
   */
  learnFrameInterval: number
  /** 学习复刻：一次最多抽多少帧（超了按比例放大间隔，并如实告诉模型） */
  learnMaxFrames: number
  /** 学习复刻：抽出来的帧短边像素（越大细节越清楚，也越占上下文） */
  learnShortSide: number
  /**
   * AI 剪辑配乐用哪个渠道（见 shared/musicChannel.ts），一条片子只用一个，不混用：
   * `ai` = AI 生成（钢琴卷帘编曲 / AI 音乐模型，下面的 musicSource 选哪种）、`external` = 外部资产音乐、`free` = 无版权音乐。
   * add_music_bed（含各剪辑风格自动配的）、generate_music、list_music 都按它走；选中的渠道没有曲子时报出来，不去别的渠道拿。
   * 默认 = 无版权音乐（DEFAULT_MUSIC_CHANNEL，用户 12-04 决定）；老存档没有这一项的也按默认走。
   */
  musicChannel: MusicChannel
  /**
   * 自动配乐：true（默认）= 一键成片、AI 剪辑、各剪辑风格按选中的渠道主动配乐；
   * false = 不主动配乐，用户在对话里明确要了才做。老存档的 musicSource:'off' 读进来就是 false。
   */
  musicAuto: boolean
  /**
   * 「AI 生成」渠道里用哪种做法。
   *
   * - `pianoRoll`（默认）：钢琴卷帘编曲 —— 音符写进钢琴卷帘、用 SoundFont 音色离线渲染。
   *   内置音色可商用、不用下载模型、不吃显存，几秒（风格模板）到一两分钟（AI 逐音编曲）；曲子存在钢琴卷帘里，用户能打开接着改。
   * - `model`：AI 音乐模型生成（本地 audio.cpp 的 YuE 等）—— 要先装几个 GB 的模型、要显存、一首几分钟，能带人声。
   *
   * 以前还有 `off`（不主动配乐），现在是单独的 musicAuto；老存档的 off 读进来换成 pianoRoll + musicAuto:false。
   * 以前没有这一项：AI 自己在 generate_music 和 add_music_bed 之间挑，用户控制不了，实际多半走了 AI 模型。
   */
  musicSource: MusicSource
  /** 钢琴卷帘怎么编：`compose` = AI 逐音编曲（和弦、贝斯、鼓、旋律都由对话模型用钢琴卷帘工具写，默认）；`template` = 按风格模板秒出 */
  musicRollMethod: MusicRollMethod
  /** 所有 AI 剪辑入口共用。 */
  mattingMethod: AiMattingMethod
  algorithmMatting: AlgorithmMatting
  customMattingQuality: CustomMattingQuality
  /** 默认配乐风格：`auto` = AI 按片子内容挑；其余是 shared/mgMusicStyles.ts 的风格 id（对话里另有要求时听对话的） */
  musicStyle: string
  /** 钢琴卷帘用哪套音色：`auto` = 装了 GM 全套采样音色库就用它（更像真乐器），`builtin` = 只用内置自研音色（可商用、不用署名） */
  musicBank: 'auto' | 'builtin'
  /** 有旁白时配乐的片段音量（线性 0.05–1）。默认 0.25 ≈ −12 dB，压在人声下面 */
  musicVolumeVoice: number
  /** 没有旁白（纯音乐短片 / MG 动画）时的配乐音量（线性 0.05–1），默认 0.7 */
  musicVolumeSolo: number
  /**
   * 联网素材的来源角标：有版权 / 要署名的 B-roll 右上角一行「来源：频道 / 档案馆」小字。
   *
   * 默认**关**：用户反馈角标压画面、成片里不需要。出处照样记在素材旁的 .source.json 和工程里，
   * 片尾资料来源卡（下一项）和 AI 的汇报里也会列出来。
   */
  webCreditBadge: boolean
  /** 片尾接一屏「资料来源」卡（列出时间线上用到的联网素材的频道 / 档案馆 / 图库 / 协议）。默认开 */
  webCreditEndCard: boolean
  /**
   * 合规角标：财经 / 医美 / 健康这类题材画面角上常驻一行「不构成投资建议」「广告」之类的小字（kb-compliance-badge 贴纸）。
   *
   * 默认**关**：用户反馈不需要每条片子都自动带。关着时 AI 不会自己加（题材预设、审片也不再催着加）；
   * 用户在对话里明确要了照样能加。
   */
  complianceBadge: boolean
  /**
   * AI 剪辑时自动设计封面（设置 → AI 剪辑 → 封面）。
   *
   * 开着时：AI 剪完、导出前按 {@link autoCoverRatios} 每个比例各做一张封面（优先从「封面预设 → 收藏」里挑模板，
   * 没有收藏就自己挑一款对题的内置预设），存成封面的「比例版本」；导出视频时每个比例版本写一张同名封面
   * （xxx-4x3.png、xxx-3x4.png）放在视频旁边。内置 AI 和外部 Agent（MCP）都按它做。
   *
   * 默认**开**（2026-12-14 用户要求；以前默认关）。老存档里的 false 多半只是当年的默认值，
   * 所以没有 {@link autoCoverPicked} 的存档一律按开算；用户在设置里亲手拨过一次之后才按存的值。
   */
  autoCover: boolean
  /** 用户在设置里亲手拨过「AI 剪辑时自动设计封面」（拨过才认存档里的 autoCover，没拨过按默认开） */
  autoCoverPicked: boolean
  /** 自动封面要出哪几个比例。默认 4:3 和 3:4 */
  autoCoverRatios: AutoCoverRatio[]
  /**
   * AI 剪辑偏好：优先用收藏的内容（设置 → AI 剪辑 → AI 剪辑偏好）。
   *
   * 开着时，AI 每轮都带上各面板的收藏清单（动效、视频效果、转场、贴纸动画、字幕效果、音效、配乐、外部资产），
   * 挑包装时先从收藏里选；工具层也跟着收藏走：add_sfx（含各剪辑风格放的音效）先换成收藏里同一类的音效，
   * add_music_bed 先从收藏的曲子里挑，plan_packaging 同一种用途的组件收藏的排前面。收藏里没有对应的就照常补，不留空。
   * 收藏的音效 / 曲子是用户自己挑的，不受「只用一个音效 / 配乐渠道」的限制。
   * 默认关：关着时只在对话里提到「用收藏的…」才用（见 lib/favoritesPrompt.ts）。
   */
  preferFavorites: boolean
  /**
   * 安全确认框里点过「始终允许这个工具」的：`<通道>:<工具名>`（通道 agent = 内置 AI，mcp = 外部 Agent）。
   * 读过第三方内容后这些工具不再弹框问（见 lib/agentTaint.ts）。设置 → AI 剪辑 →「安全确认」里能撤销。
   */
  alwaysAllowTools: string[]
  /**
   * 片尾资料来源卡下面那一行脚注（「画面版权归原作者所有」+ 题材免责声明）。
   *
   * 默认**关**：来源卡本身（上一项）照常列出处，只是不再自动带这行小字；没有素材要列、只剩免责声明时也不再单独出一屏。
   */
  endCardNote: boolean
  /**
   * AI 剪辑配音效用哪个渠道（见 shared/sfxChannel.ts）：list_sfx / add_sfx、各剪辑风格自动配的、
   * 动效贴纸自带的音效都只用这一个渠道，不混用；缺某类时报出来，不去别的渠道拿。
   * 默认 = 无版权音效（DEFAULT_SFX_CHANNEL）；老存档没有这一项的也按默认走。
   */
  sfxChannel: SfxChannel
  /**
   * 已不用，被 sfxChannel 取代；留着让老存档照常读进来。
   *
   * 原意：外部资产「音效」文件夹（用户自己放进程序目录 外部资产\音效 的音效文件）在 AI 剪辑里怎么用。
   *
   * - `prefer`：先在外部资产里挑，挑不到对题的再用内置合成音效；
   * - `mix`（默认）：list_sfx 把外部资产音效和内置音效列在一起，按对题程度挑；
   * - `off`：AI 不主动用外部资产里的音效（用户在对话里点名了照样能用）。
   */
  sfxExternal: ExternalAssetUse
  /**
   * 已不用，被 musicChannel 取代（外部资产音乐现在是单独的一个配乐渠道）；留着让老存档照常读进来。
   *
   * 原意：外部资产「音乐」文件夹在配乐时怎么用：`prefer` = 先从里面挑现成的曲子，没有合适的再按「配乐方式」做；
   * `mix`（默认）= 和「配乐方式」一起比，哪个更贴片子用哪个；`off` = 不主动用。
   */
  musicExternal: ExternalAssetUse
  /**
   * 素材来源里外部资产（视频 / 图像 / GIF / 动画）的位置：`prefer` = 排在素材库和联网之前先找；
   * `mix`（默认）= 和素材库一起当「现成的真实素材」找，再轮到联网；`off` = 不主动用（表情包剪辑不受这项影响）。
   */
  footageExternal: ExternalAssetUse
}

/** 外部资产在 AI 剪辑里的用法（见 AiEditSettings.sfxExternal / musicExternal / footageExternal） */
export type ExternalAssetUse = 'prefer' | 'mix' | 'off'

function externalUse(value: unknown, fallback: ExternalAssetUse): ExternalAssetUse {
  return value === 'prefer' || value === 'mix' || value === 'off' ? value : fallback
}

/** 「AI 生成」配乐渠道里用哪种做法（见 AiEditSettings.musicSource；不自动配乐是 musicAuto） */
export type MusicSource = 'pianoRoll' | 'model'
/** 钢琴卷帘的编法（见 AiEditSettings.musicRollMethod） */
export type MusicRollMethod = 'compose' | 'template'

/** 时间线设置：帧率是工程级的真值，这里存的是「新建工程用哪个」以及素材处理策略 */
export type TimelineSettings = {
  /**
   * 新建工程默认帧率。
   *
   * 注意：当前工程的帧率存在 project.fps 里（改它要等比重算所有帧号），
   * 这里只决定「下一个新工程从哪个帧率起步」。设置面板里提供「应用到当前工程」。
   */
  defaultFps: number
  /**
   * 代理文件是否也 conform 到时间线帧率。
   *
   * 默认关。预览侧本来就是按时间取帧（天然丢帧/补帧），不开这个也是对的；
   * 开了的好处是代理的帧栅格和时间线对齐，seek 落点更准、快进更稳。
   * 代价：代理转码稍慢；改了开关会给当前工程按新口径重新生成一遍（见 proxyQueue installProxySettingsWatch）。
   */
  proxyConformFps: boolean
  /** 素材面板/检查器里是否显示「这个素材相对时间线会丢帧/补帧」的提示 */
  showConformHints: boolean
  /**
   * 新建工程默认画幅。
   *
   * 和 defaultFps 同理：当前工程的画幅是 project.width/height，
   * 这里只决定「下一个新工程从哪个画幅起步」。
   * 之前 createEmptyProject 把 1920×1080 写死了 —— 做竖屏口播的人每次新建都要手改。
   */
  defaultWidth: number
  defaultHeight: number
}

/** 工程保存策略。 */
export type ProjectSettings = {
  /**
   * 自动保存开关。
   *
   * 自动保存**不覆盖**用户的正式存档，只往 userData/autosave 写草稿 ——
   * 直接回写正式存档是个陷阱：「我只是开着没动，它把上次保存的好版本覆盖成误操作后的样子」
   * 这种事一旦发生就没救了。草稿由用户在开始页显式选择恢复。
   */
  autosaveEnabled: boolean
  /** 自动保存间隔（分钟）。只有在有未保存修改时才真的写盘。 */
  autosaveMinutes: number
  /** 启动时显示开始页（新建工程 / 最近项目） */
  showStartupDialog: boolean
  /** 开始页「最近项目」怎么排：grid 缩略图网格 / list 带小缩略图的列表 */
  recentView: 'grid' | 'list'
  /**
   * 在预览窗口里显示诊断日志面板。
   *
   * 默认**关**。这个面板是排查预览卡顿、解码失败、转场取帧这类问题用的，
   * 平时剪片时它压在画面下沿挡视野，而且展开状态下每 200ms 刷一次。
   * 需要的时候在「设置 → 诊断 / 日志」里打开。
   *
   * 关掉它不影响日志本身：日志一直在写文件，「复制诊断」和「打开日志文件」
   * 也一直可用（设置页里和菜单栏里都有）。
   */
  showPreviewHud: boolean
}

export const DEFAULT_PROJECT_SETTINGS: ProjectSettings = {
  autosaveEnabled: true,
  autosaveMinutes: 5,
  showStartupDialog: true,
  recentView: 'grid',
  showPreviewHud: false
}

/**
 * 节目预览上的辅助叠加层（播放控件行「比例」下拉框右边那个齿轮按钮里的开关）。
 *
 * 只画在界面上：它们是预览画布旁边的一层 SVG，而导出、封面取帧、AI 截图读的都是引擎画布的像素，
 * 所以开着也不会进成片。默认全关；开过的记在本机，下次打开还是开着。
 */
export type PreviewOverlaySettings = {
  /** 安全框：动作安全 90% / 字幕安全 80% */
  safeFrame: boolean
  /** 参考线：三分线 + 中心十字 */
  guides: boolean
  /** 短视频安全区：9:16 画面上会被顶部页签、右侧头像 / 点赞栏、左下文案盖住的地方（只在竖屏画幅上画） */
  shortVideo: boolean
}

export const DEFAULT_PREVIEW_OVERLAY: PreviewOverlaySettings = {
  safeFrame: false,
  guides: false,
  shortVideo: false
}

type SettingsState = {
  open: boolean
  section: string
  /** 界面语言；持久化在 localStorage，切换即时生效（见 lib/i18n.ts 的 useT） */
  language: Lang
  beat: BeatSettings
  ai: AiEditSettings
  proxy: ProxySettings
  timeline: TimelineSettings
  project: ProjectSettings
  /** 节目预览的辅助叠加层开关（安全框 / 参考线 / 短视频安全区） */
  previewOverlay: PreviewOverlaySettings
  /**
   * 每项能力钉死用哪个模型。空 = 自动挑（见 shared/capabilities.ts 的 resolveCapability）。
   *
   * 这份配置是**全局**的：AI 工具、面板上的按钮、快捷键走的都是同一套解析，
   * 所以「设置里选了 MiMo 配音」之后，AI 的 generate_voiceover 也会用 MiMo。
   */
  modelPrefs: ModelPrefs
  /**
   * 实验功能的开关：只存用户**亲手拨过**的那几项（没拨过的跟着程序形态走：开发版开、正式版关，
   * 见 lib/experimental.ts）。只存改过的，是为了默认值以后还能随版本调整，不被第一次拨动冻住。
   */
  experimental: ExperimentalOverrides
  /** 拨一个实验功能；传 null = 恢复成这台机器的默认 */
  setExperimental: (id: ExperimentalFeatureId, on: boolean | null) => void
  setOpen: (open: boolean) => void
  setSection: (id: string) => void
  setLanguage: (lang: Lang) => void
  setBeat: (patch: Partial<BeatSettings>) => void
  setAi: (patch: Partial<AiEditSettings>) => void
  setProxy: (patch: Partial<ProxySettings>) => void
  setTimeline: (patch: Partial<TimelineSettings>) => void
  setProjectSettings: (patch: Partial<ProjectSettings>) => void
  setPreviewOverlay: (patch: Partial<PreviewOverlaySettings>) => void
  /** 改一项能力的模型选择。传空 choice 就是恢复成「自动」 */
  setModelPref: (capability: ModelCapability, choice: ModelChoice) => void
  /** 全部恢复成「自动」 */
  resetModelPrefs: () => void
}

const STORAGE_KEY = 'kb.settings.v1'
const AI_STORAGE_KEY = AI_SETTINGS_KEY
const PROXY_STORAGE_KEY = 'kb.settings.proxy.v1'
const TIMELINE_STORAGE_KEY = 'kb.settings.timeline.v1'
const PROJECT_STORAGE_KEY = 'kb.settings.project.v1'
const PREVIEW_OVERLAY_STORAGE_KEY = 'kb.settings.previewOverlay.v1'
const MODEL_PREFS_STORAGE_KEY = 'kb.settings.modelPrefs.v1'
const LANG_STORAGE_KEY = 'kb.settings.lang.v1'
const EXPERIMENTAL_STORAGE_KEY = 'kb.settings.experimental.v1'

/** 实验功能里用户亲手拨过的项（id → 开 / 关）；没有的项走默认 */
export type ExperimentalOverrides = Partial<Record<ExperimentalFeatureId, boolean>>

const DEFAULT_BEAT: BeatSettings = {
  method: 'ai',
  sensitivity: 1,
  minInterval: 0.2,
  bpm: 120,
  color: '#fe2c55'
}

export const DEFAULT_AI_EDIT: AiEditSettings = {
  visionMode: 'frames',
  analysisMode: 'auto',
  analysisEverySec: 1,
  analysisFramesPer: 1,
  sentenceFrames: 1,
  analysisMaxFrames: ANALYSIS_MAX_FRAMES_RANGE.fallback,
  silenceSec: 0.5,
  semanticCut: true,
  assetGenerateMode: 'off',
  assetGenerateSize: '1080x1920',
  storyImageModel: '',
  autoTranscribeOnImport: false,
  preEditPreview: false,
  /**
   * 默认 3 条并发。
   *
   * 取 3 而不是 1 或者顶格：1 是原来的串行（慢得没必要），顶格在图片请求上
   * 很容易把 TPM 打满换来 429。3 条在实测的几十条素材规模上能把总时长压到
   * 三分之一左右，又留着余量不至于撞限流。
   *
   * 这只是**默认值**，不是上限：厂商限流宽松（豆包这类 RPM 数万级）时，
   * 在设置里或让 AI `configure_settings` 往上调是合理的，上界见 `CONCURRENCY_MAX`。
   */
  concurrency: 3,
  agentThinking: 'auto',
  agentAutoApprove: false,
  learnFrameInterval: 2,
  learnMaxFrames: 360,
  learnShortSide: 360,
  musicChannel: DEFAULT_MUSIC_CHANNEL,
  musicAuto: true,
  musicSource: 'pianoRoll',
  musicRollMethod: 'compose',
  mattingMethod: normalizeMattingMethod(undefined),
  algorithmMatting: normalizeAlgorithm(),
  customMattingQuality: normalizeMattingQuality(undefined),
  musicStyle: 'auto',
  musicBank: 'auto',
  musicVolumeVoice: 0.25,
  musicVolumeSolo: 0.7,
  webCreditBadge: false,
  webCreditEndCard: true,
  complianceBadge: false,
  autoCover: true,
  autoCoverPicked: false,
  autoCoverRatios: ['4:3', '3:4'],
  preferFavorites: false,
  alwaysAllowTools: [],
  endCardNote: false,
  sfxChannel: DEFAULT_SFX_CHANNEL,
  sfxExternal: 'mix',
  musicExternal: 'mix',
  footageExternal: 'mix'
}

/** 配乐音量夹在 0.05–1（两位小数） */
export function clampMusicVolume(value: unknown, fallback: number): number {
  const n = Number(value)
  return Number.isFinite(n) ? Math.round(Math.min(1, Math.max(0.05, n)) * 100) / 100 : fallback
}

/**
 * AI 剪辑设置在入口统一夹好（老存档没有新加的项、手改过的也可能是怪值）：
 * 学习复刻的三个数值、配乐的几项枚举和音量、深度思考档位、来源角标的两个开关。
 */
function sanitizeAi(ai: AiEditSettings): AiEditSettings {
  const round = (value: unknown, min: number, max: number, fallback: number): number => {
    const n = Math.round(Number(value))
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
  }
  const style = typeof ai.musicStyle === 'string' ? ai.musicStyle.trim() : ''
  // 老存档里的「每句抽帧数 / 抽帧位置」已经被按时长 / 按句子抽帧的规则取代，读进来就丢掉
  // （analysisFps 是开发中间版本的字段，同样丢掉，新的是 analysisEverySec + analysisFramesPer）
  const {
    framesPerLine: _framesPerLine,
    frameRatios: _frameRatios,
    analysisFps: _analysisFps,
    ...rest
  } = ai as AiEditSettings & { framesPerLine?: unknown; frameRatios?: unknown; analysisFps?: unknown }
  return {
    ...rest,
    analysisMode: clampAnalysisMode(ai.analysisMode),
    analysisEverySec: clampEverySec(ai.analysisEverySec, DEFAULT_AI_EDIT.analysisEverySec),
    analysisFramesPer: clampFramesPer(ai.analysisFramesPer, DEFAULT_AI_EDIT.analysisFramesPer),
    sentenceFrames: clampSentenceFrames(ai.sentenceFrames, DEFAULT_AI_EDIT.sentenceFrames),
    analysisMaxFrames: clampAnalysisMaxFrames(ai.analysisMaxFrames, DEFAULT_AI_EDIT.analysisMaxFrames),
    learnFrameInterval: round(ai.learnFrameInterval, 1, 60, DEFAULT_AI_EDIT.learnFrameInterval),
    learnMaxFrames: round(ai.learnMaxFrames, 30, 1200, DEFAULT_AI_EDIT.learnMaxFrames),
    learnShortSide: round(ai.learnShortSide, 180, 1080, DEFAULT_AI_EDIT.learnShortSide),
    musicChannel: isMusicChannel(ai.musicChannel) ? ai.musicChannel : DEFAULT_MUSIC_CHANNEL,
    // 老存档的 musicSource:'off'（不自动配乐）→ musicAuto:false + 钢琴卷帘
    musicAuto: (ai.musicSource as string) === 'off' ? false : ai.musicAuto !== false,
    musicSource: ai.musicSource === 'model' ? 'model' : 'pianoRoll',
    mattingMethod: normalizeMattingMethod(ai.mattingMethod),
    algorithmMatting: normalizeAlgorithm(ai.algorithmMatting),
    customMattingQuality: normalizeMattingQuality(ai.customMattingQuality),
    musicRollMethod: ai.musicRollMethod === 'template' ? 'template' : 'compose',
    musicStyle: style && MG_MUSIC_STYLES.some((item) => item.id === style) ? style : 'auto',
    musicBank: ai.musicBank === 'builtin' ? 'builtin' : 'auto',
    musicVolumeVoice: clampMusicVolume(ai.musicVolumeVoice, DEFAULT_AI_EDIT.musicVolumeVoice),
    musicVolumeSolo: clampMusicVolume(ai.musicVolumeSolo, DEFAULT_AI_EDIT.musicVolumeSolo),
    // 认不出的档位（老存档、手改坏的）退回默认，别让一个怪值顺着 decideThinking 落进 auto 分支却显示成别的
    agentThinking: isThinkingChoice(ai.agentThinking) ? ai.agentThinking : DEFAULT_AI_EDIT.agentThinking,
    webCreditBadge: ai.webCreditBadge === true,
    webCreditEndCard: ai.webCreditEndCard !== false,
    // 默认关：只有明确存了 true 才算开（老存档没有这个键 = 关）
    complianceBadge: ai.complianceBadge === true,
    // 默认开：用户亲手拨过才认存档里的值（老存档里的 false 是当年的默认值，不是用户关的）
    autoCover: ai.autoCoverPicked === true ? ai.autoCover === true : DEFAULT_AI_EDIT.autoCover,
    autoCoverPicked: ai.autoCoverPicked === true,
    // 认得的比例按固定顺序留下（去重、去掉老存档 / 手改的怪值）；数组本身不对才退回默认。全不勾也是合法的（等于没开）
    autoCoverRatios: Array.isArray(ai.autoCoverRatios)
      ? AUTO_COVER_RATIOS.filter((ratio) => (ai.autoCoverRatios as unknown[]).includes(ratio))
      : [...DEFAULT_AI_EDIT.autoCoverRatios],
    // 默认关：只有明确存了 true 才算开（老存档没有这个键 = 关）
    preferFavorites: ai.preferFavorites === true,
    // 只认 <agent|mcp>:<工具名> 的写法，去重、限量（老存档没有这个键 = 空）
    alwaysAllowTools: Array.isArray(ai.alwaysAllowTools)
      ? [...new Set((ai.alwaysAllowTools as unknown[]).filter((item): item is string => typeof item === 'string' && /^(agent|mcp):[a-z0-9_]{1,64}$/.test(item)))].slice(0, 200)
      : [],
    endCardNote: ai.endCardNote === true,
    sfxChannel: isSfxChannel(ai.sfxChannel) ? ai.sfxChannel : DEFAULT_SFX_CHANNEL,
    sfxExternal: externalUse(ai.sfxExternal, DEFAULT_AI_EDIT.sfxExternal),
    musicExternal: externalUse(ai.musicExternal, DEFAULT_AI_EDIT.musicExternal),
    footageExternal: externalUse(ai.footageExternal, DEFAULT_AI_EDIT.footageExternal)
  }
}

export const DEFAULT_TIMELINE: TimelineSettings = {
  defaultFps: 30,
  proxyConformFps: false,
  showConformHints: true,
  // 这是个口播剪辑工具，主战场是竖屏短视频，默认给竖屏比横屏更贴合实际
  defaultWidth: 1080,
  defaultHeight: 1920
}

const saved = persistRead<Partial<BeatSettings> | null>('settings', STORAGE_KEY, null)
/**
 * 卡点设置：认不出的检测方式退回默认；没亲手选过检测方式的老存档（里面的 hybrid 只是当年的默认值）换成 AI 节拍。
 */
const initialBeat: BeatSettings = (() => {
  const merged: BeatSettings = { ...DEFAULT_BEAT, ...(saved ?? {}) }
  // 只换 hybrid：别的方式（flux / hfc / energy / grid）不是默认值，存在档里就是用户自己挑的，保持原样
  const staleDefault = merged.method === 'hybrid' && saved?.methodPicked !== true
  if (!BEAT_METHODS.includes(merged.method) || staleDefault) merged.method = DEFAULT_BEAT.method
  return merged
})()
const savedAi = persistRead<Partial<AiEditSettings> | null>('settings', AI_STORAGE_KEY, null)
const savedProxy = persistRead<Partial<ProxySettings> | null>('settings', PROXY_STORAGE_KEY, null)
const savedTimeline = persistRead<Partial<TimelineSettings> | null>('settings', TIMELINE_STORAGE_KEY, null)
const savedProject = persistRead<Partial<ProjectSettings> | null>('settings', PROJECT_STORAGE_KEY, null)
const savedPreviewOverlay = persistRead<Partial<PreviewOverlaySettings> | null>(
  'settings',
  PREVIEW_OVERLAY_STORAGE_KEY,
  null
)
const savedExperimental = persistRead<Record<string, unknown> | null>('settings', EXPERIMENTAL_STORAGE_KEY, null)

const initialExperimental: ExperimentalOverrides = readExperimentalFlags(savedExperimental)

/** 存档里的帧率可能是老版本或手改坏的，非法值直接退回 30。 */
function safeFps(value: unknown): number {
  const fps = Number(value)
  if (!Number.isFinite(fps) || fps < 1 || fps > 240) return DEFAULT_TIMELINE.defaultFps
  return fps
}

const initialTimeline: TimelineSettings = {
  defaultFps: safeFps(savedTimeline?.defaultFps),
  proxyConformFps:
    typeof savedTimeline?.proxyConformFps === 'boolean'
      ? savedTimeline.proxyConformFps
      : DEFAULT_TIMELINE.proxyConformFps,
  showConformHints:
    typeof savedTimeline?.showConformHints === 'boolean'
      ? savedTimeline.showConformHints
      : DEFAULT_TIMELINE.showConformHints,
  // 存档里的画幅同样可能是老版本或手改坏的，统一过一遍偶数/范围收敛
  defaultWidth: normalizeFrameSize(Number(savedTimeline?.defaultWidth), DEFAULT_TIMELINE.defaultWidth),
  defaultHeight: normalizeFrameSize(Number(savedTimeline?.defaultHeight), DEFAULT_TIMELINE.defaultHeight)
}

const initialProject: ProjectSettings = {
  autosaveEnabled:
    typeof savedProject?.autosaveEnabled === 'boolean'
      ? savedProject.autosaveEnabled
      : DEFAULT_PROJECT_SETTINGS.autosaveEnabled,
  // 间隔夹在 1~60 分钟：小于 1 分钟会让大工程一直在写盘，大于 1 小时就没有意义了
  autosaveMinutes: Math.min(
    60,
    Math.max(1, Math.round(Number(savedProject?.autosaveMinutes) || DEFAULT_PROJECT_SETTINGS.autosaveMinutes))
  ),
  showStartupDialog:
    typeof savedProject?.showStartupDialog === 'boolean'
      ? savedProject.showStartupDialog
      : DEFAULT_PROJECT_SETTINGS.showStartupDialog,
  recentView: savedProject?.recentView === 'list' || savedProject?.recentView === 'grid' ? savedProject.recentView : DEFAULT_PROJECT_SETTINGS.recentView,
  showPreviewHud:
    typeof savedProject?.showPreviewHud === 'boolean'
      ? savedProject.showPreviewHud
      : DEFAULT_PROJECT_SETTINGS.showPreviewHud
}

/** 逐项按布尔取：老存档没有这一节、或者某项被手改成了别的类型，都退回默认 */
const initialPreviewOverlay: PreviewOverlaySettings = {
  safeFrame:
    typeof savedPreviewOverlay?.safeFrame === 'boolean'
      ? savedPreviewOverlay.safeFrame
      : DEFAULT_PREVIEW_OVERLAY.safeFrame,
  guides:
    typeof savedPreviewOverlay?.guides === 'boolean' ? savedPreviewOverlay.guides : DEFAULT_PREVIEW_OVERLAY.guides,
  shortVideo:
    typeof savedPreviewOverlay?.shortVideo === 'boolean'
      ? savedPreviewOverlay.shortVideo
      : DEFAULT_PREVIEW_OVERLAY.shortVideo
}

/**
 * 存档里的模型选择要逐项过一遍。
 *
 * 不能直接 `{...defaults, ...saved}` 摊进来：老存档里可能有已经删掉的能力 id，
 * 也可能某一项被手改成了 `null`。少一项的后果是 `prefs[cap]` 是 undefined，
 * 而 `resolveCapability` 会当成「没钉」—— 那倒还行；多一项无害但会一直留在 localStorage 里。
 * 逐项取值最省心，也保证每个能力都有对象可读。
 */
function readModelPrefs(): ModelPrefs {
  const saved = persistRead<Partial<Record<string, Partial<ModelChoice>>> | null>(
    'settings',
    MODEL_PREFS_STORAGE_KEY,
    null
  )
  const out = defaultModelPrefs()
  if (!saved) return out
  for (const cap of MODEL_CAPABILITIES) {
    const one = saved[cap]
    if (!one) continue
    out[cap] = {
      providerId: typeof one.providerId === 'string' ? one.providerId : '',
      modelId: typeof one.modelId === 'string' ? one.modelId : ''
    }
  }
  return out
}

const initialModelPrefs = readModelPrefs()

const savedLang = persistRead<string | null>('settings', LANG_STORAGE_KEY, null)
const initialLang: Lang = savedLang === 'en' ? 'en' : 'zh'

/** 把当前界面语言同步到 <html lang>（无障碍 / 字体回退用）。渲染进程里 document 一定在。 */
function applyDocumentLang(lang: Lang): void {
  if (typeof document !== 'undefined') document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN'
}
applyDocumentLang(initialLang)

/**
 * 存档里的 AI 设置可能是老版本写的、或者手改过的，并发数要夹回合法区间。
 *
 * 这一步不能省：上界改动过（8 → {@link CONCURRENCY_MAX}）以后反过来也一样 ——
 * 万一将来调小，老存档里的大值会直接生效，而界面上的 `max` 只管新输入。
 */
const initialAi: AiEditSettings = sanitizeAi({
  ...DEFAULT_AI_EDIT,
  ...(savedAi ?? {}),
  concurrency: clampConcurrency(Number(savedAi?.concurrency), DEFAULT_AI_EDIT.concurrency),
  // 思考档位在 sanitizeAi 里校验（老存档的 auto / always / off 原样认，新加的 low / high / max 也认）
  agentAutoApprove: savedAi?.agentAutoApprove === true,
  // 只认明确存过 true 的：老存档没有这个字段、或存了别的值都按关闭
  preEditPreview: savedAi?.preEditPreview === true
})

/** 存档里的档位可能是老版本写的非法值，统一夹回四个合法档位。 */
const initialProxy: ProxySettings = {
  enabled: typeof savedProxy?.enabled === 'boolean' ? savedProxy.enabled : DEFAULT_PROXY_SETTINGS.enabled,
  height: normalizeProxyHeight(savedProxy?.height ?? DEFAULT_PROXY_SETTINGS.height)
}

export const useSettings = create<SettingsState>((rawSet, get) => {
  const set = trackedSet<SettingsState>('settings', rawSet, get)
  const persist = (): void => {
    persistWrite('settings', STORAGE_KEY, JSON.stringify(get().beat))
  }
  const persistAi = (): void => {
    persistWrite('settings', AI_STORAGE_KEY, JSON.stringify(get().ai))
  }
  const persistProxy = (): void => {
    persistWrite('settings', PROXY_STORAGE_KEY, JSON.stringify(get().proxy))
  }
  const persistTimeline = (): void => {
    persistWrite('settings', TIMELINE_STORAGE_KEY, JSON.stringify(get().timeline))
  }
  const persistProject = (): void => {
    persistWrite('settings', PROJECT_STORAGE_KEY, JSON.stringify(get().project))
  }
  const persistPreviewOverlay = (): void => {
    persistWrite('settings', PREVIEW_OVERLAY_STORAGE_KEY, JSON.stringify(get().previewOverlay))
  }
  const persistModelPrefs = (): void => {
    persistWrite('settings', MODEL_PREFS_STORAGE_KEY, JSON.stringify(get().modelPrefs))
  }
  const persistExperimental = (): void => {
    persistWrite('settings', EXPERIMENTAL_STORAGE_KEY, JSON.stringify({ ...get().experimental, manualUploadVersion: 1 }))
  }
  // AI 剪辑设置直接决定粗剪/生成行为，启动时把实际生效的值记一条，
  // 免得排查「为什么气口没剪掉」时还要猜用户设了多少
  storeAction('settings', 'load', {
    卡点: initialBeat,
    AI剪辑: initialAi,
    // 代理档位直接决定预览流畅度，「拖动还是卡」的排查第一步就是看这里生效的是多少
    代理素材: initialProxy,
    // 时间线帧率决定所有帧号的含义，「预览速度不对/字幕错位」第一步就看这里
    时间线: initialTimeline,
    有持久化卡点设置: saved !== null,
    有持久化AI设置: savedAi !== null,
    有持久化代理设置: savedProxy !== null,
    有持久化时间线设置: savedTimeline !== null,
    /**
     * 只记「钉了哪几项」而不是整个对象：九项里大多是空的，全打出来是噪音。
     * 排查「为什么配音用的是 X」时，需要知道的就是这一项到底钉没钉。
     */
    已钉死的模型: Object.entries(initialModelPrefs)
      .filter(([, choice]) => choice.modelId)
      .map(([cap, choice]) => `${cap}=${choice.providerId}/${choice.modelId}`),
    // 「为什么 3D合成页签是灰的」第一步看这里：拨过哪几项、程序形态（正式版默认关）
    实验功能: { 拨过的: initialExperimental, 正式版: window.desktop?.isPackaged === true }
  })
  return {
    open: false,
    section: 'beat',
    language: initialLang,
    beat: initialBeat,
    ai: initialAi,
    proxy: initialProxy,
    timeline: initialTimeline,
    project: initialProject,
    previewOverlay: initialPreviewOverlay,
    modelPrefs: initialModelPrefs,
    experimental: initialExperimental,
    setExperimental: (id, on) => {
      const next: ExperimentalOverrides = { ...get().experimental }
      if (on === null) delete next[id]
      else next[id] = on
      storeAction('settings', 'setExperimental', { 功能: id, 开: on === null ? '(恢复默认)' : on })
      set({ experimental: next })
      persistExperimental()
    },
    setOpen: (open) => set({ open }),
    setSection: (section) => set({ section }),
    setLanguage: (language) => {
      storeAction('settings', 'setLanguage', { 语言: language })
      set({ language })
      applyDocumentLang(language)
      persistWrite('settings', LANG_STORAGE_KEY, JSON.stringify(language))
    },
    setBeat: (patch) => {
      storeAction('settings', 'setBeat', patch as Record<string, unknown>)
      set((state) => ({ beat: { ...state.beat, ...patch } }))
      persist()
    },
    setAi: (patch) => {
      storeAction('settings', 'setAi', patch as Record<string, unknown>)
      set((state) => ({
        ai: sanitizeAi({
          ...state.ai,
          ...patch,
          /**
           * 并发数在**入口**就夹好，不指望每个读它的地方各夹一遍。
           *
           * 之前只在调用点（inspect_assets、设置弹窗的 onChange）夹，于是
           * localStorage 里一个手改过的值、或者以后新加的某个读取点，都会绕过限制。
           * 状态里存的永远是能直接用的值，读的人不用关心。
           */
          ...(patch.concurrency === undefined
            ? {}
            : { concurrency: clampConcurrency(patch.concurrency, state.ai.concurrency) })
        })
      }))
      persistAi()
    },
    setProxy: (patch) => {
      const next: ProxySettings = {
        ...get().proxy,
        ...patch,
        ...(patch.height === undefined ? {} : { height: normalizeProxyHeight(patch.height) })
      }
      storeAction('settings', 'setProxy', {
        ...(patch as Record<string, unknown>),
        生效后: next,
        说明: '开启代理 / 改档位后会给当前工程按新档位在后台补生成（lib/proxyQueue installProxySettingsWatch）'
      })
      set({ proxy: next })
      persistProxy()
    },
    setTimeline: (patch) => {
      const next: TimelineSettings = {
        ...get().timeline,
        ...patch,
        ...(patch.defaultFps === undefined ? {} : { defaultFps: safeFps(patch.defaultFps) })
      }
      storeAction('settings', 'setTimeline', {
        ...(patch as Record<string, unknown>),
        生效后: next,
        说明:
          patch.proxyConformFps !== undefined
            ? '代理 conform 开关改了：会给当前工程按新口径在后台重新生成代理'
            : patch.defaultFps !== undefined
              ? '这里只改「新建工程的默认帧率」，当前工程要用「应用到当前工程」'
              : undefined
      })
      set({ timeline: next })
      persistTimeline()
    },
    setProjectSettings: (patch) => {
      const next: ProjectSettings = {
        ...get().project,
        ...patch,
        ...(patch.autosaveMinutes === undefined
          ? {}
          : { autosaveMinutes: Math.min(60, Math.max(1, Math.round(patch.autosaveMinutes))) })
      }
      storeAction('settings', 'setProjectSettings', {
        ...(patch as Record<string, unknown>),
        生效后: next,
        说明: '自动保存只写 userData/autosave 里的草稿，不会覆盖你的工程文件'
      })
      set({ project: next })
      persistProject()
    },
    setPreviewOverlay: (patch) => {
      const next: PreviewOverlaySettings = { ...get().previewOverlay, ...patch }
      storeAction('settings', 'setPreviewOverlay', {
        ...(patch as Record<string, unknown>),
        生效后: next,
        说明: '只画在预览界面上，不进导出'
      })
      set({ previewOverlay: next })
      persistPreviewOverlay()
    },
    setModelPref: (capability, choice) => {
      const clean: ModelChoice = {
        providerId: choice.providerId.trim(),
        modelId: choice.modelId.trim()
      }
      storeAction('settings', 'setModelPref', {
        能力: capability,
        选择: clean.modelId ? `${clean.providerId}/${clean.modelId}` : '(自动)',
        说明: 'AI 工具与界面按钮走同一套解析，这里改完 AI 那边也跟着变'
      })
      set((state) => ({ modelPrefs: { ...state.modelPrefs, [capability]: clean } }))
      persistModelPrefs()
    },
    resetModelPrefs: () => {
      storeAction('settings', 'resetModelPrefs', { 说明: '全部恢复成自动挑选' })
      set({ modelPrefs: defaultModelPrefs() })
      persistModelPrefs()
    }
  }
})

/** 当前设置下识别素材的抽帧规则（一句话，给提示词 / 环境说明用） */
export function aiFrameRuleText(ai: AiEditSettings): string {
  const interval = `${intervalLabel(ai)}（单条最多 ${ai.analysisMaxFrames} 帧，超了等比放大间隔）`
  const sentence = `本地转写拿带时间戳的句子，每句抽 ${ai.sentenceFrames} 帧（不花 token 转写，比逐秒抽省得多）`
  const head =
    ai.analysisMode === 'interval'
      ? `一律按间隔抽：${interval}`
      : ai.analysisMode === 'sentence'
        ? `有人声的视频按句子抽（${sentence}），其它${interval}`
        : `镜头基本不切、一直有人说话的口播按句子抽（${sentence}），其它${interval}`
  return `${head}；${SHORT_CLIP_SEC} 秒及以内只抽中间 1 帧，图片 1 帧`
}
