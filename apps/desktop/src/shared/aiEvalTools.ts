import { AI_CLIENTS } from './aiClients'

const contestant = {
  type: 'object',
  properties: {
    provider: { type: 'string', description: '厂商（豆包 / DeepSeek / 通义千问 / Kimi …）' },
    model: { type: 'string', description: '模型名（以客户端里显示的为准）' },
    client: { type: 'string', description: 'doubao-desktop（豆包电脑版）/ builtin（软件内置对话）/ 其它' },
    result: { type: 'string', description: '它剪出来的成片（文件路径；evalDir 里的可以写相对路径）' },
    editorRec: { type: 'string', description: '剪辑过程中剪辑高手9527 的录屏（工具压成延时）' },
    clientRec: { type: 'string', description: '剪辑过程中 AI 客户端的录屏（工具压成延时）' },
    timelineRec: { type: 'string', description: '剪完后时间线回放录屏（record_timeline 同步模式录的）' },
    timelineOffsetSec: { type: 'number', description: '时间线回放录屏的第几秒是成片 0 秒' },
    time: { type: 'string', description: '总用时（「6 分 12 秒」），或给 timeSec' },
    timeSec: { type: 'number' },
    calls: { type: 'number', description: '调用工具次数' },
    tokens: { type: 'string', description: 'token 数；拿不到不填（显示「免费」）' },
    cost: { type: 'string', description: '费用；拿不到不填（显示「免费」）' },
    asks: { type: 'number', description: '中途被追问 / 停下来问的次数' },
    params: { type: 'string', description: '参数量（没公开写「未公开」）' },
    priceIn: { type: 'string', description: '输入价格（每百万 tokens，带单位）' },
    priceOut: { type: 'string', description: '输出价格（每百万 tokens，带单位）' },
    ctx: { type: 'string', description: '上下文长度' },
    rank: { type: 'string', description: '排行（「第 12 名」/ 未收录）' },
    logo: { type: 'string', description: '厂商 logo 图片（不给用随包的厂商 logo，认不出的画首字圆标）' },
    shot: { type: 'string', description: '排行榜截图（不给就去榜上截，fetchBoard:false 不截）' }
  },
  // 有 evalDir 时只要 model：按模型名对上测评目录里那一位，写了的字段盖上去
  required: ['model']
} as const

export const LIPSYNC_TALK_TOOL_DEF = {
  name: 'make_lipsync_talk',
  description:
    '**一键 AI 对口型**：给一篇稿子和一段人物视频（正脸、嘴部清楚，不说话的也行），新建一条时间线：整篇配音 → 人物视频铺满配音长度（短了来回放）→ AI 对口型（默认 MuseTalk，第一次用会下约 1 GB 模型）→ 换上时间线；' +
    '另外合成一条「画面 + 配音」的 MP4 进素材库（带逐字时间），AI 剪辑大测评的 hostVideo 直接用它。几分钟一条，先 dryRun 看估计时长。',
  parameters: {
    type: 'object',
    properties: {
      script: { type: 'string', description: '稿子全文（【分镜 x】标记会去掉不念）' },
      person: { type: 'string', description: '人物视频（素材 id 或文件路径）' },
      voice: { type: 'string', description: '配音音色（同 generate_voiceover）' },
      speed: { type: 'number' },
      engine: { type: 'string', enum: ['musetalk', 'latentsync', 'tbdub'], description: '对口型引擎，默认 musetalk' },
      region: { type: 'string', description: '改哪一块：lips 嘴唇（默认）/ mouth 嘴部 / face 下半脸' },
      extend: { type: 'string', enum: ['pingpong', 'loop'], description: '人物视频比配音短时：来回放（默认）/ 循环' },
      subtitles: { type: 'boolean', description: '顺手铺字幕（默认 true）' },
      name: { type: 'string' },
      dryRun: { type: 'boolean' }
    },
    required: ['script', 'person']
  }
}

