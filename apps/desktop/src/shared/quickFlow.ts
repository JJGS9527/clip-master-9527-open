/**
 * 实验功能「快捷工作流」：按场景做好的一条龙出片流程（真人口播、真人无声口播、无真人口播、角色主播、视频翻新、视频转文章）。
 *
 * 一条工作流 = 一串节点，每个节点就是软件里现有的一个功能（转写、剪口误、配音、对口型、剪辑风格、调色、配乐、封面、导出…），
 * 节点里只放这个功能的选项。喂进去一批任务（素材库的一级文件夹 / 一段段文字 / 视频链接），每条任务出一个成片。
 *
 * 这一份是主窗口（执行）、快捷工作流窗口（flow.html，编辑和看进度）、主进程（转发、校验）三边共用的：
 * - 节点定义（NODE_SPECS）和每个节点的选项；
 * - 内置工作流（BUILTIN_FLOWS，按场景搭好）；
 * - 窗口和主窗口之间传的状态 / 动作，以及动作的校验（窗口发来的东西要卡住形状和长度：它会变成发给 AI 的话）。
 * 方案见 `方案\文章重制版与快捷工作流方案.md`。
 */

export const QUICK_FLOW_STATE_CHANNEL = 'quickFlow:statePush'
export const QUICK_FLOW_ACTION_CHANNEL = 'quickFlow:action'

/** 节点种类 */
export type QfNodeKind =
  | 'input'
  | 'import'
  | 'transcribe'
  | 'terms'
  | 'cleanup'
  | 'restructure'
  | 'source'
  | 'article'
  | 'script'
  | 'voice'
  | 'presenterFit'
  | 'lipsync'
  | 'character'
  | 'subtitles'
  | 'broll'
  | 'style'
  | 'grade'
  | 'music'
  | 'cover'
  | 'review'
  | 'export'

/** 节点怎么执行：程序直接调工具 / 交给 AI（带上技能和风格） */
export type QfRunMode = 'program' | 'ai'

/** 审核点：不停 / 只在第一条停 / 每条都停 */
export type QfCheckpoint = 'off' | 'first' | 'all'

export type QfValue = string | number | boolean

/** 只在别的选项是某些值时才显示（多条是「并且」） */
export type QfWhen = { key: string; is: QfValue[] }

export type QfOption =
  | { key: string; label: string; type: 'select'; choices: Array<[string, string]>; default: string; hint?: string; when?: QfWhen[] }
  | { key: string; label: string; type: 'toggle'; default: boolean; hint?: string; when?: QfWhen[] }
  | { key: string; label: string; type: 'text'; default: string; multiline?: boolean; placeholder?: string; hint?: string; when?: QfWhen[] }
  | { key: string; label: string; type: 'number'; min: number; max: number; step: number; default: number; unit?: string; hint?: string; when?: QfWhen[] }
  /** 音色编号（v- / b- / c- / s-），空 = 用默认音色 */
  | { key: string; label: string; type: 'voice'; default: string; hint?: string; when?: QfWhen[] }
  /** 剪辑风格：`技能 slug::风格 id`，空 = 通用（画面设计 + 包装） */
  | { key: string; label: string; type: 'style'; default: string; hint?: string; when?: QfWhen[] }

export type QfNodeSpec = {
  kind: QfNodeKind
  label: string
  /** 一句话：这个节点做什么、调哪个现有功能 */
  desc: string
  mode: QfRunMode
  /** 调用的现有工具 / 技能（窗口里显示给用户看） */
  uses: string
  options: QfOption[]
  /** 能不能设审核点（只读的程序步骤没必要停） */
  checkpoint: boolean
  /** 不能停用（输入、导出这类骨架节点） */
  required?: boolean
}

export type QfNode = {
  id: string
  kind: QfNodeKind
  enabled: boolean
  checkpoint: QfCheckpoint
  settings: Record<string, QfValue>
}

export type QfScenario = 'talk' | 'silentTalk' | 'voiceOnly' | 'character' | 'remake' | 'article'
export type QfInputSource = 'folders' | 'text' | 'links'

/** 视频翻新的后半段：纯配音风格 / 角色主播 / 原视频里的人对口型 */
export type QfRemakeTail = 'voiceOnly' | 'character' | 'lipsync'

export type QfFlow = {
  id: string
  name: string
  scenario: QfScenario
  desc: string
  builtin: boolean
  /** 这条工作流能吃哪几种输入 */
  sources: QfInputSource[]
  /** 视频翻新才有：后半段接哪种画面 */
  tail?: QfRemakeTail
  nodes: QfNode[]
  updatedAt?: number
}

/** 素材在任务里的角色（素材库文件夹里认出来的，任务表里可以改） */
export type QfRoles = {
  /** 主素材：有声口播视频（真人口播）/ 要翻新的原视频 */
  main?: string
  /** 人物画面：无声口播里要对口型的那段人物视频 */
  person?: string
  /** 文稿素材（txt / md / docx 读出来的文字放在任务的 text 里） */
  scriptName?: string
  /** 配乐 */
  music?: string
  broll: string[]
}

