/**
 * 「病毒式图文片」（viral reels / documentary collage）的风格知识与手法目录。横屏、竖屏都能剪，跟着工程的画幅走。
 *
 * ## 这是什么风格
 *
 * 参考样本是用户给的四条片子（`参考/视频风格/`，碰巧都是竖屏；风格本身不限画幅）：How to Create VIRAL REELS（巴菲特）、
 * Michelin doubled sales、NVIDIA just challenged the interface、How to Edit VIRAL REELS
 * Animations in After Effects（黄仁勋 200 亿）。都是 After Effects 做的「图文混剪」：
 * **画面上没有一个真人在对镜头说话**，整片由「底（单色 / 实拍去色 / 俯拍道具）+ 抠像剪贴素材 +
 * 逐词大字 + 强调色块」四层拼出来，靠逐词卡拍和每 2–4 秒换一次底撑住节奏。
 *
 * 和本软件原有的「画面设计」（visualEditPlan.ts）是两种东西，别混：
 * - 画面设计解决「一条口播人脸从头讲到尾太单调」——主角是人，素材是配角；
 * - 这套风格里**没有主角人脸**，人物也是被抠出来的一个剪贴元素。所以它不走「留人脸 / 推近 /
 *   分屏 / 圆头像」那套，而是走「换底 → 摆剪贴 → 逐词上字 → 高亮强调」。
 *
 * ## 逐帧量出来的时间参数（全片 30fps，下面的帧数都是实测，不是估的）
 *
 * | 动作 | 实测 | 折成秒 |
 * | --- | --- | --- |
 * | 逐词 blur-in 落定（SELL HARDER） | 5 帧 | 0.17 |
 * | 马克笔红块从词尾擦到词首 | 10 帧 | 0.33 |
 * | 抠像人像从底部 blur + rise + scale 到位 | 14 帧 | 0.47 |
 * | 一句话整体左移出 ↔ 下一句从右 blur-in 交叉 | 8 帧 | 0.27 |
 * | 大号数字逐字符出现（2008） | 每字 2 帧 | 0.07/字 |
 * | 底衬黑条从左长满 | 4 帧 | 0.13 |
 * | 一个「底」活多久（换场景的间隔） | 60–120 帧 | 2–4 |
 *
 * 另外两条贯穿全片、但不构成「事件」的：垫底大字一直在极慢地放大 + 上移 + 变淡（视差），
 * 底图一直在极慢地推近（1.00 → 1.035 左右）。没有这两条，静帧看着就是张海报而不是视频。
 *
 * ## 为什么要在 TS 侧写这一份
 *
 * 模型需要在**调用工具之前**知道：这套风格由哪些手法组成、每个手法落地要用哪个效果 id、
 * 一处该给多少秒。效果 id 散在 preview-engine 的十几个文件里，描述也是面向「单个效果」的，
 * 拼不出一套风格。所以这里只做两件事：把手法和效果 id 绑起来、把实测时间写进手册。
 * 不含任何工程操作（规划在 renderer/src/lib/reelStylePlan.ts，落地在 reelStyleTools.ts）。
 *
 * 加手法时：`REEL_MOVES` 里的 `fx` 必须是真实存在的效果 id（自检 tmp-audit/reel-style-check.cjs
 * 会拿 EFFECT_ASSETS 比对，写错就报错）—— 写了不存在的 id，模型照着调 add_effect 会原地失败。
 */

// ── 视觉基调 ────────────────────────────────────────────────────────

export type ReelLook = {
  key: string
  name: string
  /** 一句话：什么题材用它 */
  use: string
  /** 底是什么 */
  base: string
  /** 强调色（十六进制，落地时填进效果的 color 参数） */
  accent: string
  /** 底色 */
  bg: string
  /** 字色 */
  ink: string
  /** 要不要把素材去色（这套风格的招牌：底去成黑白，只留强调色） */
  mono: boolean
  /** 这一基调标志性的几个手法（REEL_MOVES 的 key） */
  signature: string[]
}

/**
 * 六套基调。前四套一条样本一套，后两套是样本里反复出现、但不占整片的变体。
 * `accent` 都只有**一个**颜色 —— 这套风格的克制全在这里：底是黑白的，全片只有一种彩色。
 */