export const LEADERBOARD_TOOL_DEF = {
  name: 'capture_leaderboard',
  description:
    '**排行榜截图**（AI 剪辑大测评的模型资料卡用）：在隐藏的浏览器窗口打开排行榜，找到这个模型那一行、高亮、截表头附近那一块，读出名次、分数（和上下文长度，榜上有的话）。' +
    '不给 url 时先开 Arena 文本榜（原 LMArena），它要人机验证就自动换 Artificial Analysis 的模型榜；返回的 board 是实际截到的榜名，填进测评目录的 board（资料卡照它写）。' +
    '榜上没有就返回「未收录」（换 url 用 SuperCLUE 的榜单页再试，或者资料卡写「未收录」）；给了 url 而那个网站要人机验证时返回 blocked。返回 path 填进 contestants 的 shot、rank 填 rank、ctx 没填的话填上。',
  parameters: {
    type: 'object',
    properties: {
      model: { type: 'string', description: '模型名（榜上的写法，如 deepseek-v4-pro）' },
      aliases: { type: 'array', items: { type: 'string' }, description: '别的写法（中文名、带版本号的全称）' },
      url: { type: 'string', description: '榜单页地址（不给：先 https://lmarena.ai/leaderboard/text，被拦换 https://artificialanalysis.ai/leaderboards/models）' }
    },
    required: ['model']
  }
}

export const MODEL_CARD_TOOL_DEF = {
  name: 'fetch_model_card',
  description:
    '**模型资料联网取数**（AI 剪辑大测评的资料卡用）：在隐藏的浏览器窗口打开这家厂商的官方价格页（DeepSeek 开放平台、火山方舟、阿里云百炼、Kimi、智谱、MiniMax），读出输入价、输出价（元 / 百万 tokens）和上下文长度。' +
    '分档计价写第一档加「起」，分时段（空闲 / 高峰）写「1–2 元」。厂商自己的页面找不到时再找火山方舟的价格页；上下文还没有时查 OpenRouter 的公开模型表。' +
    'make_glasses_ball_style2 落地时没填价格的模型会自动调它（fetchCards:false 不调）。返回的 priceIn / priceOut / ctx 填进 contestants，source 和 date 写进资料来源。',
  parameters: {
    type: 'object',
    properties: {
      provider: { type: 'string', description: '厂商（豆包 / DeepSeek / 通义千问 / Kimi / 智谱 / MiniMax）' },
      model: { type: 'string', description: '模型名（如「豆包 2.1 Lite」「DeepSeek V4.1 Flash」）' },
      aliases: { type: 'array', items: { type: 'string' }, description: '价格页上的写法（如 Doubao-Seed-2.1-lite）' },
      url: { type: 'string', description: '指定价格页（不给按厂商找）' }
    },
    required: ['model']
  }
}