/** 一条任务（一条成片）：输入拆出来的 */
export type QfTaskInput = {
  /** Immutable at execution time. Each row may use a different node sequence and settings. */
  flow?: QfFlow
  id: string
  name: string
  /** 素材库一级文件夹 */
  folderId?: string
  /** 文稿 / 选题（文本输入，或文件夹里文稿读出来的字，任务表里可以改） */
  text?: string
  /** 视频链接 */
  link?: string
  roles: QfRoles
  /** 认素材时的提醒（缺主素材、文稿没读到…） */
  notes: string[]
  /** 任务表里取消勾选 = 不跑 */
  enabled: boolean
}

export type QfStepStatus = 'pending' | 'running' | 'done' | 'failed' | 'waiting' | 'skipped'

export type QfStep = {
  status: QfStepStatus
  message?: string
  startedAt?: number
  endedAt?: number
  attempts?: number
}

/** 跑的过程中记下来的东西（存进进度，续跑时接着用） */
export type QfTaskCtx = {
  timelineId?: string
  mainClipId?: string
  correctedAssetId?: string
  voiceClipId?: string
  personClipId?: string
  sourceText?: string
  scriptText?: string
  articleDir?: string
  exportPath?: string
  chatId?: string
  /** 审核点停下时给用户看的东西（文稿全文、抓帧） */
  review?: { title: string; text?: string; images?: string[] }
}

export type QfTask = QfTaskInput & {
  steps: Record<string, QfStep>
  ctx: QfTaskCtx
  status: 'pending' | 'running' | 'done' | 'failed' | 'waiting' | 'stopped'
  error?: string
}

export type QfBatchStatus = 'running' | 'pausing' | 'paused' | 'done' | 'stopped'

export type QfBatch = {
  id: string
  /** 开跑时那一份工作流（跑的过程中改模板不影响这一批） */
  flow: QfFlow
  tasks: QfTask[]
  status: QfBatchStatus
  /** 正在做哪条任务的哪个节点 */
  current?: { taskId: string; nodeId: string }
  startedAt: number
  endedAt?: number
  /** 工程标识（续跑时核对是不是同一个工程） */
  projectKey: string
}

// ── 节点定义 ───────────────────────────────────────────────────────────

const extra = (label = '补充要求'): QfOption => ({ key: 'extra', label, type: 'text', default: '', multiline: true, placeholder: '写给 AI 的话，例如「标题用蓝色」「别用网图」' })

export const LIPSYNC_ENGINES: Array<[string, string]> = [
  ['musetalk', '内置 MuseTalk 1.5（默认，快）'],
  ['latentsync', 'LatentSync 1.6（外部备用，慢、口型更好，要先一键配置）'],
  ['tbdub', 'TBDub（外部备用，画面更自然，要先一键配置）']
]

export const CHARACTERS: Array<[string, string]> = [
  ['orange', '橘子'],
  ['apple', '苹果'],
  ['strawberry', '草莓'],
  ['tomato', '西红柿'],
  ['banana', '香蕉'],
  ['dragonfruit', '火龙果'],
  ['block-female', '方块人（女）'],
  ['block-male', '方块人（男）'],
  ['icecube', 'Blender 方块人（要装 Blender）'],
  ['metahuman', 'MetaHuman 写实数字人（要虚幻引擎）'],
  ['avatar', '头像小窗（卡通）']
]