export const REEL_LOOKS: readonly ReelLook[] = [
  {
    key: 'inkDoc',
    name: '纪录黑白（Michelin 那套）',
    use: '品牌史、商业复盘、人物传记、科普溯源：严肃、有年代感、信息密度高',
    base: '灰白水泥墙 / 宣纸质感 + 斜向光条 + 强暗角，实拍素材全部去色',
    accent: '#d62828',
    bg: '#eceae5',
    ink: '#141414',
    mono: true,
    signature: ['monoBase', 'wordBlur', 'marker', 'ghostWall', 'cutout', 'engrave', 'barWipe', 'slowPush']
  },
  {
    key: 'crimsonKey',
    name: '深红抠像（NVIDIA 200 亿那套）',
    use: '人物决策、商业对决、「他说不」式转折：一句一个重音，情绪压得很满',
    base: '深红 + 放射条纹 + 暗角，主体是抠出来的人像，身后压大号年份 / 关键词',
    accent: '#19d119',
    bg: '#5e0b10',
    ink: '#f5f5f5',
    mono: false,
    signature: ['radialBurst', 'blurRise', 'textBehind', 'wireEcho', 'cutout', 'wordBlur', 'slowPush']
  },
  {
    key: 'scrapbook',
    name: '复古拼贴（NVIDIA interface 那套）',
    use: '产品发布、行业变化、科技叙事：轻松、好玩、信息一件件摆出来',
    base: '蓝天白云 / 青绿网格 / 深红丝绒轮换，道具像贴纸一样浮在上面',
    accent: '#e8362c',
    bg: '#5fbcd6',
    ink: '#fdfdfd',
    mono: false,
    signature: ['cutout', 'stampGrid', 'deviceInset', 'boldStroke', 'wordBlur', 'paperDrift', 'crashCut']
  },
  {
    key: 'deskTop',
    name: '俯拍桌面（巴菲特那套）',
    use: '财经、数据、「一笔钱有多少」：实物道具带来真实感和体积感',
    base: '俯拍桌面（账本纸 / 钞票 / 硬币 / 国旗 / 邮票）+ 侧光硬投影',
    accent: '#c1121f',
    bg: '#d8d4cb',
    ink: '#1b1b1b',
    mono: false,
    signature: ['deskProps', 'paperRipple', 'odometer', 'handWrite', 'stackWords', 'deviceInset', 'slowPush']
  },
  {
    key: 'blackPoster',
    name: '黑底海报',
    use: '金句、章节标题、结论页：一屏只有一句话，最省也最狠',
    base: '纯黑 / 近黑 + 极少量强调色，大量留白',
    accent: '#ffd400',
    bg: '#07070a',
    ink: '#ffffff',
    mono: true,
    signature: ['wordBlur', 'stackWords', 'barWipe', 'crashCut', 'ghostWall']
  },
  {
    key: 'orangeChat',
    name: '橙底 UI 仿真',
    use: '讲 AI / 软件 / 对话产品：把界面本身当成画面主体',
    base: '橙色纸纹 + 黑色圆角气泡，仿聊天框逐字打字',
    accent: '#ff7a18',
    bg: '#e8590c',
    ink: '#f8f8f8',
    mono: false,
    signature: ['uiTyping', 'deviceInset', 'boldStroke', 'wordBlur', 'barWipe']
  }
] as const

// ── 手法目录 ────────────────────────────────────────────────────────

export const REEL_MOVE_GROUPS = ['base', 'cutout', 'text', 'accent', 'camera'] as const
export type ReelMoveGroup = (typeof REEL_MOVE_GROUPS)[number]

export const REEL_MOVE_GROUP_ZH: Record<ReelMoveGroup, string> = {
  base: '换底（这一段画面坐在什么上面）',
  cutout: '剪贴素材（抠出来的人 / 物 / 截图怎么摆）',
  text: '大字（逐词出现、堆叠、垫底）',
  accent: '强调（高亮、底衬条、爆点、数字）',
  camera: '运镜（整层极慢地动，让静帧变成视频）'
}

/** 这个手法要什么前置条件才能用 */
export type ReelNeed =
  /** 什么都不要（纯图形） */
  | 'none'
  /** 要一条素材（视频 / 图片） */
  | 'material'
  /** 要抠像（本机装了抠像模型） */
  | 'matting'
  /** 要词级时间戳（逐词卡拍） */
  | 'words'

export type ReelMove = {
  key: string
  group: ReelMoveGroup
  name: string
  /** 什么时候用 */
  use: string
  need: ReelNeed
  /** 一处的合理时长区间（秒）：短于 min 看不清，长于 max 就该换一处 */
  min: number
  max: number
  /**
   * 落地用哪些效果 id（按顺序叠）。空数组 = 靠别的工具落地（place_asset / plan_packaging /
   * make_lyric_motion），在 `via` 里写清楚。
   */
  fx: readonly string[]
  /** 不靠效果落地时，走哪条路 */
  via?: string
  /** 实测时间参数（写给模型看，让它别自己编时长） */
  timing?: string
}

/**
 * 手法目录。排序按「从底往上」：先有底，再摆剪贴，再上字，最后加强调和运镜 ——
 * 这也是落地的顺序，反过来做会被上面一层盖掉。
 */