/** 黑框眼镜球 风格2「AI 剪辑大测评」（画面是眼镜球的白色办公室 3D合成；编排在 renderer/src/lib/glassesEvalTools.ts） */
export const GLASSES_S2_TOOL_DEF = {
  name: 'make_glasses_ball_style2',
  description:
    '**黑框眼镜球 · 风格2「AI 剪辑大测评」**（先读 glasses-ball ref style2）：几个 AI 用剪辑高手9527 剪同一段素材，眼镜球（默认叫小讲师，hostName 可改）在白色办公室里主持测评，一整条是一个 3D合成（WebGL2）。' +
    '左边立式竖屏放原片 / 成片 / 排行截图，笔记本放剪辑过程录屏；3D 标题、工具卡、奖牌、选手卡、头顶评分牌、数据柱、领奖台 + 奖杯按分镜弹出。' +
    '分镜：开场 → 看点 → 工具 → 选手登场 → 每位介绍 → 规则 → 原片 → 提示词 → 每位（剪辑过程 → 成片原声 → 眼镜球点评打分）→ 数据小结 → 轮流回看 → 颁奖 → 结尾。' +
    '通过 evalDir 或 contestants 提供素材；**眼镜球带主观点评**：reviews 给每位的分数和点评，要先看过成片再写（dryRun 返回成片路径，import_media 后用 extract_clip_frames / inspect_assets 看）。新建一条时间线，做完直接打开 3D合成；先 dryRun。',
  parameters: {
    type: 'object',
    properties: {
      evalDir: { type: 'string', description: '测评目录（里面有 contestants.json）；auto 时采集结果写在这里' },
      auto: { type: 'boolean', description: 'true = 一条龙（先自动操作豆包电脑版剪，再做测评片；要开「鼠标键盘操控」实验功能）' },
      timeoutMin: { type: 'number', description: 'auto：每个模型最多等几分钟（默认 40）' },
      client: { type: 'string', enum: AI_CLIENTS.map((c) => c.id), description: 'auto：参赛客户端（默认 doubao-desktop）' },
      contestants: { type: 'array', items: contestant, description: '参赛模型（1–8 个），同 make_glasses_ball_style2；和 evalDir 一起给时按模型名合并' },
      hostName: { type: 'string', description: '主持人的名字（默认「小讲师」）：自动写的稿子里自我介绍、竖屏上的「××打分」「××的排名」都用它' },
      reviews: {
        type: 'array',
        description: '眼镜球的主观打分（落地必须给，每位一条，按模型名或顺序对上）：看过成片再写',
        items: {
          type: 'object',
          properties: {
            model: { type: 'string', description: '参赛模型名' },
            score: { type: 'number', description: '0–10 分' },
            verdict: { type: 'string', description: '评分牌上的一句话（12 字内，如「包装满分，节奏稍慢」）' },
            good: { type: 'array', items: { type: 'string' }, description: '优点（1–3 条，念出来、竖屏上也写）' },
            bad: { type: 'array', items: { type: 'string' }, description: '不足（1–3 条）' },
            say: { type: 'string', description: '自己写的点评稿（不给按分数 + 优点 + 不足拼）' }
          },
          required: ['score']
        }
      },
      source: { type: 'object', properties: { path: { type: 'string' }, topic: { type: 'string', description: '主题（一句话）' }, aspect: { type: 'string' } }, description: '原片' },
      prompt: { type: 'string', description: '发给每个模型的提示词' },
      board: { type: 'string', description: '排行榜名称' },
      tools: {
        type: 'array',
        description: '两张工具卡（不给用默认：剪辑高手9527 + AI 客户端）',
        items: { type: 'object', properties: { name: { type: 'string' }, desc: { type: 'string' }, points: { type: 'array', items: { type: 'string' } }, icon: { type: 'string' } } }
      },
      script: { type: 'string', description: '测评稿：按【开场】【看点】【工具】【选手】【介绍 · 第 n 位】【规则】【原片】【提示词】【剪辑 · 第 n 位】【点评 · 第 n 位】【小结】【颁奖】【结尾】分段；不给按数据和 reviews 自动写' },
      title: { type: 'string', description: '片名（3D 标题横幅和竖屏上的字，默认「AI 剪辑大测评」）' },
      name: { type: 'string', description: '时间线名字' },
      aspect: { type: 'string', enum: ['3:4', '9:16', '16:9', '1:1', '4:3'], description: '画幅，默认 3:4' },
      voice: { type: 'string', description: '配音音色（同 generate_voiceover）' },
      engine: { type: 'string' },
      speed: { type: 'number' },
      playSec: { type: 'number', description: '原片放几秒原声（默认 12）' },
      turnSec: { type: 'number', description: '轮流回看每条放几秒原声（默认 5）' },
      accent: { type: 'string', description: '强调色 #rrggbb' },
      music: { description: '配乐（描述或文件路径；false = 不要）' },
      musicVolume: { type: 'number' },
      subtitles: { type: 'boolean', description: 'false = 不要字幕' },
      fetchCards: { type: 'boolean', description: '没填价格的去官方价格页取（默认 true）' },
      fetchBoard: { type: 'boolean', description: '没给排行截图的去榜上截（默认 true）' },
      open: { type: 'boolean', description: 'false = 做完留在剪辑页（默认直接打开 3D合成）' },
      enable3d: { type: 'boolean', description: '3D合成（实验功能）没开时，用户同意后传 true 帮他打开' },
      dryRun: { type: 'boolean', description: 'true = 只看方案（分镜时间、估计总长、成片路径），工程不动' }
    }
  }
}

export const AI_EVAL_RUN_TOOL = 'ai_eval_run'