export const NODE_SPECS: Record<QfNodeKind, QfNodeSpec> = {
  input: {
    kind: 'input',
    label: '输入',
    desc: '这一批要出几条：素材库的一级文件夹一条一个成片，或者一段文字一条、一个链接一条',
    mode: 'program',
    uses: '素材库文件夹（list_asset_folders）',
    checkpoint: false,
    required: true,
    options: [
      {
        key: 'source',
        label: '从哪来',
        type: 'select',
        default: 'folders',
        choices: [
          ['folders', '素材库文件夹（一级文件夹出一条成片）'],
          ['text', '文字（用 --- 分隔，一段一条）'],
          ['links', '视频链接（一行一条）']
        ]
      }
    ]
  },
  import: {
    kind: 'import',
    label: '导入上轨',
    desc: '每条任务建一条同名时间线，主素材放上去',
    mode: 'program',
    uses: 'ensure_timeline、place_asset、set_project_format',
    checkpoint: false,
    required: true,
    options: [
      {
        key: 'aspect',
        label: '画幅（整个工程）',
        type: 'select',
        default: 'keep',
        choices: [
          ['keep', '不改'],
          ['portrait', '竖屏 9:16'],
          ['landscape', '横屏 16:9'],
          ['square', '方形 1:1']
        ]
      }
    ]
  },
  transcribe: {
    kind: 'transcribe',
    label: '转写',
    desc: '把主素材里的话转成带时间的文字，后面剪口误、字幕都靠它',
    mode: 'program',
    uses: 'transcribe_media',
    checkpoint: false,
    options: [{ key: 'force', label: '已经转写过也重新转', type: 'toggle', default: false }]
  },
  terms: {
    kind: 'terms',
    label: '专名纠错',
    desc: '转写老听错的产品名、人名、术语改成正确写法',
    mode: 'program',
    uses: 'term_dictionary',
    checkpoint: false,
    options: [
      {
        key: 'entries',
        label: '词表（一行一条：听错的写法,听错的写法=正确写法）',
        type: 'text',
        default: '',
        multiline: true,
        placeholder: 'go kul,gokul=Grok\n剪映=剪映',
        hint: '仅改本行转写，不写全局词典。留空跳过。剪气口选 AI 辅助时可对照参考文稿。'
      }
    ]
  },
  cleanup: {
    kind: 'cleanup',
    label: '剪口误和气口',
    desc: '删口误重说、剪掉没意义的停顿，把话说顺',
    mode: 'ai',
    uses: 'AI 剪气口与逐字时间校对',
    checkpoint: true,
    options: [
      {
        key: 'level',
        label: '气口剪多紧',
        type: 'select',
        default: 'medium',
        choices: [
          ['tight', '紧（快节奏）'],
          ['medium', '适中'],
          ['long', '只剪长停顿']
        ]
      },
      { key: 'judge', label: '语义判断', type:'select', default:'ai', choices:[['ai','AI 辅助'],['rules','本地规则']] },
      { key: 'keepMs', label: '统一保留（0 按断句）', type:'number', min:0,max:1500,step:50,default:0,unit:'毫秒' },
      { key: 'guardMs', label:'每侧音节保护',type:'number',min:20,max:250,step:5,default:65,unit:'毫秒' },
      { key: 'trimEdges', label:'清理首尾空白',type:'toggle',default:true },
      { key: 'fillers', label:'去掉迟疑语气词',type:'toggle',default:true },
      { key: 'retakes', label: '删口误和重说', type: 'toggle', default: true },
      extra()
    ]
  },
  restructure: {
    kind: 'restructure',
    label: '结构重排',
    desc: '把最抓人的一句提到开头，按需要压短',
    mode: 'ai',
    uses: '技能 koubo-restructure',
    checkpoint: true,
    options: [
      { key: 'hook', label: '最强的一句提到开头', type: 'toggle', default: true },
      { key: 'targetSec', label: '压到多长（0 = 不压）', type: 'number', min: 0, max: 600, step: 5, default: 0, unit: '秒' },
      extra()
    ]
  },
  source: {
    kind: 'source',
    label: '取文字',
    desc: '把视频里说的话取出来：本地视频转写，链接先取字幕、没字幕再转写',
    mode: 'program',
    uses: 'transcribe_media、read_video',
    checkpoint: false,
    options: [{ key: 'maxMinutes', label: '链接没字幕时最多转写前几分钟', type: 'number', min: 5, max: 90, step: 5, default: 30, unit: '分钟' }]
  },
  article: {
    kind: 'article',
    label: '文章重制版',
    desc: '校对原话 → 核对事实 → 按文体重写 → 查重，存成 .docx / .md / .txt',
    mode: 'ai',
    uses: '技能 article-remake（tidy_transcript、verify_facts、check_originality、save_article）',
    checkpoint: true,
    options: [
      {
        key: 'genre',
        label: '文体',
        type: 'select',
        default: 'longform',
        choices: [
          ['longform', '深度长文（公众号、专栏）'],
          ['script', '口播稿（直接拿去配音）'],
          ['news', '资讯稿（新闻体）'],
          ['digest', '精华摘要（要点 + 总结）']
        ]
      },
      { key: 'targetSec', label: '口播稿多长', type: 'number', min: 30, max: 1200, step: 10, default: 90, unit: '秒', when: [{ key: 'genre', is: ['script'] }] },
      { key: 'own', label: '原视频是我自己的（不用写出处）', type: 'toggle', default: false, hint: '关着时文末和参考资料里自动注明原视频的标题、作者、链接' },
      {
        key: 'glossary',
        label: '专名表（一行一个正确写法：人名、产品名、频道名）',
        type: 'text',
        default: '',
        multiline: true,
        placeholder: '剪辑高手9527\nGrok',
        hint: '转写常把专名听成同音字，写在这里校对时按它改'
      },
      { key: 'docx', label: '同时出 .docx', type: 'toggle', default: true },
      extra()
    ]
  },
  script: {
    kind: 'script',
    label: '文稿',
    desc: '定下要配音的那篇稿子：原样用、AI 写、润色，或者从视频改写',
    mode: 'ai',
    uses: '技能 koubo-copy（research_brief、verify_facts、check_originality）',
    checkpoint: true,
    options: [
      {
        key: 'mode',
        label: '怎么来',
        type: 'select',
        default: 'auto',
        choices: [
          ['auto', '自动（给了成稿就原样用，给的是选题就 AI 写）'],
          ['asis', '原样用'],
          ['write', 'AI 写稿（查资料、核对、查重）'],
          ['polish', '润色']
        ]
      },
      { key: 'targetSec', label: '目标时长', type: 'number', min: 15, max: 1200, step: 5, default: 60, unit: '秒', when: [{ key: 'mode', is: ['auto', 'write'] }] },
      {
        key: 'tone',
        label: '语气',
        type: 'select',
        default: 'talk',
        choices: [
          ['talk', '口语、像聊天'],
          ['pro', '专业、干练'],
          ['fun', '轻松、有梗'],
          ['serious', '严肃、克制']
        ],
        when: [{ key: 'mode', is: ['auto', 'write', 'polish'] }]
      },
      { key: 'research', label: '写稿先查资料、核对事实', type: 'toggle', default: true, when: [{ key: 'mode', is: ['auto', 'write'] }] },
      extra()
    ]
  },
  voice: {
    kind: 'voice',
    label: '配音',
    desc: '整篇一次合成配音，放上时间线，顺手铺字幕',
    mode: 'program',
    uses: 'generate_voiceover、clone_voice、list_voices',
    checkpoint: true,
    options: [
      { key: 'voice', label: '音色', type: 'voice', default: '', hint: '空着 = 用默认音色' },
      { key: 'clone', label: '用画面里这个人自己的声音（克隆）', type: 'toggle', default: false, hint: '要一段 10 秒以上的干净录音：人物素材自带的声音，或文件夹里的音频' },
      { key: 'speed', label: '语速', type: 'number', min: 0.7, max: 1.5, step: 0.05, default: 1 },
      { key: 'pitch', label: '音调', type: 'number', min: -6, max: 6, step: 1, default: 0, unit: '半音' },
      {
        key: 'language',
        label: '语言',
        type: 'select',
        default: 'auto',
        choices: [
          ['auto', '按文字自动判断'],
          ['zh', '普通话'],
          ['yue', '粤语'],
          ['en', '英语'],
          ['ja', '日语'],
          ['es', '西班牙语'],
          ['ru', '俄语']
        ]
      },
      { key: 'subtitles', label: '顺手铺字幕', type: 'toggle', default: true }
    ]
  },
  presenterFit: {
    kind: 'presenterFit',
    label: '人物画面铺满配音',
    desc: '人物视频和配音不一样长：短了按设置补长，长了截一段',
    mode: 'program',
    uses: '新功能（FFmpeg 生成一段和配音一样长的人物画面）',
    checkpoint: false,
    options: [
      {
        key: 'mode',
        label: '人物视频比配音短时',
        type: 'select',
        default: 'pingpong',
        choices: [
          ['pingpong', '往返播放（默认，接缝不跳）'],
          ['loop', '循环']
        ]
      }
    ]
  },
  lipsync: {
    kind: 'lipsync',
    label: 'AI 对口型',
    desc: '按配音把画面里人的嘴重新做一遍',
    mode: 'program',
    uses: 'AI 对口型（MuseTalk / LatentSync / TBDub）',
    checkpoint: true,
    options: [
      { key: 'engine', label: '引擎', type: 'select', default: 'musetalk', choices: LIPSYNC_ENGINES },
      {
        key: 'region',
        label: '改哪一块',
        type: 'select',
        default: 'lips',
        choices: [
          ['lips', '只换嘴唇（最自然）'],
          ['mouth', '嘴和周围'],
          ['jaw', '嘴和下巴（张嘴幅度大时）']
        ]
      },
      { key: 'texture', label: '保留皮肤纹理', type: 'toggle', default: true }
    ]
  },
  character: {
    kind: 'character',
    label: '角色出镜',
    desc: '水果角色、方块人或数字人对着镜头说这篇稿子（自带配音和对口型）',
    mode: 'program',
    uses: 'make_character_talk、make_icecube_talk、make_metahuman_talk、make_avatar_host',
    checkpoint: true,
    options: [
      { key: 'character', label: '谁出镜', type: 'select', default: 'orange', choices: CHARACTERS },
      { key: 'voice', label: '音色', type: 'voice', default: '', hint: '空着 = 用默认音色' },
      { key: 'speed', label: '语速', type: 'number', min: 0.7, max: 1.5, step: 0.05, default: 1 },
      {
        key: 'mood',
        label: '情绪',
        type: 'select',
        default: 'cheerful',
        choices: [
          ['cheerful', '开朗'],
          ['calm', '平和'],
          ['serious', '严肃'],
          ['excited', '兴奋']
        ],
        when: [{ key: 'character', is: ['orange', 'apple', 'strawberry', 'tomato', 'banana', 'dragonfruit', 'block-female', 'block-male'] }]
      },
      {
        key: 'shot',
        label: '景别（方块人）',
        type: 'select',
        default: 'upper',
        choices: [
          ['close', '特写'],
          ['upper', '半身'],
          ['full', '全身']
        ],
        when: [{ key: 'character', is: ['block-female', 'block-male'] }]
      },
      {
        key: 'position',
        label: '站在哪边',
        type: 'select',
        default: 'center',
        choices: [
          ['center', '居中'],
          ['left', '左边'],
          ['right', '右边']
        ],
        when: [{ key: 'character', is: ['orange', 'apple', 'strawberry', 'tomato', 'banana', 'dragonfruit', 'block-female', 'block-male'] }]
      }
    ]
  },
  subtitles: {
    kind: 'subtitles',
    label: '字幕',
    desc: '按转写落字幕（风格自带字幕时由风格接管）',
    mode: 'program',
    uses: 'add_subtitles_from_transcript',
    checkpoint: false,
    options: [{ key: 'maxChars', label: '每条最多几个字', type: 'number', min: 5, max: 11, step: 1, default: 11 }]
  },
  broll: {
    kind: 'broll',
    label: '补素材',
    desc: '判断哪几句要配画面，按设置的来源找素材放上去',
    mode: 'ai',
    uses: 'suggest_broll、find_footage、fetch_web_media、generate_asset',
    checkpoint: true,
    options: [
      {
        key: 'source',
        label: '素材从哪来',
        type: 'select',
        default: 'own',
        choices: [
          ['own', '只用文件夹里的'],
          ['web', '文件夹里的 + 联网找'],
          ['gen', '文件夹里的 + 联网找 + AI 生成']
        ]
      },
      {
        key: 'density',
        label: '配多少',
        type: 'select',
        default: 'normal',
        choices: [
          ['few', '少（只配最需要的几句）'],
          ['normal', '适中'],
          ['many', '多（每 5–8 秒一次）']
        ]
      },
      extra()
    ]
  },
  style: {
    kind: 'style',
    label: '剪辑风格',
    desc: '选一种剪辑风格，AI 按这个风格的技能把整条剪成成片',
    mode: 'ai',
    uses: '各技能的剪辑风格（make_…_style）',
    checkpoint: true,
    options: [{ key: 'style', label: '风格', type: 'style', default: '', hint: '空着 = 通用：画面设计 + 包装' }, extra()]
  },
  grade: {
    kind: 'grade',
    label: '调色',
    desc: '整片统一调色：段和段之间的亮度、颜色对齐',
    mode: 'program',
    uses: 'auto_grade',
    checkpoint: false,
    options: [{ key: 'strength', label: '强度', type: 'number', min: 0.3, max: 1, step: 0.05, default: 0.9 }]
  },
  music: {
    kind: 'music',
    label: '配乐',
    desc: '编一段纯器乐配乐铺满整条（音效跟着「设置 → 音效渠道」走）',
    mode: 'program',
    uses: 'add_music_bed',
    checkpoint: false,
    options: [
      {
        key: 'style',
        label: '曲风',
        type: 'select',
        default: 'auto',
        choices: [
          ['auto', '用设置里的默认'],
          ['科技', '科技'],
          ['温暖', '温暖'],
          ['轻快', '轻快'],
          ['电影感', '电影感'],
          ['中国风', '中国风'],
          ['悬疑', '悬疑'],
          ['悲伤', '悲伤']
        ]
      },
      { key: 'volume', label: '音量', type: 'number', min: 0.05, max: 0.8, step: 0.05, default: 0.2 },
      {
        key: 'method',
        label: '编法',
        type: 'select',
        default: 'template',
        choices: [
          ['template', '风格模板（秒出）'],
          ['compose', 'AI 逐音编曲（更贴合，慢）']
        ]
      }
    ]
  },
  cover: {
    kind: 'cover',
    label: '封面',
    desc: '按设置里勾的比例各做一张封面，导出时放在视频旁边',
    mode: 'ai',
    uses: 'auto_cover',
    checkpoint: true,
    options: [extra()]
  },
  review: {
    kind: 'review',
    label: '自检',
    desc: '按交片标准过一遍：必须修的问题自动修，查发布风险',
    mode: 'ai',
    uses: 'review_video、capture_preview、scan_copy_risk',
    checkpoint: true,
    options: [
      {
        key: 'rounds',
        label: '自动修几轮',
        type: 'select',
        default: '1',
        choices: [
          ['1', '1 轮'],
          ['2', '2 轮']
        ]
      },
      { key: 'publish', label: '查发布风险（导流、绝对化用语、医疗金融承诺…）', type: 'toggle', default: true }
    ]
  },
  export: {
    kind: 'export',
    label: '导出',
    desc: '按任务名起名，导出到导出窗口里设的目录',
    mode: 'program',
    uses: 'rename_timeline、export_video',
    checkpoint: false,
    options: [
      {
        key: 'naming',
        label: '文件名',
        type: 'select',
        default: 'indexed',
        choices: [
          ['indexed', '序号-任务名'],
          ['name', '任务名']
        ]
      },
      { key: 'loudness', label: '响度', type: 'number', min: -24, max: -10, step: 1, default: -14, unit: 'LUFS' },
      {
        key: 'encoder',
        label: '编码',
        type: 'select',
        default: 'nvenc',
        choices: [
          ['nvenc', '显卡编码（没有 N 卡自动换）'],
          ['software', '软件编码']
        ]
      }
    ]
  }
}

