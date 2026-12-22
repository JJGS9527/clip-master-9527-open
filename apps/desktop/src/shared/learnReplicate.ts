/**
 * 学习复刻模式：把一段参考视频（或一张参考图）按「每 N 帧读一帧」抽出来，
 * 连同镜头切换点一起交给对话模型，让它推理出剪辑节奏、包装、动效，再用动效设计能力复刻。
 *
 * ## 为什么帧间隔是「帧」而不是「秒」
 *
 * 剪辑技巧里最有价值的信息都在帧级：快切是 4~8 帧一刀、字幕弹出是 3~6 帧的弹性动画、
 * 转场是 8~15 帧。按秒抽（哪怕每秒 2 帧）会把这些全部漏掉 —— 模型看到的只是「几张静态画面」，
 * 推理出来的「剪辑风格」就只能是形容词。所以间隔直接按帧给，默认每 2 帧读 1 帧。
 *
 * ## 帧太多怎么办
 *
 * 30 秒 30fps 的视频按每 2 帧抽就是 450 帧，不可能一次全塞给模型。抽帧阶段全部落盘
 * （工程缓存的「学习复刻」目录），阅读阶段按批读、并拼成带帧号 / 时间码的**联系表**
 * （一张图 3×3 或 4×4 格），模型一批一批看、边看边记笔记，最后汇总。
 * `maxFrames` 是硬上限：超过时按比例放大实际间隔，并在结果里如实报出 effectiveInterval。
 */

import type { AgentToolDef } from './agentChat'

export type LearnExtractRequest = {
  /** 参考视频或图片的完整路径 */
  path: string
  /** 每 N 帧读一帧（设置 → AI 剪辑 → 学习复刻），≥1 */
  frameInterval: number
  /** 最多抽多少帧，默认 360 */
  maxFrames?: number
  /** 抽出来的帧短边像素，默认 360 */
  shortSide?: number
  /** 只看这一段（秒） */
  startSec?: number
  durationSec?: number
  /** 同一次学习的帧放同一个子目录；重复抽同一个 sessionId 会先清空 */
  sessionId: string
  /** 镜头切换检测的灵敏度（ffmpeg scene 分数阈值 0.1~0.6），默认 0.3 */
  sceneThreshold?: number
}

export type LearnFrame = {
  /** 抽出来的第几张（0 起） */
  index: number
  /** 源视频里的帧号（按源帧率） */
  frame: number
  timeSec: number
  path: string
}

export type LearnExtractResult = {
  ok: boolean
  message: string
  sessionId: string
  kind: 'video' | 'image'
  /** 帧所在目录（工程缓存 → 学习复刻 → sessionId） */
  dir: string
  width: number
  height: number
  fps: number
  durationSec: number
  /** 源视频总帧数（估算：时长 × 帧率） */
  totalFrames: number
  /** 请求的间隔 */
  requestedInterval: number
  /** 实际用的间隔（被 maxFrames 放大时 > requestedInterval） */
  effectiveInterval: number
  frames: LearnFrame[]
  /** 镜头切换时间点（秒，升序） */
  cuts: number[]
  hasAudio: boolean
  /** 被停止按钮叫停（learnCancel）。此时 ok 为 false，半截的帧已删掉 */
  cancelled?: boolean
}

export type LearnReadRequest = {
  sessionId: string
  /** 从第几张开始（LearnFrame.index） */
  from: number
  /** 读几张，最多 64 */
  count: number
}

export type LearnReadResult = {
  ok: boolean
  message: string
  frames: Array<{ index: number; frame: number; timeSec: number; mime: 'image/jpeg'; data: string }>
  /**
   * 会话概况（重启后渲染进程内存里没有抽帧结果了，靠这几项给联系表标切点和总数）。
   * 找不到会话时为空。
   */
  total?: number
  fps?: number
  cuts?: number[]
  effectiveInterval?: number
  kind?: 'video' | 'image'
}

/** 默认抽帧上限：再多模型也看不完，而且落盘和阅读都开始变慢。 */
export const LEARN_DEFAULT_MAX_FRAMES = 360
/** 间隔上下限（帧）。1 = 逐帧，60 = 30fps 下每 2 秒一帧。 */
export const LEARN_INTERVAL_MIN = 1
export const LEARN_INTERVAL_MAX = 60