export const REEL_MOVES: readonly ReelMove[] = [
  // ── 换底 ──
  {
    key: 'monoBase',
    group: 'base',
    name: '单色底（素材去色 + 暗角 + 纸纹）',
    use: '这套风格的地基：任何实拍素材进来先去色压暗，全片只留一种强调色。不先做这一步，后面的红色高亮就只是「又一个颜色」',
    need: 'material',
    min: 1.5,
    max: 6,
    fx: ['fx-reel-mono', 'fx-cornerburn', 'fx-papergrain'],
    timing: '去色强度 0.85–1；暗角 0.5 左右；纸纹 0.3 以下，再多就脏'
  },
  {
    key: 'radialBurst',
    group: 'base',
    name: '放射条纹底',
    use: '人物 / 产品要被「捧出来」的那一段：从中心散开的同色深浅条纹，比纯色底有压迫感',
    need: 'none',
    min: 2,
    max: 8,
    fx: ['fx-reel-burst'],
    timing: '条纹 9–14 根，极慢旋转（4–8 秒一圈），对比度压到 0.12 以内'
  },
  {
    key: 'paperRipple',
    group: 'base',
    name: '剪纸同心波纹',
    use: '数字 / 结论要炸出来的那一下：红白相间的剪纸波纹从主体往外推（巴菲特那条的 381 亿）',
    need: 'none',
    min: 1.5,
    max: 5,
    fx: ['fx-reel-ripple'],
    timing: '6–9 圈，每圈 0.08 秒错峰长开，整组 0.6 秒铺满'
  },
  {
    key: 'deskProps',
    group: 'base',
    name: '俯拍桌面道具',
    use: '讲钱、讲国家、讲实物：俯拍一桌真东西（账本 / 钞票 / 硬币 / 国旗 / 邮票），侧光打出硬投影',
    need: 'material',
    min: 2,
    max: 6,
    fx: ['fx-reel-mono', 'fx-reel-focus'],
    via: 'place_asset 放俯拍素材；没有就 search_web_media 找「flat lay desk」「money top view」',
    timing: '镜头冲着桌上讲到的那件东西推（focus 给那件东西在画面里的位置），推到 1.1–1.2 就够 —— 俯拍推多了露出桌面边缘'
  },
  {
    key: 'paperDrift',
    group: 'base',
    name: '纸片 / 布料纹理底',
    use: '拼贴那一路的底：格纹布、麻布、丝绒、横格纸，叠两三层歪着的色块',
    need: 'material',
    min: 2,
    max: 8,
    fx: ['fx-papergrain', 'fx-drift'],
    via: 'place_asset 放纹理图（先 search_web_media 找真实的纹理照片：linen / velvet / lined paper texture）；真实的找不到才 generate_asset 出一张'
  },
  {
    key: 'uiTyping',
    group: 'base',
    name: 'UI 仿真（聊天框 / 弹窗 / 桌面）',
    use: '讲软件、AI、对话产品：整屏就是一个仿出来的界面，输入框里逐字打字',
    need: 'none',
    min: 2.5,
    max: 8,
    fx: [],
    via: 'make_mg_scene（MG 场景，studio-ui 那套）或 plan_packaging 的仿界面卡片；截图走 screenshot_webpage'
  },

  // ── 剪贴素材 ──
  {
    key: 'cutout',
    group: 'cutout',
    name: '剪贴贴纸（抠像 + 白描边 + 硬投影）',
    use: '这套风格的主语：人、产品、道具、logo 全部抠出来当贴纸摆，带白描边和偏移硬投影，像从杂志上剪下来贴的',
    need: 'matting',
    min: 1.2,
    max: 6,
    fx: ['fx-reel-cutout'],
    timing: '描边 10–18px@1080；投影偏移 12–26px、不透明度 0.45–0.6；轻微倾斜 -6°~+6°'
  },
  {
    key: 'blurRise',
    group: 'cutout',
    name: '模糊升起（主体入场）',
    use: '一个剪贴主体第一次出现：从画面底部一边升一边放大一边从模糊变清晰，到位后不再动',
    need: 'matting',
    min: 0.8,
    max: 3,
    fx: ['fx-reel-blurrise'],
    timing: '实测 14 帧 ≈ 0.47 秒；强 ease-out（前快后慢）；起点在画面下方 18% 处、0.86 倍大小、模糊 14px'
  },
  {
    key: 'wireEcho',
    group: 'cutout',
    name: '线框重影',
    use: '飘动的小道具（钞票、logo、卡片）：主体后面拖几层只有轮廓的半透明描边，像运动残像',
    need: 'matting',
    min: 1.5,
    max: 8,
    fx: ['fx-reel-wire', 'fx-drift'],
    timing: '3–5 层，每层偏移 1.5%–2.5% 画面宽、不透明度逐层 ×0.6'
  },
  {
    key: 'stampGrid',
    group: 'cutout',
    name: '邮票贴片网格',
    use: '列举（五个品牌、六个功能）：白边锯齿的小贴片排成网格，一个一个弹出来',
    need: 'material',
    min: 2,
    max: 7,
    fx: ['fx-reel-stamps'],
    timing: '每片间隔 0.18–0.25 秒弹出；最多 6 片，多了看不清'
  },
  {
    key: 'deviceInset',
    group: 'cutout',
    name: '设备样机嵌屏',
    use: '展示网页 / APP / 聊天记录：把截图装进手机 / 平板 / 显示器，斜着摆在场景里带透视和投影',
    need: 'material',
    min: 2,
    max: 8,
    fx: ['fx-device-frame'],
    timing: '倾斜 8°–18°；屏幕内容自己再滚动 / 推近，不然还是张静图'
  },

  // ── 大字 ──
  {
    key: 'wordBlur',
    group: 'text',
    name: '逐词 blur-in 大字',
    use: '全片的字幕就是它：说到哪个词那个词才出现，带位移 + 模糊落定。这套风格不用传统底部字幕条',
    need: 'words',
    min: 0.6,
    max: 4,
    fx: ['fx-text-mask-kinetic'],
    via: '先 add_subtitles_from_transcript 拿词级时间戳，再用 plan_reel_style 排版式',
    timing: '实测每词 5 帧 ≈ 0.17 秒落定；位移 0.3 个字高；入场模糊 6–10px'
  },
  {
    key: 'stackWords',
    group: 'text',
    name: '词块阶梯堆叠',
    use: '一句长句（4–8 个词）：每词一行、左右错开、依次叠上来，整句摆满大半屏（巴菲特那条的 THEN THE WHOLE COUNTRY OF GREECE）',
    need: 'words',
    min: 1.5,
    max: 5,
    fx: ['fx-matte-text'],
    timing: '每行间隔 0.2–0.3 秒；错开量 6%–12% 画面宽；行高 1.05 倍字号（故意挤）'
  },
  {
    key: 'textBehind',
    group: 'text',
    name: '大字垫在主体身后',
    use: '年份、地名、关键词：超大号字压在抠像主体后面，主体挡住一部分字 —— 一眼就有层次',
    need: 'matting',
    min: 1.5,
    max: 5,
    fx: ['fx-text-mask'],
    timing: '字高 0.22–0.3 画面高；逐字符出现每字 2 帧；到位后持续极慢放大 + 上移 + 变淡（视差）'
  },
  {
    key: 'ghostWall',
    group: 'text',
    name: '幽灵重影词墙',
    use: '画面空的时候垫底：同一个词重复排成几行铺满，极低对比，慢慢横飘',
    need: 'none',
    min: 2,
    max: 8,
    fx: ['fx-reel-ghost'],
    timing: '对比度 0.06–0.12（再高就抢主文字）；横飘 2%–4% 画面宽，周期 6 秒以上'
  },
  {
    key: 'engrave',
    group: 'text',
    name: '墙面刻字（硬投影）',
    use:
      '金句、设问：字像刻在水泥墙上，一侧一道硬投影。**要干净的底**（水泥墙、纯色、大片留白）——' +
      '它靠「字色只比底色暗两成」出效果，压在人像或花哨画面上完全读不出来，那种情况把 plate 拉到 0.35–0.5 给字垫一层压暗',
    need: 'none',
    min: 1.5,
    max: 5,
    fx: ['fx-reel-engrave'],
    timing: '投影偏移 1.5%–3% 字高，角度跟底图的光一致；字色比底色暗 15%–25%，不要纯黑'
  },
  {
    key: 'boldStroke',
    group: 'text',
    name: '粗描边立体字',
    use: '拼贴那一路的标题：粗黑体 + 白 / 黑描边 + 偏移色块阴影，配橙 / 黄箭头指示',
    need: 'none',
    min: 1,
    max: 4,
    fx: ['fx-stroke', 'fx-shadow'],
    via: 'plan_packaging 的标题卡 + 这两个效果；fx-stroke 要求宿主是抠像 / 透明层，不透明满屏画面上加会被拒',
    timing: '描边 8–14px@1080；阴影偏移 6–12px、不要模糊（硬阴影才像贴纸）'
  },
  {
    key: 'handWrite',
    group: 'text',
    name: '手写花体 draw-on',
    use: '一个短语（Billion Dollars、签名）：手写笔迹一笔一笔画出来，和周围的印刷体形成对比',
    need: 'none',
    min: 1,
    max: 3,
    fx: [],
    via: 'write_motion_doc 的 handText（brush / marker / pen 笔刷）或 fx-doodle',
    timing: '画完 0.8–1.4 秒；画完后停住别循环'
  },

  // ── 强调 ──
  {
    key: 'marker',
    group: 'accent',
    name: '马克笔高亮擦除',
    use: '全片最重要的那两三个词：强调色块从词尾向词首擦过去盖住它，盖住后文字反白。一段最多一处',
    need: 'words',
    min: 0.5,
    max: 2.5,
    fx: ['fx-reel-marker'],
    timing: '实测 10 帧 ≈ 0.33 秒擦满；块比字高出 10%–20%；擦完文字立刻反白（不要渐变）'
  },
  {
    key: 'barWipe',
    group: 'accent',
    name: '底衬条擦除',
    use: '下一行字出现前先铺一条底（黑条 / 强调色条），字坐在条上。也用来做段落之间的分隔',
    need: 'none',
    min: 0.4,
    max: 2,
    fx: ['fx-reel-barwipe'],
    timing: '实测 4 帧 ≈ 0.13 秒长满；条高 1.3–1.6 倍字高'
  },
  {
    key: 'odometer',
    group: 'accent',
    name: '数字滚动替换',
    use: '一个数字变成另一个数字（300 → 381、4 年 → 2 年）：旧数字被新色块盖掉换成新的',
    need: 'none',
    min: 0.6,
    max: 2.5,
    fx: ['fx-reel-odometer'],
    timing: '换一位 0.25 秒；新数字那一位换成强调色块反白，旧的那位留黑块'
  },
  {
    key: 'crashCut',
    group: 'accent',
    name: '黑场爆点',
    use: '转折、反转、「但是」：切一下黑 + 猛推一下 + 闪一下，全片 2–3 次就够',
    need: 'none',
    min: 0.3,
    max: 1,
    fx: ['fx-crashzoom', 'fx-flashwhite'],
    timing: '黑场 3–6 帧；推一下 1.18–1.3 倍；闪白不透明度压到 0.35 以下'
  },
  {
    key: 'flickerCut',
    group: 'accent',
    name: '重音抖动',
    use:
      '可选的重音：同一个画面每 4 帧换一下缩放和角度。**参考片里没有这个**（之前把一拍二的甩镜读成了频闪），' +
      '默认流程不排它；衔接两段用 whipCut',
    need: 'none',
    min: 0.4,
    max: 0.8,
    fx: ['fx-reel-flicker'],
    timing: '4 帧换一次、连 3–4 次就停；每下缩放 1.0–1.3、旋转 ±6°'
  },
  {
    key: 'accentShape',
    group: 'accent',
    name: '强调色圆点 / 标签',
    use: '顺带列几个点（MAPS / HOTELS / 食宿）：强调色实心圆或小标签弹在主体周围，文字反白',
    need: 'none',
    min: 1,
    max: 4,
    fx: [],
    via: 'plan_packaging 的标签组件，或 write_motion_doc 画圆 + 文字',
    timing: '每个间隔 0.15–0.25 秒弹出；最多 4 个'
  },

  // ── 运镜 ──
  {
    key: 'focusPush',
    group: 'camera',
    name: '聚焦推近（镜头跟着重点走）',
    use:
      '默认就该开：镜头冲着这一段的重点去 —— 段一开始一记推近，把主角（人脸 / 大字 / 高亮词）往画面中心拉；' +
      '段够长就过半再推一档（推、停、再推）。起步很快、收尾很慢，落稳后还在极慢地推。' +
      'EarnEdits / Vox / Instagram 教程里都是这个做法：摄像机挂在一串 Null 上，每个动作冲着下一个要讲的东西。' +
      '焦点默认按人脸框（set_clip_face）/ 大字的位置给，要指定就在那一段写 focus: { x, y }',
    need: 'none',
    min: 1,
    max: 10,
    fx: ['fx-reel-focus'],
    timing:
      '一记 0.85 秒（速度峰值在前 15%，一半时间走完 85%，AE 里把速度峰值往左拖）；第一拍推到 1.14、第二拍 1.26（100 → 110 → 停 → 120）；' +
      '焦点往中心拉 60%；不加抖动'
  },
  {
    key: 'slowPush',
    group: 'camera',
    name: '底图极慢缓推',
    use: '没有重点可跟、只想让底慢慢动的时候用（第一版的默认运镜；教程里真正的运镜是 focusPush）',
    need: 'none',
    min: 2,
    max: 10,
    fx: ['fx-kenburns'],
    timing: '幅度 0.035–0.06（1.00 → 1.04 左右），别超过 0.08'
  },
  {
    key: 'panThrough',
    group: 'camera',
    name: '匀速横移穿字',
    use: '一句长句铺得比画面宽：画面匀速横移，字从一侧走到另一侧（Michelin 那条的 tires were replaced every 4 years）',
    need: 'none',
    min: 2,
    max: 6,
    fx: ['fx-pan'],
    timing: '匀速、不要 ease；一句话走完刚好出画'
  },
  {
    key: 'parallax',
    group: 'camera',
    name: '分层视差',
    use:
      '底、剪贴、大字三层各走不同的速度，画面立刻有纵深。**三层都加同一个效果**（同一组 push / panX / panY），' +
      '倍率按轨道层序自动分：底 ×0.35、中景 ×1、前景 ×1.7。要「前景云遮住中景物件」这种真遮挡，用 make_reel_scene 的场景模板',
    need: 'none',
    min: 2,
    max: 8,
    fx: ['fx-reel-parallax'],
    timing: '层间速度差 2–3 倍（默认倍率就是）；大字那层把 fade 调到 0.55 一边放大一边变淡'
  },
  {
    key: 'whipCut',
    group: 'camera',
    name: '甩镜衔接',
    use:
      '开场、换一个大段落：上一段带拖影往一个方向甩出去，这一段从同方向甩进来、减速落位。' +
      '参考片开场就是这一下（电脑和云冲出画面上沿、镜头穿过天空、草地升上来）。是镜头运动，不是转场效果，中间照样硬切',
    need: 'none',
    min: 0.4,
    max: 1.2,
    fx: ['fx-reel-whip'],
    timing: '甩进来约 0.8 秒（先快后慢）、甩出去 0.3 秒（加速），两段方向一致；全片一两次'
  },
  {
    key: 'handheldDrift',
    group: 'camera',
    name: '手持微晃（不是这套风格的运镜）',
    use:
      '**参考片和教程里都没有**：之前给俯拍底配手持晃是读错了 —— 这套风格的镜头是跟着重点推 / 摇（focusPush），' +
      '教程里的抖动只是成片最后一层极轻的 wiggle（fx-reel-focus 的 wiggle 参数，默认关）。默认流程不排它，用户明确要手持感才用',
    need: 'none',
    min: 2,
    max: 8,
    fx: ['fx-handheld'],
    timing: '幅度压到 0.08–0.12，再大就像没端稳'
  }
] as const