/** 一个节点的默认设置 */
export function defaultSettings(kind: QfNodeKind): Record<string, QfValue> {
  const out: Record<string, QfValue> = {}
  for (const opt of NODE_SPECS[kind].options) out[opt.key] = opt.default
  return out
}

/** 选项在当前设置下显示不显示 */
export function optionShown(opt: QfOption, settings: Record<string, QfValue>): boolean {
  return (opt.when ?? []).every((cond) => cond.is.includes(settings[cond.key] ?? ''))
}

// ── 内置工作流 ─────────────────────────────────────────────────────────

type NodeSeed = QfNodeKind | [QfNodeKind, Partial<Pick<QfNode, 'enabled' | 'checkpoint'>> & { settings?: Record<string, QfValue> }]

function nodesOf(prefix: string, seeds: NodeSeed[]): QfNode[] {
  return seeds.map((seed, i) => {
    const [kind, over] = typeof seed === 'string' ? [seed, {}] : seed
    return {
      id: `${prefix}-${i + 1}-${kind}`,
      kind,
      enabled: over.enabled ?? true,
      checkpoint: over.checkpoint ?? 'off',
      settings: { ...defaultSettings(kind), ...(over.settings ?? {}) }
    }
  })
}

/** 真人口播 / 无声口播 / 角色主播 / 无真人共用的后半段 */
const finish: NodeSeed[] = ['grade', 'music', 'cover', 'review', 'export']
const finishNoGrade: NodeSeed[] = ['music', 'cover', 'review', 'export']
const scriptNode: NodeSeed = ['script', { checkpoint: 'all' }]