export const AI_EVAL_RUN_TOOL_DEF = {
  name: AI_EVAL_RUN_TOOL,
  description:
    '**AI 剪辑测评采集器**：对每个参赛模型依次新建空工程、导入原片，自动操作豆包电脑版（新开工作任务、在模型菜单里切到这个模型、粘贴提示词发送），' +
    '全程录剪辑高手9527 和豆包两路屏，盯着它调工具和豆包界面：导出成功、豆包停下来（看不出界面状态时按 45 秒没新调用）算剪完；没导出就停下来了 / 90 秒没动静，自动回一句「按你推荐的做法直接继续」（最多 3 次，次数记下来）；' +
    '豆包要在本机跑终端命令、删文件时默认替用户点「拒绝」；超时算没剪完，超时或收尾时豆包还在干活会点停止键，免得改到下一位的工程。' +
    '每个剪完存工程、回放录一遍时间线，结果写进 runDir\\contestants.json，之后 make_glasses_ball_style2({ evalDir: runDir })。' +
    '**要「设置 → 实验功能 → 鼠标键盘操控（AI 对话）」开着；会占用键盘鼠标、要几分钟到几十分钟一个**：调用前跟用户说一声。豆包电脑版没开会自动打开（要已经登录）；开跑前自动检查连接器 kb-clip-open，启动失败会去豆包设置里点「重新启动」；' +
    '进度在软件右下角的测评进度面板，用户随时可以点「停止」或按 Ctrl+Alt+Q。参赛客户端走驱动，现在只有豆包电脑版（client 里其他的是计划中）。',
  parameters: {
    type: 'object',
    properties: {
      runDir: { type: 'string', description: '测评目录（完整路径；没有会新建）' },
      source: { type: 'object', properties: { path: { type: 'string' }, topic: { type: 'string' } }, required: ['path'], description: '原片' },
      prompt: { type: 'string', description: '发给每个模型的提示词（不给用默认的「剪成 60 秒竖屏短视频」那句）' },
      contestants: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            provider: { type: 'string' },
            model: { type: 'string', description: '豆包模型菜单里的名字开头，如「豆包 2.1 Pro」「DeepSeek V4 Pro」「Kimi K3.1 Pro」' },
            prompt: { type: 'string', description: '这一位自己的提示词（同一个模型比「用不用剪辑风格」时用）；不给用大家共用的 prompt' },
            logo: { type: 'string' }
          },
          required: ['model']
        },
        description: '参赛模型（豆包电脑版里切换）'
      },
      client: { type: 'string', enum: AI_CLIENTS.map((c) => c.id), description: `参赛客户端（默认 doubao-desktop）。现在能用的：${AI_CLIENTS.filter((c) => c.ready).map((c) => `${c.id} ${c.label}`).join('、')}；计划中：${AI_CLIENTS.filter((c) => !c.ready).map((c) => c.label).join('、')}` },
      clientExe: { type: 'string', description: '客户端没开时用这个 exe 打开（不给自己找：正在跑的进程、卸载信息、常见位置）' },
      autoLaunch: { type: 'boolean', description: '客户端没开时自动打开（默认 true）' },
      connectorName: { type: 'string', description: '客户端里剪辑高手9527 连接器的名字（默认 kb-clip-open）：开跑前检查它连没连上，启动失败自动重新启动' },
      recordAudio: { type: 'boolean', description: '录屏配上系统声音（默认 true，Windows；会录进这段时间电脑上放的所有声音）' },
      timeoutMin: { type: 'number', description: '每个最多等几分钟（默认 40）' },
      autoReply: { type: 'boolean', description: '它停下来问时自动回复（默认 true）' },
      replyText: { type: 'string' },
      permission: { type: 'string', enum: ['deny', 'wait'], description: '豆包请求本机操作（终端命令、删文件）时：deny 替用户拒绝（默认）；wait 等用户自己点' },
      skipDone: { type: 'boolean', description: '已经有成片的跳过（重跑没跑完的那几个）' },
      recordTimeline: { type: 'boolean', description: '剪完回放录时间线（默认 true）' }
    },
    required: ['runDir', 'source', 'contestants']
  }
}