export const REEL_MOVE_KEYS = REEL_MOVES.map((m) => m.key)

/** 这套风格新加的效果 id（fxReel.ts 实现）：给自检和「这个效果属于哪套风格」用 */
export const REEL_FX_IDS: readonly string[] = [
  'fx-reel-mono',
  'fx-reel-burst',
  'fx-reel-ripple',
  'fx-reel-cutout',
  'fx-reel-blurrise',
  'fx-reel-wire',
  'fx-reel-stamps',
  'fx-reel-ghost',
  'fx-reel-engrave',
  'fx-reel-marker',
  'fx-reel-barwipe',
  'fx-reel-odometer',
  'fx-reel-flicker',
  'fx-reel-parallax',
  'fx-reel-whip',
  'fx-reel-focus'
] as const

// ── 节奏档 ──────────────────────────────────────────────────────────

export type ReelPace = 'calm' | 'normal' | 'punchy'

/**
 * 节奏档。和画面设计那套（VISUAL_RHYTHM）不是一回事：那边数的是「多久没有画面变化」，
 * 这边数的是「一个底活多久」和「一秒钟上几个词」—— 这套风格的底换得非常勤。
 */
export const REEL_PACE: Record<
  ReelPace,
  { baseSec: [number, number]; wordsPerSec: number; markerPerMin: number; crashPerMin: number; label: string }