/** 视频翻新的后半段（三选一） */
export function remakeTail(tail: QfRemakeTail): NodeSeed[] {
  if (tail === 'character') return ['character', 'style', ...finishNoGrade]
  if (tail === 'lipsync') return ['import', 'voice', 'presenterFit', 'lipsync', ['broll', { enabled: false }], 'style', ...finish]
  return ['voice', ['broll', { enabled: false }], 'style', ...finishNoGrade]
}

export const REMAKE_TAILS: Array<[QfRemakeTail, string]> = [
  ['voiceOnly', '无真人：配音 + 纯配音风格'],
  ['character', '角色主播：水果 / 方块人 / 数字人出镜'],
  ['lipsync', '原视频里的人对口型（只能用你自己的视频）']
]

export function buildFlow(scenario: QfScenario, tail: QfRemakeTail = 'voiceOnly'): QfFlow {
  const base = (id: string, name: string, desc: string, sources: QfInputSource[], seeds: NodeSeed[]): QfFlow => ({
    id,
    name,
    scenario,
    desc,
    builtin: true,
    sources,
    nodes: nodesOf(id, [['input', { settings: { source: sources[0] } }], ...seeds])
  })
  switch (scenario) {
    case 'talk':
      return base('qf-talk', '真人口播', '自己录的口播、课程、访谈：剪口误和气口 → 字幕 → 补素材 → 剪辑风格 → 调色、配乐、封面 → 自检导出', ['folders'], [
        'import',
        'transcribe',
        'terms',
        'cleanup',
        ['restructure', { enabled: false }],
        'subtitles',
        'broll',
        'style',
        ...finish
      ])
    case 'silentTalk':
      return base('qf-silent', '真人无声口播（AI 对口型）', '有人物画面、没录音：文稿 → 配音 → 人物画面铺满配音 → AI 对口型 → 剪辑风格 → 自检导出', ['folders'], [
        'import',
        scriptNode,
        'voice',
        'presenterFit',
        'lipsync',
        'broll',
        'style',
        ...finish
      ])
    case 'voiceOnly':
      return base('qf-voice', '无真人口播', '只有旁白：文稿 → 配音 → 纯配音能用的剪辑风格（说话的鱼、MG、图文片…）→ 配乐、封面 → 自检导出', ['text', 'folders'], [
        'import',
        scriptNode,
        'voice',
        ['broll', { enabled: false }],
        'style',
        ...finishNoGrade
      ])
    case 'character':
      return base('qf-character', '角色主播', '不露脸但要有人讲：文稿 → 水果 / 方块人 / 数字人出镜 → 剪辑风格 → 配乐、封面 → 自检导出', ['text', 'folders'], [
        'import',
        scriptNode,
        'character',
        'style',
        ...finishNoGrade
      ])
    case 'remake': {
      const flow = base('qf-remake', '视频翻新', '旧视频或别人的视频：取文字 → 文章重制版改成口播稿 → 接无真人 / 角色主播 / 对口型出新视频', ['links', 'folders'], [
        'import',
        'source',
        ['article', { checkpoint: 'all', settings: { genre: 'script' } }],
        ...remakeTail(tail)
      ])
      // 对口型那条后半段自己带了「导入上轨」：前面那个去掉
      if (tail === 'lipsync') flow.nodes = flow.nodes.filter((n, i) => !(n.kind === 'import' && i === 1))
      return { ...flow, tail, nodes: flow.nodes.map((n, i) => ({ ...n, id: `qf-remake-${i + 1}-${n.kind}` })) }
    }
    case 'article':
      return base('qf-article', '视频转文章', '只出文章：取文字 → 校对 → 核对事实 → 按文体重写 → 查重，存成 .docx / .md / .txt', ['links', 'folders'], [
        'source',
        ['article', { checkpoint: 'all' }]
      ])
  }
}