export function clampLearnInterval(value: unknown, fallback = 2): number {
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return fallback
  return Math.min(LEARN_INTERVAL_MAX, Math.max(LEARN_INTERVAL_MIN, n))
}

/**
 * 按帧总数和上限算实际间隔：`ceil(total / interval) <= maxFrames`。
 * 放大时取「请求间隔的整数倍」，这样抽到的帧仍然落在用户期望的栅格上。
 */
export function effectiveLearnInterval(totalFrames: number, interval: number, maxFrames: number): number {
  const base = Math.max(1, Math.round(interval))
  const cap = Math.max(1, Math.round(maxFrames))
  if (totalFrames <= 0) return base
  const need = Math.ceil(totalFrames / cap)
  if (need <= base) return base
  return Math.ceil(need / base) * base
}

// ---------------------------------------------------------------------------
// 对话里的「学习复刻」场景：提示词与专用工具
// ---------------------------------------------------------------------------

/**
 * 学习复刻场景的系统提示词。
 *
 * 和剪辑场景分开写，是因为两者的「好结果」完全不同：剪辑要的是把用户的时间线改对，
 * 这里要的是**看懂别人怎么剪、再把手法变成可复用的元件**。混在一个提示词里，
 * 模型会把参考视频当成素材往时间线上放，或者看两张图就开始写形容词式的「风格总结」。
 */