> = {
  calm: { baseSec: [4, 7], wordsPerSec: 1.6, markerPerMin: 2, crashPerMin: 1, label: '舒缓（人物传记、品牌史）' },
  normal: { baseSec: [2.5, 4.5], wordsPerSec: 2.2, markerPerMin: 4, crashPerMin: 2, label: '标准（大多数图文片）' },
  punchy: { baseSec: [1.6, 3], wordsPerSec: 3, markerPerMin: 6, crashPerMin: 4, label: '紧凑（热点、带货、说唱式）' }
}

// ── 解析（认中文名 / 键名） ──────────────────────────────────────────

const norm = (value: unknown): string => String(value ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '')

export function resolveReelLook(value: unknown): string | null {
  const v = norm(value)
  if (!v) return null
  const hit =
    REEL_LOOKS.find((l) => norm(l.key) === v) ??
    REEL_LOOKS.find((l) => norm(l.name) === v) ??
    REEL_LOOKS.find((l) => norm(l.name).includes(v) || v.includes(norm(l.key)))
  return hit?.key ?? null
}

export function resolveReelMove(value: unknown): string | null {
  const v = norm(value)
  if (!v) return null
  const hit =
    REEL_MOVES.find((m) => norm(m.key) === v) ??
    REEL_MOVES.find((m) => norm(m.name) === v) ??
    REEL_MOVES.find((m) => norm(m.name).includes(v))
  return hit?.key ?? null
}