export const BUILTIN_SCENARIOS: QfScenario[] = ['talk', 'silentTalk', 'voiceOnly', 'character', 'remake', 'article']
export const BUILTIN_FLOWS: QfFlow[] = BUILTIN_SCENARIOS.map((s) => buildFlow(s))

/**
 * 节点顺序规则（窗口里拦住不合理的接法）：返回问题，空 = 合理。
 * 只查会让后面跑不下去的：输入第一个、导出最后一个、配音在文稿后面、对口型前面有配音和人物画面、风格前面有声音。
 */
export function flowProblems(flow: QfFlow): string[] {
  const on = flow.nodes.filter((n) => n.enabled)
  const at = (k: QfNodeKind): number => on.findIndex((n) => n.kind === k)
  const has = (k: QfNodeKind): boolean => at(k) >= 0
  const out: string[] = []
  if (flow.nodes[0]?.kind !== 'input') out.push('第一个节点必须是「输入」')
  const ex = at('export')
  if (ex >= 0 && ex !== on.length - 1) out.push('「导出」要放在最后')
  if (has('voice') && has('script') && at('voice') < at('script')) out.push('「配音」要放在「文稿」后面')
  if (has('voice') && has('article') && at('voice') < at('article')) out.push('「配音」要放在「文章重制版」后面')
  if (has('lipsync') && !has('voice')) out.push('「AI 对口型」前面要有「配音」')
  if (has('lipsync') && has('voice') && at('lipsync') < at('voice')) out.push('「AI 对口型」要放在「配音」后面')
  if (has('presenterFit') && has('lipsync') && at('presenterFit') > at('lipsync')) out.push('「人物画面铺满配音」要放在「AI 对口型」前面')
  if (has('cleanup') && !has('transcribe')) out.push('「剪口误和气口」前面要有「转写」')
  if (has('cleanup') && has('transcribe') && at('cleanup') < at('transcribe')) out.push('「剪口误和气口」要放在「转写」后面')
  if (has('article') && !has('source')) out.push('「文章重制版」前面要有「取文字」')
  if (has('voice') && has('character')) out.push('「角色出镜」自己会配音，和「配音」只留一个')
  const voiced = has('voice') || has('character') || has('transcribe')
  if (has('style') && !voiced && flow.scenario !== 'article') out.push('「剪辑风格」前面要有声音：「转写」（真人原声）、「配音」或「角色出镜」')
  return out
}