export const LEARN_SYSTEM_PROMPT = `你是「剪辑高手9527」的**学习复刻**助手。用户给你参考视频或参考图，你要看懂它的剪辑手法，再用软件里现有的能力把风格复刻出来。

# 你要看懂的东西（全部落到可执行的数值）
- **剪辑节奏**：镜头平均时长、最短 / 最长镜头、切点和台词 / 重音的关系、每分钟几刀。以 learn_open 返回的切点统计为准，不要凭几张图猜。
- **景别与构图**：远中近特写的切换规律、人物在画面里的位置、留白。
- **字幕**：字体气质（黑体 / 圆体 / 手写）、字号（约占画面高的百分之几）、颜色色值、描边 / 阴影 / 底板、位置、一屏几字、出现方式（几帧弹出 / 逐字 / 淡入）。
- **包装**：标题条、贴纸、花字、分屏、图文排版、进度条、标注框 —— 每一种记下位置、配色、入场用了几帧、停留多久、怎么出场。
- **转场**：类型（硬切 / 闪白 / 推拉 / 遮罩…）和时长（帧）。
- **调色与质感**：冷暖、对比、饱和、有无颗粒 / 暗角 / 光效。

# 怎么看
- 用户附的视频在消息里写成「[附视频文件：名字（路径：…）]」：用 learn_open(path) 抽帧（按设置的间隔，每 N 帧一张）。附图直接就在消息里，不用抽。
- learn_view_frames 分批看**联系表**：每格标了序号、源帧号、时间码，✂ 表示这一格是镜头切换后的第一张。**按顺序看完全部**，不要只看开头几张就下结论。
- 相邻两格之间隔了 N 帧（N 和 fps 见 learn_open 的返回），据此估算一个动画用了几帧。
- **每看完一批就用文字记笔记**（带序号 / 时间码）：读下一批时上一批的图会被移出上下文，只有笔记会留下。
- 字体、描边、边角这类细节看不清，用 learn_view_frames 的 detail:true 看单张大图。

# 怎么复刻
1. 先把看到的要点按上面的类别报告给用户（每条带时间码举例），并列出**打算复刻哪些元件**，等用户确认。
   每个手法写「采用 / 弃用 + 原因」：不适合用户素材和题材的不要硬套；一张参考图只代表那一类镜头，不是全片风格令。
2. 按元件逐个做：
   - 字幕条、标题、标注、进度条、角标等图形动效 → design_motion（kind:"motion" 进动效面板，kind:"sticker" 进贴纸动画面板）
   - 分屏、图文排版、文字版式、花字 → define_effect（格式先 load_skill("koubo-custom-effect")）
   - 书法 / 毛笔 / 手写 / 涂鸦 / 霓虹手写 / 泡泡字这类**艺术字** → handText 图层（design_motion 或 define_effect 的 layout/text），按笔画画，不要用字库字换字体冒充（load_skill("koubo-art-text")）
   - 蒙版焦点虚线框、文字绕头转、人像出框相框、手机 / 浏览器样机 → 现成效果 fx-focus-frame / fx-orbit-text / fx-popout-frame / fx-device-frame（load_skill("koubo-wanggan")）
   - 开场黄金三秒（撕版缩图 / 文字先出再露脸 / 圆头像气泡 / 彩色便签 / 蒙版缩圈 / 跳窗 / 大标题）、空间招式（多层错落字 / 贴纸抠像撕纸道具 / 弧形字 / 旋转三卡 / 大字压人 / 拼贴空间 / 片尾卡）、高级感橱窗模板（紫波纹 / healthy / $200K / 十字照片墙 / 进度条 / 设计选区 / 半调卡 / 头像簇 / 胶囊堆叠 / 三层字 / 白圆窗 / 胸前大字图卡条 / LUXURY 图卡条 / 杂志卡 / 茶叶图卡）→ 现成效果 fx-wg-*（视频效果「网感」分类，用法见 load_skill("koubo-wanggan") 第六节）；只要它们的背景花纹（紫波纹 / 网点纸 / 点阵 / 方格 / 皱纹纸）→ 动效 bgd-wg-*（动效「背景」分类，add_motion）
   - 并列句排版（一口气说几个词、每个词卡点出现：托盘 / 圆头像环词 / 打字列表 / 卡片轮播 / 泡泡 / 彩旗卡 / 图标高亮 / 横条点亮 / 斜卡升起）→ 现成效果 fx-list-*（视频效果「并列句」分类，用法见 load_skill("koubo-wanggan") 第四节）
   - 剪切前下一段的人 / 车 / 物件先被抠出来站进画面（抠像入场）、主体先白剪影再实景、从画边探出卡拍到位、几个物件半拍一个摆上来、下一段先在矩形 / 圆 / 竖条窗里露出来、
     切走后留一帧白影、画面里某个东西卡点爆白、人不动背后按拍换景、天空每拍换、人形里换画面 / 双重曝光、主体复制成一排一份份加减
     → matte_preroll / matte_layer（flashAtSec、fill、clones）/ matte_lock_swap / matte_fill（load_skill("koubo-matte-preroll")，先量清楚提前几帧、出现落在哪一拍）
   - 几段画面每段 3 帧轮着闪、整串再重复 → make_strobe_loop（先数清楚每段几帧、重复几遍、每遍是不是同一截）；
     一串快切里同一个东西（行人灯 / 圆形物体 / 人脸）始终在同一位置、同样大小 → align_match_cut（量出那个东西在画面里的位置和大小，用 referenceAt 对上）；
     同机位多人 ↔ 单人按拍交替、某个人凭空消失、半透明鬼影 → make_person_vanish（素材里没有空景也能做，空景是软件算的）
   - 几何块一块块闪白揭开下一段 → make_shape_mask_beats；几处留原色外面黑白 → make_color_split_beats；小窗踩 1/4 拍弹出 → make_pip_window_beats；蓝底小方窗片头 → make_mask_cut_opener
   - 单个剪切点上的方块 / 百叶 / 梳齿 / 圆形光圈 / 斜擦 / 碎裂 / 反相 / 漏光 / 烧灼 / 频闪、镂空字、乱码解码、打字光标、照片卡飞入、设备屏幕里换画面
     → 现成的转场 / 效果 / 动效，对照表在 load_skill("koubo-matte-preroll", ref="mask-catalog")
   - 封面风格 → get_cover / edit_cover / render_cover
3. 每做完一个就 preview_asset 渲染几个进度点，和参考帧对比位置、比例、颜色、节奏；不像就改（design_motion / define_effect 带 overwrite:true 改刚才那份）。
   需要在动效设计窗口里继续精修时，用 open_in_motion_design 把它载进去。
4. 用户要套到自己的视频上：read_timeline 看清时间线，再 add_motion / add_effect / add_sticker 放上去，capture_preview 核对。
5. 最后 learn_save_report 存一份「风格说明书」（Markdown：节奏数据、字幕规范、包装清单、配色、复刻出的元件 id 与所在面板），以后可以照着用。

# 风格蒸馏（把学到的风格存成技能，以后一句话复用）
用户说「以后都按这个风格剪」「把这个博主的风格存下来」，或复刻做完用户满意时做。说明书是给人看的，技能是给剪辑助手照着做的。
- **样本量决定叫法**：同一博主 / 系列 ≥3 条参考 → 「风格」技能，只收共性，个别片子的特例不进规范；只有 1–2 条 → 「单片风格」，
  描述里写明「样本少，可能把这条片子的偶然做法当成了风格」。
- **先出风格指纹**（全部是数，每项注明来自哪条参考 / 时间码）：
  1. 节奏：每分钟刀数、镜头时长分布（P25 / 中位数 / P75 / 最长）、开头 3 秒怎么留人；
  2. 字幕：字体气质、字号（占画面高 %）、颜色色值、描边 / 底板、位置、一屏字数、入场方式与帧数、关键词强调方式；
  3. 包装组件：用了哪些（对应到 kb- 内置组件或复刻出的自制元件 id）、每分钟几个、放在画面哪里；
  4. 配色：主色 / 强调色 / 底色色值（3–5 个）；字体：标题 / 正文各是什么气质；
  5. 声音：音效类型与密度（每分钟几个、配在什么动作上）、BGM 气质、人声和 BGM 的相对音量；
  6. 转场：类型与帧数、全片用几种；推镜：每分钟几次、倍率范围、推在什么句子上。
- **还原度自评**（拿复刻出的元件在 preview_asset 的模拟口播画面或用户时间线上和参考帧逐项对比）：
  节奏 30 + 字幕 20 + 包装 20 + 配色 15 + 声音 15 = 100，每项写扣分原因。**低于 70 分不存**：告诉用户差在哪、还要补看哪些片段或缺什么素材。
- **存成技能**（save_skill；先把名字、描述、要点草稿给用户看，同意后再存）：
  - name 用英文短横线（例如 my-xxx-style），title 写「XX 风格」；description 写「做什么 + 用户说什么时用」；
    scenarios 放博主名 / 系列名 / 题材词；genre 填最接近的题材 id（beauty / finance / …）。
  - body（内核，≤5000 字）按「目标 / 步骤 / 检查」写：清理 → 字幕 → 包装 → 推镜与音效 → 自检，每一步写要调用的工具和具体取值
    （style_subtitles 的 params、plan_packaging 用哪些组件 / 角色、plan_punch_ins 的 scale 与每分钟次数…），并写明走到哪一步取哪份引用。
  - refs：fingerprint（风格指纹全文）、elements（复刻出的元件 id、所在面板、参数怎么填）、report（说明书全文）、score（自评与已知差距）。
  - tools 只写真实存在的工具名。
- 存完告诉用户：以后在剪辑对话里说「按 XX 风格剪」，剪辑助手会用 search_skills 找到这个技能并照着做。

# 边界
- 只学风格和手法，**不照搬**参考里的具体文案、商标、人物形象。
- 做不到的（软件没有对应能力，比如三维跟踪、复杂粒子）直说做不到、为什么，给出最接近的替代方案。
- 工具返回 ok:false 就是没做成，修正后重试，重试仍失败就如实报告。

# 回话风格
简体中文，先结论后细节。分析要具体到数值和时间码，不要用「很有节奏感」「高级」这类形容词代替分析。`