export function reelLookOf(key: string | null | undefined): ReelLook | null {
  return REEL_LOOKS.find((l) => norm(l.key) === norm(key)) ?? null
}

export function reelMoveOf(key: string | null | undefined): ReelMove | null {
  return REEL_MOVES.find((m) => m.key === key) ?? null
}

export function isReelMove(value: unknown): boolean {
  return typeof value === 'string' && REEL_MOVE_KEYS.includes(value)
}

// ── 给模型看的手册 ──────────────────────────────────────────────────

/**
 * `reel_style_reference` 返回的正文。
 *
 * 写法上刻意不列「全部手法的参数表」—— 那个在 REEL_MOVES 里，工具会按需返回。
 * 这里只讲**模型自己想不出来的东西**：这套风格的四层结构、落地顺序、以及三个最容易做坏的地方。
 */
export const REEL_STYLE_GUIDE = `# 病毒式图文片（viral reels）

（名字对照：用户口头可能叫 Vox1 / Vox2 —— Vox1 = 米纸撕边的纸拼贴讲解，走 MG 的 collage；Vox2 = 这一套。回复里用「纸拼贴讲解」「病毒式图文片」这两个中文名。横屏、竖屏都行，跟着工程的画幅走，别为它改工程画幅。）

## 先选路（选错了整条白做）

- **从零搭一段**（只有旁白 / 文案 + 素材图）→ \`make_reel_scene\`：从零搭的 MG 场景，一镜一张大画布（几组东西摆在不同的地方、镜头按旁白在组间摇），
  有真正的分层父子（底 / 中景 / 前景 / 遮挡层，视差按组的远近）、前景遮挡、甩镜、一拍二，底默认真实材质照片，落地前查切字 / 压脸。
  参考片那种「前景的云遮住中景的物件」只有它做得到。先 \`reel_scene_reference\` 看大画布写法、镜头语法和元件。
- **给已经在时间线上的画面补一层**（实拍素材上加马克笔高亮、底衬条、去色、甩镜进出）→ 这本手册下面讲的
  \`plan_reel_style\` + \`apply_reel_style\`。各层各自为政，做不出父子和遮挡。

## 镜头语法（参考片逐帧看 + EarnEdits / Vox / Instagram 的 AE 教程）

- **镜头跟着重点走，不是晃**：旁白讲到哪个东西，镜头就推 / 摇到哪个东西 —— 先一记推近把主角往画面中心拉，
  讲到下一个重点再推一档或摇过去（推、停、再推）。速度曲线「起步很快、收尾很慢」（AE 里把速度峰值往左拖，
  一记 0.7–1 秒），落稳后也不死，还在极慢地推。AE 里是摄像机挂在一串 Null 上、每个动作一个 Null，所以动作能叠、能重叠。
  实拍补层用 focusPush（fx-reel-focus）；从零搭用 make_reel_scene，每组的 say（讲到它的那句原话）就是镜头摇过去的时刻。
- **不要手持晃、不要频闪抖动**。教程里的抖动只是成片最后一层极轻的 wiggle（1 Hz、5–10 px），默认关。
- **一拍二**：参考片的动画是 15fps 放在 30 的容器里（EarnEdits 合成直接设 16fps），每张画面停两帧。动得快的那几张带运动模糊。
- **镜头连续**。两条路能力不同：给时间线上现成片段「补层」时，保留原素材的切点，能加 whipCut 甩镜；从零搭（make_reel_scene）会在切点前后同时画两镜，
  有前景划过 / 穿越物件 / 匹配剪 / 画中画拉出 / 虚焦 / 推镜 / 甩镜 / 切片 / 万物生长 / 穿云 / 收成圆点 / 色块圆盖等二十八种过渡，不写 trans 也会轮着配。
- **大的衔接靠镜头和画面里的东西**：甩镜（whipCut）、推镜穿越；或者借上一段素材的边当前景划过去、冲进屏幕、两个同形状物件匹配接上。
- **切点后 4–8 帧主角就进场**。场景模板有掉落、砸下、发牌、翻入、展开、摆入、冒出、显影、碎片聚合等二十四种入场；物件进场后还能扇形展开、叠高、炸开、扫光、横穿。

## 它长什么样

四层，从底往上：

1. **底**：单色 / 实拍去色 / 俯拍道具 / 纹理。每 ${REEL_PACE.normal.baseSec[0]}–${REEL_PACE.normal.baseSec[1]} 秒换一个，镜头冲着每一段的重点推。
2. **剪贴素材**：人、物、截图全部抠出来当贴纸摆，白描边 + 偏移硬投影。
3. **大字**：逐词出现，带位移 + 模糊落定。没有传统底部字幕条。
4. **强调**：强调色块（马克笔高亮、底衬条、圆点标签）。全片只有一种彩色。

**素材以图片为主，视频也能用。** 参考片里的剪贴物件多是抠好的透明 PNG，底是照片、纹理和少量实拍视频。
plan_reel_style 默认图片、视频都配（同分图片先，media:"image" 只配图片）；make_reel_scene 里视频能当底、当照片卡贴纸、放进设备屏幕里。
旁白里提到的名词和形容词都要有画面。缺图**先找真实的**：search_web_media({ kind:"image" }) 找照片（图文片会话里不传 kind 也是图片），
剪贴物件检索词加 png / transparent 找现成的透明图（透明 PNG 入库自动认成透明叠加层）；会动的东西传 kind:"video" 找视频。
换过词还是搜不到、或都被水印大面积挡住，才 generate_asset 出图 —— 剪贴物件传 transparent=true，直接出带透明通道的 PNG（Qwen-Image 2.1），省掉抠像那一步。

和「画面设计」（plan_visual_edit）的区别：那套的主角是出镜的人，这套**画面上没有主播**，
人也是被抠出来的一个剪贴元素。有出镜口播素材就用 plan_visual_edit，只有旁白 + 素材库 / 网图
就用这一套。

## 落地顺序（反了就会被上面一层盖掉）

\`\`\`
① 定基调（reel_look）→ 决定底色、强调色、要不要去色
② 铺底：place_asset 放素材 → fx-reel-mono 去色 → fx-cornerburn 暗角
③ 摆剪贴：add_effect fx-auto-matte → apply_matting → fx-reel-cutout 描边投影 → fx-reel-blurrise 入场
④ 上字：add_subtitles_from_transcript（要词级时间戳）→ 按 plan_reel_style 的版式排
⑤ 加强调：fx-reel-marker / fx-reel-barwipe / fx-reel-odometer
⑥ 运镜：fx-reel-focus 聚焦推近，**放在这一段效果的最后**（底、字、高亮一起推），焦点给这一段的主角
⑦ 衔接：补层这条路保留原素材切点，换大段落用 fx-reel-whip（上一段 out、这一段 in，方向一样）；要前景划过 / 穿越 / 匹配剪 / 画中画等两镜合成过渡，改走 make_reel_scene
⑧ 收尾：capture_preview 抓帧核对
\`\`\`

## 三个最容易做坏的地方

**一、底不去色。** 这套风格的全部力量来自「黑白底 + 一种彩色」。底是彩色的话，红色高亮就只是
又一个颜色，整片立刻变成普通混剪。所以 \`fx-reel-mono\` 的去色强度不要低于 0.85，
并且全片只用基调里那**一个** accent。

**二、时长按自己的感觉编。** 实测值：逐词落定 0.17 秒、马克笔擦满 0.33 秒、主体升起 0.47 秒、
底衬条长满 0.13 秒。这些都比人凭感觉给的值**短得多**（常见错误是给 0.5–1 秒，出来像 PPT 动画）。
要查就调 \`reel_style_reference move=<手法>\`，\`timing\` 字段里是实测数。

**三、镜头不跟重点。** 这套风格的镜头是冲着旁白讲到的东西去的：推近、停、再推，或者摇到下一个东西。
只给底匀速缓推、或者叠手持晃 / 频闪抖动，静帧好看但一播就露馅 —— 像一张海报配了段旁白，或者像没端稳。
apply_reel_style 默认每段都是 focusPush，焦点按人脸框 / 大字位置给；讲的是画面里某个具体东西时，在那一段写 focus: { x, y }。

## 抠像是硬门槛

剪贴素材（cutout / blurRise / wireEcho / textBehind）全要抠像。本机没装模型时
\`apply_matting\` 会失败，先 \`install_model modnet-preview\`（约 25 MB）。装不了就只能做
纯图形那一路（monoBase + wordBlur + marker + engrave + stackWords），也能成片，只是少了层次。
现成的透明 PNG 不用抠（入库自动认成透明叠加层）；真实的找不到、只能生成的物件也不用抠：
\`generate_asset({ prompt, transparent: true, searchedQuery, whyNotReal })\` 直接出透明 PNG，入库就是透明叠加层。

## 歌词 MV 也是这一套

同一套手法在 \`make_lyric_motion\` 里有对应预设，主题叫 **reelInk（图文片黑白）**：

- 版式：markerLine 马克笔高亮行 / engraveWall 墙面刻字 / cutoutCollage 剪贴拼贴 / stampRow 邮票排
- 入场：blurRise 模糊升起 / markerWipe 高亮刷出；退场：slabOut 整句虚移出
- 运镜：pushParallax 缓推视差 / panThrough 横移穿字
- 背景：rippleCut 剪纸波纹 / radialBurst 放射条纹；垫底：ghostRepeat 幽灵词墙
- 镜头之间多数硬切（这套主题的转场概率压到三成）；真要接：blink 眨眼黑场 / crashBlack 黑场爆点；运镜 whip 甩镜进画

想让歌词 MV 长成这个风格，直接 \`make_lyric_motion theme=reelInk\`（或在 \`lines\` 里按句点名上面
这些预设），不用自己搭效果。
`