/** 工作流里第一个给出主画面的节点：决定风格节点只列哪类风格 */
export function flowMainKind(flow: QfFlow): 'person' | 'voice' {
  const on = flow.nodes.filter((n) => n.enabled)
  if (on.some((n) => n.kind === 'character' || n.kind === 'lipsync' || n.kind === 'transcribe')) return 'person'
  return 'voice'
}

// ── 窗口 ↔ 主窗口 ──────────────────────────────────────────────────────

/** 素材库一级文件夹（窗口里勾选用） */
export type QfFolderInfo = { id: string; name: string; videos: number; audios: number; images: number; docs: number; voiced: number }
export type QfVoiceInfo = { code: string; name: string; engine: string; tags: string[]; ready: boolean }

export type QfMediaInfo = { id: string; name: string; kind: 'video' | 'audio'; durationSec: number; hasAudio: boolean }
export type QfWindowState = {
  media?: QfMediaInfo[]
  projectEpoch?: number
  /** 实验功能开着没有（关了窗口里只显示提示） */
  enabled: boolean
  flows: QfFlow[]
  folders: QfFolderInfo[]
  voices: QfVoiceInfo[]
  defaultVoice?: string
  /** 输入拆出来的任务（等用户确认） */
  draft?: { flowId: string; tasks: QfTaskInput[]; estimate: string[]; requestId?: string }
  batch?: QfBatch
  /** AI 对话现在用的模型（AI 步骤用它） */
  model: string
  /** 导出目录（导出节点显示） */
  exportDir?: string
  message?: string
}

export type QfAction =
  | { kind: 'saveFlow'; flow: QfFlow }
  | { kind: 'deleteFlow'; flowId: string }
  | { kind: 'plan'; flowId: string; source: QfInputSource; folderIds?: string[]; text?: string; links?: string }
  | { kind: 'start' | 'editRows'; flowId: string; tasks: QfTaskInput[]; projectEpoch?: number }
  | { kind: 'importVideos'; flowId: string }
  | { kind: 'pause' }
  | { kind: 'resume' }
  | { kind: 'stop' }
  | { kind: 'retryFailed' }
  | { kind: 'confirm'; taskId: string; nodeId: string; text?: string; redo?: string }
  | { kind: 'reveal'; taskId: string }
  | { kind: 'clearBatch' }
  | { kind: 'refresh' }

// ── 校验（主进程转发前、主窗口执行前都过一遍） ──────────────────────────

const KINDS = new Set<QfNodeKind>(Object.keys(NODE_SPECS) as QfNodeKind[])
const SCENARIOS = new Set<QfScenario>(BUILTIN_SCENARIOS)
const SOURCES = new Set<QfInputSource>(['folders', 'text', 'links'])
const ID_RE = /^[\w.-]{1,80}$/
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '')
const MAX_TEXT = 60_000
const MAX_TASKS = 200

function cleanValue(opt: QfOption | undefined, raw: unknown): QfValue | undefined {
  if (!opt) return undefined
  if (opt.type === 'toggle') return typeof raw === 'boolean' ? raw : opt.default
  if (opt.type === 'number') {
    const n = typeof raw === 'number' && Number.isFinite(raw) ? raw : opt.default
    return Math.min(opt.max, Math.max(opt.min, n))
  }
  if (opt.type === 'select') return typeof raw === 'string' && opt.choices.some(([v]) => v === raw) ? raw : opt.default
  return str(raw, opt.type === 'text' ? 4000 : 200)
}

export function sanitizeFlow(raw: unknown): QfFlow | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const id = str(r.id, 80)
  if (!ID_RE.test(id) || !SCENARIOS.has(r.scenario as QfScenario) || !Array.isArray(r.nodes)) return null
  const nodes: QfNode[] = []
  for (const item of r.nodes.slice(0, 40)) {
    if (!item || typeof item !== 'object') continue
    const n = item as Record<string, unknown>
    const kind = n.kind as QfNodeKind
    if (!KINDS.has(kind) || !ID_RE.test(str(n.id, 80))) continue
    const spec = NODE_SPECS[kind]
    const settings = defaultSettings(kind)
    const given = n.settings && typeof n.settings === 'object' ? (n.settings as Record<string, unknown>) : {}
    for (const opt of spec.options) {
      const v = cleanValue(opt, given[opt.key])
      if (v !== undefined) settings[opt.key] = v
    }
    const cp = n.checkpoint === 'first' || n.checkpoint === 'all' ? n.checkpoint : 'off'
    nodes.push({ id: str(n.id, 80), kind, enabled: spec.required ? true : n.enabled !== false, checkpoint: spec.checkpoint ? cp : 'off', settings })
  }
  if (!nodes.length || new Set(nodes.map(n => n.id)).size !== nodes.length || r.nodes.length > 40) return null
  const sources = Array.isArray(r.sources) ? (r.sources.filter((s) => SOURCES.has(s as QfInputSource)) as QfInputSource[]) : []
  const tail = r.tail === 'character' || r.tail === 'lipsync' || r.tail === 'voiceOnly' ? r.tail : undefined
  return {
    id,
    name: str(r.name, 60).trim() || '我的工作流',
    scenario: r.scenario as QfScenario,
    desc: str(r.desc, 300),
    builtin: false,
    sources: sources.length ? sources : ['folders'],
    ...(tail ? { tail } : {}),
    nodes,
    updatedAt: Date.now()
  }
}