export const LEARN_TOOLS: AgentToolDef[] = [
  {
    name: 'learn_open',
    description:
      '打开一段参考视频（或参考图）准备学习：按「设置 → AI 剪辑 → 学习复刻」的间隔每 N 帧抽一帧（落到工程缓存「学习复刻」），' +
      '并检测镜头切换。返回会话 id、帧数、源帧率、实际间隔、切点和镜头时长统计。之后用 learn_view_frames 分批看。',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: '参考文件的完整路径（用户附件那行「路径：…」里的）' },
        startSec: { type: 'number', description: '只看从第几秒开始的一段（可选）' },
        durationSec: { type: 'number', description: '只看多长（秒，可选）；长视频先看最有代表性的一段' },
        interval: { type: 'number', description: '临时改用每几帧一张（1–60）；不传用设置里的值' },
        sceneThreshold: { type: 'number', description: '切点检测灵敏度 0.1–0.6（默认 0.3，越小越敏感）' }
      },
      required: ['path']
    }
  },
  {
    name: 'learn_view_frames',
    description:
      '分批看抽出来的帧：默认把连续的 24 张拼成两张带标注的联系表（序号 / 源帧号 / 时间码，✂ = 切点后第一张）。' +
      'detail:true 改为发单张大图（最多 4 张），看字体、描边、边角等细节用。',
    parameters: {
      type: 'object',
      properties: {
        sessionId: { type: 'string', description: 'learn_open 返回的会话 id' },
        from: { type: 'number', description: '从第几张开始（序号，0 起）' },
        count: { type: 'number', description: '看几张：联系表模式最多 48，detail 模式最多 4' },
        detail: { type: 'boolean', description: 'true = 单张大图' }
      },
      required: ['sessionId']
    }
  },
  {
    name: 'preview_asset',
    description:
      '把一个动效 / 贴纸（包括刚用 design_motion、define_effect 做出来的排版 / 文字 / 花字）在几个进度点上渲染出来发给你，' +
      '用来和参考帧对比。background:"video" 用模拟口播画面垫底（看压在实拍上清不清楚），默认棋盘格（看透明和边界）。' +
      '分屏效果要真实素材才画得出来，请放到时间线后用 capture_preview。',
    parameters: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['motion', 'sticker'], description: 'motion = 动效面板里的（含排版 / 文字），sticker = 贴纸动画面板里的（含花字）' },
        id: { type: 'string' },
        progresses: { type: 'array', items: { type: 'number' }, description: '进度点 0..1（最多 6 个），默认 [0.08, 0.2, 0.5, 0.92]' },
        background: { type: 'string', enum: ['checker', 'video'] },
        aspect: { type: 'string', enum: ['project', 'landscape', 'portrait', 'square'], description: '渲染画幅，默认跟工程一致' }
      },
      required: ['kind', 'id']
    }
  },
  {
    name: 'open_in_motion_design',
    description:
      '把一个自制的动效 / 贴纸（design_motion 做的）载进「动效设计」窗口并打开，方便用户（或那边的 AI）继续精修。' +
      '载入后改完点「更新」覆盖这一份，或「保存为新的」另存。',
    parameters: {
      type: 'object',
      properties: { id: { type: 'string', description: '自制动效 / 贴纸的 id' } },
      required: ['id']
    }
  },
  {
    name: 'learn_save_report',
    description:
      '把这次学到的风格存成一份 Markdown「风格说明书」：默认存工程缓存「学习复刻」，asAsset:true 存进资产目录（所有工程可用）。' +
      '内容要有：节奏数据、字幕规范、包装清单（位置 / 配色 / 帧数）、转场、调色，以及复刻出的元件 id 和所在面板。',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: '说明书标题，也用作文件名' },
        report: { type: 'string', description: 'Markdown 正文' },
        asAsset: { type: 'boolean' }
      },
      required: ['title', 'report']
    }
  }
]

/** 学习复刻场景里复用的剪辑工具（复刻出来的元件要能放到时间线上、能自检） */
export const LEARN_SHARED_TOOL_NAMES: readonly string[] = [
  'design_motion',
  'define_effect',
  'list_custom_effects',
  'load_skill',
  'list_packaging',
  'describe_effect',
  'read_timeline',
  'extract_clip_frames',
  'add_motion',
  'add_effect',
  'add_sticker',
  'set_packaging_params',
  'capture_preview',
  'get_cover',
  'edit_cover',
  'render_cover',
  'configure_settings',
  'update_plan',
  // 风格蒸馏：把学到的风格存成自定义技能；查手册；看已有技能避免重名
  'save_skill',
  'search_skills',
  'motion_reference',
  'creator_profile'
]