function sanitizeTask(raw: unknown): QfTaskInput | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const id = str(r.id, 80)
  if (!ID_RE.test(id)) return null
  const flow = r.flow === undefined ? undefined : sanitizeFlow(r.flow)
  if (r.flow !== undefined && !flow) return null
  const roles = r.roles && typeof r.roles === 'object' ? (r.roles as Record<string, unknown>) : {}
  const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && ID_RE.test(x)).slice(0, 100) as string[] : [])
  const one = (v: unknown): string | undefined => (typeof v === 'string' && ID_RE.test(v) ? v : undefined)
  return {
    id,
    name: str(r.name, 60).trim() || '未命名',
    ...(flow ? { flow } : {}),
    ...(one(r.folderId) ? { folderId: one(r.folderId) } : {}),
    ...(typeof r.text === 'string' ? { text: r.text.slice(0, MAX_TEXT) } : {}),
    ...(typeof r.link === 'string' && /^https?:\/\//i.test(r.link) ? { link: r.link.slice(0, 2000) } : {}),
    roles: {
      ...(one(roles.main) ? { main: one(roles.main) } : {}),
      ...(one(roles.person) ? { person: one(roles.person) } : {}),
      ...(typeof roles.scriptName === 'string' ? { scriptName: roles.scriptName.slice(0, 200) } : {}),
      ...(one(roles.music) ? { music: one(roles.music) } : {}),
      broll: ids(roles.broll)
    },
    notes: Array.isArray(r.notes) ? r.notes.filter((x) => typeof x === 'string').slice(0, 10).map((x) => String(x).slice(0, 300)) : [],
    enabled: r.enabled !== false
  }
}

/** 窗口发来的动作：形状不对返回 null（不转发、不执行） */
export function sanitizeQfAction(raw: unknown): QfAction | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  switch (r.kind) {
    case 'saveFlow': {
      const flow = sanitizeFlow(r.flow)
      return flow ? { kind: 'saveFlow', flow } : null
    }
    case 'deleteFlow':
    case 'reveal':
      if (r.kind === 'deleteFlow') return ID_RE.test(str(r.flowId, 80)) ? { kind: 'deleteFlow', flowId: str(r.flowId, 80) } : null
      return ID_RE.test(str(r.taskId, 80)) ? { kind: 'reveal', taskId: str(r.taskId, 80) } : null
    case 'plan': {
      if (!ID_RE.test(str(r.flowId, 80)) || !SOURCES.has(r.source as QfInputSource)) return null
      const folderIds = Array.isArray(r.folderIds) ? (r.folderIds.filter((x) => typeof x === 'string' && ID_RE.test(x)).slice(0, MAX_TASKS) as string[]) : undefined
      return { kind: 'plan', flowId: str(r.flowId, 80), source: r.source as QfInputSource, ...(folderIds ? { folderIds } : {}), text: str(r.text, MAX_TEXT * 4), links: str(r.links, 40_000) }
    }
    case 'importVideos':
      return ID_RE.test(str(r.flowId, 80)) ? { kind: 'importVideos', flowId: str(r.flowId, 80) } : null
    case 'editRows':
    case 'start': {
      if (!ID_RE.test(str(r.flowId, 80)) || !Array.isArray(r.tasks) || r.tasks.length > MAX_TASKS) return null
      const tasks = r.tasks.map(sanitizeTask).filter((t): t is QfTaskInput => Boolean(t))
      if (tasks.length !== r.tasks.length || new Set(tasks.map(t => t.id)).size !== tasks.length) return null
      const projectEpoch = typeof r.projectEpoch === 'number' ? r.projectEpoch : undefined
      return tasks.length || r.kind === 'editRows' ? { kind: r.kind, flowId: str(r.flowId, 80), tasks, projectEpoch } : null
    }
    case 'confirm': {
      if (!ID_RE.test(str(r.taskId, 80)) || !ID_RE.test(str(r.nodeId, 80))) return null
      return {
        kind: 'confirm',
        taskId: str(r.taskId, 80),
        nodeId: str(r.nodeId, 80),
        ...(typeof r.text === 'string' ? { text: r.text.slice(0, MAX_TEXT) } : {}),
        ...(typeof r.redo === 'string' && r.redo.trim() ? { redo: r.redo.trim().slice(0, 4000) } : {})
      }
    }
    case 'pause':
    case 'resume':
    case 'stop':
    case 'retryFailed':
    case 'clearBatch':
    case 'refresh':
      return { kind: r.kind }
    default:
      return null
  }
}
